// src/services/postSaleWarrantyService.js
// Servicio de Posventa y Garantías (Intelligence 2.0 - Entrega 6):
// Relaciona reclamos, vencimientos legales/contractuales, reparaciones y responsabilidad con la venta.
// Toda decisión de cobertura corresponde a una persona; el gasto propio aprobado se imputa
// a Rentabilidad una sola vez, aun si se paga después.

import mongoose from 'mongoose';
import PostSaleWarrantyCase from '../models/PostSaleWarrantyCase.js';
import Sale from '../models/Sale.js';
import Car from '../models/Car.js';
import Complaint from '../models/Complaint.js';
import WorkshopOrder from '../models/WorkshopOrder.js';
import Transaction from '../models/Transaction.js';
import {
    canManagePostSaleWarrantyDecision,
    canReadPostSaleWarranty,
    canReadPostSaleWarrantyFinancials,
    canWritePostSaleWarranty
} from '../utils/adminPermissions.js';
import { normalizeCurrency, roundMoney } from '../utils/saleCommercial.js';
import { stockOwnership } from '../utils/inventoryStock.js';
import { CONCRETIZED_SALE_STATUSES } from './tradeInChainService.js';
import { logAudit } from '../utils/auditLogger.js';
import {
    APPROVED_COVERAGE_DECISIONS,
    COVERAGE_DECISION_LABELS,
    HUMAN_DECISION_DISCLAIMER,
    LEGAL_WARRANTY_REFERENCES,
    PAYMENT_STATUS_LABELS,
    RESPONSIBILITY_LABELS,
    computePostSaleWarrantyImpactForSale,
    computeRepairDays,
    computeWarrantyCostAllocation,
    computeWarrantyTimeline
} from '../utils/postSaleWarranty.js';

const fail = (message, status = 400) => {
    const err = new Error(message);
    err.status = status;
    throw err;
};

const validId = v => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v);
const idOf = v => String(v?._id || v || '');
const actorLabel = user => String(user?.name || user?.username || user?.email || 'Admin').slice(0, 160);
const actorId = user => (mongoose.isValidObjectId(user?.id || user?._id || user?.userId) ? (user.id || user._id || user.userId) : null);

function resolveVehicleAgencyPct(car) {
    if (!car) return 100;
    const ownership = stockOwnership(car);
    return Number.isFinite(ownership.ownPct) ? ownership.ownPct : 100;
}

