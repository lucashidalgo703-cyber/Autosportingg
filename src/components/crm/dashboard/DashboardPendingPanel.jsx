'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, HandCoins, Wrench } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useAdminCrmTasks } from '../../../hooks/useAdminCrmTasks';
import CrmTaskModal from '../agenda/CrmTaskModal';
import { hasPermission, PERMISSIONS } from '../../../utils/adminPermissions';
import CrmCard from '../ui/CrmCard';

const PAGE_SIZE = 30;
const TASK_DEFAULTS = { source: 'agenda', type: 'general', priority: 'media' };
const numberFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const dayFormat = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'
});
const kinds = {
    reclamo: { label: 'Reclamo', open: 'Abrir reclamo', icon: ClipboardList },
    cobro: { label: 'Cobro', open: 'Abrir cobro', icon: HandCoins },
    tarea: { label: 'Tarea de agenda', open: 'Abrir tarea', icon: CalendarDays },
    taller: { label: 'Orden de taller', open: 'Abrir orden', icon: Wrench }
};
const complaintPriorities = { urgent: 'Urgente', high: 'Prioridad alta', medium: 'Prioridad media', low: 'Prioridad baja' };
const filterLabels = { todos: 'Todos', reclamos: 'Reclamos', vehiculos: 'Trabajos de autos', cobros: 'Cobros', agenda: 'Otras tareas' };
const buttonClass = 'rounded-md border border-crm-border p-2 text-crm-fg hover:bg-crm-surface-raised disabled:opacity-40';

