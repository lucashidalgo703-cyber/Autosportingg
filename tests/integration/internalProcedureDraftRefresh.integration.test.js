import assert from 'node:assert/strict';
import { boot } from './harness.js';
import { procedureCatalog, procedureKey, procedureSections } from '../../src/lib/academy/internalProcedures.js';
import { initialProcedureContent } from '../../src/lib/academy/procedureDraftContent.js';
import { legacyInitialProcedureContent } from '../../src/lib/academy/legacyProcedureDraftContent.js';

const { call, test, finish, makeToken } = await boot();
const { InternalProcedure, ProcedureReading } = await import('../../src/models/InternalProcedure.js');
const api = '/api/admin/academy/procedures';
const seller = makeToken('ventas'), registry = makeToken('gestoria_contabilidad'), admin = makeToken('admin');
const entries = Object.entries(procedureCatalog).flatMap(([group, titles]) => titles.map((title, index) =>
    ({ id: procedureKey(group, index), group, index, title })));
const center = async token => (await call('GET', api + '?view=manage', null, token)).json;
async function originals() {
    await InternalProcedure.deleteMany({}); // boot() always uses disposable in-memory MongoDB.
    await InternalProcedure.insertMany(entries.map(({ id, group, index }) => ({ _id: id, group,
        revision: id === 'admin-1' ? 1 : 0, versions: [{ number: 1, state: 'draft',
            content: legacyInitialProcedureContent(group, index), changeNote: 'Borrador inicial' }] })));
}

await test('los 43 textos corregidos cumplen el editor y quedan privados y sin aprobación', async () => {
    assert.equal((await call('POST', api + '/seed', {})).json.inserted, 43);
    for (const { id, group, index, title } of entries) {
        const content = initialProcedureContent(group, index);
        assert.equal(content.title, title);
        assert.ok(content.objective.length > 0 && content.objective.length <= 1000, id);
        assert.ok(content.responsible.length > 0 && content.responsible.length <= 120, id);
        assert.doesNotMatch(content.responsible, /a confirmar/i, id);
        for (const field of Object.keys(procedureSections)) {
            assert.ok(Array.isArray(content[field]) && content[field].length > 0 && content[field].length <= 20, `${id}:${field}`);
            assert.ok(content[field].every(line => typeof line === 'string' && line.trim() && line.length <= 650), `${id}:${field}`);
        }
        // Actual workflow validation, without approving or publishing anything.
        assert.equal((await call('POST', `${api}/${id}/workflow`, { action: 'submit', revision: 0,
            note: 'Validación de esquema con datos ficticios' })).status, 200, id);
    }
    assert.deepEqual((await call('GET', api, null, seller)).json.rows, []);
    assert.equal(await ProcedureReading.countDocuments(), 0);
    assert.equal(await InternalProcedure.countDocuments({ 'versions.state': { $in: ['approved', 'current'] } }), 0);
    const independent = initialProcedureContent('sales', 0);
    independent.steps[0] = 'No compartir referencias mutables';
    assert.notEqual(initialProcedureContent('sales', 0).steps[0], independent.steps[0]);
});

await test('sólo el propietario puede actualizar y ver el diagnóstico de originales', async () => {
    await originals();
    for (const token of [seller, registry, admin]) {
        assert.equal((await call('POST', api + '/refresh-originals', {}, token)).status, 403);
        assert.equal((await center(token)).draftRefresh, undefined);
    }
    assert.equal((await call('POST', api + '/refresh-originals', {}, '')).status, 401);
    assert.equal((await center()).draftRefresh.eligible, 43);
    assert.equal((await call('POST', api + '/seed', {})).json.inserted, 0);
    assert.equal((await center()).draftRefresh.eligible, 43, 'Cargar no actualiza los borradores existentes');
});

await test('actualiza los 43 originales una vez con auditoría y mantiene Borrador', async () => {
    const first = await call('POST', api + '/refresh-originals', {});
    assert.equal(first.status, 200);
    assert.deepEqual(first.json, { refreshed: 43, alreadyCorrected: 0, skipped: [] });
    const snapshot = await InternalProcedure.find().sort('_id').lean();
    for (const doc of snapshot) {
        const entry = entries.find(item => item.id === doc._id), version = doc.versions[0];
        assert.equal(doc.versions.length, 1);
        assert.equal(version.state, 'draft');
        assert.equal(doc.revision, doc._id === 'admin-1' ? 2 : 1);
        assert.deepEqual(version.content, initialProcedureContent(entry.group, entry.index));
        assert.equal(version.history.length, 1);
        assert.equal(version.history[0].action, 'refresh-draft');
        assert.ok(version.history[0].by && version.changedBy);
        for (const field of ['validatedAt', 'approvedAt', 'publishedAt', 'assignedAt']) assert.ok(!version[field], field);
        assert.equal(version.assignedEmployees.length, 0);
    }
    assert.deepEqual((await call('POST', api + '/refresh-originals', {})).json,
        { refreshed: 0, alreadyCorrected: 43, skipped: [] });
    assert.deepEqual(await InternalProcedure.find().sort('_id').lean(), snapshot);
    assert.deepEqual((await center()).draftRefresh, { eligible: 0, corrected: 43, skipped: [] });
    assert.deepEqual((await call('GET', api, null, seller)).json.rows, []);
    assert.equal((await center(registry)).managed.length, 0);
});

