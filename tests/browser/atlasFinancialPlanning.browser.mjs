import { randomInt } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { boot } from '../integration/harness.js';

const { call, finish, base, token, ownerId } = await boot();
const output = resolve('../outputs/atlas-planificacion-etapa2');
await mkdir(output, { recursive: true });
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
    page.on('request', request => { if (request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/admin/tesoreria')) writes.push(request.method()); });
    await page.goto(origin + pagePath, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
    await page.getByRole('button', { name: 'Decisiones', exact: true }).click();
    await page.getByRole('button', { name: 'Compra por Lote', exact: true }).click();
    const lot = page.getByRole('region', { name: 'Compra por lote' });
    await lot.getByRole('status').filter({ hasText: /2[.]400[.]000/ }).waitFor();
    await lot.getByRole('checkbox', { name: /Unidad B/ }).uncheck();
    await lot.getByLabel('Combinación').selectOption('partial');
    await lot.getByRole('status').filter({ hasText: 'Respeta el piso' }).waitFor();
    await lot.screenshot({ path: resolve(output, '01-compra-por-lote.png'), animations: 'disabled' });

    await page.getByRole('button', { name: 'Calendario Financiero', exact: true }).click();
    const calendar = page.getByRole('region', { name: 'Calendario financiero' });
    await calendar.getByLabel('Vista').selectOption('week');
    await calendar.getByLabel('Escenario').selectOption('stress');
    await calendar.getByLabel('Demora de cobros (días)').fill('10');
    await calendar.getByRole('button', { name: /Cuota de cliente/ }).click();
    await calendar.getByText('Pago o cobro asociado', { exact: true }).waitFor();
    await calendar.screenshot({ path: resolve(output, '02-calendario-financiero.png'), animations: 'disabled' });
    await calendar.getByLabel('Moneda').selectOption('USD');
    await calendar.getByRole('button', { name: /Seguro de traslado/ }).waitFor();
    assert.deepEqual(writes, []);
    console.log('Tesorería ficticia: comparación parcial, escenario de estrés, detalle de cuota y USD verificados. ' + output);
} catch (error) {
    console.error(error);
    console.error(logs);
    process.exitCode = 1;
} finally {
    await browser?.close();
    next.kill();
    await finish();
}
