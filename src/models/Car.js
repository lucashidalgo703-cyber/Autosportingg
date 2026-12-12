import mongoose from 'mongoose';

const carSchema = new mongoose.Schema({
    brand: { type: String, required: true },
    name: { type: String, required: true },
    year: { type: Number, required: true },
    km: { type: Number, required: true },
    fuel: { type: String, required: true },
    condition: { type: String, required: true },
    description: { type: String }, // Free text description
    price: { type: Number, required: true },
    currency: { type: String, required: true }, // '$' or 'U$S'
    
    // New Sote CRM fields
    vehicleType: { type: String, default: 'Auto' },
    plateOrVin: { type: String },
    color: { type: String },
    purchasePrice: { type: Number },
    purchaseCurrency: { type: String },
    location: { type: String, default: 'Salón Principal' },
    owners: { type: Number, default: 1 },
    agencyOwned: { type: Boolean, default: false },
    investor: {
        name: { type: String },
        percentage: { type: Number, default: 0, min: 0, max: 100 }
    },
    jointOwnership: {
        hasPartner: Boolean, partnerPercentage: { type: Number, min: 0, max: 100 },
        agencyPercentage: { type: Number, min: 0, max: 100 }, agencyCost: Number,
        partnerContribution: Number, currency: String, partnerName: String
    },
    ownerName: { type: String },
    linkedClient: { type: String },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    ownerPhone: { type: String },
    ownerEmail: { type: String },
    consignedBy: { type: String },
    consignmentStatus: { 
        type: String, 
        enum: ['pendiente_contacto', 'contactado', 'agendado', 'ingreso', 'tasacion', 'documentacion', 'publicado', 'reservado', 'vendido', 'cerrado', 'cancelado'],
        default: 'pendiente_contacto'
    },
    consignmentExpectedPrice: { type: Number },
    consignmentValuation: { type: Number },
    consignmentCommission: { type: Number },
    consignmentNextContact: { type: Date },
    consignmentSeller: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser' },
    consignmentGoal: { type: Number },
    engineNumber: { type: String },
    chassisNumber: { type: String },
    hasManuals: { type: String, default: 'No' },
    hasDuplicateKeys: { type: String, default: 'No' },
    hasOfficialServices: { type: String, default: 'No' },
    hasCricket: { type: String, default: 'No' },
    hasWheelWrench: { type: String, default: 'No' },
    hasAsDecal: { type: String, enum: ['Sí', 'No'], default: 'No' },
    checklistPhotos: {
        manuals: { type: String, default: '' },
        duplicateKeys: { type: String, default: '' },
        cricket: { type: String, default: '' },
        wheelWrench: { type: String, default: '' },
        officialServices: { type: String, default: '' },
        asDecal: { type: String, default: '' }
    },
    publishedOnML: { type: String, default: 'No' },
    publishedBy: { type: String },
    mlLink: { type: String },
    notes: { type: String },

    // Recibido en parte de pago: venta de origen y valor de toma acordado (opcional; ausente = compra normal)
    tradeInOrigin: {
        saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale' },
        tradeInId: { type: mongoose.Schema.Types.ObjectId },
        value: { type: Number, min: 0 },
        currency: { type: String, enum: ['ARS', 'USD'] },
        linkedAt: { type: Date },
        linkedBy: { type: String },
        source: { type: String, enum: ['sale_flow', 'manual_link'] }
    },

    // Estado del pago de compra de unidades propias
    purchasePaymentState: {
        modality: { 
            type: String, 
            enum: ['pagar_ahora', 'pendiente', 'pago_parcial', 'ya_pagado_historico', 'vinculado_egreso'],
            default: 'ya_pagado_historico'
        },
        status: {
            type: String,
            enum: ['pagado', 'pendiente', 'parcial', 'conciliacion_pendiente', 'no_aplica'],
            default: 'no_aplica'
        },
        totalCost: { type: Number, default: 0 },
        amountPaid: { type: Number, default: 0 },
        pendingDebt: { type: Number, default: 0 },
        agencyCost: { type: Number, default: 0 },
        partnerContribution: { type: Number, default: 0 },
        isSharedInvestment: { type: Boolean, default: false },
        partnerCompany: { type: String },
        partnerPercentage: { type: Number, default: 50 },
        payeeCompany: { type: String },
        currency: { type: String, default: 'USD' },
        accountId: { type: String },
        accountName: { type: String },
        deductFromStrategicBox: { type: Boolean, default: false },
        strategicBoxKey: { type: String, default: 'stock' },
        paymentDate: { type: Date },
        expectedDate: { type: Date },
        expectedFundsNote: { type: String },
        expectedFundsSaleId: { type: String },
        commitNotes: { type: String },
        commitAuditLog: [{
            date: { type: Date, default: Date.now },
            user: { type: String },
            reason: { type: String },
            changes: { type: mongoose.Schema.Types.Mixed }
        }],
        payments: [{
            date: { type: Date, default: Date.now },
            amount: { type: Number, required: true },
            currency: { type: String, default: 'USD' },
            accountId: { type: String },
            accountName: { type: String },
            paymentMethod: { type: String },
            reference: { type: String },
            receiptUrl: { type: String },
            payeeCompany: { type: String },
            isSharedInvestment: { type: Boolean, default: false },
            partnerCompany: { type: String },
            partnerPercentage: { type: Number, default: 50 },
            notes: { type: String },
            deductedFromBox: { type: Boolean, default: false },
            boxKey: { type: String, default: 'stock' },
            strategicBoxKey: { type: String, default: 'stock' },
            transactionId: { type: String },
            linkedExistingTx: { type: Boolean, default: false },
            user: { type: String }
        }]
    },

    documentation: {
        tituloAutomotor: { type: String, enum: ['recibido', 'pendiente', 'no aplica'], default: 'pendiente' },
        cedulaVerde: { type: String, enum: ['recibido', 'pendiente', 'no aplica'], default: 'pendiente' },
        verificacionPolicial: { type: String, enum: ['recibido', 'pendiente', 'no aplica'], default: 'pendiente' },
        informeDominio: { type: String, enum: ['recibido', 'pendiente', 'no aplica'], default: 'pendiente' },
        formulario08: { type: String, enum: ['recibido', 'pendiente', 'no aplica'], default: 'pendiente' },
        libreDeudaPatentes: { type: String, enum: ['recibido', 'pendiente', 'no aplica'], default: 'pendiente' }
    },

    documentationFiles: {
        tituloAutomotor: { type: String },
        cedulaVerde: { type: String },
        verificacionPolicial: { type: String },
        informeDominio: { type: String },
        formulario08: { type: String },
        libreDeudaPatentes: { type: String }
    },

    featured: { type: Boolean, default: false },
    sold: { type: Boolean, default: false },
    soldAt: { type: Date },
    status: { type: String, enum: ['Disponible', 'Vendido', 'Reservado', 'Pausado'], default: 'Disponible' },
    
    // Phase 2.4: Visibility and Expenses
    visibleEnWeb: { type: Boolean, default: true },
    expenses: [{
        concept: { type: String, required: true },
        amount: { type: Number, required: true },
        currency: { type: String, enum: ['ARS', 'USD'], required: true },
        paidBy: { type: String, enum: ['agency', 'investor', 'shared'] },
        agencyPercentage: { type: Number, min: 0, max: 100 },
        date: { type: Date, default: Date.now },
        note: { type: String }
    }],
    auditLog: {
        type: [{
            action: { type: String, required: true }, // PRECIO, COSTO_COMPRA, ESTADO, VISIBILIDAD, GASTO, OBSERVACION, EDICION
            field: { type: String },
            oldValue: mongoose.Schema.Types.Mixed,
            newValue: mongoose.Schema.Types.Mixed,
            changeType: { type: String, enum: ['correccion_precio', 'gasto_adicional', null], default: null },
            justification: { type: String },
            details: { type: String },
            date: { type: Date, default: Date.now },
            user: { type: String, default: 'Admin' },
            source: { type: String, default: 'CRM_V2' }
        }],
        default: []
    },

    order: { type: Number, default: 0 }, // For manual sorting
    imagePosition: { type: String, default: '50% 75%' }, // CSS object-position
    imagePositions: [{ type: String }], // CSS object-position individual para cada imagen
    images: [{ type: String }], // Array of Cloudinary URLs
    coverImage: { type: String }, // specific cover image URL
    marketComparable: { source:String, title:String, url:String, price:Number, currency:String, checkedAt:Date },
    infoAutoRevision: { type: Number, default: 0 },
    infoAutoHistory: { type: [{
        key: String, edition: String, date: String, source: String, reference: String,
        codia: String, version: String, year: Number, amount: Number, currency: String,
        reviewer: String, reviewerId: String, recordedAt: Date,
        release: { type: new mongoose.Schema({manifestSha256:String, sourceReviewer:String, sourceReviewerId:String}, {_id:false}), default:undefined }
    }], default: undefined, select: false },
    infoAuto: {
        codia: { type: String, default: '', trim: true },
        brandName: { type: String, default: '', trim: true },
        modelName: { type: String, default: '', trim: true },
        versionName: { type: String, default: '', trim: true },
        year: { type: Number },
        valor: { type: Number, default: 0 },
        currency: { type: String, default: 'ARS' },
        edicion: { type: String, default: '' },
        quoteDate: String,
        lastSyncAt: { type: Date },
        autoSync: { type: Boolean, default: true },
        notes: { type: String, default: '' }
    },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

// Indexes for search and sort optimization
carSchema.index({ brand: 1 });
carSchema.index({ status: 1 });
carSchema.index({ order: 1, createdAt: -1 });

// Middleware to update 'updatedAt' on save
carSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    if (typeof next === 'function') next();
});

const Car = mongoose.models.Car || mongoose.model('Car', carSchema);

export default Car;