await test('conserva ediciones, historial, revisiones técnicas, asignaciones y todos los estados protegidos', async () => {
    await originals();
    const changes = {
        'sales-1': { 'versions.0.content.objective': 'Edición propia que se conserva' },
        'sales-2': { 'versions.0.history': [{ action: 'edit', note: 'Mismo texto después de editar' }] },
        'sales-3': { 'versions.0.state': 'pending' },
        'sales-4': { 'versions.0.state': 'approved', 'versions.0.approvedBy': 'test-owner' },
        'sales-5': { 'versions.0.state': 'current' },
        'sales-6': { 'versions.1': { number: 2, state: 'draft', content: initialProcedureContent('sales', 5) } },
        'registry-1': { 'versions.0.validatedAt': new Date(), 'versions.0.validatedBy': 'test-registry' },
        'content-1': { 'versions.0.assignedEmployees': ['test-employee'] },
        'content-2': { 'versions.0.state': 'archived' },
        'content-3': { 'versions.0.content.quiz': { question: 'Pregunta propia', options: ['A', 'B'], correct: 0 } },
        'admin-1': { 'versions.0.content.objective': '', 'versions.0.content.responsible': '' }
    };
    for (const [id, patch] of Object.entries(changes)) await InternalProcedure.updateOne({ _id: id }, { $set: patch });
    const customId = 'sales-custom-11111111-1111-4111-8111-111111111111';
    await InternalProcedure.create({ _id: customId, group: 'sales', versions: [{ number: 1, state: 'draft',
        content: legacyInitialProcedureContent('sales', 0) }] });
    const protectedIds = [...Object.keys(changes), customId];
    const before = await InternalProcedure.find({ _id: { $in: protectedIds } }).sort('_id').lean();
    const result = (await call('POST', api + '/refresh-originals', {})).json;
    assert.equal(result.refreshed, 43 - Object.keys(changes).length);
    assert.equal(result.skipped.length, Object.keys(changes).length);
    assert.deepEqual(new Set(result.skipped.map(item => item.id)), new Set(Object.keys(changes)));
    assert.deepEqual(await InternalProcedure.find({ _id: { $in: protectedIds } }).sort('_id').lean(), before);
});

await test('dos solicitudes simultáneas no duplican la actualización ni el historial', async () => {
    await originals();
    const results = await Promise.all([call('POST', api + '/refresh-originals', {}), call('POST', api + '/refresh-originals', {})]);
    assert.ok(results.every(result => result.status === 200));
    assert.equal(results.reduce((sum, result) => sum + result.json.refreshed, 0), 43);
    for (const doc of await InternalProcedure.find().lean()) {
        assert.equal(doc.revision, doc._id === 'admin-1' ? 2 : 1);
        assert.equal(doc.versions[0].history.length, 1);
        assert.equal(doc.versions[0].state, 'draft');
    }
});

for (const action of ['edit', 'submit']) await test(`la acción ${action} concurrente se conserva y se informa el conflicto`, async () => {
    await originals();
    let entered, release;
    const reached = new Promise(resolve => { entered = resolve; });
    const barrier = new Promise(resolve => { release = resolve; });
    const originalUpdate = InternalProcedure.updateOne;
    InternalProcedure.updateOne = async function(filter, update, ...rest) {
        if (filter._id === 'sales-1' && update.$set?.['versions.0.content']) { entered(); await barrier; }
        return originalUpdate.call(this, filter, update, ...rest);
    };
    let pending;
    try {
        pending = call('POST', api + '/refresh-originals', {});
        await reached;
        const content = initialProcedureContent('sales', 0);
        content.objective = 'Edición del propietario durante la actualización';
        const edited = await call('POST', api + '/sales-1/workflow', { action, revision: 0,
            note: 'Cambio concurrente de prueba', ...(action === 'edit' ? { content } : {}) });
        assert.equal(edited.status, 200);
        release();
        const result = await pending;
        assert.equal(result.json.refreshed, 42);
        assert.equal(result.json.skipped[0].id, 'sales-1');
        const saved = await InternalProcedure.findById('sales-1').lean();
        assert.equal(saved.versions[0].content.objective, action === 'edit' ? content.objective : legacyInitialProcedureContent('sales', 0).objective);
        assert.equal(saved.versions[0].state, action === 'edit' ? 'draft' : 'pending');
        assert.deepEqual(saved.versions[0].history.map(entry => entry.action), [action]);
    } finally {
        release();
        if (pending) await pending;
        InternalProcedure.updateOne = originalUpdate;
    }
});
await finish();
