import assert from 'node:assert/strict';
import test from 'node:test';
import { projectOwnerHistory } from '../src/services/ownerCommissionProjection.js';
import { linkedResales, commissionHistory, commissionSummary } from '../src/utils/mySaleCommission.js';
import { reviewCommissions, saleEvidence } from '../src/utils/commissionEvidence.js';

const user = { id: 'a'.repeat(24), role: 'owner', username: 'Titular' };
const sale = { _id: 'sale', assignedTo: user.id, status: 'entregada', salePrice: 1000, saleCurrency: 'ARS',
    vehicleId: 'root', canViewCostAndProfit: true,
    profitability: { calculable: true, profitBeforeCommission: 400, agencySharePercentage: 50, currency: 'ARS' } };
const receipt = (saleId, amount) => ({ _id: 'tx-' + saleId, saleId, type: 'Ingreso', currency: 'ARS', amount,
    accountId: 'bank', status: 'activo' });
const trade = (car, amount) => ({ linkedStockCarId: { _id: car }, estimatedValue: amount, currency: 'ARS' });
const original = { ...sale, vehicleId: { _id: 'root', agencyOwned: true, investor: { percentage: 50 } },
    tradeIns: [trade('a', 600), trade('b', 200)], tradeInTotalAmount: 800 };
const projection = projectOwnerHistory({ user, sales: [original], cars: [],
    plan: { _id: user.id, version: 1, exclude: [], lines: [], supplements: [] } });
const [origin] = commissionHistory([original], projection);
const resale = { ...sale, _id: 'resale', assignedTo: 'b'.repeat(24), salesperson: 'Otro', vehicleId: 'a',
    tradeIns: [trade('c', 150)], tradeInTotalAmount: 150,
    profitability: { ...sale.profitability, commissionAmount: 40 } };
const last = { ...resale, _id: 'last', vehicleId: { _id: 'c' }, tradeIns: [], tradeInTotalAmount: 0 };
const second = { ...last, _id: 'second', vehicleId: 'b' };
const unrelated = { ...last, _id: 'other', vehicleId: 'x' };
const history = [origin, resale, second, last, unrelated];
const payments = [receipt('sale', 200), receipt('resale', 850), receipt('second', 1000), receipt('last', 1000)];
const reviewOf = (sales, transactions = payments, installments = []) => reviewCommissions({
    user, sales, transactions, installments, accounts: [], rules: [], settlements: [],
    linkedSales: linkedResales([sales[0]], sales)
});
const group = (sales, review = reviewOf(sales)) => commissionSummary([sales[0]], 'agency', 5, sales, review).rows.get('sale').group;

test('Resales by other sellers close only the original commission, after every branch is collected', () => {
    const originals = structuredClone({ history, payments });
    const review = reviewOf(history, [...payments, { ...payments[1], _id: 'fee', type: 'Egreso', category: 'Comisión' }]);
    assert.deepEqual(review.linkedCollections, { resale: 'collected', second: 'collected', last: 'collected' });
    assert.deepEqual(Object.keys(review.rows), ['sale']);
    assert.deepEqual(review.advances, []);
    const summary = commissionSummary(history.slice(0, 4), 'agency', 5, history, review);
    assert.equal(summary.rows.size, 1);
    assert.deepEqual(summary.groups, { 'Permuta cobrada': { ARS: 10 } });
    assert.deepEqual({ history, payments }, originals);
    assert.equal(group(history.slice(0, 3)), 'Permuta en revisión');
    assert.equal(group(history, reviewOf(history, payments.slice(0, 3))), 'Permuta en revisión');
    assert.equal(group(history, reviewOf(history, [...payments, { ...payments[1], _id: 'refund',
        type: 'Egreso', paymentDestination: 'purchase' }])), 'Permuta en revisión');
    assert.equal(group(history, reviewOf(history, payments.map(t => t === payments[3] ? { ...t, status: 'anulado' } : t))), 'Permuta en revisión');
    const duplicate = { ...last, _id: 'duplicate' };
    assert.equal(group([...history, duplicate]), 'Permuta en revisión');
    assert.equal(group([...history, { ...duplicate, status: 'cancelada' }]), 'Permuta cobrada');
    assert.equal(group([{ ...origin, tradeIns: [trade('a', 600), trade('a', 200)] }, resale, last]), 'Permuta en revisión');
    const loop = [origin, { ...resale, tradeIns: [trade('root', 150)] }, second];
    assert.equal(group(loop), 'Permuta en revisión');
});

