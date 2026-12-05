import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAtlasPlanningSnapshot, atlasArgentinaDay } from '../src/services/atlasFinancialPlanningSnapshot.js';
import { atlasFinancialCalendar, simulatePurchaseLot } from '../src/services/atlasFinancialPlanning.js';

const now = new Date('2026-11-30T02:30:00Z');
const dashboard = {
    accounts: [{ _id: 'a', currency: 'ARS' }], categoryRules: [{ category: 'Servicios', boxKey: 'operativa' }],
    auditInfo: { isReconciliationConfirmed: true, hasPhysicalCashInconsistency: false, lastCutoffDate: '2026-11-29T15:00:00Z' },
    summary: { byCurrency: { ARS: { saldoReal: 1000, fondosDeTerceros: 100, isBalanced: true }, USD: { saldoReal: 200, fondosDeTerceros: 0, isBalanced: true } } },
    boxes: [{ key: 'reserva', targetMoneyARS: 100, targetMoneyUSD: 50 }, { key: 'operativa', balanceARS: 200, balanceUSD: 0 }]
};
const build = input => buildAtlasPlanningSnapshot({ dashboard, now, ...input });

test('corte argentino, terceros y cajas protegidas conservan centavos sin duplicar compromisos', () => {
    assert.equal(atlasArgentinaDay(now), '2026-11-29');
    const source = build({ transactions: [{ _id: 'out', type: 'Egreso', status: 'pendiente', currency: 'ARS', amount: 120, date: '2026-12-01', category: 'Servicios' }] });
    assert.equal(source.start, '2026-11-29');
    assert.equal(source.balances.ARS.usable, 70000);
    assert.equal(source.balances.ARS.floor, 10000);
    assert.deepEqual(source.balances.ARS.restrictions, { 'transaction:out': 12000 });
    const projection = atlasFinancialCalendar({ ...source, horizon: 7 });
    assert.equal(projection.currencies.ARS.series.at(-1).free, 70000);
    assert.equal(source.balances.USD.usable, 20000);
    assert.equal(source.balances.USD.floor, 5000);
});

test('cuotas parciales descuentan exclusivamente evidencia activa y conservan centavos de socios', () => {
    const car = { _id: 'car', jointOwnership: { hasPartner: true, partnerPercentage: 50 }, agencyOwned: true };
    const installment = { _id: 'quota', vehicleId: car, amount: .10, paidAmount: .05, currency: 'ARS', status: 'parcial', dueDate: '2026-12-01' };
    const transactions = Array.from({ length: 5 }, (_, i) => ({ _id: 'in' + i, installmentId: 'quota', type: 'Ingreso', status: 'activo', currency: 'ARS', amount: .01, date: '2026-11-29T15:00:00Z' }));
    const source = build({ installments: [installment], transactions });
    assert.equal(source.events[0].amount, 5);
    assert.equal(source.events[0].settled.reduce((total, item) => total + item.amount, 0), 3);
    assert.ok(source.events[0].settled.every(item => item.amount >= 0));
    const projection = atlasFinancialCalendar({ ...source, horizon: 7 });
    assert.equal(projection.events[0].remaining, 2);
    assert.equal(projection.currencies.ARS.series.at(-1).free, 70002);
    const uncertain = build({ installments: [installment], transactions: transactions.slice(1) });
    assert.equal(uncertain.balances.ARS.usable, null);
    assert.ok(uncertain.warnings.some(item => item.code === 'unverified_installment_paid'));
});

test('gastos pagados y recurrencia explícitamente vinculada no vuelven a descontarse', () => {
    const input = {
        fixedExpenses: [{ _id: 'fixed', name: 'Alquiler', category: 'Servicios', currency: 'ARS', amount: 50, dueDay: 5, isActive: true,
            startPeriod: '2026-11', instances: [{ period: '2026-11', currency: 'ARS', amount: 50, status: 'pagado', transactionId: 'paid' }] }],
        recurringRules: [{ _id: 'recurring', name: 'Alquiler', category: 'Servicios', currency: 'ARS', amount: 50, dayOfMonth: 5, type: 'Egreso', isActive: true }],
        transactions: [{ _id: 'paid', type: 'Egreso', status: 'activo', accountId: 'a', currency: 'ARS', amount: 50, date: '2026-11-05T15:00:00Z', notes: '[GASTO_FIJO:fixed:2026-11]' }]
    };
    const source = build(input);
    assert.equal(source.events.filter(item => item.date <= '2026-11-29').length, 0);
    assert.equal(source.events.filter(item => item.date === '2026-12-05').length, 1);
    assert.equal(source.events.filter(item => item.sourceId.startsWith('recurring:')).length, 0);
    assert.equal(source.balances.ARS.usable, 70000);
    const bad = build({ ...input, transactions: [{ ...input.transactions[0], currency: 'USD' }] });
    assert.equal(bad.balances.ARS.usable, null);
});

