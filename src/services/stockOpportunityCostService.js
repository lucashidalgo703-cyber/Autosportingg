// Read-only server service for Stock vehicle 30-day opportunity cost (Intelligence 2.0 - Delivery 1).
// Never mutates database records, respects server permissions on costs & profits,
// and reuses verified CRM models and canonical calculation utilities.

import Car from '../models/Car.js';
import Sale from '../models/Sale.js';
import Reservation from '../models/Reservation.js';
import Quote from '../models/Quote.js';
import CrmSettings from '../models/CrmSettings.js';
import { canReadStockOpportunityCost } from '../utils/adminPermissions.js';
import { stockCurrency, stockOwnership, stockValuation } from '../utils/inventoryStock.js';
import { computeCommissionAmount, computeSaleProfit, normalizeCurrency, roundMoney } from '../utils/saleCommercial.js';
import { calculateVehicleDaysBreakdown, classifyAging } from './stockRotationService.js';
import { resolveOriginForCar } from './tradeInChainService.js';
import {
    calculateStockOpportunityCost,
    DEFAULT_HORIZON_DAYS,
    MIN_COMPARABLE_CASES,
    summarizeComparableOperations
} from '../utils/stockOpportunityCost.js';

const CLOSED_COMPARABLE_SALE_STATUSES = ['entregada', 'pendiente_entrega', 'confirmada'];
const ACTIVE_QUOTE_STATUSES = ['pendiente', 'enviada', 'en_revision', 'aprobada', 'modificada'];

const fail = (message, status = 400) => {
    const err = new Error(message);
    err.status = status;
    throw err;
};

const validObjectId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

async function loadStoredExchangeRate() {
    const settings = await CrmSettings.collection.findOne({}, { projection: { dolarBlueConfig: 1 } });
    const rate = Number(settings?.dolarBlueConfig?.rate);
    return {
        rate: Number.isFinite(rate) && rate > 0 ? rate : null,
        source: typeof settings?.dolarBlueConfig?.source === 'string' ? settings.dolarBlueConfig.source : null,
        lastFetchedAt: settings?.dolarBlueConfig?.lastFetchedAt
            ? new Date(settings.dolarBlueConfig.lastFetchedAt).toISOString()
            : null
    };
}

function resolveSaleCommissionAmount(sale, saleCurrency) {
    const settings = sale?.commissionSettings;
    if (!settings) return { amount: 0, currency: saleCurrency };
    if (settings.mode === 'percent' && settings.percent !== undefined && settings.percent !== null && String(settings.percent).trim() !== '') {
        return {
            amount: computeCommissionAmount(sale.salePrice, settings.percent),
            currency: saleCurrency
        };
    }
    const fixed = Number(settings.extraAmount) || 0;
    return {
        amount: fixed > 0 ? roundMoney(fixed) : 0,
        currency: fixed > 0 ? normalizeCurrency(settings.extraCurrency || saleCurrency) : saleCurrency
    };
}