function serializeCase(doc, { canViewFinancials, referenceDate = new Date() }) {
    const timeline = computeWarrantyTimeline({
        deliveryDate: doc.deliveryDate,
        vehicleCondition: doc.vehicleCondition,
        contractualWarrantyMonths: doc.contractualWarrantyMonths,
        repairs: doc.repairs || [],
        reportedAt: doc.reportedAt,
        referenceDate
    });

    const repairs = (doc.repairs || []).map(rep => ({
        _id: idOf(rep),
        workshopOrderId: rep.workshopOrderId ? idOf(rep.workshopOrderId) : null,
        providerName: rep.providerName || '',
        description: rep.description || '',
        admittedAt: rep.admittedAt,
        deliveredAt: rep.deliveredAt || null,
        daysInRepair: computeRepairDays(rep, referenceDate.toISOString().slice(0, 10)),
        ...(canViewFinancials
            ? {
                repairCost: roundMoney(Number(rep.repairCost) || 0),
                freightCost: roundMoney(Number(rep.freightCost) || 0),
                currency: normalizeCurrency(rep.currency || doc.financialImpact?.currency || 'ARS')
            }
            : {})
    }));

    const saleObj = doc.saleId && typeof doc.saleId === 'object' ? doc.saleId : null;
    const carObj = doc.vehicleId && typeof doc.vehicleId === 'object' ? doc.vehicleId : null;
    const clientObj = doc.clientId && typeof doc.clientId === 'object' ? doc.clientId : null;
    const complaintObj = doc.complaintId && typeof doc.complaintId === 'object' ? doc.complaintId : null;

    return {
        _id: idOf(doc),
        saleId: saleObj ? idOf(saleObj) : (doc.saleId ? String(doc.saleId) : null),
        sale: saleObj ? {
            _id: idOf(saleObj),
            status: saleObj.status,
            saleDate: saleObj.saleDate,
            actualDeliveryDate: saleObj.actualDeliveryDate || null,
            saleCurrency: saleObj.saleCurrency
        } : null,
        vehicleId: carObj ? idOf(carObj) : (doc.vehicleId ? String(doc.vehicleId) : null),
        vehicle: carObj ? {
            _id: idOf(carObj),
            label: [carObj.brand, carObj.name, carObj.year].filter(Boolean).join(' '),
            plateOrVin: carObj.plateOrVin || '',
            condition: carObj.condition || 'Usado'
        } : null,
        clientId: clientObj ? idOf(clientObj) : (doc.clientId ? String(doc.clientId) : null),
        client: clientObj ? {
            _id: idOf(clientObj),
            name: clientObj.fullName || clientObj.firstName || 'Cliente'
        } : null,
        complaintId: complaintObj ? idOf(complaintObj) : (doc.complaintId ? String(doc.complaintId) : null),
        complaint: complaintObj ? {
            _id: idOf(complaintObj),
            title: complaintObj.title,
            status: complaintObj.status,
            type: complaintObj.type,
            priority: complaintObj.priority
        } : null,
        workshopOrderId: doc.workshopOrderId ? idOf(doc.workshopOrderId) : null,
        title: doc.title,
        description: doc.description || '',
        defectCategory: doc.defectCategory,
        reportedAt: doc.reportedAt,
        vehicleCondition: doc.vehicleCondition,
        deliveryDate: doc.deliveryDate,
        contractualWarrantyMonths: doc.contractualWarrantyMonths || 0,
        timeline,
        repairs,
        coverageDecision: doc.coverageDecision,
        coverageDecisionLabel: COVERAGE_DECISION_LABELS[doc.coverageDecision] || doc.coverageDecision,
        coverageDecidedBy: doc.coverageDecidedBy || '',
        coverageDecidedAt: doc.coverageDecidedAt || null,
        coverageDecisionReason: doc.coverageDecisionReason || '',
        responsibility: doc.responsibility,
        responsibilityLabel: RESPONSIBILITY_LABELS[doc.responsibility] || doc.responsibility,
        agencyCostSharePct: canViewFinancials ? (doc.agencyCostSharePct ?? 0) : null,
        responsibilityNotes: doc.responsibilityNotes || '',
        financialImpact: canViewFinancials
            ? {
                ...(doc.financialImpact || {}),
                paymentStatusLabel: PAYMENT_STATUS_LABELS[doc.financialImpact?.paymentStatus || 'no_aplica']
            }
            : null,
        financialsRedacted: !canViewFinancials,
        status: doc.status,
        auditLog: doc.auditLog || [],
        createdBy: doc.createdBy || '',
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt
    };
}

/**
 * Crea un caso de posventa/garantía vinculado a una venta concretada.
 * Siempre nace en `pendiente_decision` (la decisión de cobertura la toma una persona explícitamente).
 */
