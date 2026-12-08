import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { toArgentinaDateInputValue } from '../../src/utils/financePresentation.js';

const env = await bootIsolatedReplica();
try {
    const { AdminUser, Client, Complaint, CrmTask, Installment, Sale, WorkshopOrder } = env.models;
    const { createLoginSession } = await import('../../src/services/authSessionService.js');
    const { getDashboardPendientes } = await import('../../src/services/dashboardPendientes.js');
    const oid = () => new env.mongoose.Types.ObjectId();
    const owner = { role: 'owner', id: String(oid()) };
    const sellerId = oid();
    const seller = { id: String(sellerId), role: 'ventas', permissions: ['agenda.read', 'taller.read', 'finanzas.read'] };
    const employee = async (role, permissions) => {
        const salt = crypto.randomBytes(16).toString('hex');
        const user = await AdminUser.create({ name: 'Prueba ' + role, email: role + '@example.test', role,
            permissions, passwordHash: salt + ':' + crypto.scryptSync('OnlyTestDashboard', salt, 64).toString('hex') });
        return (await createLoginSession(user)).token;
    };
    const ownerSession = await employee('owner', []);
    const noPermissionsSession = await employee('solo_lectura', ['help.read']);
    const api = '/api/admin/dashboard/pendientes';
    assert.equal((await env.call('GET', api)).status, 401);
    const denied = await env.call('GET', api, undefined, noPermissionsSession);
    assert.equal(denied.status, 403);
    assert.deepEqual(Object.keys(denied.json), ['message']);
    assert.equal((await env.call('GET', api + '?limit=101', undefined, ownerSession)).status, 400);

    const now = new Date('2026-12-08T01:30:00Z'); // Monday 7 in Comodoro
    assert.equal(toArgentinaDateInputValue(now), '2026-12-07');
    const day = n => new Date(Date.UTC(2026, 11, n));
    const payment = (status, dayOfMonth, extra = {}) => ({ _id: oid(), status, installmentNumber: 1, amount: 500000,
        paidAmount: 0, dueDate: day(dayOfMonth), currency: 'ARS', customerName: 'Cliente prueba', ...extra });
    const unitId = oid();
    await env.models.Car.collection.insertOne({ _id: unitId, plateOrVin: 'QA123AA' });
    const partial = payment('parcial', 6, { paidAmount: 200000, concept: 'Saldo de prueba', vehicleId: unitId });
    const rescheduled = payment('reprogramada', 3, { isRescheduled: true, rescheduledDate: day(9), currency: 'USD' });
    const late = payment('reprogramada', 3, { isRescheduled: true, rescheduledDate: day(20) });
    const paid = payment('pagada', 4, { paidAmount: 500000 });
    await Installment.collection.insertMany([partial, rescheduled, paid, late,
        payment('pendiente', 15), payment('parcial', 4, { paidAmount: 500000 }), payment('anulada', 4)]);
    const task = (title, dueDay, extra = {}) => ({ _id: oid(), title, status: 'pendiente', type: 'general',
        dueDate: day(dueDay), assignedTo: sellerId, ...extra });
    const scheduled = task('Hacer la distribución', 7);
    const reminder = (id) => task('Cobrar una cuota', 8, { source: 'cobranzas', type: 'cobranza', installmentId: id });
    const afterWindow = reminder(late._id);
    await CrmTask.collection.insertMany([scheduled, reminder(partial._id), reminder(paid._id), afterWindow,
        task('Privada de otro usuario', 7, { assignedTo: oid() }), task('Trabajo cerrado', 5, { status: 'completada' })]);
    let orderNumber = 0;
    const work = (status, title, extra = {}) => ({ _id: oid(), orderNumber: ++orderNumber, requestedWork: title, status,
        vehicleSnapshot: { brand: 'Toyota', model: 'Corolla' }, assignedTo: sellerId, ...extra });
    const bodywork = work('ingresado', 'Turno con chapista\n\n--- DETALLES SOTE CRM ---\n[¿Cuándo?]: 2026-12-10\n[Tipo de Orden]: Taller');
    const noDate = work('en_trabajo', 'Sin promesa de entrega');
    await WorkshopOrder.collection.insertMany([bodywork, noDate, work('entregado', 'Entregada'), work('cancelado', 'Cancelada')]);

    const feed = await getDashboardPendientes(owner, {}, now);
    assert.equal(feed.total, 7);
    assert.equal(feed.overdueCount, 1);
    assert.equal(feed.hasMore, false);
    assert.deepEqual(feed.items.map(i => i.dueDate), ['2026-12-06', '2026-12-07', '2026-12-07',
        '2026-12-08', '2026-12-09', '2026-12-10', null]);
    assert.equal(feed.items[0].amount, 300000);
    assert.equal(feed.items[0].concept, 'Saldo de prueba');
    assert.match(feed.items[0].detail, /Pago parcial.*Cliente prueba.*QA123AA/);
    assert.equal(feed.items[0].href, '/admin/cuotas?cuota=' + partial._id);
    assert.equal(feed.items.at(-2).title, 'Turno con chapista');
    assert.equal(feed.items.at(-2).detail.includes('Toyota Corolla'), true);
    assert.equal(feed.items.find(x => x.href.endsWith(String(rescheduled._id))).currency, 'USD');
    const jobs = await getDashboardPendientes(owner, { filter: 'trabajos', offset: '1', limit: '2' }, now);
    assert.equal(jobs.total, 5);
    assert.equal(jobs.overdueCount, 1);
    assert.equal(jobs.hasMore, true);
    assert.ok(jobs.items.every(x => x.kind !== 'cobro'));

    const personal = await getDashboardPendientes(seller, {}, now);
    assert.equal(personal.total, 3);
    assert.ok(personal.items.every(i => !('amount' in i) && i.kind !== 'cobro'));
    assert.ok(!JSON.stringify(personal).includes('Privada'));
    await Installment.updateOne({ _id: partial._id }, { $set: { status: 'pagada', paidAmount: 500000 } });
    await CrmTask.updateOne({ _id: scheduled._id }, { $set: { dueDate: day(16) } });
    await WorkshopOrder.updateOne({ _id: bodywork._id }, { $set: { status: 'entregado' } });
    const updated = await getDashboardPendientes(owner, {}, now);
    assert.equal(updated.overdueCount, 0);
    assert.equal(updated.total, 4);
    const pub = task('Control de publicación', 7, { source: 'publication_quality', vehicleId: unitId });
    await CrmTask.collection.insertOne(pub);
    await Installment.collection.insertMany(Array.from({ length: 18 }, () => payment('pendiente', 6)));
    const page1 = await getDashboardPendientes(owner, { limit: '15' }, now);
    const page2 = await getDashboardPendientes(owner, { offset: '15' }, now);
    assert.equal(page1.overdueCount, 18);
    assert.equal(page1.total, 23);
    assert.equal(page1.hasMore, true);
    assert.equal(new Set([...page1.items, ...page2.items].map(i => i.id)).size, 23);
    assert.equal(page2.items.find(i => i.id === 'tarea:' + pub._id).href, '/admin/agenda/publicaciones?vehicleId=' + unitId);
    const viaHttp = await env.call('GET', api, undefined, ownerSession);
    assert.equal(viaHttp.status, 200, JSON.stringify(viaHttp.json));
    assert.ok(Array.isArray(viaHttp.json.items));

    const withCar = task('Hacer la distribución', 22, { vehicleId: unitId, carId: unitId });
    const legacy = task('Coordinar chapista', 26, { carId: String(unitId) });
    const manual = task('Revisar repuesto', 28, { source: 'agenda',
        description: 'Teléfono: privado\r\nVehiculo: Ford Focus gris\r\nNota privada del cliente' });
    const accent = task('Confirmar entrega', 11, { source: 'agenda', description: 'Vehículo: Fiat Argo' });
    const untied = task('Hacer la distribución', 10, { source: 'agenda', vehicleId: 'inválido',
        description: 'Consultar por un Ford Focus gris.\nVehiculo:   \nCliente: privado' });
    const otherSource = task('Verificar datos', 14, { source: 'manual', description: 'Vehículo: dato privado' });
    await CrmTask.collection.insertMany([withCar, legacy, manual, accent, untied, otherSource]);
    const futureOrder = work('en_trabajo', 'Hacer la distribución', { deliveryDate: day(30) });
    await WorkshopOrder.collection.insertOne(futureOrder);

    const clientId = oid();
    const saleId = oid();
    const otherSaleId = oid();
    await Client.collection.insertOne({ _id: clientId, fullName: 'Cliente asignado', phone: 'NO-DIVULGAR' });
    await Sale.collection.insertMany([{ _id: saleId, assignedTo: sellerId, clientId, vehicleId: unitId },
        { _id: otherSaleId, assignedTo: oid(), vehicleId: unitId }]);
    const claim = (title, status, extra = {}) => ({ _id: oid(), title, status, priority: 'medium',
        type: 'Mecánico', assignedTo: sellerId, createdBy: sellerId, description: 'NO-DIVULGAR', ...extra });
    const urgent = claim('Coordinar chapista', 'abierto', { saleId, priority: 'urgent' });
    const expired = claim('Revisar garantía', 'en_curso', { sla: day(6), saleId, client: clientId });
    const foreignSale = claim('Revisar documentación', 'abierto', { sla: day(24), saleId: otherSaleId });
    const other = claim('Consulta de otro responsable', 'abierto', { assignedTo: oid(), sla: day(7) });
    await Complaint.collection.insertMany([urgent, expired, foreignSale, other, claim('Caso cerrado', 'cerrado')]);

    const vehicles = await getDashboardPendientes(owner, { filter: 'vehiculos' }, now);
    assert.deepEqual(new Set(vehicles.items.map(x => x.id)), new Set([
        ...[withCar, legacy, pub, manual, accent].map(task => 'tarea:' + task._id),
        ...[futureOrder, noDate].map(order => 'taller:' + order._id)
    ]));
    assert.equal(vehicles.items.find(x => x.id === 'tarea:' + legacy._id).vehicleLabel, 'Patente QA123AA');
    assert.equal(vehicles.items.find(x => x.id === 'tarea:' + manual._id).vehicleLabel, 'Ford Focus gris');
    assert.equal(vehicles.items.find(x => x.id === 'tarea:' + accent._id).vehicleLabel, 'Fiat Argo');
    assert.doesNotMatch(JSON.stringify(vehicles), /privad/);
    const general = await getDashboardPendientes(owner, { filter: 'agenda' }, now);
    assert.ok(general.items.every(x => x.kind === 'tarea' && !x.vehicleLabel));
    assert.ok(general.items.some(x => x.id === 'tarea:' + untied._id));
    assert.ok(general.items.some(x => x.id === 'tarea:' + otherSource._id));
    const allJobs = await getDashboardPendientes(owner, { filter: 'trabajos' }, now);
    assert.equal(allJobs.total, general.total + vehicles.total);
    const claims = await getDashboardPendientes(owner, { filter: 'reclamos' }, now);
    assert.equal(claims.total, 4);
    assert.equal(claims.overdueCount, 19); // one claim and 18 unpaid installments
    const card = claims.items[0];
    assert.equal(card.id, 'reclamo:' + urgent._id);
    assert.equal(card.priority, 'urgent');
    assert.equal(card.statusLabel, 'Abierto');
    assert.equal(card.dueDate, null);
    assert.equal(card.overdue, false);
    assert.equal(card.href, '/admin/reclamos?reclamo=' + urgent._id);
    assert.equal(card.vehicleLabel, 'Patente QA123AA');
    assert.match(card.detail, /Cliente asignado/);
    assert.doesNotMatch(JSON.stringify(claims.items), /NO-DIVULGAR|"amount"|"notes"|"description"/);
    assert.equal(claims.items.find(x => x.id === 'reclamo:' + expired._id).statusLabel, 'En curso');
    assert.equal(claims.items.find(x => x.id === 'reclamo:' + other._id).overdue, false);
    assert.equal((await getDashboardPendientes(owner, { limit: '1' }, now)).items[0].id, card.id);
    assert.equal((await getDashboardPendientes(seller, { filter: 'reclamos' }, now)).total, 0);
    const claimsOnly = { ...seller, permissions: ['reclamos.read'] };
    const assignedClaims = await getDashboardPendientes(claimsOnly, {}, now);
    assert.equal(assignedClaims.total, 3);
    assert.equal(assignedClaims.overdueCount, 1);
    assert.ok(!assignedClaims.items.find(x => x.id === 'reclamo:' + foreignSale._id).vehicleLabel);
    assert.equal(assignedClaims.items.find(x => x.id === card.id).vehicleLabel, 'Patente QA123AA');
    const link = '/api/admin/reclamos/' + urgent._id;
    const closed = await env.call('PATCH', link, { status: 'cerrado' }, ownerSession);
    assert.equal(closed.status, 200, JSON.stringify(closed.json));
    const afterClose = await env.call('GET', api + '?filter=reclamos', undefined, ownerSession);
    assert.equal(afterClose.status, 200);
    assert.ok(!afterClose.json.items.some(x => x.id === card.id));
    assert.equal(afterClose.json.total, 3);
    assert.equal(await env.models.Transaction.countDocuments(), 0);
    console.log('PASS: cobros, agenda, vehículos, reclamos, fechas argentinas, visibilidad por rol, operaciones y paginación.');
} finally {
    await env.stop();
}
