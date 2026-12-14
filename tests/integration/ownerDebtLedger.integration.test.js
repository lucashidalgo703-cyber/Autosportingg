import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { OwnerLedger, readLedgers, appendLedgerEntry, availablePayments } from '../../src/services/ownerDebtLedger.js';
import Transaction from '../../src/models/Transaction.js';

const binary = path.resolve('node_modules/.cache/mongodb-binaries/mongod-x64-win32-8.2.6.exe');
const db = await MongoMemoryServer.create({ binary: process.platform === 'win32' && fs.existsSync(binary) ? { systemBinary: binary } : {} });
try {
    await mongoose.connect(db.getUri());
    await OwnerLedger.init();
    const id = () => String(new mongoose.Types.ObjectId());
    const owner = { role: 'owner', id: id() };
    const other = { ...owner, id: id() };
    const ledger = await OwnerLedger.create({ ownerId: owner.id, creditor: 'Test', opening: 3343906, openingDate: new Date('2026-12-11'), currency: 'ARS' });
    const tx = await Transaction.create({ accountId: id(), date: new Date('2026-12-11T15:00Z'), amount: 160000, currency: 'ARS',
        beneficiary: 'Test', type: 'Egreso', description: 'Prueba', category: 'Retiros', module: 'crm_v2', status: 'activo', paymentMethod: 'efectivo' });
    await assert.rejects(readLedgers({ ...owner, role: 'ventas' }), { status: 403 });
    assert.deepEqual(await readLedgers(other), []);
    await assert.rejects(availablePayments(other, ledger.id), { status: 404 });
    const payment = { kind: 'payment', transactionId: tx.id, version: 0 };
    await assert.rejects(appendLedgerEntry(other, ledger.id, payment), { status: 404 });
    assert.equal((await availablePayments(owner, ledger.id)).length, 1);
    await appendLedgerEntry(owner, ledger.id, payment);
    assert.equal((await readLedgers(owner))[0].balance, 3183906);
    await assert.rejects(appendLedgerEntry(owner, ledger.id, { ...payment, version: 1 }), { status: 409 });
    assert.equal((await availablePayments(owner, ledger.id)).length, 0);
    const charge = { kind: 'charge', date: '2026-12-12', amount: 1.25, detail: 'Prueba', version: 1 };
    await appendLedgerEntry(owner, ledger.id, charge);
    await assert.rejects(appendLedgerEntry(owner, ledger.id, charge), { status: 409 });
    assert.equal((await readLedgers(owner))[0].balance, 3183907.25);
    assert.equal(await Transaction.countDocuments(), 1);
    await Transaction.updateOne({ _id: tx.id }, { status: 'anulado' });
    assert.equal((await readLedgers(owner))[0].balance, 3343907.25);
    console.log('PASS: owner isolation, duplicate protection, balance and reversal');
} finally {
    await mongoose.disconnect();
    await db.stop();
}
