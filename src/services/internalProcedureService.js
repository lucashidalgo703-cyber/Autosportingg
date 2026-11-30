import { InternalProcedure, ProcedureReading } from '../models/InternalProcedure.js';
import AdminUser from '../models/AdminUser.js';
import { createHash } from 'node:crypto';
import { initialProcedureContent } from '../lib/academy/procedureDraftContent.js';
import { originalDraftRefreshSummary } from './internalProcedureDraftRefreshService.js';
import { categories, procedureCatalog, procedureKey, procedureRoles, procedureRolesFor, procedureSections,
    contexts, contextGroups, rankProcedures } from '../lib/academy/internalProcedures.js';

const owner = user => user?.role === 'owner';
const actor = user => String(user?.id || user?.userId || user?._id || '');
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const requestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const validId = value => typeof value === 'string' && /^(sales|registry|admin|content)-(?:[1-9]\d?|custom-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(value);
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max + 1) : '';
const validateText = (value, max) => value.length > 0 && value.length <= max;
const technical = group => group === 'registry' || group === 'admin';
const reviewer = (user, group) => technical(group) && user?.role === 'gestoria_contabilidad';
const canRead = (user, version) => owner(user) || version.content.roles.some(role => procedureRolesFor(user).includes(role));
const publicVersion = version => {
    const { quiz, ...content } = version.content;
    return { number: version.number, state: version.state, approvedAt: version.approvedAt, assignedAt: version.assignedAt,
        content: { ...content, quiz: quiz ? { question: quiz.question, options: quiz.options } : null } };
};
const readingKey = (id, version, employee) => [id, version, employee].join(':');
const assignedAtFor = (version, employee) => version.assignments?.find(item => item.employeeId === String(employee))?.assignedAt || version.assignedAt;

function cleanContent(body, group) {
    const input = body?.content;
    if (!input || typeof input !== 'object' || !Array.isArray(input.roles) || !input.roles.length ||
        input.roles.some(role => !procedureRoles[group].includes(role))) fail(400, 'Elegí roles autorizados para esta categoría.');
    const clean = { roles: [...new Set(input.roles)] };
    for (const [key, maximum] of Object.entries({ title: 100, objective: 1000, responsible: 120 })) {
        clean[key] = text(input[key], maximum);
        if (!validateText(clean[key], maximum)) fail(400, 'Completá nombre, objetivo y responsable.');
    }
    for (const key of Object.keys(procedureSections)) {
        if (!Array.isArray(input[key]) || !input[key].length || input[key].length > 20) fail(400, 'Completá ' + procedureSections[key] + '.');
        clean[key] = input[key].map(item => text(item, 650));
        if (clean[key].some(item => !validateText(item, 650))) fail(400, 'Revisá ' + procedureSections[key] + '.');
    }
    if (input.quiz) {
        const { options, correct } = input.quiz;
        const question = text(input.quiz.question, 450);
        if (!validateText(question, 450) || !Array.isArray(options) || options.length < 2 || options.length > 5 ||
            options.some(option => !validateText(text(option, 250), 250)) ||
            !Number.isInteger(correct) || correct < 0 || correct >= options.length) fail(400, 'Revisá la evaluación breve.');
        clean.quiz = { question, options: options.map(option => text(option, 250)), correct };
    }
    return clean;
}

export async function seedProcedureDrafts(user, options = {}, now = new Date()) {
    if (!owner(user)) fail(403, 'Acción reservada al propietario.');
    let inserted = 0, completed = 0;
    for (const [group, list] of Object.entries(procedureCatalog)) {
        for (const [index, title] of list.entries()) {
            const id = procedureKey(group, index);
            const result = await InternalProcedure.updateOne({ _id: id }, { $setOnInsert: {
                group, revision: 0, versions: [{ number: 1, state: 'draft', content: initialProcedureContent(group, index),
                    changedAt: now, changedBy: actor(user), changeNote: 'Borrador operativo para revisión del área y del propietario' }]
            } }, { upsert: true, timestamps: false });
            inserted += result.upsertedCount;
            // Opt-in upgrade of untouched legacy empty templates only. Never replace edited content.
            if (options?.fillEmpty === true && !result.upsertedCount) {
                const upgrade = await InternalProcedure.updateOne({ _id: id, revision: 0,
                    'versions.1': { $exists: false }, 'versions.0.state': 'draft',
                    'versions.0.content': { title, roles: procedureRoles[group], objective: '', responsible: '' },
                    'versions.0.history.0': { $exists: false }
                }, { $set: { 'versions.0.content': initialProcedureContent(group, index),
                    'versions.0.changedAt': now, 'versions.0.changedBy': actor(user),
                    'versions.0.changeNote': 'Plantilla vacía completada como borrador operativo para revisión' }, $inc: { revision: 1 } });
                completed += upgrade.modifiedCount;
            }
        }
    }
    return { inserted, completed };
}

