import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import Account from '../models/Account.js';
import AuditLog from '../models/AuditLog.js';
import Transaction from '../models/Transaction.js';

function rejectTransfer(message, status = 400) {
    throw Object.assign(new Error(message), { status });
}

function positiveAmount(value, label) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) rejectTransfer(label);
    return number;
}

const digest = value => createHash('sha256').update(value).digest('hex');

export async function recordAccountTransfer(user, input) {
    const key = input.idempotencyKey;
    if (typeof key !== 'string' || !key.trim() || key.length > 200) rejectTransfer('Falta un identificador válido para la transferencia.');
    const sourceId = input.sourceAccountId || input.fromAccountId;
    const destId = input.destAccountId || input.toAccountId;
    if (![sourceId, destId].every(id => typeof id === 'string' && mongoose.isObjectIdOrHexString(id))) rejectTransfer('Seleccioná las dos cuentas.');
    if (sourceId.toLowerCase() === destId.toLowerCase()) rejectTransfer('Origen y destino deben ser diferentes.');
    const amount = positiveAmount(input.amount, 'Monto inválido.');
    const date = input.date ? new Date(input.date) : new Date();
    if (!Number.isFinite(date.getTime())) rejectTransfer('Fecha de transferencia inválida.');
    const rate = input.exchangeRate == null ? null : positiveAmount(input.exchangeRate, 'Cotización inválida.');
    const destination = input.destAmount == null ? null : positiveAmount(input.destAmount, 'Monto de destino inválido.');
    const concept = input.concept || 'Transferencia entre cuentas';
    const notes = input.notes || '';
    const fingerprint = digest(JSON.stringify([sourceId.toLowerCase(), destId.toLowerCase(), amount,
        input.currency, destination, rate, input.date ? date.toISOString() : null, concept, notes]));
    // Stable primary keys let the database arbitrate concurrent retries without a new index.
    const legId = side => new mongoose.Types.ObjectId(digest('account-transfer:' + side + ':' + key).slice(0, 24));
    const debitId = legId('debit');
    const creditId = legId('credit');
    const actor = user.username || user.name || user.email || 'Admin';

    async function recorded(session) {
        const debit = await Transaction.findById(debitId).session(session).select('transferFingerprint').lean();
        if (!debit) return false;
        if (debit.transferFingerprint !== fingerprint) rejectTransfer('El identificador corresponde a otra transferencia.', 409);
        return true;
    }

    let duplicate;
    try {
        duplicate = await mongoose.connection.transaction(async session => {
            if (await recorded(session)) return true;
            const accounts = await Account.find({ _id: { $in: [sourceId, destId] } }).session(session);
            const from = accounts.find(a => a._id.equals(sourceId));
            const to = accounts.find(a => a._id.equals(destId));
            if (!from || !to) rejectTransfer('Cuentas no encontradas.', 404);
            if (from.currency !== input.currency) rejectTransfer('La moneda de origen no coincide.');
            const conversion = from.currency !== to.currency;
            if (conversion && (!rate || !destination)) rejectTransfer('Indicá cotización e importe de destino.');
            const creditAmount = conversion ? destination : amount;
            const common = { date, concept, notes, module: 'crm_v2', source: 'manual', paymentMethod: 'otro',
                category: 'Transferencia Interna', status: 'activo', createdBy: actor,
                exchangeRate: conversion ? rate : undefined, conversionDate: conversion ? date : undefined };
            const audit = direction => [{ action: 'CREACION', details: 'Transferencia ' + direction, user: actor }];
            await new Transaction({ ...common, _id: debitId, type: 'Egreso', currency: from.currency, amount,
                accountId: from._id, transferCounterpartId: creditId, transferFingerprint: fingerprint,
                description: 'Transferencia enviada a ' + to.name + (conversion ? ' (Conv. a ' + to.currency + ' @ ' + rate + ')' : ''), transactionAuditLog: audit('saliente') }).save({ session });
            await Account.updateOne({ _id: from._id }, { $inc: { balance: -amount } }, { session });
            await new Transaction({ ...common, _id: creditId, type: 'Ingreso', currency: to.currency, amount: creditAmount,
                accountId: to._id, transferCounterpartId: debitId,
                description: 'Transferencia recibida de ' + from.name + (conversion ? ' (Conv. de ' + from.currency + ' @ ' + rate + ')' : ''), transactionAuditLog: audit('entrante') }).save({ session });
            await Account.updateOne({ _id: to._id }, { $inc: { balance: creditAmount } }, { session });
            await AuditLog.create([{ action: 'TRANSFERENCIA_INTERNA', module: 'finanzas', entityType: 'Transaction',
                entityId: String(debitId), userId: user.id || user._id, userName: actor, userRole: user.role,
                description: 'Transferencia de ' + from.currency + ' ' + amount + ' desde ' + from.name + ' a ' + to.name,
                metadata: { creditId: String(creditId) } }], { session });
            return false;
        });
    } catch (error) {
        if (error.code !== 11000 || !await recorded(null)) throw error;
        duplicate = true;
    }
    const transactions = await Promise.all([debitId, creditId].map(id => Transaction.findById(id).populate('accountId')));
    return { message: 'Transferencia exitosa', transactions, duplicate };
}
