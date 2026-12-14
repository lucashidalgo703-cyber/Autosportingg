import { convertSaleAmount, roundMoney } from './saleCommercial.js';

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
const monthLabel = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

// Older date-only fields were saved as UTC midnight. Preserve the entered
// calendar day in those fields, and use the Argentine business day for instants.
export function businessDay(value, dateField = false) {
    if (!value) return '';
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    const iso = date.toISOString();
    if ((dateField || /^\d{4}-\d\d-\d\d$/.test(String(value))) && iso.endsWith('T00:00:00.000Z')) return iso.slice(0, 10);
    return calendar.format(date);
}

export const saleDay = sale => sale.commissionOnly ? '' : businessDay(sale.saleDate || sale.createdAt, !!sale.saleDate);
export const displayDay = day => day ? day.split('-').reverse().join('/') : 'Fecha pendiente';
export function monthTitle(month) {
    if (!month) return 'Todo el histórico';
    const label = monthLabel.format(new Date(month + '-01T12:00:00Z'));
    return label.charAt(0).toUpperCase() + label.slice(1);
}

export function matchesPeriod(day, filters) {
    if (!day) return !filters.month && !filters.dateFrom && !filters.dateTo;
    return (!filters.month || day.slice(0, 7) === filters.month) &&
        (!filters.dateFrom || day >= filters.dateFrom) && (!filters.dateTo || day <= filters.dateTo);
}

const newPeriod = () => ({
    sold: 0, closed: 0, active: 0, reservations: 0, unpriced: 0, converted: 0, undated: 0,
    earned: 0, backed: 0, waiting: 0, paid: 0, payments: [], missing: 0, foreign: false
});

// The dashboard follows the period. Search, status and simulation only refine
// the detail below it. A dated withdrawal can occur in a month with no sales.
export function salesPerformance(sales, reservations, summary, month = '', now = new Date()) {
    const all = newPeriod();
    const months = new Map();
    const current = businessDay(now).slice(0, 7);
    const getMonth = key => {
        if (!months.has(key)) months.set(key, newPeriod());
        return months.get(key);
    };
    const buckets = day => day ? [all, getMonth(day.slice(0, 7))] : [all];
    const seen = new Set();
    for (const sale of sales) {
        if (!sale._id || seen.has(String(sale._id)) || !['entregada', 'confirmada', 'pendiente_entrega'].includes(sale.status)) continue;
        seen.add(String(sale._id));
        const day = saleDay(sale);
        const row = summary?.rows.get(sale._id);
        for (const period of buckets(day)) {
            if (sale.status === 'entregada') {
                period.closed++;
                if (!day) period.undated++;
                const amount = convertSaleAmount(sale.salePrice, sale.saleCurrency, 'ARS', sale.exchangeRate);
                if (!(amount > 0)) period.unpriced++;
                else {
                    period.sold = roundMoney(period.sold + roundMoney(amount));
                    if (sale.saleCurrency === 'USD') period.converted++;
                }
            } else period.active++;
            if (!summary) continue;
            if (row?.amount == null) { period.missing++; continue; }
            if (row.currency !== 'ARS') { period.foreign = true; continue; }
            period.earned = roundMoney(period.earned + row.amount);
            const group = ['Cobro respaldado', 'Permuta cobrada'].includes(row.group) ? 'backed' : 'waiting';
            period[group] = roundMoney(period[group] + row.amount);
        }
    }
    for (const reservation of reservations || []) {
        if (!['activa', 'pendiente'].includes(reservation.status)) continue;
        for (const period of buckets(businessDay(reservation.createdAt))) period.reservations++;
    }
    for (const payment of summary?.payments || []) {
        const day = businessDay(payment.date, true);
        for (const period of buckets(day)) {
            if (payment.currency !== 'ARS') { period.foreign = true; continue; }
            period.paid = roundMoney(period.paid + payment.amount);
            period.payments.push({ ...payment, day });
        }
    }

    getMonth(current);
    if (month) getMonth(month);
    // Include quiet months between the first sale and today, even when the
    // only event in a month was a payment or there was no activity at all.
    const start = [...months.keys()].sort()[0];
    for (let year = Number(current.slice(0, 4)); year >= Number(start.slice(0, 4)); year--) {
        for (let i = 1; i <= 12; i++) {
            const key = year + '-' + String(i).padStart(2, '0');
            if (key >= start && key <= current) getMonth(key);
        }
    }
    const options = [...months.keys()].sort().reverse();
    const selected = month ? months.get(month) : all;
    const net = summary?.complete && !all.missing ? roundMoney(all.earned - all.paid) : null;
    const balance = net == null ? null : { net, ...(summary.allocation.ARS || { backed: 0, waiting: 0 }) };
    return { all, selected, current, options, months, balance };
}
