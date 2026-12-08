"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { X, History, Calendar, CheckCircle2, AlertTriangle, ArrowRight, Clock, FileText, User, Car, Hash, ExternalLink } from 'lucide-react';

export default function InstallmentHistoryModal({
    isOpen,
    onClose,
    installmentId
}) {
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        const controller = new AbortController();
        setData(null);
        setError(null);
        if (isOpen && installmentId) {
            setLoading(true);
            const token = localStorage.getItem('token');
            fetch(`/api/admin/installments/${installmentId}/history`, {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
                signal: controller.signal
            })
                .then(async response => {
                    if (response.status === 404) throw new Error('Cuota no encontrada.');
                    if (!response.ok) throw new Error('No se pudo cargar el historial de esta cuota.');
                    const result = await response.json();
                    if (!result.ok || !result.installment) throw new Error('Historial no disponible.');
                    if (!controller.signal.aborted) setData(result);
                })
                .catch(err => {
                    if (!controller.signal.aborted) setError(err.message);
                })
                .finally(() => {
                    if (!controller.signal.aborted) setLoading(false);
                });
        }
        return () => controller.abort();
    }, [isOpen, installmentId]);

    if (!isOpen) return null;

    const inst = data?.installment;
    const client = data?.client || inst?.client || inst?.clientId || inst?.saleId?.clientId || null;
    const vehicle = data?.vehicle || inst?.vehicle || inst?.vehicleId || inst?.saleId?.vehicleId || null;
    const planProgress = data?.planProgress || inst?.planProgress || null;
    const historyList = data?.rescheduleHistory || [];
    const auditLogs = data?.installmentAuditLog || [];
    const txs = data?.transactions || [];

    const curr = inst?.currency === 'USD' ? 'USD' : '$';
    const instNum = Number(inst?.installmentNumber || 1);
    const totalInst = Math.max(
        Number(planProgress?.totalInstallments || 0),
        Number(inst?.totalInstallments || 0),
        Number(inst?.monthlyPlanSize || 0),
        instNum,
        1
    );
    const paidCount = Number(planProgress?.paidCount ?? 0);
    const pendingCount = Number(planProgress?.pendingCount ?? Math.max(0, totalInst - paidCount));
    const currentInst = Number(planProgress?.currentInstallmentNumber || instNum);
    const clientName = client?.fullName || [client?.firstName, client?.lastName].filter(Boolean).join(' ').trim() || inst?.customerName || 'Sin cliente';
    const clientPhone = client?.phone || inst?.customerPhone || '';
    const clientDni = client?.dni || '';
    const clientEmail = client?.email || '';
    const vehicleLabel = vehicle?.label || [vehicle?.brand, vehicle?.name, vehicle?.year].filter(Boolean).join(' ').trim() || 'Sin vehículo';
    const vehiclePlate = vehicle?.plateOrVin || '';
    const saleId = inst?.saleId?._id || (typeof inst?.saleId === 'string' ? inst.saleId : null);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden shadow-2xl flex flex-col">
                {/* Header */}
                <div className="p-5 border-b border-neutral-800 flex items-center justify-between bg-crm-surface">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                            <History size={20} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-white">Historial de Cuota</h3>
                            <p className="text-xs text-neutral-400">
                                {inst ? `Cuota #${instNum} de ${totalInst} — ${curr} ${Number(inst.amount || 0).toLocaleString('es-AR')}` : (error ? 'Detalle de la cuota' : 'Cargando historial...')}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto space-y-6">
                    {loading ? (
                        <div className="py-12 flex flex-col items-center justify-center text-neutral-400 gap-3">
                            <div className="w-6 h-6 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
                            <span className="text-xs">Cargando historial...</span>
                        </div>
                    ) : error ? (
                        <p role="alert" className="text-sm text-red-400">{error}</p>
                    ) : inst && (
                        <>
                            {/* Detalle de Cliente, Vehículo y Avance del Plan */}
                            <div className="bg-black/40 border border-neutral-800/80 rounded-xl p-4 space-y-3">
                                <h4 className="text-[11px] uppercase tracking-wider font-bold text-neutral-400">
                                    Cliente, Vehículo y Avance de Cuotas
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                    <div className="rounded-lg bg-neutral-900/70 border border-neutral-800/80 p-3 space-y-1">
                                        <div className="flex items-center justify-between gap-1">
                                            <span className="text-neutral-500 text-[10px] uppercase font-bold inline-flex items-center gap-1">
                                                <User size={11} /> Cliente
                                            </span>
                                            {client?._id && (
                                                <Link
                                                    href={`/admin/clientes/${client._id}`}
                                                    className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300 underline font-semibold"
                                                >
                                                    Ver ficha <ExternalLink size={10} />
                                                </Link>
                                            )}
                                        </div>
                                        <div className="font-bold text-white">{clientName}</div>
                                        {clientPhone && <div className="text-[11px] text-neutral-400 font-mono">{clientPhone}</div>}
                                        {clientDni && <div className="text-[11px] text-neutral-400 font-mono">DNI: {clientDni}</div>}
                                        {clientEmail && <div className="text-[11px] text-neutral-500 truncate">{clientEmail}</div>}
                                    </div>

                                    <div className="rounded-lg bg-neutral-900/70 border border-neutral-800/80 p-3 space-y-1">
                                        <div className="flex items-center justify-between gap-1">
                                            <span className="text-neutral-500 text-[10px] uppercase font-bold inline-flex items-center gap-1">
                                                <Car size={11} /> Vehículo comprado
                                            </span>
                                            {saleId && (
                                                <Link
                                                    href={`/admin/ventas/${saleId}`}
                                                    className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300 underline font-semibold"
                                                >
                                                    Ver venta <ExternalLink size={10} />
                                                </Link>
                                            )}
                                        </div>
                                        <div className="font-bold text-white">{vehicleLabel}</div>
                                        {vehiclePlate && <div className="text-[11px] text-neutral-400 font-mono">{vehiclePlate}</div>}
                                    </div>

                                    <div className="rounded-lg bg-neutral-900/70 border border-neutral-800/80 p-3 space-y-1">
                                        <span className="text-neutral-500 text-[10px] uppercase font-bold inline-flex items-center gap-1">
                                            <Hash size={11} /> Estado del plan
                                        </span>
                                        <div className="font-bold text-white font-mono">Cuota #{instNum} de {totalInst}</div>
                                        <div className={`text-[11px] font-semibold ${planProgress?.allPaid ? 'text-emerald-400' : 'text-sky-400'}`}>
                                            {planProgress?.allPaid
                                                ? `Plan completo (${paidCount}/${totalInst} pagadas)`
                                                : `Va por la cuota #${currentInst}`}
                                        </div>
                                        <div className="text-[10px] text-neutral-400 font-mono">
                                            {paidCount} pagadas · {pendingCount} pendientes
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Cronograma Original */}
                            <div className="bg-black/40 border border-neutral-800/80 rounded-xl p-4">
                                <h4 className="text-[11px] uppercase tracking-wider font-bold text-neutral-400 mb-2">
                                    Cronograma y Datos Iniciales
                                </h4>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                                    <div>
                                        <span className="text-neutral-500 block text-[10px]">Vencimiento Original</span>
                                        <span className="text-white font-mono font-bold">
                                            {inst?.originalDueDate ? new Date(inst.originalDueDate).toLocaleDateString('es-AR') : (inst?.dueDate ? new Date(inst.dueDate).toLocaleDateString('es-AR') : '-')}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-neutral-500 block text-[10px]">Importe Original</span>
                                        <span className="text-white font-mono font-bold">
                                            {curr} {Number(inst?.amount || 0).toLocaleString('es-AR')}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-neutral-500 block text-[10px]">Total Cobrado</span>
                                        <span className="text-emerald-400 font-mono font-bold">
                                            {curr} {Number(inst?.paidAmount || 0).toLocaleString('es-AR')}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-neutral-500 block text-[10px]">Saldo Pendiente</span>
                                        <span className="text-amber-400 font-mono font-bold">
                                            {curr} {Math.max(0, Number(inst?.amount || 0) - Number(inst?.paidAmount || 0)).toLocaleString('es-AR')}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Reprogramaciones */}
                            <div>
                                <h4 className="text-xs uppercase tracking-wider font-bold text-neutral-300 mb-3 flex items-center gap-2">
                                    <Clock size={14} className="text-amber-400" />
                                    Historial de Reprogramaciones ({historyList.length})
                                </h4>
                                {historyList.length === 0 ? (
                                    <div className="text-xs text-neutral-500 italic p-3 bg-black/20 border border-neutral-800/40 rounded-xl">
                                        No se han registrado reprogramaciones para esta cuota.
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {historyList.map((item, idx) => (
                                            <div
                                                key={idx}
                                                className={`p-3.5 rounded-xl border text-xs ${
                                                    item.isCancelled
                                                        ? 'bg-red-500/5 border-red-500/20 opacity-75'
                                                        : 'bg-amber-500/5 border-amber-500/20'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between mb-1.5">
                                                    <div className="flex items-center gap-2 font-mono">
                                                        <span className="text-neutral-400">
                                                            {new Date(item.previousDate).toLocaleDateString('es-AR')}
                                                        </span>
                                                        <ArrowRight size={12} className="text-neutral-500" />
                                                        <span className="text-amber-400 font-bold">
                                                            {new Date(item.newDate).toLocaleDateString('es-AR')}
                                                        </span>
                                                    </div>
                                                    <span className="text-[10px] text-neutral-500">
                                                        {new Date(item.date).toLocaleDateString('es-AR')} por {item.user}
                                                    </span>
                                                </div>
                                                <p className="text-neutral-200">
                                                    <strong>Motivo:</strong> {item.reason}
                                                </p>
                                                {item.notes && (
                                                    <p className="text-neutral-400 text-[11px] mt-0.5">
                                                        <strong>Notas:</strong> {item.notes}
                                                    </p>
                                                )}
                                                {item.isCancelled && (
                                                    <div className="mt-2 pt-2 border-t border-red-500/20 text-red-400 text-[11px]">
                                                        <strong>Reprogramación cancelada:</strong> {item.cancelReason || 'Sin motivo especificado'}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Cobros registrados */}
                            <div>
                                <h4 className="text-xs uppercase tracking-wider font-bold text-neutral-300 mb-3 flex items-center gap-2">
                                    <CheckCircle2 size={14} className="text-emerald-400" />
                                    Cobros y Movimientos de Caja ({txs.length})
                                </h4>
                                {txs.length === 0 ? (
                                    <div className="text-xs text-neutral-500 italic p-3 bg-black/20 border border-neutral-800/40 rounded-xl">
                                        No se han registrado cobros para esta cuota aún.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {txs.map((tx, idx) => (
                                            <div
                                                key={idx}
                                                className="p-3 bg-emerald-500/5 border border-emerald-500/20 rounded-xl text-xs flex justify-between items-center"
                                            >
                                                <div>
                                                    <span className="font-bold text-white block">
                                                        {tx.concept || 'Cobro de cuota'}
                                                    </span>
                                                    <span className="text-[11px] text-neutral-400">
                                                        {new Date(tx.date || tx.createdAt).toLocaleDateString('es-AR')} — {tx.paymentMethod || 'Efectivo'}
                                                    </span>
                                                </div>
                                                <span className="text-sm font-mono font-bold text-emerald-400">
                                                    +{tx.currency === 'USD' ? 'USD' : '$'} {Number(tx.amount || 0).toLocaleString('es-AR')}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Auditoría del sistema */}
                            {auditLogs.length > 0 && (
                                <div>
                                    <h4 className="text-xs uppercase tracking-wider font-bold text-neutral-400 mb-2">
                                        Bitácora del Sistema
                                    </h4>
                                    <div className="space-y-1.5 text-[11px] text-neutral-400 bg-black/20 border border-neutral-800/40 rounded-xl p-3 max-h-40 overflow-y-auto">
                                        {auditLogs.map((log, idx) => (
                                            <div key={idx} className="flex justify-between items-start py-1 border-b border-neutral-800/30 last:border-0">
                                                <span>{log.description || log.action}</span>
                                                <span className="text-neutral-500 font-mono text-[10px] shrink-0 ml-2">
                                                    {new Date(log.date).toLocaleDateString('es-AR')} ({log.user})
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-neutral-800 bg-crm-surface flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs transition-colors"
                    >
                        Cerrar
                    </button>
                </div>
            </div>
        </div>
    );
}
