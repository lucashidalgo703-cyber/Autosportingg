'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../../context/AuthContext';
import { canReadPublicationQuality } from '../../../../utils/adminPermissions';
import CrmPageHeader from '../../../../components/crm/ui/CrmPageHeader';
import { publicationChannels, publicationControls } from '../../../../utils/atlasPublicationQuality';

const endpoint = '/api/admin/publication-quality';
const card = 'rounded-xl border border-crm-border bg-crm-surface p-4 space-y-3';
const field = 'rounded border border-crm-border bg-crm-bg p-2 text-sm text-crm-fg';
const button = 'rounded-lg border border-crm-border bg-crm-surface-raised px-3 py-2 text-sm font-semibold text-crm-fg hover:bg-crm-bg disabled:opacity-50 aria-pressed:border-sky-400/60 aria-pressed:text-sky-300';
const date = value => value ? new Date(value).toLocaleString('es-AR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires'
}) : 'Sin registro';
const unitName = unit => unit ? [unit.brand, unit.name, unit.year].filter(Boolean).join(' ') : 'Unidad no disponible';
const amount = (value, currency) => value == null ? 'Sin evidencia' : value.toLocaleString('es-AR', { style: 'currency', currency });
const taskState = { pending: 'Pendiente', correction_requested: 'Corrección solicitada', awaiting_recheck: 'Volver a verificar',
    verified: 'Verificada', corrected: 'Corregida' };
const reasons = { intake: 'Nuevo ingreso', weekly: 'Revisión periódica', price: 'Cambio de precio', status: 'Cambio de estado',
    extra: 'Revisión extraordinaria', correction: 'Corrección' };
const segments = { standard: 'Económico / mediano · 7 días', suv: 'SUV / pickup · 10 días', premium: 'Premium · 15 días', priority: 'Prioritario · 7 días' };
const recommendations = { maintain: 'Mantener precio', refresh: 'Actualizar comparables', review: 'Revisar estrategia',
    reduce: 'Evaluar reducción', increase: 'Evaluar aumento', listing: 'Mejorar publicación', recontact: 'Revisar interesados anteriores' };
const groups = { identity: 'Identificación', commercial: 'Información comercial', photos: 'Fotografías', channels: 'Canales' };

