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
import { dateAt } from '../../src/services/financialPilotLiquidity.js';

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
    // Real model adapters run against boot()'s disposable in-memory database.
    const { default: Account } = await import('../../src/models/Account.js');
    const { default: TreasuryBox } = await import('../../src/models/TreasuryBox.js');
    const { default: TreasuryConfig } = await import('../../src/models/TreasuryConfig.js');
    const { default: TreasuryReconciliation } = await import('../../src/models/TreasuryReconciliation.js');
    const { default: Car } = await import('../../src/models/Car.js');
    const { default: Installment } = await import('../../src/models/Installment.js');
    await Account.create([{ name: 'Banco ARS de prueba', type: 'Banco', currency: 'ARS', balance: 80000000 },
        { name: 'Banco USD de prueba', type: 'Banco', currency: 'USD', balance: 12000 }]);
    await TreasuryBox.create({ key: 'reserva', name: 'Reserva', monthlyTargetARS: 25000000, monthlyTargetUSD: 5000, balanceARS: 0, balanceUSD: 0, isActive: true });
    await TreasuryConfig.findOneAndUpdate({}, { $set: { isSetupCompleted: true } }, { upsert: true });
    await TreasuryReconciliation.create({ cutoffDate: new Date(), status: 'confirmado', reason: 'Prueba de Atlas' });
    const car = await Car.create({ brand: 'Marca de prueba', name: 'Stock real de prueba', year: 2023, km: 42000,
        fuel: 'Nafta', condition: 'Usado', agencyOwned: true, purchasePrice: 18000000, purchaseCurrency: 'ARS', price: 22000000, currency: 'ARS' });
    const treasuryHeaders = { 'X-Treasury-Token': pin.json.treasuryToken };
    const snapshot = await call('GET', '/api/admin/tesoreria-estrategica/atlas/snapshot', null, token, treasuryHeaders);
    assert.equal(snapshot.status, 200, JSON.stringify(snapshot.json));
    assert.equal(snapshot.json.source, 'real');
    const start = snapshot.json.start;
    await Installment.create({ source: 'manual', customerName: 'Cliente de prueba', concept: 'Cuota real de prueba',
        installmentNumber: 1, amount: 10000000, currency: 'ARS', dueDate: new Date(dateAt(start, 2) + 'T12:00:00-03:00'), status: 'pendiente' });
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
    page.on('request', request => { const path = new URL(request.url()).pathname;
        if (request.method() !== 'GET' && path.startsWith('/api/admin/tesoreria')) writes.push({ method: request.method(), path }); });
    const snapshotPattern = '**/api/admin/tesoreria-estrategica/atlas/snapshot';
    await context.route(snapshotPattern, route => route.abort('failed'));
    await page.goto(origin + pagePath, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
    await page.getByRole('button', { name: 'Decisiones', exact: true }).click();
    await page.getByRole('button', { name: 'Compra por Lote', exact: true }).click();
    const lot = page.getByRole('region', { name: 'Compra por lote' });
    await page.getByRole('button', { name: 'Actualizar datos reales', exact: true }).waitFor();
    assert.equal(await lot.count(), 0, 'La consulta fallida no muestra un lote de demostración.');
    assert.equal(await page.getByText('Unidad A', { exact: true }).count(), 0);
    await context.unroute(snapshotPattern);
    let releaseSnapshot;
    const snapshotGate = new Promise(resolve => { releaseSnapshot = resolve; });
    await context.route(snapshotPattern, async route => { await snapshotGate; await route.continue(); });
    await page.getByRole('button', { name: 'Actualizar datos reales', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Consultando saldos, compromisos y stock…' }).waitFor();
    releaseSnapshot();
    await lot.getByText('Agregá una unidad para comenzar la propuesta.', { exact: true }).waitFor();
    await context.unroute(snapshotPattern);
    const stockValue = await lot.getByLabel('Unidad de Stock').getByRole('option', { name: /Stock real de prueba/ }).getAttribute('value');
    await lot.getByLabel('Unidad de Stock').selectOption(stockValue);
    await lot.getByRole('button', { name: 'Agregar de Stock', exact: true }).click();
    const firstUnit = lot.getByRole('group', { name: /Unidad 1/ });
    await firstUnit.getByLabel('Rotación estimada (días)', { exact: true }).fill('30');
    await firstUnit.getByLabel('Fecha de venta estimada', { exact: true }).fill(dateAt(start, 30));
    await firstUnit.getByLabel('Fecha de cobro estimada', { exact: true }).fill(dateAt(start, 35));
    await firstUnit.getByLabel('Cobro propio estimado (ARS)', { exact: true }).fill('22000000');
    await lot.getByRole('button', { name: 'Agregar vehículo por comprar', exact: true }).click();
    const secondUnit = lot.getByRole('group', { name: /Unidad 2/ });
    await secondUnit.getByLabel('Vehículo', { exact: true }).fill('Compra ingresada a mano');
    await secondUnit.getByLabel('Precio pedido (ARS)', { exact: true }).fill('22000000');
    await secondUnit.getByLabel('Precio negociado (ARS)', { exact: true }).fill('22000000');
    await secondUnit.getByLabel('Venta base (ARS)', { exact: true }).fill('27000000');
    await secondUnit.getByLabel('Rotación estimada (días)', { exact: true }).fill('75');
    await lot.getByRole('button', { name: 'Agregar vehículo por comprar', exact: true }).click();
    const thirdUnit = lot.getByRole('group', { name: /Unidad 3/ });
    await thirdUnit.getByLabel('Vehículo', { exact: true }).fill('Propuesta USD con socio');
    await thirdUnit.getByLabel('Moneda de la unidad', { exact: true }).selectOption('USD');
    await thirdUnit.getByLabel('Precio pedido (USD)', { exact: true }).fill('6000');
    await thirdUnit.getByLabel('Precio negociado (USD)', { exact: true }).fill('6000');
    await thirdUnit.getByLabel('Gastos directos (USD)', { exact: true }).fill('100');
    await thirdUnit.getByLabel('Participación propia (%)', { exact: true }).fill('50');
    await thirdUnit.getByLabel('Venta base (USD)', { exact: true }).fill('7000');
    await lot.getByRole('checkbox', { name: /Incluir Compra ingresada a mano en compra parcial/ }).uncheck();
    await lot.getByLabel('Combinación').selectOption('partial');
    await lot.getByRole('status').filter({ hasText: 'Respeta el piso' }).first().waitFor();
    await lot.getByRole('checkbox', { name: 'Incluir compromisos reales del calendario', exact: true }).uncheck();
    await lot.getByText('Simulación sin compromisos del calendario', { exact: true }).waitFor();
    await lot.getByText('El resultado parcial no confirma capacidad de compra.', { exact: true }).waitFor();
    await lot.getByRole('checkbox', { name: 'Incluir compromisos reales del calendario', exact: true }).check();
    await lot.getByRole('button', { name: 'Agregar pago escalonado', exact: true }).click();
    await lot.getByLabel('Porcentaje del pago 1', { exact: true }).fill('50');
    await lot.getByRole('button', { name: 'Agregar pago escalonado', exact: true }).click();
    await lot.getByLabel('Porcentaje del pago 2', { exact: true }).fill('50');
    await lot.getByLabel('Fecha de pago 2', { exact: true }).fill(dateAt(start, 10));
    await lot.getByLabel('Nombre del escenario', { exact: true }).fill('Compra real guardada');
    await lot.getByRole('button', { name: 'Guardar escenario', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Escenario guardado.' }).waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Decisiones', exact: true }).click();
    await page.getByRole('button', { name: 'Compra por Lote', exact: true }).click();
    await page.getByLabel('Escenario guardado', { exact: true }).selectOption({ label: 'Compra real guardada' });
    await page.getByRole('button', { name: 'Recuperar escenario', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Escenario recuperado con datos actuales de Tesorería.' }).waitFor();
    await lot.getByLabel('Nombre del escenario', { exact: true }).waitFor();
    assert.equal(await lot.getByLabel('Nombre del escenario', { exact: true }).inputValue(), 'Compra real guardada');
    assert.equal(await lot.getByLabel('Precio negociado (ARS)', { exact: true }).count(), 2);
    assert.equal(await lot.getByLabel('Precio negociado (USD)', { exact: true }).inputValue(), '6000');
    assert.equal(await lot.getByLabel('Participación propia (%)', { exact: true }).nth(2).inputValue(), '50');
    await page.setViewportSize({ width: 390, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), true, 'La propuesta cabe en móvil.');
    await lot.screenshot({ path: resolve(output, '01-compra-por-lote.png'), animations: 'disabled' });
    await page.setViewportSize({ width: 1440, height: 1020 });

    await context.route(snapshotPattern, route => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ message: 'Acceso restringido de prueba' }) }));
    await page.getByRole('button', { name: 'Actualizar datos reales', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Revalidá el PIN con una cuenta autorizada' }).waitFor();
    assert.equal(await lot.count(), 0, 'El rechazo de autorización elimina la propuesta y sus saldos visibles.');
    assert.equal(await page.getByLabel('Escenario guardado', { exact: true }).getByRole('option').count(), 1, 'El rechazo borra los escenarios de la sesión visible.');
    assert.equal(await page.getByText('Unidad A', { exact: true }).count(), 0, 'No hay fallback de demostración tras el rechazo.');
    await context.unroute(snapshotPattern);

    await page.getByRole('button', { name: 'Calendario Financiero', exact: true }).click();
    const calendar = page.getByRole('region', { name: 'Calendario financiero' });
    await calendar.getByLabel('Vista').selectOption('week');
    await calendar.getByLabel('Escenario', { exact: true }).selectOption('stress');
    await calendar.getByLabel('Demora de cobros (días)').fill('10');
    await calendar.getByRole('button', { name: /Cuota real de prueba/ }).click();
    await calendar.getByText('Pago o cobro asociado', { exact: true }).waitFor();
    await calendar.screenshot({ path: resolve(output, '02-calendario-financiero.png'), animations: 'disabled' });
    await calendar.getByLabel('Moneda').selectOption('USD');
    await calendar.getByText('Sin eventos para los filtros seleccionados.', { exact: true }).waitFor();
    const scenarioWrites = writes.filter(item => item.path.endsWith('/atlas/scenarios'));
    assert.equal(scenarioWrites.length, 1);
    assert.deepEqual(writes.filter(item => !item.path.endsWith('/atlas/scenarios')), []);
    assert.equal(await Car.countDocuments(), 1, 'La propuesta no crea compras de Stock.');
    assert.equal((await Car.findById(car._id)).purchasePrice, 18000000);
    console.log('Atlas real: stock, propuesta editable, pagos, recuperación de escenario, calendario y caja sin movimientos verificados. ' + output);
} catch (error) {
    console.error(error);
    console.error(logs);
    process.exitCode = 1;
} finally {
    await browser?.close();
    next.kill();
    await finish();
}