test('A resale with installments needs actual collection even when the sale is delivered', () => {
    const rows = [origin, resale, second, { ...last, paymentMethod: 'financiado', installmentsCount: 1 }];
    const installment = { _id: 'i', saleId: 'last', amount: 1000, currency: 'ARS', status: 'pendiente' };
    const txs = [...payments.slice(0, 3), { ...payments[3], saleId: null, installmentId: 'i' }];
    const open = reviewOf(rows, txs.slice(0, 3), [installment]);
    assert.equal(open.linkedCollections.last, 'pending');
    assert.equal(group(rows, open), 'Permuta en revisión');
    assert.equal(group(rows, reviewOf(rows, txs, [{ ...installment, status: 'pagada' }])), 'Permuta cobrada');
    assert.equal(group(rows, reviewOf(rows, txs.slice(0, 3), [{ ...installment, status: 'pagada_manual' }])), 'Permuta en revisión');
});

const financed = { ...sale, paymentMethod: 'financiado', installmentsCount: 3, depositAppliedAmount: 25, depositAppliedCurrency: 'ARS' };
const delivery = receipt('sale', 700);
const plan = [1, 2, 3].map(n => ({ _id: 'i' + n, installmentNumber: n, saleId: 'sale', currency: 'ARS', amount: 100,
    paidAmount: n === 3 ? 0 : 100, status: n === 3 ? 'pendiente' : 'pagada_manual' }));
const confirmation = { planSize: 3, downPayment: { transactionId: delivery._id, amount: 700, includedDeposit: 25, currency: 'ARS' },
    installments: plan.slice(0, 2).map(i => ({ installmentId: i._id, number: i.installmentNumber, amount: 100, currency: 'ARS' })) };
const check = (items = plan, txs = [delivery], approval = confirmation) => saleEvidence(financed, txs, items, [], approval);

test('Only the exact authorized installments count. The deposit is part of the original receipt', () => {
    const e = check();
    assert.deepEqual(e.confirmedInstallments, [1, 2]);
    assert.deepEqual([e.cash, e.confirmedInstallmentAmount, e.unlinkedDeposit, e.manual, e.pending, e.unpaidAmount, e.gap],
        [700, 200, 0, 0, 1, 100, 100]);
    assert.equal(check(plan, [delivery], null).manual, 2);
    assert.equal(check(plan, [{ ...delivery, _id: 'different' }]).confirmedInstallmentAmount, 0);
    for (const change of [{ _id: 'changed' }, { currency: 'USD' }, { amount: 101 }, { status: 'pendiente' },
        { paidAmount: 10 }, { saleId: 'other' }, { installmentNumber: 2 }, { status: 'anulada' }]) {
        assert(!check([{ ...plan[0], ...change }, ...plan.slice(1)]).confirmedInstallments.includes(1));
    }
    const tx = { ...receipt('sale', 100), _id: 'i1-tx', installmentId: 'i1' };
    const replaced = check(plan, [delivery, tx, tx]);
    assert.deepEqual([replaced.cash, replaced.confirmedInstallmentAmount, replaced.manual, replaced.gap], [800, 100, 0, 100]);
    assert.equal(check(plan, [delivery, { ...tx, amount: 40 }]).manual, 1);
    assert.equal(check(plan, [delivery, { ...tx, status: 'anulado' }]).manual, 1);
    const full = [...plan.slice(0, 2), { ...plan[2], status: 'pagada', paidAmount: 100 }];
    assert.equal(check(full).collectionCovered, false);
    assert.equal(check([...full.slice(0, 2), { ...full[2], status: 'pagada_manual' }]).manual, 1);
    const settled = check(full, [delivery, { ...tx, installmentId: 'i3' }]);
    assert.deepEqual([settled.collectionCovered, settled.gap, settled.pending, settled.cash], [true, 0, 0, 800]);
});
