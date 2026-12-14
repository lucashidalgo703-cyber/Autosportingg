import { computeCommissionAmount, roundMoney } from './saleCommercial.js';

// This projection is shared by the evidence reader and the owner view.
// Keep the original sales for the normal detail drawer and other CRM screens.
export function commissionHistory(sales, projection) {
    if (!projection) return sales;
    const excluded = new Set(projection.excluded);
    const history = sales.filter(s => !excluded.has(String(s._id))).map(s => {
        const change = projection.changes[String(s._id)];
        if (!change) return s;
        const next = { ...s };
        if (change.share != null) next.commissionShare = change.share;
        if (change.blocked) next.commissionBlocked = true;
        if (change.trades) {
            next.tradeIns = change.trades;
            next.tradeInTotalAmount = change.trades.reduce((sum, t) => sum + t.estimatedValue, 0);
        }
        if (change.expenses != null) next.commissionExpenses = change.expenses;
        return next;
    });
    return history.concat(projection.supplements);
}

export function validRate(rate) {
    const raw = String(rate).trim().replace(',', '.');
    return /^\d+(\.\d+)?$/.test(raw) && Number(raw) > 0 && Number(raw) <= 100 ? Number(raw) : null;
}

export function estimateCommission(sale, basis, rate) {
    if (!['confirmada', 'pendiente_entrega', 'entregada'].includes(sale.status) || !sale.canViewCostAndProfit) return null;
    if (sale.commissionBlocked) return { reason: 'Cambió la operación. Revisar conciliación' };
    const p = sale.profitability;
    if (!(sale.salePrice > 0)) return { reason: p?.missingFields?.includes('purchaseCost') ? 'Faltan precio y costo' : 'Falta precio de venta' };
    if (!p?.calculable || !Number.isFinite(p.profitBeforeCommission) || !['ARS', 'USD'].includes(p.currency)) {
        return { reason: 'Revisar ganancia' };
    }
    const share = basis === 'agency' ? (sale.commissionShare ?? p.agencySharePercentage) : 100;
    if (!Number.isFinite(share) || share < 0 || share > 100) return { reason: 'Revisar participación' };
    if (sale.commissionExpenses != null && (!Number.isFinite(sale.commissionExpenses) || !Number.isFinite(p.acquisitionCost))) return { reason: 'Revisar gastos' };
    const profit = sale.commissionExpenses == null ? p.profitBeforeCommission
        : roundMoney(sale.salePrice - p.acquisitionCost - sale.commissionExpenses);
    if (!Number.isFinite(profit)) return { reason: 'Revisar gastos' };
    const base = roundMoney(profit * share / 100);
    const pct = validRate(rate);
    const amount = pct === null ? null : computeCommissionAmount(Math.max(0, base), pct);
    return { base, share, currency: p.currency, amount };
}

const idOf = value => String(value?._id || value || '');
const plateOf = value => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

const activeSale = sale => ['confirmada', 'pendiente_entrega', 'entregada'].includes(sale.status);

// Fetch collection evidence only for unique resales downstream of an owner's sale.
// Never infer ownership or a link from a name, date, price or license plate.
export function linkedResales(own, history) {
    const byCar = new Map();
    for (const sale of history) {
        const car = idOf(sale.vehicleId);
        if (car && activeSale(sale)) byCar.set(car, byCar.has(car) ? null : sale);
    }
    const queue = own.filter(activeSale);
    const seen = new Set(queue.map(idOf));
    const resales = [];
    for (const sale of queue) {
        for (const trade of sale.tradeIns || []) {
            const next = byCar.get(idOf(trade.linkedStockCarId));
            if (!next || seen.has(idOf(next))) continue;
            seen.add(idOf(next));
            queue.push(next);
            resales.push(next);
        }
    }
    return resales;
}

// Trace stock IDs across sellers and months. A plate match alone cannot prove a resale.
export function commissionContext(sale, history, visited = new Set(), review = null) {
    if (visited.has(sale._id)) return 'Revisar vínculo circular';
    const seen = new Set(visited).add(sale._id);
    const notes = [];
    const trades = sale.tradeIns || [];
    if (!trades.length && sale.tradeInTotalAmount > 0) notes.push('Permuta sin detalle');
    for (const trade of trades) {
        const name = [trade.brand, trade.model].filter(Boolean).join(' ').trim() || 'Permuta';
        const id = idOf(trade.linkedStockCarId);
        const matches = history.filter(s => ['confirmada', 'pendiente_entrega', 'entregada'].includes(s.status)
            && id && idOf(s.vehicleId) === id);
        if (matches.length === 1) {
            const next = commissionContext(matches[0], history, seen, review);
            const status = review?.linkedCollections?.[idOf(matches[0])];
            const detail = status === 'collected' ? ' · diferencia respaldada'
                : status === 'pending' ? ' · cuotas pendientes'
                : status || !next ? ' · verificar cobro' : '';
            notes.push(name + ' vendido' + detail + (next ? ' → ' + next : ''));
        } else {
            const plate = plateOf(trade.plate);
            const alternative = plate.length >= 6 && history.some(s => s.status !== 'cancelada'
                && plateOf(s.vehicleId?.plateOrVin) === plate && idOf(s.vehicleId) !== id);
            const state = matches.length > 1 ? 'revisar ventas' : alternative ? 'misma patente en otra ficha'
                : id ? 'sin reventa vinculada' : 'sin vínculo de stock';
            notes.push(name + ' · ' + state);
        }
    }
    if (sale.installmentsCount > 0) notes.push('Financiada');
    return notes.join(' · ');
}

