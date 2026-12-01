const dayMs = 86_400_000;
export const currencies = ['ARS', 'USD'];
const zero = () => ({ ARS: 0, USD: 0 });
const round = value => Math.round(value * 100) / 100;
export const localDate = date => new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date(date));
export const datePlus = (date, days) => new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / dayMs;

// Business dates stored as UTC midnight already encode the calendar day.
export function storedDate(value) {
    const date = new Date(value);
    return date.toISOString().endsWith('T00:00:00.000Z') ? date.toISOString().slice(0, 10) : localDate(date);
}

export function purchaseDecisionContext(dashboard, installments, today) {
    const available = Object.fromEntries(currencies.map(c => [c, Number(dashboard.planning['availableToBuy' + c] || 0)]));
    const ownCash = Object.fromEntries(currencies.map(c => {
        const row = dashboard.summary.byCurrency[c];
        return [c, round(row.saldoReal - row.fondosDeTerceros)];
    }));
    const payments = dashboard.planning.decisionPayments;
    const receivables = installments.filter(row => row.amount > 0);
    const due = zero();
    const pending = zero();
    for (const row of payments) if (row.date <= datePlus(today, 30)) due[row.currency] += row.amount;
    for (const row of receivables) pending[row.currency] += row.amount;
    return { today, available, ownCash, payments, receivables, due, pending, missing: dashboard.planning.decisionMissing };
}

function number(value, label, min = 0, max = 1e12) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
        throw new RangeError(label + ' inválido.');
    }
    return value;
}

function validDate(value, label) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value)) || datePlus(value, 0) !== value) throw new RangeError(label + ' inválida.');
    return value;
}

