import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { boot } from './harness.js';
import { atlasArgentinaDay } from '../../src/services/atlasFinancialPlanningSnapshot.js';
import { dateAt } from '../../src/services/financialPilotLiquidity.js';

const { call, test, finish, makeToken, token } = await boot();
const { default: Account } = await import('../../src/models/Account.js');
const { default: Transaction } = await import('../../src/models/Transaction.js');
const { default: TreasuryConfig } = await import('../../src/models/TreasuryConfig.js');
const { default: TreasuryBox } = await import('../../src/models/TreasuryBox.js');
const { default: TreasuryReconciliation } = await import('../../src/models/TreasuryReconciliation.js');
const { default: TreasuryCategoryRule } = await import('../../src/models/TreasuryCategoryRule.js');
const { default: Installment } = await import('../../src/models/Installment.js');
const base = '/api/admin/tesoreria-estrategica/atlas';
const pin = String(randomInt(1000, 10000));
let treasuryToken, scenarioId;
const request = (method, path, body, tk = token, pinToken = treasuryToken) => call(method, base + path, body, tk, pinToken ? { 'x-treasury-token': pinToken } : {});

await test('snapshot exige propietario y PIN vigente, con token vinculado al usuario', async () => {
    assert.equal((await request('GET', '/snapshot', undefined, token, null)).status, 403);
    const setup = await call('POST', '/api/admin/tesoreria-estrategica/pin/setup', { pin, confirmPin: pin });
    assert.equal(setup.status, 200);
    treasuryToken = setup.json.treasuryToken;
    assert.equal((await request('GET', '/snapshot', undefined, makeToken('admin'))).status, 403);
    assert.equal((await request('GET', '/snapshot', undefined, token, 'invalid')).status, 403);
});

await test('leer sin configuración no crea cajas ni reglas ni reemplaza faltantes por cero', async () => {
    const counts = await Promise.all([TreasuryBox.countDocuments(), TreasuryConfig.countDocuments(), TreasuryCategoryRule.countDocuments(), Transaction.countDocuments()]);
    const response = await request('GET', '/snapshot');
    assert.equal(response.status, 200);
    assert.equal(response.json.source, 'real');
    assert.equal(response.json.balances.ARS.usable, null);
    assert.equal(response.json.balances.ARS.floor, null);
    assert.deepEqual(await Promise.all([TreasuryBox.countDocuments(), TreasuryConfig.countDocuments(), TreasuryCategoryRule.countDocuments(), Transaction.countDocuments()]), counts);
});

await test('snapshot real conserva caja, saldos pendientes y referencias sin escrituras financieras', async () => {
    await TreasuryConfig.create({ isSetupCompleted: true });
    await TreasuryBox.create([{ key: 'reserva', name: 'Reserva', balanceARS: 100, monthlyTargetARS: 100, monthlyTargetUSD: 20 },
        { key: 'operativa', name: 'Operativa', balanceARS: 200 }, { key: 'stock', name: 'Stock', balanceARS: 700 }]);
    await TreasuryCategoryRule.create({ category: 'Servicios', boxKey: 'operativa' });
    const account = await Account.create({ name: 'Banco ARS', currency: 'ARS', type: 'Banco', balance: 1000 });
    await Account.create({ name: 'Cuenta USD', currency: 'USD', type: 'Banco', balance: 100 });
    await TreasuryReconciliation.create({ cutoffDate: new Date(), status: 'confirmado', reason: 'Corte aislado de pruebas' });
    const start = atlasArgentinaDay();
    const quota = await Installment.create({ source: 'manual', concept: 'Cuota de prueba', installmentNumber: 1, amount: 100, paidAmount: 40, currency: 'ARS', status: 'parcial', dueDate: dateAt(start, 5) });
    await Transaction.create({ type: 'Ingreso', amount: 40, currency: 'ARS', description: 'Cobro registrado', category: 'Cuota', accountId: account._id,
        installmentId: quota._id, installmentPaidAmountApplied: 40, status: 'activo', date: new Date() });
    await Transaction.create({ type: 'Egreso', amount: 100, currency: 'ARS', description: 'Servicio previsto', category: 'Servicios', accountId: account._id,
        status: 'pendiente', date: dateAt(start, 3) });
    const beforeCount = await Transaction.countDocuments();
    const response = await request('GET', '/snapshot');
    assert.equal(response.status, 200);
    const source = response.json;
    assert.equal(source.start, start);
    assert.equal(source.balances.ARS.usable, 80000);
    assert.equal(source.balances.ARS.floor, 10000);
    const event = source.events.find(item => item.sourceId === 'installment:' + quota._id);
    assert.equal(event.amount, 10000);
    assert.equal(event.settled[0].amount, 4000);
    assert.equal(Object.values(source.balances.ARS.restrictions).reduce((sum, value) => sum + value, 0), 10000);
    assert.equal((await Account.findById(account._id)).balance, 1000);
    assert.equal(await Transaction.countDocuments(), beforeCount);
});

