import mongoose from 'mongoose';

// Kept outside Account, Transaction and CashCount so provisional figures never affect balances.
const schema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    amount: { type: Number, required: true, min: 0 },
    cashCountId: { type: mongoose.Schema.Types.ObjectId, ref: 'CashCount', default: null },
    revision: { type: Number, required: true }
}, { timestamps: true });

export default mongoose.models.PhysicalCashEstimate || mongoose.model('PhysicalCashEstimate', schema);
