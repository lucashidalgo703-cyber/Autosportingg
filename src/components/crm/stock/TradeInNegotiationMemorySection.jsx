"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Clock, RefreshCw, Save, TrendingDown, TrendingUp } from 'lucide-react';
import CrmButton from '../ui/CrmButton';
import styles from './StockNegotiationPanel.module.css';

const endpoint = '/api/admin/stock/negotiation';

const DECISION_OPTIONS = [
    ['aceptar_oferta', 'Aceptar oferta recibida'],
    ['contraofertar_minima', 'Contraofertar diferencia mínima'],
    ['contraofertar_ideal', 'Contraofertar diferencia ideal'],
    ['contraofertar_personalizada', 'Contraofertar diferencia personalizada'],
    ['rechazar_permuta', 'Rechazar permuta']
];

const finite = value => value !== null && value !== undefined && Number.isFinite(Number(value));
const money = (value, currency = 'ARS', { signed = false } = {}) => {
    if (!finite(value)) return 'Pendiente';
    const num = Number(value);
    const abs = Math.abs(num);
    const sign = signed ? (num > 0 ? '+' : num < 0 ? '-' : '') : (num < 0 ? '-' : '');
    const prefix = currency === 'USD' ? 'USD ' : '$ ';
    return `${sign}${prefix}${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(abs)}`;
};

const formatDateAr = iso => {
    if (!iso) return '—';
    const p = String(iso).slice(0, 10).split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
};

function buildSeenProjection(simulationResult, decision) {
    if (!simulationResult) return null;
    let chosenDifference = simulationResult.offer?.offeredDifference ?? null;
    let chosenTradeInValue = simulationResult.offer?.offeredTradeInValue ?? null;
    let projectedWheelTotalProfit = simulationResult.offer?.wheelTotalNetProfit ?? null;
    let projectedWheelOwnProfit = simulationResult.offer?.wheelOwnNetProfit ?? null;
    let projectedCashAtClose = simulationResult.offer?.cashAtClose ?? null;

    if (decision === 'contraofertar_minima' && simulationResult.counteroffers?.minimum?.status === 'ready') {
        const minCo = simulationResult.counteroffers.minimum;
        chosenDifference = minCo.difference;
        chosenTradeInValue = minCo.newTradeInValue;
        projectedWheelTotalProfit = minCo.wheelTotalNetProfit;
        projectedWheelOwnProfit = minCo.wheelOwnNetProfit;
        projectedCashAtClose = minCo.cashAtClose;
    } else if (decision === 'contraofertar_ideal' && simulationResult.counteroffers?.ideal?.status === 'ready') {
        const idealCo = simulationResult.counteroffers.ideal;
        chosenDifference = idealCo.difference;
        chosenTradeInValue = idealCo.newTradeInValue;
        projectedWheelTotalProfit = idealCo.wheelTotalNetProfit;
        projectedWheelOwnProfit = idealCo.wheelOwnNetProfit;
        projectedCashAtClose = idealCo.cashAtClose;
    } else if (decision === 'rechazar_permuta') {
        chosenDifference = null;
        chosenTradeInValue = null;
    }

    return {
        outgoingTotalHistoricalCost: simulationResult.outgoing?.totalHistoricalCost ?? null,
        outgoingAgreedPrice: simulationResult.outgoing?.agreedPrice ?? null,
        chosenDifference,
        chosenTradeInValue,
        minDifference: simulationResult.counteroffers?.minimum?.status === 'ready' ? simulationResult.counteroffers.minimum.difference : null,
        idealDifference: simulationResult.counteroffers?.ideal?.status === 'ready' ? simulationResult.counteroffers.ideal.difference : null,
        projectedWheelTotalProfit,
        projectedWheelOwnProfit,
        projectedCashAtClose
    };
}

