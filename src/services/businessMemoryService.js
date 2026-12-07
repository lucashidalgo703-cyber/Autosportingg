// src/services/businessMemoryService.js
// Memoria empresarial (Intelligence 2.0 - Entrega 3):
// Registra decisiones de permuta con su motivo y proyección original inmutable calculada en servidor,
// consulta antecedentes comparables al abrir una permuta y vincula el resultado real de la rueda al cerrar.

import mongoose from 'mongoose';
import BusinessDecisionMemory from '../models/BusinessDecisionMemory.js';
import Car from '../models/Car.js';
import Sale from '../models/Sale.js';
import CrmSettings from '../models/CrmSettings.js';
import { canAccessBusinessMemory } from '../utils/adminPermissions.js';
import { simulateStockTradeInNegotiation } from './stockNegotiationService.js';
import { buildTradeInChain, CONCRETIZED_SALE_STATUSES } from './tradeInChainService.js';
import { normalizeCurrency, roundMoney } from '../utils/saleCommercial.js';
import { logAudit } from '../utils/auditLogger.js';
import {
    buildMemoryContextForAI,
    computeMemoryOutcomeVariance,
    DECISION_LABELS,
    rankComparableDecisions
} from '../utils/businessMemory.js';

const fail = (message, status = 400) => {
    const err = new Error(message);
    err.status = status;
    throw err;
};

const validId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
const actorId = (user) => mongoose.isValidObjectId(user?.id || user?._id) ? (user.id || user._id) : null;
const actorLabel = (user) => String(user?.name || user?.username || user?.email || 'Propietario').slice(0, 160);

function assertOwnerAccess(user) {
    if (!canAccessBusinessMemory(user)) {
        fail('Acceso denegado: la memoria empresarial y sus importes de proyección y resultado real están reservados al propietario.', 403);
    }
}

async function getStoredExchangeRate() {
    const settings = await CrmSettings.collection.findOne({}, { projection: { dolarBlueConfig: 1 } });
    const rate = Number(settings?.dolarBlueConfig?.rate);
    return Number.isFinite(rate) && rate > 0 ? rate : null;
}

/**
 * Records a trade-in negotiation decision with its explicit reason and an immutable
 * server-verified snapshot of the original projection.
 */
