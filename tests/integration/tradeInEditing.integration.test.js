import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';

const env = await bootIsolatedReplica();
const { models, call } = env;
const { seedMobileCrm } = await import('../fixtures/mobileCrmFixtures.js');
const { sessions, users } = await seedMobileCrm(models);
const { Car, Sale, BuyerPortalOriginal, Installment, AuditLog } = models;
const token = sessions[0].token;
const vehicle = (extra = {}) => ({ brand: 'Toyota', model: 'Corolla', year: 2020, estimatedValue: 200, currency: 'USD', ...extra });
const makeSale = async (extra = {}) => {
    const car = await Car.create({ brand: 'Ficticio', name: 'Unidad para permutas', year: 2023, km: 1,
        fuel: 'Nafta', condition: 'Usado', price: 2000, currency: 'U$S', purchasePrice: 1000, purchaseCurrency: 'USD', visibleEnWeb: false });
    return Sale.create({ vehicleId: car._id, salePrice: 2000, saleCurrency: 'USD', status: 'confirmada', ...extra });
};
const patch = (sale, body) => call('PATCH', `/api/admin/sales/${sale._id}/trade-ins`, body, token);
const ok = result => assert.equal(result.status, 200, JSON.stringify(result.json));
let passed = 0;
const test = async (name, run) => { await run(); passed++; console.log(`OK ${name}`); };

