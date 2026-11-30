import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { boot } from '../integration/harness.js';
import { procedureCatalog, procedureKey, procedureSections } from '../../src/lib/academy/internalProcedures.js';
import { legacyInitialProcedureContent } from '../../src/lib/academy/legacyProcedureDraftContent.js';

const { call, finish, base, token, ownerId, makeToken, mongoose } = await boot();
const sellerId = String(new mongoose.Types.ObjectId());
const seller = makeToken('ventas', sellerId);
const path = '/admin/academy/procedimientos';
const api = '/api/admin/academy/procedures';
const output = resolve('../../outputs/academy-procedimientos-revision');
await mkdir(output, { recursive: true });
const slot = createServer();
slot.listen(0, '127.0.0.1');
await once(slot, 'listening');
const port = slot.address().port;
await new Promise(done => slot.close(done));
const origin = 'http://127.0.0.1:' + port;
const frontend = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, NODE_ENV: 'development', ENABLE_LOCAL_PROXY: 'true', LOCAL_BACKEND_URL: base, NEXT_PUBLIC_API_URL: base, VERCEL: '' },
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
});
let logs = '';
for (const stream of [frontend.stdout, frontend.stderr]) stream.on('data', chunk => { logs = (logs + chunk).slice(-4000); });
let browser;

async function pageFor(session, id, width) {
    const context = await browser.newContext({ viewport: { width, height: 920 } });
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await context.addInitScript(({ session, id }) => {
        localStorage.setItem('token', session);
        localStorage.setItem('autosporting_tour_seen_' + id, 'true');
    }, { session, id });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    return page;
}
async function capture(page, name) {
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'Vista sin desborde horizontal');
    await page.screenshot({ path: resolve(output, name), fullPage: true, animations: 'disabled' });
}