export async function createPostSaleWarrantyCase(user, input = {}) {
    if (!canWritePostSaleWarranty(user)) {
        fail('Acceso denegado: no tenés permiso para registrar casos de posventa y garantía.', 403);
    }
    if (!input || typeof input !== 'object') fail('Ingresá los datos del caso de posventa.');

    const saleId = String(input.saleId || '').trim();
    if (!validId(saleId)) fail('Seleccioná una venta válida.');
    const sale = await Sale.findById(saleId).lean();
    if (!sale) fail('Venta no encontrada.', 404);
    if (!CONCRETIZED_SALE_STATUSES.includes(sale.status)) {
        fail(`Solo se pueden registrar garantías sobre ventas confirmadas o entregadas (estado actual: ${sale.status}).`, 409);
    }

    const title = String(input.title || '').trim();
    if (title.length < 3 || title.length > 200) fail('Ingresá un título descriptivo (entre 3 y 200 caracteres).');

    const car = sale.vehicleId ? await Car.findById(sale.vehicleId).lean() : null;
    const complaintId = input.complaintId && validId(String(input.complaintId)) ? String(input.complaintId) : null;
    if (complaintId && !await Complaint.exists({ _id: complaintId })) {
        fail('El reclamo vinculado no existe.', 404);
    }
    const workshopOrderId = input.workshopOrderId && validId(String(input.workshopOrderId)) ? String(input.workshopOrderId) : null;
    if (workshopOrderId && !await WorkshopOrder.exists({ _id: workshopOrderId })) {
        fail('La orden de taller vinculada no existe.', 404);
    }

    const deliveryDate = input.deliveryDate
        ? new Date(input.deliveryDate)
        : (sale.actualDeliveryDate || sale.saleDate || null);
    if (deliveryDate && !Number.isFinite(deliveryDate.getTime())) fail('Fecha de entrega inválida.');

    const reportedAt = input.reportedAt ? new Date(input.reportedAt) : new Date();
    if (!Number.isFinite(reportedAt.getTime())) fail('Fecha de reclamo inválida.');

    const isNew = String(input.vehicleCondition || car?.condition || 'Usado').toLowerCase().includes('0');
    const vehicleCondition = isNew ? '0km' : 'Usado';
    const contractualWarrantyMonths = Math.max(0, Math.min(60, Number(input.contractualWarrantyMonths) || 0));
    const currency = normalizeCurrency(input.currency || sale.saleCurrency || 'ARS');

    const doc = await PostSaleWarrantyCase.create({
        saleId: sale._id,
        vehicleId: sale.vehicleId || null,
        clientId: sale.clientId || null,
        complaintId,
        workshopOrderId,
        title,
        description: String(input.description || '').trim().slice(0, 2000),
        defectCategory: ['mecanico', 'electrico', 'documentacion', 'estetica', 'traslado_garantia', 'otro'].includes(input.defectCategory)
            ? input.defectCategory
            : 'mecanico',
        reportedAt,
        vehicleCondition,
        deliveryDate,
        contractualWarrantyMonths,
        coverageDecision: 'pendiente_decision',
        responsibility: 'pendiente_definicion',
        agencyCostSharePct: 0,
        financialImpact: {
            currency,
            totalApprovedCost: 0,
            ownCostAmount: 0,
            partnerCostAmount: 0,
            thirdPartyCostAmount: 0,
            paymentStatus: 'no_aplica',
            paidAmount: 0,
            accruedInProfitability: false
        },
        status: 'abierto',
        createdBy: actorLabel(user),
        createdById: actorId(user),
        auditLog: [{
            at: new Date(),
            user: actorLabel(user),
            action: 'CASO_CREADO',
            details: `Caso de posventa/garantía creado sobre venta ${sale._id}. Cobertura pendiente de decisión humana.`
        }]
    });

    try {
        await logAudit({
            req: { user },
            action: 'POSVENTA_GARANTIA_CREADA',
            module: 'postventa',
            entityType: 'PostSaleWarrantyCase',
            entityId: doc._id,
            entityLabel: doc.title,
            description: `Caso de posventa/garantía registrado sobre venta ${sale._id}.`,
            metadata: { saleId: String(sale._id), complaintId }
        });
    } catch { /* non-blocking */ }

    const populated = await PostSaleWarrantyCase.findById(doc._id)
        .populate('saleId', 'status saleDate actualDeliveryDate saleCurrency')
        .populate('vehicleId', 'brand name year plateOrVin condition')
        .populate('clientId', 'fullName firstName')
        .populate('complaintId', 'title status type priority')
        .lean();

    return {
        ok: true,
        warrantyCase: serializeCase(populated, { canViewFinancials: canReadPostSaleWarrantyFinancials(user) })
    };
}

/**
 * Registra la decisión HUMANA de cobertura y responsabilidad económica.
 * Si aprueba cobertura con costo propio > 0, imputa el gasto propio a Rentabilidad
 * inmediatamente (devengado, aun si se paga después).
 */