await test('escenarios se validan, persisten por propietario y no registran pagos', async () => {
    const start = atlasArgentinaDay();
    const payload = { version: 1, start, provider: 'Proveedor propio', location: 'Comodoro',
        vehicles: [{ id: 'manual:A', currency: 'ARS', asked: 20000, negotiated: 20000, directCosts: 0, ownBasisPoints: 10000, sale: { base: 30000 }, rotation: 20 }],
        combinations: [{ id: 'full', unitIds: ['manual:A'], terms: { ARS: { receipts: [{ date: dateAt(start, 10), amount: 30000 }] } } }], includeObligations: true };
    const beforeCount = await Transaction.countDocuments();
    const response = await request('POST', '/scenarios', { name: 'Compra futura', kind: 'purchase_lot', payload });
    assert.equal(response.status, 201);
    scenarioId = response.json.scenario.id;
    const recovered = await request('GET', '/scenarios/' + scenarioId);
    assert.equal(recovered.status, 200);
    assert.deepEqual(recovered.json.scenario.payload, payload);
    assert.equal((await request('GET', '/scenarios')).json.scenarios.length, 1);
    assert.equal(await Transaction.countDocuments(), beforeCount);
    assert.equal((await request('POST', '/scenarios', { name: 'Caja inyectada', kind: 'purchase_lot', payload: { ...payload, balances: {} } })).status, 400);
    assert.equal((await request('POST', '/scenarios', { name: 'Calendario', kind: 'calendar', payload: { currency: 'ARS', scenario: 'stress', horizon: 30, view: 'week', incomeDelay: 7, extraAmount: 1000 } })).status, 201);
    const otherToken = makeToken('owner', 'aaaaaaaaaaaaaaaaaaaaaaaa');
    const unlock = await call('POST', '/api/admin/tesoreria-estrategica/pin/verify', { pin }, otherToken);
    assert.equal(unlock.status, 200);
    assert.equal((await request('GET', '/scenarios/' + scenarioId, undefined, otherToken, unlock.json.treasuryToken)).status, 404);
    assert.equal((await request('GET', '/snapshot', undefined, otherToken, treasuryToken)).status, 403);
});

await test('rechaza campos del editor que no pueden recuperarse y conserva el contrato mínimo', async () => {
    const start = atlasArgentinaDay();
    const vehicle = { id: 'manual:validation', currency: 'ARS', asked: 20000, negotiated: 20000, directCosts: 0, ownBasisPoints: 10000, sale: { base: 30000 } };
    const payload = { start, vehicles: [vehicle], combinations: [{ id: 'full', unitIds: [vehicle.id] }] };
    const submit = value => request('POST', '/scenarios', { name: 'Validación de recuperación', kind: 'purchase_lot', payload: value });
    const invalidEditorFields = [
        { version: 2 }, { provider: {} }, { location: [] }, { includeObligations: {} },
        { discounts: [] }, { discounts: { ARS: {} } },
        { excluded: {} }, { excluded: ['unknown'] }, { excluded: [vehicle.id, vehicle.id] },
        { sharedCosts: {} }, { sharedCosts: [{ label: {}, currency: 'ARS', method: 'equal', amount: 100 }] },
        { sharedCosts: [{ label: 'Traslado', currency: 'USD', method: 'wrong', amount: 100 }] },
        { paymentPlan: {} }, { paymentPlan: [{ date: start, percent: {} }] },
        { paymentPlan: [{ date: start, percent: '50' }] }, { paymentPlan: [{ date: '2026-02-30', percent: '100' }] },
        { discounts: [] }, { discounts: { ARS: {} } }, { discounts: { ARS: 1e15 } },
        { provider: {} }, { location: [] }, { version: 2 }, { includeObligations: 'false' }
    ];
    for (const extra of invalidEditorFields) {
        const result = await submit({ ...payload, ...extra });
        assert.equal(result.status, 400, JSON.stringify(extra));
    }
    for (const extra of [{ name: {} }, { sourceId: {} }, { saleDate: {} }, { collectionDate: [] }, { receipt: {} },
        { receipt: -1 }, { receipt: 100 }, { collectionDate: dateAt(start, 10), receipt: null },
        { saleDate: dateAt(start, 10), collectionDate: dateAt(start, 5), receipt: 100 }]) {
        const result = await submit({ ...payload, vehicles: [{ ...vehicle, ...extra }] });
        assert.equal(result.status, 400, JSON.stringify(extra));
    }
    assert.equal((await submit(payload)).status, 201);
    assert.equal((await submit({ ...payload, vehicles: [{ ...vehicle, saleDate: '', collectionDate: '', receipt: null }] })).status, 201);
    const valid = { ...payload, version: 1, provider: '', location: '', excluded: [], discounts: { ARS: 0, USD: 0 }, sharedCosts: [],
        paymentPlan: [{ date: start, percent: '100' }], includeObligations: true,
        vehicles: [{ ...vehicle, name: 'Unidad propia', sourceId: null, saleDate: dateAt(start, 10), collectionDate: dateAt(start, 12), receipt: 30000 }] };
    const saved = await submit(valid);
    assert.equal(saved.status, 201);
    assert.deepEqual((await request('GET', '/scenarios/' + saved.json.scenario.id)).json.scenario.payload, valid);
    const calendar = await request('POST', '/scenarios', { name: 'Calendario inválido', kind: 'calendar', payload: {
        currency: 'ARS', scenario: 'stress', horizon: 30, view: 'week', incomeDelay: 7, extraAmount: 1e15
    } });
    assert.equal(calendar.status, 400);
});

await finish();