export async function recordTradeInDecisionMemory(user, carId, input = {}) {
    assertOwnerAccess(user);
    if (!validId(carId)) fail('Unidad no encontrada.', 404);
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Ingresá los datos de la decisión.');

    const decision = String(input.decision || '').trim();
    if (!Object.hasOwn(DECISION_LABELS, decision)) {
        fail('Seleccioná una decisión válida (aceptar oferta, contraofertar mínima, ideal, personalizada o rechazar).');
    }
    const reason = String(input.reason || '').trim();
    if (reason.length < 3 || reason.length > 1000) {
        fail('Ingresá el motivo de la decisión (entre 3 y 1000 caracteres).');
    }

    const simulationInput = input.simulationInput && typeof input.simulationInput === 'object'
        ? input.simulationInput
        : input;

    // Re-run canonical server simulation so originalProjection is always server-verified
    const simulated = await simulateStockTradeInNegotiation(user, carId, simulationInput);

    let chosenDifference = simulated.offer?.offeredDifference ?? null;
    let chosenTradeInValue = simulated.offer?.offeredTradeInValue ?? null;
    let projectedWheelTotalProfit = simulated.offer?.wheelTotalNetProfit ?? null;
    let projectedWheelOwnProfit = simulated.offer?.wheelOwnNetProfit ?? null;
    let projectedCashAtClose = simulated.offer?.cashAtClose ?? null;
    let projectedCashAfterPrep = simulated.offer?.cashAfterIncomingPrep ?? null;

    if (decision === 'contraofertar_minima' && simulated.counteroffers?.minimum?.status === 'ready') {
        const minCo = simulated.counteroffers.minimum;
        chosenDifference = minCo.difference;
        chosenTradeInValue = minCo.newTradeInValue;
        projectedWheelTotalProfit = minCo.wheelTotalNetProfit;
        projectedWheelOwnProfit = minCo.wheelOwnNetProfit;
        projectedCashAtClose = minCo.cashAtClose;
        projectedCashAfterPrep = minCo.cashAfterIncomingPrep;
    } else if (decision === 'contraofertar_ideal' && simulated.counteroffers?.ideal?.status === 'ready') {
        const idealCo = simulated.counteroffers.ideal;
        chosenDifference = idealCo.difference;
        chosenTradeInValue = idealCo.newTradeInValue;
        projectedWheelTotalProfit = idealCo.wheelTotalNetProfit;
        projectedWheelOwnProfit = idealCo.wheelOwnNetProfit;
        projectedCashAtClose = idealCo.cashAtClose;
        projectedCashAfterPrep = idealCo.cashAfterIncomingPrep;
    } else if (decision === 'contraofertar_personalizada') {
        const customDiff = Number(input.chosenDifference);
        if (Number.isFinite(customDiff) && customDiff >= 0) {
            const customSim = await simulateStockTradeInNegotiation(user, carId, {
                ...simulationInput,
                offeredDifference: customDiff,
                offeredTradeInValue: simulated.outgoing?.agreedPrice !== null
                    ? roundMoney(simulated.outgoing.agreedPrice - customDiff)
                    : simulationInput.offeredTradeInValue
            });
            chosenDifference = customSim.offer?.offeredDifference ?? customDiff;
            chosenTradeInValue = customSim.offer?.offeredTradeInValue ?? null;
            projectedWheelTotalProfit = customSim.offer?.wheelTotalNetProfit ?? null;
            projectedWheelOwnProfit = customSim.offer?.wheelOwnNetProfit ?? null;
            projectedCashAtClose = customSim.offer?.cashAtClose ?? null;
            projectedCashAfterPrep = customSim.offer?.cashAfterIncomingPrep ?? null;
        }
    }

    const doc = await BusinessDecisionMemory.create({
        decisionCategory: 'permuta',
        carId,
        currency: normalizeCurrency(simulated.currency),
        decision,
        decisionLabel: DECISION_LABELS[decision],
        reason,
        chosenDifference,
        chosenTradeInValue,
        outgoingSnapshot: {
            brand: simulated.vehicle?.brand || '',
            model: simulated.vehicle?.model || '',
            year: simulated.vehicle?.year || null,
            vehicleType: simulated.vehicle?.vehicleType || 'Auto',
            plate: simulated.vehicle?.plate || '',
            daysInStock: simulated.outgoing?.daysInStock?.totalDays ?? null,
            totalHistoricalCost: simulated.outgoing?.totalHistoricalCost ?? null,
            ownHistoricalCapital: simulated.outgoing?.ownHistoricalCapital ?? null,
            agencyPercent: simulated.ownership?.agencyPercent ?? null,
            partnerPercent: simulated.ownership?.partnerPercent ?? null
        },
        incomingSnapshot: {
            vehicleLabel: simulated.incoming?.vehicleLabel || '',
            vehicleType: simulated.incoming?.vehicleType || 'Auto',
            offeredTradeInValue: simulated.incoming?.offeredTradeInValue ?? null,
            resaleGross: simulated.incoming?.resaleGross ?? null,
            resaleNet: simulated.incoming?.resaleNet ?? null,
            resaleProvenance: simulated.incoming?.resaleProvenance || 'estimacion_manual',
            prepExpensesPostClose: simulated.incoming?.prepExpensesPostClose ?? 0,
            medianRotationDays: simulated.incoming?.rotation?.medianRotationDays ?? null
        },
        originalProjection: {
            outgoingAgreedPrice: simulated.outgoing?.agreedPrice ?? null,
            offeredTradeInValue: simulated.offer?.offeredTradeInValue ?? null,
            offeredDifference: simulated.offer?.offeredDifference ?? null,
            minDifference: simulated.counteroffers?.minimum?.status === 'ready' ? simulated.counteroffers.minimum.difference : null,
            idealDifference: simulated.counteroffers?.ideal?.status === 'ready' ? simulated.counteroffers.ideal.difference : null,
            projectedWheelTotalProfit,
            projectedWheelOwnProfit,
            projectedCashAtClose,
            projectedCashAfterPrep,
            alreadyCollectedDeposit: simulated.deposits?.alreadyCollectedAmount ?? 0,
            enforceablePurchaseDebt: simulated.outgoing?.enforceablePurchaseDebt ?? 0,
            objectives: simulated.objectives || {},
            assumptions: simulated.assumptions || [],
            pendingFigures: simulated.pendingFigures || [],
            capturedAt: new Date()
        },
        outcome: {
            status: decision === 'rechazar_permuta' ? 'cancelada_sin_cierre' : 'pendiente',
            outcomeNotes: decision === 'rechazar_permuta' ? 'Permuta rechazada por decisión del propietario.' : ''
        },
        createdBy: actorLabel(user),
        createdById: actorId(user)
    });

    try {
        await logAudit({
            req: { user },
            action: 'MEMORIA_DECISION_REGISTRADA',
            module: 'stock',
            entityType: 'BusinessDecisionMemory',
            entityId: doc._id,
            entityLabel: `${simulated.vehicle?.brand || ''} ${simulated.vehicle?.model || ''} · ${DECISION_LABELS[decision]}`.trim(),
            description: `Decisión de permuta guardada en memoria empresarial: ${DECISION_LABELS[decision]}.`,
            metadata: { carId, decision, currency: doc.currency }
        });
    } catch { /* non-blocking audit */ }

    return doc.toObject();
}