export async function decidePostSaleWarrantyCoverage(user, caseId, input = {}) {
    if (!canManagePostSaleWarrantyDecision(user)) {
        fail('Acceso denegado: la decisión de cobertura y responsabilidad de garantías está reservada a Dirección/Administración.', 403);
    }
    if (!validId(caseId)) fail('Caso de garantía no encontrado.', 404);

    const doc = await PostSaleWarrantyCase.findById(caseId);
    if (!doc) fail('Caso de garantía no encontrado.', 404);

    const coverageDecision = String(input.coverageDecision || '').trim();
    if (!['cubierta_total', 'cubierta_parcial', 'cortesia_comercial', 'rechazada'].includes(coverageDecision)) {
        fail('Seleccioná una decisión humana válida: cubierta total, cubierta parcial, cortesía comercial o rechazada.');
    }

    const reason = String(input.reason || input.coverageDecisionReason || '').trim();
    if (reason.length < 3 || reason.length > 1000) {
        fail('Indicá el motivo de la decisión de cobertura (entre 3 y 1000 caracteres).');
    }

    const responsibility = String(input.responsibility || (coverageDecision === 'rechazada' ? 'cliente' : 'agencia')).trim();
    if (!['pendiente_definicion', 'agencia', 'compartida_socio', 'proveedor', 'cliente'].includes(responsibility)) {
        fail('Seleccioná una responsabilidad válida (agencia, compartida con socio, proveedor o cliente).');
    }

    const car = doc.vehicleId ? await Car.findById(doc.vehicleId).lean() : null;
    const vehicleAgencyPct = resolveVehicleAgencyPct(car);

    const repairsTotal = roundMoney((doc.repairs || []).reduce((sum, r) => sum + (Number(r.repairCost) || 0) + (Number(r.freightCost) || 0), 0));
    const totalApprovedCost = input.totalApprovedCost !== undefined && input.totalApprovedCost !== null && String(input.totalApprovedCost).trim() !== ''
        ? roundMoney(Number(input.totalApprovedCost))
        : repairsTotal;
    if (!Number.isFinite(totalApprovedCost) || totalApprovedCost < 0) {
        fail('Ingresá un importe aprobado válido mayor o igual a cero.');
    }

    const currency = normalizeCurrency(input.currency || doc.financialImpact?.currency || 'ARS');
    const allocation = computeWarrantyCostAllocation({
        coverageDecision,
        responsibility,
        totalApprovedCost,
        agencyCostSharePct: input.agencyCostSharePct,
        vehicleAgencyPct
    });

    const previousPaidAmount = roundMoney(Number(doc.financialImpact?.paidAmount) || 0);
    const nextPaymentStatus = !allocation.accruedInProfitability
        ? 'no_aplica'
        : previousPaidAmount >= allocation.ownCostAmount && allocation.ownCostAmount > 0
            ? 'pagado'
            : previousPaidAmount > 0
                ? 'parcialmente_pagado'
                : 'pendiente_pago';

    doc.coverageDecision = coverageDecision;
    doc.coverageDecidedBy = actorLabel(user);
    doc.coverageDecidedById = actorId(user);
    doc.coverageDecidedAt = new Date();
    doc.coverageDecisionReason = reason;
    doc.responsibility = responsibility;
    doc.agencyCostSharePct = allocation.agencyCostSharePct;
    doc.responsibilityNotes = String(input.responsibilityNotes || doc.responsibilityNotes || '').trim().slice(0, 1000);
    doc.financialImpact = {
        ...doc.financialImpact?.toObject?.(),
        currency,
        totalApprovedCost: allocation.totalApprovedCost,
        ownCostAmount: allocation.ownCostAmount,
        partnerCostAmount: allocation.partnerCostAmount,
        thirdPartyCostAmount: allocation.thirdPartyCostAmount,
        paymentStatus: nextPaymentStatus,
        paidAmount: previousPaidAmount,
        paidAt: doc.financialImpact?.paidAt || null,
        linkedTransactionId: doc.financialImpact?.linkedTransactionId || null,
        linkedSaleExpenseId: input.linkedSaleExpenseId !== undefined ? (input.linkedSaleExpenseId || null) : (doc.financialImpact?.linkedSaleExpenseId || null),
        linkedCarExpenseConcept: input.linkedCarExpenseConcept !== undefined ? (input.linkedCarExpenseConcept || null) : (doc.financialImpact?.linkedCarExpenseConcept || null),
        accruedInProfitability: allocation.accruedInProfitability
    };
    if (coverageDecision === 'rechazada' && doc.status === 'abierto') {
        doc.status = 'cerrado';
    }
    doc.auditLog.push({
        at: new Date(),
        user: actorLabel(user),
        action: 'DECISION_COBERTURA',
        details: `Decisión humana: ${COVERAGE_DECISION_LABELS[coverageDecision]} · Responsabilidad: ${RESPONSIBILITY_LABELS[responsibility]} · Gasto propio devengado: ${currency} ${allocation.ownCostAmount}. Motivo: ${reason}`
    });

    await doc.save();

    const populated = await PostSaleWarrantyCase.findById(doc._id)
        .populate('saleId', 'status saleDate actualDeliveryDate saleCurrency')
        .populate('vehicleId', 'brand name year plateOrVin condition')
        .populate('clientId', 'fullName firstName')
        .populate('complaintId', 'title status type priority')
        .lean();

    return {
        ok: true,
        warrantyCase: serializeCase(populated, { canViewFinancials: canReadPostSaleWarrantyFinancials(user) })
    };
}

