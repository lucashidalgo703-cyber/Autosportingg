import { Types } from 'mongoose';
import Installment from '../models/Installment.js';
import CrmTask from '../models/CrmTask.js';
import WorkshopOrder from '../models/WorkshopOrder.js';
import Complaint from '../models/Complaint.js';
import { canReadPublicationQuality, hasPermission, PERMISSIONS } from '../utils/adminPermissions.js';
import { toArgentinaDateInputValue } from '../utils/financePresentation.js';
import { sellerScope } from './sellerAccessService.js';

const openInstallment = {
    status: { $in: ['pendiente', 'parcial', 'vencida', 'reprogramada'] },
    $expr: { $gt: ['$amount', { $ifNull: ['$paidAmount', 0] }] }
};
const effectiveDue = {
    $cond: [
        { $and: ['$isRescheduled', '$rescheduledDate'] },
        '$rescheduledDate', { $ifNull: ['$originalDueDate', '$dueDate'] }
    ]
};
const limitedText = (value, length = 140) => String(value || '').trim().slice(0, length);
const pathByKind = { cobro: '/admin/cuotas?cuota=', tarea: '/admin/agenda?tarea=', taller: '/admin/taller?orden=', reclamo: '/admin/reclamos?reclamo=' };
const filters = {
    todos: {}, cobros: { kind: 'cobro' }, reclamos: { kind: 'reclamo' },
    trabajos: { kind: { $in: ['tarea', 'taller'] } },
    vehiculos: { $or: [{ kind: 'taller' }, { kind: 'tarea', hasVehicle: true }] },
    agenda: { kind: 'tarea', hasVehicle: false }
};
const httpError = (status, message) => Object.assign(new Error(message), { status });

function pageNumber(value, fallback, min, max) {
    if (value === undefined) return fallback;
    const number = Number(value);
    if (typeof value !== 'string' || !/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < min || number > max) {
        throw httpError(400, 'Paginación inválida.');
    }
    return number;
}

function installmentStages(end) {
    return [
        { $match: openInstallment },
        { $set: { date: effectiveDue } },
        { $match: { date: { $type: 'date', $lt: end } } },
        { $project: { kind: { $literal: 'cobro' }, date: 1, clientId: 1, vehicleId: 1,
            customerName: 1, saleId: 1, concept: 1, installmentNumber: 1, currency: 1,
            partial: { $or: [{ $gt: ['$paidAmount', 0] }, { $eq: ['$status', 'parcial'] }] },
            amount: { $subtract: ['$amount', { $ifNull: ['$paidAmount', 0] }] } } }
    ];
}

function taskStages(user, canReadDues, end, assignee) {
    const match = { status: 'pendiente' };
    const excludedSources = [];
    if (!canReadPublicationQuality(user)) excludedSources.push('publication_quality');
    if (user.role === 'admin' && canReadPublicationQuality(user)) {
        match.$and = [{ $or: [{ source: { $ne: 'publication_quality' } }, { assignedTo: assignee }] }];
    } else if (!['owner', 'admin'].includes(user.role)) {
        match.assignedTo = assignee;
    }
    const stages = [];
    if (!canReadDues) {
        excludedSources.push('cobranzas');
        match.installmentId = null;
        match.type = { $ne: 'cobranza' };
    } else {
        // A scheduled collection reminder may precede its installment by weeks. Keep it until
        // the canonical installment appears in the feed; its payment closes both reminders.
        stages.push(
            { $lookup: { from: Installment.collection.name, localField: 'installmentId', foreignField: '_id',
                pipeline: [{ $match: openInstallment }, { $match: { $expr: { $gte: [effectiveDue, end] } } },
                    { $project: { _id: 1 } }], as: 'laterInstallment' } },
            { $match: { $or: [
                { installmentId: null }, { type: { $ne: 'cobranza' }, source: { $ne: 'cobranzas' } },
                { 'laterInstallment.0': { $exists: true } }
            ] } }
        );
    }
    if (excludedSources.length) match.source = { $nin: excludedSources };
    const objectId = field => ({ $convert: { input: field, to: 'objectId', onError: null, onNull: null } });
    // The old Agenda form appended its manual vehicle field to description. Extract only
    // this line from Agenda entries; collection reminders can contain private notes here.
    const manualVehicle = { $cond: [{ $eq: ['$source', 'agenda'] }, { $let: {
        vars: { line: { $regexFind: { input: { $ifNull: ['$description', ''] }, regex: /^Veh[ií]culo:[ \t]*([^\r\n]*)/im } } },
        in: { $substrCP: [{ $trim: { input: { $ifNull: [{ $arrayElemAt: ['$$line.captures', 0] }, ''] } } }, 0, 140] }
    } }, ''] };
    return [
        { $match: match },
        { $set: { vehicleKey: { $ifNull: [objectId('$vehicleId'), objectId('$carId')] }, manualVehicle } },
        { $set: { hasVehicle: { $or: [{ $ne: ['$vehicleKey', null] }, { $ne: ['$manualVehicle', ''] }] } } },
        { $match: { $or: [{ hasVehicle: true }, { dueDate: null }, { dueDate: { $lt: end } }] } }, ...stages,
        { $project: { kind: { $literal: 'tarea' }, date: { $ifNull: ['$dueDate', null] },
            title: 1, source: 1, assignedTo: 1, vehicleId: '$vehicleKey', vehicleKey: 1, hasVehicle: 1, manualVehicle: 1 } }
    ];
}

