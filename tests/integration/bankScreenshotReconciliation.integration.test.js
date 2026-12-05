import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { setBankScreenshotExtractor } from '../../src/services/bankScreenshotExtractor.js';
import { filterFinanceTransactions } from '../../src/utils/financePresentation.js';

const env = await bootIsolatedReplica();
let passed = 0;

// Tiny 1x1 valid PNG pixel for upload payload validation
const TINY_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

try {
    const { seedMobileCrm } = await import('../fixtures/mobileCrmFixtures.js');
    const fixture = await seedMobileCrm(env.models);
    const { Account, Transaction, BankReconciliation } = env.models;
    const token = fixture.sessions[0].token;
    const call = (method, route, body) => env.call(method, route, body, token);
    const status = (response, expected) => assert.equal(response.status, expected, JSON.stringify(response.json));
    const test = async (name, fn) => { await fn(); passed++; console.log(`ok ${passed} - ${name}`); };

    // Identify ARS bank account and an active USD bank account
    const arsAccount = await Account.findById(fixture.accounts[1]._id);
    assert.equal(arsAccount.currency, 'ARS');
    const existingUsdAccount = await Account.findOne({ currency: 'USD', isActive: { $ne: false } });
    const usdAccount = existingUsdAccount || await Account.create({
        name: 'Banco Galicia USD',
        type: 'Banco',
        currency: 'USD',
        balance: 10000,
        isActive: true
    });

    const initialArsBalance = arsAccount.balance;
    const initialUsdBalance = usdAccount.balance;

    // Seed an already-loaded transfer on the ARS bank account
    const existingTransfer = await Transaction.create({
        module: 'crm_v2',
        source: 'manual',
        type: 'Egreso',
        amount: 150000,
        currency: 'ARS',
        concept: 'Transferencia bancaria enviada',
        description: 'Transferencia bancaria enviada',
        category: 'Taller',
        paymentMethod: 'transferencia',
        date: new Date('2026-12-03T12:00:00Z'),
        accountId: arsAccount._id,
        status: 'activo',
        createdBy: 'admin'
    });

    let reconciliationId;

    await test('uploading bank screenshots extracts one row per movement with date, counterparty, amount, currency and bank description without touching balances', async () => {
        setBankScreenshotExtractor(async () => ({
            movements: [
                {
                    sourceFile: 'galicia-1.png',
                    date: '2026-12-03',
                    counterparty: 'TALLER GOMEZ',
                    bankDescription: 'Transferencia enviada CBU 0170099123 - TALLER GOMEZ',
                    amount: 150000,
                    direction: 'egreso',
                    currency: 'ARS'
                },
                {
                    sourceFile: 'galicia-1.png',
                    date: null, // Missing date to be completed by user on review screen
                    counterparty: 'CHAPISTA RODRIGUEZ',
                    bankDescription: 'TRANSF ENVIADA ALIAS CHAPISTA.ROD',
                    amount: 85000,
                    direction: 'egreso',
                    currency: 'ARS'
                },
                {
                    sourceFile: 'galicia-usd.png',
                    date: '2026-12-04',
                    counterparty: 'CARLOS LOPEZ',
                    bankDescription: 'Transferencia recibida USD - CARLOS LOPEZ',
                    amount: 2500,
                    direction: 'ingreso',
                    currency: 'USD'
                }
            ]
        }));

        const res = await call('POST', '/api/admin/finance/reconciliation/upload-screenshots', {
            accountId: String(arsAccount._id),
            images: [
                { fileName: 'galicia-1.png', mimeType: 'image/png', base64: TINY_PNG_BASE64 },
                { fileName: 'galicia-usd.png', mimeType: 'image/png', base64: TINY_PNG_BASE64 }
            ]
        });

        status(res, 201);
        const recon = res.json;
        reconciliationId = recon._id;

        assert.equal(recon.sourceType, 'screenshot');
        assert.equal(recon.status, 'pendiente');
        assert.equal(recon.lines.length, 3);
        assert.ok(Array.isArray(recon.candidateTransactions) && recon.candidateTransactions.length >= 1);

        // Row 0 auto-matched existing transfer
        assert.equal(recon.lines[0].matchStatus, 'matched');
        assert.equal(String(recon.lines[0].matchedTransactionId._id), String(existingTransfer._id));
        assert.equal(recon.lines[0].counterparty, 'TALLER GOMEZ');
        assert.equal(recon.lines[0].csvDescription, 'Transferencia enviada CBU 0170099123 - TALLER GOMEZ');
        assert.equal(recon.lines[0].csvAmount, -150000);
        assert.equal(recon.lines[0].currency, 'ARS');

        // Row 1 missing date
        assert.equal(recon.lines[1].matchStatus, 'unmatched');
        assert.equal(recon.lines[1].csvDate, null);
        assert.equal(recon.lines[1].counterparty, 'CHAPISTA RODRIGUEZ');
        assert.equal(recon.lines[1].csvAmount, -85000);

        // Row 2 USD incoming
        assert.equal(recon.lines[2].matchStatus, 'unmatched');
        assert.equal(recon.lines[2].currency, 'USD');
        assert.equal(recon.lines[2].csvAmount, 2500);
        assert.equal(String(recon.lines[2].targetAccountId), String(usdAccount._id));

        // Still no extra transactions or balance changes
        assert.equal(await Transaction.countDocuments(), 1);
        assert.equal((await Account.findById(arsAccount._id)).balance, initialArsBalance);
        assert.equal((await Account.findById(usdAccount._id)).balance, initialUsdBalance);
    });

    await test('additional screenshots can be appended to the same review screen', async () => {
        setBankScreenshotExtractor(async () => ({
            movements: [
                {
                    sourceFile: 'galicia-extra.png',
                    date: '2026-12-04',
                    counterparty: 'COMISION MANTENIMIENTO',
                    bankDescription: 'Comisión bancaria mensual',
                    amount: 5000,
                    direction: 'egreso',
                    currency: 'ARS'
                }
            ]
        }));

        const res = await call('POST', '/api/admin/finance/reconciliation/upload-screenshots', {
            accountId: String(arsAccount._id),
            reconciliationId,
            images: [{ fileName: 'galicia-extra.png', mimeType: 'image/png', base64: TINY_PNG_BASE64 }]
        });
        status(res, 200);
        assert.equal(res.json.lines.length, 4);
        assert.equal(res.json.lines[3].rowIndex, 3);
    });

    await test('confirm rejects incomplete rows before mutating any record', async () => {
        const res = await call('POST', `/api/admin/finance/reconciliation/${reconciliationId}/confirm`, {
            decisions: [
                { index: 1, action: 'create', category: 'Taller', userDetail: 'Falta fecha' }
            ]
        });
        status(res, 400);
        assert.match(res.json.message, /fecha/i);
        assert.equal((await BankReconciliation.findById(reconciliationId)).status, 'pendiente');
        assert.equal(await Transaction.countDocuments(), 1);
    });

    let createdArsTxId;
    let createdUsdTxId;

    await test('confirming enriches existing transfer without duplicating amount, completes missing data, and preserves bank descriptions', async () => {
        const res = await call('POST', `/api/admin/finance/reconciliation/${reconciliationId}/confirm`, {
            decisions: [
                {
                    index: 0,
                    action: 'match',
                    matchedTransactionId: String(existingTransfer._id),
                    date: '2026-12-03',
                    counterparty: 'TALLER GOMEZ',
                    bankDescription: 'Transferencia enviada CBU 0170099123 - TALLER GOMEZ',
                    amount: -150000,
                    direction: 'egreso',
                    currency: 'ARS',
                    accountId: String(arsAccount._id),
                    userDetail: 'Chapista – reparación de paragolpes'
                },
                {
                    index: 1,
                    action: 'create',
                    date: '2026-12-03',
                    counterparty: 'CHAPISTA RODRIGUEZ',
                    bankDescription: 'TRANSF ENVIADA ALIAS CHAPISTA.ROD',
                    amount: -85000,
                    direction: 'egreso',
                    currency: 'ARS',
                    accountId: String(arsAccount._id),
                    category: 'Taller',
                    userDetail: 'Chapista – pintura guardabarros'
                },
                {
                    index: 2,
                    action: 'create',
                    date: '2026-12-04',
                    counterparty: 'CARLOS LOPEZ',
                    bankDescription: 'Transferencia recibida USD - CARLOS LOPEZ',
                    amount: 2500,
                    direction: 'ingreso',
                    currency: 'USD',
                    accountId: String(usdAccount._id),
                    category: 'Seña',
                    userDetail: 'Seña Toyota Corolla'
                },
                {
                    index: 3,
                    action: 'ignore'
                }
            ]
        });

        status(res, 200);
        assert.equal(res.json.status, 'confirmado');

        // Only 2 new transactions created (existing transfer NOT duplicated!)
        assert.equal(await Transaction.countDocuments(), 3);

        // ARS balance decreased ONLY by 85000 (not 150000 + 85000!)
        assert.equal((await Account.findById(arsAccount._id)).balance, initialArsBalance - 85000);
        // USD balance increased by 2500
        assert.equal((await Account.findById(usdAccount._id)).balance, initialUsdBalance + 2500);

        // Verify enriched existing transfer
        const updatedExisting = await Transaction.findById(existingTransfer._id).lean();
        assert.equal(updatedExisting.amount, 150000);
        assert.equal(updatedExisting.userDetail, 'Chapista – reparación de paragolpes');
        assert.equal(updatedExisting.bankDescription, 'Transferencia enviada CBU 0170099123 - TALLER GOMEZ');
        assert.equal(updatedExisting.beneficiary, 'TALLER GOMEZ');

        // Verify created ARS movement
        createdArsTxId = res.json.lines[1].createdTransactionId._id;
        const createdArs = await Transaction.findById(createdArsTxId).lean();
        assert.equal(createdArs.amount, 85000);
        assert.equal(createdArs.currency, 'ARS');
        assert.equal(createdArs.userDetail, 'Chapista – pintura guardabarros');
        assert.equal(createdArs.bankDescription, 'TRANSF ENVIADA ALIAS CHAPISTA.ROD');
        assert.equal(createdArs.beneficiary, 'CHAPISTA RODRIGUEZ');
        assert.equal(createdArs.category, 'Taller');

        // Verify created USD movement
        createdUsdTxId = res.json.lines[2].createdTransactionId._id;
        const createdUsd = await Transaction.findById(createdUsdTxId).lean();
        assert.equal(createdUsd.type, 'Ingreso');
        assert.equal(createdUsd.amount, 2500);
        assert.equal(createdUsd.currency, 'USD');
        assert.equal(createdUsd.userDetail, 'Seña Toyota Corolla');
        assert.equal(createdUsd.bankDescription, 'Transferencia recibida USD - CARLOS LOPEZ');
        assert.equal(createdUsd.beneficiary, 'CARLOS LOPEZ');

        // Verify ignored line
        assert.equal(res.json.lines[3].matchStatus, 'ignored');
    });

    await test('detail is visible, searchable and editable in Movimientos while preserving original bank description', async () => {
        const searchRes = await call('GET', '/api/admin/transactions?search=paragolpes');
        status(searchRes, 200);
        assert.equal(searchRes.json.length, 1);
        assert.equal(searchRes.json[0]._id, String(existingTransfer._id));
        assert.equal(searchRes.json[0].userDetail, 'Chapista – reparación de paragolpes');
        assert.equal(searchRes.json[0].bankDescription, 'Transferencia enviada CBU 0170099123 - TALLER GOMEZ');

        // Edit "¿De qué fue?" on existing transfer via Movimientos PATCH endpoint
        const patchExisting = await call('PATCH', `/api/admin/transactions/${existingTransfer._id}`, {
            userDetail: 'Chapista – reparación de paragolpes delantero'
        });
        status(patchExisting, 200);
        assert.equal(patchExisting.json.userDetail, 'Chapista – reparación de paragolpes delantero');
        assert.equal(patchExisting.json.bankDescription, 'Transferencia enviada CBU 0170099123 - TALLER GOMEZ');
        assert.equal(patchExisting.json.amount, 150000);

        // Edit "¿De qué fue?" on newly created movement and ensure bankDescription stays preserved
        const patchCreated = await call('PATCH', `/api/admin/transactions/${createdArsTxId}`, {
            userDetail: 'Chapista – pintura guardabarros y pulido'
        });
        status(patchCreated, 200);
        assert.equal(patchCreated.json.userDetail, 'Chapista – pintura guardabarros y pulido');
        assert.equal(patchCreated.json.concept, 'CHAPISTA RODRIGUEZ');
        assert.equal(patchCreated.json.bankDescription, 'TRANSF ENVIADA ALIAS CHAPISTA.ROD');

        // Balances completely unchanged after editing details
        assert.equal((await Account.findById(arsAccount._id)).balance, initialArsBalance - 85000);
        assert.equal((await Account.findById(usdAccount._id)).balance, initialUsdBalance + 2500);

        // Client-side filterFinanceTransactions matches userDetail, bankDescription, beneficiary, and transferencias mode
        const allTxs = (await call('GET', '/api/admin/transactions')).json;
        const baseFilters = { search: '', currency: 'todas', paymentMethod: 'todas', status: 'todos', linkedTo: 'todas', startDate: '', endDate: '' };
        assert.equal(filterFinanceTransactions(allTxs, { ...baseFilters, search: 'pulido' }, 'todos').length, 1);
        assert.equal(filterFinanceTransactions(allTxs, { ...baseFilters, search: 'CHAPISTA.ROD' }, 'todos').length, 1);
        assert.equal(filterFinanceTransactions(allTxs, { ...baseFilters, search: 'CARLOS LOPEZ' }, 'todos').length, 1);
        assert.equal(filterFinanceTransactions(allTxs, baseFilters, 'transferencias').length, 3);
    });

    await test('without Vision API key configured, screenshot upload falls back cleanly to editable rows with warning', async () => {
        setBankScreenshotExtractor(null);
        const savedKeys = {
            BANK_RECONCILIATION_OPENAI_API_KEY: process.env.BANK_RECONCILIATION_OPENAI_API_KEY,
            OPENAI_API_KEY: process.env.OPENAI_API_KEY,
            AUTOSPORTING_AI_OFFICIAL_OPENAI_KEY: process.env.AUTOSPORTING_AI_OFFICIAL_OPENAI_KEY,
            AUTOSPORTING_OPENAI_TEST_KEY: process.env.AUTOSPORTING_OPENAI_TEST_KEY
        };
        delete process.env.BANK_RECONCILIATION_OPENAI_API_KEY;
        delete process.env.OPENAI_API_KEY;
        delete process.env.AUTOSPORTING_AI_OFFICIAL_OPENAI_KEY;
        delete process.env.AUTOSPORTING_OPENAI_TEST_KEY;
        try {
            const res = await call('POST', '/api/admin/finance/reconciliation/upload-screenshots', {
                accountId: String(arsAccount._id),
                images: [{ fileName: 'sin-api.png', mimeType: 'image/png', base64: TINY_PNG_BASE64 }]
            });
            status(res, 201);
            assert.equal(res.json.lines.length, 1);
            assert.equal(res.json.lines[0].sourceFile, 'sin-api.png');
            assert.ok(res.json.extractionWarnings.length >= 1);
        } finally {
            Object.assign(process.env, savedKeys);
        }
    });

    await test('CSV upload reconciliation remains backward compatible and preserves bank description + userDetail', async () => {
        const csv = 'Fecha,Descripcion,Monto\n05/12/2026,TRANSFERENCIA BANCARIA PROVEEDOR,-42000\n';
        const upload = await call('POST', '/api/admin/finance/reconciliation/upload', {
            accountId: String(arsAccount._id),
            base64Csv: Buffer.from(csv, 'utf8').toString('base64'),
            fileName: 'extracto.csv'
        });
        status(upload, 201);
        assert.equal(upload.json.sourceType, 'csv');
        assert.equal(upload.json.lines.length, 1);

        const confirm = await call('POST', `/api/admin/finance/reconciliation/${upload.json._id}/confirm`, {
            decisions: [{
                index: upload.json.lines[0].rowIndex,
                action: 'create',
                category: 'Mantenimiento',
                userDetail: 'Cambio de batería'
            }]
        });
        status(confirm, 200);
        const createdCsvTx = await Transaction.findById(confirm.json.lines[0].createdTransactionId._id).lean();
        assert.equal(createdCsvTx.userDetail, 'Cambio de batería');
        assert.equal(createdCsvTx.bankDescription, 'TRANSFERENCIA BANCARIA PROVEEDOR');
        assert.equal(createdCsvTx.amount, 42000);
    });

    console.log(`PASS: ${passed} bank screenshot reconciliation integration scenarios.`);
} finally {
    setBankScreenshotExtractor(null);
    await env.stop();
}
