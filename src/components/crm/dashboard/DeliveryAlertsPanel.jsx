'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState } from 'react';
import { ArrowUpRight, Camera, CarFront, CheckCircle2, ChevronLeft, ChevronRight, Files, RefreshCw } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { hasPermission, PERMISSIONS } from '../../../utils/adminPermissions';

const categories = {
    fotos: { title: 'Vehículos sin fotos', short: 'Fotos', action: 'Ver fotos', icon: Camera, color: 'text-sky-400' },
    documentos: { title: 'Documentación por entregar', short: 'Documentación', action: 'Abrir expediente', icon: Files, color: 'text-amber-400' },
    autos: { title: 'Autos por entregar', short: 'Entrega del auto', action: 'Abrir entrega', icon: CarFront, color: 'text-teal-400' }
};
const badge = { vencido: 'Vencido', hoy: 'Para hoy', observado: 'Observado', listo: 'Listo para entregar' };
const formatDate = new Intl.DateTimeFormat('es-AR', {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const subtleButton = 'inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-crm-fg-muted hover:bg-crm-surface-raised hover:text-crm-fg focus-visible:outline focus-visible:outline-crm-red disabled:opacity-40';
function Alerts({ token }) {
    const heading = useId();
    const [view, setView] = useState({filter:'todos', page:1});
    const [result, setResult] = useState(null);
    const [error, setError] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const reload = useCallback(()=>setRefresh(v=>v+1),[]);
    useEffect(()=>{
        const onVisible = () => { if (!document.hidden) reload(); };
        window.addEventListener('focus', onVisible);
        window.addEventListener('pageshow', onVisible);
        const timer = setInterval(onVisible, 60000);
        return ()=>{ window.removeEventListener('focus',onVisible); window.removeEventListener('pageshow',onVisible); clearInterval(timer); };
    },[reload]);
    useEffect(()=>{
        const ctrl = new AbortController();
        (async()=>{
            try {
                const qs = new URLSearchParams({filter:view.filter,page:String(view.page)});
                const r = await fetch('/api/admin/dashboard/alertas-entregas?'+qs,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:ctrl.signal});
                if(!r.ok) throw new Error();
                const data = await r.json();
                if(!ctrl.signal.aborted){ setError(false); setResult({view,data}); }
            } catch { if(!ctrl.signal.aborted) setError(true); }
        })();
        return ()=>ctrl.abort();
    },[token,view,refresh]);
    const summary = result?.data, current = result?.view === view ? summary : null;
    function select(filter, page=1){setError(false);setView({filter,page});}
    return <section id="alertas-de-fotos-y-entregas" aria-labelledby={heading} className="min-w-0 scroll-mt-20 rounded-xl border border-crm-border bg-crm-surface p-4 shadow-sm sm:p-5">
        <div className="flex items-start justify-between gap-3">
            <div><p className="mb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-crm-fg-muted">Control operativo</p>
                <h2 id={heading} className="text-xl font-semibold tracking-tight text-crm-fg sm:text-2xl">Alertas de fotos y entregas</h2>
                <p className="mt-1 text-sm text-crm-fg-muted">Los pendientes se cierran al actualizar la ficha o la entrega correspondiente.</p></div>
            <button type="button" onClick={reload} aria-label="Actualizar alertas de fotos y entregas" className={subtleButton}><RefreshCw size={16} /></button>
        </div>
        {error ? <div role="alert" className="mt-4 rounded-lg border border-crm-border p-3 text-sm text-crm-fg">No se pudieron actualizar las alertas. <button className="font-semibold underline" onClick={reload}>Reintentar</button></div>
        : !summary ? <p role="status" className="mt-4 text-sm text-crm-fg-muted">Consultando stock y entregas…</p>
        : <>
            <div role="group" aria-label="Filtrar alertas por tipo" className="mt-4 grid gap-2 sm:grid-cols-3">
                {Object.entries(categories).filter(([k])=>k in summary.counts).map(([k,{title,icon:Icon,color}])=>
                    <button key={k} type="button" aria-pressed={view.filter===k} onClick={()=>select(view.filter===k?'todos':k)}
                        className={'flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-crm-red '+(view.filter===k?'border-crm-fg-muted bg-crm-surface-raised':'border-crm-border hover:bg-crm-surface-raised')}>
                        <Icon size={19} className={color}/><span className="flex-1 text-sm font-semibold text-crm-fg">{title}</span>
                        <strong className="text-xl font-semibold tabular-nums text-crm-fg">{summary.counts[k]}</strong>
                    </button>)}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-crm-fg-muted">
                <span className="font-semibold">{view.filter==='todos'?'Todas las alertas':categories[view.filter].title}</span>
                {view.filter==='todos' && summary.overdue>0&&<span className="rounded bg-red-500/10 px-2 py-0.5 font-semibold text-red-400">{summary.overdue} {summary.overdue===1?'vencida':'vencidas'}</span>}
                {view.filter!=='todos'&&<button onClick={()=>select('todos')} className="ml-auto min-h-9 px-2 font-semibold text-crm-fg underline underline-offset-2">Quitar filtro</button>}
            </div>
            {!current ? <p role="status" className="mt-3 text-sm text-crm-fg-muted">Cargando lista…</p>
            : current.items.length===0 ? <p role="status" className="mt-3 flex items-center gap-2 text-sm text-crm-fg-muted"><CheckCircle2 className="text-teal-400" size={16}/>{view.filter==='todos'?'No hay pendientes de fotos ni de entregas en tus módulos.':'No hay pendientes en esta categoría.'}</p>
            : <ul aria-label="Pendientes de fotos y entregas" className="mt-1 divide-y divide-crm-border">{current.items.map(item=>{
                const meta=categories[item.kind], status=badge[item.urgency];
                return <li key={item.key}><Link prefetch={false} href={item.href} className="group flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded py-3 focus-visible:outline focus-visible:outline-crm-red">
                    <div className="min-w-0"><div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-crm-fg-muted"><span>{meta.short}</span>
                        {status&&<strong className={item.urgency==='vencido'?'text-red-400':item.urgency==='hoy'||item.urgency==='observado'?'text-amber-400':'text-teal-400'}>{status}</strong>}
                        {item.date&&<time dateTime={item.date}>{formatDate.format(new Date(item.date+'T12:00:00Z'))}</time>}</div>
                    <p className="break-words text-sm font-semibold text-crm-fg">{item.title}{item.plate&&<span className="ml-2 inline-block font-mono text-xs font-normal text-crm-fg-muted">{item.plate}</span>}</p>
                    <p className="mt-0.5 text-xs text-crm-fg-muted">{item.description}</p></div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-crm-fg-muted group-hover:text-crm-fg">{meta.action}<ArrowUpRight size={14}/></span>
                </Link></li>;})}</ul>}
            {current?.pages>1&&<nav aria-label="Páginas de alertas" className="flex items-center justify-end gap-2 border-t border-crm-border pt-2 text-xs text-crm-fg-muted">
                <span>Página {current.page} de {current.pages}</span>
                <button className={subtleButton} aria-label="Página anterior de alertas" disabled={current.page===1} onClick={()=>select(view.filter,current.page-1)}><ChevronLeft size={16}/></button>
                <button className={subtleButton} aria-label="Página siguiente de alertas" disabled={current.page===current.pages} onClick={()=>select(view.filter,current.page+1)}><ChevronRight size={16}/></button>
            </nav>}
        </>}
    </section>;
}
export default function DeliveryAlertsPanel(){
    const {user,token}=useAuth();
    const access=[PERMISSIONS.STOCK_READ,PERMISSIONS.GESTORIA_READ,PERMISSIONS.VENTAS_READ].map(p=>hasPermission(user,p));
    return token && access.some(Boolean) ? <Alerts key={[token,user?.role,...access].join(':')} token={token}/> : null;
}