export async function createProcedure(body, user, now = new Date()) {
    if (!owner(user)) fail(403, 'Acción reservada al propietario.');
    if (!body || typeof body.group !== 'string' || !Object.hasOwn(categories, body.group) ||
        typeof body.requestId !== 'string' || !requestIdPattern.test(body.requestId)) fail(400, 'Categoría o solicitud inválida.');
    const content = cleanContent(body, body.group);
    const note = text(body.note, 800);
    if (!validateText(note, 800)) fail(400, 'Ingresá el motivo del alta.');
    const id = body.group + '-custom-' + body.requestId;
    const creationDigest = createHash('sha256').update(JSON.stringify({ group: body.group, content, note, by: actor(user) })).digest('hex');
    try {
        await InternalProcedure.create({ _id: id, group: body.group, revision: 0, creationDigest,
            versions: [{ number: 1, state: 'draft', content, changedAt: now, changedBy: actor(user), changeNote: note,
                history: [{ action: 'create', by: actor(user), date: now, note }] }] });
        return { id, revision: 0, created: true };
    } catch (error) {
        if (error.code !== 11000) throw error;
        const existing = await InternalProcedure.findById(id).select('+creationDigest').lean();
        if (existing?.creationDigest !== creationDigest) fail(409, 'La solicitud ya se usó con otro contenido. Actualizá la lista.');
        return { id, revision: existing.revision, created: false };
    }
}

export async function getProcedureCenter(user, query = {}) {
    const q = typeof query.q === 'string' ? query.q.trim().slice(0, 180) : '';
    const context = typeof query.context === 'string' && Object.hasOwn(contexts, query.context) ? contexts[query.context] : null;
    const docs = await InternalProcedure.find().lean();
    const readings = await ProcedureReading.find(owner(user) ? {} : { employeeId: actor(user) }).lean();
    const readMap = new Map(readings.map(row => [row._id, row]));
    const current = docs.flatMap(doc => {
        const version = doc.versions.find(item => item.state === 'current');
        const relatedCustom = context && doc._id.startsWith(doc.group + '-custom-') && contextGroups[query.context]?.includes(doc.group);
        if (!version || !canRead(user, version) || (context && !context.includes(doc._id) && !relatedCustom)) return [];
        const ownReading = readMap.get(readingKey(doc._id, version.number, actor(user)));
        return [{ id: doc._id, group: doc.group, ...publicVersion(version),
            assignedAt: version.assignedEmployees?.includes(actor(user)) ? assignedAtFor(version, actor(user)) : null, reading: ownReading ? {
            readAt: ownReading.readAt, understoodAt: ownReading.understoodAt, evaluatedAt: ownReading.evaluatedAt
        } : null }];
    });
    const response = { rows: rankProcedures(current, q), owner: owner(user), context: context ? query.context : null };
    if (query.view !== 'manage') return response;
    if (!owner(user) && !docs.some(doc => reviewer(user, doc.group))) return response;
    const managed = docs.flatMap(doc => {
        if (owner(user)) return [{ id: doc._id, group: doc.group, revision: doc.revision, versions: doc.versions }];
        if (!reviewer(user, doc.group)) return [];
        const pending = doc.versions.filter(version => version.state === 'pending');
        return pending.length ? [{ id: doc._id, group: doc.group, revision: doc.revision,
            versions: pending.map(version => ({ ...publicVersion(version), validatedAt: version.validatedAt })) }] : [];
    });
    if (!owner(user)) return { ...response, managed };
    const employees = await AdminUser.find({ active: { $ne: false }, role: { $ne: 'owner' } }).select('name role permissions').lean();
    const summary = { pendingApproval: 0, active: 0, assigned: 0, unread: 0, understood: 0, evaluated: 0, difficulties: 0 };
    const progress = [];
    const difficulties = [];
    const pendingByEmployee = new Map();
    for (const doc of managed) {
        summary.pendingApproval += doc.versions.filter(item => item.state === 'pending').length;
        const version = doc.versions.find(item => item.state === 'current');
        if (!version) continue;
        summary.active++;
        const selected = employees.filter(employee => canRead(employee, version));
        let unread = 0, understood = 0, evaluated = 0, difficultyCount = 0;
        for (const employee of selected) {
            const reading = readMap.get(readingKey(doc.id, version.number, employee._id));
            if (!reading?.readAt && version.assignedEmployees?.includes(String(employee._id))) {
                unread++;
                const id = String(employee._id);
                if (!pendingByEmployee.has(id)) pendingByEmployee.set(id, { id, name: employee.name, procedures: [] });
                pendingByEmployee.get(id).procedures.push({ title: version.content.title, version: version.number, assignedAt: assignedAtFor(version, id) });
            }
            if (reading?.understoodAt) understood++;
            if (reading?.evaluatedAt) evaluated++;
            difficultyCount += reading?.difficulties?.length || 0;
        }
        if (version.assignedAt) {
            summary.assigned += selected.filter(employee => version.assignedEmployees?.includes(String(employee._id))).length;
            summary.unread += unread;
        }
        summary.understood += understood;
        summary.evaluated += evaluated;
        summary.difficulties += difficultyCount;
        progress.push({ id: doc.id, title: version.content.title, version: version.number, assignedAt: version.assignedAt,
            versionPublishedAt: version.publishedAt, eligible: selected.length, unread, understood, evaluated, difficultyCount });
    }
    // Include archived-version reports as well, and expose their text only to the owner.
    const employeeNames = new Map(employees.map(employee => [String(employee._id), employee.name]));
    for (const reading of readings) {
        if (!reading.difficulties?.length) continue;
        const doc = managed.find(item => item.id === reading.procedureId);
        const version = doc?.versions.find(item => item.number === reading.version);
        if (!version) continue;
        for (const difficulty of reading.difficulties) difficulties.push({ procedureId: doc.id,
            title: version.content.title, version: version.number, current: version.state === 'current',
            employeeId: reading.employeeId, employeeName: employeeNames.get(reading.employeeId) || 'Personal sin acceso activo',
            text: difficulty.text, recordedAt: difficulty.recordedAt });
    }
    difficulties.sort((a, b) => new Date(b.recordedAt) - new Date(a.recordedAt));
    return { ...response, managed, summary, progress, difficulties, pendingEmployees: [...pendingByEmployee.values()],
        draftRefresh: originalDraftRefreshSummary(docs) };
}

