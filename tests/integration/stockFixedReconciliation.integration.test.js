import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { seedMobileCrm } from '../fixtures/mobileCrmFixtures.js';
import { liquidityReview } from '../../src/utils/commissionEvidence.js';

const env = await bootIsolatedReplica({ initializeModels: ['AdminUser', 'LoginSession', 'Car', 'Transaction', 'FixedExpense', 'Account', 'TreasuryBox', 'TreasuryCategoryRule'] });
try {
    const { getCapitalSummary } = await import('../../src/services/capitalSummaryService.js');
    const { getVehicleDetailedProfitability } = await import('../../src/services/vehicleProfitabilityService.js');
    const { users, cars, sessions } = await seedMobileCrm(env.models);
    const { AdminUser, Account, Car, Transaction, FixedExpense, TreasuryBox } = env.models;
    await AdminUser.updateOne({ _id: users[0]._id }, { $set: { role: 'owner' } });
    const api = (method, path, body, role = 0) => env.call(method, '/api/admin/' + path, body, sessions[role].token);
    async function ok(method, path, body) {
        const res = await api(method, path, body);
        assert.ok([200, 201].includes(res.status), path + ' ' + res.status + ' ' + res.json.message);
        return res.json;
    }
    const period = '2026-01', path = 'finance/fixed-expenses';
    const create = async name => (await ok('POST', path, { name, amount: 1000, currency: 'ARS', dueDay: 5, period })).expense._id;
    const edit = (id, values) => ok('PATCH', path + '/' + id + '/month', { period, ...values });
    const read = date => ok('GET', path + '?period=' + date);
    const account = await Account.create({ name: 'AUTOSPORT', type: 'Banco', currency: 'ARS', balance: 123456 });
    await TreasuryBox.create({ key: 'operativa', name: 'Operativa', balanceARS: 12345 });
    const txData = { type: 'Egreso', currency: 'ARS', amount: 1000, accountId: account._id, date: new Date('2026-01-05T16:00:00Z'),
        description: 'Servicio ya abonado', category: 'Servicios', module: 'crm_v2', status: 'activo', accountDebitApplied: true };
    const [payment, transfer] = await Transaction.create([
        txData, { ...txData, transferCounterpartId: new env.mongoose.Types.ObjectId() },
        { ...txData, amount: 500 }, { ...txData, status: 'anulado' }, { ...txData, accountDebitApplied: false }
    ]);
    const ledger = async () => [await Account.find().sort({ _id: 1 }).lean(), await TreasuryBox.find().lean(),
        await Transaction.find().sort({ _id: 1 }).select('-fixedExpenseLink').lean()];
    const before = await ledger();
    const a = await create('A'), b = await create('B');
    await read('2026-03');
    await edit(b, { period: '2026-03', amount: 800 });
    await edit(a, { status: 'pagado', paymentMode: 'historico', paymentReference: 'Comprobante de prueba' });
    await edit(a, { status: 'pagado', paymentMode: 'historico' });
    await edit(a, { recurringAmount: 1500 });
    let view = await read(period);
    assert.equal(view.summary.ars.paid, 1000);
    assert.equal(view.summary.ars.pending, 1000);
    assert.equal(view.summary.ars.reserve, 5000);
    const item = view.items.find(i => i.ruleId === a);
    assert.equal(item.paymentMode, 'historico');
    assert.ok(!item.accountId && !item.transactionId && !item.paidAt);
    assert.equal((await read('2026-03')).summary.ars.total, 2300);
    await edit(a, { status: 'pendiente', expectedPaymentMode: 'historico' });
    assert.deepEqual(await ledger(), before);
    await edit(b, { period: '2026-02', amount: 1200, recurringAmount: 1200 });
    assert.equal((await read(period)).summary.ars.reserve, 5000);
    assert.equal((await read('2026-02')).summary.ars.reserve, 5400);
    assert.equal((await read('2026-03')).summary.ars.total, 2300);
    const review = liquidityReview([account], await FixedExpense.find().lean(), [], period).find(r => r.currency === 'ARS');
    assert.equal(review.reserve, 5000);
    await ok('GET', path + '?view=summary&period=2026-04');
    assert.equal(await FixedExpense.countDocuments({ 'instances.period': '2026-04' }), 0);
    const matches = path + '/' + a + '/matches?period=' + period;
    assert.equal((await api('GET', matches, undefined, 1)).status, 403);
    assert.deepEqual((await ok('GET', matches)).items.map(i => i.id), [String(payment._id)]);
    const link = (id, tx) => api('PATCH', path + '/' + id + '/month', { period, paymentMode: 'vinculado', status: 'pagado', transactionId: String(tx._id) });
    assert.equal((await link(a, transfer)).status, 400);
    const results = await Promise.all([link(a, payment), link(b, payment)]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
    const linked = results[0].status === 200 ? a : b;
    assert.equal((await api('POST', 'transactions/bulk-annul', {
        ids: [String(payment._id)], confirmText: 'ANULAR MOVIMIENTOS'
    })).status, 409);
    assert.equal((await read(period)).summary.ars.paid, 1000);
    assert.deepEqual(await ledger(), before);
    await edit(linked, { status: 'pendiente', expectedPaymentMode: 'vinculado' });
    assert.equal((await Transaction.findById(payment._id).lean()).fixedExpenseLink, undefined);
    assert.deepEqual(await ledger(), before);
    console.log('OK historical, linked, concurrent double claim, unlink, custom months and reserve');

    const id = String(cars[5]._id);
    const original = { agencyCost: 10800000, partnerContribution: 7200000, partnerPercentage: 40, currency: 'ARS' };
    await Car.updateOne({ _id: id }, { $set: {
        investor: { name: 'Socio', percentage: 40 }, jointOwnership: { ...original, hasPartner: true, agencyPercentage: 60 },
        purchasePaymentState: { ...original, modality: 'ya_pagado_historico', status: 'pagado', isSharedInvestment: true, pendingDebt: 0 }
    } });
    const verify = async (own, pct) => {
        const capital = (await getCapitalSummary()).componentes.stockPropioCosto.items.find(i => i.id === id);
        const { vehicle } = await getVehicleDetailedProfitability(id);
        assert.equal(capital.costoPropio, own);
        assert.equal(vehicle.agencyCapitalInvested, own);
        assert.equal(vehicle.participation.agencyPercentage, pct);
        assert.equal(vehicle.potentialAgencyNetProfit, Math.round(vehicle.potentialNetProfit * pct) / 100);
        const car = await Car.findById(id).lean();
        assert.equal(car.purchasePaymentState.pendingDebt, 0);
        assert.equal(car.purchasePaymentState.status, 'pagado');
        assert.equal(car.purchasePaymentState.agencyCost, own);
        assert.deepEqual(await ledger(), before);
    };
    const revise = values => ok('PATCH', 'cars/' + id, values);
    await revise({ investor: { name: 'Socio', percentage: 50 } });
    await verify(9000000, 50);
    await revise({ purchasePrice: 20000000, purchasePriceChangeType: 'correccion_precio', purchasePriceJustification: 'Costo real', investor: { name: 'Socio', percentage: 30 } });
    await verify(14000000, 70);
    await revise({ investor: { name: 'Socio', percentage: 100 } });
    await verify(0, 0);
    await revise({ investor: { name: '', percentage: 0 } });
    await verify(20000000, 100);
    const { revisedPurchaseAllocation } = await import('../../src/utils/stockPurchaseRevision.js');
    const partial = { agencyOwned: true, purchasePrice: 100, purchaseCurrency: 'ARS',
        tradeInOrigin: { saleId: 'original', value: 100, currency: 'ARS' },
        purchasePaymentState: { modality: 'pago_parcial', status: 'parcial', currency: 'ARS', payments: [{ amount: 30 }] } };
    const revised = revisedPurchaseAllocation(partial, { purchasePrice: 200, investor: { name: 'Socio', percentage: 40 } });
    assert.equal(revised.purchasePaymentState.agencyCost, 120);
    assert.equal(revised.purchasePaymentState.pendingDebt, 90);
    assert.equal(revised.purchasePaymentState.status, 'parcial');
    assert.deepEqual(revised.purchasePaymentState.payments, [{ amount: 30 }]);
    assert.throws(() => revisedPurchaseAllocation(partial, { purchasePrice: 200, purchaseCurrency: 'USD' }), /moneda/);
    const past = { agencyOwned: true, purchasePrice: 100, purchaseCurrency: 'ARS',
        purchasePaymentState: { modality: 'ya_pagado_historico', status: 'pagado', currency: 'USD', amountPaid: 100 } };
    const corrected = revisedPurchaseAllocation(past, { purchasePrice: 250 });
    assert.equal(corrected.purchasePaymentState.pendingDebt, 0);
    assert.equal(corrected.purchasePaymentState.status, 'pagado');
    assert.equal(corrected.purchasePaymentState.amountPaid, 100);
    assert.equal(corrected.purchasePaymentState.currency, 'USD');
    console.log('OK allocation, cost, margin, paid purchases, no financial movements');
} finally {
    await env.stop();
}
