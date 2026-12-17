import { monthlyBase, reserveForPeriod } from './fixedExpenseBudget.js';
import { isDepositCollection, isGestoriaCollection, saleDepositSummary } from './collectionDestination.js';
import { convertSaleAmount, roundMoney } from './saleCommercial.js';
import { isExpenseAccount } from './expenseAccounts.js';
import { isMySaleOrReservation } from './saleOwnership.js';

const id = value => String(value?._id || value || '');
const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
const active = t => ['activo', 'Completado'].includes(t.status);
const commission = t => t.type === 'Egreso' && /\bcom(?:i?s|ic)ion(?:es)?\b/.test(normalize(t.category + ' ' + t.description))
    && !/comision.*(banc|servicio de cuenta|transf)/.test(normalize(t.description));
const sum = entries => roundMoney(entries.reduce((a, b) => a + b, 0));
const currencies = ['ARS', 'USD'];

// A reviewed delivery can already include the deposit. Match the full plan,
// never add the deposit to the receipt, and fail closed on subsequent changes.
function matchesDelivery(sale, plan, receipts, expected, confirmation) {
    const delivery = confirmation?.downPayment;
    if (!delivery || !delivery.transactionId || !delivery.includedDeposit || !plan.length ||
        plan.length !== confirmation.planSize || delivery.currency !== sale.saleCurrency ||
        delivery.currency !== sale.depositAppliedCurrency || delivery.includedDeposit !== sale.depositAppliedAmount ||
        delivery.amount < delivery.includedDeposit || receipts.some(t => isDepositCollection(t, sale))) return false;
    const numbers = new Set(plan.map(i => i.installmentNumber));
    if (numbers.size !== plan.length || !plan.every(i => Number.isInteger(i.installmentNumber) && i.installmentNumber > 0 && i.installmentNumber <= plan.length &&
        i.amount > 0 && i.currency === delivery.currency && id(i.saleId) === id(sale))) return false;
    return roundMoney(delivery.amount + sum(plan.map(i => i.amount))) === expected &&
        receipts.some(t => id(t) === delivery.transactionId && id(t.saleId) === id(sale) &&
            t.type === 'Ingreso' && !t.installmentId && t.currency === delivery.currency && t.amount === delivery.amount);
}