/**
 * Agrega una reparación (o vincula una WorkshopOrder) al caso de garantía,
 * actualizando los días de privación de uso (prolongación Art. 16 Ley 24.240).
 */
export async function addPostSaleWarrantyRepair(user, caseId, input = {}) {
    if (!canWritePostSaleWarranty(user)) {
        fail('Acceso denegado: no tenés permiso para registrar reparaciones de garantía.', 403);
    }
    if (!validId(caseId)) fail('Caso de garantía no encontrado.', 404);

    const doc = await PostSaleWarrantyCase.findById(caseId);
    if (!doc) fail('Caso de garantía no encontrado.', 404);

    const description = String(input.description || '').trim();
    if (description.length < 3) fail('Describí el trabajo de reparación.');

    const admittedAt = input.admittedAt ? new Date(input.admittedAt) : new Date();
    if (!Number.isFinite(admittedAt.getTime())) fail('Fecha de ingreso a reparación inválida.');
    const deliveredAt = input.deliveredAt ? new Date(input.deliveredAt) : null;
    if (deliveredAt && !Number.isFinite(deliveredAt.getTime())) fail('Fecha de entrega de reparación inválida.');

    const workshopOrderId = input.workshopOrderId && validId(String(input.workshopOrderId)) ? String(input.workshopOrderId) : null;
    if (workshopOrderId && !await WorkshopOrder.exists({ _id: workshopOrderId })) {
        fail('Orden de taller no encontrada.', 404);
    }

    const repairCost = Math.max(0, roundMoney(Number(input.repairCost) || 0));
    const freightCost = Math.max(0, roundMoney(Number(input.freightCost) || 0));
    const daysInRepair = input.daysInRepair !== undefined && input.daysInRepair !== ''
        ? Math.max(0, Math.round(Number(input.daysInRepair) || 0))
        : computeRepairDays({ admittedAt, deliveredAt }, new Date().toISOString().slice(0, 10));

    doc.repairs.push({
        workshopOrderId,
        providerName: String(input.providerName || '').trim().slice(0, 160),
        description: description.slice(0, 500),
        admittedAt,
        deliveredAt,
        daysInRepair,
        repairCost,
        freightCost,
        currency: normalizeCurrency(input.currency || doc.financialImpact?.currency || 'ARS')
    });
    if (workshopOrderId && !doc.workshopOrderId) doc.workshopOrderId = workshopOrderId;
    if (doc.status === 'abierto') doc.status = 'en_reparacion';

    doc.auditLog.push({
        at: new Date(),
        user: actorLabel(user),
        action: 'REPARACION_REGISTRADA',
        details: `Reparación registrada: "${description}" (${daysInRepair} días en taller · prolongación Art. 16 Ley 24.240).`
    });

    await doc.save();

    const populated = await PostSaleWarrantyCase.findById(doc._id)
        .populate('saleId', 'status saleDate actualDeliveryDate saleCurrency')
        .populate('vehicleId', 'brand name year plateOrVin condition')
        .populate('clientId', 'fullName firstName')
        .populate('complaintId', 'title status type priority')
        .lean();

    return {
        ok: true,
        warrantyCase: serializeCase(populated, { canViewFinancials: canReadPostSaleWarrantyFinancials(user) })
    };
}

/**
 * Registra el pago posterior (total o parcial) de un gasto de garantía ya devengado en Rentabilidad.
 * Nunca duplica el gasto en Rentabilidad: solo actualiza paymentStatus y el vínculo al egreso/gasto.
 */
