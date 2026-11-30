import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { boot } from './harness.js';
import { assessPrice, publicationControls, weeklyWindow, workingDeadline } from '../../src/utils/atlasPublicationQuality.js';
import { syncPublicationTasks } from '../../src/services/atlasPublicationQualityService.js';

const { call, test, finish, mongoose, makeToken, ownerId } = await boot();
const { default: Car } = await import('../../src/models/Car.js');
const { default: AdminUser } = await import('../../src/models/AdminUser.js');
const { default: CrmSettings } = await import('../../src/models/CrmSettings.js');
const { default: CrmTask } = await import('../../src/models/CrmTask.js');
const id = () => String(new mongoose.Types.ObjectId());
const first = id(), second = id(), content = id();
const seller = makeToken('ventas', first), otherSeller = makeToken('ventas', second), editor = makeToken('admin', content);
const path = '/api/admin/publication-quality';
const hours = { mondayToFriday: '09:00 - 18:00', saturday: 'Cerrado', sunday: 'Cerrado' };
await call('GET', path, null, editor);
await AdminUser.updateOne({ _id: content }, { $set: { permissions: ['publication.content.correct'] } });
await CrmSettings.create({ businessHours: hours });

const unit = await Car.create({ brand: 'Ficticia', name: 'Unidad Atlas 60', year: 2023, km: 42000,
    fuel: 'Nafta', condition: 'Usado', price: 20000000, currency: 'ARS', purchasePrice: 17000000 });
const vehicleId = String(unit._id);
const fetched = async token => {
    const result = await call('GET', path, null, token);
    assert.equal(result.status, 200, JSON.stringify(result.json));
    return result.json;
};

