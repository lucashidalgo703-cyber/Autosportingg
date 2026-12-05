'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarDays } from 'lucide-react';
import { atlasFinancialCalendar } from '../../../services/atlasFinancialPlanning';
import { dateAt } from '../../../services/financialPilotLiquidity';
import TreasuryPurchaseLot from './AtlasPurchaseLot';

export { default as TreasuryPurchaseLot } from './AtlasPurchaseLot';

const card = 'rounded-xl border border-crm-border bg-crm-surface p-4';
const field = 'w-full min-w-0 rounded-lg border border-crm-border bg-crm-bg px-2.5 py-2 text-sm text-crm-fg';
const money = (value, currency) => value == null ? 'Sin dato' : new Intl.NumberFormat('es-AR', {
    style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: 2
}).format(value / 100);
const date = value => value.split('-').reverse().join('/');
const percent = value => value == null ? '—' : (value * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 }) + '%';
const amountInput = raw => Math.round(Number(raw) * 100);
const statusLabels = { previsto: 'Previsto', pendiente: 'Pendiente', confirmado: 'Confirmado',
    parcialmente_cobrado: 'Cobrado parcialmente', parcialmente_pagado: 'Pagado parcialmente',
    cobrado: 'Cobrado', pagado: 'Pagado', vencido: 'Vencido', reprogramado: 'Reprogramado',
    anulado: 'Anulado', requiere_conciliacion: 'Requiere conciliación' };
const scenarioLabels = { confirmed: 'Confirmado', base: 'Base', stress: 'Estrés' };
const flags = { real: 'Datos de Tesorería', verified: 'Fuente conciliada' };

function Header({ title, icon: Icon, source }) {
    return <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-crm-fg"><Icon size={19} />{title}</h2>
        <span className="rounded-lg bg-sky-500/10 px-2 py-1 text-xs text-sky-300">{flags[source] || 'Fuente de planificación'}</span>
    </div>;
}

function Numbers({ entries }) {
    return <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {entries.map(([label, value]) => <div key={label} className={card}>
            <dt className="text-xs text-crm-fg-muted">{label}</dt><dd className="mt-1 text-sm font-semibold text-crm-fg">{value}</dd>
        </div>)}
    </dl>;
}

function periodKey(value, view) {
    if (view === 'month') return value.slice(0, 7);
    if (view !== 'week') return value;
    const day = new Date(value + 'T12:00:00Z').getUTCDay();
    return dateAt(value, -((day + 6) % 7));
}

