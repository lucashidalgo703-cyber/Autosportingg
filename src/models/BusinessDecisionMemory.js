// src/models/BusinessDecisionMemory.js
// Memoria empresarial (Intelligence 2.0 - Entrega 3):
// Guarda la proyección original inmutable de una decisión comercial, su motivo explícito
// y la vinculación posterior con el resultado real cuando cierra la operación (rueda completa).

import mongoose from 'mongoose';

const pendingFigureSchema = new mongoose.Schema({
    figure: { type: String, required: true },
    label: { type: String, required: true },
    reason: { type: String, required: true }
}, { _id: false });

const businessDecisionMemorySchema = new mongoose.Schema({
    decisionCategory: {
        type: String,
        enum: ['permuta'],
        default: 'permuta',
        index: true
    },
    idempotencyKey: {
        type: String,
        trim: true,
        maxlength: 120,
        default: undefined
    },
    carId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Car',
        required: true,
        index: true
    },
    currency: {
        type: String,
        enum: ['ARS', 'USD'],
        required: true,
        index: true
    },
    decision: {
        type: String,
        enum: [
            'aceptar_oferta',
            'contraofertar_minima',
            'contraofertar_ideal',
            'contraofertar_personalizada',
            'rechazar_permuta'
        ],
        required: true
    },
    decisionLabel: {
        type: String,
        required: true
    },
    reason: {
        type: String,
        required: true,
        trim: true,
        minlength: 3,
        maxlength: 1000
    },
    chosenDifference: {
        type: Number,
        default: null
    },
    chosenTradeInValue: {
        type: Number,
        default: null
    },
    outgoingSnapshot: {
        brand: { type: String, default: '' },
        model: { type: String, default: '' },
        year: { type: Number, default: null },
        vehicleType: { type: String, default: 'Auto' },
        plate: { type: String, default: '' },
        daysInStock: { type: Number, default: null },
        totalHistoricalCost: { type: Number, default: null },
        ownHistoricalCapital: { type: Number, default: null },
        agencyPercent: { type: Number, default: null },
        partnerPercent: { type: Number, default: null }
    },
    incomingSnapshot: {
        vehicleLabel: { type: String, default: '' },
        vehicleType: { type: String, default: 'Auto' },
        offeredTradeInValue: { type: Number, default: null },
        resaleGross: { type: Number, default: null },
        resaleNet: { type: Number, default: null },
        resaleProvenance: { type: String, default: 'estimacion_manual' },
        prepExpensesPostClose: { type: Number, default: 0 },
        medianRotationDays: { type: Number, default: null }
    },
    // Proyección original inmutable capturada en el servidor al momento de decidir
    originalProjection: {
        outgoingAgreedPrice: { type: Number, default: null },
        offeredTradeInValue: { type: Number, default: null },
        offeredDifference: { type: Number, default: null },
        minDifference: { type: Number, default: null },
        idealDifference: { type: Number, default: null },
        projectedWheelTotalProfit: { type: Number, default: null },
        projectedWheelOwnProfit: { type: Number, default: null },
        projectedCashAtClose: { type: Number, default: null },
        projectedCashAfterPrep: { type: Number, default: null },
        alreadyCollectedDeposit: { type: Number, default: 0 },
        enforceablePurchaseDebt: { type: Number, default: 0 },
        objectives: {
            minWheelProfit: { type: Number, default: null },
            minCashAtClose: { type: Number, default: null },
            targetWheelProfit: { type: Number, default: null },
            targetCashAtClose: { type: Number, default: null }
        },
        assumptions: { type: [String], default: [] },
        pendingFigures: { type: [pendingFigureSchema], default: [] },
        capturedAt: { type: Date, default: Date.now }
    },
    // Resultado real vinculado al cierre de la operación (Tramo 1 y Tramo 2 de la rueda)
    outcome: {
        status: {
            type: String,
            enum: ['pendiente', 'parcial_tramo_1', 'cerrada_completa', 'cancelada_sin_cierre'],
            default: 'pendiente',
            index: true
        },
        saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
        tradeInCarId: { type: mongoose.Schema.Types.ObjectId, ref: 'Car', default: null },
        resaleSaleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
        leg1ClosedAt: { type: Date, default: null },
        closedAt: { type: Date, default: null },
        actualOutgoingSalePrice: { type: Number, default: null },
        actualTradeInAllowance: { type: Number, default: null },
        actualDifference: { type: Number, default: null },
        actualIncomingResalePrice: { type: Number, default: null },
        actualIncomingExpenses: { type: Number, default: null },
        actualLeg1TotalProfit: { type: Number, default: null },
        actualLeg1OwnProfit: { type: Number, default: null },
        actualWheelTotalProfit: { type: Number, default: null },
        actualWheelOwnProfit: { type: Number, default: null },
        actualCashCollected: { type: Number, default: null },
        actualReceivablePending: { type: Number, default: null },
        actualDaysToCloseLeg1: { type: Number, default: null },
        actualDaysToResellIncoming: { type: Number, default: null },
        actualTotalWheelDays: { type: Number, default: null },
        varianceOwnProfit: { type: Number, default: null },
        varianceTotalProfit: { type: Number, default: null },
        varianceDifference: { type: Number, default: null },
        outcomeNotes: { type: String, default: '' },
        linkedAt: { type: Date, default: null },
        linkedBy: { type: String, default: '' }
    },
    createdBy: { type: String, default: 'Propietario' },
    createdById: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser', default: null }
}, {
    timestamps: true
});

businessDecisionMemorySchema.index({ decisionCategory: 1, currency: 1, createdAt: -1 });
businessDecisionMemorySchema.index({ carId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });
businessDecisionMemorySchema.index({ 'outcome.saleId': 1 });
businessDecisionMemorySchema.index({ 'outcome.tradeInCarId': 1 });

const BusinessDecisionMemory = mongoose.models.BusinessDecisionMemory
    || mongoose.model('BusinessDecisionMemory', businessDecisionMemorySchema);

export default BusinessDecisionMemory;