export async function changeProcedure(id, body, user, now = new Date()) {
    if (!validId(id) || !Number.isSafeInteger(body?.revision)) fail(400, 'Versión inválida.');
    const doc = await InternalProcedure.findById(id).lean();
    if (!doc || (!owner(user) && !reviewer(user, doc.group))) fail(404, 'Procedimiento no encontrado.');
    if (doc.revision !== body.revision) fail(409, 'El procedimiento cambió. Actualizá la lista.');
    const versions = doc.versions.map(version => ({ ...version }));
    const version = versions.at(-1);
    let historyTarget = version;
    const note = text(body.note, 800);
    if (!validateText(note, 800)) fail(400, 'Ingresá el motivo del cambio.');
    if (body.action === 'validate' && reviewer(user, doc.group) && version.state === 'pending') {
        Object.assign(version, { validatedAt: now, validatedBy: actor(user), validationNote: note });
    } else {
        if (!owner(user)) fail(403, 'El propietario administra el versionado y la vigencia.');
        const changed = { changedBy: actor(user), changedAt: now, changeNote: note };
        switch (body.action) {
            case 'edit':
                if (version.state !== 'draft') fail(409, 'Solo podés editar un borrador.');
                Object.assign(version, changed, { content: cleanContent(body, doc.group) });
                break;
            case 'submit':
                if (version.state !== 'draft') fail(409, 'El procedimiento no es un borrador.');
                cleanContent({ content: version.content }, doc.group);
                Object.assign(version, changed, { state: 'pending' });
                break;
            case 'return':
                if (!['pending', 'approved'].includes(version.state)) fail(409, 'No se puede devolver esta versión a borrador.');
                Object.assign(version, changed, { state: 'draft', validatedAt: null, validatedBy: null, validationNote: null,
                    approvedAt: null, approvedBy: null });
                break;
            case 'approve':
                if (version.state !== 'pending' || (technical(doc.group) && !version.validatedAt)) {
                    fail(409, technical(doc.group) ? 'Falta la validación del área responsable.' : 'Primero enviá a revisión.');
                }
                Object.assign(version, changed, { state: 'approved', approvedBy: actor(user), approvedAt: now });
                break;
            case 'publish':
                if (version.state !== 'approved') fail(409, 'La versión necesita aprobación.');
                for (const previous of versions) if (previous.state === 'current') {
                    Object.assign(previous, { state: 'archived', archivedBy: actor(user), archivedAt: now, archiveNote: note });
                }
                {
                    const employees = body.assign === true ? await AdminUser.find({ active: { $ne: false }, role: { $ne: 'owner' } })
                        .select('role permissions').lean() : [];
                    Object.assign(version, changed, { state: 'current', publishedBy: actor(user), publishedAt: now,
                        assignedAt: body.assign === true ? now : null,
                        assignedEmployees: employees.filter(employee => canRead(employee, version)).map(employee => String(employee._id)),
                        assignments: employees.filter(employee => canRead(employee, version)).map(employee => ({ employeeId: String(employee._id),
                            assignedAt: now, assignedBy: actor(user) })) });
                }
                break;
            case 'assign': {
                const active = versions.find(item => item.state === 'current' && item.number === body.version);
                if (!active) fail(409, 'Seleccioná la versión vigente para asignar lectura.');
                const employees = await AdminUser.find({ active: { $ne: false }, role: { $ne: 'owner' } }).select('role permissions').lean();
                const assigned = new Set(active.assignedEmployees || []);
                const added = employees.filter(employee => canRead(employee, active) && !assigned.has(String(employee._id)));
                if (!added.length) return { id, revision: doc.revision, assigned: 0 };
                active.assignedEmployees = [...assigned, ...added.map(employee => String(employee._id))];
                active.assignments = [...(active.assignments || []), ...added.map(employee => ({ employeeId: String(employee._id),
                    assignedAt: now, assignedBy: actor(user) }))];
                active.assignedAt ||= now;
                historyTarget = active;
                break;
            }
            case 'revise':
                if (!['current', 'archived'].includes(version.state)) fail(409, 'Ya existe una versión en preparación.');
                historyTarget = { ...changed, number: version.number + 1, state: 'draft', content: version.content };
                versions.push(historyTarget);
                break;
            case 'archive': {
                const active = versions.find(item => item.state === 'current');
                if (!active) fail(409, 'No hay una versión vigente.');
                Object.assign(active, { state: 'archived', archivedBy: actor(user), archivedAt: now, archiveNote: note });
                historyTarget = active;
                break;
            }
            default: fail(400, 'Acción inválida.');
        }
    }
    historyTarget.history = [...(historyTarget.history || []), { action: body.action, by: actor(user), date: now, note }];
    const result = await InternalProcedure.updateOne({ _id: id, revision: body.revision }, { $set: { versions }, $inc: { revision: 1 } }, { runValidators: true });
    if (!result.modifiedCount) fail(409, 'El procedimiento cambió. Actualizá la lista.');
    return { id, revision: body.revision + 1 };
}