export function simulatePurchaseDecision(input, context) {
    const { today } = context;
    const horizon = number(input.days, 'Plazo', 1, 365);
    if (!Number.isInteger(horizon)) throw new RangeError('El plazo debe expresarse en días enteros.');
    const end = datePlus(today, horizon);
    const floor = Object.fromEntries(currencies.map(c => [c, number(input.floor?.[c], 'Piso ' + c)]));
    const rate = number(input.rate, 'Tasa del fondo', 0, 1000) / 100;
    const rateDate = validDate(input.rateDate, 'Fecha de tasa');
    if (rateDate > today || !['TNA', 'TEA'].includes(input.rateType) || !currencies.includes(input.fundCurrency)) {
        throw new RangeError('Revisá moneda, tipo y fecha de la tasa.');
    }
    if (!Array.isArray(input.cars) || input.cars.length !== 2) throw new RangeError('Ingresá dos unidades para comparar.');
    const missing = [...context.missing];
    const cars = input.cars.map((car, index) => {
        const label = 'Unidad ' + (index + 1);
        if (!car || !currencies.includes(car.currency)) throw new RangeError('Moneda inválida para ' + label);
        const fields = { price: 'precio de compra', transport: 'traslado', prep: 'preparación',
            other: 'otros gastos', commission: 'comisión', sale: 'precio de reventa', days: 'días al cobro' };
        const values = Object.fromEntries(Object.entries(fields).map(([key, name]) => {
            if (car[key] == null) {
                missing.push(label + ': ' + name);
                return [key, 0];
            }
            return [key, number(car[key], label + ': ' + name, ['price', 'sale'].includes(key) ? 0.01 : 0, key === 'days' ? 730 : 1e12)];
        }));
        if (!Number.isInteger(values.days)) throw new RangeError(label + ': ingresá días enteros.');
        return { ...values, currency: car.currency, label, cost: round(values.price + values.transport + values.prep + values.other) };
    });
    if (cars.some(car => car.sale > 0 && car.commission > round(car.sale * 0.95))) {
        throw new RangeError('La comisión supera la reventa en el escenario de estrés.');
    }
    const missingByCount = count => missing.filter(item => !item.startsWith('Unidad ') ||
        (count > 0 && item.startsWith('Unidad 1:')) || (count > 1 && item.startsWith('Unidad 2:')));
    const fx = input.fx?.amount ? {
        amount: number(input.fx.amount, 'USD a convertir', 0.01),
        rate: number(input.fx.rate, 'Cotización', 0.01),
        date: validDate(input.fx.date, 'Fecha de cotización')
    } : null;
    if (fx?.date > today) throw new RangeError('La fecha de cotización es futura.');
    let collection = null;
    if (input.collection?.id) {
        const hypothetical = input.collection.id === 'hypothetical';
        const date = validDate(input.collection.date, 'Fecha estimada de cobro');
        if (date <= today || date > end) throw new RangeError('El cobro debe quedar después de hoy y dentro del plazo.');
        if (hypothetical) {
            const { label, currency } = input.collection;
            if (typeof label !== 'string' || !label.trim() || label.length > 100 || !currencies.includes(currency)) {
                throw new RangeError('Identificá la venta estimada y su moneda.');
            }
            collection = { label: label.trim(), currency, hypothetical: true, date,
                amount: number(input.collection.amount, 'Importe esperado', 0.01) };
        } else {
            const pending = context.receivables.find(row => row.id === input.collection.id);
            if (!pending?.available) throw new RangeError('Elegí un cobro con fondos propios identificados.');
            collection = { ...pending, date, amount: number(input.collection.amount, 'Importe esperado', 0.01, pending.available) };
        }
    }
    const payments = context.payments.filter(row => row.date <= datePlus(today, Math.max(30, horizon)));
    const reserved = zero();
    for (const row of payments) reserved[row.currency] += row.amount;
    const opening = Object.fromEntries(currencies.map(c => [c, Math.min(context.available[c], context.ownCash[c] - reserved[c])]));
    const cases = [
        { title: 'Base', discount: 1, delay: 0 },
        { title: 'Reventa 5% menor', discount: 0.95, delay: 0 },
        { title: 'Cobro 30 días después', discount: 1, delay: 30 },
        { title: 'Reventa 5% menor y cobro 30 días después', discount: 0.95, delay: 30 },
        { title: 'Solo se cobra la primera unidad', discount: 1, delay: 0, onlyFirst: true }
    ];

    function scenario(trigger, count, stress) {
        const purchaseDate = trigger?.date || today;
        const cash = { ...opening };
        const remainingPayments = { ...reserved };
        const minimum = Object.fromEntries(currencies.map(c => [c, { amount: round(cash[c]), date: today }]));
        const beforeCollections = Object.fromEntries(currencies.map(c => [c, round(cash[c] + reserved[c])]));
        let firstCarCollection = false;
        const proceeds = zero();
        const invested = zero();
        const events = payments.map(row => ({ ...row, date: row.date < today ? today : row.date, kind: 0 }));
        if (trigger) events.push({ ...trigger, kind: 1 });
        events.push({ date: purchaseDate, kind: 2 });
        const units = cars.slice(0, count).map((car, index) => {
            const date = datePlus(purchaseDate, car.days + stress.delay);
            const sale = round(car.sale * stress.discount);
            const margin = round(sale - car.commission - car.cost);
            const collected = date <= end && !(stress.onlyFirst && index === 1);
            if (collected) events.push({ date, currency: car.currency, amount: sale - car.commission, kind: 3 });
            else invested[car.currency] += car.cost;
            return { currency: car.currency, date, sale, margin, collected, cost: car.cost };
        });
        events.sort((a, b) => a.date.localeCompare(b.date) || a.kind - b.kind);
        let afterPurchase = { ...cash };
        let purchasePriceCap = zero();
        const firstBreach = Object.fromEntries(currencies.map(c => [c, cash[c] < floor[c] ? today : null]));
        let lastDate = today;
        let fundReturn = 0;
        const accrue = date => {
            const days = daysBetween(lastDate, date);
            const principal = Math.max(0, cash[input.fundCurrency] - floor[input.fundCurrency]);
            fundReturn += principal * (input.rateType === 'TNA' ? rate * days / 365 : (1 + rate) ** (days / 365) - 1);
            lastDate = date;
        };
        let paymentShortfall = false;
        for (const event of events) {
            if (event.date <= end) accrue(event.date);
            const c = event.currency;
            if (event.kind === 0) {
                remainingPayments[c] -= event.amount;
                if (cash[c] + remainingPayments[c] < -0.005) paymentShortfall = true;
            } else if (event.kind === 1) {
                cash[c] += event.amount;
            } else if (event.kind === 2) {
                if (fx && count) {
                    cash.USD -= fx.amount;
                    cash.ARS += round(fx.amount * fx.rate);
                }
                for (const car of cars.slice(0, count)) cash[car.currency] -= car.cost;
                purchasePriceCap = Object.fromEntries(currencies.map(currency => [currency, round(Math.max(0,
                    cash[currency] - floor[currency] + cars.slice(0, count).filter(car => car.currency === currency)
                        .reduce((total, car) => total + car.price, 0)
                ))]));
                afterPurchase = Object.fromEntries(currencies.map(currency => [currency, round(cash[currency] + remainingPayments[currency])]));
            } else {
                firstCarCollection = true;
                cash[c] += event.amount;
                proceeds[c] += event.amount;
            }
            for (const currency of currencies) {
                const amount = round(cash[currency] + remainingPayments[currency]);
                if (!firstCarCollection) beforeCollections[currency] = Math.min(
                    beforeCollections[currency], amount);
                if (!firstBreach[currency] && cash[currency] < floor[currency] - 0.005) firstBreach[currency] = event.date;
                if (cash[currency] < minimum[currency].amount - 0.005) {
                    minimum[currency] = { amount: round(cash[currency]), date: event.date };
                }
            }
        }
        if (lastDate < end) accrue(end);
        const gaps = Object.fromEntries(currencies.map(c => [c, round(Math.max(0, floor[c] - minimum[c].amount))]));
        return { count, purchaseDate, units, afterPurchase, beforeCollections, minimum, gaps, firstBreach, purchasePriceCap, proceeds, invested,
            fundReturn: round(fundReturn), paymentShortfall, eligible: !paymentShortfall && currencies.every(c => gaps[c] === 0),
            missing: missingByCount(count) };
    }

    const timings = [null, ...(collection ? [collection] : [])].map(trigger => ({
        collection: trigger,
        comparisons: cases.map(stress => ({ title: stress.title,
            options: [0, 1, 2].map(count => scenario(trigger, count, stress)) }))
    }));
    for (const timing of timings) {
        const [wait, one, two] = timing.comparisons[0].options;
        const combinedStress = timing.comparisons.find(row => row.title.includes(' y cobro')).options;
        let best = wait;
        let bestValue = Object.fromEntries(currencies.map(c => [c, c === input.fundCurrency ? wait.fundReturn : 0]));
        for (const option of [one, two]) {
            if (!option.eligible || option.missing.length || !combinedStress[option.count].eligible) continue;
            const value = Object.fromEntries(currencies.map(c => [c, round(
                option.units.filter(unit => unit.collected && unit.currency === c).reduce((total, unit) => total + unit.margin, 0)
                + (c === input.fundCurrency ? option.fundReturn : 0)
            )]));
            if (currencies.every(c => value[c] >= bestValue[c]) && currencies.some(c => value[c] > bestValue[c])) {
                best = option;
                bestValue = value;
            }
        }
        timing.recommendation = best.count;
    }
    const crossesNewYear = today.slice(0, 4) !== end.slice(0, 4);
    return { today, end, timings, reserved, crossesNewYear, rateDate, fx };
}

