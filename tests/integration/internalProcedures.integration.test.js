import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { boot } from './harness.js';
import { procedureSections } from '../../src/lib/academy/internalProcedures.js';

const { call, test, finish, makeToken, mongoose } = await boot();
const seller = makeToken('ventas'), registry = makeToken('gestoria_contabilidad'), admin = makeToken('admin');
const sellerId = JSON.parse(Buffer.from(seller.split('.')[1], 'base64url')).id;
const api = '/api/admin/academy/procedures';
const actions = (id, revision, action, input = {}, token) => call('POST', api + '/' + id + '/workflow',
    { revision, action, note: 'Dato ficticio para validar el circuito', ...input }, token);
const find = async (suffix = '', token) => (await call('GET', api + suffix, null, token)).json;
const lesson = (title, roles) => ({ title, roles, responsible: 'Responsable de prueba', objective: 'Verificar el registro ficticio.',
    ...Object.fromEntries(Object.keys(procedureSections).map(key => [key, ['Punto ficticio para la prueba.']])),
    quiz: { question: '¿Qué versión se consulta?', options: ['Una no aprobada', 'La vigente'], correct: 1 } });
const { InternalProcedure, ProcedureReading } = await import('../../src/models/InternalProcedure.js');
const { default: AdminUser } = await import('../../src/models/AdminUser.js');

await test('carga 43 fichas de redacción una sola vez y no expone ni publica borradores', async () => {
    assert.equal((await call('POST', api + '/seed', {}, seller)).status, 403);
    assert.equal((await call('POST', api + '/seed', {})).json.inserted, 43);
    assert.equal((await call('POST', api + '/seed', {})).json.inserted, 0);
    assert.deepEqual((await find('?q=registro&view=manage', seller)).rows, []);
    assert.equal((await find('?view=manage', seller)).managed, undefined);
    assert.equal((await find('?view=manage')).managed.length, 43);
    assert.equal((await actions('sales-9', 0, 'publish')).status, 409);
    const drafts = await InternalProcedure.find().lean();
    for (const doc of drafts) {
        assert.equal(doc.versions[0].state, 'draft');
        assert.ok(doc.versions[0].content.objective);
        for (const section of Object.keys(procedureSections)) assert.ok(doc.versions[0].content[section]?.length, doc._id + ':' + section);
    }
    assert.deepEqual((await find('', seller)).rows, []);
});

await test('propietario publica y asigna una versión, y la búsqueda usa contenido vigente y autorizado', async () => {
    const content = lesson('Registro de una reserva', ['ventas']);
    assert.equal((await actions('sales-9', 0, 'edit', { content })).status, 200);
    assert.equal((await actions('sales-9', 0, 'submit')).status, 409);
    assert.equal((await actions('sales-9', 1, 'submit')).status, 200);
    assert.equal((await actions('sales-9', 2, 'approve')).status, 200);
    assert.deepEqual((await find('?q=seña', seller)).rows, []);
    assert.equal((await actions('sales-9', 3, 'publish', { assign: true })).status, 200);
    const matches = await find('?context=ventas&q=' + encodeURIComponent('¿Cómo registro una seña?'), seller);
    assert.equal(matches.rows.length, 1);
    assert.equal(matches.rows[0].content.quiz.correct, undefined);
    assert.ok(matches.rows[0].assignedAt);
    assert.equal((await find('?q=reserva', admin)).rows.length, 0);
    assert.equal((await find('?q=segunda%20llave', seller)).rows.length, 0);
    const supervisor = await find('?view=manage');
    assert.equal(supervisor.summary.unread, 1);
    assert.equal(supervisor.pendingEmployees[0].id, sellerId);
});

await test('lectura, evaluación y comprensión se registran por separado e idempotentemente', async () => {
    const mark = (action, extra = {}) => call('POST', api + '/sales-9/reading', { version: 1, action, ...extra }, seller);
    assert.equal((await mark('understood')).status, 409);
    assert.equal((await mark('read')).status, 200);
    assert.equal((await mark('read')).status, 200);
    assert.equal(await ProcedureReading.countDocuments({ employeeId: sellerId }), 1);
    assert.equal((await mark('evaluate', { answer: 0 })).json.passed, false);
    assert.equal((await mark('understood')).status, 409);
    assert.equal((await mark('evaluate', { answer: 1 })).json.passed, true);
    assert.equal((await mark('understood')).status, 200);
    assert.equal((await mark('difficulty', { text: 'Falta aclarar un paso ficticio del ejemplo' })).status, 200);
    const overview = await find('?view=manage');
    assert.equal(overview.summary.unread, 0);
    assert.equal(overview.summary.understood, 1);
    assert.equal(overview.summary.difficulties, 1);
});

