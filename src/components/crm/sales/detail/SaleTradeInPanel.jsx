import React, { useId, useState } from 'react';
import { CarFront, Plus, Edit2, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '../../../../context/AuthContext';
import { hasPermission, PERMISSIONS } from '../../../../utils/adminPermissions';
import ConfirmModal from '../../ui/ConfirmModal';
import BuyerDocumentsPanel from '../../../buyer-portal/BuyerDocumentsPanel';
import { withCrmReturn } from '../../../../utils/crmReturnNavigation';
import { convertSaleAmount, parseDecimal, roundMoney } from '../../../../utils/saleCommercial';

const formatMoney = (amount, currency) => new Intl.NumberFormat('es-AR', {
    style: 'currency', currency, maximumFractionDigits: 2
}).format(amount);

export default function SaleTradeInPanel({ sale, onUpdate, returnTo, disabled = false, onEditingChange }) {
    const { user, token } = useAuth();
    const formId = useId();
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState(null);
    const [dollarRate, setDollarRate] = useState('');
    const [stockError, setStockError] = useState(null);
    const [enteringStockIndex, setEnteringStockIndex] = useState(null);
    const [formData, setFormData] = useState({
        brand: '', model: '', version: '', year: new Date().getFullYear(),
        plate: '', mileage: 0, estimatedValue: 0, currency: 'ARS',
        ownerName: '', ownerDocument: '', conditionNotes: '', mechanicalNotes: '',
        documentationStatus: 'pendiente', transferStatus: 'pendiente',
        hasDebt: false, debtAmount: 0, hasLien: false
    });
    const [editingIndex, setEditingIndex] = useState(-1);
    const [confirmStockModal, setConfirmStockModal] = useState({ isOpen: false, index: null });

    const hasWritePermission = ['owner', 'admin'].includes(user?.role) || hasPermission(user, PERMISSIONS.VENTAS_WRITE);
    const canReadStock = hasPermission(user, PERMISSIONS.STOCK_READ);
    const canWriteStock = hasPermission(user, PERMISSIONS.STOCK_WRITE);

    if (!sale) return null;

    const saleCurrency = sale.saleCurrency || 'ARS';
    const draftTradeIns = [...(sale.tradeIns || [])];
    if (isEditing) {
        if (editingIndex >= 0) draftTradeIns[editingIndex] = formData;
        else draftTradeIns.push(formData);
    }
    const depositAmount = Number(sale.depositAppliedAmount) || 0;
    const depositCurrency = sale.depositAppliedCurrency || saleCurrency;
    const needsConversion = (depositAmount > 0 && depositCurrency !== saleCurrency)
        || draftTradeIns.some(item => Number(item.estimatedValue) > 0 && item.currency !== saleCurrency);
    const parsedDollarRate = parseDecimal(dollarRate);
    const previewValues = draftTradeIns.map(item => convertSaleAmount(Number(item.estimatedValue) || 0, item.currency || saleCurrency, saleCurrency, parsedDollarRate));
    const previewDeposit = convertSaleAmount(depositAmount, depositCurrency, saleCurrency, parsedDollarRate);
    const previewTotal = previewValues.every(value => value !== null)
        ? roundMoney(previewValues.reduce((sum, value) => sum + value, 0)) : null;
    const previewBalance = previewTotal !== null && previewDeposit !== null
        ? roundMoney((Number(sale.salePrice) || 0) - previewDeposit - previewTotal) : null;
    const previewVehicle = convertSaleAmount(Number(formData.estimatedValue) || 0, formData.currency, saleCurrency, parsedDollarRate);

    const handleAddClick = () => {
        if (disabled || isSaving) return;
        setFormData({
            brand: '', model: '', version: '', year: new Date().getFullYear(),
            plate: '', mileage: 0, estimatedValue: '', currency: sale.saleCurrency || 'ARS',
            ownerName: '', ownerDocument: '', conditionNotes: '', mechanicalNotes: '',
            documentationStatus: 'pendiente', transferStatus: 'pendiente',
            hasDebt: false, debtAmount: 0, hasLien: false
        });
        setEditingIndex(-1);
        setDollarRate(sale.exchangeRate ? String(sale.exchangeRate) : '');
        setIsEditing(true);
        onEditingChange?.(true);
        setError(null);
    };

    const handleEditClick = (index) => {
        if (disabled || isSaving) return;
        const tradeIn = sale.tradeIns[index];
        setFormData({
            ...tradeIn,
            year: tradeIn.year || new Date().getFullYear(),
            estimatedValue: tradeIn.estimatedValue || 0,
            mileage: tradeIn.mileage || 0,
            debtAmount: tradeIn.debtAmount || 0,
        });
        setEditingIndex(index);
        setDollarRate(sale.exchangeRate ? String(sale.exchangeRate) : '');
        setIsEditing(true);
        onEditingChange?.(true);
        setError(null);
    };

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : (type === 'number' ? Number(value) : value)
        }));
        setError(null);
    };

    const handleSave = async () => {
        if (isSaving || disabled || !hasWritePermission) return;
        if (!formData.brand?.trim() || !formData.model?.trim() || !Number.isInteger(Number(formData.year)) || Number(formData.year) <= 0 || !Number.isFinite(Number(formData.estimatedValue)) || Number(formData.estimatedValue) <= 0) {
            setError('Completá marca, modelo, año y un valor tomado mayor que cero.');
            return;
        }
        if ((needsConversion || dollarRate !== '') && (!Number.isFinite(parsedDollarRate) || parsedDollarRate <= 0)) {
            setError('Ingresá el dólar de toma: cuántos pesos se toman por cada USD.');
            return;
        }

        setIsSaving(true);
        setError(null);

        try {
            const newTradeIns = [...(sale.tradeIns || [])];
            
            const yearNum = formData.year ? Number(formData.year) : undefined;
            const estValueNum = Number(formData.estimatedValue) || 0;
            const mileageNum = formData.mileage ? Number(formData.mileage) : undefined;
            const debtNum = formData.debtAmount ? Number(formData.debtAmount) : 0;
            
            const normalizedData = {
                ...formData,
                brand: formData.brand.trim(),
                model: formData.model.trim(),
                year: isNaN(yearNum) ? undefined : yearNum,
                estimatedValue: isNaN(estValueNum) ? 0 : estValueNum,
                mileage: isNaN(mileageNum) ? undefined : mileageNum,
                debtAmount: isNaN(debtNum) ? 0 : debtNum
            };

            if (editingIndex >= 0) {
                newTradeIns[editingIndex] = { ...newTradeIns[editingIndex], ...normalizedData };
            } else {
                newTradeIns.push({ ...normalizedData, receivedAt: new Date(), receivedBy: user?.username });
            }

            const res = await fetch(`/api/admin/sales/${sale._id}/trade-ins`, {
                method: 'PATCH',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ tradeIns: newTradeIns, ...(dollarRate !== '' && { exchangeRate: parsedDollarRate }) })
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                let errorMsg = data.error || 'Error al guardar el vehículo en parte de pago';
                if (errorMsg.includes('validation failed') || errorMsg.includes('Cast to Number failed')) {
                    errorMsg = 'No se pudo guardar el vehículo recibido. Revisá año y valor tomado.';
                }
                throw new Error(errorMsg);
            }

            const updatedSale = await res.json();
            if (onUpdate) await onUpdate(updatedSale);
            setIsEditing(false);
            onEditingChange?.(false);
        } catch (err) {
            setError(err.message);
        } finally {
            setIsSaving(false);
        }
    };

    const handleEnterStock = (index) => {
        if (!canWriteStock) return;
        setStockError(null);
        
        const tradeIn = sale.tradeIns[index];
        if (!tradeIn.brand || !tradeIn.model || !tradeIn.year || !tradeIn.estimatedValue || !tradeIn.currency) {
            setStockError('Completá marca, modelo, año, valor tomado y moneda antes de ingresar al stock.');
            return;
        }

        setConfirmStockModal({ isOpen: true, index });
    };

    const confirmEnterStock = async () => {
        if (!canWriteStock) return;
        const index = confirmStockModal.index;
        if (index === null) return;

        setEnteringStockIndex(index);
        try {
            const res = await fetch(`/api/admin/sales/${sale._id}/trade-ins/${index}/create-stock-car`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
                if (data.details) {
                    console.error("create-stock-car details:", data.details);
                }
                throw new Error(data.error || 'No se pudo ingresar el vehículo al stock. Revisá los datos del vehículo recibido.');
            }

            if (onUpdate) onUpdate();
        } catch (err) {
            setStockError(err.message);
        } finally {
            setEnteringStockIndex(null);
            setConfirmStockModal({ isOpen: false, index: null });
        }
    };

    return (
        <div role="region" aria-label="Vehículos en permuta" className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-purple-500/20 bg-crm-surface shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-crm-border bg-crm-surface-raised px-4 py-3">
                <div className="flex items-center gap-2">
                    <CarFront size={16} className="text-purple-500" />
                    <h4 className="m-0 text-sm font-bold text-white uppercase tracking-wider">Vehículos en permuta ({sale.tradeIns?.length || 0})</h4>
                </div>
                {hasWritePermission && sale.status !== 'cancelada' && !isEditing && (
                    <button 
                        type="button"
                        onClick={handleAddClick}
                        disabled={disabled}
                        className="flex min-h-10 items-center gap-1 rounded border border-crm-border-strong bg-crm-surface-raised px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-neutral-700 disabled:opacity-50"
                    >
                        <Plus size={14} />
                        {sale.tradeIns?.length ? 'Agregar otro vehículo' : 'Agregar vehículo'}
                    </button>
                )}
            </div>
            
            <div className="p-4">
                <p className="m-0 mb-3 text-xs leading-5 text-crm-fg-muted">Podés recibir varios vehículos en parte de pago. El valor de cada uno se suma al total de permutas.</p>
                {disabled && hasWritePermission && <p className="mb-3 text-xs text-crm-fg-muted">Guardá o cancelá los cambios comerciales para agregar o editar vehículos.</p>}
                {isEditing && (
                    <div className="mb-4 space-y-4">
                        <h5 className="m-0 text-sm font-bold text-white">{editingIndex >= 0 ? `Editar permuta ${editingIndex + 1}` : 'Agregar vehículo en permuta'}</h5>
                        {error && (
                            <div className="bg-crm-red/10 border border-red-500/20 text-red-400 p-3 rounded-lg text-xs flex gap-2 items-start">
                                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                                <span>{error}</span>
                            </div>
                        )}
                        
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label htmlFor={`${formId}-brand`} className="block text-[10px] font-bold text-crm-fg-muted uppercase tracking-wider mb-1">Marca *</label>
                                <input type="text" id={`${formId}-brand`} aria-label="Marca" name="brand" value={formData.brand ?? ''} onChange={handleChange} className="w-full bg-crm-bg border border-crm-border rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500" />
                            </div>
                            <div>
                                <label htmlFor={`${formId}-model`} className="block text-[10px] font-bold text-crm-fg-muted uppercase tracking-wider mb-1">Modelo *</label>
                                <input type="text" id={`${formId}-model`} aria-label="Modelo" name="model" value={formData.model ?? ''} onChange={handleChange} className="w-full bg-crm-bg border border-crm-border rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500" />
                            </div>
                            <div>
                                <label htmlFor={`${formId}-version`} className="block text-[10px] font-bold text-crm-fg-muted uppercase tracking-wider mb-1">Versión</label>
                                <input type="text" id={`${formId}-version`} aria-label="Versión" name="version" value={formData.version ?? ''} onChange={handleChange} className="w-full bg-crm-bg border border-crm-border rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500" />
                            </div>
                            <div>
                                <label htmlFor={`${formId}-year`} className="block text-[10px] font-bold text-crm-fg-muted uppercase tracking-wider mb-1">Año *</label>
                                <input type="number" id={`${formId}-year`} aria-label="Año" name="year" min="0" value={formData.year ?? ''} onChange={handleChange} className="w-full bg-crm-bg border border-crm-border rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500" />
                            </div>
                            <div>
                                <label htmlFor={`${formId}-plate`} className="block text-[10px] font-bold text-crm-fg-muted uppercase tracking-wider mb-1">Patente / Dominio</label>
                                <input type="text" id={`${formId}-plate`} aria-label="Patente / Dominio" name="plate" value={formData.plate ?? ''} onChange={handleChange} className="w-full bg-crm-bg border border-crm-border rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500" />
                            </div>
                            <div>
                                <label htmlFor={`${formId}-mileage`} className="block text-[10px] font-bold text-crm-fg-muted uppercase tracking-wider mb-1">Kilómetros</label>
                                <input type="number" id={`${formId}-mileage`} aria-label="Kilómetros" name="mileage" min="0" value={formData.mileage ?? ''} onChange={handleChange} className="w-full bg-crm-bg border border-crm-border rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500" />
                            </div>
                        </div>

                        <div className="bg-purple-500/5 border border-purple-500/20 rounded-xl p-3">
                            <label htmlFor={`${formId}-estimatedValue`} className="block text-[10px] font-bold text-purple-400 uppercase tracking-wider mb-1">Valor Tomado *</label>
                            <div className="flex gap-2">
                                <select id={`${formId}-currency`} aria-label="Moneda" name="currency" value={formData.currency ?? ''} onChange={handleChange} className="w-24 bg-crm-bg border border-purple-500/30 rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500">
                                    <option value="ARS">ARS</option>
                                    <option value="USD">USD</option>
                                </select>
                                <input type="number" id={`${formId}-estimatedValue`} aria-label="Valor tomado" name="estimatedValue" min="0" step="any" value={formData.estimatedValue ?? ''} onChange={handleChange} className="min-w-0 flex-1 bg-crm-bg border border-purple-500/30 rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500 font-bold" />
                            </div>
                        </div>

                        {(needsConversion || dollarRate !== '') && (
                            <div className="space-y-3 rounded-xl border border-purple-500/20 bg-purple-500/5 p-3">
                                <label htmlFor={`${formId}-exchangeRate`} className="block text-sm font-bold text-purple-300">Dólar de toma (ARS por 1 USD)</label>
                                <input
                                    id={`${formId}-exchangeRate`}
                                    aria-label="Dólar de toma (ARS por 1 USD)"
                                    type="number"
                                    min="0"
                                    step="any"
                                    inputMode="decimal"
                                    placeholder="Ej.: 1300"
                                    value={dollarRate}
                                    onChange={event => { setDollarRate(event.target.value); setError(null); }}
                                    className="w-full rounded border border-purple-500/30 bg-crm-bg p-2 text-sm font-bold text-white focus:border-purple-500 focus:outline-none"
                                />
                                <p className="m-0 text-xs leading-5 text-crm-fg-muted">Indicá a cuánto tomás cada dólar en esta operación. Se guarda junto con la permuta y conserva los importes en su moneda original.</p>
                                {Number.isFinite(parsedDollarRate) && parsedDollarRate > 0 && (
                                    <p className="m-0 text-sm text-purple-200">Se toma 1 USD a {formatMoney(parsedDollarRate, 'ARS')}.</p>
                                )}
                            </div>
                        )}

                        <div aria-live="polite" className="space-y-2 rounded-xl border border-crm-border bg-crm-bg p-3 text-sm">
                            {formData.currency !== saleCurrency && previewVehicle !== null && <div className="flex flex-wrap justify-between gap-2"><span>Equivalente de este vehículo en {saleCurrency}</span><strong>{formatMoney(previewVehicle, saleCurrency)}</strong></div>}
                            {depositAmount > 0 && <div className="flex flex-wrap justify-between gap-2"><span>Seña / entrega registrada ({formatMoney(depositAmount, depositCurrency)})</span><strong>{previewDeposit !== null ? formatMoney(previewDeposit, saleCurrency) : 'Falta dólar de toma'}</strong></div>}
                            <div className="flex flex-wrap justify-between gap-2"><span>Total en permutas al guardar</span><strong>{previewTotal !== null ? formatMoney(previewTotal, saleCurrency) : 'Falta dólar de toma'}</strong></div>
                            <div className="flex flex-wrap justify-between gap-2 border-t border-crm-border pt-2"><span>Saldo luego de entrega y permutas</span><strong>{previewBalance !== null ? formatMoney(previewBalance, saleCurrency) : 'Falta dólar de toma'}</strong></div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label htmlFor={`${formId}-documentationStatus`} className="block text-[10px] font-bold text-crm-fg-muted uppercase tracking-wider mb-1">Doc. Status</label>
                                <select id={`${formId}-documentationStatus`} aria-label="Estado de documentación" name="documentationStatus" value={formData.documentationStatus ?? ''} onChange={handleChange} className="w-full bg-crm-bg border border-crm-border rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500">
                                    <option value="pendiente">Pendiente</option>
                                    <option value="parcial">Parcial</option>
                                    <option value="completo">Completa</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor={`${formId}-transferStatus`} className="block text-[10px] font-bold text-crm-fg-muted uppercase tracking-wider mb-1">Transferencia</label>
                                <select id={`${formId}-transferStatus`} aria-label="Transferencia" name="transferStatus" value={formData.transferStatus ?? ''} onChange={handleChange} className="w-full bg-crm-bg border border-crm-border rounded p-2 text-sm text-white focus:outline-none focus:border-purple-500">
                                    <option value="pendiente">Pendiente</option>
                                    <option value="en_tramite">En trámite</option>
                                    <option value="transferido">Transferido</option>
                                </select>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-crm-border">
                            <button 
                                type="button"
                                disabled={isSaving}
                                onClick={() => { setIsEditing(false); onEditingChange?.(false); }}
                                className="px-3 py-1.5 bg-transparent text-crm-fg-muted hover:text-white text-xs font-bold rounded"
                            >
                                Cancelar
                            </button>
                            <button 
                                type="button"
                                onClick={handleSave}
                                disabled={isSaving}
                                className="px-4 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded transition-colors disabled:opacity-50"
                            >
                                {isSaving ? 'Guardando...' : 'Guardar vehículo'}
                            </button>
                        </div>
                    </div>
                )}
                {sale.tradeIns && sale.tradeIns.length > 0 ? (
                    <div className="space-y-4">
                        {stockError && (
                            <div className="bg-crm-red/10 border border-red-500/20 text-red-400 p-3 rounded-lg text-xs flex gap-2 items-start mb-4">
                                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                                <span>{stockError}</span>
                            </div>
                        )}
                        {sale.tradeIns.map((tradeIn, index) => (
                            <div key={tradeIn._id || index} className="min-w-0 break-words bg-crm-bg border border-crm-border rounded-xl p-4">
                                <div className="flex flex-wrap justify-between items-start gap-3 mb-3">
                                    <div>
                                        <h4 className="text-white font-bold">{tradeIn.brand} {tradeIn.model} {tradeIn.version}</h4>
                                        <p className="text-xs text-crm-fg-muted mt-0.5">Año: {tradeIn.year} • Patente: {tradeIn.plate || 'S/D'} • Km: {tradeIn.mileage?.toLocaleString('es-AR') || 0}</p>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-sm font-black text-purple-400 block">{tradeIn.currency} {tradeIn.estimatedValue?.toLocaleString('es-AR')}</span>
                                        <span className="text-[10px] text-crm-fg-muted uppercase font-bold tracking-wider">Valor Tomado</span>
                                    </div>
                                </div>
                                
                                <div className="flex flex-wrap gap-2 mb-3">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${tradeIn.documentationStatus === 'completo' ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-orange-500/10 text-orange-400 border border-orange-500/20'}`}>
                                        Doc: {tradeIn.documentationStatus || 'pendiente'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${tradeIn.transferStatus === 'transferido' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' : 'bg-crm-surface-raised text-crm-fg-muted border border-crm-border-strong'}`}>
                                        Transf: {(tradeIn.transferStatus || 'pendiente').replace('_', ' ')}
                                    </span>
                                </div>

                                <BuyerDocumentsPanel saleId={sale._id} tradeInId={tradeIn._id}/>

                                <div className="flex items-center justify-between mt-3 pt-3 border-t border-crm-border">
                                    {tradeIn.linkedStockCarId ? (canReadStock ? (
                                        <Link href={withCrmReturn(`/admin/stock/${tradeIn.linkedStockCarId}`, returnTo)} className="text-xs font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1 transition-colors">
                                            <CheckCircle2 size={12} />
                                            En Stock
                                        </Link>
                                    ) : <span className="text-xs font-bold text-crm-fg-muted flex items-center gap-1"><CheckCircle2 size={12} />En Stock</span>) : canWriteStock ? (
                                        <button 
                                            onClick={() => handleEnterStock(index)}
                                            disabled={isEditing || disabled || enteringStockIndex !== null || sale.status === 'cancelada' || !hasWritePermission}
                                            className="text-[10px] font-bold text-crm-fg-muted hover:text-white uppercase tracking-wider transition-colors disabled:opacity-50 flex items-center gap-1"
                                        >
                                            <ArrowRight size={12} />
                                            {enteringStockIndex === index ? 'Ingresando...' : 'Ingresar a Stock'}
                                        </button>
                                    ) : null}
                                    
                                    {hasWritePermission && sale.status !== 'cancelada' && (
                                        <button 
                                            type="button"
                                            onClick={() => handleEditClick(index)}
                                            disabled={isEditing || disabled || enteringStockIndex !== null}
                                            aria-label={`Editar permuta ${index + 1}`}
                                            className="text-xs text-crm-fg-muted hover:text-white transition-colors"
                                            title={`Editar permuta ${index + 1}`}
                                        >
                                            <Edit2 size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                        
                        {!disabled && !isEditing && <>
                        <div className="rounded-xl border border-purple-500/20 bg-purple-500/10 p-3 flex flex-wrap justify-between items-center gap-2 mt-4">
                            <span className="text-xs font-bold text-purple-300">Total en permutas</span>
                            <span className="text-sm font-black text-purple-200">{sale.saleCurrency || 'ARS'} {(sale.tradeInTotalAmount || 0).toLocaleString('es-AR')}</span>
                        </div>
                        <div className="bg-crm-surface border border-crm-border rounded-xl p-3 flex flex-wrap justify-between items-center gap-2 mt-4">
                            <span className="text-xs font-bold text-crm-fg-muted uppercase tracking-wider">Saldo / Diferencia</span>
                            <span className="text-lg font-black text-white">
                                {sale.saleCurrency} {sale.balanceAfterTradeIn?.toLocaleString('es-AR')}
                            </span>
                        </div>
                        </>}
                    </div>
                ) : !isEditing && (
                    <div className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-crm-border bg-crm-bg px-4 py-4 text-center text-crm-fg-muted">
                        <CarFront size={32} className="mb-3 opacity-20" />
                        <p className="text-sm font-medium mb-1">Sin permutas registradas</p>
                        <p className="text-xs">No se entregaron vehículos en parte de pago para esta venta.</p>
                    </div>
                )}
            </div>

            <ConfirmModal
                isOpen={canWriteStock && confirmStockModal.isOpen}
                onClose={() => setConfirmStockModal({ isOpen: false, index: null })}
                onConfirm={confirmEnterStock}
                title="Ingresar a Stock"
                message="¿Estás seguro de ingresar este vehículo al stock? Se creará una nueva unidad oculta."
                confirmText="Ingresar Vehículo"
                isDestructive={false}
            />
        </div>
    );
}
