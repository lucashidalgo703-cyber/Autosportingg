import mongoose from 'mongoose';

const schema = new mongoose.Schema({
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'AdminUser', required: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    kind: { type: String, required: true, enum: ['purchase_lot', 'calendar'], immutable: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true, immutable: true },
    createdBy: { type: String, required: true, immutable: true }
}, { timestamps: true });
schema.index({ ownerId: 1, createdAt: -1, _id: -1 });

export default mongoose.models.AtlasPlanningScenario || mongoose.model('AtlasPlanningScenario', schema);
