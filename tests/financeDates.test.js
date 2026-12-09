import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeFinanceDate, financeDateBoundary } from '../src/utils/financeDates.js';

test('calendar expenses remain on the selected Argentina day', () => {
    const date = normalizeFinanceDate('2026-12-09');
    assert.equal(date.toISOString(), '2026-12-09T15:00:00.000Z');
    assert.equal(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(date), '2026-12-09');
    assert.ok(date >= financeDateBoundary('2026-12-09'));
    assert.ok(date <= financeDateBoundary('2026-12-09', { end: true }));
});

test('day filters include Argentina evening and exclude previous evening', () => {
    assert.equal(financeDateBoundary('2026-12-09').toISOString(), '2026-12-09T03:00:00.000Z');
    assert.equal(financeDateBoundary('2026-12-09', { end: true }).toISOString(), '2026-12-10T02:59:59.999Z');
});

test('timestamps retain their actual instant and invalid dates fail', () => {
    assert.equal(normalizeFinanceDate('2026-12-09T22:30:00-03:00').toISOString(), '2026-12-10T01:30:00.000Z');
    for (const value of ['2026-02-30', '2026-13-01', 'fecha inválida']) {
        assert.throws(() => normalizeFinanceDate(value), /fecha válida/);
        assert.throws(() => financeDateBoundary(value), /fecha válida/);
    }
});
