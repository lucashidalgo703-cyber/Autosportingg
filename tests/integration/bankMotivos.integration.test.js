import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { setBankScreenshotExtractor } from '../../src/services/bankScreenshotExtractor.js';
import {
    formatArgentinaDate,
    toArgentinaDateInputValue,
    hasUserDetail,
    getBatchTransactionIds
} from '../../src/utils/financePresentation.js';

const env = await bootIsolatedReplica();
let passed = 0;
const TINY_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

try {
    const { seedMobileCrm } = await import('../fixtures/mobileCrmFixtures.js');
    const fixture = await seedMobileCrm(env.models);
    const { Account, Transaction } = env.models;

    const adminToken = fixture.sessions[0].token;
    const salesToken = fixture.sessions[1].token;
    const readOnlyToken = fixture.sessions[3].token;

    const call = (method, route, body, token = adminToken) => env.call(method, route, body, token);
    const status = (response, expected) => assert.equal(response.status, expected, JSON.stringify(response.json));
    const test = async (name, fn) => { await fn(); passed++; console.log(`ok ${passed} - ${name}`); };

    const bankAccount = await Account.findById(fixture.accounts[1]._id);
    const initialBalance = bankAccount.balance;

    // Seed:
    // 1. Existing transfer WITH prior userDetail (must be preserved when left blank in reconciliation)
    const existingWithMotivo = await Transaction.create({
        module: 'crm_v2',
        source: 'manual',
        type: 'Egreso',
        amount: 145000,
        currency: 'ARS',
        concept: 'Transferencia taller oficial',
        description: 'Transferencia taller oficial',
        bankDescription: 'TRANSF ENVIADA CBU 0170099111 - SERVICE SUR',
        beneficiary: 'SERVICE SUR SRL',
        userDetail: 'Service anual Hilux',
        category: 'Taller',
        paymentMethod: 'transferencia',
        date: new Date('2026-12-03T12:00:00Z'),
        accountId: bankAccount._id,
        status: 'activo',
        createdBy: 'admin'
    });

    // 2. Historical movement with whitespace-only userDetail (must appear in "Sin motivo")
    const historicalWhitespace = await Transaction.create({
        module: 'crm_v2',
        source: 'manual',
        type: 'Egreso',
        amount: 22000,
        currency: 'ARS',
        concept: 'Débito histórico',
        description: 'Débito histórico',
        userDetail: '   ',
        category: 'Gastos Varios',
        paymentMethod: 'transferencia',
        date: new Date('2026-12-01T12:00:00Z'),
        accountId: bankAccount._id,
        status: 'activo',
        createdBy: 'admin'
    });

    assert.equal(hasUserDetail(existingWithMotivo), true);
    assert.equal(hasUserDetail(historicalWhitespace), false);

    let batchRecon;
    let newTransferId;
    let balanceAfterRecon;
    let countAfterRecon;

    await test('confirming 3-row batch preserves existing motif when left blank, creates new movement without motif, and excludes ignored line', async () => {
        setBankScreenshotExtractor(async () => ({
            movements: [
                {
                    sourceFile: 'lote-banco.png',
                    date: '2026-12-03',
                    counterparty: 'SERVICE SUR SRL',
                    bankDescription: 'TRANSF ENVIADA CBU 0170099111 - SERVICE SUR',
                    amount: 145000,
                    direction: 'egreso',
                    currency: 'ARS'
                },
                {
                    sourceFile: 'lote-banco.png',
                    date: '2026-12-03',
                    counterparty: 'TALLER EL RAYO',
                    bankDescription: 'TRANSFERENCIA ENVIADA ALIAS CHAPISTA.RAYO',
                    amount: 95000,
                    direction: 'egreso',
                    currency: 'ARS'
                },
                {
                    sourceFile: 'lote-banco.png',
                    date: '2026-12-03',
                    counterparty: 'COMISION INTERNA',
                    bankDescription: 'Movimiento duplicado a ignorar',
                    amount: 3500,
                    direction: 'egreso',
                    currency: 'ARS'
                }
            ]
        }));

        const upload = await call('POST', '/api/admin/finance/reconciliation/upload-screenshots', {
            accountId: String(bankAccount._id),
            images: [{ fileName: 'lote-banco.png', mimeType: 'image/png', base64: TINY_PNG_BASE64 }]
        });
        status(upload, 201);
        assert.equal(upload.json.lines.length, 3);
        assert.equal(String(upload.json.lines[0].matchedTransactionId._id), String(existingWithMotivo._id));

        const confirm = await call('POST', `/api/admin/finance/reconciliation/${upload.json._id}/confirm`, {
            decisions: [
                {
                    index: 0,
                    action: 'match',
                    matchedTransactionId: String(existingWithMotivo._id),
                    date: '2026-12-03',
                    counterparty: 'SERVICE SUR SRL',
                    bankDescription: 'TRANSF ENVIADA CBU 0170099111 - SERVICE SUR',
                    amount: -145000,
                    direction: 'egreso',
                    currency: 'ARS',
                    accountId: String(bankAccount._id),
                    userDetail: '' // Intentionally left blank -> MUST preserve 'Service anual Hilux'!
                },
                {
                    index: 1,
                    action: 'create',
                    date: '2026-12-03',
                    counterparty: 'TALLER EL RAYO',
                    bankDescription: 'TRANSFERENCIA ENVIADA ALIAS CHAPISTA.RAYO',
                    amount: -95000,
                    direction: 'egreso',
                    currency: 'ARS',
                    accountId: String(bankAccount._id),
                    category: 'Taller',
                    userDetail: '' // Left without motivo -> to be completed in Motivos!
                },
                {
                    index: 2,
                    action: 'ignore'
                }
            ]
        });
        status(confirm, 200);
        batchRecon = confirm.json;

        // Batch IDs: ONLY the 2 valid movements, deduplicated, excluding ignored row 2
        const batchIds = getBatchTransactionIds(batchRecon);
        assert.equal(batchIds.length, 2);
        newTransferId = String(batchRecon.lines[1].createdTransactionId._id);
        assert.deepEqual(batchIds, [String(existingWithMotivo._id), newTransferId]);

        // Prior motif preserved when batch cell left blank
        const persistedExisting = await Transaction.findById(existingWithMotivo._id).lean();
        assert.equal(persistedExisting.userDetail, 'Service anual Hilux');
        assert.equal(persistedExisting.amount, 145000);

        // New transfer has no motif yet -> appears in "Sin motivo"
        const persistedNew = await Transaction.findById(newTransferId).lean();
        assert.equal(hasUserDetail(persistedNew), false);
        assert.equal(persistedNew.bankDescription, 'TRANSFERENCIA ENVIADA ALIAS CHAPISTA.RAYO');
        assert.equal(persistedNew.beneficiary, 'TALLER EL RAYO');

        balanceAfterRecon = (await Account.findById(bankAccount._id)).balance;
        assert.equal(balanceAfterRecon, initialBalance - 95000);
        countAfterRecon = await Transaction.countDocuments();
        assert.equal(countAfterRecon, 3);
    });

    let updatedTx;

    await test('saving and correcting userDetail via /detail preserves date, amount, currency, account, bankDescription, count and balances', async () => {
        const before = await Transaction.findById(newTransferId).lean();

        // Save "Chapista"
        const firstSave = await call('PATCH', `/api/admin/transactions/${newTransferId}/detail`, {
            userDetail: 'Chapista',
            expectedUpdatedAt: before.updatedAt,
            expectedUserDetail: before.userDetail || ''
        });
        status(firstSave, 200);
        assert.equal(firstSave.json.userDetail, 'Chapista');
        assert.equal(hasUserDetail(firstSave.json), true);

        // Correct to "Chapista – paragolpes"
        const secondSave = await call('PATCH', `/api/admin/transactions/${newTransferId}/detail`, {
            userDetail: 'Chapista – paragolpes',
            expectedUpdatedAt: firstSave.json.updatedAt,
            expectedUserDetail: firstSave.json.userDetail
        });
        status(secondSave, 200);
        updatedTx = secondSave.json;

        assert.equal(updatedTx.userDetail, 'Chapista – paragolpes');
        assert.equal(updatedTx.amount, before.amount);
        assert.equal(updatedTx.currency, before.currency);
        assert.equal(String(updatedTx.accountId), String(before.accountId));
        assert.equal(updatedTx.bankDescription, before.bankDescription);
        assert.equal(updatedTx.beneficiary, before.beneficiary);
        assert.equal(new Date(updatedTx.date).getTime(), new Date(before.date).getTime());

        // Same Argentina banking date across Conciliación, Motivos and Movimientos
        assert.equal(formatArgentinaDate(batchRecon.lines[1].csvDate), '03/12/2026');
        assert.equal(toArgentinaDateInputValue(batchRecon.lines[1].csvDate), '2026-12-03');
        assert.equal(formatArgentinaDate(updatedTx.date), '03/12/2026');

        // Count and account balance strictly untouched
        assert.equal(await Transaction.countDocuments(), countAfterRecon);
        assert.equal((await Account.findById(bankAccount._id)).balance, balanceAfterRecon);

        // Searchable in Movimientos and present in CSV export
        const searchRes = await call('GET', '/api/admin/transactions?search=paragolpes');
        status(searchRes, 200);
        assert.equal(searchRes.json.length, 1);
        assert.equal(searchRes.json[0]._id, newTransferId);

        const csvRes = await fetch(env.base + '/api/admin/transactions/export', {
            headers: { Authorization: 'Bearer ' + adminToken }
        });
        assert.equal(csvRes.status, 200);
        const csvText = await csvRes.text();
        assert.match(csvText, /Chapista – paragolpes/);
        assert.match(csvText, /Service anual Hilux/);
        assert.match(csvText, /03\/12\/2026/);
    });

    await test('concurrent edit returns HTTP 409 CONFLICT with other user version before overwriting', async () => {
        // Stale client still thinks userDetail is "Chapista", while DB has "Chapista – paragolpes"
        const conflict = await call('PATCH', `/api/admin/transactions/${newTransferId}/detail`, {
            userDetail: 'Pintura completa',
            expectedUserDetail: 'Chapista'
        });
        status(conflict, 409);
        assert.equal(conflict.json.code, 'CONFLICT');
        assert.equal(conflict.json.currentTransaction.userDetail, 'Chapista – paragolpes');

        // Persisted value unchanged until user explicitly forces overwrite
        assert.equal((await Transaction.findById(newTransferId).lean()).userDetail, 'Chapista – paragolpes');

        // Explicit overwrite succeeds
        const forced = await call('PATCH', `/api/admin/transactions/${newTransferId}/detail`, {
            userDetail: 'Chapista – paragolpes',
            expectedUserDetail: 'Chapista',
            forceOverwrite: true
        });
        status(forced, 200);
        assert.equal(forced.json.userDetail, 'Chapista – paragolpes');
    });

    await test('permissions: finance read-only user can view movements and batch but cannot edit motif; solo_lectura without finanzas.read and sales user blocked', async () => {
        const { AdminUser } = env.models;
        const { createLoginSession } = await import('../../src/services/authSessionService.js');

        // Default solo_lectura (no finanzas.read) is blocked from finance read & write
        status(await call('GET', '/api/admin/transactions', undefined, readOnlyToken), 403);
        status(await call('PATCH', `/api/admin/transactions/${newTransferId}/detail`, { userDetail: 'Intento sin finanzas' }, readOnlyToken), 403);

        // Finance read-only user (finanzas.read only, NO finanzas.write)
        const financeReader = await AdminUser.create({
            name: 'Auditor lectura finanzas',
            email: 'lectura.finanzas@example.test',
            passwordHash: fixture.users[3].passwordHash,
            role: 'solo_lectura',
            permissions: ['finanzas.read', 'caja.read'],
            active: true
        });
        const financeReaderSession = await createLoginSession(financeReader);

        status(await call('GET', '/api/admin/transactions', undefined, financeReaderSession.token), 200);
        status(await call('GET', `/api/admin/finance/reconciliation/${batchRecon._id}`, undefined, financeReaderSession.token), 200);
        status(await call('PATCH', `/api/admin/transactions/${newTransferId}/detail`, { userDetail: 'Intento lector' }, financeReaderSession.token), 403);

        // Sales user blocked
        status(await call('PATCH', `/api/admin/transactions/${newTransferId}/detail`, { userDetail: 'Intento ventas' }, salesToken), 403);
        assert.equal((await Transaction.findById(newTransferId).lean()).userDetail, 'Chapista – paragolpes');
    });

    await test('unified Movimientos: Ingreso & Egreso with receipt capture, AUTOSPORT SRL live balance, links and account switch', async () => {
        const autosportAcc = await Account.create({
            name: 'AUTOSPORT SRL',
            type: 'Banco',
            currency: 'ARS',
            balance: 1000000,
            isActive: true
        });
        const altAcc = await Account.create({
            name: 'Caja Secundaria ARS',
            type: 'Efectivo',
            currency: 'ARS',
            balance: 200000,
            isActive: true
        });
        const sampleReceipt = {
            url: `data:image/png;base64,${TINY_PNG_BASE64}`,
            fileName: 'comprobante-transferencia.png',
            mimeType: 'image/png'
        };
        const linkedClient = await env.models.Client.findOne().lean();
        const linkedVehicle = await env.models.Car.findOne().lean();
        const linkedClientId = String(linkedClient._id);
        const linkedVehicleId = String(linkedVehicle._id);

        // 1. Create Ingreso with receiptImage + AUTOSPORT SRL + links
        const inc = await call('POST', '/api/admin/transactions', {
            type: 'ingreso',
            currency: 'ARS',
            amount: 350000,
            concept: 'Seña transferencia recibida',
            userDetail: 'Seña Hilux 2023',
            category: 'Seña',
            paymentMethod: 'transferencia',
            date: '2026-12-03T15:00:00Z',
            beneficiary: 'LUCÍA FERNÁNDEZ',
            accountId: String(autosportAcc._id),
            clientId: linkedClientId,
            vehicleId: linkedVehicleId,
            receiptImage: sampleReceipt
        });
        status(inc, 201);
        assert.equal(String(inc.json.accountId), String(autosportAcc._id));
        assert.equal(inc.json.receiptImage?.fileName, 'comprobante-transferencia.png');
        assert.equal(String(inc.json.clientId), linkedClientId);
        assert.equal(String(inc.json.vehicleId), linkedVehicleId);
        assert.equal((await Account.findById(autosportAcc._id).lean()).balance, 1350000);

        // Editing non-financial fields (userDetail / receiptImage) on confirmed Ingreso works without 409
        const updatedInc = await call('PATCH', `/api/admin/transactions/${inc.json._id}`, {
            type: 'ingreso',
            amount: 350000,
            currency: 'ARS',
            accountId: String(autosportAcc._id),
            userDetail: 'Seña Hilux 2023 confirmada',
            receiptImage: { ...sampleReceipt, fileName: 'comprobante-actualizado.png' }
        });
        status(updatedInc, 200);
        assert.equal(updatedInc.json.userDetail, 'Seña Hilux 2023 confirmada');
        assert.equal(updatedInc.json.receiptImage?.fileName, 'comprobante-actualizado.png');
        assert.equal((await Account.findById(autosportAcc._id).lean()).balance, 1350000);

        // 2. Create Egreso with receiptImage + AUTOSPORT SRL -> balance decreases live
        const exp = await call('POST', '/api/admin/transactions', {
            type: 'egreso',
            currency: 'ARS',
            amount: 50000,
            concept: 'Pago lavado y detailing',
            userDetail: 'Detailing pre-entrega',
            category: 'Taller',
            paymentMethod: 'transferencia',
            date: '2026-12-03T16:00:00Z',
            beneficiary: 'LAVADERO PREMIUM',
            accountId: String(autosportAcc._id),
            vehicleId: linkedVehicleId,
            receiptImage: sampleReceipt
        });
        status(exp, 201);
        assert.equal(exp.json.receiptImage?.fileName, 'comprobante-transferencia.png');
        assert.equal((await Account.findById(autosportAcc._id).lean()).balance, 1300000);

        // 3. Switch Egreso account from AUTOSPORT SRL -> Caja Secundaria ARS: both balances update cleanly
        const moved = await call('PATCH', `/api/admin/transactions/${exp.json._id}`, {
            accountId: String(altAcc._id)
        });
        status(moved, 200);
        assert.equal((await Account.findById(autosportAcc._id).lean()).balance, 1350000);
        assert.equal((await Account.findById(altAcc._id).lean()).balance, 150000);
    });

    await test('POST /api/admin/transactions/parse-receipt parses receipt capture for auto-fill', async () => {
        setBankScreenshotExtractor(async () => ({
            movements: [{
                sourceFile: 'comprobante-pago.png',
                date: '2026-12-03',
                counterparty: 'LUCÍA FERNÁNDEZ',
                bankDescription: 'TRANSF RECIBIDA AUTOSPORT SRL',
                amount: 350000,
                direction: 'ingreso',
                currency: 'ARS'
            }]
        }));
        const parsed = await call('POST', '/api/admin/transactions/parse-receipt', {
            imageDataUrl: `data:image/png;base64,${TINY_PNG_BASE64}`,
            fileName: 'comprobante-pago.png',
            mimeType: 'image/png',
            defaultCurrency: 'ARS'
        });
        status(parsed, 200);
        assert.equal(parsed.json.extracted.type, 'ingreso');
        assert.equal(parsed.json.extracted.amount, 350000);
        assert.equal(parsed.json.extracted.beneficiary, 'LUCÍA FERNÁNDEZ');
        assert.equal(parsed.json.extracted.date, '2026-12-03');
    });

    console.log(`PASS: ${passed} bank Motivos integration scenarios.`);
} finally {
    setBankScreenshotExtractor(null);
    await env.stop();
}
