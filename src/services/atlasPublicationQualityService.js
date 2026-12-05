import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import Car from '../models/Car.js';
import AdminUser from '../models/AdminUser.js';
import Sale from '../models/Sale.js';
import CrmTask from '../models/CrmTask.js';
import CrmSettings from '../models/CrmSettings.js';
import PublicationPlan from '../models/PublicationPlan.js';
import AtlasPriceReview from '../models/AtlasPriceReview.js';
import { normalizeCurrency } from '../utils/saleCommercial.js';
import { canReadPublicationQuality, PERMISSIONS } from '../utils/adminPermissions.js';
import { assessPrice, priceCadence, priceReviewInput, publicationChannels, publicationControls,
    safeEvidenceUrl, validateChecklist, weeklyWindow, withinWorkingHours, workingDeadline } from '../utils/atlasPublicationQuality.js';

export const qualitySource = 'publication_quality';
const publicCar = 'brand name year km price currency status sold visibleEnWeb';
const priceCar = publicCar + ' fechaIngresoStock createdAt auditLog';
const validId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
const oid = value => new mongoose.Types.ObjectId(value);
const sameId = (left, right) => left != null && right != null && String(left) === String(right);
const owner = user => user?.role === 'owner';
const actor = user => String(user.id || user.userId || user._id || '');
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const available = car => car && car.status === 'Disponible' && car.sold !== true;
const taskId = (...parts) => oid(createHash('sha256').update(parts.join(':')).digest('hex').slice(0, 24));
const reviewStatus = task => task.publication?.state;
const academyPrompts = {
    identity: 'Un aviso ficticio describe una versión diferente de la ficha. Indicá qué datos verificarías y cómo documentarías la discrepancia.',
    commercial: 'Un aviso ficticio muestra información comercial desactualizada. Redactá el reporte e identificá quién debe autorizar la corrección.',
    photos: 'La foto principal de un aviso ficticio no corresponde a la unidad. Prepará el pedido de corrección y el paso de verificación posterior.',
    channel: 'La web y un canal externo de un aviso ficticio muestran información distinta. Registrá ambas evidencias y elaborá un plan de revisión.'
};
const isContentCheck = check => check.key.startsWith('photos:') || check.key === 'commercial:1' ||
    (check.key.startsWith('channel:') && ['web', 'mercadolibre', 'facebook', 'other'].includes(check.channel));
const planFields = 'seller cadence priceDays segment channels readyAt assignedAt correctionAssignee';

async function getSchedule() {
    const config = await CrmSettings.findOne().select('businessHours').lean();
    return config?.businessHours;
}

async function upsertTask({ plan, car, kind, key, dueDate, now, parentId, parentErrors, contentOnly, session }) {
    if (!dueDate) return false;
    const correction = kind === 'correction';
    const id = taskId(qualitySource, String(car._id), kind, String(key));
    const responsible = correction ? plan.correctionAssignee || plan.seller : plan.seller;
    const fields = {
        vehicleId: car._id, assignedTo: responsible, assignedAt: now, dueDate, createdAt: now,
        type: 'general', source: qualitySource, status: 'pendiente', priority: kind === 'weekly' ? 'media' : 'alta',
        title: (correction ? 'Corregir publicación' : 'Verificar publicación') + ' · ' + [car.brand, car.name].filter(Boolean).join(' '),
        description: 'Abrí Control de publicaciones para consultar el checklist y registrar evidencia.',
        publication: { kind, parentId, parentErrors, contentOnly, state: 'pending', channels: plan.channels, revision: 0, history: [] }
    };
    try {
        const result = await CrmTask.updateOne({ _id: id }, { $setOnInsert: fields }, { upsert: true, session });
        return Boolean(result.upsertedCount);
    } catch (error) {
        if (error.code !== 11000 || session) throw error;
        return false;
    }
}

