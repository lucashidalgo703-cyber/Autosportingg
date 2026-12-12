import { createHash } from 'node:crypto';
import Car from '../models/Car.js';

export function availableInfoAutoQuery(){
    return {
        status:/^\s*disponible\s*$/i, sold:{$ne:true},
        archived:{$ne:true}, isArchived:{$ne:true}, archivedAt:null,
        deleted:{$ne:true}, isDeleted:{$ne:true}, deletedAt:null,
        baja:{$ne:true}, dadoDeBaja:{$ne:true}
    };
}

function latestVerifiedQuote(car, edition) {
    let latest = null;
    for (const row of car.infoAutoHistory || []) {
        if (edition && row.edition !== edition) continue;
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.edition) || row.year !== car.year || !(row.amount > 0)
            || !['ARS','USD'].includes(row.currency) || !row.reviewerId || !row.reference
            || !['Captura Nexo','Planilla InfoAuto','Cotizador Nexo','Conector Nexo'].includes(row.source)) continue;
        if (!latest || row.edition > latest.edition) latest = row;
    }
    return latest;
}

function verifiedForEdition(car,edition){
    return Boolean(latestVerifiedQuote(car, edition));
}

function readAmount(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : null;
    const s = String(raw ?? '').trim().replace(/^(?:ARS|USD|U\$S|\$)\s*/i,'');
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s)) return null;
    const n = Number(s.replace(/\./g,'').replace(',','.'));
    return Number.isSafeInteger(Math.round(n*100)) && n>0 ? n : null;
}

const fail = msg => { throw new Error(msg); };
function str(v, limit=200) { return typeof v==='string' && v.trim().length<=limit ? v.trim() : ''; }
function checkedQuote(row, car) {
    const version=str(row.version), codia=str(row.codia,30), edition=str(row.edition), date=str(row.date);
    const amount=readAmount(row.amount), currency=str(row.currency), source=str(row.source), reference=str(row.reference,350);
    if(row.reviewed!==true || !version || !reference) fail('Confirmá la versión y su referencia en Nexo.');
    if(+row.year!==car.year) fail('El año de la evidencia no coincide con el vehículo.');
    if(!['Captura Nexo','Planilla InfoAuto','Cotizador Nexo','Conector Nexo'].includes(source)) fail('Indicá el origen de la cotización.');
    if(codia && !/^\d+$/.test(codia) || row.codia && !codia) fail('Revisá el CODIA de la fuente.');
    if(codia && car.infoAuto?.codia && codia!==car.infoAuto.codia) fail('El CODIA contradice el vínculo existente.');
    if(!/^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(edition)) fail('Indicá el mes y el año de la edición.');
    const timestamp=Date.parse(date+'T00:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(timestamp)||new Date(timestamp).toISOString().slice(0,10)!==date) fail('Indicá una fecha válida.');
    if(!['ARS','USD'].includes(currency)||!amount||!Number.isSafeInteger(Math.round(amount*100))) fail('Revisá el importe final y la moneda.');
    return {version,codia,edition,date,year:car.year,amount,currency,source,reference};
}
const months=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
function editionMonth(input){
    const s=String(input||'').trim().toLowerCase();
    if(/^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(s)) return s;
    const match=/^([a-z]+)\s+(?:de\s+)?((?:19|20)\d{2})$/.exec(s);
    const month=match?months.indexOf(match[1])+1:0;
    return month?match[2]+'-'+String(month).padStart(2,'0'):'';
}

export async function confirmQuote(row,user,{session=null,release=null}={}) {
    if(!/^[a-f\d]{24}$/i.test(row.carId||'')) fail('Seleccioná una unidad del stock.');
    const car=await Car.findOne({_id:row.carId,...availableInfoAutoQuery()}).session(session).select('year infoAuto marketComparable infoAutoRevision +infoAutoHistory').lean();
    if(!car) fail('La unidad ya no figura como Disponible en el CRM.');
    const data=checkedQuote(row,car);
    const key=createHash('sha256').update(JSON.stringify([car._id,data])).digest('hex');
    if(car.infoAutoHistory?.some(q=>q.key===key)) return {carId:row.carId,duplicate:true};
    if(verifiedForEdition(car,data.edition)) fail('Esta unidad ya tiene una cotización verificada para esa edición.');
    const revision=car.infoAutoRevision||0;
    if(!Number.isInteger(row.revision)||row.revision!==revision) fail('Otra persona actualizó la unidad. Recargá y revisá su historial.');
    const reviewerId=String(user.id||user._id||'');
    if(!reviewerId) fail('Se requiere una sesión identificada.');
    const recordedAt=new Date();
    const legacyComparable=car.infoAuto?.notes?.startsWith('Comparable cargado (');
    const latest=legacyComparable?'':editionMonth(car.infoAuto?.edicion);
    if(car.infoAuto?.valor>0&&!latest&&!legacyComparable) fail('La edición previa no se puede ordenar. Revisá la ficha antes de reemplazarla.');
    const updates={updatedAt:recordedAt};
    if(legacyComparable) {
        if(!car.marketComparable?.price) updates.marketComparable={source:'Comparable de mercado',title:car.infoAuto.notes,price:car.infoAuto.valor,currency:car.infoAuto.currency,checkedAt:car.infoAuto.lastSyncAt};
        updates['infoAuto.notes']='';
    }
    if(data.codia) updates['infoAuto.codia']=data.codia;
    if(!latest||data.edition>=latest) Object.assign(updates,{
        'infoAuto.valor':data.amount,'infoAuto.currency':data.currency,'infoAuto.edicion':data.edition,
        'infoAuto.lastSyncAt':recordedAt,'infoAuto.versionName':data.version,'infoAuto.year':data.year,'infoAuto.quoteDate':data.date
    });
    const record={...data,key,recordedAt,reviewerId,reviewer:user.name||user.username||reviewerId};
    if(release) record.release=release;
    const result=await Car.updateOne({_id:car._id,...availableInfoAutoQuery(),year:car.year,
        'infoAutoHistory.key':{$ne:key},$or:revision?[{infoAutoRevision:revision}]:[{infoAutoRevision:0},{infoAutoRevision:{$exists:false}}]},
        {$push:{infoAutoHistory:record},$set:updates,$inc:{infoAutoRevision:1}},{session});
    if(!result.modifiedCount){
        if(await Car.exists({_id:car._id,'infoAutoHistory.key':key}).session(session))return {carId:row.carId,duplicate:true};
        fail('Cambió la ficha durante la revisión. Volvé a cargarla.');
    }
    return {carId:row.carId,saved:true};
}