// Use only financial records with a sale, reservation or installment reference.
// A manual installment status or an applied deposit alone is not a cash receipt.
export function saleEvidence(sale, transactions, installments, settlements, confirmation = null) {
    const currency = sale.saleCurrency;
    const warnings = new Set();
    const receipts = [];
    const values = [];
    const installmentReceipts = new Map();
    const seen = new Set();
    let reversed = 0;
    let refunded = false;
    const expenses = [];
    const commissions = [];
    for (const t of transactions) {
        if (seen.has(id(t)) || isGestoriaCollection(t) || t.gestoriaId) continue;
        if (t.saleId && id(t.saleId) !== id(sale)) continue;
        seen.add(id(t));
        const deposit = isDepositCollection(t, sale);
        if (t.status === 'anulado' && t.type === 'Ingreso') reversed++;
        if (!active(t)) continue;
        if (commission(t)) { commissions.push(t); continue; }
        const refund = t.type === 'Egreso' && (deposit || ['purchase', 'installment'].includes(t.paymentDestination)
            || /devolucion|reintegro|reembolso/.test(normalize(t.description)));
        if (refund) refunded = true;
        if (!refund && t.type === 'Egreso') { expenses.push(t); continue; }
        if (!refund && t.type !== 'Ingreso') continue;
        if (!(t.amount > 0) || !t.accountId || t.accountAssignmentStatus === 'pending' || t.accountDebitApplied === false && refund) {
            warnings.add('Movimiento sin respaldo de cuenta');
            continue;
        }
        const converted = convertSaleAmount(t.amount, t.currency, currency, sale.exchangeRate);
        if (converted == null) { warnings.add('Falta tipo de cambio del cobro'); continue; }
        const amount = refund ? -converted : converted;
        receipts.push(t);
        values.push(amount);
        if (t.installmentId) {
            const key = id(t.installmentId);
            installmentReceipts.set(key, (installmentReceipts.get(key) || 0) + amount);
        }
    }
    const cash = sum(values);
    const deposit = saleDepositSummary(sale, receipts);
    if (deposit.missingExchangeRate) warnings.add('Falta tipo de cambio de la seña');
    const trade = sale.tradeInTotalAmount || 0;
    const tradeValues = (sale.tradeIns || []).map(t => convertSaleAmount(t.estimatedValue, t.currency || currency, currency, sale.exchangeRate));
    if (tradeValues.some(v => v == null || v <= 0) || sum(tradeValues) !== roundMoney(trade) || (sale.paymentMethod === 'permuta' && !tradeValues.length)) {
        warnings.add('Revisar valor de toma');
    }
    const expected = sale.salePrice > 0 ? roundMoney(sale.salePrice - trade) : null;
    const plan = installments.filter(i => i.status !== 'anulada');
    const includedDeposit = !refunded && matchesDelivery(sale, plan, receipts, expected, confirmation);
    const unlinkedDeposit = includedDeposit ? 0 : deposit.remainingAppliedDeposit;
    if (unlinkedDeposit > 0) warnings.add('Seña aplicada sin ingreso vinculado');
    const planned = sale.financingDetails?.installmentsCount || sale.installmentsCount;
    if ((planned && plan.length !== planned) || (!plan.length && (sale.financingDetails?.hasFinancing || sale.paymentMethod === 'financiado'))) {
        warnings.add('Revisar plan de cuotas');
    }
    let pending = 0, manual = 0;
    const confirmedInstallments = [];
    const confirmedAmounts = [];
    const manualAmounts = [];
    for (const i of plan) {
        const paid = ['pagada', 'pagada_manual'].includes(i.status);
        if (!paid) pending++;
        if (i.currency !== currency) { warnings.add('Revisar moneda de cuotas'); continue; }
        const applied = paid ? i.amount : i.paidAmount || 0;
        if (roundMoney(installmentReceipts.get(id(i)) || 0) !== roundMoney(applied)) {
            if (i.status !== 'pagada_manual') {
                warnings.add('Revisar cobros de cuotas');
                continue;
            }
            // Only a specifically confirmed manual installment can bridge a gap.
            // A later receipt replaces it. Partial, voided or disputed receipts require review.
            const approved = includedDeposit && i.paidAmount === i.amount &&
                !transactions.some(t => id(t.installmentId) === id(i)) &&
                confirmation.installments?.some(c => c.installmentId === id(i) && c.number === i.installmentNumber &&
                    c.currency === currency && c.amount === i.amount);
            if (approved) {
                confirmedInstallments.push(i.installmentNumber);
                confirmedAmounts.push(i.amount);
            } else {
                manual++;
                manualAmounts.push(Math.max(0, i.amount - (installmentReceipts.get(id(i)) || 0)));
            }
        }
    }
    if (pending) warnings.add('Cuotas pendientes (' + pending + ')');
    if (manual) warnings.add('Cuotas manuales sin ingreso vinculado (' + manual + ')');
    const confirmedInstallmentAmount = sum(confirmedAmounts);
    const gap = expected == null ? null : roundMoney(expected - cash - confirmedInstallmentAmount);
    const manualAmount = sum(manualAmounts);
    const unpaidAmount = sum(plan.filter(i => !['pagada', 'pagada_manual'].includes(i.status) && i.currency === currency)
        .map(i => Math.max(0, i.amount - (i.paidAmount || 0))));
    if (expected == null) warnings.add('Sin precio de venta');
    else if (expected < 0) warnings.add('La toma supera el precio. Revisar diferencia entregada');
    else if (gap > 0 && gap !== unpaidAmount) warnings.add('Falta respaldo del cobro');
    else if (gap < 0) warnings.add('Cobros superiores a la diferencia');
    if (refunded) warnings.add('Revisar devolución vinculada');
    // An unrelated seller's commission, profit or split cannot affect whether
    // the customer paid the difference on this resale.
    const collectionCovered = gap === 0 && !warnings.size;
    if (expenses.length) warnings.add('Revisar gastos vinculados (' + expenses.length + ')');
    if (commissions.length) warnings.add('Egresos de comisión (' + commissions.length + ')');
    const fingerprints = commissions.map(t => [String(t.date?.toISOString?.() ?? t.date).slice(0, 10), t.currency, t.amount, id(t.accountId)].join('/'));
    if (new Set(fingerprints).size < fingerprints.length) warnings.add('Comisiones coincidentes. Verificar duplicación');
    if (sale.profitability?.commissionAmount > 0) warnings.add('Comisión previa registrada');
    if (!sale.profitability?.calculable || sale.profitability?.excludedExpensesCount || sale.profitability?.acquisitionMismatch) warnings.add('Revisar costo y gastos');
    if (sale.profitability?.agencySharePercentage < 100 && sale.commissionShare == null) warnings.add('Validar reparto con socio');
    if (sale.vehicleOwnerName || sale.vehicleId?.ownerName) warnings.add('Revisar pago al titular');
    if (settlements.some(s => s.status !== 'anulada' && s.includedSales?.some(line => id(line.saleId) === id(sale)))) {
        warnings.add('Incluida en liquidación');
    }
    if (gap != null && gap >= 0 && unlinkedDeposit > 0 && manualAmount + unpaidAmount > 0 &&
        roundMoney(manualAmount + unpaidAmount + unlinkedDeposit) > gap) {
        warnings.add('Revisar si la seña ya integra la entrega o las cuotas');
    }
    return {
        currency, cash, expected, gap, trade, reversed, refunded, pending, manual,
        manualAmount, unpaidAmount, unlinkedDeposit, includedDeposit, collectionCovered,
        confirmedInstallments: confirmedInstallments.sort((a, b) => a - b), confirmedInstallmentAmount,
        payments: commissions.map(t => ({ date: t.date, currency: t.currency, amount: t.amount })),
        warnings: [...warnings]
    };
}

