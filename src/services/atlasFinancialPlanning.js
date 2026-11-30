import { operationResult, shareOf, sum } from './financialPilotEngine.js';
import { projectLiquidity } from './financialPilotLiquidity.js';

const currencies = ['ARS', 'USD'];
const horizons = [7, 15, 30, 60, 90];
const statuses = ['previsto', 'pendiente', 'confirmado', 'parcial', 'pagado', 'cobrado', 'vencido', 'reprogramado', 'anulado'];
const dayMs = 86400000;
const assert = (condition, message) => { if (!condition) throw new RangeError(message); };
const money = value => Number.isSafeInteger(value) && value >= 0 && value <= 1e14;
const validId = value => typeof value === 'string' && /^[\w.:/-]{1,120}$/.test(value);
const timestamp = date => {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
    const instant = Date.parse(date + 'T12:00:00Z');
    return Number.isFinite(instant) && new Date(instant).toISOString().slice(0, 10) === date ? instant : NaN;
};
const dayOf = (start, date) => (timestamp(date) - timestamp(start)) / dayMs;

// Inputs come from a normalized snapshot. Settled amounts must already be matched to active movements.
// Null usable cash remains unknown even when future collections are confirmed.
export function atlasFinancialCalendar({ start, horizon, scenario = 'base', balances, events, incomeDelay = 0, extraExpenses = [] }) {
    assert(Number.isFinite(timestamp(start)) && horizons.includes(horizon), 'Fecha u horizonte inválido.');
    assert(['confirmed', 'base', 'stress'].includes(scenario), 'Escenario inválido.');
    assert(Number.isInteger(incomeDelay) && incomeDelay >= 0 && incomeDelay <= 90, 'Demora de cobranza inválida.');
    assert(Array.isArray(events) && events.length <= 3000 && Array.isArray(extraExpenses) && extraExpenses.length <= 100, 'Número de eventos inválido.');
    const normalized = [];
    const seen = new Set();
    const movements = new Set();
    const extras = scenario === 'stress' ? extraExpenses : [];
    for (const event of [...events, ...extras.map(item => ({ ...item, direction: 'out', status: 'confirmado' }))]) {
        assert(validId(event?.id) && validId(event.sourceId) && currencies.includes(event.currency) && ['in', 'out'].includes(event.direction) &&
            statuses.includes(event.status) && money(event.amount) && Number.isFinite(timestamp(event.date)), 'Evento sin fuente, moneda o importe válido.');
        assert(!seen.has(event.id), 'Evento duplicado: ' + event.id);
        seen.add(event.id);
        const settled = event.settled || [];
        assert(Array.isArray(settled), 'Evidencia de liquidación inválida.');
        for (const payment of settled) {
            assert(validId(payment?.movementId) && money(payment.amount) && Number.isFinite(timestamp(payment.date)) &&
                timestamp(payment.date) <= timestamp(start) && !movements.has(payment.movementId), 'Movimiento repetido o sin fecha válida de corte.');
            movements.add(payment.movementId);
        }
        const settledAmount = sum(settled.map(item => item.amount));
        assert(settledAmount <= event.amount, 'El pago excede el importe previsto.');
        const remaining = event.amount - settledAmount;
        const unverified = ['pagado', 'cobrado'].includes(event.status) && remaining > 0;
        const cashStatus = event.status === 'anulado' ? 'anulado' : unverified ? 'requiere_conciliacion'
            : remaining === 0 && settledAmount > 0 ? (event.direction === 'in' ? 'cobrado' : 'pagado')
                : settledAmount > 0 ? (event.direction === 'in' ? 'parcialmente_cobrado' : 'parcialmente_pagado') : event.status;
        const included = !['anulado', 'requiere_conciliacion'].includes(cashStatus) && remaining > 0 &&
            (scenario !== 'confirmed' || event.status === 'confirmado' || (event.direction === 'out' && event.committed === true));
        normalized.push({ id: event.id, sourceId: event.sourceId, currency: event.currency, date: event.date,
            direction: event.direction, amount: event.amount, settledAmount, remaining, status: cashStatus, included });
    }
    return {
        start, scenario, horizon, events: normalized,
        currencies: Object.fromEntries(currencies.map(currency => {
            const balance = balances?.[currency];
            const usable = balance?.usable ?? null;
            const floor = balance?.floor ?? null;
            assert(usable === null || Number.isSafeInteger(usable), 'Saldo inicial inválido.');
            assert(floor === null || money(floor), 'Piso de caja inválido.');
            const pending = normalized.filter(event => event.currency === currency);
            if (floor === null || pending.some(event => event.status === 'requiere_conciliacion')) {
                return [currency, { quality: 'not_calculable', usable, floor, series: [],
                    alerts: [{ code: floor === null ? 'floor_missing' : 'unverified_settlement' }] }];
            }
            const flows = pending.filter(event => event.included).map(event => {
                const day = Math.max(0, dayOf(start, event.date));
                return { id: event.id, currency, day, amount: event.direction === 'in' ? event.remaining : -event.remaining,
                    ...(scenario === 'stress' && event.direction === 'in' ? { adverseDay: day + incomeDelay } : {}) };
            });
            const restrictions = Object.fromEntries(Object.entries(balance?.restrictions || {}).map(([id, amount]) => {
                assert(validId(id) && money(amount), 'Reserva inválida.');
                return [id, amount];
            }));
            return [currency, { usable, ...projectLiquidity({ start, horizon, usable, floor, currency, flows, restrictions, scenario }) }];
        }))
    };
}

