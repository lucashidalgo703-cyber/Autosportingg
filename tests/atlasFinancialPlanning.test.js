import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atlasFinancialCalendar, simulatePurchaseLot } from '../src/services/atlasFinancialPlanning.js';

const start = '2026-11-29';
const ARS = 'ARS';
const million = amount => Math.round(amount * 100000000);
const vehicle = (id, purchase, sale, ownBasisPoints = 10000) => ({
    id, currency: ARS, asked: million(purchase), negotiated: million(purchase),
    directCosts: 0, ownBasisPoints, sale: { base: million(sale) }, rotation: 50
});
const balances = { ARS: { usable: million(80), floor: million(25) } };
const vehicles = [vehicle('A', 18, 22), vehicle('B', 22, 27), vehicle('C', 15, 19)];
const all = { id: 'lote', unitIds: ['A', 'B', 'C'], terms: { ARS: { sharedCosts: [
    { amount: million(1.5), method: 'equal' }, { amount: million(.9), method: 'value' }
] } } };

test('Atlas 49 conserva los totales y detecta el déficit aunque haya margen positivo', () => {
    const [result, partial] = simulatePurchaseLot({ vehicles, combinations: [all, { id: 'parcial', unitIds: ['A', 'C'] }], balances, start });
    const view = result.currencies.ARS;
    assert.equal(view.acquisition, million(55));
    assert.equal(view.additionalCosts, million(2.4));
    assert.equal(view.landed, million(57.4));
    assert.equal(view.results.base.sales, million(68));
    assert.equal(view.results.base.profit, million(10.6));
    assert.equal(view.remainingLiquidity, million(22.6));
    assert.equal(view.floorDeficit, million(2.4));
    assert.equal(view.position.reduce((sum, item) => sum + item.landed, 0), view.landed);
    assert.equal(partial.currencies.ARS.floorDeficit, 0);
});

test('reparte descuento y gastos en centavos, valida socios e imputación', () => {
    const [result] = simulatePurchaseLot({ vehicles: [vehicle('A', 18, 22, 5000), ...vehicles.slice(1)], balances, start,
        combinations: [{ id: 'acuerdo', unitIds: ['A', 'B', 'C'], terms: { ARS: { discount: 5,
            sharedCosts: [{ method: 'custom', amount: 13, allocations: { A: 3, B: 5, C: 5 } }]
        } } }] });
    const view = result.currencies.ARS;
    assert.equal(view.acquisition, million(55) - 5);
    assert.equal(view.landed, million(55) + 8);
    assert.equal(view.own + view.partner, view.landed);
    assert.ok(view.partner > 0);
    assert.throws(() => simulatePurchaseLot({ vehicles, balances, start,
        combinations: [{ id: 'error', unitIds: ['A'], terms: { ARS: { discount: 1, fixedPrice: 2 } } }] }), /descuento global o precio cerrado/);
});

const event = (id, direction, date, amount, overrides = {}) => ({
    id, sourceId: id, direction, currency: ARS, date, amount, status: 'previsto', ...overrides
});
test('Atlas 56 proyecta solo saldos pendientes y distingue previsto, confirmado y estrés', () => {
    const future = event('cuota:1', 'in', '2026-11-30', million(10), {
        settled: [{ movementId: 'caja:1', amount: million(4), date: start }]
    });
    const fixed = event('fijo:1:2026-12', 'out', '2026-12-01', million(3), { committed: true });
    const settled = event('fijo:2:2026-11', 'out', start, million(1), { status: 'pagado',
        settled: [{ movementId: 'caja:2', amount: million(1), date: start }] });
    const input = { start, horizon: 7, balances, events: [future, fixed, settled] };
    const base = atlasFinancialCalendar(input);
    assert.equal(base.events[0].status, 'parcialmente_cobrado');
    assert.equal(base.currencies.ARS.series[0].free, million(80));
    assert.equal(base.currencies.ARS.series[2].free, million(83));
    assert.equal(atlasFinancialCalendar({ ...input, scenario: 'confirmed' }).currencies.ARS.series[2].free, million(77));
    const stress = atlasFinancialCalendar({ ...input, scenario: 'stress', incomeDelay: 5 });
    assert.equal(stress.currencies.ARS.series[2].free, million(77));
    assert.equal(stress.currencies.ARS.series[6].free, million(83));
    assert.equal(base.currencies.USD.quality, 'not_calculable');
});

test('faltantes y duplicados impiden declarar una caja conciliada', () => {
    const uncertain = event('gasto:1', 'out', start, million(3), { status: 'pagado' });
    const input = { start, horizon: 15, balances, events: [uncertain] };
    assert.equal(atlasFinancialCalendar(input).currencies.ARS.quality, 'not_calculable');
    assert.throws(() => atlasFinancialCalendar({ ...input, events: [uncertain, uncertain] }), /Evento duplicado/);
    assert.equal(atlasFinancialCalendar({ ...input, events: [], balances: { ARS: { usable: null, floor: million(25) } } }).currencies.ARS.quality, 'not_calculable');
});
