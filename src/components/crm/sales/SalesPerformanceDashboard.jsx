import React, { useMemo } from 'react';
import { CalendarDays, ChevronDown, CircleCheck, Clock3, Banknote, Percent } from 'lucide-react';
import { commissionSummary } from '../../../utils/mySaleCommission';
import { displayDay, monthTitle, salesPerformance } from '../../../utils/mySalesPerformance';

const pesos = amount => amount == null ? 'A verificar' : 'ARS ' + amount.toLocaleString('es-AR', { maximumFractionDigits: 2 });
const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const shortMonth = key => monthTitle(key).slice(0, 3);

function Metric({ icon: Icon, label, value, caption, tone = 'text-crm-fg' }) {
    return (
        <div className="min-w-0 rounded-xl border border-crm-border bg-crm-surface p-3 sm:p-4">
            <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-crm-fg-muted">{label}</span>
                <Icon size={16} aria-hidden className={tone + ' hidden shrink-0 sm:block'} />
            </div>
            <strong className={'mt-2 block break-words text-base leading-tight sm:text-xl xl:text-2xl ' + tone}>{pesos(value)}</strong>
            <div className="mt-1 text-xs leading-4 text-crm-fg-muted">{caption}</div>
        </div>
    );
}

function MonthlySales({ data, month, onMonth }) {
    const keys = data.options.slice(0, 9);
    if (month && !keys.includes(month)) keys[keys.length - 1] = month;
    keys.reverse();
    const max = Math.max(...keys.map(k => data.months.get(k).sold), 1);
    return (
        <div className="min-w-0 flex-1">
            <p className="m-0 mb-2 text-xs font-semibold text-crm-fg-muted">Monto por mes · Tocá una barra para ver las ventas</p>
            <div className="flex items-end gap-1 sm:gap-2" role="group" aria-label="Ventas por mes">
                {keys.map(key => {
                    const p = data.months.get(key);
                    const selected = key === month;
                    const label = monthTitle(key) + ' · ' + count(p.closed, 'venta', 'ventas') + ' · ' + pesos(p.sold);
                    return (
                        <button key={key} type="button" aria-label={label} title={label} aria-pressed={selected}
                            onClick={() => onMonth(selected ? '' : key)}
                            className="group m-0 min-w-0 flex-1 cursor-pointer rounded-md border-0 bg-transparent p-0 text-center focus-visible:outline-2 focus-visible:outline-crm-red">
                            <span className="flex h-[70px] flex-col justify-end gap-1">
                                <span className="text-xs font-semibold text-crm-fg">{p.closed}</span>
                                <span className={'mx-auto block w-4/5 max-w-14 rounded-t transition-colors ' +
                                    (selected ? 'bg-crm-red' : p.sold ? 'bg-crm-red opacity-70 group-hover:opacity-100' : 'bg-crm-border')}
                                    style={{ height: Math.max(2, Math.round(p.sold / max * 46)) }} />
                            </span>
                            <span className={'mt-1 block text-[10px] leading-tight sm:text-xs ' +
                                (selected ? 'font-bold text-crm-fg' : 'text-crm-fg-muted')}>{shortMonth(key)}<span className="block sm:inline"> {key.slice(2, 4)}</span></span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

function CommissionCards({ data, review, month }) {
    const { selected: p, balance, all } = data;
    const ceiling = review.liquidity?.find(item => item.currency === 'ARS')?.ceiling;
    const withdrawable = balance && Number.isFinite(ceiling) ? Math.min(balance.backed, Math.max(0, ceiling)) : null;
    const showGross = month && !p.missing && !review.incomplete;
    return (
        <div className="space-y-3" aria-label="Comisiones en pesos">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="m-0 text-base font-bold">Mis comisiones</h2>
                <span className="text-xs text-crm-fg-muted">5% sobre la ganancia de AutoSporting según su participación</span>
            </div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 sm:gap-3">
                <Metric label="Generadas" value={p.earned} icon={Percent}
                    caption={p.missing ? 'Subtotal · ' + p.missing + ' sin calcular' : 'Estimación por fecha de venta'} />
                <Metric label="Cobradas" value={p.paid} icon={Banknote} tone="text-sky-300"
                    caption={p.payments.length ? count(p.payments.length, 'pago verificado', 'pagos verificados') : 'Sin pagos verificados'} />
                <Metric label="Pendientes" value={month ? (showGross ? p.waiting : null) : balance?.waiting}
                    icon={Clock3} tone="text-amber-300" caption="Permutas, cuotas o revisión" />
                <Metric label={month ? 'Con respaldo' : 'Disponibles por ventas'} value={month ? (showGross ? p.backed : null) : balance?.backed}
                    icon={CircleCheck} tone="text-emerald-300" caption={month ? 'Antes de descontar pagos' : 'Después de los pagos recibidos'} />
            </div>
            {month && <p className="m-0 text-xs leading-5 text-crm-fg-muted">
                Las ventas se agrupan por fecha de venta y los pagos por fecha de cobro. Los anticipos se descuentan una sola vez del saldo histórico.
            </p>}
            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-xl border border-crm-border bg-crm-surface-raised px-4 py-3 text-sm">
                <span>{balance?.net < 0 ? 'Pagos en exceso' : 'Saldo histórico por cobrar'} <strong className="ml-1 inline-block">{pesos(balance && Math.abs(balance.net))}</strong></span>
                {month && <span>Disponibles por ventas · histórico <strong className="ml-1 inline-block text-emerald-300">{pesos(balance?.backed)}</strong></span>}
                <span>Retiro estimado según liquidez <strong className="ml-1 inline-block">{pesos(withdrawable)}</strong></span>
            </div>
            {!!p.payments.length && <details className="text-xs leading-5 text-crm-fg-muted">
                <summary className="cursor-pointer font-semibold text-crm-fg">Ver pagos de comisión · {pesos(p.paid)}</summary>
                {p.payments.map(payment => <div key={payment.transactionId} className="mt-1 flex flex-wrap justify-between gap-2">
                    <span>{displayDay(payment.day)} · {payment.kind === 'settlement' ? 'Liquidación' : payment.kind === 'sale' ? 'Pago de venta' : 'Anticipo global'}</span>
                    <strong>{pesos(payment.amount)}</strong>
                </div>)}
            </details>}
            {!balance && <p className="m-0 text-xs text-amber-300">Hay operaciones por verificar. El saldo neto queda pendiente de conciliación.</p>}
            {all.foreign && <p className="m-0 text-xs text-crm-fg-muted">Las comisiones y los pagos en dólares se detallan aparte, en su moneda.</p>}
            {review.projection?.pending && <p className="m-0 text-xs text-amber-300">{review.projection.pending}</p>}
            {review.projection?.issues?.map(note => <p key={note} role="alert" className="m-0 text-sm text-amber-300">{note}</p>)}
        </div>
    );
}

export default function SalesPerformanceDashboard({ sales, reservations, history, review, month, onMonth }) {
    // The default percentage is fixed here. The optional simulation below the
    // table filters never changes recognized payments or the owner's balance.
    const data = useMemo(() => salesPerformance(sales, reservations,
        review ? commissionSummary(sales, 'agency', 5, history, review) : null, month),
    [sales, reservations, history, review, month]);
    const p = data.selected;
    return (
        <section aria-label="Histórico de ventas" className="min-w-0 space-y-4 text-crm-fg tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="m-0 text-lg font-bold">{month ? monthTitle(month) : 'Histórico de ventas'}</h2>
                <div className="flex max-w-full flex-wrap items-center gap-2">
                    <button type="button" className="m-0 rounded-lg border border-crm-border bg-crm-surface px-3 py-2 text-xs font-semibold text-crm-fg"
                        onClick={() => onMonth(month ? '' : data.current)}>{month ? 'Ver histórico' : 'Este mes'}</button>
                    <label className="relative max-w-full">
                        <CalendarDays size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-crm-fg-muted" />
                        <select aria-label="Mes de ventas" value={month} onChange={event => onMonth(event.target.value)}
                            className="m-0 h-10 max-w-full appearance-none rounded-lg border border-crm-border bg-crm-surface pl-9 pr-8 text-sm font-semibold text-crm-fg">
                            <option value="">Todo el histórico</option>
                            {data.options.map(key => <option value={key} key={key}>{monthTitle(key)}</option>)}
                        </select>
                        <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-crm-fg-muted" />
                    </label>
                </div>
            </div>
            <div className="flex min-w-0 flex-col gap-5 rounded-xl border border-crm-border bg-crm-surface p-4 lg:flex-row lg:items-center lg:gap-8 lg:p-5">
                <div className="min-w-0 space-y-1 lg:w-2/5">
                    <span className="text-xs font-semibold text-crm-fg-muted">Total vendido en pesos · {count(p.closed, 'venta cerrada', 'ventas cerradas')}</span>
                    <strong className="block break-words text-2xl font-bold tracking-tight sm:text-3xl" aria-live="polite">
                        {p.unpriced && p.unpriced === p.closed ? 'A verificar' : pesos(p.sold)}
                    </strong>
                    <p className="m-0 text-xs text-crm-fg-muted">{p.active} en curso · {reservations ? count(p.reservations, 'reserva activa', 'reservas activas') : 'Reservas sin verificar'}</p>
                    {month && !p.closed && <p className="m-0 text-xs text-crm-fg-muted">Sin ventas cerradas en este mes.</p>}
                    {p.undated > 0 && <p className="m-0 text-xs text-crm-fg-muted">{count(p.undated, 'venta sin fecha incluida', 'ventas sin fecha incluidas')} solo en el histórico.</p>}
                    {p.converted > 0 && <p className="m-0 text-xs text-crm-fg-muted">Las ventas en USD usan el cambio de cada operación.</p>}
                    {p.unpriced > 0 && <p className="m-0 text-xs text-amber-300">{count(p.unpriced, 'venta sin importe o cambio', 'ventas sin importe o cambio')} fuera de la suma.</p>}
                </div>
                <MonthlySales data={data} month={month} onMonth={onMonth} />
            </div>
            {review && <CommissionCards data={data} month={month} review={review} />}
        </section>
    );
}
