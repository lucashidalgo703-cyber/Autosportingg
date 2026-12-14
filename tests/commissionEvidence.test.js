import assert from 'node:assert/strict';
import { reviewCommissions, liquidityReview, saleEvidence } from '../src/utils/commissionEvidence.js';
import { loadMySaleReview } from '../src/services/mySaleReviewService.js';

const user = { id: '1'.repeat(24), role: 'owner', username: 'Martin QA' };
const sale = { _id: 's', salesperson: user.username, reservationId: 'r', status: 'entregada', salePrice: 100, saleCurrency: 'ARS',
    depositAppliedAmount: 15, depositAppliedCurrency: 'ARS', canViewCostAndProfit: true,
    profitability: { calculable: true, agencySharePercentage: 100 } };
const receipt = { _id: 'a', type: 'Ingreso', currency: 'ARS', saleId: sale._id, amount: 85, accountId: 'ars', status: 'activo' };
const deposit = { ...receipt, _id: 'd', amount: 15, saleId: null, reservationId: 'r', paymentDestination: 'deposit' };
const expense = { ...receipt, type: 'Egreso', _id: 'b', amount: 5, category: 'Comisiones', beneficiary: 'Martín QA' };
const scenarios = { user, sales: [sale, { ...sale, _id: 'other', assignedTo: '2'.repeat(24) }], period: '2026-12',
    rules: [], accounts: [], installments: [], settlements: [], transactions: [receipt, deposit, receipt,
        { ...receipt, _id: '4', status: 'anulado' }, { ...receipt, _id: '5', paymentDestination: 'gestoria' },
        { ...expense, _id: '6', saleId: null }, { ...expense, _id: '7', saleId: null, beneficiary: 'Otro' },
        { ...expense, _id: '8', saleId: null, status: 'anulado' }, { ...expense, _id: '9', saleId: null, category: 'Transferencias' }] };
const result = reviewCommissions(scenarios);
assert.deepEqual(Object.keys(result.rows), ['s']);
assert.equal(result.rows.s.cash, 100);
assert.equal(result.rows.s.gap, 0);
assert.equal(result.rows.s.reversed, 1);
assert.equal(result.rows.s.unlinkedDeposit, 0);
assert.deepEqual(result.rows.s.warnings, []);
assert.equal(result.advances.length, 1);
assert.equal(reviewCommissions({ ...scenarios, settlements: [{ status: 'pagada', paymentInfo: { transactionId: '6' } }] }).advances.length, 0);
assert.throws(() => reviewCommissions({ ...scenarios, user: { ...user, role: 'ventas' } }), /titular/);
await assert.rejects(loadMySaleReview({ ...user, role: 'admin' }, []), /titular/);
const missing = saleEvidence(sale, [receipt, expense, { ...expense, _id: 'c' }], [], []);
assert.equal(missing.cash, 85);
assert.equal(missing.unlinkedDeposit, 15);
assert.equal(missing.payments.length, 2);
assert(missing.warnings.some(text => text.includes('duplicación')));
assert.equal(saleEvidence(sale, [{ ...receipt, saleId: 'other' }], [], []).cash, 0);
assert.equal(saleEvidence(sale, [receipt, deposit, { ...expense, category: 'Ajuste', paymentDestination: 'deposit' }], [], []).gap, 5);
assert.equal(saleEvidence(sale, [{ ...receipt, accountId: null }], [], []).cash, 0);
assert.equal(saleEvidence(sale, [{ ...receipt, currency: 'USD' }], [], []).cash, 0);
assert.equal(saleEvidence({ ...sale, exchangeRate: 100 }, [{ ...receipt, amount: 1, currency: 'USD' }], [], []).cash, 100);
const financed = saleEvidence({ ...sale, installmentsCount: 2 }, [receipt], [
    { _id: '1', amount: 10, status: 'pagada_manual', currency: 'ARS' }, { _id: '2', amount: 5, status: 'pendiente', currency: 'ARS' }], []);
assert.equal(financed.manual, 1);
assert.equal(financed.manualAmount, 10);
assert.equal(financed.unpaidAmount, 5);
assert(financed.warnings.some(text => text.includes('ya integra')));
assert.equal(financed.pending, 1);
assert.equal(financed.cash, 85);
const trade = saleEvidence({ ...sale, tradeIns: [{ estimatedValue: 15 }], tradeInTotalAmount: 15, depositAppliedAmount: 0 }, [receipt], [], []);
assert.equal(trade.cash, 85);
assert.equal(trade.gap, 0);
const ars = { name: 'AUTOSPORT SRL', balance: 500, isActive: true, currency: 'ARS' };
const monthly = { isActive: true, amount: 100, currency: 'ARS', instances: [{ period: '2026-11', status: 'pendiente', amount: 10 }] };
const [pesos, usd] = liquidityReview([ars, { ...ars, name: 'EFECTIVO ARS', balance: 20 },
    { ...ars, isActive: false }, { ...ars, currency: 'USD' }, { ...ars, name: 'Préstamos' }],
    [monthly, { ...monthly, startPeriod: '2027-01', instances: [] }], [{ ...expense, status: 'pendiente' },
        { ...expense, amount: 25, accountAssignmentStatus: 'pending' }, { ...expense, status: 'anulado' }], '2026-12');
assert.equal(pesos.balance, 520);
assert.equal(pesos.outstanding, 100);
assert.equal(pesos.reserve, 200);
assert.equal(pesos.ceiling, 280);
assert.equal(usd.ceiling, null);
assert.equal(liquidityReview([{ ...ars, balance: 0 }], [monthly], [], '2026-12')[0].ceiling, 0);
console.log('Evidencia, permisos, señas, cuotas, permutas, anticipos y caja OK');