export async function syncPublicationTasks(now = new Date(), carIds = null, scheduled = false) {
    const [plans, schedule] = await Promise.all([
        PublicationPlan.find(carIds ? { _id: { $in: carIds } } : {}).select(planFields).lean(),
        getSchedule()
    ]);
    if (!schedule) return { created: 0, scheduleAvailable: false };
    if (scheduled && !withinWorkingHours(now, schedule)) return { created: 0, scheduleAvailable: true, outsideHours: true };
    const [cars, activeUsers] = await Promise.all([
        Car.find({ _id: { $in: plans.map(plan => plan._id) } }).select(publicCar + ' auditLog').lean(),
        AdminUser.find({ _id: { $in: plans.map(plan => plan.seller) }, role: 'ventas', active: { $ne: false } }).select('_id').lean()
    ]);
    const carMap = new Map(cars.map(car => [String(car._id), car]));
    const sellerIds = new Set(activeUsers.map(user => String(user._id)));
    let created = 0;
    for (const plan of plans) {
        const car = carMap.get(String(plan._id));
        if (!car || !sellerIds.has(String(plan.seller))) continue;
        const upsert = async (kind, key, dueDate) => {
            if (await upsertTask({ plan, car, kind, key, dueDate, now })) created++;
        };
        if (available(car)) {
            if (plan.readyAt && +new Date(plan.readyAt) <= +now) {
                await upsert('intake', String(+new Date(plan.readyAt)), workingDeadline(new Date(plan.readyAt), schedule));
            }
            const weekly = weeklyWindow(now, schedule, plan);
            if (weekly) await upsert('weekly', weekly.key, weekly.dueDate);
        }
        const events = (car.auditLog || []).filter(event => event._id && +new Date(event.date) >= +new Date(plan.assignedAt) &&
            +new Date(event.date) <= +now && ['PRECIO', 'ESTADO', 'VISIBILIDAD'].includes(event.action));
        for (const event of events) {
            await upsert(event.action === 'PRECIO' ? 'price' : 'status', event._id, workingDeadline(new Date(event.date), schedule));
        }
    }
    return { created, scheduleAvailable: true };
}

export async function assignPublications(body, now = new Date()) {
    const { carIds, seller, cadence, segment, priceDays, correctionAssignee, ready, channels } = body || {};
    if (!Array.isArray(carIds) || !carIds.length || carIds.length > 50 || carIds.some(id => !validId(id)) ||
        !validId(seller) || !Object.hasOwn(priceCadence, segment || '') || !Number.isInteger(cadence) || cadence < 1 || cadence > 8 ||
        (priceDays != null && (!Number.isInteger(priceDays) || priceDays < 1 || priceDays > 90)) ||
        (correctionAssignee != null && !validId(correctionAssignee)) ||
        !Array.isArray(channels) || channels.length > 5 || channels.some(channel => !Object.hasOwn(publicationChannels, channel))) {
        fail(400, 'Revisá la asignación, las frecuencias y los canales.');
    }
    const ids = [...new Set(carIds.map(id => id.toLowerCase()))];
    const [cars, target, correction] = await Promise.all([
        Car.find({ _id: { $in: ids } }).select('_id').lean(),
        AdminUser.exists({ _id: seller, role: 'ventas', active: { $ne: false } }),
        correctionAssignee ? AdminUser.findOne({ _id: correctionAssignee, active: { $ne: false } }).select('role permissions').lean() : null
    ]);
    if (cars.length !== ids.length || !target) fail(404, 'La unidad o el vendedor activo no está disponible.');
    if (correctionAssignee && !canCorrectContent(correction)) fail(400, 'La persona asignada requiere permiso de contenido.');
    for (const id of ids) {
        const set = { seller, segment, cadence, priceDays: priceDays ?? null, correctionAssignee: correctionAssignee ?? null,
            channels: [...new Set(['crm', 'web', ...channels])] };
        await PublicationPlan.updateOne({ _id: id }, { $set: set, $setOnInsert: { assignedAt: now, readyAt: ready ? now : null } }, { upsert: true, runValidators: true });
        if (ready) await PublicationPlan.updateOne({ _id: id, readyAt: null }, { $set: { readyAt: now } });
        await CrmTask.updateMany({ vehicleId: id, source: qualitySource, status: 'pendiente',
            'publication.kind': { $ne: 'correction' } }, { $set: { assignedTo: seller, assignedAt: now }, $inc: { 'publication.revision': 1 } });
        if (correctionAssignee) await CrmTask.updateMany({ vehicleId: id, source: qualitySource, status: 'pendiente',
            'publication.kind': 'correction', 'publication.contentOnly': true }, { $set: { assignedTo: correctionAssignee, assignedAt: now },
            $inc: { 'publication.revision': 1 } });
    }
    return syncPublicationTasks(now, ids);
}

export const canCorrectContent = user => owner(user) || Boolean(user?.permissions?.includes(PERMISSIONS.PUBLICATION_CONTENT_CORRECT));
export const canUsePublicationQuality = canReadPublicationQuality;

