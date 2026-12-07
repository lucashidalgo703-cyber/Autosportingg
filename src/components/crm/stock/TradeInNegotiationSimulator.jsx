"use client";
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, CheckCircle2, Clock, Info, ShieldCheck } from 'lucide-react';
import CrmButton from '../ui/CrmButton';
import TradeInNegotiationMemorySection from './TradeInNegotiationMemorySection';
import styles from './StockNegotiationPanel.module.css';

const endpoint = '/api/admin/stock/negotiation';
const VEHICLE_TYPES = ['Auto', 'SUV', 'Pickup', 'Utilitario', 'Moto'];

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

const parseNumInput = raw => {
    const clean = String(raw ?? '').trim().replace(',', '.');
    if (clean === '') return undefined;
    const n = Number(clean);
    return Number.isFinite(n) ? n : NaN;
};

export default function TradeInNegotiationSimulator({ row, token, onClose }) {
    const currency = row.currency || 'ARS';
    const [outgoingAgreedPrice, setOutgoingAgreedPrice] = useState(row.publishedPrice ? String(row.publishedPrice) : '');
    const [offeredTradeInValue, setOfferedTradeInValue] = useState('');
    const [incomingVehicleLabel, setIncomingVehicleLabel] = useState('');
    const [incomingVehicleType, setIncomingVehicleType] = useState('Auto');
    const [incomingResaleGross, setIncomingResaleGross] = useState('');
    const [incomingResaleProvenance, setIncomingResaleProvenance] = useState('estimacion_manual');
    const [incomingPrepExpenses, setIncomingPrepExpenses] = useState('0');
    const [incomingSaleExpenses, setIncomingSaleExpenses] = useState('0');
    const [incomingCommissionPercent, setIncomingCommissionPercent] = useState('0');
    const [minWheelProfit, setMinWheelProfit] = useState('');
    const [minCashAtClose, setMinCashAtClose] = useState('');
    const [targetWheelProfit, setTargetWheelProfit] = useState('');
    const [targetCashAtClose, setTargetCashAtClose] = useState('');
    const [counterofferMode, setCounterofferMode] = useState('adjust_trade_in');

    const [result, setResult] = useState(null);
    const [lastPayload, setLastPayload] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const current = useRef(0);
    const firstInputRef = useRef(null);

    useEffect(() => {
        firstInputRef.current?.focus();
        return () => { current.current++; };
    }, []);

    const previewOutgoing = parseNumInput(outgoingAgreedPrice);
    const previewTradeIn = parseNumInput(offeredTradeInValue);
    const previewDiff = finite(previewOutgoing) && finite(previewTradeIn)
        ? Math.round((previewOutgoing - previewTradeIn) * 100) / 100
        : null;

    const handleSubmit = async event => {
        event.preventDefault();
        if (busy) return;

        const payload = {
            currency,
            outgoingAgreedPrice: parseNumInput(outgoingAgreedPrice),
            offeredTradeInValue: parseNumInput(offeredTradeInValue),
            incomingVehicleLabel: incomingVehicleLabel.trim(),
            incomingVehicleType,
            incomingResaleGross: parseNumInput(incomingResaleGross),
            incomingResaleCurrency: currency,
            incomingResaleProvenance,
            incomingPrepExpenses: parseNumInput(incomingPrepExpenses) ?? 0,
            incomingSaleExpenses: parseNumInput(incomingSaleExpenses) ?? 0,
            incomingCommissionMode: (parseNumInput(incomingCommissionPercent) || 0) > 0 ? 'percent' : 'fixed',
            incomingCommissionPercent: parseNumInput(incomingCommissionPercent) ?? 0,
            minWheelProfit: parseNumInput(minWheelProfit),
            minCashAtClose: parseNumInput(minCashAtClose),
            targetWheelProfit: parseNumInput(targetWheelProfit),
            targetCashAtClose: parseNumInput(targetCashAtClose),
            counterofferMode
        };

        for (const [key, val] of Object.entries(payload)) {
            if (Number.isNaN(val)) {
                setError(`Revisá el importe ingresado en "${key}". Usá números sin separadores de miles.`);
                return;
            }
        }
        if (!(payload.incomingResaleGross > 0)) {
            setError('Ingresá un precio estimado de reventa bruta mayor a cero para la unidad entrante.');
            return;
        }

        const generation = ++current.current;
        setBusy(true);
        setError('');
        try {
            const response = await fetch(`${endpoint}/${encodeURIComponent(row.id)}/simulate-trade-in`, {
                method: 'POST',
                cache: 'no-store',
                credentials: 'same-origin',
                referrerPolicy: 'no-referrer',
                headers: {
                    Authorization: 'Bearer ' + token,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.message || 'No se pudo simular la permuta.');
            }
            if (generation === current.current) {
                setLastPayload(payload);
                setResult(data);
            }
        } catch (err) {
            if (generation === current.current) setError(err.message || 'Error al simular la permuta.');
        } finally {
            if (generation === current.current) setBusy(false);
        }
    };

    const title = row.title || [row.brand, row.model, row.year].filter(Boolean).join(' ') || 'Unidad';
    const resCurrency = result?.currency || currency;
    const offer = result?.offer;
    const minCo = result?.counteroffers?.minimum;
    const idealCo = result?.counteroffers?.ideal;

    return (
        <section
            className={styles.offer}
            aria-label={`Simular permuta de ${title}`}
            data-negotiation-tradein={row.id}
        >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                    <h3 className="flex items-center gap-2 m-0 text-sm font-black text-white">
                        <ArrowLeftRight size={16} className="text-crm-red" />
                        Simular permuta (rueda completa) · {title}
                    </h3>
                    <p className="m-0 mt-1 text-xs text-crm-fg-muted">
                        Solo lectura · Propietario · 1 unidad saliente + 1 entrante + diferencia de contado. No modifica precios, stock ni la política general.
                    </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                    <ShieldCheck size={12} />
                    Cálculo protegido en servidor
                </span>
            </div>

            <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3">
                {/* Bloque 1: Oferta y unidad entrante */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Precio convenido saliente ({currency})
                        <input
                            ref={firstInputRef}
                            className={styles.input}
                            type="text"
                            inputMode="decimal"
                            placeholder="Ej: 24000000"
                            value={outgoingAgreedPrice}
                            onChange={e => setOutgoingAgreedPrice(e.target.value)}
                            disabled={busy}
                        />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Valor de toma ofrecido ({currency})
                        <input
                            className={styles.input}
                            type="text"
                            inputMode="decimal"
                            placeholder="Ej: 17000000"
                            value={offeredTradeInValue}
                            onChange={e => setOfferedTradeInValue(e.target.value)}
                            disabled={busy}
                        />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Reventa estimada bruta entrante ({currency}) *
                        <input
                            className={styles.input}
                            type="text"
                            inputMode="decimal"
                            placeholder="Ej: 16000000 (separada de la toma)"
                            value={incomingResaleGross}
                            onChange={e => setIncomingResaleGross(e.target.value)}
                            disabled={busy}
                            required
                        />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Preparación entrante post-cierre ({currency})
                        <input
                            className={styles.input}
                            type="text"
                            inputMode="decimal"
                            placeholder="Ej: 1000000"
                            value={incomingPrepExpenses}
                            onChange={e => setIncomingPrepExpenses(e.target.value)}
                            disabled={busy}
                        />
                    </label>
                </div>

                {previewDiff !== null && (
                    <div className="rounded-lg border border-crm-border bg-crm-bg px-3 py-2 text-xs text-crm-fg">
                        Diferencia ofrecida calculada por resta (Saliente − Toma):{' '}
                        <strong className="tabular-nums text-white">{money(previewDiff, currency)}</strong>
                    </div>
                )}

                {/* Bloque 2: Entrante y tramo 2 */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Unidad entrante (opcional)
                        <input
                            className={styles.input}
                            type="text"
                            placeholder="Ej: Cronos 2022"
                            value={incomingVehicleLabel}
                            onChange={e => setIncomingVehicleLabel(e.target.value)}
                            disabled={busy}
                        />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Segmento entrante
                        <select
                            className={styles.input}
                            value={incomingVehicleType}
                            onChange={e => setIncomingVehicleType(e.target.value)}
                            disabled={busy}
                        >
                            {VEHICLE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Procedencia reventa estimada
                        <select
                            className={styles.input}
                            value={incomingResaleProvenance}
                            onChange={e => setIncomingResaleProvenance(e.target.value)}
                            disabled={busy}
                        >
                            <option value="estimacion_manual">Estimación manual</option>
                            <option value="historial_comparable">Referencia histórica comparable</option>
                        </select>
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Gastos venta tramo 2 ({currency})
                        <input
                            className={styles.input}
                            type="text"
                            inputMode="decimal"
                            value={incomingSaleExpenses}
                            onChange={e => setIncomingSaleExpenses(e.target.value)}
                            disabled={busy}
                        />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                        Comisión tramo 2 (%)
                        <input
                            className={styles.input}
                            type="text"
                            inputMode="decimal"
                            value={incomingCommissionPercent}
                            onChange={e => setIncomingCommissionPercent(e.target.value)}
                            disabled={busy}
                        />
                    </label>
                </div>

                {/* Bloque 3: Supuestos de objetivos de la simulación (sin modificar configuración general) */}
                <div className="rounded-xl border border-crm-border bg-crm-bg p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold uppercase tracking-wider text-crm-fg">
                            Objetivos de esta simulación (supuestos locales · no alteran el mínimo general de contado)
                        </span>
                        <select
                            className="rounded-md border border-crm-border bg-crm-surface px-2 py-1 text-[11px] text-white"
                            value={counterofferMode}
                            onChange={e => setCounterofferMode(e.target.value)}
                            disabled={busy}
                            aria-label="Modo de contraoferta"
                        >
                            <option value="adjust_trade_in">Contraoferta cambiando valor de toma (precio saliente fijo)</option>
                            <option value="adjust_outgoing_price">Contraoferta cambiando precio saliente (toma fija)</option>
                        </select>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                            Ganancia mínima rueda ({currency})
                            <input
                                className={styles.input}
                                type="text"
                                inputMode="decimal"
                                placeholder="Ej: 2000000"
                                value={minWheelProfit}
                                onChange={e => setMinWheelProfit(e.target.value)}
                                disabled={busy}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                            Efectivo mínimo al cierre ({currency})
                            <input
                                className={styles.input}
                                type="text"
                                inputMode="decimal"
                                placeholder="Ej: 8000000"
                                value={minCashAtClose}
                                onChange={e => setMinCashAtClose(e.target.value)}
                                disabled={busy}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                            Ganancia objetivo ideal ({currency})
                            <input
                                className={styles.input}
                                type="text"
                                inputMode="decimal"
                                placeholder="Ej: 4000000"
                                value={targetWheelProfit}
                                onChange={e => setTargetWheelProfit(e.target.value)}
                                disabled={busy}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-[11px] font-semibold text-crm-fg-muted">
                            Efectivo deseado al cierre ({currency})
                            <input
                                className={styles.input}
                                type="text"
                                inputMode="decimal"
                                placeholder="Ej: 8500000"
                                value={targetCashAtClose}
                                onChange={e => setTargetCashAtClose(e.target.value)}
                                disabled={busy}
                            />
                        </label>
                    </div>
                </div>

                <div className={styles.actions}>
                    <CrmButton type="submit" disabled={busy || !row.currency}>
                        {busy ? 'Calculando rueda…' : 'Calcular oferta y contraoferta'}
                    </CrmButton>
                    <CrmButton type="button" variant="ghost" disabled={busy} onClick={onClose}>
                        Cerrar
                    </CrmButton>
                </div>
            </form>

            {error && <p className={styles.error} role="alert">{error}</p>}

            {result && (
                <div className="mt-4 flex flex-col gap-3" data-negotiation-tradein-result>
                    {/* Oferta y Contraoferta en la misma pantalla */}
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                        {/* Columna izquierda: Oferta recibida */}
                        <div className="rounded-xl border border-crm-border bg-crm-bg p-4">
                            <div className="flex items-center justify-between gap-2">
                                <h4 className="m-0 text-xs font-black uppercase tracking-wider text-white">
                                    Oferta recibida
                                </h4>
                                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                                    offer?.verdict === 'meets_ideal'
                                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                        : offer?.verdict === 'meets_min'
                                            ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                                            : offer?.verdict === 'below_min'
                                                ? 'border-red-500/40 bg-red-500/10 text-red-300'
                                                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                                }`}>
                                    {offer?.verdictLabel || 'Sin diferencia ofrecida'}
                                </span>
                            </div>

                            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                                <div className="rounded-lg border border-crm-border bg-crm-surface p-2.5">
                                    <div className="text-[10px] text-crm-fg-muted">Diferencia ofrecida</div>
                                    <div className="mt-0.5 text-sm font-black tabular-nums text-white">
                                        {money(offer?.offeredDifference, resCurrency)}
                                    </div>
                                </div>
                                <div className="rounded-lg border border-crm-border bg-crm-surface p-2.5">
                                    <div className="text-[10px] text-crm-fg-muted">Ganancia propia rueda</div>
                                    <div className="mt-0.5 text-sm font-black tabular-nums text-emerald-300">
                                        {money(offer?.wheelOwnNetProfit, resCurrency)}
                                    </div>
                                </div>
                                <div className="rounded-lg border border-crm-border bg-crm-surface p-2.5">
                                    <div className="text-[10px] text-crm-fg-muted">Efectivo propio al cierre</div>
                                    <div className="mt-0.5 text-sm font-black tabular-nums text-blue-300">
                                        {money(offer?.cashAtClose, resCurrency)}
                                    </div>
                                </div>
                            </div>

                            {result.deposits?.alreadyCollectedAmount > 0 && (
                                <p className="mb-0 mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                                    Seña ya cobrada aparte ({result.deposits.sourceLabel}):{' '}
                                    <strong>{money(result.deposits.alreadyCollectedAmount, resCurrency)}</strong> (no se cuenta como ingreso nuevo al cierre).
                                </p>
                            )}

                            {/* Desglose de ganancia de la rueda */}
                            {offer?.profitBreakdown?.length > 0 && (
                                <div className="mt-3 border-t border-crm-border pt-2.5">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-crm-fg-muted">
                                        Desglose ganancia de la rueda (cada gasto 1 vez · toma cancelada)
                                    </div>
                                    <dl className="mb-0 mt-1.5 space-y-1 text-[11px]">
                                        {offer.profitBreakdown.map(item => (
                                            <div key={item.key} className="flex justify-between gap-2">
                                                <dt className="text-crm-fg-muted">{item.label}</dt>
                                                <dd className="m-0 font-semibold tabular-nums text-crm-fg">
                                                    {money(item.amount, resCurrency, { signed: true })}
                                                </dd>
                                            </div>
                                        ))}
                                        <div className="flex justify-between gap-2 border-t border-crm-border pt-1 font-bold text-white">
                                            <dt>Ganancia total proyectada de la rueda</dt>
                                            <dd className="m-0 tabular-nums">{money(offer.wheelTotalNetProfit, resCurrency)}</dd>
                                        </div>
                                    </dl>
                                </div>
                            )}

                            {/* Desglose efectivo al cierre */}
                            {offer?.cashAtCloseBreakdown?.length > 0 && (
                                <div className="mt-3 border-t border-crm-border pt-2.5">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-crm-fg-muted">
                                        Efectivo propio disponible al cierre
                                    </div>
                                    <dl className="mb-0 mt-1.5 space-y-1 text-[11px]">
                                        {offer.cashAtCloseBreakdown.map(item => (
                                            <div key={item.key} className="flex justify-between gap-2">
                                                <dt className="text-crm-fg-muted">{item.label}</dt>
                                                <dd className="m-0 font-semibold tabular-nums text-crm-fg">
                                                    {money(item.amount, resCurrency, { signed: true })}
                                                </dd>
                                            </div>
                                        ))}
                                        <div className="flex justify-between gap-2 border-t border-crm-border pt-1 font-bold text-blue-300">
                                            <dt>Efectivo propio nuevo al cierre</dt>
                                            <dd className="m-0 tabular-nums">{money(offer.cashAtClose, resCurrency)}</dd>
                                        </div>
                                    </dl>
                                </div>
                            )}
                        </div>

                        {/* Columna derecha: Contraoferta (Mínima e Ideal) */}
                        <div className="rounded-xl border border-crm-border bg-crm-bg p-4 flex flex-col gap-3">
                            <h4 className="m-0 text-xs font-black uppercase tracking-wider text-white">
                                Contraoferta recomendada (Mínima e Ideal)
                            </h4>

                            {/* Mínima */}
                            <div className="rounded-lg border border-blue-500/35 bg-blue-500/10 p-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-blue-200">Diferencia mínima a cobrar</span>
                                    <strong className="text-base font-black tabular-nums text-white" data-testid="tradein-min-diff">
                                        {minCo?.status === 'ready' ? money(minCo.difference, resCurrency) : 'Pendiente'}
                                    </strong>
                                </div>
                                {minCo?.status === 'ready' ? (
                                    <div className="mt-1.5 space-y-1 text-[11px] text-blue-100/90">
                                        {minCo.newTradeInValue !== null && (
                                            <div>
                                                Nuevo valor de toma (manteniendo saliente {money(minCo.newOutgoingPrice, resCurrency)}):{' '}
                                                <strong className="text-white">{money(minCo.newTradeInValue, resCurrency)}</strong>
                                                {minCo.tradeInAdjustment !== null && ` (${money(minCo.tradeInAdjustment, resCurrency, { signed: true })} vs. toma ofrecida)`}
                                            </div>
                                        )}
                                        <div>
                                            Ganancia propia: <strong>{money(minCo.wheelOwnNetProfit, resCurrency)}</strong> · Efectivo al cierre:{' '}
                                            <strong>{money(minCo.cashAtClose, resCurrency)}</strong>
                                        </div>
                                        <div className="text-blue-200/80">Restricción determinante: {minCo.bindingLabel}</div>
                                    </div>
                                ) : (
                                    <p className="mb-0 mt-1 text-[11px] text-amber-200">{minCo?.pendingReasons?.[0]}</p>
                                )}
                            </div>

                            {/* Ideal */}
                            <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-1 text-xs font-bold text-emerald-200">
                                        <CheckCircle2 size={14} />
                                        Diferencia ideal a cobrar
                                    </span>
                                    <strong className="text-base font-black tabular-nums text-white" data-testid="tradein-ideal-diff">
                                        {idealCo?.status === 'ready' ? money(idealCo.difference, resCurrency) : 'Pendiente'}
                                    </strong>
                                </div>
                                {idealCo?.status === 'ready' ? (
                                    <div className="mt-1.5 space-y-1 text-[11px] text-emerald-100/90">
                                        {idealCo.newTradeInValue !== null && (
                                            <div>
                                                Nuevo valor de toma (manteniendo saliente {money(idealCo.newOutgoingPrice, resCurrency)}):{' '}
                                                <strong className="text-white">{money(idealCo.newTradeInValue, resCurrency)}</strong>
                                                {idealCo.tradeInAdjustment !== null && ` (${money(idealCo.tradeInAdjustment, resCurrency, { signed: true })} vs. toma ofrecida)`}
                                            </div>
                                        )}
                                        <div>
                                            Ganancia propia: <strong>{money(idealCo.wheelOwnNetProfit, resCurrency)}</strong> · Efectivo al cierre:{' '}
                                            <strong>{money(idealCo.cashAtClose, resCurrency)}</strong>
                                        </div>
                                        <div className="text-emerald-200/80">Restricción determinante: {idealCo.bindingLabel}</div>
                                    </div>
                                ) : (
                                    <p className="mb-0 mt-1 text-[11px] text-amber-200">{idealCo?.pendingReasons?.[0]}</p>
                                )}
                            </div>

                            {/* Rotación y procedencia */}
                            <div className="rounded-lg border border-crm-border bg-crm-surface p-3 text-[11px]">
                                <div className="flex items-center gap-1.5 font-bold text-white">
                                    <Clock size={13} className="text-amber-400" />
                                    Rotación y procedencia de la reventa
                                </div>
                                <div className="mt-1.5 space-y-1 text-crm-fg-muted">
                                    <div>
                                        Reventa entrante: <strong className="text-white">{money(result.incoming?.resaleGross, resCurrency)}</strong> (neta:{' '}
                                        <strong>{money(result.incoming?.resaleNet, resCurrency)}</strong>) ·{' '}
                                        <span className="text-amber-300">{result.incoming?.resaleProvenanceLabel}</span>
                                    </div>
                                    <div>
                                        Saliente en stock: <strong className="text-white">{result.outgoing?.daysInStock?.totalDays ?? '—'} días</strong>
                                    </div>
                                    {result.incoming?.rotation?.sufficient ? (
                                        <div>
                                            Entrante ({result.incoming.rotation.segmentLabel}, {result.incoming.rotation.sampleSize} casos,{' '}
                                            {formatDateAr(result.incoming.rotation.periodStart)}–{formatDateAr(result.incoming.rotation.periodEnd)}):{' '}
                                            <strong className="text-white">{result.incoming.rotation.medianRotationDays} días</strong> ·{' '}
                                            <span>{result.incoming.rotation.riskLabel}</span>
                                        </div>
                                    ) : (
                                        <div className="text-amber-300">
                                            Rotación entrante pendiente: {result.incoming?.rotation?.missingReason}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Resultados pendientes conservando lo calculable */}
                    {result.pendingFigures?.length > 0 && (
                        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100">
                            <div className="flex items-center gap-1.5 font-bold text-amber-200">
                                <AlertTriangle size={14} />
                                Resultados pendientes (se conservan los importes que sí pudieron calcularse)
                            </div>
                            <ul className="mb-0 mt-1.5 list-disc space-y-0.5 pl-5 text-[11px]">
                                {result.pendingFigures.map(item => (
                                    <li key={item.figure}>
                                        <strong>{item.label}:</strong> {item.reason}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Supuestos */}
                    {result.assumptions?.length > 0 && (
                        <div className="rounded-xl border border-crm-border bg-crm-bg p-3 text-[11px] text-crm-fg-muted">
                            <div className="flex items-center gap-1.5 font-bold text-crm-fg">
                                <Info size={13} className="text-blue-400" />
                                Supuestos de la simulación
                            </div>
                            <ul className="mb-0 mt-1 list-disc space-y-0.5 pl-5">
                                {result.assumptions.map((line, i) => <li key={i}>{line}</li>)}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            <TradeInNegotiationMemorySection
                row={row}
                token={token}
                currency={resCurrency}
                incomingVehicleType={incomingVehicleType}
                outgoingValue={previewOutgoing || row.publishedPrice}
                incomingResaleGross={parseNumInput(incomingResaleGross)}
                lastSimulationPayload={lastPayload}
                simulationResult={result}
            />
        </section>
    );
}