export async function loadComparableClosedOperations({ targetCurrency, excludeCarId, exchangeRate }) {
    const sales = await Sale.find({
        status: { $in: CLOSED_COMPARABLE_SALE_STATUSES },
        saleCurrency: targetCurrency,
        vehicleId: { $ne: null }
    })
        .select('_id vehicleId status saleDate salePrice saleCurrency exchangeRate saleExpenses commissionSettings')
        .sort({ saleDate: -1 })
        .limit(250)
        .lean();

    if (!sales.length) return [];

    const vehicleIds = [...new Set(sales.map((s) => String(s.vehicleId)).filter((id) => id && id !== String(excludeCarId)))];
    if (!vehicleIds.length) return [];

    const cars = await Car.find({ _id: { $in: vehicleIds } })
        .select('_id vehicleType brand name year price currency purchasePrice purchaseCurrency tradeInOrigin expenses agencyOwned investor jointOwnership origen origin isSharedInvestment consignador consignedBy purchasePaymentState createdAt')
        .lean();
    const carsById = new Map(cars.map((c) => [String(c._id), c]));

    const comparableOps = [];
    for (const sale of sales) {
        const carId = String(sale.vehicleId);
        if (carId === String(excludeCarId)) continue;
        const car = carsById.get(carId);
        if (!car || !car.createdAt || !sale.saleDate) continue;

        const ownership = stockOwnership(car);
        if (!ownership.ownershipKnown || ['consignacion', 'tercero'].includes(ownership.type) || !(ownership.ownPct > 0)) {
            continue;
        }

        const saleRate = Number(sale.exchangeRate) > 0 ? Number(sale.exchangeRate) : exchangeRate;
        const saleCur = normalizeCurrency(sale.saleCurrency || targetCurrency);
        const comm = resolveSaleCommissionAmount(sale, saleCur);

        const profit = computeSaleProfit({
            salePrice: sale.salePrice,
            saleCurrency: saleCur,
            vehicle: car,
            vehicleExpenses: car.expenses || [],
            saleExpenses: sale.saleExpenses || [],
            commissionSettings: sale.commissionSettings,
            commissionAmount: comm.amount,
            commissionCurrency: comm.currency,
            exchangeRate: saleRate,
            investorPercentage: ownership.investorPct
        });

        if (!profit.calculable || profit.acquisitionCost === null || profit.agencyNetProfit === null) {
            continue;
        }

        const totalCost = roundMoney(profit.acquisitionCost + profit.vehicleExpensesTotal);
        if (!(totalCost > 0)) continue;

        const ownCapital = roundMoney(totalCost * (ownership.ownPct / 100));
        if (!(ownCapital > 0)) continue;

        const startMs = new Date(car.createdAt).getTime();
        const endMs = new Date(sale.saleDate).getTime();
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) continue;
        const daysToSell = Math.max(1, Math.round((endMs - startMs) / 86400000));

        comparableOps.push({
            saleId: String(sale._id),
            carId,
            vehicleType: car.vehicleType || 'Auto',
            currency: saleCur,
            saleDate: sale.saleDate,
            daysToSell,
            totalCost,
            ownCapital,
            ownNetProfit: profit.agencyNetProfit,
            salePrice: profit.agreedPrice
        });
    }

    return comparableOps;
}

