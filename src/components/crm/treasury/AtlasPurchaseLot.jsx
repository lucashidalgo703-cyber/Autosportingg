'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Truck } from 'lucide-react';
import { simulatePurchaseLot } from '../../../services/atlasFinancialPlanning';
import { dateAt } from '../../../services/financialPilotLiquidity';

const card = 'rounded-xl border border-crm-border bg-crm-surface p-4';
const field = 'w-full min-w-0 rounded-lg border border-crm-border bg-crm-bg px-2.5 py-2 text-sm text-crm-fg';
const button = 'rounded-lg border border-crm-border bg-crm-surface-raised px-3 py-2 text-sm font-semibold text-crm-fg disabled:opacity-50';
const currencies = ['ARS', 'USD'];
const saleLabels = { conservative: 'Conservadora', base: 'Base', favorable: 'Favorable' };
const money = (value, currency) => value == null ? 'Sin dato' : new Intl.NumberFormat('es-AR', {
    style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: 2
}).format(value / 100);
const rawMoney = value => value == null ? '' : String(value / 100);
const date = value => value ? value.split('-').reverse().join('/') : 'Sin fecha estimada';
const percent = value => value == null ? '—' : (value * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 }) + '%';
const cents = (raw, label, optional = false) => {
    if (optional && (raw === '' || raw == null)) return null;
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(raw))) throw new Error('Ingresá ' + label + ' con hasta dos decimales.');
    const value = Math.round(Number(raw) * 100);
    if (!Number.isSafeInteger(value) || value < 0 || value > 1e14) throw new Error('Revisá ' + label + '.');
    return value;
};
const editorUnit = unit => ({
    id: unit.id, sourceId: unit.sourceId || null, name: unit.name || '', currency: unit.currency || 'ARS',
    askedRaw: rawMoney(unit.asked), negotiatedRaw: rawMoney(unit.negotiated), directRaw: rawMoney(unit.directCosts ?? 0),
    ownRaw: unit.ownBasisPoints == null ? '' : String(unit.ownBasisPoints / 100), rotationRaw: unit.rotation == null ? '' : String(unit.rotation),
    saleRaw: Object.fromEntries(Object.keys(saleLabels).map(key => [key, rawMoney(unit.sale?.[key])])),
    saleDate: unit.saleDate || '', collectionDate: unit.collectionDate || '', receiptRaw: rawMoney(unit.receipt)
});
const normalizedUnit = unit => {
    if (!unit.name.trim()) throw new Error('Ingresá el nombre de cada unidad.');
    if (!/^\d+(?:\.\d{1,2})?$/.test(unit.ownRaw) || Number(unit.ownRaw) > 100) throw new Error('La participación propia debe estar entre 0 y 100 %.');
    if (unit.rotationRaw !== '' && (!/^\d+$/.test(unit.rotationRaw) || Number(unit.rotationRaw) < 1 || Number(unit.rotationRaw) > 3650)) {
        throw new Error('Ingresá una rotación válida en días.');
    }
    const receipt = cents(unit.receiptRaw, 'el cobro propio', true);
    if ((unit.collectionDate || receipt != null) && (!unit.collectionDate || receipt == null || receipt <= 0)) {
        throw new Error('Completá fecha e importe del cobro propio estimado.');
    }
    if (unit.saleDate && unit.collectionDate && unit.collectionDate < unit.saleDate) throw new Error('El cobro estimado debe ser posterior o igual a la venta.');
    return { id: unit.id, sourceId: unit.sourceId, name: unit.name.trim(), currency: unit.currency,
        asked: cents(unit.askedRaw, 'el precio pedido'), negotiated: cents(unit.negotiatedRaw, 'el precio negociado'),
        directCosts: cents(unit.directRaw, 'los gastos directos'), ownBasisPoints: Math.round(Number(unit.ownRaw) * 100),
        rotation: unit.rotationRaw === '' ? null : Number(unit.rotationRaw),
        sale: Object.fromEntries(Object.keys(saleLabels).map(key => [key, cents(unit.saleRaw[key], 'la venta ' + saleLabels[key].toLowerCase(), true)])),
        saleDate: unit.saleDate || null, collectionDate: unit.collectionDate || null, receipt };
};

function Numbers({ entries }) {
    return <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">{entries.map(([label, value]) => <div key={label} className={card}>
        <dt className="text-xs text-crm-fg-muted">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd>
    </div>)}</dl>;
}

