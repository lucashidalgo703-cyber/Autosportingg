import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { createFixedExpense, updateFixedExpenseMonthlyInstance } from '../../src/services/fixedExpenseService.js';
import { isExpenseAccount, getExpenseAccounts } from '../../src/utils/expenseAccounts.js';

const env = await bootIsolatedReplica({ listen: false, initializeModels: ['FixedExpense', 'Account', 'Transaction', 'TreasuryBox', 'TreasuryCategoryRule'] });
let passed = 0;
try {
    const { Account, FixedExpense, Transaction, TreasuryBox, TreasuryCategoryRule } = env.models;
    const [autosport, cash, usd, unrelated, inactive] = await Account.create([
        { name: 'AUTOSPORT SRL', type: 'Banco', currency: 'ARS', balance: 100000 },
        { name: 'EFECTIVO', type: 'Efectivo', currency: 'ARS', balance: 100000 },
        { name: 'AUTOSPORT SRL USD', type: 'Banco', currency: 'USD', balance: 10000 },
        { name: 'Cuenta personal', type: 'Efectivo', currency: 'ARS', balance: 100000 },
        { name: 'Autosporting ARS', type: 'Banco', currency: 'ARS', balance: 100000, isActive: false }
    ]);
    await TreasuryBox.create({ key: 'operativa', name: 'Operativa', balanceARS: 100000 });
    await TreasuryCategoryRule.create({ category: 'Servicios', boxKey: 'operativa' });
    const period = '2026-12';
    const actor = 'Prueba aislada';
    const balance = async id => (await Account.findById(id).lean()).balance;
    const rule = async overrides => createFixedExpense({ name: 'Servicio de prueba', amount: 1000, category: 'Servicios', period, currency: 'ARS', ...overrides }, actor);
    const pay = async (item, patch = {}) => updateFixedExpenseMonthlyInstance(item._id, period, { status: 'pagado', accountId: String(autosport._id), paidAt: '2026-12-09T15:00:00.000Z', ...patch }, actor);
    const current = async item => (await FixedExpense.findById(item._id).lean()).instances.find(instance => instance.period === period);
    const test = async (name, fn) => { await fn(); console.log('ok ' + ++passed + ' - ' + name); };

    await test('only the active Autosport and Efectivo accounts are eligible in the expense currency', async () => {
        assert.equal(isExpenseAccount(autosport, 'ARS'), true);
        assert.equal(isExpenseAccount(cash, 'ARS'), true);
        assert.equal(isExpenseAccount(usd, 'USD'), true);
        assert.equal(isExpenseAccount(unrelated, 'ARS'), false);
        assert.equal(isExpenseAccount(inactive, 'ARS'), false);
        assert.equal(isExpenseAccount(usd, 'ARS'), false);
        assert.equal(isExpenseAccount({ name: 'Cuenta efectivo personal', type: 'Efectivo', currency: 'ARS' }), false);
        assert.deepEqual(getExpenseAccounts([autosport, cash, usd, unrelated, inactive], 'ARS').map(a => String(a._id)), [autosport, cash].map(a => String(a._id)));
    });
    await test('omitting registerMovement still records a linked account debit and the actual payment date', async () => {
        const item = await rule();
        const before = await balance(autosport._id);
        const result = await pay(item);
        const tx = await Transaction.findById(result.instance.transactionId).lean();
        assert.equal(result.instance.status, 'pagado');
        assert.equal(String(result.instance.accountId), String(autosport._id));
        assert.equal(tx.type, 'Egreso');
        assert.equal(tx.status, 'activo');
        assert.equal(tx.accountDebitApplied, true);
        assert.equal(tx.date.toISOString(), '2026-12-09T15:00:00.000Z');
        assert.equal(await balance(autosport._id), before - 1000);
    });
    await test('legacy registerMovement=false cannot skip the Efectivo debit', async () => {
        const item = await rule();
        const before = await balance(cash._id);
        const result = await pay(item, { accountId: String(cash._id), registerMovement: false });
        assert.ok(result.instance.transactionId);
        assert.equal(await balance(cash._id), before - 1000);
    });
    await test('a valid suggested account supplies the account when an old client omits it', async () => {
        const item = await rule({ defaultAccountId: String(autosport._id) });
        const before = await balance(autosport._id);
        await pay(item, { accountId: undefined });
        assert.equal(await balance(autosport._id), before - 1000);
    });
    await test('missing, unrelated, inactive and wrong-currency accounts cannot mark an expense as paid', async () => {
        for (const accountId of [undefined, String(unrelated._id), String(inactive._id), String(usd._id)]) {
            const item = await rule();
            const beforeCount = await Transaction.countDocuments();
            const beforeBalance = await balance(autosport._id);
            await assert.rejects(pay(item, { accountId }));
            assert.equal((await current(item)).status, 'pendiente');
            assert.equal((await current(item)).transactionId, undefined);
            assert.equal(await Transaction.countDocuments(), beforeCount);
            assert.equal(await balance(autosport._id), beforeBalance);
        }
        await assert.rejects(rule({ defaultAccountId: String(unrelated._id) }), /Autosport o Efectivo/);
    });
    await test('concurrent and repeated confirmations create one movement and one debit', async () => {
        const item = await rule();
        const before = await balance(autosport._id);
        const count = await Transaction.countDocuments();
        await Promise.all([pay(item), pay(item)]);
        const firstId = String((await current(item)).transactionId);
        await pay(item);
        assert.equal(String((await current(item)).transactionId), firstId);
        assert.equal(await Transaction.countDocuments(), count + 1);
        assert.equal(await balance(autosport._id), before - 1000);
    });
    await test('concurrent distinct expenses preserve both debits on the same account', async () => {
        const first = await rule(), second = await rule();
        const before = await balance(autosport._id);
        await Promise.all([pay(first), pay(second)]);
        assert.equal(await balance(autosport._id), before - 2000);
        assert.notEqual(String((await current(first)).transactionId), String((await current(second)).transactionId));
    });
    await test('reversal refunds the account once and only restores the actual Treasury debit; repayment is linked once', async () => {
        await TreasuryBox.updateOne({ key: 'operativa' }, { $set: { balanceARS: 250 } });
        const item = await rule();
        const before = await balance(autosport._id);
        const result = await pay(item);
        const txId = result.instance.transactionId;
        const tx = await Transaction.findById(txId).lean();
        assert.equal(tx.linkedExpenseTreasuryEffect.debitApplied, 250);
        await Promise.all([
            updateFixedExpenseMonthlyInstance(item._id, period, { status: 'pendiente' }, actor),
            updateFixedExpenseMonthlyInstance(item._id, period, { status: 'pendiente' }, actor)
        ]);
        assert.equal(await balance(autosport._id), before);
        assert.equal((await TreasuryBox.findOne({ key: 'operativa' }).lean()).balanceARS, 250);
        assert.equal((await Transaction.findById(txId).lean()).status, 'anulado');
        await pay(item);
        await pay(item);
        assert.equal(await balance(autosport._id), before - 1000);
        assert.notEqual(String((await current(item)).transactionId), String(txId));
    });
    console.log('Passed ' + passed + ' isolated fixed expense account groups.');
} finally { await env.stop(); }