export default function TradeInNegotiationMemorySection({
    row,
    token,
    currency,
    incomingVehicleType,
    outgoingValue,
    incomingResaleGross,
    lastSimulationPayload,
    simulationResult
}) {
    const [precedents, setPrecedents] = useState([]);
    const [loadingMemory, setLoadingMemory] = useState(false);
    const [memoryError, setMemoryError] = useState('');

    // Form para guardar la decisión y su motivo
    const [decision, setDecision] = useState('contraofertar_ideal');
    const [customDiff, setCustomDiff] = useState('');
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState('');
    const [saveError, setSaveError] = useState('');
    const [reconfirmState, setReconfirmState] = useState(null);
    const submissionKeyRef = useRef('');

    useEffect(() => {
        submissionKeyRef.current = '';
        setReconfirmState(null);
    }, [decision, customDiff, reason, lastSimulationPayload, simulationResult]);

    const loadComparables = useCallback(async () => {
        if (!token || !row?.id) return;
        setLoadingMemory(true);
        setMemoryError('');
        try {
            const params = new URLSearchParams({
                currency: currency || 'ARS',
                outgoingVehicleType: row.vehicleType || '',
                incomingVehicleType: incomingVehicleType || 'Auto',
                outgoingBrand: row.brand || '',
                excludeCarId: row.id,
                limit: '5'
            });
            if (finite(outgoingValue) && Number(outgoingValue) > 0) params.set('outgoingValue', String(outgoingValue));
            if (finite(incomingResaleGross) && Number(incomingResaleGross) > 0) params.set('incomingResaleGross', String(incomingResaleGross));

            const res = await fetch(`${endpoint}/memory/comparables?${params.toString()}`, {
                cache: 'no-store',
                credentials: 'same-origin',
                referrerPolicy: 'no-referrer',
                headers: { Authorization: 'Bearer ' + token }
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || 'No se pudieron consultar antecedentes comparables.');
            setPrecedents(Array.isArray(data.precedents) ? data.precedents : []);
        } catch (err) {
            setMemoryError(err.message || 'Error al consultar memoria empresarial.');
        } finally {
            setLoadingMemory(false);
        }
    }, [token, row?.id, row?.vehicleType, row?.brand, currency, incomingVehicleType, outgoingValue, incomingResaleGross]);

    useEffect(() => {
        loadComparables();
    }, [loadComparables]);

    const submitDecision = async (overrideSeenProjection = null) => {
        if (saving || !lastSimulationPayload) return;
        const cleanReason = reason.trim();
        if (cleanReason.length < 3) {
            setSaveError('Explicá brevemente por qué tomás esta decisión (mínimo 3 caracteres).');
            return;
        }
        if (!submissionKeyRef.current) {
            submissionKeyRef.current = `mem-${row.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        }
        setSaving(true);
        setSaveError('');
        setSaveMessage('');
        try {
            const seenProjection = overrideSeenProjection || buildSeenProjection(simulationResult, decision);
            const body = {
                decision,
                reason: cleanReason,
                idempotencyKey: submissionKeyRef.current,
                simulationInput: lastSimulationPayload,
                ...(seenProjection && decision !== 'contraofertar_personalizada' ? { seenProjection } : {}),
                ...(decision === 'contraofertar_personalizada' && customDiff.trim() !== ''
                    ? { chosenDifference: Number(customDiff.replace(',', '.')) }
                    : {})
            };
            const res = await fetch(`${endpoint}/${encodeURIComponent(row.id)}/memory`, {
                method: 'POST',
                cache: 'no-store',
                credentials: 'same-origin',
                referrerPolicy: 'no-referrer',
                headers: {
                    Authorization: 'Bearer ' + token,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(body)
            });
            const data = await res.json().catch(() => ({}));
            if (res.status === 409 && data.requiresReconfirmation) {
                setReconfirmState({
                    message: data.message,
                    currency: data.currency || currency,
                    changes: Array.isArray(data.changes) ? data.changes : [],
                    currentProjection: data.currentProjection || null
                });
                return;
            }
            if (!res.ok) throw new Error(data.message || 'No se pudo guardar la decisión en memoria.');
            setReconfirmState(null);
            submissionKeyRef.current = '';
            setSaveMessage(
                data.deduplicated
                    ? `Esta decisión (${data.decisionLabel}) ya estaba registrada; no se duplicó.`
                    : `Decisión guardada (${data.decisionLabel}) con proyección original inmutable. Cuando cierre la operación se vinculará su resultado real.`
            );
            setReason('');
            await loadComparables();
        } catch (err) {
            setSaveError(err.message || 'Error al guardar la decisión.');
        } finally {
            setSaving(false);
        }
    };

    const handleSaveDecision = async event => {
        event.preventDefault();
        await submitDecision(null);
    };

    return (
        <div className="mt-3 flex flex-col gap-3" data-testid="tradein-business-memory">
            {/* Antecedentes comparables al abrir la permuta */}
            <div className="rounded-xl border border-crm-border bg-crm-bg p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
                        <BookOpen size={14} className="text-blue-400" />
                        <span>Memoria empresarial · Casos parecidos</span>
                    </div>
                    <button
                        type="button"
                        onClick={loadComparables}
                        disabled={loadingMemory}
                        className="inline-flex items-center gap-1 rounded-md border border-crm-border bg-crm-surface px-2 py-1 text-[11px] font-semibold text-crm-fg hover:bg-crm-surface-raised disabled:opacity-50"
                    >
                        <RefreshCw size={11} className={loadingMemory ? 'animate-spin' : ''} />
                        Actualizar antecedentes
                    </button>
                </div>

                {memoryError && <p className="mb-0 mt-2 text-xs text-red-300">{memoryError}</p>}

                {!loadingMemory && !memoryError && precedents.length === 0 && (
                    <p className="mb-0 mt-2 text-xs text-crm-fg-muted">
                        Todavía no hay decisiones de permuta comparables guardadas en {currency}. Al registrar una decisión abajo, quedará disponible como antecedente y se vinculará con el resultado real cuando cierre la rueda.
                    </p>
                )}

                {precedents.length > 0 && (
                    <div className="mt-2.5 flex flex-col gap-2">
                        {precedents.map(item => {
                            const closed = item.outcome?.status === 'cerrada_completa';
                            const partial = item.outcome?.status === 'parcial_tramo_1';
                            const variance = item.outcome?.varianceOwnProfit;
                            return (
                                <article
                                    key={item.id}
                                    data-memory-precedent={item.id}
                                    className="rounded-lg border border-crm-border bg-crm-surface p-3 text-xs"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div>
                                            <strong className="text-white">
                                                {[item.outgoing?.brand, item.outgoing?.model, item.outgoing?.year].filter(Boolean).join(' ') || 'Unidad saliente'}
                                                {' → '}
                                                {item.incoming?.vehicleLabel || item.incoming?.vehicleType || 'Permuta'}
                                            </strong>
                                            <div className="mt-0.5 text-[11px] text-crm-fg-muted">
                                                {formatDateAr(item.date)} · Decisión: <strong className="text-crm-fg">{item.decisionLabel}</strong>
                                            </div>
                                        </div>
                                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                                            closed
                                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                                : partial
                                                    ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                                                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                                        }`}>
                                            {item.outcome?.statusLabel}
                                        </span>
                                    </div>

                                    <p className="mb-0 mt-1.5 text-[11px] text-crm-fg">
                                        <strong>Motivo:</strong> {item.reason}
                                    </p>

                                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
                                        <div className="rounded-md border border-crm-border bg-crm-bg px-2.5 py-1.5">
                                            <div className="text-[10px] text-crm-fg-muted">Proyección original</div>
                                            <div className="font-bold tabular-nums text-white">
                                                Ganancia propia: {money(item.originalProjection?.projectedWheelOwnProfit, item.currency)}
                                            </div>
                                            <div className="text-[10px] text-crm-fg-muted">
                                                Dif. elegida: {money(item.chosenDifference ?? item.originalProjection?.offeredDifference, item.currency)}
                                            </div>
                                        </div>
                                        <div className="rounded-md border border-crm-border bg-crm-bg px-2.5 py-1.5">
                                            <div className="text-[10px] text-crm-fg-muted">Resultado real de la rueda</div>
                                            <div className="font-bold tabular-nums text-emerald-300">
                                                {closed
                                                    ? money(item.outcome?.actualWheelOwnProfit, item.currency)
                                                    : partial
                                                        ? `Tramo 1: ${money(item.outcome?.actualLeg1OwnProfit, item.currency)} (entrante en stock)`
                                                        : 'Sin resultado monetario'}
                                            </div>
                                            {closed && finite(item.outcome?.actualTotalWheelDays) && (
                                                <div className="inline-flex items-center gap-1 text-[10px] text-crm-fg-muted">
                                                    <Clock size={10} />
                                                    Rueda completa en {item.outcome.actualTotalWheelDays} días
                                                </div>
                                            )}
                                        </div>
                                        <div className="rounded-md border border-crm-border bg-crm-bg px-2.5 py-1.5">
                                            <div className="text-[10px] text-crm-fg-muted">Desvío (Real − Proyectado)</div>
                                            <div className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                                                finite(variance)
                                                    ? (Number(variance) >= 0 ? 'text-emerald-300' : 'text-red-300')
                                                    : 'text-crm-fg-muted'
                                            }`}>
                                                {finite(variance) && (Number(variance) >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />)}
                                                {finite(variance) ? money(variance, item.currency, { signed: true }) : 'Sin cierre completo'}
                                            </div>
                                        </div>
                                    </div>

                                    {Array.isArray(item.matchReasons) && item.matchReasons.length > 0 && (
                                        <div className="mt-1.5 text-[10px] text-crm-fg-subtle">
                                            Coincidencia: {item.matchReasons.join(' · ')}
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Guardar decisión y motivo con proyección original inmutable */}
            {simulationResult && lastSimulationPayload && (
                <form
                    onSubmit={handleSaveDecision}
                    className="rounded-xl border border-crm-border bg-crm-bg p-3.5 flex flex-col gap-2.5"
                    data-testid="tradein-save-decision-form"
                >
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
                        <Save size={14} className="text-emerald-400" />
                        <span>Registrar decisión y motivo en Memoria empresarial</span>
                    </div>
                    <p className="m-0 text-[11px] text-crm-fg-muted">
                        Guarda la proyección original calculada en el servidor junto con tu decisión y motivo, sin modificar el stock ni precios. Si un precio o gasto cambió desde tu simulación, se mostrará el nuevo importe para reconfirmar.
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                            Decisión tomada
                            <select
                                className={styles.input}
                                value={decision}
                                onChange={e => setDecision(e.target.value)}
                                disabled={saving}
                            >
                                {DECISION_OPTIONS.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
                            </select>
                        </label>
                        {decision === 'contraofertar_personalizada' && (
                            <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                                Diferencia contraofertada ({currency})
                                <input
                                    className={styles.input}
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="Ej: 8500000"
                                    value={customDiff}
                                    onChange={e => setCustomDiff(e.target.value)}
                                    disabled={saving}
                                />
                            </label>
                        )}
                    </div>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Motivo de la decisión (por qué decidimos esto) *
                        <textarea
                            className={styles.input}
                            rows={2}
                            placeholder="Ej: Aceptamos $8,5M de diferencia porque el Corolla rota en menos de 30 días y libera liquidez antes de fin de mes."
                            value={reason}
                            onChange={e => { setReason(e.target.value); setSaveError(''); }}
                            disabled={saving}
                            required
                        />
                    </label>

                    {reconfirmState && (
                        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-xs text-amber-100" role="alert" data-testid="tradein-reconfirm-box">
                            <div className="flex items-center gap-1.5 font-bold text-amber-300">
                                <AlertTriangle size={14} />
                                <span>Los importes cambiaron antes de confirmar</span>
                            </div>
                            <p className="mb-1.5 mt-1 text-[11px]">{reconfirmState.message}</p>
                            {reconfirmState.changes.length > 0 && (
                                <ul className="mb-2 mt-1 list-disc space-y-0.5 pl-4 text-[11px]">
                                    {reconfirmState.changes.map(ch => (
                                        <li key={ch.field}>
                                            <strong>{ch.label}:</strong>{' '}
                                            antes {money(ch.previousValue, reconfirmState.currency)} → ahora{' '}
                                            <strong>{money(ch.currentValue, reconfirmState.currency)}</strong>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <div className="flex flex-wrap gap-2">
                                <CrmButton
                                    type="button"
                                    disabled={saving}
                                    onClick={() => submitDecision(reconfirmState.currentProjection)}
                                >
                                    {saving ? 'Reconfirmando…' : 'Reconfirmar y guardar con los nuevos importes'}
                                </CrmButton>
                                <button
                                    type="button"
                                    onClick={() => setReconfirmState(null)}
                                    className="rounded-md border border-crm-border px-2.5 py-1 text-[11px] font-semibold text-crm-fg hover:bg-crm-surface"
                                >
                                    Cancelar
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="flex items-center gap-2">
                        <CrmButton type="submit" disabled={saving || reason.trim().length < 3}>
                            {saving ? 'Guardando decisión…' : 'Guardar decisión en memoria'}
                        </CrmButton>
                    </div>
                    {saveError && <p className="m-0 text-xs text-red-300" role="alert">{saveError}</p>}
                    {saveMessage && (
                        <p className="m-0 flex items-center gap-1.5 text-xs text-emerald-300" role="status">
                            <CheckCircle2 size={14} />
                            <span>{saveMessage}</span>
                        </p>
                    )}
                </form>
            )}
        </div>
    );
}
