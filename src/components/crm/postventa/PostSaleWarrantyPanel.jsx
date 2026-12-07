"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
    AlertTriangle,
    Calendar,
    CheckCircle2,
    Clock,
    ExternalLink,
    Plus,
    Scale,
    ShieldCheck,
    Wrench
} from 'lucide-react';

const fmtMoney = (val, cur = 'ARS') => {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    return `${cur} ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(Number(val))}`;
};

const formatDateAr = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return String(iso);
    return d.toLocaleDateString('es-AR');
};

const DECISION_BADGE = {
    pendiente_decision: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
    cubierta_total: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    cubierta_parcial: 'border-blue-500/40 bg-blue-500/15 text-blue-300',
    cortesia_comercial: 'border-purple-500/40 bg-purple-500/15 text-purple-300',
    rechazada: 'border-slate-500/40 bg-slate-500/15 text-slate-300'
};

export default function PostSaleWarrantyPanel({ deliveredSales = [] }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [busyId, setBusyId] = useState('');

    // Form nuevo caso
    const [showCreate, setShowCreate] = useState(false);
    const [newCase, setNewCase] = useState({
        saleId: '',
        title: '',
        description: '',
        defectCategory: 'mecanico',
        contractualWarrantyMonths: 0
    });

    // Forms inline por caso (decisión humana / reparación / pago)
    const [decisionForms, setDecisionForms] = useState({});
    const [repairForms, setRepairForms] = useState({});

    const loadCases = useCallback(async () => {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        if (!token) return;
        setLoading(true);
        setError('');
        try {
            const res = await fetch('/api/admin/postventa/garantias', {
                cache: 'no-store',
                headers: { Authorization: `Bearer ${token}` }
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.message || 'No se pudieron cargar los casos de garantía.');
            setData(json);
        } catch (err) {
            setError(err.message || 'Error al cargar garantías.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCases();
    }, [loadCases]);

    const authHeaders = () => ({
        Authorization: `Bearer ${localStorage.getItem('token')}`,
        'Content-Type': 'application/json'
    });

    const handleCreateCase = async (e) => {
        e.preventDefault();
        if (!newCase.saleId || newCase.title.trim().length < 3) return;
        setBusyId('create');
        setError('');
        try {
            const res = await fetch('/api/admin/postventa/garantias', {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify(newCase)
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.message || 'No se pudo registrar el caso.');
            setNewCase({ saleId: '', title: '', description: '', defectCategory: 'mecanico', contractualWarrantyMonths: 0 });
            setShowCreate(false);
            await loadCases();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusyId('');
        }
    };

    const handleDecide = async (caseItem, e) => {
        e.preventDefault();
        const form = decisionForms[caseItem._id] || {};
        if (!form.coverageDecision || !String(form.reason || '').trim()) return;
        setBusyId(caseItem._id);
        setError('');
        try {
            const res = await fetch(`/api/admin/postventa/garantias/${caseItem._id}/decision`, {
                method: 'PATCH',
                headers: authHeaders(),
                body: JSON.stringify({
                    coverageDecision: form.coverageDecision,
                    responsibility: form.responsibility || 'agencia',
                    totalApprovedCost: form.totalApprovedCost !== '' && form.totalApprovedCost !== undefined ? Number(form.totalApprovedCost) : undefined,
                    reason: form.reason
                })
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.message || 'No se pudo registrar la decisión.');
            setDecisionForms(prev => { const n = { ...prev }; delete n[caseItem._id]; return n; });
            await loadCases();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusyId('');
        }
    };

    const handleAddRepair = async (caseItem, e) => {
        e.preventDefault();
        const form = repairForms[caseItem._id] || {};
        if (!String(form.description || '').trim()) return;
        setBusyId(caseItem._id);
        setError('');
        try {
            const res = await fetch(`/api/admin/postventa/garantias/${caseItem._id}/repairs`, {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({
                    providerName: form.providerName || '',
                    description: form.description,
                    daysInRepair: Number(form.daysInRepair) || 0,
                    repairCost: Number(form.repairCost) || 0,
                    freightCost: Number(form.freightCost) || 0
                })
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.message || 'No se pudo registrar la reparación.');
            setRepairForms(prev => { const n = { ...prev }; delete n[caseItem._id]; return n; });
            await loadCases();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusyId('');
        }
    };

    const handleMarkPaid = async (caseItem) => {
        setBusyId(caseItem._id);
        setError('');
        try {
            const res = await fetch(`/api/admin/postventa/garantias/${caseItem._id}/payment`, {
                method: 'PATCH',
                headers: authHeaders(),
                body: JSON.stringify({ paidAmount: caseItem.financialImpact?.ownCostAmount })
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.message || 'No se pudo registrar el pago posterior.');
            await loadCases();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusyId('');
        }
    };

    const cases = data?.cases || [];
    const summary = data?.summary || {};
    const canViewFinancials = Boolean(data?.canViewFinancials);
    const canDecideCoverage = Boolean(data?.canDecideCoverage);

    return (
        <section className="space-y-5" data-testid="postsale-warranty-panel" aria-label="Posventa y garantías">
            {/* Encabezado y marco legal */}
            <div className="rounded-xl border border-crm-border bg-crm-surface p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <ShieldCheck size={18} className="text-crm-red" />
                            <h2 className="text-base font-bold text-white">Posventa y garantías vinculadas a la venta</h2>
                            <span className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                                Decisión de cobertura siempre humana
                            </span>
                        </div>
                        <p className="mt-1 text-xs text-crm-fg-muted">
                            Relaciona reclamos, vencimientos legales/contractuales, reparaciones en taller y responsabilidad con la venta. El gasto propio aprobado se imputa a Rentabilidad una sola vez, aun si se paga después.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowCreate(v => !v)}
                        data-testid="warranty-new-btn"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-crm-red px-3.5 py-2 text-xs font-bold text-white hover:bg-crm-red-hover"
                    >
                        <Plus size={14} />
                        Registrar caso de garantía
                    </button>
                </div>

                {/* Marco normativo verificado */}
                <details className="rounded-lg border border-crm-border bg-crm-bg px-3 py-2 text-xs" open>
                    <summary className="cursor-pointer inline-flex items-center gap-1.5 font-semibold text-white">
                        <Scale size={13} className="text-blue-400" />
                        Referencias legales vigentes en Argentina (orientativas)
                    </summary>
                    <ul className="mt-2 space-y-1.5 pl-4 list-disc text-[11px] text-crm-fg-muted">
                        {(data?.legalReferences || []).map((ref, idx) => (
                            <li key={idx}>
                                <strong className="text-crm-fg">{ref.norm}:</strong> {ref.rule}
                            </li>
                        ))}
                    </ul>
                    <p className="mt-2 text-[11px] text-amber-300/90">
                        {data?.humanDecisionNotice}
                    </p>
                </details>
            </div>

            {error && (
                <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                    {error}
                </div>
            )}

            {/* KPIs */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-crm-border bg-crm-surface p-3.5">
                    <div className="text-[11px] font-semibold uppercase text-crm-fg-muted">Pendientes de decisión humana</div>
                    <div className="mt-1 text-xl font-bold tabular-nums text-amber-300">{summary.pendingHumanDecision ?? 0}</div>
                </div>
                <div className="rounded-xl border border-crm-border bg-crm-surface p-3.5">
                    <div className="text-[11px] font-semibold uppercase text-crm-fg-muted">Dentro de plazo legal</div>
                    <div className="mt-1 text-xl font-bold tabular-nums text-emerald-300">{summary.withinLegalWarranty ?? 0}</div>
                </div>
                <div className="rounded-xl border border-crm-border bg-crm-surface p-3.5">
                    <div className="text-[11px] font-semibold uppercase text-crm-fg-muted">En reparación (Art. 16)</div>
                    <div className="mt-1 text-xl font-bold tabular-nums text-blue-300">{summary.activeRepairs ?? 0}</div>
                </div>
                {canViewFinancials ? (
                    <div className="rounded-xl border border-crm-border bg-crm-surface p-3.5">
                        <div className="text-[11px] font-semibold uppercase text-crm-fg-muted">Gasto propio devengado (Rentabilidad)</div>
                        <div className="mt-1 text-lg font-bold tabular-nums text-white">
                            {fmtMoney(summary.accruedOwnExpenseByCurrency?.ARS ?? 0, 'ARS')}
                        </div>
                        <div className="text-[11px] text-amber-300">
                            Pendiente de pago: {fmtMoney(summary.pendingPaymentOwnExpenseByCurrency?.ARS ?? 0, 'ARS')}
                        </div>
                    </div>
                ) : (
                    <div className="rounded-xl border border-crm-border bg-crm-surface p-3.5">
                        <div className="text-[11px] font-semibold uppercase text-crm-fg-muted">Total casos registrados</div>
                        <div className="mt-1 text-xl font-bold tabular-nums text-white">{summary.totalCases ?? 0}</div>
                    </div>
                )}
            </div>

            {/* Formulario de alta */}
            {showCreate && (
                <form onSubmit={handleCreateCase} className="rounded-xl border border-crm-border bg-crm-surface p-4 space-y-3">
                    <h3 className="text-sm font-bold text-white">Nuevo caso de posventa / garantía</h3>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <label className="grid gap-1 text-xs text-crm-fg-muted">
                            Venta entregada *
                            <select
                                required
                                value={newCase.saleId}
                                onChange={e => setNewCase(prev => ({ ...prev, saleId: e.target.value }))}
                                className="rounded-lg border border-crm-border bg-crm-bg px-3 py-2 text-xs text-crm-fg"
                            >
                                <option value="">Seleccionar venta…</option>
                                {deliveredSales.map(s => (
                                    <option key={s._id} value={s._id}>
                                        {(s.clientId?.fullName || s.clientId?.firstName || 'Cliente')} · {s.vehicleId?.brand} {s.vehicleId?.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="grid gap-1 text-xs text-crm-fg-muted">
                            Motivo / falla reportada *
                            <input
                                required
                                type="text"
                                placeholder="Ej: Falla en embrague post-entrega"
                                value={newCase.title}
                                onChange={e => setNewCase(prev => ({ ...prev, title: e.target.value }))}
                                className="rounded-lg border border-crm-border bg-crm-bg px-3 py-2 text-xs text-crm-fg"
                            />
                        </label>
                        <label className="grid gap-1 text-xs text-crm-fg-muted">
                            Garantía contractual adicional (meses, opcional)
                            <input
                                type="number"
                                min={0}
                                max={60}
                                value={newCase.contractualWarrantyMonths}
                                onChange={e => setNewCase(prev => ({ ...prev, contractualWarrantyMonths: Number(e.target.value) || 0 }))}
                                className="rounded-lg border border-crm-border bg-crm-bg px-3 py-2 text-xs text-crm-fg"
                            />
                        </label>
                    </div>
                    <label className="grid gap-1 text-xs text-crm-fg-muted">
                        Descripción detallada
                        <textarea
                            rows={2}
                            value={newCase.description}
                            onChange={e => setNewCase(prev => ({ ...prev, description: e.target.value }))}
                            className="rounded-lg border border-crm-border bg-crm-bg px-3 py-2 text-xs text-crm-fg"
                        />
                    </label>
                    <div className="flex gap-2">
                        <button
                            type="submit"
                            disabled={busyId === 'create'}
                            className="rounded-lg bg-crm-red px-4 py-2 text-xs font-bold text-white hover:bg-crm-red-hover disabled:opacity-50"
                        >
                            {busyId === 'create' ? 'Guardando…' : 'Guardar caso (pendiente de decisión humana)'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowCreate(false)}
                            className="rounded-lg border border-crm-border px-3 py-2 text-xs text-crm-fg"
                        >
                            Cancelar
                        </button>
                    </div>
                </form>
            )}

            {/* Listado de casos */}
            {loading && !data ? (
                <p className="text-xs text-crm-fg-muted">Cargando casos de posventa y garantías…</p>
            ) : cases.length === 0 ? (
                <div className="rounded-xl border border-crm-border bg-crm-surface p-8 text-center text-xs text-crm-fg-muted">
                    No hay casos de posventa y garantías registrados todavía.
                </div>
            ) : (
                <div className="space-y-4" data-testid="warranty-cases-list">
                    {cases.map(item => {
                        const tl = item.timeline || {};
                        const fin = item.financialImpact;
                        const dForm = decisionForms[item._id] || {
                            coverageDecision: item.coverageDecision === 'pendiente_decision' ? 'cubierta_total' : item.coverageDecision,
                            responsibility: item.responsibility === 'pendiente_definicion' ? 'agencia' : item.responsibility,
                            totalApprovedCost: fin?.totalApprovedCost || '',
                            reason: item.coverageDecisionReason || ''
                        };
                        const rForm = repairForms[item._id] || { providerName: '', description: '', daysInRepair: '', repairCost: '', freightCost: '' };

                        return (
                            <article
                                key={item._id}
                                data-warranty-case={item._id}
                                className="rounded-xl border border-crm-border bg-crm-surface p-4 space-y-3.5"
                            >
                                {/* Cabecera del caso */}
                                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-crm-border pb-3">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${DECISION_BADGE[item.coverageDecision] || DECISION_BADGE.pendiente_decision}`}>
                                                {item.coverageDecisionLabel}
                                            </span>
                                            <span className="rounded border border-crm-border bg-crm-bg px-2 py-0.5 text-[10px] font-semibold text-crm-fg">
                                                Responsabilidad: {item.responsibilityLabel}
                                            </span>
                                        </div>
                                        <h3 className="text-base font-bold text-white">{item.title}</h3>
                                        <div className="flex flex-wrap items-center gap-2 text-xs text-crm-fg-muted">
                                            <span><strong className="text-crm-fg">{item.client?.name || 'Cliente'}</strong></span>
                                            <span>·</span>
                                            <span>{item.vehicle?.label || 'Vehículo'} {item.vehicle?.plateOrVin ? `(${item.vehicle.plateOrVin})` : ''}</span>
                                            <span>·</span>
                                            {item.saleId && (
                                                <Link href={`/admin/ventas/${item.saleId}`} className="inline-flex items-center gap-1 text-blue-400 underline">
                                                    Ver venta <ExternalLink size={11} />
                                                </Link>
                                            )}
                                            {item.complaint && (
                                                <>
                                                    <span>·</span>
                                                    <span className="text-amber-300">Reclamo vinculado: {item.complaint.title} ({item.complaint.status})</span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    <div className="text-right text-[11px] text-crm-fg-muted">
                                        <div>Reportado: <strong className="text-crm-fg">{formatDateAr(item.reportedAt)}</strong></div>
                                        <div>Condición: <strong className="text-crm-fg">{tl.vehicleCondition}</strong></div>
                                    </div>
                                </div>

                                {/* Vencimientos legales y prolongación Art. 16 */}
                                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                                    <div className="rounded-lg border border-crm-border bg-crm-bg p-2.5">
                                        <div className="flex items-center gap-1 text-[10px] uppercase text-crm-fg-muted">
                                            <Calendar size={11} /> Entrega y plazo legal base
                                        </div>
                                        <div className="mt-0.5 font-bold text-white">
                                            Entrega: {tl.deliveryDateAr || 'Sin fecha'}
                                        </div>
                                        <div className="text-[11px] text-crm-fg-muted">
                                            Base ({tl.effectiveMonths} meses): {tl.legalBaseExpiryDateAr || '—'}
                                        </div>
                                    </div>

                                    <div className="rounded-lg border border-crm-border bg-crm-bg p-2.5">
                                        <div className="flex items-center gap-1 text-[10px] uppercase text-crm-fg-muted">
                                            <Wrench size={11} /> Prolongación Art. 16 (taller)
                                        </div>
                                        <div className="mt-0.5 font-bold tabular-nums text-blue-300">
                                            +{tl.repairSuspensionDays || 0} días en reparación
                                        </div>
                                        <div className="text-[11px] text-crm-fg-muted">
                                            Vencimiento extendido: <strong className="text-white">{tl.extendedExpiryDateAr || '—'}</strong>
                                        </div>
                                    </div>

                                    <div className="rounded-lg border border-crm-border bg-crm-bg p-2.5">
                                        <div className="flex items-center gap-1 text-[10px] uppercase text-crm-fg-muted">
                                            <Clock size={11} /> Referencia de plazo (orientativa)
                                        </div>
                                        <div className={`mt-0.5 font-bold ${
                                            tl.withinLegalWarrantyAtReference === true
                                                ? 'text-emerald-300'
                                                : tl.withinLegalWarrantyAtReference === false
                                                    ? 'text-amber-300'
                                                    : 'text-crm-fg-muted'
                                        }`}>
                                            {tl.statusLabel}
                                        </div>
                                        <div className="text-[10px] text-crm-fg-muted">
                                            Vicios ocultos (CCCN 6m): {tl.hiddenDefectExpiryDateAr || '—'}
                                        </div>
                                    </div>

                                    {canViewFinancials && fin ? (
                                        <div className="rounded-lg border border-crm-border bg-crm-bg p-2.5">
                                            <div className="text-[10px] uppercase text-crm-fg-muted">Impacto en Rentabilidad (1 sola vez)</div>
                                            <div className="mt-0.5 font-bold tabular-nums text-white">
                                                Gasto propio: {fmtMoney(fin.ownCostAmount, fin.currency)}
                                            </div>
                                            <div className={`text-[11px] ${fin.paymentStatus === 'pagado' ? 'text-emerald-300' : 'text-amber-300'}`}>
                                                {fin.paymentStatusLabel}
                                                {fin.accruedInProfitability ? ' · Imputado' : ' · Sin impacto propio'}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="rounded-lg border border-crm-border bg-crm-bg p-2.5">
                                            <div className="text-[10px] uppercase text-crm-fg-muted">Importes financieros</div>
                                            <div className="mt-0.5 text-[11px] text-crm-fg-muted">Reservados a Dirección / Rentabilidad</div>
                                        </div>
                                    )}
                                </div>

                                {/* Reparaciones registradas */}
                                <div className="rounded-lg border border-crm-border bg-crm-bg p-3 space-y-2 text-xs">
                                    <div className="font-bold text-white flex items-center gap-1.5">
                                        <Wrench size={13} className="text-blue-400" />
                                        Reparaciones vinculadas ({item.repairs.length})
                                    </div>
                                    {item.repairs.length > 0 ? (
                                        <ul className="space-y-1 text-[11px] text-crm-fg">
                                            {item.repairs.map(rep => (
                                                <li key={rep._id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-crm-surface px-2.5 py-1.5">
                                                    <span>
                                                        <strong>{rep.description}</strong>
                                                        {rep.providerName ? ` · ${rep.providerName}` : ''}
                                                        {' · '}<span className="text-blue-300">{rep.daysInRepair} días en taller</span>
                                                    </span>
                                                    {canViewFinancials && (
                                                        <span className="tabular-nums text-crm-fg-muted">
                                                            Reparación: {fmtMoney(rep.repairCost, rep.currency)}
                                                            {rep.freightCost > 0 ? ` + Traslado: ${fmtMoney(rep.freightCost, rep.currency)}` : ''}
                                                        </span>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="text-[11px] text-crm-fg-muted">Sin reparaciones registradas aún.</p>
                                    )}

                                    <details className="pt-1">
                                        <summary className="cursor-pointer text-[11px] font-semibold text-blue-400">+ Registrar reparación / días en taller</summary>
                                        <form onSubmit={e => handleAddRepair(item, e)} className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5 items-end">
                                            <input
                                                type="text"
                                                required
                                                placeholder="Descripción trabajo *"
                                                value={rForm.description}
                                                onChange={e => setRepairForms(prev => ({ ...prev, [item._id]: { ...rForm, description: e.target.value } }))}
                                                className="rounded border border-crm-border bg-crm-surface px-2 py-1.5 text-xs text-crm-fg"
                                            />
                                            <input
                                                type="text"
                                                placeholder="Taller / proveedor"
                                                value={rForm.providerName}
                                                onChange={e => setRepairForms(prev => ({ ...prev, [item._id]: { ...rForm, providerName: e.target.value } }))}
                                                className="rounded border border-crm-border bg-crm-surface px-2 py-1.5 text-xs text-crm-fg"
                                            />
                                            <input
                                                type="number"
                                                min={0}
                                                placeholder="Días taller (Art. 16)"
                                                value={rForm.daysInRepair}
                                                onChange={e => setRepairForms(prev => ({ ...prev, [item._id]: { ...rForm, daysInRepair: e.target.value } }))}
                                                className="rounded border border-crm-border bg-crm-surface px-2 py-1.5 text-xs text-crm-fg"
                                            />
                                            <input
                                                type="number"
                                                min={0}
                                                placeholder="Costo reparación"
                                                value={rForm.repairCost}
                                                onChange={e => setRepairForms(prev => ({ ...prev, [item._id]: { ...rForm, repairCost: e.target.value } }))}
                                                className="rounded border border-crm-border bg-crm-surface px-2 py-1.5 text-xs text-crm-fg"
                                            />
                                            <button
                                                type="submit"
                                                disabled={busyId === item._id}
                                                className="rounded bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-500 disabled:opacity-50"
                                            >
                                                Agregar
                                            </button>
                                        </form>
                                    </details>
                                </div>

                                {/* Decisión humana y pago posterior */}
                                <div className="rounded-lg border border-crm-border bg-crm-bg p-3 space-y-2 text-xs">
                                    {item.coverageDecidedAt ? (
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="space-y-0.5">
                                                <div className="flex items-center gap-1.5 font-semibold text-white">
                                                    <CheckCircle2 size={13} className="text-emerald-400" />
                                                    <span>Decisión humana registrada por {item.coverageDecidedBy} el {formatDateAr(item.coverageDecidedAt)}</span>
                                                </div>
                                                <p className="text-[11px] text-crm-fg-muted">
                                                    <strong>Motivo:</strong> {item.coverageDecisionReason}
                                                </p>
                                            </div>
                                            {canDecideCoverage && fin?.accruedInProfitability && fin.paymentStatus !== 'pagado' && (
                                                <button
                                                    type="button"
                                                    disabled={busyId === item._id}
                                                    onClick={() => handleMarkPaid(item)}
                                                    className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                                                >
                                                    Registrar pago posterior (sin duplicar en Rentabilidad)
                                                </button>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-1.5 text-amber-300 font-semibold">
                                            <AlertTriangle size={13} />
                                            <span>Pendiente de decisión humana de cobertura y responsabilidad.</span>
                                        </div>
                                    )}

                                    {canDecideCoverage && (
                                        <details open={!item.coverageDecidedAt}>
                                            <summary className="cursor-pointer text-[11px] font-semibold text-crm-fg-muted hover:text-white">
                                                {item.coverageDecidedAt ? 'Actualizar decisión humana' : 'Registrar decisión humana de cobertura'}
                                            </summary>
                                            <form onSubmit={e => handleDecide(item, e)} className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 items-end">
                                                <label className="grid gap-1 text-[11px] text-crm-fg-muted">
                                                    Decisión humana
                                                    <select
                                                        value={dForm.coverageDecision}
                                                        onChange={e => setDecisionForms(prev => ({ ...prev, [item._id]: { ...dForm, coverageDecision: e.target.value } }))}
                                                        className="rounded border border-crm-border bg-crm-surface px-2 py-1.5 text-xs text-crm-fg"
                                                    >
                                                        <option value="cubierta_total">Cubierta total (garantía)</option>
                                                        <option value="cubierta_parcial">Cubierta parcial</option>
                                                        <option value="cortesia_comercial">Cortesía comercial</option>
                                                        <option value="rechazada">Rechazada</option>
                                                    </select>
                                                </label>
                                                <label className="grid gap-1 text-[11px] text-crm-fg-muted">
                                                    Responsabilidad
                                                    <select
                                                        value={dForm.responsibility}
                                                        onChange={e => setDecisionForms(prev => ({ ...prev, [item._id]: { ...dForm, responsibility: e.target.value } }))}
                                                        className="rounded border border-crm-border bg-crm-surface px-2 py-1.5 text-xs text-crm-fg"
                                                    >
                                                        <option value="agencia">AutoSporting (100%)</option>
                                                        <option value="compartida_socio">Compartida con socio</option>
                                                        <option value="proveedor">Proveedor / taller tercero</option>
                                                        <option value="cliente">Cliente / comprador</option>
                                                    </select>
                                                </label>
                                                <label className="grid gap-1 text-[11px] text-crm-fg-muted">
                                                    Costo total aprobado ({fin?.currency || 'ARS'})
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        placeholder="Ej: 350000"
                                                        value={dForm.totalApprovedCost}
                                                        onChange={e => setDecisionForms(prev => ({ ...prev, [item._id]: { ...dForm, totalApprovedCost: e.target.value } }))}
                                                        className="rounded border border-crm-border bg-crm-surface px-2 py-1.5 text-xs text-crm-fg"
                                                    />
                                                </label>
                                                <button
                                                    type="submit"
                                                    disabled={busyId === item._id || String(dForm.reason || '').trim().length < 3}
                                                    className="rounded bg-crm-red px-3 py-1.5 text-xs font-bold text-white hover:bg-crm-red-hover disabled:opacity-50"
                                                >
                                                    Confirmar decisión
                                                </button>
                                                <label className="grid gap-1 text-[11px] text-crm-fg-muted sm:col-span-2 lg:col-span-4">
                                                    Motivo de la decisión (obligatorio) *
                                                    <input
                                                        type="text"
                                                        required
                                                        placeholder="Ej: Falla mecánica dentro de los 3 meses de garantía legal (Ley 24.240 Art. 11); se aprueba reparación en taller."
                                                        value={dForm.reason}
                                                        onChange={e => setDecisionForms(prev => ({ ...prev, [item._id]: { ...dForm, reason: e.target.value } }))}
                                                        className="rounded border border-crm-border bg-crm-surface px-2.5 py-1.5 text-xs text-crm-fg"
                                                    />
                                                </label>
                                            </form>
                                        </details>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
