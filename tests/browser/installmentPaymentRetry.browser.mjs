// Run after a local Next build from a checkout without .env files.
import assert from 'node:assert/strict';
import { withCashBrowser } from './isolatedCashBrowser.mjs';

await withCashBrowser(async ({ env, fixture, context, origin, port }) => {
    const { Account, CrmSettings, Sale, Installment, Transaction } = env.models;
    const { users, cars, client } = fixture;
    await CrmSettings.create({});
    const account = await Account.create({ name: 'AUTOSPORT SRL', type: 'Banco', currency: 'ARS', balance: 0 });
    const sale = await Sale.create({
        vehicleId: cars[0]._id, clientId: client._id, salePrice: 500, saleCurrency: 'ARS',
        status: 'confirmada', paymentMethod: 'financiado', installmentsCount: 1
    });
    const bill = await Installment.create({
        source: 'venta', saleId: sale._id, clientId: client._id, vehicleId: cars[0]._id,
        installmentNumber: 1, dueDate: new Date(), amount: 500, currency: 'ARS', concept: 'Cuota ficticia'
    });

    const payPath = '/api/admin/installments/' + bill.id + '/pay';
    const page = await context.newPage();
    const form = page.locator('#pay-installment-form');
    const amount = form.locator('input[inputmode=decimal]');
    const submit = page.getByRole('button', { name: 'Registrar Cobro', exact: true });
    const open = async () => {
        await page.getByRole('button', { name: 'Cobrar', exact: true }).click();
        await form.waitFor();
        await page.waitForFunction(id => document.querySelector('#pay-installment-form select')?.value === id, account.id);
    };
    let releaseReplay;
    const bothTabsDispatched = new Promise(resolve => { releaseReplay = resolve; });
    const responses = [];
    await page.route(origin + payPath, async route => {
        const response = await route.fetch({ url: `http://127.0.0.1:${port}${payPath}`, maxRetries: 0, maxRedirects: 0 });
        const json = await response.json();
        responses.push({ input: route.request().postDataJSON(), status: response.status(),
            duplicate: json.duplicate, transaction: json.transaction?._id });
        // MongoDB already committed. Drop only the confirmation reaching the browser.
        if (responses.length <= 2) await route.abort('connectionreset');
        else {
            if (responses.length === 3) await bothTabsDispatched;
            await route.fulfill({ response });
        }
    });

    async function checkBooks(count) {
        const [cash, current, entries] = await Promise.all([
            Account.findById(account.id).lean(), Installment.findById(bill.id).lean(),
            Transaction.find({ accountId: account._id, type: 'Ingreso', status: 'activo' }).lean()
        ]);
        assert.equal(entries.length, count);
        for (const entry of entries) {
            assert.equal(String(entry.installmentId), bill.id);
            assert.equal(entry.currency, 'ARS');
            assert.equal(entry.amount, 100);
        }
        assert.equal(cash.balance, 100 * count);
        assert.equal(current.paidAmount, 100 * count);
        assert.equal(current.amount - current.paidAmount, 500 - 100 * count);
        assert.equal(current.installmentAuditLog.filter(log => log.action === 'COBRO_REGISTRADO').length, count);
    }
    async function loseConfirmation() {
        await Promise.all([
            page.waitForEvent('requestfailed', request => request.url() === origin + payPath),
            submit.click()
        ]);
        await form.getByRole('alert').waitFor();
        assert.equal(responses.at(-1).status, 200);
        await checkBooks(1);
    }

    await checkBooks(0);
    await page.goto(origin + '/admin/cuotas');
    await open();
    assert.equal(await amount.inputValue(), '500');
    const secondTab = await context.newPage();
    await secondTab.goto(origin + '/admin/cuotas');
    await secondTab.getByRole('button', { name: 'Cobrar', exact: true }).click();
    const otherForm = secondTab.locator('#pay-installment-form');
    await otherForm.locator('input[inputmode=decimal]').fill('100');
    const otherSubmit = secondTab.getByRole('button', { name: 'Registrar Cobro', exact: true });
    const staleTab = await context.newPage();
    await staleTab.goto(origin + '/admin/cuotas');
    await staleTab.getByRole('button', { name: 'Cobrar', exact: true }).click();
    await staleTab.locator('input[inputmode=decimal]').fill('100');
    await amount.fill('100');
    await loseConfirmation();
    assert.ok(responses[0].transaction);
    assert.equal(responses[0].duplicate, false);
    await loseConfirmation();
    assert.equal(responses[1].duplicate, true);
    assert.equal(responses[1].transaction, responses[0].transaction);
    assert.deepEqual(responses[1].input, responses[0].input);
    console.log('PASS reintento con formulario abierto: un ingreso ARS 100, saldo ARS 400.');

    await page.reload();
    await open();
    await form.getByText('ARS 400', { exact: true }).waitFor();
    assert.equal(await amount.inputValue(), '100');
    assert.equal(await amount.isDisabled(), true);
    // Both tabs now send the original attempt, including the tab opened before the first POST.
    await secondTab.route(origin + payPath, async route => { releaseReplay(); await route.continue(); });
    const secondResponse = secondTab.waitForResponse(r => r.url() === origin + payPath && r.request().method() === 'POST');
    await Promise.all([submit.click(), otherSubmit.click()]);
    const otherResult = await (await secondResponse).json();
    assert.equal(otherResult.duplicate, true);
    assert.equal(otherResult.transaction._id, responses[0].transaction);
    await otherForm.waitFor({ state: 'detached' });
    await form.waitFor({ state: 'detached' });
    const staleResponse = staleTab.waitForResponse(r => r.url() === origin + payPath && r.request().method() === 'POST');
    await staleTab.getByRole('button', { name: 'Registrar Cobro', exact: true }).click();
    assert.equal((await staleResponse).status(), 409);
    await checkBooks(1);
    console.log('PASS dos pestañas: reintento compartido y formulario desactualizado sin otro asiento.');
    assert.equal(responses.length, 3);
    assert.equal(responses[2].duplicate, true);
    assert.equal(responses[2].transaction, responses[0].transaction);
    assert.deepEqual(responses[2].input, responses[0].input);
    await checkBooks(1);
    await page.reload();
    await open();
    await form.getByText('ARS 400', { exact: true }).waitFor();
    assert.equal(await amount.inputValue(), '400');
    console.log('PASS reintento después de recargar: un ingreso ARS 100, saldo visible ARS 400, un cobro en el historial.');

    await amount.fill('100');
    await submit.click();
    await form.waitFor({ state: 'detached' });
    assert.equal(responses.length, 4);
    assert.equal(responses[3].duplicate, false);
    assert.notEqual(responses[3].transaction, responses[0].transaction);
    assert.notEqual(responses[3].input.idempotencyKey, responses[0].input.idempotencyKey);
    await checkBooks(2);
    console.log('PASS un segundo pago intencional de igual importe genera su propio movimiento.');
});