export async function getPublicationBoard(user, vehicleId = null, now = new Date()) {
    if (vehicleId && !validId(vehicleId)) fail(400, 'Unidad inválida.');
    const isOwner = owner(user);
    const filter = { source: qualitySource, ...(vehicleId ? { vehicleId } : {}), ...(isOwner ? {} : { assignedTo: actor(user) }) };
    const [tasks, plans, sellers, schedule] = await Promise.all([
        CrmTask.find(filter).select('title vehicleId assignedTo dueDate createdAt completedAt status priority +publication').sort({ dueDate: -1 }).limit(250).lean(),
        PublicationPlan.find({ ...(vehicleId ? { _id: vehicleId } : {}), ...(isOwner ? {} : { seller: actor(user) }) }).select(planFields).lean(),
        isOwner ? AdminUser.find({ active: { $ne: false }, $or: [{ role: { $in: ['owner', 'ventas'] } },
            { permissions: PERMISSIONS.PUBLICATION_CONTENT_CORRECT }] }).select('name role permissions').lean() : [],
        isOwner ? getSchedule() : null
    ]);
    const carIds = [...new Set([...plans.map(plan => String(plan._id)), ...tasks.map(task => String(task.vehicleId))])];
    const carQuery = vehicleId ? { _id: vehicleId } : { $or: [{ _id: { $in: carIds } }, { status: 'Disponible', sold: { $ne: true } }] };
    const cars = await Car.find(isOwner ? carQuery : { _id: { $in: carIds } }).select(isOwner ? priceCar : publicCar).sort({ brand: 1, name: 1 }).lean();
    const visibleIds = cars.map(car => car._id);
    const [reviewRows, deliveredSales] = isOwner ? await Promise.all([
        AtlasPriceReview.find({ vehicleId: { $in: visibleIds } }).sort({ createdAt: -1, _id: -1 }).lean(),
        Sale.find({ vehicleId: { $in: visibleIds }, status: 'entregada' }).select('vehicleId salePrice saleCurrency saleDate')
            .sort({ saleDate: 1, _id: 1 }).lean()
    ]) : [[], []];
    const byCar = new Map();
    for (const review of reviewRows) {
        const key = String(review.vehicleId);
        if (!byCar.has(key)) byCar.set(key, []);
        byCar.get(key).push(review);
    }
    const salesByCar = new Map();
    for (const sale of deliveredSales) {
        const key = String(sale.vehicleId);
        if (!salesByCar.has(key)) salesByCar.set(key, []);
        salesByCar.get(key).push(sale);
    }
    const planMap = new Map(plans.map(plan => [String(plan._id), plan]));
    const units = cars.map(car => {
        const plan = planMap.get(String(car._id));
        const reviews = byCar.get(String(car._id)) || [];
        const reviewsWithOutcomes = reviews.slice(0, 12).map(review => {
            const sale = (salesByCar.get(String(car._id)) || []).find(sale => +sale.saleDate >= +review.createdAt);
            return { ...review, outcome: sale ? { date: sale.saleDate, amount: sale.salePrice, currency: sale.saleCurrency } : null };
        });
        return { id: String(car._id), brand: car.brand, name: car.name, year: car.year, km: car.km,
            price: car.price, currency: normalizeCurrency(car.currency), status: car.status,
            plan: plan && (isOwner ? plan : { channels: plan.channels, cadence: plan.cadence }),
            ...(isOwner ? { evaluation: assessPrice(car, plan, reviews, now), reviews: reviewsWithOutcomes } : {}) };
    });
    const reviewed = new Set(tasks.filter(task => task.status === 'completada' && reviewStatus(task) === 'verified').map(task => String(task.vehicleId)));
    const overdue = tasks.filter(task => task.status === 'pendiente' && +new Date(task.dueDate) < +now).length;
    const errors = {};
    const incidentsByUnit = new Map();
    for (const task of tasks) for (const entry of task.publication.history || []) {
        if (entry.action !== 'audit' || !entry.checks) continue;
        for (const check of entry.checks.filter(check => check.status === 'error')) {
            errors[check.key] = (errors[check.key] || 0) + 1;
            const key = String(task.vehicleId);
            incidentsByUnit.set(key, (incidentsByUnit.get(key) || 0) + 1);
        }
    }
    const academyExamples = Object.entries(errors).sort((a, b) => b[1] - a[1]).slice(0, 8)
        .map(([control, occurrences]) => ({ control, ...(isOwner ? { occurrences } : {}), practice: academyPrompts[control.split(':')[0]] }));
    return { owner: isOwner, units, tasks, academyExamples, myAssignments: plans.map(plan => String(plan._id)), summary: {
        reviewed: reviewed.size, overdue, requiresReview: new Set(tasks.filter(task => task.status === 'pendiente').map(task => String(task.vehicleId))).size,
        pending: tasks.filter(task => task.status === 'pendiente').length,
        corrected: tasks.filter(task => reviewStatus(task) === 'corrected').length,
        corrections: tasks.filter(task => task.publication.kind === 'correction').length },
        ...(isOwner ? { readiness: {
            scheduleConfigured: Boolean(workingDeadline(now, schedule)),
            automaticEnabled: Boolean(process.env.CRON_SECRET?.trim()) && process.env.AUTOSPORTING_ATLAS_PUBLICATION_SCHEDULE === '1',
            unassigned: units.filter(unit => unit.status === 'Disponible' && !unit.plan).length,
            inactiveAssignments: plans.filter(plan => !sellers.some(user => user.role === 'ventas' && sameId(user._id, plan.seller))).length,
            insufficientComparables: units.filter(unit => unit.evaluation?.marketStatus === 'insuficiente').length
        }, users: sellers.map(user => ({ id: String(user._id), name: user.name,
            seller: user.role === 'ventas', correction: canCorrectContent(user) })),
        supervisor: { sampleLimit: 250,
            sellers: sellers.filter(user => user.role === 'ventas').map(user => {
                const assigned = tasks.filter(task => sameId(task.assignedTo, user._id) && task.publication.kind !== 'correction');
                return { id: String(user._id), assigned: assigned.length,
                    onTime: assigned.filter(task => task.completedAt && +new Date(task.completedAt) <= +new Date(task.dueDate)).length };
            }),
            averageCorrectionHours: averageCorrectionHours(tasks),
            recurrent: [...incidentsByUnit].filter(([, count]) => count > 1).map(([id, count]) => ({ id, count })) } } : {}) };
}

