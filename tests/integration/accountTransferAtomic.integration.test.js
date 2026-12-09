import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { seedMobileCrm } from '../fixtures/mobileCrmFixtures.js';

const env = await bootIsolatedReplica();
try {
    const fixture = await seedMobileCrm(env.models);
    const { Account, Transaction, AuditLog } = env.models;
    const [ars, usd] = await Account.create([
        { name: 'Origen ficticio', currency: 'ARS', type: 'Banco', balance: 300000 },
        { name: 'Destino ficticio', currency: 'USD', type: 'Banco', balance: 0 }
    ]);
    const input = { sourceAccountId: ars.id, destAccountId: usd.id, currency: 'ARS',
        amount: 150000, destAmount: 100, exchangeRate: 1500, idempotencyKey: randomUUID() };
    const post = body => env.call('POST', '/api/admin/tesoreria/transfer', body, fixture.sessions[0].token);
    const books = async (source, dest, legs) => {
        assert.equal((await Account.findById(ars.id)).balance, source);
        assert.equal((await Account.findById(usd.id)).balance, dest);
        assert.equal(await Transaction.countDocuments({ accountId: { $in: [ars._id, usd._id] } }), legs);
        assert.equal(await AuditLog.countDocuments({ action: 'TRANSFERENCIA_INTERNA' }), legs / 2);
    };
    const save = Transaction.prototype.save;
    try {
        Transaction.prototype.save = function (...args) {
            if (this.type === 'Ingreso' && this.accountId.equals(usd._id)) throw new Error('Falla ficticia en acreditación');
            return save.apply(this, args);
        };
        assert.equal((await post(input)).status, 503);
    } finally { Transaction.prototype.save = save; }
    await books(300000, 0, 0);
    const attempts = await Promise.all([post(input), post(input)]);
    assert.deepEqual(attempts.map(r => r.status), [200, 200]);
    assert.deepEqual(attempts.map(r => r.json.duplicate).sort(), [false, true]);
    const [debit, credit] = attempts[0].json.transactions;
    assert.equal(debit.transferCounterpartId, credit._id);
    assert.equal(credit.transferCounterpartId, debit._id);
    assert.equal(credit.exchangeRate, 1500);
    assert.equal((await post(input)).json.transactions[0]._id, debit._id);
    assert.equal((await post({ ...input, amount: 120000 })).status, 409);
    await books(150000, 100, 2);
    assert.equal((await post({ ...input, idempotencyKey: randomUUID() })).status, 200);
    await books(0, 200, 4);
    const other = await Account.create({ name: 'Otra ARS', currency: 'ARS', type: 'Banco', balance: 250 });
    const domestic = { fromAccountId: other.id, toAccountId: ars.id, amount: 50, currency: 'ARS', idempotencyKey: randomUUID() };
    assert.equal((await post(domestic)).status, 200);
    assert.equal((await post(domestic)).json.duplicate, true);
    assert.equal((await Account.findById(other.id)).balance, 200);
    assert.equal((await Account.findById(ars.id)).balance, 50);
    console.log('PASS transferencias ARS y USD: rollback, carrera, reenvío, conflicto y segunda orden intencional.');
} finally { await env.stop(); }