async function request(token, path, payload) {
    const res = await fetch(endpoint + path, {
        cache: 'no-store', method: payload ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + token, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
        ...(payload ? { body: JSON.stringify(payload) } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'No se pudo completar la acción.');
    return data;
}

function LinkEvidence({ url, children }) {
    return url ? <a href={url} target="_blank" rel="noreferrer" className="text-sky-300 underline">{children}</a> : null;
}

function AuditHistory({ task, labels }) {
    if (!task.publication.history.length) return null;
    return <details className="rounded border border-crm-border bg-crm-bg p-3">
        <summary className="cursor-pointer font-semibold text-sm">Historial y evidencias</summary>
        <ol className="mt-3 space-y-3 text-sm">
            {task.publication.history.map((entry, index) => <li key={index}>
                <p>{date(entry.date)} · {entry.action === 'audit' ? 'Verificación' : 'Corrección'} · {labels.get(entry.by) || (entry.by === task.assignedTo ? 'Responsable asignado' : 'Usuario autorizado')}</p>
                {entry.details && <p>{entry.details} <LinkEvidence url={entry.evidence}>Ver evidencia</LinkEvidence></p>}
                {entry.checks?.filter(check => check.status === 'error' || check.observedState).map(check => <div key={check.key} className="mt-1 pl-3 text-crm-fg-muted">
                    <strong>{publicationControls(task.publication.channels).find(control => control.key === check.key)?.label}</strong>
                    {check.observedState && <span> · {check.observedState} · {amount(check.observedPrice, check.observedCurrency)} · {check.observedKm ?? '—'} km</span>}
                    {check.issue && <span> · {check.issue} · {check.proposal}</span>}
                    {' '}<LinkEvidence url={check.url}>Abrir canal</LinkEvidence>{' '}<LinkEvidence url={check.evidence}>Ver evidencia</LinkEvidence>
                </div>)}
            </li>)}
        </ol>
    </details>;
}

function AuditForm({ task, onSubmit, busy }) {
    const [entries, setEntries] = useState({});
    const controls = publicationControls(task.publication.channels);
    const change = (key, name, value) => setEntries(current => ({ ...current, [key]: { ...current[key], [name]: value } }));
    const submit = event => {
        event.preventDefault();
        onSubmit({ action: 'audit', revision: task.publication.revision, checks: controls.map(({ key }) => {
            const entry = entries[key] || {};
            return { key, ...entry, observedPrice: entry.observedPrice ? Number(entry.observedPrice) : null,
                observedKm: entry.observedKm !== undefined && entry.observedKm !== '' ? Number(entry.observedKm) : null };
        }) });
    };
    return <form onSubmit={submit} className="space-y-3">
        {Object.entries(groups).map(([group, title], index) => <details key={group} open={index === 0}>
            <summary className="cursor-pointer text-sm font-semibold">{title}</summary>
            <div className="mt-2 grid gap-2 lg:grid-cols-2">
                {controls.filter(control => control.group === group).map(control => {
                    const entry = entries[control.key] || {};
                    const input = (name, label, type = 'text') => <label className="flex flex-col gap-1 text-xs">
                        {label}<input type={type} value={entry[name] || ''} onChange={event => change(control.key, name, event.target.value)} className={field} />
                    </label>;
                    return <fieldset key={control.key} className="min-w-0 rounded border border-crm-border p-2 space-y-2">
                        <legend className="px-1 text-sm">{control.label}</legend>
                        <select aria-label={'Estado de ' + control.label} value={entry.status || ''} onChange={event => change(control.key, 'status', event.target.value)} className={field}>
                            <option value="">Pendiente de verificar</option><option value="correcto">Correcto</option>
                            <option value="error">Error detectado</option>{control.optional && <option value="no_aplica">No aplica</option>}
                        </select>
                        {control.channel && <>
                            <select aria-label={'Estado publicado en ' + control.label} value={entry.observedState || ''} onChange={event => change(control.key, 'observedState', event.target.value)} className={field}>
                                <option value="">Estado del aviso</option><option value="activo">Activo</option><option value="inactivo">Inactivo</option><option value="no_encontrado">No encontrado</option>
                            </select>
                            {entry.observedState === 'activo' && <div className="grid grid-cols-2 gap-2">
                                {input('observedPrice', 'Precio observado', 'number')}
                                <select aria-label="Moneda observada" value={entry.observedCurrency || ''} onChange={event => change(control.key, 'observedCurrency', event.target.value)} className={field}>
                                    <option value="">Moneda</option><option>ARS</option><option>USD</option>
                                </select>
                                {input('observedKm', 'Kilometraje observado', 'number')}
                            </div>}
                            {control.channel !== 'crm' && input('url', 'Enlace al aviso', 'url')}
                            {entry.status !== 'error' && input('evidence', 'Enlace de evidencia opcional', 'url')}
                        </>}
                        {entry.status === 'error' && <>
                            {!control.channel && <select aria-label="Canal afectado" value={entry.issueChannel || ''} onChange={event => change(control.key, 'issueChannel', event.target.value)} className={field}>
                                <option value="">Canal afectado</option>
                                {task.publication.channels.map(channel => <option key={channel} value={channel}>{publicationChannels[channel]}</option>)}
                            </select>}
                            {input('issue', 'Diferencia encontrada')}{input('proposal', 'Acción propuesta')}
                            {input('evidence', 'Enlace de captura o evidencia', 'url')}
                        </>}
                    </fieldset>;
                })}
            </div>
        </details>)}
        <button className={button} disabled={busy} type="submit">Registrar verificación</button>
    </form>;
}

function CorrectionForm({ task, onSubmit, busy }) {
    const [details, setDetails] = useState('');
    const [evidence, setEvidence] = useState('');
    return <form className="space-y-2" onSubmit={event => {
        event.preventDefault();
        onSubmit({ action: 'correct', revision: task.publication.revision, details, evidence });
    }}>
        <label className="block text-sm">Corrección realizada<textarea required maxLength={800} value={details} onChange={event => setDetails(event.target.value)} className={field + ' block w-full'} /></label>
        <label className="block text-sm">Enlace de evidencia<input type="url" required value={evidence} onChange={event => setEvidence(event.target.value)} className={field + ' block w-full'} /></label>
        <button className={button} disabled={busy}>Enviar a verificar</button>
    </form>;
}

function AssignmentForm({ data, onSubmit, busy }) {
    const [carIds, setCarIds] = useState([]);
    const [seller, setSeller] = useState('');
    const [correctionAssignee, setCorrector] = useState('');
    const [segment, setSegment] = useState('standard');
    const [cadence, setCadence] = useState('1');
    const [priceDays, setPriceDays] = useState('');
    const [ready, setReady] = useState(false);
    const [channels, setChannels] = useState([]);
    return <form className={card} onSubmit={event => {
        event.preventDefault();
        onSubmit({ carIds, seller, correctionAssignee: correctionAssignee || null, segment, cadence: Number(cadence),
            priceDays: priceDays ? Number(priceDays) : null, ready, channels });
    }}>
        <h2 className="font-semibold">Asignar unidades</h2>
        <div className="grid gap-2 md:grid-cols-3 text-sm">
            <label>Vehículos<select multiple required value={carIds} onChange={event => setCarIds([...event.target.selectedOptions].map(option => option.value))} className={field + ' block w-full'}>
                {data.units.map(unit => <option key={unit.id} value={unit.id}>{unitName(unit)}</option>)}
            </select></label>
            <label>Vendedor<select required value={seller} onChange={event => setSeller(event.target.value)} className={field + ' block w-full'}>
                <option value="">Elegir</option>
                {data.users.filter(user => user.seller).map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
            </select></label>
            <label>Correcciones de contenido<select value={correctionAssignee} onChange={event => setCorrector(event.target.value)} className={field + ' block w-full'}>
                <option value="">Dirección</option>{data.users.filter(user => user.correction).map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
            </select></label>
            <label>Segmento<select value={segment} onChange={event => setSegment(event.target.value)} className={field + ' block w-full'}>
                {Object.entries(segments).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label>Revisión de publicación cada (semanas)<input type="number" min="1" max="8" required value={cadence} onChange={event => setCadence(event.target.value)} className={field + ' block w-full'} /></label>
            <label>Revisión de precio cada (días, opcional)<input type="number" min="1" max="90" value={priceDays} onChange={event => setPriceDays(event.target.value)} className={field + ' block w-full'} /></label>
        </div>
        <fieldset className="space-x-3 text-sm"><legend>Canales además de CRM y web</legend>
            {Object.entries(publicationChannels).filter(([key]) => !['crm', 'web'].includes(key)).map(([key, label]) =>
                <label key={key}><input type="checkbox" checked={channels.includes(key)} onChange={event => setChannels(current => event.target.checked ? [...current, key] : current.filter(item => item !== key))} /> {label}</label>)}
        </fieldset>
        <label className="block text-sm"><input type="checkbox" checked={ready} onChange={event => setReady(event.target.checked)} /> El vehículo está listo para publicar</label>
        <button className={button} disabled={busy}>Guardar asignación</button>
    </form>;
}

function PricePanel({ unit, onSubmit, busy }) {
    const [decision, setDecision] = useState('maintain');
    const [reason, setReason] = useState('');
    const [authorize, setAuthorize] = useState(false);
    const [comparables, setComparables] = useState([]);
    const evaluation = unit.evaluation;
    const change = (index, key, value) => setComparables(current => current.map((item, position) => index === position ? { ...item, [key]: value } : item));
    return <section className={card}>
        <h2 className="font-semibold">{unitName(unit)}</h2>
        <p className="text-sm">{amount(unit.price, unit.currency)} · Revisión {evaluation.reviewStatus} · Mercado {evaluation.marketStatus}</p>
        <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
            {[
                ['Adquisición', date(evaluation.acquisition)], ['Primera publicación registrada', date(evaluation.firstPublication)],
                ['Último cambio de precio', date(evaluation.lastPriceChange)], ['Última revisión comercial', date(evaluation.lastReview)],
                ['Último comparable consultado', date(evaluation.lastMarketCheck)], ['Última autorización', date(evaluation.lastOwnerAuthorization)],
                ['Frecuencia de revisión', evaluation.cadence + ' días'], ['Precio inicial documentado', evaluation.initialPriceEvidence || 'Sin evidencia'],
                ['Referencia de avisos', amount(evaluation.median, unit.currency)],
                ['Referencia anterior', amount(evaluation.previousMedian, unit.currency)],
                ['Variación de la referencia', evaluation.marketVariation == null ? 'Sin evidencia suficiente' : evaluation.marketVariation + ' %'],
                ['Diferencia contra avisos', evaluation.gap == null ? 'Sin evidencia suficiente' : evaluation.gap + ' %']
            ].map(([label, value]) => <div key={label}><dt className="text-crm-fg-muted">{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <form onSubmit={event => {
            event.preventDefault();
            onSubmit({ decision, reason, authorize, expectedPrice: unit.price, expectedCurrency: unit.currency,
                comparables: comparables.map(item => ({ ...item, price: Number(item.price) })) });
        }} className="space-y-2">
            <label className="block text-sm">Recomendación<select value={decision} onChange={event => setDecision(event.target.value)} className={field + ' block w-full'}>
                {Object.entries(recommendations).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label className="block text-sm">Fundamento<textarea required maxLength={800} value={reason} onChange={event => setReason(event.target.value)} className={field + ' block w-full'} /></label>
            <label className="block text-sm"><input type="checkbox" checked={authorize} onChange={event => setAuthorize(event.target.checked)} /> Autorizar el precio vigente</label>
            {comparables.map((item, index) => <fieldset key={index} className="grid gap-2 md:grid-cols-3 text-xs">
                <legend>Comparable {index + 1} · Aviso publicado</legend>
                {Object.entries({ url: ['Enlace', 'url'], price: ['Precio', 'number'], date: ['Fecha de consulta', 'date'] }).map(([key, [label, type]]) =>
                    <label key={key}>{label}<input required type={type} value={item[key]} onChange={event => change(index, key, event.target.value)} className={field + ' block w-full'} /></label>)}
                <label>Moneda<select value={item.currency} onChange={event => change(index, 'currency', event.target.value)} className={field + ' block w-full'}><option>ARS</option><option>USD</option></select></label>
                <label>Por qué es equivalente<input required maxLength={350} value={item.equivalence} onChange={event => change(index, 'equivalence', event.target.value)} className={field + ' block w-full'} /></label>
                <button type="button" className={button} onClick={() => setComparables(current => current.filter((_, position) => position !== index))}>Quitar</button>
            </fieldset>)}
            <div className="flex flex-wrap gap-2">
                <button type="button" className={button} disabled={comparables.length === 12} onClick={() => setComparables(current =>
                    [...current, { url: '', price: '', date: '', equivalence: '', currency: unit.currency }])}>Agregar comparable</button>
                <button className={button} disabled={busy}>Registrar revisión</button>
            </div>
        </form>
        <details><summary className="cursor-pointer text-sm">Historial de precios y revisiones</summary>
            <ul className="mt-2 space-y-2 text-sm">
                {evaluation.priceHistory.map((item, index) => <li key={'p' + index}>{date(item.date)} · {item.oldValue || '—'} → {item.newValue || '—'} · {item.user || '—'}</li>)}
                {unit.reviews.map(item => <li key={item._id}>{date(item.createdAt)} · {recommendations[item.decision]} · {item.reason}
                    {item.authorizedAt && ' · Precio vigente autorizado'}
                    {item.outcome && <p>Venta entregada el {date(item.outcome.date)} · {amount(item.outcome.amount, item.outcome.currency)}</p>}
                    {item.comparables.map((comparable, index) => <p key={index}>
                        <LinkEvidence url={comparable.url}>Aviso</LinkEvidence> · {amount(comparable.price, comparable.currency)} · {date(comparable.observedAt)} · {comparable.equivalence}
                    </p>)}
                </li>)}
            </ul>
        </details>
    </section>;
}

export default function PublicationQualityPage() {
    const { user, token, loading } = useAuth();
    const [data, setData] = useState(null);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [tab, setTab] = useState('tasks');
    const [selected, setSelected] = useState('');
    const [query, setQuery] = useState('');
    const [dueLocal, setDueLocal] = useState('');
    const [vehicleScope, setVehicleScope] = useState(null);
    const permitted = canReadPublicationQuality(user);
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        setVehicleScope(params.get('vehicleId') || '');
        if (params.get('view') === 'prices') setTab('prices');
        if (params.get('view') === 'practice') setTab('practice');
    }, []);
    const reload = useCallback(async () => {
        const suffix = vehicleScope ? '?vehicleId=' + encodeURIComponent(vehicleScope) : '';
        const result = await request(token, suffix);
        setData(result);
        setSelected(previous => previous || result.units[0]?.id || '');
    }, [token, vehicleScope]);
    useEffect(() => {
        if (token && permitted && vehicleScope !== null) reload().catch(error => setError(error.message));
    }, [token, permitted, vehicleScope, reload]);
    const mutate = async (path, input, notice) => {
        setBusy(true); setError(''); setMessage('');
        try {
            const result = await request(token, path, input);
            await reload();
            if (result.scheduleAvailable === false) setMessage('Asignación guardada. Configurá horarios laborales para generar las tareas.');
            else if (result.created === false) setMessage('La revisión extraordinaria de hoy ya está registrada.');
            else setMessage(notice);
        } catch (error) { setError(error.message); }
        finally { setBusy(false); }
    };
    if (loading) return <p role="status">Cargando…</p>;
    if (!permitted) return <p role="alert">Acceso restringido.</p>;
    const users = new Map((data?.users || []).map(user => [user.id, user.name]));
    const units = new Map((data?.units || []).map(unit => [unit.id, unit]));
    const unit = units.get(selected);
    return <div className="mx-auto max-w-7xl space-y-4 px-3 pb-20 md:px-5">
        <CrmPageHeader title="Control de publicaciones" subtitle={data?.owner ? 'Supervisión de Stock y Agenda comercial' : 'Mis revisiones de publicaciones'} />
        {error && <p role="alert" className="text-red-300">{error}</p>}
        {message && <p role="status" className="text-emerald-300">{message}</p>}
        {!data && !error && <p role="status">Cargando unidades y tareas…</p>}
        {data && <>
            {data.owner && data.readiness && <details className={card}>
                <summary className="cursor-pointer font-semibold">Puesta en marcha de publicaciones</summary>
                <ul className="space-y-1 text-sm">
                    <li>Horarios laborales: {data.readiness.scheduleConfigured ? 'configurados' : 'requieren configuración'}.</li>
                    <li>Agenda automática diaria: {data.readiness.automaticEnabled ? 'habilitada' : 'sin habilitar; podés sincronizar las tareas manualmente'}.</li>
                    <li>Unidades disponibles sin asignar: {data.readiness.unassigned}.</li>
                    <li>Asignaciones con vendedor inactivo o sin acceso: {data.readiness.inactiveAssignments}.</li>
                    <li>Unidades sin comparables suficientes: {data.readiness.insufficientComparables}.</li>
                </ul>
                <Link href="/admin/configuracion/general" className="inline-block text-sm text-sky-300 underline">Configurar horarios laborales</Link>
                <p className="text-xs text-crm-fg-muted">Asigná un vendedor activo, elegí los canales y marcá las unidades listas para publicar. La referencia de mercado necesita tres comparables vigentes de la misma moneda.</p>
            </details>}
            {data.owner && <nav className="flex flex-wrap gap-2" aria-label="Control de publicaciones">
                {[['tasks', 'Auditorías'], ['assign', 'Asignaciones'], ['prices', 'Rotación Estratégica · Precios'], ['practice', 'Prácticas']].map(([key, label]) =>
                    <button key={key} className={button} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
            </nav>}
            {tab === 'assign' && data.owner && <>
                <AssignmentForm data={data} busy={busy} onSubmit={input => mutate('/assign', input, 'Asignación guardada.')} />
                <button disabled={busy} className={button} onClick={() => mutate('/sync', {}, 'Tareas actualizadas.')}>Sincronizar tareas</button>
                <ul className="space-y-1 text-sm">{data.units.filter(unit => unit.plan).map(unit => <li key={unit.id}>{unitName(unit)} · {users.get(unit.plan.seller)} · cada {unit.plan.cadence} semana(s)</li>)}</ul>
            </>}
            {tab === 'prices' && data.owner && <>
                <label className="block text-sm">Unidad<select className={field + ' block w-full'} value={selected} onChange={event => setSelected(event.target.value)}>
                    {data.units.map(unit => <option key={unit.id} value={unit.id}>{unitName(unit)}</option>)}
                </select></label>
                {unit && <PricePanel key={selected} unit={unit} busy={busy} onSubmit={input => mutate('/vehicles/' + unit.id + '/price-reviews', input, 'Revisión registrada.')} />}
                {!unit && <p>No hay unidades para revisar.</p>}
            </>}
            {tab === 'practice' && <section className={card}>
                <h2 className="font-semibold">Prácticas ficticias de publicaciones</h2>
                {!data.academyExamples.length && <p className="text-sm text-crm-fg-muted">Todavía no hay incidencias para sugerir una práctica.</p>}
                <ul className="space-y-2 text-sm">{data.academyExamples.map(item => <li key={item.control}>{item.practice}</li>)}</ul>
            </section>}
            {(tab === 'tasks' || (!data.owner && tab !== 'practice')) && <>
                <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
                    {Object.entries({ reviewed: 'Unidades verificadas', overdue: 'Tareas vencidas', pending: 'Tareas pendientes', corrections: 'Correcciones registradas' }).map(([key, label]) =>
                        <div key={key} className={card}><dt className="text-sm text-crm-fg-muted">{label}</dt><dd className="text-xl font-semibold">{data.summary[key]}</dd></div>)}
                </dl>
                {data.owner && <div className="flex flex-wrap gap-2">
                    <select aria-label="Unidad para auditoría extraordinaria" className={field} value={selected} onChange={event => setSelected(event.target.value)}>
                        {data.units.map(unit => <option key={unit.id} value={unit.id}>{unitName(unit)}</option>)}
                    </select>
                    <label className="text-xs text-crm-fg-muted">Vencimiento opcional<input type="datetime-local" value={dueLocal} onChange={event => setDueLocal(event.target.value)} className={field + ' block'} /></label>
                    <button className={button} disabled={!unit?.plan || busy} onClick={() => mutate('/vehicles/' + selected + '/extra', { dueLocal }, 'Solicitud registrada.')}>Solicitar verificación extraordinaria</button>
                </div>}
                {!data.owner && !!data.myAssignments.length && <details className={card}>
                    <summary className="cursor-pointer">Mis vehículos asignados ({data.myAssignments.length})</summary>
                    <ul className="text-sm">{data.myAssignments.map(id => <li key={id}>{unitName(units.get(id))}</li>)}</ul>
                </details>}
                {data.supervisor && <details className={card}>
                    <summary className="cursor-pointer">Cumplimiento y reincidencias</summary>
                    <p className="text-sm">Unidades con tareas abiertas {data.summary.requiresReview} · Correcciones cerradas {data.summary.corrected}</p>
                    <p className="text-sm">Tiempo promedio de corrección {data.supervisor.averageCorrectionHours ?? '—'} h</p>
                    <ul className="text-sm">{data.supervisor.sellers.map(seller => <li key={seller.id}>{users.get(seller.id)} · {seller.onTime} de {seller.assigned} tareas cerradas a tiempo</li>)}</ul>
                    <ul className="text-sm">{data.supervisor.recurrent.map(item => <li key={item.id}>{unitName(units.get(item.id))} · {item.count} incidencias</li>)}</ul>
                    <p className="text-xs text-crm-fg-muted">Indicadores de las últimas {data.supervisor.sampleLimit} tareas como máximo.</p>
                </details>}
                <input aria-label="Buscar tareas por vehículo" placeholder="Buscar por vehículo" className={field} value={query} onChange={event => setQuery(event.target.value)} />
                {!data.tasks.length && <p className="text-crm-fg-muted">Todavía no hay tareas de publicación.</p>}
                {data.tasks.filter(task => unitName(units.get(task.vehicleId)).toLowerCase().includes(query.trim().toLowerCase())).map(task => {
                    const publication = task.publication;
                    const parent = publication.parentId && data.tasks.find(other => other._id === publication.parentId);
                    return <article key={task._id} className={card}>
                        <h2 className="font-semibold">{task.title}</h2>
                        <p className="text-sm text-crm-fg-muted">{reasons[publication.kind]} · {taskState[publication.state]} · Vence {date(task.dueDate)}
                            {users.get(task.assignedTo) && ' · ' + users.get(task.assignedTo)}</p>
                        {parent && <AuditHistory task={parent} labels={users} />}
                        {publication.parentErrors?.map(issue => <p key={issue.key} className="text-sm">{issue.channel} · {issue.issue} · {issue.proposal} <LinkEvidence url={issue.evidence || issue.url}>Evidencia</LinkEvidence></p>)}
                        <AuditHistory task={task} labels={users} />
                        {['pending', 'awaiting_recheck'].includes(publication.state) && publication.kind !== 'correction' &&
                            <details><summary className="cursor-pointer text-sm font-semibold">Abrir checklist</summary>
                                <AuditForm key={publication.revision} task={task} busy={busy} onSubmit={input => mutate('/tasks/' + task._id, input, 'Verificación registrada.')} />
                            </details>}
                        {publication.state === 'pending' && publication.kind === 'correction' &&
                            <CorrectionForm task={task} busy={busy} onSubmit={input => mutate('/tasks/' + task._id, input, 'Corrección enviada a verificación.')} />}
                    </article>;
                })}
                {!!data.academyExamples?.length && <details className={card}><summary className="cursor-pointer">Ejemplos anonimizados para Academy</summary>
                    <ul className="text-sm">{data.academyExamples.map(item => <li key={item.control}>
                        {publicationControls(Object.keys(publicationChannels)).find(control => control.key === item.control)?.label} · {data.owner && item.occurrences + ' incidencias · '}{item.practice}
                    </li>)}</ul>
                </details>}
            </>}
        </>}
    </div>;
}