// A trade-in with several branches stays open until each branch has one
// identified resale and its cash difference is backed or reconciled.
export function cycleCollected(sale, history, review, visited = new Set()) {
    const key = String(sale._id);
    const evidence = review?.rows?.[key];
    if (visited.has(key) || sale.commissionBlocked || !activeSale(sale)) return false;
    if (evidence) {
        if (evidence.pending || evidence.manual || evidence.refunded) return false;
        if (!evidence.confirmed && (evidence.expected == null || evidence.expected < 0 ||
            evidence.gap !== 0 || evidence.unlinkedDeposit !== 0 || evidence.warnings.length)) return false;
    } else if (review?.linkedCollections?.[key] !== 'collected') return false;
    const trades = sale.tradeIns || [];
    if (!trades.length) return !sale.tradeInTotalAmount && sale.paymentMethod !== 'permuta';
    if (!sale.tradeInTotalAmount) return false;
    const seen = new Set(visited).add(key);
    const ids = trades.map(t => idOf(t.linkedStockCarId));
    if (new Set(ids).size !== ids.length) return false;
    return ids.every(id => {
        if (!id) return false;
        const matches = history.filter(s => ['confirmada', 'pendiente_entrega', 'entregada'].includes(s.status)
            && idOf(s.vehicleId) === id);
        return matches.length === 1 && cycleCollected(matches[0], history, review, seen);
    });
}

export function commissionPayments(review) {
    const seen = new Set();
    return [...(review?.advances || []), ...(review?.payouts || [])].filter(payment => {
        const key = idOf(payment.transactionId);
        if (!key || seen.has(key) || !(Number.isFinite(payment.amount) && payment.amount > 0)
            || !['ARS', 'USD'].includes(payment.currency)) return false;
        seen.add(key);
        return true;
    });
}

export function commissionSummary(sales, basis, rate, history = sales, review = null) {
    const rows = new Map();
    const totals = {};
    const groups = {};
    let missing = 0;
    for (const sale of sales) {
        if (Object.hasOwn(review?.linkedCollections || {}, idOf(sale))) continue;
        const row = estimateCommission(sale, basis, rate);
        if (!row || rows.has(sale._id)) continue;
        const evidence = review?.rows?.[sale._id];
        const context = commissionContext(sale, history, new Set(), review);
        let group = 'Cobro respaldado';
        if (row.reason || !evidence) group = 'Sin validar';
        else if (sale.tradeIns?.length || sale.tradeInTotalAmount > 0 || sale.paymentMethod === 'permuta') {
            group = cycleCollected(sale, history, review) ? 'Permuta cobrada' : 'Permuta en revisión';
        }
        else if (evidence.pending || evidence.manual) group = 'Cuotas en revisión';
        else if (!evidence.confirmed && evidence.warnings.length) group = 'Otras revisiones';
        rows.set(sale._id, { ...row, evidence, group, context });
        if (row.amount == null) missing++;
        else {
            totals[row.currency] = roundMoney((totals[row.currency] || 0) + row.amount);
            const bucket = groups[group] ??= {};
            bucket[row.currency] = roundMoney((bucket[row.currency] || 0) + row.amount);
        }
    }
    // Advances are global. Never subtract them from a filtered subset or
    // spread one payment over several sales or across different currencies.
    const afterAdvances = {};
    const fullHistory = review?.rows && Object.keys(review.rows).length === rows.size &&
        [...rows.keys()].every(key => Object.hasOwn(review.rows, key));
    const payments = commissionPayments(review);
    const complete = !!fullHistory && !missing && !review.incomplete;
    if (complete) {
        for (const { currency, amount } of payments) {
            if (!Number.isFinite(totals[currency])) continue;
            afterAdvances[currency] = roundMoney((afterAdvances[currency] ?? totals[currency]) - amount);
        }
    }
    const allocation = {};
    if (complete) for (const [currency, gross] of Object.entries(totals)) {
        const net = afterAdvances[currency] ?? gross;
        const collected = roundMoney((groups['Cobro respaldado']?.[currency] ?? 0) + (groups['Permuta cobrada']?.[currency] ?? 0));
        // A payment assigned to a sale under review reduces that sale first.
        // Only the unassigned part is applied against the backed balance.
        const paidBySale = new Map();
        for (const p of payments) {
            if (p.currency !== currency) continue;
            for (const line of p.lines || []) {
                paidBySale.set(line.saleId, roundMoney((paidBySale.get(line.saleId) || 0) + line.amount));
            }
        }
        let paidWaiting = 0;
        for (const [key, paid] of paidBySale) {
            const row = rows.get(key);
            if (row?.currency === currency && !['Cobro respaldado', 'Permuta cobrada'].includes(row.group)) {
                paidWaiting += Math.min(paid, row.amount);
            }
        }
        const backed = Math.max(0, Math.min(net, roundMoney(collected - (gross - net) + paidWaiting)));
        allocation[currency] = { backed, waiting: Math.max(0, roundMoney(net - backed)) };
    }
    return { rows, totals, groups, missing, afterAdvances, allocation, complete, payments };
}