test('datos faltantes y deudas sin fecha no crean capacidad ni conversiones ficticias', () => {
    const source = build({ dashboard: { ...dashboard, auditInfo: {} }, cars: [{ _id: 'debt', purchasePaymentState: { pendingDebt: 10, currency: 'USD', status: 'pendiente' } }] });
    assert.equal(source.balances.ARS.usable, null);
    assert.equal(source.balances.USD.usable, null);
    assert.ok(source.warnings.some(item => item.code === 'purchase_debt_date_missing'));
    assert.equal(source.events.length, 0);
    const noFloor = build({ dashboard: { ...dashboard, boxes: [] } });
    assert.equal(noFloor.balances.ARS.floor, null);
});

test('pagos escalonados y cobros propios estimados proyectan recuperación separada por moneda', () => {
    const input = { start: '2026-11-29', balances: { ARS: { usable: 10000, floor: 1000 }, USD: { usable: 20000, floor: 1000 } },
        vehicles: [{ id: 'A', currency: 'ARS', asked: 6000, negotiated: 6000, directCosts: 0, ownBasisPoints: 10000, sale: { base: 9000 } }],
        combinations: [{ id: 'full', unitIds: ['A'], terms: { ARS: { payments: [{ date: '2026-11-29', amount: 3000 }, { date: '2026-12-01', amount: 3000 }],
            receipts: [{ date: '2026-12-03', amount: 4000 }, { date: '2026-12-05', amount: 5000 }] } } }] };
    const value = simulatePurchaseLot(input)[0].currencies.ARS;
    assert.equal(value.remainingLiquidity, 7000);
    assert.equal(value.projectedCollections, 9000);
    assert.equal(value.capitalRecoveryDate, '2026-12-05');
    assert.equal(value.projection.series.at(-1).free, 4000);
    assert.equal(value.collectionProjection.series.at(-1).free, 13000);
    assert.equal(value.collectionProjection.estimated, true);
    assert.equal(input.balances.ARS.usable, 10000);
    assert.equal(input.balances.USD.usable, 20000);
    assert.throws(() => simulatePurchaseLot({ ...input, combinations: [{ id: 'bad', unitIds: ['A'], terms: { ARS: { receipts: [{ date: '2026-12-03', amount: 1, currency: 'USD' }] } } }] }), /moneda compatible/);
});

test('cobros hipotéticos nunca convierten una compra sin fondos en capacidad confirmada', () => {
    const [value] = simulatePurchaseLot({ start: '2026-11-29', balances: { ARS: { usable: 4000, floor: 1000 } },
        vehicles: [{ id: 'A', currency: 'ARS', asked: 6000, negotiated: 6000, directCosts: 0, ownBasisPoints: 10000, sale: { base: 9000 } }],
        combinations: [{ id: 'full', unitIds: ['A'], terms: { ARS: { receipts: [{ date: '2026-11-29', amount: 9000 }] } } }] });
    assert.equal(value.currencies.ARS.floorDeficit, 3000);
    assert.equal(value.currencies.ARS.remainingCapacity, 0);
    assert.equal(value.currencies.ARS.collectionProjection.gap, 0);
});

test('deuda de stock y egreso pendiente desiguales bloquean la capacidad hasta conciliar', () => {
    const source = build({ cars: [{ _id: 'car', status: 'Disponible', purchasePaymentState: { pendingDebt: 100, status: 'pendiente', currency: 'ARS', expectedDate: '2026-12-01' } }],
        transactions: [{ _id: 'tx', vehicleId: 'car', type: 'Egreso', status: 'pendiente', category: 'Compra de Vehículo', currency: 'ARS', amount: 50, date: '2026-12-01' }] });
    assert.equal(source.events.filter(event => event.direction === 'out').length, 1);
    assert.equal(source.balances.ARS.usable, null);
    assert.ok(source.warnings.some(warning => warning.code === 'purchase_debt_link_pending' && warning.blocking));
});

test('gasto fijo y su egreso pendiente se representan una vez, bloqueando vínculos inconsistentes', () => {
    const fixed = { _id: 'fixed', name: 'Servicio', category: 'Servicios', currency: 'ARS', amount: 50, dueDay: 1, isActive: false,
        instances: [{ period: '2026-12', status: 'pendiente', amount: 50, currency: 'ARS', dueDate: '2026-12-01', transactionId: 'tx' }] };
    const tx = { _id: 'tx', type: 'Egreso', status: 'pendiente', category: 'Servicios', currency: 'ARS', amount: 50, date: '2026-12-01' };
    const source = build({ fixedExpenses: [fixed], transactions: [tx] });
    assert.equal(source.events.length, 1);
    assert.equal(source.balances.ARS.usable, 70000);
    const mismatched = build({ fixedExpenses: [fixed], transactions: [{ ...tx, amount: 20 }] });
    assert.equal(mismatched.events.length, 1);
    assert.equal(mismatched.balances.ARS.usable, null);
    assert.ok(mismatched.warnings.some(warning => warning.code === 'fixed_pending_link_mismatch' && warning.blocking));
});
