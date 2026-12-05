// Focused regression for vehicle detail/edit with pending monetary data.
// Synthetic owner/admin sessions, MongoDB in memory and loopback requests only.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { bootIsolatedReplica } from '../integration/isolatedReplicaHarness.js';

const host = '127.0.0.1';
const output = path.resolve(process.env.VEHICLE_PENDING_QA_OUTPUT || '../../outputs/raptor-regression');
fs.mkdirSync(output, { recursive: true });
const originalFetch = globalThis.fetch;
let env, nextApp, server, browser, nextHandler, failure;
const errors = [], apiResponses = [], writes = [], results = [], contexts = [];
const allowedWrites = new Set();
let stage = 'boot';
const step = message => { stage = message; console.log(new Date().toISOString() + ' STEP ' + message); };
const watchdog = setTimeout(() => { console.error('Focused browser timeout at ' + stage); process.exit(1); }, 240000);
try {
    console.log('Starting disposable MongoDB replica; no production credentials or data.');
    env = await bootIsolatedReplica({ listen: false,
        initializeModels: ['AdminUser', 'Car', 'LoginSession', 'Transaction', 'Account', 'AuditLog', 'Sale'] });
    const { AdminUser, Car, Transaction, Account } = env.models;
    const { createLoginSession } = await import('../../src/services/authSessionService.js');
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = salt + ':' + crypto.scryptSync(crypto.randomBytes(24), salt, 64).toString('hex');
    const users = await AdminUser.create([
        { name: 'Propietario ficha QA', email: 'owner.vehicle.pending@example.test', role: 'owner', active: true, passwordHash },
        { name: 'Administrador ficha QA', email: 'admin.vehicle.pending@example.test', role: 'admin', active: true, passwordHash }
    ]);
    const sessions = await Promise.all(users.map(user => createLoginSession(user)));
    const baseCar = { brand: 'Ford', year: 2021, km: 80000, fuel: 'Nafta', condition: 'Usado', currency: 'USD',
        status: 'Disponible', sold: false, visibleEnWeb: false, images: [], createdAt: new Date('2026-11-30T15:00:00Z') };
    const [mandate, own] = await Car.create([
        { ...baseCar, name: 'F-150 Raptor QA', plateOrVin: 'AE250OR', status: 'Vendido', sold: true,
            agencyOwned: false, ownerName: 'Titular ficticio QA', price: 0 },
        { ...baseCar, name: 'F-150 Compra propia QA', plateOrVin: 'QAPEND2', agencyOwned: true,
            purchasePrice: 50000, purchaseCurrency: 'USD', price: 0 }
    ]);
    const missingId = new env.mongoose.Types.ObjectId();
    const { currency: _currency, ...withoutCurrency } = baseCar;
    await Car.collection.insertOne({ ...withoutCurrency, _id: missingId, name: 'F-150 Monedas pendientes QA', plateOrVin: 'QAPEND3',
        agencyOwned: true, purchasePrice: 50000 });
    const cases = [
        { id: String(mandate._id), name: mandate.name, kind: 'sold-mandate', width: 1440, user: users[0], session: sessions[0], price: 79000,
            expectedStatus: 'Vendido', expectedAgencyOwned: false },
        { id: String(own._id), name: own.name, kind: 'own-valid-acquisition', width: 1440, user: users[1], session: sessions[1], price: 70000,
            expectedStatus: 'Disponible', expectedAgencyOwned: true },
        { id: String(missingId), name: 'F-150 Monedas pendientes QA', kind: 'missing-price-and-currencies', width: 390,
            user: users[0], session: sessions[0], price: 65000, pendingCurrencies: true, expectedStatus: 'Disponible', expectedAgencyOwned: true }
    ];
    for (const item of cases) allowedWrites.add('/api/admin/cars/' + item.id);
    const financialCounts = await Promise.all([Transaction.countDocuments(), Account.countDocuments()]);
    console.log('Synthetic fixtures ready: sold mandate, own acquisition and absent price/currencies.');

    server = http.createServer((request, response) => {
        const route = new URL(request.url, 'http://' + host).pathname;
        if (route.startsWith('/api/')) return env.app(request, response);
        if (!nextHandler) { response.writeHead(503); response.end('Local test compiler starting'); return; }
        void nextHandler(request, response).catch(error => { if (!response.headersSent) response.writeHead(500); response.end('Local test error'); console.error(error.message); });
    });
    server.listen(0, host); await once(server, 'listening');
    const port = server.address().port, base = `http://${host}:${port}`;
    globalThis.fetch = async (input, options) => {
        assert.match(String(input?.url || input), /^http:\/\/(?:127\.0\.0\.1|localhost):/, 'Browser regression cannot fetch an external service');
        return originalFetch(input, options);
    };
    Object.assign(process.env, { NODE_ENV: 'development', NEXT_PUBLIC_API_URL: base });
    delete process.env.TURBOPACK;
    const next = (await import('next')).default;
    nextApp = next({ dev: true, webpack: true, hostname: host, port, conf: { distDir: '.next-vehicle-pending-price-qa' } });
    await nextApp.prepare(); nextHandler = nextApp.getRequestHandler();
    console.log('Warming loopback vehicle page at ' + base + '; isolated Next dist directory.');
    const warm = await fetch(base + '/admin/stock/' + cases[0].id, { signal: AbortSignal.timeout(180000) });
    assert.equal(warm.status, 200);
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    for (const item of cases) {
        const context = await browser.newContext({ viewport: { width: item.width, height: item.width < 768 ? 844 : 1020 } });
        contexts.push(context);
        await context.route('**/*', route => new URL(route.request().url()).hostname === host ? route.continue() : route.abort());
        await context.addInitScript(({ token, id }) => {
            localStorage.setItem('token', token); localStorage.setItem('autosporting_tour_seen_' + id, 'true');
        }, { token: item.session.token, id: String(item.user._id) });
        const page = await context.newPage(); page.setDefaultTimeout(15000);
        page.on('pageerror', error => errors.push({ case: item.kind, message: error.message }));
        page.on('request', request => {
            const route = new URL(request.url()).pathname;
            if (route.startsWith('/api/') && request.method() !== 'GET') {
                writes.push({ case: item.kind, method: request.method(), path: route });
                console.log('WRITE ' + request.method() + ' ' + route);
            }
        });
        page.on('response', response => {
            const route = new URL(response.url()).pathname;
            if (route === '/api/admin/cars/' + item.id) apiResponses.push({ case: item.kind, method: response.request().method(), status: response.status() });
        });
        const firstGet = page.waitForResponse(response => new URL(response.url()).pathname === '/api/admin/cars/' + item.id && response.request().method() === 'GET');
        await page.goto(base + '/admin/stock/' + item.id, { waitUntil: 'domcontentloaded', timeout: 180000 });
        assert.equal((await firstGet).status(), 200);
        await page.getByRole('heading', { level: 1, name: new RegExp(item.name) }).waitFor();
        const edit = page.getByRole('button', { name: 'Editar Valores', exact: true });
        const review = page.getByRole('button', { name: 'Revisar datos de la unidad', exact: true });
        if (item.pendingCurrencies) {
            await review.waitFor();
            await page.getByText('Datos de compra pendientes de verificar', { exact: true }).waitFor();
        } else {
            await edit.waitFor();
            await page.getByText('Precio pendiente', { exact: true }).waitFor();
        }
        assert.equal(errors.filter(error => error.case === item.kind).length, 0, 'Opening detail must not throw a client exception');
        step(item.kind + ' pending screenshot');
        await page.screenshot({ path: path.join(output, item.kind + '-pending.png'), fullPage: true, timeout: 15000 });
        step(item.kind + ' open editor');
        await (item.pendingCurrencies ? review : edit).click();
        step(item.kind + ' fill price');
        const form = page.locator('form').filter({ has: page.locator('input[name="brand"]') });
        await form.locator('input[name="price"]').fill(String(item.price));
        step(item.kind + ' price filled');
        if (item.pendingCurrencies) {
            assert.equal(await form.getByLabel('Moneda del precio publicado', { exact: true }).inputValue(), '');
            assert.equal(await form.getByLabel('Moneda del costo de compra o toma', { exact: true }).inputValue(), '');
            const priorWrites = writes.length;
            await form.getByRole('button', { name: /^Guardar Cambios$/i }).click();
            assert.equal(await form.getByLabel('Moneda del precio publicado', { exact: true }).evaluate(select => select.validity.valueMissing), true,
                'A positive sale price must require an explicitly selected currency');
            assert.equal(writes.length, priorWrites, 'Missing sale currency must not issue a PATCH');
            await form.getByLabel('Moneda del precio publicado', { exact: true }).selectOption('USD');
            await form.getByLabel('Moneda del costo de compra o toma', { exact: true }).selectOption('USD');
        }
        console.log('FORM ' + JSON.stringify(await form.locator('input,select').evaluateAll(items => items.filter(input => !input.validity.valid).map(input => ({ name: input.name, message: input.validationMessage })))));
        step(item.kind + ' save');
        const patched = page.waitForResponse(response => new URL(response.url()).pathname === '/api/admin/cars/' + item.id && response.request().method() === 'PATCH', { timeout: 15000 });
        await form.getByRole('button', { name: /^Guardar Cambios$/i }).click();
        step(item.kind + ' clicked save');
        const saved = await patched;
        step(item.kind + ' received PATCH ' + saved.status());
        assert.equal(saved.status(), 200);
        await form.waitFor({ state: 'hidden' });
        assert.equal(await page.getByRole('button', { name: 'Guardando...', exact: true }).count(), 0);
        step(item.kind + ' editor closed');
        await page.getByRole('button', { name: 'Editar Valores', exact: true }).waitFor();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByRole('button', { name: 'Editar Valores', exact: true }).waitFor();
        const stored = await Car.findById(item.id).lean();
        assert.equal(stored.price, item.price);
        assert.equal(stored.currency, 'USD');
        assert.equal(stored.status, item.expectedStatus, 'Editing a price must preserve the existing operating state');
        assert.equal(stored.agencyOwned, item.expectedAgencyOwned, 'Editing a price must preserve ownership');
        if (item.kind === 'sold-mandate') assert.equal(stored.purchasePrice, undefined, 'Do not invent an acquisition cost for the mandate');
        if (item.expectedAgencyOwned) assert.equal(stored.purchasePrice, 50000, 'Do not change the known purchase cost');
        if (item.pendingCurrencies) assert.equal(stored.purchaseCurrency, 'USD');
        await page.getByRole('button', { name: 'Editar Valores', exact: true }).click();
        const recoveredForm = page.locator('form').filter({ has: page.locator('input[name="brand"]') });
        assert.equal(Number(await recoveredForm.locator('input[name="price"]').inputValue()), item.price);
        await page.screenshot({ path: path.join(output, item.kind + '-saved.png'), fullPage: true });
        assert.equal(await page.evaluate(() => localStorage.getItem('token')), item.session.token);
        results.push({ case: item.kind, viewport: item.width, role: item.user.role, opened: true, saved: true, reloaded: true,
            originalStatePreserved: true, ownershipPreserved: true, explicitCurrencies: Boolean(item.pendingCurrencies) });
        console.log('PASS ' + item.kind + ': detail, edit, PATCH and reload (' + item.width + 'px, ' + item.user.role + ')');
        await context.close();
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(await Promise.all([Transaction.countDocuments(), Account.countDocuments()]), financialCounts, 'Price edits must not create financial movements or accounts');
    assert.ok(writes.every(write => write.method === 'PATCH' && allowedWrites.has(write.path)), JSON.stringify(writes));
    fs.writeFileSync(path.join(output, 'resultado.json'), JSON.stringify({ passed: true, loopbackOnly: true, database: 'disposable-memory-replica',
        productionAccess: false, financialCountsPreserved: true, cases: results, writes, apiResponses, errors }, null, 2));
    console.log('PASS 3 focused vehicle regressions; no external requests or financial writes.');
} catch (error) {
    failure = error; console.error(error); console.error(JSON.stringify({ results, writes, apiResponses, errors }));
    for (const [index, context] of contexts.entries()) for (const page of context.pages()) {
        console.error((await page.locator('body').innerText().catch(() => '')).slice(0, 2500));
        await page.screenshot({ path: path.join(output, 'failure-' + index + '.png'), fullPage: true }).catch(() => {});
    }
} finally {
    clearTimeout(watchdog);
    await browser?.close();
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    if (nextApp) await Promise.race([nextApp.close().catch(() => {}), new Promise(resolve => setTimeout(resolve, 5000))]);
    globalThis.fetch = originalFetch;
    await env?.stop();
}
process.exit(failure ? 1 : 0);
