import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { createLoginSession } from '../../src/services/authSessionService.js';

const env = await bootIsolatedReplica();
let passed = 0;

try {
    const { AdminUser, Account, Car, Client, Sale, Installment, Transaction } = env.models;

    const ownerUser = await AdminUser.create({
        name: 'Propietario Cuotas',
        email: 'owner.cuotas@autosporting.test',
        passwordHash: 'hash',
        role: 'owner',
        active: true
    });
    const ownerToken = (await createLoginSession(ownerUser)).token;

    const call = (method, route, body = undefined, token = ownerToken) => env.call(method, route, body, token);
    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`ok ${passed} - ${name}`);
    };

    const autosportArs = await Account.create({
        name: 'AUTOSPORT SRL',
        type: 'Banco',
        currency: 'ARS',
        balance: 3964830.34,
        isActive: true
    });
    const client = await Client.create({ fullName: 'Juan Oyarso', locality: 'Comodoro Rivadavia' });
    const car = await Car.create({
        brand: 'Ford', name: 'Focus', year: 2018, km: 95000, fuel: 'Nafta', condition: 'Usado',
        plateOrVin: 'PMP702', price: 15000000, currency: 'ARS', agencyOwned: true, status: 'Vendido', sold: true
    });
    const sale = await Sale.create({
        vehicleId: car._id, clientId: client._id, status: 'entregada',
        salePrice: 15000000, saleCurrency: 'ARS', paymentMethod: 'financiado'
    });

    // Cuota 12 con saleId pero SIN clientId ni vehicleId en la cuota (caso real que antes fallaba con 409)
    const inst12 = await Installment.create({
        saleId: sale._id,
        installmentNumber: 12,
        customerName: 'Juan Oyarso',
        concept: 'Cuota 12',
        amount: 1108337,
        paidAmount: 0,
        currency: 'ARS',
        status: 'pendiente',
        dueDate: new Date('2026-12-09T15:00:00Z')
    });

    let createdTxId;

    await test('registrar cobro de cuota 12 acredita +$1.108.337 en AUTOSPORT SRL con comprobante pendiente de subir', async () => {
        const res = await call('POST', `/api/admin/installments/${inst12._id}/pay`, {
            amount: 1108337,
            accountId: String(autosportArs._id),
            paymentMethod: 'transferencia',
            notes: 'Cobro de cuota',
            receiptStatus: 'pendiente',
            idempotencyKey: 'pay-inst-12-test'
        }, ownerToken);

        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.installment.status, 'pagada');
        assert.equal(res.json.installment.paidAmount, 1108337);
        assert.equal(res.json.transaction.receiptStatus, 'pendiente');
        assert.equal(String(res.json.transaction.accountId), String(autosportArs._id));
        createdTxId = res.json.transaction._id;

        const updatedAcc = await Account.findById(autosportArs._id).lean();
        assert.equal(Math.round(updatedAcc.balance * 100) / 100, 5073167.34);
    });

    await test('al subir el comprobante después en Movimientos pasa receiptStatus a cargado (incluso con payload completo de TransactionModal)', async () => {
        const res = await call('PATCH', `/api/admin/transactions/${createdTxId}`, {
            type: 'ingreso',
            currency: 'ARS',
            amount: 1108337,
            accountId: String(autosportArs._id),
            saleId: String(sale._id),
            clientId: String(client._id),
            vehicleId: String(car._id),
            installmentId: String(inst12._id),
            receiptImage: {
                url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
                fileName: 'comprobante-cuota-12.png',
                mimeType: 'image/png'
            }
        }, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        const tx = await Transaction.findById(createdTxId).lean();
        assert.equal(tx.receiptStatus, 'cargado');
        assert.ok(tx.receiptImage?.url);
    });

    await test('cobro de cuota sin accountId explícito cae automáticamente en AUTOSPORT SRL con comprobante pendiente', async () => {
        const inst13 = await Installment.create({
            saleId: sale._id,
            clientId: client._id,
            vehicleId: car._id,
            installmentNumber: 13,
            customerName: 'Juan Oyarso',
            concept: 'Cuota 13',
            amount: 500000,
            paidAmount: 0,
            currency: 'ARS',
            status: 'pendiente',
            dueDate: new Date('2027-01-09T15:00:00Z')
        });
        const res = await call('POST', `/api/admin/installments/${inst13._id}/pay`, {
            amount: 500000,
            paymentMethod: 'transferencia',
            idempotencyKey: 'pay-inst-13-default'
        }, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(String(res.json.transaction.accountId), String(autosportArs._id));
        assert.equal(res.json.transaction.receiptStatus, 'pendiente');
    });

    console.log(`PASS: ${passed} installment payment & pending receipt scenarios.`);
} finally {
    await env.stop();
}
