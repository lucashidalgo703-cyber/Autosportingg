// src/models/PostSaleWarrantyCase.js
// Posventa y garantías (Intelligence 2.0 - Entrega 6):
// Relaciona reclamos, vencimientos legales/contractuales, reparaciones y responsabilidad con la venta,
// manteniendo la decisión de cobertura en una persona e imputando el gasto propio a Rentabilidad una sola vez.

import mongoose from 'mongoose';

const repairEntrySchema = new mongoose.Schema({
    workshopOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkshopOrder', default: null },
    providerName: { type: String, trim: true, default: '' },
    description: { type: String, required: true, trim: true },
    admittedAt: { type: Date, required: true },
    deliveredAt: { type: Date, default: null },
    daysInRepair: { type: Number, min: 0, default: 0 },
    repairCost: { type: Number, min: 0, default: 0 },
    freightCost: { type: Number, min: 0, default: 0 },
    currency: { type: String, enum: ['ARS', 'USD'], default: 'ARS' }
}, { _id: true });

const auditEntrySchema = new mongoose.Schema({
    at: { type: Date, default: Date.now },
    user: { type: String, default: 'Sistema' },
    action: { type: String, required: true },
    details: { type: String, default: '' }
}, { _id: false });

const postSaleWarrantyCaseSchema = new mongoose.Schema({
    saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true, index: true },
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Car', default: null, index: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null, index: true },
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null, index: true },
    workshopOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkshopOrder', default: null },

    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    defectCategory: {
        type: String,
        enum: ['mecanico', 'electrico', 'documentacion', 'estetica', 'traslado_garantia', 'otro'],
        default: 'mecanico'
    },
    reportedAt: { type: Date, default: Date.now },
    vehicleCondition: { type: String, enum: ['Usado', '0km'], default: 'Usado' },
    deliveryDate: { type: Date, default: null },
    contractualWarrantyMonths: { type: Number, min: 0, max: 60, default: 0 },

    repairs: { type: [repairEntrySchema], default: [] },

    // Decisión humana obligatoria — el sistema nunca aprueba ni rechaza cobertura automáticamente
    coverageDecision: {
        type: String,
        enum: ['pendiente_decision', 'cubierta_total', 'cubierta_parcial', 'cortesia_comercial', 'rechazada'],
        default: 'pendiente_decision',
        index: true
    },
    coverageDecidedBy: { type: String, default: '' },
    coverageDecidedById: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser', default: null },
    coverageDecidedAt: { type: Date, default: null },
    coverageDecisionReason: { type: String, trim: true, maxlength: 1000, default: '' },

    // Responsabilidad económica
    responsibility: {
        type: String,
        enum: ['pendiente_definicion', 'agencia', 'compartida_socio', 'proveedor', 'cliente'],
        default: 'pendiente_definicion'
    },
    agencyCostSharePct: { type: Number, min: 0, max: 100, default: 0 },
    responsibilityNotes: { type: String, trim: true, maxlength: 1000, default: '' },

    // Impacto financiero devengado en Rentabilidad (una sola vez, aun si se paga después)
    financialImpact: {
        currency: { type: String, enum: ['ARS', 'USD'], default: 'ARS' },
        totalApprovedCost: { type: Number, min: 0, default: 0 },
        ownCostAmount: { type: Number, min: 0, default: 0 },
        partnerCostAmount: { type: Number, min: 0, default: 0 },
        thirdPartyCostAmount: { type: Number, min: 0, default: 0 },
        paymentStatus: {
            type: String,
            enum: ['no_aplica', 'pendiente_pago', 'parcialmente_pagado', 'pagado'],
            default: 'no_aplica'
        },
        paidAmount: { type: Number, min: 0, default: 0 },
        paidAt: { type: Date, default: null },
        linkedTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
        linkedSaleExpenseId: { type: String, default: null },
        linkedCarExpenseConcept: { type: String, default: null },
        accruedInProfitability: { type: Boolean, default: false }
    },

    status: {
        type: String,
        enum: ['abierto', 'en_reparacion', 'resuelto', 'cerrado'],
        default: 'abierto',
        index: true
    },

    auditLog: { type: [auditEntrySchema], default: [] },
    createdBy: { type: String, default: 'Admin' },
    createdById: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser', default: null }
}, {
    timestamps: true
});

postSaleWarrantyCaseSchema.index({ saleId: 1, createdAt: -1 });
postSaleWarrantyCaseSchema.index({ coverageDecision: 1, status: 1 });

const PostSaleWarrantyCase = mongoose.models.PostSaleWarrantyCase
    || mongoose.model('PostSaleWarrantyCase', postSaleWarrantyCaseSchema);

export default PostSaleWarrantyCase;
