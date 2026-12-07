// Pure read-only opportunity cost engine for Stock vehicle detail (Intelligence 2.0 - Delivery 1).
// Reuses canonical ownership/valuation rules from inventoryStock.js and commercial profit rules
// from saleCommercial.js without mutating shared contracts or inventing missing figures.

import { stockCurrency, stockValuation } from './inventoryStock.js';
import {
    computeCommissionAmount,
    computeSaleProfit,
    normalizeCurrency,
    parseArgentineMoney,
    roundMoney
} from './saleCommercial.js';

export const DEFAULT_HORIZON_DAYS = 30;
export const MIN_COMPARABLE_CASES = 3;

const MAX_MONEY = 1e12;

const safeNumber = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const parsed = parseArgentineMoney(value);
    return Number.isFinite(parsed) ? parsed : null;
};

const normalizeSegmentKey = (rawType) => {
    const clean = String(rawType || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
    if (!clean) return 'sin_segmento';
    if (clean.includes('pick') || clean.includes('camioneta')) return 'pickup';
    if (clean.includes('suv') || clean.includes('4x4')) return 'suv';
    if (clean.includes('utilit') || clean.includes('furgo') || clean.includes('van')) return 'utilitario';
    if (clean.includes('moto')) return 'moto';
    if (clean.includes('auto') || clean.includes('sedan') || clean.includes('hatch')) return 'auto';
    return clean;
};

const segmentDisplayLabel = (segmentKey) => ({
    auto: 'Autos',
    suv: 'SUV',
    pickup: 'Pickups',
    utilitario: 'Utilitarios',
    moto: 'Motos',
    sin_segmento: 'Sin segmento declarado'
}[segmentKey] || segmentKey);

const convertAmount = (amount, fromCurrency, toCurrency, exchangeRate) => {
    const val = Number(amount);
    if (!Number.isFinite(val)) return null;
    if (val === 0 || fromCurrency === toCurrency) return roundMoney(val);
    const rate = Number(exchangeRate);
    if (!Number.isFinite(rate) || rate <= 0 || !fromCurrency || !toCurrency) return null;
    return roundMoney(toCurrency === 'ARS' ? val * rate : val / rate);
};

const median = (values) => {
    if (!Array.isArray(values) || values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 0) {
        return roundMoney((sorted[mid - 1] + sorted[mid]) / 2);
    }
    return roundMoney(sorted[mid]);
};

const average = (values) => {
    if (!Array.isArray(values) || values.length === 0) return null;
    return roundMoney(values.reduce((sum, v) => sum + v, 0) / values.length);
};

const toIsoDate = (value) => {
    if (!value) return null;
    const d = new Date(value);
    return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : null;
};

/**
 * Pure comparison helper between the two 30-day forward options.
 * Difference is strictly defined as:
 *   finalOwnNetValue(sell & reinvest) - finalOwnNetValue(hold)
 * Preserves sign and explicitly indicates which option holds the advantage.
 */
export function compareOpportunityScenarios({
    reinvestFinalOwnNetValue,
    holdFinalOwnNetValue,
    currency = 'ARS',
    horizonDays = DEFAULT_HORIZON_DAYS
}) {
    const reinvest = (reinvestFinalOwnNetValue === null || reinvestFinalOwnNetValue === undefined || reinvestFinalOwnNetValue === '')
        ? NaN
        : Number(reinvestFinalOwnNetValue);
    const hold = (holdFinalOwnNetValue === null || holdFinalOwnNetValue === undefined || holdFinalOwnNetValue === '')
        ? NaN
        : Number(holdFinalOwnNetValue);
    if (!Number.isFinite(reinvest) || !Number.isFinite(hold)) {
        return {
            calculable: false,
            horizonDays,
            currency: normalizeCurrency(currency),
            estimateLabel: `Estimación a ${horizonDays} días`,
            reinvestFinalOwnNetValue: null,
            holdFinalOwnNetValue: null,
            difference: null,
            advantage: 'insufficient_data',
            advantageLabel: 'Datos insuficientes'
        };
    }

    const r = roundMoney(reinvest);
    const h = roundMoney(hold);
    const difference = roundMoney(r - h);

    let advantage = 'neutral';
    let advantageLabel = 'Sin ventaja estimada';
    if (difference > 0) {
        advantage = 'sell_and_reinvest';
        advantageLabel = 'Vender hoy y reinvertir';
    } else if (difference < 0) {
        advantage = 'hold';
        advantageLabel = 'Mantener la unidad';
    }

    return {
        calculable: true,
        horizonDays,
        currency: normalizeCurrency(currency),
        estimateLabel: `Estimación a ${horizonDays} días`,
        reinvestFinalOwnNetValue: r,
        holdFinalOwnNetValue: h,
        difference,
        advantage,
        advantageLabel
    };
}

/**
 * Summarizes comparable closed operations in the same currency to estimate
 * net margin on own capital and median days of rotation for one reinvestment cycle.
 */
export function summarizeComparableOperations(closedOperations = [], {
    currency = 'ARS',
    vehicleType = '',
    targetValue = null,
    minCases = MIN_COMPARABLE_CASES
} = {}) {
    const targetCurrency = normalizeCurrency(currency);
    const targetSegment = normalizeSegmentKey(vehicleType);
    const validOps = (Array.isArray(closedOperations) ? closedOperations : []).filter((op) => {
        if (!op) return false;
        if (normalizeCurrency(op.currency) !== targetCurrency) return false;
        if (!Number.isFinite(Number(op.daysToSell)) || Number(op.daysToSell) < 1) return false;
        if (!Number.isFinite(Number(op.ownCapital)) || Number(op.ownCapital) <= 0) return false;
        if (!Number.isFinite(Number(op.ownNetProfit))) return false;
        if (!op.saleDate || !toIsoDate(op.saleDate)) return false;
        return true;
    }).map((op) => {
        const ownCapital = roundMoney(Number(op.ownCapital));
        const ownNetProfit = roundMoney(Number(op.ownNetProfit));
        const marginOnOwnCapitalPct = roundMoney((ownNetProfit / ownCapital) * 100);
        return {
            saleId: op.saleId ? String(op.saleId) : null,
            carId: op.carId ? String(op.carId) : null,
            segmentKey: normalizeSegmentKey(op.vehicleType),
            currency: targetCurrency,
            saleDate: toIsoDate(op.saleDate),
            daysToSell: Math.max(1, Math.round(Number(op.daysToSell))),
            ownCapital,
            ownNetProfit,
            marginOnOwnCapitalPct,
            totalCost: Number.isFinite(Number(op.totalCost)) ? roundMoney(Number(op.totalCost)) : ownCapital,
            salePrice: Number.isFinite(Number(op.salePrice)) ? roundMoney(Number(op.salePrice)) : null
        };
    });

    const sameSegment = validOps.filter((op) => op.segmentKey === targetSegment);
    const numericTarget = Number(targetValue);
    const sameSegmentAndBand = (Number.isFinite(numericTarget) && numericTarget > 0)
        ? sameSegment.filter((op) => {
            const ref = op.salePrice || op.totalCost || op.ownCapital;
            return ref >= numericTarget * 0.5 && ref <= numericTarget * 1.5;
        })
        : [];

    let selected = [];
    let segmentTier = 'insufficient';
    let segmentLabel = `${segmentDisplayLabel(targetSegment)} (${targetCurrency})`;

    if (sameSegmentAndBand.length >= minCases) {
        selected = sameSegmentAndBand;
        segmentTier = 'segment_and_price_band';
        segmentLabel = `${segmentDisplayLabel(targetSegment)} · banda de valor comparable (${targetCurrency})`;
    } else if (sameSegment.length >= minCases) {
        selected = sameSegment;
        segmentTier = 'segment';
        segmentLabel = `${segmentDisplayLabel(targetSegment)} (${targetCurrency})`;
    } else if (validOps.length >= minCases) {
        selected = validOps;
        segmentTier = 'agency_currency';
        segmentLabel = `Operaciones cerradas comparables de la agencia (${targetCurrency})`;
    } else {
        selected = validOps;
    }

    const dates = selected.map((op) => op.saleDate).filter(Boolean).sort();
    const periodStart = dates.length > 0 ? dates[0] : null;
    const periodEnd = dates.length > 0 ? dates[dates.length - 1] : null;

    if (selected.length < minCases) {
        return {
            sufficient: false,
            currency: targetCurrency,
            segmentKey: targetSegment,
            segmentTier: 'insufficient',
            segmentLabel,
            sampleSize: selected.length,
            minRequired: minCases,
            periodStart,
            periodEnd,
            medianMarginOnCostPct: null,
            averageMarginOnCostPct: null,
            medianRotationDays: null,
            averageRotationDays: null,
            missingReason: `Historial insuficiente de operaciones cerradas comparables en ${targetCurrency} (${selected.length} caso${selected.length === 1 ? '' : 's'} válido${selected.length === 1 ? '' : 's'}; mínimo requerido: ${minCases}).`
        };
    }

    const margins = selected.map((op) => op.marginOnOwnCapitalPct);
    const days = selected.map((op) => op.daysToSell);

    return {
        sufficient: true,
        currency: targetCurrency,
        segmentKey: targetSegment,
        segmentTier,
        segmentLabel,
        sampleSize: selected.length,
        minRequired: minCases,
        periodStart,
        periodEnd,
        medianMarginOnCostPct: median(margins),
        averageMarginOnCostPct: average(margins),
        medianRotationDays: Math.max(1, Math.round(median(days))),
        averageRotationDays: average(days),
        missingReason: null
    };
}

function resolveCommissionForSale(commissionSettings, salePrice, targetCurrency, exchangeRate) {
    const mode = commissionSettings?.mode === 'percent' ? 'percent' : 'fixed';
    if (mode === 'percent') {
        const pct = safeNumber(commissionSettings?.percent);
        if (pct === null || pct < 0 || pct >= 100) {
            return { ok: false, amount: null, reason: 'La comisión porcentual de la operación borrador es inválida.' };
        }
        return {
            ok: true,
            amount: computeCommissionAmount(salePrice, pct),
            label: pct > 0 ? `Comisión comercial (${pct}%)` : 'Sin comisión comercial configurada'
        };
    }

    const fixedRaw = safeNumber(commissionSettings?.extraAmount ?? 0);
    if (fixedRaw === null || fixedRaw < 0 || fixedRaw > MAX_MONEY) {
        return { ok: false, amount: null, reason: 'La comisión fija de la operación borrador es inválida.' };
    }
    if (fixedRaw === 0) {
        return { ok: true, amount: 0, label: 'Sin comisión comercial configurada' };
    }
    const fixedCur = stockCurrency(commissionSettings?.extraCurrency) || targetCurrency;
    const converted = convertAmount(fixedRaw, fixedCur, targetCurrency, exchangeRate);
    if (converted === null) {
        return { ok: false, amount: null, reason: `Falta tipo de cambio registrado para convertir la comisión fija de ${fixedCur} a ${targetCurrency}.` };
    }
    return { ok: true, amount: converted, label: `Comisión comercial fija (${fixedCur})` };
}

function resolveExitPriceSource({ vehicle, valuation, exitOffer, draftSale, customExitPrice, customExitCurrency }) {
    const simPrice = safeNumber(customExitPrice);
    if (simPrice !== null) {
        if (simPrice <= 0 || simPrice > MAX_MONEY) {
            return {
                hasExitPrice: false,
                exitPrice: null,
                currency: valuation.askingCurrency || valuation.purchaseCurrency || 'ARS',
                sourceType: 'simulacion_propietario',
                isVerifiedOffer: false,
                sourceLabel: 'Simulación del propietario',
                warning: 'Ingresá un precio de salida válido mayor a cero.',
                tradeInsAmount: 0,
                pendingInstallmentsAmount: 0
            };
        }
        const simCur = stockCurrency(customExitCurrency) || valuation.askingCurrency || valuation.purchaseCurrency || 'ARS';
        return {
            hasExitPrice: true,
            exitPrice: roundMoney(simPrice),
            currency: simCur,
            sourceType: 'simulacion_propietario',
            isVerifiedOffer: false,
            sourceLabel: 'Estimación simulada por el propietario',
            warning: 'Escenario simulado de solo lectura; no modifica el precio ni registra una oferta.',
            tradeInsAmount: 0,
            pendingInstallmentsAmount: 0
        };
    }

    if (exitOffer && Number(exitOffer.price) > 0) {
        const cur = stockCurrency(exitOffer.currency) || valuation.askingCurrency || 'ARS';
        return {
            hasExitPrice: true,
            exitPrice: roundMoney(Number(exitOffer.price)),
            currency: cur,
            sourceType: exitOffer.sourceType || 'oferta_vigente',
            isVerifiedOffer: true,
            sourceLabel: exitOffer.sourceLabel || 'Oferta vigente',
            sourceId: exitOffer.sourceId || null,
            expiresAt: toIsoDate(exitOffer.expiresAt),
            warning: null,
            tradeInsAmount: Math.max(0, roundMoney(Number(exitOffer.tradeInsAmount) || 0)),
            pendingInstallmentsAmount: Math.max(0, roundMoney(Number(exitOffer.pendingInstallmentsAmount) || 0))
        };
    }

    if (draftSale && Number(draftSale.salePrice) > 0) {
        const cur = stockCurrency(draftSale.saleCurrency) || valuation.askingCurrency || 'ARS';
        const tradeInsAmount = roundMoney(
            (draftSale.tradeIns || []).reduce((sum, t) => {
                const tCur = stockCurrency(t.currency) || cur;
                return sum + (tCur === cur ? Math.max(0, Number(t.estimatedValue) || 0) : 0);
            }, 0)
        );
        const pendingInstallmentsAmount = draftSale.financingDetails?.hasFinancing
            ? Math.max(0, roundMoney(Number(draftSale.financingDetails.financedBalance) || 0))
            : 0;
        return {
            hasExitPrice: true,
            exitPrice: roundMoney(Number(draftSale.salePrice)),
            currency: cur,
            sourceType: 'oferta_vigente_borrador',
            isVerifiedOffer: true,
            sourceLabel: 'Oferta vigente (Operación borrador)',
            sourceId: draftSale._id ? String(draftSale._id) : null,
            expiresAt: null,
            warning: null,
            tradeInsAmount,
            pendingInstallmentsAmount
        };
    }

    if (valuation.hasPrice && valuation.asking > 0) {
        return {
            hasExitPrice: true,
            exitPrice: valuation.asking,
            currency: valuation.askingCurrency,
            sourceType: 'estimacion_precio_publicado',
            isVerifiedOffer: false,
            sourceLabel: 'Estimación sobre precio publicado (sin oferta vigente)',
            warning: 'El precio publicado por sí solo no acredita que la unidad pueda venderse hoy a ese valor. Ingresá una oferta real si contás con una.',
            tradeInsAmount: 0,
            pendingInstallmentsAmount: 0
        };
    }

    return {
        hasExitPrice: false,
        exitPrice: null,
        currency: valuation.askingCurrency || valuation.purchaseCurrency || 'ARS',
        sourceType: 'sin_precio',
        isVerifiedOffer: false,
        sourceLabel: 'Sin precio de salida',
        warning: 'Falta una oferta vigente o precio publicado válido para estimar la salida hoy.',
        tradeInsAmount: 0,
        pendingInstallmentsAmount: 0
    };
}

/**
 * Computes the complete read-only 30-day opportunity cost analysis for a Stock vehicle.
 */
export function calculateStockOpportunityCost({
    vehicle = {},
    daysBreakdown = null,
    horizonDays = DEFAULT_HORIZON_DAYS,
    exitOffer = null,
    draftSale = null,
    exchangeRate = null,
    legacyTradeInOrigin = null,
    comparableBenchmark = null,
    customExitPrice = null,
    customExitCurrency = null,
    customHoldPrice = null,
    customReinvestParticipationPct = null,
    incrementalHoldingCost = 0
} = {}) {
    const validHorizon = Number.isFinite(Number(horizonDays)) && Number(horizonDays) >= 1
        ? Math.round(Number(horizonDays))
        : DEFAULT_HORIZON_DAYS;
    const validRate = Number(exchangeRate) > 0 && Number(exchangeRate) <= MAX_MONEY ? Number(exchangeRate) : null;

    const resolvedVehicle = legacyTradeInOrigin?.saleId && !vehicle.tradeInOrigin?.saleId
        ? { ...vehicle, tradeInOrigin: legacyTradeInOrigin }
        : vehicle;

    const valuation = stockValuation(resolvedVehicle);
    const missingData = [];
    const addMissing = (field, message) => {
        if (!missingData.some((m) => m.field === field)) {
            missingData.push({ field, message });
        }
    };

    // 1. Days in stock (strictly separate from forward 30-day horizon)
    const stockDays = daysBreakdown
        ? {
            totalDays: Math.max(0, Number(daysBreakdown.totalDays) || 0),
            daysAvailable: Math.max(0, Number(daysBreakdown.daysAvailable) || 0),
            daysPublished: Math.max(0, Number(daysBreakdown.daysPublished) || 0),
            daysPaused: Math.max(0, Number(daysBreakdown.daysPaused) || 0),
            daysReserved: Math.max(0, Number(daysBreakdown.daysReserved) || 0),
            intakeDate: daysBreakdown.intakeDate || toIsoDate(vehicle.createdAt)
        }
        : {
            totalDays: vehicle.createdAt ? Math.max(1, Math.round((Date.now() - new Date(vehicle.createdAt).getTime()) / 86400000)) : null,
            daysAvailable: null,
            daysPublished: null,
            daysPaused: 0,
            daysReserved: 0,
            intakeDate: toIsoDate(vehicle.createdAt)
        };

    // 2. Ownership & participation checks
    const ownership = {
        type: valuation.type,
        label: valuation.label,
        ownershipKnown: valuation.ownershipKnown,
        agencyPct: valuation.ownPct,
        partnerPct: valuation.investorPct,
        partnerName: valuation.investorName || null,
        isShared: ['compartido', 'inversor'].includes(valuation.type)
    };

    if (!valuation.ownershipKnown) {
        addMissing('ownership', 'Falta titularidad o porcentaje de participación pactada verificable.');
    }
    if (['consignacion', 'tercero'].includes(valuation.type)) {
        addMissing('ownership_third_party', 'La unidad es de consignación/tercero sin capital propio inmovilizado verificable para reinversión.');
    }

    // 3. Exit price source & target valuation currency
    const exitInfo = resolveExitPriceSource({
        vehicle: resolvedVehicle,
        valuation,
        exitOffer,
        draftSale,
        customExitPrice,
        customExitCurrency
    });
    const currency = normalizeCurrency(exitInfo.currency || valuation.askingCurrency || valuation.purchaseCurrency || 'ARS');

    if (!exitInfo.hasExitPrice) {
        addMissing('exitPrice', exitInfo.warning || 'Falta precio de salida (oferta vigente o precio publicado).');
    }

    // 4. Historical total cost & own immobilized capital in target currency (each expense counted ONCE)
    for (const issue of valuation.missingFields) {
        if (issue.scope === 'cost') {
            addMissing(issue.field, issue.message);
        }
    }

    let totalHistoricalCost = null;
    let ownHistoricalCapital = null;
    let partnerHistoricalCapital = null;
    let acquisitionCostConverted = null;
    let vehicleExpensesConverted = null;

    if (valuation.costComplete && valuation.hasCost) {
        acquisitionCostConverted = convertAmount(valuation.purchase, valuation.purchaseCurrency, currency, validRate);
        if (acquisitionCostConverted === null) {
            addMissing('exchangeRate.acquisition', `Falta tipo de cambio registrado en el CRM para convertir el costo de adquisición de ${valuation.purchaseCurrency} a ${currency}.`);
        }

        let ownAccum = 0;
        let partnerAccum = 0;
        let totalAccum = 0;
        let conversionOk = acquisitionCostConverted !== null;

        for (const row of valuation.costRows) {
            if (!row.currency || !row.allocationComplete) {
                conversionOk = false;
                addMissing('costAllocation', 'Existen costos sin moneda o sin asignación completa entre AutoSporting y el socio.');
                break;
            }
            const rowTotal = convertAmount(row.total, row.currency, currency, validRate);
            const rowOwn = convertAmount(row.own, row.currency, currency, validRate);
            const rowInvestor = convertAmount(row.investor, row.currency, currency, validRate);
            if (rowTotal === null || rowOwn === null || rowInvestor === null) {
                conversionOk = false;
                addMissing(`exchangeRate.${row.currency}`, `Falta tipo de cambio registrado en el CRM para convertir costos de ${row.currency} a ${currency}.`);
                break;
            }
            totalAccum = roundMoney(totalAccum + rowTotal);
            ownAccum = roundMoney(ownAccum + rowOwn);
            partnerAccum = roundMoney(partnerAccum + rowInvestor);
        }

        if (conversionOk) {
            totalHistoricalCost = totalAccum;
            ownHistoricalCapital = ownAccum;
            partnerHistoricalCapital = partnerAccum;
            vehicleExpensesConverted = roundMoney(Math.max(0, totalHistoricalCost - acquisitionCostConverted));
        }
    }

    // 5. Direct sale expenses & commercial commission (counted ONCE)
    const saleExpensesRaw = Array.isArray(draftSale?.saleExpenses) ? draftSale.saleExpenses : [];
    let saleExpensesTotal = 0;
    let saleExpensesOk = true;
    for (const [idx, exp] of saleExpensesRaw.entries()) {
        const amt = safeNumber(exp?.amount);
        const expCur = stockCurrency(exp?.currency) || currency;
        if (amt === null || amt < 0) {
            saleExpensesOk = false;
            addMissing(`saleExpenses.${idx}`, 'Existe un gasto comercial inválido en la operación borrador.');
            break;
        }
        const conv = convertAmount(amt, expCur, currency, validRate);
        if (conv === null) {
            saleExpensesOk = false;
            addMissing(`exchangeRate.saleExpense.${idx}`, `Falta tipo de cambio registrado para convertir gasto comercial de ${expCur} a ${currency}.`);
            break;
        }
        saleExpensesTotal = roundMoney(saleExpensesTotal + conv);
    }

    const commissionSettings = draftSale?.commissionSettings || { mode: 'fixed', extraAmount: 0 };
    const exitCommission = exitInfo.hasExitPrice
        ? resolveCommissionForSale(commissionSettings, exitInfo.exitPrice, currency, validRate)
        : { ok: true, amount: 0, label: 'Sin comisión comercial configurada' };

    if (!exitCommission.ok) {
        addMissing('commission', exitCommission.reason);
    }

    // Check cross-currency trade-ins / financing on draftSale if any
    let excludedTradeIns = exitInfo.tradeInsAmount || 0;
    let excludedPendingInstallments = exitInfo.pendingInstallmentsAmount || 0;
    if (draftSale && exitInfo.sourceType === 'oferta_vigente_borrador') {
        let convertedTradeIns = 0;
        for (const [idx, t] of (draftSale.tradeIns || []).entries()) {
            const tVal = Math.max(0, Number(t.estimatedValue) || 0);
            const tCur = stockCurrency(t.currency) || currency;
            const conv = convertAmount(tVal, tCur, currency, validRate);
            if (conv === null) {
                addMissing(`exchangeRate.tradeIn.${idx}`, `Falta tipo de cambio registrado para valuar el vehículo recibido en permuta (${tCur} a ${currency}).`);
            } else {
                convertedTradeIns = roundMoney(convertedTradeIns + conv);
            }
        }
        excludedTradeIns = convertedTradeIns;
    }

    // 6. Net liberatable own cash if sold today (after expenses, commission, partner settlement,
    //    and strictly excluding pending installments and trade-in vehicles received)
    let sellTodaySummary = null;
    const canEvaluateSaleToday = exitInfo.hasExitPrice
        && totalHistoricalCost !== null
        && ownHistoricalCapital !== null
        && saleExpensesOk
        && exitCommission.ok
        && valuation.ownershipKnown
        && !['consignacion', 'tercero'].includes(valuation.type);

    if (canEvaluateSaleToday) {
        const profitCalc = computeSaleProfit({
            salePrice: exitInfo.exitPrice,
            saleCurrency: currency,
            vehicle: resolvedVehicle,
            purchaseCost: valuation.purchase,
            purchaseCurrency: valuation.purchaseCurrency,
            legacyTradeInOrigin,
            vehicleExpenses: resolvedVehicle.expenses || [],
            saleExpenses: saleExpensesRaw,
            commissionAmount: exitCommission.amount,
            commissionCurrency: currency,
            exchangeRate: validRate,
            investorPercentage: valuation.investorPct
        });

        if (!profitCalc.calculable) {
            for (let i = 0; i < (profitCalc.missingFields || []).length; i++) {
                addMissing(profitCalc.missingFields[i], profitCalc.missingReasons[i] || 'Falta un dato para calcular la ganancia neta de la venta.');
            }
        } else {
            const netSaleProfit = profitCalc.netProfit;
            const agencyProfitShare = profitCalc.agencyNetProfit;
            const partnerProfitShare = profitCalc.investorProfitShare;

            // Partner settlement on sale = partner invested capital + partner share of net profit (floored at 0)
            const partnerSettlement = ownership.partnerPct > 0
                ? Math.max(0, roundMoney(partnerHistoricalCapital + partnerProfitShare))
                : 0;

            // Total own net value generated by selling today (before separating non-cash proceeds)
            const ownNetSaleValue = roundMoney(ownHistoricalCapital + agencyProfitShare);

            // Cash collected today strictly excludes trade-ins received and pending installments
            const totalExcludedNonCash = roundMoney(excludedTradeIns + excludedPendingInstallments);
            const grossCashCollectedToday = Math.max(0, roundMoney(exitInfo.exitPrice - totalExcludedNonCash));
            const cashAfterSaleCosts = Math.max(0, roundMoney(grossCashCollectedToday - saleExpensesTotal - exitCommission.amount));
            const netOwnReinvestableCash = Math.max(0, roundMoney(cashAfterSaleCosts - partnerSettlement));
            const nonCashOwnResidual = Math.max(0, roundMoney(ownNetSaleValue - netOwnReinvestableCash));

            sellTodaySummary = {
                currency,
                exitPrice: exitInfo.exitPrice,
                sourceType: exitInfo.sourceType,
                sourceLabel: exitInfo.sourceLabel,
                isVerifiedOffer: exitInfo.isVerifiedOffer,
                sourceId: exitInfo.sourceId || null,
                expiresAt: exitInfo.expiresAt || null,
                warning: exitInfo.warning,
                saleExpensesTotal,
                commissionAmount: exitCommission.amount,
                commissionLabel: exitCommission.label,
                netSaleProfit,
                agencyProfitShare,
                partnerProfitShare,
                partnerSettlement,
                ownNetSaleValue,
                excludedFromReinvestableCash: {
                    tradeInsAmount: excludedTradeIns,
                    pendingInstallmentsAmount: excludedPendingInstallments,
                    totalExcluded: totalExcludedNonCash
                },
                grossCashCollectedToday,
                netOwnReinvestableCash,
                nonCashOwnResidual,
                differsFromHistoricalCost: roundMoney(netOwnReinvestableCash - ownHistoricalCapital) !== 0
            };
        }
    }

    // 7. Comparable closed operations benchmark check
    const benchmark = comparableBenchmark && comparableBenchmark.sufficient ? comparableBenchmark : null;
    if (!benchmark) {
        addMissing(
            'comparableHistory',
            comparableBenchmark?.missingReason || `Falta historial suficiente de operaciones cerradas comparables en ${currency} (mínimo ${MIN_COMPARABLE_CASES} casos).`
        );
    }

    // Pending purchase debt disclosure (transparent note; not double-counted)
    const pendingPurchaseDebt = Number(vehicle?.purchasePaymentState?.pendingDebt) > 0
        ? {
            amount: roundMoney(Number(vehicle.purchasePaymentState.pendingDebt)),
            currency: stockCurrency(vehicle.purchasePaymentState.currency) || currency
        }
        : null;

    // If any indispensable reference is missing, return explicit "Datos insuficientes"
    if (missingData.length > 0 || !sellTodaySummary || !benchmark) {
        return {
            status: 'insufficient_data',
            statusLabel: 'Datos insuficientes',
            readOnly: true,
            horizonDays: validHorizon,
            estimateLabel: `Estimación a ${validHorizon} días`,
            currency,
            stockDays,
            ownership,
            capital: {
                currency,
                acquisitionCost: acquisitionCostConverted,
                vehicleExpensesTotal: vehicleExpensesConverted,
                totalHistoricalCost,
                ownHistoricalCapital,
                partnerHistoricalCapital,
                pendingPurchaseDebt
            },
            exitPrice: {
                amount: exitInfo.exitPrice,
                currency,
                sourceType: exitInfo.sourceType,
                sourceLabel: exitInfo.sourceLabel,
                isVerifiedOffer: exitInfo.isVerifiedOffer,
                warning: exitInfo.warning
            },
            sellToday: sellTodaySummary,
            benchmark: comparableBenchmark || null,
            holdScenario: null,
            reinvestScenario: null,
            comparison: compareOpportunityScenarios({
                reinvestFinalOwnNetValue: null,
                holdFinalOwnNetValue: null,
                currency,
                horizonDays: validHorizon
            }),
            missingData,
            assumptions: []
        };
    }

    // 8. Scenario A: Hold the vehicle through Day 30 (same currency & same valuation criterion)
    const holdPriceRaw = safeNumber(customHoldPrice);
    const holdValuationPrice = (holdPriceRaw !== null && holdPriceRaw > 0 && holdPriceRaw <= MAX_MONEY)
        ? roundMoney(holdPriceRaw)
        : (valuation.hasPrice && valuation.askingCurrency === currency ? valuation.asking : sellTodaySummary.exitPrice);

    const holdCommission = resolveCommissionForSale(commissionSettings, holdValuationPrice, currency, validRate);
    const holdProfitCalc = computeSaleProfit({
        salePrice: holdValuationPrice,
        saleCurrency: currency,
        vehicle: resolvedVehicle,
        purchaseCost: valuation.purchase,
        purchaseCurrency: valuation.purchaseCurrency,
        legacyTradeInOrigin,
        vehicleExpenses: resolvedVehicle.expenses || [],
        saleExpenses: saleExpensesRaw,
        commissionAmount: holdCommission.ok ? holdCommission.amount : 0,
        commissionCurrency: currency,
        exchangeRate: validRate,
        investorPercentage: valuation.investorPct
    });

    const holdOwnHoldingCost = Math.max(0, roundMoney(Number(incrementalHoldingCost) || 0));
    const holdOwnNetRealizableValue = roundMoney(ownHistoricalCapital + holdProfitCalc.agencyNetProfit);
    const holdFinalOwnNetValue = roundMoney(holdOwnNetRealizableValue - holdOwnHoldingCost);

    const holdScenario = {
        key: 'hold',
        label: `Mantener la unidad (${validHorizon} días)`,
        currency,
        valuationPrice: holdValuationPrice,
        valuationBasis: holdValuationPrice === sellTodaySummary.exitPrice
            ? 'Mismo valor de salida de referencia'
            : 'Precio publicado de referencia',
        agencyParticipationPct: ownership.agencyPct,
        partnerParticipationPct: ownership.partnerPct,
        projectedSaleExpenses: saleExpensesTotal,
        projectedCommission: holdCommission.ok ? holdCommission.amount : 0,
        incrementalHoldingCost: holdOwnHoldingCost,
        hasUnsoldVehicleAtHorizon: true,
        cashAtHorizon: 0,
        unsoldVehicleOwnNetValueAtHorizon: holdFinalOwnNetValue,
        finalOwnNetValue: holdFinalOwnNetValue
    };

    // 9. Scenario B: Sell today and reinvest net own liberatable cash ONCE for 30 days
    const customReinvestPct = safeNumber(customReinvestParticipationPct);
    const reinvestAgencyPct = (customReinvestPct !== null && customReinvestPct > 0 && customReinvestPct <= 100)
        ? roundMoney(customReinvestPct)
        : 100;
    const reinvestPartnerPct = roundMoney(100 - reinvestAgencyPct);

    const reinvestableCash = sellTodaySummary.netOwnReinvestableCash;
    const replacementTotalCapital = reinvestableCash > 0
        ? roundMoney(reinvestableCash / (reinvestAgencyPct / 100))
        : 0;
    const medianMarginRatio = benchmark.medianMarginOnCostPct / 100;
    const medianRotationDays = Math.max(1, benchmark.medianRotationDays);

    // Single reinvestment cycle profit applying replacement operation's participation
    const fullTurnTotalProfit = roundMoney(replacementTotalCapital * medianMarginRatio);
    const fullTurnOwnProfit = roundMoney(fullTurnTotalProfit * (reinvestAgencyPct / 100));

    const completesWithinHorizon = medianRotationDays <= validHorizon;
    const realizedFraction = completesWithinHorizon ? 1 : (validHorizon / medianRotationDays);
    const expectedOwnProfitAtHorizon = reinvestableCash > 0
        ? roundMoney(fullTurnOwnProfit * realizedFraction)
        : 0;

    let reinvestCashAtHorizon = 0;
    let reinvestUnsoldVehicleNetValue = 0;
    let reinvestHasUnsoldVehicle = false;

    if (reinvestableCash <= 0) {
        reinvestCashAtHorizon = 0;
        reinvestUnsoldVehicleNetValue = 0;
        reinvestHasUnsoldVehicle = false;
    } else if (completesWithinHorizon) {
        reinvestCashAtHorizon = roundMoney(reinvestableCash + expectedOwnProfitAtHorizon);
        reinvestUnsoldVehicleNetValue = 0;
        reinvestHasUnsoldVehicle = false;
    } else {
        // Replacement vehicle is still unsold at Day 30 -> strictly separate estimated vehicle net value from cash ($0)
        reinvestCashAtHorizon = 0;
        reinvestUnsoldVehicleNetValue = roundMoney(reinvestableCash + expectedOwnProfitAtHorizon);
        reinvestHasUnsoldVehicle = true;
    }

    const reinvestFinalOwnNetValue = roundMoney(
        reinvestCashAtHorizon + reinvestUnsoldVehicleNetValue + sellTodaySummary.nonCashOwnResidual
    );

    const reinvestScenario = {
        key: 'sell_and_reinvest',
        label: `Vender hoy y reinvertir una vez (${validHorizon} días)`,
        currency,
        reinvestableOwnCashDeployed: reinvestableCash,
        replacementTotalCapital,
        reinvestmentAgencyParticipationPct: reinvestAgencyPct,
        reinvestmentPartnerParticipationPct: reinvestPartnerPct,
        benchmarkMarginPct: benchmark.medianMarginOnCostPct,
        benchmarkRotationDays: medianRotationDays,
        completesWithinHorizon,
        realizedHorizonFractionPct: roundMoney(realizedFraction * 100),
        fullTurnOwnProfit,
        expectedOwnProfitAtHorizon,
        hasUnsoldVehicleAtHorizon: reinvestHasUnsoldVehicle,
        cashAtHorizon: reinvestCashAtHorizon,
        unsoldVehicleOwnNetValueAtHorizon: reinvestUnsoldVehicleNetValue,
        nonCashFromOriginalSale: sellTodaySummary.nonCashOwnResidual,
        finalOwnNetValue: reinvestFinalOwnNetValue
    };

    // 10. Comparison (reinvest - hold, sign preserved, labeled as 30-day estimate)
    const comparison = compareOpportunityScenarios({
        reinvestFinalOwnNetValue: reinvestScenario.finalOwnNetValue,
        holdFinalOwnNetValue: holdScenario.finalOwnNetValue,
        currency,
        horizonDays: validHorizon
    });

    const assumptions = [
        `Horizonte de comparación: ${validHorizon} días desde hoy en ${currency} (estimación a ${validHorizon} días).`,
        `Participación en la unidad actual: AutoSporting ${ownership.agencyPct}%${ownership.partnerPct > 0 ? ` / ${ownership.partnerName || 'Socio'} ${ownership.partnerPct}%` : ''}.`,
        `Participación en la reinversión comparable: AutoSporting ${reinvestAgencyPct}%${reinvestPartnerPct > 0 ? ` / Socio ${reinvestPartnerPct}%` : ''} (una única rotación).`,
        `Referencia histórica comparable: ${benchmark.segmentLabel}, ${benchmark.sampleSize} operaciones cerradas (${benchmark.periodStart} a ${benchmark.periodEnd}), mediana de margen propio ${benchmark.medianMarginOnCostPct}% y mediana de rotación ${benchmark.medianRotationDays} días.`,
        exitInfo.isVerifiedOffer
            ? `Precio de salida basado en ${exitInfo.sourceLabel}.`
            : `Precio de salida basado en ${exitInfo.sourceLabel}; el precio publicado no garantiza cierre inmediato a ese valor.`,
        `Cada gasto (compra/toma, taller, gastos comerciales y comisión) se descuenta una sola vez.`,
        sellTodaySummary.excludedFromReinvestableCash.totalExcluded > 0
            ? `Se excluyeron del efectivo reinvertible cuotas pendientes y/o permutas recibidas por ${currency} ${sellTodaySummary.excludedFromReinvestableCash.totalExcluded.toLocaleString('es-AR', { maximumFractionDigits: 2 })}.`
            : 'No se incluyen cuotas pendientes ni vehículos recibidos en permuta dentro del efectivo reinvertible.',
        holdOwnHoldingCost > 0
            ? `Gasto incremental explícito de mantenimiento a ${validHorizon} días considerado: ${currency} ${holdOwnHoldingCost.toLocaleString('es-AR', { maximumFractionDigits: 2 })}.`
            : `Gastos incrementales de mantenimiento en ${validHorizon} días: ${currency} 0 (no se inventan costos fijos no cargados por unidad).`,
        reinvestHasUnsoldVehicle
            ? `Al día ${validHorizon}, la unidad de reemplazo sigue en stock (rotación mediana ${medianRotationDays} días > ${validHorizon} días): su valor neto estimado se separa del efectivo libre ($0).`
            : `Con rotación mediana de ${medianRotationDays} días (≤ ${validHorizon} días), la reinversión única se estima convertida en efectivo al día ${validHorizon}.`
    ];

    if (pendingPurchaseDebt) {
        assumptions.push(
            `Dato pendiente de revisión: la unidad registra deuda de compra pendiente por ${pendingPurchaseDebt.currency} ${pendingPurchaseDebt.amount.toLocaleString('es-AR', { maximumFractionDigits: 2 })}; confirmar si se cancela al momento de la venta.`
        );
    }

    return {
        status: 'ready',
        statusLabel: `Estimación a ${validHorizon} días`,
        readOnly: true,
        horizonDays: validHorizon,
        estimateLabel: `Estimación a ${validHorizon} días`,
        currency,
        stockDays,
        ownership,
        capital: {
            currency,
            acquisitionCost: acquisitionCostConverted,
            vehicleExpensesTotal: vehicleExpensesConverted,
            totalHistoricalCost,
            ownHistoricalCapital,
            partnerHistoricalCapital,
            pendingPurchaseDebt
        },
        exitPrice: {
            amount: exitInfo.exitPrice,
            currency,
            sourceType: exitInfo.sourceType,
            sourceLabel: exitInfo.sourceLabel,
            isVerifiedOffer: exitInfo.isVerifiedOffer,
            warning: exitInfo.warning
        },
        sellToday: sellTodaySummary,
        benchmark,
        holdScenario,
        reinvestScenario,
        comparison,
        missingData: [],
        assumptions
    };
}
