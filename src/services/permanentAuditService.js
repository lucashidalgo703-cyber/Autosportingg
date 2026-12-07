// src/services/permanentAuditService.js
// Servicio de Auditoría empresarial permanente (Intelligence 2.0 - Entrega 5).
// - Solo lectura sobre registros auditados (Caja, Stock, Ventas, Cuotas, Comprobantes).
// - Solo persiste en PermanentAuditRun y PermanentAuditIncident.
// - Una única incidencia por (ruleKey, entityKey), segura ante ejecuciones simultáneas.
// - Conserva historial completo cuando una revisión completa confirma la resolución.
// - Protegido en servidor exclusivamente para el propietario (owner).

import mongoose from 'mongoose';
import Account from '../models/Account.js';
import Transaction from '../models/Transaction.js';
import BuyerPaymentProof from '../models/BuyerPaymentProof.js';
import CollectionRecordingOperation from '../models/CollectionRecordingOperation.js';
import Car from '../models/Car.js';
import Sale from '../models/Sale.js';
import Reservation from '../models/Reservation.js';
import Installment from '../models/Installment.js';
import PermanentAuditIncident from '../models/PermanentAuditIncident.js';
import PermanentAuditRun from '../models/PermanentAuditRun.js';
import { canAccessPermanentAudit } from '../utils/adminPermissions.js';
import {
    AUDIT_RULES,
    evaluateDuplicateCashCollections,
    evaluateSoldUnitsStillOffered,
    evaluateStaleReceivableBalances
} from '../utils/permanentAuditRules.js';

const fail = (message, status = 400) => {
    const err = new Error(message);
    err.status = status;
    throw err;
};

const idOf = value => String(value?._id || value || '');
const actorLabel = user => String(user?.name || user?.username || user?.email || 'Propietario').slice(0, 160);

let indexesReady;
export function ensurePermanentAuditIndexes() {
    return indexesReady ||= Promise.all([
        PermanentAuditIncident.createIndexes(),
        PermanentAuditRun.createIndexes()
    ]).catch(err => {
        indexesReady = null;
        throw err;
    });
}

function assertOwnerAccess(user) {
    if (!canAccessPermanentAudit(user)) {
        fail('Acceso denegado: la auditoría empresarial permanente y sus importes financieros están reservados al propietario.', 403);
    }
}

async function upsertIncidentAtomic(finding, { runId, trigger, now }) {
    const filter = { ruleKey: finding.ruleKey, entityKey: finding.entityKey };
    const baseUpdate = {
        ruleLabel: finding.ruleLabel,
        severity: finding.severity || 'critical',
        entityType: finding.entityType,
        entityId: finding.entityId,
        operationLabel: finding.operationLabel,
        operationHref: finding.operationHref,
        currency: finding.currency ?? null,
        expectedValue: finding.expectedValue ?? null,
        observedValue: finding.observedValue ?? null,
        difference: finding.difference ?? null,
        expectedLabel: finding.expectedLabel,
        observedLabel: finding.observedLabel,
        differenceLabel: finding.differenceLabel,
        verificationMethod: finding.verificationMethod,
        evidence: finding.evidence || {},
        status: 'abierta',
        resolvedAt: null,
        lastCheckedAt: now,
        lastRunId: runId
    };

    for (let attempt = 0; attempt < 3; attempt++) {
        const existing = await PermanentAuditIncident.findOne(filter).lean();
        if (!existing) {
            try {
                const created = await PermanentAuditIncident.create({
                    ...filter,
                    ...baseUpdate,
                    firstDetectedAt: now,
                    occurrenceCount: 1,
                    history: [{
                        at: now,
                        status: 'abierta',
                        runId,
                        trigger,
                        observedLabel: finding.observedLabel,
                        difference: finding.difference ?? null,
                        note: 'Incidencia detectada.'
                    }]
                });
                return { doc: created.toObject(), isNew: true };
            } catch (err) {
                if (err?.code === 11000) continue; // Concurrent run inserted first -> retry as update
                throw err;
            }
        }

        const wasResolved = existing.status === 'resuelta';
        const updated = await PermanentAuditIncident.findOneAndUpdate(
            filter,
            {
                $set: baseUpdate,
                $inc: { occurrenceCount: 1 },
                ...(wasResolved ? {
                    $push: {
                        history: {
                            at: now,
                            status: 'abierta',
                            runId,
                            trigger,
                            observedLabel: finding.observedLabel,
                            difference: finding.difference ?? null,
                            note: 'Incidencia reabierta en nueva revisión.'
                        }
                    }
                } : {})
            },
            { new: true }
        ).lean();
        return { doc: updated, isNew: false, reopened: wasResolved };
    }
    throw new Error(`No se pudo consolidar la incidencia ${finding.ruleKey}/${finding.entityKey}.`);
}