export async function recordPostSaleWarrantyPayment(user, caseId, input = {}) {
    if (!canManagePostSaleWarrantyDecision(user)) {
        fail('Acceso denegado: el registro de pagos de garantía está reservado a Dirección/Administración.', 403);
    }
    if (!validId(caseId)) fail('Caso de garantía no encontrado.', 404);

    const doc = await PostSaleWarrantyCase.findById(caseId);
    if (!doc) fail('Caso de garantía no encontrado.', 404);
    if (!APPROVED_COVERAGE_DECISIONS.includes(doc.coverageDecision) || !(doc.financialImpact?.ownCostAmount > 0)) {
        fail('Este caso no tiene un gasto propio aprobado pendiente de pago.', 409);
    }

    let linkedTx = null;
    if (input.linkedTransactionId) {
        if (!validId(String(input.linkedTransactionId))) fail('ID de movimiento de Caja inválido.');
        linkedTx = await Transaction.findById(input.linkedTransactionId).lean();
        if (!linkedTx) fail('Movimiento de Caja vinculado no encontrado.', 404);
    }

    const ownTotal = roundMoney(Number(doc.financialImpact.ownCostAmount) || 0);
    const paidAmount = input.paidAmount !== undefined && input.paidAmount !== ''
        ? roundMoney(Number(input.paidAmount))
        : (linkedTx ? roundMoney(Number(linkedTx.amount) || ownTotal) : ownTotal);
    if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
        fail('Ingresá un importe pagado mayor a cero.');
    }

    const clampedPaid = Math.min(ownTotal, paidAmount);
    const paymentStatus = clampedPaid >= ownTotal ? 'pagado' : 'parcialmente_pagado';
    const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
    if (!Number.isFinite(paidAt.getTime())) fail('Fecha de pago inválida.');

    doc.financialImpact.paidAmount = clampedPaid;
    doc.financialImpact.paymentStatus = paymentStatus;
    doc.financialImpact.paidAt = paidAt;
    if (linkedTx) doc.financialImpact.linkedTransactionId = linkedTx._id;
    if (input.linkedSaleExpenseId !== undefined) doc.financialImpact.linkedSaleExpenseId = input.linkedSaleExpenseId || null;
    if (input.linkedCarExpenseConcept !== undefined) doc.financialImpact.linkedCarExpenseConcept = input.linkedCarExpenseConcept || null;
    if (paymentStatus === 'pagado' && doc.status !== 'cerrado') doc.status = 'resuelto';

    doc.auditLog.push({
        at: new Date(),
        user: actorLabel(user),
        action: 'PAGO_POSTERIOR_VINCULADO',
        details: `Pago posterior registrado (${doc.financialImpact.currency} ${clampedPaid}, estado ${paymentStatus})${linkedTx ? ` vinculado al egreso ${linkedTx._id}` : ''}. El gasto propio permanece imputado una sola vez en Rentabilidad.`
    });

    await doc.save();

    const populated = await PostSaleWarrantyCase.findById(doc._id)
        .populate('saleId', 'status saleDate actualDeliveryDate saleCurrency')
        .populate('vehicleId', 'brand name year plateOrVin condition')
        .populate('clientId', 'fullName firstName')
        .populate('complaintId', 'title status type priority')
        .lean();

    return {
        ok: true,
        warrantyCase: serializeCase(populated, { canViewFinancials: canReadPostSaleWarrantyFinancials(user) })
    };
}

/**
 * Lista todos los casos de posventa/garantía con resumen ejecutivo y referencias legales.
 */
export async function listPostSaleWarrantyCases(user, query = {}) {
    if (!canReadPostSaleWarranty(user)) {
        fail('Acceso denegado: no tenés permiso para consultar posventa y garantías.', 403);
    }

    const canViewFinancials = canReadPostSaleWarrantyFinancials(user);
    const filter = {};
    if (query.saleId && validId(String(query.saleId))) filter.saleId = query.saleId;
    if (['abierto', 'en_reparacion', 'resuelto', 'cerrado'].includes(query.status)) filter.status = query.status;
    if (Object.hasOwn(COVERAGE_DECISION_LABELS, query.coverageDecision)) filter.coverageDecision = query.coverageDecision;

    const docs = await PostSaleWarrantyCase.find(filter)
        .populate('saleId', 'status saleDate actualDeliveryDate saleCurrency')
        .populate('vehicleId', 'brand name year plateOrVin condition')
        .populate('clientId', 'fullName firstName')
        .populate('complaintId', 'title status type priority')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

    const referenceDate = query.referenceDate ? new Date(query.referenceDate) : new Date();
    const cases = docs.map(d => serializeCase(d, { canViewFinancials, referenceDate }));

    const summary = {
        totalCases: cases.length,
        pendingHumanDecision: cases.filter(c => c.coverageDecision === 'pendiente_decision').length,
        withinLegalWarranty: cases.filter(c => c.timeline.withinLegalWarrantyAtReference === true).length,
        expiringSoon: cases.filter(c => c.timeline.status === 'por_vencer').length,
        activeRepairs: cases.filter(c => c.status === 'en_reparacion').length,
        ...(canViewFinancials ? {
            accruedOwnExpenseByCurrency: {
                ARS: roundMoney(cases.filter(c => c.financialImpact?.accruedInProfitability && c.financialImpact.currency === 'ARS').reduce((s, c) => s + (c.financialImpact.ownCostAmount || 0), 0)),
                USD: roundMoney(cases.filter(c => c.financialImpact?.accruedInProfitability && c.financialImpact.currency === 'USD').reduce((s, c) => s + (c.financialImpact.ownCostAmount || 0), 0))
            },
            pendingPaymentOwnExpenseByCurrency: {
                ARS: roundMoney(cases.filter(c => c.financialImpact?.accruedInProfitability && c.financialImpact.currency === 'ARS' && c.financialImpact.paymentStatus !== 'pagado').reduce((s, c) => s + Math.max(0, (c.financialImpact.ownCostAmount || 0) - (c.financialImpact.paidAmount || 0)), 0)),
                USD: roundMoney(cases.filter(c => c.financialImpact?.accruedInProfitability && c.financialImpact.currency === 'USD' && c.financialImpact.paymentStatus !== 'pagado').reduce((s, c) => s + Math.max(0, (c.financialImpact.ownCostAmount || 0) - (c.financialImpact.paidAmount || 0)), 0))
            }
        } : {})
    };

    return {
        ok: true,
        canViewFinancials,
        canDecideCoverage: canManagePostSaleWarrantyDecision(user),
        legalReferences: LEGAL_WARRANTY_REFERENCES,
        humanDecisionNotice: HUMAN_DECISION_DISCLAIMER,
        summary,
        cases
    };
}

