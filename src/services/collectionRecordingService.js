import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Transaction from '../models/Transaction.js';
import Account from '../models/Account.js';
import Installment from '../models/Installment.js';
import Sale from '../models/Sale.js';
import Reservation from '../models/Reservation.js';
import Client from '../models/Client.js';
import Car from '../models/Car.js';
import Gestoria from '../models/Gestoria.js';
import CollectionRecordingOperation from '../models/CollectionRecordingOperation.js';
import { roundMoney } from '../utils/saleCommercial.js';
import { registerCollectionForTreasury } from './treasuryStrategicService.js';
import { maybeTriggerPostOperationAudit } from './permanentAuditService.js';

const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const idOf = value => String(value?._id || value || '');
const validId = value => mongoose.isValidObjectId(value);
const actor = user => user?.username || user?.name || user?.email || 'Admin';
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
let storageReady;
export function createCollectionRecordingStorage() {
    return storageReady ||= CollectionRecordingOperation.createCollection().catch(error => { storageReady = null; throw error; });
}

export async function syncRecordedCollection(transactionId, user, options = {}) {
    // This claim prevents two lost-response retries from running distribution
    // concurrently. An uncertain distribution is left for existing treasury review.
    const operation = await CollectionRecordingOperation.findOneAndUpdate({ transactionId, treasuryState: 'pending' },
        { $set: { treasuryState: 'running' } }, { new: true }).lean();
    if (!operation) return (await CollectionRecordingOperation.findOne({ transactionId }).lean())?.treasuryResult || null;
    try {
        const tx = await Transaction.findById(transactionId);
        const result = await registerCollectionForTreasury(tx, { user, isTreasuryUnlocked: Boolean(options.isTreasuryUnlocked) });
        await CollectionRecordingOperation.updateOne({ _id: operation._id, treasuryState: 'running' }, { $set: { treasuryState: 'done', treasuryResult: result } });
        return result;
    } catch {
        const result = { status: 'pending_distribution', reason: 'confirmation_pending', message: 'Cobro registrado. Revisá su distribución en Tesorería.' };
        await CollectionRecordingOperation.updateOne({ _id: operation._id, treasuryState: 'running' }, { $set: { treasuryState: 'uncertain', treasuryResult: result } });
        return result;
    }
}