try {
    assert.equal((await call('POST', api + '/seed', {})).status, 200);
    const { InternalProcedure } = await import('../../src/models/InternalProcedure.js');
    for (const [group, titles] of Object.entries(procedureCatalog)) for (const index of titles.keys()) {
        await InternalProcedure.updateOne({ _id: procedureKey(group, index) }, {
            $set: { 'versions.0.content': legacyInitialProcedureContent(group, index) }
        });
    }
    const content = { title: 'Registro de una reserva · ejemplo ficticio', responsible: 'Responsable de prueba',
        roles: ['ventas'], objective: 'Practicar cómo encontrar y confirmar una versión vigente.',
        ...Object.fromEntries(Object.keys(procedureSections).map(key => [key, ['Ejemplo sintético para revisión local.']])),
        steps: ['Comprobar la versión vigente.', 'Revisar la ficha ficticia.', 'Responder la práctica.'],
        quiz: { question: '¿Qué versión corresponde consultar?', options: ['La que está vigente', 'Cualquier borrador'], correct: 0 }
    };
    for (const [revision, action] of ['edit', 'submit', 'approve', 'publish'].entries()) {
        const response = await call('POST', api + '/sales-9/workflow', { revision, action, note: 'Ejemplo ficticio',
            ...(action === 'edit' ? { content } : {}), ...(action === 'publish' ? { assign: true } : {}) });
        assert.equal(response.status, 200, JSON.stringify(response.json));
    }
    await call('GET', api, null, seller);
    const deadline = Date.now() + 120000;
    for (;;) {
        if (frontend.exitCode !== null || Date.now() > deadline) throw new Error('No arrancó el CRM local.');
        try { if ((await fetch(origin + path, { signal: AbortSignal.timeout(90000) })).ok) break; }
        catch { /* Next may still be compiling. */ }
        await delay(500);
    }
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const owner = await pageFor(token, ownerId, 1440);
    await owner.goto(origin + path, { waitUntil: 'domcontentloaded' });
    await owner.getByRole('button', { name: 'Administrar', exact: true }).click();
    await owner.getByRole('button', { name: 'Actualizar borradores originales', exact: true }).click();
    await owner.getByRole('status').filter({ hasText: '42 borradores actualizados' }).waitFor();
    const updatedDrafts = (await call('GET', api + '?view=manage')).json;
    assert.equal(updatedDrafts.draftRefresh.corrected, 42);
    assert.equal(updatedDrafts.managed.filter(doc => doc.versions.at(-1).state === 'draft').length, 42);
    assert.equal(updatedDrafts.managed.find(doc => doc.id === 'sales-9').versions[0].content.title, content.title);
    assert.equal(await owner.getByRole('button', { name: 'Actualizar borradores originales', exact: true }).isDisabled(), true);
    await capture(owner, '00-originales-corregidos-sin-aprobar.png');
    await owner.getByLabel('Elegí un procedimiento').selectOption('sales-9');
    await owner.getByText('Personal con lecturas pendientes').click();
    await capture(owner, '01-propietario.png');

    const operator = await pageFor(seller, sellerId, 390);
    await operator.goto(origin + path + '?context=ventas', { waitUntil: 'domcontentloaded' });
    await operator.getByLabel('Buscar por pregunta o palabra clave').fill('¿Cómo registro una seña?');
    await operator.getByRole('button', { name: 'Buscar', exact: true }).click();
    await operator.locator('summary').filter({ hasText: content.title }).click();
    await operator.getByRole('button', { name: 'Confirmar lectura' }).click();
    await operator.getByLabel(content.quiz.question).selectOption('0');
    await operator.getByRole('button', { name: 'Responder evaluación' }).click();
    await operator.getByRole('button', { name: 'Confirmar comprensión' }).click();
    await operator.getByText(/Comprensión confirmada/).waitFor();
    await operator.locator('summary').filter({ hasText: 'Registrar una dificultad' }).click();
    const difficulty = 'Revisar quién coordina el paso ficticio de entrega.';
    await operator.getByLabel('¿Qué paso requiere aclaración?').fill(difficulty);
    await operator.getByRole('button', { name: 'Guardar dificultad', exact: true }).click();
    await operator.getByRole('status').filter({ hasText: 'Registro guardado.' }).waitFor();
    assert.equal(await operator.getByRole('button', { name: 'Administrar' }).count(), 0);
    assert.equal(await operator.getByRole('button', { name: 'Actualizar borradores originales' }).count(), 0);
    assert.equal(await operator.getByText('Detalle de dificultades registradas', { exact: true }).count(), 0);
    await capture(operator, '02-lectura-y-evaluacion.png');

    await owner.reload({ waitUntil: 'domcontentloaded' });
    await owner.getByRole('button', { name: 'Administrar', exact: true }).click();
    await owner.getByText('Detalle de dificultades registradas', { exact: true }).click();
    await owner.getByText(difficulty, { exact: true }).waitFor();
    const newSellerId = String(new mongoose.Types.ObjectId());
    const newSeller = makeToken('ventas', newSellerId);
    await call('GET', api, null, newSeller);
    await owner.getByLabel('Elegí un procedimiento').selectOption('sales-9');
    await owner.getByLabel('Motivo de la transición').fill('Asignar la versión al nuevo integrante ficticio');
    await owner.getByRole('button', { name: 'Asignar lectura a personal nuevo · V1', exact: true }).click();
    await owner.getByRole('status').filter({ hasText: 'Registro guardado.' }).waitFor();
    assert.ok((await call('GET', api, null, newSeller)).json.rows.find(row => row.id === 'sales-9').assignedAt);

    await owner.locator('summary').filter({ hasText: 'Crear un procedimiento nuevo' }).click();
    const creator = owner.locator('details').filter({ has: owner.locator('summary').filter({ hasText: 'Crear un procedimiento nuevo' }) }).first();
    await creator.getByLabel('Nombre', { exact: true }).fill('Paso de coordinación ficticio');
    await creator.getByLabel('Responsable', { exact: true }).fill('Responsable de prueba');
    await creator.getByLabel('Objetivo', { exact: true }).fill('Registrar un procedimiento fuera del catálogo sin publicarlo.');
    for (const label of Object.values(procedureSections)) await creator.getByLabel(label, { exact: true }).fill('Paso de revisión con datos ficticios.');
    await creator.getByLabel('Motivo del alta', { exact: true }).fill('Revisión local de un borrador nuevo');
    await creator.getByRole('button', { name: 'Crear borrador', exact: true }).click();
    await owner.getByRole('heading', { name: 'Paso de coordinación ficticio', exact: true }).waitFor();
    assert.equal((await call('GET', api + '?q=' + encodeURIComponent('coordinación ficticio'), null, seller)).json.rows
        .some(row => row.content.title === 'Paso de coordinación ficticio'), false);
    await owner.setViewportSize({ width: 390, height: 920 });
    await capture(owner, '03-nuevo-borrador-y-dificultades.png');

    await operator.goto(origin + '/admin/academy/practicar', { waitUntil: 'domcontentloaded' });
    await operator.getByRole('link', { name: 'Evaluaciones de procedimientos vigentes' }).click();
    await operator.locator('summary').filter({ hasText: content.title }).waitFor();
    console.log('Academy: actualización segura de originales sin aprobación, borrador personalizado, asignación, dificultades privadas y lectura/evaluación en móvil verificados. ' + output);
} catch (error) {
    console.error(error);
    console.error(logs);
    process.exitCode = 1;
} finally {
    await browser?.close();
    frontend.kill();
    await finish();
}
