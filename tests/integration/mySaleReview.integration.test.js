import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { commissionSummary } from '../../src/utils/mySaleCommission.js';

const env = await bootIsolatedReplica({ initializeModels: ['AdminUser', 'LoginSession', 'Account', 'Sale', 'Transaction', 'FixedExpense', 'Settlement', 'Installment'] });
try {
    const { seedSellerAccess } = await import('../fixtures/sellerAccessFixtures.js');
    const fixture = await seedSellerAccess(env.models);
    const owner = fixture.users[1];
    const [direct, other, legacy] = fixture.sales;
    const { Sale, FixedExpense, Account, Transaction } = env.models;
    await Sale.updateOne({ _id: direct._id }, { assignedTo: owner._id, salesperson: owner.name, status: 'entregada' });
    await Sale.updateOne({ _id: legacy._id }, { salesperson: owner.name });
    await Sale.updateOne({ _id: other._id }, { salesperson: owner.name });
    const account = await Account.create({ name: 'EFECTIVO ARS', balance: 250000, currency: 'ARS' });
    await FixedExpense.create({ name: 'Alquiler QA', amount: 200000, currency: 'ARS', startPeriod: '2020-01' });
    await Transaction.collection.insertMany([
        { accountId: account._id, saleId: direct._id, amount: 20000000, currency: 'ARS', status: 'activo', type: 'Ingreso' },
        { accountId: account._id, amount: 45000, currency: 'ARS', status: 'activo', type: 'Egreso', date: new Date(), category: 'Comisiones', beneficiary: owner.name }
    ]);
    const snapshot = () => Promise.all([Account, Transaction, FixedExpense, Sale].map(m => m.find().sort('_id').lean()));
    const before = await snapshot();
    const get = (index, scope = '?scope=commission-review') => env.call('GET', '/api/admin/sales' + scope, undefined, fixture.sessions[index].token);
    for (const index of [0, 2]) assert.equal((await get(index)).status, 403);
    assert(Array.isArray((await get(2, '')).json));
    assert.equal((await get(1, '?scope=commission-review&status=entregada')).status, 400);
    const { status, json } = await get(1);
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(json.review.rows).sort(), [String(legacy._id), String(direct._id)].sort());
    assert.equal(json.review.rows[direct._id].cash, 20000000);
    assert.equal(json.review.advances[0].amount, 45000);
    assert.equal(json.review.liquidity[0].ceiling, 0);
    const filtered = json.sales.filter(s => json.review.rows[s._id]);
    assert.equal(commissionSummary(filtered, 'agency', 5, json.sales, json.review).totals.ARS, 600000);
    assert.deepEqual((await get(1)).json.review, json.review);
    assert.deepEqual(await snapshot(), before);

    if (process.env.LOCAL_REVIEW_PORT) {
        const base = 'http://127.0.0.1:' + Number(process.env.LOCAL_REVIEW_PORT);
        const browser = await (await import('playwright')).chromium.launch({ channel: 'chrome', headless: true });
        try {
            for (const width of [360, 768, 1366]) {
                const page = await browser.newPage({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
                const errors = [];
                page.on('pageerror', e => errors.push(e.message));
                await page.addInitScript(({ token, id }) => {
                    localStorage.setItem('token', token);
                    localStorage.setItem('autosporting_tour_seen_' + id, 'true');
                }, { token: fixture.sessions[1].token, id: String(owner._id) });
                await page.route('**/*', async route => {
                    const req = route.request(), url = new URL(req.url());
                    if (url.origin !== base) return route.abort();
                    if (!url.pathname.startsWith('/api/')) return route.continue();
                    if (req.method() !== 'GET') return route.abort();
                    if (!['/api/admin/sales', '/api/admin/reservations', '/api/admin/auth/me', '/api/admin/team-goals/progress'].includes(url.pathname)) {
                        return route.fulfill({ json: [] });
                    }
                    const response = await env.call('GET', url.pathname + url.search, undefined, fixture.sessions[1].token);
                    await route.fulfill({ status: response.status, json: response.json });
                });
                page.setDefaultTimeout(12000);
                await page.goto(base + '/admin/mis-ventas', { waitUntil: 'domcontentloaded' });
                const dashboard = page.getByRole('region', { name: 'Histórico de ventas' });
                await dashboard.getByText('ARS 600.000', { exact: true }).first().waitFor();
                const visible = await dashboard.innerText();
                // The second sale is confirmed but still in progress.
                assert.match(visible, /1 venta cerrada/);
                assert.match(visible, /1 en curso/);
                assert.match(visible, /ARS 20\.000\.000/);
                assert.doesNotMatch(visible, /ARS 42\.000\.000/);
                const hasVisibleBar = await dashboard.getByRole('group', { name: 'Ventas por mes' })
                    .locator('button span[style]').evaluateAll(bars => bars.some(bar =>
                        bar.getBoundingClientRect().height > 2 && getComputedStyle(bar).backgroundColor !== 'rgba(0, 0, 0, 0)'));
                assert(hasVisibleBar);
                assert.match(visible, /ARS 45\.000/);
                assert.match(visible, /ARS 555\.000/);
                assert.doesNotMatch(visible, /Equipo A|Consignador Estrella|Meta fija/);
                assert(await dashboard.evaluate(el => el.scrollWidth <= el.clientWidth));
                await page.getByText(/Ver cálculo y simular comisión/).click();
                const section = page.locator('section[aria-label="Simulación de comisiones"]');
                await section.getByText('ARS 600.000', { exact: true }).first().waitFor();
                assert.match(await section.innerText(), /45.000/);
                assert.match(await section.innerText(), /ARS 555.000/);
                assert(await section.evaluate(el => el.scrollWidth <= el.clientWidth));
                assert(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth));
                await section.locator('input').fill('2,5');
                await section.getByText('ARS 300.000', { exact: true }).first().waitFor();
                assert.equal(await dashboard.innerText(), visible);
                await page.locator('input[placeholder*="Comprador"]:visible').first().fill('histórica');
                await section.getByText('ARS 175.000', { exact: true }).first().waitFor();
                assert.doesNotMatch(await section.innerText(), /después de anticipos/);
                await page.locator('summary:visible').filter({ hasText: 'Otras revisiones' }).first().click();
                await page.locator('details[open]:visible').getByText('Falta respaldo del cobro', { exact: true }).first().waitFor();
                assert.equal(await dashboard.innerText(), visible);
                assert.deepEqual(errors, []);
                console.log('Mis Ventas OK', width);
                await page.unrouteAll({ behavior: 'wait' });
                await page.close();
            }
        } finally { await browser.close(); }
    }
    assert.deepEqual(await snapshot(), before);
    // In this isolated replica a sale with a different assigned seller has the
    // owner's display name. It may close a trade, but never earn a second fee.
    const rawLegacy = await Sale.collection.findOne({ _id: legacy._id });
    await Sale.collection.updateOne({ _id: legacy._id }, { $set: {
        tradeIns: [{ linkedStockCarId: other.vehicleId, estimatedValue: legacy.salePrice, currency: 'ARS' }],
        tradeInTotalAmount: legacy.salePrice, paymentMethod: 'permuta'
    } });
    const chain = async (state, group) => {
        const snapshotBefore = await snapshot();
        const { json: data } = await get(1);
        assert.deepEqual(data.review.linkedCollections, { [other._id]: state });
        assert(!data.review.rows[other._id]);
        const own = data.sales.filter(s => data.review.rows[s._id]);
        const summary = commissionSummary(own, 'agency', 5, data.sales, data.review);
        assert.equal(summary.rows.get(String(legacy._id)).group, group);
        assert.equal(summary.rows.size, 2);
        assert.equal(summary.afterAdvances.ARS, 555000);
        assert.deepEqual(await snapshot(), snapshotBefore);
    };
    await chain('review', 'Permuta en revisión');
    const resaleReceipt = await Transaction.collection.insertOne({ accountId: account._id, saleId: other._id,
        amount: other.salePrice, currency: 'ARS', status: 'activo', type: 'Ingreso' });
    await chain('collected', 'Permuta cobrada');
    await Transaction.collection.updateOne({ _id: resaleReceipt.insertedId }, { $set: { status: 'anulado' } });
    await chain('review', 'Permuta en revisión');
    await Transaction.collection.deleteOne({ _id: resaleReceipt.insertedId });
    await Sale.collection.replaceOne({ _id: legacy._id }, rawLegacy);
    assert.deepEqual(await snapshot(), before);

    const { importOwnerCommissions } = await import('../../scripts/import-owner-commissions.js');
    const config = Sale.db.db.collection('ownerCommissionReviews');
    const input = {
        version: 1, asOf: '2026-01-01', supplements: [], ignoredPayments: [], exclude: [],
        lines: filtered.map(s => ({ saleId: s._id, vehicleId: s.vehicleId._id, label: s.vehicleId.name,
            price: s.salePrice, currency: 'ARS', cost: 14000000, share: 100, expenses: 1000000,
            bookExpenses: 1000000, bookTrade: 0, trades: [], confirmed: true, note: 'Confirmado en prueba' })),
        advance: { ...json.review.advances[0], accountId: String(account._id) },
        expected: { count: 2, totals: { ARS: 600000 }, net: { ARS: 555000 },
            groups: { 'Cobro respaldado': { ARS: 600000 } }, allocation: { ARS: { backed: 555000, waiting: 0 } } }
    };
    const dry = await importOwnerCommissions(input);
    assert.equal(dry.state, 'simulación');
    await assert.rejects(importOwnerCommissions(input, 'incorrecta'));
    assert.equal(await config.countDocuments(), 0);
    assert.equal((await importOwnerCommissions(input, dry.digest)).state, 'conciliación guardada');
    assert.equal((await importOwnerCommissions(input, dry.digest)).state, 'sin cambios');
    assert.equal(await config.countDocuments(), 1);
    assert.equal((await get(1)).json.review.rows[direct._id].confirmed, true);
    assert.deepEqual(await snapshot(), before);
    console.log('API Mis Ventas, permisos, totales, importación repetible y lectura sin cambios OK');
} finally { await env.stop(); }
