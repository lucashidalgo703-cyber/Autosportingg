'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Calendar, Clock, Globe, Info, RefreshCw, ShieldCheck } from 'lucide-react';

const SEGMENTS = ['Auto', 'SUV', 'Pickup', 'Utilitario', 'Moto', 'Todos'];
const CONDITIONS = ['Usado', '0km'];
const CURRENCIES = ['ARS', 'USD'];

const inputClass = 'w-full rounded-lg border border-crm-border bg-crm-surface px-2.5 py-1.5 text-sm text-crm-fg';
const fmtNum = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
const fmtMoney = (value, currency = 'ARS') => (
    value === null || value === undefined || !Number.isFinite(Number(value))
        ? '—'
        : `${currency} ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(Number(value))}`
);

export default function PurchaseSeasonalityBlock({
    token,
    treasuryToken,
    defaultEvaluationDate = '',
    defaultSegment = 'Auto',
    defaultCurrency = 'ARS',
    defaultCondition = 'Usado',
    defaultBrand = '',
    defaultModel = '',
    defaultManualDays = ''
}) {
    const [evaluationDate, setEvaluationDate] = useState(defaultEvaluationDate || '');
    const [segment, setSegment] = useState(defaultSegment || 'Auto');
    const [currency, setCurrency] = useState(defaultCurrency || 'ARS');
    const [condition, setCondition] = useState(defaultCondition || 'Usado');
    const [manualDays, setManualDays] = useState(defaultManualDays ? String(defaultManualDays) : '');

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (defaultEvaluationDate && !evaluationDate) setEvaluationDate(defaultEvaluationDate);
    }, [defaultEvaluationDate, evaluationDate]);

    const fetchSeasonality = useCallback(async (overrides = {}) => {
        if (!token || !treasuryToken) return;
        const evalDateVal = overrides.evaluationDate !== undefined ? overrides.evaluationDate : evaluationDate;
        const segVal = overrides.segment !== undefined ? overrides.segment : segment;
        const curVal = overrides.currency !== undefined ? overrides.currency : currency;
        const condVal = overrides.condition !== undefined ? overrides.condition : condition;
        const manualVal = overrides.manualDays !== undefined ? overrides.manualDays : manualDays;

        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams({
                segment: segVal || 'Auto',
                currency: curVal || 'ARS',
                condition: condVal || 'Usado'
            });
            if (evalDateVal) params.set('evaluationDate', evalDateVal);
            if (defaultBrand) params.set('brand', defaultBrand);
            if (defaultModel) params.set('model', defaultModel);
            if (String(manualVal).trim() !== '') params.set('manualRotationDays', String(manualVal).trim());

            const res = await fetch('/api/admin/tesoreria-estrategica/purchase-evaluations/seasonality?' + params.toString(), {
                cache: 'no-store',
                headers: {
                    Authorization: 'Bearer ' + token,
                    'x-treasury-token': treasuryToken
                }
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.message || 'No se pudo consultar la lectura de estacionalidad.');
            setData(json);
            if (!evalDateVal && json.evaluationDate) setEvaluationDate(json.evaluationDate);
        } catch (err) {
            setError(err.message || 'Error al consultar estacionalidad.');
        } finally {
            setLoading(false);
        }
    }, [token, treasuryToken, evaluationDate, segment, currency, condition, manualDays, defaultBrand, defaultModel]);

    useEffect(() => {
        fetchSeasonality();
    }, [token, treasuryToken]);

    const handleSubmit = (event) => {
        event.preventDefault();
        fetchSeasonality();
    };

    return (
        <section
            className="space-y-4 rounded-xl border border-crm-border bg-crm-surface/70 p-4"
            data-testid="purchase-seasonality-block"
            aria-label="Estacionalidad en la evaluación de compra"
        >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-crm-border pb-3">
                <div>
                    <div className="flex items-center gap-2">
                        <Calendar size={16} className="text-purple-400" />
                        <h4 className="text-base font-bold text-white">Estacionalidad y ventana de salida</h4>
                        <span className="rounded-md border border-purple-500/40 bg-purple-500/15 px-2 py-0.5 text-[11px] font-semibold text-purple-200">
                            Solo lectura · Fuera de Caja y Rentabilidad
                        </span>
                    </div>
                    <p className="mt-1 text-xs text-crm-fg-muted">
                        Si tomo este vehículo en la fecha evaluada, ¿en qué período probablemente salga y qué antecedentes reales existen para comprar ahora o esperar?
                    </p>
                </div>
                {data && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                        <ShieldCheck size={13} />
                        Sin quita automática por cambio de año
                    </span>
                )}
            </div>

            {/* Filtros de solo lectura para consultar/probar supuestos */}
            <form onSubmit={handleSubmit} className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6 items-end">
                <label className="grid gap-1 text-xs text-crm-fg-muted">
                    Fecha de evaluación
                    <input
                        className={inputClass}
                        type="date"
                        value={evaluationDate}
                        onChange={e => setEvaluationDate(e.target.value)}
                        aria-label="Fecha de evaluación estacional"
                    />
                </label>
                <label className="grid gap-1 text-xs text-crm-fg-muted">
                    Segmento
                    <select
                        className={inputClass}
                        value={segment}
                        onChange={e => setSegment(e.target.value)}
                        aria-label="Segmento estacional"
                    >
                        {SEGMENTS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                </label>
                <label className="grid gap-1 text-xs text-crm-fg-muted">
                    Condición
                    <select
                        className={inputClass}
                        value={condition}
                        onChange={e => setCondition(e.target.value)}
                        aria-label="Condición estacional"
                    >
                        {CONDITIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                </label>
                <label className="grid gap-1 text-xs text-crm-fg-muted">
                    Moneda comparable
                    <select
                        className={inputClass}
                        value={currency}
                        onChange={e => setCurrency(e.target.value)}
                        aria-label="Moneda comparable estacional"
                    >
                        {CURRENCIES.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                </label>
                <label className="grid gap-1 text-xs text-crm-fg-muted">
                    Plazo manual (supuesto, días)
                    <input
                        className={inputClass}
                        type="number"
                        min={1}
                        max={365}
                        step={1}
                        placeholder="Ej: 30"
                        value={manualDays}
                        onChange={e => setManualDays(e.target.value)}
                        aria-label="Plazo manual supuesto en días"
                    />
                </label>
                <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-lg bg-purple-700 px-3 text-xs font-semibold text-white hover:bg-purple-600 disabled:opacity-50"
                >
                    <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                    {loading ? 'Consultando…' : 'Actualizar lectura'}
                </button>
            </form>

            {error && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}

            {data && (
                <div className="space-y-4">
                    {/* 1. Resumen principal: Ventana, Cerradas, Abiertas y Ciclos */}
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="rounded-lg border border-crm-border bg-crm-bg p-3">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-crm-fg-muted">Salida estimada</div>
                            <div className="mt-1 text-lg font-bold tabular-nums text-white" data-testid="seasonality-exit-date">
                                {data.exitWindow.estimatedExitDateAr || 'Datos insuficientes'}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    data.exitWindow.isManualAssumption
                                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                        : data.exitWindow.status === 'estimado_observado'
                                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                                            : 'bg-slate-500/20 text-slate-300 border border-slate-500/40'
                                }`}>
                                    {data.exitWindow.sourceLabel}
                                </span>
                            </div>
                            {data.exitWindow.windowStartDate && data.exitWindow.windowStartDate !== data.exitWindow.windowEndDate && (
                                <div className="mt-1 text-[11px] text-crm-fg-muted">
                                    Ventana P25–P75: {data.exitWindow.windowStartDateAr} al {data.exitWindow.windowEndDateAr}
                                </div>
                            )}
                            <div className="mt-1 text-[11px] text-crm-fg-muted">
                                Evaluado al {data.evaluationDateAr} · {data.cohort.segment} ({data.cohort.condition} · {data.cohort.currency})
                            </div>
                        </div>

                        <div className="rounded-lg border border-crm-border bg-crm-bg p-3">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-crm-fg-muted">Ventas cerradas (plazo realizado)</div>
                            <div className="mt-1 text-lg font-bold tabular-nums text-white" data-testid="seasonality-closed-count">
                                {data.rotation.closedSalesCount} {data.rotation.closedSalesCount === 1 ? 'venta' : 'ventas'}
                            </div>
                            <div className="mt-1 text-xs text-emerald-300">
                                {data.rotation.medianDaysToSell !== null
                                    ? `Mediana realizada: ${data.rotation.medianDaysToSell} días (rango ${data.rotation.minDaysToSell}–${data.rotation.maxDaysToSell} d)`
                                    : 'Sin mediana histórica suficiente'}
                            </div>
                            <div className="mt-1 text-[11px] text-crm-fg-muted">
                                Período observado: {data.observedPeriod.description}
                            </div>
                        </div>

                        <div className="rounded-lg border border-crm-border bg-crm-bg p-3">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-crm-fg-muted">Unidades aún abiertas</div>
                            <div className="mt-1 text-lg font-bold tabular-nums text-white" data-testid="seasonality-open-count">
                                {data.rotation.openUnitsCount} {data.rotation.openUnitsCount === 1 ? 'unidad' : 'unidades'}
                            </div>
                            <div className="mt-1 text-xs text-blue-300">
                                {data.rotation.openUnitsAging.count > 0
                                    ? `Antigüedad en stock: mediana ${data.rotation.openUnitsAging.medianAgingDays} días (máx. ${data.rotation.openUnitsAging.maxAgingDays} d)`
                                    : 'Sin unidades comparables abiertas a la fecha'}
                            </div>
                            <div className="mt-1 text-[11px] text-crm-fg-muted">
                                Antigüedad en stock ≠ plazo de venta realizado
                            </div>
                        </div>

                        <div className="rounded-lg border border-crm-border bg-crm-bg p-3">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-crm-fg-muted">
                                Evidencia en {data.autosportingHistory.primaryTargetMonthName}
                            </div>
                            <div className="mt-1 text-lg font-bold tabular-nums text-white" data-testid="seasonality-cycles-count">
                                {data.autosportingHistory.comparableCyclesCount}{' '}
                                {data.autosportingHistory.comparableCyclesCount === 1 ? 'ciclo' : 'ciclos'}
                            </div>
                            <div className={`mt-1 text-xs font-semibold ${
                                data.autosportingHistory.canClaimRepeatingPattern
                                    ? 'text-emerald-300'
                                    : 'text-amber-300'
                            }`}>
                                {data.autosportingHistory.targetPeriodEffectStatus === 'indeterminado'
                                    ? `Efecto de ${data.autosportingHistory.primaryTargetMonthName.toLowerCase()} indeterminado`
                                    : data.autosportingHistory.targetPeriodEffectStatus === 'periodo_corto_un_ciclo'
                                        ? 'Período corto (describe lo ocurrido, no repite patrón)'
                                        : 'Evidencia multiciclo comparable'}
                            </div>
                            <div className="mt-1 text-[11px] text-crm-fg-muted">
                                Mínimo para afirmar repetición: {data.autosportingHistory.minCyclesRequired} ciclos
                            </div>
                        </div>
                    </div>

                    {/* 2. Separación estricta: Eventos de calendario vs. Lo observado en AutoSporting */}
                    <div className="grid gap-3 lg:grid-cols-2">
                        <div className="rounded-lg border border-crm-border bg-crm-bg p-3.5 space-y-2" data-testid="seasonality-calendar-events">
                            <div className="flex items-center justify-between gap-2">
                                <h5 className="text-xs font-black uppercase tracking-wider text-white">
                                    1. Eventos de calendario en la ventana
                                </h5>
                                {data.calendarEvents.crossesYearChange && (
                                    <span className="rounded border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                                        Cruce de año visible
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-crm-fg-muted">
                                Referencia estrictamente de calendario. No equivale a desempeño observado ni aplica descuento automático por cambio de año.
                            </p>
                            {data.calendarEvents.events.length === 0 ? (
                                <p className="text-xs text-crm-fg-muted">
                                    La ventana evaluada no cruza cambio de año, vacaciones ni fechas comerciales críticas.
                                </p>
                            ) : (
                                <ul className="space-y-2 text-xs">
                                    {data.calendarEvents.events.map(ev => (
                                        <li key={ev.key} className="rounded-md border border-crm-border bg-crm-surface px-2.5 py-2">
                                            <div className="flex flex-wrap items-center justify-between gap-1">
                                                <strong className="text-white">{ev.label}</strong>
                                                <span className="text-[10px] text-crm-fg-muted">{ev.period}</span>
                                            </div>
                                            <p className="mt-1 text-[11px] text-crm-fg-muted">{ev.note}</p>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <p className="text-[11px] text-emerald-300/90">
                                {data.yearChangeValuationRule.note}
                            </p>
                        </div>

                        <div className="rounded-lg border border-crm-border bg-crm-bg p-3.5 space-y-2.5" data-testid="seasonality-autosporting-history">
                            <h5 className="text-xs font-black uppercase tracking-wider text-white">
                                2. Lo observado en AutoSporting ({data.cohort.segment} · {data.cohort.condition} · {data.cohort.currency})
                            </h5>
                            <p className="text-xs text-crm-fg">{data.autosportingHistory.targetPeriodEffectMessage}</p>

                            {data.autosportingHistory.inventoryConfounding.detected && (
                                <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-200">
                                    <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-300" />
                                    <span>{data.autosportingHistory.inventoryConfounding.message}</span>
                                </div>
                            )}

                            {data.autosportingHistory.monthlySeries.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-[11px]">
                                        <thead>
                                            <tr className="border-b border-crm-border text-crm-fg-muted">
                                                <th className="py-1.5 pr-2">Mes</th>
                                                <th className="py-1.5 px-2 text-right">Cerradas</th>
                                                <th className="py-1.5 px-2 text-right">Disp. stock</th>
                                                <th className="py-1.5 px-2 text-right">Salida</th>
                                                <th className="py-1.5 px-2 text-right">Mediana d.</th>
                                                <th className="py-1.5 pl-2 text-right">Mediana ({data.cohort.currency})</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {data.autosportingHistory.monthlySeries.map(row => (
                                                <tr key={row.monthKey} className="border-b border-crm-border/50">
                                                    <td className="py-1.5 pr-2 font-medium text-white">
                                                        {row.label}
                                                        {row.lowerStockConfounding && (
                                                            <span className="ml-1 text-[10px] text-amber-300" title={row.note}>(menor stock)</span>
                                                        )}
                                                    </td>
                                                    <td className="py-1.5 px-2 text-right tabular-nums text-emerald-300">{row.closedSales}</td>
                                                    <td className="py-1.5 px-2 text-right tabular-nums text-crm-fg">{row.availableUnits}</td>
                                                    <td className="py-1.5 px-2 text-right tabular-nums text-crm-fg-muted">
                                                        {row.turnoverRatePct !== null ? `${fmtNum.format(row.turnoverRatePct)}%` : '—'}
                                                    </td>
                                                    <td className="py-1.5 px-2 text-right tabular-nums text-crm-fg">
                                                        {row.medianDaysToSell !== null ? `${row.medianDaysToSell} d` : '—'}
                                                    </td>
                                                    <td className="py-1.5 pl-2 text-right tabular-nums text-crm-fg">
                                                        {fmtMoney(row.medianSalePrice, row.currency)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <p className="text-xs text-crm-fg-muted">
                                    No hay meses comparables registrados hasta el {data.evaluationDateAr} para este segmento, condición y moneda.
                                </p>
                            )}

                            {/* Detalle de casos cerrados vs unidades abiertas (ej. permuta saliente cerrada + entrante abierta) */}
                            {(data.rotation.closedCases.length > 0 || data.rotation.openUnitsAging.units.length > 0) && (
                                <details className="rounded-md border border-crm-border/70 bg-crm-surface px-2.5 py-2 text-[11px]" open>
                                    <summary className="cursor-pointer font-semibold text-white">
                                        Detalle de casos: {data.rotation.closedSalesCount} {data.rotation.closedSalesCount === 1 ? 'venta cerrada' : 'ventas cerradas'} y {data.rotation.openUnitsCount} {data.rotation.openUnitsCount === 1 ? 'unidad abierta' : 'unidades abiertas'}
                                    </summary>
                                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                        <div>
                                            <div className="font-semibold text-emerald-300">Ventas cerradas (plazo realizado)</div>
                                            <ul className="mt-1 space-y-1 text-crm-fg">
                                                {data.rotation.closedCases.slice(0, 6).map((c, idx) => (
                                                    <li key={c.saleId || idx}>
                                                        {c.label} · vendida {c.saleDateAr} · <strong>{c.daysToSell} d</strong>
                                                        {c.hasTradeIn && <span className="ml-1 text-purple-300">(con permuta)</span>}
                                                    </li>
                                                ))}
                                                {data.rotation.closedCases.length === 0 && <li className="text-crm-fg-muted">Sin ventas cerradas</li>}
                                            </ul>
                                        </div>
                                        <div>
                                            <div className="font-semibold text-blue-300">Unidades abiertas (antigüedad al {data.evaluationDateAr})</div>
                                            <ul className="mt-1 space-y-1 text-crm-fg">
                                                {data.rotation.openUnitsAging.units.slice(0, 6).map((u, idx) => (
                                                    <li key={u.carId || idx}>
                                                        {u.label} · ingreso {u.intakeDateAr} · <strong>{u.agingDays} d en stock</strong>
                                                        {u.isTradeInOrigin && <span className="ml-1 text-amber-300">(entrante de permuta)</span>}
                                                    </li>
                                                ))}
                                                {data.rotation.openUnitsAging.units.length === 0 && <li className="text-crm-fg-muted">Sin unidades abiertas</li>}
                                            </ul>
                                        </div>
                                    </div>
                                </details>
                            )}
                        </div>
                    </div>

                    {/* 3. Indicadores externos fechados (Patentamientos, Usados, Dólar) */}
                    <div className="rounded-lg border border-crm-border bg-crm-bg p-3.5 space-y-2.5" data-testid="seasonality-external-indicators">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                                <Globe size={14} className="text-cyan-400" />
                                <h5 className="text-xs font-black uppercase tracking-wider text-white">
                                    3. Indicadores externos fechados al {data.evaluationDateAr}
                                </h5>
                            </div>
                            <span className="text-[11px] text-crm-fg-muted">
                                {data.externalContext.historicalFxRule}
                            </span>
                        </div>

                        {data.externalContext.activeIndicators.length > 0 ? (
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {data.externalContext.activeIndicators.map((ind, idx) => (
                                    <article key={`${ind.key}-${idx}`} className="rounded-md border border-crm-border bg-crm-surface p-2.5 text-xs space-y-1">
                                        <div className="flex flex-wrap items-center justify-between gap-1">
                                            <strong className="text-white">{ind.label}</strong>
                                            <span className="rounded border border-cyan-500/40 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                                                {ind.geographicScope}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap gap-1 text-[10px]">
                                            <span className="rounded border border-crm-border bg-crm-bg px-1.5 py-0.5 text-crm-fg">
                                                {ind.vehicleSegmentLabel}
                                            </span>
                                            <span className="rounded border border-crm-border bg-crm-bg px-1.5 py-0.5 text-crm-fg-muted">
                                                Publicado: {ind.publishedAtAr}
                                            </span>
                                            {ind.referencePeriod && (
                                                <span className="rounded border border-crm-border bg-crm-bg px-1.5 py-0.5 text-crm-fg-muted">
                                                    Período: {ind.referencePeriod}
                                                </span>
                                            )}
                                        </div>
                                        <div className="font-semibold text-white">
                                            {ind.summary || `${ind.value ?? '—'} ${ind.unit}`.trim()}
                                        </div>
                                        <div className="text-[10px] text-crm-fg-muted">
                                            Fuente: {ind.source} · {ind.geographicNotice}
                                        </div>
                                        {ind.segmentNotice && (
                                            <div className="text-[10px] text-amber-300">{ind.segmentNotice}</div>
                                        )}
                                    </article>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-crm-fg-muted">
                                No hay series externas fechadas disponibles al {data.evaluationDateAr}; se omite su efecto en la lectura.
                            </p>
                        )}

                        {data.externalContext.excludedFutureIndicators.length > 0 && (
                            <div className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
                                <strong>Indicadores excluidos por fecha de publicación posterior al {data.evaluationDateAr}:</strong>
                                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                                    {data.externalContext.excludedFutureIndicators.map((ex, i) => (
                                        <li key={i}>
                                            {ex.label} ({ex.source}, alcance {ex.geographicScope}): {ex.exclusionReason}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {data.externalContext.missingSeries.length > 0 && (
                            <div className="text-[11px] text-crm-fg-muted">
                                <strong className="text-crm-fg">Series faltantes (efecto omitido):</strong>{' '}
                                {data.externalContext.missingSeries.map(m => m.label).join(' · ')}.
                            </div>
                        )}
                    </div>

                    {/* 4. ¿Comprar hoy o esperar? y conclusiones que admite el historial */}
                    <div
                        className={`rounded-lg border p-3.5 text-xs space-y-2 ${
                            data.buyNowVsWait.canCompare
                                ? 'border-emerald-500/40 bg-emerald-500/10'
                                : 'border-purple-500/35 bg-purple-500/10'
                        }`}
                        data-testid="seasonality-buy-vs-wait"
                    >
                        <div className="flex items-center gap-1.5 font-bold text-white">
                            {data.buyNowVsWait.canCompare ? <Clock size={14} className="text-emerald-300" /> : <Info size={14} className="text-purple-300" />}
                            <span>¿Comprar hoy o esperar?</span>
                        </div>
                        <p className="text-crm-fg font-medium">{data.buyNowVsWait.summarySentence}</p>
                        {data.buyNowVsWait.supportingAssumption && (
                            <p className="text-[11px] text-emerald-200">{data.buyNowVsWait.supportingAssumption}</p>
                        )}
                        {data.buyNowVsWait.blockingReasons.length > 0 && (
                            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-crm-fg-muted">
                                {data.buyNowVsWait.blockingReasons.map((r, idx) => <li key={idx}>{r}</li>)}
                            </ul>
                        )}
                        <div className="grid gap-2 pt-2 border-t border-crm-border/60 sm:grid-cols-2 text-[11px]">
                            <div>
                                <div className="font-semibold text-emerald-300">Qué admite concluir este historial</div>
                                <ul className="mt-1 list-disc pl-4 space-y-0.5 text-crm-fg">
                                    {data.admissibleConclusions.supported.map((item, i) => <li key={i}>{item}</li>)}
                                </ul>
                            </div>
                            <div>
                                <div className="font-semibold text-amber-300">Qué NO autoriza concluir</div>
                                <ul className="mt-1 list-disc pl-4 space-y-0.5 text-crm-fg-muted">
                                    {data.admissibleConclusions.notSupported.map((item, i) => <li key={i}>{item}</li>)}
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
