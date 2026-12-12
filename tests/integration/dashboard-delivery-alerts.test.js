import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';

test('alertas operativas, permisos, fechas, filtros y cierres independientes', {timeout:180000}, async () => {
    const env=await bootIsolatedReplica({ initializeModels: ['AdminUser', 'Car', 'Sale', 'Client', 'Reservation', 'Account', 'LoginSession'] });
    try {
        const { seedMobileCrm }=await import('../fixtures/mobileCrmFixtures.js');
        const { seedDeliveryAlerts }=await import('../fixtures/deliveryAlertFixtures.js');
        const { getDeliveryAlerts, photoAlertRow, deliveryAlertRow }=await import('../../src/services/dashboardDeliveryAlerts.js');
        const f=await seedMobileCrm(env.models);
        const fixed=new Date('2026-12-13T01:30:00Z'); // Todavía es 12 en Argentina.
        const {both,docsOnly,carOnly}=await seedDeliveryAlerts(env.models,f,fixed);
        const route='/api/admin/dashboard/alertas-entregas';
        const admin=f.sessions[0].token;
        const fetchAll=async(q='')=>{const r=await env.call('GET',route+q,undefined,admin);assert.equal(r.status,200,JSON.stringify(r.json));return r.json;};
        assert.equal((await env.call('GET',route)).status,401);
        assert.equal((await env.call('GET',route+'?page=0',undefined,admin)).status,400);
        assert.equal((await env.call('GET',route+'?filter=otro',undefined,admin)).status,400);
        assert.equal((await env.call('GET',route,undefined,f.sessions[1].token)).status,403);
        const result=await getDeliveryAlerts({role:'admin'}, {}, fixed);
        assert.deepEqual(result.counts,{fotos:2,documentos:2,autos:2});
        assert.equal(result.total,6);assert.equal(result.pages,2);
        assert.deepEqual(result.items.slice(0,2).map(r=>[r.key,r.urgency]),[['documentos:'+docsOnly.id,'vencido'],['autos:'+carOnly.id,'hoy']]);
        assert.equal((await fetchAll('?page=2')).items.length,1);
        const byKind=await fetchAll('?filter=autos');assert.equal(byKind.items.length,2);assert.ok(byKind.items.every(r=>r.kind==='autos' && r.href.includes('/admin/ventas/')));
        assert.equal(deliveryAlertRow({status:'borrador'},'autos','2026-12-12'),null);
        assert.equal(deliveryAlertRow({status:'cancelada'},'documentos','2026-12-12'),null);
        assert.equal(deliveryAlertRow({status:'confirmada',actualDeliveryDate:fixed},'autos','2026-12-12'),null);
        assert.ok(photoAlertRow({_id:'x',images:['/assets/placeholder.webp','  ']}));
        assert.equal(photoAlertRow({_id:'x',coverImage:'/real.jpg'}),null);
        assert.equal(photoAlertRow({_id:'x',consignmentStatus:'cerrado'}),null);
        const car=f.cars[0];
        await env.models.Car.updateOne({_id:car._id},{$set:{images:['/no-image.png','   ']}});
        assert.equal((await fetchAll()).counts.fotos,2);
        // Seed an existing image through the model, then remove it via the same authenticated save used by Stock.
        await env.models.Car.updateOne({_id:car._id},{$set:{coverImage:'/foto-real.jpg'}});
        assert.equal((await fetchAll()).counts.fotos,1);
        let r=await env.call('PATCH','/api/admin/cars/'+car.id+'/images',{imageOrder:[]},admin);
        assert.equal(r.status,200,JSON.stringify(r.json));assert.equal((await fetchAll()).counts.fotos,2);
        r=await env.call('PATCH','/api/admin/gestoria/sales/'+both.id,{expedienteStatus:'entregado'},admin);
        assert.equal(r.status,200,JSON.stringify(r.json));assert.deepEqual((await fetchAll()).counts,{fotos:2,documentos:1,autos:2});
        r=await env.call('PATCH','/api/admin/sales/'+both.id,{deliveryStatus:'entregado'},admin);
        assert.equal(r.status,200,JSON.stringify(r.json));assert.deepEqual((await fetchAll()).counts,{fotos:2,documentos:1,autos:1});
        const visible=await fetchAll('?filter=documentos');assert.equal(visible.items[0].key,'documentos:'+docsOnly.id);
    } finally {await env.stop();}
});
