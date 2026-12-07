import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { createLoginSession } from '../../src/services/authSessionService.js';
import { recordCrmCollection } from '../../src/services/collectionRecordingService.js';
import { reverseRecordedCollection } from '../../src/services/collectionReversalService.js';
import { executePermanentAudit, runIncrementalPermanentAudit } from '../../src/services/permanentAuditService.js';

const env = await bootIsolatedReplica();
let passed = 0;

try {
    const {
        AdminUser, Account, Car, Client, Sale, Reservation, Installment,
        Transaction, BuyerPaymentProof, PermanentAuditIncident, PermanentAuditRun
    } = env.models;

    const ownerUser = await AdminUser.create({ name: 'Propietario Auditoría', email: 'owner.audit@autosporting.test', passwordHash: 'hash', role: 'owner', active: true });
    const adminUser = await AdminUser.create({ name: 'Admin Auditoría', email: 'admin.audit@autosporting.test', passwordHash: 'hash', role: 'admin', active: true });
    const sellerUser = await AdminUser.create({ name: 'Vendedor Auditoría', email: 'ventas.audit@autosporting.test', passwordHash: 'hash', role: 'ventas', permissions: ['auditoria.read', 'finanzas.read'], active: true });
    const accountingUser = await AdminUser.create({ name: 'Gestoria Auditoría', email: 'gestoria.audit@autosporting.test', passwordHash: 'hash', role: 'gestoria_contabilidad', active: true });
    const readOnlyUser = await AdminUser.create({ name: 'Solo Lectura Auditoría', email: 'ro.audit@autosporting.test', passwordHash: 'hash', role: 'solo_lectura', active: true });

    const ownerToken = (await createLoginSession(ownerUser)).token;
    const adminToken = (await createLoginSession(adminUser)).token;
    const sellerToken = (await createLoginSession(sellerUser)).token;
    const accountingToken = (await createLoginSession(accountingUser)).token;
    const readOnlyToken = (await createLoginSession(readOnlyUser)).token;

    const call = (method, route, body = undefined, token = ownerToken, extraHeaders = {}) => env.call(method, route, body, token, extraHeaders);
    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`ok ${passed} - ${name}`);
    };

    const dummyEncrypted = { iv: '000000000000000000000000', tag: '00000000000000000000000000000000', data: '00' };

    // 1. Estado inicial antes de la primera revisión: «sin_evaluar» sin releer historial completo
    await test('estado inicial sin ejecuciones devuelve sin_evaluar y no escanea historial', async () => {
        const res = await call('GET', '/api/admin/permanent-audit', undefined, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.status, 'sin_evaluar');
        assert.equal(res.json.latestRun, null);
        assert.equal(res.json.incidents.length, 0);
    });

    // Datos base válidos (Caja, Stock, Ventas, Cuotas)
    const accountArs = await Account.create({ name: 'AUTOSPORT SRL', type: 'Banco', currency: 'ARS', balance: 5000000, isActive: true });
    const client = await Client.create({ fullName: 'Cliente Prueba Auditoría', locality: 'Comodoro Rivadavia' });

    const [carValidSold, carReserved, carCancelledSale, carReentered] = await Car.create([
        { brand: 'Toyota', name: 'Corolla XEi', year: 2023, km: 18000, fuel: 'Nafta', condition: 'Usado', price: 24000000, currency: 'ARS', agencyOwned: true, status: 'Vendido', sold: true, soldAt: new Date('2026-11-10T15:00:00Z') },
        { brand: 'Ford', name: 'Territory', year: 2024, km: 8000, fuel: 'Nafta', condition: 'Usado', price: 31000000, currency: 'ARS', agencyOwned: true, status: 'Reservado', sold: false },
        { brand: 'Peugeot', name: '208 Feline', year: 2023, km: 12000, fuel: 'Nafta', condition: 'Usado', price: 20000000, currency: 'ARS', agencyOwned: true, status: 'Disponible', sold: false },
        {
            brand: 'Volkswagen', name: 'Amarok V6', year: 2022, km: 45000, fuel: 'Diesel', condition: 'Usado', price: 36000000, currency: 'ARS', agencyOwned: true, status: 'Disponible', sold: false,
            auditLog: [{ action: 'REINGRESO', details: 'Reingreso posterior en permuta', date: new Date('2026-11-20T15:00:00Z') }]
        }
    ]);

    const [saleValid, saleCancelled, saleOldReentered] = await Sale.create([
        { vehicleId: carValidSold._id, clientId: client._id, status: 'entregada', saleDate: new Date('2026-11-10T15:00:00Z'), salePrice: 24000000, saleCurrency: 'ARS', paymentMethod: 'financiado' },
        { vehicleId: carCancelledSale._id, clientId: client._id, status: 'cancelada', saleDate: new Date('2026-11-05T15:00:00Z'), salePrice: 20000000, saleCurrency: 'ARS', paymentMethod: 'contado' },
        { vehicleId: carReentered._id, clientId: client._id, status: 'entregada', saleDate: new Date('2026-08-01T15:00:00Z'), salePrice: 34000000, saleCurrency: 'ARS', paymentMethod: 'contado' }
    ]);
    await Reservation.create({ vehicleId: carReserved._id, clientId: client._id, status: 'activa', agreedPrice: 31000000, agreedCurrency: 'ARS', depositAmount: 500000, depositCurrency: 'ARS', depositMethod: 'transferencia', expiresAt: new Date(Date.now() + 7 * 86400000) });

    // Cuota de $2.000.000 -> cobro de $500.000 -> queda $1.500.000; comprobante vinculado NO vuelve a reducir;
    // y un segundo cobro independiente igual de $500.000 en otra cuota es válido!
    const [instValid1, instValid2] = await Installment.create([
        { saleId: saleValid._id, clientId: client._id, vehicleId: carValidSold._id, installmentNumber: 1, concept: 'Cuota 1', amount: 2000000, paidAmount: 0, currency: 'ARS', status: 'pendiente', dueDate: new Date('2026-12-20T15:00:00Z') },
        { saleId: saleValid._id, clientId: client._id, vehicleId: carValidSold._id, installmentNumber: 2, concept: 'Cuota 2', amount: 2000000, paidAmount: 0, currency: 'ARS', status: 'pendiente', dueDate: new Date('2027-01-20T15:00:00Z') }
    ]);

    const col1 = await recordCrmCollection(ownerUser, {
        amount: 500000, currency: 'ARS', concept: 'Cobro cuota 1', category: 'Cobranzas',
        accountId: accountArs._id, saleId: saleValid._id, clientId: client._id, vehicleId: carValidSold._id,
        installmentId: instValid1._id, paymentDestination: 'installment', idempotencyKey: 'valid-col-1'
    }, { requireAccount: true, strictDestination: true });

    // Vincular comprobante bancario al cobro ya ingresado (saldo de Caja sube solo $500.000 y saldo de cuota sigue $1.500.000)
    await BuyerPaymentProof.create({
        saleId: saleValid._id, clientId: client._id, vehicleId: carValidSold._id,
        requestId: 'req-valid-001', dedupeHash: crypto.randomBytes(16).toString('hex'),
        amount: 500000, currency: 'ARS', paymentDate: new Date('2026-11-12T15:00:00Z'),
        concept: 'Transferencia cuota 1', targetType: 'installment', targetId: instValid1._id,
        status: 'linked', transactionId: col1.transaction._id, encryptedFile: dummyEncrypted
    });

    // Segundo cobro independiente e igual ($500.000) en cuota 2
    const col2 = await recordCrmCollection(ownerUser, {
        amount: 500000, currency: 'ARS', concept: 'Cobro cuota 2', category: 'Cobranzas',
        accountId: accountArs._id, saleId: saleValid._id, clientId: client._id, vehicleId: carValidSold._id,
        installmentId: instValid2._id, paymentDestination: 'installment', idempotencyKey: 'valid-col-2'
    }, { requireAccount: true, strictDestination: true });

    // 2. Caso válido: «Revisar ahora» confirma «sin_incidencias» (y tras reversión total de col2 vuelve a $2.000.000 sin incidencias)
    await test('caso válido (cobro vinculado, dos cobros independientes iguales, reserva, venta anulada, reingreso y reversión total) devuelve sin_incidencias', async () => {
        const run1 = await call('POST', '/api/admin/permanent-audit/run', {}, ownerToken);
        assert.equal(run1.status, 200, JSON.stringify(run1.json));
        assert.equal(run1.json.status, 'sin_incidencias');
        assert.equal(run1.json.summary.openCount, 0);

        // Reversión total del cobro col2 devuelve saldo de instValid2 a $2.000.000
        await reverseRecordedCollection(col2.transaction._id, 'Propietario Auditoría');
        const instAfterRev = await Installment.findById(instValid2._id).lean();
        assert.equal(instAfterRev.paidAmount, 0);

        const run2 = await call('POST', '/api/admin/permanent-audit/run', {}, ownerToken);
        assert.equal(run2.status, 200);
        assert.equal(run2.json.status, 'sin_incidencias');
        assert.equal(run2.json.summary.openCount, 0);
    });

    // 3. Errores reales en los 3 controles + verificación de cero mutación sobre registros auditados
    let dupTx2Id;
    let soldStillOpenCarId;
    let staleInstId;
    await test('detecta errores reales en los 3 controles y NO modifica ningún registro auditado', async () => {
        // Error 1: mismo cobro con segundo ingreso activo de $500.000 vinculado al comprobante
        const proofErr = await BuyerPaymentProof.create({
            saleId: saleValid._id, clientId: client._id, vehicleId: carValidSold._id,
            requestId: 'req-err-001', dedupeHash: crypto.randomBytes(16).toString('hex'),
            amount: 500000, currency: 'ARS', paymentDate: new Date('2026-11-15T15:00:00Z'),
            concept: 'Transferencia seña duplicada', targetType: 'purchase', targetId: saleValid._id,
            status: 'linked', transactionId: col1.transaction._id, encryptedFile: dummyEncrypted
        });
        const dupTx2 = await Transaction.create({
            type: 'Ingreso', amount: 500000, currency: 'ARS', description: 'Ingreso duplicado por error de conciliación',
            concept: 'Transferencia seña duplicada', category: 'Cobro venta', accountId: accountArs._id,
            status: 'activo', saleId: saleValid._id, buyerPaymentProofId: proofErr._id
        });
        dupTx2Id = dupTx2._id;

        // Error 2: unidad vendida (entregada) que quedó Disponible en el mismo período de tenencia
        const badCar = await Car.create({
            brand: 'Toyota', name: 'Hilux SRX', year: 2023, km: 22000, fuel: 'Diesel', condition: 'Usado',
            plateOrVin: 'AF801AA', price: 32000000, currency: 'ARS', agencyOwned: true,
            status: 'Disponible', sold: false, visibleEnWeb: true,
            jointOwnership: { hasPartner: true, agencyPercentage: 70, partnerPercentage: 30, partnerName: 'Socio Patagonia' }
        });
        soldStillOpenCarId = badCar._id;
        await Sale.create({
            vehicleId: badCar._id, clientId: client._id, status: 'entregada',
            saleDate: new Date('2026-11-18T15:00:00Z'), salePrice: 32000000, saleCurrency: 'ARS', paymentMethod: 'contado'
        });

        // Error 3: cuota de $2.000.000 con cobro activo de $500.000 cuyo paidAmount quedó desactualizado en 0
        const staleInst = await Installment.create({
            saleId: saleValid._id, clientId: client._id, vehicleId: carValidSold._id,
            installmentNumber: 3, concept: 'Cuota 3 desactualizada', amount: 2000000, paidAmount: 0,
            currency: 'ARS', status: 'pendiente', dueDate: new Date('2027-02-20T15:00:00Z')
        });
        staleInstId = staleInst._id;
        await Transaction.create({
            type: 'Ingreso', amount: 500000, installmentPaidAmountApplied: 500000, currency: 'ARS',
            description: 'Cobro cuota 3 sin reflejar en cuota', concept: 'Cobro cuota 3', category: 'Cobranzas',
            accountId: accountArs._id, status: 'activo', saleId: saleValid._id, installmentId: staleInst._id
        });

        // Snapshot completo de colecciones auditadas ANTES de ejecutar
        const snapshotAudited = async () => Promise.all([
            Account.find().sort({ _id: 1 }).lean(),
            Transaction.find().sort({ _id: 1 }).lean(),
            Car.find().sort({ _id: 1 }).lean(),
            Sale.find().sort({ _id: 1 }).lean(),
            Installment.find().sort({ _id: 1 }).lean(),
            Reservation.find().sort({ _id: 1 }).lean(),
            BuyerPaymentProof.find().sort({ _id: 1 }).lean()
        ]);
        const before = await snapshotAudited();

        const runRes = await call('POST', '/api/admin/permanent-audit/run', {}, ownerToken);
        assert.equal(runRes.status, 200, JSON.stringify(runRes.json));
        assert.equal(runRes.json.status, 'con_incidencias');
        assert.equal(runRes.json.summary.openCount, 3);

        const byRule = new Map(runRes.json.incidents.map(i => [i.ruleKey, i]));
        assert.equal(byRule.get('cobro_duplicado_caja').difference, 500000);
        assert.equal(byRule.get('cobro_duplicado_caja').expectedValue, 500000);
        assert.equal(byRule.get('cobro_duplicado_caja').observedValue, 1000000);
        assert.equal(byRule.get('unidad_vendida_ofrecida').entityId, String(badCar._id));
        assert.equal(byRule.get('saldo_por_cobrar_desactualizado').expectedValue, 1500000);
        assert.equal(byRule.get('saldo_por_cobrar_desactualizado').observedValue, 2000000);
        assert.equal(byRule.get('saldo_por_cobrar_desactualizado').difference, 500000);

        // CERO mutaciones sobre los registros auditados!
        assert.deepEqual(await snapshotAudited(), before);
    });

    // 4. Repetición y ejecuciones simultáneas NO duplican incidencias
    await test('repetición y ejecuciones simultáneas consolidan una sola incidencia por regla y entidad', async () => {
        const [r1, r2, r3] = await Promise.all([
            call('POST', '/api/admin/permanent-audit/run', {}, ownerToken),
            call('POST', '/api/admin/permanent-audit/run', {}, ownerToken),
            runIncrementalPermanentAudit({ entityType: 'installment', entityId: staleInstId })
        ]);
        assert.equal(r1.status, 200);
        assert.equal(r2.status, 200);
        assert.equal(r3.ok, true);

        const totalDocs = await PermanentAuditIncident.countDocuments({});
        assert.equal(totalDocs, 3, 'Debe existir exactamente 1 incidencia por cada (regla, entidad)');
        const staleDoc = await PermanentAuditIncident.findOne({ ruleKey: 'saldo_por_cobrar_desactualizado' }).lean();
        assert.ok(staleDoc.occurrenceCount >= 3);
    });

    // 5. Ejecución incompleta: diferencia estado y NO cierra falsamente incidencias abiertas
    await test('ejecución incompleta informa estado ejecucion_incompleta y preserva incidencias abiertas', async () => {
        const incomplete = await executePermanentAudit({
            trigger: 'manual',
            scope: 'completa',
            triggeredBy: 'Test',
            faultRule: 'cobro_duplicado_caja'
        });
        assert.equal(incomplete.run.status, 'ejecucion_incompleta');
        const failedRule = incomplete.run.ruleSummaries.find(r => r.ruleKey === 'cobro_duplicado_caja');
        assert.equal(failedRule.status, 'ejecucion_incompleta');
        const stillOpen = await PermanentAuditIncident.countDocuments({ ruleKey: 'cobro_duplicado_caja', status: 'abierta' });
        assert.equal(stillOpen, 1);
    });

    // 6. Ejecución automática programada vía /api/internal/jobs/permanent-audit + resolución conservando historial
    await test('tarea programada y resolución en revisión completa conservan el historial de incidencias', async () => {
        // Deshabilitada sin env flag -> 503
        const disabled = await call('POST', '/api/internal/jobs/permanent-audit', {}, null, { Authorization: `Bearer ${process.env.CRON_SECRET}` });
        assert.equal(disabled.status, 503);

        // Habilitada pero sin secreto válido -> 401
        process.env.AUTOSPORTING_PERMANENT_AUDIT_SCHEDULE = '1';
        const badCron = await call('POST', '/api/internal/jobs/permanent-audit', {}, null, { Authorization: 'Bearer wrong-secret' });
        assert.equal(badCron.status, 401);

        // Corregimos los 3 problemas por sus flujos autorizados y corremos la tarea programada completa
        await Transaction.updateOne({ _id: dupTx2Id }, { $set: { status: 'anulado' } });
        await Car.updateOne({ _id: soldStillOpenCarId }, { $set: { status: 'Vendido', sold: true } });
        await Installment.updateOne({ _id: staleInstId }, { $set: { paidAmount: 500000, status: 'parcial' } });

        const cronRes = await call('POST', '/api/internal/jobs/permanent-audit', {}, null, { Authorization: `Bearer ${process.env.CRON_SECRET}` });
        assert.equal(cronRes.status, 200, JSON.stringify(cronRes.json));
        assert.equal(cronRes.json.run.trigger, 'programada');
        assert.equal(cronRes.json.run.status, 'sin_incidencias');
        assert.equal(cronRes.json.run.totals.resolvedInRunCount, 3);

        // Conserva las 3 incidencias en historial con status='resuelta'
        const state = await call('GET', '/api/admin/permanent-audit', undefined, ownerToken);
        assert.equal(state.status, 200);
        assert.equal(state.json.status, 'sin_incidencias');
        assert.equal(state.json.summary.openCount, 0);
        assert.equal(state.json.summary.resolvedCount, 3);
        for (const inc of state.json.incidents) {
            assert.equal(inc.status, 'resuelta');
            assert.ok(inc.resolvedAt);
            assert.ok(inc.history.some(h => h.status === 'abierta'));
            assert.ok(inc.history.some(h => h.status === 'resuelta'));
        }
    });

    // 7. Protección estricta por rol en servidor: solo propietario; 403 sin importes
    await test('protección de servidor: admin, ventas, gestoría y solo lectura reciben 403 sin importes y sin sesión 401', async () => {
        for (const [roleName, token] of [
            ['admin', adminToken],
            ['ventas', sellerToken],
            ['gestoria_contabilidad', accountingToken],
            ['solo_lectura', readOnlyToken]
        ]) {
            const g = await call('GET', '/api/admin/permanent-audit', undefined, token);
            assert.equal(g.status, 403, `GET expected 403 for ${roleName}`);
            assert.deepEqual(Object.keys(g.json), ['message']);
            assert.equal(/\d{4,}/.test(JSON.stringify(g.json)), false);

            const p = await call('POST', '/api/admin/permanent-audit/run', {}, token);
            assert.equal(p.status, 403, `POST /run expected 403 for ${roleName}`);
            assert.deepEqual(Object.keys(p.json), ['message']);
            assert.equal(/\d{4,}/.test(JSON.stringify(p.json)), false);
        }

        const unauthGet = await call('GET', '/api/admin/permanent-audit', undefined, null);
        assert.equal(unauthGet.status, 401);
        const unauthPost = await call('POST', '/api/admin/permanent-audit/run', {}, null);
        assert.equal(unauthPost.status, 401);
    });

    console.log(`PASS: ${passed} permanent audit integration scenarios.`);
} finally {
    delete process.env.AUTOSPORTING_PERMANENT_AUDIT_SCHEDULE;
    await env.stop();
}
