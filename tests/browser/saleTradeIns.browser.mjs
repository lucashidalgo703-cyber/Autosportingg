// Exercise the real sale page against disposable loopback Next/Express/MongoDB.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { bootIsolatedReplica } from '../integration/isolatedReplicaHarness.js';

const host = '127.0.0.1';
const port = Number(process.env.SALE_TRADE_INS_QA_PORT || 3211);
const base = `http://${host}:${port}`;
const output = path.resolve(process.env.SALE_TRADE_INS_QA_OUTPUT || '../sale-trade-ins-browser-qa');
const onlyMixed = process.env.SALE_TRADE_INS_QA_ONLY_MIXED === 'true';
fs.mkdirSync(output, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
console.log('Starting disposable sale trade-in browser environment...');
const env = await bootIsolatedReplica({ listen: false });
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, options) => {
    assert.match(String(input?.url || input), /^http:\/\/(?:127\.0\.0\.1|localhost):/, 'Only disposable loopback services may be contacted');
    return originalFetch(input, options);
};
let nextApp, server, browser, failure, passed = 0;
const contexts = [], browserErrors = [];
const test = async (name, callback) => { await callback(); console.log(`ok ${++passed} - ${name}`); };
const money = value => `ARS ${value.toLocaleString('es-AR')}`;
const isResponse = (method, route) => response => new URL(response.url()).pathname === route && response.request().method() === method;

