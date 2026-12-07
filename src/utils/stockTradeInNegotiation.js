// Pure read-only trade-in wheel negotiation simulator (Intelligence 2.0 - Delivery 2).
// Reuses verified ownership/cost rules (inventoryStock.js), purchase payment state (carPurchasePayment.js),
// and canonical commercial rounding/commissions (saleCommercial.js) without altering cash negotiation.

import { stockCurrency, stockValuation } from './inventoryStock.js';
import { getCarPurchasePaymentSummary } from './carPurchasePayment.js';
import { computeCommissionAmount, parseArgentineMoney, roundMoney } from './saleCommercial.js';

const MAX_MONEY = 1e12;
const number = value => value === null || value === undefined || value === '' ? null : (() => {
    const parsed = parseArgentineMoney(value);
    return Number.isFinite(parsed) ? parsed : null;
})();
const issue = (field, message) => ({ field, message });
const uniqueIssues = values => [...new Map(values.map(value => [value.field, value])).values()];
const moneyLabel = (value, currency) => (currency === 'ARS' ? '$' : 'USD ') + Number(value).toLocaleString('es-AR', { maximumFractionDigits: 2 });

function converted(amount, from, to, exchangeRate) {
    if (amount === 0 || from === to) return roundMoney(amount);
    if (!(exchangeRate > 0) || !from || !to) return null;
    return roundMoney(to === 'ARS' ? amount * exchangeRate : amount / exchangeRate);
}

function resolveLeg1Commission(settings, currency, exchangeRate) {
    const missing = [];
    const mode = settings?.mode === 'percent' ? 'percent' : 'fixed';
    const percent = mode === 'percent' ? number(settings?.percent ?? 0) : 0;
    const fixed = mode === 'fixed' ? number(settings?.extraAmount ?? 0) : 0;
    if (percent === null || percent < 0 || percent >= 100) {
        missing.push(issue('commission.percent', 'La comisión porcentual del tramo 1 debe ser válida y menor al 100%.'));
    }
    if (fixed === null || fixed < 0 || fixed > MAX_MONEY) {
        missing.push(issue('commission.extraAmount', 'Falta un importe válido de comisión del tramo 1.'));
    }
    const fixedCurrency = fixed > 0 ? stockCurrency(settings?.extraCurrency) || currency : currency;
    const fixedAmount = fixed !== null ? converted(fixed, fixedCurrency, currency, exchangeRate) : null;
    if (fixed > 0 && fixedAmount === null) {
        missing.push(issue('commission.exchangeRate', `Falta tipo de cambio registrado para convertir la comisión fija del tramo 1 (${fixedCurrency} a ${currency}).`));
    }
    return {
        missing,
        mode,
        effectivePercent: percent || 0,
        fixedAmount: fixedAmount || 0,
        sourceLabel: settings?.sourceLabel || settings?.label || 'Panel comercial del CRM'
    };
}

function resolveIncomingCommission(input, incomingResaleGross, currency, exchangeRate) {
    const mode = input?.incomingCommissionMode === 'percent' ? 'percent' : 'fixed';
    if (mode === 'percent') {
        const pct = number(input?.incomingCommissionPercent ?? 0);
        if (pct === null || pct < 0 || pct >= 100) {
            return { ok: false, amount: null, percent: null, label: 'Comisión tramo 2 inválida', reason: 'La comisión porcentual de reventa debe ser entre 0% y menor a 100%.' };
        }
        const amount = incomingResaleGross !== null ? computeCommissionAmount(incomingResaleGross, pct) : null;
        return {
            ok: true,
            amount,
            percent: pct,
            label: pct > 0 ? `Comisión reventa entrante (${pct}%)` : 'Sin comisión configurada para reventa entrante'
        };
    }

    const fixedRaw = number(input?.incomingCommissionFixed ?? 0);
    if (fixedRaw === null || fixedRaw < 0 || fixedRaw > MAX_MONEY) {
        return { ok: false, amount: null, percent: 0, label: 'Comisión tramo 2 inválida', reason: 'La comisión fija de reventa debe ser cero o positiva.' };
    }
    if (fixedRaw === 0) {
        return { ok: true, amount: 0, percent: 0, label: 'Sin comisión configurada para reventa entrante' };
    }
    const cur = stockCurrency(input?.incomingCommissionCurrency) || currency;
    const conv = converted(fixedRaw, cur, currency, exchangeRate);
    if (conv === null) {
        return { ok: false, amount: null, percent: 0, label: 'Comisión tramo 2 pendiente de convertir', reason: `Falta tipo de cambio registrado en el CRM para convertir la comisión de reventa (${cur} a ${currency}).` };
    }
    return { ok: true, amount: conv, percent: 0, label: `Comisión fija reventa entrante (${cur})` };
}

function classifyRotationRisk(medianDays) {
    if (!Number.isFinite(Number(medianDays)) || Number(medianDays) <= 0) {
        return { riskLevel: 'pending', riskLabel: 'Riesgo de inmovilización pendiente' };
    }
    const d = Number(medianDays);
    if (d <= 30) return { riskLevel: 'low', riskLabel: 'Rotación ágil (≤ 30 días)' };
    if (d <= 60) return { riskLevel: 'medium', riskLabel: 'Rotación moderada (31–60 días)' };
    return { riskLevel: 'high', riskLabel: 'Riesgo alto de inmovilización (> 60 días)' };
}

function solveMinDifferenceForConstraint({ evaluate, predicate, minSearch = 0, maxSearch = MAX_MONEY }) {
    if (predicate(evaluate(minSearch))) return minSearch;
    let high = Math.min(maxSearch, Math.max(100000, minSearch + 1000000));
    while (high < maxSearch && !predicate(evaluate(high))) {
        high = Math.min(maxSearch, high * 2);
    }
    if (!predicate(evaluate(high))) return null;
    let low = minSearch;
    while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (predicate(evaluate(mid))) high = mid;
        else low = mid + 1;
    }
    return predicate(evaluate(low)) ? low : null;
}