/**
 * Ficha integral de garantía para una venta específica:
 * vencimientos legales, reclamos vinculados, casos de garantía e impacto único en Rentabilidad.
 */
export async function getSalePostSaleWarrantyDossier(user, saleId, query = {}) {
    if (!canReadPostSaleWarranty(user)) {
        fail('Acceso denegado: no tenés permiso para consultar posventa y garantías.', 403);
    }
    if (!validId(saleId)) fail('Venta no encontrada.', 404);

    const sale = await Sale.findById(saleId).lean();
    if (!sale) fail('Venta no encontrada.', 404);

    const canViewFinancials = canReadPostSaleWarrantyFinancials(user);
    const referenceDate = query.referenceDate ? new Date(query.referenceDate) : new Date();

    const [car, complaints, rawCases] = await Promise.all([
        sale.vehicleId ? Car.findById(sale.vehicleId).lean() : null,
        Complaint.find({ saleId: sale._id }).sort({ createdAt: -1 }).lean(),
        PostSaleWarrantyCase.find({ saleId: sale._id })
            .populate('saleId', 'status saleDate actualDeliveryDate saleCurrency')
            .populate('vehicleId', 'brand name year plateOrVin condition')
            .populate('clientId', 'fullName firstName')
            .populate('complaintId', 'title status type priority')
            .sort({ createdAt: -1 })
            .lean()
    ]);

    const allRepairs = rawCases.flatMap(c => c.repairs || []);
    const saleTimeline = computeWarrantyTimeline({
        deliveryDate: sale.actualDeliveryDate || sale.saleDate,
        vehicleCondition: car?.condition || 'Usado',
        contractualWarrantyMonths: Math.max(0, ...rawCases.map(c => Number(c.contractualWarrantyMonths) || 0)),
        repairs: allRepairs,
        referenceDate
    });

    const cases = rawCases.map(d => serializeCase(d, { canViewFinancials, referenceDate }));

    const profitabilityImpact = canViewFinancials
        ? computePostSaleWarrantyImpactForSale({
            warrantyCases: rawCases,
            saleExpenses: sale.saleExpenses || [],
            vehicleExpenses: car?.expenses || [],
            saleCurrency: sale.saleCurrency || 'ARS',
            exchangeRate: sale.exchangeRate || null
        })
        : null;

    return {
        ok: true,
        saleId: String(sale._id),
        saleStatus: sale.status,
        canViewFinancials,
        canDecideCoverage: canManagePostSaleWarrantyDecision(user),
        timeline: saleTimeline,
        linkedComplaints: complaints.map(c => ({
            _id: String(c._id),
            title: c.title,
            status: c.status,
            type: c.type,
            priority: c.priority,
            createdAt: c.createdAt
        })),
        cases,
        profitabilityImpact
    };
}
