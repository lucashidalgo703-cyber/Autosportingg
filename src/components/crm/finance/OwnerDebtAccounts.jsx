import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import toast from 'react-hot-toast';

const field = 'min-w-0 w-full rounded-lg border border-crm-border bg-crm-bg p-2 text-sm text-crm-fg';
const button = 'rounded-lg border border-crm-border px-3 py-2 text-sm font-semibold hover:bg-crm-bg disabled:opacity-50';
const day = d => d.slice(0, 10).split('-').reverse().join('/');
async function request(token, path = '', payload) {
    const res = await fetch('/api/admin/finance/my-ledgers' + path, {
        method: payload ? 'POST' : 'GET', cache: 'no-store',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: payload ? JSON.stringify(payload) : undefined
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'No se pudo abrir la cuenta.');
    return json;
}

function Ledger({ book, token, refresh }) {
    const [mode, setMode] = useState('');
    const [payments, setPayments] = useState([]);
    const [busy, setBusy] = useState(false);
    const money = n => n.toLocaleString('es-AR', { style: 'currency', currency: book.currency });
    async function choosePayment() {
        setBusy(true);
        try {
            setPayments(await request(token, '/' + book.id + '/payments'));
            setMode('payment');
        } catch (err) { toast.error(err.message); }
        finally { setBusy(false); }
    }
    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        const values = Object.fromEntries(new FormData(event.currentTarget));
        if (mode === 'charge') values.amount = Number(values.amount);
        setBusy(true);
        try {
            await request(token, '/' + book.id + '/entries', { ...values, kind: mode, version: book.version });
            setMode('');
            toast.success('Cuenta actualizada');
            refresh();
        } catch (err) { toast.error(err.message); }
        finally { setBusy(false); }
    }
    return <section className="space-y-3 rounded-2xl border border-crm-border bg-crm-surface p-4 text-crm-fg">
        <div className="flex flex-wrap justify-between gap-3">
            <div><div className="text-xs uppercase tracking-wide text-crm-fg-muted">Mi deuda · {book.currency}</div>
                <h3 className="text-lg font-bold">{book.creditor}</h3></div>
            <div><div className="text-xs text-crm-fg-muted">{book.balance < 0 ? 'Saldo a favor' : 'Saldo pendiente'}</div>
                <strong className="text-2xl tabular-nums">{money(Math.abs(book.balance))}</strong></div>
        </div>
        <p className="text-xs text-crm-fg-muted">Cuenta personal excluida del dinero disponible en caja.</p>
        <details>
            <summary className="cursor-pointer text-sm font-semibold">Ver movimientos</summary>
            {[{ date: book.openingDate, detail: 'Deuda inicial', amount: book.opening, valid: true }, ...book.entries].map((row, i) =>
                <div key={i} className="flex justify-between gap-3 border-b border-crm-border py-2 text-sm">
                    <div className="min-w-0 break-words"><span className="block text-xs text-crm-fg-muted">{day(row.date)}</span>{row.detail}
                        {!row.valid && <p className="text-amber-400">Pago modificado o anulado. Excluido del saldo.</p>}</div>
                    <span className={'shrink-0 tabular-nums ' + (!row.valid ? 'line-through' : row.payment ? 'text-emerald-500' : '')}>{row.payment && '−'}{money(row.amount)}</span>
                </div>)}
        </details>
        <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className={button} onClick={() => setMode('charge')}>Agregar deuda</button>
            <button type="button" disabled={busy} className={button} onClick={choosePayment}>Vincular pago existente</button>
        </div>
        {mode && <form key={mode} onSubmit={submit} className="space-y-3 border-t border-crm-border pt-3">
            {mode === 'charge' ? <>
                <p className="text-sm">Aumenta la deuda sin mover dinero de caja.</p>
                <div className="grid gap-2 sm:grid-cols-3">
                    <label>Fecha<input className={field} name="date" type="date" min={book.openingDate.slice(0, 10)} required /></label>
                    <label>Importe ({book.currency})<input className={field} name="amount" type="number" step="0.01" min="0.01" required /></label>
                    <label>Motivo<input className={field} name="detail" maxLength={200} required /></label>
                </div>
            </> : <>
                <p className="text-sm">Elegí un egreso ya registrado a nombre de {book.creditor}. Solo se descuenta de la deuda.</p>
                {payments.length ? <select name="transactionId" className={field} aria-label="Pago" defaultValue="" required>
                    <option value="">Seleccionar pago</option>
                    {payments.map(p => <option value={p._id} key={p._id}>{day(p.date)} · {money(p.amount)} · {p.concept}</option>)}
                </select> : <p className="text-sm text-crm-fg-muted">No hay pagos disponibles para vincular.</p>}
            </>}
            <div className="flex gap-2">
                <button disabled={busy || (mode === 'payment' && !payments.length)} className={button} type="submit">Confirmar</button>
                <button disabled={busy} className={button} type="button" onClick={() => setMode('')}>Cancelar</button>
            </div>
        </form>}
    </section>;
}

export default function OwnerDebtAccounts() {
    const { token, user } = useAuth();
    const [revision, refresh] = React.useReducer(n => n + 1, 0);
    const [snapshot, setSnapshot] = useState(null);
    useEffect(() => {
        if (!token || user?.role !== 'owner') return;
        let active = true;
        request(token).then(books => { if (active) setSnapshot({ token, books }); })
            .catch(() => { if (active) setSnapshot({ token, error: true }); });
        return () => { active = false; };
    }, [token, user?.role, revision]);
    if (user?.role !== 'owner' || !token || snapshot?.token !== token) return null;
    if (snapshot.error) return <button type="button" className={button} onClick={refresh}>Reintentar consulta de deudas personales</button>;
    return snapshot.books.map(book => <Ledger key={book.id} book={book} token={token} refresh={refresh} />);
}
