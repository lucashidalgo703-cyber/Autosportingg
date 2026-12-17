import mongoose from 'mongoose';


const VALID_PAYMENT_METHODS = [
    'efectivo', 'transferencia', 'tarjeta', 'cheque', 'otro', 'dolares', 'deposito', 'mixto',
    'transferencia BANCO GALICIA', 'transferencia BANCO SANTANDER', 'transferencia BANCO NACION',
    'Transferencia bancaria', 'Efectivo', 'Cheque', 'Depósito', 'Dólares', 'Otro', 'Mixto / Dividido', 'Transferencia'
];

function normalizeTransactionPaymentMethod(val) {
    if (!val) return 'otro';
    const s = String(val).trim();
    const lower = s.toLowerCase();
    if (lower.includes('transf')) {
        if (lower.includes('galicia')) return 'transferencia BANCO GALICIA';
        if (lower.includes('santander')) return 'transferencia BANCO SANTANDER';
        if (lower.includes('nacion') || lower.includes('nación')) return 'transferencia BANCO NACION';
        return 'transferencia';
    }
    if (lower.includes('efect')) return 'efectivo';
    if (lower.includes('tarj')) return 'tarjeta';
    if (lower.includes('cheq')) return 'cheque';
    if (lower.includes('dolar') || lower.includes('dólar')) return 'dolares';
    if (lower.includes('deposit') || lower.includes('depósito')) return 'deposito';
    if (lower.includes('mixt')) return 'mixto';
    if (VALID_PAYMENT_METHODS.includes(s)) return s;
    if (VALID_PAYMENT_METHODS.includes(lower)) return lower;
    return 'otro';
}

