import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    X,
    Save,
    AlertTriangle,
    Trash2,
    Layers,
    ImageUp,
    Sparkles,
    Eye,
    Loader2,
    Wallet,
    ArrowDownLeft,
    ArrowUpRight,
    Link2,
    Tag
} from 'lucide-react';
import ConfirmModal from '../ui/ConfirmModal';
import ExpenseQuotaAssignmentModal from './modals/ExpenseQuotaAssignmentModal';
import { isExpenseAccount } from '../../../utils/expenseAccounts';
import {
    findPrimaryAutosportAccount,
    isAutosportAccount,
    sortAccountsWithAutosportFirst,
    toArgentinaDateInputValue
} from '../../../utils/financePresentation';

async function fileToReceiptPayload(file) {
    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    const mimeType = allowed.includes(file.type) ? file.type : 'image/png';
    const rawDataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('No se pudo leer la imagen del comprobante.'));
        reader.readAsDataURL(file);
    });

    if (file.size <= 1.2 * 1024 * 1024 || typeof window === 'undefined') {
        return {
            url: rawDataUrl,
            fileName: file.name || 'comprobante.png',
            mimeType
        };
    }

    try {
        const img = await new Promise((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = rawDataUrl;
        });
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
        return {
            url: compressedUrl,
            fileName: file.name || 'comprobante.jpg',
            mimeType: 'image/jpeg'
        };
    } catch {
        return {
            url: rawDataUrl,
            fileName: file.name || 'comprobante.png',
            mimeType
        };
    }
}

const fieldInputClass = 'w-full rounded-xl border border-crm-border bg-crm-bg px-3.5 py-2.5 text-sm text-white placeholder:text-crm-fg-subtle transition focus:border-crm-red focus:outline-none focus:ring-2 focus:ring-red-500/20 disabled:opacity-50';
const fieldSelectClass = 'w-full rounded-xl border border-crm-border bg-crm-bg px-3.5 py-2.5 text-sm text-crm-fg transition focus:border-crm-red focus:outline-none focus:ring-2 focus:ring-red-500/20 disabled:opacity-50';
const fieldLabelClass = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-crm-fg-subtle';