await test('Dirección ve los requisitos reales y el cron exige su autorización', async () => {
    const oldSecret = process.env.CRON_SECRET;
    const oldEnabled = process.env.AUTOSPORTING_ATLAS_PUBLICATION_SCHEDULE;
    try {
        delete process.env.CRON_SECRET;
        process.env.AUTOSPORTING_ATLAS_PUBLICATION_SCHEDULE = '0';
        let board = await fetched();
        assert.equal(board.readiness.scheduleConfigured, true);
        assert.equal(board.readiness.automaticEnabled, false);
        assert.equal(board.readiness.unassigned, 1);
        assert.equal((await fetched(seller)).readiness, undefined);
        const job = '/api/internal/jobs/publication-quality';
        assert.equal((await call('GET', job)).status, 503);
        process.env.CRON_SECRET = randomUUID();
        process.env.AUTOSPORTING_ATLAS_PUBLICATION_SCHEDULE = '1';
        board = await fetched();
        assert.equal(board.readiness.automaticEnabled, true);
        assert.equal(JSON.stringify(board).includes(process.env.CRON_SECRET), false);
        assert.equal((await call('GET', job)).status, 401);
        assert.equal((await call('GET', job, null, undefined, { Authorization: 'Bearer ' + process.env.CRON_SECRET })).status, 200);
        await CrmSettings.updateOne({}, { $set: { businessHours: { mondayToFriday: 'Cerrado', saturday: 'Cerrado', sunday: 'Cerrado' } } });
        assert.equal((await fetched()).readiness.scheduleConfigured, false);
    } finally {
        await CrmSettings.updateOne({}, { $set: { businessHours: hours } });
        if (oldSecret === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = oldSecret;
        if (oldEnabled === undefined) delete process.env.AUTOSPORTING_ATLAS_PUBLICATION_SCHEDULE;
        else process.env.AUTOSPORTING_ATLAS_PUBLICATION_SCHEDULE = oldEnabled;
    }
});

await test('respeta la jornada y el vencimiento del martes en horario argentino', async () => {
    assert.equal(workingDeadline(new Date('2026-11-27T17:00:00-03:00'), hours).toISOString(), '2026-12-02T17:00:00.000Z');
    const monday = new Date('2026-11-30T10:00:00-03:00');
    const window = weeklyWindow(monday, hours, { assignedAt: monday, cadence: 1 });
    assert.equal(window.key, '2026-11-30');
    assert.equal(window.dueDate.toISOString(), '2026-12-01T21:00:00.000Z');
});

let auditId, correctionId;
await test('asignar genera una sola tarea por evento y el vendedor ve únicamente sus unidades', async () => {
    const assignment = { carIds: [vehicleId], seller: first, correctionAssignee: content, segment: 'standard', cadence: 1, channels: ['mercadolibre'], ready: true };
    assert.equal((await call('POST', path + '/assign', assignment, seller)).status, 403);
    assert.equal((await call('POST', path + '/assign', assignment)).status, 200);
    assert.equal((await fetched()).readiness.unassigned, 0);
    await AdminUser.updateOne({ _id: first }, { $set: { active: false } });
    assert.equal((await fetched()).readiness.inactiveAssignments, 1);
    await AdminUser.updateOne({ _id: first }, { $set: { active: true } });
    const jobs = await Promise.all([call('POST', path + '/sync', {}), call('POST', path + '/sync', {})]);
    assert.ok(jobs.every(result => result.status === 200));
    const board = await fetched(seller);
    const intake = board.tasks.filter(task => task.publication.kind === 'intake');
    assert.equal(intake.length, 1);
    assert.equal(board.units.length, 1);
    assert.equal(board.units[0].purchasePrice, undefined);
    assert.equal(board.units[0].evaluation, undefined);
    assert.deepEqual((await fetched(otherSeller)).units, []);
    auditId = intake[0]._id;
    const legacy = await call('GET', '/api/admin/crm-tasks', null, otherSeller);
    assert.ok(legacy.json.every(task => task._id !== auditId));
    assert.equal((await call('PATCH', '/api/admin/crm-tasks/' + auditId, { status: 'completada' }, seller)).status, 403);
});

const checks = channels => publicationControls(channels).map(control => ({ key: control.key, status: 'correcto',
    ...(control.channel ? { url: 'https://example.test/aviso', observedState: 'activo',
        observedPrice: 20000000, observedCurrency: 'ARS', observedKm: 42000 } : {}) }));

await test('exige checklist completo y envía una corrección de fotos a Contenido', async () => {
    const board = await fetched(seller);
    const task = board.tasks.find(item => item._id === auditId);
    const target = path + '/tasks/' + auditId;
    assert.equal((await call('POST', target, { action: 'audit', revision: 0, checks: [] }, seller)).status, 400);
    assert.equal((await call('POST', target, { action: 'audit', revision: 0, checks: [] }, otherSeller)).status, 404);
    const values = checks(task.publication.channels);
    Object.assign(values.find(item => item.key === 'photos:0'), { status: 'error', issueChannel: 'web',
        issue: 'La foto principal es de otra unidad', proposal: 'Reemplazar con una foto de la unidad', evidence: 'https://example.test/captura' });
    const result = await call('POST', target, { action: 'audit', revision: 0, checks: values }, seller);
    assert.equal(result.status, 200, JSON.stringify(result.json));
    assert.equal(result.json.state, 'correction_requested');
    assert.equal((await call('POST', target, { action: 'audit', revision: 0, checks: values }, seller)).status, 409);
    const correction = (await fetched(editor)).tasks.find(item => item.publication.kind === 'correction');
    assert.equal(correction.publication.parentErrors[0].issue, 'La foto principal es de otra unidad');
    assert.equal(correction.assignedTo, content);
    correctionId = correction._id;
    assert.ok((await fetched()).academyExamples.some(item => item.control === 'photos:0'));
});

await test('Contenido registra evidencia y el vendedor vuelve a verificar la publicación', async () => {
    const payload = { action: 'correct', revision: 0, details: 'Imagen corregida en el ejemplo', evidence: 'https://example.test/corregida' };
    assert.equal((await call('POST', path + '/tasks/' + correctionId, payload, seller)).status, 404);
    const result = await call('POST', path + '/tasks/' + correctionId, payload, editor);
    assert.equal(result.status, 200, JSON.stringify(result.json));
    const task = (await fetched(seller)).tasks.find(item => item._id === auditId);
    assert.equal(task.publication.state, 'awaiting_recheck');
    const finishAudit = await call('POST', path + '/tasks/' + auditId, { action: 'audit', revision: task.publication.revision,
        checks: checks(task.publication.channels) }, seller);
    assert.equal(finishAudit.status, 200, JSON.stringify(finishAudit.json));
    const saved = await CrmTask.findById(auditId).select('+publication').lean();
    assert.equal(saved.status, 'completada');
    assert.deepEqual(saved.publication.history.map(event => event.action), ['audit', 'correct', 'audit']);
});

await test('la revisión y autorización queda auditada sin alterar el precio vigente', async () => {
    const route = path + '/vehicles/' + vehicleId + '/price-reviews';
    const input = { expectedPrice: unit.price, expectedCurrency: 'ARS', decision: 'maintain',
        reason: 'Mantener hasta contar con comparables suficientes', authorize: true, comparables: [] };
    assert.equal((await call('POST', route, input, seller)).status, 403);
    assert.equal((await call('POST', route, { ...input, expectedPrice: 1 })).status, 409);
    assert.equal((await call('POST', route, input)).status, 200);
    const updated = await Car.findById(vehicleId).lean();
    assert.equal(updated.price, unit.price);
    const view = (await fetched()).units.find(item => item.id === vehicleId);
    assert.equal(view.evaluation.lastPriceChange, null);
    assert.ok(view.evaluation.lastOwnerAuthorization);
    assert.equal(view.evaluation.reviewStatus, 'vigente');
    assert.equal(view.evaluation.marketStatus, 'insuficiente');
    assert.equal(view.reviews[0].reviewer, ownerId);
});

await test('no mezcla monedas, datos viejos ni equivalencias insuficientes', async () => {
    const now = new Date('2026-11-24T12:00:00-03:00');
    const sample = { createdAt: now, comparables: [
        { price: 18, currency: 'ARS', observedAt: now }, { price: 19, currency: 'ARS', observedAt: now },
        { price: 3, currency: 'USD', observedAt: now }, { price: 17, currency: 'ARS', observedAt: new Date('2026-11-01') }
    ] };
    assert.equal(assessPrice({ price: 22, currency: 'ARS' }, null, [sample], now).gap, null);
    sample.comparables.push({ price: 20, currency: 'ARS', observedAt: now });
    assert.equal(assessPrice({ price: 22, currency: 'ARS' }, null, [sample], now).gap, 15.79);
    const sync = await syncPublicationTasks(new Date('2026-11-29T12:00:00-03:00'), null, true);
    assert.deepEqual(sync, { created: 0, scheduleAvailable: true, outsideHours: true });
});

await test('crea una revisión por cambio auditado, permite vencimiento extraordinario y protege permisos de contenido', async () => {
    const clock = new Date();
    await Car.updateOne({ _id: vehicleId }, { $push: { auditLog: { action: 'ESTADO', field: 'status', oldValue: 'Disponible',
        newValue: 'Reservado', date: clock } }, $set: { status: 'Reservado' } });
    const changes = await Promise.all([syncPublicationTasks(clock), syncPublicationTasks(clock)]);
    assert.equal(changes.reduce((sum, entry) => sum + entry.created, 0), 1);
    assert.equal((await fetched(seller)).tasks.filter(task => task.publication.kind === 'status').length, 1);
    const action = path + '/vehicles/' + vehicleId + '/extra';
    assert.equal((await call('POST', action, { dueLocal: '2026-02-30T12:00' })).status, 400);
    assert.equal((await call('POST', action, {}, seller)).status, 403);
    assert.equal((await call('POST', action, {})).json.created, true);
    assert.equal((await call('POST', action, {})).json.created, false);
    const noGrant = await call('PATCH', '/api/admin/users/' + second, { permissions: ['publication.content.correct'] }, editor);
    assert.equal(noGrant.status, 403);
});
await finish();
