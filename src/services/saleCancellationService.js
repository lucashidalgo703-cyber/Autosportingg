import mongoose from 'mongoose';
import Sale from '../models/Sale.js';
import Car from '../models/Car.js';
import Reservation from '../models/Reservation.js';
import Transaction from '../models/Transaction.js';
import Installment from '../models/Installment.js';
import { hasPermission, PERMISSIONS } from '../utils/adminPermissions.js';
import { logAudit } from '../utils/auditLogger.js';

const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

async function releaseVehicle(sale, actor, reason, session, historical = false) {
    if (!sale.vehicleId) return { stockState: 'sin_vehiculo', changed: false };
    const car = await Car.findById(sale.vehicleId).session(session);
    if (!car) return { stockState: 'vehiculo_no_encontrado', changed: false };
    const otherSale = await Sale.exists({ vehicleId: car._id, _id: { $ne: sale._id }, status: { $ne: 'cancelada' } }).session(session);
    if (otherSale) return { stockState: 'otra_venta_vigente', changed: false };
    const reservation = await Reservation.exists({ vehicleId: car._id, status: 'activa', expiresAt: { $gt: new Date() } }).session(session);
    const stockState = reservation ? 'Reservado' : 'Disponible';
    if (car.status === stockState && car.sold === false && !car.soldAt) return { stockState, changed: false };
    // A historical repair must not undo a later operational decision (for
    // example, a manual pause). Only the stale sale marker is repaired here.
    if (historical && (!['Disponible', 'Vendido'].includes(car.status) || car.sold !== true)) {
        fail('El estado actual del vehículo requiere revisión antes de conciliar el inventario.', 409);
    }
    const oldValue = { status: car.status, sold: car.sold, soldAt: car.soldAt };
    car.status = stockState;
    car.sold = false;
    car.soldAt = undefined;
    car.auditLog ||= [];
    car.auditLog.push({ action: 'VENTA_ANULADA', field: 'status', oldValue: oldValue.status,
        newValue: stockState, user: actor, source: 'CRM_V2',
        details: `Venta ${sale._id} anulada. Marca de vendido ${oldValue.sold} → false; fecha de venta ${oldValue.soldAt?.toISOString() || 'sin fecha'} retirada. Motivo: ${reason}` });
    await car.save({ session });
    return { stockState, changed: true };
}

// Cancellation releases only the vehicle sold in this operation. Received
// trade-ins, reservations already converted, and financial records retain their
// own reversal/reconciliation workflows.
export async function cancelSaleAtomic(saleId, reason, user, req = null) {
    if (!['owner', 'admin'].includes(user?.role) && !hasPermission(user, PERMISSIONS.VENTAS_CANCEL)) fail('No tienes permisos para anular ventas.', 403);
    if (typeof reason !== 'string' || !reason.trim()) fail('El motivo de anulación es obligatorio.');
    if (!mongoose.isValidObjectId(saleId)) fail('La venta indicada no es válida.');
    const cleanReason = reason.trim();
    const actor = user.username || user.name || 'Admin';
    const session = await mongoose.startSession();
    let result;
    try {
        await session.withTransaction(async () => {
            const sale = await Sale.findById(saleId).session(session);
            if (!sale) fail('Sale not found', 404);
            if (sale.status === 'cancelada') fail('La venta ya se encuentra anulada.');

            // Session reads must be sequential inside a transaction.
            const hasTransactions = await Transaction.exists({ saleId: sale._id }).session(session);
            const hasInstallments = await Installment.exists({ saleId: sale._id }).session(session);
            if ((hasTransactions || hasInstallments) && !['owner', 'admin'].includes(user.role)) {
                fail('La venta tiene movimientos o cuotas. Solo un administrador puede anularla.', 403);
            }

            const previousStatus = sale.status;
            const { stockState } = await releaseVehicle(sale, actor, cleanReason, session);

            sale.status = 'cancelada';
            sale.cancelledAt = new Date();
            sale.cancelledBy = actor;
            sale.cancellationReason = cleanReason;
            sale.saleAuditLog ||= [];
            sale.saleAuditLog.push({ action: 'VENTA_ANULADA', field: 'status', oldValue: previousStatus,
                newValue: 'cancelada', details: `Motivo: ${cleanReason}. Inventario: ${stockState}.`, user: actor, source: 'CRM_V2' });
            await sale.save({ session });
            await logAudit({ req: req || { user }, action: 'VENTA_ANULADA', module: 'ventas', entityType: 'Sale',
                entityId: sale._id, entityLabel: 'Venta', description: `Se anuló la venta por motivo: ${cleanReason}.`,
                metadata: { reason: cleanReason, previousStatus, vehicleId: sale.vehicleId, stockState }, strict: true, session });
            result = { saleId: sale._id, stockState };
        });
    } finally { await session.endSession(); }
    return result;
}

// Explicit, idempotent repair for a previously cancelled operation. Calling this
// never cancels another sale or restores converted deposits/received trade-ins.
export async function reconcileCancelledSaleStockAtomic(saleId, reason, user, req = null, expectedVehicleId = null) {
    if (!['owner', 'admin'].includes(user?.role)) fail('Solo administración puede conciliar el inventario de una venta anulada.', 403);
    if (typeof reason !== 'string' || !reason.trim()) fail('El motivo de conciliación es obligatorio.');
    if (!mongoose.isValidObjectId(saleId)) fail('La venta indicada no es válida.');
    const actor = user.username || user.name || 'Admin';
    const session = await mongoose.startSession();
    let result;
    try {
        await session.withTransaction(async () => {
            const sale = await Sale.findById(saleId).session(session);
            if (!sale) fail('Sale not found', 404);
            if (sale.status !== 'cancelada') fail('Solo se puede conciliar una venta ya anulada.', 409);
            if (expectedVehicleId && String(sale.vehicleId || '') !== String(expectedVehicleId)) fail('El vehículo de la venta cambió. Revisá la operación antes de conciliar.', 409);
            result = { saleId: sale._id, ...await releaseVehicle(sale, actor, reason.trim(), session, true) };
            if (!result.changed) return;
            // Saving Sale makes repairs serialize with changes to the same sale.
            sale.saleAuditLog ||= [];
            sale.saleAuditLog.push({ action: 'STOCK_CONCILIADO', details: `Inventario: ${result.stockState}. Motivo: ${reason.trim()}`, user: actor, source: 'CRM_V2' });
            await sale.save({ session });
            await logAudit({ req: req || { user }, action: 'STOCK_VENTA_ANULADA_CONCILIADO', module: 'ventas', entityType: 'Sale',
                entityId: sale._id, entityLabel: 'Venta', description: 'Inventario conciliado para una venta ya anulada.',
                metadata: { reason: reason.trim(), vehicleId: sale.vehicleId, stockState: result.stockState }, strict: true, session });
        });
    } finally { await session.endSession(); }
    return result;
}