async function collectionInSession(user, input, options, session) {
    const amount = roundMoney(Number(input.amount));
    if (!Number.isFinite(Number(input.amount)) || amount < 0 || options.strictDestination && amount <= 0) fail('Ingresá un importe válido mayor a cero.');
    if (!['ARS', 'USD'].includes(input.currency)) fail('Seleccioná ARS o USD.');
    if (!String(input.concept || '').trim() || !String(input.category || '').trim()) fail('Completá el concepto y la categoría del cobro.');
    if (input.status && input.status !== 'activo') fail('La acreditación debe registrar un ingreso activo.');
    const date = input.date ? new Date(input.date) : new Date();
    if (!Number.isFinite(date.getTime())) fail('La fecha del cobro no es válida.');
    const key = String(input.idempotencyKey || options.idempotencyKey || crypto.randomUUID()).trim();
    if (key.length > 180) fail('Identificador del cobro inválido.');
    const operationId = hash('crm-collection:' + key);
    const fingerprint = hash(JSON.stringify({ amount, currency: input.currency, saleId: idOf(input.saleId), reservationId: idOf(input.reservationId),
        clientId: idOf(input.clientId), vehicleId: idOf(input.vehicleId), installmentId: idOf(input.installmentId),
        accountId: idOf(input.accountId), paymentDestination: input.paymentDestination || '', gestoriaId: idOf(input.gestoriaId),
        date: input.date ? date.toISOString() : null, concept: input.concept, category: input.category, notes: input.notes || '', paymentMethod: input.paymentMethod || 'transferencia' }));
    const prior = await CollectionRecordingOperation.findById(operationId).session(session).lean();
    if (prior) {
        if (prior.fingerprint !== fingerprint) fail('Este identificador ya corresponde a otro cobro.', 409);
        const transaction = await Transaction.findById(prior.transactionId).session(session);
        if (!transaction) fail('El cobro requiere revisión en Finanzas.', 409);
        const installment = transaction.installmentId ? await Installment.findById(transaction.installmentId).session(session) : null;
        return { transaction, installment, duplicate: true };
    }
    let sale = null, installment = null, procedure = null;
    if (input.saleId) {
        if (!validId(input.saleId)) fail('Venta no válida.');
        sale = await Sale.findById(input.saleId).session(session);
        if (!sale || sale.status === 'cancelada') fail('La venta no está disponible.', 409);
        if (options.strictDestination && (idOf(sale.clientId) !== idOf(input.clientId) || idOf(sale.vehicleId) !== idOf(input.vehicleId))) fail('El comprador o vehículo de la operación cambió.', 409);
        // Serialize receipt confirmations against each other and sale edits.
        await Sale.updateOne({ _id: sale._id, status: { $ne: 'cancelada' } }, { $inc: { buyerPortalUploadSequence: 1 } }, { session, timestamps: false });
    }
    for (const [field, Model] of [['reservationId', Reservation], ['clientId', Client], ['vehicleId', Car]]) {
        if (input[field] && (!validId(input[field]) || !await Model.exists({ _id: input[field] }).session(session))) fail('El vínculo del cobro ya no está disponible.', 409);
    }
    if (input.gestoriaId) {
        if (!validId(input.gestoriaId)) fail('Trámite no válido.');
        procedure = await Gestoria.findOne({ _id: input.gestoriaId, saleId: input.saleId }).session(session);
        if (!procedure || procedure.status === 'Cancelado' || input.paymentDestination !== 'gestoria' || procedure.currency !== input.currency) fail('El trámite y la moneda del cobro no coinciden.', 409);
        if (amount <= 0 || amount > roundMoney(Number(procedure.clientChargeAmount || 0) - Number(procedure.chargedAmount || 0))) fail('El importe supera el saldo pendiente de gestoría.', 409);
    }
    if (input.paymentDestination === 'gestoria' && !procedure) fail('Seleccioná el trámite que corresponde al cobro.');
    if (input.installmentId) {
        if (!validId(input.installmentId)) fail('Cuota no válida.');
        installment = await Installment.findById(input.installmentId).session(session);
        if (!installment || ['pagada', 'anulada', 'pagada_manual'].includes(installment.status)) fail('La cuota ya no admite este cobro.', 409);
        if (input.expectedPaidAmount != null && Number(input.expectedPaidAmount) !== Number(installment.paidAmount || 0)) {
            fail('El saldo de la cuota cambió. Volvé a abrirla para registrar otro cobro.', 409);
        }
        if (installment.currency !== input.currency || input.saleId && idOf(installment.saleId) !== idOf(input.saleId)
            || input.clientId && installment.clientId && idOf(installment.clientId) !== idOf(input.clientId)) fail('La cuota no corresponde a esta operación o moneda.', 409);
        if (!(amount > 0) || amount > roundMoney(Number(installment.amount) - Number(installment.paidAmount || 0))) fail('El importe supera el saldo pendiente de la cuota.', 409);
    }
    let account;
    if (input.accountId) {
        if (!validId(input.accountId)) fail('Cuenta financiera no válida.');
        account = await Account.findById(input.accountId).session(session);
    } else if (!options.requireAccount) {
        const normalizedCurrency = input.currency === 'USD' ? 'USD' : 'ARS';
        const preferredName = normalizedCurrency === 'USD' ? 'AUTOSPORT SRL USD' : 'AUTOSPORT SRL';
        account = await Account.findOne({
            isActive: { $ne: false },
            currency: normalizedCurrency,
            name: { $regex: /^autosport\s*srl/i }
        }).sort({ createdAt: 1 }).session(session);
        if (!account) {
            account = await Account.findOne({
                isActive: { $ne: false },
                currency: normalizedCurrency
            }).sort({ createdAt: 1 }).session(session);
        }
        if (!account) {
            [account] = await Account.create([{
                name: preferredName,
                type: normalizedCurrency === 'ARS' ? 'Banco' : 'Efectivo',
                currency: normalizedCurrency,
                balance: 0,
                isActive: true
            }], { session });
        }
    }
    if (!account || account.isActive === false || account.currency !== input.currency) fail('Seleccioná una cuenta activa de la misma moneda que el cobro.');
    const transactionId = options.transactionId || new mongoose.Types.ObjectId();
    await CollectionRecordingOperation.create([{ _id: operationId, fingerprint, transactionId }], { session });
    const [transaction] = await Transaction.create([{
        _id: transactionId, module: 'crm_v2', source: input.source || (installment ? 'cuota' : sale ? 'venta' : input.reservationId ? 'reserva' : 'manual'),
        type: 'Ingreso', amount, currency: input.currency, description: input.description || input.concept, concept: input.concept, bankDescription: input.bankDescription ? String(input.bankDescription).trim() : undefined, userDetail: input.userDetail ? String(input.userDetail).trim() : undefined, receiptImage: input.receiptImage && input.receiptImage.url ? { url: String(input.receiptImage.url), fileName: String(input.receiptImage.fileName || 'comprobante.png').slice(0, 180), mimeType: String(input.receiptImage.mimeType || 'image/png').slice(0, 60), uploadedAt: new Date() } : undefined,
        receiptStatus: input.receiptImage && input.receiptImage.url ? 'cargado' : (['no_aplica', 'pendiente', 'cargado'].includes(input.receiptStatus) ? input.receiptStatus : 'no_aplica'),
        category: input.category, paymentMethod: input.paymentMethod || 'transferencia', date, notes: input.notes || '',
        accountId: account._id, status: 'activo', saleId: input.saleId || undefined, reservationId: input.reservationId || undefined,
        clientId: input.clientId || undefined, vehicleId: input.vehicleId || undefined, installmentId: input.installmentId || undefined,
        installmentPaidAmountApplied: installment ? amount : 0, paymentDestination: input.paymentDestination || (installment ? 'installment' : undefined),
        gestoriaId: input.gestoriaId || undefined, gestoriaPaidAmountApplied: procedure ? amount : 0,
        buyerPaymentProofId: options.proofId || undefined, idempotencyKey: key,
        treasuryBoxKey: input.treasuryBoxKey || null, targetUser: input.targetUser, payeeCompany: input.payeeCompany,
        payeeVehicle: input.payeeVehicle, beneficiary: input.beneficiary, dueDate: input.dueDate || undefined,
        createdBy: actor(user), transactionAuditLog: [{ action: options.proofId ? 'COMPROBANTE_ACREDITADO' : 'CREACION_MANUAL',
            details: options.proofId ? 'Cobro acreditado desde comprobante verificado.' : `Movimiento creado: ${input.concept}`, user: actor(user), source: 'CRM_V2' }]
    }], { session });
    const updated = await Account.updateOne({ _id: account._id, isActive: { $ne: false }, currency: input.currency }, { $inc: { balance: amount } }, { session });
    if (!updated.matchedCount) fail('La cuenta ya no admite el cobro.', 409);
    if (installment) {
        installment.paidAmount = roundMoney(Number(installment.paidAmount || 0) + amount);
        installment.status = installment.paidAmount >= installment.amount ? 'pagada' : 'parcial';
        installment.paymentDate = date; installment.updatedBy = actor(user);
        installment.installmentAuditLog.push({ action: 'COBRO_REGISTRADO', details: `Cobro por ${input.currency} ${amount}.`, user: actor(user) });
        await installment.save({ session });
    }
    if (procedure) {
        procedure.chargedAmount = roundMoney(Number(procedure.chargedAmount || 0) + amount);
        procedure.collectionRevision = Number(procedure.collectionRevision || 0) + 1;
        procedure.auditLog.push({ action: 'COBRO_ACREDITADO', details: `Cobro acreditado: ${input.currency} ${amount}. Movimiento ${transaction._id}.`, user: actor(user) });
        await procedure.save({ session });
    }
    return { transaction, installment, duplicate: false };
}

