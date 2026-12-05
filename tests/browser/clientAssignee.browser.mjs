// Real client forms against disposable loopback Next/Express/MongoDB only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { bootIsolatedReplica } from '../integration/isolatedReplicaHarness.js';

const host = '127.0.0.1';
const port = Number(process.env.CLIENT_ASSIGNEE_QA_PORT || 3212);
const base = `http://${host}:${port}`;
const output = path.resolve(process.env.CLIENT_ASSIGNEE_QA_OUTPUT || '../client-assignee-browser-qa');
const assigneeLabel = 'Vendedor asignado al cliente';
const usersEndpoint = '/api/admin/users/active';
fs.mkdirSync(output, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
console.log('Starting disposable client-assignee browser environment...');
const env = await bootIsolatedReplica({ listen: false });
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, options) => {
    assert.match(String(input?.url || input), /^http:\/\/(?:127\.0\.0\.1|localhost):/, 'Only disposable loopback services may be contacted');
    return originalFetch(input, options);
};
let nextApp, server, browser, failure, passed = 0;
const contexts = [], pages = [], browserErrors = [];
const test = async (name, callback) => { await callback(); console.log(`ok ${++passed} - ${name}`); };
const isResponse = (method, route) => response => new URL(response.url()).pathname === route && response.request().method() === method;
const idOf = value => String(value?._id || value || '');