async function resolveClearedIncidents({ ruleKey, activeEntityKeys, unevaluatedEntityKeys, runId, trigger, now, restrictEntityKeys = null }) {
    const query = {
        ruleKey,
        status: 'abierta',
        ...(restrictEntityKeys ? { entityKey: { $in: [...restrictEntityKeys] } } : {})
    };
    const openDocs = await PermanentAuditIncident.find(query).lean();
    let resolvedCount = 0;

    for (const doc of openDocs) {
        if (activeEntityKeys.has(doc.entityKey)) continue;
        // Nunca resolver una incidencia si la entidad quedó sin evaluar en esta corrida
        if (unevaluatedEntityKeys.has(doc.entityKey)) continue;

        const updated = await PermanentAuditIncident.findOneAndUpdate(
            { _id: doc._id, status: 'abierta' },
            {
                $set: {
                    status: 'resuelta',
                    resolvedAt: now,
                    lastCheckedAt: now,
                    lastRunId: runId
                },
                $push: {
                    history: {
                        at: now,
                        status: 'resuelta',
                        runId,
                        trigger,
                        observedLabel: 'Resuelta en revisión completa',
                        difference: 0,
                        note: 'Revisión completa confirmó que la diferencia ya no existe.'
                    }
                }
            },
            { new: true }
        ).lean();
        if (updated) resolvedCount++;
    }
    return resolvedCount;
}

function deriveRuleStatus({ openCount, unevaluatedCount, checkedCount, failed }) {
    if (failed) return 'ejecucion_incompleta';
    if (openCount > 0) return 'con_incidencias';
    if (unevaluatedCount > 0 || checkedCount === 0) return 'sin_evaluar';
    return 'sin_incidencias';
}

function deriveOverallStatus(ruleSummaries) {
    if (ruleSummaries.some(r => r.status === 'ejecucion_incompleta')) return 'ejecucion_incompleta';
    if (ruleSummaries.some(r => r.status === 'con_incidencias')) return 'con_incidencias';
    if (ruleSummaries.some(r => r.status === 'sin_evaluar')) return 'sin_evaluar';
    return 'sin_incidencias';
}

async function loadDataForFullAudit() {
    const [accounts, transactions, proofs, operations, cars, sales, reservations, installments] = await Promise.all([
        Account.find({}).select('_id name currency isActive balance').lean(),
        Transaction.find({
            $or: [
                { type: 'Ingreso' },
                { saleId: { $ne: null } },
                { installmentId: { $ne: null } },
                { buyerPaymentProofId: { $ne: null } },
                { idempotencyKey: { $exists: true, $ne: null } }
            ]
        }).select('_id type amount currency status accountId saleId reservationId installmentId installmentPaidAmountApplied paymentDestination buyerPaymentProofId idempotencyKey paymentSplits concept description date').lean(),
        BuyerPaymentProof.find({ status: { $in: ['confirmed', 'linked'] } })
            .select('_id saleId clientId vehicleId amount currency paymentDate concept targetType targetId status transactionId')
            .lean(),
        CollectionRecordingOperation.find({}).select('_id transactionId treasuryState').lean(),
        Car.find({}).select('_id brand name year plateOrVin status sold soldAt visibleEnWeb price currency purchasePrice purchaseCurrency agencyOwned investor jointOwnership consignedBy consignador origen origin isSharedInvestment tradeInOrigin auditLog createdAt').lean(),
        Sale.find({}).select('_id vehicleId clientId reservationId status saleDate salePrice saleCurrency exchangeRate depositAppliedAmount depositAppliedCurrency tradeInTotalAmount balanceAfterTradeIn isManualImport vehicleChangeHistory').lean(),
        Reservation.find({ status: 'activa' }).select('_id vehicleId clientId status expiresAt').lean(),
        Installment.find({ status: { $ne: 'anulada' }, isHistoricallyRegularized: { $ne: true } })
            .select('_id saleId clientId vehicleId installmentNumber concept amount paidAmount currency status dueDate rescheduledDate monthlyPlanCollected isHistoricallyRegularized installmentAuditLog')
            .lean()
    ]);

    return { accounts, transactions, proofs, operations, cars, sales, reservations, installments };
}