try {
    const { seedMobileCrm } = await import('../fixtures/mobileCrmFixtures.js');
    const fixture = await seedMobileCrm(env.models);
    console.log('Synthetic identities and fixtures created. Preparing Next...');
    const token = fixture.sessions[0].token;
    process.env.NODE_ENV = 'development';
    process.env.NEXT_PUBLIC_API_URL = base;
    process.env.NEXT_PUBLIC_BASE_URL = base;
    delete process.env.TURBOPACK;
    delete process.env.IS_TURBOPACK_TEST;
    const next = (await import('next')).default;
    nextApp = next({ dev: true, webpack: true, hostname: host, port, conf: { distDir: '.next-sale-trade-ins-qa' } });
    await nextApp.prepare();
    console.log('Next prepared. Launching isolated browser...');
    const nextHandler = nextApp.getRequestHandler();
    server = http.createServer((request, response) => {
        const pathname = new URL(request.url, base).pathname;
        if (pathname.startsWith('/api/') && !/^\/api\/admin\/(telefonos|pedidos|infracciones)(\/|$)/.test(pathname)) return env.app(request, response);
        void nextHandler(request, response).catch(() => { if (!response.headersSent) response.writeHead(500); response.end('Error en vista de prueba aislada.'); });
    });
    await new Promise(resolve => server.listen(port, host, resolve));
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });

    async function capture(page, name) {
        await page.evaluate(() => document.fonts.ready);
        await page.addStyleTag({ content: 'nextjs-portal{display:none!important;}' });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), true, 'No document horizontal overflow');
        await page.screenshot({ path: path.join(output, name), fullPage: false });
    }

    for (const width of onlyMixed ? [] : [1440, 390]) {
        const sale = await env.models.Sale.create({ vehicleId: fixture.cars[5]._id, clientId: fixture.client._id,
            salePrice: 30_000_000, saleCurrency: 'ARS', paymentMethod: 'mixto', status: 'confirmada',
            depositAppliedAmount: 2_000_000, depositAppliedCurrency: 'ARS', balanceAfterTradeIn: 28_000_000,
            salesperson: fixture.users[0].name, assignedTo: fixture.users[0]._id });
        const endpoint = `/api/admin/sales/${sale._id}`;
        const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 1000 }, reducedMotion: 'reduce' });
        contexts.push(context);
        await context.route('**/*', route => new URL(route.request().url()).hostname === host ? route.continue() : route.abort());
        await context.addInitScript(({ sessionToken, id }) => {
            localStorage.setItem('token', sessionToken);
            localStorage.setItem('autosporting_tour_seen_' + id, 'true');
        }, { sessionToken: token, id: String(fixture.users[0]._id) });
        const page = await context.newPage();
        page.setDefaultTimeout(45000);
        page.on('pageerror', error => browserErrors.push(error.message));
        async function goto() {
            const loaded = page.waitForResponse(isResponse('GET', endpoint), { timeout: 180000 });
            await page.goto(base + `/admin/ventas/${sale._id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
            assert.equal((await loaded).status(), 200);
            await page.getByRole('heading', { name: 'Condiciones Comerciales', exact: true }).waitFor();
        }
        const commercial = page.getByRole('region', { name: 'Condiciones comerciales', exact: true });
        const read = async () => {
            const response = await page.request.get(base + endpoint, { headers: { Authorization: 'Bearer ' + token } });
            assert.equal(response.status(), 200);
            return response.json();
        };
        async function fillTradeIn(brand, model, year, value) {
            await commercial.getByLabel('Marca', { exact: true }).fill(brand);
            await commercial.getByLabel('Modelo', { exact: true }).fill(model);
            await commercial.getByLabel('Año', { exact: true }).fill(String(year));
            await commercial.getByLabel('Valor tomado', { exact: true }).fill(String(value));
            await commercial.getByLabel('Moneda', { exact: true }).selectOption('ARS');
        }
        async function save() {
            const saved = page.waitForResponse(isResponse('PATCH', endpoint + '/trade-ins'));
            await commercial.getByRole('button', { name: 'Guardar vehículo', exact: true }).click();
            const response = await saved;
            assert.equal(response.status(), 200, JSON.stringify(await response.json()));
            await commercial.getByRole('button', { name: 'Agregar otro vehículo', exact: true }).waitFor();
        }
        await goto();
        console.log(`Sale page ready at ${width}px.`);

        let firstId, secondId;
        await test(`${width}px: add two vehicles inside commercial conditions and sum their values`, async () => {
            await commercial.getByRole('button', { name: 'Agregar vehículo', exact: true }).click();
            await fillTradeIn('Renault', 'Clio QA', 2015, 5_000_000);
            await capture(page, `${width}-primera-permuta-formulario.png`);
            await save();
            let current = await read();
            assert.equal(current.tradeIns.length, 1);
            firstId = current.tradeIns[0]._id;
            assert.equal(current.tradeInTotalAmount, 5_000_000);
            await commercial.getByRole('button', { name: 'Agregar otro vehículo', exact: true }).click();
            await fillTradeIn('Ford', 'Ka QA', 2018, 7_000_000);
            await save();
            current = await read();
            assert.equal(current.tradeIns.length, 2);
            secondId = current.tradeIns[1]._id;
            assert.equal(current.tradeIns[0]._id, firstId);
            assert.equal(current.tradeInTotalAmount, 12_000_000);
            assert.equal(current.balanceAfterTradeIn, 16_000_000);
            await commercial.getByRole('heading', { name: 'Renault Clio QA', exact: true }).waitFor();
            await commercial.getByRole('heading', { name: 'Ford Ka QA', exact: true }).waitFor();
            await commercial.getByText(money(12_000_000), { exact: true }).first().waitFor();
        });

        await test(`${width}px: reload preserves both trade-ins, and cancelling a third saves nothing`, async () => {
            await goto();
            await commercial.getByRole('heading', { name: 'Renault Clio QA', exact: true }).waitFor();
            await commercial.getByRole('heading', { name: 'Ford Ka QA', exact: true }).waitFor();
            await commercial.getByRole('button', { name: 'Agregar otro vehículo', exact: true }).click();
            await fillTradeIn('Toyota', 'Corolla sin guardar', 2020, 4_000_000);
            await commercial.getByRole('button', { name: 'Cancelar', exact: true }).click();
            const current = await read();
            assert.equal(current.tradeIns.length, 2);
            assert.equal(current.tradeInTotalAmount, 12_000_000);
            await capture(page, `${width}-dos-permutas-guardadas.png`);
        });

        await test(`${width}px: editing one vehicle keeps the other and recalculates total and difference`, async () => {
            await commercial.getByRole('button', { name: 'Editar permuta 1', exact: true }).click();
            await commercial.getByLabel('Valor tomado', { exact: true }).fill('6000000');
            await save();
            const current = await read();
            assert.equal(current.tradeIns.length, 2);
            assert.equal(current.tradeIns[0]._id, firstId);
            assert.equal(current.tradeIns[0].estimatedValue, 6_000_000);
            assert.equal(current.tradeIns[1]._id, secondId);
            assert.equal(current.tradeIns[1].estimatedValue, 7_000_000);
            assert.equal(current.tradeIns[1].brand, 'Ford');
            assert.equal(current.tradeInTotalAmount, 13_000_000);
            assert.equal(current.balanceAfterTradeIn, 15_000_000);
            await commercial.getByText(money(13_000_000), { exact: true }).first().waitFor();
            await capture(page, `${width}-permutas-editadas.png`);
            const persisted = await env.models.Sale.findById(sale._id).lean();
            assert.equal(persisted.tradeIns.length, 2);
            assert.equal(persisted.tradeInTotalAmount, 13_000_000);
            assert.equal(persisted.balanceAfterTradeIn, 15_000_000);
        });
    }
    const rateLabel = 'Dólar de toma (ARS por 1 USD)';
    async function mixedSaleSurface({ width, currency, price, vehicleIndex }) {
        const seller = fixture.users[1];
        const sale = await env.models.Sale.create({ vehicleId: fixture.cars[vehicleIndex]._id, clientId: fixture.client._id,
            salePrice: price, saleCurrency: currency, paymentMethod: 'mixto', status: 'confirmada',
            depositAppliedAmount: 12_000, depositAppliedCurrency: 'USD', salesperson: seller.name,
            assignedTo: seller._id });
        const endpoint = `/api/admin/sales/${sale._id}`;
        const sellerToken = fixture.sessions[1].token;
        const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 1000 }, reducedMotion: 'reduce' });
        contexts.push(context);
        await context.route('**/*', route => new URL(route.request().url()).hostname === host ? route.continue() : route.abort());
        await context.addInitScript(({ sessionToken, id }) => {
            localStorage.setItem('token', sessionToken);
            localStorage.setItem('autosporting_tour_seen_' + id, 'true');
        }, { sessionToken: sellerToken, id: String(seller._id) });
        const page = await context.newPage();
        page.setDefaultTimeout(45000);
        page.on('pageerror', error => browserErrors.push(error.message));
        const commercial = page.getByRole('region', { name: 'Condiciones comerciales', exact: true });
        const tradeIns = commercial.getByRole('region', { name: 'Vehículos en permuta', exact: true });
        async function goto() {
            const loaded = page.waitForResponse(isResponse('GET', endpoint), { timeout: 180000 });
            await page.goto(base + `/admin/mis-ventas/${sale._id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
            const response = await loaded;
            assert.equal(response.status(), 200);
            assert.equal((await response.json()).canViewCostAndProfit, false);
            await commercial.getByRole('heading', { name: 'Condiciones Comerciales', exact: true }).waitFor();
            assert.equal(await commercial.getByText('Ganancia de la Operación', { exact: true }).count(), 0);
        }
        async function read() {
            const response = await page.request.get(base + endpoint, { headers: { Authorization: 'Bearer ' + sellerToken } });
            assert.equal(response.status(), 200);
            return response.json();
        }
        async function addTradeIn() {
            await tradeIns.getByRole('button', { name: 'Agregar vehículo', exact: true }).click();
            await tradeIns.getByLabel('Marca', { exact: true }).fill('Toyota');
            await tradeIns.getByLabel('Modelo', { exact: true }).fill('Etios permuta ARS');
            await tradeIns.getByLabel('Año', { exact: true }).fill('2020');
            await tradeIns.getByLabel('Valor tomado', { exact: true }).fill('16000000');
            await tradeIns.getByLabel('Moneda', { exact: true }).selectOption('ARS');
            await tradeIns.getByLabel(rateLabel, { exact: true }).fill('1300');
        }
        async function saveTradeIn() {
            const saved = page.waitForResponse(isResponse('PATCH', endpoint + '/trade-ins'));
            await tradeIns.getByRole('button', { name: 'Guardar vehículo', exact: true }).click();
            const response = await saved;
            assert.equal(response.status(), 200, JSON.stringify(await response.json()));
            assert.equal(Number(response.request().postDataJSON().exchangeRate), 1300);
            await tradeIns.getByRole('button', { name: 'Agregar otro vehículo', exact: true }).waitFor();
        }
        await goto();
        return { page, commercial, tradeIns, sale, endpoint, goto, read, addTradeIn, saveTradeIn };
    }

    await test('seller: USD sale combines USD 12,000 down payment and ARS trade-in with inline exchange rate', async () => {
        const current = await mixedSaleSurface({ width: 1440, currency: 'USD', price: 30_000, vehicleIndex: 0 });
        await current.addTradeIn();
        await current.tradeIns.getByText(/12\.307,69/).first().waitFor();
        await current.tradeIns.getByText(/5\.692,31/).first().waitFor();
        await current.tradeIns.getByLabel(rateLabel, { exact: true }).scrollIntoViewIfNeeded();
        await capture(current.page, '1440-vendedor-venta-usd-permuta-ars-cotizacion.png');
        await current.saveTradeIn();
        let updated = await current.read();
        assert.equal(updated.exchangeRate, 1300);
        assert.equal(updated.depositAppliedAmount, 12_000);
        assert.equal(updated.depositAppliedCurrency, 'USD');
        assert.equal(updated.tradeIns[0].estimatedValue, 16_000_000);
        assert.equal(updated.tradeIns[0].currency, 'ARS');
        assert.equal(updated.tradeInTotalAmount, 12_307.69);
        assert.equal(updated.balanceAfterTradeIn, 5_692.31);
        await current.goto();
        updated = await current.read();
        assert.equal(updated.exchangeRate, 1300);
        assert.equal(updated.tradeInTotalAmount, 12_307.69);
        assert.equal(updated.balanceAfterTradeIn, 5_692.31);
        await current.commercial.getByRole('region', { name: 'Dólar de toma y conversión', exact: true }).scrollIntoViewIfNeeded();
        await capture(current.page, '1440-vendedor-cotizacion-comercial-guardada.png');
    });

    await test('mobile seller: USD down payment converts in ARS sale and commercial exchange rate stays editable without finances', async () => {
        const current = await mixedSaleSurface({ width: 390, currency: 'ARS', price: 40_000_000, vehicleIndex: 1 });
        await current.addTradeIn();
        await current.tradeIns.getByText(/15\.600\.000/).first().waitFor();
        await current.tradeIns.getByText(/8\.400\.000/).first().waitFor();
        await current.tradeIns.getByLabel(rateLabel, { exact: true }).scrollIntoViewIfNeeded();
        await capture(current.page, '390-vendedor-entrega-usd-equivalente-ars.png');
        await current.saveTradeIn();
        let updated = await current.read();
        assert.equal(updated.exchangeRate, 1300);
        assert.equal(updated.tradeInTotalAmount, 16_000_000);
        assert.equal(updated.balanceAfterTradeIn, 8_400_000);
        await current.commercial.getByRole('button', { name: 'Editar', exact: true }).click();
        const rate = current.commercial.getByLabel(rateLabel, { exact: true });
        assert.equal(await rate.inputValue(), '1300');
        await rate.fill('1400');
        await current.commercial.getByText(/16\.800\.000/).first().waitFor();
        const saved = current.page.waitForResponse(isResponse('PATCH', current.endpoint));
        await current.commercial.getByRole('button', { name: 'Guardar', exact: true }).click();
        assert.equal((await saved).status(), 200);
        await current.commercial.getByRole('button', { name: 'Editar', exact: true }).waitFor();
        updated = await current.read();
        assert.equal(updated.exchangeRate, 1400);
        assert.equal(updated.depositAppliedAmount, 12_000);
        assert.equal(updated.depositAppliedCurrency, 'USD');
        assert.equal(updated.tradeInTotalAmount, 16_000_000);
        assert.equal(updated.balanceAfterTradeIn, 7_200_000);
        assert.equal(updated.canViewCostAndProfit, false);
        await current.goto();
        await current.commercial.getByRole('region', { name: 'Dólar de toma y conversión', exact: true }).scrollIntoViewIfNeeded();
        await capture(current.page, '390-vendedor-cotizacion-comercial-guardada.png');
    });

    assert.deepEqual(browserErrors, [], 'No uncaught browser errors');
    fs.writeFileSync(path.join(output, 'resultados.json'), JSON.stringify({ passed, scope: onlyMixed ? 'mixed-currency' : 'full', desktop1440: true, mobile390: true,
        ...(!onlyMixed && { sequentialTradeIns: true, reloadPersistence: true, cancelDraft: true, editPreservesOther: true }),
        serverTotalsAndDifference: true, mixedUsdDepositAndArsTradeIn: true, inlineExchangeRatePersistence: true,
        sellerCanEditCommercialRateWithoutFinances: true, loopbackOnly: true, checkedAt: new Date().toISOString() }, null, 2));
    console.log(`PASS: ${passed} isolated sale trade-in browser groups.`);
} catch (error) {
    failure = error;
    for (const [index, context] of contexts.entries()) for (const page of context.pages()) await page.screenshot({ path: path.join(output, `fallo-${index}.png`) }).catch(() => {});
    console.error(error);
} finally {
    await browser?.close().catch(() => {});
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    if (nextApp) await Promise.race([nextApp.close().catch(() => {}), new Promise(resolve => setTimeout(resolve, 5000))]);
    globalThis.fetch = originalFetch;
    await env.stop();
}
process.exit(failure ? 1 : 0);
