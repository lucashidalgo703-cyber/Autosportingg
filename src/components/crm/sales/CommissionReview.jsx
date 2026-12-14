import React from 'react';
import { validRate } from '../../../utils/mySaleCommission';
import { businessDay, displayDay } from '../../../utils/mySalesPerformance';
import { roundMoney } from '../../../utils/saleCommercial';

const money = (currency, amount) => currency + ' ' + amount.toLocaleString('es-AR', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 });
const amounts = values => Object.entries(values).map(([cur, value]) => money(cur, value)).join(' · ');
const paymentLabel = payment => displayDay(businessDay(payment.date, true)) + ' · ' + money(payment.currency, payment.amount);

export function SaleCommission({ row }) {
    if (!row) return null;
    const e = row.evidence;
    return (
        <div className="mt-2 flex flex-col gap-1 whitespace-normal text-xs leading-5 tabular-nums md:w-56">
            {row.reason ? <span className="text-amber-300">{row.reason}</span> :
                <span className="text-crm-fg-muted">Ganancia AS {row.share < 100 ? '(' + row.share + '%)' : ''} {money(row.currency, row.base)}</span>}
            {row.amount != null && <strong className="text-crm-fg">Comisión est. {money(row.currency, row.amount)}</strong>}
            {row.context && <span className="text-crm-fg-muted">{row.context}</span>}
            {e && <details>
                <summary className={'cursor-pointer font-medium ' + (['Cobro respaldado', 'Permuta cobrada'].includes(row.group) ? 'text-emerald-300' : 'text-amber-300')}>{row.group}</summary>
                <div className="mt-1 space-y-1 border-l border-crm-border pl-2 text-crm-fg-muted">
                    {e.note && <p className="text-crm-fg">{e.note}</p>}
                    {e.confirmed && <div className="text-emerald-300">Diferencia confirmada por el titular</div>}
                    <div>Cobros netos vinculados · {money(e.currency, e.cash)}</div>
                    {e.includedDeposit && <div>Seña incluida en la entrega</div>}
                    {e.confirmedInstallmentAmount > 0 && <div className="text-emerald-300">
                        {e.confirmedInstallments.length === 1 ? 'Cuota ' : 'Cuotas '}
                        {new Intl.ListFormat('es-AR').format(e.confirmedInstallments.map(String))}
                        {' · Confirmación del titular por '}{money(e.currency, e.confirmedInstallmentAmount)}
                    </div>}
                    {e.trade > 0 && <div>Toma · {money(e.currency, e.trade)}</div>}
                    {e.unlinkedDeposit > 0 && <div>Seña sin ingreso vinculado · {money(e.currency, e.unlinkedDeposit)}</div>}
                    {e.manualAmount > 0 && <div>Pagos manuales sin ingreso vinculado · {money(e.currency, e.manualAmount)}</div>}
                    {e.unpaidAmount > 0 && <div>Cuotas pendientes · {money(e.currency, e.unpaidAmount)}</div>}
                    {e.expected < 0 && <div>Diferencia a favor del cliente · {money(e.currency, -e.expected)}</div>}
                    {!e.confirmed && e.gap != null && e.gap !== 0 && e.gap !== e.unpaidAmount && e.expected >= 0 && <div>Diferencia a revisar · {money(e.currency, e.gap)}</div>}
                    {e.reversed > 0 && <div>Cobros anulados excluidos · {e.reversed}</div>}
                    {e.warnings.map(note => <div key={note}>{note}</div>)}
                    {e.payments.map((p, i) => <div key={i}>{paymentLabel(p)}</div>)}
                </div>
            </details>}
        </div>
    );
}

