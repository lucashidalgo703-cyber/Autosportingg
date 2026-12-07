'use client';

import { useEffect, useState } from 'react';
import { currencies } from '../../../services/purchaseDecision';
import PurchaseSeasonalityBlock from './PurchaseSeasonalityBlock';

const inputClass = 'w-full rounded-lg border border-crm-border bg-crm-surface px-3 py-2 text-crm-fg';
const columns = 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3';
const formatter = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const money = (amount, currency) => currency + ' ' + formatter.format(amount);
const pair = values => currencies.map(c => money(values[c], c)).join(' · ');
const titles = ['Esperar con el fondo', 'Comprar una unidad', 'Comprar dos unidades'];
const fields = [
    ['brand', 'Marca', 'text'], ['model', 'Modelo', 'text'], ['currency', 'Moneda', currencies],
    ['price', 'Precio de compra'], ['transport', 'Traslado'], ['prep', 'Preparación'], ['other', 'Otros gastos directos'],
    ['commission', 'Comisión al vender'], ['sale', 'Reventa probable al contado'], ['days', 'Días estimados hasta cobrar']
];

function Field({ label, type = 'number', value, onChange, required }) {
    return <label className="grid content-start gap-1 text-sm">{label}
        {Array.isArray(type)
            ? <select className={inputClass} value={value} onChange={event => onChange(event.target.value)}>
                {type.map(option => <option key={option}>{option}</option>)}
            </select>
            : <input className={inputClass} type={type} min={type === 'number' ? 0 : undefined} required={required}
                step={type === 'number' ? 'any' : undefined} value={value ?? ''}
                onChange={event => onChange(type === 'number'
                    ? (event.target.value === '' ? null : Number(event.target.value))
                    : event.target.value)} />}
    </label>;
}

