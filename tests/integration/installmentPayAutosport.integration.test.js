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
    const client = await Client.create({
        fullName: 'marcela fabiana barria oyarso',
        phone: '2974577226',
        dniCuit: '30111222',
        locality: 'Comodoro Rivadavia'
    });
    const car = await Car.create({
        brand: 'FORD', name: 'ECOSPORT', year: 2018, km: 95000, fuel: 'Nafta', condition: 'Usado',
        plateOrVin: 'PMP702', price: 15000000, currency: 'ARS', agencyOwned: true, status: 'Vendido', sold: true
    });
    const sale = await Sale.create({
        vehicleId: car._id, clientId: client._id, status: 'entregada',
        salePrice: 15000000, saleCurrency: 'ARS', paymentMethod: 'financiado',
        installmentsCount: 18
    });

    // Cuotas 1 a 11 ya pagadas
    for (let n = 1; n <= 11; n++) {
        await Installment.create({
            saleId: sale._id,
            installmentNumber: n,
            concept: `Cuota ${n}`,
            amount: 1108337,
            paidAmount: 1108337,
            currency: 'ARS',
            status: 'pagada',
            dueDate: new Date(Date.UTC(2026, n - 1, 9, 15, 0, 0))
        });
    }

    // Cuota 12 pendiente en Dic 2026 (sin clientId ni vehicleId directos en la cuota)
    const inst12 = await Installment.create({
        saleId: sale._id,
        installmentNumber: 12,
        concept: 'Cuota 12',
        amount: 1108337,
        paidAmount: 0,
        currency: 'ARS',
        status: 'pendiente',
        dueDate: new Date('2026-12-09T15:00:00Z')
    });

    // Cuotas 13 a 18 pendientes en 2027
    let inst13;
    let inst14;
    for (let n = 13; n <= 18; n++) {
        const doc = await Installment.create({
            saleId: sale._id,
            installmentNumber: n,
            concept: `Cuota ${n}`,
            amount: 1108337,
            paidAmount: 0,
            currency: 'ARS',
            status: 'pendiente',
            dueDate: new Date(Date.UTC(2027, n - 13, 9, 15, 0, 0))
        });
        if (n === 13) inst13 = doc;
        if (n === 14) inst14 = doc;
    }

    let createdTxId;

    await test('vista mensual devuelve detalle de cliente, vehiculo, numero real de cuota (12 de 18) y en que cuota va', async () => {
        const res = await call('GET', '/api/admin/installments/monthly?month=12&year=2026', undefined, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        const row = res.json.items.find(i => String(i._id) === String(inst12._id));
        assert.ok(row, 'inst12 should appear in Dec 2026');
        assert.equal(row.client.fullName, 'marcela fabiana barria oyarso');
        assert.match(row.client.phone, /2974577226/);
        assert.equal(row.client.dni, '30111222');
        assert.equal(String(row.client._id), String(client._id));
        assert.equal(row.vehicle.brand, 'FORD');
        assert.equal(row.vehicle.name, 'ECOSPORT');
        assert.equal(row.vehicle.plateOrVin, 'PMP702');
        assert.equal(row.totalInstallments, 18);
        assert.equal(row.planProgress.installmentNumber, 12);
        assert.equal(row.planProgress.totalInstallments, 18);
        assert.equal(row.planProgress.paidCount, 11);
        assert.equal(row.planProgress.pendingCount, 7);
        assert.equal(row.planProgress.currentInstallmentNumber, 12);
    });

    await test('historial de cuota tambien devuelve cliente, vehiculo y avance del plan', async () => {
        const res = await call('GET', `/api/admin/installments/${inst12._id}/history`, undefined, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.client.fullName, 'marcela fabiana barria oyarso');
        assert.equal(res.json.vehicle.plateOrVin, 'PMP702');
        assert.equal(res.json.planProgress.totalInstallments, 18);
        assert.equal(res.json.planProgress.paidCount, 11);
        assert.equal(res.json.planProgress.currentInstallmentNumber, 12);
    });

    await test('registrar cobro de cuota 12 acredita +$1.108.337 en AUTOSPORT SRL con comprobante pendiente y detalle completo', async () => {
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
        assert.match(res.json.transaction.concept, /Cuota #12 de 18/);
        assert.match(res.json.transaction.concept, /marcela fabiana barria oyarso/i);
        assert.match(res.json.transaction.concept, /FORD ECOSPORT/i);
        assert.match(res.json.transaction.concept, /PMP702/);
        assert.equal(res.json.transaction.beneficiary, 'marcela fabiana barria oyarso');
        createdTxId = res.json.transaction._id;

        const updatedAcc = await Account.findById(autosportArs._id).lean();
        assert.equal(Math.round(updatedAcc.balance * 100) / 100, 5073167.34);

        const afterMonthly = await call('GET', '/api/admin/installments/monthly?month=12&year=2026', undefined, ownerToken);
        const updatedRow = afterMonthly.json.items.find(i => String(i._id) === String(inst12._id));
        assert.equal(updatedRow.planProgress.paidCount, 12);
        assert.equal(updatedRow.planProgress.pendingCount, 6);
        assert.equal(updatedRow.planProgress.currentInstallmentNumber, 13);
    });

    await test('al subir el comprobante despues en Movimientos pasa receiptStatus a cargado (con payload completo de TransactionModal)', async () => {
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

    await test('cobro de cuota sin accountId explicito cae automaticamente en AUTOSPORT SRL con comprobante pendiente', async () => {
        const res = await call('POST', `/api/admin/installments/${inst13._id}/pay`, {
            amount: 1108337,
            paymentMethod: 'transferencia',
            idempotencyKey: 'pay-inst-13-default'
        }, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(String(res.json.transaction.accountId), String(autosportArs._id));
        assert.equal(res.json.transaction.receiptStatus, 'pendiente');
        assert.match(res.json.transaction.concept, /Cuota #13 de 18/);
    });

    await test('editar importe de cuota YA COBRADA ajusta automaticamente movimiento y saldo de AUTOSPORT SRL (+2.063 y -$400)', async () => {
        const beforeAcc = await Account.findById(autosportArs._id).lean();

        // Subir cuota 12 cobrada de 1.108.337 a 1.110.400 (+2.063)
        const upRes = await call('PATCH', `/api/admin/installments/${inst12._id}`, {
            amount: 1110400,
            status: 'pagada'
        }, ownerToken);
        assert.equal(upRes.status, 200, JSON.stringify(upRes.json));
        assert.equal(upRes.json.amount, 1110400);
        assert.equal(upRes.json.paidAmount, 1110400);
        assert.equal(upRes.json.cashSync.adjusted, true);
        assert.equal(upRes.json.cashSync.delta, 2063);
        const afterUpAcc = await Account.findById(autosportArs._id).lean();
        assert.equal(Math.round(afterUpAcc.balance * 100) / 100, Math.round((beforeAcc.balance + 2063) * 100) / 100);

        // Corregir $400 cargados de mas (1.110.400 -> 1.110.000, delta -400)
        const downRes = await call('PATCH', `/api/admin/installments/${inst12._id}`, {
            amount: 1110000,
            status: 'pagada'
        }, ownerToken);
        assert.equal(downRes.status, 200, JSON.stringify(downRes.json));
        assert.equal(downRes.json.amount, 1110000);
        assert.equal(downRes.json.paidAmount, 1110000);
        assert.equal(downRes.json.status, 'pagada');
        assert.equal(downRes.json.cashSync.adjusted, true);
        assert.equal(downRes.json.cashSync.delta, -400);
        assert.equal(downRes.json.cashSync.accountsAffected[0].accountName, 'AUTOSPORT SRL');

        const afterDownAcc = await Account.findById(autosportArs._id).lean();
        assert.equal(Math.round(afterDownAcc.balance * 100) / 100, Math.round((afterUpAcc.balance - 400) * 100) / 100);

        const txAfter = await Transaction.findById(createdTxId).lean();
        assert.equal(txAfter.amount, 1110000);
        assert.equal(txAfter.installmentPaidAmountApplied, 1110000);
    });

    await test('editar cuota PENDIENTE actualiza el importe sin tocar Caja y la auditoria permanente queda limpia', async () => {
        const beforeAcc = await Account.findById(autosportArs._id).lean();

        const res = await call('PATCH', `/api/admin/installments/${inst14._id}`, {
            amount: 1110000,
            status: 'pendiente'
        }, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.amount, 1110000);
        assert.equal(res.json.paidAmount, 0);
        assert.equal(res.json.cashSync.adjusted, false);

        const afterAcc = await Account.findById(autosportArs._id).lean();
        assert.equal(Math.round(afterAcc.balance * 100) / 100, Math.round(beforeAcc.balance * 100) / 100);

        const auditRes = await call('POST', '/api/admin/permanent-audit/run', {}, ownerToken);
        assert.equal(auditRes.status, 200, JSON.stringify(auditRes.json));
        const openStale = (auditRes.json.incidents || []).filter(
            i => i.status === 'abierta' && i.ruleKey === 'stale_receivable_balance' && String(i.entityId) === String(inst12._id)
        );
        assert.equal(openStale.length, 0, JSON.stringify(openStale));
    });

    console.log(`PASS: ${passed} installment payment, client/vehicle/plan-progress, Caja sync & pending receipt scenarios.`);
} finally {
    await env.stop();
}