try {
    await test('agrega dos permutas consecutivas y edita una sin perder la otra', async () => {
        const sale = await makeSale({ depositAppliedAmount: 100, depositAppliedCurrency: 'USD' });
        const first = await patch(sale, { tradeIns: [vehicle()], tradeInTotalAmount: 99999, balanceAfterTradeIn: -99999 });
        ok(first);
        assert.equal(first.json.tradeIns.length, 1);
        assert.equal(first.json.tradeInTotalAmount, 200);
        assert.equal(first.json.balanceAfterTradeIn, 1700);
        const firstId = first.json.tradeIns[0]._id;
        const second = await patch(sale, { tradeIns: [first.json.tradeIns[0], vehicle({ brand: 'Ford', model: 'Ka', estimatedValue: 300 })], paymentBreakdown: 'Diferencia por transferencia' });
        ok(second);
        assert.equal(second.json.tradeIns.length, 2);
        assert.equal(second.json.tradeIns[0]._id, firstId);
        assert.equal(second.json.tradeInTotalAmount, 500);
        assert.equal(second.json.balanceAfterTradeIn, 1400);
        const secondId = second.json.tradeIns[1]._id;
        const edited = await patch(sale, { tradeIns: [{ _id: firstId, estimatedValue: 250 }, { _id: secondId }] });
        ok(edited);
        assert.equal(edited.json.tradeIns[0]._id, firstId);
        assert.equal(edited.json.tradeIns[0].brand, 'Toyota');
        assert.equal(edited.json.tradeIns[0].estimatedValue, 250);
        assert.equal(edited.json.tradeIns[1]._id, secondId);
        assert.equal(edited.json.tradeIns[1].estimatedValue, 300);
        assert.equal(edited.json.tradeInTotalAmount, 550);
        assert.equal(edited.json.balanceAfterTradeIn, 1350);
        assert.equal(edited.json.paymentBreakdown, 'Diferencia por transferencia');
    });

    await test('conserva identidad documental, metadatos y vínculo real de stock al agregar otra', async () => {
        const receivedAt = new Date('2026-10-01T12:00:00Z');
        const sale = await makeSale({ tradeIns: [vehicle({ color: 'Rojo', vin: 'VIN-FICTICIO', engineNumber: 'MOTOR-FICTICIO',
            ownerName: 'Titular ficticio', ownerDni: '99000123', receivedAt, receivedBy: 'Operador original',
            conditionNotes: 'Observación original', mechanicalNotes: 'Revisión original', documentationStatus: 'completo', transferStatus: 'en_tramite' })] });
        const stock = await call('POST', `/api/admin/sales/${sale._id}/trade-ins/0/create-stock-car`, {}, token);
        ok(stock);
        const before = await Sale.findById(sale._id).lean();
        const original = await BuyerPortalOriginal.create({ saleId: sale._id, tradeInId: before.tradeIns[0]._id,
            requirementKey: 'titulo', received: true, receivedAt, receivedBy: 'Gestor original' });
        const result = await patch(sale, { tradeIns: [{ _id: String(before.tradeIns[0]._id) }, vehicle({ brand: 'Ford' })] });
        ok(result);
        const after = await Sale.findById(sale._id).lean();
        assert.equal(after.tradeIns.length, 2);
        for (const key of ['_id', 'linkedStockCarId', 'enteredStockAt', 'receivedAt', 'receivedBy', 'color', 'vin', 'engineNumber', 'ownerName', 'ownerDni', 'conditionNotes', 'mechanicalNotes', 'documentationStatus', 'transferStatus']) {
            assert.equal(String(after.tradeIns[0][key]), String(before.tradeIns[0][key]), key);
        }
        assert.equal(String(after.tradeIns[0].linkedStockCarId), stock.json.car._id);
        assert.equal(String((await BuyerPortalOriginal.findById(original._id)).tradeInId), String(after.tradeIns[0]._id));
        assert.equal((await Car.findById(stock.json.car._id)).tradeInOrigin.value, 200);
    });

    await test('convierte todas las permutas y la seña a USD con cotización registrada', async () => {
        const sale = await makeSale({ salePrice: 1000, exchangeRate: 1000, depositAppliedAmount: 100000, depositAppliedCurrency: 'ARS' });
        const result = await patch(sale, { tradeIns: [vehicle({ currency: 'ARS', estimatedValue: 200000 }), vehicle({ estimatedValue: 100 })], tradeInTotalAmount: 1, balanceAfterTradeIn: 1 });
        ok(result);
        assert.equal(result.json.tradeInTotalAmount, 300);
        assert.equal(result.json.balanceAfterTradeIn, 600);
    });

    await test('convierte todas las permutas y la seña a ARS con cotización registrada', async () => {
        const sale = await makeSale({ salePrice: 100000, saleCurrency: 'ARS', exchangeRate: 1000, depositAppliedAmount: 20, depositAppliedCurrency: 'USD' });
        const result = await patch(sale, { tradeIns: [vehicle({ estimatedValue: 30 }), vehicle({ currency: 'ARS', estimatedValue: 10000 })] });
        ok(result);
        assert.equal(result.json.tradeInTotalAmount, 40000);
        assert.equal(result.json.balanceAfterTradeIn, 40000);
    });

    await test('rechaza monedas mezcladas sin cotización y conserva el documento previo', async () => {
        const sale = await makeSale({ tradeIns: [vehicle()], tradeInTotalAmount: 200, balanceAfterTradeIn: 1800 });
        const before = JSON.stringify((await Sale.findById(sale._id).lean()).tradeIns);
        const result = await patch(sale, { tradeIns: [sale.tradeIns[0].toObject(), vehicle({ currency: 'ARS' })] });
        assert.equal(result.status, 400);
        assert.match(result.json.error, /cotización.*ARS.*USD/i);
        const after = await Sale.findById(sale._id).lean();
        assert.equal(JSON.stringify(after.tradeIns), before);
        assert.equal(after.tradeInTotalAmount, 200);
        const depositSale = await makeSale({ depositAppliedAmount: 1000, depositAppliedCurrency: 'ARS' });
        const missingDepositRate = await patch(depositSale, { tradeIns: [vehicle()] });
        assert.equal(missingDepositRate.status, 400);
    });

    await test('valida lista, datos requeridos, importes finitos, moneda e identificadores', async () => {
        const sale = await makeSale();
        for (const body of [{}, { tradeIns: {} }, { tradeIns: [null] }, { tradeIns: [vehicle({ brand: '' })] },
            { tradeIns: [vehicle({ year: 'Infinity' })] }, { tradeIns: [vehicle({ estimatedValue: 'Infinity' })] },
            { tradeIns: [vehicle({ estimatedValue: -1 })] }, { tradeIns: [vehicle({ estimatedValue: '' })] },
            { tradeIns: [vehicle({ currency: 'EUR' })] }, { tradeIns: [vehicle({ mileage: 'NaN' })] },
            { tradeIns: [vehicle({ _id: 'otro' })] }]) {
            const result = await patch(sale, body);
            assert.equal(result.status, 400, JSON.stringify({ body, response: result.json }));
            assert.ok(result.json.error);
        }
        const first = await patch(sale, { tradeIns: [vehicle({ estimatedValue: 0 })] });
        ok(first);
        const duplicate = await patch(sale, { tradeIns: [first.json.tradeIns[0], first.json.tradeIns[0]] });
        assert.equal(duplicate.status, 400);
        assert.equal((await Sale.findById(sale._id)).tradeIns.length, 1);
    });

    await test('recalcula dos permutas al cambiar precio, seña, cotización y moneda comercial', async () => {
        const sale = await makeSale({ salePrice: 1000, exchangeRate: 1000, depositAppliedAmount: 100000, depositAppliedCurrency: 'ARS' });
        ok(await patch(sale, { tradeIns: [vehicle({ estimatedValue: 100 }), vehicle({ currency: 'ARS', estimatedValue: 200000 })] }));
        const changed = await call('PATCH', `/api/admin/sales/${sale._id}`, {
            salePrice: 1500, exchangeRate: 2000, depositAppliedAmount: 200000, depositAppliedCurrency: 'ARS'
        }, token);
        ok(changed);
        assert.equal(changed.json.tradeIns.length, 2);
        assert.equal(changed.json.tradeInTotalAmount, 200);
        assert.equal(changed.json.balanceAfterTradeIn, 1200);
        const changedCurrency = await call('PATCH', `/api/admin/sales/${sale._id}`, {
            saleCurrency: 'ARS', salePrice: 3000000, depositAppliedAmount: 50, depositAppliedCurrency: 'USD'
        }, token);
        ok(changedCurrency);
        assert.equal(changedCurrency.json.tradeInTotalAmount, 400000);
        assert.equal(changedCurrency.json.balanceAfterTradeIn, 2500000);
        const saved = await Sale.findById(sale._id).lean();
        assert.equal(saved.tradeInTotalAmount, 400000);
        assert.equal(saved.balanceAfterTradeIn, 2500000);
    });

    await test('aplica precio final financiado y rechaza quitar cotización antes de auditorías o sincronizar cuotas', async () => {
        const sale = await makeSale({ salePrice: 1000, exchangeRate: 1000, depositAppliedAmount: 100000, depositAppliedCurrency: 'ARS' });
        ok(await patch(sale, { tradeIns: [vehicle({ estimatedValue: 100 }), vehicle({ currency: 'ARS', estimatedValue: 200000 })] }));
        const terms = { hasFinancing: true, cashPrice: 1500, downPayment: 400, installmentsCount: 3, interestRate: 10, calculationMode: 'by_rate' };
        const financed = await call('PATCH', `/api/admin/sales/${sale._id}`, { financingDetails: terms, syncInstallmentPlan: true }, token);
        ok(financed);
        assert.equal(financed.json.salePrice, 1610);
        assert.equal(financed.json.tradeInTotalAmount, 300);
        assert.equal(financed.json.balanceAfterTradeIn, 1210);
        const before = await Sale.findById(sale._id).lean();
        const installmentsBefore = await Installment.find({ saleId: sale._id }).sort({ _id: 1 }).lean();
        const auditCount = await AuditLog.countDocuments();
        const rejected = await call('PATCH', `/api/admin/sales/${sale._id}`, {
            exchangeRate: '', assignedTo: String(users[1]._id),
            financingDetails: { ...terms, cashPrice: 2000 }, syncInstallmentPlan: true
        }, token);
        assert.equal(rejected.status, 400);
        assert.match(rejected.json.message, /cotización.*ARS.*USD/i);
        const after = await Sale.findById(sale._id).lean();
        assert.equal(after.exchangeRate, before.exchangeRate);
        assert.equal(after.salePrice, before.salePrice);
        assert.equal(after.assignedTo, before.assignedTo);
        assert.equal(after.tradeInTotalAmount, before.tradeInTotalAmount);
        assert.equal(after.balanceAfterTradeIn, before.balanceAfterTradeIn);
        assert.deepEqual(after.saleAuditLog, before.saleAuditLog);
        assert.deepEqual(await Installment.find({ saleId: sale._id }).sort({ _id: 1 }).lean(), installmentsBefore);
        assert.equal(await AuditLog.countDocuments(), auditCount);
    });

    await test('guardar notas o gastos no recalcula condiciones monetarias anteriores sin cambios', async () => {
        const sale = await makeSale({ tradeIns: [vehicle({ currency: 'ARS' })], tradeInTotalAmount: 123, balanceAfterTradeIn: 456 });
        const result = await call('PATCH', `/api/admin/sales/${sale._id}`, { notes: 'Nota nueva', saleExpenses: [] }, token);
        ok(result);
        assert.equal(result.json.notes, 'Nota nueva');
        assert.equal(result.json.tradeInTotalAmount, 123);
        assert.equal(result.json.balanceAfterTradeIn, 456);
    });

    await test('rechaza edición de una venta anulada sin cambiar sus permutas', async () => {
        const sale = await makeSale({ status: 'cancelada', tradeIns: [vehicle()] });
        const result = await patch(sale, { tradeIns: [vehicle({ brand: 'Ford' })] });
        assert.equal(result.status, 400);
        assert.match(result.json.error, /anulada/i);
        assert.equal((await Sale.findById(sale._id)).tradeIns[0].brand, 'Toyota');
    });
    console.log(`${passed} pruebas de edición de permutas OK`);
} finally {
    await env.stop();
}
