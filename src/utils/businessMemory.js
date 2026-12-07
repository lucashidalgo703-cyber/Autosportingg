// Pure business memory helpers (Intelligence 2.0 - Delivery 3).
// Computes projected-vs-actual outcome variance without mutating original projections,
// ranks comparable past trade-in decisions, and builds compact evidence for AI consultation.

import { normalizeCurrency, roundMoney } from './saleCommercial.js';

export const DECISION_LABELS = {
    aceptar_oferta: 'Aceptar oferta',
    contraofertar_minima: 'Contraofertar diferencia mínima',
    contraofertar_ideal: 'Contraofertar diferencia ideal',
    contraofertar_personalizada: 'Contraofertar diferencia personalizada',
    rechazar_permuta: 'Rechazar permuta'
};

export const OUTCOME_STATUS_LABELS = {
    pendiente: 'Pendiente de cierre',
    parcial_tramo_1: 'Tramo 1 cerrado · entrante en stock',
    cerrada_completa: 'Rueda cerrada completa',
    cancelada_sin_cierre: 'Cerrada sin operación'
};

const normText = (v) => String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const normSegment = (raw) => {
    const clean = normText(raw);
    if (!clean) return 'sin_segmento';
    if (clean.includes('pick') || clean.includes('camioneta')) return 'pickup';
    if (clean.includes('suv') || clean.includes('4x4')) return 'suv';
    if (clean.includes('utilit') || clean.includes('furgo') || clean.includes('van')) return 'utilitario';
    if (clean.includes('moto')) return 'moto';
    if (clean.includes('auto') || clean.includes('sedan') || clean.includes('hatch')) return 'auto';
    return clean;
};

const finite = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

/**
 * Computes exact signed variance between real outcome and immutable original projection.
 */
export function computeMemoryOutcomeVariance({
    originalProjection = {},
    chosenDifference = null,
    actualOutcome = {}
} = {}) {
    const projOwn = finite(originalProjection?.projectedWheelOwnProfit) ? Number(originalProjection.projectedWheelOwnProfit) : null;
    const actOwn = finite(actualOutcome?.actualWheelOwnProfit) ? Number(actualOutcome.actualWheelOwnProfit) : null;
    const projTotal = finite(originalProjection?.projectedWheelTotalProfit) ? Number(originalProjection.projectedWheelTotalProfit) : null;
    const actTotal = finite(actualOutcome?.actualWheelTotalProfit) ? Number(actualOutcome.actualWheelTotalProfit) : null;

    const refDiff = finite(chosenDifference)
        ? Number(chosenDifference)
        : (finite(originalProjection?.offeredDifference) ? Number(originalProjection.offeredDifference) : null);
    const actDiff = finite(actualOutcome?.actualDifference) ? Number(actualOutcome.actualDifference) : null;

    return {
        varianceOwnProfit: projOwn !== null && actOwn !== null ? roundMoney(actOwn - projOwn) : null,
        varianceTotalProfit: projTotal !== null && actTotal !== null ? roundMoney(actTotal - projTotal) : null,
        varianceDifference: refDiff !== null && actDiff !== null ? roundMoney(actDiff - refDiff) : null
    };
}

/**
 * Ranks past business decisions by comparability to the current trade-in context.
 * Filters strictly to the same currency and explains why each precedent matched.
 */