function workshopStages(user, assignee) {
    const match = { status: { $nin: ['entregado', 'cancelado'] } };
    if (!['owner', 'admin'].includes(user.role)) match.assignedTo = assignee;
    // The current order form saves a booked intake inside its structured Sote suffix.
    // admissionDate defaults to the creation date, and is not a deadline.
    const bookedIntake = { $let: {
        vars: { slot: { $regexFind: { input: { $ifNull: ['$requestedWork', ''] },
            regex: /--- DETALLES SOTE CRM ---\s*\[¿Cuándo\?\]:\s*(\d{4}-\d\d-\d\d)(?:\s|$)/ } } },
        in: { $dateFromString: { dateString: { $arrayElemAt: ['$$slot.captures', 0] },
            format: '%Y-%m-%d', onError: null, onNull: null } }
    } };
    return [
        { $match: match },
        { $set: { date: { $ifNull: [
            { $cond: [{ $eq: ['$status', 'ingresado'] }, bookedIntake, null] }, '$deliveryDate', null
        ] } } },
        { $project: { kind: { $literal: 'taller' }, date: 1, orderNumber: 1, status: 1, assignedTo: 1,
            vehicleSnapshot: 1, requestedWork: { $arrayElemAt: [{ $split: [{ $ifNull: ['$requestedWork', ''] }, '\n'] }, 0] } } }
    ];
}

function complaintStages(user, assignee) {
    const match = { status: { $in: ['abierto', 'en_curso'] } };
    if (!['owner', 'admin'].includes(user.role)) match.assignedTo = assignee;
    return [
        { $match: match },
        { $project: { kind: { $literal: 'reclamo' }, date: { $ifNull: ['$sla', null] },
            title: 1, type: 1, status: 1, priority: 1, client: 1, saleId: 1, assignedTo: 1 } }
    ];
}

function present(row, today) {
    const { kind } = row;
    const id = row._id.toString();
    const dueDate = row.date ? row.date.toISOString().slice(0, 10) : null;
    const item = { id: kind + ':' + id, kind, dueDate, overdue: Boolean(dueDate && dueDate < today), href: pathByKind[kind] + id };
    const car = row.vehicleId || row.saleId?.vehicleId || row.vehicleSnapshot || {};
    const model = car.name || car.model || '';
    const vehicleName = car.brand && model.toLowerCase().startsWith(car.brand.toLowerCase())
        ? model : [car.brand, model].filter(Boolean).join(' ');
    const plate = car.plate || car.plateOrVin;
    const vehicle = [vehicleName || (plate && 'Patente ' + plate), car.year].filter(Boolean).join(' ');
    const assigned = row.assignedTo?.name;
    if (kind === 'cobro') {
        item.title = row.installmentNumber ? 'Cuota Nº ' + row.installmentNumber : 'Cobro pendiente';
        const customer = row.clientId || row.saleId?.clientId;
        const name = customer?.fullName || customer?.name || [customer?.firstName, customer?.lastName].filter(Boolean).join(' ') || row.customerName;
        item.detail = [row.partial && 'Pago parcial', name, vehicle].filter(Boolean).join(' · ');
        if (row.concept) item.concept = limitedText(row.concept);
        item.amount = row.amount;
        item.currency = row.currency;
    } else if (kind === 'tarea') {
        item.title = limitedText(row.title) || 'Tarea de agenda';
        item.detail = assigned || '';
        const label = vehicle || limitedText(row.manualVehicle);
        if (label) item.vehicleLabel = label;
        if (row.source === 'publication_quality') {
            item.href = '/admin/agenda/publicaciones' + (row.vehicleKey ? '?vehicleId=' + row.vehicleKey : '');
        }
    } else if (kind === 'reclamo') {
        const client = row.client || row.saleId?.clientId;
        const name = client?.fullName || [client?.firstName, client?.lastName].filter(Boolean).join(' ');
        item.title = limitedText(row.title) || 'Reclamo';
        item.detail = [row.type, name, assigned].filter(Boolean).join(' · ');
        item.priority = row.priority || 'medium';
        item.statusLabel = row.status === 'en_curso' ? 'En curso' : 'Abierto';
        if (vehicle) item.vehicleLabel = vehicle;
    } else {
        item.title = limitedText(row.requestedWork) || 'Trabajo de taller';
        item.detail = [row.orderNumber && 'OT ' + row.orderNumber, vehicle, assigned].filter(Boolean).join(' · ');
    }
    return item;
}

