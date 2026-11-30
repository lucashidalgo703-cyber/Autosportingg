'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, Truck } from 'lucide-react';
import { atlasFinancialCalendar, simulatePurchaseLot } from '../../../services/atlasFinancialPlanning';
import { dateAt } from '../../../services/financialPilotLiquidity';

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
const saleLabels = { conservative: 'Conservadora', base: 'Base', favorable: 'Favorable' };
const flags = { fictitious: 'Datos ficticios', verified: 'Fuente conciliada' };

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

const status = result => result.floorDeficit == null ? 'Liquidez sin confirmar' : result.floorDeficit > 0 ? 'Por debajo del piso' : 'Respeta el piso';

export function TreasuryPurchaseLot({ source }) {
    const [excluded, setExcluded] = useState([]);
    const [discount, setDiscount] = useState('0');
    const [ownShare, setOwnShare] = useState('100');
    const [costs, setCosts] = useState(() => source.sharedCosts.map(cost => ({ ...cost, raw: String(cost.amount / 100) })));
    const [quoteCase, setQuoteCase] = useState('base');
    const [comparison, setComparison] = useState('full');
    const [includeObligations, setIncludeObligations] = useState(false);
    const result = useMemo(() => {
        try {
            const ids = source.vehicles.map(unit => unit.id);
            const subset = ids.filter(id => !excluded.includes(id));
            const terms = { ARS: { discount: amountInput(discount), sharedCosts: costs.map(({ method, raw }) => ({ method, amount: amountInput(raw) })) } };
            return { items: simulatePurchaseLot({
                vehicles: source.vehicles.map(unit => ({ ...unit, ownBasisPoints: Math.round(Number(ownShare) * 100) })),
                combinations: [{ id: 'full', unitIds: ids, terms },
                    ...(subset.length && subset.length < ids.length ? [{ id: 'partial', unitIds: subset, terms }] : [])],
                balances: source.balances, start: source.start, obligations: includeObligations ? source.events : []
            }) };
        } catch (error) { return { error: error.message }; }
    }, [source, excluded, discount, ownShare, costs, includeObligations]);
    const active = result.items?.find(item => item.id === comparison) || result.items?.[0];
    const summaries = Object.entries(active?.currencies || {});
    const toggle = id => setExcluded(values => values.includes(id) ? values.filter(item => item !== id) : [...values, id]);
    return <section aria-label="Compra por lote" className="space-y-4 text-crm-fg">
        <Header title="Compra por Lote" icon={Truck} source={source.source} />
        <p className="text-sm text-crm-fg-muted">{source.provider} · {source.location} · Propuesta del {date(source.start)}. Simulación con pago inicial al contado.</p>
        <div className="grid gap-3 xl:grid-cols-[1.2fr_1fr]">
            <fieldset className={card}>
                <legend className="px-1 text-sm font-semibold">Unidades de la compra parcial</legend>
                <div className="space-y-2">{source.vehicles.map(unit => <label key={unit.id} className="flex items-start gap-2 rounded-lg border border-crm-border p-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={!excluded.includes(unit.id)} onChange={() => toggle(unit.id)} />
                    <span><strong>{unit.name}</strong>{' '}· {money(unit.negotiated, unit.currency)} · {unit.rotation ?? '—'} días de rotación estimada</span>
                </label>)}</div>
                {!excluded.length && <p className="mt-2 text-xs text-crm-fg-muted">Desmarcá una unidad para comparar una compra parcial con el lote completo.</p>}
                {excluded.length === source.vehicles.length && <p className="mt-2 text-xs text-amber-300">Marcá al menos una unidad para la compra parcial.</p>}
            </fieldset>
            <div className={card + ' grid gap-2 sm:grid-cols-2'}>
                <label className="text-xs">Descuento global (ARS)<input type="number" min="0" step="0.01" className={field} value={discount} onChange={e => setDiscount(e.target.value)} /></label>
                <label className="text-xs">Participación propia (%)<input type="number" min="0" max="100" step="0.01" className={field} value={ownShare} onChange={e => setOwnShare(e.target.value)} /></label>
                {costs.map((cost, index) => <div key={cost.label} className="space-y-1">
                    <label className="block text-xs">{cost.label} (ARS)<input type="number" min="0" step="0.01" className={field} value={cost.raw} onChange={e => {
                        const raw = e.target.value; setCosts(items => items.map((item, i) => i === index ? { ...item, raw } : item));
                    }} /></label>
                    <label className="block text-xs">Reparto de {cost.label.toLowerCase()}<select className={field} value={cost.method} onChange={e => {
                        const method = e.target.value; setCosts(items => items.map((item, i) => i === index ? { ...item, method } : item));
                    }}><option value="equal">Por unidad</option><option value="value">Proporcional a adquisición</option></select></label>
                </div>)}
                <label className="sm:col-span-2 text-sm"><input type="checkbox" checked={includeObligations} onChange={e => setIncludeObligations(e.target.checked)} /> Incluir compromisos del calendario ficticio</label>
            </div>
        </div>
        {result.error && <p role="alert" className="text-sm text-rose-300">{result.error}</p>}
        {!!result.items?.length && <>
            <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-xs">Combinación<select className={field} value={active.id} onChange={e => setComparison(e.target.value)}>
                    {result.items.map(item => <option key={item.id} value={item.id}>{item.id === 'full' ? 'Lote completo' : 'Compra parcial'}</option>)}
                </select></label>
                <label className="text-xs">Venta estimada<select className={field} value={quoteCase} onChange={e => setQuoteCase(e.target.value)}>
                    {Object.entries(saleLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select></label>
            </div>
            {summaries.map(([currency, item]) => <div key={currency} className="space-y-3">
                <Numbers entries={[
                    ['Adquisición', money(item.acquisition, currency)], ['Gastos directos y compartidos', money(item.additionalCosts, currency)],
                    ['Inversión puesta en Comodoro', money(item.landed, currency)], ['Venta estimada', money(item.results[quoteCase]?.sales, currency)],
                    ['Resultado potencial', money(item.results[quoteCase]?.profit, currency)], ['Capital propio', money(item.own, currency)], ['Capital de socios', money(item.partner, currency)],
                    ['Caja inicial', money(item.openingLiquidity, currency)], ['Caja tras el pago inicial', money(item.remainingLiquidity, currency)],
                    ['Piso de liquidez', money(item.minimumFloor, currency)], ['Obligaciones previstas', money(item.obligations, currency)],
                    ['Capacidad sobre el piso', money(item.remainingCapacity, currency)]
                ]} />
                <p role="status" className={'flex items-center gap-2 text-sm font-semibold ' + (item.floorDeficit > 0 ? 'text-amber-300' : 'text-crm-fg')}>
                    {item.floorDeficit > 0 && <AlertTriangle size={16} />}{status(item)}
                    {item.floorDeficit > 0 && ' por ' + money(item.floorDeficit, currency)}
                </p>
                <p className="text-sm text-crm-fg-muted">Margen sobre costo {percent(item.results[quoteCase]?.marginOnCost)} · sobre venta {percent(item.results[quoteCase]?.marginOnSales)}</p>
                <details className={card}><summary className="cursor-pointer text-sm font-semibold">Costo y participación por unidad</summary>
                    <ul className="mt-2 space-y-1 text-sm">{item.position.map(unit => <li key={unit.id}>{source.vehicles.find(v => v.id === unit.id)?.name} · costo {money(unit.landed, currency)} · capital propio {money(unit.own, currency)} · socios {money(unit.partner, currency)}</li>)}</ul>
                </details>
            </div>)}
            {result.items.length > 1 && <div className={card + ' overflow-x-auto'}>
                <table className="w-full whitespace-nowrap text-left text-sm">
                    <caption className="mb-2 text-left font-semibold">Comparación de combinaciones</caption>
                    <thead><tr>{['Combinación', 'Moneda', 'Inversión', 'Resultado potencial', 'Déficit', 'Mayor plazo'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
                    <tbody>{result.items.flatMap(item => Object.entries(item.currencies).map(([currency, row]) => <tr key={item.id + currency} className="border-t border-crm-border">
                        <td className="p-2">{item.id === 'full' ? 'Lote completo' : 'Compra parcial'}</td><td className="p-2">{currency}</td>
                        <td className="p-2">{money(row.landed, currency)}</td><td className="p-2">{money(row.results[quoteCase]?.profit, currency)}</td>
                        <td className="p-2">{money(row.floorDeficit, currency)}</td><td className="p-2">{row.slowestRotation == null ? '—' : row.slowestRotation + ' días'}</td>
                    </tr>))}</tbody>
                </table>
            </div>}
        </>}
    </section>;
}

function periodKey(value, view) {
    if (view === 'month') return value.slice(0, 7);
    if (view !== 'week') return value;
    const day = new Date(value + 'T12:00:00Z').getUTCDay();
    return dateAt(value, -((day + 6) % 7));
}

export function TreasuryFinancialCalendar({ source }) {
    const [currency, setCurrency] = useState('ARS');
    const [scenario, setScenario] = useState('base');
    const [horizon, setHorizon] = useState(30);
    const [view, setView] = useState('upcoming');
    const [category, setCategory] = useState('');
    const [eventStatus, setEventStatus] = useState('');
    const [delay, setDelay] = useState('7');
    const [extra, setExtra] = useState('0');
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
        label: eventSources.get(event.id)?.label || 'Egreso adicional de estrés',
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
        <p className="text-sm text-crm-fg-muted">Corte al {date(source.start)}. Los cobros parciales ya registrados se descuentan de los vencimientos futuros.</p>
        <div className={card + ' grid gap-2 sm:grid-cols-2 lg:grid-cols-3'}>
            <label className="text-xs">Moneda<select className={field} value={currency} onChange={e => setCurrency(e.target.value)}><option>ARS</option><option>USD</option></select></label>
            <label className="text-xs">Escenario<select className={field} value={scenario} onChange={e => setScenario(e.target.value)}>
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
    </section>;
}