export function TreasuryFinancialCalendar({ source, savedScenario, onSave, saving }) {
    const [currency, setCurrency] = useState(savedScenario?.payload?.currency || 'ARS');
    const [scenario, setScenario] = useState(savedScenario?.payload?.scenario || 'base');
    const [horizon, setHorizon] = useState(savedScenario?.payload?.horizon || 30);
    const [view, setView] = useState(savedScenario?.payload?.view || 'upcoming');
    const [category, setCategory] = useState('');
    const [eventStatus, setEventStatus] = useState('');
    const [delay, setDelay] = useState(String(savedScenario?.payload?.incomeDelay ?? 7));
    const [extra, setExtra] = useState(String((savedScenario?.payload?.extraAmount ?? 0) / 100));
    const [name, setName] = useState(savedScenario?.name || '');
    const [saveError, setSaveError] = useState('');
    const [selected, setSelected] = useState(null);
    const result = useMemo(() => {
        try {
            return atlasFinancialCalendar({
                start: source.start, horizon, scenario, balances: source.balances, events: source.events,
                incomeDelay: scenario === 'stress' ? Number(delay) : 0,
                extraExpenses: scenario === 'stress' && Number(extra) !== 0 ? [{
                    id: 'stress:extra', sourceId: 'stress:extra', currency, date: dateAt(source.start, 7), amount: amountInput(extra)
                }] : []
            });
        } catch (error) { return { error: error.message }; }
    }, [source, horizon, scenario, delay, extra, currency]);
    const projection = result.currencies?.[currency];
    const projectedDates = new Map((projection?.scheduled || []).map(flow => [flow.id, flow.date]));
    const eventSources = new Map(source.events.map(event => [event.id, event]));
    const rows = (result.events || []).filter(event => event.currency === currency).map(event => ({
        ...event,
        projectedDate: projectedDates.get(event.id) || event.date,
        label: eventSources.get(event.id)?.label || (event.id === 'stress:extra' ? 'Egreso adicional de estrés' : 'Movimiento previsto'),
        category: eventSources.get(event.id)?.category || 'Escenario'
    }));
    const end = dateAt(source.start, horizon);
    const visible = rows.filter(event => event.projectedDate <= end &&
        (view !== 'upcoming' || (event.remaining > 0 && event.status !== 'anulado')) &&
        (!category || event.category === category) && (!eventStatus || event.status === eventStatus));
    const grouping = new Map();
    for (const event of [...visible].sort((a, b) => a.projectedDate.localeCompare(b.projectedDate))) {
        const key = periodKey(event.projectedDate, view);
        if (!grouping.has(key)) grouping.set(key, []);
        grouping.get(key).push(event);
    }
    const selectedEvent = visible.find(event => event.id === selected);
    const series = projection?.series || [];
    const finalBalance = series.at(-1)?.free;
    return <section aria-label="Calendario financiero" className="space-y-4 text-crm-fg">
        <Header title="Calendario Financiero" icon={CalendarDays} source={source.source} />
        <p className="text-sm text-crm-fg-muted">Corte al {date(source.start)}. Incluye compromisos y cobros de la operación. Los pagos parciales con evidencia se descuentan de los vencimientos futuros.</p>
        <div className={card + ' grid gap-2 sm:grid-cols-2 lg:grid-cols-3'}>
            <label className="text-xs">Moneda<select aria-label="Moneda" className={field} value={currency} onChange={e => setCurrency(e.target.value)}><option>ARS</option><option>USD</option></select></label>
            <label className="text-xs">Escenario<select aria-label="Escenario" className={field} value={scenario} onChange={e => setScenario(e.target.value)}>
                {Object.entries(scenarioLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            <label className="text-xs">Horizonte<select className={field} value={horizon} onChange={e => setHorizon(Number(e.target.value))}>
                {[7, 15, 30, 60, 90].map(days => <option key={days} value={days}>{days} días</option>)}
            </select></label>
            <label className="text-xs">Vista<select className={field} value={view} onChange={e => setView(e.target.value)}>
                <option value="upcoming">Próximos vencimientos</option><option value="day">Diaria</option>
                <option value="week">Semanal</option><option value="month">Mensual</option>
            </select></label>
            <label className="text-xs">Categoría<select className={field} value={category} onChange={e => setCategory(e.target.value)}>
                <option value="">Todas</option>{[...new Set(rows.map(event => event.category))].map(label => <option key={label}>{label}</option>)}
            </select></label>
            <label className="text-xs">Estado<select className={field} value={eventStatus} onChange={e => setEventStatus(e.target.value)}>
                <option value="">Todos</option>{Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select></label>
            {scenario === 'stress' && <>
                <label className="text-xs">Demora de cobros (días)<input type="number" min="0" max="90" step="1" className={field} value={delay} onChange={e => setDelay(e.target.value)} /></label>
                <label className="text-xs">Egreso adicional al día 7 ({currency})<input type="number" min="0" step="0.01" className={field} value={extra} onChange={e => setExtra(e.target.value)} /></label>
            </>}
        </div>
        <p className="text-xs text-crm-fg-muted">{{
            confirmed: 'Incluye cobros confirmados y compromisos ciertos.',
            base: 'Incluye los saldos de cobros previstos y los compromisos.',
            stress: 'Desplaza los cobros según la demora indicada e incorpora el egreso adicional.'
        }[scenario]} Los filtros de categoría y estado se aplican al listado.</p>
        {result.error && <p role="alert" className="text-rose-300">{result.error}</p>}
        {projection && <>
            <Numbers entries={[
                ['Caja inicial de referencia', money(projection.usable, currency)],
                ['Saldo proyectado al cierre', money(finalBalance, currency)],
                ['Piso de liquidez', money(projection.floor, currency)],
                ['Mayor déficit proyectado', money(projection.gap, currency)]
            ]} />
            {projection.quality === 'not_calculable' && <p role="status" className="text-sm text-amber-300">Proyección no calculable. Falta un saldo conciliado, un piso de liquidez o evidencia de un pago.</p>}
            {projection.gap > 0 && <p role="status" className="flex items-center gap-2 text-sm text-amber-300"><AlertTriangle size={16} />
                Punto más bajo el {date(projection.minimum.date)} · {money(projection.minimum.free, currency)}</p>}
            <div className="space-y-2">
                {!grouping.size && <p className={card + ' text-sm text-crm-fg-muted'}>Sin eventos para los filtros seleccionados.</p>}
                {[...grouping].map(([key, events]) => <div key={key} className={card}>
                    <h3 className="mb-2 text-sm font-semibold">{view === 'week' ? 'Semana del ' + date(key) : view === 'month' ? date(key) : date(key)}</h3>
                    <ul className="divide-y divide-crm-border">{events.map(event => <li key={event.id}>
                        <button type="button" className="grid w-full gap-1 py-2 text-left text-sm text-crm-fg sm:grid-cols-[1fr_auto]" onClick={() => setSelected(event.id)}>
                            <span><strong>{event.label}</strong><span className="block text-xs text-crm-fg-muted">{date(event.projectedDate)} · {statusLabels[event.status]} · {event.category}</span></span>
                            <span>{event.direction === 'in' ? '+' : '−'} {money(event.remaining, currency)}</span>
                        </button>
                    </li>)}</ul>
                </div>)}
            </div>
            {selectedEvent && <div className={card}>
                <h3 className="font-semibold">{selectedEvent.label}</h3>
                <p className="text-sm text-crm-fg-muted">Referencia de origen {selectedEvent.sourceId} · Fecha original {date(selectedEvent.date)}</p>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                    {[
                        ['Importe registrado', money(selectedEvent.amount, currency)], ['Pago o cobro asociado', money(selectedEvent.settledAmount, currency)],
                        ['Saldo pendiente', money(selectedEvent.remaining, currency)]
                    ].map(([label, value]) => <div key={label}><dt className="text-crm-fg-muted">{label}</dt><dd>{value}</dd></div>)}
                </dl>
            </div>}
            {!!series.length && <details className={card}><summary className="cursor-pointer text-sm font-semibold">Proyección diaria de caja</summary>
                <table className="mt-2 w-full text-left text-sm">
                    <thead><tr><th scope="col" className="p-2">Fecha</th><th scope="col" className="p-2">Saldo proyectado</th><th scope="col" className="p-2">Diferencia contra piso</th></tr></thead>
                    <tbody>{series.map(point => <tr key={point.date} className="border-t border-crm-border">
                        <td className="p-2">{date(point.date)}</td><td className="p-2">{money(point.free, currency)}</td>
                        <td className={'p-2 ' + (point.free < projection.floor ? 'text-amber-300' : '')}>{money(point.free - projection.floor, currency)}</td>
                    </tr>)}</tbody>
                </table>
            </details>}
        </>}
        <div className={card + ' space-y-2'}>
            <label className="block text-xs">Nombre del escenario de calendario<input className={field} maxLength={120} value={name} onChange={event => setName(event.target.value)} /></label>
            <button type="button" className="rounded-lg border border-crm-border px-3 py-2 text-sm font-semibold text-crm-fg disabled:opacity-50" disabled={saving || Boolean(result.error)} onClick={async () => {
                setSaveError('');
                if (!name.trim()) return setSaveError('Ingresá un nombre para guardar el escenario.');
                try { await onSave({ name: name.trim(), kind: 'calendar', payload: { currency, scenario, horizon, view, incomeDelay: Number(delay), extraAmount: amountInput(extra) } }); }
                catch (error) { setSaveError(error.message); }
            }}>{saving ? 'Guardando…' : 'Guardar escenario de calendario'}</button>
            {saveError && <p role="alert" className="text-sm text-rose-300">{saveError}</p>}
        </div>
    </section>;
}

const atlasEndpoint = '/api/admin/tesoreria-estrategica/atlas';

export default function TreasuryAtlasPlanning({ token, treasuryToken, view }) {
    const [source, setSource] = useState(null);
    const [scenarios, setScenarios] = useState([]);
    const [selectedId, setSelectedId] = useState('');
    const [loaded, setLoaded] = useState(null);
    const [draftKey, setDraftKey] = useState(0);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [loadingScenario, setLoadingScenario] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const authorizationVersion = useRef(0);
    const clearFinancialState = useCallback(() => {
        setSource(null); setScenarios([]); setLoaded(null); setSelectedId(''); setMessage('');
        setDraftKey(value => value + 1);
    }, []);
    const request = useCallback(async (path, body) => {
        const version = authorizationVersion.current;
        const response = await fetch(atlasEndpoint + path, { cache: 'no-store', method: body ? 'POST' : 'GET',
            headers: { Authorization: 'Bearer ' + token, 'X-Treasury-Token': treasuryToken, ...(body ? { 'Content-Type': 'application/json' } : {}) },
            ...(body ? { body: JSON.stringify(body) } : {}) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const rejected = response.status === 401 || response.status === 403;
            const message = rejected ? 'El acceso a Tesorería venció o fue restringido. Revalidá el PIN con una cuenta autorizada para continuar.'
                : data.message || 'No se pudo consultar la planificación de Tesorería.';
            if (rejected) { authorizationVersion.current++; clearFinancialState(); setError(message); }
            throw Object.assign(new Error(message), { status: response.status });
        }
        if (version !== authorizationVersion.current) throw Object.assign(new Error('El acceso a Tesorería cambió. Revalidá el PIN con una cuenta autorizada para continuar.'), { status: 401 });
        return data;
    }, [token, treasuryToken, clearFinancialState]);
    const reload = useCallback(async () => {
        setLoading(true); setError(''); setMessage('');
        try {
            const [snapshot, history] = await Promise.all([request('/snapshot'), request('/scenarios')]);
            if (snapshot.source !== 'real' || !snapshot.start || !Array.isArray(snapshot.events) || !snapshot.balances) throw new Error('La fuente financiera no está disponible. Volvé a intentar.');
            setSource(snapshot); setScenarios(history.scenarios || []);
        } catch (error) {
            clearFinancialState();
            setError([401, 403].includes(error.status) ? error.message : 'No se pudo actualizar el corte. La consulta anterior quedó invalidada. Volvé a intentar. ' + error.message);
        }
        finally { setLoading(false); }
    }, [request, clearFinancialState]);
    useEffect(() => { reload(); }, [reload]);
    const kind = view === 'purchase_lot' ? 'purchase_lot' : 'calendar';
    const saved = scenarios.filter(item => item.kind === kind);
    const save = async body => {
        if (loading || !source) throw new Error('Actualizá el corte de Tesorería antes de guardar el escenario.');
        setSaving(true); setMessage('');
        try {
            const result = await request('/scenarios', body);
            if (!result.scenario?.id) throw new Error('No se pudo confirmar el guardado del escenario.');
            setScenarios(items => [result.scenario, ...items.filter(item => item.id !== result.scenario.id)]);
            setMessage('Escenario guardado.');
        } finally { setSaving(false); }
    };
    const recover = async () => {
        if (!selectedId) return;
        setLoadingScenario(true); setError(''); setMessage('');
        try {
            const [result, snapshot] = await Promise.all([request('/scenarios/' + encodeURIComponent(selectedId)), request('/snapshot')]);
            if (!result.scenario || result.scenario.kind !== kind) throw new Error('El escenario seleccionado no corresponde a esta sección.');
            if (snapshot.source !== 'real' || !snapshot.start || !Array.isArray(snapshot.events) || !snapshot.balances) throw new Error('No se pudo confirmar el corte de Tesorería. Volvé a intentar.');
            setSource(snapshot);
            setLoaded(result.scenario); setDraftKey(value => value + 1);
            setMessage('Escenario recuperado con datos actuales de Tesorería. Revisá las fechas estimadas de la propuesta.');
        } catch (error) {
            clearFinancialState();
            setError([401, 403].includes(error.status) ? error.message : 'No se pudo recuperar un corte actualizado. La consulta anterior quedó invalidada. Volvé a intentar. ' + error.message);
        }
        finally { setLoadingScenario(false); }
    };
    if (loading && !source) return <p role="status" className={card + ' text-sm text-crm-fg-muted'}>Consultando saldos, compromisos y stock…</p>;
    return <div className="space-y-4">
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        {loading && <p role="status" className="text-sm text-crm-fg-muted">Actualizando el corte de Tesorería…</p>}
        <div className={card + ' flex flex-wrap items-end gap-2'}>
            <label className="min-w-0 flex-1 text-xs text-crm-fg">Escenario guardado<select aria-label="Escenario guardado" className={field} value={selectedId} onChange={event => setSelectedId(event.target.value)}>
                <option value="">Elegir escenario</option>{saved.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>
            <button type="button" disabled={!selectedId || loadingScenario || loading} className="rounded-lg border border-crm-border px-3 py-2 text-sm font-semibold text-crm-fg disabled:opacity-50" onClick={recover}>{loadingScenario ? 'Recuperando…' : 'Recuperar escenario'}</button>
            <button type="button" className="rounded-lg border border-crm-border px-3 py-2 text-sm font-semibold text-crm-fg" onClick={() => { setLoaded(null); setSelectedId(''); setDraftKey(value => value + 1); setMessage(''); }}>Nuevo escenario</button>
            <button type="button" disabled={loading} className="rounded-lg border border-crm-border px-3 py-2 text-sm font-semibold text-crm-fg disabled:opacity-50" onClick={reload}>Actualizar datos reales</button>
            {!saved.length && <p className="w-full text-xs text-crm-fg-muted">Todavía no hay escenarios guardados para esta sección.</p>}
        </div>
        {message && <p role="status" className="text-sm text-emerald-300">{message}</p>}
        {source && <>
            {!!source.warnings?.length && <details className={card + ' text-sm text-amber-300'} open><summary className="cursor-pointer font-semibold">Datos que requieren revisión</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5">{source.warnings.map((item, index) => <li key={item.code + ':' + index}>{item.message}</li>)}</ul>
            </details>}
            {kind === 'purchase_lot' ? <TreasuryPurchaseLot key={'lot:' + draftKey} source={source} scenario={loaded?.kind === kind ? loaded : null} onSave={save} saving={saving || loading || loadingScenario} />
                : <TreasuryFinancialCalendar key={'calendar:' + draftKey} source={source} savedScenario={loaded?.kind === kind ? loaded : null} onSave={save} saving={saving || loading || loadingScenario} />}
        </>}
    </div>;
}
