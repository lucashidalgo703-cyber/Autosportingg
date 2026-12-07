// src/utils/permanentAuditRules.js
// Reglas puras y deterministas para Auditoría empresarial permanente (Intelligence 2.0 - Entrega 5).
// Solo evaluación: nunca muta registros auditados.
// Controles v1:
// 1. cobro_duplicado_caja — impacto neto vigente en Caja por origen, cuenta y moneda.
// 2. unidad_vendida_ofrecida — venta finalizada vs disponibilidad comercial en el mismo período de tenencia.
// 3. saldo_por_cobrar_desactualizado — saldo informado vs saldo pendiente según plan de cuotas e imputaciones vigentes.

import { normalizeCurrency, roundMoney } from './saleCommercial.js';
import { isGestoriaCollection, salePrincipalBalance } from './collectionDestination.js';
import { stockOwnership } from './inventoryStock.js';
import { CONCRETIZED_SALE_STATUSES } from '../services/tradeInChainService.js';

export const AUDIT_RULES = {
    DUPLICATE_CASH_COLLECTION: {
        key: 'cobro_duplicado_caja',
        label: 'Cobro duplicado en Caja'
    },
    SOLD_UNIT_STILL_OFFERED: {
        key: 'unidad_vendida_ofrecida',
        label: 'Unidad vendida aún ofrecida'
    },
    STALE_RECEIVABLE_BALANCE: {
        key: 'saldo_por_cobrar_desactualizado',
        label: 'Saldo por cobrar desactualizado'
    }
};

const EPSILON = 0.01;
const idOf = value => String(value?._id || value || '');
const fmtNumber = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
export const formatMoney = (value, currency = 'ARS') => {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    const num = Number(value);
    const sign = num < 0 ? '-' : '';
    return `${sign}${currency} ${fmtNumber.format(Math.abs(num))}`;
};
export const formatSignedMoney = (value, currency = 'ARS') => {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    const num = Number(value);
    const sign = num > 0 ? '+' : num < 0 ? '-' : '';
    return `${sign}${currency} ${fmtNumber.format(Math.abs(num))}`;
};

const isActiveTx = tx => Boolean(tx) && ['activo', 'completado'].includes(String(tx.status || '').toLowerCase());
const signedCashImpact = tx => {
    if (!isActiveTx(tx)) return 0;
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) return 0;
    return tx.type === 'Ingreso' ? amt : tx.type === 'Egreso' ? -amt : 0;
};

const carLabel = car => {
    if (!car) return 'Vehículo';
    const base = [car.brand, car.name || car.model, car.year].filter(Boolean).join(' ').trim();
    return car.plateOrVin ? `${base} (${car.plateOrVin})` : (base || 'Vehículo');
};

const saleHref = saleId => (saleId ? `/admin/ventas/${saleId}` : '/admin/finanzas');

function validateTxAccounts(txs, accountsById) {
    const missing = [];
    for (const tx of txs) {
        if (!isActiveTx(tx)) continue;
        const accId = idOf(tx.accountId);
        if (!accId) {
            missing.push(`Movimiento ${idOf(tx)} sin cuenta financiera asignada.`);
            continue;
        }
        const acc = accountsById.get(accId);
        if (!acc) {
            missing.push(`Cuenta financiera ${accId} no encontrada para el movimiento ${idOf(tx)}.`);
            continue;
        }
        if (acc.currency && tx.currency && normalizeCurrency(acc.currency) !== normalizeCurrency(tx.currency)) {
            missing.push(`Moneda del movimiento (${tx.currency}) no coincide con la cuenta "${acc.name}" (${acc.currency}).`);
        }
    }
    return missing;
}

function summarizeByAccount(txs, accountsById, currency) {
    const map = new Map();
    for (const tx of txs) {
        if (!isActiveTx(tx) || normalizeCurrency(tx.currency) !== currency) continue;
        const accId = idOf(tx.accountId);
        const acc = accountsById.get(accId);
        const cur = map.get(accId) || { accountId: accId, accountName: acc?.name || 'Cuenta', net: 0, activeIncomes: 0, activeReversals: 0, txIds: [] };
        const impact = signedCashImpact(tx);
        cur.net = roundMoney(cur.net + impact);
        if (tx.type === 'Ingreso') cur.activeIncomes += 1;
        if (tx.type === 'Egreso') cur.activeReversals += 1;
        cur.txIds.push(idOf(tx));
        map.set(accId, cur);
    }
    return [...map.values()];
}

