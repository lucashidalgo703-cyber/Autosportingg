import { stockCurrency, stockOwnership, stockValuation } from './inventoryStock.js';
import { roundMoney } from './saleCommercial.js';

// Work from the persisted record, not Mongoose's historical defaults (50%, USD).
// Only revises the allocation and an existing commitment. Never issues payments.
export function revisedPurchaseAllocation(raw, updates) {
    const next = { ...raw, ...updates };
    if (raw.tradeInOrigin?.saleId && updates.purchasePrice !== undefined) {
        // The PATCH endpoint also updates the originating trade-in at this cost.
        next.tradeInOrigin = { ...raw.tradeInOrigin, value: updates.purchasePrice,
            currency: updates.purchaseCurrency || raw.purchaseCurrency || raw.tradeInOrigin.currency };
    }
    const changedInvestor = Object.hasOwn(updates, 'investor');
    const share = updates.investor?.percentage;
    if (changedInvestor && (typeof share !== 'number' || !Number.isFinite(share) || share < 0 || share > 100 ||
        (share === 0 && String(updates.investor?.name || '').trim()))) {
        throw new Error('Verificá la participación del inversor entre 0 y 100%.');
    }
    if (changedInvestor) {
        // Explicit removal also clears the legacy flags used as fallbacks.
        next.jointOwnership = undefined;
        next.purchasePaymentState = raw.purchasePaymentState && { ...raw.purchasePaymentState, isSharedInvestment: false };
        next.isSharedInvestment = share > 0;
    }
    const ownership = stockOwnership(next);
    if (changedInvestor && share > 0 && ownership.type === 'consignacion') {
        throw new Error('Revisá el origen. Una consignación no puede tener inversión compartida.');
    }
    const result = {};
    const state = raw.purchasePaymentState;
    const value = stockValuation(next);
    const shared = ownership.investorPct > 0;
    const partnerName = shared ? ownership.investorName : '';
    const agency = ownership.ownPct;
    const allocated = value.purchase && value.purchaseCurrency && agency !== null && !value.excludedFromCapital;
    const agencyCost = allocated ? roundMoney(value.purchase * agency / 100) : 0;
    const costs = allocated ? {
        agencyCost, partnerContribution: roundMoney(value.purchase - agencyCost), currency: value.purchaseCurrency
    } : {};
    if (agency === null) return result; // do not assume an unknown split
    if (raw.jointOwnership?.hasPartner || shared) {
        result.jointOwnership = {
            ...raw.jointOwnership, hasPartner: shared, partnerPercentage: ownership.investorPct,
            agencyPercentage: agency, partnerName, ...costs
        };
    }
    if (!state) return result;
    const payment = { ...state, isSharedInvestment: shared, partnerPercentage: ownership.investorPct, partnerCompany: partnerName };
    result.purchasePaymentState = payment;
    // A price correction on third-party stock must not erase a recorded obligation.
    if (!allocated) return result;
    const payments = state.payments || [];
    const paid = roundMoney(payments.length ? payments.reduce((sum, entry) => sum + Number(entry.amount || 0), 0) : Number(state.amountPaid || 0));
    const historical = state.modality === 'ya_pagado_historico' && !payments.length;
    const paidCurrency = stockCurrency(state.currency);
    if (paid > 0 && !historical && paidCurrency !== value.purchaseCurrency) {
        throw new Error('La moneda de los pagos registrados no coincide con la compra. Revisá la conciliación antes de modificarla.');
    }
    // Preserve the monetary evidence of legacy payments recorded in another currency.
    if (!(historical && paid > 0 && paidCurrency !== value.purchaseCurrency)) {
        Object.assign(payment, costs, { totalCost: value.purchase });
    }
    if (historical || state.status === 'pagado') {
        payment.pendingDebt = 0;
        if (historical && ['pendiente', 'parcial'].includes(state.status)) payment.status = 'conciliacion_pendiente';
    } else if (['pendiente', 'parcial'].includes(state.status)) {
        payment.pendingDebt = Math.max(0, roundMoney(agencyCost - paid));
        payment.status = !payment.pendingDebt ? 'pagado' : paid > 0 ? 'parcial' : 'pendiente';
    }
    return result;
}
