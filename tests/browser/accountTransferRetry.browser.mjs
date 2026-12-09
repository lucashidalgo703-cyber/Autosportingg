// Run after a local Next build from a checkout without .env files.
import assert from 'node:assert/strict';
import { withCashBrowser } from './isolatedCashBrowser.mjs';

await withCashBrowser(async ({ env, context, origin, port }) => {
    const { Account, Transaction } = env.models;
    const account = await Account.create({ name: 'Origen ficticio', type: 'Banco', currency: 'ARS', balance: 300000 });
    const usdAccount = await Account.create({ name: 'Destino USD prueba', type: 'Banco', currency: 'USD', balance: 0 });
    const pg = await context.newPage();
    const endpoint = '/api/admin/tesoreria/transfer';
    const transfers = [];
    await pg.route(origin + endpoint, async route => {
        const response = await route.fetch({ url: 'http://127.0.0.1:' + port + endpoint });
        transfers.push([response.status(), route.request().postDataJSON().idempotencyKey]);
        if (transfers.length === 1) return route.abort('connectionreset');
        return route.fulfill({ response });
    });
    const fill = async () => {
        await pg.getByRole('button', { name: /Transferencia Interna/i }).click();
        const modal = pg.getByRole('dialog');
        await modal.locator('select').nth(0).selectOption(account.id);
        await modal.locator('select').nth(1).selectOption(usdAccount.id);
        await modal.locator('input[type=number]').nth(0).fill('150000');
        await modal.locator('input[type=number]').nth(1).fill('1500');
        await modal.locator('input[type=number]').nth(2).fill('100');
        return modal.getByRole('button', { name: 'Transferir', exact: true });
    };
    await pg.goto(origin + '/admin/tesoreria');
    const firstButton = await fill();
    await Promise.all([pg.waitForEvent('requestfailed',r => r.url() === origin + endpoint), firstButton.click()]);
    await pg.reload();
    const secondButton = await fill();
    await Promise.all([pg.waitForResponse(r => r.url() === origin + endpoint), secondButton.click()]);
    assert.deepEqual(transfers.map(([status]) => status), [200, 200]);
    assert.ok(transfers[0][1]);
    assert.equal(transfers[0][1], transfers[1][1]);
    assert.equal((await Account.findById(account.id)).balance, 150000);
    assert.equal((await Account.findById(usdAccount.id)).balance, 100);
    assert.equal(await Transaction.countDocuments({ category: 'Transferencia Interna' }), 2);
    console.log('PASS Tesorería en navegador: respuesta perdida, recarga, reenvío y dos movimientos únicos.');

});