export default function TreasuryPurchaseLot({ source, scenario, onSave, saving }) {
    const saved = scenario?.payload;
    const [vehicles, setVehicles] = useState(() => (saved?.vehicles || []).map(editorUnit));
    const [excluded, setExcluded] = useState(() => saved?.excluded || []);
    const [stockId, setStockId] = useChange('');
    const [provider, setProvider] = useChange(saved?.provider || '');
    const [location, setLocation] = useChange(saved?.location || '');
    const [name, setName] = useChange(scenario?.name || '');
    const [start, setStart] = useChange(saved?.start || source.start);
    const [discounts, setDiscounts] = useState(() => Object.fromEntries(currencies.map(currency => [currency, rawMoney(saved?.discounts?.[currency] ?? 0)])));
    const [costs, setCosts] = useState(() => (saved?.sharedCosts || []).map((cost, index) => ({ ...cost, id: 'cost:' + index, raw: rawMoney(cost.amount) })));
    const [paymentPlan, setPaymentPlan] = useState(() => saved?.paymentPlan || []);
    const [includeObligations, setIncludeObligations] = useState(saved?.includeObligations ?? true);
    const [quoteCase, setQuoteCase] = useChange('base');
    const [comparison, setComparison] = useChange('full');
    const [saveError, setSaveError] = useState('');
    const stock = source.stockCandidates || source.vehicles || [];
    const update = (id, changes) => setVehicles(items => items.map(unit => unit.id === id ? { ...unit, ...changes } : unit));
    const addStock = () => {
        const unit = stock.find(item => item.id === stockId);
        if (!unit || vehicles.some(item => item.sourceId === (unit.sourceId || unit.id))) return;
        setVehicles(items => [...items, editorUnit({ ...unit, id: 'proposal:' + crypto.randomUUID(), sourceId: unit.sourceId || unit.id })]);
        setStockId('');
    };
    const addManual = () => setVehicles(items => [...items, editorUnit({ id: 'proposal:' + crypto.randomUUID(), currency: 'ARS', ownBasisPoints: 10000 })]);
    const result = useMemo(() => {
        if (!vehicles.length) return {};
        try {
            if (start !== source.start) throw new Error('Actualizá la fecha de la propuesta al corte vigente para utilizar la caja actual.');
            const units = vehicles.map(normalizedUnit);
            if (units.some(unit => unit.saleDate && (unit.saleDate < start || unit.saleDate > dateAt(start, 90)))) throw new Error('Las fechas de venta deben estar dentro de los próximos 90 días.');
            const sharedCosts = costs.map(cost => {
                if (!cost.label.trim()) throw new Error('Ingresá el concepto de cada gasto compartido.');
                return { label: cost.label.trim(), currency: cost.currency, method: cost.method, amount: cents(cost.raw, 'el gasto ' + cost.label) };
            });
            const discountValues = Object.fromEntries(currencies.map(currency => [currency, cents(discounts[currency], 'el descuento en ' + currency)]));
            for (const currency of currencies) {
                if (!units.some(unit => unit.currency === currency) && (discountValues[currency] > 0 || sharedCosts.some(cost => cost.currency === currency && cost.amount > 0))) {
                    throw new Error('Los descuentos y gastos en ' + currency + ' requieren una unidad de esa moneda.');
                }
            }
            const subset = units.filter(unit => !excluded.includes(unit.id));
            const selected = [{ id: 'full', units }, ...(subset.length && subset.length < units.length ? [{ id: 'partial', units: subset }] : [])];
            const termsFor = included => Object.fromEntries(currencies.map(currency => [currency, {
                discount: discountValues[currency], sharedCosts: sharedCosts.filter(cost => cost.currency === currency),
                receipts: included.filter(unit => unit.currency === currency && unit.collectionDate && unit.receipt > 0)
                    .map(unit => ({ date: unit.collectionDate, amount: unit.receipt }))
            }]));
            const common = { vehicles: units, balances: source.balances, start, obligations: includeObligations ? source.events : [] };
            let combinations = selected.map(item => ({ id: item.id, unitIds: item.units.map(unit => unit.id), terms: termsFor(item.units) }));
            if (paymentPlan.length) {
                const portions = paymentPlan.map(item => {
                    if (!/^\d+(?:\.\d{1,2})?$/.test(item.percent)) throw new Error('Ingresá porcentajes válidos para el plan de pagos.');
                    return Math.round(Number(item.percent) * 100);
                });
                if (portions.some(value => value <= 0) || portions.reduce((sum, value) => sum + value, 0) !== 10000) throw new Error('El plan de pagos debe sumar exactamente 100 % del capital propio.');
                const initial = simulatePurchaseLot({ ...common, combinations });
                combinations = combinations.map(combination => ({ ...combination, terms: Object.fromEntries(currencies.map(currency => {
                    const own = initial.find(item => item.id === combination.id)?.currencies[currency]?.own;
                    if (own == null) return [currency, combination.terms[currency]];
                    let assigned = 0;
                    const payments = paymentPlan.map((item, index) => {
                        const amount = index === paymentPlan.length - 1 ? own - assigned : Number(BigInt(own) * BigInt(portions[index]) / 10000n);
                        assigned += amount;
                        return { date: item.date, amount };
                    });
                    return [currency, { ...combination.terms[currency], payments }];
                })) }));
            }
            return { items: simulatePurchaseLot({ ...common, combinations }), payload: { version: 1, start, provider: provider.trim(), location: location.trim(),
                vehicles: units, excluded, discounts: discountValues, sharedCosts, paymentPlan, includeObligations, combinations } };
        } catch (error) { return { error: error.message }; }
    }, [vehicles, costs, discounts, excluded, source, start, paymentPlan, includeObligations, provider, location]);
    const active = result.items?.find(item => item.id === comparison) || result.items?.[0];
    const save = async () => {
        setSaveError('');
        if (!name.trim()) return setSaveError('Ingresá un nombre para guardar el escenario.');
        if (!result.payload) return setSaveError(result.error || 'Agregá al menos una unidad y completá los importes.');
        try { await onSave({ name: name.trim(), kind: 'purchase_lot', payload: result.payload }); } catch (error) { setSaveError(error.message); }
    };
    const input = (unit, key, label, type = 'number') => <label className="text-xs">{label}<input type={type} min={type === 'date' ? start : '0'} max={type === 'date' ? dateAt(start, 90) : undefined}
        step={type === 'number' ? '0.01' : undefined} className={field} value={unit[key]} onChange={event => update(unit.id, { [key]: event.target.value })} /></label>;
    return <section aria-label="Compra por lote" className="space-y-4 text-crm-fg">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-bold"><Truck size={19} />Compra por Lote</h2>
            <span className="rounded-lg bg-sky-500/10 px-2 py-1 text-xs text-sky-300">Caja y stock reales</span></div>
        <p className="text-sm text-crm-fg-muted">Armá una propuesta con referencias de Stock o vehículos por comprar. Los importes y fechas son estimaciones. Guardar un escenario conserva la propuesta.</p>
        <div className={card + ' grid gap-2 sm:grid-cols-3'}>
            <label className="text-xs">Proveedor<input className={field} maxLength={150} value={provider} onChange={setProvider} /></label>
            <label className="text-xs">Ubicación de origen<input className={field} maxLength={150} value={location} onChange={setLocation} /></label>
            <label className="text-xs">Fecha de la propuesta<input type="date" min={source.start} max={source.start} className={field} value={start} onChange={setStart} /></label>
            {start !== source.start && <div className="sm:col-span-3"><p className="mb-2 text-sm text-amber-300">El escenario corresponde a otro corte. Actualizá la fecha y revisá los pagos y cobros estimados.</p>
                <button type="button" className={button} onClick={() => setStart(source.start)}>Usar corte vigente ({date(source.start)})</button></div>}
            <label className="text-xs sm:col-span-2">Unidad de Stock<select className={field} value={stockId} onChange={setStockId}>
                <option value="">Elegir referencia real</option>{stock.filter(unit => !vehicles.some(item => item.sourceId === (unit.sourceId || unit.id))).map(unit => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
            </select></label>
            <div className="flex flex-wrap items-end gap-2"><button type="button" className={button} disabled={!stockId || vehicles.length >= 40} onClick={addStock}>Agregar de Stock</button>
                <button type="button" className={button} disabled={vehicles.length >= 40} onClick={addManual}>Agregar vehículo por comprar</button></div>
            {!stock.length && <p className="text-xs text-crm-fg-muted sm:col-span-3">No hay unidades de Stock disponibles como referencia. Podés cargar los datos de la compra.</p>}
        </div>
        {!vehicles.length && <p className={card + ' text-sm text-crm-fg-muted'}>Agregá una unidad para comenzar la propuesta.</p>}
        {vehicles.map((unit, index) => <fieldset key={unit.id} className={card + ' space-y-3'}>
            <legend className="px-1 text-sm font-semibold">Unidad {index + 1}{unit.sourceId ? ' · referencia de Stock' : ' · compra propuesta'}</legend>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {input(unit, 'name', 'Vehículo', 'text')}
                <label className="text-xs">Moneda de la unidad<select aria-label="Moneda de la unidad" className={field} value={unit.currency} onChange={event => update(unit.id, { currency: event.target.value })}>{currencies.map(currency => <option key={currency}>{currency}</option>)}</select></label>
                {input(unit, 'askedRaw', 'Precio pedido (' + unit.currency + ')')}{input(unit, 'negotiatedRaw', 'Precio negociado (' + unit.currency + ')')}
                {input(unit, 'directRaw', 'Gastos directos (' + unit.currency + ')')}{input(unit, 'ownRaw', 'Participación propia (%)')}{input(unit, 'rotationRaw', 'Rotación estimada (días)')}
                {Object.entries(saleLabels).map(([key, label]) => <label key={key} className="text-xs">Venta {label.toLowerCase()} ({unit.currency})<input type="number" min="0" step="0.01" className={field} value={unit.saleRaw[key]}
                    onChange={event => update(unit.id, { saleRaw: { ...unit.saleRaw, [key]: event.target.value } })} /></label>)}
                {input(unit, 'saleDate', 'Fecha de venta estimada', 'date')}{input(unit, 'collectionDate', 'Fecha de cobro estimada', 'date')}{input(unit, 'receiptRaw', 'Cobro propio estimado (' + unit.currency + ')')}
            </div>
            <p className="text-xs text-crm-fg-muted">El cobro propio debe reflejar el ingreso estimado que corresponde a la agencia, una vez considerada la participación de socios.</p>
            <div className="flex flex-wrap items-center justify-between gap-2"><label className="text-sm"><input type="checkbox" checked={!excluded.includes(unit.id)} onChange={() => setExcluded(items => items.includes(unit.id) ? items.filter(id => id !== unit.id) : [...items, unit.id])} /> Incluir {unit.name || 'unidad ' + (index + 1)} en compra parcial</label>
                <button type="button" className={button} onClick={() => { setVehicles(items => items.filter(item => item.id !== unit.id)); setExcluded(items => items.filter(id => id !== unit.id)); }}>Quitar unidad {index + 1}</button></div>
        </fieldset>)}
        <div className={card + ' space-y-3'}>
            <h3 className="text-sm font-semibold">Condiciones y gastos compartidos</h3>
            <p className="text-xs text-crm-fg-muted">Cada moneda se calcula por separado. Los gastos se reparten entre las unidades de su misma moneda.</p>
            <div className="grid gap-2 sm:grid-cols-2">{currencies.map(currency => <label key={currency} className="text-xs">Descuento global ({currency})<input type="number" min="0" step="0.01" className={field} value={discounts[currency]} onChange={event => setDiscounts(items => ({ ...items, [currency]: event.target.value }))} /></label>)}</div>
            {costs.map((cost, index) => <div key={cost.id} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                <label className="text-xs">Concepto del gasto<input className={field} value={cost.label} maxLength={150} onChange={event => setCosts(items => items.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} /></label>
                <label className="text-xs">Moneda del gasto<select className={field} value={cost.currency} onChange={event => setCosts(items => items.map((item, i) => i === index ? { ...item, currency: event.target.value } : item))}>{currencies.map(currency => <option key={currency}>{currency}</option>)}</select></label>
                <label className="text-xs">Importe compartido<input type="number" min="0" step="0.01" className={field} value={cost.raw} onChange={event => setCosts(items => items.map((item, i) => i === index ? { ...item, raw: event.target.value } : item))} /></label>
                <label className="text-xs">Reparto del gasto<select className={field} value={cost.method} onChange={event => setCosts(items => items.map((item, i) => i === index ? { ...item, method: event.target.value } : item))}><option value="equal">Por unidad</option><option value="value">Proporcional al precio</option></select></label>
                <button type="button" className={button} onClick={() => setCosts(items => items.filter((_, i) => i !== index))}>Quitar gasto</button>
            </div>)}
            <button type="button" className={button} disabled={costs.length >= 40} onClick={() => setCosts(items => [...items, { id: crypto.randomUUID(), label: '', currency: 'ARS', raw: '0', method: 'equal' }])}>Agregar gasto compartido</button>
            <label className="block text-sm"><input type="checkbox" checked={includeObligations} onChange={event => setIncludeObligations(event.target.checked)} /> Incluir compromisos reales del calendario</label>
            {!includeObligations && <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-300"><p className="text-sm font-semibold">Simulación sin compromisos del calendario</p>
                <p className="mt-1 text-sm">El resultado parcial no confirma capacidad de compra.</p></div>}
        </div>
        <div className={card + ' space-y-3'}><h3 className="text-sm font-semibold">Pagos del capital propio</h3>
            <p className="text-xs text-crm-fg-muted">Sin un plan, el capital propio se paga al inicio. Para escalonarlo, distribuí el 100 % en fechas de los próximos 90 días; se calcula por separado para cada moneda y combinación.</p>
            {paymentPlan.map((payment, index) => <div key={index} className="grid gap-2 sm:grid-cols-3">
                <label className="text-xs">Fecha de pago {index + 1}<input type="date" min={start} max={dateAt(start, 90)} className={field} value={payment.date} onChange={event => setPaymentPlan(items => items.map((item, i) => i === index ? { ...item, date: event.target.value } : item))} /></label>
                <label className="text-xs">Porcentaje del pago {index + 1}<input type="number" min="0" max="100" step="0.01" className={field} value={payment.percent} onChange={event => setPaymentPlan(items => items.map((item, i) => i === index ? { ...item, percent: event.target.value } : item))} /></label>
                <button type="button" className={button} onClick={() => setPaymentPlan(items => items.filter((_, i) => i !== index))}>Quitar pago {index + 1}</button>
            </div>)}
            <button type="button" className={button} disabled={paymentPlan.length >= 40} onClick={() => setPaymentPlan(items => [...items, { date: start, percent: items.length ? '0' : '100' }])}>Agregar pago escalonado</button>
        </div>
        {result.error && <p role="alert" className="text-sm text-rose-300">{result.error}</p>}
        {!!result.items?.length && <>
            <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs">Combinación<select className={field} value={active.id} onChange={setComparison}>{result.items.map(item => <option key={item.id} value={item.id}>{item.id === 'full' ? 'Lote completo' : 'Compra parcial'}</option>)}</select></label>
                <label className="text-xs">Venta estimada<select className={field} value={quoteCase} onChange={setQuoteCase}>{Object.entries(saleLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
            {Object.entries(active.currencies).map(([currency, item]) => <div key={currency} className="space-y-3">
                <Numbers entries={[
                    ['Adquisición', money(item.acquisition, currency)], ['Gastos directos y compartidos', money(item.additionalCosts, currency)],
                    ['Inversión total', money(item.landed, currency)], ['Venta estimada', money(item.results[quoteCase]?.sales, currency)],
                    ['Resultado potencial', money(item.results[quoteCase]?.profit, currency)], ['Capital propio', money(item.own, currency)], ['Capital de socios', money(item.partner, currency)],
                    ['Caja inicial', money(item.openingLiquidity, currency)], ['Caja tras pagos del día', money(item.remainingLiquidity, currency)],
                    ['Piso de liquidez', money(item.minimumFloor, currency)], ['Obligaciones previstas', money(item.obligations, currency)],
                    [includeObligations ? 'Capacidad sobre el piso' : 'Margen parcial sin compromisos', money(item.remainingCapacity, currency)], ['Cobros propios estimados', money(item.projectedCollections, currency)],
                    ['Recuperación estimada del capital propio', item.capitalRecoveryDate ? date(item.capitalRecoveryDate) : 'Sin cobros suficientes en 90 días']
                ]} />
                <p role="status" className={'flex items-center gap-2 text-sm font-semibold ' + (item.floorDeficit > 0 ? 'text-amber-300' : '')}>
                    {item.floorDeficit > 0 && <AlertTriangle size={16} />}{item.floorDeficit == null ? 'Liquidez sin confirmar: revisá saldos y piso de Tesorería.' : item.floorDeficit > 0 ? 'Por debajo del piso por ' + money(item.floorDeficit, currency) : includeObligations ? 'Respeta el piso' : 'Los pagos respetan el piso en esta simulación parcial.'}
                </p>
                <p className="text-sm text-crm-fg-muted">Margen sobre costo {percent(item.results[quoteCase]?.marginOnCost)} · sobre venta {percent(item.results[quoteCase]?.marginOnSales)} · Mayor rotación {item.slowestRotation == null ? 'sin estimar' : item.slowestRotation + ' días'}</p>
                <p className="text-xs text-crm-fg-muted">{includeObligations ? 'La capacidad sobre el piso considera pagos y compromisos.' : 'La simulación excluye compromisos del calendario y no confirma capacidad de compra.'} La recuperación depende de los cobros propios estimados que ingresaste.</p>
                <details className={card}><summary className="cursor-pointer text-sm font-semibold">Costo, participación y pagos por unidad</summary>
                    <ul className="mt-2 space-y-1 text-sm">{item.position.map(unit => <li key={unit.id}>{vehicles.find(vehicle => vehicle.id === unit.id)?.name} · costo {money(unit.landed, currency)} · propio {money(unit.own, currency)} · socios {money(unit.partner, currency)}</li>)}</ul>
                    <ul className="mt-2 space-y-1 text-sm">{(result.payload.combinations.find(combination => combination.id === active.id)?.terms[currency]?.payments || [{ date: start, amount: item.own }]).map((payment, index) => <li key={index}>Pago {date(payment.date)} · {money(payment.amount, currency)}</li>)}</ul>
                </details>
                {!!item.collectionProjection?.series?.length && <details className={card + ' overflow-x-auto'}><summary className="cursor-pointer text-sm font-semibold">Proyección con cobros estimados</summary>
                    <table className="mt-2 w-full text-left text-sm"><thead><tr><th scope="col" className="p-2">Fecha</th><th scope="col" className="p-2">Caja con pagos y compromisos</th><th scope="col" className="p-2">Caja con cobros estimados</th></tr></thead>
                        <tbody>{item.collectionProjection.series.map((point, index) => <tr key={point.date} className="border-t border-crm-border"><td className="p-2">{date(point.date)}</td><td className="p-2">{money(item.projection?.series?.[index]?.free, currency)}</td><td className="p-2">{money(point.free, currency)}</td></tr>)}</tbody>
                    </table>
                </details>}
            </div>)}
            {result.items.length > 1 && <div className={card + ' overflow-x-auto'}><table className="w-full whitespace-nowrap text-left text-sm">
                <caption className="mb-2 text-left font-semibold">Comparación de combinaciones</caption><thead><tr>{['Combinación', 'Moneda', 'Inversión', 'Resultado potencial', 'Déficit'].map(label => <th key={label} className="p-2" scope="col">{label}</th>)}</tr></thead>
                <tbody>{result.items.flatMap(item => Object.entries(item.currencies).map(([currency, row]) => <tr key={item.id + currency} className="border-t border-crm-border"><td className="p-2">{item.id === 'full' ? 'Lote completo' : 'Compra parcial'}</td><td className="p-2">{currency}</td><td className="p-2">{money(row.landed, currency)}</td><td className="p-2">{money(row.results[quoteCase]?.profit, currency)}</td><td className="p-2">{money(row.floorDeficit, currency)}</td></tr>))}</tbody>
            </table></div>}
        </>}
        <div className={card + ' space-y-2'}><label className="block text-xs">Nombre del escenario<input maxLength={120} className={field} value={name} onChange={setName} /></label>
            <button type="button" className={button} disabled={saving || !result.payload} onClick={save}>{saving ? 'Guardando…' : 'Guardar escenario'}</button>
            <p className="text-xs text-crm-fg-muted">Guardar conserva una simulación; los saldos se vuelven a consultar al recuperarla.</p>{saveError && <p role="alert" className="text-sm text-rose-300">{saveError}</p>}
        </div>
    </section>;
}

// Accept both controlled input events and programmatic changes from saved scenarios.
function useChange(initial) {
    const [value, setValue] = useState(initial);
    return [value, next => setValue(next?.target ? next.target.value : next)];
}
