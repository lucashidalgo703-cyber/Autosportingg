import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
    FileUp,
    ImageUp,
    FileSpreadsheet,
    CheckCircle2,
    XCircle,
    FilePlus,
    AlertTriangle,
    Plus,
    Trash2,
    Link2,
    Eye,
    X,
    ArrowRight,
    Tag
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useFinanceReconciliation } from '../../../../hooks/useFinanceReconciliation';
import { formatArgentinaDate, toArgentinaDateInputValue, getBatchTransactionIds, findPrimaryAutosportAccount, sortAccountsWithAutosportFirst } from '../../../../utils/financePresentation';
import CrmBadge from '../../ui/CrmBadge';
import ConfirmModal from '../../ui/ConfirmModal';

const STANDARD_CATEGORIES = [
    'Taller',
    'Mantenimiento',
    'Pago a Proveedor',
    'Pago Empresas',
    'Transferencias',
    'Sueldos',
    'Comisiones',
    'Gastos Personales',
    'Retiros',
    'AFIP/IVA',
    'Gastos Varios',
    'Seña',
    'Cuotas',
    'Tarjeta',
    'Otros Ingresos'
];

const toDateInputValue = toArgentinaDateInputValue;
const formatDateAr = formatArgentinaDate;

function formatMoney(amount, currency = 'ARS') {
    const abs = Math.abs(Number(amount || 0));
    return `${currency === 'USD' ? 'USD' : '$'} ${abs.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function isCompatibleCandidate(row, tx, maxDaysDiff = 7) {
    if (!tx || tx.status === 'anulado' || !tx.accountId) return false;
    if (row.targetAccountId && String(tx.accountId) !== String(row.targetAccountId)) return false;
    if (tx.currency !== row.currency) return false;

    const expectedType = row.direction === 'ingreso' ? 'Ingreso' : 'Egreso';
    if (tx.type !== expectedType) return false;

    const numericAmount = Number(row.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return false;
    if (Math.abs(Number(tx.amount) - numericAmount) >= 1.0) return false;

    if (!row.date) return false;
    const rowTime = new Date(`${row.date}T12:00:00Z`).getTime();
    const txTime = new Date(tx.date).getTime();
    if (!Number.isFinite(rowTime) || !Number.isFinite(txTime)) return false;
    const diffDays = Math.abs(txTime - rowTime) / (1000 * 60 * 60 * 24);
    return diffDays <= maxDaysDiff;
}

function buildRowFromLine(line, reconciliation, activeAccounts) {
    const isScreenshot = reconciliation.sourceType === 'screenshot';
    const signed = Number(line.csvAmount);
    const hasAmount = Number.isFinite(signed) && signed !== 0;
    const direction = hasAmount ? (signed >= 0 ? 'ingreso' : 'egreso') : 'egreso';
    const currency = line.currency || reconciliation.currency || 'ARS';
    const matchedId = line.matchedTransactionId?._id || line.matchedTransactionId || '';
    const defaultTargetAcc = line.targetAccountId || (
        activeAccounts.find(a => String(a._id) === String(reconciliation.accountId) && a.currency === currency)?._id
        || activeAccounts.find(a => a.currency === currency)?._id
        || reconciliation.accountId
    );

    const existingUserDetail = line.userDetail || '';
    const defaultAction = matchedId
        ? 'match'
        : (isScreenshot ? 'create' : 'ignore');

    return {
        rowIndex: Number(line.rowIndex),
        isManualRow: false,
        sourceFile: line.sourceFile || '',
        date: toDateInputValue(line.csvDate),
        counterparty: line.counterparty || '',
        bankDescription: line.csvDescription || '',
        originalBankDescription: line.csvDescription || '',
        direction,
        amount: hasAmount ? String(Math.abs(signed)) : '',
        currency,
        targetAccountId: String(defaultTargetAcc || ''),
        userDetail: existingUserDetail,
        action: defaultAction,
        matchedTransactionId: String(matchedId || ''),
        category: line.actionCategory || (defaultAction === 'create' && isScreenshot ? (direction === 'egreso' ? 'Gastos Varios' : 'Otros Ingresos') : ''),
        isCustomCategory: false
    };
}

export default function ConciliacionTab({ accounts = [], onConfirmed, onOpenMovements, onOpenMotivosForBatch, embedded = false, onCloseEmbedded }) {
    const { uploadReconciliation, uploadScreenshots, confirmReconciliation, loading } = useFinanceReconciliation();

    const activeAccounts = useMemo(() => sortAccountsWithAutosportFirst(accounts.filter(a => a.isActive !== false)), [accounts]);

    const [accountId, setAccountId] = useState('');
    useEffect(() => {
        if (accountId || !activeAccounts.length) return;
        const primary = findPrimaryAutosportAccount(activeAccounts, 'ARS') || findPrimaryAutosportAccount(activeAccounts);
        if (primary?._id) setAccountId(String(primary._id));
    }, [accountId, activeAccounts]);
    const [reconciliation, setReconciliation] = useState(null);
    const [rows, setRows] = useState([]);
    const [previews, setPreviews] = useState([]);
    const [zoomedPreview, setZoomedPreview] = useState(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);

    const csvInputRef = useRef(null);
    const imageInputRef = useRef(null);

    const isConfirmed = reconciliation?.status === 'confirmado';
    const candidateTransactions = useMemo(
        () => reconciliation?.candidateTransactions || [],
        [reconciliation]
    );
    const maxMatchDays = reconciliation?.sourceType === 'screenshot' ? 7 : 3;

    const txById = useMemo(() => {
        const map = new Map();
        for (const tx of candidateTransactions) {
            map.set(String(tx._id), tx);
        }
        for (const line of reconciliation?.lines || []) {
            if (line.matchedTransactionId && typeof line.matchedTransactionId === 'object') {
                map.set(String(line.matchedTransactionId._id), line.matchedTransactionId);
            }
            if (line.createdTransactionId && typeof line.createdTransactionId === 'object') {
                map.set(String(line.createdTransactionId._id), line.createdTransactionId);
            }
        }
        return map;
    }, [candidateTransactions, reconciliation]);

    const syncRowsFromReconciliation = useCallback((res, preserveExisting = false) => {
        if (!preserveExisting) {
            setRows((res.lines || []).map(line => buildRowFromLine(line, res, activeAccounts)));
            return;
        }
        setRows(prev => {
            const existingByIndex = new Map(prev.map(r => [r.rowIndex, r]));
            const next = [];
            for (const line of res.lines || []) {
                const idx = Number(line.rowIndex);
                if (existingByIndex.has(idx)) {
                    next.push(existingByIndex.get(idx));
                } else {
                    next.push(buildRowFromLine(line, res, activeAccounts));
                }
            }
            for (const manual of prev.filter(r => r.isManualRow)) {
                if (!next.some(r => r.rowIndex === manual.rowIndex)) {
                    next.push(manual);
                }
            }
            return next;
        });
    }, [activeAccounts]);

    const processScreenshotFiles = useCallback(async (files) => {
        const validFiles = Array.from(files || []).filter(f => /^image\/(png|jpeg|jpg|webp)$/i.test(f.type));
        if (!validFiles.length) {
            toast.error('Seleccioná imágenes PNG, JPG o WEBP.');
            return;
        }
        if (!accountId) {
            toast.error('Seleccioná una cuenta bancaria primero.');
            return;
        }

        const isAppending = Boolean(reconciliation && !isConfirmed && reconciliation.sourceType === 'screenshot');
        try {
            const { reconciliation: res, previews: newPreviews } = await uploadScreenshots({
                accountId,
                files: validFiles,
                reconciliationId: isAppending ? reconciliation._id : null
            });
            setReconciliation(res);
            syncRowsFromReconciliation(res, isAppending);
            setPreviews(prev => isAppending ? [...prev, ...newPreviews] : newPreviews);

            const count = res.lines?.length || 0;
            toast.success(isAppending
                ? `Capturas agregadas (${count} filas en revisión)`
                : `Capturas procesadas (${count} ${count === 1 ? 'fila' : 'filas'} para revisar)`);
        } catch (err) {
            toast.error(err.message || 'Error al procesar capturas bancarias');
        }
    }, [accountId, reconciliation, isConfirmed, uploadScreenshots, syncRowsFromReconciliation]);

    // Allow pasting screenshots with Ctrl+V directly while on the tab
    useEffect(() => {
        if (isConfirmed) return undefined;
        const onPaste = (event) => {
            const items = Array.from(event.clipboardData?.items || []);
            const imageFiles = items
                .filter(item => item.kind === 'file' && /^image\/(png|jpeg|jpg|webp)$/i.test(item.type))
                .map((item, idx) => {
                    const file = item.getAsFile();
                    if (!file) return null;
                    return new File([file], file.name || `captura-pegada-${Date.now()}-${idx + 1}.png`, { type: file.type });
                })
                .filter(Boolean);

            if (imageFiles.length > 0 && !loading) {
                event.preventDefault();
                processScreenshotFiles(imageFiles);
            }
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, [isConfirmed, loading, processScreenshotFiles]);

    const handleScreenshotInputChange = async (e) => {
        const files = e.target.files;
        if (!files || !files.length) return;
        await processScreenshotFiles(files);
        if (imageInputRef.current) imageInputRef.current.value = '';
    };

    const handleCsvFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!accountId) {
            toast.error('Seleccioná una cuenta primero');
            if (csvInputRef.current) csvInputRef.current.value = '';
            return;
        }

        try {
            const res = await uploadReconciliation({ accountId, file, fileName: file.name });
            setReconciliation(res);
            setPreviews([]);
            syncRowsFromReconciliation(res, false);
            toast.success('Extracto CSV procesado correctamente');
        } catch (err) {
            toast.error(err.message || 'Error al subir archivo CSV');
        } finally {
            if (csvInputRef.current) csvInputRef.current.value = '';
        }
    };

    const handleDrop = async (e) => {
        e.preventDefault();
        setIsDragging(false);
        if (loading || isConfirmed) return;
        const droppedFiles = Array.from(e.dataTransfer?.files || []);
        if (!droppedFiles.length) return;
        const images = droppedFiles.filter(f => /^image\/(png|jpeg|jpg|webp)$/i.test(f.type));
        if (images.length > 0) {
            await processScreenshotFiles(images);
        } else if (droppedFiles[0]?.name?.toLowerCase().endsWith('.csv')) {
            if (!accountId) return toast.error('Seleccioná una cuenta primero');
            try {
                const res = await uploadReconciliation({ accountId, file: droppedFiles[0], fileName: droppedFiles[0].name });
                setReconciliation(res);
                setPreviews([]);
                syncRowsFromReconciliation(res, false);
                toast.success('Extracto CSV procesado correctamente');
            } catch (err) {
                toast.error(err.message || 'Error al subir archivo CSV');
            }
        } else {
            toast.error('Arrastrá capturas PNG, JPG, WEBP o un extracto CSV.');
        }
    };

    const updateRow = (rowIndex, patch) => {
        setRows(prev => prev.map(row => {
            if (row.rowIndex !== rowIndex) return row;
            const next = { ...row, ...patch };
            if (patch.currency && patch.currency !== row.currency) {
                const matchingAccount = activeAccounts.find(a => a.currency === patch.currency);
                next.targetAccountId = matchingAccount ? String(matchingAccount._id) : '';
                if (next.action === 'match') {
                    next.matchedTransactionId = '';
                }
            }
            if (patch.action === 'create' && !next.category) {
                next.category = next.direction === 'egreso' ? 'Gastos Varios' : 'Otros Ingresos';
            }
            return next;
        }));
    };

    const handleAddManualRow = () => {
        if (!reconciliation || isConfirmed) return;
        const nextIndex = rows.reduce((max, r) => Math.max(max, r.rowIndex), -1) + 1;
        const defaultCurrency = reconciliation.currency || 'ARS';
        setRows(prev => [
            ...prev,
            {
                rowIndex: nextIndex,
                isManualRow: true,
                sourceFile: 'manual',
                date: '',
                counterparty: '',
                bankDescription: '',
                originalBankDescription: '',
                direction: 'egreso',
                amount: '',
                currency: defaultCurrency,
                targetAccountId: String(reconciliation.accountId),
                userDetail: '',
                action: 'create',
                matchedTransactionId: '',
                category: 'Gastos Varios',
                isCustomCategory: false
            }
        ]);
    };

    const handleRemoveManualRow = (rowIndex) => {
        setRows(prev => prev.filter(r => r.rowIndex !== rowIndex));
    };

    const handleReset = () => {
        setReconciliation(null);
        setRows([]);
        setPreviews([]);
        setZoomedPreview(null);
    };

    const rowDiagnostics = useMemo(() => {
        const matchedUsageCount = new Map();
        for (const r of rows) {
            if (r.action === 'match' && r.matchedTransactionId) {
                matchedUsageCount.set(r.matchedTransactionId, (matchedUsageCount.get(r.matchedTransactionId) || 0) + 1);
            }
        }

        const result = new Map();
        for (const row of rows) {
            const issues = [];
            const compatibleTxs = candidateTransactions.filter(tx => isCompatibleCandidate(row, tx, maxMatchDays));
            const targetAcc = activeAccounts.find(a => String(a._id) === String(row.targetAccountId));

            if (row.action === 'create') {
                if (!row.date) issues.push('Falta fecha');
                if (!row.amount || Number(row.amount) <= 0) issues.push('Falta monto');
                if (!row.category || !row.category.trim()) issues.push('Falta categoría');
                if (!row.userDetail.trim() && !row.counterparty.trim() && !row.bankDescription.trim()) {
                    issues.push('Completá destinatario, banco o "¿De qué fue?"');
                }
                if (!targetAcc || targetAcc.currency !== row.currency) {
                    issues.push(`Sin cuenta activa en ${row.currency}`);
                }
            } else if (row.action === 'match') {
                if (!row.date) issues.push('Falta fecha');
                if (!row.amount || Number(row.amount) <= 0) issues.push('Falta monto');
                if (!row.matchedTransactionId) {
                    issues.push('Elegí el movimiento existente');
                } else {
                    if ((matchedUsageCount.get(row.matchedTransactionId) || 0) > 1) {
                        issues.push('Movimiento repetido en otra fila');
                    }
                    const linkedTx = txById.get(row.matchedTransactionId);
                    if (linkedTx && !isCompatibleCandidate(row, linkedTx, maxMatchDays)) {
                        issues.push('No coincide fecha, monto o moneda');
                    }
                }
            }

            const suggestedMatch = row.action === 'create'
                ? compatibleTxs.find(tx => !matchedUsageCount.has(String(tx._id))) || null
                : null;

            result.set(row.rowIndex, { issues, compatibleTxs, suggestedMatch });
        }
        return result;
    }, [rows, candidateTransactions, maxMatchDays, activeAccounts, txById]);

    const summaryStats = useMemo(() => {
        let createCount = 0;
        let matchCount = 0;
        let ignoreCount = 0;
        let incompleteCount = 0;

        for (const row of rows) {
            if (row.action === 'create') createCount++;
            else if (row.action === 'match') matchCount++;
            else ignoreCount++;

            const diag = rowDiagnostics.get(row.rowIndex);
            if (diag && diag.issues.length > 0) incompleteCount++;
        }

        return { total: rows.length, createCount, matchCount, ignoreCount, incompleteCount };
    }, [rows, rowDiagnostics]);

    const buildDecisionsPayload = () => rows.map(row => {
        const numericAmount = Number(row.amount);
        const signedAmount = Number.isFinite(numericAmount) && numericAmount > 0
            ? (row.direction === 'egreso' ? -Math.abs(numericAmount) : Math.abs(numericAmount))
            : null;

        return {
            index: row.rowIndex,
            isManualRow: row.isManualRow,
            action: row.action,
            date: row.date || undefined,
            counterparty: row.counterparty.trim(),
            bankDescription: row.bankDescription.trim(),
            amount: signedAmount,
            direction: row.direction,
            currency: row.currency,
            accountId: row.targetAccountId || undefined,
            userDetail: row.userDetail.trim(),
            category: row.action === 'create' ? row.category.trim() : undefined,
            matchedTransactionId: row.action === 'match' ? row.matchedTransactionId : undefined
        };
    });

    const handleConfirmRequest = () => {
        if (!reconciliation) return;
        if (rows.length === 0) {
            return toast.error('No hay filas para confirmar.');
        }
        if (summaryStats.incompleteCount > 0) {
            return toast.error(`Completá los datos faltantes en ${summaryStats.incompleteCount} ${summaryStats.incompleteCount === 1 ? 'fila' : 'filas'} antes de confirmar.`);
        }
        setIsConfirmOpen(true);
    };

    const handleConfirm = async () => {
        setIsConfirmOpen(false);
        try {
            const res = await confirmReconciliation(reconciliation._id, buildDecisionsPayload());
            setReconciliation(res);
            toast.success('Conciliación confirmada con éxito');
            if (typeof onConfirmed === 'function') {
                await onConfirmed();
            }
        } catch (err) {
            toast.error(err.message || 'Error al confirmar la conciliación');
        }
    };

    const confirmedSummary = useMemo(() => {
        if (!isConfirmed || !reconciliation?.lines) return null;
        return reconciliation.lines.reduce((acc, line) => {
            if (line.matchStatus === 'created') acc.created++;
            else if (line.matchStatus === 'matched') acc.matched++;
            else if (line.matchStatus === 'ignored') acc.ignored++;
            return acc;
        }, { created: 0, matched: 0, ignored: 0 });
    }, [isConfirmed, reconciliation]);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-crm-border bg-gradient-to-r from-crm-surface-raised via-crm-surface to-crm-bg px-4 py-3.5">
                <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-red-500/15 text-crm-red">
                            <ImageUp size={13} />
                        </span>
                        <h3 className="m-0 text-xs font-black uppercase tracking-wider text-white">
                            Conciliación rápida por capturas o CSV
                        </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-crm-fg-muted">
                        <span className="rounded-md border border-crm-border bg-crm-bg px-2 py-0.5 font-semibold text-crm-fg">1. Subí capturas o CSV</span>
                        <ArrowRight size={11} className="text-crm-fg-subtle" />
                        <span className="rounded-md border border-crm-border bg-crm-bg px-2 py-0.5 font-semibold text-crm-fg">2. Revisá e impactá caja</span>
                        <ArrowRight size={11} className="text-crm-fg-subtle" />
                        <span className="rounded-md border border-crm-border bg-crm-bg px-2 py-0.5 font-semibold text-crm-fg">3. Completá motivos en fila</span>
                    </div>
                </div>
                {embedded && typeof onCloseEmbedded === 'function' && (
                    <button
                        type="button"
                        onClick={onCloseEmbedded}
                        className="inline-flex h-8 items-center gap-1 rounded-xl border border-crm-border bg-crm-surface-raised px-3 text-xs font-bold text-crm-fg transition hover:border-crm-red hover:text-white"
                    >
                        <X size={13} /> Cerrar panel
                    </button>
                )}
            </div>

            {!isConfirmed ? (
                <section
                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={`rounded-2xl border p-4 transition-colors ${isDragging ? 'border-crm-red bg-red-500/10' : 'border-crm-border bg-crm-surface'}`}
                >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex flex-wrap items-center gap-3">
                            <label htmlFor="reconciliation-account" className="text-[11px] font-bold uppercase tracking-wider text-crm-fg-muted">
                                Cuenta bancaria:
                            </label>
                            <select
                                id="reconciliation-account"
                                value={accountId}
                                onChange={(e) => setAccountId(e.target.value)}
                                className="rounded-lg border border-crm-border bg-crm-bg px-3 py-1.5 text-sm text-crm-fg focus:border-crm-red focus:outline-none"
                                disabled={loading || !!reconciliation}
                            >
                                <option value="">Seleccionar cuenta...</option>
                                {activeAccounts.map(a => (
                                    <option key={a._id} value={a._id}>{a.name} ({a.currency})</option>
                                ))}
                            </select>
                            {reconciliation && (
                                <span className="text-xs text-crm-fg-muted">
                                    Origen: <strong className="text-crm-fg">{reconciliation.sourceType === 'screenshot' ? 'Capturas bancarias' : 'Extracto CSV'}</strong>
                                </span>
                            )}
                        </div>

                        <div className="flex flex-col gap-2 sm:items-end">
                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    multiple
                                    className="hidden"
                                    ref={imageInputRef}
                                    onChange={handleScreenshotInputChange}
                                    disabled={loading || !accountId}
                                />
                                <input
                                    type="file"
                                    accept=".csv"
                                    className="hidden"
                                    ref={csvInputRef}
                                    onChange={handleCsvFileChange}
                                    disabled={loading || !accountId}
                                />

                                {(!reconciliation || reconciliation.sourceType === 'screenshot') && (
                                    <button
                                        type="button"
                                        onClick={() => imageInputRef.current?.click()}
                                        disabled={loading || !accountId}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crm-red-gradient px-4 text-xs font-black text-white shadow-crm-shadow-red transition hover:opacity-95 disabled:opacity-50"
                                    >
                                        <ImageUp size={14} />
                                        {loading
                                            ? 'Leyendo capturas...'
                                            : (reconciliation ? 'Agregar más capturas' : 'Subir capturas bancarias')}
                                    </button>
                                )}

                                {!reconciliation && (
                                    <button
                                        type="button"
                                        onClick={() => csvInputRef.current?.click()}
                                        disabled={loading || !accountId}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-crm-border bg-crm-surface-raised px-4 text-xs font-bold text-crm-fg transition hover:border-crm-red disabled:opacity-50"
                                    >
                                        <FileUp size={14} />
                                        Subir extracto CSV
                                    </button>
                                )}
                            </div>
                            <p className="m-0 text-[11px] text-crm-fg-muted">
                                Podés seleccionar varias capturas (PNG, JPG, WEBP), arrastrarlas aquí o pegar con Ctrl+V.
                            </p>
                        </div>
                    </div>

                    {previews.length > 0 && (
                        <div className="mt-4 border-t border-crm-border pt-3">
                            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-crm-fg-muted">
                                Capturas cargadas ({previews.length}) — tocá una para ampliar
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {previews.map((item, idx) => (
                                    <button
                                        key={`${item.fileName}-${idx}`}
                                        type="button"
                                        onClick={() => setZoomedPreview(item)}
                                        className="group relative flex items-center gap-2 rounded-lg border border-crm-border bg-crm-bg p-1.5 pr-3 text-left transition hover:border-crm-red"
                                    >
                                        <img
                                            src={item.previewUrl}
                                            alt={item.fileName}
                                            className="h-10 w-10 rounded object-cover border border-crm-border"
                                        />
                                        <div className="max-w-[140px]">
                                            <span className="block truncate text-xs font-semibold text-crm-fg">{item.fileName}</span>
                                            <span className="inline-flex items-center gap-1 text-[10px] text-crm-fg-muted group-hover:text-crm-red">
                                                <Eye size={10} /> Ver captura
                                            </span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            ) : (
                <section className="rounded-2xl border border-crm-success/30 bg-crm-success/10 p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <div className="flex items-start gap-3">
                            <CheckCircle2 className="mt-0.5 shrink-0 text-crm-success" size={20} />
                            <div>
                                <h3 className="m-0 text-sm font-black text-crm-fg">Carga bancaria confirmada</h3>
                                <p className="m-0 mt-1 text-xs text-crm-fg-muted">
                                    {confirmedSummary?.created || 0} movimientos nuevos creados · {confirmedSummary?.matched || 0} detalles agregados a movimientos existentes sin duplicar importe · {confirmedSummary?.ignored || 0} ignorados.
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {typeof onOpenMotivosForBatch === 'function' && getBatchTransactionIds(reconciliation).length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => onOpenMotivosForBatch(reconciliation)}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-crm-red-gradient px-4 text-xs font-black text-white shadow-crm-shadow-red transition hover:opacity-95"
                                >
                                    <Tag size={14} /> Completar motivos
                                </button>
                            )}
                            {typeof onOpenMovements === 'function' && (
                                <button
                                    type="button"
                                    onClick={onOpenMovements}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-crm-border bg-crm-surface px-4 text-xs font-bold text-crm-fg transition hover:border-crm-red"
                                >
                                    Ver en Movimientos <ArrowRight size={14} />
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleReset}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-crm-border bg-crm-surface px-4 text-xs font-bold text-crm-fg transition hover:border-crm-red"
                            >
                                Nueva conciliación
                            </button>
                        </div>
                    </div>
                </section>
            )}

            {reconciliation?.extractionWarnings?.length > 0 && !isConfirmed && (
                <div className="rounded-xl border border-crm-warning/30 bg-crm-warning/10 p-3 text-xs text-crm-warning space-y-1">
                    {reconciliation.extractionWarnings.map((warning, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                            <span>{warning}</span>
                        </div>
                    ))}
                </div>
            )}

            <section className="rounded-2xl border border-crm-border bg-crm-surface overflow-hidden">
                {reconciliation && !isConfirmed && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-crm-border bg-crm-surface-raised px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-crm-fg">{summaryStats.total} {summaryStats.total === 1 ? 'movimiento' : 'movimientos'}</span>
                            <span className="text-crm-fg-muted">·</span>
                            <span className="text-crm-fg-muted">Nuevos: <strong className="text-crm-fg">{summaryStats.createCount}</strong></span>
                            <span className="text-crm-fg-muted">·</span>
                            <span className="text-crm-success font-semibold">Ya cargados (solo detalle): {summaryStats.matchCount}</span>
                            {summaryStats.ignoreCount > 0 && (
                                <>
                                    <span className="text-crm-fg-muted">·</span>
                                    <span className="text-crm-fg-muted">Ignorados: {summaryStats.ignoreCount}</span>
                                </>
                            )}
                            {summaryStats.incompleteCount > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-0.5 font-bold text-crm-red">
                                    <AlertTriangle size={12} /> {summaryStats.incompleteCount} con datos faltantes
                                </span>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={handleAddManualRow}
                            disabled={loading}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-crm-border bg-crm-bg px-3 text-xs font-bold text-crm-fg transition hover:border-crm-red"
                        >
                            <Plus size={13} /> Agregar fila
                        </button>
                    </div>
                )}

                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full min-w-[1040px] text-left border-collapse">
                        <thead className="bg-crm-surface-raised border-b border-crm-border">
                            <tr>
                                <th className="px-3 py-3 text-[10px] font-black uppercase tracking-wider text-crm-fg-muted w-[132px]">Fecha</th>
                                <th className="px-3 py-3 text-[10px] font-black uppercase tracking-wider text-crm-fg-muted min-w-[230px]">Destinatario / Remitente y Banco</th>
                                <th className="px-3 py-3 text-[10px] font-black uppercase tracking-wider text-crm-fg-muted w-[225px]">Monto y Moneda</th>
                                <th className="px-3 py-3 text-[10px] font-black uppercase tracking-wider text-crm-fg-muted min-w-[240px]">¿De qué fue?</th>
                                <th className="px-3 py-3 text-[10px] font-black uppercase tracking-wider text-crm-fg-muted w-[210px]">Estado / Sistema</th>
                                <th className="px-3 py-3 text-[10px] font-black uppercase tracking-wider text-crm-fg-muted w-[200px]">Acción / Categoría</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-crm-border">
                            {!reconciliation ? (
                                <tr>
                                    <td colSpan={6} className="p-10 text-center">
                                        <div className="flex flex-col items-center justify-center gap-3">
                                            <div className="h-12 w-12 rounded-full bg-crm-bg flex items-center justify-center">
                                                <FileSpreadsheet className="text-crm-fg-muted" size={24} />
                                            </div>
                                            <h4 className="m-0 font-bold text-crm-fg">Sin capturas ni extracto cargado</h4>
                                            <p className="m-0 text-sm text-crm-fg-muted max-w-md">
                                                Seleccioná una cuenta bancaria y subí una o más capturas de tu banco para completar automáticamente fecha, destinatario o remitente, monto y moneda.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : isConfirmed ? (
                                (reconciliation.lines || []).map(line => {
                                    const linkedTx = line.matchedTransactionId || line.createdTransactionId;
                                    const signedAmt = Number(line.csvAmount || 0);
                                    const rowCurrency = line.currency || reconciliation.currency || 'ARS';

                                    return (
                                        <tr key={line.rowIndex} className="align-top hover:bg-crm-surface-raised transition-colors">
                                            <td className="px-3 py-3 text-xs text-crm-fg whitespace-nowrap">
                                                {formatDateAr(line.csvDate)}
                                            </td>
                                            <td className="px-3 py-3">
                                                {line.counterparty && (
                                                    <p className="m-0 text-sm font-bold text-crm-fg">{line.counterparty}</p>
                                                )}
                                                <p className="m-0 mt-0.5 text-xs text-crm-fg-muted break-words">
                                                    <span className="font-semibold">Banco:</span> {line.csvDescription || '—'}
                                                </p>
                                            </td>
                                            <td className="px-3 py-3 text-sm font-bold whitespace-nowrap">
                                                <span className={signedAmt >= 0 ? 'text-green-500' : 'text-crm-red'}>
                                                    {signedAmt >= 0 ? '+' : '−'} {formatMoney(signedAmt, rowCurrency)}
                                                </span>
                                                <span className="ml-1.5 rounded bg-crm-bg px-1.5 py-0.5 text-[10px] font-bold text-crm-fg-muted">
                                                    {rowCurrency}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3">
                                                {line.userDetail ? (
                                                    <p className="m-0 text-sm font-semibold text-crm-fg break-words">{line.userDetail}</p>
                                                ) : (
                                                    <span className="text-xs italic text-crm-fg-muted">Sin detalle adicional</span>
                                                )}
                                            </td>
                                            <td className="px-3 py-3">
                                                {line.matchStatus === 'matched' ? (
                                                    <div className="space-y-1">
                                                        <CrmBadge variant="success" className="inline-flex items-center gap-1">
                                                            <CheckCircle2 size={12} /> Detalle agregado
                                                        </CrmBadge>
                                                        {linkedTx && (
                                                            <p className="m-0 text-[11px] text-crm-fg-muted">
                                                                En registro existente: {linkedTx.concept || linkedTx.description} (sin duplicar importe)
                                                            </p>
                                                        )}
                                                    </div>
                                                ) : line.matchStatus === 'created' ? (
                                                    <div className="space-y-1">
                                                        <CrmBadge variant="success" className="inline-flex items-center gap-1">
                                                            <FilePlus size={12} /> Creado
                                                        </CrmBadge>
                                                        {line.actionCategory && (
                                                            <p className="m-0 text-[11px] text-crm-fg-muted">{line.actionCategory}</p>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <CrmBadge variant="info" className="inline-flex items-center gap-1">
                                                        <XCircle size={12} /> Ignorado
                                                    </CrmBadge>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 text-xs text-crm-fg-muted capitalize">
                                                {line.matchStatus}
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                rows.map(row => {
                                    const diag = rowDiagnostics.get(row.rowIndex) || { issues: [], compatibleTxs: [], suggestedMatch: null };
                                    const linkedTx = row.matchedTransactionId ? txById.get(row.matchedTransactionId) : null;
                                    const isIgnored = row.action === 'ignore';
                                    const isMissingDate = !isIgnored && !row.date;
                                    const isMissingAmount = !isIgnored && (!row.amount || Number(row.amount) <= 0);
                                    const isMissingCategory = row.action === 'create' && !row.category.trim();
                                    const matchingCurrencyAccounts = activeAccounts.filter(a => a.currency === row.currency);
                                    const showAccountPicker = row.currency !== reconciliation.currency || !matchingCurrencyAccounts.some(a => String(a._id) === String(row.targetAccountId));

                                    return (
                                        <tr
                                            key={row.rowIndex}
                                            className={`align-top transition-colors ${isIgnored ? 'opacity-60 bg-crm-bg' : 'hover:bg-crm-surface-raised'}`}
                                        >
                                            {/* Fecha */}
                                            <td className="px-3 py-3">
                                                <input
                                                    type="date"
                                                    aria-label={`Fecha fila ${row.rowIndex + 1}`}
                                                    value={row.date}
                                                    onChange={(e) => updateRow(row.rowIndex, { date: e.target.value })}
                                                    className={`w-full rounded-lg border bg-crm-bg px-2 py-1.5 text-xs text-crm-fg focus:outline-none focus:border-crm-red ${isMissingDate ? 'border-crm-red' : 'border-crm-border'}`}
                                                />
                                                {row.sourceFile && row.sourceFile !== 'manual' && (
                                                    <span className="mt-1 block truncate max-w-[120px] text-[10px] text-crm-fg-subtle" title={row.sourceFile}>
                                                        {row.sourceFile}
                                                    </span>
                                                )}
                                            </td>

                                            {/* Destinatario / Remitente + Descripción original del banco */}
                                            <td className="px-3 py-3 space-y-1.5">
                                                <input
                                                    type="text"
                                                    aria-label={`Destinatario o remitente fila ${row.rowIndex + 1}`}
                                                    value={row.counterparty}
                                                    onChange={(e) => updateRow(row.rowIndex, { counterparty: e.target.value })}
                                                    placeholder="Destinatario o remitente..."
                                                    className="w-full rounded-lg border border-crm-border bg-crm-bg px-2.5 py-1.5 text-xs font-semibold text-crm-fg placeholder:text-crm-fg-subtle focus:border-crm-red focus:outline-none"
                                                />
                                                {row.originalBankDescription ? (
                                                    <div className="rounded-md border border-crm-border bg-crm-bg px-2 py-1 text-[11px] text-crm-fg-muted break-words">
                                                        <span className="font-bold text-crm-fg-subtle">Banco: </span>
                                                        <span>{row.bankDescription}</span>
                                                    </div>
                                                ) : (
                                                    <input
                                                        type="text"
                                                        aria-label={`Descripción original del banco fila ${row.rowIndex + 1}`}
                                                        value={row.bankDescription}
                                                        onChange={(e) => updateRow(row.rowIndex, { bankDescription: e.target.value })}
                                                        placeholder="Descripción original del banco..."
                                                        className="w-full rounded-lg border border-crm-border bg-crm-bg px-2 py-1 text-[11px] text-crm-fg-muted placeholder:text-crm-fg-subtle focus:border-crm-red focus:outline-none"
                                                    />
                                                )}
                                            </td>

                                            {/* Tipo, Monto y Moneda */}
                                            <td className="px-3 py-3 space-y-1.5">
                                                <div className="flex items-center gap-1.5">
                                                    <select
                                                        aria-label={`Tipo fila ${row.rowIndex + 1}`}
                                                        value={row.direction}
                                                        onChange={(e) => updateRow(row.rowIndex, { direction: e.target.value })}
                                                        className={`rounded-lg border border-crm-border bg-crm-bg px-1.5 py-1.5 text-xs font-bold focus:border-crm-red focus:outline-none ${row.direction === 'ingreso' ? 'text-green-500' : 'text-crm-red'}`}
                                                    >
                                                        <option value="egreso">− Egreso</option>
                                                        <option value="ingreso">+ Ingreso</option>
                                                    </select>
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        aria-label={`Monto fila ${row.rowIndex + 1}`}
                                                        value={row.amount}
                                                        onChange={(e) => updateRow(row.rowIndex, { amount: e.target.value })}
                                                        placeholder="Monto"
                                                        className={`w-full min-w-[85px] rounded-lg border bg-crm-bg px-2 py-1.5 text-right text-xs font-bold text-crm-fg focus:border-crm-red focus:outline-none ${isMissingAmount ? 'border-crm-red' : 'border-crm-border'}`}
                                                    />
                                                    <select
                                                        aria-label={`Moneda fila ${row.rowIndex + 1}`}
                                                        value={row.currency}
                                                        onChange={(e) => updateRow(row.rowIndex, { currency: e.target.value })}
                                                        className="rounded-lg border border-crm-border bg-crm-bg px-1.5 py-1.5 text-xs font-bold text-crm-fg focus:border-crm-red focus:outline-none"
                                                    >
                                                        <option value="ARS">ARS</option>
                                                        <option value="USD">USD</option>
                                                    </select>
                                                </div>
                                                {showAccountPicker && !isIgnored && (
                                                    <select
                                                        aria-label={`Cuenta fila ${row.rowIndex + 1}`}
                                                        value={row.targetAccountId}
                                                        onChange={(e) => updateRow(row.rowIndex, { targetAccountId: e.target.value })}
                                                        className={`w-full rounded-lg border bg-crm-bg px-2 py-1 text-[11px] text-crm-fg focus:outline-none ${!matchingCurrencyAccounts.some(a => String(a._id) === String(row.targetAccountId)) ? 'border-crm-red text-crm-red' : 'border-crm-border'}`}
                                                    >
                                                        <option value="">Cuenta en {row.currency}...</option>
                                                        {matchingCurrencyAccounts.map(acc => (
                                                            <option key={acc._id} value={acc._id}>{acc.name} ({acc.currency})</option>
                                                        ))}
                                                    </select>
                                                )}
                                            </td>

                                            {/* ¿De qué fue? */}
                                            <td className="px-3 py-3">
                                                <input
                                                    type="text"
                                                    aria-label={`¿De qué fue? fila ${row.rowIndex + 1}`}
                                                    value={row.userDetail}
                                                    onChange={(e) => updateRow(row.rowIndex, { userDetail: e.target.value })}
                                                    placeholder={row.action === 'match' && linkedTx?.userDetail
                                                        ? `Dejar vacío para conservar: ${linkedTx.userDetail}`
                                                        : 'Ej: Chapista – reparación de paragolpes'}
                                                    className="w-full rounded-lg border border-crm-border bg-crm-bg px-2.5 py-1.5 text-xs text-crm-fg placeholder:text-crm-fg-subtle focus:border-crm-red focus:outline-none"
                                                />
                                                {row.action === 'match' && (
                                                    <p className="m-0 mt-1 text-[11px] text-crm-success">
                                                        {linkedTx?.userDetail && !row.userDetail.trim()
                                                            ? 'Si lo dejás vacío se conserva el motivo previo sin duplicar el importe.'
                                                            : 'Se guardará este detalle en el movimiento ya cargado sin duplicar el importe.'}
                                                    </p>
                                                )}
                                            </td>

                                            {/* Estado / Sistema */}
                                            <td className="px-3 py-3 space-y-1.5">
                                                {row.action === 'match' && linkedTx ? (
                                                    <div className="space-y-1">
                                                        <CrmBadge variant="success" className="inline-flex items-center gap-1">
                                                            <CheckCircle2 size={12} /> Ya cargado
                                                        </CrmBadge>
                                                        <p className="m-0 text-xs font-semibold text-crm-fg break-words">
                                                            {linkedTx.concept || linkedTx.description}
                                                        </p>
                                                        <p className="m-0 text-[11px] text-crm-fg-muted">
                                                            {formatDateAr(linkedTx.date)} · {formatMoney(linkedTx.amount, linkedTx.currency)}
                                                        </p>
                                                        {linkedTx.userDetail && (
                                                            <p className="m-0 text-[10px] text-crm-fg-subtle">
                                                                Detalle actual: {linkedTx.userDetail}
                                                            </p>
                                                        )}
                                                    </div>
                                                ) : row.action === 'ignore' ? (
                                                    <CrmBadge variant="info" className="inline-flex items-center gap-1">
                                                        <XCircle size={12} /> Se ignorará
                                                    </CrmBadge>
                                                ) : diag.issues.length > 0 ? (
                                                    <div className="space-y-1">
                                                        <CrmBadge variant="danger" className="inline-flex items-center gap-1">
                                                            <AlertTriangle size={12} /> Incompleto
                                                        </CrmBadge>
                                                        <p className="m-0 text-[11px] text-crm-red">
                                                            {diag.issues.join(' · ')}
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <CrmBadge variant="warning" className="inline-flex items-center gap-1">
                                                        <FilePlus size={12} /> Nuevo movimiento
                                                    </CrmBadge>
                                                )}

                                                {diag.suggestedMatch && (
                                                    <button
                                                        type="button"
                                                        onClick={() => updateRow(row.rowIndex, {
                                                            action: 'match',
                                                            matchedTransactionId: String(diag.suggestedMatch._id),
                                                            userDetail: row.userDetail
                                                        })}
                                                        className="inline-flex items-center gap-1 rounded-md border border-crm-success/40 bg-crm-success/10 px-2 py-1 text-[11px] font-bold text-crm-success transition hover:bg-crm-success/20"
                                                    >
                                                        <Link2 size={12} /> Ya existe · Vincular sin duplicar
                                                    </button>
                                                )}
                                            </td>

                                            {/* Acción / Categoría */}
                                            <td className="px-3 py-3 space-y-1.5">
                                                <div className="flex items-center gap-1">
                                                    <select
                                                        aria-label={`Acción fila ${row.rowIndex + 1}`}
                                                        value={row.action}
                                                        onChange={(e) => {
                                                            const nextAction = e.target.value;
                                                            const autoPick = nextAction === 'match' && !row.matchedTransactionId && diag.compatibleTxs[0]
                                                                ? String(diag.compatibleTxs[0]._id)
                                                                : row.matchedTransactionId;
                                                            updateRow(row.rowIndex, {
                                                                action: nextAction,
                                                                matchedTransactionId: nextAction === 'match' ? autoPick : row.matchedTransactionId
                                                            });
                                                        }}
                                                        className="w-full rounded-lg border border-crm-border bg-crm-bg px-2 py-1.5 text-xs text-crm-fg focus:border-crm-red focus:outline-none"
                                                    >
                                                        <option value="create">Crear movimiento</option>
                                                        {(diag.compatibleTxs.length > 0 || row.matchedTransactionId) && (
                                                            <option value="match">Agregar detalle al existente</option>
                                                        )}
                                                        <option value="ignore">Ignorar</option>
                                                    </select>
                                                    {row.isManualRow && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveManualRow(row.rowIndex)}
                                                            title="Quitar fila"
                                                            className="rounded-lg border border-crm-border p-1.5 text-crm-fg-muted hover:border-crm-red hover:text-crm-red"
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    )}
                                                </div>

                                                {row.action === 'match' && (
                                                    <select
                                                        aria-label={`Movimiento existente fila ${row.rowIndex + 1}`}
                                                        value={row.matchedTransactionId}
                                                        onChange={(e) => updateRow(row.rowIndex, { matchedTransactionId: e.target.value })}
                                                        className={`w-full rounded-lg border bg-crm-bg px-2 py-1 text-[11px] text-crm-fg focus:outline-none ${!row.matchedTransactionId ? 'border-crm-red' : 'border-crm-border'}`}
                                                    >
                                                        <option value="">Elegir movimiento cargado...</option>
                                                        {diag.compatibleTxs.map(tx => (
                                                            <option key={tx._id} value={tx._id}>
                                                                {formatDateAr(tx.date)} · {tx.concept || tx.description} · {formatMoney(tx.amount, tx.currency)}
                                                            </option>
                                                        ))}
                                                        {row.matchedTransactionId && !diag.compatibleTxs.some(tx => String(tx._id) === row.matchedTransactionId) && linkedTx && (
                                                            <option value={row.matchedTransactionId}>
                                                                {formatDateAr(linkedTx.date)} · {linkedTx.concept || linkedTx.description} · {formatMoney(linkedTx.amount, linkedTx.currency)}
                                                            </option>
                                                        )}
                                                    </select>
                                                )}

                                                {row.action === 'create' && (
                                                    <>
                                                        <select
                                                            aria-label={`Categoría fila ${row.rowIndex + 1}`}
                                                            value={row.isCustomCategory || (row.category && !STANDARD_CATEGORIES.includes(row.category)) ? '__otra__' : row.category}
                                                            onChange={(e) => {
                                                                if (e.target.value === '__otra__') {
                                                                    updateRow(row.rowIndex, { isCustomCategory: true, category: '' });
                                                                } else {
                                                                    updateRow(row.rowIndex, { isCustomCategory: false, category: e.target.value });
                                                                }
                                                            }}
                                                            className={`w-full rounded-lg border bg-crm-bg px-2 py-1 text-xs focus:outline-none ${isMissingCategory ? 'border-crm-red text-crm-red' : 'border-crm-border text-crm-fg'}`}
                                                        >
                                                            <option value="">Categoría obligatoria...</option>
                                                            {STANDARD_CATEGORIES.map(cat => (
                                                                <option key={cat} value={cat}>{cat}</option>
                                                            ))}
                                                            <option value="__otra__">Otra categoría...</option>
                                                        </select>
                                                        {(row.isCustomCategory || (row.category && !STANDARD_CATEGORIES.includes(row.category))) && (
                                                            <input
                                                                type="text"
                                                                value={row.category}
                                                                onChange={(e) => updateRow(row.rowIndex, { category: e.target.value })}
                                                                placeholder="Escribir categoría..."
                                                                className={`w-full rounded-lg border bg-crm-bg px-2 py-1 text-xs focus:outline-none ${isMissingCategory ? 'border-crm-red text-crm-red' : 'border-crm-border text-crm-fg'}`}
                                                            />
                                                        )}
                                                    </>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {reconciliation && !isConfirmed && (
                    <div className="p-4 border-t border-crm-border flex flex-wrap items-center justify-between gap-3 bg-crm-surface-raised">
                        <p className="m-0 text-xs text-crm-fg-muted">
                            {summaryStats.incompleteCount > 0
                                ? `Hay ${summaryStats.incompleteCount} ${summaryStats.incompleteCount === 1 ? 'fila con datos faltantes' : 'filas con datos faltantes'}. Completalas o marcalas como Ignorar para confirmar.`
                                : 'Revisá todas las filas y confirmá para registrar los movimientos y actualizar los detalles.'}
                        </p>
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={handleReset}
                                className="rounded-lg px-4 py-2 text-sm font-black text-crm-fg-muted hover:bg-crm-bg transition"
                                disabled={loading}
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmRequest}
                                disabled={loading || rows.length === 0 || summaryStats.incompleteCount > 0}
                                className="inline-flex items-center gap-2 rounded-lg bg-crm-red-gradient px-4 py-2 text-sm font-black text-white shadow-crm-shadow-red transition hover:opacity-95 disabled:opacity-50"
                            >
                                {loading ? 'Confirmando...' : 'Confirmar carga'}
                            </button>
                        </div>
                    </div>
                )}
            </section>

            <ConfirmModal
                isOpen={isConfirmOpen}
                onClose={() => setIsConfirmOpen(false)}
                onConfirm={handleConfirm}
                title="¿Confirmar carga bancaria?"
                message={`Se crearán ${summaryStats.createCount} ${summaryStats.createCount === 1 ? 'movimiento nuevo' : 'movimientos nuevos'} y se agregará el detalle «¿De qué fue?» a ${summaryStats.matchCount} ${summaryStats.matchCount === 1 ? 'movimiento ya cargado' : 'movimientos ya cargados'} sin duplicar su importe.${summaryStats.ignoreCount > 0 ? ` (${summaryStats.ignoreCount} ignorados)` : ''}`}
                confirmText="Confirmar carga"
            />

            {zoomedPreview && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
                    onClick={() => setZoomedPreview(null)}
                >
                    <div
                        className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-crm-border bg-crm-surface shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-crm-border bg-crm-surface-raised px-4 py-3">
                            <span className="truncate text-sm font-bold text-crm-fg">{zoomedPreview.fileName}</span>
                            <button
                                type="button"
                                onClick={() => setZoomedPreview(null)}
                                className="rounded-lg p-1.5 text-crm-fg-muted hover:bg-crm-bg hover:text-crm-fg"
                                aria-label="Cerrar vista previa"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <div className="max-h-[80vh] overflow-auto p-4 bg-black/40">
                            <img
                                src={zoomedPreview.previewUrl}
                                alt={zoomedPreview.fileName}
                                className="mx-auto max-h-[75vh] w-auto rounded-lg object-contain"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
