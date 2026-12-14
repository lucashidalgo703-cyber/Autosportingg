import test from 'node:test';
import assert from 'node:assert/strict';
import { businessDay, displayDay, matchesPeriod, saleDay, salesPerformance } from '../src/utils/mySalesPerformance.js';
import { commissionSummary } from '../src/utils/mySaleCommission.js';
import { reviewCommissions } from '../src/utils/commissionEvidence.js';

const user = { id: 'owner', username: 'Titular', role: 'owner' };
const sale = { _id: 'a', assignedTo: user.id, status: 'entregada', saleDate: '2026-10-01T00:00:00.000Z',
    salePrice: 20000, saleCurrency: 'ARS', canViewCostAndProfit: true,
    profitability: { calculable: true, currency: 'ARS', agencySharePercentage: 50, profitBeforeCommission: 12000 } };
const historic = { ...sale, _id: 'b', saleDate: null, commissionOnly: true };
const now = new Date('2026-12-19T13:00:00Z');
const advance = { transactionId: 'tx', date: '2026-12-13', currency: 'ARS', amount: 100 };
const review = {
    rows: { a: { warnings: [] }, b: { warnings: [], pending: 1 } }, advances: [advance, advance]
};

test('History includes a verified undated sale once and never assigns the advance to a month of sale', () => {
    const sales = [sale, sale, historic, { ...sale, _id: 'cancelled', status: 'cancelada' }];
    const summary = commissionSummary(sales, 'agency', 5, sales, review);
    const dashboard = month => salesPerformance(sales, [], summary, month, now);
    const { all, balance, options } = dashboard('');
    assert.deepEqual([all.closed, all.sold, all.undated, all.earned, all.paid], [2, 40000, 1, 600, 100]);
    assert.deepEqual(balance, { net: 500, backed: 200, waiting: 300 });
    assert.deepEqual(options, ['2026-12', '2026-11', '2026-10']);
    const october = dashboard('2026-10').selected;
    assert.deepEqual([october.sold, october.earned, october.backed, october.paid], [20000, 300, 300, 0]);
    const december = dashboard('2026-12').selected;
    assert.deepEqual([december.closed, december.sold, december.earned, december.paid], [0, 0, 0, 100]);
    assert.deepEqual(dashboard('2026-12').balance, balance);
    assert.equal(dashboard('2026-11').selected.sold, 0);
    assert.equal(matchesPeriod(saleDay(historic), { month: '2026-12' }), false);
    assert.equal(matchesPeriod(saleDay(historic), {}), true);
});

test('Calendar date fields and timestamps respect Argentine month boundaries, including the day of export', () => {
    assert.equal(saleDay(sale), '2026-10-01');
    assert.equal(displayDay(saleDay(sale)), '01/10/2026');
    assert.equal(businessDay('2026-10-01T02:59:59.999Z'), '2026-09-30');
    assert.equal(businessDay('2026-10-01T03:00:00Z'), '2026-10-01');
    assert.equal(matchesPeriod('2026-10-01', { dateFrom: '2026-10-01', dateTo: '2026-10-01', month: '2026-10' }), true);
    assert.equal(matchesPeriod('2026-10-02', { dateTo: '2026-10-01' }), false);
    assert.equal(businessDay('bad'), '');
});

test('Only completed sales count in pesos and foreign sales use their own verified rate', () => {
    const sales = [sale, { ...sale, _id: 'x', status: 'borrador' }, { ...sale, _id: 'y', status: 'pendiente_entrega' },
        { ...sale, _id: 'z', saleCurrency: 'USD', exchangeRate: 1000 }, { ...sale, _id: 'u', saleCurrency: 'USD' }];
    const { selected: p, balance } = salesPerformance(sales,
        [{ status: 'activa', createdAt: '2026-10-03' }, { status: 'cancelada', createdAt: '2026-10-05' }], null, '2026-10', now);
    assert.deepEqual([p.sold, p.closed, p.active, p.reservations, p.converted, p.unpriced], [20020000, 3, 1, 1, 1, 1]);
    assert.equal(balance, null);
});

test('Real payee, active account movement and exact settlement references are required for payouts', () => {
    const tx = { _id: 'first', date: '2026-12-05', accountId: 'bank', type: 'Egreso', category: 'Comisiones',
        beneficiary: user.username, status: 'activo', amount: 60, currency: 'ARS' };
    const linked = { ...tx, _id: 'linked', saleId: 'a', amount: 40 };
    const ignored = { ...linked, _id: 'ignored' };
    const settlement = { type: 'ventas', username: user.username, status: 'pagada', totalAmount: 50, currency: 'ARS',
        paymentInfo: { transactionId: 'settled', accountId: 'bank' }, includedSales: [{ saleId: 'a', amount: 50 }] };
    const paid = { ...tx, _id: 'settled', amount: 50, beneficiary: undefined };
    const entries = [tx, tx, linked, ignored, paid, { ...tx, _id: 'rev', status: 'anulado' },
        { ...tx, _id: 'no-debit', accountDebitApplied: false }, { ...tx, _id: 'other', beneficiary: 'Otro' },
        { ...tx, _id: 'foreign-sale', saleId: 'unrelated' }, { ...tx, _id: 'no-account', accountId: null }];
    const args = { user, sales: [sale], transactions: entries, installments: [], accounts: [], rules: [], settlements: [settlement],
        ignoredPayments: [{ transactionId: 'ignored', saleId: 'a', accountId: 'bank', currency: 'ARS', amount: 40 }] };
    const input = structuredClone(args);
    const result = reviewCommissions(args);
    assert.deepEqual(result.advances.map(p => p.transactionId), ['first']);
    assert.deepEqual(result.payouts.map(p => p.transactionId), ['linked', 'settled']);
    const summary = commissionSummary([sale], 'agency', 5, [sale], result);
    assert.equal(summary.afterAdvances.ARS, 150);
    assert.equal(salesPerformance([sale], [], summary, '2026-12', now).selected.paid, 150);
    assert.deepEqual(input, args);
    for (const diff of [{ status: 'anulada' }, { username: 'Otro' }, { totalAmount: 80 }, { currency: 'USD' }]) {
        const changed = reviewCommissions({ ...args, settlements: [{ ...settlement, ...diff }] });
        assert.deepEqual(changed.payouts.map(p => p.transactionId), ['linked']);
    }
});

test('No advance, incomplete evidence and a negative net never create fictitious availability', () => {
    const balance = r => salesPerformance([sale, historic], [],
        commissionSummary([sale, historic], 'agency', 5, [sale, historic], r), '', now).balance;
    assert.deepEqual(balance({ ...review, advances: [] }), { net: 600, backed: 300, waiting: 300 });
    assert.equal(balance({ ...review, incomplete: true }), null);
    assert.deepEqual(balance({ ...review, advances: [{ ...advance, amount: 800 }] }), { net: -200, waiting: 0, backed: 0 });
});