/**
 * Recomputes and links the real closed outcome (Leg 1 sale + Leg 2 trade-in resale)
 * using the canonical buildTradeInChain without mutating originalProjection.
 */
export async function linkDecisionMemoryOutcome(user, memoryId, input = {}) {
    assertOwnerAccess(user);
    if (!validId(memoryId)) fail('Registro de memoria empresarial no encontrado.', 404);

    const memory = await BusinessDecisionMemory.findById(memoryId);
    if (!memory) fail('Registro de memoria empresarial no encontrado.', 404);

    if (input.status === 'cancelada_sin_cierre') {
        memory.outcome.status = 'cancelada_sin_cierre';
        memory.outcome.outcomeNotes = String(input.outcomeNotes || 'Operación cerrada sin permuta.').slice(0, 1000);
        memory.outcome.linkedAt = new Date();
        memory.outcome.linkedBy = actorLabel(user);
        await memory.save();
        return memory.toObject();
    }

    let leg1Sale = null;
    if (input.saleId) {
        if (!validId(String(input.saleId))) fail('ID de venta inválido.', 400);
        leg1Sale = await Sale.findById(input.saleId).lean();
        if (!leg1Sale) fail('Venta vinculada no encontrada.', 404);
    } else if (memory.outcome?.saleId) {
        leg1Sale = await Sale.findById(memory.outcome.saleId).lean();
    } else {
        leg1Sale = await Sale.findOne({
            vehicleId: memory.carId,
            status: { $in: CONCRETIZED_SALE_STATUSES }
        }).sort({ saleDate: -1 }).lean();
    }

    if (!leg1Sale) {
        fail('Todavía no hay una venta concretada para esta unidad. Confirmá la venta antes de vincular el resultado real.', 409);
    }
    if (!CONCRETIZED_SALE_STATUSES.includes(leg1Sale.status)) {
        fail(`La venta vinculada está en estado "${leg1Sale.status}"; solo pueden vincularse operaciones concretadas.`, 409);
    }

    const currency = normalizeCurrency(memory.currency || leg1Sale.saleCurrency || 'ARS');
    const exchangeRate = await getStoredExchangeRate();

    // Canonical zero-double-counted chain for the outgoing unit + received trade-in
    const chain = await buildTradeInChain({
        carId: memory.carId,
        exchangeRate,
        canViewCostAndProfit: true
    });

    const leg1Node = (chain.nodes || []).find(n => String(n.carId) === String(memory.carId));
    const tradeInItem = (leg1Sale.tradeIns || [])[0] || null;

    let tradeInCarId = input.tradeInCarId && validId(String(input.tradeInCarId))
        ? String(input.tradeInCarId)
        : (tradeInItem?.linkedStockCarId ? String(tradeInItem.linkedStockCarId) : null);

    if (!tradeInCarId) {
        const linkedCar = await Car.findOne({ 'tradeInOrigin.saleId': leg1Sale._id }).select('_id').lean();
        if (linkedCar) tradeInCarId = String(linkedCar._id);
    }

    const leg2Node = tradeInCarId
        ? (chain.nodes || []).find(n => String(n.carId) === String(tradeInCarId))
        : (chain.nodes || []).find(n => n.role === 'received');

    const actualOutgoingSalePrice = roundMoney(Number(leg1Sale.salePrice) || 0);
    const actualTradeInAllowance = tradeInItem ? roundMoney(Number(tradeInItem.estimatedValue) || 0) : 0;
    const actualDifference = roundMoney(actualOutgoingSalePrice - actualTradeInAllowance);

    const leg1TotalProfit = leg1Node?.netProfit ?? leg1Node?.convertedWithRate?.netProfit ?? null;
    const leg1OwnProfit = leg1Node?.agencyNetProfit ?? leg1Node?.convertedWithRate?.agencyNetProfit ?? null;

    const decisionDate = memory.createdAt ? new Date(memory.createdAt) : new Date();
    const leg1Date = leg1Sale.saleDate ? new Date(leg1Sale.saleDate) : null;
    const actualDaysToCloseLeg1 = leg1Date
        ? Math.max(0, Math.round((leg1Date.getTime() - decisionDate.getTime()) / 86400000))
        : null;

    const leg2Closed = Boolean(leg2Node?.concretized && leg2Node?.sale?.saleId);
    let actualIncomingResalePrice = null;
    let actualIncomingExpenses = null;
    let actualWheelTotalProfit = null;
    let actualWheelOwnProfit = null;
    let actualDaysToResellIncoming = null;
    let actualTotalWheelDays = null;
    let closedAt = null;
    let outcomeStatus = 'parcial_tramo_1';

    if (leg2Closed) {
        outcomeStatus = 'cerrada_completa';
        const leg2Sale = await Sale.findById(leg2Node.sale.saleId).select('salePrice saleDate saleCurrency').lean();
        const leg2Date = leg2Sale?.saleDate ? new Date(leg2Sale.saleDate) : null;
        closedAt = leg2Date || new Date();
        actualIncomingResalePrice = roundMoney(Number(leg2Sale?.salePrice ?? leg2Node.sale.salePrice) || 0);
        actualIncomingExpenses = roundMoney(Number(leg2Node.carExpenses?.[currency]) || 0);

        const leg2TotalProfit = leg2Node.netProfit ?? leg2Node.convertedWithRate?.netProfit ?? null;
        const leg2OwnProfit = leg2Node.agencyNetProfit ?? leg2Node.convertedWithRate?.agencyNetProfit ?? null;

        // Wheel real net profit = Leg 1 net profit + Leg 2 net profit (trade-in allowance cancels cleanly, expenses counted once!)
        actualWheelTotalProfit = (leg1TotalProfit !== null && leg2TotalProfit !== null)
            ? roundMoney(leg1TotalProfit + leg2TotalProfit)
            : (chain.totals?.netProfitByCurrency?.[currency] ?? null);
        actualWheelOwnProfit = (leg1OwnProfit !== null && leg2OwnProfit !== null)
            ? roundMoney(leg1OwnProfit + leg2OwnProfit)
            : (chain.totals?.agencyNetProfitByCurrency?.[currency] ?? null);

        if (leg1Date && leg2Date) {
            actualDaysToResellIncoming = Math.max(1, Math.round((leg2Date.getTime() - leg1Date.getTime()) / 86400000));
            actualTotalWheelDays = Math.max(1, Math.round((leg2Date.getTime() - decisionDate.getTime()) / 86400000));
        }
    }

    const actualCashCollected = roundMoney(Number(chain.totals?.cashCollectedByCurrency?.[currency]) || 0);
    const actualReceivablePending = roundMoney(Number(chain.totals?.receivableByCurrency?.[currency]) || 0);

    const variance = computeMemoryOutcomeVariance({
        originalProjection: memory.originalProjection,
        chosenDifference: memory.chosenDifference,
        actualOutcome: {
            actualWheelOwnProfit,
            actualWheelTotalProfit,
            actualDifference
        }
    });

    // Update ONLY outcome — originalProjection stays 100% immutable!
    memory.outcome = {
        status: outcomeStatus,
        saleId: leg1Sale._id,
        tradeInCarId: tradeInCarId ? new mongoose.Types.ObjectId(tradeInCarId) : null,
        resaleSaleId: leg2Closed ? new mongoose.Types.ObjectId(leg2Node.sale.saleId) : null,
        leg1ClosedAt: leg1Date,
        closedAt,
        actualOutgoingSalePrice,
        actualTradeInAllowance,
        actualDifference,
        actualIncomingResalePrice,
        actualIncomingExpenses,
        actualLeg1TotalProfit: leg1TotalProfit,
        actualLeg1OwnProfit: leg1OwnProfit,
        actualWheelTotalProfit,
        actualWheelOwnProfit,
        actualCashCollected,
        actualReceivablePending,
        actualDaysToCloseLeg1,
        actualDaysToResellIncoming,
        actualTotalWheelDays,
        varianceOwnProfit: variance.varianceOwnProfit,
        varianceTotalProfit: variance.varianceTotalProfit,
        varianceDifference: variance.varianceDifference,
        outcomeNotes: input.outcomeNotes !== undefined
            ? String(input.outcomeNotes).slice(0, 1000)
            : (memory.outcome?.outcomeNotes || ''),
        linkedAt: new Date(),
        linkedBy: actorLabel(user)
    };

    await memory.save();
    return memory.toObject();
}

/**
 * Finds comparable past trade-in decisions (with original projections, reasons and real outcomes)
 * to display inside the trade-in negotiation simulator and expose to AI consultation.
 */
export async function findComparableTradeInMemories(user, query = {}) {
    assertOwnerAccess(user);

    const currency = normalizeCurrency(query.currency || 'ARS');
    const records = await BusinessDecisionMemory.find({
        decisionCategory: 'permuta',
        currency
    })
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

    const criteria = {
        currency,
        outgoingVehicleType: query.outgoingVehicleType || '',
        incomingVehicleType: query.incomingVehicleType || '',
        outgoingBrand: query.outgoingBrand || '',
        outgoingValue: query.outgoingValue,
        incomingResaleGross: query.incomingResaleGross,
        excludeCarId: query.excludeCarId || null,
        includeSameCar: query.includeSameCar === 'true' || query.includeSameCar === true,
        limit: query.limit || 5
    };

    const precedents = rankComparableDecisions(records, criteria);
    const aiContext = buildMemoryContextForAI(precedents, criteria);

    return {
        ok: true,
        currency,
        totalStoredInCurrency: records.length,
        precedents,
        aiContext
    };
}