export async function recordCrmCollection(user, input, options = {}) {
    if (options.session) return collectionInSession(user, input, options, options.session);
    await createCollectionRecordingStorage();
    const session = await mongoose.startSession();
    let result;
    try { await session.withTransaction(async () => { result = await collectionInSession(user, input, options, session); }); }
    finally { await session.endSession(); }
    const treasuryIntegration = await syncRecordedCollection(result.transaction._id, user, options);
    maybeTriggerPostOperationAudit({ entityType: 'collection', entityId: result.transaction._id });
    return { ...result, treasuryIntegration };
}

export async function payInstallmentAtomic(user, installmentId, input, options = {}) {
    if (!validId(installmentId)) fail('Cuota no válida.');
    const installment = await Installment.findById(installmentId).lean();
    if (!installment) fail('Cuota no encontrada.', 404);
    const linkedSale = installment.saleId ? await Sale.findById(installment.saleId).select('clientId vehicleId status financingDetails installmentsCount').lean() : null;
    if (linkedSale && linkedSale.status === 'cancelada') fail('La venta asociada a esta cuota está cancelada.', 409);
    const resolvedClientId = linkedSale?.clientId || installment.clientId || undefined;
    const resolvedVehicleId = linkedSale?.vehicleId || installment.vehicleId || undefined;
    const resolvedAccountId = input.accountId && validId(String(input.accountId)) ? String(input.accountId) : undefined;

    const [clientDoc, vehicleDoc, siblingInstallments] = await Promise.all([
        resolvedClientId ? Client.findById(resolvedClientId).select('fullName firstName lastName phone').lean() : Promise.resolve(null),
        resolvedVehicleId ? Car.findById(resolvedVehicleId).select('brand name year plateOrVin').lean() : Promise.resolve(null),
        linkedSale?._id
            ? Installment.find({ saleId: linkedSale._id, status: { $ne: 'anulada' } }).select('installmentNumber monthlyPlanSize').lean()
            : (installment.monthlyPlanId
                ? Installment.find({ monthlyPlanId: installment.monthlyPlanId, status: { $ne: 'anulada' } }).select('installmentNumber monthlyPlanSize').lean()
                : Promise.resolve([installment]))
    ]);

    const instNumber = Number(installment.installmentNumber || 1);
    const maxSiblingNum = siblingInstallments.reduce((acc, item) => Math.max(acc, Number(item.installmentNumber || 0)), instNumber);
    const totalInstallments = Math.max(
        siblingInstallments.length,
        maxSiblingNum,
        Number(installment.monthlyPlanSize || 0),
        Number(linkedSale?.financingDetails?.installmentsCount || 0),
        Number(linkedSale?.installmentsCount || 0),
        1
    );
    const clientName = clientDoc?.fullName
        || [clientDoc?.firstName, clientDoc?.lastName].filter(Boolean).join(' ').trim()
        || installment.customerName
        || '';
    const vehicleTitle = [vehicleDoc?.brand, vehicleDoc?.name, vehicleDoc?.year].filter(Boolean).join(' ').trim();
    const vehiclePlate = vehicleDoc?.plateOrVin ? String(vehicleDoc.plateOrVin).trim() : '';
    const vehicleLabel = [vehicleTitle, vehiclePlate ? `(${vehiclePlate})` : ''].filter(Boolean).join(' ').trim();

    const quotaTag = `Cuota #${instNumber} de ${totalInstallments}`;
    const parts = [quotaTag, clientName, vehicleLabel].filter(Boolean);
    const defaultConcept = `Cobro ${parts.join(' · ')}`;
    const customNote = input.notes && input.notes.trim() && input.notes.trim() !== 'Cobro de cuota' ? input.notes.trim() : '';
    const defaultDetail = customNote ? `${parts.join(' · ')} — ${customNote}` : parts.join(' · ');
    const hasReceipt = Boolean(input.receiptImage && input.receiptImage.url);

    return recordCrmCollection(user, {
        ...input,
        accountId: resolvedAccountId,
        paymentMethod: input.paymentMethod || 'transferencia',
        installmentId,
        currency: installment.currency,
        saleId: linkedSale ? linkedSale._id : undefined,
        clientId: resolvedClientId,
        vehicleId: resolvedVehicleId,
        paymentDestination: 'installment',
        source: 'cuota',
        concept: defaultConcept,
        category: 'Cobranzas',
        userDetail: input.userDetail || defaultDetail,
        beneficiary: input.beneficiary || clientName || undefined,
        payeeVehicle: input.payeeVehicle || vehicleLabel || undefined,
        receiptStatus: hasReceipt ? 'cargado' : (input.receiptStatus || 'pendiente'),
        description: defaultConcept
    }, { ...options, requireAccount: Boolean(resolvedAccountId), strictDestination: Boolean(linkedSale) });
}

