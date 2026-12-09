// Run from a local Next build without .env files: node tests/browser/complaintClient.browser.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { bootIsolatedReplica } from '../integration/isolatedReplicaHarness.js';
import { seedMobileCrm } from '../fixtures/mobileCrmFixtures.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const env = await bootIsolatedReplica({ listen: false });
let nextApp, browser, handlePage;
const server = http.createServer((req, res) => req.url.startsWith('/api/') ? env.app(req, res) : handlePage(req, res));

try {
    const { users, sessions, client } = await seedMobileCrm(env.models);
    // Put the target outside the initial 50 results.
    await env.models.Client.insertMany(Array.from({ length: 51 }, (_, n) => ({ fullName: 'Contacto ficticio ' + n })));

    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const origin = 'http://reclamos.test:' + port;
    nextApp = (await import('next')).default({ dev: false, hostname: '127.0.0.1', port });
    await nextApp.prepare();
    handlePage = nextApp.getRequestHandler();
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: [
        '--disable-background-networking', '--no-proxy-server',
        '--host-resolver-rules=MAP reclamos.test 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'
    ] });
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await context.addInitScript(({ id, token }) => {
        localStorage.setItem('token', token);
        localStorage.setItem('autosporting_tour_seen_' + id, 'true');
    }, { id: users[0].id, token: sessions[0].token });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(origin + '/admin/reclamos');
    const open = page.getByRole('button', { name: 'Nuevo Reclamo', exact: true });
    await open.click();
    const picker = page.getByRole('combobox', { name: 'Cliente', exact: true });
    await picker.click();
    const options = page.getByRole('listbox').getByRole('option');
    await options.first().waitFor();
    assert.equal(await options.count(), 50);
    assert.ok(!(await options.allTextContents()).some(text => text.includes(client.fullName)));
    const chooseClient = async () => {
        await picker.fill(client.fullName);
        await page.getByRole('option', { name: client.fullName, exact: false }).click();
        assert.equal(await picker.inputValue(), client.fullName);
    };
    await chooseClient();
    await page.getByRole('button', { name: 'Limpiar cliente seleccionado' }).click();
    assert.equal(await picker.inputValue(), '');
    await chooseClient();

    async function createComplaint(title) {
        await page.getByPlaceholder('Ej: Problema con documentación...').fill(title);
        await page.getByPlaceholder('Describe el problema del cliente...').fill('Descripción de prueba');
        const [response] = await Promise.all([
            page.waitForResponse(r => new URL(r.url()).pathname === '/api/admin/reclamos' && r.request().method() === 'POST'),
            page.getByRole('button', { name: 'Crear Reclamo', exact: true }).click()
        ]);
        assert.equal(response.status(), 201);
        await picker.waitFor({ state: 'detached' });
        return env.models.Complaint.findOne({ title }).lean();
    }
    const linked = await createComplaint('Revisión ficticia con cliente');
    assert.equal(String(linked.client), client.id);
    assert.equal(linked.saleId, null);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText(client.fullName, { exact: true }).waitFor();
    console.log('PASS lista inicial, búsqueda fuera de los primeros 50, selección y vínculo persistido al recargar.');
    await open.click();
    const withoutClient = await createComplaint('Revisión ficticia sin cliente');
    assert.equal(withoutClient.client, null);
    console.log('PASS alta de reclamo sin cliente.');
} finally {
    if (browser) await browser.close();
    if (server.listening) {
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
    }
    if (nextApp) await nextApp.close();
    await env.stop();
}
