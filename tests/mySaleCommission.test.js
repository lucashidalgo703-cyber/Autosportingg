import assert from 'node:assert/strict';
import { commissionSummary, estimateCommission, commissionContext } from '../src/utils/mySaleCommission.js';
import { isMySaleOrReservation } from '../src/utils/saleOwnership.js';

const user = { id: 'a'.repeat(24), username: 'Martin QA', role: 'owner' };
const historical = { salesperson: 'Martin QA' };
assert(isMySaleOrReservation(historical, user));
assert(isMySaleOrReservation({ assignedTo: { _id: user.id } }, user));
assert(!isMySaleOrReservation({ ...historical, assignedTo: 'b'.repeat(24) }, user));
assert(!isMySaleOrReservation(historical, { ...user, role: 'ventas' }));
const sale = { _id: 'one', status: 'entregada', salePrice: 100000, canViewCostAndProfit: true,
    profitability: { currency: 'ARS', calculable: true, profitBeforeCommission: 10000, agencySharePercentage: 50 } };
assert.equal(estimateCommission(sale, 'agency', '7,5').amount, 375);
assert.equal(estimateCommission(sale, 'total', '7,5').amount, 750);
for (const invalid of ['', '-1', 101, 'abc']) assert.equal(estimateCommission(sale, 'total', invalid).amount, null);
for (const status of ['cancelada', 'borrador']) assert.equal(estimateCommission({ ...sale, status }, 'total', 5), null);
assert.equal(estimateCommission({ ...sale, canViewCostAndProfit: false }, 'agency', 5), null);
assert.equal(estimateCommission({ ...sale, profitability: { ...sale.profitability, profitBeforeCommission: -100 } }, 'agency', 5).amount, 0);
const result = commissionSummary([sale, sale, { ...sale, _id: 'two', salePrice: 0 },
    { ...sale, _id: 'three', profitability: { ...sale.profitability, currency: 'USD' } }], 'agency', 5);
assert.deepEqual(result.totals, { ARS: 250, USD: 250 });
assert.equal(result.missing, 1);
const original = { ...sale, tradeIns: [{ model: 'A', linkedStockCarId: 'a', plate: 'AB123CD' }] };
const resale = { ...sale, _id: 'other', vehicleId: { _id: 'a' }, tradeIns: [{ model: 'B', linkedStockCarId: 'b' }] };
const filtered = commissionSummary([original], 'agency', 5, [original, resale]);
assert.equal(filtered.rows.get('one').context, 'A vendido → B · sin reventa vinculada');
assert.deepEqual(filtered.totals, { ARS: 250 });
assert.match(commissionContext(original, [{ ...resale, vehicleId: { _id: 'different', plateOrVin: 'ab123cd' } }]), /misma patente/);
assert.match(commissionContext(original, [{ ...resale, status: 'cancelada' }]), /sin reventa/);
assert.match(commissionContext(original, [{ ...original, vehicleId: 'a' }]), /circular/);
assert.match(commissionContext({ ...sale, tradeIns: [{ model: 'C' }] }, []), /sin vínculo/);
const payment = { transactionId: 'tx1', currency: 'ARS', amount: 120 };
const review = { rows: { one: { warnings: [] }, two: { warnings: [] } },
    advances: [payment, payment, { ...payment, transactionId: 'tx2', currency: 'USD' }] };
const sales = [sale, { ...sale, _id: 'two' }];
assert.deepEqual(commissionSummary(sales, 'agency', 5, sales, review).afterAdvances, { ARS: 380 });
assert.deepEqual(commissionSummary([sale], 'agency', 5, sales, review).afterAdvances, {});
assert.deepEqual(commissionSummary(sales, 'agency', 1, sales, review).afterAdvances, { ARS: -20 });
const chain = [{ ...original, tradeInTotalAmount: 120000 }, { ...resale, tradeIns: [] }];
const confirmed = { rows: { one: { warnings: [], confirmed: true }, other: { warnings: [], gap: 0, unlinkedDeposit: 0, expected: 100000 } } };
const group = () => commissionSummary([chain[0]], 'agency', 5, chain, confirmed).rows.get('one').group;
assert.equal(group(), 'Permuta cobrada');
confirmed.rows.other.pending = 1;
assert.equal(group(), 'Permuta en revisión');
confirmed.rows.other.pending = 0;
chain[0].tradeIns = [...original.tradeIns, { linkedStockCarId: 'unsold' }];
assert.equal(group(), 'Permuta en revisión');
console.log('Comisiones por venta OK');