function allocate(total, weights) {
    assert(money(total) && weights.every(money), 'Reparto inválido.');
    const denominator = BigInt(sum(weights));
    if (!total) return weights.map(() => 0);
    assert(denominator > 0n, 'No hay base para distribuir el importe.');
    const parts = weights.map((weight, index) => {
        const numerator = BigInt(total) * BigInt(weight);
        return { index, value: Number(numerator / denominator), remainder: numerator % denominator };
    });
    const leftover = total - sum(parts.map(part => part.value));
    parts.sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
    for (let index = 0; index < leftover; index++) parts[index].value++;
    return parts.sort((a, b) => a.index - b.index).map(part => part.value);
}

export function simulatePurchaseLot({ vehicles, combinations, balances, start, obligations = [] }) {
    assert(Array.isArray(vehicles) && vehicles.length > 0 && vehicles.length <= 40 && Array.isArray(combinations) &&
        combinations.length > 0 && combinations.length <= 20, 'Ingresá unidades y combinaciones válidas.');
    const byId = new Map();
    for (const unit of vehicles) {
        assert(validId(unit?.id) && !byId.has(unit.id) && currencies.includes(unit.currency) &&
            money(unit.asked) && unit.asked > 0 && money(unit.negotiated) && unit.negotiated > 0 && unit.negotiated <= unit.asked &&
            money(unit.directCosts) && Number.isInteger(unit.ownBasisPoints) && unit.ownBasisPoints >= 0 && unit.ownBasisPoints <= 10000 &&
            (unit.rotation == null || Number.isInteger(unit.rotation) && unit.rotation > 0), 'Unidad inválida o repetida.');
        for (const setting of ['conservative', 'base', 'favorable']) {
            assert(unit.sale?.[setting] == null || money(unit.sale[setting]), 'Valor de venta estimado inválido.');
        }
        byId.set(unit.id, unit);
    }
    return combinations.map(combination => {
        assert(validId(combination?.id) && Array.isArray(combination.unitIds) && combination.unitIds.length &&
            new Set(combination.unitIds).size === combination.unitIds.length, 'Combinación inválida.');
        const selected = combination.unitIds.map(id => byId.get(id));
        assert(selected.every(Boolean), 'La combinación contiene una unidad desconocida.');
        const budgets = {};
        for (const currency of currencies) {
            const units = selected.filter(unit => unit.currency === currency);
            if (!units.length) continue;
            const terms = combination.terms?.[currency] || {};
            const negotiated = sum(units.map(unit => unit.negotiated));
            assert(terms.fixedPrice == null || (money(terms.fixedPrice) && terms.discount == null), 'Usá descuento global o precio cerrado.');
            const discount = terms.fixedPrice == null ? terms.discount ?? 0 : negotiated - terms.fixedPrice;
            assert(money(discount) && discount < negotiated, 'Descuento global inválido.');
            const discounts = allocate(discount, units.map(unit => unit.negotiated));
            const netPrices = units.map((unit, index) => unit.negotiated - discounts[index]);
            assert(Array.isArray(terms.sharedCosts ?? []) && (terms.sharedCosts || []).length <= 40, 'Gastos compartidos inválidos.');
            const allocations = (terms.sharedCosts || []).map(cost => {
                assert(money(cost.amount), 'Gasto compartido inválido.');
                if (['equal', 'value'].includes(cost.method)) return allocate(cost.amount, cost.method === 'equal' ? units.map(() => 1) : netPrices);
                assert(['individual', 'custom'].includes(cost.method), 'Método de asignación inválido.');
                const shares = units.map(unit => cost.allocations?.[unit.id] ?? 0);
                assert(Object.keys(cost.allocations || {}).every(id => units.some(unit => unit.id === id)) &&
                    shares.every(money) && sum(shares) === cost.amount &&
                    (cost.method !== 'individual' || shares.filter(Boolean).length === 1), 'La imputación debe sumar exactamente el gasto.');
                return shares;
            });
            const position = units.map((unit, index) => {
                const landed = sum([netPrices[index], unit.directCosts, ...allocations.map(allocation => allocation[index])]);
                const own = shareOf(landed, unit.ownBasisPoints);
                return { id: unit.id, acquisition: netPrices[index], landed, own, partner: landed - own, rotation: unit.rotation ?? null,
                    estimatedProfit: unit.sale?.base == null ? null : operationResult(unit.sale.base, netPrices[index], landed - netPrices[index]).contribution };
            });
            const acquisition = sum(netPrices), landed = sum(position.map(item => item.landed)), own = sum(position.map(item => item.own));
            const payments = terms.payments || [{ date: start, amount: own }];
            assert(Array.isArray(payments) && payments.length <= 40 && payments.every(item => money(item.amount) && dayOf(start, item.date) >= 0 &&
                dayOf(start, item.date) <= 90) && sum(payments.map(item => item.amount)) === own, 'El plan de pagos debe cubrir exactamente el capital propio.');
            const receipts = terms.receipts || [];
            assert(Array.isArray(receipts) && receipts.length <= 100 && receipts.every(item => money(item.amount) && item.amount > 0 &&
                dayOf(start, item.date) >= 0 && dayOf(start, item.date) <= 90 && (!item.currency || item.currency === currency)),
            'Cada cobro propio estimado requiere importe positivo, moneda compatible y fecha dentro de 90 días.');
            const committedEvents = [...obligations.filter(item => item.currency === currency && item.direction === 'out'),
                    ...payments.map((payment, index) => ({ id: 'lot:' + combination.id + ':' + currency + ':' + index,
                        sourceId: combination.id, currency, direction: 'out', status: 'confirmado',
                        amount: payment.amount, date: payment.date }))];
            // Capacity never depends on estimated sales. A separate hypothetical
            // projection shows the effect of explicitly entered own collections.
            const forecast = atlasFinancialCalendar({ start, horizon: 90, scenario: 'confirmed', balances, events: committedEvents }).currencies[currency];
            const collectionProjection = receipts.length ? atlasFinancialCalendar({ start, horizon: 90, scenario: 'base', balances,
                events: [...committedEvents,
                    ...receipts.map((receipt, index) => ({ id: 'receipt:' + combination.id + ':' + currency + ':' + index,
                        sourceId: combination.id, currency, direction: 'in', status: 'previsto', amount: receipt.amount, date: receipt.date }))] }).currencies[currency] : null;
            let collected = 0;
            const capitalRecoveryDate = own === 0 ? start : [...receipts].sort((a, b) => a.date.localeCompare(b.date))
                .find(receipt => { collected = sum([collected, receipt.amount]); return collected >= own; })?.date || null;
            const results = Object.fromEntries(['conservative', 'base', 'favorable'].map(key => {
                if (!units.every(unit => unit.sale?.[key] != null)) return [key, null];
                const sales = sum(units.map(unit => unit.sale[key]));
                const result = operationResult(sales, acquisition, landed - acquisition);
                return [key, { sales, profit: result.contribution,
                    marginOnCost: landed > 0 ? result.contribution / landed : null, marginOnSales: sales > 0 ? result.contribution / sales : null }];
            }));
            budgets[currency] = { position, acquisition, additionalCosts: landed - acquisition, landed, own, partner: landed - own,
                results, openingLiquidity: forecast.usable, remainingLiquidity: forecast.series[0]?.free ?? null,
                obligations: sum(obligations.filter(item => item.currency === currency && item.direction === 'out' && item.status !== 'anulado')
                    .map(item => item.amount - sum((item.settled || []).map(payment => payment.amount)))),
                minimumFloor: forecast.floor, floorDeficit: forecast.gap ?? null, remainingCapacity: forecast.capacity ?? null,
                projectedCollections: sum(receipts.map(receipt => receipt.amount)), capitalRecoveryDate,
                projection: forecast, collectionProjection: collectionProjection ? { ...collectionProjection, estimated: true } : null,
                slowestRotation: units.every(unit => unit.rotation != null) ? Math.max(...units.map(unit => unit.rotation)) : null };
        }
        return { id: combination.id, currencies: budgets };
    });
}