export function rankComparableDecisions(records = [], criteria = {}) {
    const targetCurrency = normalizeCurrency(criteria.currency || 'ARS');
    const targetOutSeg = criteria.outgoingVehicleType ? normSegment(criteria.outgoingVehicleType) : null;
    const targetInSeg = criteria.incomingVehicleType ? normSegment(criteria.incomingVehicleType) : null;
    const targetOutBrand = criteria.outgoingBrand ? normText(criteria.outgoingBrand) : null;
    const targetOutVal = finite(criteria.outgoingValue) && Number(criteria.outgoingValue) > 0 ? Number(criteria.outgoingValue) : null;
    const targetInVal = finite(criteria.incomingResaleGross) && Number(criteria.incomingResaleGross) > 0 ? Number(criteria.incomingResaleGross) : null;
    const excludeCarId = criteria.excludeCarId ? String(criteria.excludeCarId) : null;
    const limit = Math.min(20, Math.max(1, Number(criteria.limit) || 5));

    const ranked = [];
    for (const rec of Array.isArray(records) ? records : []) {
        if (!rec) continue;
        if (normalizeCurrency(rec.currency) !== targetCurrency) continue;
        if (excludeCarId && String(rec.carId) === excludeCarId && criteria.includeSameCar !== true) continue;

        let score = 0;
        const matchReasons = [];

        const recOutSeg = normSegment(rec.outgoingSnapshot?.vehicleType);
        const recInSeg = normSegment(rec.incomingSnapshot?.vehicleType);
        const recOutBrand = normText(rec.outgoingSnapshot?.brand);

        if (targetOutSeg && recOutSeg === targetOutSeg) {
            score += 30;
            matchReasons.push(`Mismo segmento saliente (${rec.outgoingSnapshot?.vehicleType || recOutSeg})`);
        }
        if (targetInSeg && recInSeg === targetInSeg) {
            score += 30;
            matchReasons.push(`Mismo segmento entrante (${rec.incomingSnapshot?.vehicleType || recInSeg})`);
        }
        if (targetOutBrand && recOutBrand && recOutBrand === targetOutBrand) {
            score += 15;
            matchReasons.push(`Misma marca saliente (${rec.outgoingSnapshot?.brand})`);
        }

        const recOutVal = finite(rec.originalProjection?.outgoingAgreedPrice)
            ? Number(rec.originalProjection.outgoingAgreedPrice)
            : (finite(rec.outgoingSnapshot?.totalHistoricalCost) ? Number(rec.outgoingSnapshot.totalHistoricalCost) : null);
        if (targetOutVal && recOutVal && recOutVal >= targetOutVal * 0.6 && recOutVal <= targetOutVal * 1.4) {
            score += 10;
            matchReasons.push('Rango de valor saliente comparable');
        }

        const recInVal = finite(rec.incomingSnapshot?.resaleGross)
            ? Number(rec.incomingSnapshot.resaleGross)
            : (finite(rec.incomingSnapshot?.offeredTradeInValue) ? Number(rec.incomingSnapshot.offeredTradeInValue) : null);
        if (targetInVal && recInVal && recInVal >= targetInVal * 0.6 && recInVal <= targetInVal * 1.4) {
            score += 10;
            matchReasons.push('Rango de valor entrante comparable');
        }

        const outcomeStatus = rec.outcome?.status || 'pendiente';
        if (outcomeStatus === 'cerrada_completa') {
            score += 15;
            matchReasons.push('Rueda cerrada con resultado real verificado');
        } else if (outcomeStatus === 'parcial_tramo_1') {
            score += 6;
            matchReasons.push('Tramo 1 cerrado (entrante aún en stock)');
        }

        if (score === 0) {
            score = 5;
            matchReasons.push(`Misma moneda (${targetCurrency})`);
        }

        ranked.push({
            id: String(rec._id || rec.id || ''),
            carId: rec.carId ? String(rec.carId) : null,
            date: rec.createdAt ? new Date(rec.createdAt).toISOString().slice(0, 10) : null,
            currency: targetCurrency,
            decision: rec.decision,
            decisionLabel: rec.decisionLabel || DECISION_LABELS[rec.decision] || rec.decision,
            reason: rec.reason || '',
            chosenDifference: finite(rec.chosenDifference) ? Number(rec.chosenDifference) : null,
            chosenTradeInValue: finite(rec.chosenTradeInValue) ? Number(rec.chosenTradeInValue) : null,
            outgoing: rec.outgoingSnapshot || {},
            incoming: rec.incomingSnapshot || {},
            originalProjection: rec.originalProjection || {},
            outcome: {
                ...(rec.outcome || { status: 'pendiente' }),
                status: outcomeStatus,
                statusLabel: OUTCOME_STATUS_LABELS[outcomeStatus] || outcomeStatus
            },
            matchScore: score,
            matchReasons
        });
    }

    ranked.sort((a, b) => b.matchScore - a.matchScore || String(b.date || '').localeCompare(String(a.date || '')));
    return ranked.slice(0, limit);
}

/**
 * Produces a compact, deterministic precedent briefing for AI / Direction Council consultation.
 */
export function buildMemoryContextForAI(precedents = [], criteria = {}) {
    const closed = precedents.filter(p => p.outcome?.status === 'cerrada_completa');
    const partial = precedents.filter(p => p.outcome?.status === 'parcial_tramo_1');
    return {
        currency: normalizeCurrency(criteria.currency || 'ARS'),
        totalPrecedentsFound: precedents.length,
        closedWheelsCount: closed.length,
        partialLeg1Count: partial.length,
        precedents: precedents.map(p => ({
            id: p.id,
            date: p.date,
            outgoing: [p.outgoing?.brand, p.outgoing?.model, p.outgoing?.year].filter(Boolean).join(' '),
            incoming: p.incoming?.vehicleLabel || p.incoming?.vehicleType || '',
            decision: p.decisionLabel,
            reason: p.reason,
            projectedOwnProfit: p.originalProjection?.projectedWheelOwnProfit ?? null,
            actualOwnProfit: p.outcome?.actualWheelOwnProfit ?? null,
            varianceOwnProfit: p.outcome?.varianceOwnProfit ?? null,
            actualTotalWheelDays: p.outcome?.actualTotalWheelDays ?? null,
            outcomeStatus: p.outcome?.status,
            matchReasons: p.matchReasons
        }))
    };
}
