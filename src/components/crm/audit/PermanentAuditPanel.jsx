"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
    AlertOctagon,
    AlertTriangle,
    CheckCircle2,
    Clock,
    ExternalLink,
    HelpCircle,
    History,
    RefreshCw,
    ShieldCheck
} from 'lucide-react';
import { canAccessPermanentAudit } from '../../../utils/adminPermissions';

const STATUS_META = {
    sin_incidencias: {
        label: 'Sin incidencias',
        badge: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
        Icon: CheckCircle2
    },
    con_incidencias: {
        label: 'Con incidencias',
        badge: 'border-red-500/50 bg-red-500/15 text-red-300',
        Icon: AlertOctagon
    },
    sin_evaluar: {
        label: 'Sin evaluar',
        badge: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
        Icon: HelpCircle
    },
    ejecucion_incompleta: {
        label: 'Ejecución incompleta',
        badge: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
        Icon: AlertTriangle
    }
};

const TRIGGER_LABELS = {
    manual: 'Manual («Revisar ahora»)',
    post_operacion: 'Automática (post-operación)',
    programada: 'Automática (programada)'
};

const formatDateTime = (iso) => {
    if (!iso) return '—';
    try {
        return new Intl.DateTimeFormat('es-AR', {
            timeZone: 'America/Argentina/Buenos_Aires',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        }).format(new Date(iso));
    } catch {
        return String(iso);
    }
};

