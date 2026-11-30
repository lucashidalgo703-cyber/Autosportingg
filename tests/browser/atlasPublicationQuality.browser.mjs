import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { boot } from '../integration/harness.js';
import { publicationControls } from '../../src/utils/atlasPublicationQuality.js';

const fixture = await boot();
const { call, finish, makeToken, ownerId, mongoose, token, base } = fixture;
const { default: AdminUser } = await import('../../src/models/AdminUser.js');
const { default: Car } = await import('../../src/models/Car.js');
const { default: CrmSettings } = await import('../../src/models/CrmSettings.js');
const sellerId = String(new mongoose.Types.ObjectId());
const contentId = String(new mongoose.Types.ObjectId());
const sellerToken = makeToken('ventas', sellerId);
const contentToken = makeToken('admin', contentId);
const output = resolve('../outputs/atlas-publicaciones-etapa1');
await mkdir(output, { recursive: true });
const api = '/api/admin/publication-quality';
const slot = createServer();
slot.listen(0, '127.0.0.1');
await once(slot, 'listening');
const port = slot.address().port;
await new Promise(done => slot.close(done));
const origin = 'http://127.0.0.1:' + port;
const frontend = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, NODE_ENV: 'development', ENABLE_LOCAL_PROXY: 'true', LOCAL_BACKEND_URL: base,
        NEXT_PUBLIC_API_URL: base, VERCEL: '' },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
});
let logs = '';
for (const stream of [frontend.stdout, frontend.stderr]) stream.on('data', chunk => { logs = (logs + chunk).slice(-4000); });
let browser;
async function pageFor(session, id, width) {
    const context = await browser.newContext({ viewport: { width, height: 1000 } });
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await context.addInitScript(({ session, id }) => {
        localStorage.setItem('token', session);
        localStorage.setItem('autosporting_tour_seen_' + id, 'true');
    }, { session, id });
    const page = await context.newPage();
    page.setDefaultTimeout(45000);
    await page.goto(origin + '/admin/agenda/publicaciones', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.getByRole('heading', { name: 'Control de publicaciones' }).waitFor();
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
    return page;
}
async function capture(page, name) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), true, 'La vista cabe en el ancho de pantalla.');
    await page.screenshot({ path: resolve(output, name), fullPage: true, animations: 'disabled' });
}
try {
    await call('GET', api, null, contentToken);
    await AdminUser.updateOne({ _id: contentId }, { $set: { permissions: ['publication.content.correct'] } });
    await CrmSettings.create({ businessHours: { mondayToFriday: '09:00 - 18:00', saturday: 'Cerrado', sunday: 'Cerrado' } });
    const car = await Car.create({ brand: 'Ficticia', name: 'Unidad Atlas', year: 2023, km: 42000, fuel: 'Nafta',
        condition: 'Usado', price: 20000000, currency: 'ARS', purchasePrice: 17004631 });
    const assignment = await call('POST', api + '/assign', { carIds: [String(car._id)], seller: sellerId, cadence: 1,
        segment: 'standard', ready: true, channels: [], correctionAssignee: contentId });
    assert.equal(assignment.status, 200, JSON.stringify(assignment.json));
    const tasks = await call('GET', api, null, sellerToken);
    const audit = tasks.json.tasks.find(task => task.publication.kind === 'intake');
    const checks = publicationControls(audit.publication.channels).map(control => ({ key: control.key, status: 'correcto',
        ...(control.channel ? { url: 'https://example.test/aviso', observedState: 'activo',
            observedPrice: 20000000, observedCurrency: 'ARS', observedKm: 42000 } : {}) }));
    Object.assign(checks.find(check => check.key === 'photos:0'), { status: 'error', issueChannel: 'web',
        issue: 'La fotografía principal corresponde a otra unidad', proposal: 'Reemplazar la imagen principal',
        evidence: 'https://example.test/evidencia' });
    const audited = await call('POST', api + '/tasks/' + audit._id, { action: 'audit', revision: 0, checks }, sellerToken);
    assert.equal(audited.status, 200, JSON.stringify(audited.json));
    const review = await call('POST', api + '/vehicles/' + car._id + '/price-reviews', { expectedPrice: car.price,
        expectedCurrency: 'ARS', decision: 'maintain', reason: 'Mantener mientras se amplía la muestra',
        comparables: [], authorize: true });
    assert.equal(review.status, 200, JSON.stringify(review.json));

    const deadline = Date.now() + 120000;
    for (;;) {
        if (frontend.exitCode !== null || Date.now() > deadline) throw new Error('No arrancó Next. ' + logs);
        try { const response = await fetch(origin + '/admin/agenda/publicaciones', { signal: AbortSignal.timeout(90000) }); if (response.ok) break; }
        catch { /* Next may still be compiling. */ }
        await delay(500);
    }
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const owner = await pageFor(token, ownerId, 1440);
    await owner.getByRole('button', { name: 'Rotación Estratégica · Precios' }).waitFor();
    await capture(owner, '01-supervision.png');
    await owner.getByRole('button', { name: 'Rotación Estratégica · Precios' }).click();
    await owner.getByText('Última revisión comercial', { exact: true }).waitFor();
    await capture(owner, '02-revision-precios.png');

    const seller = await pageFor(sellerToken, sellerId, 390);
    await seller.getByText('Corrección solicitada', { exact: false }).waitFor();
    await seller.getByText('Historial y evidencias', { exact: true }).click();
    assert.equal(await seller.getByRole('button', { name: 'Rotación Estratégica · Precios' }).count(), 0);
    assert.equal(await seller.getByText('17.004.631', { exact: false }).count(), 0);
    await capture(seller, '03-vendedor-movil.png');

    const content = await pageFor(contentToken, contentId, 1200);
    await content.getByText('La fotografía principal corresponde a otra unidad', { exact: false }).waitFor();
    assert.equal(await content.getByRole('button', { name: 'Rotación Estratégica · Precios' }).count(), 0);
    await capture(content, '04-correccion-contenido.png');
    console.log('Vistas de Propietario, Vendedor y Contenido verificadas. Capturas: ' + output);
} catch (error) {
    console.error(error);
    console.error(logs);
    process.exitCode = 1;
} finally {
    await browser?.close();
    frontend.kill();
    await finish();
}
