import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { createLoginSession } from '../../src/services/authSessionService.js';
import { setBankScreenshotExtractor } from '../../src/services/bankScreenshotExtractor.js';
import {
    uploadScreenshotReconciliation,
    confirmReconciliationDecisions
} from '../../src/services/bankReconciliationService.js';

const TINY_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;

const env = await bootIsolatedReplica();
let passed = 0;

try {
    const { AdminUser, Account, Transaction } = env.models;

    const ownerUser = await AdminUser.create({
        name: 'Propietario Comprobantes',
        email: 'owner.receipts@autosporting.test',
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
        balance: 5000000,
        isActive: true
    });

    await test('importador de capturas bancarias guarda receiptImage y receiptStatus cargado en cada gasto creado y en cobros conciliados', async () => {
        // Cobro previo sin comprobante (receiptStatus: 'pendiente')
        const pendingIncome = await Transaction.create({
            module: 'crm_v2',
            source: 'cuota',
            type: 'Ingreso',
            amount: 1110000,
            currency: 'ARS',
            description: 'Cobro Cuota 12',
            concept: 'Cobro Cuota 12 · Marcela',
            category: 'Cobranzas',
            paymentMethod: 'transferencia',
            date: new Date('2026-12-07T15:00:00Z'),
            accountId: autosportArs._id,
            status: 'activo',
            receiptStatus: 'pendiente',
            createdBy: 'owner'
        });

        setBankScreenshotExtractor(async () => ({
            movements: [
                {
                    sourceFile: 'gastos-lote.png',
                    date: '2026-12-07',
                    counterparty: 'Lubricentro Sur',
                    bankDescription: 'TRANSF LUBRICENTRO SUR',
                    amount: 85000,
                    signedAmount: -85000,
                    direction: 'egreso',
                    currency: 'ARS'
                },
                {
                    sourceFile: 'gastos-lote.png',
                    date: '2026-12-07',
                    counterparty: 'Repuestos Patagonicos',
                    bankDescription: 'TRANSF REPUESTOS PATAGONICOS',
                    amount: 140000,
                    signedAmount: -140000,
                    direction: 'egreso',
                    currency: 'ARS'
                },
                {
                    sourceFile: 'cobro-cuota-12.png',
                    date: '2026-12-07',
                    counterparty: 'Marcela Barria',
                    bankDescription: 'TRANSF RECIBIDA MARCELA',
                    amount: 1110000,
                    signedAmount: 1110000,
                    direction: 'ingreso',
                    currency: 'ARS'
                }
            ],
            warnings: [],
            usedAutomaticOcr: true
        }));

        try {
            const uploaded = await uploadScreenshotReconciliation({
                accountId: String(autosportArs._id),
                images: [
                    { fileName: 'gastos-lote.png', mimeType: 'image/png', base64: TINY_PNG_BASE64 },
                    { fileName: 'cobro-cuota-12.png', mimeType: 'image/png', base64: TINY_PNG_BASE64 }
                ],
                user: 'owner'
            });

            assert.equal(uploaded.reconciliation.lines.length, 3);
            assert.ok(uploaded.reconciliation.lines[0].receiptImage?.url);
            assert.equal(uploaded.reconciliation.lines[0].receiptImage?.fileName, 'gastos-lote.png');
            assert.equal(uploaded.reconciliation.lines[2].receiptImage?.fileName, 'cobro-cuota-12.png');

            const confirmed = await confirmReconciliationDecisions({
                reconciliationId: String(uploaded.reconciliation._id),
                user: 'owner',
                decisions: [
                    { index: 0, action: 'create', category: 'Taller', userDetail: 'Service EcoSport' },
                    { index: 1, action: 'create', category: 'Taller', userDetail: 'Pastillas freno' },
                    { index: 2, action: 'match', matchedTransactionId: String(pendingIncome._id), userDetail: 'Cuota 12 acreditada' }
                ]
            });

            const tx0 = await Transaction.findById(confirmed.lines[0].createdTransactionId).lean();
            const tx1 = await Transaction.findById(confirmed.lines[1].createdTransactionId).lean();
            const txMatched = await Transaction.findById(pendingIncome._id).lean();

            assert.ok(tx0?.receiptImage?.url, 'expense 1 must keep receiptImage');
            assert.equal(tx0.receiptImage.fileName, 'gastos-lote.png');
            assert.equal(tx0.receiptStatus, 'cargado');

            assert.ok(tx1?.receiptImage?.url, 'expense 2 must keep receiptImage');
            assert.equal(tx1.receiptImage.fileName, 'gastos-lote.png');
            assert.equal(tx1.receiptStatus, 'cargado');

            assert.ok(txMatched?.receiptImage?.url, 'matched pending income must receive receiptImage');
            assert.equal(txMatched.receiptImage.fileName, 'cobro-cuota-12.png');
            assert.equal(txMatched.receiptStatus, 'cargado');

            // Saldo: 5.000.000 - 85.000 - 140.000 = 4.775.000 (el match NO duplica 1.110.000)
            const accAfter = await Account.findById(autosportArs._id).lean();
            assert.equal(accAfter.balance, 4775000);
        } finally {
            setBankScreenshotExtractor(null);
        }
    });

    await test('gasto de Carga Rapida / GPT permite adjuntar receiptImage desde Movimientos sin alterar Caja', async () => {
        const beforeAcc = await Account.findById(autosportArs._id).lean();
        const quickExpense = await Transaction.create({
            module: 'crm_v2',
            source: 'manual',
            type: 'Egreso',
            amount: 50000,
            currency: 'ARS',
            description: 'Lavadero',
            concept: 'Lavadero',
            category: 'Otros',
            paymentMethod: 'transferencia',
            date: new Date('2026-12-07T15:00:00Z'),
            accountId: autosportArs._id,
            accountAssignmentStatus: 'assigned',
            accountDebitApplied: true,
            status: 'activo',
            idempotencyKey: 'crm-expense:draft-receipt-test',
            linkedExpenseTreasuryEffect: { recorded: true, debitApplied: 0, reserveApplied: 0, source: 'test' },
            createdBy: 'owner'
        });

        const res = await call('PATCH', `/api/admin/transactions/${quickExpense._id}`, {
            receiptImage: {
                url: TINY_PNG_DATA_URL,
                fileName: 'comprobante-lavadero.png',
                mimeType: 'image/png'
            }
        }, ownerToken);

        assert.equal(res.status, 200, JSON.stringify(res.json));
        const saved = await Transaction.findById(quickExpense._id).lean();
        assert.ok(saved.receiptImage?.url);
        assert.equal(saved.receiptImage.fileName, 'comprobante-lavadero.png');
        assert.equal(saved.receiptStatus, 'cargado');

        const afterAcc = await Account.findById(autosportArs._id).lean();
        assert.equal(afterAcc.balance, beforeAcc.balance);
    });

    await test('egreso manual via POST /api/admin/transactions guarda receiptImage y receiptStatus cargado', async () => {
        const res = await call('POST', '/api/admin/transactions', {
            type: 'egreso',
            category: 'Gastos Generales',
            concept: 'Combustible prueba',
            amount: 35000,
            currency: 'ARS',
            paymentMethod: 'transferencia',
            accountId: String(autosportArs._id),
            receiptImage: {
                url: TINY_PNG_DATA_URL,
                fileName: 'ticket-ypf.png',
                mimeType: 'image/png'
            }
        }, ownerToken);

        assert.equal(res.status, 201, JSON.stringify(res.json));
        assert.ok(res.json.receiptImage?.url);
        assert.equal(res.json.receiptStatus, 'cargado');
    });

    console.log(`PASS: ${passed} receipt persistence scenarios across bank screenshots, quick expenses & manual expenses.`);
} finally {
    await env.stop();
}