// The reserve and the current unpaid fixed costs overlap. Never subtract both.
export function liquidityReview(accounts, rules, transactions, period) {
    return currencies.map(currency => {
        const funds = accounts.filter(a => isExpenseAccount(a, currency));
        const balance = sum(funds.map(a => a.balance));
        let outstanding = 0, overdue = 0;
        for (const rule of rules) {
            const instances = rule.instances || [];
            const current = instances.find(i => i.period === period);
            const running = rule.isActive && (!rule.startPeriod || rule.startPeriod <= period);
            if (current ? current.status === 'pendiente' && (current.currency || rule.currency) === currency : running && rule.currency === currency) {
                outstanding += current?.amount ?? monthlyBase(rule, period);
            }
            overdue += sum(instances.filter(i => i.period < period && i.status === 'pendiente' && (i.currency || rule.currency) === currency).map(i => i.amount));
        }
        const openExpenses = transactions.filter(t => t.type === 'Egreso' && t.currency === currency);
        const pending = sum(openExpenses.filter(t => t.status === 'pendiente' && !t.idempotencyKey?.startsWith('fixed-expense:')).map(t => t.amount));
        const unassigned = sum(openExpenses.filter(t => active(t) && t.accountAssignmentStatus === 'pending').map(t => t.amount));
        const reserve = reserveForPeriod(rules, period, currency);
        const margin = roundMoney(balance - Math.max(reserve, outstanding) - overdue - pending - unassigned);
        return { currency, balance, outstanding: roundMoney(outstanding), reserve, pending, overdue: roundMoney(overdue), unassigned, margin,
            ceiling: funds.length && reserve > 0 ? Math.max(0, margin) : null };
    });
}

