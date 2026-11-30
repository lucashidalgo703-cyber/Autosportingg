import { isDeepStrictEqual } from 'node:util';
import { InternalProcedure } from '../models/InternalProcedure.js';
import { initialProcedureContent } from '../lib/academy/procedureDraftContent.js';
import { legacyInitialProcedureContent } from '../lib/academy/legacyProcedureDraftContent.js';
import { procedureCatalog, procedureKey } from '../lib/academy/internalProcedures.js';

const catalog = Object.entries(procedureCatalog).flatMap(([group, titles]) => titles.map((title, index) =>
    ({ id: procedureKey(group, index), group, index, title })));
const note = 'Corrección operativa de los textos originales: pagos, precios, reservas, entregas y flujos reales. Conservado como borrador para revisión.';

function status(doc, entry) {
    if (!doc) return 'Ficha todavía no creada';
    const version = doc.versions?.[0];
    if (doc.group !== entry.group || doc.versions?.length !== 1 || version?.state !== 'draft') return 'Estado o versiones que requieren revisión individual';
    if (isDeepStrictEqual(version.content, initialProcedureContent(entry.group, entry.index))) return 'corrected';
    const activity = ['validatedAt', 'validatedBy', 'validationNote', 'approvedAt', 'approvedBy', 'publishedAt', 'publishedBy',
        'archivedAt', 'archivedBy', 'assignedAt'].some(key => version[key]);
    if (!Number.isSafeInteger(doc.revision) || doc.revision < 0 || activity || version.history?.length ||
        version.assignedEmployees?.length || version.assignments?.length ||
        !isDeepStrictEqual(version.content, legacyInitialProcedureContent(entry.group, entry.index))) {
        return 'Contenido editado o historial que requiere revisión individual';
    }
    return 'eligible';
}

export function originalDraftRefreshSummary(docs) {
    const byId = new Map(docs.map(doc => [String(doc._id ?? doc.id), doc]));
    const summary = { eligible: 0, corrected: 0, skipped: [] };
    for (const entry of catalog) {
        const result = status(byId.get(entry.id), entry);
        if (result === 'eligible' || result === 'corrected') summary[result]++;
        else summary.skipped.push({ id: entry.id, title: entry.title, reason: result });
    }
    return summary;
}

export async function refreshOriginalProcedureDrafts(user, now = new Date()) {
    if (user?.role !== 'owner') throw Object.assign(new Error('Acción reservada al propietario.'), { status: 403 });
    const docs = await InternalProcedure.find({ _id: { $in: catalog.map(entry => entry.id) } }).lean();
    const byId = new Map(docs.map(doc => [String(doc._id), doc]));
    const result = { refreshed: 0, alreadyCorrected: 0, skipped: [] };
    for (const entry of catalog) {
        const doc = byId.get(entry.id), decision = status(doc, entry);
        if (decision === 'corrected') { result.alreadyCorrected++; continue; }
        if (decision !== 'eligible') {
            result.skipped.push({ id: entry.id, title: entry.title, reason: decision });
            continue;
        }
        // The revision and the entire version snapshot protect concurrent edits,
        // transitions and validation. A retry only observes the corrected draft.
        const saved = await InternalProcedure.updateOne({ _id: entry.id, revision: doc.revision, versions: doc.versions }, {
            $set: { 'versions.0.content': initialProcedureContent(entry.group, entry.index),
                'versions.0.changedAt': now, 'versions.0.changedBy': String(user.id || user.userId || user._id || ''),
                'versions.0.changeNote': note },
            $push: { 'versions.0.history': { action: 'refresh-draft', by: String(user.id || user.userId || user._id || ''), date: now, note } },
            $inc: { revision: 1 }
        }, { runValidators: true });
        if (saved.modifiedCount) result.refreshed++;
        else result.skipped.push({ id: entry.id, title: entry.title, reason: 'La ficha cambió durante la actualización; recargar y revisar' });
    }
    return result;
}
