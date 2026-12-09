import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';

const env = await bootIsolatedReplica();
try {
    const { seedMobileCrm } = await import('../fixtures/mobileCrmFixtures.js');
    const fixture = await seedMobileCrm(env.models);
    const { Account, Transaction } = env.models;
    const cash = fixture.accounts[0], bank = fixture.accounts[1], unrelated = fixture.accounts[2];
    cash.name = 'EFECTIVO'; bank.name = 'AUTOSPORT SRL';
    await cash.save(); await bank.save();
    const call = (method, route, body) => env.call(method, route, body, fixture.sessions[0].token);
    const balance = async id => (await Account.findById(id)).balance;
    const body = { type: 'egreso', amount: 1000, currency: 'ARS', concept: 'Gasto del día', category: 'Gastos Varios',
        accountId: String(bank._id), paymentMethod: 'transferencia', date: '2026-12-09' };
    const before = await balance(bank._id);
    for (const invalid of [{ accountId: undefined }, { accountId: String(unrelated._id) }, { date: '2026-02-30' }]) {
        const response = await call('POST', '/api/admin/transactions', { ...body, ...invalid });
        assert.equal(response.status, 400, JSON.stringify(response));
    }
    assert.equal(await Transaction.countDocuments(), 0);
    assert.equal(await balance(bank._id), before);

    const idempotencyKey = crypto.randomUUID();
    const created = await call('POST', '/api/admin/transactions', { ...body, idempotencyKey });
    assert.equal(created.status, 201, JSON.stringify(created));
    assert.equal(created.json.date, '2026-12-09T15:00:00.000Z');
    assert.equal((await call('POST', '/api/admin/transactions', { ...body, idempotencyKey })).status, 200);
    assert.equal(await balance(bank._id), before - 1000);
    const id = created.json._id;
    const edited = await call('PATCH', '/api/admin/transactions/' + id, { date: '2026-12-10' });
    assert.equal(edited.status, 200, JSON.stringify(edited));
    assert.equal(edited.json.date, '2026-12-10T15:00:00.000Z');
    assert.equal(await balance(bank._id), before - 1000, 'date-only corrections never debit the expense again');
    assert.equal((await call('PATCH', '/api/admin/transactions/' + id, { accountId: String(unrelated._id) })).status, 400);
    assert.equal(await balance(bank._id), before - 1000);

    // The Argentina day starts at 03:00 UTC and ends at 02:59:59.999 UTC the next day.
    const days = ['2026-12-09T02:59:59.999Z', '2026-12-09T03:00:00.000Z', '2026-12-10T02:59:59.999Z', '2026-12-10T03:00:00.000Z'];
    const boundaryIds = [];
    for (const date of days) {
        const result = await call('POST', '/api/admin/transactions', { ...body, amount: 1, date });
        assert.equal(result.status, 201, JSON.stringify(result));
        boundaryIds.push(result.json._id);
    }
    const expected = [boundaryIds[1], boundaryIds[2]].sort();
    const txs = await call('GET', '/api/admin/transactions?startDate=2026-12-09&endDate=2026-12-09');
    assert.equal(txs.status, 200);
    assert.deepEqual(txs.json.map(tx => tx._id).sort(), expected);
    const account = await call('GET', `/api/admin/accounts/${bank._id}/movements?from=2026-12-09&to=2026-12-09`);
    assert.equal(account.status, 200);
    assert.deepEqual(account.json.movements.map(tx => tx._id).sort(), expected);
    assert.equal(account.json.summary.totalEgresosOperativos, 2);

    const { createExpenseDraft, confirmExpenseDraft, createGptExpenseIndexes } = await import('../../src/services/gptExpenseService.js');
    const { validateLoginSession } = await import('../../src/services/authSessionService.js');
    await createGptExpenseIndexes();
    const user = await validateLoginSession(fixture.sessions[0].token);
    const expense = { kind: 'operational', amount: 25, currency: 'ARS', concept: 'Gasto legado', category: 'Gastos Varios',
        accountId: String(cash._id), paymentMethod: 'efectivo', date: '2026-12-09' };
    await assert.rejects(() => createExpenseDraft(user, { requestId: crypto.randomUUID(), expense: { ...expense, accountId: undefined, accountUnassigned: true } }, { origin: 'crm_dictation' }), error => error.status === 400);
    const draft = await createExpenseDraft(user, { requestId: crypto.randomUUID(), expense }, { origin: 'crm_dictation' });
    const confirmed = await confirmExpenseDraft(user, draft.draftId, { version: draft.version, confirmed: true }, { req: { user } });
    const cashAfter = await balance(cash._id);
    assert.equal((await call('PATCH', '/api/admin/transactions/' + confirmed.movementId, { accountUnassigned: true })).status, 400);
    assert.equal(await balance(cash._id), cashAfter);
    // Simulate a pre-fix confirmed movement that never debited a funding account.
    await Transaction.collection.updateOne({ _id: new env.mongoose.Types.ObjectId(confirmed.movementId) }, { $unset: { accountId: '' }, $set: { accountAssignmentStatus: 'pending', accountDebitApplied: false } });
    await Account.updateOne({ _id: cash._id }, { $inc: { balance: 25 } });
    const assign = { accountId: String(cash._id), accountUnassigned: false };
    for (let i = 0; i < 2; i++) assert.equal((await call('PATCH', '/api/admin/transactions/' + confirmed.movementId, assign)).status, 200);
    assert.equal(await balance(cash._id), cashAfter, 'assigning a legacy expense debits exactly once');
    console.log('Expense funding accounts, local dates, inclusive day filters, retries and legacy assignment passed.');
} finally { await env.stop(); }