async function loadDataForIncrementalAudit({ entityType, entityId }) {
    const objId = mongoose.isValidObjectId(entityId) ? new mongoose.Types.ObjectId(entityId) : null;
    if (!objId) return loadDataForFullAudit();

    const saleIds = new Set();
    const carIds = new Set();
    const installmentIds = new Set();
    const proofIds = new Set();

    if (entityType === 'sale') saleIds.add(objId);
    if (entityType === 'car') carIds.add(objId);
    if (entityType === 'installment') installmentIds.add(objId);
    if (entityType === 'buyer_payment_proof') proofIds.add(objId);

    if (entityType === 'collection' || entityType === 'transaction') {
        const tx = await Transaction.findById(objId).select('saleId vehicleId installmentId buyerPaymentProofId').lean();
        if (tx?.saleId) saleIds.add(tx.saleId);
        if (tx?.vehicleId) carIds.add(tx.vehicleId);
        if (tx?.installmentId) installmentIds.add(tx.installmentId);
        if (tx?.buyerPaymentProofId) proofIds.add(tx.buyerPaymentProofId);
    }

    if (installmentIds.size) {
        const insts = await Installment.find({ _id: { $in: [...installmentIds] } }).select('saleId vehicleId').lean();
        for (const i of insts) {
            if (i.saleId) saleIds.add(i.saleId);
            if (i.vehicleId) carIds.add(i.vehicleId);
        }
    }
    if (proofIds.size) {
        const ps = await BuyerPaymentProof.find({ _id: { $in: [...proofIds] } }).select('saleId vehicleId targetType targetId').lean();
        for (const p of ps) {
            if (p.saleId) saleIds.add(p.saleId);
            if (p.vehicleId) carIds.add(p.vehicleId);
            if (p.targetType === 'installment' && p.targetId) installmentIds.add(p.targetId);
        }
    }

    const sales = await Sale.find({
        $or: [
            ...(saleIds.size ? [{ _id: { $in: [...saleIds] } }] : []),
            ...(carIds.size ? [{ vehicleId: { $in: [...carIds] } }] : [])
        ]
    }).select('_id vehicleId clientId reservationId status saleDate salePrice saleCurrency exchangeRate depositAppliedAmount depositAppliedCurrency tradeInTotalAmount balanceAfterTradeIn isManualImport vehicleChangeHistory').lean();

    for (const s of sales) {
        saleIds.add(s._id);
        if (s.vehicleId) carIds.add(s.vehicleId);
    }

    const saleIdArr = [...saleIds];
    const carIdArr = [...carIds];
    const resIdArr = sales.map(s => s.reservationId).filter(Boolean);

    const [accounts, transactions, proofs, operations, cars, reservations, installments] = await Promise.all([
        Account.find({}).select('_id name currency isActive balance').lean(),
        Transaction.find({
            $or: [
                ...(entityType === 'collection' || entityType === 'transaction' ? [{ _id: objId }] : []),
                ...(saleIdArr.length ? [{ saleId: { $in: saleIdArr } }] : []),
                ...(resIdArr.length ? [{ reservationId: { $in: resIdArr } }] : []),
                ...(installmentIds.size ? [{ installmentId: { $in: [...installmentIds] } }] : []),
                ...(proofIds.size ? [{ buyerPaymentProofId: { $in: [...proofIds] } }] : [])
            ]
        }).select('_id type amount currency status accountId saleId reservationId installmentId installmentPaidAmountApplied paymentDestination buyerPaymentProofId idempotencyKey paymentSplits concept description date').lean(),
        BuyerPaymentProof.find({
            status: { $in: ['confirmed', 'linked'] },
            $or: [
                ...(proofIds.size ? [{ _id: { $in: [...proofIds] } }] : []),
                ...(saleIdArr.length ? [{ saleId: { $in: saleIdArr } }] : [])
            ]
        }).select('_id saleId clientId vehicleId amount currency paymentDate concept targetType targetId status transactionId').lean(),
        CollectionRecordingOperation.find({}).select('_id transactionId treasuryState').lean(),
        Car.find({ _id: { $in: carIdArr } }).select('_id brand name year plateOrVin status sold soldAt visibleEnWeb price currency purchasePrice purchaseCurrency agencyOwned investor jointOwnership consignedBy consignador origen origin isSharedInvestment tradeInOrigin auditLog createdAt').lean(),
        Reservation.find({ vehicleId: { $in: carIdArr }, status: 'activa' }).select('_id vehicleId clientId status expiresAt').lean(),
        Installment.find({
            status: { $ne: 'anulada' },
            isHistoricallyRegularized: { $ne: true },
            $or: [
                ...(installmentIds.size ? [{ _id: { $in: [...installmentIds] } }] : []),
                ...(saleIdArr.length ? [{ saleId: { $in: saleIdArr } }] : [])
            ]
        }).select('_id saleId clientId vehicleId installmentNumber concept amount paidAmount currency status dueDate rescheduledDate monthlyPlanCollected isHistoricallyRegularized installmentAuditLog').lean()
    ]);

    return { accounts, transactions, proofs, operations, cars, sales, reservations, installments };
}