export async function updateInstallmentWithCashSync(user, installmentId, updates = {}) {
    if (!validId(installmentId)) fail('Installment ID inválido', 400);
    const actorName = actor(user);
    const session = await mongoose.startSession();
    let result;

    try {
        await session.withTransaction(async () => {
            const installment = await Installment.findById(installmentId).session(session);
            if (!installment) fail('Installment not found', 404);

            const prevAmount = roundMoney(Number(installment.amount || 0));
            const prevPaid = roundMoney(Number(installment.paidAmount || 0));
            const prevStatus = installment.status;
            const hasNewAmount = updates.amount !== undefined && updates.amount !== null && updates.amount !== '';
            const nextAmount = hasNewAmount ? roundMoney(Number(updates.amount)) : prevAmount;
            if (hasNewAmount && (!Number.isFinite(nextAmount) || nextAmount < 0)) {
                fail('El importe de la cuota debe ser un número válido mayor o igual a 0.', 400);
            }

            const amountChanged = hasNewAmount && Math.abs(nextAmount - prevAmount) > 0.001;
            const isResettingToPending = updates.status === 'pendiente' && prevStatus !== 'pendiente';
            const isAnnulling = updates.status === 'anulada' && prevStatus !== 'anulada';

            let hasChanges = false;
            let actionStr = 'CUOTA_EDITADA';
            let auditDetails = 'Actualización manual.';
            const cashSync = {
                adjusted: false,
                delta: 0,
                currency: installment.currency,
                accountsAffected: [],
                transactionsUpdated: []
            };

            const allowedUpdates = [
                'dueDate', 'currency', 'status', 'notes', 'customerName', 'customerPhone',
                'concept', 'paymentMethod', 'paidAmount', 'paymentDate', 'monthlyPlanCollected', 'installmentNumber'
            ];

            for (const field of allowedUpdates) {
                if (updates[field] !== undefined && String(updates[field]) !== String(installment[field])) {
                    installment[field] = updates[field];
                    hasChanges = true;

                    if (field === 'status') {
                        if (updates[field] === 'pagada_manual' || updates[field] === 'pagada') {
                            actionStr = 'CUOTA_MARCADA_PAGADA_MANUAL';
                            installment.monthlyPlanCollected = true;
                        }
                        if (updates[field] === 'anulada') actionStr = 'CUOTA_ANULADA';
                        if (updates[field] === 'pendiente') {
                            actionStr = 'CUOTA_EDITADA';
                            auditDetails = 'Cuota vuelta a estado pendiente.';
                            installment.paymentDate = undefined;
                            installment.paidAmount = 0;
                            installment.monthlyPlanCollected = false;
                        }
                    }
                }
            }

            if (amountChanged) {
                installment.amount = nextAmount;
                hasChanges = true;
                actionStr = 'CUOTA_EDITADA';

                const activeIncomes = await Transaction.find({
                    installmentId: installment._id,
                    type: 'Ingreso',
                    status: { $ne: 'anulado' }
                }).sort({ createdAt: -1 }).session(session);

                const wasFullyPaid = (prevAmount > 0 && prevPaid >= prevAmount - 0.01)
                    || prevStatus === 'pagada'
                    || prevStatus === 'pagada_manual';

                if (!isResettingToPending && !isAnnulling && activeIncomes.length > 0 && (wasFullyPaid || nextAmount < prevPaid - 0.01)) {
                    const activeTotal = roundMoney(activeIncomes.reduce((sum, tx) => sum + Number(tx.amount || 0), 0));
                    const targetCollected = nextAmount;
                    const delta = roundMoney(targetCollected - activeTotal);

                    if (Math.abs(delta) > 0.001) {
                        const accountDeltaMap = new Map();

                        if (delta > 0) {
                            const targetTx = activeIncomes[0];
                            const oldTxAmount = roundMoney(Number(targetTx.amount || 0));
                            const newTxAmount = roundMoney(oldTxAmount + delta);
                            const oldApplied = Number(targetTx.installmentPaidAmountApplied) > 0
                                ? roundMoney(Number(targetTx.installmentPaidAmountApplied))
                                : oldTxAmount;
                            targetTx.amount = newTxAmount;
                            targetTx.installmentPaidAmountApplied = roundMoney(oldApplied + delta);
                            targetTx.updatedBy = actorName;
                            targetTx.transactionAuditLog.push({
                                action: 'AJUSTE_CAJA_EDICION_CUOTA',
                                field: 'amount',
                                oldValue: oldTxAmount,
                                newValue: newTxAmount,
                                details: `Ajuste automático por edición de Cuota #${installment.installmentNumber || ''} (${installment.currency} ${prevAmount} -> ${nextAmount}).`,
                                user: actorName,
                                source: 'CRM_V2'
                            });
                            await targetTx.save({ session });
                            cashSync.transactionsUpdated.push({
                                transactionId: String(targetTx._id),
                                oldAmount: oldTxAmount,
                                newAmount: newTxAmount,
                                delta
                            });
                            if (targetTx.accountId) {
                                const accKey = String(targetTx.accountId);
                                accountDeltaMap.set(accKey, roundMoney((accountDeltaMap.get(accKey) || 0) + delta));
                            }
                        } else {
                            let remainingToReduce = Math.abs(delta);
                            for (const tx of activeIncomes) {
                                if (remainingToReduce <= 0.001) break;
                                const oldTxAmount = roundMoney(Number(tx.amount || 0));
                                const take = roundMoney(Math.min(remainingToReduce, oldTxAmount));
                                if (take <= 0.001) continue;
                                const newTxAmount = roundMoney(oldTxAmount - take);
                                const oldApplied = Number(tx.installmentPaidAmountApplied) > 0
                                    ? roundMoney(Number(tx.installmentPaidAmountApplied))
                                    : oldTxAmount;
                                tx.amount = newTxAmount;
                                tx.installmentPaidAmountApplied = roundMoney(Math.max(0, oldApplied - take));
                                tx.updatedBy = actorName;
                                tx.transactionAuditLog.push({
                                    action: 'AJUSTE_CAJA_EDICION_CUOTA',
                                    field: 'amount',
                                    oldValue: oldTxAmount,
                                    newValue: newTxAmount,
                                    details: `Ajuste automático por edición de Cuota #${installment.installmentNumber || ''} (${installment.currency} ${prevAmount} -> ${nextAmount}).`,
                                    user: actorName,
                                    source: 'CRM_V2'
                                });
                                await tx.save({ session });
                                cashSync.transactionsUpdated.push({
                                    transactionId: String(tx._id),
                                    oldAmount: oldTxAmount,
                                    newAmount: newTxAmount,
                                    delta: -take
                                });
                                if (tx.accountId) {
                                    const accKey = String(tx.accountId);
                                    accountDeltaMap.set(accKey, roundMoney((accountDeltaMap.get(accKey) || 0) - take));
                                }
                                remainingToReduce = roundMoney(remainingToReduce - take);
                            }
                            if (remainingToReduce > 0.01) {
                                fail('No se pudo descontar la totalidad de la diferencia sobre los cobros registrados en Caja.', 409);
                            }
                        }

                        for (const [accId, accDelta] of accountDeltaMap.entries()) {
                            if (Math.abs(accDelta) <= 0.001) continue;
                            const updatedAcc = await Account.findOneAndUpdate(
                                { _id: accId },
                                { $inc: { balance: accDelta } },
                                { new: true, session }
                            ).lean();
                            if (!updatedAcc) fail('Cuenta de Caja asociada al cobro no encontrada.', 409);
                            cashSync.accountsAffected.push({
                                accountId: accId,
                                accountName: updatedAcc.name,
                                currency: updatedAcc.currency,
                                delta: accDelta,
                                newBalance: roundMoney(Number(updatedAcc.balance || 0))
                            });
                        }

                        cashSync.adjusted = true;
                        cashSync.delta = delta;
                    }

                    installment.paidAmount = targetCollected;
                    installment.status = 'pagada';
                    const accNames = cashSync.accountsAffected.map(a => a.accountName).join(', ');
                    const sign = cashSync.delta > 0 ? '+' : '';
                    auditDetails = cashSync.adjusted
                        ? `Importe corregido de ${installment.currency} ${prevAmount} a ${nextAmount}. Caja ajustada en ${sign}${installment.currency} ${cashSync.delta}${accNames ? ` (${accNames})` : ''}.`
                        : `Importe actualizado de ${installment.currency} ${prevAmount} a ${nextAmount}.`;
                } else if (!isResettingToPending && !isAnnulling && wasFullyPaid && activeIncomes.length === 0) {
                    installment.paidAmount = nextAmount;
                    auditDetails = `Importe corregido de ${installment.currency} ${prevAmount} a ${nextAmount} (cuota pagada manualmente sin movimiento de Caja).`;
                } else {
                    if (!isResettingToPending && !isAnnulling && prevPaid > 0 && nextAmount <= prevPaid + 0.01) {
                        installment.status = 'pagada';
                    }
                    auditDetails = `Importe corregido de ${installment.currency} ${prevAmount} a ${nextAmount}.`;
                }
            }

            if (hasChanges) {
                installment.updatedBy = actorName;
                installment.installmentAuditLog.push({
                    action: actionStr,
                    details: auditDetails,
                    user: actorName
                });
                const updatedInst = await installment.save({ session });
                result = { installment: updatedInst.toObject(), cashSync, hasChanges: true, actionStr, auditDetails };
            } else {
                result = { installment: installment.toObject(), cashSync, hasChanges: false, actionStr, auditDetails };
            }
        });
    } finally {
        await session.endSession();
    }

    if (result?.hasChanges) {
        maybeTriggerPostOperationAudit({ entityType: 'installment', entityId: result.installment._id });
    }
    return result;
}