function midpoint(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function References({ data, estimate }) {
    const sameCurrency = data.sales.filter(row => row.currency === estimate.currency);
    const typicalPrice = sameCurrency.length ? midpoint(sameCurrency.map(row => row.price)) : null;
    const collectionDays = sameCurrency.map(row => row.collectionDays).filter(value => value != null);
    const typicalDays = collectionDays.length ? midpoint(collectionDays) : null;
    return <div className="space-y-2 text-sm">
        {data.stock.length > 0 && <p>Stock similar registrado {data.stock.length === 25 ? '25 o más' : data.stock.length} unidades.</p>}
        {typicalPrice != null && estimate.sale != null && <p>Tu reventa estimada es {money(estimate.sale, estimate.currency)}.
            Mediana de cierres en la misma moneda {money(typicalPrice, estimate.currency)} ({sameCurrency.length} ventas).</p>}
        {typicalDays != null && estimate.days != null && <p>Estimaste {estimate.days} días al cobro.
            Mediana de cobros verificables {formatter.format(typicalDays)} días ({collectionDays.length} ventas).</p>}
        {data.sales.length > 0 && !sameCurrency.length && <p>Hay cierres locales, todos en otra moneda. La reventa usa tu estimación.</p>}
        {data.stock.length > 0 && <ul className="space-y-1">
            {data.stock.map((row, i) => <li key={i}>
                {row.label} · {row.status}
                {row.price > 0 && row.currency && <> · Precio publicado {money(row.price, row.currency)}</>}
                {row.infoAuto && <> · Info Auto {money(row.infoAuto.price, row.infoAuto.currency)}
                    {row.infoAuto.edition && ' · ' + row.infoAuto.edition}
                    {row.infoAuto.date && ' · ' + row.infoAuto.date.slice(0, 10)}</>}
            </li>)}
        </ul>}
        {data.sales.length ? <ul className="space-y-1">
            {data.sales.map((row, i) => <li key={i}>Venta propia cerrada · Comodoro Rivadavia · {row.label} · {row.date} ·
                {' '}{money(row.price, row.currency)} · {row.collectionDays == null ? 'Fecha de cobro total sin verificar' : row.collectionDays + ' días hasta el cobro total'}
            </li>)}
        </ul> : <p>El CRM no mostró ventas comparables con localidad registrada en Comodoro Rivadavia. La reventa usa tu estimación.</p>}
    </div>;
}

function Results({ data, fundCurrency }) {
    const { result } = data;
    return <div className="space-y-4" aria-live="polite">
        <h4 className="text-lg font-bold">Resultados del {result.today} al {result.end}</h4>
        <p>Pagos reservados {pair(result.reserved)}. El cálculo reserva al menos 30 días. El rendimiento del fondo se estima sobre el saldo libre que queda a lo largo del plazo y se informa por separado.</p>
        {result.fx && <p>Compra simulada con conversión de {money(result.fx.amount, 'USD')} a
            {' '}{money(result.fx.rate, 'ARS')} por USD al {result.fx.date}. La alternativa de esperar conserva la moneda original.</p>}
        {result.crossesNewYear && <p>El calendario incluye vencimientos registrados de diciembre y enero. Podés ajustar el precio probable para probar otras rebajas.</p>}
        {result.timings.map(({ collection, comparisons, recommendation }, index) => {
            const [, one, two] = comparisons[0].options;
            const missing = [...new Set([...one.missing, ...two.missing])];
            const gaps = currencies.filter(c => two.gaps[c] > 0);
            const summary = recommendation > 0 ? titles[recommendation] + ' mejora el resultado estimado frente al fondo y mantiene el piso en el escenario de estrés.'
                : missing.length ? 'Completá los datos para recomendar una compra.'
                    : 'Esperar. Ninguna compra mejora el resultado del fondo y cumple a la vez las condiciones de liquidez.';
            return <section key={index} className="space-y-3 rounded-xl border border-crm-border p-3">
                <h5 className="font-bold">{collection ? 'Después de cobrar ' + collection.label : 'Compra hoy'}</h5>
                {collection && <p>Depende de cobrar {money(collection.amount, collection.currency)} el {collection.date}. {collection.hypothetical ? 'Venta tentativa cargada para simular.' :
                        (collection.dueDate ? 'Vencimiento registrado ' + collection.dueDate : 'Fecha de vencimiento sin registrar') + ' (' + collection.status + ').'}</p>}
                <p className="font-semibold">{summary}</p>
                {gaps.length > 0 && <p>Para comprar las dos unidades y mantener el piso, necesitás fondos libres adicionales
                    {' '}{gaps.map(c => money(two.gaps[c], c) + ' a más tardar el ' + two.firstBreach[c]).join(' · ')}.</p>}
                {missing.length > 0 && <p>Datos para verificar {missing.join(' · ')}</p>}
                {comparisons.map(({ title, options }, scenarioIndex) => <details key={title} open={scenarioIndex === 0 || undefined}>
                    <summary className="cursor-pointer font-semibold">{title}</summary>
                    <div className={columns + ' mt-2'}>
                        {options.map(option => <article key={option.count} className="space-y-1 rounded-lg border border-crm-border p-3 text-sm">
                            <h6 className="font-semibold">{titles[option.count]}</h6>
                            <p>Saldo después de decidir {pair(option.afterPurchase)}</p>
                            <p>Saldo más bajo antes de cobrar las nuevas unidades {pair(option.beforeCollections)}</p>
                            <p>Mínimo libre con pagos reservados {pair(Object.fromEntries(currencies.map(c => [c, option.minimum[c].amount])))}</p>
                            <p>{option.paymentShortfall ? 'Hay vencimientos sin cobertura.' : 'Vencimientos cubiertos en la simulación.'}
                                {' '}{option.eligible ? 'Respeta el piso.' : 'Liquidez insuficiente para el plan.'}</p>
                            {option.count > 0 && (option.missing.length
                                ? <p>Tope de compra pendiente de verificar.</p>
                                : <p>Tope total de precios de compra al decidir {pair(option.purchasePriceCap)}</p>)}
                            <p>Rendimiento del fondo {money(option.fundReturn, fundCurrency)}</p>
                            {option.units.map((unit, i) => <p key={i}>Unidad {i + 1} ·
                                {' '}{unit.collected ? 'margen estimado al cobrar ' + unit.date : 'margen potencial fuera del efectivo'}
                                {' '}{money(unit.margin, unit.currency)}</p>)}
                            {option.count > 0 && <><p>Efectivo recuperado estimado {pair(option.proceeds)}</p>
                                <p>Capital inmovilizado al final {pair(option.invested)}</p></>}
                        </article>)}
                    </div>
                </details>)}
            </section>;
        })}
    </div>;
}

export default function PurchaseDecision({ token, treasuryToken }) {
    const [context, setContext] = useState(null);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [input, setInput] = useState({ days: 60, floor: { ARS: 0, USD: 0 }, fundCurrency: 'ARS', rateType: 'TNA',
        rate: null, rateDate: '', cars: [{ currency: 'ARS' }, { currency: 'ARS' }], fx: {}, collection: {} });
    const endpoint = '/api/admin/tesoreria-estrategica/purchase-evaluations/decision';

    useEffect(() => {
        const controller = new AbortController();
        fetch(endpoint, { signal: controller.signal, headers: { Authorization: 'Bearer ' + token, 'x-treasury-token': treasuryToken } })
            .then(async response => {
                if (!response.ok) throw new Error((await response.json()).message || 'No se pudo consultar la liquidez.');
                const data = await response.json();
                setContext(data);
                setInput(current => ({ ...current, rateDate: current.rateDate || data.today }));
            }).catch(err => {
                if (err.name !== 'AbortError') setError(err.message);
            });
        return () => controller.abort();
    }, [token, treasuryToken]);

    function update(key, value) {
        setInput(current => ({ ...current, [key]: value }));
        setResult(null);
    }

    async function simulate(event) {
        event.preventDefault();
        setBusy(true);
        setError('');
        setResult(null);
        try {
            const response = await fetch(endpoint, { method: 'POST', headers: { Authorization: 'Bearer ' + token,
                'x-treasury-token': treasuryToken, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.message || 'No se pudo simular.');
            setContext(data.context);
            setResult(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    return <section className="space-y-4">
        <h3 className="text-xl font-bold">Evaluar compra</h3>
        {error && <p role="alert" className="text-red-300">{error}</p>}
        {!context && !error && <p role="status">Consultando saldos y vencimientos de Tesorería…</p>}
        {context && <>
            <dl className={columns}>{[['Disponible hoy para stock', context.available], ['Pendiente de cobro registrado', context.pending],
                ['Vencidos y próximos 30 días', context.due]].map(([label, value]) =>
                <div key={label}><dt className="text-crm-fg-muted">{label}</dt><dd>{pair(value)}</dd></div>)}</dl>
            <details><summary className="cursor-pointer">Ver vencimientos registrados</summary>
                <ul className="space-y-1 text-sm">{context.payments.map((row, i) => <li key={i}>
                    {row.date} · {row.description} · {money(row.amount, row.currency)}
                </li>)}</ul>
            </details>
            {context.missing.map(message => <p key={message} className="text-sm">{message}</p>)}
            <form onSubmit={simulate} className="space-y-3">
                <fieldset disabled={busy} className="space-y-4">
                    <div className={columns}>
                        <Field label="Plazo común en días" value={input.days} onChange={value => update('days', value)} required />
                        {currencies.map(c => <Field key={c} label={'Piso de caja ' + c} value={input.floor[c]}
                            onChange={value => update('floor', { ...input.floor, [c]: value })} required />)}
                        <Field label="Moneda del fondo" type={currencies} value={input.fundCurrency} onChange={value => update('fundCurrency', value)} />
                        <Field label="Tipo de tasa anual" type={['TNA', 'TEA']} value={input.rateType} onChange={value => update('rateType', value)} />
                        <Field label="Tasa del fondo (%)" value={input.rate} onChange={value => update('rate', value)} required />
                        <Field label="Fecha de la tasa" type="date" value={input.rateDate} onChange={value => update('rateDate', value)} required />
                    </div>
                    <div className={columns}>
                        <label className="grid gap-1 text-sm">Comparar también después de un cobro
                            <select className={inputClass} value={input.collection.id || ''} onChange={event => {
                                const item = context.receivables.find(row => row.id === event.target.value);
                                const selected = event.target.value;
                                update('collection', item ? { id: item.id, amount: item.available,
                                    date: item.dueDate > context.today ? item.dueDate : '' }
                                    : selected === 'hypothetical' ? { id: selected, currency: 'ARS' } : {});
                            }}>
                                <option value="">Solo con fondos disponibles hoy</option>
                                <option value="hypothetical">Venta tentativa ingresada a mano</option>
                                {context.receivables.map(row => <option key={row.id} value={row.id} disabled={!row.available}>
                                    {row.label} · {money(row.amount, row.currency)} · {row.dueDate || 'Sin fecha registrada'} · {row.status}
                                </option>)}
                            </select>
                        </label>
                        {input.collection.id === 'hypothetical' && <>
                            <Field label="Venta de la que depende la compra" type="text" value={input.collection.label}
                                onChange={label => update('collection', { ...input.collection, label })} required />
                            <Field label="Moneda del cobro estimado" type={currencies} value={input.collection.currency}
                                onChange={currency => update('collection', { ...input.collection, currency })} />
                        </>}
                        {input.collection.id && <>
                            <Field label="Importe propio que esperás cobrar" value={input.collection.amount}
                                onChange={amount => update('collection', { ...input.collection, amount })} required />
                            <Field label="Fecha estimada de cobro" type="date" value={input.collection.date}
                                onChange={date => update('collection', { ...input.collection, date })} required />
                        </>}
                    </div>
                    <details><summary className="cursor-pointer">Convertir USD a ARS en la simulación</summary>
                        <div className={columns + ' mt-2'}>
                            <Field label="USD a convertir" value={input.fx.amount} onChange={amount => update('fx', { ...input.fx, amount })} />
                            <Field label="Cotización en ARS por USD" value={input.fx.rate} onChange={rate => update('fx', { ...input.fx, rate })} required={input.fx.amount > 0} />
                            <Field label="Fecha de la cotización" type="date" value={input.fx.date} onChange={date => update('fx', { ...input.fx, date })} required={input.fx.amount > 0} />
                        </div>
                    </details>
                    <p className="text-sm text-crm-fg-muted">Ingresá cero si un gasto no aplica. La reventa ingresada es una estimación propia.</p>
                    {input.cars.map((car, i) => <fieldset key={i} className="space-y-3 rounded-xl border border-crm-border p-3">
                        <legend className="px-1 font-semibold">Unidad {i + 1}</legend>
                        <div className={columns}>{fields.map(([key, label, type]) => <Field key={key} label={label} type={type} value={car[key]}
                            onChange={value => update('cars', input.cars.map((item, index) => index === i ? { ...item, [key]: value } : item))} />)}</div>
                        {result && <References data={result.references[i]} estimate={car} />}
                    </fieldset>)}
                    <button className="rounded-lg bg-purple-700 px-4 py-2 font-semibold text-white disabled:opacity-50" type="submit">
                        {busy ? 'Calculando…' : 'Comparar alternativas'}
                    </button>
                </fieldset>
            </form>
            {result && <Results data={result} fundCurrency={input.fundCurrency} />}
            <PurchaseSeasonalityBlock
                token={token}
                treasuryToken={treasuryToken}
                defaultEvaluationDate={context.today}
                defaultCurrency={input.cars[0]?.currency || 'ARS'}
                defaultBrand={input.cars[0]?.brand || ''}
                defaultModel={input.cars[0]?.model || ''}
                defaultManualDays={input.cars[0]?.days || ''}
            />
        </>}
    </section>;
}