function averageCorrectionHours(tasks) {
    const durations = tasks.filter(task => reviewStatus(task) === 'corrected' && task.completedAt && task.createdAt)
        .map(task => (+new Date(task.completedAt) - +new Date(task.createdAt)) / 3600000);
    return durations.length ? Math.round(durations.reduce((total, duration) => total + duration, 0) * 10 / durations.length) / 10 : null;
}

export async function requestExtraReview(vehicleId, input = {}, now = new Date()) {
    if (!validId(vehicleId)) fail(400, 'Unidad inválida.');
    const [car, plan, schedule] = await Promise.all([
        Car.findById(vehicleId).select(publicCar).lean(), PublicationPlan.findById(vehicleId).lean(), getSchedule()
    ]);
    if (!car || !plan) fail(404, 'Asigná un vendedor a esta unidad.');
    let dueDate = workingDeadline(now, schedule);
    if (input.dueLocal) {
        if (typeof input.dueLocal !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.dueLocal)) {
            fail(400, 'Ingresá una fecha y hora local válida.');
        }
        const requested = new Date(input.dueLocal + ':00-03:00');
        const localIso = Number.isFinite(+requested) ? new Date(+requested - 3 * 3600000).toISOString().slice(0, 16) : '';
        if (localIso !== input.dueLocal || +requested <= +now ||
            !(withinWorkingHours(requested, schedule) || withinWorkingHours(new Date(+requested - 1), schedule))) {
            fail(400, 'Elegí un vencimiento futuro dentro del horario laboral.');
        }
        dueDate = requested;
    }
    if (!dueDate) fail(409, 'Configurá los horarios laborales en CRM.');
    // Repeated requests within the same Argentina date share a task.
    const key = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }).format(now);
    return { created: await upsertTask({ plan, car, kind: 'extra', key, dueDate, now }) };
}

export async function recordPriceReview(vehicleId, input, user, now = new Date()) {
    if (!validId(vehicleId)) fail(400, 'Unidad inválida.');
    const car = await Car.findById(vehicleId).select('price currency').lean();
    if (!car) fail(404, 'Unidad no encontrada.');
    if (input?.expectedPrice !== car.price || input?.expectedCurrency !== normalizeCurrency(car.currency)) {
        fail(409, 'El precio o la moneda cambió. Volvé a cargar la unidad.');
    }
    let props;
    try { props = priceReviewInput(input, now); } catch (error) { fail(400, error.message); }
    const review = await AtlasPriceReview.create({ ...props, vehicleId, reviewer: actor(user),
        price: car.price, currency: normalizeCurrency(car.currency), createdAt: now });
    return { id: String(review._id), recordedAt: review.createdAt };
}

