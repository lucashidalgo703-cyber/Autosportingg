// src/utils/postSaleWarranty.js
// Reglas puras de Posventa y Garantías (Intelligence 2.0 - Entrega 6).
// - Referencias legales argentinas verificadas (Ley 24.240 Arts. 11 y 16; CCCN Arts. 1054 y 1055 inc. b).
// - Cálculo de vencimientos y prolongación por días de privación de uso en taller.
// - Imputación a Rentabilidad del gasto propio UNA SOLA VEZ, devengado aun si se paga después,
//   con deduplicación estricta frente a saleExpenses y car.expenses.
// - Nunca decide automáticamente cobertura: toda decisión corresponde a una persona.

import { normalizeCurrency, roundMoney } from './saleCommercial.js';

const DAY_MS = 86_400_000;

export const APPROVED_COVERAGE_DECISIONS = ['cubierta_total', 'cubierta_parcial', 'cortesia_comercial'];

export const COVERAGE_DECISION_LABELS = {
    pendiente_decision: 'Pendiente de decisión humana',
    cubierta_total: 'Cubierta total (garantía)',
    cubierta_parcial: 'Cubierta parcial',
    cortesia_comercial: 'Cortesía comercial',
    rechazada: 'Rechazada (sin cobertura)'
};

export const RESPONSIBILITY_LABELS = {
    pendiente_definicion: 'Pendiente de definición',
    agencia: 'AutoSporting (100%)',
    compartida_socio: 'Compartida con socio',
    proveedor: 'Proveedor / taller tercero',
    cliente: 'Cliente / comprador'
};

export const PAYMENT_STATUS_LABELS = {
    no_aplica: 'No aplica',
    pendiente_pago: 'Pendiente de pago (devengado)',
    parcialmente_pagado: 'Parcialmente pagado',
    pagado: 'Pagado'
};

export const LEGAL_WARRANTY_REFERENCES = [
    {
        norm: 'Ley N° 24.240 (Defensa del Consumidor), Art. 11 (t.o. Ley 26.361, B.O. 07/04/2008)',
        rule: 'Garantía legal mínima de 3 meses para bienes muebles usados y 6 meses para bienes nuevos (0 km) a partir de la entrega. Las partes pueden pactar un plazo mayor, nunca menor. Los gastos de traslado, flete y seguro al taller corren por cuenta del responsable de la garantía.'
    },
    {
        norm: 'Ley N° 24.240, Art. 16 (Prolongación del plazo de garantía)',
        rule: 'El tiempo durante el cual el consumidor está privado del uso del vehículo por cualquier causa relacionada con su reparación en garantía se computa como prolongación del plazo de garantía legal.'
    },
    {
        norm: 'Código Civil y Comercial de la Nación (Ley 26.994), Arts. 1054 y 1055 inc. b)',
        rule: 'Para defectos ocultos en cosas muebles, la responsabilidad caduca a los 6 meses desde la recepción o puesta en funcionamiento y el adquirente tiene 60 días desde que se manifiesta el defecto para denunciarlo expresamente (salvo conocimiento del enajenante).'
    }
];

export const HUMAN_DECISION_DISCLAIMER = 'Los plazos legales son una referencia orientativa basada en normativa argentina vigente y no constituyen dictamen jurídico. La aprobación, cobertura parcial, cortesía o rechazo corresponde siempre a una persona.';

const toIsoDate = (value) => {
    if (!value) return null;
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
};