function matchesDeclaredSplits(activeTxs, primaryTx, expectedAmount, currency) {
    const splits = Array.isArray(primaryTx?.paymentSplits) && primaryTx.paymentSplits.length > 0
        ? primaryTx.paymentSplits
        : null;
    if (!splits) return false;
    const splitSum = roundMoney(splits.reduce((s, sp) => s + (normalizeCurrency(sp.currency || currency) === currency ? Number(sp.amount || 0) : 0), 0));
    if (Math.abs(splitSum - expectedAmount) > EPSILON) return false;
    const netByAcc = new Map();
    for (const tx of activeTxs) {
        if (normalizeCurrency(tx.currency) !== currency) continue;
        const k = idOf(tx.accountId);
        netByAcc.set(k, roundMoney((netByAcc.get(k) || 0) + signedCashImpact(tx)));
    }
    const expectedByAcc = new Map();
    for (const sp of splits) {
        if (normalizeCurrency(sp.currency || currency) !== currency) continue;
        const k = idOf(sp.accountId);
        expectedByAcc.set(k, roundMoney((expectedByAcc.get(k) || 0) + Number(sp.amount || 0)));
    }
    if (netByAcc.size !== expectedByAcc.size) return false;
    for (const [accId, exp] of expectedByAcc.entries()) {
        if (Math.abs((netByAcc.get(accId) || 0) - exp) > EPSILON) return false;
    }
    return true;
}

/**
 * CONTROL 1: Cobro duplicado en Caja.
 * Evalúa impacto neto de movimientos vigentes vinculados a un mismo cobro (por comprobante
 * o identificador de origen idempotencyKey), por cuenta y moneda, respetando pagos divididos,
 * reversiones, reemisiones y cobros independientes iguales.
 */
