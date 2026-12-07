import { randomInt } from 'node:crypto';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { boot } from '../integration/harness.js';
import Car from '../../src/models/Car.js';
import Sale from '../../src/models/Sale.js';
import CrmSettings from '../../src/models/CrmSettings.js';

const { call, finish, base, token, ownerId } = await boot();

// Datos sintéticos aislados: historial ago–nov 2026 (un solo año) con permuta (saliente cerrada + entrante abierta)
// e indicadores externos fechados (uno publicado antes con alcance Nacional y otro publicado después -> excluido).
const common = { vehicleType: 'Auto', year: 2022, km: 41000, fuel: 'Nafta', condition: 'Usado', currency: 'ARS', purchaseCurrency: 'ARS', agencyOwned: true };
const [carAug, carSep, carTradeOut, carTradeIn, carNov] = await Car.create([
    { ...common, brand: 'Toyota', name: 'Corolla XEi', price: 22500000, status: 'Vendido', sold: true, createdAt: new Date('2026-08-05T12:00:00Z') },
    { ...common, brand: 'Volkswagen', name: 'Polo Highline', price: 20800000, status: 'Vendido', sold: true, createdAt: new Date('2026-09-02T12:00:00Z') },
    { ...common, brand: 'Chevrolet', name: 'Cruze LTZ', price: 23500000, status: 'Vendido', sold: true, createdAt: new Date('2026-09-20T12:00:00Z') },
    { ...common, brand: 'Fiat', name: 'Cronos Precision', price: 16800000, status: 'Disponible', sold: false, createdAt: new Date('2026-10-20T12:00:00Z') },
    { ...common, brand: 'Peugeot', name: '208 Feline', price: 19900000, status: 'Vendido', sold: true, createdAt: new Date('2026-10-15T12:00:00Z') }
]);

const tradeOutSale = await Sale.create({
    vehicleId: carTradeOut._id,
    status: 'entregada',
    saleDate: new Date('2026-10-20T15:00:00Z'),
    salePrice: 23500000,
    saleCurrency: 'ARS',
    paymentMethod: 'permuta',
    tradeIns: [{
        brand: 'Fiat',
        model: 'Cronos Precision',
        year: 2022,
        estimatedValue: 15500000,
        currency: 'ARS',
        linkedStockCarId: carTradeIn._id
    }]
});
await Car.updateOne({ _id: carTradeIn._id }, {
    $set: { tradeInOrigin: { saleId: tradeOutSale._id, value: 15500000, currency: 'ARS', source: 'sale_flow' } }
});

await Sale.create([
    { vehicleId: carAug._id, status: 'entregada', saleDate: new Date('2026-08-29T15:00:00Z'), salePrice: 22500000, saleCurrency: 'ARS', paymentMethod: 'contado' },
    { vehicleId: carSep._id, status: 'entregada', saleDate: new Date('2026-09-25T15:00:00Z'), salePrice: 20800000, saleCurrency: 'ARS', paymentMethod: 'contado' },
    { vehicleId: carNov._id, status: 'entregada', saleDate: new Date('2026-11-18T15:00:00Z'), salePrice: 19900000, saleCurrency: 'ARS', paymentMethod: 'contado' }
]);

await CrmSettings.collection.updateOne(
    {},
    {
        $set: {
            dolarBlueConfig: {
                rate: 1485,
                publishedAt: '15/12/2026 - 17:00',
                lastFetchedAt: new Date('2026-12-15T20:00:00Z'),
                source: 'Ámbito Financiero'
            },
            marketIndicatorSeries: [
                {
                    key: 'patentamientos_0km',
                    label: 'Patentamientos 0 km · Noviembre 2026',
                    value: 38200,
                    unit: 'unidades',
                    referencePeriod: '2026-11',
                    publishedAt: '2026-12-05',
                    source: 'ACARA',
                    geographicScope: 'Nacional',
                    vehicleSegmentScope: '0km',
                    summary: '38.200 patentamientos 0 km a nivel nacional en noviembre 2026.'
                },
                {
                    key: 'transferencias_usados',
                    label: 'Transferencias usados · Noviembre 2026',
                    value: 141900,
                    unit: 'unidades',
                    referencePeriod: '2026-11',
                    publishedAt: '2026-12-20',
                    source: 'CCA / DNRPA',
                    geographicScope: 'Nacional',
                    vehicleSegmentScope: 'usados',
                    summary: 'Publicado después del 15/12/2026; debe excluirse.'
                }
            ]
        }
    },
    { upsert: true }
);

