import assert from 'node:assert/strict';
import { commissionShare, projectOwnerHistory } from '../src/services/ownerCommissionProjection.js';
import { commissionHistory, commissionSummary } from '../src/utils/mySaleCommission.js';

const user = { id: 'owner', username: 'Titular QA', role: 'owner' };
const car = { _id: 'car', agencyOwned: true };
assert.equal(commissionShare(car, 100), 100);
assert.equal(commissionShare({ agencyOwned: false, investor: { percentage: 0 } }, 100), null);
assert.equal(commissionShare({ agencyOwned: false }, 100), null);
assert.equal(commissionShare({ ...car, consignedBy: 'QA' }, 100), null);
assert.equal(commissionShare({}, 100), null);
assert.equal(commissionShare({ ...car, investor: { percentage: 35 } }, 100), 65);
assert.equal(commissionShare({ ...car, jointOwnership: { hasPartner: true, agencyPercentage: 45 } }, 100), 45);
assert.equal(commissionShare({ ...car, purchasePaymentState: { isSharedInvestment: true, partnerPercentage: 70 } }, 100), 30);
assert.equal(commissionShare({ ...car, investor: { percentage: 60 }, jointOwnership: { hasPartner: true, agencyPercentage: 50 } }, 100), null);
assert.equal(commissionShare({ ...car, jointOwnership: { hasPartner: true } }, 100), null);
assert.equal(commissionShare({ ...car, investor: { percentage: 100 } }, 100), 0);

const sales = [{ _id: 'one', assignedTo: user.id, status: 'entregada', vehicleId: { ...car, investor: { percentage: 40 } },
    canViewCostAndProfit: true, saleCurrency: 'ARS', salePrice: 20000,
    profitability: { profitBeforeCommission: 9000, acquisitionCost: 10000, totalExpenses: 1000, calculable: true, currency: 'ARS', agencySharePercentage: 60 }
}, { _id: 'other', assignedTo: user.id, vehicleId: { _id: 'second' } }];
const plan = { version: 1, _id: user.id, lines: [{ saleId: 'one', vehicleId: 'car', label: 'Ejemplo', trades: [],
    share: 60, price: 20000, cost: 10000, currency: 'ARS', expenses: 1500, bookExpenses: 1000, bookTrade: 0 }],
    supplements: [], exclude: [{ saleId: 'other', vehicleId: 'second' }] };
const projection = () => projectOwnerHistory({ user, sales, plan, cars: [] });
const history = commissionHistory(sales, projection());
assert.equal(history.length, 1);
const relinked = sales.map(s => s._id === 'other'
    ? { ...s, status: 'entregada', vehicleId: { _id: 'relinked', agencyOwned: true } } : s);
const afterRelink = projectOwnerHistory({ user, sales: relinked, plan, cars: [] });
assert.deepEqual(commissionHistory(relinked, afterRelink).map(s => s._id), ['one']);
assert.deepEqual(Object.keys(afterRelink.changes), ['one']);
assert.equal(sales[0].profitability.totalExpenses, 1000);
assert.equal(sales.length, 2);
const evidence = { rows: { one: { warnings: [], confirmed: true } }, advances: [{ transactionId: 'payment', currency: 'ARS', amount: 50 }] };
const summary = commissionSummary(history, 'agency', 5, history, evidence);
assert.equal(summary.rows.get('one').base, 5100);
assert.equal(summary.totals.ARS, 255);
assert.equal(summary.afterAdvances.ARS, 205);
assert.equal(summary.allocation.ARS.backed, 205);
assert.throws(() => projectOwnerHistory({ user: { ...user, id: 'other' }, sales, plan, cars: [] }));
sales[0].vehicleId.investor.percentage = 25;
const changed = commissionHistory(sales, projection());
const stale = commissionSummary(changed, 'agency', 5, changed, evidence);
assert.equal(stale.missing, 1);
assert.deepEqual(stale.afterAdvances, {});
console.log('Reparto real, cambios de participación y proyección de solo lectura OK');
