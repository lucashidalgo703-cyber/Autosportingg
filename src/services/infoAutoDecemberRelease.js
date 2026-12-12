import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { BSON } from 'mongodb';
import mongoose from 'mongoose';
import Car from '../models/Car.js';
import { availableInfoAutoQuery, confirmQuote } from './infoAutoQuote.js';

const manifestHash = '2a5d509160aef686486f8f61418b8811548ba454b8eaf4e8deda1fe111ffa0e1';
const approvedStockHash = '65eefb3811f31f2497ef1b23ecbb4e7a4da12cf5a5f671382469d5c83da0e642';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const serialize = value => BSON.EJSON.stringify(value, { relaxed: false });
const quoteFields = new Set(['updatedAt', 'infoAuto', 'infoAutoHistory', 'infoAutoRevision']);
const stableFields = car => Object.fromEntries(Object.entries(car).filter(([k]) => !quoteFields.has(k)));

function requireMatch(condition, message) {
    if (!condition) throw Object.assign(new Error(message), { status: 409 });
}

function checkStock(cars, batch) {
    requireMatch(cars.map(c => String(c._id)).join() === [...batch.availableIds].sort().join(),
        'Cambió el inventario disponible. Revalidá el lote antes de continuar.');
    const byId = new Map(cars.map(car => [String(car._id), car]));
    const pendingCar = byId.get(batch.pendingId);
    requireMatch(!pendingCar.infoAutoHistory?.some(q => q.edition === batch.edition), 'Cambió la cotización del Clio.');
    let registered = 0;
    for (const row of batch.quotes) {
        const car = byId.get(row.carId);
        requireMatch(car && car.year === row.year && car.brand === row.brand && car.name === row.name &&
            (car.plateOrVin || '') === row.plate, 'La identidad de una ficha difiere del lote.');
        const history = (car.infoAutoHistory || []).filter(h => h.edition === row.edition);
        if (!history.length) continue;
        const entry = history[0];
        const matches = ['amount', 'currency', 'version', 'date', 'year', 'source', 'reference', 'codia']
            .every(key => (entry[key] ?? '') === (row[key] ?? ''));
        requireMatch(history.length === 1 && matches && entry.release?.manifestSha256 === manifestHash &&
            entry.release.sourceReviewerId === row.reviewerId && entry.release.sourceReviewer === row.reviewer &&
            entry.reviewerId && entry.reviewer, 'Ya existe un registro diferente para esta edición.');
        registered++;
    }
    requireMatch(!registered || registered === batch.quotes.length, 'El lote presenta un registro parcial.');
    return { byId, registered };
}

export async function importDecemberQuotes(manifest, action, operator) {
    if (operator?.role !== 'owner' || !operator.id)
        throw Object.assign(new Error('Ingresá con una cuenta de titular.'), {status:403});
    if (!['check','apply'].includes(action) || typeof manifest !== 'string' || digest(manifest) !== manifestHash)
        throw Object.assign(new Error('Seleccioná el archivo original del lote de diciembre aprobado.'), {status:400});
    const batch = JSON.parse(manifest);
    return mongoose.connection.transaction(async session => {
        const readStock = () => Car.collection.find(availableInfoAutoQuery(), {session}).sort({_id:1}).toArray();
        const before = await readStock();
        const { byId, registered } = checkStock(before, batch);
        const result = { edition:batch.edition, available:before.length, pending:batch.quotes.length-registered,
            alreadyRegistered:registered, saved:0 };
        if (registered) return result;
        const original = serialize(before);
        requireMatch(digest(original) === approvedStockHash, 'Las fichas cambiaron desde el respaldo aprobado.');
        if (action === 'check') return result;

        const backups = mongoose.connection.db.collection('infoautorespaldos');
        const bytes = gzipSync(original);
        await backups.insertOne({ _id:manifestHash, edition:batch.edition, at:new Date(), by:operator.id,
            stockSha256:approvedStockHash, carsGzip:new BSON.Binary(bytes) }, {session});
        const backup = await backups.findOne({_id:manifestHash}, {session});
        requireMatch(backup && digest(backup.carsGzip.buffer) === digest(bytes), 'El respaldo no se pudo verificar.');

        for (const row of batch.quotes) {
            const car = byId.get(row.carId);
            const quote = await confirmQuote({...row, reviewed:true, revision:car.infoAutoRevision || 0}, operator, {
                session, release:{manifestSha256:manifestHash, sourceReviewer:row.reviewer, sourceReviewerId:row.reviewerId}
            });
            requireMatch(quote.saved, 'No se pudo registrar la cotización de una unidad.');
        }
        const after = await readStock();
        requireMatch(checkStock(after, batch).registered === batch.quotes.length, 'Falló el control del historial.');
        for (const row of batch.quotes) {
            const car = after.find(c => String(c._id) === row.carId);
            requireMatch(car.infoAuto.valor === row.amount && car.infoAuto.edicion === row.edition &&
                car.infoAuto.quoteDate === row.date && car.infoAuto.currency === row.currency,
                'Falló el control de la referencia vigente.');
        }
        requireMatch(serialize(after.map(stableFields)) === serialize(before.map(stableFields)) &&
            serialize(after.find(c => String(c._id) === batch.pendingId)) === serialize(byId.get(batch.pendingId)),
            'Falló el control de integridad de las fichas.');
        return {...result, saved:batch.quotes.length, pending:0};
    }, {readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});
}
