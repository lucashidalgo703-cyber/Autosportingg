import mongoose from 'mongoose';

const version = new mongoose.Schema({
    number: { type: Number, required: true },
    state: { type: String, enum: ['draft', 'pending', 'approved', 'current', 'archived'], required: true },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    changedBy: String, changedAt: Date, changeNote: String,
    validatedBy: String, validatedAt: Date, validationNote: String,
    approvedBy: String, approvedAt: Date,
    publishedBy: String, publishedAt: Date,
    archivedBy: String, archivedAt: Date, archiveNote: String,
    assignedAt: Date, assignedEmployees: [String],
    assignments: [{ _id: false, employeeId: String, assignedAt: Date, assignedBy: String }],
    history: [{ _id: false, action: String, by: String, date: Date, note: String }]
}, { _id: false });
const procedure = new mongoose.Schema({
    _id: String,
    group: { type: String, enum: ['sales', 'registry', 'admin', 'content'], required: true },
    revision: { type: Number, default: 0 },
    creationDigest: { type: String, select: false },
    versions: [version]
}, { timestamps: true });
const reading = new mongoose.Schema({
    _id: String, procedureId: String, version: Number, employeeId: String,
    readAt: Date, understoodAt: Date, evaluatedAt: Date, attempts: { type: Number, default: 0 },
    difficulties: [{ text: String, recordedAt: Date }]
}, { timestamps: true });
reading.index({ employeeId: 1 });
export const InternalProcedure = mongoose.models.InternalProcedure || mongoose.model('InternalProcedure', procedure);
export const ProcedureReading = mongoose.models.ProcedureReading || mongoose.model('ProcedureReading', reading);
