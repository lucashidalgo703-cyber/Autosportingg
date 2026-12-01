import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDecisionPayments, simulatePurchaseDecision } from '../src/services/purchaseDecision.js';

const unit = { currency: 'ARS', price: 20000, transport: 500, prep: 1000, other: 500,
    commission: 1000, sale: 30000, days: 20 };
const context = { today: '2026-12-15', available: { ARS: 70000, USD: 100 },
    ownCash: { ARS: 80000, USD: 100 }, payments: [
        { date: '2027-01-05', currency: 'ARS', amount: 20000 },
        { date: '2027-01-06', currency: 'USD', amount: 20 }
    ], missing: [], receivables: [{ id: 'amarok', available: 15000, currency: 'ARS', label: 'Amarok' }] };
const input = { days: 60, floor: { ARS: 10000, USD: 0 }, rate: 36.5, rateType: 'TNA', rateDate: context.today,
    fundCurrency: 'ARS', cars: [unit, unit] };
const simulate = (changes = {}, snapshot = context) => simulatePurchaseDecision({ ...input, ...changes }, snapshot);

test('mismo plazo, fondo sobre el saldo libre y fechas de cobro de cada alternativa', () => {
    const result = simulate();
    assert.equal(result.end, '2027-02-13');
    assert.equal(result.crossesNewYear, true);
    const [base, discount, delay, combined, oneOnly] = result.timings[0].comparisons;
    assert.equal(base.options[0].fundReturn, 3000);
    assert.equal(base.options[1].fundReturn, 2840);
    assert.equal(base.options[1].afterPurchase.ARS, 58000);
    assert.equal(base.options[1].beforeCollections.ARS, 58000);
    assert.equal(discount.options[1].units[0].sale, 28500);
    assert.equal(delay.options[1].units[0].date, '2027-02-03');
    assert.equal(combined.options[1].units[0].margin, 5500);
    assert.equal(oneOnly.options[2].invested.ARS, 22000);
    assert.equal(oneOnly.options[2].proceeds.ARS, 29000);
    assert.equal(oneOnly.options[2].units[1].collected, false);
});

test('ARS y USD están separados y se convierten solo por decisión explícita', () => {
    const small = { ...context, available: { ARS: 0, USD: 100 }, ownCash: { ARS: 0, USD: 100 }, payments: [] };
    const changes = { floor: { ARS: 0, USD: 0 } };
    assert.equal(simulate(changes, small).timings[0].comparisons[0].options[1].eligible, false);
    const [wait, one] = simulate({ ...changes, fx: { amount: 50, rate: 1000, date: context.today } }, small).timings[0].comparisons[0].options;
    assert.deepEqual(wait.afterPurchase, { ARS: 0, USD: 100 });
    assert.deepEqual(one.afterPurchase, { ARS: 28000, USD: 50 });
    assert.equal(one.eligible, true);
});

test('la compra que baja el piso antes del vencimiento informa el faltante y la fecha', () => {
    const constrained = { ...context, available: { ARS: 44000, USD: 100 }, ownCash: { ARS: 46000, USD: 100 } };
    const result = simulate({ collection: { id: 'amarok', amount: 15000, date: '2026-12-20' } }, constrained);
    const buyNow = result.timings[0].comparisons[0].options[1];
    assert.equal(buyNow.minimum.ARS.amount, 4000);
    assert.equal(buyNow.firstBreach.ARS, '2026-12-15');
    assert.equal(buyNow.gaps.ARS, 6000);
    assert.equal(buyNow.eligible, false);
    assert.equal(result.timings[1].comparisons[0].options[1].eligible, true);
    assert.throws(() => simulate({ collection: { id: 'amarok', amount: 16000, date: '2026-12-20' } }), /Importe esperado/);
});

test('reglas de diciembre y enero reservadas sin duplicar gastos registrados', () => {
    const result = buildDecisionPayments({ today: '2026-12-15', paid: [], pending: [
        { date: '2026-12-31', amount: 1000, currency: 'ARS', category: 'Alquiler' }
    ], rules: [{ dayOfMonth: 31, category: 'Alquiler', amount: 1000, currency: 'ARS', name: 'Alquiler' }] });
    assert.deepEqual(result.slice(0, 3).map(row => row.date), ['2026-12-31', '2027-01-31', '2027-02-28']);
});

test('un gasto en blanco deja el tope y la recomendación pendientes', () => {
    const result = simulate({ cars: [{ ...unit, transport: null }, unit] });
    assert.equal(result.timings[0].recommendation, 0);
    assert.deepEqual(result.timings[0].comparisons[0].options[1].missing, ['Unidad 1: traslado']);
});


test('una venta tentativa manual financia solo la alternativa condicional', () => {
    const changes = { collection: { id: 'hypothetical', label: 'Amarok', currency: 'ARS',
        amount: 15000, date: '2026-12-20' } };
    const [today, conditional] = simulate(changes).timings;
    const availableAfterPurchase = timing => timing.comparisons[0].options[1].afterPurchase.ARS;
    assert.equal(today.collection, null);
    assert.equal(conditional.collection.hypothetical, true);
    assert.equal(availableAfterPurchase(conditional) - availableAfterPurchase(today), 15000);
});