export function evaluateDuplicateCashCollections({
    proofs = [],
    transactions = [],
    operations = [],
    accountsById = new Map(),
    salesById = new Map()
} = {}) {
    const incidents = [];
    const unevaluatedCases = [];
    let checkedCount = 0;

    const txById = new Map(transactions.map(tx => [idOf(tx), tx]));
    const opByTxId = new Map(operations.map(op => [idOf(op.transactionId), op]));
    const handledTxIds = new Set();

    // 1A. Cobros con comprobante bancario/comprador confirmado o vinculado
    for (const proof of proofs) {
        if (!['confirmed', 'linked'].includes(proof?.status)) continue;
        const proofId = idOf(proof);
        const currency = normalizeCurrency(proof.currency || 'ARS');
        const expectedAmount = roundMoney(Number(proof.amount || 0));
        if (!(expectedAmount > 0)) {
            unevaluatedCases.push({
                entityKey: `proof:${proofId}`,
                operationLabel: `Comprobante ${proof.concept || proofId}`,
                reason: 'El comprobante no tiene un importe válido mayor a cero.'
            });
            continue;
        }

        const primaryTx = proof.transactionId ? txById.get(idOf(proof.transactionId)) : null;
        const primaryIdemKey = primaryTx?.idempotencyKey ? String(primaryTx.idempotencyKey).trim() : null;
        const proofKey = `buyer-proof:${proofId}`;

        const linkedTxs = transactions.filter(tx => {
            const tid = idOf(tx);
            if (proof.transactionId && tid === idOf(proof.transactionId)) return true;
            if (tx.buyerPaymentProofId && idOf(tx.buyerPaymentProofId) === proofId) return true;
            if (tx.idempotencyKey && String(tx.idempotencyKey).trim() === proofKey) return true;
            if (primaryIdemKey && tx.idempotencyKey && String(tx.idempotencyKey).trim() === primaryIdemKey) return true;
            return false;
        });

        for (const tx of linkedTxs) handledTxIds.add(idOf(tx));
        checkedCount++;

        const activeLinked = linkedTxs.filter(isActiveTx);
        const accountErrors = validateTxAccounts(activeLinked, accountsById);
        if (accountErrors.length > 0) {
            unevaluatedCases.push({
                entityKey: `proof:${proofId}`,
                operationLabel: `Comprobante ${proof.concept || proofId}`,
                reason: accountErrors.join(' ')
            });
            continue;
        }

        const crossCurrency = activeLinked.filter(tx => normalizeCurrency(tx.currency) !== currency);
        if (crossCurrency.length > 0) {
            unevaluatedCases.push({
                entityKey: `proof:${proofId}`,
                operationLabel: `Comprobante ${proof.concept || proofId}`,
                reason: `Hay movimientos vinculados en moneda distinta a la del comprobante (${currency}).`
            });
            continue;
        }

        const accountSummary = summarizeByAccount(activeLinked, accountsById, currency);
        const observedNet = roundMoney(accountSummary.reduce((sum, a) => sum + a.net, 0));
        const activeIncomesCount = activeLinked.filter(tx => tx.type === 'Ingreso').length;
        const annulledCount = linkedTxs.filter(tx => String(tx.status || '').toLowerCase() === 'anulado').length;
        const difference = roundMoney(observedNet - expectedAmount);

        if (difference > EPSILON) {
            const sale = proof.saleId ? salesById.get(idOf(proof.saleId)) : null;
            const accountsDesc = accountSummary.map(a => `${a.accountName} (${formatMoney(a.net, currency)})`).join(', ');
            incidents.push({
                ruleKey: AUDIT_RULES.DUPLICATE_CASH_COLLECTION.key,
                ruleLabel: AUDIT_RULES.DUPLICATE_CASH_COLLECTION.label,
                severity: 'critical',
                entityType: 'buyer_payment_proof',
                entityId: proofId,
                entityKey: `proof:${proofId}`,
                operationLabel: `Cobro "${proof.concept || 'Comprobante bancario'}"${sale ? ` · Venta ${idOf(sale).slice(-6)}` : ''}`,
                operationHref: proof.saleId ? `/admin/ventas/${idOf(proof.saleId)}?section=collections&comprobante=${proofId}` : '/admin/finanzas',
                currency,
                expectedValue: expectedAmount,
                observedValue: observedNet,
                difference,
                expectedLabel: formatMoney(expectedAmount, currency),
                observedLabel: `${formatMoney(observedNet, currency)} (${activeIncomesCount} ingresos activos)`,
                differenceLabel: `${formatSignedMoney(difference, currency)} de exceso en Caja`,
                verificationMethod: `Se sumó el impacto neto de los movimientos vigentes vinculados al comprobante ${proofId} (${activeLinked.map(t => idOf(t)).join(', ')})${annulledCount ? ` excluyendo ${annulledCount} movimiento(s) anulado(s)` : ''} por cuenta: ${accountsDesc}. Esperado: ${formatMoney(expectedAmount, currency)}; impacto neto observado: ${formatMoney(observedNet, currency)}; exceso: ${formatMoney(difference, currency)}.`,
                evidence: {
                    proofId,
                    saleId: proof.saleId ? idOf(proof.saleId) : null,
                    transactionIds: activeLinked.map(t => idOf(t)),
                    accounts: accountSummary,
                    annulledCount
                }
            });
        }
    }

    // 1B. Cobros sin comprobante agrupados por identificador de origen (idempotencyKey)
    const groupsByOrigin = new Map();
    for (const tx of transactions) {
        const tid = idOf(tx);
        if (handledTxIds.has(tid)) continue;
        const originKey = typeof tx.idempotencyKey === 'string' ? tx.idempotencyKey.trim() : '';
        if (!originKey) continue; // Cobros sin origen compartido son independientes
        if (!groupsByOrigin.has(originKey)) groupsByOrigin.set(originKey, []);
        groupsByOrigin.get(originKey).push(tx);
    }

    for (const [originKey, groupTxs] of groupsByOrigin.entries()) {
        const hasIncome = groupTxs.some(tx => tx.type === 'Ingreso');
        if (!hasIncome) continue;

        checkedCount++;
        const activeTxs = groupTxs.filter(isActiveTx);
        const accountErrors = validateTxAccounts(activeTxs, accountsById);
        if (accountErrors.length > 0) {
            unevaluatedCases.push({
                entityKey: `origin:${originKey}`,
                operationLabel: `Cobro origen ${originKey}`,
                reason: accountErrors.join(' ')
            });
            continue;
        }

        const activeIncomes = activeTxs.filter(tx => tx.type === 'Ingreso');
        if (activeIncomes.length <= 1) continue; // Un solo ingreso vigente (o anulado + reemitido) es válido

        const currencies = [...new Set(activeTxs.map(tx => normalizeCurrency(tx.currency)))];
        if (currencies.length > 1) {
            unevaluatedCases.push({
                entityKey: `origin:${originKey}`,
                operationLabel: `Cobro origen ${originKey}`,
                reason: `Movimientos vigentes del mismo origen en monedas mixtas (${currencies.join(', ')}) sin imputación homogénea.`
            });
            continue;
        }

        const currency = currencies[0];
        // Referencia de cobro original: operación registrada o primer ingreso del origen
        const primaryTx = activeIncomes.find(tx => opByTxId.has(idOf(tx))) || activeIncomes[0];
        const expectedAmount = Array.isArray(primaryTx.paymentSplits) && primaryTx.paymentSplits.length > 0
            ? roundMoney(primaryTx.paymentSplits.reduce((s, sp) => s + Number(sp.amount || 0), 0))
            : roundMoney(Number(primaryTx.amount || 0));

        // Si corresponde a un pago dividido explícito cuya suma por cuenta coincide, es válido
        if (matchesDeclaredSplits(activeTxs, primaryTx, expectedAmount, currency)) {
            continue;
        }

        const accountSummary = summarizeByAccount(activeTxs, accountsById, currency);
        const observedNet = roundMoney(accountSummary.reduce((sum, a) => sum + a.net, 0));
        const difference = roundMoney(observedNet - expectedAmount);

        if (difference > EPSILON) {
            const saleId = primaryTx.saleId ? idOf(primaryTx.saleId) : null;
            const accountsDesc = accountSummary.map(a => `${a.accountName} (${formatMoney(a.net, currency)})`).join(', ');
            incidents.push({
                ruleKey: AUDIT_RULES.DUPLICATE_CASH_COLLECTION.key,
                ruleLabel: AUDIT_RULES.DUPLICATE_CASH_COLLECTION.label,
                severity: 'critical',
                entityType: 'collection',
                entityId: idOf(primaryTx),
                entityKey: `origin:${originKey}`,
                operationLabel: `${primaryTx.concept || primaryTx.description || 'Cobro'} (origen ${originKey.slice(0, 28)})`,
                operationHref: saleHref(saleId),
                currency,
                expectedValue: expectedAmount,
                observedValue: observedNet,
                difference,
                expectedLabel: formatMoney(expectedAmount, currency),
                observedLabel: `${formatMoney(observedNet, currency)} (${activeIncomes.length} ingresos activos)`,
                differenceLabel: `${formatSignedMoney(difference, currency)} de exceso en Caja`,
                verificationMethod: `Se agruparon los movimientos vigentes con identificador de origen "${originKey}" (${activeTxs.map(t => idOf(t)).join(', ')}) por cuenta: ${accountsDesc}. El cobro único esperado es ${formatMoney(expectedAmount, currency)} y el impacto neto vigente en Caja suma ${formatMoney(observedNet, currency)} (+${formatMoney(difference, currency)} de exceso).`,
                evidence: {
                    originKey,
                    saleId,
                    transactionIds: activeTxs.map(t => idOf(t)),
                    accounts: accountSummary
                }
            });
        }
    }

    return { checkedCount, incidents, unevaluatedCases };
}

