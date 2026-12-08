import mongoose from 'mongoose';
import Account from '../models/Account.js';
import Transaction from '../models/Transaction.js';
import BankReconciliation from '../models/BankReconciliation.js';
import {
    extractMovementsFromScreenshots,
    normalizeCalendarDate,
    normalizeCurrency,
    parseFlexibleAmount
} from './bankScreenshotExtractor.js';
import {
    buildReceiptInputFromBase64,
    persistReceiptImage
} from '../utils/receiptStorage.js';

const POPULATE_TX_FIELDS = 'date concept description bankDescription userDetail beneficiary amount currency type category module source status accountId paymentMethod';

function makeError(message, status = 400) {
    const err = new Error(message);
    err.status = status;
    return err;
}

export function parseReconciliationDate(value) {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isFinite(value.getTime()) ? value : null;
    }
    const calendar = normalizeCalendarDate(value);
    if (calendar) {
        return new Date(`${calendar}T12:00:00Z`);
    }
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
}

export function inferTransferPaymentMethod(accountName = '') {
    const lower = String(accountName || '').toLowerCase();
    if (lower.includes('galicia')) return 'transferencia BANCO GALICIA';
    if (lower.includes('santander')) return 'transferencia BANCO SANTANDER';
    if (lower.includes('nacion') || lower.includes('nación')) return 'transferencia BANCO NACION';
    return 'transferencia';
}