export function buildDecisionPayments({ pending, paid, rules, today }) {
    const transactionDate = row => row.dueDate || row.date ? storedDate(row.dueDate || row.date) : today;
    const payments = pending.map(row => ({ date: transactionDate(row), currency: row.currency === 'USD' ? 'USD' : 'ARS',
        amount: Number(row.amount), description: row.description || row.concept || row.category || 'Gasto pendiente' }));
    const covered = new Map();
    const key = (date, currency, category) => [date.slice(0, 7), currency, String(category || '').trim().toLowerCase()].join('|');
    for (const row of [...pending, ...paid]) {
        const id = key(transactionDate(row), row.currency === 'USD' ? 'USD' : 'ARS', row.category);
        covered.set(id, (covered.get(id) || 0) + Number(row.amount || 0));
    }
    const month = new Date(today.slice(0, 7) + '-01T00:00:00Z');
    for (let offset = 0; offset <= 12; offset++, month.setUTCMonth(month.getUTCMonth() + 1)) {
        const monthEnd = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
        for (const rule of rules) {
            const date = datePlus(month.toISOString().slice(0, 10), Math.min(monthEnd, rule.dayOfMonth) - 1);
            const currency = rule.currency === 'USD' ? 'USD' : 'ARS';
            const id = key(date, currency, rule.category);
            const used = Math.min(covered.get(id) || 0, rule.amount);
            covered.set(id, (covered.get(id) || 0) - used);
            if (rule.amount > used) payments.push({ date, currency, amount: round(rule.amount - used), description: rule.name });
        }
    }
    return payments.filter(row => row.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
}
