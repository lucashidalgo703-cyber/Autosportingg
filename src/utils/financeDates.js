const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function invalidDate() {
    return Object.assign(new Error('Ingresá una fecha válida'), { status: 400 });
}

function validateCalendarDay(day) {
    if (typeof day !== 'string' || !DATE_ONLY.test(day)) throw invalidDate();
    const parsed = new Date(`${day}T12:00:00Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) throw invalidDate();
    return day;
}

// A calendar date entered in the CRM belongs to that day in Argentina.
// UTC midnight would display as the previous day and miss local-day filters.
export function normalizeFinanceDate(value, fallback = new Date()) {
    const input = value === undefined || value === null || value === '' ? fallback : value;
    const date = typeof input === 'string' && DATE_ONLY.test(input)
        ? new Date(`${validateCalendarDay(input)}T12:00:00-03:00`)
        : new Date(input);
    if (!Number.isFinite(date.getTime())) throw invalidDate();
    return date;
}

export function financeDateBoundary(day, { end = false } = {}) {
    validateCalendarDay(day);
    return new Date(`${day}T${end ? '23:59:59.999' : '00:00:00.000'}-03:00`);
}