export async function updatePublicationTask(id, body, user, now = new Date()) {
    if (!validId(id) || !Number.isSafeInteger(body?.revision) || body.revision < 0) fail(400, 'Tarea o versión inválida.');
    const result = await CrmTask.db.transaction(async session => {
        const task = await CrmTask.findOne({ _id: id, source: qualitySource,
            ...(owner(user) ? {} : { assignedTo: actor(user) }) }).select('+publication').session(session).lean();
        if (!task) fail(404, 'Tarea no encontrada.');
        if (body.revision !== task.publication.revision || task.status !== 'pendiente') fail(409, 'La tarea cambió. Actualizá la vista.');
        const plan = await PublicationPlan.findById(task.vehicleId).session(session).lean();
        const car = await Car.findById(task.vehicleId).select(publicCar).session(session).lean();
        if (!plan || !car) fail(409, 'La unidad ya no está disponible.');
        const history = { action: body.action, by: actor(user), date: now };
        let state;
        if (body.action === 'audit' && task.publication.kind !== 'correction' &&
            ['pending', 'awaiting_recheck'].includes(reviewStatus(task)) && (owner(user) || user.role === 'ventas')) {
            if (!owner(user) && !sameId(plan.seller, actor(user))) fail(404, 'Tarea no encontrada.');
            let checks;
            try { checks = validateChecklist(publicationControls(task.publication.channels), body.checks); }
            catch (error) { fail(400, error.message); }
            if (checks.some(check => check.status === 'correcto' && check.observedState === 'activo' &&
                (check.observedPrice !== car.price || check.observedCurrency !== normalizeCurrency(car.currency) ||
                    (Number.isFinite(car.km) && check.observedKm !== car.km)))) {
                fail(400, 'Marcá como error el canal cuyo precio, moneda o kilometraje difiere de Stock.');
            }
            history.checks = checks;
            const errors = checks.filter(check => check.status === 'error');
            state = errors.length ? 'correction_requested' : 'verified';
            if (errors.length) {
                const schedule = await getSchedule();
                const dueDate = workingDeadline(now, schedule);
                if (!dueDate) fail(409, 'Configurá horarios laborales antes de solicitar una corrección.');
                const contentOnly = errors.every(isContentCheck);
                const authorizedPlan = { ...plan, correctionAssignee: contentOnly ? plan.correctionAssignee || (owner(user) ? actor(user) : null) : owner(user) ? actor(user) : null };
                if (!authorizedPlan.correctionAssignee) {
                    const supervisor = await AdminUser.findOne({ role: 'owner', active: { $ne: false } }).sort({ _id: 1 }).select('_id').session(session).lean();
                    if (!supervisor) fail(409, 'Falta un propietario activo para supervisar la corrección.');
                    authorizedPlan.correctionAssignee = supervisor._id;
                }
                await upsertTask({ plan: authorizedPlan, car, kind: 'correction', key: id + ':' + body.revision,
                    dueDate, now, parentId: task._id, parentErrors: errors, contentOnly, session });
            }
        } else if (body.action === 'correct' && task.publication.kind === 'correction' && reviewStatus(task) === 'pending') {
            const details = typeof body.details === 'string' ? body.details.trim() : '';
            const url = safeEvidenceUrl(body.evidence);
            if (details.length < 3 || details.length > 800 || !url) fail(400, 'Ingresá el cambio realizado y un enlace de evidencia.');
            const parent = await CrmTask.findOne({ _id: task.publication.parentId, source: qualitySource,
                'publication.state': 'correction_requested' }).select('+publication').session(session).lean();
            if (!parent) fail(409, 'No hay una auditoría pendiente de corrección.');
            const errors = parent.publication.history.at(-1)?.checks?.filter(check => check.status === 'error') || [];
            if (!canCorrectContent(user) || (!owner(user) && errors.some(check => !isContentCheck(check)))) {
                fail(403, 'La corrección requiere autorización de Dirección o Contenido.');
            }
            Object.assign(history, { details, evidence: url });
            await CrmTask.updateOne({ _id: parent._id }, { $set: { 'publication.state': 'awaiting_recheck', assignedTo: plan.seller },
                $push: { 'publication.history': history }, $inc: { 'publication.revision': 1 } }, { session });
            state = 'corrected';
        } else fail(409, 'La acción no está disponible para la tarea actual.');
        const completed = ['verified', 'corrected'].includes(state);
        const current = await CrmTask.updateOne({ _id: task._id, 'publication.revision': body.revision, status: 'pendiente' },
            { $set: { 'publication.state': state, ...(completed ? { status: 'completada', completedAt: now } : {}) },
                $push: { 'publication.history': history }, $inc: { 'publication.revision': 1 } }, { session });
        if (!current.modifiedCount) fail(409, 'La tarea cambió. Actualizá la vista.');
        return { state };
    });
    return result;
}