function StatusBadge({ status }) {
    const meta = STATUS_META[status] || STATUS_META.sin_evaluar;
    const Icon = meta.Icon;
    return (
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-xs font-bold ${meta.badge}`}>
            <Icon size={13} />
            {meta.label}
        </span>
    );
}

export default function PermanentAuditPanel({ user }) {
    const [state, setState] = useState(null);
    const [loading, setLoading] = useState(true);
    const [running, setRunning] = useState(false);
    const [error, setError] = useState('');
    const [statusTab, setStatusTab] = useState('abierta');
    const [ruleFilter, setRuleFilter] = useState('');

    const allowed = canAccessPermanentAudit(user);

    const loadPersistedState = useCallback(async () => {
        if (!allowed) return;
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        if (!token) return;
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams();
            if (statusTab !== 'todas') params.set('status', statusTab);
            if (ruleFilter) params.set('ruleKey', ruleFilter);
            const qs = params.toString();
            const res = await fetch(`/api/admin/permanent-audit${qs ? `?${qs}` : ''}`, {
                cache: 'no-store',
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || 'No se pudo consultar la auditoría permanente.');
            setState(data);
        } catch (err) {
            setError(err.message || 'Error al cargar auditoría permanente.');
        } finally {
            setLoading(false);
        }
    }, [allowed, statusTab, ruleFilter]);

    useEffect(() => {
        loadPersistedState();
    }, [loadPersistedState]);

    const handleRunNow = async () => {
        if (!allowed || running) return;
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        if (!token) return;
        setRunning(true);
        setError('');
        try {
            const params = new URLSearchParams();
            if (statusTab !== 'todas') params.set('status', statusTab);
            if (ruleFilter) params.set('ruleKey', ruleFilter);
            const qs = params.toString();
            const res = await fetch(`/api/admin/permanent-audit/run${qs ? `?${qs}` : ''}`, {
                method: 'POST',
                cache: 'no-store',
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || 'No se pudo ejecutar la revisión.');
            setState(data);
        } catch (err) {
            setError(err.message || 'Error al ejecutar la revisión.');
        } finally {
            setRunning(false);
        }
    };

    if (!allowed) return null;

    const latestRun = state?.latestRun || null;
    const overallStatus = state?.status || 'sin_evaluar';
    const incidents = Array.isArray(state?.incidents) ? state.incidents : [];
    const ruleSummaries = Array.isArray(latestRun?.ruleSummaries) ? latestRun.ruleSummaries : [];

    return (
        <section
            className="mb-8 rounded-2xl border border-crm-border bg-crm-surface p-5 space-y-5"
            data-testid="permanent-audit-panel"
            aria-label="Auditoría empresarial permanente"
        >
            {/* Encabezado y botón Revisar ahora */}
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 border-b border-crm-border pb-4">
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <ShieldCheck size={20} className="text-crm-red" />
                        <h2 className="text-lg font-bold text-white">Auditoría empresarial permanente</h2>
                        <StatusBadge status={overallStatus} />
                    </div>
                    <p className="text-xs text-crm-fg-muted">
                        Control continuo de integridad sobre operaciones confirmadas (Caja, Stock y Saldos por cobrar).
                        Al abrir esta pantalla solo se leen incidencias persistidas sin releer todo el historial.
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-crm-fg-muted pt-0.5">
                        <span className="inline-flex items-center gap-1">
                            <Clock size={12} />
                            Última revisión:{' '}
                            <strong className="text-crm-fg">
                                {latestRun ? formatDateTime(latestRun.finishedAt) : 'Sin ejecuciones registradas'}
                            </strong>
                        </span>
                        {latestRun && (
                            <span>
                                Origen: <strong className="text-crm-fg">{TRIGGER_LABELS[latestRun.trigger] || latestRun.trigger}</strong>
                                {' · '}Alcance: <strong className="text-crm-fg">{latestRun.scope === 'completa' ? 'Completa' : 'Incremental'}</strong>
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={handleRunNow}
                        disabled={running}
                        data-testid="permanent-audit-run-now"
                        className="inline-flex items-center gap-2 rounded-xl bg-crm-red px-4 py-2.5 text-sm font-bold text-white hover:bg-crm-red-hover transition-colors disabled:opacity-50"
                    >
                        <RefreshCw size={15} className={running ? 'animate-spin' : ''} />
                        <span>{running ? 'Revisando…' : 'Revisar ahora'}</span>
                    </button>
                </div>
            </div>

            {error && (
                <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                    {error}
                </div>
            )}

            {/* Resumen por regla (3 controles v1) */}
            <div className="grid gap-3 md:grid-cols-3" data-testid="permanent-audit-rules">
                {(state?.rulesCatalog || [
                    { key: 'cobro_duplicado_caja', label: 'Cobro duplicado en Caja' },
                    { key: 'unidad_vendida_ofrecida', label: 'Unidad vendida aún ofrecida' },
                    { key: 'saldo_por_cobrar_desactualizado', label: 'Saldo por cobrar desactualizado' }
                ]).map(rule => {
                    const summary = ruleSummaries.find(s => s.ruleKey === rule.key);
                    const rStatus = summary?.status || 'sin_evaluar';
                    return (
                        <article key={rule.key} className="rounded-xl border border-crm-border bg-crm-bg p-3.5 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                                <h3 className="text-xs font-bold uppercase tracking-wide text-white">{rule.label}</h3>
                                <StatusBadge status={rStatus} />
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
                                <div>
                                    <div className="text-crm-fg-muted">Evaluados</div>
                                    <div className="font-bold tabular-nums text-white">{summary ? summary.checkedCount : '—'}</div>
                                </div>
                                <div>
                                    <div className="text-crm-fg-muted">Abiertas</div>
                                    <div className={`font-bold tabular-nums ${(summary?.openIncidentsCount || 0) > 0 ? 'text-red-400' : 'text-emerald-300'}`}>
                                        {summary ? summary.openIncidentsCount : '—'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-crm-fg-muted">Sin evaluar</div>
                                    <div className={`font-bold tabular-nums ${(summary?.unevaluatedCount || 0) > 0 ? 'text-amber-300' : 'text-crm-fg'}`}>
                                        {summary ? summary.unevaluatedCount : '—'}
                                    </div>
                                </div>
                            </div>
                            {summary?.errorMessage && (
                                <p className="text-[11px] text-amber-300">{summary.errorMessage}</p>
                            )}
                            {Array.isArray(summary?.unevaluatedCases) && summary.unevaluatedCases.length > 0 && (
                                <p className="text-[11px] text-amber-200/90">
                                    Sin evaluar ({summary.unevaluatedCases.length}): {summary.unevaluatedCases[0].reason}
                                </p>
                            )}
                        </article>
                    );
                })}
            </div>

            {/* Filtros de incidencias */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                    {[
                        ['abierta', `Abiertas (${state?.summary?.openCount ?? 0})`],
                        ['resuelta', `Resueltas · historial (${state?.summary?.resolvedCount ?? 0})`],
                        ['todas', `Todas (${state?.summary?.totalCount ?? 0})`]
                    ].map(([val, lbl]) => (
                        <button
                            key={val}
                            type="button"
                            onClick={() => setStatusTab(val)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                statusTab === val
                                    ? 'border-crm-red bg-crm-red text-white'
                                    : 'border-crm-border bg-crm-bg text-crm-fg-muted hover:bg-crm-surface-raised'
                            }`}
                        >
                            {lbl}
                        </button>
                    ))}
                </div>
                <select
                    value={ruleFilter}
                    onChange={e => setRuleFilter(e.target.value)}
                    aria-label="Filtrar incidencias por regla"
                    className="rounded-lg border border-crm-border bg-crm-bg px-3 py-1.5 text-xs text-crm-fg"
                >
                    <option value="">Todas las reglas</option>
                    <option value="cobro_duplicado_caja">Cobro duplicado en Caja</option>
                    <option value="unidad_vendida_ofrecida">Unidad vendida aún ofrecida</option>
                    <option value="saldo_por_cobrar_desactualizado">Saldo por cobrar desactualizado</option>
                </select>
            </div>

            {/* Lista de incidencias */}
            {loading && !state ? (
                <p className="text-xs text-crm-fg-muted" role="status">Cargando incidencias persistidas…</p>
            ) : incidents.length === 0 ? (
                <div className="rounded-xl border border-crm-border bg-crm-bg p-6 text-center text-xs text-crm-fg-muted">
                    {!latestRun
                        ? 'Sin evaluar todavía: ejecutá «Revisar ahora» para correr los tres controles sobre operaciones confirmadas.'
                        : statusTab === 'abierta'
                            ? 'No hay incidencias abiertas para el filtro seleccionado.'
                            : 'No hay incidencias registradas para el filtro seleccionado.'}
                </div>
            ) : (
                <div className="space-y-3" data-testid="permanent-audit-incidents">
                    {incidents.map(inc => {
                        const isOpen = inc.status === 'abierta';
                        return (
                            <article
                                key={inc._id}
                                data-incident-rule={inc.ruleKey}
                                data-incident-status={inc.status}
                                className={`rounded-xl border p-4 space-y-3 ${
                                    isOpen
                                        ? 'border-red-500/40 bg-crm-bg'
                                        : 'border-emerald-500/30 bg-crm-bg/70'
                                }`}
                            >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                                isOpen
                                                    ? 'border-red-500/50 bg-red-500/15 text-red-300'
                                                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                            }`}>
                                                {isOpen ? 'Incidencia abierta' : 'Resuelta'}
                                            </span>
                                            <span className="text-xs font-bold text-white">{inc.ruleLabel}</span>
                                            {inc.currency && (
                                                <span className="rounded border border-crm-border bg-crm-surface px-1.5 py-0.5 text-[10px] font-mono text-crm-fg">
                                                    {inc.currency}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                                            <span>{inc.operationLabel}</span>
                                            <Link
                                                href={inc.operationHref || '/admin/auditoria'}
                                                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 underline"
                                            >
                                                Abrir operación
                                                <ExternalLink size={12} />
                                            </Link>
                                        </div>
                                    </div>
                                    <div className="text-right text-[11px] text-crm-fg-muted space-y-0.5">
                                        <div>Revisada: <strong className="text-crm-fg">{formatDateTime(inc.lastCheckedAt)}</strong></div>
                                        <div>Detectada: {formatDateTime(inc.firstDetectedAt)} · {inc.occurrenceCount} {inc.occurrenceCount === 1 ? 'revisión' : 'revisiones'}</div>
                                        {inc.resolvedAt && <div className="text-emerald-300">Resuelta: {formatDateTime(inc.resolvedAt)}</div>}
                                    </div>
                                </div>

                                {/* Esperado vs Observado vs Diferencia */}
                                <div className="grid gap-2 sm:grid-cols-3 text-xs">
                                    <div className="rounded-lg border border-crm-border bg-crm-surface px-3 py-2">
                                        <div className="text-[10px] uppercase tracking-wide text-crm-fg-muted">Valor esperado</div>
                                        <div className="mt-0.5 font-bold tabular-nums text-emerald-300">{inc.expectedLabel}</div>
                                    </div>
                                    <div className="rounded-lg border border-crm-border bg-crm-surface px-3 py-2">
                                        <div className="text-[10px] uppercase tracking-wide text-crm-fg-muted">Valor observado</div>
                                        <div className="mt-0.5 font-bold tabular-nums text-white">{inc.observedLabel}</div>
                                    </div>
                                    <div className="rounded-lg border border-crm-border bg-crm-surface px-3 py-2">
                                        <div className="text-[10px] uppercase tracking-wide text-crm-fg-muted">Diferencia afectada</div>
                                        <div className={`mt-0.5 font-bold tabular-nums ${isOpen ? 'text-red-400' : 'text-emerald-300'}`}>
                                            {inc.differenceLabel}
                                        </div>
                                    </div>
                                </div>

                                {/* Cómo se comprobó la diferencia */}
                                <div className="rounded-lg border border-crm-border/70 bg-crm-surface/60 px-3 py-2 text-xs text-crm-fg">
                                    <strong className="text-white">Cómo se comprobó la diferencia: </strong>
                                    {inc.verificationMethod}
                                </div>

                                {Array.isArray(inc.history) && inc.history.length > 0 && (
                                    <details className="text-[11px] text-crm-fg-muted">
                                        <summary className="cursor-pointer inline-flex items-center gap-1 font-semibold text-crm-fg">
                                            <History size={12} />
                                            Historial de la incidencia ({inc.history.length})
                                        </summary>
                                        <ul className="mt-1.5 space-y-1 pl-4 list-disc">
                                            {inc.history.map((h, idx) => (
                                                <li key={idx}>
                                                    {formatDateTime(h.at)} · <strong>{h.status === 'abierta' ? 'Abierta' : 'Resuelta'}</strong> ({TRIGGER_LABELS[h.trigger] || h.trigger}) — {h.note}
                                                </li>
                                            ))}
                                        </ul>
                                    </details>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}

            <p className="text-[11px] text-crm-fg-muted border-t border-crm-border pt-3">
                La auditoría permanente solo registra incidencias y su historial. Las correcciones de Caja, Stock y Saldos por cobrar se ejecutan únicamente por sus flujos autorizados.
            </p>
        </section>
    );
}