export default function TransactionModal({
    isOpen,
    onClose,
    transaction,
    onSave,
    onAnnul,
    initialData = null,
    accounts = []
}) {
    const isEdit = !!transaction;
    const isAnnulled = transaction?.status === 'anulado';
    const isManagedExpense = transaction?.module === 'crm_v2' && /^(crm|gpt)-expense:/.test(transaction?.idempotencyKey || '');

    const [formData, setFormData] = useState({
        type: 'ingreso',
        currency: 'ARS',
        amount: '',
        concept: '',
        userDetail: '',
        bankDescription: '',
        category: '',
        paymentMethod: 'transferencia',
        status: 'activo',
        date: toArgentinaDateInputValue(new Date()),
        notes: '',
        saleId: '',
        reservationId: '',
        clientId: '',
        vehicleId: '',
        installmentId: '',
        beneficiary: '',
        dueDate: '',
        accountId: ''
    });

    const [receiptImage, setReceiptImage] = useState(null);
    const [receiptDirty, setReceiptDirty] = useState(false);
    const [receiptParsing, setReceiptParsing] = useState(false);
    const [receiptNotice, setReceiptNotice] = useState(null);
    const [receiptDrag, setReceiptDrag] = useState(false);
    const [zoomReceipt, setZoomReceipt] = useState(false);
    const receiptInputRef = useRef(null);

    const [errors, setErrors] = useState({});
    const [confirmAnnulModal, setConfirmAnnulModal] = useState(false);
    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
    const [savedExpenseForAssign, setSavedExpenseForAssign] = useState(null);

    // Data for selects
    const [salesOptions, setSalesOptions] = useState([]);
    const [resOptions, setResOptions] = useState([]);
    const [clientOptions, setClientOptions] = useState([]);
    const [carOptions, setCarOptions] = useState([]);
    const [userOptions, setUserOptions] = useState([]);
    const [fallbackAccounts, setFallbackAccounts] = useState([]);
    const [managedAccountOptions, setManagedAccountOptions] = useState([]);
    const [accountsLoading, setAccountsLoading] = useState(false);
    const [accountsError, setAccountsError] = useState('');

    const getAuthHeaders = () => {
        const token = localStorage.getItem('token');
        return {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
        };
    };

    const allAvailableAccounts = useMemo(() => {
        const source = accounts && accounts.length > 0 ? accounts : fallbackAccounts;
        return sortAccountsWithAutosportFirst(source.filter(a => a && a.isActive !== false));
    }, [accounts, fallbackAccounts]);

    const currencyAccounts = useMemo(
        () => allAvailableAccounts.filter(a => a.currency === formData.currency && (String(formData.type).toLowerCase() !== 'egreso' || isExpenseAccount(a, formData.currency))),
        [allAvailableAccounts, formData.currency, formData.type]
    );

    useEffect(() => {
        const fetchOptions = async () => {
            try {
                const headers = getAuthHeaders();
                const requests = [
                    fetch('/api/admin/sales?limit=100', { headers }),
                    fetch('/api/admin/reservations?limit=100', { headers }),
                    fetch('/api/admin/clients?limit=100', { headers }),
                    fetch('/api/cars', { headers }),
                    fetch('/api/admin/users/active', { headers })
                ];
                if (!accounts || accounts.length === 0) {
                    requests.push(fetch('/api/admin/accounts', { headers }));
                }
                const [salesRes, resRes, clientsRes, carsRes, usersRes, accountsRes] = await Promise.all(requests);

                if (salesRes.ok) {
                    const data = await salesRes.json();
                    setSalesOptions(Array.isArray(data) ? data : []);
                }
                if (resRes.ok) {
                    const data = await resRes.json();
                    setResOptions(Array.isArray(data) ? data : []);
                }
                if (clientsRes.ok) {
                    const data = await clientsRes.json();
                    setClientOptions(data.clients || []);
                }
                if (carsRes.ok) {
                    const data = await carsRes.json();
                    setCarOptions(Array.isArray(data) ? data : (data.cars || []));
                }
                if (usersRes.ok) {
                    const data = await usersRes.json();
                    setUserOptions(Array.isArray(data) ? data : (data.users || []));
                }
                if (accountsRes && accountsRes.ok) {
                    const data = await accountsRes.json();
                    setFallbackAccounts(Array.isArray(data) ? data : []);
                }
            } catch (err) {
                console.error('Error fetching options for transaction modal', err);
            }
        };

        if (isOpen && !isAnnulled) {
            fetchOptions();
        }
    }, [isOpen, isAnnulled]);

    useEffect(() => {
        if (!isOpen || !isManagedExpense || isAnnulled) return;
        let active = true;
        const controller = new AbortController();
        setManagedAccountOptions([]);
        setAccountsLoading(true);
        setAccountsError('');
        const fetchAccounts = async () => {
            try {
                const map = new Map();
                let page = 1;
                let hasMore = true;
                while (hasMore) {
                    const params = new URLSearchParams({ currency: formData.currency, accountPage: String(page), limit: '50' });
                    const response = await fetch('/api/admin/quick-expenses/context?' + params, { headers: getAuthHeaders(), cache: 'no-store', signal: controller.signal });
                    const data = await response.json().catch(() => ({}));
                    if (!response.ok) throw new Error(data.message || 'No se pudieron cargar las cuentas de Autosport o Efectivo.');
                    for (const account of data.accounts || []) {
                        if (isExpenseAccount(account, formData.currency)) map.set(String(account.id || account._id), account);
                    }
                    hasMore = data.accountPagination?.hasMore === true;
                    page += 1;
                }
                if (active) setManagedAccountOptions([...map.values()]);
            } catch (err) {
                if (active) setAccountsError(err.message);
            } finally {
                if (active) setAccountsLoading(false);
            }
        };
        fetchAccounts();
        return () => { active = false; controller.abort(); };
    }, [isOpen, isManagedExpense, isAnnulled, formData.currency]);

    useEffect(() => {
        if (isOpen && transaction) {
            setFormData({
                type: transaction.type?.toLowerCase() || 'ingreso',
                currency: transaction.currency || 'ARS',
                amount: transaction.amount ?? '',
                concept: transaction.concept || transaction.description || '',
                userDetail: transaction.userDetail || '',
                bankDescription: transaction.bankDescription || '',
                category: transaction.category || '',
                paymentMethod: transaction.paymentMethod || 'transferencia',
                status: transaction.status || 'activo',
                date: transaction.date ? toArgentinaDateInputValue(transaction.date) : toArgentinaDateInputValue(new Date()),
                notes: transaction.notes || '',
                saleId: String(transaction.saleId?._id || transaction.saleId || ''),
                reservationId: String(transaction.reservationId?._id || transaction.reservationId || ''),
                clientId: String(transaction.clientId?._id || transaction.clientId || ''),
                vehicleId: String(transaction.vehicleId?._id || transaction.vehicleId || ''),
                installmentId: String(transaction.installmentId?._id || transaction.installmentId || ''),
                payeeCompany: transaction.payeeCompany || '',
                targetUser: transaction.targetUser || transaction.createdBy || '',
                beneficiary: transaction.beneficiary || '',
                dueDate: transaction.dueDate ? toArgentinaDateInputValue(transaction.dueDate) : '',
                accountId: String(transaction.accountId?._id || transaction.accountId || '')
            });
            setReceiptImage(transaction.receiptImage?.url ? transaction.receiptImage : null);
            setReceiptDirty(false);
            setReceiptNotice(null);
            setZoomReceipt(false);
        } else if (isOpen) {
            const initialCurrency = initialData?.currency || 'ARS';
            const preferredAcc = findPrimaryAutosportAccount(allAvailableAccounts, initialCurrency);
            setFormData({
                type: 'ingreso',
                currency: initialCurrency,
                amount: '',
                concept: '',
                userDetail: '',
                bankDescription: '',
                category: '',
                paymentMethod: 'transferencia',
                status: 'activo',
                date: toArgentinaDateInputValue(new Date()),
                notes: '',
                saleId: '',
                reservationId: '',
                clientId: '',
                vehicleId: '',
                installmentId: '',
                payeeCompany: '',
                targetUser: '',
                beneficiary: '',
                dueDate: '',
                accountId: initialData?.accountId || String(preferredAcc?._id || ''),
                ...(initialData || {})
            });
            setReceiptImage(null);
            setReceiptDirty(false);
            setReceiptNotice(null);
            setZoomReceipt(false);
        }
        setErrors({});
    }, [isOpen, transaction, initialData, isManagedExpense]);

    // Auto-pick AUTOSPORT SRL when fallback accounts finish loading on a new movement
    useEffect(() => {
        if (!isOpen || isEdit || isManagedExpense) return;
        if (formData.accountId) return;
        const preferred = findPrimaryAutosportAccount(allAvailableAccounts, formData.currency);
        if (preferred?._id) {
            setFormData(prev => (prev.accountId ? prev : { ...prev, accountId: String(preferred._id) }));
        }
    }, [isOpen, isEdit, isManagedExpense, allAvailableAccounts, formData.currency, formData.accountId]);

    const parseReceiptPayload = useCallback(async (targetReceipt, currencyHint) => {
        if (!targetReceipt?.url) return;
        setReceiptParsing(true);
        setReceiptNotice({ tone: 'info', message: 'Leyendo datos de la captura automáticamente...' });
        try {
            const res = await fetch('/api/admin/transactions/parse-receipt', {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({
                    imageDataUrl: targetReceipt.url,
                    fileName: targetReceipt.fileName || 'comprobante.png',
                    mimeType: targetReceipt.mimeType || 'image/png',
                    defaultCurrency: currencyHint || formData.currency
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.message || 'No se pudo analizar la captura.');
            }
            const extracted = data.extracted;
            const hasUsefulData = Boolean(extracted && (extracted.amount || extracted.beneficiary || extracted.bankDescription || extracted.date));
            if (!hasUsefulData) {
                const warn = (data.warnings || []).join(' ') || 'No se detectaron datos legibles automáticamente. La captura queda adjunta para completar el movimiento a mano.';
                setReceiptNotice({ tone: 'warning', message: warn });
                return;
            }
            const nextCurrency = extracted.currency === 'USD' ? 'USD' : 'ARS';
            const nextType = extracted.type === 'egreso' ? 'egreso' : 'ingreso';
            setFormData(prev => {
                const preferredAcc = nextCurrency !== prev.currency
                    ? findPrimaryAutosportAccount(allAvailableAccounts, nextCurrency)
                    : null;
                return {
                    ...prev,
                    type: nextType,
                    currency: nextCurrency,
                    amount: extracted.amount ? String(extracted.amount) : prev.amount,
                    date: extracted.date ? toArgentinaDateInputValue(extracted.date) : prev.date,
                    beneficiary: extracted.beneficiary || prev.beneficiary,
                    bankDescription: extracted.bankDescription || prev.bankDescription,
                    concept: prev.concept.trim() ? prev.concept : (extracted.bankDescription || extracted.beneficiary || prev.concept),
                    category: prev.category || (nextType === 'egreso' ? 'Gastos Varios' : 'Otros Ingresos'),
                    paymentMethod: prev.paymentMethod || 'transferencia',
                    accountId: preferredAcc?._id ? String(preferredAcc._id) : prev.accountId
                };
            });
            setReceiptNotice({
                tone: 'success',
                message: 'Datos leídos de la captura. Revisalos y completá "¿De qué fue?" antes de guardar.'
            });
        } catch (err) {
            setReceiptNotice({ tone: 'error', message: err.message || 'No se pudo analizar la captura.' });
        } finally {
            setReceiptParsing(false);
        }
    }, [allAvailableAccounts, formData.currency]);

    const handleAttachReceiptFile = useCallback(async (file) => {
        if (!file || isAnnulled) return;
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
            setReceiptNotice({ tone: 'error', message: 'Formato no soportado. Subí una captura PNG, JPG o WEBP.' });
            return;
        }
        try {
            const payload = await fileToReceiptPayload(file);
            setReceiptImage(payload);
            setReceiptDirty(true);
            if (!isEdit) {
                await parseReceiptPayload(payload, formData.currency);
            } else {
                setReceiptNotice({
                    tone: 'info',
                    message: 'Captura adjuntada. Tocá «Leer datos de la captura» si querés actualizar los campos desde la imagen.'
                });
            }
        } catch (err) {
            setReceiptNotice({ tone: 'error', message: err.message || 'No se pudo cargar la captura.' });
        }
    }, [isAnnulled, isEdit, parseReceiptPayload, formData.currency]);

    // Allow Ctrl+V paste of receipt screenshots directly inside the modal
    useEffect(() => {
        if (!isOpen || isAnnulled) return;
        const onPaste = (event) => {
            const items = event.clipboardData?.items || [];
            for (const item of items) {
                if (item.type && item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) {
                        event.preventDefault();
                        handleAttachReceiptFile(file);
                        break;
                    }
                }
            }
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, [isOpen, isAnnulled, handleAttachReceiptFile]);

    const handleParseReceipt = async () => {
        if (!receiptImage?.url || receiptParsing) return;
        await parseReceiptPayload(receiptImage, formData.currency);
    };

    const handleCurrencySwitch = (nextCurrency) => {
        if (isAnnulled || formData.currency === nextCurrency) return;
        if (isManagedExpense) {
            setFormData(prev => ({ ...prev, currency: nextCurrency, accountId: '' }));
            return;
        }
        const preferred = findPrimaryAutosportAccount(allAvailableAccounts, nextCurrency);
        setFormData(prev => ({
            ...prev,
            currency: nextCurrency,
            accountId: String(preferred?._id || '')
        }));
    };

    if (!isOpen) return null;

    const validate = () => {
        const newErrors = {};
        if (formData.amount === '' || Number(formData.amount) < 0 || !Number.isFinite(Number(formData.amount))) {
            newErrors.amount = 'Monto inválido';
        }
        if (!formData.concept.trim()) newErrors.concept = 'Requerido';
        if (!formData.category.trim()) newErrors.category = 'Requerido';
        if (String(formData.type).toLowerCase() === 'egreso') {
            const options = isManagedExpense ? managedAccountOptions : currencyAccounts;
            if (!options.some(account => String(account.id || account._id) === String(formData.accountId))) {
                newErrors.accountId = 'Seleccioná una cuenta de Autosport o Efectivo en la moneda del gasto.';
            }
        }
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (isAnnulled) return;
        if (validate()) {
            const dataToSave = {
                ...formData,
                amount: Number(formData.amount),
                ...(isManagedExpense
                    ? { accountId: formData.accountId, accountUnassigned: false }
                    : (formData.accountId ? { accountId: formData.accountId } : {}))
            };
            if (!isManagedExpense) {
                delete dataToSave.accountUnassigned;
                if (!dataToSave.accountId) delete dataToSave.accountId;
            }
            if (receiptDirty) {
                dataToSave.receiptImage = receiptImage ? { ...receiptImage } : null;
            }
            if (!dataToSave.bankDescription) delete dataToSave.bankDescription;
            // Limpiar vacíos
            if (!dataToSave.saleId) delete dataToSave.saleId;
            if (!dataToSave.reservationId) delete dataToSave.reservationId;
            if (!dataToSave.clientId) delete dataToSave.clientId;
            if (!dataToSave.vehicleId) delete dataToSave.vehicleId;
            if (!dataToSave.installmentId) delete dataToSave.installmentId;
            if (!dataToSave.payeeCompany) delete dataToSave.payeeCompany;
            if (!dataToSave.targetUser) delete dataToSave.targetUser;
            if (!dataToSave.beneficiary) delete dataToSave.beneficiary;
            if (!dataToSave.dueDate) delete dataToSave.dueDate;

            onSave(dataToSave);
        }
    };

    const handleAnnul = () => {
        setConfirmAnnulModal(true);
    };

    const confirmAnnul = () => {
        onAnnul(transaction._id);
        setConfirmAnnulModal(false);
    };

    const isIncome = formData.type === 'ingreso';
    const selectedAccountObj = currencyAccounts.find(a => String(a._id) === String(formData.accountId))
        || allAvailableAccounts.find(a => String(a._id) === String(formData.accountId));

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4">
            <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-crm-border bg-crm-surface shadow-2xl shadow-black/60">
                {/* Header */}
                <div className="flex shrink-0 items-center justify-between border-b border-crm-border bg-gradient-to-r from-crm-surface-raised via-crm-surface to-crm-surface px-5 py-4 sm:px-6">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                            isIncome
                                ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-400'
                                : 'border-red-500/35 bg-red-500/15 text-crm-red'
                        }`}>
                            {isIncome ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                        </div>
                        <div className="min-w-0">
                            <h2 className="m-0 flex flex-wrap items-center gap-2 text-lg font-black tracking-tight text-white">
                                {isEdit ? 'Detalle y Vínculos del Movimiento' : 'Nuevo Movimiento'}
                                {formData.installmentId && (
                                    <span className="rounded-md border border-purple-500/30 bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                                        Vinculado a Cuota
                                    </span>
                                )}
                            </h2>
                            <p className="m-0 mt-0.5 text-xs text-crm-fg-muted">
                                {isEdit ? `ID: ${transaction._id}` : 'Adjuntá captura del comprobante, elegí la cuenta y vinculá la operación.'}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="rounded-xl border border-transparent p-2 text-crm-fg-muted transition hover:border-crm-border hover:bg-crm-bg hover:text-white"
                        aria-label="Cerrar modal"
                    >
                        <X size={19} />
                    </button>
                </div>

                {isAnnulled && (
                    <div className="flex items-center gap-3 border-b border-red-500/25 bg-red-500/10 px-6 py-3.5">
                        <AlertTriangle className="shrink-0 text-crm-red" size={18} />
                        <div>
                            <span className="block text-xs font-black text-crm-red">Movimiento Anulado</span>
                            <p className="m-0 text-xs text-red-300">Este movimiento fue anulado y ya no se contabiliza en el balance.</p>
                        </div>
                    </div>
                )}

                {/* Form */}
                <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
                    {/* Block 1: Tipo, Moneda y Cuenta */}
                    <div className="rounded-2xl border border-crm-border bg-crm-bg p-4 space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className={fieldLabelClass}>Tipo de Movimiento</label>
                                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-crm-border bg-crm-surface p-1">
                                    <button
                                        type="button"
                                        onClick={() => setFormData({ ...formData, type: 'ingreso' })}
                                        disabled={initialData?.isCommission || isAnnulled}
                                        className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition ${
                                            isIncome
                                                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                                                : 'text-crm-fg-muted hover:text-white'
                                        } ${(initialData?.isCommission || isAnnulled) ? 'cursor-not-allowed opacity-35' : ''}`}
                                    >
                                        <ArrowDownLeft size={14} /> Ingreso
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFormData({ ...formData, type: 'egreso' })}
                                        disabled={isAnnulled}
                                        className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition ${
                                            !isIncome
                                                ? 'bg-red-500/20 text-red-300 ring-1 ring-red-500/45'
                                                : 'text-crm-fg-muted hover:text-white'
                                        } ${isAnnulled ? 'cursor-not-allowed opacity-35' : ''}`}
                                    >
                                        <ArrowUpRight size={14} /> Egreso
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className={fieldLabelClass}>Moneda</label>
                                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-crm-border bg-crm-surface p-1">
                                    <button
                                        type="button"
                                        onClick={() => handleCurrencySwitch('ARS')}
                                        disabled={isAnnulled}
                                        className={`rounded-lg py-2 text-xs font-black transition ${
                                            formData.currency === 'ARS'
                                                ? 'bg-blue-500/20 text-blue-300 ring-1 ring-blue-500/40'
                                                : 'text-crm-fg-muted hover:text-white'
                                        } ${isAnnulled ? 'cursor-not-allowed opacity-35' : ''}`}
                                    >
                                        ARS (Pesos)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleCurrencySwitch('USD')}
                                        disabled={isAnnulled}
                                        className={`rounded-lg py-2 text-xs font-black transition ${
                                            formData.currency === 'USD'
                                                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                                                : 'text-crm-fg-muted hover:text-white'
                                        } ${isAnnulled ? 'cursor-not-allowed opacity-35' : ''}`}
                                    >
                                        USD (Dólares)
                                    </button>
                                </div>
                            </div>
                        </div>

                        {!isManagedExpense && (
                            <div className="border-t border-crm-border pt-3.5">
                                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                                    <label htmlFor="transaction-account-select" className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-crm-fg-muted">
                                        <Wallet size={13} className="text-crm-red" />
                                        Cuenta / Caja que impacta
                                    </label>
                                    {selectedAccountObj && isAutosportAccount(selectedAccountObj) && (
                                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                            Cuenta principal de cobros
                                        </span>
                                    )}
                                </div>
                                <select
                                    id="transaction-account-select"
                                    className={fieldSelectClass}
                                    value={formData.accountId || ''}
                                    onChange={(e) => setFormData({ ...formData, accountId: e.target.value })}
                                    disabled={isAnnulled}
                                    required={!isIncome}
                                >
                                    <option value="">{isIncome ? 'Seleccioná una cuenta' : 'Seleccioná Autosport o Efectivo'}</option>
                                    {currencyAccounts.map(acc => {
                                        const balanceStr = Number(acc.balance || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
                                        const tag = isAutosportAccount(acc) ? ' · Cuenta principal' : '';
                                        return (
                                            <option key={acc._id} value={String(acc._id)}>
                                                {acc.name} ({acc.currency} · Saldo {acc.currency === 'USD' ? 'USD' : '$'} {balanceStr}){tag}
                                            </option>
                                        );
                                    })}
                                </select>
                                {errors.accountId && <p role="alert" className="mt-1 text-xs text-crm-red">{errors.accountId}</p>}
                                <p className="mb-0 mt-1.5 text-[11px] text-crm-fg-subtle">
                                    {isIncome
                                        ? 'Este ingreso suma automáticamente al saldo de la cuenta seleccionada al guardar.'
                                        : 'Este egreso descuenta automáticamente del saldo de la cuenta seleccionada al guardar.'}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Block 2: Captura del comprobante */}
                    <div
                        onDragOver={(e) => { e.preventDefault(); setReceiptDrag(true); }}
                        onDragLeave={() => setReceiptDrag(false)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setReceiptDrag(false);
                            const file = e.dataTransfer?.files?.[0];
                            if (file) handleAttachReceiptFile(file);
                        }}
                        className={`rounded-2xl border border-dashed p-4 transition-colors ${
                            receiptDrag
                                ? 'border-crm-red bg-red-500/10'
                                : 'border-crm-border bg-gradient-to-br from-crm-surface-raised to-crm-bg'
                        }`}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-crm-red">
                                    <ImageUp size={17} />
                                </div>
                                <div>
                                    <span className="block text-xs font-black uppercase tracking-wider text-white">
                                        Captura del comprobante ({isIncome ? 'Ingreso' : 'Egreso'})
                                    </span>
                                    <p className="m-0 text-[11px] text-crm-fg-muted">
                                        Subí PNG/JPG/WEBP, arrastrala aquí o pegala con <kbd className="rounded border border-crm-border bg-crm-bg px-1 py-0.5 font-mono text-[10px]">Ctrl+V</kbd>.
                                    </p>
                                </div>
                            </div>
                            {!isAnnulled && (
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        ref={receiptInputRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        className="hidden"
                                        aria-label="Subir captura del comprobante"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) handleAttachReceiptFile(file);
                                            e.target.value = '';
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => receiptInputRef.current?.click()}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-crm-border bg-crm-surface px-3 py-2 text-xs font-bold text-white transition hover:border-crm-red"
                                    >
                                        <ImageUp size={13} />
                                        {receiptImage ? 'Cambiar captura' : 'Subir captura'}
                                    </button>
                                    {receiptImage?.url && (
                                        <button
                                            type="button"
                                            onClick={handleParseReceipt}
                                            disabled={receiptParsing}
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-500/15 px-3 py-2 text-xs font-bold text-blue-300 transition hover:bg-blue-500/25 disabled:opacity-60"
                                        >
                                            {receiptParsing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                                            {receiptParsing ? 'Leyendo...' : 'Leer datos de la captura'}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {receiptImage?.url && (
                            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-crm-border bg-crm-bg p-3">
                                <img
                                    src={receiptImage.url}
                                    alt={receiptImage.fileName || 'Comprobante adjunto'}
                                    className="h-16 w-16 cursor-pointer rounded-lg border border-crm-border object-cover transition hover:opacity-90"
                                    onClick={() => setZoomReceipt(true)}
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="m-0 truncate text-xs font-bold text-white">
                                        {receiptImage.fileName || 'Comprobante adjunto'}
                                    </p>
                                    <div className="mt-2 flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setZoomReceipt(true)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-crm-border bg-crm-surface px-2.5 py-1 text-[11px] font-semibold text-crm-fg hover:border-crm-red"
                                        >
                                            <Eye size={12} /> Ampliar
                                        </button>
                                        {!isAnnulled && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setReceiptImage(null);
                                                    setReceiptDirty(true);
                                                    setReceiptNotice(null);
                                                }}
                                                className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-2.5 py-1 text-[11px] font-semibold text-red-400 hover:bg-red-500/10"
                                            >
                                                <Trash2 size={12} /> Quitar
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {receiptNotice && (
                            <p className={`mb-0 mt-2.5 text-xs font-medium ${
                                receiptNotice.tone === 'error' ? 'text-red-400'
                                    : receiptNotice.tone === 'warning' ? 'text-amber-300'
                                        : receiptNotice.tone === 'success' ? 'text-emerald-400'
                                            : 'text-crm-fg-muted'
                            }`}>
                                {receiptNotice.message}
                            </p>
                        )}
                    </div>

                    {/* Block 3: Datos principales */}
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {(initialData?.isCommission || (isEdit && transaction.category === 'Comisiones')) && (
                            <div className="col-span-1 md:col-span-2">
                                <label className={fieldLabelClass}>Vendedor / Usuario</label>
                                <select
                                    className={fieldSelectClass}
                                    value={formData.targetUser}
                                    onChange={(e) => setFormData({ ...formData, targetUser: e.target.value })}
                                    disabled={isAnnulled}
                                >
                                    <option value="">-- Seleccionar Vendedor --</option>
                                    {userOptions.map(u => (
                                        <option key={u._id || u.email} value={u.name}>
                                            {u.name} ({u.role})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div>
                            <label className={fieldLabelClass}>Monto {formData.currency}</label>
                            <div className="relative">
                                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-black text-crm-fg-subtle">
                                    {formData.currency === 'USD' ? 'U$' : '$'}
                                </span>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    className={`${fieldInputClass} pl-10 text-base font-black tabular-nums ${errors.amount ? 'border-crm-red' : ''}`}
                                    value={formData.amount}
                                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                                    disabled={isAnnulled || (isEdit && transaction.status === 'anulado')}
                                />
                            </div>
                            {errors.amount && <span className="mt-1 block text-xs text-crm-red">{errors.amount}</span>}
                        </div>

                        <div>
                            <label className={fieldLabelClass}>Fecha</label>
                            <input
                                type="date"
                                className={fieldInputClass}
                                value={formData.date}
                                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                disabled={isAnnulled}
                            />
                        </div>

                        <div className="col-span-1 md:col-span-2">
                            <label className={fieldLabelClass}>Concepto</label>
                            <input
                                type="text"
                                placeholder="Ej: Transferencia recibida o pago a taller"
                                className={`${fieldInputClass} ${errors.concept ? 'border-crm-red' : ''}`}
                                value={formData.concept}
                                onChange={(e) => setFormData({ ...formData, concept: e.target.value })}
                                disabled={isAnnulled}
                            />
                            {errors.concept && <span className="mt-1 block text-xs text-crm-red">{errors.concept}</span>}
                        </div>

                        <div className="col-span-1 md:col-span-2">
                            <label htmlFor="transaction-user-detail" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-crm-fg-muted">
                                <Tag size={12} className="text-crm-red" /> ¿De qué fue?
                            </label>
                            <input
                                id="transaction-user-detail"
                                type="text"
                                placeholder="Ej: Chapista – reparación de paragolpes"
                                className={fieldInputClass}
                                value={formData.userDetail || ''}
                                onChange={(e) => setFormData({ ...formData, userDetail: e.target.value })}
                                disabled={isAnnulled}
                            />
                        </div>

                        {(formData.bankDescription || (isEdit && transaction?.bankDescription)) && (
                            <div className="col-span-1 md:col-span-2 rounded-xl border border-crm-border bg-crm-bg px-4 py-3">
                                <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-crm-fg-subtle">Descripción original del banco</span>
                                <p className="m-0 break-words font-mono text-xs text-crm-fg-muted">{formData.bankDescription || transaction?.bankDescription}</p>
                            </div>
                        )}

                        {isIncome && (
                            <div className="col-span-1 md:col-span-2">
                                <label className={fieldLabelClass}>Remitente / Destinatario</label>
                                <input
                                    type="text"
                                    placeholder="Ej: Nombre del remitente o titular..."
                                    className={fieldInputClass}
                                    value={formData.beneficiary || ''}
                                    onChange={(e) => setFormData({ ...formData, beneficiary: e.target.value })}
                                    disabled={isAnnulled}
                                />
                            </div>
                        )}

                        {!isIncome && (
                            <>
                                <div>
                                    <label className={fieldLabelClass}>Beneficiario / Destinatario</label>
                                    <input
                                        type="text"
                                        placeholder="Ej: Empleado, Propietario, Proveedor..."
                                        className={fieldInputClass}
                                        value={formData.beneficiary || ''}
                                        onChange={(e) => setFormData({ ...formData, beneficiary: e.target.value })}
                                        disabled={isAnnulled}
                                    />
                                </div>
                                <div>
                                    <label className={fieldLabelClass}>Fecha de Vencimiento</label>
                                    <input
                                        type="date"
                                        className={fieldInputClass}
                                        value={formData.dueDate || ''}
                                        onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                                        disabled={isAnnulled}
                                    />
                                </div>
                                <div className="col-span-1 flex flex-col justify-between gap-3 rounded-xl border border-purple-500/30 bg-purple-950/20 p-4 sm:flex-row sm:items-center md:col-span-2">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-500/30 bg-purple-500/20 text-purple-300">
                                            <Layers size={17} />
                                        </div>
                                        <div>
                                            <span className="block text-xs font-bold text-white">Asignar cuota para cubrir este pago</span>
                                            <p className="m-0 text-[11px] text-crm-fg-muted">
                                                Reservá cobros previstos de cuotas o cargá una cuota manual sin salir de esta pantalla.
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            if (isEdit && transaction) {
                                                setSavedExpenseForAssign(transaction);
                                                setIsAssignModalOpen(true);
                                            } else {
                                                if (!validate()) return;
                                                const dataToSave = {
                                                    ...formData,
                                                    amount: Number(formData.amount),
                                                    status: 'pendiente'
                                                };
                                                if (!dataToSave.beneficiary) delete dataToSave.beneficiary;
                                                if (!dataToSave.dueDate) delete dataToSave.dueDate;
                                                if (!dataToSave.accountId) delete dataToSave.accountId;
                                                if (receiptDirty && receiptImage) dataToSave.receiptImage = receiptImage;
                                                const res = await onSave(dataToSave);
                                                if (res && res._id) {
                                                    setSavedExpenseForAssign(res);
                                                    setIsAssignModalOpen(true);
                                                }
                                            }
                                        }}
                                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-purple-600/20 transition hover:bg-purple-500"
                                    >
                                        <Layers size={13} />
                                        {isEdit ? 'Gestionar Asignaciones' : 'Guardar y Asignar Cuotas'}
                                    </button>
                                </div>
                            </>
                        )}

                        <div>
                            <label className={fieldLabelClass}>Categoría</label>
                            <select
                                className={`${fieldSelectClass} ${errors.category && !formData.category ? 'border-crm-red' : ''}`}
                                value={(formData.category !== '' && !['Sueldos', 'Taller', 'Gastos Personales', 'Comisiones', 'Pago Empresas', 'Pago a Proveedor', 'Retiros', 'AFIP/IVA', 'Mantenimiento', 'Gastos Varios', 'Seña', 'Cuotas', 'Tarjeta', 'Otros Ingresos'].includes(formData.category)) ? 'Otro' : formData.category}
                                onChange={(e) => {
                                    if (e.target.value === 'Otro') {
                                        setFormData({ ...formData, category: 'Otra Categoría' });
                                    } else {
                                        setFormData({ ...formData, category: e.target.value });
                                    }
                                }}
                                disabled={isAnnulled}
                            >
                                <option value="">-- Seleccionar Categoría --</option>
                                <option value="Otros Ingresos">Otros Ingresos</option>
                                <option value="Seña">Seña</option>
                                <option value="Cuotas">Cuotas</option>
                                <option value="Taller">Taller / Mecánico</option>
                                <option value="Mantenimiento">Mantenimiento</option>
                                <option value="Pago a Proveedor">Pago a Proveedor</option>
                                <option value="Pago Empresas">Pago Empresas</option>
                                <option value="Sueldos">Sueldos</option>
                                <option value="Comisiones">Comisiones</option>
                                <option value="Gastos Personales">Gastos Personales</option>
                                <option value="Retiros">Retiros</option>
                                <option value="AFIP/IVA">AFIP / IVA</option>
                                <option value="Gastos Varios">Gastos Varios</option>
                                <option value="Tarjeta">Tarjeta</option>
                                <option value="Otro">Otra (Especificar)...</option>
                            </select>

                            {(formData.category !== '' && !['Sueldos', 'Taller', 'Gastos Personales', 'Comisiones', 'Pago Empresas', 'Pago a Proveedor', 'Retiros', 'AFIP/IVA', 'Mantenimiento', 'Gastos Varios', 'Seña', 'Cuotas', 'Tarjeta', 'Otros Ingresos'].includes(formData.category)) && (
                                <input
                                    type="text"
                                    placeholder="Especifique la categoría..."
                                    className={`${fieldInputClass} mt-2 ${errors.category ? 'border-crm-red' : ''}`}
                                    value={formData.category === 'Otra Categoría' ? '' : formData.category}
                                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                                    disabled={isAnnulled}
                                    autoFocus
                                />
                            )}
                            {errors.category && <span className="mt-1 block text-xs text-crm-red">{errors.category}</span>}
                        </div>

                        {(formData.category === 'Pago Empresas' || formData.category === 'Pago a Proveedor' || formData.payeeCompany) && (
                            <div>
                                <label className={fieldLabelClass}>Empresa Receptora</label>
                                <select
                                    className={fieldSelectClass}
                                    value={formData.payeeCompany || ''}
                                    onChange={(e) => setFormData({ ...formData, payeeCompany: e.target.value })}
                                    disabled={isAnnulled}
                                >
                                    <option value="">Seleccionar empresa...</option>
                                    <option value="LHIVER">LHIVER</option>
                                    <option value="AUTOTERRA">AUTOTERRA</option>
                                    <option value="AKAR">AKAR</option>
                                    <option value="ALWAYS SAS">ALWAYS SAS</option>
                                </select>
                            </div>
                        )}

                        <div>
                            <label className={fieldLabelClass}>Método de Pago</label>
                            <select
                                className={fieldSelectClass}
                                value={formData.paymentMethod}
                                onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                                disabled={isAnnulled}
                            >
                                <option value="transferencia">Transferencia</option>
                                <option value="efectivo">Efectivo</option>
                                <option value="transferencia BANCO GALICIA">Transferencia BANCO GALICIA</option>
                                <option value="transferencia BANCO SANTANDER">Transferencia BANCO SANTANDER</option>
                                <option value="transferencia BANCO NACION">Transferencia BANCO NACION</option>
                                <option value="tarjeta">Tarjeta</option>
                                <option value="cheque">Cheque</option>
                                <option value="otro">Otro</option>
                            </select>
                        </div>

                        <div>
                            <label className={fieldLabelClass}>Estado del Movimiento</label>
                            <select
                                className={fieldSelectClass}
                                value={formData.status === 'pagada' ? 'activo' : formData.status}
                                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                                disabled={isAnnulled}
                            >
                                <option value="activo">Pagada / Completada</option>
                                <option value="pendiente">Pendiente</option>
                            </select>
                        </div>

                        {isManagedExpense && (
                            <div className="col-span-1 md:col-span-2">
                                <label htmlFor="transaction-origin-account" className={fieldLabelClass}>Cuenta de origen</label>
                                <select
                                    id="transaction-origin-account"
                                    className={fieldSelectClass}
                                    value={formData.accountId || ''}
                                    onChange={(event) => setFormData({ ...formData, accountId: event.target.value })}
                                    disabled={isAnnulled || accountsLoading}
                                    required
                                >
                                    <option value="">Seleccioná Autosport o Efectivo</option>
                                    {isAnnulled && formData.accountId && <option value={formData.accountId}>{transaction.accountId?.name || 'Cuenta del movimiento'} · {transaction.currency}</option>}
                                    {managedAccountOptions.map(account => <option key={account.id || account._id} value={account.id || account._id}>{account.name} · {account.currency}</option>)}
                                </select>
                                {!isAnnulled && <p className="mt-2 text-xs text-crm-fg-muted">El pago debe salir de Autosport o Efectivo. Al asignar una cuenta a un gasto pagado, el saldo se actualiza una sola vez.</p>}
                                {errors.accountId && <p role="alert" className="mt-1 text-xs text-crm-red">{errors.accountId}</p>}
                                {accountsLoading && <p className="mt-2 text-xs text-crm-fg-muted">Cargando cuentas…</p>}
                                {accountsError && <p role="alert" className="mt-2 text-xs text-amber-400">{accountsError}</p>}
                            </div>
                        )}

                        <div className="col-span-1 md:col-span-2">
                            <label className={fieldLabelClass}>Notas (Opcional)</label>
                            <textarea
                                rows={2}
                                className={`${fieldInputClass} resize-none`}
                                value={formData.notes}
                                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                disabled={isAnnulled}
                            />
                        </div>
                    </div>

                    {/* Block 4: Vinculación */}
                    <div className="rounded-2xl border border-crm-border bg-crm-bg p-4">
                        <h3 className="m-0 mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-crm-fg">
                            <Link2 size={14} className="text-crm-red" />
                            Vinculación (Venta, Reserva, Cliente o Vehículo)
                        </h3>
                        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-[11px] font-bold text-crm-fg-subtle">Venta Asociada</label>
                                <select
                                    className={fieldSelectClass}
                                    value={formData.saleId}
                                    onChange={(e) => setFormData({ ...formData, saleId: e.target.value })}
                                    disabled={isAnnulled}
                                >
                                    <option value="">-- Sin vincular --</option>
                                    {salesOptions.map(sale => (
                                        <option key={sale._id} value={sale._id}>
                                            {sale.vehicleId?.brand} {sale.vehicleId?.name} - {sale.clientId?.fullName || 'Consumidor Final'} ({new Date(sale.saleDate).toLocaleDateString()})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-[11px] font-bold text-crm-fg-subtle">Reserva Asociada</label>
                                <select
                                    className={fieldSelectClass}
                                    value={formData.reservationId}
                                    onChange={(e) => setFormData({ ...formData, reservationId: e.target.value })}
                                    disabled={isAnnulled}
                                >
                                    <option value="">-- Sin vincular --</option>
                                    {resOptions.map(res => (
                                        <option key={res._id} value={res._id}>
                                            {res.vehicleId?.brand} {res.vehicleId?.name} - Seña: {res.depositCurrency} {res.depositAmount}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-[11px] font-bold text-crm-fg-subtle">Cliente Asociado</label>
                                <select
                                    className={fieldSelectClass}
                                    value={formData.clientId}
                                    onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                                    disabled={isAnnulled}
                                >
                                    <option value="">-- Sin vincular --</option>
                                    {clientOptions.map(c => (
                                        <option key={c._id} value={c._id}>
                                            {c.fullName || `${c.firstName} ${c.lastName}`} - {c.phone}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-[11px] font-bold text-crm-fg-subtle">Vehículo Asociado</label>
                                <select
                                    className={fieldSelectClass}
                                    value={formData.vehicleId}
                                    onChange={(e) => setFormData({ ...formData, vehicleId: e.target.value })}
                                    disabled={isAnnulled}
                                >
                                    <option value="">-- Sin vincular --</option>
                                    {carOptions.map(c => (
                                        <option key={c._id} value={c._id}>
                                            {c.brand} {c.name} {c.plateOrVin ? `(${c.plateOrVin})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex shrink-0 items-center justify-between border-t border-crm-border bg-crm-surface-raised px-5 py-4 backdrop-blur sm:px-6">
                    {isEdit && !isAnnulled ? (
                        <button
                            type="button"
                            onClick={handleAnnul}
                            className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-bold text-crm-red transition hover:bg-crm-red hover:text-white"
                        >
                            <Trash2 size={15} />
                            Anular Movimiento
                        </button>
                    ) : (
                        <div />
                    )}

                    {!isAnnulled && (
                        <div className="flex gap-2.5">
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-xl border border-crm-border bg-crm-bg px-4 py-2.5 text-xs font-bold text-crm-fg transition hover:border-crm-fg-muted hover:text-white"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleSubmit}
                                className="inline-flex items-center gap-2 rounded-xl bg-crm-red-gradient px-5 py-2.5 text-xs font-black text-white shadow-crm-shadow-red transition hover:opacity-95"
                            >
                                <Save size={15} />
                                {isEdit ? 'Guardar Cambios' : 'Registrar Movimiento'}
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Lightbox de comprobante */}
            {zoomReceipt && receiptImage?.url && (
                <div
                    className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
                    onClick={() => setZoomReceipt(false)}
                >
                    <div className="relative flex max-h-[90vh] max-w-4xl flex-col items-center gap-3 rounded-2xl border border-crm-border bg-crm-surface p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex w-full items-center justify-between gap-4 text-xs text-crm-fg-muted">
                            <span className="truncate font-bold text-white">{receiptImage.fileName || 'Comprobante'}</span>
                            <button
                                type="button"
                                onClick={() => setZoomReceipt(false)}
                                className="rounded-xl border border-crm-border bg-crm-bg px-3 py-1.5 font-bold text-white hover:border-crm-red"
                            >
                                Cerrar
                            </button>
                        </div>
                        <img
                            src={receiptImage.url}
                            alt={receiptImage.fileName || 'Comprobante'}
                            className="max-h-[78vh] max-w-full rounded-xl border border-crm-border bg-black object-contain"
                        />
                    </div>
                </div>
            )}

            <ConfirmModal
                isOpen={confirmAnnulModal}
                onClose={() => setConfirmAnnulModal(false)}
                onConfirm={confirmAnnul}
                title="Anular Movimiento"
                message="¿Estás seguro de anular este movimiento? Esta acción registrará el cambio en la auditoría."
                confirmText="Anular"
                isDestructive={true}
            />

            <ExpenseQuotaAssignmentModal
                isOpen={isAssignModalOpen}
                onClose={() => setIsAssignModalOpen(false)}
                expense={savedExpenseForAssign || transaction}
                onUpdated={() => {
                    // Refresh data if needed
                }}
            />
        </div>
    );
}