export async function getVehicleOpportunityCost(user, carId, query = {}) {
    if (!canReadStockOpportunityCost(user)) {
        fail('Acceso denegado: el costo de oportunidad en Stock es exclusivo del propietario.', 403);
    }

    if (!validObjectId(carId)) {
        fail('Vehículo no encontrado.', 404);
    }

    const car = await Car.findById(carId).lean();
    if (!car) {
        fail('Vehículo no encontrado.', 404);
    }

    const now = new Date();
    const [activeReservation, draftSales, activeQuotes, exchangeInfo, legacyOrigin] = await Promise.all([
        Reservation.findOne({
            vehicleId: car._id,
            status: 'activa',
            expiresAt: { $gt: now }
        }).sort({ createdAt: -1 }).lean(),
        Sale.find({
            vehicleId: car._id,
            status: 'borrador'
        }).sort({ updatedAt: -1, createdAt: -1 }).lean(),
        Quote.find({
            vehicleId: car._id,
            status: { $in: ACTIVE_QUOTE_STATUSES },
            validUntil: { $gte: now },
            price: { $gt: 0 }
        }).sort({ issueDate: -1, createdAt: -1 }).limit(1).lean(),
        loadStoredExchangeRate(),
        resolveOriginForCar(car)
    ]);

    const draftSale = draftSales.length === 1 ? draftSales[0] : null;
    const activeQuote = activeQuotes[0] || null;

    // Strict client-offer evidence rule:
    // - Active unexpired Reservation with deposit > 0 => verified client offer ("Oferta vigente")
    // - Unexpired Quote with status === 'aprobada' => verified client offer ("Oferta vigente")
    // - Internal draft Sale without deposit/reservation, or Quote merely sent by the agency => estimation, NOT "Oferta vigente"
    let exitOffer = null;
    if (activeReservation && Number(activeReservation.agreedPrice) > 0 && Number(activeReservation.depositAmount) > 0) {
        exitOffer = {
            price: Number(activeReservation.agreedPrice),
            currency: activeReservation.agreedCurrency,
            sourceType: 'oferta_vigente_reserva',
            isVerifiedOffer: true,
            sourceLabel: 'Oferta vigente (Reserva activa con seña)',
            sourceId: String(activeReservation._id),
            expiresAt: activeReservation.expiresAt,
            tradeInsAmount: 0,
            pendingInstallmentsAmount: 0
        };
    } else if (!draftSale && activeQuote && Number(activeQuote.price) > 0) {
        const qCur = stockCurrency(activeQuote.currency) || stockCurrency(car.currency) || 'ARS';
        const tradeInCur = stockCurrency(activeQuote.tradeIn?.currency) || qCur;
        const tradeInVal = Number(activeQuote.tradeIn?.value) > 0
            ? (tradeInCur === qCur
                ? roundMoney(Number(activeQuote.tradeIn.value))
                : (exchangeInfo.rate > 0
                    ? roundMoney(qCur === 'ARS' ? Number(activeQuote.tradeIn.value) * exchangeInfo.rate : Number(activeQuote.tradeIn.value) / exchangeInfo.rate)
                    : 0))
            : 0;
        const clientApproved = activeQuote.status === 'aprobada';
        exitOffer = {
            price: Number(activeQuote.price),
            currency: qCur,
            sourceType: clientApproved ? 'oferta_vigente_cotizacion_aprobada' : 'estimacion_cotizacion_enviada',
            isVerifiedOffer: clientApproved,
            sourceLabel: clientApproved
                ? `Oferta vigente (Cotización #${activeQuote.quoteNumber || ''} aprobada por cliente)`.trim()
                : `Estimación (Cotización #${activeQuote.quoteNumber || ''} enviada por la agencia — sin oferta vigente del cliente)`.trim(),
            warning: clientApproved
                ? null
                : 'La cotización fue enviada por la agencia pero no registra aceptación vigente del cliente; se muestra como estimación.',
            sourceId: String(activeQuote._id),
            expiresAt: activeQuote.validUntil,
            tradeInsAmount: tradeInVal,
            pendingInstallmentsAmount: 0
        };
    }

    const baseValuation = stockValuation(
        legacyOrigin?.saleId && !car.tradeInOrigin?.saleId ? { ...car, tradeInOrigin: legacyOrigin } : car
    );
    const targetCurrency = normalizeCurrency(
        query.exitCurrency
        || exitOffer?.currency
        || draftSale?.saleCurrency
        || baseValuation.askingCurrency
        || baseValuation.purchaseCurrency
        || 'ARS'
    );

    const closedOps = await loadComparableClosedOperations({
        targetCurrency,
        excludeCarId: car._id,
        exchangeRate: exchangeInfo.rate
    });

    const benchmark = summarizeComparableOperations(closedOps, {
        currency: targetCurrency,
        vehicleType: car.vehicleType || 'Auto',
        targetValue: exitOffer?.price || draftSale?.salePrice || baseValuation.asking || baseValuation.purchase,
        minCases: MIN_COMPARABLE_CASES
    });

    const daysBreakdown = calculateVehicleDaysBreakdown(car, now);
    const agingClass = classifyAging(daysBreakdown.totalDays);

    const horizonDays = query.horizonDays !== undefined && query.horizonDays !== ''
        ? Number(query.horizonDays)
        : DEFAULT_HORIZON_DAYS;

    const analysis = calculateStockOpportunityCost({
        vehicle: car,
        daysBreakdown,
        horizonDays: Number.isFinite(horizonDays) && horizonDays >= 1 && horizonDays <= 365 ? horizonDays : DEFAULT_HORIZON_DAYS,
        exitOffer,
        draftSale,
        exchangeRate: exchangeInfo.rate,
        legacyTradeInOrigin: legacyOrigin,
        comparableBenchmark: benchmark,
        customExitPrice: query.exitPrice !== undefined && query.exitPrice !== '' ? query.exitPrice : null,
        customExitCurrency: query.exitCurrency || null,
        customHoldPrice: query.holdPrice !== undefined && query.holdPrice !== '' ? query.holdPrice : null,
        customReinvestParticipationPct: query.reinvestParticipationPct !== undefined && query.reinvestParticipationPct !== ''
            ? query.reinvestParticipationPct
            : null,
        incrementalHoldingCost: query.holdingCost !== undefined && query.holdingCost !== '' ? Number(query.holdingCost) : null
    });

    if (draftSales.length > 1) {
        analysis.assumptions = [
            ...(analysis.assumptions || []),
            'Advertencia: existen múltiples ventas borrador para esta unidad; no se tomaron gastos ni comisiones de borrador hasta que administración unifique el borrador vigente.'
        ];
    }

    return {
        ok: true,
        vehicle: {
            id: String(car._id),
            brand: car.brand || '',
            name: car.name || '',
            year: car.year || null,
            vehicleType: car.vehicleType || 'Auto',
            plateOrVin: car.plateOrVin || '',
            status: car.status || 'Disponible'
        },
        agingClass,
        exchangeRate: exchangeInfo,
        calculatedAt: now.toISOString(),
        ...analysis
    };
}
