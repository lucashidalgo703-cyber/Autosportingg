import mongoose from 'mongoose';
import Transaction from '../models/Transaction.js';
import Account from '../models/Account.js';
import FixedExpense from '../models/FixedExpense.js';
import { isExpenseAccount } from '../utils/expenseAccounts.js';

async function matchFilter(item, session) {
    const accounts = await Account.find({ currency: item.currency, isActive: { $ne: false } })
        .select('name currency isActive').session(session).lean();
    const ids = accounts.filter(account => isExpenseAccount(account)).map(account => account._id);
    return {
        type: 'Egreso', status: 'activo', currency: item.currency, amount: item.amount,
        accountId: { $in: ids }, accountDebitApplied: { $ne: false }, accountAssignmentStatus: { $ne: 'pending' },
        fixedExpenseLink: null, transferCounterpartId: null, transferFingerprint: { $in: [null, ''] },
        category: { $not: /transferencia (?:interna|entre cuentas)|traspaso/i },
        idempotencyKey: { $not: /^(?:fixed-expense|transfer):/ }, notes: { $not: /\[GASTO_FIJO:/ },
        source: { $nin: ['venta', 'reserva', 'cuota'] }, saleId: null, installmentId: null, reservationId: null,
        carId: null, vehicleId: null, gestoriaId: null, paymentDestination: null, 'paymentSplits.0': { $exists: false },
        date: { $lte: new Date() }
    };
}

export async function listFixedExpenseMatches(ruleId, period) {
    const rule = await FixedExpense.findById(ruleId).lean();
    const item = rule?.instances.find(i => i.period === period);
    if (!item || item.status !== 'pendiente' || !(item.amount > 0)) throw new Error('Elegí un gasto pendiente con importe positivo.');
    const query = await matchFilter({ amount: item.amount, currency: item.currency || rule.currency }, null);
    const used = await FixedExpense.distinct('instances.transactionId');
    const rows = await Transaction.find({ ...query, _id: { $nin: used } })
        .select('description concept bankDescription beneficiary date amount currency accountId')
        .populate('accountId', 'name').sort({ date: -1, _id: -1 }).limit(100).lean();
    return rows.map(row => ({ id: String(row._id), date: row.date, amount: row.amount, currency: row.currency,
        description: row.concept || row.description || row.bankDescription, beneficiary: row.beneficiary, accountName: row.accountId?.name }));
}

// Claim only the reference, never the amount, account, payment date, status or treasury effect.
// A concurrent claim conflicts on the same document and rechecks the filter on retry.
export async function linkPriorExpense(item, transactionId, session) {
    if (!mongoose.isObjectIdOrHexString(transactionId) || !(item.amount > 0)) throw new Error('Elegí un egreso existente.');
    if (await FixedExpense.exists({ 'instances.transactionId': transactionId }).session(session)) {
        throw new Error('El movimiento ya está vinculado a otro gasto fijo.');
    }
    const tx = await Transaction.findOneAndUpdate({ _id: transactionId, ...await matchFilter(item, session) },
        { $set: { fixedExpenseLink: item._id } }, { session, timestamps: false }).lean();
    if (!tx) throw new Error('El egreso no está disponible o no coincide con el monto y la moneda del gasto.');
    item.transactionId = tx._id;
    item.paidAt = tx.date;
    item.accountId = tx.accountId;
    item.paymentMethod = tx.paymentMethod || 'otro';
}

export async function unlinkPriorExpense(item, session) {
    const result = await Transaction.updateOne({ _id: item.transactionId, fixedExpenseLink: item._id },
        { $unset: { fixedExpenseLink: 1 } }, { session, timestamps: false });
    if (!result.matchedCount) throw new Error('El vínculo cambió. Revisá el movimiento antes de continuar.');
    item.transactionId = undefined;
}
