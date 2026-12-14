import mongoose from 'mongoose';
import Transaction from '../models/Transaction.js';
import { normalizeFinanceDate } from '../utils/financeDates.js';

const schema = new mongoose.Schema({
    ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    creditor: { type: String, required: true, trim: true },
    currency: { type: String, enum: ['ARS', 'USD'], required: true },
    opening: { type: Number, min: 0, required: true },
    openingDate: { type: Date, required: true },
    entries: [{
        date: { type: Date, required: true },
        detail: { type: String, required: true, maxlength: 200 },
        amount: { type: Number, required: true, min: 0.01 },
        transactionId: mongoose.Schema.Types.ObjectId
    }]
}, { timestamps: true, optimisticConcurrency: true });
schema.index({ 'entries.transactionId': 1 }, { unique: true, sparse: true });
export const OwnerLedger = mongoose.models.OwnerLedger || mongoose.model('OwnerLedger', schema);

const cents = n => Math.round(n * 100);
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const byOwner = user => {
    const ownerId = user?.id || user?.userId;
    if (user?.role !== 'owner' || !mongoose.isObjectIdOrHexString(ownerId)) fail('Solo el titular puede consultar su cuenta.', 403);
    return { ownerId };
};

export function ledgerSummary(book, movements) {
    let balance = cents(book.opening);
    const entries = book.entries.map(entry => {
        const payment = Boolean(entry.transactionId);
        const tx = payment && movements.get(String(entry.transactionId));
        const valid = !payment || Boolean(tx && tx.status === 'activo' && tx.type === 'Egreso'
            && tx.currency === book.currency && cents(tx.amount) === cents(entry.amount));
        if (valid) balance += (payment ? -1 : 1) * cents(entry.amount);
        return { date: entry.date, detail: entry.detail, amount: entry.amount, payment, valid };
    });
    return { id: book._id, creditor: book.creditor, currency: book.currency, opening: book.opening,
        openingDate: book.openingDate, entries, balance: balance / 100, version: book.__v };
}

export async function readLedgers(user) {
    const books = await OwnerLedger.find(byOwner(user)).lean();
    const ids = books.flatMap(b => b.entries.map(e => e.transactionId).filter(Boolean));
    const payments = ids.length ? await Transaction.find({ _id: { $in: ids } }).select('type status currency amount').lean() : [];
    const map = new Map(payments.map(t => [String(t._id), t]));
    return books.map(b => ledgerSummary(b, map));
}

export async function appendLedgerEntry(user, id, input) {
    const filter = byOwner(user);
    if (!mongoose.isObjectIdOrHexString(id)) fail('Cuenta inválida.');
    const book = await OwnerLedger.findOne({ ...filter, _id: id });
    if (!book) fail('Cuenta inexistente.', 404);
    if (input.version !== book.__v) fail('La cuenta cambió. Actualizá antes de continuar.', 409);
    let entry;
    if (input.kind === 'payment') {
        if (!mongoose.isObjectIdOrHexString(input.transactionId)) fail('Elegí un pago.');
        const tx = await Transaction.findOne({ _id: input.transactionId, type: 'Egreso', status: 'activo', module: 'crm_v2',
            currency: book.currency, beneficiary: book.creditor, date: { $gte: book.openingDate } });
        if (!tx || await OwnerLedger.exists({ 'entries.transactionId': tx._id })) fail('Pago no disponible o ya vinculado.', 409);
        entry = { date: tx.date, amount: tx.amount, detail: tx.concept || tx.description, transactionId: tx._id };
    } else if (input.kind === 'charge') {
        const detail = typeof input.detail === 'string' ? input.detail.trim() : '';
        if (!detail || detail.length > 200 || typeof input.amount !== 'number' || !(input.amount > 0)
            || !Number.isSafeInteger(cents(input.amount)) || cents(input.amount) / 100 !== input.amount
            || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) fail('Revisá fecha, importe y motivo.');
        const date = normalizeFinanceDate(input.date);
        if (date < book.openingDate) fail('La fecha es anterior a la apertura.');
        entry = { date, amount: input.amount, detail };
    } else fail('Movimiento inválido.');
    book.entries.push(entry);
    await book.save();
}

export async function availablePayments(user, id) {
    const filter = byOwner(user);
    if (!mongoose.isObjectIdOrHexString(id)) fail('Cuenta inválida.');
    const book = await OwnerLedger.findOne({ ...filter, _id: id }).lean();
    if (!book) fail('Cuenta inexistente.', 404);
    const linked = await OwnerLedger.distinct('entries.transactionId');
    return Transaction.find({ _id: { $nin: linked }, module: 'crm_v2', status: 'activo', type: 'Egreso',
        currency: book.currency, beneficiary: book.creditor, date: { $gte: book.openingDate } })
        .sort({ date: -1 }).select('date amount concept').lean();
}