function CashReview({ review, afterAdvances, allocation }) {
    if (!review) return <p className="text-sm text-amber-300">No se pudo verificar la caja. Actualizá las ventas para reintentar.</p>;
    const ars = review.liquidity.find(x => x.currency === 'ARS');
    const pesos = value => money('ARS', value);
    return (
        <div className="space-y-2 border-t border-crm-border pt-3 text-sm text-crm-fg">
            <div className="flex flex-wrap justify-between gap-2">
                <strong>Caja en pesos · {review.period}</strong>
                <strong className="text-amber-300">{ars.ceiling === 0 ? 'Retiro estimado · ARS 0' : 'Retiro pendiente de validación'}</strong>
            </div>
            <div className="text-xs leading-5 text-crm-fg-muted">Cuentas activas · {pesos(ars.balance)} &nbsp; / &nbsp; Fijos pendientes · {pesos(ars.outstanding)}</div>
            <details className="text-xs leading-5 text-crm-fg-muted">
                <summary className="cursor-pointer text-crm-fg">Ver cálculo de liquidez</summary>
                <div>Saldo después de fijos del mes · {pesos(roundMoney(ars.balance - ars.outstanding))}</div>
                <div>Reserva simulada de dos meses de gastos fijos · {pesos(ars.reserve)}</div>
                <div>Fijos anteriores pendientes · {pesos(ars.overdue)}</div>
                <div>Otros egresos pendientes · {pesos(ars.pending)}</div>
                <div>Gastos sin cuenta, descontados por precaución · {pesos(ars.unassigned)}</div>
                <div>Margen proyectado · {pesos(ars.margin)}</div>
                <p>Se toma el mayor entre la reserva y los fijos del mes pendientes. Se descuentan los otros compromisos indicados una vez. Los dólares no se convierten.</p>
            </details>
            {review.advances.map(p => <div className="text-xs text-amber-300" key={p.transactionId}>Anticipo global · {paymentLabel(p)}</div>)}
            {review.payouts?.map(p => <div className="text-xs text-sky-300" key={p.transactionId}>Comisión pagada · {paymentLabel(p)}</div>)}
            {Object.entries(afterAdvances).map(([currency, amount]) => <div key={currency} className="font-bold">
                {amount < 0 ? 'Anticipo por encima de lo estimado' : review.payouts?.length ? 'Estimación después de pagos' : 'Estimación después de anticipos'} · {money(currency, Math.abs(amount))}
            </div>)}
            {Object.entries(allocation).map(([currency, line]) => (
                <div key={currency} className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-lg bg-crm-surface-raised p-3">
                        <div className="text-xs text-crm-fg-muted">Comisión respaldada neta</div>
                        <strong>{money(currency, line.backed)}</strong>
                    </div>
                    <div className="rounded-lg bg-crm-surface-raised p-3">
                        <div className="text-xs text-crm-fg-muted">En espera de cobro o revisión</div>
                        <strong>{money(currency, line.waiting)}</strong>
                    </div>
                </div>
            ))}
            {Object.keys(allocation).length > 0 && <p className="text-xs text-crm-fg-muted">El anticipo se aplica primero a las ventas cobradas. Esta simulación no genera retiros.</p>}
            <div className="text-xs leading-5 text-crm-fg-muted">Los pagos se descuentan solo en el historial completo, en su moneda. El porcentaje del simulador se aplica únicamente al detalle de las ventas.</div>
        </div>
    );
}

export default function CommissionReview({ commissions, review, user, rate, setRate }) {
    return (
        <section aria-label="Simulación de comisiones" className="space-y-4 rounded-xl border border-crm-border bg-crm-surface p-4 tabular-nums">
            <h2 className="text-base font-bold text-crm-fg">Mi comisión estimada · {user.username || user.name}</h2>
            <p className="text-xs text-crm-fg-muted">El resumen superior mantiene la regla acordada del 5%.</p>
            {review?.projection?.issues?.map(note => <p role="alert" className="text-sm text-amber-300" key={note}>{note}</p>)}
            <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-xs text-crm-fg-muted">Simular (%)
                    <input value={rate} onChange={e => setRate(e.target.value)} inputMode="decimal" placeholder="Ingresá %" className="w-28 rounded-lg border border-crm-border bg-crm-bg p-2 text-base text-crm-fg"/>
                </label>
                <div className="max-w-xs text-xs leading-5 text-crm-fg-muted">
                    Solo ventas propias · Se aplica sobre la ganancia de AutoSporting después del reparto con el inversor y antes de la comisión.
                    {validRate(rate) !== 5 && <button className="block underline" type="button" onClick={() => setRate('5')}>Volver al 5%</button>}
                </div>
                <div className="ml-auto text-right" aria-live="polite">
                    <div className="text-xs text-crm-fg-muted">Estimación bruta · ventas filtradas</div>
                    <strong className="text-xl text-crm-fg">{amounts(commissions.totals)}</strong>
                    {!Object.keys(commissions.totals).length && <span className="text-sm text-amber-300">{validRate(rate) ? 'Sin datos suficientes' : 'Ingresá un porcentaje mayor a 0 y hasta 100'}</span>}
                    <div className="text-xs text-crm-fg-muted">{commissions.rows.size - commissions.missing} de {commissions.rows.size} ventas calculadas</div>
                </div>
            </div>
            <div className="flex flex-wrap gap-2">
                {Object.entries(commissions.groups).map(([group, values]) => (
                    <div key={group} className="min-w-0 grow rounded-lg bg-crm-surface-raised px-3 py-2">
                        <div className="text-xs text-crm-fg-muted">{group}</div>
                        <strong className="text-sm text-crm-fg">{amounts(values)}</strong>
                    </div>
                ))}
            </div>
            <p className="m-0 text-xs leading-5 text-crm-fg-muted">Solo ganancias positivas. Incluye tomas y cuotas pendientes. Las reventas de otros vendedores solo actualizan el estado del cobro. Abrí el detalle de cada vehículo para revisar sus cobros. Falta de respaldo en el CRM no implica deuda del cliente.</p>
            <CashReview review={review} afterAdvances={commissions.afterAdvances} allocation={commissions.allocation}/>
        </section>
    );
}