export async function getDashboardPendientes(user, query = {}, now = new Date()) {
    const offset = pageNumber(query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
    const limit = pageNumber(query.limit, 30, 1, 100);
    const filter = query.filter ?? 'todos';
    if (typeof filter !== 'string' || !Object.hasOwn(filters, filter)) throw httpError(400, 'Filtro inválido.');
    const today = toArgentinaDateInputValue(now);
    // Agenda, Cuotas and Taller persist business (date-only) inputs at UTC midnight or
    // Argentine midnight. Compare their calendar component to today's Argentine date.
    const start = new Date(today + 'T00:00:00.000Z');
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 8);
    const assignee = Types.ObjectId.isValid(user?.id) ? new Types.ObjectId(user.id) : false;
    const canReadDues = hasPermission(user, PERMISSIONS.FINANZAS_READ);
    const sources = [];
    if (canReadDues) sources.push([Installment, installmentStages(end)]);
    if (hasPermission(user, PERMISSIONS.AGENDA_READ)) sources.push([CrmTask, taskStages(user, canReadDues, end, assignee)]);
    if (hasPermission(user, PERMISSIONS.TALLER_READ)) sources.push([WorkshopOrder, workshopStages(user, assignee)]);
    if (hasPermission(user, PERMISSIONS.RECLAMOS_READ)) sources.push([Complaint, complaintStages(user, assignee)]);
    if (!sources.length) throw httpError(403, 'Sin acceso a los pendientes.');

    const [[first, pipeline], ...rest] = sources;
    for (const [model, stages] of rest) pipeline.push({ $unionWith: { coll: model.collection.name, pipeline: stages } });
    const selected = filter === 'todos' ? [] : [{ $match: filters[filter] }];
    pipeline.push({ $facet: {
        rows: [...selected, { $set: { undated: { $eq: ['$date', null] },
            urgent: { $and: [{ $eq: ['$kind', 'reclamo'] }, { $eq: ['$priority', 'urgent'] }] } } },
            { $sort: { urgent: -1, undated: 1, date: 1, kind: 1, _id: 1 } }, { $skip: offset }, { $limit: limit }],
        total: [...selected, { $count: 'n' }],
        overdue: [{ $match: { date: { $type: 'date', $lt: start } } }, { $count: 'n' }]
    } });
    const [result] = await first.aggregate(pipeline);
    const rows = result?.rows || [];
    const total = result?.total?.[0]?.n || 0;
    // Names are only loaded for the visible page, and only projected names leave the API.
    const charges = rows.filter(r => r.kind === 'cobro');
    const unitFields = 'brand name model year plate plateOrVin';
    const financialRefs = [{ path: 'clientId', select: 'name fullName firstName lastName', options: { lean: true } }, { path: 'vehicleId', select: unitFields, options: { lean: true } }];
    await Promise.all([
        Installment.populate(charges, financialRefs),
        CrmTask.populate(rows.filter(r => r.kind === 'tarea'),
            [{ path: 'vehicleId', select: unitFields, options: { lean: true } }, { path: 'assignedTo', select: 'name', options: { lean: true } }]),
        WorkshopOrder.populate(rows.filter(r => r.kind === 'taller'), { path: 'assignedTo', select: 'name', options: { lean: true } }),
        Complaint.populate(rows.filter(r => r.kind === 'reclamo'), [
            { path: 'assignedTo', select: 'name', options: { lean: true } },
            { path: 'client', select: 'fullName firstName lastName', options: { lean: true } },
            { path: 'saleId', match: sellerScope(user), select: 'clientId vehicleId', options: { lean: true }, populate: [
                { path: 'clientId', select: 'fullName firstName lastName' }, { path: 'vehicleId', select: 'brand name model plateOrVin' }
            ] }
        ])
    ]);
    const needsSale = charges.filter(charge => charge.saleId && (!charge.vehicleId || !charge.clientId));
    if (needsSale.length) await Installment.populate(needsSale, { path: 'saleId', select: 'clientId vehicleId', options: { lean: true }, populate: financialRefs });
    return { items: rows.map(row => present(row, today)), overdueCount: result?.overdue?.[0]?.n || 0,
        total, hasMore: offset + rows.length < total };
}