export function addCalendarMonthsIso(isoDate, months) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
    const [y, m, d] = isoDate.split('-').map(Number);
    const targetMonthIndex = (m - 1) + months;
    const targetYear = y + Math.floor(targetMonthIndex / 12);
    const targetMonth = ((targetMonthIndex % 12) + 12) % 12; // 0..11
    const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(d, lastDayOfTargetMonth);
    return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function addDaysIso(isoDate, days) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
    const ms = Date.parse(`${isoDate}T00:00:00Z`);
    if (!Number.isFinite(ms)) return null;
    return new Date(ms + Math.round(days) * DAY_MS).toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso, toIso) {
    if (!fromIso || !toIso) return null;
    const a = Date.parse(`${fromIso}T00:00:00Z`);
    const b = Date.parse(`${toIso}T00:00:00Z`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return Math.round((b - a) / DAY_MS);
}

export function formatDateAr(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

export function computeRepairDays(repair, referenceIso) {
    if (!repair) return 0;
    const explicit = Number(repair.daysInRepair);
    if (Number.isFinite(explicit) && explicit > 0) return Math.round(explicit);
    const start = toIsoDate(repair.admittedAt);
    const end = toIsoDate(repair.deliveredAt) || referenceIso;
    if (!start || !end) return 0;
    return Math.max(0, diffDaysIso(start, end) ?? 0);
}

/**
 * Calcula los vencimientos orientativos de garantía legal (Ley 24.240 Art. 11 y Art. 16)
 * y vicios ocultos (CCCN Art. 1055 inc. b). Nunca aprueba ni rechaza automáticamente cobertura.
 */
export function computeWarrantyTimeline({
    deliveryDate,
    vehicleCondition = 'Usado',
    contractualWarrantyMonths = 0,
    repairs = [],
    reportedAt = null,
    referenceDate = new Date()
} = {}) {
    const refIso = toIsoDate(referenceDate) || new Date().toISOString().slice(0, 10);
    const deliveryIso = toIsoDate(deliveryDate);
    const reportedIso = toIsoDate(reportedAt);
    const isNew = String(vehicleCondition || '').toLowerCase().includes('0') || String(vehicleCondition || '').toLowerCase().includes('nuevo');
    const legalMinMonths = isNew ? 6 : 3;
    const contractualMonths = Math.max(0, Number(contractualWarrantyMonths) || 0);
    const effectiveMonths = Math.max(legalMinMonths, contractualMonths);
    const contractualIgnoredBecauseShorter = contractualMonths > 0 && contractualMonths < legalMinMonths;

    const totalRepairSuspensionDays = (Array.isArray(repairs) ? repairs : [])
        .reduce((sum, rep) => sum + computeRepairDays(rep, refIso), 0);

    if (!deliveryIso) {
        return {
            status: 'sin_fecha_entrega',
            statusLabel: 'Sin fecha de entrega registrada (vencimiento indeterminado)',
            vehicleCondition: isNew ? '0km' : 'Usado',
            legalMinMonths,
            effectiveMonths,
            contractualIgnoredBecauseShorter,
            deliveryDate: null,
            deliveryDateAr: null,
            legalBaseExpiryDate: null,
            legalBaseExpiryDateAr: null,
            repairSuspensionDays: totalRepairSuspensionDays,
            extendedExpiryDate: null,
            extendedExpiryDateAr: null,
            hiddenDefectExpiryDate: null,
            hiddenDefectExpiryDateAr: null,
            withinLegalWarrantyAtReference: null,
            withinLegalWarrantyAtReport: null,
            daysRemaining: null,
            legalReferences: LEGAL_WARRANTY_REFERENCES,
            humanDecisionNotice: HUMAN_DECISION_DISCLAIMER
        };
    }

    const legalBaseExpiryDate = addCalendarMonthsIso(deliveryIso, effectiveMonths);
    const extendedExpiryDate = addDaysIso(legalBaseExpiryDate, totalRepairSuspensionDays);
    const hiddenDefectExpiryDate = addCalendarMonthsIso(deliveryIso, 6);
    const daysRemaining = diffDaysIso(refIso, extendedExpiryDate);
    const withinLegalWarrantyAtReference = daysRemaining >= 0;
    const withinLegalWarrantyAtReport = reportedIso ? (reportedIso <= extendedExpiryDate) : null;

    let status = withinLegalWarrantyAtReference ? 'vigente_plazo_legal' : 'vencida_plazo_legal';
    let statusLabel = withinLegalWarrantyAtReference
        ? `Dentro de plazo legal (${daysRemaining} días restantes · orientativo)`
        : `Plazo legal vencido hace ${Math.abs(daysRemaining)} días (orientativo)`;

    if (withinLegalWarrantyAtReference && daysRemaining <= 15) {
        status = 'por_vencer';
        statusLabel = `Garantía legal por vencer (${daysRemaining} días restantes · orientativo)`;
    }

    return {
        status,
        statusLabel,
        vehicleCondition: isNew ? '0km' : 'Usado',
        legalMinMonths,
        effectiveMonths,
        contractualIgnoredBecauseShorter,
        deliveryDate: deliveryIso,
        deliveryDateAr: formatDateAr(deliveryIso),
        legalBaseExpiryDate,
        legalBaseExpiryDateAr: formatDateAr(legalBaseExpiryDate),
        repairSuspensionDays: totalRepairSuspensionDays,
        extendedExpiryDate,
        extendedExpiryDateAr: formatDateAr(extendedExpiryDate),
        hiddenDefectExpiryDate,
        hiddenDefectExpiryDateAr: formatDateAr(hiddenDefectExpiryDate),
        withinLegalWarrantyAtReference,
        withinLegalWarrantyAtReport,
        daysRemaining,
        legalReferences: LEGAL_WARRANTY_REFERENCES,
        humanDecisionNotice: HUMAN_DECISION_DISCLAIMER
    };
}

/**
 * Calcula el reparto de costo de posventa/garantía según la decisión humana y la responsabilidad.
 */
export function computeWarrantyCostAllocation({
    coverageDecision = 'pendiente_decision',
    responsibility = 'pendiente_definicion',
    totalApprovedCost = 0,
    agencyCostSharePct = null,
    vehicleAgencyPct = 100
} = {}) {
    const approved = Math.max(0, roundMoney(Number(totalApprovedCost) || 0));
    const isApprovedByHuman = APPROVED_COVERAGE_DECISIONS.includes(coverageDecision);

    if (!isApprovedByHuman || approved <= 0) {
        return {
            accruedInProfitability: false,
            agencyCostSharePct: 0,
            totalApprovedCost: approved,
            ownCostAmount: 0,
            partnerCostAmount: 0,
            thirdPartyCostAmount: approved
        };
    }

    let resolvedAgencyPct;
    if (responsibility === 'agencia') {
        resolvedAgencyPct = 100;
    } else if (responsibility === 'proveedor' || responsibility === 'cliente') {
        resolvedAgencyPct = 0;
    } else if (responsibility === 'compartida_socio') {
        resolvedAgencyPct = agencyCostSharePct !== null && agencyCostSharePct !== undefined && agencyCostSharePct !== ''
            ? Math.min(100, Math.max(0, roundMoney(Number(agencyCostSharePct))))
            : Math.min(100, Math.max(0, roundMoney(Number(vehicleAgencyPct) || 100)));
    } else {
        // pendiente_definicion: si fue aprobada cobertura parcial con porcentaje explícito, usarlo; si no, 0 hasta definir
        resolvedAgencyPct = agencyCostSharePct !== null && agencyCostSharePct !== undefined && agencyCostSharePct !== ''
            ? Math.min(100, Math.max(0, roundMoney(Number(agencyCostSharePct))))
            : 0;
    }

    const ownCostAmount = roundMoney((approved * resolvedAgencyPct) / 100);
    const partnerCostAmount = responsibility === 'compartida_socio'
        ? roundMoney(approved - ownCostAmount)
        : 0;
    const thirdPartyCostAmount = responsibility === 'compartida_socio'
        ? 0
        : roundMoney(approved - ownCostAmount);

    return {
        accruedInProfitability: ownCostAmount > 0,
        agencyCostSharePct: resolvedAgencyPct,
        totalApprovedCost: approved,
        ownCostAmount,
        partnerCostAmount,
        thirdPartyCostAmount
    };
}

/**
 * Imputa a Rentabilidad el gasto propio de posventa/garantía UNA SOLA VEZ por venta,
 * devengado incluso si todavía está pendiente de pago, y deduplicando contra saleExpenses y car.expenses.
 */
export function computePostSaleWarrantyImpactForSale({
    warrantyCases = [],
    saleExpenses = [],
    vehicleExpenses = [],
    saleCurrency = 'ARS',
    exchangeRate = null
} = {}) {
    const targetCurrency = normalizeCurrency(saleCurrency);
    const validRate = Number(exchangeRate) > 0 ? Number(exchangeRate) : null;

    const convert = (amount, fromCurrency) => {
        const amt = roundMoney(Number(amount) || 0);
        const cur = normalizeCurrency(fromCurrency || targetCurrency);
        if (amt === 0 || cur === targetCurrency) return { ok: true, amount: amt };
        if (!validRate) return { ok: false, amount: null };
        return {
            ok: true,
            amount: targetCurrency === 'ARS' ? roundMoney(amt * validRate) : roundMoney(amt / validRate)
        };
    };

    const saleExpenseIds = new Set((Array.isArray(saleExpenses) ? saleExpenses : []).map(e => String(e?._id || '')).filter(Boolean));
    const normalizedSaleExpenses = (Array.isArray(saleExpenses) ? saleExpenses : []).map(e => ({
        id: String(e?._id || ''),
        desc: String(e?.description || e?.concept || '').trim().toLowerCase(),
        amount: roundMoney(Number(e?.amount) || 0),
        currency: normalizeCurrency(e?.currency || targetCurrency)
    }));
    const normalizedCarExpenses = (Array.isArray(vehicleExpenses) ? vehicleExpenses : []).map(e => ({
        concept: String(e?.concept || e?.description || '').trim().toLowerCase(),
        amount: roundMoney(Number(e?.amount) || 0),
        currency: normalizeCurrency(e?.currency || targetCurrency)
    }));

    let totalApprovedOwnExpense = 0;
    let totalApprovedPartnerExpense = 0;
    let incrementalOwnExpense = 0;
    let incrementalTotalExpense = 0;
    let pendingPaymentOwnExpense = 0;
    let paidOwnExpense = 0;
    let alreadyCountedCount = 0;
    let missingExchangeRateCount = 0;
    const casesBreakdown = [];

    for (const c of (Array.isArray(warrantyCases) ? warrantyCases : [])) {
        if (!c) continue;
        const isApproved = APPROVED_COVERAGE_DECISIONS.includes(c.coverageDecision);
        const fin = c.financialImpact || {};
        const ownRaw = isApproved ? roundMoney(Number(fin.ownCostAmount) || 0) : 0;
        const partnerRaw = isApproved ? roundMoney(Number(fin.partnerCostAmount) || 0) : 0;
        const caseCur = normalizeCurrency(fin.currency || targetCurrency);

        if (!isApproved || (ownRaw <= 0 && partnerRaw <= 0)) {
            casesBreakdown.push({
                caseId: String(c._id || ''),
                title: c.title || 'Caso de posventa',
                coverageDecision: c.coverageDecision || 'pendiente_decision',
                responsibility: c.responsibility || 'pendiente_definicion',
                paymentStatus: fin.paymentStatus || 'no_aplica',
                ownCostInSaleCurrency: 0,
                incrementalOwnDeduction: 0,
                alreadyCountedInBaseExpenses: false
            });
            continue;
        }

        const ownConv = convert(ownRaw, caseCur);
        const partnerConv = convert(partnerRaw, caseCur);
        if (!ownConv.ok || !partnerConv.ok) {
            missingExchangeRateCount += 1;
            continue;
        }

        // Deduplicación estricta: si el mismo gasto ya figura en saleExpenses o car.expenses,
        // NO se descuenta una segunda vez en Rentabilidad.
        const caseTitleLower = String(c.title || '').trim().toLowerCase();
        const linkedConceptLower = String(fin.linkedCarExpenseConcept || '').trim().toLowerCase();
        const alreadyInSaleExpenses = Boolean(
            (fin.linkedSaleExpenseId && saleExpenseIds.has(String(fin.linkedSaleExpenseId)))
            || normalizedSaleExpenses.some(se =>
                se.currency === caseCur
                && Math.abs(se.amount - ownRaw) <= 0.01
                && (se.desc === caseTitleLower || (caseTitleLower && se.desc.includes(caseTitleLower)) || se.desc.includes(String(c._id || '')))
            )
        );
        const alreadyInCarExpenses = Boolean(
            (linkedConceptLower && normalizedCarExpenses.some(ce => ce.concept === linkedConceptLower && ce.currency === caseCur && Math.abs(ce.amount - ownRaw) <= 0.01))
            || normalizedCarExpenses.some(ce =>
                ce.currency === caseCur
                && Math.abs(ce.amount - ownRaw) <= 0.01
                && (ce.concept === caseTitleLower || (caseTitleLower && ce.concept.includes(caseTitleLower)))
            )
        );
        const alreadyCountedInBaseExpenses = alreadyInSaleExpenses || alreadyInCarExpenses;

        totalApprovedOwnExpense = roundMoney(totalApprovedOwnExpense + ownConv.amount);
        totalApprovedPartnerExpense = roundMoney(totalApprovedPartnerExpense + partnerConv.amount);

        if (fin.paymentStatus === 'pagado') {
            paidOwnExpense = roundMoney(paidOwnExpense + ownConv.amount);
        } else if (fin.paymentStatus === 'parcialmente_pagado') {
            const paidConv = convert(Math.min(ownRaw, Number(fin.paidAmount) || 0), caseCur);
            const paidPart = paidConv.ok ? paidConv.amount : 0;
            paidOwnExpense = roundMoney(paidOwnExpense + paidPart);
            pendingPaymentOwnExpense = roundMoney(pendingPaymentOwnExpense + roundMoney(ownConv.amount - paidPart));
        } else {
            pendingPaymentOwnExpense = roundMoney(pendingPaymentOwnExpense + ownConv.amount);
        }

        const incOwn = alreadyCountedInBaseExpenses ? 0 : ownConv.amount;
        const incTotal = alreadyCountedInBaseExpenses ? 0 : roundMoney(ownConv.amount + partnerConv.amount);
        if (alreadyCountedInBaseExpenses) alreadyCountedCount += 1;

        incrementalOwnExpense = roundMoney(incrementalOwnExpense + incOwn);
        incrementalTotalExpense = roundMoney(incrementalTotalExpense + incTotal);

        casesBreakdown.push({
            caseId: String(c._id || ''),
            title: c.title || 'Caso de posventa',
            coverageDecision: c.coverageDecision,
            coverageDecisionLabel: COVERAGE_DECISION_LABELS[c.coverageDecision] || c.coverageDecision,
            responsibility: c.responsibility,
            responsibilityLabel: RESPONSIBILITY_LABELS[c.responsibility] || c.responsibility,
            paymentStatus: fin.paymentStatus || 'pendiente_pago',
            paymentStatusLabel: PAYMENT_STATUS_LABELS[fin.paymentStatus || 'pendiente_pago'],
            ownCostInSaleCurrency: ownConv.amount,
            partnerCostInSaleCurrency: partnerConv.amount,
            incrementalOwnDeduction: incOwn,
            alreadyCountedInBaseExpenses,
            linkedTransactionId: fin.linkedTransactionId ? String(fin.linkedTransactionId) : null
        });
    }

    return {
        currency: targetCurrency,
        casesCount: (Array.isArray(warrantyCases) ? warrantyCases : []).length,
        approvedCasesCount: casesBreakdown.filter(x => APPROVED_COVERAGE_DECISIONS.includes(x.coverageDecision)).length,
        totalApprovedOwnExpense,
        totalApprovedPartnerExpense,
        incrementalOwnExpense,
        incrementalTotalExpense,
        pendingPaymentOwnExpense,
        paidOwnExpense,
        alreadyCountedCount,
        missingExchangeRateCount,
        casesBreakdown
    };
}
