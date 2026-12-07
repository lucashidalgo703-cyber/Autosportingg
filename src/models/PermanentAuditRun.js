// src/models/PermanentAuditRun.js
// Registro de ejecuciones de Auditoría empresarial permanente (manual, post-operación o programada).
// Permite abrir el espacio de control sin releer el historial completo del CRM.

import mongoose from 'mongoose';

const ruleSummarySchema = new mongoose.Schema({
    ruleKey: {
        type: String,
        enum: ['cobro_duplicado_caja', 'unidad_vendida_ofrecida', 'saldo_por_cobrar_desactualizado'],
        required: true
    },
    ruleLabel: { type: String, required: true },
    status: {
        type: String,
        enum: ['sin_incidencias', 'con_incidencias', 'sin_evaluar', 'ejecucion_incompleta'],
        required: true
    },
    checkedCount: { type: Number, default: 0 },
    openIncidentsCount: { type: Number, default: 0 },
    newlyDetectedCount: { type: Number, default: 0 },
    resolvedCount: { type: Number, default: 0 },
    unevaluatedCount: { type: Number, default: 0 },
    unevaluatedCases: [{
        _id: false,
        entityKey: String,
        operationLabel: String,
        reason: String
    }],
    errorMessage: { type: String, default: null }
}, { _id: false });

const permanentAuditRunSchema = new mongoose.Schema({
    trigger: {
        type: String,
        enum: ['manual', 'post_operacion', 'programada'],
        required: true,
        index: true
    },
    scope: {
        type: String,
        enum: ['completa', 'incremental'],
        default: 'completa'
    },
    scopeTarget: {
        entityType: { type: String, default: null },
        entityId: { type: String, default: null }
    },
    status: {
        type: String,
        enum: ['sin_incidencias', 'con_incidencias', 'sin_evaluar', 'ejecucion_incompleta'],
        required: true
    },
    triggeredBy: { type: String, default: 'Propietario' },
    startedAt: { type: Date, required: true },
    finishedAt: { type: Date, required: true },
    durationMs: { type: Number, default: 0 },
    ruleSummaries: { type: [ruleSummarySchema], default: [] },
    totals: {
        checkedCount: { type: Number, default: 0 },
        openIncidentsCount: { type: Number, default: 0 },
        resolvedInRunCount: { type: Number, default: 0 },
        unevaluatedCount: { type: Number, default: 0 }
    }
}, {
    timestamps: true
});

permanentAuditRunSchema.index({ createdAt: -1 });
permanentAuditRunSchema.index({ scope: 1, createdAt: -1 });

const PermanentAuditRun = mongoose.models.PermanentAuditRun
    || mongoose.model('PermanentAuditRun', permanentAuditRunSchema);

export default PermanentAuditRun;
