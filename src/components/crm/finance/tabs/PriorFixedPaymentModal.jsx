import { useEffect, useState } from 'react';
import { parseResponseSafe } from '../../../../utils/apiHelper';

const dateOptions = { timeZone: 'America/Argentina/Buenos_Aires' };
const field = 'mt-1 min-h-11 w-full rounded-xl border border-crm-border bg-crm-bg px-3 text-base text-white';
const money = row => row.currency + ' ' + Number(row.amount).toLocaleString('es-AR');

export default function PriorFixedPaymentModal({ item, period, onClose, onConfirm, busy }) {
    const [link, setLink] = useState(false);
    const [date, setDate] = useState('');
    const [reference, setReference] = useState('');
    const [matches, setMatches] = useState(null);
    const [selected, setSelected] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        fetch('/api/admin/finance/fixed-expenses/' + item.ruleId + '/matches?period=' + period, {
            headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
            cache: 'no-store', signal: controller.signal
        }).then(parseResponseSafe).then(result => setMatches(result.items)).catch(err => {
            if (!controller.signal.aborted) setError(err.message || 'No se pudieron buscar movimientos.');
        });
        return () => controller.abort();
    }, [item.ruleId, period]);

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3">
            <form role="dialog" aria-modal="true" aria-label="Ya pagado" className="max-h-[94dvh] w-full max-w-lg overflow-auto rounded-2xl border border-crm-border bg-crm-surface p-5 text-sm text-white space-y-4"
                onSubmit={event => {
                    event.preventDefault();
                    if (busy || (link && !selected)) return;
                    onConfirm(link ? { paymentMode: 'vinculado', transactionId: selected }
                        : { paymentMode: 'historico', paymentReference: reference, ...(date && { paidAt: date }) });
                }}>
                <div>
                    <h3 className="text-lg font-bold">Ya pagado · {period}</h3>
                    <p className="mt-1 break-words">{item.name} · <strong>{money(item)}</strong></p>
                </div>
                <p className="rounded-xl bg-emerald-500/10 p-3 text-emerald-300">Se quitará de pendientes sin generar otro egreso ni cambiar saldos. La reserva mensual se mantiene.</p>
                <div className="grid grid-cols-2 gap-2">
                    {['Sin movimiento', 'Vincular egreso'].map((name, index) =>
                        <button key={name} type="button" aria-pressed={link === Boolean(index)} onClick={() => setLink(Boolean(index))}
                            className={'min-h-11 rounded-xl border px-2 text-xs font-bold ' + (link === Boolean(index)
                                ? 'border-emerald-400 bg-emerald-500/10 text-emerald-300' : 'border-crm-border bg-crm-bg text-white')}>{name}</button>)}
                </div>
                {link ? <div className="space-y-2">
                    <p className="text-xs text-crm-fg-muted">Elegí el egreso ya descontado en Autosport o Efectivo. Revisá la fecha y el concepto antes de vincularlo.</p>
                    {error ? <p role="alert" className="text-red-300">{error}</p> : !matches ? <p>Buscando…</p> :
                        !matches.length ? <p>No hay egresos libres con ese importe y moneda.</p> :
                            matches.map(tx => <label key={tx.id} className="flex cursor-pointer gap-3 rounded-xl border border-crm-border p-3">
                                <input type="radio" name="transactionId" value={tx.id} checked={selected === tx.id} onChange={() => setSelected(tx.id)} />
                                <span className="min-w-0 break-words">
                                    <strong>{new Date(tx.date).toLocaleDateString('es-AR', dateOptions)} · {money(tx)}</strong>
                                    <span className="block">{tx.description}{tx.beneficiary && ' · ' + tx.beneficiary}</span>
                                    <span className="text-xs text-crm-fg-muted">{tx.accountName} · Ref. {tx.id.slice(-8)}</span>
                                </span>
                            </label>)}
                </div> : <>
                    {matches?.length > 0 && <button type="button" onClick={() => setLink(true)} className="text-left text-amber-300 underline">
                        {matches.length === 1 ? 'Hay un egreso' : 'Hay ' + matches.length + ' egresos'} por el mismo importe. Revisar antes de confirmar
                    </button>}
                    <label className="block">Fecha del pago (si la conocés)
                        <input className={field} type="date" max={new Date().toLocaleDateString('sv-SE', dateOptions)} value={date} onChange={e => setDate(e.target.value)} />
                    </label>
                    <label className="block">Referencia o comprobante (opcional)
                        <input className={field} value={reference} maxLength={500} onChange={e => setReference(e.target.value)} placeholder="Quién pagó o número de comprobante" />
                    </label>
                </>}
                <div className="flex flex-wrap justify-end gap-2">
                    <button disabled={busy} type="button" onClick={onClose} className="min-h-11 px-3 text-white">Cancelar</button>
                    <button disabled={busy || (link && !selected)} type="submit" className="min-h-11 rounded-xl bg-emerald-700 px-4 font-bold text-white disabled:opacity-50">
                        {link ? 'Vincular sin descontar' : 'Marcar como ya pagado'}
                    </button>
                </div>
            </form>
        </div>
    );
}