/**
 * Ejecuta los 3 controles de auditoría permanente (completa o incremental).
 * No muta ninguna entidad auditada; solo persiste PermanentAuditRun y PermanentAuditIncident.
 */
export async function executePermanentAudit({
    trigger = 'manual',
    scope = 'completa',
    scopeTarget = null,
    triggeredBy = 'Sistema (automático)',
    faultRule = null
} = {}) {
    await ensurePermanentAuditIndexes();

    const startedAt = new Date();
    const runDoc = await PermanentAuditRun.create({
        trigger,
        scope,
        scopeTarget: scopeTarget ? { entityType: scopeTarget.entityType || null, entityId: scopeTarget.entityId ? String(scopeTarget.entityId) : null } : { entityType: null, entityId: null },
        status: 'ejecucion_incompleta',
        triggeredBy,
        startedAt,
        finishedAt: startedAt,
        durationMs: 0,
        ruleSummaries: [],
        totals: { checkedCount: 0, openIncidentsCount: 0, resolvedInRunCount: 0, unevaluatedCount: 0 }
    });

    const data = scope === 'incremental' && scopeTarget?.entityId
        ? await loadDataForIncrementalAudit(scopeTarget)
        : await loadDataForFullAudit();

    const accountsById = new Map(data.accounts.map(a => [idOf(a), a]));
    const carsById = new Map(data.cars.map(c => [idOf(c), c]));
    const salesById = new Map(data.sales.map(s => [idOf(s), s]));
    const reservationsByCarId = new Map();
    for (const r of data.reservations) {
        const cid = idOf(r.vehicleId);
        if (!reservationsByCarId.has(cid)) reservationsByCarId.set(cid, []);
        reservationsByCarId.get(cid).push(r);
    }

    const rulesToRun = [
        {
            meta: AUDIT_RULES.DUPLICATE_CASH_COLLECTION,
            evaluate: () => evaluateDuplicateCashCollections({
                proofs: data.proofs,
                transactions: data.transactions,
                operations: data.operations,
                accountsById,
                salesById
            })
        },
        {
            meta: AUDIT_RULES.SOLD_UNIT_STILL_OFFERED,
            evaluate: () => evaluateSoldUnitsStillOffered({
                sales: data.sales,
                carsById,
                reservationsByCarId
            })
        },
        {
            meta: AUDIT_RULES.STALE_RECEIVABLE_BALANCE,
            evaluate: () => evaluateStaleReceivableBalances({
                installments: data.installments,
                sales: data.sales,
                transactions: data.transactions,
                proofs: data.proofs
            })
        }
    ];

    const now = new Date();
    const ruleSummaries = [];
    let totalChecked = 0;
    let totalOpenInRun = 0;
    let totalResolvedInRun = 0;
    let totalUnevaluated = 0;

    for (const rule of rulesToRun) {
        try {
            if (faultRule && faultRule === rule.meta.key) {
                throw new Error(`Falla controlada al ejecutar la regla ${rule.meta.label}.`);
            }
            const result = rule.evaluate();
            const activeEntityKeys = new Set();
            const unevaluatedEntityKeys = new Set((result.unevaluatedCases || []).map(u => u.entityKey));

            let newlyDetectedCount = 0;
            for (const finding of result.incidents) {
                activeEntityKeys.add(finding.entityKey);
                const { isNew } = await upsertIncidentAtomic(finding, { runId: runDoc._id, trigger, now });
                if (isNew) newlyDetectedCount++;
            }

            // Solo una revisión COMPLETA que finalizó sin error puede confirmar resolución de incidencias previas
            let resolvedCount = 0;
            if (scope === 'completa') {
                resolvedCount = await resolveClearedIncidents({
                    ruleKey: rule.meta.key,
                    activeEntityKeys,
                    unevaluatedEntityKeys,
                    runId: runDoc._id,
                    trigger,
                    now
                });
            }

            const openCountForRule = scope === 'completa'
                ? activeEntityKeys.size
                : await PermanentAuditIncident.countDocuments({ ruleKey: rule.meta.key, status: 'abierta' });

            const ruleStatus = deriveRuleStatus({
                openCount: openCountForRule,
                unevaluatedCount: result.unevaluatedCases.length,
                checkedCount: result.checkedCount,
                failed: false
            });

            ruleSummaries.push({
                ruleKey: rule.meta.key,
                ruleLabel: rule.meta.label,
                status: ruleStatus,
                checkedCount: result.checkedCount,
                openIncidentsCount: openCountForRule,
                newlyDetectedCount,
                resolvedCount,
                unevaluatedCount: result.unevaluatedCases.length,
                unevaluatedCases: result.unevaluatedCases.slice(0, 20),
                errorMessage: null
            });

            totalChecked += result.checkedCount;
            totalOpenInRun += openCountForRule;
            totalResolvedInRun += resolvedCount;
            totalUnevaluated += result.unevaluatedCases.length;
        } catch (err) {
            const existingOpen = await PermanentAuditIncident.countDocuments({ ruleKey: rule.meta.key, status: 'abierta' });
            ruleSummaries.push({
                ruleKey: rule.meta.key,
                ruleLabel: rule.meta.label,
                status: 'ejecucion_incompleta',
                checkedCount: 0,
                openIncidentsCount: existingOpen,
                newlyDetectedCount: 0,
                resolvedCount: 0,
                unevaluatedCount: 0,
                unevaluatedCases: [],
                errorMessage: err?.message || 'Error al ejecutar el control.'
            });
            totalOpenInRun += existingOpen;
        }
    }

    const finishedAt = new Date();
    const overallStatus = deriveOverallStatus(ruleSummaries);
    const updatedRun = await PermanentAuditRun.findByIdAndUpdate(
        runDoc._id,
        {
            $set: {
                status: overallStatus,
                finishedAt,
                durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
                ruleSummaries,
                totals: {
                    checkedCount: totalChecked,
                    openIncidentsCount: totalOpenInRun,
                    resolvedInRunCount: totalResolvedInRun,
                    unevaluatedCount: totalUnevaluated
                }
            }
        },
        { new: true }
    ).lean();

    return {
        ok: true,
        run: updatedRun
    };
}

