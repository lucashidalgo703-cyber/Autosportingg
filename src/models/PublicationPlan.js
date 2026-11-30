import mongoose from 'mongoose';

const schema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.ObjectId, ref: 'Car' },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser', required: true },
    cadence: { type: Number, required: true, min: 1, max: 8 },
    priceDays: { type: Number, min: 1, max: 90 },
    segment: { type: String, enum: ['standard', 'suv', 'premium', 'priority'], required: true },
    channels: [{ type: String, enum: ['crm', 'web', 'mercadolibre', 'facebook', 'other'] }],
    readyAt: Date,
    assignedAt: { type: Date, required: true },
    correctionAssignee: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser' }
}, { timestamps: true });

export default mongoose.models.PublicationPlan || mongoose.model('PublicationPlan', schema);