const portSlot = createServer();
portSlot.listen(0, '127.0.0.1');
await once(portSlot, 'listening');
const port = portSlot.address().port;
await new Promise(done => portSlot.close(done));
const origin = 'http://127.0.0.1:' + port;
const pagePath = '/admin/tesoreria-estrategica';

const next = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, NODE_ENV: 'development', ENABLE_LOCAL_PROXY: 'true', LOCAL_BACKEND_URL: base, NEXT_PUBLIC_API_URL: base, VERCEL: '' },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
});
let logs = '';
for (const stream of [next.stdout, next.stderr]) stream.on('data', chunk => { logs = (logs + chunk).slice(-4000); });

let browser;
try {
    const fixturePin = String(randomInt(1000, 10000));
    const pin = await call('POST', '/api/admin/tesoreria-estrategica/pin/setup', { pin: fixturePin, confirmPin: fixturePin });
    assert.equal(pin.status, 200, JSON.stringify(pin.json));

    const deadline = Date.now() + 120000;
    for (;;) {
        if (next.exitCode !== null || Date.now() > deadline) throw new Error('No arrancó el CRM local.');
        try {
            if ((await fetch(origin + pagePath, { signal: AbortSignal.timeout(90000) })).ok) break;
        } catch { /* Next compiling */ }
        await delay(500);
    }

    browser = await chromium.launch({
        headless: true,
        executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
    });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1120 }, deviceScaleFactor: 2 });
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await context.addInitScript(({ token, id, pinToken }) => {
        localStorage.setItem('token', token);
        localStorage.setItem('autosporting_tour_seen_' + id, 'true');
        sessionStorage.setItem('as_treasury_token', pinToken);
    }, { token, id: ownerId, pinToken: pin.json.treasuryToken });

    const page = await context.newPage();
    page.setDefaultTimeout(30000);

    const writes = [];
    page.on('request', req => {
        if (req.method() !== 'GET' && new URL(req.url()).pathname.startsWith('/api/admin/tesoreria')) {
            writes.push([req.method(), new URL(req.url()).pathname]);
        }
    });

    await page.goto(origin + pagePath, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
    await page.getByRole('button', { name: 'Decisiones', exact: true }).click();
    await page.getByRole('heading', { name: 'Evaluar compra', exact: true }).waitFor();

    const block = page.getByTestId('purchase-seasonality-block');
    await block.waitFor();

    await block.getByLabel('Fecha de evaluación estacional').fill('2026-12-15');
    await block.getByLabel('Segmento estacional').selectOption('Auto');
    await block.getByLabel('Condición estacional').selectOption('Usado');
    await block.getByLabel('Moneda comparable estacional').selectOption('ARS');
    await block.getByLabel('Plazo manual supuesto en días').fill('30');
    await block.getByRole('button', { name: 'Actualizar lectura' }).click();

    await block.getByTestId('seasonality-exit-date').filter({ hasText: '14/01/2027' }).waitFor();
    await block.getByText('Cruce de año visible').waitFor();
    await block.getByText('Efecto de enero indeterminado').waitFor();
    await block.getByText('Fiat Cronos Precision 2022').waitFor();
    await block.getByText('Patentamientos 0 km · Noviembre 2026').waitFor();
    await block.getByText(/Indicadores excluidos por fecha de publicación posterior/).waitFor();

    assert.deepEqual(writes, []);

    if (process.env.SEASONALITY_SCREENSHOT_PATH) {
        await block.scrollIntoViewIfNeeded();
        await delay(300);
        await block.screenshot({ path: process.env.SEASONALITY_SCREENSHOT_PATH });
        console.log('Captura guardada en:', process.env.SEASONALITY_SCREENSHOT_PATH);
    }
    console.log('PASS: Estacionalidad en Evaluar compra verificada en navegador local (solo lectura, 3 pruebas de aceptación).');
} catch (error) {
    console.error(error);
    console.error(logs);
    process.exitCode = 1;
} finally {
    await browser?.close();
    next.kill();
    await finish();
}
