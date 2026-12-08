import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';

const env = await bootIsolatedReplica();
try {
    const { createLoginSession } = await import('../../src/services/authSessionService.js');
    const { Account, AdminUser, CashCount, PhysicalCashEstimate, Transaction } = env.models;
    const api = '/api/admin/dashboard/physical-cash-estimates';
    const [owner, admin, seller] = await Promise.all(['owner', 'admin', 'ventas'].map(async role => {
        const salt = crypto.randomBytes(16).toString('hex');
        const actor = await AdminUser.create({ name: 'Caja QA ' + role, email: role + '@example.test', role,
            passwordHash: salt + ':' + crypto.scryptSync('PhysicalCash-QA-only', salt, 64).toString('hex') });
        return (await createLoginSession(actor)).token;
    }));
    const [cash, bank, usd, inactive] = await Account.create([
        { name: 'Efectivo QA', type: 'Efectivo', currency: 'ARS', balance: 1200 },
        { name: 'Banco QA', type: 'Banco', currency: 'ARS' },
        { name: 'Dólares QA', type: 'Efectivo', currency: 'USD' },
        { name: 'Inactiva QA', type: 'Efectivo', currency: 'ARS', isActive: false }
    ]);
    const get = () => env.call('GET', api, undefined, owner);
    const put = (body, target = cash._id, session = owner) => env.call('PUT', api + '/' + target, body, session);
    const original = { amount: 5000, revision: 0, lastCountId: null };
    assert.equal((await env.call('GET', api)).status, 401);
    for (const session of [admin, seller]) {
        for (const forbidden of [await env.call('GET', api, undefined, session), await put(original, cash._id, session)]) {
            assert.equal(forbidden.status, 403);
            assert.deepEqual(Object.keys(forbidden.json), ['message']);
        }
    }
    for (const unavailable of [bank, usd, inactive]) assert.equal((await put(original, unavailable._id)).status, 404);
    const initial = await get();
    assert.equal(initial.status, 200);
    assert.deepEqual(initial.json, [{id: String(cash._id), name: cash.name, amount: null, lastCountId: null, revision: 0}]);
    assert.equal((await put({...original, amount: 'garbage'})).status, 400);
    const saved = await put(original);
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    assert.equal(saved.json.amount, original.amount);
    assert.equal(saved.json.revision, 1);
    assert.deepEqual((await put(original)).json, saved.json);
    assert.equal(await PhysicalCashEstimate.countDocuments(), 1);
    assert.equal((await put({...original, amount: 4800})).status, 409);
    assert.equal((await Account.findById(cash._id)).balance, 1200);
    assert.equal(await Transaction.countDocuments(), 0);
    assert.equal(await CashCount.countDocuments(), 0);
    const counted = await env.call('POST', '/api/admin/finance/cash-counts', {accountId: cash._id, declaredBalance: 1200}, owner);
    assert.equal(counted.status, 201);
    const after = (await get()).json[0];
    assert.equal(after.amount, null);
    assert.equal(after.lastCountId, counted.json._id);
    assert.equal((await put({...original, revision: 1})).status, 409);
    const zero = await put({amount: 0, revision: after.revision, lastCountId: after.lastCountId});
    assert.equal(zero.json.amount, 0);
    const simultaneous = await Promise.all([75, 125].map(amount =>
        put({amount, revision: zero.json.revision, lastCountId: after.lastCountId})));
    assert.deepEqual(simultaneous.map(r => r.status).sort(), [200, 409]);
    assert.equal((await get()).json[0].amount, simultaneous.find(r => r.status === 200).json.amount);
    assert.equal(await PhysicalCashEstimate.countDocuments(), 1);
    console.log('PASS: cuentas elegibles, acceso owner, reintento, concurrencia, aislamiento patrimonial y arqueo real.');
} finally {
    await env.stop();
}
