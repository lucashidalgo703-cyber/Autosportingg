"use client";
import React, { useCallback, useEffect, useState } from 'react';
import {
    AlertTriangle,
    ArrowRightLeft,
    Calendar,
    Clock,
    DollarSign,
    Info,
    RefreshCw,
    Scale,
    ShieldCheck,
    TrendingDown,
    TrendingUp
} from 'lucide-react';
import CrmCard from '../ui/CrmCard';
import { useAuth } from '../../../context/AuthContext';
import { canReadStockOpportunityCost } from '../../../utils/adminPermissions';

function formatMoney(value, currency = 'ARS', { signed = false } = {}) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    const num = Number(value);
    const abs = Math.abs(num);
    const prefix = currency === 'USD' ? 'USD ' : '$ ';
    const sign = signed ? (num > 0 ? '+' : num < 0 ? '-' : '') : (num < 0 ? '-' : '');
    return `${sign}${prefix}${abs.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatDateAr(iso) {
    if (!iso) return '—';
    const parts = String(iso).slice(0, 10).split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export default function VehicleOpportunityCostPanel({ vehicle }) {
    const { user } = useAuth();
    const allowed = canReadStockOpportunityCost(user);

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [offerInput, setOfferInput] = useState('');
    const [appliedOffer, setAppliedOffer] = useState('');

    const vehicleId = vehicle?.id || vehicle?._id;

    const loadAnalysis = useCallback(async (simulatedExit = '') => {
        if (!allowed || !vehicleId) return;
        setLoading(true);
        setError('');
        try {
            const API_URL = process.env.NEXT_PUBLIC_API_URL;
            const baseUrl = process.env.NODE_ENV === 'production' ? '' : (API_URL || 'http://localhost:3001');
            const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
            const params = new URLSearchParams();
            if (simulatedExit && String(simulatedExit).trim()) {
                params.set('exitPrice', String(simulatedExit).trim());
            }
            const qs = params.toString() ? `?${params.toString()}` : '';
            const res = await fetch(`${baseUrl}/api/admin/cars/${vehicleId}/opportunity-cost${qs}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {}
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(payload.message || 'No se pudo calcular el costo de oportunidad.');
            }
            setData(payload);
        } catch (err) {
            setError(err.message || 'Error al consultar costo de oportunidad.');
        } finally {
            setLoading(false);
        }
    }, [allowed, vehicleId]);

    useEffect(() => {
        loadAnalysis(appliedOffer);
    }, [loadAnalysis, appliedOffer]);

    if (!allowed) return null;

    const handleSimulateOffer = (e) => {
        e.preventDefault();
        setAppliedOffer(offerInput.trim());
    };

    const handleClearSimulation = () => {
        setOfferInput('');
        setAppliedOffer('');
    };

    const currency = data?.currency || 'ARS';
    const isReady = data?.status === 'ready';
    const comparison = data?.comparison;
    const stockDays = data?.stockDays;
    const capital = data?.capital;
    const ownership = data?.ownership;
    const sellToday = data?.sellToday;
    const benchmark = data?.benchmark;
    const holdScenario = data?.holdScenario;
    const reinvestScenario = data?.reinvestScenario;

    return (
        <CrmCard
            title="Costo de oportunidad · Estimación a 30 días"
            subtitle="Solo lectura · Compara mantener esta unidad vs. vender hoy y reinvertir una vez el efectivo propio neto."
            className="border-crm-border"
        >
            <div className="flex flex-col gap-4" data-testid="vehicle-opportunity-cost-panel">
                {/* Header toolbar: Solo lectura + días actuales en stock (separados del horizonte 30 días) */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-crm-border bg-crm-bg px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                            <ShieldCheck size={13} />
                            Solo lectura · Propietario
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-crm-border bg-crm-surface px-2 py-0.5 text-[11px] font-semibold text-crm-fg">
                            <Clock size={12} className="text-amber-400" />
                            Antigüedad actual en stock (aparte):{' '}
                            <strong className="tabular-nums text-white">
                                {stockDays?.totalDays !== null && stockDays?.totalDays !== undefined ? `${stockDays.totalDays} días` : '—'}
                            </strong>
                        </span>
                        {stockDays?.intakeDate && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-crm-fg-muted">
                                <Calendar size={12} />
                                Ingreso {formatDateAr(stockDays.intakeDate)}
                            </span>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => loadAnalysis(appliedOffer)}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-crm-border bg-crm-surface px-2.5 py-1 text-[11px] font-semibold text-crm-fg hover:bg-crm-surface-raised disabled:opacity-50"
                    >
                        <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                        Recalcular
                    </button>
                </div>

                {error && (
                    <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-200">
                        <div className="flex items-center gap-2 font-bold">
                            <AlertTriangle size={14} className="shrink-0 text-red-400" />
                            <span>{error}</span>
                        </div>
                    </div>
                )}

                {loading && !data && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-crm-border bg-crm-bg p-4 text-xs text-crm-fg-muted">
                        <RefreshCw size={14} className="animate-spin text-crm-red" />
                        <span>Calculando capital propio, efectivo neto liberable y operaciones cerradas comparables...</span>
                    </div>
                )}

                {data && (
                    <>
                        {/* Base factual KPIs (separating historical own cost from net liberatable cash today) */}
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                            <div className="rounded-xl border border-crm-border bg-crm-bg p-3.5">
                                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-crm-fg-muted">
                                    <span>Días en stock</span>
                                    <Clock size={14} className="text-amber-400" />
                                </div>
                                <p className="mb-0 mt-1.5 text-lg font-black tabular-nums text-white">
                                    {stockDays?.totalDays !== null && stockDays?.totalDays !== undefined ? `${stockDays.totalDays} días` : '—'}
                                </p>
                                <p className="mb-0 mt-1 text-[11px] text-crm-fg-muted">
                                    {data.agingClass?.label || 'Tiempo acumulado en inventario'} · se informa aparte del horizonte de {data.horizonDays} días.
                                </p>
                            </div>

                            <div className="rounded-xl border border-crm-border bg-crm-bg p-3.5">
                                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-crm-fg-muted">
                                    <span>Capital propio inmovilizado</span>
                                    <DollarSign size={14} className="text-blue-400" />
                                </div>
                                <p className="mb-0 mt-1.5 text-lg font-black tabular-nums text-white">
                                    {capital?.ownHistoricalCapital !== null && capital?.ownHistoricalCapital !== undefined
                                        ? formatMoney(capital.ownHistoricalCapital, currency)
                                        : 'Pendiente'}
                                </p>
                                <p className="mb-0 mt-1 text-[11px] text-crm-fg-muted">
                                    Costo histórico propio · {ownership?.label || 'Participación por verificar'}
                                </p>
                                {capital?.hasPurchaseDebt && (
                                    <div className="mt-2 space-y-0.5 border-t border-crm-border pt-1.5 text-[11px]">
                                        <div className="flex justify-between gap-2 text-crm-fg">
                                            <span>Desembolsado propio:</span>
                                            <strong className="tabular-nums text-white">{formatMoney(capital.ownDisbursedCapital, currency)}</strong>
                                        </div>
                                        <div className="flex justify-between gap-2 text-amber-300">
                                            <span>Deuda de compra exigible:</span>
                                            <strong className="tabular-nums">{formatMoney(capital.enforceablePurchaseDebt, currency)}</strong>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="rounded-xl border border-crm-border bg-crm-bg p-3.5">
                                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-crm-fg-muted">
                                    <span>Efectivo propio liberable hoy</span>
                                    <ArrowRightLeft size={14} className="text-emerald-400" />
                                </div>
                                <p className="mb-0 mt-1.5 text-lg font-black tabular-nums text-emerald-300">
                                    {sellToday?.netOwnReinvestableCash !== null && sellToday?.netOwnReinvestableCash !== undefined
                                        ? formatMoney(sellToday.netOwnReinvestableCash, currency)
                                        : 'Pendiente'}
                                </p>
                                <p className="mb-0 mt-1 text-[11px] text-crm-fg-muted">
                                    {sellToday
                                        ? `Después de gastos (${formatMoney(sellToday.saleExpensesTotal + sellToday.commissionAmount, currency)}), socio (${formatMoney(sellToday.partnerSettlement, currency)})${sellToday.enforceablePurchaseDebt > 0 ? ` y deuda exigible (${formatMoney(sellToday.enforceablePurchaseDebt, currency)})` : ''}.`
                                        : 'Requiere costo, participación y precio de salida.'}
                                </p>
                            </div>
                        </div>

                        {/* Exit price provenance + read-only quick offer simulator */}
                        <div className="rounded-xl border border-crm-border bg-crm-bg p-3.5">
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                <div className="flex flex-col gap-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold text-white">
                                            Precio de salida evaluado: {formatMoney(data.exitPrice?.amount, currency)}
                                        </span>
                                        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                            data.exitPrice?.isVerifiedOffer
                                                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                                : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                                        }`}>
                                            {data.exitPrice?.isVerifiedOffer ? 'Oferta vigente' : 'Estimación'}
                                        </span>
                                        <span className="text-[11px] text-crm-fg-muted">
                                            {data.exitPrice?.sourceLabel}
                                        </span>
                                    </div>
                                    {data.exitPrice?.warning && (
                                        <p className="mb-0 flex items-start gap-1.5 text-[11px] text-amber-300/90">
                                            <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                                            <span>{data.exitPrice.warning}</span>
                                        </p>
                                    )}
                                    {sellToday?.excludedFromReinvestableCash?.totalExcluded > 0 && (
                                        <p className="mb-0 text-[11px] text-crm-fg-muted">
                                            Excluido del efectivo reinvertible: permutas ({formatMoney(sellToday.excludedFromReinvestableCash.tradeInsAmount, currency)}) + cuotas pendientes ({formatMoney(sellToday.excludedFromReinvestableCash.pendingInstallmentsAmount, currency)}).
                                        </p>
                                    )}
                                </div>

                                <form onSubmit={handleSimulateOffer} className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        value={offerInput}
                                        onChange={(e) => setOfferInput(e.target.value)}
                                        placeholder={`Probar oferta hoy (${currency})`}
                                        aria-label="Probar oferta de salida hoy"
                                        className="w-48 rounded-lg border border-crm-border bg-crm-surface px-2.5 py-1.5 text-xs text-white placeholder:text-crm-fg-subtle focus:border-crm-red focus:outline-none"
                                    />
                                    <button
                                        type="submit"
                                        disabled={loading || !offerInput.trim()}
                                        className="rounded-lg bg-crm-red px-3 py-1.5 text-xs font-bold text-white hover:bg-crm-red-hover disabled:opacity-50"
                                    >
                                        Simular
                                    </button>
                                    {appliedOffer && (
                                        <button
                                            type="button"
                                            onClick={handleClearSimulation}
                                            className="rounded-lg border border-crm-border bg-crm-surface px-2.5 py-1.5 text-xs font-semibold text-crm-fg-muted hover:text-white"
                                        >
                                            Restablecer
                                        </button>
                                    )}
                                </form>
                            </div>
                        </div>

                        {/* Insufficient data explicit state */}
                        {!isReady ? (
                            <div
                                className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4"
                                data-testid="opportunity-cost-insufficient"
                            >
                                <div className="flex items-center gap-2 text-sm font-black text-amber-200">
                                    <AlertTriangle size={16} className="shrink-0 text-amber-400" />
                                    <span>Datos insuficientes para estimar el escenario a {data.horizonDays} días</span>
                                </div>
                                <p className="mb-0 mt-1 text-xs text-amber-100/80">
                                    No se muestran cifras estimadas hasta completar las referencias indispensables:
                                </p>
                                <ul className="mb-0 mt-2 list-disc space-y-1 pl-5 text-xs text-amber-100">
                                    {(data.missingData || []).map((item) => (
                                        <li key={item.field}>{item.message}</li>
                                    ))}
                                </ul>
                                {Array.isArray(data.pendingFigures) && data.pendingFigures.length > 0 && (
                                    <div className="mt-3 border-t border-amber-500/30 pt-2.5 text-xs text-amber-100">
                                        <div className="font-bold text-amber-200">Cifras que quedan pendientes:</div>
                                        <ul className="mb-0 mt-1 list-disc space-y-0.5 pl-5 text-[11px]">
                                            {data.pendingFigures.map((pf) => (
                                                <li key={pf.figure}>
                                                    <strong>{pf.label}:</strong> {pf.reason}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <>
                                {/* Advantage headline banner (reinvest - hold, sign preserved, labeled as 30-day estimate) */}
                                <div
                                    data-testid="opportunity-cost-advantage"
                                    className={`rounded-xl border p-4 ${
                                        comparison.advantage === 'sell_and_reinvest'
                                            ? 'border-emerald-500/40 bg-emerald-500/10'
                                            : comparison.advantage === 'hold'
                                                ? 'border-blue-500/40 bg-blue-500/10'
                                                : 'border-crm-border bg-crm-bg'
                                    }`}
                                >
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-crm-fg-muted">
                                                <Scale size={13} />
                                                <span>{comparison.estimateLabel} · Diferencia (Reinvertir − Mantener)</span>
                                            </div>
                                            <div className="mt-1 flex items-center gap-2">
                                                {comparison.advantage === 'sell_and_reinvest' ? (
                                                    <TrendingUp size={18} className="text-emerald-400" />
                                                ) : comparison.advantage === 'hold' ? (
                                                    <TrendingDown size={18} className="text-blue-400" />
                                                ) : (
                                                    <Scale size={18} className="text-crm-fg-muted" />
                                                )}
                                                <span className="text-sm font-black text-white">
                                                    Ventaja estimada: {comparison.advantageLabel}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="text-left sm:text-right">
                                            <div
                                                data-testid="opportunity-cost-difference"
                                                className={`text-2xl font-black tabular-nums ${
                                                    comparison.difference > 0
                                                        ? 'text-emerald-300'
                                                        : comparison.difference < 0
                                                            ? 'text-blue-300'
                                                            : 'text-white'
                                                }`}
                                            >
                                                {formatMoney(comparison.difference, currency, { signed: true })}
                                            </div>
                                            <div className="text-[11px] text-crm-fg-muted">
                                                {comparison.estimateLabel} (signo conservado)
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Side-by-side 30-day scenarios */}
                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                    {/* Option A: Maintain */}
                                    <div className="rounded-xl border border-crm-border bg-crm-bg p-4">
                                        <div className="flex items-center justify-between gap-2">
                                            <h4 className="m-0 text-xs font-black uppercase tracking-wider text-white">
                                                Opción 1 · Mantener ({data.horizonDays} días)
                                            </h4>
                                            <span className="rounded-md border border-crm-border bg-crm-surface px-2 py-0.5 text-[10px] font-bold text-crm-fg-muted">
                                                AutoSporting {holdScenario.agencyParticipationPct}%
                                            </span>
                                        </div>
                                        <p className="mb-0 mt-2 text-xl font-black tabular-nums text-white">
                                            {formatMoney(holdScenario.finalOwnNetValue, currency)}
                                        </p>
                                        <p className="mb-0 text-[11px] text-crm-fg-muted">
                                            Valor neto propio final ({comparison.estimateLabel})
                                        </p>
                                        <dl className="mb-0 mt-3 space-y-1.5 border-t border-crm-border pt-2.5 text-xs">
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-crm-fg-muted">Efectivo libre al día {data.horizonDays}</dt>
                                                <dd className="m-0 font-semibold tabular-nums text-white">
                                                    {formatMoney(holdScenario.cashAtHorizon, currency)}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-crm-fg-muted">Valor neto estimado vehículo sin vender</dt>
                                                <dd className="m-0 font-semibold tabular-nums text-amber-300">
                                                    {formatMoney(holdScenario.unsoldVehicleOwnNetValueAtHorizon, currency)}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-crm-fg-muted">Base de valuación</dt>
                                                <dd className="m-0 text-right text-crm-fg">
                                                    {formatMoney(holdScenario.valuationPrice, currency)} ({holdScenario.valuationBasis})
                                                </dd>
                                            </div>
                                            {holdScenario.enforceablePurchaseDebt > 0 && (
                                                <div className="flex justify-between gap-2">
                                                    <dt className="text-crm-fg-muted">Deuda de compra exigible</dt>
                                                    <dd className="m-0 font-semibold tabular-nums text-amber-300">
                                                        -{formatMoney(holdScenario.enforceablePurchaseDebt, currency)}
                                                    </dd>
                                                </div>
                                            )}
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-crm-fg-muted">Gastos de mantenimiento ({data.horizonDays} días)</dt>
                                                <dd className={`m-0 text-right font-semibold ${
                                                    holdScenario.holdingCostInfo?.status === 'unknown' ? 'text-amber-300' : 'text-crm-fg'
                                                }`}>
                                                    {holdScenario.holdingCostInfo?.status === 'unknown'
                                                        ? 'Desconocido (distinto de $0 real)'
                                                        : formatMoney(holdScenario.holdingCostInfo?.amount ?? 0, currency)}
                                                </dd>
                                            </div>
                                        </dl>
                                    </div>

                                    {/* Option B: Sell today and reinvest once */}
                                    <div className="rounded-xl border border-crm-border bg-crm-bg p-4">
                                        <div className="flex items-center justify-between gap-2">
                                            <h4 className="m-0 text-xs font-black uppercase tracking-wider text-white">
                                                Opción 2 · Vender hoy y reinvertir una vez
                                            </h4>
                                            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                                AutoSporting {reinvestScenario.reinvestmentAgencyParticipationPct}%
                                            </span>
                                        </div>
                                        <p className="mb-0 mt-2 text-xl font-black tabular-nums text-emerald-300">
                                            {formatMoney(reinvestScenario.finalOwnNetValue, currency)}
                                        </p>
                                        <p className="mb-0 text-[11px] text-crm-fg-muted">
                                            Valor neto propio final ({comparison.estimateLabel})
                                        </p>
                                        <dl className="mb-0 mt-3 space-y-1.5 border-t border-crm-border pt-2.5 text-xs">
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-crm-fg-muted">Efectivo libre al día {data.horizonDays}</dt>
                                                <dd className="m-0 font-semibold tabular-nums text-emerald-300">
                                                    {formatMoney(reinvestScenario.cashAtHorizon, currency)}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-crm-fg-muted">Valor neto estimado vehículo sin vender</dt>
                                                <dd className="m-0 font-semibold tabular-nums text-amber-300">
                                                    {formatMoney(reinvestScenario.unsoldVehicleOwnNetValueAtHorizon, currency)}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-crm-fg-muted">Efectivo reinvertido (1 rotación)</dt>
                                                <dd className="m-0 font-semibold tabular-nums text-white">
                                                    {formatMoney(reinvestScenario.reinvestableOwnCashDeployed, currency)}
                                                </dd>
                                            </div>
                                            {reinvestScenario.pendingInstallmentsOwnValue > 0 && (
                                                <div className="flex justify-between gap-2">
                                                    <dt className="text-crm-fg-muted">Crédito / cuotas por cobrar (sin reinvertir)</dt>
                                                    <dd className="m-0 font-semibold tabular-nums text-crm-fg">
                                                        {formatMoney(reinvestScenario.pendingInstallmentsOwnValue, currency)}
                                                    </dd>
                                                </div>
                                            )}
                                            {reinvestScenario.receivedTradeInOwnNetValue > 0 && (
                                                <div className="flex justify-between gap-2">
                                                    <dt className="text-crm-fg-muted">Permuta recibida incluida en vehículo sin vender</dt>
                                                    <dd className="m-0 font-semibold tabular-nums text-amber-300">
                                                        {formatMoney(reinvestScenario.receivedTradeInOwnNetValue, currency)}
                                                    </dd>
                                                </div>
                                            )}
                                        </dl>
                                    </div>
                                </div>

                                {/* Benchmark evidence & explicit assumptions */}
                                <div className="rounded-xl border border-crm-border bg-crm-bg p-3.5 text-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-crm-border pb-2.5">
                                        <div className="flex items-center gap-1.5 font-bold text-white">
                                            <Info size={14} className="text-blue-400" />
                                            <span>Referencia de operaciones cerradas comparables</span>
                                        </div>
                                        <span className="text-[11px] text-crm-fg-muted">
                                            Período: <strong className="text-crm-fg">{formatDateAr(benchmark.periodStart)} – {formatDateAr(benchmark.periodEnd)}</strong>
                                        </span>
                                    </div>
                                    <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-crm-fg-muted">Segmento</div>
                                            <div className="mt-0.5 font-bold text-white">{benchmark.segmentLabel}</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-crm-fg-muted">Casos cerrados</div>
                                            <div className="mt-0.5 font-bold tabular-nums text-white">{benchmark.sampleSize} operaciones</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-crm-fg-muted">Margen mediano</div>
                                            <div className="mt-0.5 font-bold tabular-nums text-emerald-300">{benchmark.medianMarginOnCostPct}% s/ capital</div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-crm-fg-muted">Rotación mediana</div>
                                            <div className="mt-0.5 font-bold tabular-nums text-white">{benchmark.medianRotationDays} días</div>
                                        </div>
                                    </div>

                                    {Array.isArray(data.assumptions) && data.assumptions.length > 0 && (
                                        <div className="mt-3 border-t border-crm-border pt-2.5">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-crm-fg-muted">Supuestos explícitos</div>
                                            <ul className="mb-0 mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-crm-fg-muted">
                                                {data.assumptions.map((line, i) => (
                                                    <li key={i}>{line}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>
        </CrmCard>
    );
}