try {
    const { seedMobileCrm } = await import('../fixtures/mobileCrmFixtures.js');
    const fixture = await seedMobileCrm(env.models);
    // Lucas is intentionally an owner, proving the dropdown is not limited to the ventas role.
    const lucas = await env.models.AdminUser.create({ name: 'Lucas Hidalgo QA', email: 'lucas@example.test',
        passwordHash: fixture.users[0].passwordHash, role: 'owner', active: true });
    const { createLoginSession } = await import('../../src/services/authSessionService.js');
    const ownerSession = await createLoginSession(lucas);
    const inactive = await env.models.AdminUser.create({ name: 'Responsable inactivo QA', email: 'inactivo@example.test',
        passwordHash: fixture.users[0].passwordHash, role: 'admin', active: false });
    console.log('Synthetic identities created. Preparing Next...');
    process.env.NODE_ENV = 'development';
    process.env.NEXT_PUBLIC_API_URL = base;
    process.env.NEXT_PUBLIC_BASE_URL = base;
    delete process.env.TURBOPACK;
    delete process.env.IS_TURBOPACK_TEST;
    const next = (await import('next')).default;
    nextApp = next({ dev: true, webpack: true, hostname: host, port, conf: { distDir: '.next-client-assignee-qa' } });
    await nextApp.prepare();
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
        const form = page.locator('#client-form');
        await form.getByLabel(assigneeLabel, { exact: true }).scrollIntoViewIfNeeded();
        await page.evaluate(() => document.fonts.ready);
        await page.addStyleTag({ content: 'nextjs-portal{display:none!important;}' });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), true, 'No document horizontal overflow');
        assert.equal(await form.evaluate(element => element.scrollWidth <= element.clientWidth + 2), true, 'No form horizontal overflow');
        await page.screenshot({ path: path.join(output, name), fullPage: false });
    }
    async function gotoClient(page, client) {
        const loaded = page.waitForResponse(isResponse('GET', `/api/admin/clients/${client._id}`), { timeout: 180000 });
        await page.goto(base + `/admin/clientes/${client._id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
        assert.equal((await loaded).status(), 200);
        await page.getByRole('heading', { level: 1, name: client.fullName, exact: true }).waitFor();
    }
    async function openEdit(page) {
        await page.getByRole('button', { name: 'Editar', exact: true }).click();
        const form = page.locator('#client-form');
        await form.waitFor({ state: 'visible' });
        return form;
    }
    async function waitForAssignee(page, expected) {
        await page.waitForFunction(value => document.querySelector('#client-form select[name="assignedTo"]')?.value === value, expected);
    }
    async function saveEdit(page, client, expectedAssignee) {
        const saved = page.waitForResponse(isResponse('PATCH', `/api/admin/clients/${client._id}`));
        await page.getByRole('button', { name: 'Guardar Cliente', exact: true }).click();
        const response = await saved;
        assert.equal(response.status(), 200, JSON.stringify(await response.json()));
        assert.equal(response.request().postDataJSON().assignedTo, expectedAssignee);
        await page.locator('#client-form').waitFor({ state: 'hidden' });
        const persisted = await env.models.Client.findById(client._id).lean();
        assert.equal(idOf(persisted.assignedTo), expectedAssignee);
        return persisted;
    }

    for (const width of [1440, 390]) {
        const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 1000 }, reducedMotion: 'reduce' });
        contexts.push(context);
        await context.route('**/*', route => new URL(route.request().url()).hostname === host ? route.continue() : route.abort());
        await context.addInitScript(({ token, id }) => {
            localStorage.setItem('token', token);
            localStorage.setItem('autosporting_tour_seen_' + id, 'true');
        }, { token: ownerSession.token, id: String(lucas._id) });
        const page = await context.newPage();
        pages.push(page);
        page.setDefaultTimeout(45000);
        page.on('pageerror', error => browserErrors.push(error.message));
        const client = await env.models.Client.create({ firstName: `Cliente QA ${width}`, lastName: 'Asignación',
            fullName: `Cliente QA ${width} Asignación`, email: `asignacion-${width}@example.test`, assignedTo: fixture.users[1]._id });
        await gotoClient(page, client);

        await test(`${width}px: assign active owner Lucas to an existing client, save the real ID and reopen`, async () => {
            let form = await openEdit(page);
            const assignee = form.getByLabel(assigneeLabel, { exact: true });
            await waitForAssignee(page, String(fixture.users[1]._id));
            await assignee.getByRole('option', { name: /Lucas Hidalgo QA/ }).waitFor({ state: 'attached' });
            assert.equal(await assignee.getAttribute('name'), 'assignedTo');
            assert.ok(await assignee.locator(`option[value="${fixture.users[1]._id}"]`).count(), 'Active salespeople also appear');
            assert.equal(await assignee.locator('option[value="vendedor1"]').count(), 0);
            await assignee.selectOption(String(lucas._id));
            await capture(page, `${width}-lucas-seleccionado.png`);
            await saveEdit(page, client, String(lucas._id));
            await gotoClient(page, client);
            form = await openEdit(page);
            await waitForAssignee(page, String(lucas._id));
            await form.getByLabel(assigneeLabel, { exact: true }).getByRole('option', { name: /Lucas Hidalgo QA/ }).waitFor({ state: 'attached' });
            await capture(page, `${width}-lucas-persistido-reabierto.png`);
            await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
        });

        await test(`${width}px: a temporary users-list error preserves the current assignment and retry recovers`, async () => {
            let shouldFail = true;
            const handler = route => shouldFail
                ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Servicio de usuarios temporalmente no disponible.' }) })
                : route.continue();
            await context.route('**' + usersEndpoint, handler);
            const form = await openEdit(page);
            const retry = form.getByRole('button', { name: 'Reintentar carga de vendedores', exact: true });
            await retry.waitFor();
            await form.getByRole('alert').getByText('No se pudieron cargar los vendedores. Reintentá para elegir uno.', { exact: true }).waitFor();
            await waitForAssignee(page, String(lucas._id));
            await capture(page, `${width}-error-opciones-conserva-asignacion.png`);
            shouldFail = false;
            const retried = page.waitForResponse(isResponse('GET', usersEndpoint));
            await retry.click();
            assert.equal((await retried).status(), 200);
            const assignee = form.getByLabel(assigneeLabel, { exact: true });
            await assignee.getByRole('option', { name: /Lucas Hidalgo QA/ }).waitFor({ state: 'attached' });
            await waitForAssignee(page, String(lucas._id));
            await form.getByLabel('Notas internas', { exact: true }).fill(`Asignación conservada después de reintentar ${width}.`);
            await saveEdit(page, client, String(lucas._id));
            await context.unroute('**' + usersEndpoint, handler);
        });

        await test(`${width}px: a newly created client persists Lucas as its assigned seller`, async () => {
            await page.goto(base + '/admin/clientes', { waitUntil: 'domcontentloaded', timeout: 180000 });
            await page.getByRole('heading', { level: 1, name: 'Clientes', exact: true }).waitFor();
            await page.getByRole('button', { name: 'Nuevo Cliente', exact: true }).click();
            const form = page.locator('#client-form');
            await form.getByLabel('Nombre del cliente', { exact: true }).fill(`Alta QA ${width}`);
            await form.locator('input[name="email"]').fill(`alta-lucas-${width}@example.test`);
            await form.getByLabel(assigneeLabel, { exact: true }).selectOption(String(lucas._id));
            await capture(page, `${width}-nuevo-cliente-lucas.png`);
            const saved = page.waitForResponse(isResponse('POST', '/api/admin/clients'));
            await page.getByRole('button', { name: 'Guardar Cliente', exact: true }).click();
            const response = await saved;
            assert.equal(response.status(), 201, JSON.stringify(await response.json()));
            assert.equal(response.request().postDataJSON().assignedTo, String(lucas._id));
            await form.waitFor({ state: 'hidden' });
            const persisted = await env.models.Client.findOne({ email: `alta-lucas-${width}@example.test` }).lean();
            assert.ok(persisted);
            assert.equal(idOf(persisted.assignedTo), String(lucas._id));
        });
    }

    await test('an inactive current assignee remains selected and is preserved when saving other client data', async () => {
        const page = pages[0];
        const client = await env.models.Client.create({ firstName: 'Cliente QA', lastName: 'Responsable inactivo',
            fullName: 'Cliente QA Responsable inactivo', email: 'conservar-inactivo@example.test', assignedTo: inactive._id });
        await gotoClient(page, client);
        const form = await openEdit(page);
        await form.getByLabel(assigneeLabel, { exact: true }).getByRole('option', { name: /Lucas Hidalgo QA/ }).waitFor({ state: 'attached' });
        await waitForAssignee(page, String(inactive._id));
        assert.equal(await form.getByLabel(assigneeLabel, { exact: true }).locator(`option[value="${inactive._id}"]`).count(), 1);
        await form.getByLabel('Notas internas', { exact: true }).fill('Conservar el responsable inactivo actual.');
        await capture(page, '1440-responsable-inactivo-conservado.png');
        await saveEdit(page, client, String(inactive._id));
    });
    assert.deepEqual(browserErrors, [], 'No uncaught browser errors');
    fs.writeFileSync(path.join(output, 'resultados.json'), JSON.stringify({ passed, desktop1440: true, mobile390: true,
        activeOwnerAndSalesUsers: true, existingClientAssignmentPersists: true, createClientAssignmentPersists: true,
        retryAfter503PreservesSelection: true, inactiveAssigneePreserved: true, loopbackOnly: true, checkedAt: new Date().toISOString() }, null, 2));
    console.log(`PASS: ${passed} isolated client-assignee browser groups.`);
} catch (error) {
    failure = error;
    console.error(error);
    for (const [index, page] of pages.entries()) await page.screenshot({ path: path.join(output, `fallo-${index}.png`), timeout: 10000 }).catch(() => {});
} finally {
    await browser?.close().catch(() => {});
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    if (nextApp) await Promise.race([nextApp.close().catch(() => {}), new Promise(resolve => setTimeout(resolve, 5000))]);
    globalThis.fetch = originalFetch;
    await env.stop();
}
process.exit(failure ? 1 : 0);