await test('Gestoría valida el contenido técnico, pero no lo aprueba ni lo hace vigente', async () => {
    assert.equal((await actions('registry-2', 0, 'edit', { content: lesson('Apertura de expediente', ['gestoria_contabilidad']) })).status, 200);
    assert.equal((await actions('registry-2', 1, 'submit')).status, 200);
    assert.equal((await actions('registry-2', 2, 'approve')).status, 409);
    assert.equal((await actions('registry-2', 2, 'validate', {}, seller)).status, 404);
    const review = await find('?view=manage', registry);
    assert.equal(review.managed.length, 1);
    assert.equal(review.managed[0].versions[0].content.quiz.correct, undefined);
    assert.equal((await actions('registry-2', 2, 'validate', {}, registry)).status, 200);
    assert.equal((await actions('registry-2', 3, 'approve', {}, registry)).status, 403);
    assert.equal((await actions('registry-2', 3, 'approve')).status, 200);
});

await test('una nueva versión conserva el historial y exige una lectura nueva', async () => {
    assert.equal((await actions('sales-9', 4, 'revise')).status, 200);
    assert.equal((await find('?q=reserva', seller)).rows[0].number, 1);
    assert.equal((await actions('sales-9', 5, 'submit')).status, 200);
    assert.equal((await actions('sales-9', 6, 'approve')).status, 200);
    assert.equal((await actions('sales-9', 7, 'publish', { assign: true })).status, 200);
    const row = (await find('?q=reserva', seller)).rows[0];
    assert.equal(row.number, 2);
    assert.equal(row.reading, null);
    const stored = await InternalProcedure.findById('sales-9').lean();
    assert.deepEqual(stored.versions.map(version => version.state), ['archived', 'current']);
    assert.deepEqual(stored.versions[0].history.map(entry => entry.action), ['edit', 'submit', 'approve', 'publish']);
    assert.equal(await ProcedureReading.countDocuments({ employeeId: sellerId, version: 1 }), 1);
});

await test('el propietario crea procedimientos fuera del catálogo sin duplicados ni publicaciones automáticas', async () => {
    const payload = { requestId: randomUUID(), group: 'sales', content: lesson('Coordinación de una consulta especial', ['ventas']), note: 'Procedimiento nuevo para revisión' };
    assert.equal((await call('POST', api, payload, seller)).status, 403);
    assert.equal((await call('POST', api, { ...payload, group: 'desconocido' })).status, 400);
    assert.equal((await call('POST', api, { ...payload, content: lesson('Rol incorrecto', ['contenido']) })).status, 400);
    const created = await call('POST', api, payload);
    assert.equal(created.status, 200);
    assert.equal(created.json.created, true);
    const id = created.json.id;
    assert.equal((await call('POST', api, payload)).json.created, false);
    assert.equal(await InternalProcedure.countDocuments({ _id: id }), 1);
    assert.equal((await call('POST', api, { ...payload, note: 'Contenido distinto con la misma solicitud' })).status, 409);
    assert.equal((await find('?q=especial', seller)).rows.length, 0);
    for (const [revision, action] of ['submit', 'approve', 'publish'].entries()) {
        assert.equal((await actions(id, revision, action)).status, 200);
    }
    assert.equal((await find('?q=especial', seller)).rows[0].id, id);
    for (const context of ['ventas', 'clientes', 'stock']) {
        assert.equal((await find('?context=' + context + '&q=especial', seller)).rows[0].id, id);
    }
    assert.equal((await find('?context=gestoria&q=especial', seller)).rows.length, 0);
    assert.equal((await find('?context=ventas&q=especial', registry)).rows.length, 0);
    const doc = await InternalProcedure.findById(id).lean();
    assert.deepEqual(doc.versions[0].history.map(item => item.action), ['create', 'submit', 'approve', 'publish']);
});

