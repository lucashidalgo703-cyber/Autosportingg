import { normalizeCurrency } from './saleCommercial.js';

export const publicationChannels = {
    crm: 'CRM', web: 'Web oficial', mercadolibre: 'Mercado Libre', facebook: 'Facebook Marketplace', other: 'Otro canal'
};
export const publicationChecklist = {
    identity: ['Marca', 'Modelo', 'Versión', 'Año', 'Kilometraje', 'Motorización', 'Transmisión', 'Tracción', 'Color'],
    commercial: ['Precio autorizado', 'Descripción', 'Equipamiento', 'Condiciones publicadas', 'Disponibilidad', 'Datos de contacto'],
    photos: ['Principal', 'Exterior delantero', 'Exterior trasero', 'Laterales', 'Interior', 'Tablero', 'Asientos',
        'Baúl o espacio de carga', 'Calidad visual', 'Vigencia']
};
const dayMs = 86400000;
const argOffset = 3 * 3600000;
const dayStart = instant => Math.floor((+instant - argOffset) / dayMs) * dayMs + argOffset;
const weekday = stamp => new Date(stamp - argOffset).getUTCDay();
export const businessDate = value => new Date(dayStart(value) - argOffset).toISOString().slice(0, 10);
const clock = raw => {
    const match = raw?.match(/^([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)$/);
    if (!match) return null;
    const [, h1, m1, h2, m2] = match.map(Number);
    const start = (h1 * 60 + m1) * 60000;
    const end = (h2 * 60 + m2) * 60000;
    return start < end ? { start, end } : null;
};
const shiftFor = (stamp, schedule) => {
    const week = weekday(stamp);
    return clock(week === 0 ? schedule?.sunday : week === 6 ? schedule?.saturday : schedule?.mondayToFriday);
};

export function withinWorkingHours(now, schedule) {
    const stamp = dayStart(now);
    const shift = shiftFor(stamp, schedule);
    return Boolean(shift && +now >= stamp + shift.start && +now < stamp + shift.end);
}

export function workingDeadline(start, schedule, hours = 24) {
    let remaining = hours * 3600000;
    const startDay = dayStart(start);
    for (let i = 0; i < 30; i++) {
        const stamp = startDay + i * dayMs;
        const range = shiftFor(stamp, schedule);
        if (!range) continue;
        const from = Math.max(+start, stamp + range.start);
        const duration = Math.max(0, stamp + range.end - from);
        if (duration >= remaining) return new Date(from + remaining);
        remaining -= duration;
    }
    return null;
}

export function weeklyWindow(now, schedule, plan) {
    const stamp = dayStart(now);
    const fromMonday = (weekday(stamp) + 6) % 7;
    const monday = stamp - fromMonday * dayMs;
    const shift = clock(schedule?.mondayToFriday);
    const assignmentDay = dayStart(plan.assignedAt);
    const firstMonday = assignmentDay - ((weekday(assignmentDay) + 6) % 7) * dayMs;
    const cycle = Math.round((monday - firstMonday) / (7 * dayMs));
    if (!shift || cycle < 0 || cycle % plan.cadence !== 0 || +now < monday + shift.start) return null;
    const dueDate = new Date(monday + dayMs + shift.end);
    if (+plan.assignedAt >= +dueDate) return null;
    return { key: businessDate(monday), dueDate };
}

export function publicationControls(channels) {
    return [
        ...Object.entries(publicationChecklist).flatMap(([group, items]) => items.map((label, index) =>
            ({ key: group + ':' + index, label, group, optional: group === 'photos' && index === 7 }))),
        ...channels.map(channel => ({ key: 'channel:' + channel, label: publicationChannels[channel], group: 'channels', channel }))
    ];
}

export function safeEvidenceUrl(value) {
    if (typeof value !== 'string' || value.length > 1500) return null;
    try {
        const url = new URL(value.trim());
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
    } catch { return null; }
}

const limitText = (value, max) => typeof value === 'string' && value.trim().length >= 3 && value.trim().length <= max
    ? value.trim() : null;
const validPrice = value => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1e13;
const currencyValid = value => ['ARS', 'USD'].includes(value);
export function validateChecklist(controls, entries) {
    if (!Array.isArray(entries) || entries.length !== controls.length || new Set(entries.map(entry => entry?.key)).size !== controls.length) {
        throw new Error('Completá todos los controles obligatorios.');
    }
    const byKey = new Map(entries.map(entry => [entry.key, entry]));
    return controls.map(control => {
        const item = byKey.get(control.key) || {};
        const statuses = control.optional ? ['correcto', 'error', 'no_aplica'] : ['correcto', 'error'];
        if (!statuses.includes(item.status)) throw new Error('Falta verificar ' + control.label + '.');
        const external = control.channel && control.channel !== 'crm';
        const url = safeEvidenceUrl(item.url);
        const evidence = safeEvidenceUrl(item.evidence);
        const issue = limitText(item.issue, 600);
        const proposal = limitText(item.proposal, 600);
        const observedState = ['activo', 'inactivo', 'no_encontrado'].includes(item.observedState) ? item.observedState : null;
        if (control.channel && (!observedState || (external && !url && observedState !== 'no_encontrado'))) {
            throw new Error('Registrá el estado y el enlace de ' + control.label + '.');
        }
        if (control.channel && observedState === 'activo' &&
            (!validPrice(item.observedPrice) || !currencyValid(item.observedCurrency) || !Number.isSafeInteger(item.observedKm) || item.observedKm < 0)) {
            throw new Error('Ingresá precio, moneda y kilometraje observado en ' + control.label + '.');
        }
        const issueChannel = control.channel || (Object.hasOwn(publicationChannels, item.issueChannel || '') ? item.issueChannel : null);
        if (item.status === 'error' && (!issue || !proposal || !issueChannel || (!url && !evidence))) {
            throw new Error('Agregá canal, descripción, acción propuesta y un enlace o evidencia para ' + control.label + '.');
        }
        return { key: control.key, status: item.status, channel: issueChannel, url, evidence, issue, proposal, observedState,
            observedPrice: control.channel && validPrice(item.observedPrice) ? item.observedPrice : null,
            observedCurrency: control.channel && currencyValid(item.observedCurrency) ? item.observedCurrency : null,
            observedKm: control.channel && Number.isSafeInteger(item.observedKm) && item.observedKm >= 0 ? item.observedKm : null };
    });
}

export function priceReviewInput(body, now) {
    const decisions = ['maintain', 'refresh', 'review', 'reduce', 'increase', 'listing', 'recontact'];
    const reason = limitText(body?.reason, 800);
    if (!reason || !decisions.includes(body.decision) || !Array.isArray(body.comparables) || body.comparables.length > 12) {
        throw new Error('Ingresá una recomendación, fundamento y hasta 12 comparables.');
    }
    const comparables = body.comparables.map(item => {
        const url = safeEvidenceUrl(item?.url);
        const equivalence = limitText(item?.equivalence, 350);
        const observedAt = /^\d{4}-\d{2}-\d{2}$/.test(item?.date || '') ? new Date(item.date + 'T12:00:00-03:00') : null;
        if (!url || !equivalence || !validPrice(item.price) || !currencyValid(item.currency) || !observedAt ||
            !Number.isFinite(+observedAt) || businessDate(observedAt) !== item.date || item.date > businessDate(now)) {
            throw new Error('Cada comparable requiere enlace HTTPS, importe, moneda, fecha y fundamento de equivalencia.');
        }
        return { url, price: item.price, currency: item.currency, observedAt, equivalence };
    });
    if (new Set(comparables.map(item => item.url)).size !== comparables.length) throw new Error('Eliminá enlaces comparables repetidos.');
    return { decision: body.decision, reason, comparables, ...(body.authorize === true ? { authorizedAt: now } : {}) };
}

export const priceCadence = { standard: 7, suv: 10, premium: 15, priority: 7 };
function marketMedian(review, currency, asOf, cadence, minComparables) {
    const prices = (review?.comparables || []).filter(item => item.currency === currency && item.price > 0 &&
        +new Date(item.observedAt) <= +asOf && dayStart(asOf) - dayStart(new Date(item.observedAt)) <= cadence * dayMs)
        .map(item => item.price).sort((a, b) => a - b);
    return prices.length < minComparables ? null : (prices[Math.floor((prices.length - 1) / 2)] + prices[Math.floor(prices.length / 2)]) / 2;
}

export function assessPrice(car, plan, reviews, now, { minComparables = 3, gapThreshold = 10 } = {}) {
    const events = [...(car.auditLog || [])].sort((a, b) => +new Date(a.date) - +new Date(b.date));
    const changes = events.filter(event => event.action === 'PRECIO' && event.field === 'price');
    const firstPublication = events.find(event => event.action === 'VISIBILIDAD' && event.newValue === true)?.date || null;
    const latest = reviews[0];
    const [marketReview, previousMarket] = reviews.filter(review => review.comparables?.length);
    const currency = normalizeCurrency(car.currency);
    const surveyDate = marketReview?.comparables?.reduce((latestDate, item) => +new Date(item.observedAt) > +new Date(latestDate) ? item.observedAt : latestDate, null) || null;
    const cadence = plan?.priceDays || priceCadence[plan?.segment] || priceCadence.standard;
    const lastPriceChange = changes.at(-1)?.date || null;
    const reviewApplies = latest && latest.price === car.price && latest.currency === currency &&
        (!lastPriceChange || +new Date(latest.createdAt) >= +new Date(lastPriceChange));
    const base = reviewApplies ? latest.createdAt : lastPriceChange || firstPublication || car.createdAt;
    const days = base ? Math.max(0, Math.floor((dayStart(now) - dayStart(new Date(base))) / dayMs)) : null;
    const median = marketMedian(marketReview, currency, now, cadence, minComparables);
    const previousMedian = previousMarket ? marketMedian(previousMarket, currency, new Date(previousMarket.createdAt), cadence, minComparables) : null;
    const gap = median === null ? null : Math.round((car.price / median - 1) * 10000) / 100;
    const marketVariation = median !== null && previousMedian > 0 ? Math.round((median / previousMedian - 1) * 10000) / 100 : null;
    return { acquisition: car.fechaIngresoStock || null,
        firstPublication, lastPriceChange, lastReview: latest?.createdAt || null,
        lastMarketCheck: surveyDate, lastOwnerAuthorization: reviews.find(review => review.authorizedAt)?.authorizedAt || null,
        initialPriceEvidence: changes[0]?.oldValue || null, cadence, days, currency, median, gap, previousMedian, marketVariation,
        reviewStatus: days == null || days >= cadence ? 'vencida' : days >= cadence - 2 ? 'próxima' : reviewApplies ? 'vigente' : 'sin revisión del precio actual',
        marketStatus: gap === null ? 'insuficiente' : Math.abs(gap) >= gapThreshold ? 'diferencia relevante' : 'comparable',
        priceHistory: changes.map(({ date, oldValue, newValue, user, justification }) => ({ date, oldValue, newValue, user, justification }))
    };
}
