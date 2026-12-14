// Private input stays outside the repository. By default validate and report
// only. An explicit approval digest must match the exact owner and content.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import connectDB from '../src/config/db.js';
import Sale from '../src/models/Sale.js';
import AdminUser from '../src/models/AdminUser.js';
import Transaction from '../src/models/Transaction.js';
import '../src/models/Car.js';
import '../src/models/Reservation.js';
import { computeSaleProfit } from '../src/utils/saleCommercial.js';
import { isMySaleOrReservation } from '../src/utils/saleOwnership.js';
import { commissionHistory, commissionSummary } from '../src/utils/mySaleCommission.js';
import { loadMySaleReview } from '../src/services/mySaleReviewService.js';

export async function importOwnerCommissions(input, approval = null) {
    const { expected, ...data } = input;
    assert.equal(data.version, 1);
    assert(data.lines.length > 0 && !Object.hasOwn(data, '_id'));
    const refs = [...data.lines, ...data.exclude];
    const ids = refs.map(r => r.saleId);
    assert.equal(new Set(ids).size, ids.length);
    const saleRows = await Sale.find({ _id: { $in: ids } })
        .select('assignedTo salesperson salespersonId user vehicleId status salePrice saleCurrency exchangeRate saleExpenses commissionSettings tradeIns tradeInTotalAmount paymentMethod reservationId financingDetails installmentsCount depositAppliedCurrency depositAppliedAmount')
        .populate('vehicleId', 'name brand year plateOrVin investor jointOwnership agencyOwned consignedBy isSharedInvestment origin origen purchasePaymentState.isSharedInvestment purchasePaymentState.partnerPercentage purchasePrice currency purchaseCurrency tradeInOrigin expenses status')
        .populate('reservationId', 'depositAmount depositCurrency')
        .lean();
    assert.equal(saleRows.length, ids.length, 'Falta una venta del corte');
    const assigned = [...new Set(saleRows.filter(s => s.assignedTo).map(s => String(s.assignedTo)))];
    assert.equal(assigned.length, 1, 'Titular ambiguo');
    const owner = await AdminUser.findOne({ _id: assigned[0], role: 'owner', active: true }).select('name role email').lean();
    assert(owner, 'Titular inactivo o incorrecto');
    const user = { id: String(owner._id), username: owner.name, role: owner.role, email: owner.email };
    // Match the legacy trade-in fallback of the sales API and refuse a stale
    // owner history. A changed roster requires a new review before activation.
    const remaining = await Sale.find({ _id: { $nin: ids }, status: { $ne: 'cancelada' } })
        .select('assignedTo salesperson salespersonId user status vehicleId tradeIns saleCurrency salePrice tradeInTotalAmount paymentMethod exchangeRate reservationId financingDetails installmentsCount depositAppliedCurrency depositAppliedAmount')
        .populate('vehicleId', 'year plateOrVin').lean();
    assert(!remaining.some(s => ['confirmada', 'pendiente_entrega', 'entregada'].includes(s.status)
        && isMySaleOrReservation(s, user)), 'Se agregaron ventas del titular. Actualizar el corte.');
    const origins = new Map();
    for (const sale of [...saleRows, ...remaining]) {
        for (const trade of sale.tradeIns || []) {
            if (trade.linkedStockCarId) origins.set(String(trade.linkedStockCarId),
                { saleId: sale._id, value: trade.estimatedValue, currency: trade.currency || sale.saleCurrency });
        }
    }
    const plan = { _id: user.id, ...data };
    const collection = mongoose.connection.db.collection('ownerCommissionReviews');
    const prior = await collection.findOne({ _id: user.id });
    if (prior) assert.deepEqual(prior, plan, 'Ya hay una conciliación distinta. No se sobrescribe.');
    for (const s of saleRows) {
        assert(isMySaleOrReservation(s, user), 'Cambió la asignación de una operación');
        assert.equal(String(s.vehicleId?._id), refs.find(l => l.saleId === String(s._id)).vehicleId);
        s.canViewCostAndProfit = true;
        s.profitability = computeSaleProfit({ salePrice: s.salePrice, saleCurrency: s.saleCurrency,
            vehicle: s.vehicleId, legacyTradeInOrigin: origins.get(String(s.vehicleId._id)), vehicleExpenses: s.vehicleId.expenses, saleExpenses: s.saleExpenses,
            commissionSettings: s.commissionSettings, exchangeRate: s.exchangeRate });
    }
    const aliases = plan.supplements.flatMap(r => [r.vehicleId, r.originId]);
    assert(!await Sale.exists({ vehicleId: { $in: aliases }, status: { $ne: 'cancelada' } }), 'Ya existe una venta para el antecedente');
    for (const p of [plan.advance, ...plan.ignoredPayments]) {
        assert(await Transaction.exists({ _id: p.transactionId, type: 'Egreso', accountId: p.accountId,
            amount: p.amount, currency: p.currency, saleId: p.saleId || null, status: 'activo' }), 'Revisar referencias de pagos');
    }
    const review = await loadMySaleReview(user, [...saleRows, ...remaining], plan);
    assert.deepEqual(review.projection.issues, []);
    const sales = commissionHistory(saleRows, review.projection);
    for (const line of plan.lines) {
        if (!line.confirmedCollections) continue;
        const evidence = review.rows[line.saleId];
        assert(evidence?.includedDeposit, 'Revisar la entrega y la seña confirmadas');
        const numbers = line.confirmedCollections.installments.map(c => c.number).sort((a, b) => a - b);
        assert.deepEqual(evidence.confirmedInstallments, numbers, 'Revisar las cuotas confirmadas del corte');
    }
    const summary = commissionSummary(sales, 'agency', 5, [...sales, ...remaining], review);
    assert.equal(summary.missing, 0);
    const checks = { count: summary.rows.size, totals: summary.totals,
        net: summary.afterAdvances, groups: summary.groups, allocation: summary.allocation };
    assert.deepEqual(checks, expected, 'El corte cambió. Revisar antes de aplicar.');
    const digest = createHash('sha256').update(JSON.stringify({ plan, checks })).digest('hex');
    if (approval != null) {
        assert.equal(approval, digest, 'La confirmación no corresponde al corte verificado');
        if (!prior) await collection.insertOne(plan);
        assert.deepEqual(await collection.findOne({ _id: user.id }), plan);
    }
    return { state: prior ? 'sin cambios' : approval ? 'conciliación guardada' : 'simulación', digest, checks };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        const [, , file, option, digest] = process.argv;
        assert(file && (!option || (option === '--apply' && /^[a-f0-9]{64}$/.test(digest))), 'Se requiere un archivo de conciliación válido');
        const input = JSON.parse(readFileSync(file, 'utf8'));
        await connectDB();
        console.log(JSON.stringify(await importOwnerCommissions(input, option ? digest : null), null, 2));
    } finally {
        await mongoose.disconnect();
    }
}
