import { randomInt } from 'node:crypto';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { boot } from '../integration/harness.js';

const { call, finish, base, token, ownerId } = await boot();
const portSlot = createServer();
portSlot.listen(0, '127.0.0.1');
await once(portSlot, 'listening');
const port = portSlot.address().port;
await new Promise(done => portSlot.close(done));
const origin = 'http://127.0.0.1:' + port;
const pagePath = '/admin/tesoreria-estrategica';
const next = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, NODE_ENV: 'development', ENABLE_LOCAL_PROXY: 'true', LOCAL_BACKEND_URL: base, NEXT_PUBLIC_API_URL: base, VERCEL: '' },
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
});
let logs = '';
for (const stream of [next.stdout, next.stderr]) stream.on('data', chunk => { logs = (logs + chunk).slice(-4000); });
let browser;
try {
    const fixturePin = String(randomInt(1000, 10000));
    const pin = await call('POST', '/api/admin/tesoreria-estrategica/pin/setup', { pin: fixturePin, confirmPin: fixturePin });
    assert.equal(pin.status, 200, JSON.stringify(pin.json));
    const deadline = Date.now() + 110000;
    for (;;) {
        if (next.exitCode !== null || Date.now() > deadline) throw new Error('No arrancó el CRM local.');
        try {
            if ((await fetch(origin + pagePath, { signal: AbortSignal.timeout(90000) })).ok) break;
        } catch { /* Next may still be compiling. */ }
        await delay(500);
    }
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1020 } });
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await context.addInitScript(({ token, id, pinToken }) => {
        localStorage.setItem('token', token);
        localStorage.setItem('autosporting_tour_seen_' + id, 'true');
        sessionStorage.setItem('as_treasury_token', pinToken);
    }, { token, id: ownerId, pinToken: pin.json.treasuryToken });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const writes = [];
    page.on('request', request => { if (request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/admin/tesoreria')) writes.push([request.method(), new URL(request.url()).pathname]); });
    await page.goto(origin + pagePath, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
    await page.getByRole('button', { name: 'Decisiones', exact: true }).click();

    await page.getByRole('heading', { name: 'Evaluar compra', exact: true }).waitFor();
    await page.getByText('Disponible hoy para stock', { exact: true }).waitFor();
    await page.getByLabel('Tasa del fondo (%)').fill('25');
    await page.getByLabel('Comparar también después de un cobro').selectOption('hypothetical');
    await page.getByLabel('Venta de la que depende la compra').fill('Amarok ficticia');
    await page.getByLabel('Importe propio que esperás cobrar').fill('15000000');
    const rateDate = await page.getByLabel('Fecha de la tasa').inputValue();
    const tomorrow = new Date(Date.parse(rateDate) + 86400000).toISOString().slice(0, 10);
    await page.getByLabel('Fecha estimada de cobro').fill(tomorrow);
    for (const index of [1, 2]) {
        const unit = page.getByRole('group', { name: 'Unidad ' + index, exact: true });
        const values = { Marca: 'Volkswagen', Modelo: 'Amarok', 'Precio de compra': '10000000',
            Traslado: '50000', Preparación: '200000', 'Otros gastos directos': '0',
            'Comisión al vender': '100000', 'Reventa probable al contado': '13500000', 'Días estimados hasta cobrar': '25' };
        for (const [label, value] of Object.entries(values)) await unit.getByLabel(label, { exact: true }).fill(value);
    }
    await page.getByRole('button', { name: 'Comparar alternativas', exact: true }).click();
    await page.getByRole('heading', { name: /Resultados del/ }).waitFor();
    await page.getByRole('heading', { name: 'Después de cobrar Amarok ficticia', exact: true }).waitFor();
    const partial = page.locator('details').filter({ has: page.getByText('Solo se cobra la primera unidad', { exact: true }) }).first();
    await partial.getByText('Solo se cobra la primera unidad', { exact: true }).click();
    const two = partial.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Comprar dos unidades', exact: true }) });
    await two.getByText(/Capital inmovilizado al final ARS 10.250.000/).waitFor();
    await two.getByText(/Efectivo recuperado estimado ARS 13.400.000/).waitFor();
    assert.deepEqual(writes, [['POST', '/api/admin/tesoreria-estrategica/purchase-evaluations/decision']]);
    console.log('Evaluar compra: navegación, formulario, simulación y venta de una sola unidad verificadas en navegador local.');
} catch (error) {
    console.error(error);
    console.error(logs);
    process.exitCode = 1;
} finally {
    await browser?.close();
    next.kill();
    await finish();
}