/**
 * Consulta de solo lectura para la pantalla de Auditoría:
 * Lee únicamente la última ejecución persistida y las incidencias guardadas (NO relee el historial completo del CRM).
 */
export async function getPermanentAuditState(user, query = {}) {
    assertOwnerAccess(user);
    await ensurePermanentAuditIndexes();

    const statusFilter = ['abierta', 'resuelta'].includes(query.status) ? query.status : null;
    const ruleFilter = Object.values(AUDIT_RULES).some(r => r.key === query.ruleKey) ? query.ruleKey : null;

    const incidentQuery = {
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(ruleFilter ? { ruleKey: ruleFilter } : {})
    };

    const [latestRun, latestFullRun, recentRuns, incidents, openCount, resolvedCount] = await Promise.all([
        PermanentAuditRun.findOne({}).sort({ createdAt: -1 }).lean(),
        PermanentAuditRun.findOne({ scope: 'completa' }).sort({ createdAt: -1 }).lean(),
        PermanentAuditRun.find({}).sort({ createdAt: -1 }).limit(10).lean(),
        PermanentAuditIncident.find(incidentQuery).sort({ status: 1, lastCheckedAt: -1 }).limit(100).lean(),
        PermanentAuditIncident.countDocuments({ status: 'abierta' }),
        PermanentAuditIncident.countDocuments({ status: 'resuelta' })
    ]);

    const effectiveStatus = !latestRun
        ? 'sin_evaluar'
        : latestRun.status === 'ejecucion_incompleta'
            ? 'ejecucion_incompleta'
            : openCount > 0
                ? 'con_incidencias'
                : latestRun.status;

    return {
        ok: true,
        status: effectiveStatus,
        rulesCatalog: Object.values(AUDIT_RULES),
        latestRun,
        latestFullRun,
        recentRuns,
        summary: {
            openCount,
            resolvedCount,
            totalCount: openCount + resolvedCount
        },
        incidents
    };
}

