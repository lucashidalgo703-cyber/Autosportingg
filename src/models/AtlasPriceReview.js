import mongoose from 'mongoose';

const schema = new mongoose.Schema({
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Car', required: true },
    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser', required: true },
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['ARS', 'USD'], required: true },
    decision: { type: String, enum: ['maintain', 'refresh', 'review', 'reduce', 'increase', 'listing', 'recontact'], required: true },
    reason: { type: String, required: true },
    authorizedAt: Date,
    comparables: [{
        url: String, price: Number, observedAt: Date, equivalence: String,
        currency: { type: String, enum: ['ARS', 'USD'] }
    }]
}, { timestamps: { createdAt: true, updatedAt: false } });

schema.index({ vehicleId: 1, createdAt: -1 });

export default mongoose.models.AtlasPriceReview || mongoose.model('AtlasPriceReview', schema);