function hasPostSaleReentry(car, sale) {
    if (!car || !sale) return false;
    const saleTime = sale.saleDate ? new Date(sale.saleDate).getTime() : 0;
    const saleId = idOf(sale);

    // 1. La venta cambió de vehículo y desvinculó esta unidad
    if (Array.isArray(sale.vehicleChangeHistory) && sale.vehicleChangeHistory.some(
        h => idOf(h.previousVehicleId) === idOf(car) && idOf(sale.vehicleId) !== idOf(car)
    )) {
        return true;
    }

    // 2. La unidad reingresó por otra permuta posterior a la venta
    if (car.tradeInOrigin?.saleId && idOf(car.tradeInOrigin.saleId) !== saleId) {
        const linkedMs = car.tradeInOrigin.linkedAt ? new Date(car.tradeInOrigin.linkedAt).getTime() : 0;
        if (linkedMs > saleTime) return true;
    }

    // 3. Evidencia explícita en auditLog del vehículo de reingreso/recompra/cambio posterior a la venta
    if (Array.isArray(car.auditLog)) {
        for (const entry of car.auditLog) {
            const entryMs = entry?.date ? new Date(entry.date).getTime() : 0;
            if (!(entryMs > saleTime)) continue;
            const action = String(entry.action || '').toUpperCase();
            const text = `${entry.details || ''} ${entry.justification || ''}`;
            if (['REINGRESO', 'RECOMPRA', 'TOMA_PERMUTA'].includes(action)) return true;
            if (action === 'ESTADO' && entry.newValue === 'Disponible' && /reingreso|recompra|toma.*permuta|desvinculado.*cambio de veh[ií]culo/i.test(text)) {
                return true;
            }
        }
    }

    return false;
}