const transactionSchema = new mongoose.Schema({
    type: { type: String, enum: ['Ingreso', 'Egreso'], required: true },
    amount: { type: Number, required: true },
    currency: { type: String, enum: ['USD', 'ARS'], required: true },
    description: { type: String, required: true },
    category: { type: String, required: true },
    date: { type: Date, default: Date.now },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: function () {
        return !(this.module === 'crm_v2' && /^(crm|gpt)-expense:/.test(this.idempotencyKey || '') && this.accountAssignmentStatus === 'pending');
    }, validate: {
        validator(value) { return this.accountAssignmentStatus !== 'pending' || !value; },
        message: 'Una cuenta pendiente de asignar no puede tener accountId.'
    } },
    accountAssignmentStatus: { type: String, enum: ['assigned', 'pending'], default: 'assigned' },
    // Absence on older managed expenses means their active account debit was
    // already applied. New expenses always persist the actual account effect.
    accountDebitApplied: { type: Boolean, default: undefined },
    carId: { type: mongoose.Schema.Types.ObjectId, ref: 'Car' }, // Optional linked car
    notes: { type: String },
    
    // --- Campos CRM V2 (Opcionales para no romper legacy) ---
    module: { type: String, enum: ['legacy', 'crm_v2'], default: 'legacy' },
    source: { type: String, enum: ['manual', 'venta', 'reserva', 'cuota', 'otro'], default: 'manual' },
    concept: { type: String },
    bankDescription: { type: String },
    userDetail: { type: String },
    receiptImage: {
        url: { type: String },
        fileName: { type: String },
        mimeType: { type: String },
        uploadedAt: { type: Date }
    },
    receiptStatus: { type: String, enum: ['no_aplica', 'pendiente', 'cargado'], default: 'no_aplica', index: true },
    paymentMethod: {
        type: String,
        set: normalizeTransactionPaymentMethod,
        enum: VALID_PAYMENT_METHODS
    },
    status: { type: String, enum: ['activo', 'anulado', 'pendiente'], default: 'activo' },
    saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale' },
    reservationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Reservation' },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Car' },
    installmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Installment' },
    paymentDestination: { type: String, enum: ['purchase', 'deposit', 'installment', 'gestoria'] },
    gestoriaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Gestoria' },
    gestoriaPaidAmountApplied: { type: Number, default: 0 },
    buyerPaymentProofId: { type: mongoose.Schema.Types.ObjectId, ref: 'BuyerPaymentProof' },
    installmentPaidAmountApplied: { type: Number, default: 0 },
    receiptReference: { type: String },
    paymentSplits: [{
        accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
        accountName: { type: String },
        accountType: { type: String },
        paymentMethod: { type: String },
        amount: { type: Number },
        currency: { type: String }
    }],
    payeeCompany: { type: String, enum: ['LHIVER', 'AUTOTERRA', 'AKAR', 'ALWAYS SAS'] },
    payeeVehicle: { type: String },
    beneficiary: { type: String },
    dueDate: { type: Date },
    createdBy: { type: String },
    updatedBy: { type: String },
    targetUser: { type: String },
    transactionAuditLog: [{
        action: String,
        field: String,
        oldValue: mongoose.Schema.Types.Mixed,
        newValue: mongoose.Schema.Types.Mixed,
        date: { type: Date, default: Date.now },
        user: String,
        details: String,
        source: String
    }],
    // --- Campos AFIP/IVA ---
    fiscalCategory: { type: String, enum: ['A', 'B', 'C', 'Exenta', 'Sin clasificar'], default: 'Sin clasificar' },
    ivaRate: { type: Number, default: 0 },
    invoiceNumber: { type: String },
    taxNotes: { type: String },
    // --- Conversión ---
    exchangeRate: { type: Number },
    conversionDate: { type: Date },
    // --- Tesorería Estratégica ---
    treasuryBoxKey: { type: String, default: null },
    isTreasuryDistributed: { type: Boolean, default: false },
    isTreasuryDistributionReversed: { type: Boolean, default: false },
    isTreasuryExpenseSynced: { type: Boolean, default: false },
    distributedAt: { type: Date },
    distributedBy: { type: String },
    thirdPartyAmount: { type: Number, default: 0 },
    thirdPartyCapitalReturn: { type: Number, default: 0 },
    thirdPartyProfitShare: { type: Number, default: 0 },
    thirdPartyOwner: { type: String, default: null },
    thirdPartySettled: { type: Boolean, default: false },
    treasuryBreakdown: {
        totalCollected: { type: Number, default: 0 },
        ownGrossAmount: { type: Number, default: 0 },
        thirdPartyAmount: { type: Number, default: 0 },
        thirdPartyCapitalReturn: { type: Number, default: 0 },
        thirdPartyProfitShare: { type: Number, default: 0 },
        operationPendingCostsReserved: { type: Number, default: 0 },
        capitalRecoveredToStock: { type: Number, default: 0 },
        marginCollected: { type: Number, default: 0 },
        essentialShortfallsCovered: { type: Number, default: 0 },
        reserveCovered: { type: Number, default: 0 },
        extraReinvestmentToStock: { type: Number, default: 0 },
        remainderDistributed: { type: Number, default: 0 },
        unassignedRemainder: { type: Number, default: 0 },
        reinvestmentExtraPctApplied: { type: Number, default: null },
        unassignedReason: { type: String, default: null },
        obligationsSeparated: { type: Number, default: 0 },
        taxObligationsSeparated: { type: Number, default: 0 },
        distributableMargin: { type: Number, default: 0 },
        marginDistributed: { type: Number, default: 0 },
        pendingDistributionAmount: { type: Number, default: 0 },
        pendingReason: { type: String, default: null },
        schemeKey: { type: String, default: null },
        schemeName: { type: String, default: null },
        schemePercentages: { type: mongoose.Schema.Types.Mixed, default: null },
        destinationBreakdown: [{
            destinationKey: String,
            destinationLabel: String,
            boxKey: String,
            boxName: String,
            percentage: Number,
            amount: Number
        }],
        appliedAllocations: [{
            boxKey: String,
            boxName: String,
            amount: Number,
            step: String,
            historyType: String,
            reason: String
        }]
    },
    treasuryControl: {
        isBeforeCutoff: { type: Boolean, default: false },
        inboxStatus: { type: String, enum: ['pendiente', 'distribuido', 'excluido_corte', 'ignorado', 'revertido'], default: 'pendiente' }
    },
    idempotencyKey: { type: String, index: true, sparse: true },
    transferCounterpartId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' },
    transferFingerprint: String,
    fixedExpenseLink: { type: mongoose.Schema.Types.ObjectId, default: undefined },
    linkedExpenseTreasuryEffect: {
        boxKey: { type: String, default: null },
        currency: { type: String, enum: ['ARS', 'USD'] },
        debitApplied: { type: Number, min: 0 },
        pendingApplied: { type: Number, min: 0 },
        recorded: { type: Boolean, default: false }
    },
    // --------------------------------------------------------

    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

transactionSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    if (typeof next === 'function') next();
});

const Transaction = mongoose.model('Transaction', transactionSchema);
export default Transaction;
