import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
    AlertTriangle,
    ArrowDownLeft,
    ArrowLeftRight,
    ArrowUpRight,
    Banknote,
    Calendar,
    CheckCircle2,
    CornerDownLeft,
    Download,
    Eye,
    FilterX,
    ImageUp,
    Landmark,
    Layers,
    Link2,
    Loader2,
    Lock,
    MoreHorizontal,
    Pencil,
    Plus,
    RotateCcw,
    Save,
    Search,
    SlidersHorizontal,
    Tag,
    Wallet,
    X
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../../context/AuthContext';
import { hasPermission, PERMISSIONS } from '../../../utils/adminPermissions';
import {
    formatArgentinaDate,
    hasUserDetail,
    isAutosportAccount,
    sortAccountsWithAutosportFirst,
    summarizeFinanceTransactions
} from '../../../utils/financePresentation';
import ConciliacionTab from './tabs/ConciliacionTab';

const money = (amount, currency) => {
    const abs = Number(amount || 0);
    const formatted = Math.abs(abs).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    const sign = abs < 0 ? '−' : '';
    return currency === 'USD'
        ? `${sign}USD ${formatted}`
        : `${sign}$ ${formatted} ARS`;
};

const inputClass = 'h-10 w-full min-w-0 rounded-xl border border-crm-border bg-crm-bg px-3 text-sm text-crm-fg placeholder:text-crm-fg-subtle outline-none transition focus:border-crm-red focus:ring-2 focus:ring-red-500/20';
const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-crm-border bg-crm-surface-raised px-3.5 py-2 text-xs font-semibold text-crm-fg transition hover:border-red-500/70 hover:bg-crm-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crm-red';

function formatSignedMoney(tx) {
    const isIncome = String(tx?.type || '').toLowerCase() === 'ingreso';
    const currency = tx?.currency === 'USD' ? 'USD' : 'ARS';
    const amount = Number(tx?.amount || 0).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    const sign = isIncome ? '+' : '−';
    const symbol = currency === 'USD' ? 'USD' : '$';
    return `${sign} ${symbol} ${amount}${currency === 'ARS' ? ' ARS' : ''}`;
}

