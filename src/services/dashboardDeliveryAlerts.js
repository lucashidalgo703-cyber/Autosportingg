import Car from '../models/Car.js';
import Sale from '../models/Sale.js';
import { hasPermission, PERMISSIONS } from '../utils/adminPermissions.js';
import { isActiveStock } from '../utils/inventoryStock.js';
import { sellerScope } from './sellerAccessService.js';
import { operationalSaleScope } from './operationalSalesService.js';

export const saleStages = ['confirmada', 'pendiente_entrega', 'entregada'];
const vehicleFields = 'brand name model year plateOrVin';
const kinds = ['fotos', 'documentos', 'autos'];
// The same predicate is used in MongoDB and when processing an individual stock record.
const usablePhoto = /^(?!\s*(?:[^?#]*\/)?(?:placeholder|no-image|sin-foto)(?:[.\-/?#]|$))(?=[\s\S]*\S)/i;
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' });
const day = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toISOString().slice(0, 10) : null;
const id = value => String(value._id);
function carInfo(car, fallback) {
    const model = String(car?.name || car?.model || '').trim();
    const brand = String(car?.brand || '').trim();
    return { title: [brand && !model.toLowerCase().startsWith(brand.toLowerCase()) && brand, model, car?.year].filter(Boolean).join(' ') || fallback,
        plate: car?.plateOrVin || '' };
}
export function deliveryAlertRow(sale, kind, today) {
    if (!saleStages.includes(sale.status)) return null;
    const doc = kind === 'documentos';
    if (doc ? ['entregado', 'cancelado'].includes(sale.expedienteStatus)
        : sale.status === 'entregada' || sale.deliveryStatus === 'entregado' || Boolean(sale.actualDeliveryDate)) return null;
    const ready = doc ? sale.documentationStatus === 'completo' || ['listo','transferido','finalizado'].includes(sale.expedienteStatus) : sale.deliveryStatus === 'listo_para_entregar';
    const observed = doc && sale.expedienteStatus === 'observado';
    const date = day(doc ? sale.expedienteDueDate : sale.estimatedDeliveryDate);
    const urgency = date && date < today ? 'vencido' : date === today ? 'hoy' : observed ? 'observado' : ready ? 'listo' : 'pendiente';
    return { key: kind + ':' + id(sale), kind, ...carInfo(sale.vehicleId, 'Venta ' + id(sale).slice(-6).toUpperCase()), date, urgency,
        description: doc ? observed ? 'Revisar la observación del expediente' : ready ? 'Confirmar la entrega de la documentación' : 'Completar el expediente y entregar la documentación'
            : ready ? 'Coordinar el retiro y registrar la entrega' : sale.deliveryStatus === 'preparando' ? 'Terminar la preparación y registrar la entrega' : 'Coordinar la entrega del vehículo',
        href: doc ? '/admin/expedientes/' + id(sale) + '?returnTo=/admin' : '/admin/ventas/' + id(sale) + '?returnTo=/admin#estados-operativos' };
}
export function photoAlertRow(car) {
    if (!isActiveStock(car) || ['vendido','cerrado','cancelado'].includes(car.consignmentStatus)) return null;
    if ([car.coverImage, ...(Array.isArray(car.images) ? car.images : [])].some(x => typeof x === 'string' && usablePhoto.test(x))) return null;
    return { key: 'fotos:' + id(car), kind: 'fotos', ...carInfo(car, 'Vehículo sin nombre'), date: null, urgency: 'pendiente',
        description: 'Cargar la primera foto para la ficha del vehículo', href: '/admin/stock/' + id(car) + '?returnTo=/admin#fotos-del-vehiculo' };
}

export async function getDeliveryAlerts(user, params = {}, now = new Date()) {
    const access = { fotos: hasPermission(user, PERMISSIONS.STOCK_READ), documentos: hasPermission(user, PERMISSIONS.GESTORIA_READ), autos: hasPermission(user, PERMISSIONS.VENTAS_READ) };
    const allowed = kinds.filter(k => access[k]);
    const filter = params.filter ?? 'todos';
    const page = Number(params.page ?? 1);
    if (!allowed.length || (kinds.includes(filter) && !access[filter])) throw Object.assign(new Error('No tenés acceso a estas alertas.'), { status: 403 });
    if ((filter !== 'todos' && !allowed.includes(filter)) || !Number.isSafeInteger(page) || page < 1) throw Object.assign(new Error('Filtro o página inválidos.'), { status: 400 });
    const base = { status: { $in: saleStages } };
    // Query each module with the same visibility as its destination. Include historical handovers only when their paperwork is still open.
    const [cars, docs, sales] = await Promise.all([
        access.fotos ? Car.find({ sold: { $ne: true }, status: { $nin: ['Vendido','Cancelado','Anulado','Eliminado'] }, consignmentStatus: { $nin: ['vendido','cerrado','cancelado'] },
            $nor: [{ images: usablePhoto }, { coverImage: usablePhoto }] }).select(vehicleFields + ' status').lean() : [],
        access.documentos ? Sale.find({ ...base, ...operationalSaleScope(user), expedienteStatus: { $nin: ['entregado','cancelado'] } })
            .select('vehicleId status expedienteStatus documentationStatus expedienteDueDate').populate('vehicleId', vehicleFields).lean() : [],
        access.autos ? Sale.find({ ...sellerScope(user), status: { $in: ['confirmada','pendiente_entrega'] }, deliveryStatus: { $ne: 'entregado' }, actualDeliveryDate: null })
            .select('vehicleId status deliveryStatus actualDeliveryDate estimatedDeliveryDate').populate('vehicleId', vehicleFields).lean() : []
    ]);
    const today = dayFormat.format(now);
    const all = [...cars.map(photoAlertRow), ...docs.map(s => deliveryAlertRow(s,'documentos',today)), ...sales.map(s => deliveryAlertRow(s,'autos',today))].filter(Boolean);
    const counts = Object.fromEntries(allowed.map(k => [k, 0]));
    for (const row of all) counts[row.kind]++;
    const rank = { vencido: 0, hoy: 1, observado: 2, listo: 3, pendiente: 4 };
    const rows = all.filter(row => filter === 'todos' || row.kind === filter).sort((a,b) =>
        rank[a.urgency] - rank[b.urgency] || (a.date || '9999').localeCompare(b.date || '9999') || a.title.localeCompare(b.title,'es') || a.key.localeCompare(b.key));
    const size = 5, pages = Math.max(1, Math.ceil(rows.length / size)), current = Math.min(page,pages);
    return { counts, total: all.length, overdue: all.filter(x=>x.urgency==='vencido').length, matched: rows.length, page: current, pages, items: rows.slice((current-1)*size,current*size) };
}