function tokenize(text) {
    return new Set(
        String(text || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter(tok => tok.length >= 3)
    );
}

export function findBestMatchingTransaction(line, transactions, usedMatchIds = new Set(), maxDaysDiff = 3) {
    const lineDate = parseReconciliationDate(line.csvDate || line.date);
    const signedAmount = line.csvAmount ?? line.signedAmount;
    if (!lineDate || !Number.isFinite(signedAmount) || signedAmount === 0) return null;

    const targetType = signedAmount >= 0 ? 'Ingreso' : 'Egreso';
    const absAmount = Math.abs(signedAmount);
    const targetCurrency = line.currency || null;
    const targetAccountId = line.targetAccountId ? String(line.targetAccountId) : null;
    const lineTokens = tokenize(`${line.counterparty || ''} ${line.csvDescription || line.bankDescription || ''}`);

    let bestMatch = null;
    let bestScore = Infinity;

    for (const tx of transactions) {
        if (!tx || tx.status !== 'activo' || !tx.accountId) continue;
        if (usedMatchIds.has(String(tx._id))) continue;
        if (targetAccountId && String(tx.accountId) !== targetAccountId) continue;
        if (targetCurrency && tx.currency !== targetCurrency) continue;
        if (tx.type !== targetType) continue;

        const amountDiff = Math.abs(Number(tx.amount) - absAmount);
        if (amountDiff >= 1.0) continue;

        const txDate = new Date(tx.date);
        if (!Number.isFinite(txDate.getTime())) continue;
        const daysDiff = Math.abs(txDate - lineDate) / (1000 * 60 * 60 * 24);
        if (daysDiff > maxDaysDiff) continue;

        let tokenBonus = 0;
        if (lineTokens.size > 0) {
            const txTokens = tokenize(`${tx.beneficiary || ''} ${tx.concept || ''} ${tx.description || ''} ${tx.bankDescription || ''} ${tx.userDetail || ''}`);
            let overlap = 0;
            for (const tok of lineTokens) {
                if (txTokens.has(tok)) overlap++;
            }
            tokenBonus = Math.min(0.5, overlap * 0.15);
        }

        const score = daysDiff + amountDiff - tokenBonus;
        if (score < bestScore) {
            bestScore = score;
            bestMatch = tx;
        }
    }

    return bestMatch;
}

export async function loadCandidateTransactions(accountIds = []) {
    const validIds = accountIds.filter(id => id && mongoose.isValidObjectId(id));
    if (!validIds.length) return [];
    return Transaction.find({
        accountId: { $in: validIds },
        status: 'activo'
    })
        .select(POPULATE_TX_FIELDS)
        .sort({ date: -1 })
        .limit(400)
        .lean();
}

export async function getPopulatedReconciliation(reconciliationId) {
    const reconciliation = await BankReconciliation.findById(reconciliationId)
        .populate('lines.matchedTransactionId', POPULATE_TX_FIELDS)
        .populate('lines.createdTransactionId', POPULATE_TX_FIELDS);
    return reconciliation;
}

export async function uploadScreenshotReconciliation({ accountId, reconciliationId = null, images, user = 'System' }) {
    if (!accountId) throw makeError('Seleccioná una cuenta bancaria antes de subir capturas.', 400);

    const account = await Account.findById(accountId);
    if (!account || account.isActive === false) {
        throw makeError('Cuenta no encontrada o inactiva', 404);
    }

    let existingReconciliation = null;
    if (reconciliationId) {
        existingReconciliation = await BankReconciliation.findById(reconciliationId);
        if (!existingReconciliation) throw makeError('Conciliación no encontrada', 404);
        if (existingReconciliation.status === 'confirmado') {
            throw makeError('Esta conciliación ya fue confirmada. Iniciá una nueva carga.', 409);
        }
        if (String(existingReconciliation.accountId) !== String(account._id)) {
            throw makeError('La conciliación abierta pertenece a otra cuenta.', 400);
        }
    }

    const { movements, warnings } = await extractMovementsFromScreenshots(images, {
        defaultCurrency: account.currency
    });

    const storedSourceImages = [];
    const storedByFileName = new Map();
    for (let i = 0; i < images.length; i++) {
        const img = images[i] || {};
        const fileName = String(img.fileName || `captura-${i + 1}.png`).trim().slice(0, 180);
        const receiptInput = buildReceiptInputFromBase64({
            base64: img.base64,
            mimeType: img.mimeType || 'image/png',
            fileName
        });
        if (!receiptInput) continue;
        try {
            const persisted = await persistReceiptImage(receiptInput, { folder: 'autosporting/bank-receipts' });
            if (persisted?.url) {
                storedSourceImages.push(persisted);
                if (!storedByFileName.has(fileName)) storedByFileName.set(fileName, persisted);
                const lowerKey = fileName.toLowerCase();
                if (!storedByFileName.has(lowerKey)) storedByFileName.set(lowerKey, persisted);
            }
        } catch (err) {
            console.warn('[bankReconciliation] Could not persist screenshot receipt:', fileName, err?.message || err);
        }
    }
    const singleFallbackReceipt = storedSourceImages.length === 1 ? storedSourceImages[0] : null;

    const activeAccounts = await Account.find({ isActive: { $ne: false } }).lean();
    const candidateAccountIds = activeAccounts.map(a => a._id);
    const candidateTransactions = await loadCandidateTransactions(candidateAccountIds);

    const usedMatchIds = new Set();
    if (existingReconciliation) {
        for (const existingLine of existingReconciliation.lines || []) {
            if (existingLine.matchedTransactionId) {
                usedMatchIds.add(String(existingLine.matchedTransactionId));
            }
        }
    }

    const startIndex = existingReconciliation
        ? (existingReconciliation.lines.reduce((max, l) => Math.max(max, Number(l.rowIndex || 0)), -1) + 1)
        : 0;

    const newLines = movements.map((mov, idx) => {
        const lineCurrency = normalizeCurrency(mov.currency, account.currency);
        let lineTargetAccount = account;
        if (lineCurrency !== account.currency) {
            const altAccount = activeAccounts.find(a => a.currency === lineCurrency);
            lineTargetAccount = altAccount || account;
        }

        const csvDate = parseReconciliationDate(mov.date);
        const csvAmount = mov.signedAmount;

        const candidateLine = {
            csvDate,
            csvAmount,
            currency: lineCurrency,
            targetAccountId: lineTargetAccount._id,
            counterparty: mov.counterparty,
            csvDescription: mov.bankDescription
        };

        const bestMatch = lineTargetAccount.currency === lineCurrency
            ? findBestMatchingTransaction(candidateLine, candidateTransactions, usedMatchIds, 3)
            : null;

        if (bestMatch) {
            usedMatchIds.add(String(bestMatch._id));
        }

        const movSourceFile = String(mov.sourceFile || '').trim();
        const lineReceipt = storedByFileName.get(movSourceFile)
            || storedByFileName.get(movSourceFile.toLowerCase())
            || singleFallbackReceipt
            || undefined;

        return {
            rowIndex: startIndex + idx,
            sourceFile: movSourceFile,
            receiptImage: lineReceipt ? {
                url: lineReceipt.url,
                fileName: lineReceipt.fileName,
                mimeType: lineReceipt.mimeType,
                uploadedAt: lineReceipt.uploadedAt || new Date()
            } : undefined,
            rawLine: mov.bankDescription ? mov.bankDescription.slice(0, 300) : '',
            csvDate,
            csvDescription: mov.bankDescription || '',
            counterparty: mov.counterparty || '',
            currency: lineCurrency,
            csvAmount,
            userDetail: '',
            targetAccountId: lineTargetAccount._id,
            matchStatus: bestMatch ? 'matched' : 'unmatched',
            matchedTransactionId: bestMatch ? bestMatch._id : null
        };
    });

    const uploadedFileNames = images.map((img, i) => String(img?.fileName || `captura-${i + 1}.png`).trim());

    let reconciliation;
    if (existingReconciliation) {
        existingReconciliation.sourceType = 'screenshot';
        existingReconciliation.sourceFiles = [...(existingReconciliation.sourceFiles || []), ...uploadedFileNames];
        existingReconciliation.sourceImages = [...(existingReconciliation.sourceImages || []), ...storedSourceImages];
        existingReconciliation.sourceFileName = existingReconciliation.sourceFiles.join(', ');
        existingReconciliation.extractionWarnings = [...(existingReconciliation.extractionWarnings || []), ...warnings];
        existingReconciliation.lines.push(...newLines);
        await existingReconciliation.save();
        reconciliation = existingReconciliation;
    } else {
        reconciliation = new BankReconciliation({
            accountId: account._id,
            accountName: account.name,
            currency: account.currency,
            sourceType: 'screenshot',
            status: 'pendiente',
            sourceFileName: uploadedFileNames.join(', '),
            sourceFiles: uploadedFileNames,
            sourceImages: storedSourceImages,
            extractionWarnings: warnings,
            createdBy: user,
            lines: newLines
        });
        await reconciliation.save();
    }

    const populated = await getPopulatedReconciliation(reconciliation._id);
    const payload = populated.toObject();
    payload.candidateTransactions = candidateTransactions;
    return { reconciliation: payload, appended: Boolean(existingReconciliation) };
}

function resolveSignedAmount(decision, line) {
    if (decision.amount !== undefined && decision.amount !== null && decision.amount !== '') {
        const parsed = parseFlexibleAmount(decision.amount);
        if (parsed === null || parsed === 0) return null;
        const dir = String(decision.direction || '').trim().toLowerCase();
        if (dir === 'egreso') return -Math.abs(parsed);
        if (dir === 'ingreso') return Math.abs(parsed);
        return parsed;
    }
    return Number.isFinite(line.csvAmount) && line.csvAmount !== 0 ? line.csvAmount : null;
}

export async function confirmReconciliationDecisions({ reconciliationId, decisions, user = 'System' }) {
    if (!Array.isArray(decisions)) {
        throw makeError('Se esperaba un array de decisiones', 400);
    }

    const reconciliation = await BankReconciliation.findById(reconciliationId);
    if (!reconciliation) throw makeError('Conciliación no encontrada', 404);
    if (reconciliation.status === 'confirmado') {
        throw makeError('Esta conciliación ya ha sido confirmada', 409);
    }

    const defaultAccount = await Account.findById(reconciliation.accountId);
    if (!defaultAccount || defaultAccount.isActive === false) {
        throw makeError('Cuenta no encontrada o inactiva', 404);
    }

    const allowedActions = ['match', 'create', 'ignore'];
    const matchedTxIds = new Set();
    const txCache = new Map();
    const accountCache = new Map([[String(defaultAccount._id), defaultAccount]]);
    const maxDaysForMatch = reconciliation.sourceType === 'screenshot' ? 7 : 3;

    const getAccountCached = async (accId) => {
        const key = String(accId || defaultAccount._id);
        if (accountCache.has(key)) return accountCache.get(key);
        if (!mongoose.isValidObjectId(key)) return null;
        const acc = await Account.findById(key);
        if (acc && acc.isActive !== false) {
            accountCache.set(key, acc);
            return acc;
        }
        return null;
    };

    // Prevalidate every single decision before modifying any record
    const preparedPlans = [];

    for (const decision of decisions) {
        const { index, action, category, matchedTransactionId, isManualRow } = decision;
        if (!allowedActions.includes(action)) {
            throw makeError(`Acción inválida: ${action}`, 400);
        }

        let line = reconciliation.lines.find(l => l.rowIndex === index);
        if (!line) {
            if (isManualRow) {
                reconciliation.lines.push({
                    rowIndex: Number(index),
                    sourceFile: 'manual',
                    rawLine: '',
                    csvDate: null,
                    csvDescription: '',
                    counterparty: '',
                    currency: reconciliation.currency,
                    csvAmount: null,
                    userDetail: '',
                    targetAccountId: defaultAccount._id,
                    matchStatus: 'unmatched'
                });
                line = reconciliation.lines[reconciliation.lines.length - 1];
            } else {
                throw makeError(`Línea no encontrada: ${index}`, 400);
            }
        }

        const effectiveDate = decision.date !== undefined
            ? parseReconciliationDate(decision.date)
            : parseReconciliationDate(line.csvDate);

        const effectiveCounterparty = decision.counterparty !== undefined
            ? String(decision.counterparty || '').trim().slice(0, 200)
            : String(line.counterparty || '').trim();

        const effectiveBankDescription = decision.bankDescription !== undefined
            ? String(decision.bankDescription || '').trim().slice(0, 500)
            : String(line.csvDescription || '').trim();

        const effectiveUserDetail = decision.userDetail !== undefined
            ? String(decision.userDetail || '').trim().slice(0, 500)
            : String(line.userDetail || '').trim();

        const effectiveCurrency = decision.currency !== undefined
            ? normalizeCurrency(decision.currency, line.currency || reconciliation.currency)
            : normalizeCurrency(line.currency, reconciliation.currency);

        const effectiveSignedAmount = resolveSignedAmount(decision, line);
        const requestedAccountId = decision.accountId || line.targetAccountId || reconciliation.accountId;
        const targetAccount = await getAccountCached(requestedAccountId);

        if (action === 'create') {
            if (!effectiveDate) {
                throw makeError(`Falta completar una fecha válida en la fila ${index + 1}`, 400);
            }
            if (effectiveSignedAmount === null) {
                throw makeError(`Falta completar un monto válido en la fila ${index + 1}`, 400);
            }
            if (!category || !String(category).trim()) {
                throw makeError('Categoría requerida para crear movimiento', 400);
            }
            if (!effectiveUserDetail && !effectiveCounterparty && !effectiveBankDescription) {
                throw makeError(`Completá al menos destinatario/remitente, descripción o "¿De qué fue?" en la fila ${index + 1}`, 400);
            }
            if (!targetAccount) {
                throw makeError(`Cuenta bancaria inválida o inactiva para la fila ${index + 1}`, 400);
            }
            if (targetAccount.currency !== effectiveCurrency) {
                throw makeError(
                    `La fila ${index + 1} está en ${effectiveCurrency}, pero la cuenta "${targetAccount.name}" opera en ${targetAccount.currency}. Seleccioná una cuenta en ${effectiveCurrency}.`,
                    400
                );
            }
        }

        if (action === 'match') {
            if (!matchedTransactionId) {
                throw makeError('matchedTransactionId requerido para match', 400);
            }
            if (matchedTxIds.has(String(matchedTransactionId))) {
                throw makeError('No se puede usar la misma transacción para múltiples matches', 400);
            }
            matchedTxIds.add(String(matchedTransactionId));

            const tx = await Transaction.findById(matchedTransactionId);
            if (!targetAccount || !tx || tx.status !== 'activo' || !tx.accountId || String(tx.accountId) !== String(targetAccount._id)) {
                throw makeError(`Transacción inválida para match en línea ${index}`, 400);
            }
            if (tx.currency !== effectiveCurrency) {
                throw makeError(`Moneda incompatible para match en línea ${index}`, 400);
            }
            if (effectiveSignedAmount === null) {
                throw makeError(`Monto inválido para match en línea ${index}`, 400);
            }
            const expectedType = effectiveSignedAmount >= 0 ? 'Ingreso' : 'Egreso';
            if (tx.type !== expectedType) {
                throw makeError(`Tipo de transacción incompatible en línea ${index}`, 400);
            }
            const diffAmount = Math.abs(Number(tx.amount) - Math.abs(effectiveSignedAmount));
            if (diffAmount >= 1.0) {
                throw makeError(`Monto incompatible para match en línea ${index}`, 400);
            }
            if (!effectiveDate) {
                throw makeError(`Fecha inválida para match en línea ${index}`, 400);
            }
            const diffDays = Math.abs(new Date(tx.date) - effectiveDate) / (1000 * 60 * 60 * 24);
            if (diffDays > maxDaysForMatch) {
                throw makeError(`Fecha fuera de rango para match en línea ${index}`, 400);
            }

            txCache.set(String(matchedTransactionId), tx);
        }

        preparedPlans.push({
            index: Number(index),
            line,
            action,
            category: String(category || '').trim(),
            matchedTransactionId,
            targetAccount,
            effectiveDate,
            effectiveCounterparty,
            effectiveBankDescription,
            effectiveUserDetail,
            effectiveCurrency,
            effectiveSignedAmount
        });
    }

    // Snapshot balances and matched transactions for full rollback on error
    const prevBalances = new Map();
    for (const [accId, acc] of accountCache.entries()) {
        prevBalances.set(accId, acc.balance);
    }

    const createdTxs = [];
    const mutatedMatchedSnapshots = [];

    try {
        for (const plan of preparedPlans) {
            const {
                index,
                line,
                action,
                category,
                matchedTransactionId,
                targetAccount,
                effectiveDate,
                effectiveCounterparty,
                effectiveBankDescription,
                effectiveUserDetail,
                effectiveCurrency,
                effectiveSignedAmount
            } = plan;

            // Persist any user edits on the reconciliation line itself
            if (effectiveDate) line.csvDate = effectiveDate;
            line.counterparty = effectiveCounterparty;
            line.csvDescription = effectiveBankDescription;
            line.currency = effectiveCurrency;
            if (effectiveSignedAmount !== null) line.csvAmount = effectiveSignedAmount;
            line.userDetail = effectiveUserDetail;
            if (targetAccount) line.targetAccountId = targetAccount._id;

            const resolvedLineReceipt = (() => {
                if (line?.receiptImage?.url) {
                    return {
                        url: line.receiptImage.url,
                        fileName: line.receiptImage.fileName || line.sourceFile || 'comprobante.png',
                        mimeType: line.receiptImage.mimeType || 'image/png',
                        uploadedAt: line.receiptImage.uploadedAt || new Date()
                    };
                }
                const sourceImages = Array.isArray(reconciliation.sourceImages) ? reconciliation.sourceImages : [];
                const sf = String(line?.sourceFile || '').trim();
                const byFile = sf ? sourceImages.find(img => img?.url && String(img.fileName || '').trim().toLowerCase() === sf.toLowerCase()) : null;
                const picked = byFile || (sourceImages.length === 1 && sourceImages[0]?.url ? sourceImages[0] : null);
                if (!picked) return undefined;
                return {
                    url: picked.url,
                    fileName: picked.fileName || sf || 'comprobante.png',
                    mimeType: picked.mimeType || 'image/png',
                    uploadedAt: picked.uploadedAt || new Date()
                };
            })();

            if (action === 'ignore') {
                line.matchStatus = 'ignored';
            } else if (action === 'match') {
                const tx = txCache.get(String(matchedTransactionId));
                line.matchStatus = 'matched';
                line.matchedTransactionId = tx._id;

                // Enrich existing transaction WITHOUT duplicating or touching amount/balance
                const snapshot = {
                    _id: tx._id,
                    userDetail: tx.userDetail,
                    bankDescription: tx.bankDescription,
                    beneficiary: tx.beneficiary,
                    receiptImage: tx.receiptImage ? { ...(tx.receiptImage.toObject ? tx.receiptImage.toObject() : tx.receiptImage) } : undefined,
                    receiptStatus: tx.receiptStatus,
                    updatedBy: tx.updatedBy,
                    auditLen: Array.isArray(tx.transactionAuditLog) ? tx.transactionAuditLog.length : 0
                };

                let txChanged = false;
                if (effectiveUserDetail && effectiveUserDetail !== (tx.userDetail || '')) {
                    tx.userDetail = effectiveUserDetail;
                    txChanged = true;
                }
                // Preserve prior userDetail on the reconciliation line when the batch cell was left blank
                if (!effectiveUserDetail && tx.userDetail) {
                    line.userDetail = String(tx.userDetail).trim();
                }
                if (effectiveBankDescription && !tx.bankDescription) {
                    tx.bankDescription = effectiveBankDescription;
                    txChanged = true;
                }
                if (effectiveCounterparty && !tx.beneficiary) {
                    tx.beneficiary = effectiveCounterparty;
                    txChanged = true;
                }
                if (resolvedLineReceipt?.url && !tx.receiptImage?.url) {
                    tx.receiptImage = resolvedLineReceipt;
                    tx.receiptStatus = 'cargado';
                    txChanged = true;
                }

                if (txChanged) {
                    tx.updatedBy = user;
                    tx.transactionAuditLog = tx.transactionAuditLog || [];
                    tx.transactionAuditLog.push({
                        action: 'DETALLE_CONCILIACION',
                        field: resolvedLineReceipt?.url && !snapshot.receiptImage?.url ? 'receiptImage' : 'userDetail',
                        oldValue: snapshot.userDetail || '',
                        newValue: tx.userDetail || '',
                        user,
                        details: resolvedLineReceipt?.url && !snapshot.receiptImage?.url
                            ? 'Detalle y captura de comprobante adjuntados desde conciliación bancaria sin duplicar importe.'
                            : 'Detalle agregado desde conciliación bancaria sin duplicar importe.',
                        source: 'CRM_V2'
                    });
                    await tx.save();
                    mutatedMatchedSnapshots.push(snapshot);
                }
            } else if (action === 'create') {
                const amountAbs = Math.abs(effectiveSignedAmount);
                const type = effectiveSignedAmount >= 0 ? 'Ingreso' : 'Egreso';
                const signature = `[RECON:${reconciliation._id}:line:${index}]`;

                const existingTx = await Transaction.findOne({
                    accountId: targetAccount._id,
                    status: 'activo',
                    notes: signature
                });

                if (existingTx) {
                    line.matchStatus = 'created';
                    line.createdTransactionId = existingTx._id;
                    line.actionCategory = category;
                    continue;
                }

                const conceptValue = effectiveCounterparty || effectiveBankDescription || effectiveUserDetail || category;
                const descriptionValue = effectiveBankDescription || effectiveCounterparty || effectiveUserDetail || category;

                const tx = new Transaction({
                    type,
                    amount: amountAbs,
                    currency: targetAccount.currency,
                    description: descriptionValue,
                    concept: conceptValue,
                    bankDescription: effectiveBankDescription || undefined,
                    userDetail: effectiveUserDetail || undefined,
                    beneficiary: effectiveCounterparty || undefined,
                    receiptImage: resolvedLineReceipt || undefined,
                    receiptStatus: resolvedLineReceipt?.url ? 'cargado' : 'no_aplica',
                    category,
                    paymentMethod: inferTransferPaymentMethod(targetAccount.name),
                    date: effectiveDate,
                    accountId: targetAccount._id,
                    module: 'crm_v2',
                    source: 'manual',
                    status: 'activo',
                    notes: signature,
                    createdBy: user,
                    transactionAuditLog: [{
                        action: 'CONCILIACION_CREADA',
                        details: `Movimiento creado desde conciliación (${reconciliation.sourceType || 'csv'}).`,
                        user,
                        source: 'CRM_V2'
                    }]
                });

                await tx.save();
                createdTxs.push(tx._id);

                if (type === 'Ingreso') targetAccount.balance += amountAbs;
                else targetAccount.balance -= amountAbs;

                line.matchStatus = 'created';
                line.createdTransactionId = tx._id;
                line.actionCategory = category;
            }
        }

        for (const [accId, acc] of accountCache.entries()) {
            if (acc.balance !== prevBalances.get(accId)) {
                await acc.save();
            }
        }

        reconciliation.status = 'confirmado';
        reconciliation.confirmedAt = new Date();
        reconciliation.confirmedBy = user;
        await reconciliation.save();
    } catch (execError) {
        console.error('Reconciliation confirm failed, rolling back:', execError);
        if (createdTxs.length > 0) {
            await Transaction.deleteMany({ _id: { $in: createdTxs } });
        }
        for (const snap of mutatedMatchedSnapshots) {
            await Transaction.updateOne(
                { _id: snap._id },
                {
                    $set: {
                        userDetail: snap.userDetail,
                        bankDescription: snap.bankDescription,
                        beneficiary: snap.beneficiary,
                        receiptImage: snap.receiptImage,
                        receiptStatus: snap.receiptStatus,
                        updatedBy: snap.updatedBy
                    }
                }
            );
        }
        for (const [accId, balance] of prevBalances.entries()) {
            await Account.updateOne({ _id: accId }, { $set: { balance } });
        }
        throw makeError('Error al ejecutar confirmación. Se hizo rollback total.', 500);
    }

    const updated = await getPopulatedReconciliation(reconciliation._id);
    return updated;
}


export async function updateTransactionUserDetail({
    transactionId,
    userDetail,
    expectedUpdatedAt = undefined,
    expectedUserDetail = undefined,
    forceOverwrite = false,
    user = 'System'
}) {
    if (!transactionId || !mongoose.isValidObjectId(transactionId)) {
        throw makeError('Identificador de movimiento inválido.', 400);
    }
    if (typeof userDetail !== 'string' || userDetail.length > 500) {
        throw makeError('El motivo («¿De qué fue?») debe ser un texto de hasta 500 caracteres.', 400);
    }

    const tx = await Transaction.findOne({ _id: transactionId, module: 'crm_v2' });
    if (!tx) {
        throw makeError('Movimiento no encontrado.', 404);
    }
    if (tx.status === 'anulado') {
        throw makeError('No se puede editar el motivo de un movimiento anulado.', 409);
    }

    const nextDetail = userDetail.trim();
    const currentDetail = String(tx.userDetail || '').trim();

    if (!forceOverwrite) {
        const expectedDetailTrimmed = expectedUserDetail !== undefined
            ? String(expectedUserDetail || '').trim()
            : undefined;
        const detailChangedByOther = expectedDetailTrimmed !== undefined && expectedDetailTrimmed !== currentDetail;

        let timestampChangedByOther = false;
        if (expectedUpdatedAt && tx.updatedAt) {
            const expectedMs = new Date(expectedUpdatedAt).getTime();
            const actualMs = new Date(tx.updatedAt).getTime();
            if (Number.isFinite(expectedMs) && Number.isFinite(actualMs) && Math.abs(actualMs - expectedMs) > 1000) {
                if (expectedDetailTrimmed === undefined || currentDetail !== expectedDetailTrimmed) {
                    timestampChangedByOther = true;
                }
            }
        }

        if (detailChangedByOther || timestampChangedByOther) {
            const conflict = makeError(
                'Otra persona editó este motivo antes de que guardaras. Revisá su versión antes de reemplazarla.',
                409
            );
            conflict.code = 'CONFLICT';
            conflict.currentTransaction = tx.toObject();
            throw conflict;
        }
    }

    if (nextDetail !== currentDetail || (tx.userDetail || '') !== nextDetail) {
        tx.userDetail = nextDetail;
        tx.updatedBy = user;
        tx.transactionAuditLog = tx.transactionAuditLog || [];
        tx.transactionAuditLog.push({
            action: 'MOTIVO_ACTUALIZADO',
            field: 'userDetail',
            oldValue: currentDetail,
            newValue: nextDetail,
            details: 'Motivo («¿De qué fue?») actualizado sin alterar importes ni saldos.',
            user,
            source: 'CRM_V2'
        });
        await tx.save();
    }

    return tx.toObject();
}
