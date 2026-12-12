import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { BSON } from 'mongodb';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';

const folder = process.argv[2];
assert.ok(folder,'Indicá la carpeta privada del lote aprobado.');
const manifest = await readFile(join(folder,'lote.json'),'utf8');
const batch = JSON.parse(manifest);
const compressed = await readFile(join(folder,'respaldo-previo.ejson.gz'));
assert.equal(createHash('sha256').update(compressed).digest('hex'),batch.backupSha256);
const original = BSON.EJSON.parse(gunzipSync(compressed).toString());
const env = await bootIsolatedReplica({initializeModels:['Car','AdminUser','LoginSession']});
try {
    assert.equal(env.mongoose.connection.host,'127.0.0.1');
    const db = env.mongoose.connection.db;
    await db.collection('cars').insertMany(original.cars);
    const {createLoginSession} = await import('../../src/services/authSessionService.js');
    async function signIn(role) {
        const user = await env.models.AdminUser.create({name:role,email:role+'@example.test',passwordHash:'test-only',role});
        return (await createLoginSession(user)).token;
    }
    const owner = await signIn('owner');
    const seller = await signIn('ventas');
    const call = (action,token=owner,file=manifest) =>
        env.call('POST','/api/admin/infoauto/lote-diciembre',{action,manifest:file},token);
    assert.equal((await call('apply',null)).status,401);
    assert.equal((await call('apply',seller)).status,403);
    assert.equal((await call('apply',owner,manifest+' ')).status,400);
    const check = await call('check');
    assert.equal(check.status,200);
    assert.equal(check.json.pending,23);
    assert.equal(await db.collection('infoautorespaldos').countDocuments(),0);
    const clio = original.cars.find(c=>String(c._id)===batch.pendingId);
    await db.collection('cars').updateOne({_id:clio._id},{$set:{status:'Reservado'}});
    assert.equal((await call('apply')).status,409);
    await db.collection('cars').updateOne({_id:clio._id},{$set:{status:clio.status}});
    const applied = await call('apply');
    assert.equal(applied.status,200,JSON.stringify(applied.json));
    assert.equal(applied.json.saved,23);
    const replay = await call('apply');
    assert.equal(replay.status,200);
    assert.equal(replay.json.alreadyRegistered,23);
    assert.equal(replay.json.saved,0);
    assert.equal(await db.collection('infoautorespaldos').countDocuments(),1);
    const backup = await db.collection('infoautorespaldos').findOne({});
    assert.deepEqual(BSON.EJSON.parse(gunzipSync(backup.carsGzip.buffer).toString()), original.cars);
    const excluded = new Set(['updatedAt','infoAuto','infoAutoHistory','infoAutoRevision']);
    const financialAndOtherFields = car => Object.fromEntries(Object.entries(car).filter(([key])=>!excluded.has(key)));
    for (const car of original.cars) {
        const current = await db.collection('cars').findOne({_id:car._id});
        if (String(car._id)===batch.pendingId) { assert.deepEqual(current,car); continue; }
        const q = batch.quotes.find(q=>q.carId===String(car._id));
        assert.deepEqual(financialAndOtherFields(current),financialAndOtherFields(car));
        assert.equal(current.infoAuto.valor,q.amount);
        assert.equal(current.infoAuto.quoteDate,q.date);
        const rows = current.infoAutoHistory.filter(h=>h.edition===batch.edition);
        assert.equal(rows.length,1);
        assert.equal(rows[0].reviewer,'owner');
        assert.equal(rows[0].source,q.source);
        assert.equal(rows[0].release.sourceReviewer,q.reviewer);
    }
    console.log('OK: sesión, manifiesto, disponibilidad, respaldo, 23 altas, repetición sin duplicados, integridad y Clio.');
} finally {
    await env.stop();
}