await test('asignar a personal nuevo conserva versiones y lecturas y excluye inactivos y otros roles', async () => {
    const newSeller = makeToken('ventas');
    const inactiveSeller = makeToken('ventas');
    const newId = JSON.parse(Buffer.from(newSeller.split('.')[1], 'base64url')).id;
    const inactiveId = JSON.parse(Buffer.from(inactiveSeller.split('.')[1], 'base64url')).id;
    await find('', newSeller); // Flush user fixtures before checking eligibility.
    await AdminUser.updateOne({ _id: inactiveId }, { $set: { active: false } });
    await call('POST', api + '/sales-9/reading', { version: 2, action: 'read' }, seller);
    const beforeReading = await ProcedureReading.findOne({ employeeId: sellerId, version: 2 }).lean();
    const doc = await InternalProcedure.findById('sales-9').lean();
    const current = doc.versions.find(version => version.state === 'current');
    assert.ok(!current.assignedEmployees.includes(newId));
    assert.equal((await actions('sales-9', doc.revision - 1, 'assign', { version: 2 })).status, 409);
    assert.equal((await actions('sales-9', doc.revision, 'assign', { version: 1 })).status, 409);
    assert.equal((await actions('sales-9', doc.revision, 'assign', { version: 2 }, seller)).status, 404);
    assert.equal((await actions('sales-9', doc.revision, 'assign', { version: 2 })).status, 200);
    const updated = await InternalProcedure.findById('sales-9').lean();
    const active = updated.versions.find(version => version.state === 'current');
    assert.ok(active.assignedEmployees.includes(newId));
    assert.ok(!active.assignedEmployees.includes(inactiveId));
    assert.equal(active.assignments.find(item => item.employeeId === newId).assignedBy.length > 0, true);
    assert.equal(active.number, 2);
    assert.equal(updated.versions.length, doc.versions.length);
    assert.equal((await actions('sales-9', updated.revision, 'assign', { version: 2 })).json.assigned, 0);
    assert.equal((await InternalProcedure.findById('sales-9').lean()).revision, updated.revision);
    const afterReading = await ProcedureReading.findOne({ employeeId: sellerId, version: 2 }).lean();
    assert.equal(String(afterReading.readAt), String(beforeReading.readAt));
    const assignedRow = (await find('?q=reserva', newSeller)).rows[0];
    assert.ok(assignedRow.assignedAt);
    assert.equal(assignedRow.reading, null);
});

await test('sólo el propietario consulta el texto de dificultades incluso de versiones archivadas', async () => {
    const overview = await find('?view=manage');
    const report = overview.difficulties.find(item => item.procedureId === 'sales-9' && item.version === 1);
    assert.equal(report.text, 'Falta aclarar un paso ficticio del ejemplo');
    assert.equal(report.employeeId, sellerId);
    assert.equal(report.current, false);
    assert.ok(report.recordedAt);
    assert.equal((await find('?view=manage', registry)).difficulties, undefined);
    assert.equal((await find('?view=manage', seller)).difficulties, undefined);
    assert.equal((await find('', seller)).difficulties, undefined);
});

await test('completar plantillas vacías es explícito y no sobrescribe borradores editados', async () => {
    await InternalProcedure.updateOne({ _id: 'content-1' }, { $set: { revision: 0, versions: [{ number: 1, state: 'draft',
        content: { title: 'Recepción de una nueva unidad', roles: ['contenido'], objective: '', responsible: '' } }] } });
    await InternalProcedure.updateOne({ _id: 'content-2' }, { $set: { 'versions.0.content.objective': 'Redacción propia que se debe conservar' } });
    assert.equal((await call('POST', api + '/seed', {})).json.completed, 0);
    assert.equal((await call('POST', api + '/seed', { fillEmpty: true }, seller)).status, 403);
    assert.equal((await call('POST', api + '/seed', { fillEmpty: true })).json.completed, 1);
    const completed = await InternalProcedure.findById('content-1').lean();
    assert.equal(completed.versions[0].state, 'draft');
    assert.ok(completed.versions[0].content.steps.length);
    assert.equal(completed.revision, 1);
    assert.equal((await InternalProcedure.findById('content-2').lean()).versions[0].content.objective, 'Redacción propia que se debe conservar');
    assert.equal((await call('POST', api + '/seed', { fillEmpty: true })).json.completed, 0);
    assert.equal((await InternalProcedure.findById('sales-9').lean()).versions.find(version => version.state === 'current').number, 2);
});
await finish();
