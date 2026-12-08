'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Wallet } from 'lucide-react';
import { parseResponseSafe } from '../../../utils/apiHelper';
import { ROLES } from '../../../utils/adminPermissions';

const api = '/api/admin/dashboard/physical-cash-estimates';
const formatAmount = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const actionClass = 'text-xs font-semibold text-crm-fg underline underline-offset-4 hover:text-crm-red';

async function request(path, options = {}) {
    const response = await fetch(path, {
        ...options, cache: 'no-store',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}`, 'Content-Type': 'application/json' }
    });
    if (response.status === 409) {
        const error = new Error('La caja cambió. Revisá la estimación actual antes de editar.');
        error.status = 409;
        throw error;
    }
    return parseResponseSafe(response);
}

function EstimateRow({ account, onSaved, onConflict }) {
    const [editing, setEditing] = useState(false);
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pending = account.amount !== null;

    async function save(e) {
        e.preventDefault();
        if (!input.trim() || busy) return;
        setBusy(true);
        setError('');
        try {
            const updated = await request(`${api}/${account.id}`, {
                method: 'PUT',
                body: JSON.stringify({ amount: Number(input), revision: account.revision, lastCountId: account.lastCountId })
            });
            onSaved(updated);
            setEditing(false);
        } catch (err) {
            if (err.status === 409) onConflict(err.message);
            else setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-crm-border py-2">
            <div>
                <span className="text-sm font-semibold text-crm-fg">{account.name}</span>
                {pending ? <p className="text-sm text-crm-fg">≈ $ {formatAmount.format(account.amount)} <span className="text-xs text-crm-fg-muted">· Pendiente de arqueo</span></p>
                    : <p className="text-xs text-crm-fg-muted">Sin estimación pendiente</p>}
            </div>
            {editing ? (
                <form onSubmit={save} className="flex flex-wrap items-center gap-2">
                    <label className="text-xs text-crm-fg">
                        Estimación en ARS
                        <input type="number" inputMode="decimal" min="0" step="0.01" required value={input} onChange={e => setInput(e.target.value)}
                            className="ml-2 w-28 rounded-lg border border-crm-border bg-crm-bg px-2 py-1.5 text-sm text-crm-fg" />
                    </label>
                    <button type="submit" disabled={busy} className={actionClass}>{busy ? 'Guardando…' : 'Guardar'}</button>
                    <button type="button" disabled={busy} className={actionClass} onClick={() => {setError(''); setEditing(false);}}>Cancelar</button>
                </form>
            ) : (
                <button type="button" className={actionClass} onClick={() => {setInput(account.amount === null ? '' : String(account.amount)); setEditing(true);}}>
                    {pending ? 'Editar estimación' : 'Anotar estimación'}
                </button>
            )}
            {error && <p role="alert" className="w-full text-sm text-crm-red">{error}</p>}
        </div>
    );
}

function OwnerCashEstimates() {
    const [accounts, setAccounts] = useState(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [reload, setReload] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        request(api, { signal: controller.signal }).then(data => {
            if (!controller.signal.aborted) setAccounts(data);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [reload]);

    function refresh(message = '') {
        setNotice(message);
        setError('');
        setAccounts(null);
        setReload(value => value + 1);
    }

    return (
        <section aria-label="Efectivo físico en pesos" className="rounded-xl border border-crm-border bg-crm-surface px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                <div className="flex items-center gap-2">
                    <Wallet size={16} aria-hidden="true" className="text-crm-fg-muted" />
                    <h2 className="text-sm font-bold text-crm-fg">Efectivo físico · ARS</h2>
                </div>
                <Link href="/admin/finanzas?tab=arqueos" className={actionClass}>Ir a Arqueos →</Link>
            </div>
            {notice && <p role="status" className="pb-1 text-xs text-crm-fg-muted">{notice}</p>}
            {error ? <p role="alert" className="text-sm text-crm-fg">{error} <button className={actionClass} onClick={() => refresh()}>Reintentar</button></p>
                : !accounts ? <p className="text-xs text-crm-fg-muted">Consultando cajas…</p>
                : accounts.length === 0 ? <Link className={actionClass} href="/admin/finanzas?tab=cuentas">Revisar o crear una cuenta de efectivo en pesos →</Link>
                : accounts.map(account => <EstimateRow key={account.id} account={account} onConflict={refresh}
                    onSaved={updated => { setNotice('Estimación guardada. El saldo de caja queda sin cambios.'); setAccounts(rows => rows?.map(row => row.id === updated.id ? updated : row)); }} />)}
            {accounts?.some(account => account.amount !== null) &&
                <p className="text-xs text-crm-fg-muted">Los importes estimados quedan fuera del saldo confirmado.</p>}
        </section>
    );
}

export default function PhysicalCashEstimatePanel({ user, hideAmounts }) {
    if (user?.role !== ROLES.OWNER || hideAmounts) return null;
    return <OwnerCashEstimates key={user._id || user.id || user.username} />;
}
