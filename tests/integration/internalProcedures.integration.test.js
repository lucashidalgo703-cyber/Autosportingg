import assert from 'node:assert/strict';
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

await test('carga 43 fichas de redacción una sola vez y no expone ni publica borradores', async () => {
    assert.equal((await call('POST', api + '/seed', {}, seller)).status, 403);
    assert.equal((await call('POST', api + '/seed', {})).json.inserted, 43);
    assert.equal((await call('POST', api + '/seed', {})).json.inserted, 0);
    assert.deepEqual((await find('?q=registro&view=manage', seller)).rows, []);
    assert.equal((await find('?view=manage', seller)).managed, undefined);
    assert.equal((await find('?view=manage')).managed.length, 43);
    assert.equal((await actions('sales-9', 0, 'publish')).status, 409);
    assert.equal((await actions('sales-9', 0, 'submit')).status, 400);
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
await finish();
