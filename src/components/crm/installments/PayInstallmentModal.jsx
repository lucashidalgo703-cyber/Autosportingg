import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { X, HandCoins, AlertCircle, Upload, User, Car, Hash, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';

const roundMoney = (val) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
};

const pickPreferredAccount = (compatibleAccounts, currency) => {
    if (!compatibleAccounts.length) return null;
    const isUsd = String(currency || 'ARS').toUpperCase() === 'USD';
    const exactMatch = compatibleAccounts.find(a =>
        isUsd
            ? /^autosport\s*srl\s*usd$/i.test(String(a.name || '').trim())
            : /^autosport\s*srl$/i.test(String(a.name || '').trim())
    );
    if (exactMatch) return exactMatch;
    const partialMatch = compatibleAccounts.find(a => /^autosport\s*srl/i.test(String(a.name || '').trim()));
    return partialMatch || compatibleAccounts[0];
};

const resolveClientInfo = (installment) => {
    const raw = installment?.client || installment?.clientId || installment?.saleId?.clientId || {};
    const composed = [raw.firstName, raw.lastName].filter(Boolean).join(' ').trim();
    return {
        id: raw._id || null,
        name: raw.fullName || composed || installment?.customerName || 'Sin cliente',
        phone: raw.phone || installment?.customerPhone || '',
        dni: raw.dni || ''
    };
};

const resolveVehicleInfo = (installment) => {
    const raw = installment?.vehicle || installment?.vehicleId || installment?.saleId?.vehicleId || {};
    const base = [raw.brand, raw.name].filter(Boolean).join(' ').trim();
    const label = raw.label || [base, raw.year].filter(Boolean).join(' ').trim() || 'Sin vehículo';
    return {
        label,
        plate: raw.plateOrVin || ''
    };
};

