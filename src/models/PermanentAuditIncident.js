// src/models/PermanentAuditIncident.js
// Incidencias persistidas de la Auditoría empresarial permanente (Intelligence 2.0 - Entrega 5).
// Garantiza una única incidencia por (ruleKey, entityKey) incluso ante ejecuciones simultáneas
// y conserva historial completo al resolverse tras una revisión completa.

import mongoose from 'mongoose';

const incidentHistorySchema = new mongoose.Schema({
    at: { type: Date, default: Date.now },
    status: { type: String, enum: ['abierta', 'resuelta'], required: true },
    runId: { type: mongoose.Schema.Types.ObjectId, ref: 'PermanentAuditRun', default: null },
    trigger: { type: String, enum: ['manual', 'post_operacion', 'programada'], default: 'manual' },
    observedLabel: { type: String, default: '' },
    difference: { type: Number, default: null },
    note: { type: String, default: '' }
}, { _id: false });

const permanentAuditIncidentSchema = new mongoose.Schema({
    ruleKey: {
        type: String,
        enum: ['cobro_duplicado_caja', 'unidad_vendida_ofrecida', 'saldo_por_cobrar_desactualizado'],
        required: true,
        index: true
    },
    ruleLabel: { type: String, required: true },
    severity: { type: String, enum: ['critical', 'warning'], default: 'critical' },
    entityType: {
        type: String,
        enum: ['collection', 'buyer_payment_proof', 'car', 'sale', 'installment'],
        required: true
    },
    entityId: { type: String, required: true },
    entityKey: { type: String, required: true },
    operationLabel: { type: String, required: true },
    operationHref: { type: String, default: '/admin/auditoria' },
    status: {
        type: String,
        enum: ['abierta', 'resuelta'],
        default: 'abierta',
        index: true
    },
    currency: { type: String, enum: ['ARS', 'USD', null], default: null },
    expectedValue: { type: mongoose.Schema.Types.Mixed, default: null },
    observedValue: { type: mongoose.Schema.Types.Mixed, default: null },
    difference: { type: Number, default: null },
    expectedLabel: { type: String, required: true },
    observedLabel: { type: String, required: true },
    differenceLabel: { type: String, required: true },
    verificationMethod: { type: String, required: true },
    evidence: { type: mongoose.Schema.Types.Mixed, default: {} },
    firstDetectedAt: { type: Date, default: Date.now },
    lastCheckedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null },
    occurrenceCount: { type: Number, default: 1, min: 1 },
    lastRunId: { type: mongoose.Schema.Types.ObjectId, ref: 'PermanentAuditRun', default: null },
    history: { type: [incidentHistorySchema], default: [] }
}, {
    timestamps: true
});

permanentAuditIncidentSchema.index({ ruleKey: 1, entityKey: 1 }, { unique: true });
permanentAuditIncidentSchema.index({ status: 1, lastCheckedAt: -1 });

const PermanentAuditIncident = mongoose.models.PermanentAuditIncident
    || mongoose.model('PermanentAuditIncident', permanentAuditIncidentSchema);

export default PermanentAuditIncident;