/**
 * Simulates a 1-to-1 trade-in wheel negotiation (1 outgoing unit + 1 incoming trade-in + cash difference).
 * Strictly read-only: preserves cash negotiation behavior and policy, counts every expense once,
 * cancels trade-in allowance across the full wheel, separates purchase debt from profit double-deduction,
 * separates already-collected deposits from new closing cash, recalculates price-dependent commissions,
 * and flags pending figures without discarding calculable numbers.
 */
export function simulateTradeInNegotiation({
    vehicle = {},
    draftSale = null,
    activeReservation = null,
    commissionSettings = null,
    saleExpenses = [],
    exchangeRate = null,
    legacyTradeInOrigin = null,
    daysBreakdown = null,
    outgoingBenchmark = null,
    incomingBenchmark = null,
    cashPolicyRule = null,
    input = {}
} = {}) {
    const resolvedVehicle = legacyTradeInOrigin?.saleId && !vehicle.tradeInOrigin?.saleId
        ? { ...vehicle, tradeInOrigin: legacyTradeInOrigin }
        : vehicle;
    const valuation = stockValuation(resolvedVehicle);
    const purchasePayment = getCarPurchasePaymentSummary(resolvedVehicle);
    const rate = number(exchangeRate);
    const validRate = rate > 0 && rate <= MAX_MONEY ? rate : null;

    const currency = stockCurrency(input?.currency)
        || valuation.askingCurrency
        || valuation.purchaseCurrency
        || 'ARS';

    const pendingFigures = [];
    const missingFields = [];
    const addMissing = (field, message) => {
        if (!missingFields.some(m => m.field === field)) missingFields.push(issue(field, message));
    };
    const addPending = (figure, label, reason) => {
        if (!pendingFigures.some(p => p.figure === figure)) pendingFigures.push({ figure, label, reason });
    };

    // 1. Outgoing vehicle ownership, historical cost, disbursed capital & purchase debt
    const ownership = {
        type: valuation.type,
        label: valuation.label,
        ownershipKnown: valuation.ownershipKnown,
        shared: ['compartido', 'inversor'].includes(valuation.type),
        agencyPercent: ['consignacion', 'tercero'].includes(valuation.type) ? 0 : valuation.ownPct,
        partnerPercent: valuation.investorPct,
        partnerName: valuation.investorName || null
    };

    if (!valuation.ownershipKnown) {
        const msg = 'Falta porcentaje de participación pactada con el socio sobre la unidad saliente.';
        addMissing('ownership', msg);
        addPending('gananciaPropiaRueda', 'Ganancia propia proyectada de la rueda', msg);
        addPending('efectivoPropioAlCierre', 'Efectivo propio al cierre', msg);
        addPending('diferenciaMinima', 'Diferencia mínima a cobrar', msg);
        addPending('diferenciaIdeal', 'Diferencia ideal a cobrar', msg);
    }
    if (['consignacion', 'tercero'].includes(valuation.type)) {
        const msg = 'La unidad saliente es de consignación/tercero sin capital propio verificable para simular la rueda.';
        addMissing('ownership_third_party', msg);
        addPending('gananciaPropiaRueda', 'Ganancia propia proyectada de la rueda', msg);
        addPending('efectivoPropioAlCierre', 'Efectivo propio al cierre', msg);
        addPending('diferenciaMinima', 'Diferencia mínima a cobrar', msg);
        addPending('diferenciaIdeal', 'Diferencia ideal a cobrar', msg);
    }

    let outgoingAcquisitionCost = null;
    let outgoingVehicleExpenses = null;
    let outgoingTotalCost = null;
    let outgoingOwnHistoricalCapital = null;
    let outgoingPartnerHistoricalCapital = null;
    let outgoingOwnDisbursedCapital = null;
    let enforceablePurchaseDebt = 0;
    let purchaseDebtReady = true;

    for (const mi of valuation.missingFields) {
        if (mi.scope === 'cost') addMissing(mi.field, mi.message);
    }

    if (valuation.costComplete && valuation.hasCost) {
        outgoingAcquisitionCost = converted(valuation.purchase, valuation.purchaseCurrency, currency, validRate);
        if (outgoingAcquisitionCost === null) {
            const msg = `Falta tipo de cambio registrado en el CRM para convertir el costo de la saliente (${valuation.purchaseCurrency} a ${currency}).`;
            addMissing('exchangeRate.outgoingAcquisition', msg);
            addPending('gananciaTotalRueda', 'Ganancia proyectada de la rueda', msg);
            addPending('gananciaPropiaRueda', 'Ganancia propia proyectada de la rueda', msg);
        } else {
            let tot = 0, own = 0, inv = 0, ok = true;
            for (const row of valuation.costRows) {
                if (!row.currency || !row.allocationComplete) {
                    ok = false;
                    addMissing('costAllocation', 'Hay costos de la unidad saliente sin moneda o sin asignación completa entre AutoSporting y el socio.');
                    break;
                }
                const rt = converted(row.total, row.currency, currency, validRate);
                const ro = converted(row.own, row.currency, currency, validRate);
                const ri = converted(row.investor, row.currency, currency, validRate);
                if (rt === null || ro === null || ri === null) {
                    ok = false;
                    addMissing(`exchangeRate.outgoing.${row.currency}`, `Falta tipo de cambio registrado en el CRM para convertir gastos de la saliente (${row.currency} a ${currency}).`);
                    break;
                }
                tot = roundMoney(tot + rt);
                own = roundMoney(own + ro);
                inv = roundMoney(inv + ri);
            }
            if (ok) {
                outgoingTotalCost = tot;
                outgoingOwnHistoricalCapital = own;
                outgoingPartnerHistoricalCapital = inv;
                outgoingVehicleExpenses = roundMoney(Math.max(0, outgoingTotalCost - outgoingAcquisitionCost));

                if (purchasePayment && !purchasePayment.isHistorical && !purchasePayment.calculationPending) {
                    const debtCur = stockCurrency(purchasePayment.currency) || valuation.purchaseCurrency || currency;
                    const debtConv = converted(purchasePayment.pendingDebt || 0, debtCur, currency, validRate);
                    const paidConv = converted(purchasePayment.amountPaid || 0, debtCur, currency, validRate);
                    if (debtConv === null || paidConv === null) {
                        purchaseDebtReady = false;
                        const msg = `Falta tipo de cambio registrado para convertir la deuda de compra de la saliente (${debtCur} a ${currency}).`;
                        addMissing('exchangeRate.purchaseDebt', msg);
                        addPending('efectivoPropioAlCierre', 'Efectivo propio al cierre', msg);
                    } else {
                        enforceablePurchaseDebt = Math.max(0, debtConv);
                        const ownAcqConv = valuation.acquisitionSplit?.own !== null && valuation.acquisitionSplit?.own !== undefined
                            ? converted(valuation.acquisitionSplit.own, valuation.purchaseCurrency, currency, validRate)
                            : null;
                        const ownVehExp = ownAcqConv !== null ? roundMoney(Math.max(0, outgoingOwnHistoricalCapital - ownAcqConv)) : 0;
                        outgoingOwnDisbursedCapital = roundMoney(Math.min(ownAcqConv ?? paidConv, paidConv) + ownVehExp);
                    }
                } else {
                    enforceablePurchaseDebt = 0;
                    outgoingOwnDisbursedCapital = outgoingOwnHistoricalCapital;
                }
            }
        }
    }

    // Leg 1 direct commercial expenses (counted ONCE)
    const rawSaleExpenses1 = Array.isArray(saleExpenses) ? saleExpenses : [];
    let outgoingSaleExpensesTotal = 0;
    let saleExpenses1Ok = true;
    for (const [idx, exp] of rawSaleExpenses1.entries()) {
        const amt = number(exp?.amount);
        const expCur = stockCurrency(exp?.currency) || currency;
        if (amt === null || amt < 0) {
            saleExpenses1Ok = false;
            addMissing(`saleExpenses.${idx}`, 'Existe un gasto comercial inválido en el borrador vigente.');
            break;
        }
        const conv = converted(amt, expCur, currency, validRate);
        if (conv === null) {
            saleExpenses1Ok = false;
            addMissing(`exchangeRate.saleExpense.${idx}`, `Falta tipo de cambio registrado para convertir el gasto comercial (${expCur} a ${currency}).`);
            break;
        }
        outgoingSaleExpensesTotal = roundMoney(outgoingSaleExpensesTotal + conv);
    }

    const extraClosingExpRaw = number(input?.outgoingClosingExpenses ?? 0);
    if (extraClosingExpRaw !== null && extraClosingExpRaw > 0) {
        const extraCur = stockCurrency(input?.outgoingClosingExpensesCurrency) || currency;
        const extraConv = converted(extraClosingExpRaw, extraCur, currency, validRate);
        if (extraConv === null) {
            saleExpenses1Ok = false;
            addMissing('exchangeRate.outgoingClosingExpenses', `Falta tipo de cambio para convertir gastos adicionales del cierre (${extraCur} a ${currency}).`);
        } else {
            outgoingSaleExpensesTotal = roundMoney(outgoingSaleExpensesTotal + extraConv);
        }
    }

    const effectiveComm1Settings = input?.outgoingCommissionMode
        ? {
            mode: input.outgoingCommissionMode,
            percent: input.outgoingCommissionPercent,
            extraAmount: input.outgoingCommissionFixed,
            extraCurrency: input.outgoingCommissionCurrency || currency,
            sourceLabel: 'Comisión simulada tramo 1'
        }
        : (commissionSettings || { mode: 'fixed', extraAmount: 0, sourceLabel: 'Panel comercial del CRM' });
    const comm1Resolved = resolveLeg1Commission(effectiveComm1Settings, currency, validRate);
    for (const m of comm1Resolved.missing) addMissing(m.field, m.message);

    const calcLeg1Commission = (outgoingPrice) => {
        if (comm1Resolved.missing.length > 0 || !(outgoingPrice > 0)) return 0;
        const pctAmt = comm1Resolved.effectivePercent > 0 ? computeCommissionAmount(outgoingPrice, comm1Resolved.effectivePercent) : 0;
        return roundMoney(pctAmt + (comm1Resolved.fixedAmount || 0));
    };

    // Already-collected deposits (must NOT be treated as fresh cash at closing!)
    let alreadyCollectedDeposit = 0;
    let depositSourceLabel = 'Sin seña previa registrada';
    let depositOk = true;
    const explicitDeposit = number(input?.alreadyCollectedDeposit);
    if (explicitDeposit !== null && explicitDeposit >= 0) {
        const depCur = stockCurrency(input?.alreadyCollectedDepositCurrency) || currency;
        const depConv = converted(explicitDeposit, depCur, currency, validRate);
        if (depConv === null) {
            depositOk = false;
            addMissing('exchangeRate.deposit', `Falta tipo de cambio registrado para convertir la seña ya cobrada (${depCur} a ${currency}).`);
        } else {
            alreadyCollectedDeposit = depConv;
            depositSourceLabel = depConv > 0 ? 'Seña ya cobrada ingresada en la simulación' : 'Sin seña previa';
        }
    } else if (activeReservation && Number(activeReservation.depositAmount) > 0) {
        const depCur = stockCurrency(activeReservation.depositCurrency) || currency;
        const depConv = converted(Number(activeReservation.depositAmount), depCur, currency, validRate);
        if (depConv === null) {
            depositOk = false;
            addMissing('exchangeRate.reservationDeposit', `Falta tipo de cambio registrado para convertir la seña de la reserva activa (${depCur} a ${currency}).`);
        } else {
            alreadyCollectedDeposit = depConv;
            depositSourceLabel = `Seña ya cobrada en reserva activa (${depCur})`;
        }
    } else if (draftSale && Number(draftSale.depositAppliedAmount) > 0) {
        const depCur = stockCurrency(draftSale.depositAppliedCurrency || draftSale.saleCurrency) || currency;
        const depConv = converted(Number(draftSale.depositAppliedAmount), depCur, currency, validRate);
        if (depConv === null) {
            depositOk = false;
            addMissing('exchangeRate.draftDeposit', `Falta tipo de cambio registrado para convertir la seña aplicada en borrador (${depCur} a ${currency}).`);
        } else {
            alreadyCollectedDeposit = depConv;
            depositSourceLabel = `Seña ya cobrada en borrador (${depCur})`;
        }
    }

    // 2. Offer inputs: outgoing agreed price, offered trade-in allowance, offered difference (by subtraction)
    const agreedPriceInput = number(input?.outgoingAgreedPrice);
    const outgoingAgreedPrice = agreedPriceInput !== null && agreedPriceInput > 0
        ? roundMoney(agreedPriceInput)
        : (valuation.hasPrice && valuation.askingCurrency === currency ? valuation.asking : null);

    const offeredTradeInRaw = number(input?.offeredTradeInValue);
    const offeredTradeInValue = offeredTradeInRaw !== null && offeredTradeInRaw >= 0 ? roundMoney(offeredTradeInRaw) : null;

    const directDiffRaw = number(input?.offeredDifference);
    let offeredDifference = null;
    let offeredDifferenceSource = 'missing';
    if (outgoingAgreedPrice !== null && offeredTradeInValue !== null) {
        offeredDifference = roundMoney(outgoingAgreedPrice - offeredTradeInValue);
        offeredDifferenceSource = 'computed_by_subtraction';
    } else if (directDiffRaw !== null && directDiffRaw >= 0) {
        offeredDifference = roundMoney(directDiffRaw);
        offeredDifferenceSource = 'direct_input';
    }

    // 3. Incoming vehicle resale estimate, provenance, post-close prep, leg 2 expenses & commission
    const resaleProvenance = input?.incomingResaleProvenance === 'historial_comparable'
        ? 'historial_comparable'
        : 'estimacion_manual';
    const resaleProvenanceLabel = resaleProvenance === 'historial_comparable'
        ? 'Referencia histórica de operaciones cerradas comparables'
        : 'Estimación manual del propietario';

    const resaleGrossRaw = number(input?.incomingResaleGross);
    const resaleCur = stockCurrency(input?.incomingResaleCurrency) || currency;
    let incomingResaleGross = null;
    if (resaleGrossRaw === null || resaleGrossRaw <= 0 || resaleGrossRaw > MAX_MONEY) {
        const msg = 'Falta ingresar un precio estimado de reventa bruta válido para la unidad entrante.';
        addMissing('incomingResaleGross', msg);
        addPending('gananciaTotalRueda', 'Ganancia proyectada de la rueda', msg);
        addPending('gananciaPropiaRueda', 'Ganancia propia proyectada de la rueda', msg);
        addPending('diferenciaMinima', 'Diferencia mínima a cobrar', msg);
        addPending('diferenciaIdeal', 'Diferencia ideal a cobrar', msg);
    } else {
        incomingResaleGross = converted(resaleGrossRaw, resaleCur, currency, validRate);
        if (incomingResaleGross === null) {
            const msg = `Falta tipo de cambio registrado en el CRM para convertir la reventa estimada de la entrante (${resaleCur} a ${currency}).`;
            addMissing('exchangeRate.incomingResale', msg);
            addPending('reventaEntranteConvertida', 'Reventa estimada de la entrante en moneda de la operación', msg);
            addPending('gananciaTotalRueda', 'Ganancia proyectada de la rueda', msg);
            addPending('gananciaPropiaRueda', 'Ganancia propia proyectada de la rueda', msg);
            addPending('diferenciaMinima', 'Diferencia mínima a cobrar', msg);
            addPending('diferenciaIdeal', 'Diferencia ideal a cobrar', msg);
        }
    }

    // Incoming prep expenses (paid AFTER close -> counted ONCE in wheel profit, NOT deducted from cash at close)
    const prepRaw = number(input?.incomingPrepExpenses ?? 0);
    const prepCur = stockCurrency(input?.incomingPrepCurrency) || currency;
    let incomingPrepExpenses = 0;
    let prepOk = true;
    if (prepRaw === null || prepRaw < 0 || prepRaw > MAX_MONEY) {
        prepOk = false;
        addMissing('incomingPrepExpenses', 'El gasto de preparación de la entrante debe ser cero o positivo.');
    } else if (prepRaw > 0) {
        const conv = converted(prepRaw, prepCur, currency, validRate);
        if (conv === null) {
            prepOk = false;
            addMissing('exchangeRate.incomingPrep', `Falta tipo de cambio registrado para convertir la preparación de la entrante (${prepCur} a ${currency}).`);
        } else {
            incomingPrepExpenses = conv;
        }
    }

    const saleExp2Raw = number(input?.incomingSaleExpenses ?? 0);
    const saleExp2Cur = stockCurrency(input?.incomingSaleExpensesCurrency) || currency;
    let incomingSaleExpenses = 0;
    let saleExp2Ok = true;
    if (saleExp2Raw === null || saleExp2Raw < 0 || saleExp2Raw > MAX_MONEY) {
        saleExp2Ok = false;
        addMissing('incomingSaleExpenses', 'Los gastos comerciales del tramo 2 deben ser cero o positivos.');
    } else if (saleExp2Raw > 0) {
        const conv = converted(saleExp2Raw, saleExp2Cur, currency, validRate);
        if (conv === null) {
            saleExp2Ok = false;
            addMissing('exchangeRate.incomingSaleExpenses', `Falta tipo de cambio registrado para convertir gastos de venta del tramo 2 (${saleExp2Cur} a ${currency}).`);
        } else {
            incomingSaleExpenses = conv;
        }
    }

    const comm2 = resolveIncomingCommission(input, incomingResaleGross, currency, validRate);
    if (!comm2.ok) addMissing('incomingCommission', comm2.reason);

    const incomingResaleNet = (incomingResaleGross !== null && prepOk && saleExp2Ok && comm2.ok)
        ? roundMoney(incomingResaleGross - incomingPrepExpenses - incomingSaleExpenses - (comm2.amount || 0))
        : null;

    // 4. Shared ownership agreement check for mixed trade-in + cash operations
    const partnerRuleMissing = ownership.ownershipKnown && ownership.partnerPercent > 0
        && !['cash_first', 'proportional'].includes(input?.partnerCashSettlementRule);
    if (partnerRuleMissing) {
        const msg = 'Falta acuerdo registrado sobre quién recibe el efectivo al cierre y quién asume la unidad entrante en permuta con el socio.';
        addMissing('partnerTradeInSplit', msg);
        addPending('efectivoPropioAlCierre', 'Efectivo propio al cierre', msg);
        addPending('gananciaPropiaRueda', 'Ganancia propia proyectada de la rueda', msg);
        addPending('diferenciaMinima', 'Diferencia mínima a cobrar', msg);
        addPending('diferenciaIdeal', 'Diferencia ideal a cobrar', msg);
    }

    // 5. Rotation & immobilization risk
    const incomingRotationSufficient = Boolean(incomingBenchmark?.sufficient);
    const incomingRisk = classifyRotationRisk(incomingRotationSufficient ? incomingBenchmark.medianRotationDays : null);
    if (!incomingRotationSufficient) {
        addPending(
            'rotacionEntrante',
            'Rotación estimada y riesgo de inmovilización de la entrante',
            incomingBenchmark?.missingReason || `Faltan operaciones cerradas comparables en ${currency} para estimar días de rotación de la entrante.`
        );
    }

    // 6. Evaluator at any cash difference D
    const counterofferMode = input?.counterofferMode === 'adjust_outgoing_price'
        ? 'adjust_outgoing_price'
        : 'adjust_trade_in';

    const canCalculateTotalWheelProfit = outgoingTotalCost !== null
        && incomingResaleGross !== null
        && saleExpenses1Ok
        && prepOk
        && saleExp2Ok
        && comm1Resolved.missing.length === 0
        && comm2.ok;

    const canCalculateOwnWheelProfit = canCalculateTotalWheelProfit
        && ownership.ownershipKnown
        && !['consignacion', 'tercero'].includes(ownership.type)
        && !partnerRuleMissing;

    const canCalculateOwnCashAtClose = saleExpenses1Ok
        && comm1Resolved.missing.length === 0
        && purchaseDebtReady
        && depositOk
        && ownership.ownershipKnown
        && !['consignacion', 'tercero'].includes(ownership.type)
        && !partnerRuleMissing;

    const evaluateAtDifference = (diffValue) => {
        const D = roundMoney(Number(diffValue));
        let effOutgoingPrice = outgoingAgreedPrice;
        let effTradeInValue = offeredTradeInValue;

        if (counterofferMode === 'adjust_trade_in') {
            if (outgoingAgreedPrice !== null) {
                effOutgoingPrice = outgoingAgreedPrice;
                effTradeInValue = roundMoney(outgoingAgreedPrice - D);
            }
        } else {
            if (offeredTradeInValue !== null) {
                effTradeInValue = offeredTradeInValue;
                effOutgoingPrice = roundMoney(offeredTradeInValue + D);
            } else if (outgoingAgreedPrice !== null) {
                effOutgoingPrice = outgoingAgreedPrice;
            }
        }

        const comm1 = calcLeg1Commission(effOutgoingPrice || 0);
        const comm2Amt = comm2.ok ? (comm2.amount || 0) : 0;

        // Wheel net profit: every expense counted ONCE; trade-in allowance T cancels out;
        // purchase debt is already inside outgoingTotalCost and never deducted again from profit!
        const wheelTotalNetProfit = canCalculateTotalWheelProfit
            ? roundMoney(
                D
                + incomingResaleGross
                - outgoingTotalCost
                - outgoingSaleExpensesTotal
                - comm1
                - incomingPrepExpenses
                - incomingSaleExpenses
                - comm2Amt
            )
            : null;

        let wheelOwnNetProfit = null;
        if (canCalculateOwnWheelProfit && wheelTotalNetProfit !== null) {
            wheelOwnNetProfit = ownership.partnerPercent > 0
                ? roundMoney(wheelTotalNetProfit * (ownership.agencyPercent / 100))
                : wheelTotalNetProfit;
        }

        let partnerCashSettlement = 0;
        let cashAtClose = null;
        if (canCalculateOwnCashAtClose) {
            if (ownership.partnerPercent > 0 && wheelTotalNetProfit !== null) {
                const partnerProfitShare = roundMoney(wheelTotalNetProfit * (ownership.partnerPercent / 100));
                const partnerFullSettlement = Math.max(0, roundMoney((outgoingPartnerHistoricalCapital || 0) + partnerProfitShare));
                partnerCashSettlement = input?.partnerCashSettlementRule === 'proportional' && effOutgoingPrice > 0
                    ? roundMoney(partnerFullSettlement * Math.max(0, Math.min(1, D / effOutgoingPrice)))
                    : partnerFullSettlement;
            }
            cashAtClose = roundMoney(
                D
                - alreadyCollectedDeposit
                - outgoingSaleExpensesTotal
                - comm1
                - enforceablePurchaseDebt
                - partnerCashSettlement
            );
        }

        const cashAfterIncomingPrep = cashAtClose !== null && prepOk
            ? roundMoney(cashAtClose - incomingPrepExpenses)
            : null;

        return {
            difference: D,
            outgoingPrice: effOutgoingPrice,
            tradeInValue: effTradeInValue,
            commissionLeg1: comm1,
            commissionLeg2: comm2Amt,
            wheelTotalNetProfit,
            wheelOwnNetProfit,
            partnerCashSettlement,
            cashAtClose,
            cashAfterIncomingPrep
        };
    };

    // 7. Objectives (cash-only policy is NEVER silently extended to trade-in wheel!)
    const minWheelProfit = number(input?.minWheelProfit);
    const minCashAtClose = number(input?.minCashAtClose);
    const targetWheelProfit = number(input?.targetWheelProfit);
    const targetCashAtClose = number(input?.targetCashAtClose);

    const hasMinProfitObj = minWheelProfit !== null && minWheelProfit >= 0 && minWheelProfit <= MAX_MONEY;
    const hasMinCashObj = minCashAtClose !== null && minCashAtClose >= 0 && minCashAtClose <= MAX_MONEY;
    const hasTargetProfitObj = targetWheelProfit !== null && targetWheelProfit >= 0 && targetWheelProfit <= MAX_MONEY;
    const hasTargetCashObj = targetCashAtClose !== null && targetCashAtClose >= 0 && targetCashAtClose <= MAX_MONEY;

    const solveCounteroffer = ({ kind, reqProfit, reqCash, hasProfit, hasCash }) => {
        const pendingReasons = [];
        if (!hasProfit && !hasCash) {
            pendingReasons.push(
                kind === 'minimum'
                    ? 'Ingresá ganancia mínima y/o efectivo mínimo al cierre como supuestos de esta simulación (la política de contado no se extiende automáticamente a la rueda).'
                    : 'Ingresá ganancia objetivo y/o efectivo deseado al cierre como supuestos de esta simulación.'
            );
        }
        if (hasProfit && !canCalculateOwnWheelProfit) {
            pendingReasons.push('No se puede despejar la diferencia por ganancia hasta resolver los datos pendientes de costo, reventa o reparto con socio.');
        }
        if (hasCash && !canCalculateOwnCashAtClose) {
            pendingReasons.push('No se puede despejar la diferencia por liquidez hasta resolver los datos pendientes de deuda, seña o reparto con socio.');
        }

        if (pendingReasons.length > 0) {
            addPending(
                kind === 'minimum' ? 'diferenciaMinima' : 'diferenciaIdeal',
                kind === 'minimum' ? 'Diferencia mínima a cobrar' : 'Diferencia ideal a cobrar',
                pendingReasons[0]
            );
            return { status: 'pending', difference: null, pendingReasons };
        }

        const diffForProfit = hasProfit
            ? solveMinDifferenceForConstraint({
                evaluate: evaluateAtDifference,
                predicate: ev => ev.wheelOwnNetProfit !== null && ev.wheelOwnNetProfit >= reqProfit
            })
            : 0;
        const diffForLiquidity = hasCash
            ? solveMinDifferenceForConstraint({
                evaluate: evaluateAtDifference,
                predicate: ev => ev.cashAtClose !== null && ev.cashAtClose >= reqCash
            })
            : 0;

        if (diffForProfit === null || diffForLiquidity === null) {
            const msg = 'No se encontró una diferencia válida dentro del rango permitido para cumplir los objetivos ingresados.';
            addPending(
                kind === 'minimum' ? 'diferenciaMinima' : 'diferenciaIdeal',
                kind === 'minimum' ? 'Diferencia mínima a cobrar' : 'Diferencia ideal a cobrar',
                msg
            );
            return { status: 'pending', difference: null, pendingReasons: [msg] };
        }

        const requiredDiff = Math.max(diffForProfit, diffForLiquidity);
        const solved = evaluateAtDifference(requiredDiff);

        let bindingConstraint = 'both';
        if (hasProfit && hasCash) {
            if (diffForLiquidity > diffForProfit) bindingConstraint = 'liquidity';
            else if (diffForProfit > diffForLiquidity) bindingConstraint = 'profit';
            else bindingConstraint = 'both';
        } else if (!hasProfit && hasCash) {
            bindingConstraint = 'liquidity';
        } else {
            bindingConstraint = 'profit';
        }

        const newTradeInValue = counterofferMode === 'adjust_trade_in' && outgoingAgreedPrice !== null
            ? roundMoney(outgoingAgreedPrice - requiredDiff)
            : solved.tradeInValue;
        const tradeInAdjustment = (newTradeInValue !== null && offeredTradeInValue !== null)
            ? roundMoney(newTradeInValue - offeredTradeInValue)
            : null;

        return {
            status: 'ready',
            difference: requiredDiff,
            requiredByProfit: hasProfit ? diffForProfit : null,
            requiredByLiquidity: hasCash ? diffForLiquidity : null,
            bindingConstraint,
            bindingLabel: bindingConstraint === 'liquidity'
                ? (kind === 'minimum' ? 'Liquidez mínima al cierre' : 'Liquidez deseada al cierre')
                : bindingConstraint === 'profit'
                    ? (kind === 'minimum' ? 'Ganancia mínima de la rueda' : 'Ganancia objetivo de la rueda')
                    : 'Ganancia y liquidez en simultáneo',
            newTradeInValue,
            tradeInAdjustment,
            newOutgoingPrice: solved.outgoingPrice,
            commissionLeg1: solved.commissionLeg1,
            wheelTotalNetProfit: solved.wheelTotalNetProfit,
            wheelOwnNetProfit: solved.wheelOwnNetProfit,
            cashAtClose: solved.cashAtClose,
            cashAfterIncomingPrep: solved.cashAfterIncomingPrep,
            pendingReasons: []
        };
    };

    const minCounteroffer = solveCounteroffer({
        kind: 'minimum',
        reqProfit: minWheelProfit,
        reqCash: minCashAtClose,
        hasProfit: hasMinProfitObj,
        hasCash: hasMinCashObj
    });

    const effectiveTargetProfit = hasTargetProfitObj
        ? Math.max(targetWheelProfit, hasMinProfitObj ? minWheelProfit : 0)
        : (hasMinProfitObj ? minWheelProfit : null);
    const effectiveTargetCash = hasTargetCashObj
        ? Math.max(targetCashAtClose, hasMinCashObj ? minCashAtClose : 0)
        : (hasMinCashObj ? minCashAtClose : null);

    const idealCounteroffer = solveCounteroffer({
        kind: 'ideal',
        reqProfit: effectiveTargetProfit,
        reqCash: effectiveTargetCash,
        hasProfit: hasTargetProfitObj || (hasTargetCashObj && hasMinProfitObj),
        hasCash: hasTargetCashObj || (hasTargetProfitObj && hasMinCashObj)
    });

    // 8. Evaluate received offer
    const offerEval = offeredDifference !== null ? evaluateAtDifference(offeredDifference) : null;
    const profitBreakdown = offerEval && canCalculateTotalWheelProfit
        ? [
            { key: 'difference', label: 'Diferencia de contado cobrada', amount: offerEval.difference },
            { key: 'incoming_resale_gross', label: `Reventa estimada bruta de la entrante (${resaleProvenanceLabel})`, amount: incomingResaleGross },
            { key: 'outgoing_cost', label: 'Costo histórico acumulado de la saliente (compra/toma + taller)', amount: -outgoingTotalCost },
            ...(outgoingSaleExpensesTotal > 0 ? [{ key: 'sale_expenses_1', label: 'Gastos comerciales tramo 1', amount: -outgoingSaleExpensesTotal }] : []),
            ...(offerEval.commissionLeg1 > 0 ? [{ key: 'commission_1', label: 'Comisión comercial tramo 1', amount: -offerEval.commissionLeg1 }] : []),
            ...(incomingPrepExpenses > 0 ? [{ key: 'incoming_prep', label: 'Preparación de la entrante para reventa (pagada post-cierre, descontada 1 vez)', amount: -incomingPrepExpenses }] : []),
            ...(incomingSaleExpenses > 0 ? [{ key: 'sale_expenses_2', label: 'Gastos comerciales tramo 2', amount: -incomingSaleExpenses }] : []),
            ...(offerEval.commissionLeg2 > 0 ? [{ key: 'commission_2', label: 'Comisión reventa tramo 2', amount: -offerEval.commissionLeg2 }] : [])
        ]
        : [];

    const cashAtCloseBreakdown = offerEval && canCalculateOwnCashAtClose
        ? [
            { key: 'difference', label: 'Diferencia convenida en la permuta', amount: offerEval.difference },
            ...(alreadyCollectedDeposit > 0 ? [{ key: 'deposit_already_collected', label: `Menos seña ya cobrada (${depositSourceLabel})`, amount: -alreadyCollectedDeposit }] : []),
            ...(outgoingSaleExpensesTotal > 0 ? [{ key: 'sale_expenses_1', label: 'Menos gastos comerciales al cierre (tramo 1)', amount: -outgoingSaleExpensesTotal }] : []),
            ...(offerEval.commissionLeg1 > 0 ? [{ key: 'commission_1', label: 'Menos comisión al cierre (tramo 1)', amount: -offerEval.commissionLeg1 }] : []),
            ...(enforceablePurchaseDebt > 0 ? [{ key: 'purchase_debt', label: 'Menos deuda de compra exigible de la saliente', amount: -enforceablePurchaseDebt }] : []),
            ...(offerEval.partnerCashSettlement > 0 ? [{ key: 'partner_cash', label: 'Menos liquidación en efectivo al socio', amount: -offerEval.partnerCashSettlement }] : [])
        ]
        : [];

    let offerVerdict = 'pending';
    let offerVerdictLabel = 'Completá la oferta y los objetivos para comparar con la contraoferta';
    if (offerEval) {
        if (idealCounteroffer.status === 'ready' && offerEval.difference >= idealCounteroffer.difference) {
            offerVerdict = 'meets_ideal';
            offerVerdictLabel = 'La oferta alcanza o supera la diferencia ideal';
        } else if (minCounteroffer.status === 'ready' && offerEval.difference >= minCounteroffer.difference) {
            offerVerdict = 'meets_min';
            offerVerdictLabel = idealCounteroffer.status === 'ready'
                ? `Supera el mínimo; conviene contraofertar +${moneyLabel(roundMoney(idealCounteroffer.difference - offerEval.difference), currency)} para llegar a la ideal`
                : 'La oferta cumple los mínimos de ganancia y liquidez';
        } else if (minCounteroffer.status === 'ready') {
            offerVerdict = 'below_min';
            offerVerdictLabel = `Por debajo del mínimo: faltan ${moneyLabel(roundMoney(minCounteroffer.difference - offerEval.difference), currency)} de diferencia`;
        }
    }

    const assumptions = [
        'Simulación local de solo lectura: no modifica precios, stock, caja ni la política general de negociación.',
        cashPolicyRule
            ? 'La política general vigente del CRM define únicamente ganancia mínima de contado y no se extiende automáticamente a la rueda de permuta; los objetivos usados corresponden a los supuestos de esta simulación.'
            : 'Los objetivos de ganancia y liquidez de la rueda corresponden a los supuestos ingresados en esta simulación.',
        'El valor de toma se separa del precio estimado de reventa de la entrante y se cancela al combinar ambos tramos de la rueda.',
        'Cada gasto (costo histórico saliente, gastos comerciales, comisiones y preparación de la entrante) se descuenta una sola vez.',
        incomingPrepExpenses > 0
            ? `Preparación de la entrante (${moneyLabel(incomingPrepExpenses, currency)}): se abona después del cierre (no reduce el efectivo al cierre) y ya está descontada una sola vez en la ganancia de la rueda.`
            : 'Sin gastos adicionales de preparación de la entrante ingresados.',
        enforceablePurchaseDebt > 0
            ? `Deuda de compra exigible (${moneyLabel(enforceablePurchaseDebt, currency)}): ya incluida en el costo histórico de la saliente; reduce el efectivo al cierre sin volver a restarse de la ganancia.`
            : 'Sin deuda de compra exigible registrada sobre la unidad saliente.',
        alreadyCollectedDeposit > 0
            ? `Seña ya cobrada (${moneyLabel(alreadyCollectedDeposit, currency)} · ${depositSourceLabel}): identificada aparte para no tratarla como ingreso nuevo al cierre.`
            : 'Sin señas previas ya cobradas registradas sobre esta unidad.'
    ];

    const stockDays = daysBreakdown
        ? {
            totalDays: Math.max(0, Number(daysBreakdown.totalDays) || 0),
            daysAvailable: Math.max(0, Number(daysBreakdown.daysAvailable) || 0),
            intakeDate: daysBreakdown.intakeDate || null
        }
        : null;

    return {
        readOnly: true,
        currency,
        exchangeRate: validRate,
        ownership,
        outgoing: {
            daysInStock: stockDays,
            agreedPrice: outgoingAgreedPrice,
            publishedPrice: valuation.asking,
            acquisitionCost: outgoingAcquisitionCost,
            vehicleExpenses: outgoingVehicleExpenses,
            totalHistoricalCost: outgoingTotalCost,
            ownHistoricalCapital: outgoingOwnHistoricalCapital,
            ownDisbursedCapital: outgoingOwnDisbursedCapital,
            partnerHistoricalCapital: outgoingPartnerHistoricalCapital,
            enforceablePurchaseDebt: purchaseDebtReady ? enforceablePurchaseDebt : null,
            saleExpenses: outgoingSaleExpensesTotal,
            commission: comm1Resolved,
            benchmark: outgoingBenchmark || null
        },
        incoming: {
            vehicleLabel: String(input?.incomingVehicleLabel || '').trim() || 'Unidad entrante (permuta)',
            vehicleType: String(input?.incomingVehicleType || 'Auto').trim() || 'Auto',
            offeredTradeInValue,
            resaleGross: incomingResaleGross,
            resaleNet: incomingResaleNet,
            resaleProvenance,
            resaleProvenanceLabel,
            prepExpensesPostClose: prepOk ? incomingPrepExpenses : null,
            saleExpenses: saleExp2Ok ? incomingSaleExpenses : null,
            commission: comm2,
            rotation: {
                sufficient: incomingRotationSufficient,
                segmentLabel: incomingBenchmark?.segmentLabel || null,
                sampleSize: incomingBenchmark?.sampleSize ?? 0,
                minRequired: incomingBenchmark?.minRequired ?? 3,
                periodStart: incomingBenchmark?.periodStart || null,
                periodEnd: incomingBenchmark?.periodEnd || null,
                medianRotationDays: incomingBenchmark?.medianRotationDays ?? null,
                medianMarginOnCostPct: incomingBenchmark?.medianMarginOnCostPct ?? null,
                ...incomingRisk,
                missingReason: incomingBenchmark?.missingReason || null
            }
        },
        deposits: {
            alreadyCollectedAmount: depositOk ? alreadyCollectedDeposit : null,
            sourceLabel: depositSourceLabel
        },
        objectives: {
            cashPolicyExtendedAutomatically: false,
            minWheelProfit: hasMinProfitObj ? minWheelProfit : null,
            minCashAtClose: hasMinCashObj ? minCashAtClose : null,
            targetWheelProfit: hasTargetProfitObj ? targetWheelProfit : null,
            targetCashAtClose: hasTargetCashObj ? targetCashAtClose : null
        },
        offer: offerEval
            ? {
                outgoingAgreedPrice: offerEval.outgoingPrice,
                offeredTradeInValue: offerEval.tradeInValue,
                offeredDifference: offerEval.difference,
                offeredDifferenceSource,
                commissionLeg1: offerEval.commissionLeg1,
                commissionLeg2: offerEval.commissionLeg2,
                wheelTotalNetProfit: offerEval.wheelTotalNetProfit,
                wheelOwnNetProfit: offerEval.wheelOwnNetProfit,
                profitBreakdown,
                cashAtClose: offerEval.cashAtClose,
                cashAtCloseBreakdown,
                cashAfterIncomingPrep: offerEval.cashAfterIncomingPrep,
                gapToMinDifference: minCounteroffer.status === 'ready' ? roundMoney(minCounteroffer.difference - offerEval.difference) : null,
                gapToIdealDifference: idealCounteroffer.status === 'ready' ? roundMoney(idealCounteroffer.difference - offerEval.difference) : null,
                verdict: offerVerdict,
                verdictLabel: offerVerdictLabel
            }
            : null,
        counteroffers: {
            mode: counterofferMode,
            minimum: minCounteroffer,
            ideal: idealCounteroffer
        },
        missingFields: uniqueIssues(missingFields),
        pendingFigures,
        assumptions
    };
}