export default function PayInstallmentModal({ isOpen, onClose, installment, accounts, onPay, isSubmitting, pendingPayment = null }) {
    const [formData, setFormData] = useState({
        accountId: '',
        amount: '',
        paymentMethod: 'transferencia',
        notes: 'Cobro de cuota'
    });
    const [localSubmitting, setLocalSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const idempotencyRef = useRef('');

    const busy = Boolean(isSubmitting || localSubmitting);

    useEffect(() => {
        if (isOpen && installment) {
            const balance = roundMoney(Math.max(0, Number(installment.amount || 0) - Number(installment.paidAmount || 0)));
            const compatibleAccounts = (accounts || []).filter(a => a.currency === installment.currency && a.isActive !== false);
            const preferred = pickPreferredAccount(compatibleAccounts, installment.currency);

            idempotencyRef.current = `inst-pay-${installment._id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            setFormData({
                accountId: preferred ? preferred._id : 'manual_no_account',
                amount: balance > 0 ? String(balance) : '',
                paymentMethod: preferred?.type === 'Efectivo' ? 'efectivo' : 'transferencia',
                notes: 'Cobro de cuota'
            });
            setError(null);
            setLocalSubmitting(false);
        }
    }, [isOpen, installment, accounts]);

    if (!isOpen || !installment) return null;

    const compatibleAccounts = (accounts || []).filter(a => a.currency === installment.currency && a.isActive !== false);
    const balance = roundMoney(Math.max(0, Number(installment.amount || 0) - Number(installment.paidAmount || 0)));
    const values = pendingPayment || formData;
    const fieldsDisabled = busy || Boolean(pendingPayment);
    const selectedAccount = compatibleAccounts.find(a => a._id === values.accountId) || null;

    const clientInfo = resolveClientInfo(installment);
    const vehicleInfo = resolveVehicleInfo(installment);
    const instNum = Number(installment.installmentNumber || 1);
    const totalInst = Math.max(
        Number(installment.planProgress?.totalInstallments || 0),
        Number(installment.totalInstallments || 0),
        Number(installment.monthlyPlanSize || 0),
        instNum,
        1
    );
    const planProgress = installment.planProgress || null;
    const paidCount = Number(planProgress?.paidCount ?? 0);
    const currentInst = Number(planProgress?.currentInstallmentNumber || instNum);

    const handleSubmit = async (e) => {
        if (e?.preventDefault) e.preventDefault();
        if (busy) return;
        setError(null);

        if (!values.accountId) {
            setError('Debe seleccionar una cuenta o elegir cobro directo');
            return;
        }

        const parsedAmount = roundMoney(String(values.amount || '').replace(',', '.'));
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            setError('El monto debe ser mayor a 0');
            return;
        }

        if (!pendingPayment && parsedAmount > balance + 0.01) {
            setError(`El monto no puede superar el saldo pendiente (${installment.currency} ${balance.toLocaleString('es-AR')})`);
            return;
        }

        const clampedAmount = parsedAmount > balance ? balance : parsedAmount;
        if (!idempotencyRef.current) {
            idempotencyRef.current = `inst-pay-${installment._id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        }

        setLocalSubmitting(true);
        try {
            await onPay(installment._id, pendingPayment || {
                amount: clampedAmount,
                accountId: formData.accountId,
                isManual: formData.accountId === 'manual_no_account',
                paymentMethod: formData.paymentMethod,
                notes: formData.notes,
                receiptStatus: formData.accountId === 'manual_no_account' ? 'no_aplica' : 'pendiente',
                idempotencyKey: idempotencyRef.current
            });
        } catch (err) {
            const msg = err?.message || 'No se pudo registrar el cobro. Volvé a intentar.';
            setError(msg);
            toast.error(msg);
            idempotencyRef.current = '';
        } finally {
            setLocalSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => !busy && onClose()}></div>
            <div className="bg-crm-surface border border-neutral-800 rounded-2xl w-full max-w-md max-h-[90vh] relative z-10 flex flex-col shadow-2xl overflow-hidden">

                <div className="p-5 border-b border-neutral-800 flex justify-between items-center shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center border border-blue-500/30">
                            <HandCoins size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-white">Saldar Cuota</h2>
                            <p className="text-xs text-neutral-400 mt-0.5">
                                Cuota #{instNum} de {totalInst} — {installment.currency} {Number(installment.amount || 0).toLocaleString('es-AR')}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 flex items-center justify-center rounded-xl bg-crm-surface-raised/50 text-neutral-400 hover:text-white hover:bg-crm-surface-raised transition-colors"
                        disabled={busy}
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="p-5 overflow-y-auto">
                    <form id="pay-installment-form" noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">

                        {error && (
                            <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-400 flex items-center gap-2">
                                <AlertCircle size={16} className="shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}

                        {pendingPayment && !busy && (
                            <p role="status" className="text-sm text-amber-300">
                                Falta la confirmación de este cobro. Volvé a enviarlo con los mismos datos.
                            </p>
                        )}

                        {/* Detalle del cliente, vehículo y avance de cuotas */}
                        <div className="p-3.5 bg-black/40 border border-neutral-800 rounded-xl space-y-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2 min-w-0">
                                    <User size={14} className="text-neutral-400 shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                        <span className="text-[10px] uppercase tracking-wider text-neutral-500 block font-bold">Cliente</span>
                                        <span className="text-white font-bold block truncate">{clientInfo.name}</span>
                                        {(clientInfo.phone || clientInfo.dni) && (
                                            <span className="text-[11px] text-neutral-400 font-mono block">
                                                {[clientInfo.phone, clientInfo.dni ? `DNI ${clientInfo.dni}` : ''].filter(Boolean).join(' · ')}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                {clientInfo.id && (
                                    <Link
                                        href={`/admin/clientes/${clientInfo.id}`}
                                        className="shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold text-blue-400 hover:text-blue-300 underline"
                                    >
                                        Ver cliente
                                        <ExternalLink size={10} />
                                    </Link>
                                )}
                            </div>

                            <div className="border-t border-neutral-800/80 pt-2 flex items-start gap-2">
                                <Car size={14} className="text-neutral-400 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                    <span className="text-[10px] uppercase tracking-wider text-neutral-500 block font-bold">Vehículo comprado</span>
                                    <span className="text-white font-bold block truncate">{vehicleInfo.label}</span>
                                    {vehicleInfo.plate && (
                                        <span className="text-[11px] text-neutral-400 font-mono">{vehicleInfo.plate}</span>
                                    )}
                                </div>
                            </div>

                            <div className="border-t border-neutral-800/80 pt-2 grid grid-cols-2 gap-2">
                                <div className="flex items-start gap-2">
                                    <Hash size={14} className="text-neutral-400 shrink-0 mt-0.5" />
                                    <div>
                                        <span className="text-[10px] uppercase tracking-wider text-neutral-500 block font-bold">N° de cuota</span>
                                        <span className="text-white font-mono font-bold">Cuota #{instNum} de {totalInst}</span>
                                    </div>
                                </div>
                                <div>
                                    <span className="text-[10px] uppercase tracking-wider text-neutral-500 block font-bold">Qué cuota va</span>
                                    <span className="text-sky-400 font-semibold block">
                                        {planProgress?.allPaid
                                            ? `Plan completo (${paidCount}/${totalInst})`
                                            : `Va por la #${currentInst} (${paidCount}/${totalInst} pagadas)`}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="p-3.5 bg-black/40 border border-neutral-800 rounded-xl">
                            <div className="flex justify-between items-center">
                                <span className="text-sm text-neutral-400">Saldo Pendiente</span>
                                <span className="text-lg font-black text-white">{installment.currency} {balance.toLocaleString('es-AR')}</span>
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2 block">Cuenta de Caja (Destino)</label>
                            <select
                                className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-neutral-600 transition-colors appearance-none cursor-pointer"
                                value={values.accountId}
                                onChange={(e) => {
                                    idempotencyRef.current = '';
                                    setFormData({ ...formData, accountId: e.target.value });
                                }}
                                disabled={fieldsDisabled}
                            >
                                <option value="manual_no_account">-- Cobro directo (sin movimiento de caja) --</option>
                                {compatibleAccounts.map(acc => (
                                    <option key={acc._id} value={acc._id}>
                                        {acc.name} (Saldo: {acc.currency} {Number(acc.balance).toLocaleString('es-AR')})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex gap-4">
                            <div className="flex-1">
                                <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2 block">Monto a Cobrar</label>
                                <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500 font-bold">$</span>
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 pl-8 text-sm text-white focus:outline-none focus:border-neutral-600 transition-colors"
                                        value={values.amount}
                                        onChange={(e) => {
                                            idempotencyRef.current = '';
                                            setFormData({ ...formData, amount: e.target.value });
                                        }}
                                        disabled={fieldsDisabled}
                                    />
                                </div>
                            </div>

                            <div className="flex-1">
                                <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2 block">Método</label>
                                <select
                                    className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-neutral-600 transition-colors appearance-none cursor-pointer"
                                    value={values.paymentMethod}
                                    onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                                    disabled={fieldsDisabled}
                                >
                                    <option value="efectivo">Efectivo</option>
                                    <option value="transferencia">Transferencia</option>
                                    <option value="tarjeta">Tarjeta</option>
                                    <option value="otro">Otro</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2 block">Notas (Opcional)</label>
                            <input
                                type="text"
                                className="w-full bg-black border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-neutral-600 transition-colors"
                                value={values.notes}
                                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                placeholder="Ref:..."
                                disabled={fieldsDisabled}
                            />
                        </div>

                        {selectedAccount && (
                            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                                <Upload size={14} className="shrink-0 mt-0.5 text-amber-300" />
                                <span>
                                    Se acreditará en <strong className="text-white">{selectedAccount.name}</strong> y quedará en Movimientos con <strong className="text-amber-300">comprobante pendiente de subir</strong>.
                                </span>
                            </div>
                        )}

                    </form>
                </div>

                <div className="p-5 border-t border-neutral-800 shrink-0 flex gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 px-4 py-3 rounded-xl font-bold text-sm text-white bg-crm-surface-raised hover:bg-neutral-700 transition-colors"
                        disabled={busy}
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={handleSubmit}
                        className="flex-1 px-4 py-3 rounded-xl font-bold text-sm text-white bg-blue-600 hover:bg-blue-500 transition-colors flex justify-center items-center gap-2 disabled:opacity-50"
                        disabled={busy}
                    >
                        {busy ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                Procesando...
                            </>
                        ) : (
                            'Registrar Cobro'
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