export default function FinanceMovements({
    filteredTransactions = [],
    allTransactions = [],
    totalCount = 0,
    accounts = [],
    filters,
    movementMode,
    onChangeFilters,
    onClearFilters,
    onEdit,
    onDelete,
    onAssignQuota,
    onExport,
    onMonthlyClose,
    onTransfer,
    onBulkAnnul,
    onNew,
    onQuickRange,
    setMovementMode,
    onSaveDetail,
    onTransactionUpdated,
    batchContext = null,
    onClearBatch,
    showBatchUpload = false,
    onToggleBatchUpload,
    onRefreshAll,
    onOpenMotivosForBatch,
    onCreateAutosportAccount
}) {
    const { user } = useAuth();
    const canOpenSale = hasPermission(user, PERMISSIONS.VENTAS_READ);
    const canWrite = hasPermission(user, PERMISSIONS.FINANZAS_WRITE) && String(user?.role || '').toLowerCase() !== 'ventas';

    // Per-row inline "¿De qué fue?" editing state
    const [drafts, setDrafts] = useState({});
    const [savingIds, setSavingIds] = useState({});
    const [rowErrors, setRowErrors] = useState({});
    const [conflicts, setConflicts] = useState({});
    const [recentlySaved, setRecentlySaved] = useState({});
    const [pendingFocusId, setPendingFocusId] = useState(null);
    const [previewReceipt, setPreviewReceipt] = useState(null);
    const [creatingAutosport, setCreatingAutosport] = useState(false);

    const desktopInputRefs = useRef({});
    const mobileInputRefs = useRef({});

    const activeAccounts = useMemo(
        () => sortAccountsWithAutosportFirst((accounts || []).filter(a => a && a.isActive !== false)),
        [accounts]
    );

    const consolidatedCaja = useMemo(() => {
        return activeAccounts.reduce((acc, item) => {
            const cur = item.currency === 'USD' ? 'USD' : 'ARS';
            acc[cur] += Number(item.balance || 0);
            return acc;
        }, { ARS: 0, USD: 0 });
    }, [activeAccounts]);

    const hasAutosportAccount = useMemo(
        () => activeAccounts.some(a => isAutosportAccount(a)),
        [activeAccounts]
    );

    const accountMap = useMemo(() => {
        const map = new Map();
        for (const acc of accounts || []) {
            map.set(String(acc._id), acc);
        }
        return map;
    }, [accounts]);

    const getAccountId = (tx) => String(tx?.accountId?._id || tx?.accountId || '');
    const getAccountName = (tx) => {
        if (tx?.accountId && typeof tx.accountId === 'object' && tx.accountId.name) return tx.accountId.name;
        const id = getAccountId(tx);
        if (id && accountMap.has(id)) return accountMap.get(id).name;
        return tx?.accountAssignmentStatus === 'pending' ? 'Sin cuenta asignada' : 'Sin cuenta';
    };

    // Counts for Sin motivo / Con motivo / Todos respecting batch & account filter
    const motifCounts = useMemo(() => {
        const batchSet = batchContext && Array.isArray(batchContext.ids)
            ? new Set(batchContext.ids.map(String))
            : null;
        const seen = new Set();
        let sinMotivo = 0;
        let conMotivo = 0;
        let total = 0;
        for (const tx of allTransactions || []) {
            if (!tx || !tx._id) continue;
            const id = String(tx._id);
            if (seen.has(id)) continue;
            seen.add(id);
            if (batchSet && !batchSet.has(id)) continue;
            if (filters.accountId && filters.accountId !== 'todas' && getAccountId(tx) !== String(filters.accountId)) continue;
            total++;
            if (tx.status === 'anulado') continue;
            if (hasUserDetail(tx)) conMotivo++;
            else sinMotivo++;
        }
        return { sinMotivo, conMotivo, total };
    }, [allTransactions, batchContext, filters.accountId]);

    const summary = useMemo(() => summarizeFinanceTransactions(filteredTransactions), [filteredTransactions]);
    const advancedCount = Number(filters.paymentMethod !== 'todas') + Number(filters.status !== 'todos') + Number(filters.linkedTo !== 'todas');
    const change = (key, value) => onChangeFilters({ ...filters, [key]: value });

    // Advance keyboard focus after a saved row leaves "Sin motivo"
    useEffect(() => {
        if (!pendingFocusId) return;
        const desktopEl = desktopInputRefs.current[pendingFocusId];
        const mobileEl = mobileInputRefs.current[pendingFocusId];
        const target = desktopEl && desktopEl.offsetParent !== null
            ? desktopEl
            : (mobileEl && mobileEl.offsetParent !== null ? mobileEl : (desktopEl || mobileEl));
        if (target) {
            target.focus();
            target.select?.();
        }
        setPendingFocusId(null);
    }, [pendingFocusId, filteredTransactions]);

    const getDraftValue = (tx) => {
        const id = String(tx._id);
        if (Object.prototype.hasOwnProperty.call(drafts, id)) {
            return drafts[id];
        }
        return String(tx.userDetail || '').trim();
    };

    const handleDraftChange = (txId, value) => {
        setDrafts(prev => ({ ...prev, [txId]: value }));
        if (rowErrors[txId]) {
            setRowErrors(prev => {
                const next = { ...prev };
                delete next[txId];
                return next;
            });
        }
    };

    const handleSaveRow = async (tx, { advanceFocus = false, forceOverwrite = false } = {}) => {
        if (!canWrite || typeof onSaveDetail !== 'function') return;
        const id = String(tx._id);
        const draftValue = getDraftValue(tx);
        const trimmed = String(draftValue || '').trim();

        if (movementMode === 'sin_motivo' && !trimmed) {
            setRowErrors(prev => ({ ...prev, [id]: 'Escribí un motivo antes de guardar.' }));
            return;
        }

        let nextVisibleId = null;
        if (advanceFocus && movementMode === 'sin_motivo') {
            const currentIdx = filteredTransactions.findIndex(item => String(item._id) === id);
            if (currentIdx >= 0) {
                const candidate = filteredTransactions[currentIdx + 1] || filteredTransactions[currentIdx - 1];
                if (candidate) nextVisibleId = String(candidate._id);
            }
        }

        setSavingIds(prev => ({ ...prev, [id]: true }));
        setRowErrors(prev => {
            const next = { ...prev };
            delete next[id];
            return next;
        });

        try {
            const saved = await onSaveDetail(id, {
                userDetail: trimmed,
                expectedUpdatedAt: tx.updatedAt,
                expectedUserDetail: tx.userDetail || '',
                forceOverwrite
            });

            setConflicts(prev => {
                const next = { ...prev };
                delete next[id];
                return next;
            });
            setDrafts(prev => {
                const next = { ...prev };
                delete next[id];
                return next;
            });
            setRecentlySaved(prev => ({ ...prev, [id]: true }));
            setTimeout(() => {
                setRecentlySaved(prev => {
                    const next = { ...prev };
                    delete next[id];
                    return next;
                });
            }, 2200);

            if (typeof onTransactionUpdated === 'function') {
                onTransactionUpdated(saved);
            }

            toast.success(trimmed ? 'Motivo guardado' : 'Motivo actualizado');

            if (nextVisibleId) {
                setPendingFocusId(nextVisibleId);
            }
        } catch (err) {
            if (err.status === 409 && err.currentTransaction) {
                setConflicts(prev => ({
                    ...prev,
                    [id]: {
                        serverTx: err.currentTransaction,
                        myDraft: trimmed,
                        message: err.message
                    }
                }));
                toast.error('Otra persona editó este registro. Revisá su versión antes de reemplazarla.');
            } else {
                setRowErrors(prev => ({
                    ...prev,
                    [id]: err.message || 'No se pudo guardar el motivo. Podés reintentar.'
                }));
                toast.error(err.message || 'No se pudo guardar el motivo.');
            }
        } finally {
            setSavingIds(prev => {
                const next = { ...prev };
                delete next[id];
                return next;
            });
        }
    };

    const handleAcceptServerVersion = (id) => {
        const conflict = conflicts[id];
        if (!conflict) return;
        if (typeof onTransactionUpdated === 'function') {
            onTransactionUpdated(conflict.serverTx);
        }
        setConflicts(prev => {
            const next = { ...prev };
            delete next[id];
            return next;
        });
        setDrafts(prev => {
            const next = { ...prev };
            delete next[id];
            return next;
        });
        toast.success('Se conservó la versión guardada por el otro usuario.');
    };

    const handleRowKeyDown = (event, tx) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            handleSaveRow(tx, { advanceFocus: true });
        }
    };

    const renderLinkBadges = (tx) => {
        const items = [];
        const saleId = tx.saleId?._id || (typeof tx.saleId === 'string' ? tx.saleId : '');
        const reservationId = tx.reservationId?._id || (typeof tx.reservationId === 'string' ? tx.reservationId : '');
        const clientId = tx.clientId?._id || (typeof tx.clientId === 'string' ? tx.clientId : '');
        const vehicleId = tx.vehicleId?._id || (typeof tx.vehicleId === 'string' ? tx.vehicleId : '');
        const installmentId = tx.installmentId?._id || (typeof tx.installmentId === 'string' ? tx.installmentId : '');

        if (saleId) {
            items.push(
                canOpenSale ? (
                    <Link key="sale" href={`/admin/ventas/${saleId}`} className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-crm-info no-underline transition hover:bg-sky-500/20">
                        <Link2 size={10} /> Venta <ArrowUpRight size={10} />
                    </Link>
                ) : (
                    <span key="sale" className="inline-flex items-center gap-1 rounded-md border border-crm-border bg-crm-bg px-2 py-0.5 text-[10px] font-semibold text-crm-fg-muted">
                        <Link2 size={10} /> Venta
                    </span>
                )
            );
        }
        if (reservationId) {
            items.push(
                <span key="res" className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    <Link2 size={10} /> Reserva
                </span>
            );
        }
        if (clientId) {
            const clientLabel = tx.clientId?.fullName || (tx.clientId?.firstName ? `${tx.clientId.firstName} ${tx.clientId.lastName || ''}`.trim() : 'Cliente');
            items.push(
                <span key="client" className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    <Link2 size={10} /> {clientLabel}
                </span>
            );
        }
        if (vehicleId) {
            const vehLabel = tx.vehicleId?.brand ? `${tx.vehicleId.brand} ${tx.vehicleId.name || ''}`.trim() : 'Vehículo';
            items.push(
                <span key="vehicle" className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                    <Link2 size={10} /> {vehLabel}
                </span>
            );
        }
        if (installmentId) {
            items.push(
                <span key="inst" className="inline-flex items-center gap-1 rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                    <Layers size={10} /> Cuota
                </span>
            );
        }
        if (tx.receiptImage?.url) {
            items.push(
                <button
                    key="receipt"
                    type="button"
                    onClick={() => setPreviewReceipt({ ...tx.receiptImage, title: tx.concept || tx.beneficiary || 'Comprobante' })}
                    className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-crm-red hover:border-crm-red"
                >
                    <Eye size={10} /> Ver captura
                </button>
            );
        } else if (tx.receiptStatus === 'pendiente' && tx.status !== 'anulado') {
            items.push(
                <button
                    key="receipt-pending"
                    type="button"
                    onClick={() => canWrite && onEdit?.(tx)}
                    title="Hacé clic para subir el comprobante a este movimiento"
                    className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 transition hover:bg-amber-500/25"
                >
                    <ImageUp size={10} /> Comprobante pendiente de subir
                </button>
            );
        }

        if (!items.length) return null;
        return <div className="mt-2 flex flex-wrap items-center gap-1.5">{items}</div>;
    };

    const renderMotifEditor = (tx, isMobile = false) => {
        const id = String(tx._id);
        const draftValue = getDraftValue(tx);
        const savedValue = String(tx.userDetail || '').trim();
        const isSaving = Boolean(savingIds[id]);
        const rowError = rowErrors[id];
        const conflict = conflicts[id];
        const justSaved = Boolean(recentlySaved[id]);
        const isVoid = tx.status === 'anulado';
        const isDirty = draftValue.trim() !== savedValue;

        if (!canWrite || isVoid) {
            return (
                <div className="space-y-1">
                    {savedValue ? (
                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-crm-border bg-crm-bg px-3 py-1.5 text-xs font-medium text-crm-fg break-words">
                            <Tag size={12} className="shrink-0 text-crm-red" />
                            {savedValue}
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1 text-xs italic text-crm-fg-subtle">
                            {isVoid ? 'Movimiento anulado' : 'Sin motivo asignado'}
                        </span>
                    )}
                </div>
            );
        }

        return (
            <div className="space-y-1.5 min-w-0">
                <div className={isMobile ? 'flex flex-col gap-2 sm:flex-row' : 'flex items-center gap-1.5'}>
                    <div className="relative flex-1 min-w-0">
                        <input
                            ref={(el) => {
                                if (isMobile) mobileInputRefs.current[id] = el;
                                else desktopInputRefs.current[id] = el;
                            }}
                            type="text"
                            value={draftValue}
                            onChange={(e) => handleDraftChange(id, e.target.value)}
                            onKeyDown={(e) => handleRowKeyDown(e, tx)}
                            placeholder="Ej: Chapista"
                            disabled={isSaving}
                            aria-label={`¿De qué fue? para ${tx.beneficiary || tx.bankDescription || tx.concept || 'movimiento'}`}
                            data-motivo-input={id}
                            className={`w-full min-w-0 rounded-xl border bg-crm-bg px-3 text-xs text-crm-fg placeholder:text-crm-fg-subtle transition focus:outline-none focus:ring-2 disabled:opacity-60 ${
                                isMobile ? 'h-11 pr-3 text-sm' : 'h-9 pr-7'
                            } ${
                                rowError
                                    ? 'border-crm-red focus:border-crm-red focus:ring-red-500/20'
                                    : (justSaved
                                        ? 'border-emerald-500/60 focus:border-emerald-400 focus:ring-emerald-500/15'
                                        : (!savedValue ? 'border-amber-500/35 focus:border-crm-red focus:ring-red-500/15' : 'border-crm-border focus:border-crm-red focus:ring-red-500/15'))
                            }`}
                        />
                        {!isMobile && !isSaving && (
                            <CornerDownLeft
                                size={12}
                                aria-hidden="true"
                                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-crm-fg-subtle opacity-60"
                            />
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => handleSaveRow(tx, { advanceFocus: true })}
                        disabled={isSaving || (movementMode === 'con_motivo' && !isDirty && !rowError)}
                        data-motivo-save={id}
                        className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition disabled:opacity-45 ${
                            isMobile ? 'min-h-11 w-full sm:w-auto text-sm' : 'h-9'
                        } ${
                            movementMode === 'sin_motivo' || isDirty || !savedValue
                                ? 'bg-crm-red-gradient text-white shadow-crm-shadow-red hover:opacity-95'
                                : 'border border-crm-border bg-crm-surface-raised text-crm-fg hover:border-crm-red'
                        }`}
                    >
                        {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                        Guardar
                    </button>
                </div>

                {justSaved && !rowError && !conflict && (
                    <p className="m-0 flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                        <CheckCircle2 size={12} /> Guardado
                    </p>
                )}

                {rowError && (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
                        <span className="flex items-center gap-1.5">
                            <AlertTriangle size={12} className="shrink-0" />
                            {rowError}
                        </span>
                        <button
                            type="button"
                            onClick={() => handleSaveRow(tx, { advanceFocus: true })}
                            disabled={isSaving}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-500/50 bg-crm-bg px-2 py-0.5 text-[11px] font-bold text-white hover:bg-crm-red"
                        >
                            <RotateCcw size={11} /> Reintentar
                        </button>
                    </div>
                )}

                {conflict && (
                    <div role="alert" data-motivo-conflict={id} className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] text-amber-200">
                        <p className="m-0 font-semibold">
                            Otra persona editó este movimiento ({conflict.serverTx?.updatedBy || 'otro usuario'}):
                        </p>
                        <div className="rounded-lg border border-amber-500/30 bg-crm-bg px-2.5 py-1.5 text-xs text-crm-fg">
                            <span className="font-semibold text-amber-300">Versión guardada:</span>{' '}
                            {conflict.serverTx?.userDetail || 'Sin motivo'}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => handleAcceptServerVersion(id)}
                                className="rounded-lg border border-crm-border bg-crm-surface-raised px-2.5 py-1 text-[11px] font-bold text-crm-fg hover:border-amber-400"
                            >
                                Usar versión guardada
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSaveRow(conflict.serverTx, { advanceFocus: true, forceOverwrite: true })}
                                disabled={isSaving}
                                className="rounded-lg bg-crm-red px-2.5 py-1 text-[11px] font-bold text-white hover:bg-crm-red-hover"
                            >
                                Reemplazar con mi texto
                            </button>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    const actions = (tx) => {
        if (!canWrite) return null;
        const income = String(tx.type).toLowerCase() === 'ingreso';
        const isVoid = tx.status === 'anulado';
        return (
            <div className="flex flex-wrap items-center gap-1.5">
                <button
                    type="button"
                    onClick={() => onEdit(tx)}
                    className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-crm-border bg-crm-surface-raised px-2.5 py-1.5 text-[11px] font-semibold text-crm-fg transition hover:border-crm-red hover:text-white"
                    aria-label={`Editar ${tx.concept || tx.description || 'movimiento'}`}
                >
                    <Pencil size={11} />
                    Editar / Vincular
                </button>
                {!income && !isVoid && (
                    <button
                        type="button"
                        onClick={() => onAssignQuota?.(tx)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-purple-500/25 bg-purple-500/10 px-2 py-1 text-[11px] font-semibold text-purple-300 transition hover:bg-purple-500/20"
                        title="Asignar cuotas para cubrir este pago"
                    >
                        <Layers size={11} /> Cuota
                    </button>
                )}
                {!isVoid && (
                    <button
                        type="button"
                        onClick={() => onDelete(tx)}
                        className="min-h-8 rounded-lg px-2 text-[11px] font-semibold text-crm-fg-subtle transition hover:bg-red-500/10 hover:text-crm-red"
                    >
                        Anular
                    </button>
                )}
            </div>
        );
    };

    const description = (tx) => {
        const isIncome = String(tx.type).toLowerCase() === 'ingreso';
        const rawBank = String(tx.bankDescription || '').trim();
        const rawConcept = String(tx.concept || tx.description || '').trim();
        const cleanNotes = String(tx.notes || '').replace(/\[RECON:[^\]]+\]/g, '').trim();
        const primaryPerson = String(tx.beneficiary || '').trim();
        const headline = primaryPerson || rawConcept || 'Sin descripción';
        const showConceptSub = Boolean(primaryPerson && rawConcept && rawConcept.toLowerCase() !== primaryPerson.toLowerCase());
        const showBankLine = Boolean(rawBank && rawBank.toLowerCase() !== rawConcept.toLowerCase() && rawBank.toLowerCase() !== primaryPerson.toLowerCase());

        return (
            <div className="flex items-start gap-2.5 min-w-0">
                <div
                    className={`mt-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl border sm:flex ${
                        tx.status === 'anulado'
                            ? 'border-crm-border bg-crm-bg text-crm-fg-subtle'
                            : isIncome
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                                : 'border-red-500/25 bg-red-500/10 text-crm-red'
                    }`}
                    aria-hidden="true"
                >
                    {isIncome ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className={'rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ' + (isIncome ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400' : 'border-red-500/25 bg-red-500/10 text-crm-red')}>
                            {isIncome ? 'Ingreso' : 'Egreso'}
                        </span>
                        {['anulado', 'pendiente'].includes(tx.status) && (
                            <span className={'rounded-md border border-crm-border bg-crm-bg px-1.5 py-0.5 text-[10px] font-semibold ' + (tx.status === 'anulado' ? 'text-crm-fg-muted' : 'text-crm-warning')}>
                                {tx.status === 'anulado' ? 'Anulado' : 'Pendiente'}
                            </span>
                        )}
                        <span className={'break-words text-sm font-bold leading-snug ' + (tx.status === 'anulado' ? 'text-crm-fg-muted line-through' : 'text-crm-fg')}>
                            {headline}
                        </span>
                    </div>

                    {showConceptSub && (
                        <p className={'mb-0 mt-0.5 break-words text-xs font-medium ' + (tx.status === 'anulado' ? 'text-crm-fg-muted line-through' : 'text-crm-fg-muted')}>
                            {rawConcept}
                        </p>
                    )}

                    {showBankLine && (
                        <p className="mb-0 mt-1 break-words rounded-md bg-crm-bg px-2 py-1 font-mono text-[10px] leading-4 text-crm-fg-subtle">
                            <span className="font-sans font-semibold text-crm-fg-muted">Banco:</span> {rawBank}
                        </p>
                    )}

                    {cleanNotes && (
                        <p className="mb-0 mt-1 break-words text-[11px] leading-4 text-crm-fg-muted">{cleanNotes}</p>
                    )}

                    {renderLinkBadges(tx)}
                </div>
            </div>
        );
    };

    const handleQuickCreateAutosport = async () => {
        if (!canWrite || typeof onCreateAutosportAccount !== 'function' || creatingAutosport) return;
        setCreatingAutosport(true);
        try {
            await onCreateAutosportAccount();
        } finally {
            setCreatingAutosport(false);
        }
    };

    return (
        <div className="min-w-0 space-y-5">
            {/* Live Caja & Cuentas Strip (AUTOSPORT SRL highlighted) */}
            <section
                className="relative overflow-hidden rounded-2xl border border-crm-border bg-gradient-to-b from-crm-surface-raised via-crm-surface to-crm-surface p-4 sm:p-5 shadow-lg shadow-black/20"
                aria-label="Caja y saldos en vivo"
            >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/15 text-crm-red">
                            <Wallet size={18} />
                        </div>
                        <div>
                            <h3 className="m-0 text-sm font-black tracking-tight text-crm-fg">
                                Caja en vivo por cuenta
                            </h3>
                            <p className="m-0 text-[11px] text-crm-fg-muted">
                                Los saldos se actualizan al instante con cada ingreso, egreso o extracto confirmado.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {activeAccounts.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-crm-border bg-crm-bg px-3 py-1.5 text-xs">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-crm-fg-subtle">Total caja:</span>
                                <span className="font-black tabular-nums text-crm-fg">{money(consolidatedCaja.ARS, 'ARS')}</span>
                                <span className="text-crm-border">·</span>
                                <span className="font-black tabular-nums text-emerald-400">{money(consolidatedCaja.USD, 'USD')}</span>
                            </div>
                        )}
                        {!hasAutosportAccount && canWrite && typeof onCreateAutosportAccount === 'function' && (
                            <button
                                type="button"
                                onClick={handleQuickCreateAutosport}
                                disabled={creatingAutosport}
                                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-crm-red-gradient px-3.5 text-xs font-bold text-white shadow-crm-shadow-red hover:opacity-95 transition disabled:opacity-60"
                            >
                                {creatingAutosport ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                                Crear cuenta AUTOSPORT SRL
                            </button>
                        )}
                    </div>
                </div>

                {activeAccounts.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-crm-border bg-crm-bg p-4 text-xs text-crm-fg-muted">
                        Todavía no hay cuentas activas cargadas. Creá <strong className="text-crm-fg">AUTOSPORT SRL</strong> para registrar cobros y seguir la caja en vivo.
                    </div>
                ) : (
                    <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${activeAccounts.length > 2 ? 'lg:grid-cols-4' : ''}`}>
                        {activeAccounts.map((acc) => {
                            const isPrimary = isAutosportAccount(acc);
                            const isSelected = String(filters.accountId || 'todas') === String(acc._id);
                            const isBank = String(acc.type || '').toLowerCase() === 'banco';
                            return (
                                <button
                                    key={acc._id}
                                    type="button"
                                    onClick={() => change('accountId', isSelected ? 'todas' : String(acc._id))}
                                    data-account-card={acc.name}
                                    className={`group relative overflow-hidden text-left rounded-2xl border p-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/30 ${
                                        isSelected
                                            ? 'border-crm-red bg-gradient-to-br from-red-500/15 via-crm-surface-raised to-crm-bg ring-1 ring-red-500/40'
                                            : (isPrimary
                                                ? 'border-emerald-500/35 bg-gradient-to-br from-emerald-500/[0.08] via-crm-surface-raised to-crm-bg hover:border-emerald-400/70'
                                                : 'border-crm-border bg-crm-bg hover:border-red-500/50')
                                    }`}
                                >
                                    {isPrimary && (
                                        <span className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400/80 via-emerald-500/40 to-transparent" />
                                    )}
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                                                isPrimary
                                                    ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                                                    : 'border-crm-border bg-crm-surface text-crm-fg-muted'
                                            }`}>
                                                {isBank ? <Landmark size={14} /> : <Banknote size={14} />}
                                            </span>
                                            <span className="truncate text-xs font-black tracking-tight text-crm-fg">{acc.name}</span>
                                        </div>
                                        <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-black uppercase ${
                                            acc.currency === 'USD'
                                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                                : 'border-blue-500/30 bg-blue-500/10 text-blue-300'
                                        }`}>
                                            {acc.currency}
                                        </span>
                                    </div>

                                    {isPrimary ? (
                                        <div className="mt-2 flex items-center gap-1.5">
                                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                                {acc.currency === 'USD' ? 'Caja principal en dólares' : 'Caja principal en pesos'}
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="mt-2 h-4 text-[10px] font-medium uppercase tracking-wider text-crm-fg-subtle">
                                            {acc.type || 'Cuenta'}
                                        </div>
                                    )}

                                    <p
                                        data-account-balance={acc.name}
                                        className={`mb-0 mt-2.5 text-xl font-black tracking-tight tabular-nums ${Number(acc.balance || 0) < 0 ? 'text-crm-red' : 'text-white'}`}
                                    >
                                        {money(acc.balance || 0, acc.currency)}
                                    </p>

                                    <div className="mt-2 flex items-center justify-between text-[10px] text-crm-fg-subtle">
                                        <span>{isSelected ? 'Filtro activo · clic para quitar' : 'Clic para filtrar movimientos'}</span>
                                        {isSelected && (
                                            <span className="rounded bg-crm-red px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                                Activa
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* Batch Filter Banner (when coming from "Completar motivos") */}
            {batchContext && (
                <section
                    data-batch-banner="true"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/40 bg-gradient-to-r from-red-500/15 via-red-500/10 to-crm-surface px-4 py-3.5 shadow-md shadow-black/20"
                >
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-crm-red">
                            <Tag size={15} />
                        </div>
                        <div className="min-w-0">
                            <p className="m-0 text-xs font-black text-white">
                                Lote de conciliación{batchContext.label ? `: ${batchContext.label}` : ''}
                            </p>
                            <p className="mb-0 mt-0.5 text-xs text-crm-fg-muted">
                                {batchContext.loading
                                    ? 'Cargando movimientos del lote...'
                                    : `Mostrando ${motifCounts.total} movimiento${motifCounts.total === 1 ? '' : 's'} creado${motifCounts.total === 1 ? '' : 's'} o vinculado${motifCounts.total === 1 ? '' : 's'} en este lote (las filas ignoradas se excluyen).`}
                            </p>
                        </div>
                    </div>
                    {typeof onClearBatch === 'function' && (
                        <button
                            type="button"
                            onClick={onClearBatch}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-crm-border bg-crm-surface px-3.5 py-1.5 text-xs font-bold text-crm-fg transition hover:border-crm-red hover:text-white"
                        >
                            <FilterX size={14} />
                            Quitar filtro del lote
                        </button>
                    )}
                </section>
            )}

            {/* Main Unified Header, Actions & Filters */}
            <section className="rounded-2xl border border-crm-border bg-crm-surface p-4 sm:p-5 shadow-lg shadow-black/15">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                            <h2 className="m-0 text-lg font-black tracking-tight text-white">Movimientos</h2>
                            <span className="rounded-lg border border-crm-border bg-crm-bg px-2 py-0.5 text-[11px] font-bold tabular-nums text-crm-fg-muted">
                                {filteredTransactions.length} de {totalCount}
                            </span>
                            {!canWrite && (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                                    <Lock size={11} /> Solo lectura
                                </span>
                            )}
                        </div>
                        <p className="mb-0 mt-1 text-xs text-crm-fg-muted">
                            Cargá comprobantes, vinculá operaciones y completá «¿De qué fue?» directo en la fila con <kbd className="rounded border border-crm-border bg-crm-bg px-1.5 py-0.5 font-mono text-[10px] text-crm-fg">Enter</kbd>.
                        </p>
                    </div>

                    <div className="relative flex max-w-full flex-wrap items-center gap-2">
                        {canWrite && (
                            <>
                                <button
                                    type="button"
                                    onClick={onNew}
                                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-crm-red-gradient px-4 py-2 text-xs font-black text-white shadow-crm-shadow-red transition hover:opacity-95"
                                >
                                    <Plus size={15} /> Registrar movimiento
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onToggleBatchUpload?.(!showBatchUpload)}
                                    aria-expanded={showBatchUpload}
                                    className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                                        showBatchUpload
                                            ? 'border-crm-red bg-red-500/15 text-white shadow-sm'
                                            : 'border-crm-border bg-crm-surface-raised text-crm-fg hover:border-crm-red hover:text-white'
                                    }`}
                                >
                                    <ImageUp size={14} className="text-crm-red" />
                                    {showBatchUpload ? 'Ocultar capturas / CSV' : 'Subir capturas / extracto'}
                                </button>
                                <span className="hidden h-6 w-px bg-crm-border sm:inline-block" aria-hidden="true" />
                                <button type="button" onClick={onTransfer} className={buttonClass}>
                                    <ArrowLeftRight size={13} /> Transferencia
                                </button>
                            </>
                        )}
                        <button type="button" onClick={onMonthlyClose} className={buttonClass}>
                            <Calendar size={13} /> Cierres mensuales
                        </button>
                        <button type="button" onClick={onExport} className={buttonClass} title="Exportar todos los movimientos en CSV">
                            <Download size={13} /> Exportar CSV
                        </button>
                        {canWrite && (
                            <details className="static">
                                <summary className={buttonClass + ' cursor-pointer list-none'}>
                                    <MoreHorizontal size={14} /> Más acciones
                                </summary>
                                <div className="absolute right-0 top-full z-20 mt-2 w-64 max-w-[calc(100vw-3rem)] rounded-2xl border border-crm-border bg-crm-surface-raised p-3.5 shadow-2xl">
                                    <p className="mb-2.5 text-xs leading-5 text-crm-fg-muted">La anulación se aplica a los resultados visibles y requiere confirmación.</p>
                                    <button
                                        type="button"
                                        onClick={onBulkAnnul}
                                        disabled={!filteredTransactions.length}
                                        className="min-h-9 w-full rounded-xl border border-red-500/60 bg-red-500/10 px-3 py-2 text-xs font-bold text-crm-red transition hover:bg-crm-red hover:text-white disabled:opacity-50"
                                    >
                                        Anular resultados ({filteredTransactions.length})
                                    </button>
                                </div>
                            </details>
                        )}
                    </div>
                </div>

                {/* Inline Batch Upload / Conciliación Panel */}
                {showBatchUpload && canWrite && (
                    <div className="mt-5 rounded-2xl border border-red-500/25 bg-crm-bg p-4 shadow-inner">
                        <ConciliacionTab
                            accounts={accounts}
                            embedded={true}
                            onCloseEmbedded={() => onToggleBatchUpload?.(false)}
                            onConfirmed={onRefreshAll}
                            onOpenMovements={() => onToggleBatchUpload?.(false)}
                            onOpenMotivosForBatch={(recon) => {
                                onToggleBatchUpload?.(false);
                                onOpenMotivosForBatch?.(recon);
                            }}
                        />
                    </div>
                )}

                {/* Unified Segmented Mode Bar: Motivos + Tipo */}
                <div
                    className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-crm-border pt-4"
                    aria-label="Filtros rápidos de movimientos y motivos"
                >
                    <div className="flex flex-wrap items-center gap-1 rounded-xl border border-crm-border bg-crm-bg p-1">
                        {[
                            ['todos', 'Todos', motifCounts.total],
                            ['sin_motivo', 'Sin motivo', motifCounts.sinMotivo],
                            ['con_motivo', 'Con motivo', motifCounts.conMotivo]
                        ].map(([id, label, count]) => {
                            const active = movementMode === id;
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setMovementMode(id)}
                                    className={
                                        'inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crm-red ' +
                                        (active
                                            ? 'bg-crm-surface-raised text-white shadow-sm ring-1 ring-red-500/60'
                                            : 'text-crm-fg-muted hover:text-white')
                                    }
                                >
                                    <span>{label}</span>
                                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                                        active
                                            ? 'bg-crm-red text-white'
                                            : (id === 'sin_motivo' && count > 0 ? 'bg-amber-500/20 text-amber-300' : 'bg-crm-surface text-crm-fg-muted')
                                    }`}>
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-1 rounded-xl border border-crm-border bg-crm-bg p-1">
                        {[
                            ['ingreso', 'Ingresos'],
                            ['egreso', 'Egresos'],
                            ['transferencias', 'Transferencias']
                        ].map(([id, label]) => {
                            const active = movementMode === id;
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setMovementMode(active ? 'todos' : id)}
                                    className={
                                        'inline-flex min-h-8 items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crm-red ' +
                                        (active
                                            ? 'bg-crm-surface-raised text-white shadow-sm ring-1 ring-red-500/60'
                                            : 'text-crm-fg-muted hover:text-white')
                                    }
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Search & Primary Filters */}
                <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1.25fr)_minmax(0,0.85fr)_minmax(0,0.9fr)_minmax(0,0.9fr)]">
                    <label className="min-w-0 text-[11px] font-bold uppercase tracking-wider text-crm-fg-subtle">
                        <span className="mb-1.5 block">Buscar movimiento</span>
                        <span className="relative block">
                            <Search className="absolute left-3.5 top-3 text-crm-fg-subtle" size={15} />
                            <input
                                value={filters.search}
                                onChange={event => change('search', event.target.value)}
                                placeholder="Persona, importe, ¿De qué fue?, banco o notas"
                                className={inputClass + ' pl-10'}
                            />
                        </span>
                    </label>
                    <label className="min-w-0 text-[11px] font-bold uppercase tracking-wider text-crm-fg-subtle">
                        <span className="mb-1.5 block">Cuenta</span>
                        <select
                            value={filters.accountId || 'todas'}
                            onChange={event => change('accountId', event.target.value)}
                            className={inputClass}
                        >
                            <option value="todas">Todas las cuentas</option>
                            {activeAccounts.map(acc => (
                                <option key={acc._id} value={String(acc._id)}>
                                    {acc.name} ({acc.currency})
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="min-w-0 text-[11px] font-bold uppercase tracking-wider text-crm-fg-subtle">
                        <span className="mb-1.5 block">Moneda</span>
                        <select value={filters.currency} onChange={event => change('currency', event.target.value)} className={inputClass}>
                            <option value="todas">ARS y USD</option>
                            <option value="ARS">Pesos (ARS)</option>
                            <option value="USD">Dólares (USD)</option>
                        </select>
                    </label>
                    <label className="min-w-0 text-[11px] font-bold uppercase tracking-wider text-crm-fg-subtle">
                        <span className="mb-1.5 block">Desde</span>
                        <input type="date" value={filters.startDate} onChange={event => change('startDate', event.target.value)} className={inputClass} />
                    </label>
                    <label className="min-w-0 text-[11px] font-bold uppercase tracking-wider text-crm-fg-subtle">
                        <span className="mb-1.5 block">Hasta</span>
                        <input type="date" value={filters.endDate} onChange={event => change('endDate', event.target.value)} className={inputClass} />
                    </label>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[11px] font-semibold text-crm-fg-subtle">Período:</span>
                        {[['hoy', 'Hoy'], ['semana', 'Esta semana'], ['mes', 'Este mes'], ['trimestre', 'Este trimestre'], ['anio', 'Este año']].map(([id, label]) => (
                            <button
                                key={id}
                                type="button"
                                onClick={() => onQuickRange(id)}
                                className="min-h-7 rounded-lg border border-transparent bg-crm-bg px-2.5 py-1 text-[11px] font-semibold text-crm-fg-muted transition hover:border-crm-border hover:text-white"
                            >
                                {label}
                            </button>
                        ))}
                        <button type="button" onClick={onClearFilters} className="min-h-7 rounded-lg px-2.5 text-[11px] font-bold text-crm-info hover:underline">
                            Limpiar filtros
                        </button>
                    </div>

                    <details className="w-full sm:w-auto" open={advancedCount > 0}>
                        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-crm-border bg-crm-bg px-3 py-1 text-[11px] font-semibold text-crm-fg-muted hover:text-white">
                            <SlidersHorizontal size={13} />
                            Más filtros{advancedCount > 0 ? ` (${advancedCount})` : ''}
                        </summary>
                        <div className="mt-3 grid min-w-0 gap-3 rounded-xl border border-crm-border bg-crm-bg p-3 sm:grid-cols-3">
                            <label className="min-w-0 text-xs text-crm-fg-muted">
                                <span className="mb-1.5 block">Estado del movimiento</span>
                                <select className={inputClass} value={filters.status} onChange={event => change('status', event.target.value)}>
                                    <option value="todos">Todos los estados</option>
                                    <option value="activo">Activo</option>
                                    <option value="pendiente">Pendiente</option>
                                    <option value="anulado">Anulado</option>
                                </select>
                            </label>
                            <label className="min-w-0 text-xs text-crm-fg-muted">
                                <span className="mb-1.5 block">Método de pago</span>
                                <select className={inputClass} value={filters.paymentMethod} onChange={event => change('paymentMethod', event.target.value)}>
                                    <option value="todas">Todos los métodos</option>
                                    {[['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['transferencia BANCO GALICIA', 'Transferencia Galicia'], ['transferencia BANCO SANTANDER', 'Transferencia Santander'], ['transferencia BANCO NACION', 'Transferencia Nación'], ['tarjeta', 'Tarjeta'], ['cheque', 'Cheque'], ['deposito', 'Depósito'], ['dolares', 'Dólares'], ['mixto', 'Mixto'], ['otro', 'Otro']].map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>
                            </label>
                            <label className="min-w-0 text-xs text-crm-fg-muted">
                                <span className="mb-1.5 block">Vinculado a</span>
                                <select className={inputClass} value={filters.linkedTo} onChange={event => change('linkedTo', event.target.value)}>
                                    {[['todas', 'Todos los vínculos'], ['unlinked', 'Sin vínculo'], ['sale', 'Venta'], ['reservation', 'Reserva'], ['client', 'Cliente'], ['vehicle', 'Vehículo'], ['installment', 'Cuota']].map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>
                            </label>
                        </div>
                    </details>
                </div>
            </section>

            {/* Movements List: Desktop Table + Mobile Cards */}
            {!filteredTransactions.length ? (
                <section className="rounded-2xl border border-dashed border-crm-border bg-crm-surface p-10 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-crm-border bg-crm-bg text-crm-fg-subtle">
                        <CheckCircle2 size={22} />
                    </div>
                    <h3 className="m-0 text-base font-black text-white">
                        {movementMode === 'sin_motivo'
                            ? 'No hay movimientos pendientes sin motivo'
                            : 'Sin movimientos para estos filtros'}
                    </h3>
                    <p className="mx-auto my-2 max-w-md text-xs leading-5 text-crm-fg-muted">
                        {movementMode === 'sin_motivo'
                            ? 'Todos los movimientos visibles ya tienen completo «¿De qué fue?».'
                            : 'Cambiá la búsqueda, la cuenta o el filtro para ver otros registros.'}
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                        {batchContext && typeof onClearBatch === 'function' && (
                            <button type="button" className={buttonClass} onClick={onClearBatch}>Quitar filtro del lote</button>
                        )}
                        <button type="button" className={buttonClass} onClick={onClearFilters}>Ver todos los movimientos</button>
                    </div>
                </section>
            ) : (
                <>
                    {/* Desktop Table */}
                    <section className="hidden min-w-0 overflow-hidden rounded-2xl border border-crm-border bg-crm-surface shadow-lg shadow-black/20 md:block">
                        <div className="max-h-[68vh] overflow-auto custom-scrollbar">
                            <table className="w-full min-w-[980px] table-fixed border-collapse text-left text-xs">
                                <colgroup>
                                    <col style={{ width: '14%' }} />
                                    <col style={{ width: '28%' }} />
                                    <col style={{ width: '14%' }} />
                                    <col style={{ width: '28%' }} />
                                    <col style={{ width: '16%' }} />
                                </colgroup>
                                <thead className="sticky top-0 z-10 border-b border-crm-border bg-crm-surface-raised text-[10px] font-black uppercase tracking-wider text-crm-fg-subtle backdrop-blur">
                                    <tr>
                                        <th scope="col" className="px-4 py-3.5">Fecha / Cuenta</th>
                                        <th scope="col" className="px-4 py-3.5">Persona / Banco / Vínculos</th>
                                        <th scope="col" className="px-4 py-3.5 text-right">Importe</th>
                                        <th scope="col" className="px-4 py-3.5">¿De qué fue?</th>
                                        <th scope="col" className="px-4 py-3.5">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-crm-border">
                                    {filteredTransactions.map((tx) => {
                                        const isIncome = String(tx.type).toLowerCase() === 'ingreso';
                                        const accName = getAccountName(tx);
                                        const isPrimaryAcc = /autosport/i.test(accName);
                                        return (
                                            <tr key={tx._id} data-motivo-row={tx._id} className="align-top transition-colors hover:bg-crm-surface-raised">
                                                <td className="px-4 py-3.5">
                                                    <div className="font-bold tabular-nums text-crm-fg">{formatArgentinaDate(tx.date || tx.createdAt)}</div>
                                                    <div className={`mt-1 inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                                                        isPrimaryAcc
                                                            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                                                            : 'border-crm-border bg-crm-bg text-crm-fg-muted'
                                                    }`}>
                                                        <span className="truncate">{accName}</span>
                                                    </div>
                                                    {tx.paymentMethod && (
                                                        <div className="mt-1 truncate text-[10px] capitalize text-crm-fg-subtle">{tx.paymentMethod}</div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3.5">{description(tx)}</td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <div className={'text-sm font-black tabular-nums whitespace-nowrap ' + (tx.status === 'anulado' ? 'text-crm-fg-muted line-through' : isIncome ? 'text-emerald-400' : 'text-crm-red')}>
                                                        {formatSignedMoney(tx)}
                                                    </div>
                                                    <span className="mt-1 inline-block rounded-md border border-crm-border bg-crm-bg px-2 py-0.5 text-[10px] font-semibold text-crm-fg-muted">
                                                        {tx.category || 'Sin categoría'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5">{renderMotifEditor(tx, false)}</td>
                                                <td className="px-4 py-3.5">{actions(tx)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* Mobile Cards (390px friendly, zero horizontal overflow) */}
                    <section className="space-y-3 md:hidden" aria-label="Lista de movimientos">
                        {filteredTransactions.map((tx) => {
                            const isIncome = String(tx.type).toLowerCase() === 'ingreso';
                            const accName = getAccountName(tx);
                            return (
                                <article
                                    key={tx._id}
                                    data-motivo-card={tx._id}
                                    className={`min-w-0 space-y-3 rounded-2xl border border-crm-border border-l-4 bg-crm-surface p-4 shadow-md shadow-black/20 ${
                                        tx.status === 'anulado'
                                            ? 'border-l-crm-border opacity-70'
                                            : (isIncome ? 'border-l-emerald-500' : 'border-l-crm-red')
                                    }`}
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-crm-border pb-2.5">
                                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                            <time className="text-xs font-bold tabular-nums text-crm-fg">
                                                {formatArgentinaDate(tx.date || tx.createdAt)}
                                            </time>
                                            <span className="rounded-md border border-crm-border bg-crm-bg px-2 py-0.5 text-[10px] font-bold text-crm-fg-muted">
                                                {accName}
                                            </span>
                                        </div>
                                        <span className={'shrink-0 text-base font-black tabular-nums ' + (tx.status === 'anulado' ? 'text-crm-fg-muted line-through' : isIncome ? 'text-emerald-400' : 'text-crm-red')}>
                                            {formatSignedMoney(tx)}
                                        </span>
                                    </div>

                                    {description(tx)}

                                    <div className="rounded-xl border border-crm-border bg-crm-bg p-3">
                                        <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-crm-fg-muted">
                                            <Tag size={11} className="text-crm-red" /> ¿De qué fue?
                                        </label>
                                        {renderMotifEditor(tx, true)}
                                    </div>

                                    {canWrite && (
                                        <div className="flex items-center justify-between pt-1">
                                            {actions(tx)}
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                    </section>
                </>
            )}

            {/* Totals Summary */}
            <section className="rounded-2xl border border-crm-border bg-crm-surface p-4 sm:p-5 shadow-lg shadow-black/15" aria-label="Totales de movimientos filtrados">
                <div className="grid gap-4 sm:grid-cols-2">
                    {['ARS', 'USD'].map(currency => {
                        const net = summary[currency].income - summary[currency].expense;
                        return (
                            <div key={currency} className="min-w-0 rounded-2xl border border-crm-border bg-gradient-to-br from-crm-surface-raised to-crm-bg p-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="m-0 text-xs font-black uppercase tracking-wider text-crm-fg">
                                        {currency === 'ARS' ? 'Resumen filtrado · Pesos (ARS)' : 'Resumen filtrado · Dólares (USD)'}
                                    </h3>
                                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${
                                        currency === 'USD'
                                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                            : 'border-blue-500/30 bg-blue-500/10 text-blue-300'
                                    }`}>
                                        {currency}
                                    </span>
                                </div>
                                <dl className="mb-0 mt-3.5 grid grid-cols-1 gap-3 text-xs xl:grid-cols-3">
                                    {[
                                        ['Ingresos', summary[currency].income, 'text-emerald-400'],
                                        ['Egresos', summary[currency].expense, 'text-crm-red'],
                                        ['Neto', net, net >= 0 ? 'text-white' : 'text-crm-red']
                                    ].map(([label, value, tone]) => (
                                        <div key={label} className="rounded-xl border border-crm-border bg-crm-bg p-2.5">
                                            <dt className="text-[10px] font-bold uppercase tracking-wider text-crm-fg-subtle">{label}</dt>
                                            <dd className={'m-0 mt-1 break-words text-sm font-black tabular-nums ' + tone}>{money(value, currency)}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>
                        );
                    })}
                </div>
                <p className="mb-0 mt-3 text-[11px] leading-5 text-crm-fg-subtle">
                    Totales de los movimientos activos visibles según los filtros aplicados. Pendientes y anulados figuran en el listado y no se suman aquí.
                </p>
            </section>

            {/* Lightbox de captura del comprobante */}
            {previewReceipt?.url && (
                <div
                    className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setPreviewReceipt(null)}
                >
                    <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3 rounded-2xl border border-crm-border bg-crm-surface p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex w-full items-center justify-between gap-4 text-xs text-crm-fg-muted">
                            <span className="truncate font-bold text-white">
                                {previewReceipt.title} · {previewReceipt.fileName || 'Comprobante'}
                            </span>
                            <button
                                type="button"
                                onClick={() => setPreviewReceipt(null)}
                                className="inline-flex items-center gap-1 rounded-xl border border-crm-border bg-crm-bg px-3 py-1.5 font-bold text-white transition hover:border-crm-red"
                            >
                                <X size={14} /> Cerrar
                            </button>
                        </div>
                        <img
                            src={previewReceipt.url}
                            alt={previewReceipt.fileName || 'Comprobante'}
                            className="max-h-[78vh] max-w-full rounded-xl border border-crm-border object-contain bg-black"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
