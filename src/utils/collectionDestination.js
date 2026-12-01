// Shared commercial classification: collecting a procedure charge must not
// pay down the car principal, and a converted reservation must not count twice.
import { convertSaleAmount, roundMoney } from './saleCommercial.js';

const idOf = value => String(value?._id || value || '');
const amount = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
const activeIncome = tx => tx?.type === 'Ingreso' && ['activo', 'completado'].includes(String(tx.status || 'activo').toLowerCase());
export const isGestoriaCollection = tx => tx?.paymentDestination === 'gestoria';
export function isDepositCollection(tx, sale) {
    if (!tx || isGestoriaCollection(tx)) return false;
    if (sale) {
        if (tx.saleId && sale._id && idOf(tx.saleId) !== idOf(sale._id)) return false;
        if (tx.reservationId && sale.reservationId && idOf(tx.reservationId) !== idOf(sale.reservationId)) return false;
    }
    if (tx.paymentDestination) return tx.paymentDestination === 'deposit';
    const description = String(tx.concept || tx.description || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return tx.source === 'reserva' || /sena|reserva/i.test(description);
}
export function remainingAppliedDeposit(sale, transactions = []) {
    const currency = sale?.saleCurrency || 'ARS';
    if (!sale || sale.depositAppliedCurrency !== currency) return 0;
    const paid = transactions.reduce((sum, tx) => sum + (activeIncome(tx) && tx.currency === currency && isDepositCollection(tx, sale) ? amount(tx.amount) : 0), 0);
    return Math.max(0, Math.round((amount(sale.depositAppliedAmount) - paid) * 100) / 100);
}

// Commercial equivalents only: transactions and account balances retain their
// original currency. Foreign deposit collections are net of active refunds;
// only income consumes the implicit deposit, so a refund never revives it.
// The legacy helper above keeps its treasury semantics.
export function saleDepositSummary(sale, transactions = []) {
    const saleCurrency = sale?.saleCurrency || 'ARS';
    const originalCurrency = sale?.depositAppliedCurrency || saleCurrency;
    const originalAmount = amount(sale?.depositAppliedAmount);
    const appliedDeposit = convertSaleAmount(originalAmount, originalCurrency, saleCurrency, sale?.exchangeRate);
    let paidInSaleCurrency = 0;
    let paidInOriginalCurrency = 0;
    let foreignDepositCollections = 0;
    let saleConversionsComplete = true;
    let originalConversionsComplete = true;
    let foreignConversionsComplete = true;
    let missingExchangeRate = appliedDeposit === null;

    for (const tx of transactions) {
        if (!['Ingreso', 'Egreso'].includes(tx?.type) || !['activo', 'completado'].includes(String(tx.status || 'activo').toLowerCase()) || !isDepositCollection(tx, sale)) continue;
        const isIncome = tx.type === 'Ingreso';
        const received = amount(tx.amount);
        const inSaleCurrency = convertSaleAmount(received, tx.currency, saleCurrency, sale?.exchangeRate);
        const inOriginalCurrency = isIncome && originalAmount > 0 ? convertSaleAmount(received, tx.currency, originalCurrency, sale?.exchangeRate) : 0;
        if (inSaleCurrency === null) {
            if (isIncome) saleConversionsComplete = false;
            if (tx.currency !== saleCurrency) foreignConversionsComplete = false;
        } else {
            if (isIncome) paidInSaleCurrency += inSaleCurrency;
            if (tx.currency !== saleCurrency) foreignDepositCollections += isIncome ? inSaleCurrency : -inSaleCurrency;
        }
        if (inOriginalCurrency === null) originalConversionsComplete = false;
        else paidInOriginalCurrency += inOriginalCurrency;
        if (inSaleCurrency === null || inOriginalCurrency === null) missingExchangeRate = true;
    }

    return {
        appliedDeposit: appliedDeposit === null ? null : roundMoney(appliedDeposit),
        remainingAppliedDeposit: appliedDeposit === null || (originalAmount > 0 && !saleConversionsComplete)
            ? null
            : roundMoney(Math.max(0, appliedDeposit - paidInSaleCurrency)),
        foreignDepositCollections: foreignConversionsComplete ? roundMoney(foreignDepositCollections) : null,
        remainingOriginalAmount: originalAmount > 0 && !originalConversionsComplete
            ? null
            : roundMoney(Math.max(0, originalAmount - paidInOriginalCurrency)),
        missingExchangeRate
    };
}

export function salePrincipalBalance(sale, transactions) {
    const deposit = saleDepositSummary(sale, transactions);
    if (deposit.missingExchangeRate) return null;
    const currency = sale.saleCurrency || 'ARS';
    const collected = transactions.reduce((total, tx) => {
        if (!['activo', 'Completado'].includes(tx.status) || tx.currency !== currency || isGestoriaCollection(tx)) return total;
        return total + (tx.type === 'Ingreso' ? tx.amount : tx.type === 'Egreso' ? -tx.amount : 0);
    }, 0) + deposit.remainingAppliedDeposit + deposit.foreignDepositCollections;
    return roundMoney(Math.max(0, Number(sale.salePrice || 0) - Number(sale.tradeInTotalAmount || 0) - collected));
}