/**
 * Ejecución manual («Revisar ahora»), protegida en servidor exclusivamente para el propietario.
 */
export async function runPermanentAuditManual(user, options = {}) {
    assertOwnerAccess(user);
    const { run } = await executePermanentAudit({
        trigger: 'manual',
        scope: 'completa',
        triggeredBy: actorLabel(user),
        faultRule: options.faultRule || null
    });
    const state = await getPermanentAuditState(user, options.query || {});
    return { ...state, lastTriggeredRun: run };
}

/**
 * Ejecución automática incremental al cerrar una operación confirmada.
 * Activa solo cuando AUTOSPORTING_PERMANENT_AUDIT_ON_OP=1 o invocada explícitamente.
 */
export async function runIncrementalPermanentAudit(scopeTarget, { trigger = 'post_operacion', triggeredBy = 'Sistema (post-operación)' } = {}) {
    return executePermanentAudit({
        trigger,
        scope: 'incremental',
        scopeTarget,
        triggeredBy
    });
}

export function maybeTriggerPostOperationAudit(scopeTarget) {
    if (process.env.AUTOSPORTING_PERMANENT_AUDIT_ON_OP !== '1') return;
    setImmediate(() => {
        runIncrementalPermanentAudit(scopeTarget).catch(err => {
            if (mongoose.connection.readyState === 1) {
                console.error('Auditoría permanente post-operación:', err?.message || err);
            }
        });
    });
}

let localSchedulerHandle = null;
/**
 * Tarea periódica local opcional (prioriza ejecución automática sin bloquear el cierre del proceso).
 */
export function startLocalPermanentAuditScheduler() {
    if (localSchedulerHandle) return localSchedulerHandle;
    const intervalMs = Number(process.env.AUTOSPORTING_PERMANENT_AUDIT_LOCAL_INTERVAL_MS || 0);
    if (!Number.isFinite(intervalMs) || intervalMs < 60_000) return null;
    localSchedulerHandle = setInterval(() => {
        if (mongoose.connection.readyState !== 1) return;
        executePermanentAudit({
            trigger: 'programada',
            scope: 'completa',
            triggeredBy: 'Sistema (tarea periódica local)'
        }).catch(err => console.error('Auditoría permanente programada:', err?.message || err));
    }, intervalMs);
    localSchedulerHandle.unref?.();
    return localSchedulerHandle;
}