function PendingItem({ item, hideAmounts }) {
    // Free-form subjects and notes can include a price as well as a vehicle name.
    const hideTitle = hideAmounts && item.kind !== 'cobro' && /[\d$]|\b(?:ARS|USD|pesos|dólares)\b/i.test(item.title);
    const date = item.dueDate && new Date(item.dueDate + 'T12:00:00Z');
    const displayDate = date && Number.isFinite(date.getTime()) ? dayFormat.format(date) : null;
    const { label, open, icon: Icon } = kinds[item.kind];
    return (
        <Link href={item.href} prefetch={false}
            className="group flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border border-crm-border bg-crm-surface-raised p-4 transition-colors hover:border-crm-fg-subtle focus-visible:outline focus-visible:outline-crm-red sm:p-5">
            <div className="min-w-0 flex-[1_1_18rem]">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-crm-fg-muted">
                    <span className="inline-flex items-center gap-1.5 font-semibold"><Icon size={15} aria-hidden="true" />{label}</span>
                    {item.statusLabel && <span>{item.statusLabel}</span>}
                    {item.kind === 'reclamo' && complaintPriorities[item.priority] && (
                        <span className={item.priority === 'urgent' ? 'font-semibold text-red-400' : ''}>{complaintPriorities[item.priority]}</span>
                    )}
                    {displayDate && <span className={item.overdue ? 'font-semibold text-red-400' : ''}>
                        {item.overdue ? 'Vencido · ' : ''}<time dateTime={item.dueDate}>{displayDate}</time>
                    </span>}
                </div>
                <p className="mt-2 break-words text-lg font-semibold leading-snug tracking-tight text-crm-fg">
                    {hideTitle ? label : item.title}
                </p>
                {!hideAmounts && item.vehicleLabel && <p className="mt-1 break-words text-sm font-medium text-crm-fg">{item.vehicleLabel}</p>}
                {!hideAmounts && item.detail && <p className="mt-1 break-words text-sm text-crm-fg-muted">{item.detail}</p>}
                {!hideAmounts && item.concept && <p className="mt-1 break-words text-xs text-crm-fg-muted">{item.concept}</p>}
            </div>
            <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:flex-col sm:items-end">
                {item.kind === 'cobro' && Number.isFinite(item.amount) && (
                    <span className="text-lg font-semibold tabular-nums text-crm-fg">
                        {hideAmounts ? '••••' : [item.currency, numberFormat.format(item.amount)].filter(Boolean).join(' ')}
                    </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-crm-fg-muted group-hover:text-crm-fg">
                    {open}<ArrowUpRight size={15} aria-hidden="true" />
                </span>
            </div>
        </Link>
    );
}

function PendingFeed({ token, finance, agenda, workshop, complaints, canAddTask, canAddComplaint, vehicleOptions, hideAmounts }) {
    const { createTask } = useAdminCrmTasks();
    const [taskModalOpen, setTaskModalOpen] = useState(false);
    const headingId = useId();
    const [filter, setFilter] = useState('todos');
    const [offset, setOffset] = useState(0);
    const [index, setIndex] = useState(0);
    const [expanded, setExpanded] = useState(false);
    const [revision, setRevision] = useState(0);
    const [result, setResult] = useState(null);
    const touchStart = useRef(null);
    const pageKey = filter + ':' + offset + ':' + revision;

    useEffect(() => {
        let controller;
        async function load() {
            controller?.abort();
            const request = new AbortController();
            controller = request;
            try {
                const query = new URLSearchParams({ filter, offset: String(offset), limit: String(PAGE_SIZE) });
                const response = await fetch('/api/admin/dashboard/pendientes?' + query, {
                    headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal: request.signal
                });
                if (!response.ok) throw new Error('No se pudieron consultar los pendientes.');
                const data = await response.json();
                if (request.signal.aborted) return;
                if (!Array.isArray(data.items) || !Number.isInteger(data.total) || !Number.isInteger(data.overdueCount)) {
                    throw new Error('La respuesta de pendientes está incompleta.');
                }
                if (offset > 0 && offset >= data.total) {
                    setIndex(0);
                    setOffset(Math.floor(Math.max(0, data.total - 1) / PAGE_SIZE) * PAGE_SIZE);
                    return;
                }
                setResult({ pageKey, data });
            } catch {
                if (!request.signal.aborted) setResult({ pageKey, error: 'No se pudieron cargar los pendientes.' });
            }
        }
        load();
        window.addEventListener('focus', load);
        return () => {
            controller?.abort();
            window.removeEventListener('focus', load);
        };
    }, [token, filter, offset, pageKey]);

    const current = result?.pageKey === pageKey ? result : null;
    const feed = current?.data;
    const rows = feed?.items || [];
    const selected = Math.min(index, Math.max(0, rows.length - 1));
    const overdueCount = result?.data?.overdueCount;
    const previous = Boolean(feed && (offset > 0 || (!expanded && selected > 0)));
    const next = Boolean(feed && (feed.hasMore || (!expanded && selected + 1 < rows.length)));

    function move(direction) {
        if (direction > 0 ? !next : !previous) return;
        const newIndex = selected + direction;
        if (!expanded && newIndex >= 0 && newIndex < rows.length) {
            setIndex(newIndex);
            return;
        }
        setOffset(offset + direction * PAGE_SIZE);
        setIndex(!expanded && direction < 0 ? PAGE_SIZE - 1 : 0);
    }

    function changeFilter(value) {
        setFilter(value);
        setOffset(0);
        setIndex(0);
    }

    const filters = ['todos'];
    if (complaints) filters.push('reclamos');
    if (agenda || workshop) filters.push('vehiculos');
    if (finance) filters.push('cobros');
    if (agenda) filters.push('agenda');

    return (
        <CrmCard className="h-full min-w-0">
            <section aria-labelledby={headingId}>
                <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-crm-border pb-4">
                    <div className="flex flex-wrap items-center gap-3">
                        <h2 id={headingId} className="text-xl font-semibold tracking-tight text-crm-fg sm:text-2xl">Seguimiento operativo</h2>
                        {overdueCount !== undefined && <span title="Vencidos en todos tus pendientes" className={'text-xs font-semibold ' + (overdueCount ? 'text-red-400' : 'text-crm-fg-muted')}>
                            {overdueCount} {overdueCount === 1 ? 'vencido' : 'vencidos'}
                        </span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        {canAddComplaint && <Link href="/admin/reclamos?nuevo=1" prefetch={false}
                            className="rounded-md border border-crm-border px-3 py-1.5 text-xs font-semibold text-crm-fg hover:bg-crm-surface-raised">Cargar reclamo</Link>}
                        {canAddTask && <button type="button" className="rounded-md bg-crm-red px-3 py-1.5 text-xs font-semibold text-white"
                            onClick={() => setTaskModalOpen(true)}>Agendar tarea</button>}
                        <button type="button" className="text-sm font-semibold text-crm-fg underline underline-offset-4" aria-expanded={expanded}
                            onClick={() => { setExpanded(!expanded); setIndex(0); }}>
                            {expanded ? 'Ver carrusel' : 'Ver todos'}
                        </button>
                    </div>
                </header>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div role="group" aria-label="Tipo de pendiente" className="flex flex-wrap gap-1">
                        {filters.map(value => (
                            <button key={value} type="button" aria-pressed={filter === value} onClick={() => changeFilter(value)}
                                className={'rounded-md px-3 py-2 text-xs font-semibold ' + (filter === value ? 'bg-crm-fg text-crm-bg' : 'text-crm-fg-muted hover:bg-crm-surface-raised')}>
                                {filterLabels[value]}
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-2">
                        {feed && rows.length > 0 && <span className="text-xs tabular-nums text-crm-fg-muted" aria-live="polite">
                            {expanded ? (offset + 1) + '–' + (offset + rows.length) : offset + selected + 1} de {feed.total}
                        </span>}
                        <button type="button" className={buttonClass} disabled={!previous} onClick={() => move(-1)} aria-label={expanded ? 'Página anterior' : 'Pendiente anterior'}>
                            <ChevronLeft size={16} />
                        </button>
                        <button type="button" className={buttonClass} disabled={!next} onClick={() => move(1)} aria-label={expanded ? 'Página siguiente' : 'Pendiente siguiente'}>
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
                {!current && <p role="status" className="py-6 text-sm text-crm-fg-muted">Cargando pendientes…</p>}
                {current?.error && <div role="alert" className="rounded-lg border border-crm-border p-4 text-sm text-crm-fg">
                    <p>{current.error}</p>
                    <button type="button" className="mt-2 underline" onClick={() => setRevision(value => value + 1)}>Reintentar</button>
                </div>}
                {feed && rows.length === 0 && <p className="rounded-lg border border-dashed border-crm-border p-4 text-sm text-crm-fg-muted">
                    {filter === 'todos' ? 'No hay pendientes en tus módulos.' : 'No hay pendientes para este filtro.'}
                </p>}
                {feed && rows.length > 0 && (expanded ? (
                    <ul className="max-h-[28rem] space-y-2 overflow-y-auto p-1">
                        {rows.map(item => <li key={item.id}><PendingItem item={item} hideAmounts={hideAmounts} /></li>)}
                    </ul>
                ) : (
                    <div role="region" aria-roledescription="carrusel" aria-labelledby={headingId} tabIndex={0} className="touch-pan-y rounded-lg"
                        onKeyDown={event => {
                            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                            event.preventDefault();
                            move(event.key === 'ArrowRight' ? 1 : -1);
                        }}
                        onTouchStart={event => { touchStart.current = event.touches[0]; }}
                        onTouchCancel={() => { touchStart.current = null; }}
                        onTouchEnd={event => {
                            if (!touchStart.current) return;
                            const dx = event.changedTouches[0].clientX - touchStart.current.clientX;
                            const dy = event.changedTouches[0].clientY - touchStart.current.clientY;
                            touchStart.current = null;
                            if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
                        }}>
                        <PendingItem item={rows[selected]} hideAmounts={hideAmounts} />
                    </div>
                ))}
                <nav aria-label="Abrir módulos de pendientes" className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-crm-border pt-3 text-xs font-semibold text-crm-fg-muted">
                    {complaints && <Link href="/admin/reclamos" prefetch={false} className="hover:underline">Ir a Reclamos ↗</Link>}
                    {finance && <Link href="/admin/cuotas" prefetch={false} className="hover:underline">Ir a Cuotas ↗</Link>}
                    {agenda && <Link href="/admin/agenda" prefetch={false} className="hover:underline">Ir a Agenda ↗</Link>}
                    {workshop && <Link href="/admin/taller" prefetch={false} className="hover:underline">Ir a Taller ↗</Link>}
                </nav>
                {taskModalOpen && canAddTask && <CrmTaskModal isOpen defaultData={TASK_DEFAULTS} vehicleOptions={vehicleOptions}
                    onClose={() => setTaskModalOpen(false)}
                    onSave={async taskData => {
                        await createTask(taskData);
                        changeFilter(taskData.vehicleId ? 'vehiculos' : 'todos');
                        setRevision(value => value + 1);
                    }} />}
            </section>
        </CrmCard>
    );
}

export default function DashboardPendingPanel({ user, hideAmounts, stockCars }) {
    const { token } = useAuth();
    const finance = hasPermission(user, PERMISSIONS.FINANZAS_READ);
    const agenda = hasPermission(user, PERMISSIONS.AGENDA_READ);
    const workshop = hasPermission(user, PERMISSIONS.TALLER_READ);
    const complaints = hasPermission(user, PERMISSIONS.RECLAMOS_READ);
    const canAddComplaint = complaints && hasPermission(user, PERMISSIONS.RECLAMOS_WRITE);
    const canAddTask = agenda && hasPermission(user, PERMISSIONS.AGENDA_WRITE);
    const canReadStock = hasPermission(user, PERMISSIONS.STOCK_READ);
    if (!user || !token || !(finance || agenda || workshop || complaints)) return null;
    // Drop items, counters and in-flight requests immediately on session or role changes.
    const sessionKey = [token, user.id || user._id, user.role, finance, agenda, workshop, complaints, canAddTask, canAddComplaint, canReadStock].join(':');
    return <PendingFeed key={sessionKey} token={token} finance={finance} agenda={agenda} workshop={workshop} complaints={complaints} canAddTask={canAddTask} canAddComplaint={canAddComplaint}
        vehicleOptions={canReadStock ? stockCars : undefined} hideAmounts={hideAmounts} />;
}