export function reviewCommissions({ user, sales, transactions, installments, accounts, rules, settlements, period,
    linkedSales = [], confirmedCollections = new Map(), ignoredPayments = [] }) {
    if (user?.role !== 'owner' || !user.username) throw new Error('Solo titular');
    const own = sales.filter(s => s.canViewCostAndProfit && ['confirmada', 'pendiente_entrega', 'entregada'].includes(s.status)
        && isMySaleOrReservation(s, user));
    const owned = new Set(own.map(id));
    const scoped = [...own, ...linkedSales.filter(s => !isMySaleOrReservation(s, user))];
    const bySale = new Map(scoped.map(s => [id(s), { sale: s, items: [], txs: [] }]));
    const byReservation = new Map();
    for (const sale of scoped) {
        const ref = id(sale.reservationId);
        if (ref) byReservation.set(ref, byReservation.has(ref) ? null : id(sale));
    }
    const byInstallment = new Map();
    for (const i of installments) {
        bySale.get(id(i.saleId))?.items.push(i);
        byInstallment.set(id(i), id(i.saleId));
    }
    const advances = [];
    const payouts = [];
    const settlementByPayment = new Map();
    for (const settlement of settlements) {
        const key = id(settlement.paymentInfo?.transactionId);
        if (key) settlementByPayment.set(key, settlementByPayment.has(key) ? null : settlement);
    }
    const seen = new Set();
    for (const t of transactions) {
        if (!id(t) || seen.has(id(t))) continue;
        seen.add(id(t));
        const saleId = id(t.saleId) || byInstallment.get(id(t.installmentId)) || byReservation.get(id(t.reservationId));
        const entry = bySale.get(saleId);
        // Suppress only the reviewed commission references, never a receipt
        // or a different payment with the same date or amount. Liquidity is unchanged.
        const ignored = entry && commission(t) && ignoredPayments.some(p => p.transactionId === id(t)
            && p.saleId === id(t.saleId) && p.currency === t.currency && p.amount === t.amount && p.accountId === id(t.accountId));
        if (entry && !ignored && (t.saleId || t.installmentId || isDepositCollection(t, entry.sale))) entry.txs.push(t);
        // A booked commission or a settlement alone is not proof of payment.
        if (ignored || !active(t) || !commission(t) || !t.accountId || t.accountDebitApplied === false ||
            t.accountAssignmentStatus === 'pending' || !(t.amount > 0) || !currencies.includes(t.currency)) continue;
        const payment = { transactionId: id(t), date: t.date, currency: t.currency, amount: t.amount };
        const beneficiary = normalize(t.beneficiary);
        const owner = normalize(user.username);
        if (settlementByPayment.has(id(t))) {
            const settlement = settlementByPayment.get(id(t));
            if (settlement?.status !== 'pagada' || settlement.type !== 'ventas' || normalize(settlement.username) !== owner ||
                (beneficiary && beneficiary !== owner) || settlement.totalAmount !== t.amount || settlement.currency !== t.currency ||
                id(settlement.paymentInfo.accountId) !== id(t.accountId) || !settlement.includedSales?.length ||
                !settlement.includedSales.every(line => owned.has(id(line.saleId)) && line.amount > 0) ||
                sum(settlement.includedSales.map(line => line.amount)) !== t.amount) continue;
            payouts.push({ ...payment, kind: 'settlement',
                lines: settlement.includedSales.map(line => ({ saleId: id(line.saleId), amount: line.amount })) });
        } else if (beneficiary === owner && !t.installmentId && !t.reservationId) {
            if (!saleId) advances.push(payment);
            else if (owned.has(saleId)) payouts.push({ ...payment, kind: 'sale', lines: [{ saleId, amount: t.amount }] });
        }
    }
    const rows = {};
    const linkedCollections = {};
    for (const [key, entry] of bySale) {
        const confirmation = owned.has(key) ? confirmedCollections.get(key) : null;
        const evidence = saleEvidence(entry.sale, entry.txs, entry.items, settlements, confirmation);
        if (owned.has(key)) rows[key] = evidence;
        else linkedCollections[key] = evidence.collectionCovered ? 'collected' : evidence.pending ? 'pending' : 'review';
    }
    return { period, rows, linkedCollections, advances, payouts, liquidity: liquidityReview(accounts, rules, transactions, period) };
}