/**
 * CONTROL 2: Unidad vendida aún ofrecida.
 * Cruza ventas finalizadas (confirmada, pendiente_entrega, entregada) con la disponibilidad
 * comercial de la misma unidad en el mismo período de tenencia.
 * Respeta reservas activas (sin venta finalizada), ventas anuladas/canceladas, reingresos
 * posteriores y tratamiento patrimonial de unidades reservadas o compartidas.
 */
export function evaluateSoldUnitsStillOffered({
    sales = [],
    carsById = new Map(),
    reservationsByCarId = new Map()
} = {}) {
    const incidents = [];
    const unevaluatedCases = [];
    let checkedCount = 0;

    // Tomar únicamente ventas finalizadas (confirmada / pendiente_entrega / entregada), excluyendo borrador, señado y cancelada
    const finalizedByCar = new Map();
    for (const sale of sales) {
        if (!sale || sale.isManualImport) continue;
        if (!CONCRETIZED_SALE_STATUSES.includes(sale.status)) continue;
        const vid = idOf(sale.vehicleId);
        if (!vid) continue;
        const prev = finalizedByCar.get(vid);
        const curMs = sale.saleDate ? new Date(sale.saleDate).getTime() : 0;
        const prevMs = prev?.saleDate ? new Date(prev.saleDate).getTime() : -1;
        if (!prev || curMs >= prevMs) {
            finalizedByCar.set(vid, sale);
        }
    }

    for (const [carId, sale] of finalizedByCar.entries()) {
        checkedCount++;
        const car = carsById.get(carId);
        if (!car) {
            unevaluatedCases.push({
                entityKey: `car:${carId}:sale:${idOf(sale)}`,
                operationLabel: `Venta ${idOf(sale).slice(-6)} · Vehículo ${carId.slice(-6)}`,
                reason: 'La unidad asociada a la venta finalizada no existe en el registro de Stock.'
            });
            continue;
        }

        // Si hubo reingreso posterior (nuevo período de tenencia), la unidad puede ofrecerse válidamente
        if (hasPostSaleReentry(car, sale)) {
            continue;
        }

        const isStillAvailableForSale = car.status === 'Disponible' || (car.sold !== true && car.status !== 'Vendido');
        if (!isStillAvailableForSale) continue;

        const ownership = stockOwnership(car);
        const currency = normalizeCurrency(sale.saleCurrency || car.currency || 'ARS');
        const affectedAmount = roundMoney(Number(sale.salePrice || car.price || 0));
        const activeReservations = (reservationsByCarId.get(carId) || []).filter(r => r.status === 'activa');
        const saleDateStr = sale.saleDate ? new Date(sale.saleDate).toISOString().slice(0, 10) : 'sin fecha';

        incidents.push({
            ruleKey: AUDIT_RULES.SOLD_UNIT_STILL_OFFERED.key,
            ruleLabel: AUDIT_RULES.SOLD_UNIT_STILL_OFFERED.label,
            severity: 'critical',
            entityType: 'car',
            entityId: carId,
            entityKey: `car:${carId}:sale:${idOf(sale)}`,
            operationLabel: `${carLabel(car)} · Venta ${sale.status} (${saleDateStr})`,
            operationHref: `/admin/stock/${carId}`,
            currency,
            expectedValue: 'Vendido',
            observedValue: car.status,
            difference: affectedAmount > 0 ? affectedAmount : null,
            expectedLabel: 'Vendido (retirada de disponibilidad comercial)',
            observedLabel: `${car.status}${car.sold ? '' : ' (sin marca sold)'}${car.visibleEnWeb !== false ? ' · visible en web' : ''}`,
            differenceLabel: affectedAmount > 0 ? `${formatMoney(affectedAmount, currency)} expuestos a doble venta` : 'Disponibilidad comercial activa tras venta',
            verificationMethod: `Se cruzó la venta finalizada ${idOf(sale)} (estado "${sale.status}", fecha ${saleDateStr}) con la ficha de Stock ${carId} en el mismo período de tenencia (sin reingreso ni cambio de vehículo posterior). La unidad figura "${car.status}"${car.visibleEnWeb !== false ? ' y visible en web' : ''}${activeReservations.length ? ` con ${activeReservations.length} reserva(s) activa(s)` : ''}. Tratamiento patrimonial: ${ownership.label}.`,
            evidence: {
                carId,
                saleId: idOf(sale),
                saleStatus: sale.status,
                saleDate: saleDateStr,
                carStatus: car.status,
                carSold: Boolean(car.sold),
                visibleEnWeb: car.visibleEnWeb !== false,
                ownershipType: ownership.type,
                ownershipLabel: ownership.label,
                activeReservationsCount: activeReservations.length
            }
        });
    }

    return { checkedCount, incidents, unevaluatedCases };
}