export async function recordProcedureReading(id, body, user, now = new Date()) {
    if (!validId(id) || !Number.isInteger(body?.version)) fail(400, 'Versión inválida.');
    const doc = await InternalProcedure.findById(id).lean();
    const version = doc?.versions.find(item => item.number === body.version && item.state === 'current');
    if (!version || !canRead(user, version)) fail(404, 'Procedimiento vigente no encontrado.');
    const key = readingKey(id, version.number, actor(user));
    const insert = { procedureId: id, version: version.number, employeeId: actor(user) };
    if (body.action === 'read') {
        try { await ProcedureReading.updateOne({ _id: key }, { $setOnInsert: { ...insert, readAt: now } }, { upsert: true }); }
        catch (error) { if (error.code !== 11000) throw error; }
        return { recorded: true };
    }
    const recorded = await ProcedureReading.findById(key).lean();
    if (!recorded?.readAt) fail(409, 'Primero confirmá la lectura.');
    const quiz = version.content.quiz;
    if (body.action === 'understood') {
        if (quiz && !recorded.evaluatedAt) fail(409, 'Completá la evaluación para confirmar la comprensión.');
        await ProcedureReading.updateOne({ _id: key, understoodAt: null }, { $set: { understoodAt: now } });
        return { understood: true };
    }
    if (body.action === 'evaluate') {
        if (!quiz || !Number.isInteger(body.answer) || body.answer < 0 || body.answer >= quiz.options.length) fail(400, 'Seleccioná una respuesta.');
        const passed = body.answer === quiz.correct;
        await ProcedureReading.updateOne({ _id: key }, { $inc: { attempts: 1 }, ...(passed ? { $min: { evaluatedAt: now } } : {}) });
        return { passed };
    }
    if (body.action === 'difficulty') {
        const difficulty = text(body.text, 650);
        if (!validateText(difficulty, 650)) fail(400, 'Describí la dificultad sin incluir datos de clientes.');
        await ProcedureReading.updateOne({ _id: key, 'difficulties.9': { $exists: false } }, { $push: { difficulties: { text: difficulty, recordedAt: now } } });
        return { recorded: true };
    }
    fail(400, 'Acción inválida.');
}