function hasAuthorizedManualAdjustment(installment) {
    if (!installment) return false;
    if (installment.status === 'pagada_manual') return true;
    if (installment.monthlyPlanCollected === true) return true;
    if (installment.isHistoricallyRegularized === true) return true;
    const logs = Array.isArray(installment.installmentAuditLog) ? installment.installmentAuditLog : [];
    return logs.some(entry => ['CUOTA_MARCADA_PAGADA_MANUAL', 'REGULARIZACION_CONCILIADA'].includes(entry?.action));
}

/**
 * CONTROL 3: Saldo por cobrar desactualizado.
 * Compara el saldo pendiente informado contra el saldo pendiente esperado según el plan
 * de cuotas y las imputaciones vigentes (respetando ajustes autorizados, vinculación de
 * comprobantes sin doble descuento y reversiones de cobros).
 */
export function evaluateStaleReceivableBalances({
    installments = [],
    sales = [],
    transactions = [],
    proofs = []
} = {}) {
    const incidents = [];
    const unevaluatedCases = [];
    let checkedCount = 0;

    const salesById = new Map(sales.map(s => [idOf(s), s]));
    const txsByInstallmentId = new Map();
    const txsBySaleOrRes = new Map();
    for (const tx of transactions) {
        if (tx.installmentId) {
            const iid = idOf(tx.installmentId);
            if (!txsByInstallmentId.has(iid)) txsByInstallmentId.set(iid, []);
            txsByInstallmentId.get(iid).push(tx);
        }
        if (tx.saleId) {
            const sid = idOf(tx.saleId);
            if (!txsBySaleOrRes.has(sid)) txsBySaleOrRes.set(sid, []);
            txsBySaleOrRes.get(sid).push(tx);
        }
        if (tx.reservationId) {
            const rid = `res:${idOf(tx.reservationId)}`;
            if (!txsBySaleOrRes.has(rid)) txsBySaleOrRes.set(rid, []);
            txsBySaleOrRes.get(rid).push(tx);
        }
    }

    const linkedProofsByInstallment = new Map();
    for (const proof of proofs) {
        if (proof?.targetType === 'installment' && proof.targetId && ['linked', 'confirmed'].includes(proof.status)) {
            const iid = idOf(proof.targetId);
            linkedProofsByInstallment.set(iid, (linkedProofsByInstallment.get(iid) || 0) + 1);
        }
    }

    const salesWithActiveInstallments = new Set();

    // 3A. Cuotas vigentes del plan de cuotas
    for (const inst of installments) {
        if (!inst || inst.status === 'anulada' || inst.isHistoricallyRegularized === true) continue;
        const sale = inst.saleId ? salesById.get(idOf(inst.saleId)) : null;
        if (inst.saleId && !sale) {
            unevaluatedCases.push({
                entityKey: `installment:${idOf(inst)}`,
                operationLabel: `Cuota #${inst.installmentNumber || '?'} (${inst.concept || 'sin venta'})`,
                reason: 'La venta asociada a la cuota no fue encontrada.'
            });
            continue;
        }
        if (sale && ['cancelada', 'anulada', 'borrador'].includes(sale.status)) continue;
        if (sale) salesWithActiveInstallments.add(idOf(sale));

        checkedCount++;
        const instId = idOf(inst);
        const currency = normalizeCurrency(inst.currency || 'ARS');

        // Respetar ajustes autorizados (ej. cuota marcada pagada manualmente / regularizada)
        if (hasAuthorizedManualAdjustment(inst)) continue;

        const linkedTxs = txsByInstallmentId.get(instId) || [];
        const activeLinked = linkedTxs.filter(isActiveTx);
        const wrongCurrency = activeLinked.filter(tx => normalizeCurrency(tx.currency) !== currency);
        if (wrongCurrency.length > 0) {
            unevaluatedCases.push({
                entityKey: `installment:${instId}`,
                operationLabel: `Cuota #${inst.installmentNumber || 1}${sale ? ` · Venta ${idOf(sale).slice(-6)}` : ''}`,
                reason: `Hay cobros vigentes aplicados en moneda distinta a la de la cuota (${currency}).`
            });
            continue;
        }

        const activeNetApplied = roundMoney(activeLinked.reduce((sum, tx) => {
            if (tx.type === 'Ingreso') {
                const applied = Number(tx.installmentPaidAmountApplied) > 0 ? Number(tx.installmentPaidAmountApplied) : Number(tx.amount || 0);
                return sum + applied;
            }
            if (tx.type === 'Egreso') {
                return sum - Number(tx.amount || 0);
            }
            return sum;
        }, 0));

        const totalAmount = roundMoney(Number(inst.amount || 0));
        const expectedPending = roundMoney(Math.max(0, totalAmount - Math.max(0, activeNetApplied)));
        const observedPending = roundMoney(Math.max(0, totalAmount - Number(inst.paidAmount || 0)));
        const difference = roundMoney(observedPending - expectedPending);
        const annulledCount = linkedTxs.filter(tx => String(tx.status || '').toLowerCase() === 'anulado').length;
        const linkedProofsCount = linkedProofsByInstallment.get(instId) || 0;

        if (Math.abs(difference) > EPSILON) {
            const dueStr = (inst.rescheduledDate || inst.dueDate)
                ? new Date(inst.rescheduledDate || inst.dueDate).toISOString().slice(0, 10)
                : 'sin fecha';
            incidents.push({
                ruleKey: AUDIT_RULES.STALE_RECEIVABLE_BALANCE.key,
                ruleLabel: AUDIT_RULES.STALE_RECEIVABLE_BALANCE.label,
                severity: 'critical',
                entityType: 'installment',
                entityId: instId,
                entityKey: `installment:${instId}`,
                operationLabel: `Cuota #${inst.installmentNumber || 1}${inst.concept ? ` · ${inst.concept}` : ''}${sale ? ` (Venta ${idOf(sale).slice(-6)})` : ''}`,
                operationHref: sale ? `/admin/ventas/${idOf(sale)}` : '/admin/cuotas',
                currency,
                expectedValue: expectedPending,
                observedValue: observedPending,
                difference,
                expectedLabel: formatMoney(expectedPending, currency),
                observedLabel: formatMoney(observedPending, currency),
                differenceLabel: `${formatSignedMoney(difference, currency)} en saldo pendiente`,
                verificationMethod: `Sobre cuota de ${formatMoney(totalAmount, currency)} (vto. ${dueStr}), los cobros vigentes aplicados suman ${formatMoney(Math.max(0, activeNetApplied), currency)} (${activeLinked.length} mov. activos${annulledCount ? `, ${annulledCount} anulado(s)/revertido(s)` : ''}${linkedProofsCount ? `, ${linkedProofsCount} comprobante(s) vinculado(s) sin doble descuento` : ''}). Saldo pendiente esperado: ${formatMoney(expectedPending, currency)}; saldo informado en cuota (paidAmount=${formatMoney(inst.paidAmount || 0, currency)}): ${formatMoney(observedPending, currency)}.`,
                evidence: {
                    installmentId: instId,
                    saleId: sale ? idOf(sale) : null,
                    installmentAmount: totalAmount,
                    reportedPaidAmount: roundMoney(Number(inst.paidAmount || 0)),
                    activeNetApplied: Math.max(0, activeNetApplied),
                    activeTransactionIds: activeLinked.map(t => idOf(t)),
                    annulledCount,
                    linkedProofsCount
                }
            });
        }
    }

    // 3B. Ventas concretadas sin plan de cuotas: verificar consistencia del saldo principal
    for (const sale of sales) {
        if (!sale || sale.isManualImport || !CONCRETIZED_SALE_STATUSES.includes(sale.status)) continue;
        const saleId = idOf(sale);
        if (salesWithActiveInstallments.has(saleId)) continue;

        checkedCount++;
        const currency = normalizeCurrency(sale.saleCurrency || 'ARS');
        const directTxs = txsBySaleOrRes.get(saleId) || [];
        const resTxs = sale.reservationId ? (txsBySaleOrRes.get(`res:${idOf(sale.reservationId)}`) || []) : [];
        const seen = new Set();
        const combinedTxs = [...directTxs, ...resTxs].filter(tx => {
            const k = idOf(tx);
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
        });

        const computedPrincipal = salePrincipalBalance(sale, combinedTxs);
        if (computedPrincipal === null) {
            unevaluatedCases.push({
                entityKey: `sale:${saleId}`,
                operationLabel: `Venta ${saleId.slice(-6)} (${currency})`,
                reason: 'Falta tipo de cambio registrado en la venta para evaluar el saldo por cobrar en moneda homogénea.'
            });
            continue;
        }

        // Comprobar sobrecobro respecto al precio neto de permuta
        const rawCollected = combinedTxs.reduce((sum, tx) => {
            if (!isActiveTx(tx) || normalizeCurrency(tx.currency) !== currency || isGestoriaCollection(tx)) return sum;
            return sum + signedCashImpact(tx);
        }, 0);
        const netSaleTarget = roundMoney(Math.max(0, Number(sale.salePrice || 0) - Number(sale.tradeInTotalAmount || 0)));
        if (rawCollected > netSaleTarget + EPSILON) {
            const excess = roundMoney(rawCollected - netSaleTarget);
            incidents.push({
                ruleKey: AUDIT_RULES.STALE_RECEIVABLE_BALANCE.key,
                ruleLabel: AUDIT_RULES.STALE_RECEIVABLE_BALANCE.label,
                severity: 'warning',
                entityType: 'sale',
                entityId: saleId,
                entityKey: `sale:${saleId}:overcollected`,
                operationLabel: `Saldo de venta ${saleId.slice(-6)} (${currency})`,
                operationHref: `/admin/ventas/${saleId}`,
                currency,
                expectedValue: 0,
                observedValue: roundMoney(-excess),
                difference: roundMoney(-excess),
                expectedLabel: formatMoney(0, currency),
                observedLabel: `${formatMoney(rawCollected, currency)} cobrados sobre ${formatMoney(netSaleTarget, currency)}`,
                differenceLabel: `${formatMoney(excess, currency)} cobrados por encima del saldo`,
                verificationMethod: `Los cobros vigentes imputados a la venta ${saleId} (${formatMoney(rawCollected, currency)}) superan el precio neto tras permuta (${formatMoney(netSaleTarget, currency)}) en ${formatMoney(excess, currency)}.`,
                evidence: {
                    saleId,
                    netSaleTarget,
                    rawCollected,
                    computedPrincipal
                }
            });
        }
    }

    return { checkedCount, incidents, unevaluatedCases };
}
