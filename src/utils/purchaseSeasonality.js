// src/utils/purchaseSeasonality.js
// Motor puro y determinista de Estacionalidad para Evaluación de Compra (Intelligence 2.0 - Entrega 4).
// Reglas estrictas:
// 1. Solo lectura: no muta datos ni impacta Caja ni Rentabilidad.
// 2. Corte temporal estricto (as-of evaluationDate): ignora ventas, ingresos e indicadores publicados después.
// 3. Distingue ventas cerradas (plazo realizado) de unidades abiertas (antigüedad en stock), incluso dentro de una permuta.
// 4. Separa eventos de calendario de lo observado en AutoSporting.
// 5. Exige ciclos comparables (>= 2) para afirmar patrones repetitivos y controla confusión por menor stock disponible.
// 6. Diferencia usados vs 0 km y alcance geográfico (Comodoro Rivadavia / Chubut / Nacional).
// 7. Sin quitas automáticas por cambio de año y sin reinterpretar operaciones históricas con dólar actual.

import { normalizeCurrency } from './saleCommercial.js';
import { datePlus, localDate } from '../services/purchaseDecision.js';

const DAY_MS = 86_400_000;
export const MIN_COMPARABLE_CLOSED_SALES = 3;
export const MIN_CYCLES_FOR_REPEATING_PATTERN = 2;

const MONTH_NAMES = [
    '', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const SHORT_MONTH_NAMES = [
    '', 'ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
];

const round = (value, decimals = 1) => {
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
};

export function isIsoDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const ms = Date.parse(`${value}T00:00:00Z`);
    if (!Number.isFinite(ms)) return false;
    return new Date(ms).toISOString().slice(0, 10) === value;
}

export function normalizeIsoDate(value) {
    if (!value) return null;
    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (isIsoDate(trimmed)) return trimmed;
        if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
            const isoPart = trimmed.slice(0, 10);
            return isIsoDate(isoPart) ? isoPart : null;
        }
        const parsed = new Date(trimmed);
        return Number.isFinite(parsed.getTime()) ? localDate(parsed) : null;
    }
    if (value instanceof Date && Number.isFinite(value.getTime())) {
        return value.toISOString().endsWith('T00:00:00.000Z')
            ? value.toISOString().slice(0, 10)
            : localDate(value);
    }
    return null;
}

export function daysBetweenIso(fromIso, toIso) {
    if (!isIsoDate(fromIso) || !isIsoDate(toIso)) return null;
    return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / DAY_MS);
}

export function formatDateAr(iso) {
    if (!isIsoDate(iso)) return '—';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

export function normalizeSegment(segment) {
    const raw = String(segment || '').trim();
    if (!raw || /^todos?$/i.test(raw)) return 'Todos';
    const lower = raw.toLowerCase();
    if (lower.includes('pick') || lower.includes('camioneta')) return 'Pickup';
    if (lower.includes('suv') || lower.includes('4x4')) return 'SUV';
    if (lower.includes('utilit') || lower.includes('furg')) return 'Utilitario';
    if (lower.includes('moto')) return 'Moto';
    if (lower.includes('auto') || lower.includes('sedan') || lower.includes('hatch')) return 'Auto';
    return raw;
}

export function normalizeCondition(condition) {
    const raw = String(condition || '').trim().toLowerCase();
    if (!raw || raw === 'todos') return 'Usado';
    if (raw.includes('0') || raw.includes('nuevo')) return '0km';
    return 'Usado';
}

function quantile(sortedValues, q) {
    if (!sortedValues.length) return null;
    if (sortedValues.length === 1) return sortedValues[0];
    const idx = (sortedValues.length - 1) * q;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    return round(sortedValues[lo] + (sortedValues[hi] - sortedValues[lo]) * (idx - lo), 1);
}

function monthStartIso(year, month) {
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
}

function monthEndIso(year, month) {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

function monthsOverlappedByRange(startIso, endIso) {
    if (!isIsoDate(startIso) || !isIsoDate(endIso) || endIso < startIso) return [];
    const months = [];
    let y = Number(startIso.slice(0, 4));
    let m = Number(startIso.slice(5, 7));
    const endY = Number(endIso.slice(0, 4));
    const endM = Number(endIso.slice(5, 7));
    while (y < endY || (y === endY && m <= endM)) {
        months.push({ year: y, month: m, key: `${y}-${String(m).padStart(2, '0')}` });
        m += 1;
        if (m > 12) { m = 1; y += 1; }
    }
    return months;
}

function rangeOverlapsAnnualPeriod(startIso, endIso, fromMonthDay, toMonthDay) {
    const startYear = Number(startIso.slice(0, 4));
    const endYear = Number(endIso.slice(0, 4));
    for (let year = startYear - 1; year <= endYear + 1; year++) {
        let pStart = `${year}-${fromMonthDay}`;
        let pEnd = `${year}-${toMonthDay}`;
        if (toMonthDay < fromMonthDay) {
            pEnd = `${year + 1}-${toMonthDay}`;
        }
        if (startIso <= pEnd && endIso >= pStart) {
            return { overlaps: true, periodStart: pStart, periodEnd: pEnd };
        }
    }
    return { overlaps: false };
}

/**
 * Pure calendar events intersecting [startIso, endIso].
 * Strictly separated from observed AutoSporting sales performance.
 */
export function detectCalendarEvents(startIso, endIso) {
    if (!isIsoDate(startIso) || !isIsoDate(endIso) || endIso < startIso) {
        return { crossesYearChange: false, events: [] };
    }
    const startYear = Number(startIso.slice(0, 4));
    const endYear = Number(endIso.slice(0, 4));
    const crossesYearChange = startYear !== endYear;
    const events = [];

    const decJan = rangeOverlapsAnnualPeriod(startIso, endIso, '12-15', '01-31');
    if (crossesYearChange || decJan.overlaps) {
        events.push({
            key: 'cruce_anio_dic_ene',
            kind: 'evento_calendario',
            label: crossesYearChange
                ? `Cruce de año (${startYear} → ${endYear} · diciembre/enero)`
                : 'Período diciembre / enero',
            period: '15/12 al 31/01',
            crossesYearChange,
            note: 'Dato de calendario: la ventana estimada cruza fin de año / enero. No aplica quita automática de valor ni demuestra caída de demanda sin evidencia propia.'
        });
    }

    const summer = rangeOverlapsAnnualPeriod(startIso, endIso, '01-01', '02-28');
    if (summer.overlaps) {
        events.push({
            key: 'vacaciones_verano',
            kind: 'evento_calendario',
            label: 'Vacaciones de verano (enero / febrero)',
            period: '01/01 al 28/02',
            crossesYearChange: false,
            note: 'Dato de calendario: coincide con receso de verano. Revisá por separado lo observado en AutoSporting para esos meses.'
        });
    }

    const winter = rangeOverlapsAnnualPeriod(startIso, endIso, '07-01', '07-31');
    if (winter.overlaps) {
        events.push({
            key: 'vacaciones_invierno',
            kind: 'evento_calendario',
            label: 'Vacaciones de invierno (julio)',
            period: '01/07 al 31/07',
            crossesYearChange: false,
            note: 'Dato de calendario: receso invernal en Chubut y Argentina.'
        });
    }

    const sacDic = rangeOverlapsAnnualPeriod(startIso, endIso, '12-15', '12-31');
    if (sacDic.overlaps) {
        events.push({
            key: 'aguinaldo_diciembre',
            kind: 'evento_calendario',
            label: 'Cobro de aguinaldo de diciembre (SAC)',
            period: '15/12 al 31/12',
            crossesYearChange: false,
            note: 'Dato de calendario: segunda cuota del aguinaldo en la segunda quincena de diciembre.'
        });
    }

    const sacJun = rangeOverlapsAnnualPeriod(startIso, endIso, '06-15', '06-30');
    if (sacJun.overlaps) {
        events.push({
            key: 'aguinaldo_junio',
            kind: 'evento_calendario',
            label: 'Cobro de aguinaldo de junio (SAC)',
            period: '15/06 al 30/06',
            crossesYearChange: false,
            note: 'Dato de calendario: primera cuota del aguinaldo en la segunda quincena de junio.'
        });
    }

    const schoolStart = rangeOverlapsAnnualPeriod(startIso, endIso, '03-01', '03-15');
    if (schoolStart.overlaps) {
        events.push({
            key: 'inicio_lectivo',
            kind: 'evento_calendario',
            label: 'Inicio de ciclo lectivo (marzo)',
            period: '01/03 al 15/03',
            crossesYearChange: false,
            note: 'Dato de calendario: reactivación post-verano e inicio escolar.'
        });
    }

    return { crossesYearChange, events };
}

function evaluateExternalIndicators(rawIndicators = [], { evaluationDate, condition }) {
    const activeIndicators = [];
    const excludedFutureIndicators = [];
    const seenKeys = new Set();
    const excludedKeys = new Set();

    for (const item of (Array.isArray(rawIndicators) ? rawIndicators : [])) {
        if (!item || typeof item !== 'object') continue;
        const publishedAt = normalizeIsoDate(item.publishedAt);
        const key = String(item.key || 'indicador_mercado').trim();
        const geographicScope = String(item.geographicScope || 'Nacional').trim();
        const vehicleSegmentScope = String(item.vehicleSegmentScope || 'macro').trim().toLowerCase();

        if (!publishedAt) {
            excludedFutureIndicators.push({
                key,
                label: item.label || key,
                source: item.source || 'Fuente no especificada',
                publishedAt: null,
                referencePeriod: item.referencePeriod || null,
                geographicScope,
                vehicleSegmentScope,
                exclusionReason: 'Sin fecha de publicación verificable; omitido.'
            });
            excludedKeys.add(key);
            continue;
        }

        // Strict point-in-time rule: exclude anything published AFTER evaluationDate,
        // even if its referencePeriod describes an earlier month!
        if (publishedAt > evaluationDate) {
            excludedFutureIndicators.push({
                key,
                label: item.label || key,
                source: item.source || 'Fuente no especificada',
                publishedAt,
                publishedAtAr: formatDateAr(publishedAt),
                referencePeriod: item.referencePeriod || null,
                geographicScope,
                vehicleSegmentScope,
                exclusionReason: `Publicado el ${formatDateAr(publishedAt)}, después de la fecha evaluada (${formatDateAr(evaluationDate)}); excluido aunque describa un período anterior.`
            });
            excludedKeys.add(key);
            continue;
        }

        const isNational = /^nacional/i.test(geographicScope);
        const isProvincial = /chubut|patagonia/i.test(geographicScope) && !/comodoro/i.test(geographicScope);
        const geographicNotice = isNational
            ? 'Alcance nacional: conservar etiqueta de alcance; no representa automáticamente a Chubut ni a Comodoro Rivadavia.'
            : isProvincial
                ? 'Alcance provincial/regional (Chubut): referencia más cercana que el total nacional, diferenciada de la plaza local.'
                : 'Alcance local (Comodoro Rivadavia).';

        let segmentNotice = null;
        if (vehicleSegmentScope === '0km' && condition === 'Usado') {
            segmentNotice = 'Indicador de 0 km: diferenciado del mercado de usados; se muestra solo como contexto indirecto.';
        } else if (vehicleSegmentScope === 'usados' && condition === '0km') {
            segmentNotice = 'Indicador de usados: diferenciado del mercado de 0 km.';
        } else if (vehicleSegmentScope === 'macro') {
            segmentNotice = 'Referencia macroeconómica fechada; no reinterpreta operaciones históricas en moneda original.';
        }

        seenKeys.add(key);
        activeIndicators.push({
            key,
            label: item.label || key,
            value: item.value ?? null,
            unit: item.unit || '',
            referencePeriod: item.referencePeriod || null,
            publishedAt,
            publishedAtAr: formatDateAr(publishedAt),
            source: item.source || 'Fuente registrada',
            geographicScope,
            geographicNotice,
            vehicleSegmentScope,
            vehicleSegmentLabel: vehicleSegmentScope === '0km'
                ? '0 km'
                : vehicleSegmentScope === 'usados'
                    ? 'Usados'
                    : 'Macro / Tipo de cambio',
            segmentNotice,
            summary: item.summary || ''
        });
    }

    const requiredSeries = [
        { key: 'transferencias_usados', label: 'Transferencias de usados (Comodoro Rivadavia / Chubut / Nacional)' },
        { key: 'patentamientos_0km', label: 'Patentamientos 0 km (Chubut / Nacional)' },
        { key: 'dolar_blue', label: 'Tipo de cambio histórico fechado a la fecha de evaluación' }
    ];

    const missingSeries = requiredSeries
        .filter(s => !seenKeys.has(s.key))
        .map(s => ({
            key: s.key,
            label: s.label,
            reason: excludedKeys.has(s.key)
                ? 'El dato disponible fue publicado después de la fecha evaluada y quedó excluido; se omite su efecto.'
                : 'Serie fechada no disponible en el CRM para la fecha evaluada; se omite su efecto.'
        }));

    return {
        activeIndicators,
        excludedFutureIndicators,
        missingSeries
    };
}

/**
 * Main pure seasonality evaluator for a purchase under evaluation.
 */
export function evaluatePurchaseSeasonality({
    evaluationDate,
    segment = 'Auto',
    currency = 'ARS',
    condition = 'Usado',
    brand = '',
    model = '',
    manualRotationDays = null,
    closedSales = [],
    openUnits = [],
    externalIndicators = []
} = {}) {
    const evalDate = normalizeIsoDate(evaluationDate) || localDate(new Date());
    const targetSegment = normalizeSegment(segment);
    const targetCurrency = normalizeCurrency(currency);
    const targetCondition = normalizeCondition(condition);

    const parsedManualDays = manualRotationDays !== null && manualRotationDays !== undefined && manualRotationDays !== ''
        ? Number(manualRotationDays)
        : null;
    if (parsedManualDays !== null && (!Number.isInteger(parsedManualDays) || parsedManualDays < 1 || parsedManualDays > 365)) {
        throw new RangeError('El plazo manual supuesto debe ser un número entero entre 1 y 365 días.');
    }

    // Strict point-in-time classification of units as of evalDate:
    // - Units entering AFTER evalDate did not exist yet -> excluded.
    // - Closed sales with saleDate > evalDate were still OPEN on evalDate -> counted as open with their aging on evalDate!
    // - Only same currency, same segment (unless 'Todos'), and same condition are compared.
    const matchesCohort = (item) => {
        if (!item) return false;
        const itemCurrency = normalizeCurrency(item.currency || targetCurrency);
        if (itemCurrency !== targetCurrency) return false;
        const itemSegment = normalizeSegment(item.segment || item.vehicleType || 'Auto');
        if (targetSegment !== 'Todos' && itemSegment.toLowerCase() !== targetSegment.toLowerCase()) return false;
        const itemCondition = normalizeCondition(item.condition || 'Usado');
        if (itemCondition !== targetCondition) return false;
        return true;
    };

    const validClosed = [];
    const validOpen = [];
    const seenCarIds = new Set();

    for (const row of (Array.isArray(closedSales) ? closedSales : [])) {
        if (!matchesCohort(row)) continue;
        const intakeIso = normalizeIsoDate(row.intakeDate);
        const saleIso = normalizeIsoDate(row.saleDate);
        if (!intakeIso || intakeIso > evalDate) continue;

        const carKey = row.carId ? String(row.carId) : null;
        if (!saleIso || saleIso > evalDate) {
            // Was NOT sold yet on evalDate -> count as open unit on evalDate!
            if (carKey && seenCarIds.has(carKey)) continue;
            if (carKey) seenCarIds.add(carKey);
            const agingDays = Math.max(0, daysBetweenIso(intakeIso, evalDate) ?? 0);
            validOpen.push({
                carId: carKey,
                label: row.label || 'Unidad en stock',
                segment: normalizeSegment(row.segment || row.vehicleType || targetSegment),
                condition: normalizeCondition(row.condition || targetCondition),
                currency: targetCurrency,
                status: 'Disponible (abierta a la fecha evaluada)',
                intakeDate: intakeIso,
                intakeDateAr: formatDateAr(intakeIso),
                agingDays,
                isTradeInOrigin: Boolean(row.isTradeInOrigin)
            });
            continue;
        }

        if (saleIso < intakeIso) continue;
        if (carKey) seenCarIds.add(carKey);
        const daysToSell = Math.max(1, daysBetweenIso(intakeIso, saleIso) ?? 1);
        validClosed.push({
            carId: carKey,
            saleId: row.saleId ? String(row.saleId) : null,
            label: row.label || 'Unidad vendida',
            segment: normalizeSegment(row.segment || row.vehicleType || targetSegment),
            condition: normalizeCondition(row.condition || targetCondition),
            currency: targetCurrency,
            intakeDate: intakeIso,
            intakeDateAr: formatDateAr(intakeIso),
            saleDate: saleIso,
            saleDateAr: formatDateAr(saleIso),
            daysToSell,
            salePrice: Number.isFinite(Number(row.salePrice)) ? Number(row.salePrice) : null,
            paymentMethod: row.paymentMethod || 'contado',
            isTradeInOrigin: Boolean(row.isTradeInOrigin),
            hasTradeIn: Boolean(row.hasTradeIn)
        });
    }

    for (const row of (Array.isArray(openUnits) ? openUnits : [])) {
        if (!matchesCohort(row)) continue;
        const intakeIso = normalizeIsoDate(row.intakeDate);
        if (!intakeIso || intakeIso > evalDate) continue;
        const carKey = row.carId ? String(row.carId) : null;
        if (carKey && seenCarIds.has(carKey)) continue;
        if (carKey) seenCarIds.add(carKey);
        const agingDays = Math.max(0, daysBetweenIso(intakeIso, evalDate) ?? 0);
        validOpen.push({
            carId: carKey,
            label: row.label || 'Unidad abierta',
            segment: normalizeSegment(row.segment || row.vehicleType || targetSegment),
            condition: normalizeCondition(row.condition || targetCondition),
            currency: targetCurrency,
            status: row.status || 'Disponible',
            intakeDate: intakeIso,
            intakeDateAr: formatDateAr(intakeIso),
            agingDays,
            isTradeInOrigin: Boolean(row.isTradeInOrigin)
        });
    }

    // Observed rotation metrics (STRICTLY closed sales only!)
    const closedDaysSorted = validClosed.map(c => c.daysToSell).sort((a, b) => a - b);
    const closedMedianDays = closedDaysSorted.length ? Math.round(quantile(closedDaysSorted, 0.5)) : null;
    const closedP25Days = closedDaysSorted.length ? Math.round(quantile(closedDaysSorted, 0.25)) : null;
    const closedP75Days = closedDaysSorted.length ? Math.round(quantile(closedDaysSorted, 0.75)) : null;
    const closedAvgDays = closedDaysSorted.length
        ? round(closedDaysSorted.reduce((acc, d) => acc + d, 0) / closedDaysSorted.length, 1)
        : null;

    // Open units aging (STRICTLY separated from realized sale duration!)
    const openAgingSorted = validOpen.map(u => u.agingDays).sort((a, b) => a - b);
    const openUnitsAging = {
        count: validOpen.length,
        medianAgingDays: openAgingSorted.length ? Math.round(quantile(openAgingSorted, 0.5)) : null,
        minAgingDays: openAgingSorted.length ? openAgingSorted[0] : null,
        maxAgingDays: openAgingSorted.length ? openAgingSorted[openAgingSorted.length - 1] : null,
        label: 'Antigüedad de unidades abiertas en stock (no es plazo de venta realizado)',
        units: validOpen.slice(0, 20)
    };

    // Observed period across all comparable cases (closed + open)
    const allDates = [
        ...validClosed.flatMap(c => [c.intakeDate, c.saleDate]),
        ...validOpen.map(u => u.intakeDate)
    ].filter(Boolean).sort();
    const observedFrom = allDates[0] || null;
    const observedTo = allDates.length ? allDates[allDates.length - 1] : null;
    const observedMonths = observedFrom && observedTo ? monthsOverlappedByRange(observedFrom, observedTo) : [];
    const distinctObservedYears = [...new Set(observedMonths.map(m => m.year))];
    const observedPeriod = {
        from: observedFrom,
        to: observedTo,
        fromAr: observedFrom ? formatDateAr(observedFrom) : null,
        toAr: observedTo ? formatDateAr(observedTo) : null,
        monthsCount: observedMonths.length,
        distinctYears: distinctObservedYears,
        description: observedFrom && observedTo
            ? `${SHORT_MONTH_NAMES[Number(observedFrom.slice(5, 7))]} ${observedFrom.slice(0, 4)} a ${SHORT_MONTH_NAMES[Number(observedTo.slice(5, 7))]} ${observedTo.slice(0, 4)} (${formatDateAr(observedFrom)} – ${formatDateAr(observedTo)})`
            : 'Sin período histórico comparable registrado'
    };

    // Estimated exit window
    let exitWindow;
    if (parsedManualDays !== null) {
        const exitIso = datePlus(evalDate, parsedManualDays);
        exitWindow = {
            status: 'simulado_manual',
            source: 'supuesto_manual',
            sourceLabel: `Supuesto manual (${parsedManualDays} días)`,
            isManualAssumption: true,
            daysUsed: parsedManualDays,
            estimatedExitDate: exitIso,
            estimatedExitDateAr: formatDateAr(exitIso),
            windowStartDate: exitIso,
            windowStartDateAr: formatDateAr(exitIso),
            windowEndDate: exitIso,
            windowEndDateAr: formatDateAr(exitIso),
            note: 'La fecha de salida corresponde al plazo manual ingresado como supuesto, no a una mediana histórica verificada.'
        };
    } else if (validClosed.length >= MIN_COMPARABLE_CLOSED_SALES && closedMedianDays !== null) {
        const exitIso = datePlus(evalDate, closedMedianDays);
        const startIso = datePlus(evalDate, closedP25Days ?? closedMedianDays);
        const endIso = datePlus(evalDate, closedP75Days ?? closedMedianDays);
        exitWindow = {
            status: 'estimado_observado',
            source: 'rotacion_observada',
            sourceLabel: `Rotación observada en AutoSporting (mediana ${closedMedianDays} días · P25–P75: ${closedP25Days}–${closedP75Days} días)`,
            isManualAssumption: false,
            daysUsed: closedMedianDays,
            estimatedExitDate: exitIso,
            estimatedExitDateAr: formatDateAr(exitIso),
            windowStartDate: startIso,
            windowStartDateAr: formatDateAr(startIso),
            windowEndDate: endIso,
            windowEndDateAr: formatDateAr(endIso),
            note: `Basado en ${validClosed.length} ventas cerradas comparables (${targetSegment} · ${targetCondition} · ${targetCurrency}).`
        };
    } else {
        exitWindow = {
            status: 'datos_insuficientes',
            source: 'datos_insuficientes',
            sourceLabel: 'Datos insuficientes de rotación comparable',
            isManualAssumption: false,
            daysUsed: null,
            estimatedExitDate: null,
            estimatedExitDateAr: null,
            windowStartDate: null,
            windowStartDateAr: null,
            windowEndDate: null,
            windowEndDateAr: null,
            requiresManualAssumption: true,
            note: `Se requieren al menos ${MIN_COMPARABLE_CLOSED_SALES} ventas cerradas comparables (actuales: ${validClosed.length}). Podés ingresar un plazo manual como supuesto para simular la ventana de salida.`
        };
    }

    // Block 2A: Pure Calendar Events (strictly separated from AutoSporting observed history)
    const calendarRangeEnd = exitWindow.windowEndDate || exitWindow.estimatedExitDate;
    const calendarSection = calendarRangeEnd
        ? detectCalendarEvents(evalDate, calendarRangeEnd)
        : { crossesYearChange: false, events: [] };

    // Block 2B: AutoSporting Observed History by Month-Year (with stock availability & turnover!)
    const monthlySeries = observedMonths.map(({ year, month, key }) => {
        const mStart = monthStartIso(year, month);
        const mEnd = monthEndIso(year, month) > evalDate ? evalDate : monthEndIso(year, month);
        const monthClosed = validClosed.filter(c => c.saleDate >= mStart && c.saleDate <= mEnd);
        const availableCount = validClosed.filter(c => c.intakeDate <= mEnd && c.saleDate >= mStart).length
            + validOpen.filter(u => u.intakeDate <= mEnd).length;
        const mDays = monthClosed.map(c => c.daysToSell).sort((a, b) => a - b);
        const mPrices = monthClosed.map(c => c.salePrice).filter(p => p !== null && p > 0).sort((a, b) => a - b);
        const turnoverRatePct = availableCount > 0 ? round((monthClosed.length / availableCount) * 100, 1) : null;
        return {
            monthKey: key,
            year,
            month,
            monthName: MONTH_NAMES[month],
            label: `${MONTH_NAMES[month]} ${year}`,
            closedSales: monthClosed.length,
            availableUnits: availableCount,
            turnoverRatePct,
            medianDaysToSell: mDays.length ? Math.round(quantile(mDays, 0.5)) : null,
            medianSalePrice: mPrices.length ? quantile(mPrices, 0.5) : null,
            currency: targetCurrency
        };
    });

    // Determine primary target exit month (e.g. January for 14/01/2027)
    const primaryTargetMonth = exitWindow.estimatedExitDate
        ? Number(exitWindow.estimatedExitDate.slice(5, 7))
        : Number(evalDate.slice(5, 7));
    const primaryTargetMonthName = MONTH_NAMES[primaryTargetMonth];
    const windowTargetMonths = exitWindow.windowStartDate && exitWindow.windowEndDate
        ? [...new Set(monthsOverlappedByRange(exitWindow.windowStartDate, exitWindow.windowEndDate).map(m => m.month))]
        : [primaryTargetMonth];

    const equivalentMonthBuckets = monthlySeries.filter(b => b.month === primaryTargetMonth && (b.closedSales > 0 || b.availableUnits > 0));
    const baselineMonthBuckets = monthlySeries.filter(b => b.month !== primaryTargetMonth && (b.closedSales > 0 || b.availableUnits > 0));
    const comparableCyclesCount = new Set(equivalentMonthBuckets.map(b => b.year)).size;
    const equivalentClosedTotal = equivalentMonthBuckets.reduce((sum, b) => sum + b.closedSales, 0);

    let targetPeriodEffectStatus = 'indeterminado';
    let targetPeriodEffectMessage = `Efecto de ${primaryTargetMonthName.toLowerCase()} indeterminado: el historial observado (${observedPeriod.description}) no contiene registros comparables en ${primaryTargetMonthName.toLowerCase()}.`;
    let canClaimRepeatingPattern = false;

    if (comparableCyclesCount >= MIN_CYCLES_FOR_REPEATING_PATTERN && equivalentClosedTotal >= MIN_COMPARABLE_CLOSED_SALES) {
        targetPeriodEffectStatus = 'evidencia_multiciclo';
        canClaimRepeatingPattern = true;
        targetPeriodEffectMessage = `Evidencia en ${comparableCyclesCount} ciclos anuales comparables de ${primaryTargetMonthName.toLowerCase()} (${equivalentClosedTotal} ventas cerradas en ${targetSegment} · ${targetCurrency}).`;
    } else if (comparableCyclesCount >= 1) {
        targetPeriodEffectStatus = 'periodo_corto_un_ciclo';
        canClaimRepeatingPattern = false;
        targetPeriodEffectMessage = `Período corto (${comparableCyclesCount} ciclo observado en ${primaryTargetMonthName.toLowerCase()}, ${equivalentClosedTotal} ventas): permite describir lo ocurrido en ese período, pero se requieren al menos ${MIN_CYCLES_FOR_REPEATING_PATTERN} ciclos comparables para afirmar que el patrón se repite.`;
    }

    // Inventory confounding check:
    // Lower sales when available stock also fell (with comparable turnover rate) cannot be attributed to weaker demand.
    const avgOf = (arr, fn) => arr.length ? round(arr.reduce((s, x) => s + fn(x), 0) / arr.length, 2) : null;
    const eqAvgSales = avgOf(equivalentMonthBuckets, b => b.closedSales);
    const eqAvgAvail = avgOf(equivalentMonthBuckets, b => b.availableUnits);
    const eqAvgTurnover = avgOf(equivalentMonthBuckets.filter(b => b.turnoverRatePct !== null), b => b.turnoverRatePct);
    const baseAvgSales = avgOf(baselineMonthBuckets, b => b.closedSales);
    const baseAvgAvail = avgOf(baselineMonthBuckets, b => b.availableUnits);
    const baseAvgTurnover = avgOf(baselineMonthBuckets.filter(b => b.turnoverRatePct !== null), b => b.turnoverRatePct);

    let lowerStockConfounding = false;
    let lowerStockConfoundingMessage = null;
    if (eqAvgSales !== null && baseAvgSales !== null && eqAvgAvail !== null && baseAvgAvail !== null) {
        const salesDropped = eqAvgSales < baseAvgSales;
        const stockDropped = eqAvgAvail < baseAvgAvail;
        const turnoverHeld = eqAvgTurnover !== null && baseAvgTurnover !== null && eqAvgTurnover >= baseAvgTurnover * 0.85;
        if (salesDropped && stockDropped && turnoverHeld) {
            lowerStockConfounding = true;
            lowerStockConfoundingMessage = `En ${primaryTargetMonthName.toLowerCase()} hubo menos ventas (${eqAvgSales} vs. ${baseAvgSales} promedio), pero también menos unidades comparables disponibles en stock (${eqAvgAvail} vs. ${baseAvgAvail}) y una tasa de salida similar (${eqAvgTurnover}% vs. ${baseAvgTurnover}%): no alcanza para atribuir menor demanda.`;
        }
    }

    // Also annotate any individual month in monthlySeries where sales fell alongside lower stock
    const overallAvgSales = avgOf(monthlySeries.filter(b => b.availableUnits > 0), b => b.closedSales);
    const overallAvgAvail = avgOf(monthlySeries.filter(b => b.availableUnits > 0), b => b.availableUnits);
    const overallAvgTurnover = avgOf(monthlySeries.filter(b => b.turnoverRatePct !== null), b => b.turnoverRatePct);
    const annotatedMonthlySeries = monthlySeries.map(b => {
        const possibleStockDrop = overallAvgSales !== null
            && overallAvgAvail !== null
            && overallAvgTurnover !== null
            && b.closedSales < overallAvgSales
            && b.availableUnits < overallAvgAvail
            && b.turnoverRatePct !== null
            && b.turnoverRatePct >= overallAvgTurnover * 0.85;
        return {
            ...b,
            lowerStockConfounding: possibleStockDrop,
            note: possibleStockDrop
                ? 'Menos ventas con menor stock disponible y tasa de salida sostenida: no atribuye menor demanda.'
                : null
        };
    });

    // External dated indicators (strict point-in-time + scope/segment labels)
    const externalContext = evaluateExternalIndicators(externalIndicators, {
        evaluationDate: evalDate,
        condition: targetCondition
    });

    // Buy Now vs Wait comparison (honest gate)
    let buyNowVsWait;
    if (canClaimRepeatingPattern && !lowerStockConfounding && exitWindow.source === 'rotacion_observada') {
        const eqClosedDays = validClosed
            .filter(c => Number(c.saleDate.slice(5, 7)) === primaryTargetMonth)
            .map(c => c.daysToSell)
            .sort((a, b) => a - b);
        const baseClosedDays = validClosed
            .filter(c => Number(c.saleDate.slice(5, 7)) !== primaryTargetMonth)
            .map(c => c.daysToSell)
            .sort((a, b) => a - b);
        const eqMedianDays = eqClosedDays.length ? Math.round(quantile(eqClosedDays, 0.5)) : null;
        const baseMedianDays = baseClosedDays.length ? Math.round(quantile(baseClosedDays, 0.5)) : null;
        const deltaDays = eqMedianDays !== null && baseMedianDays !== null ? eqMedianDays - baseMedianDays : null;

        let summarySentence;
        if (deltaDays !== null && deltaDays > 5) {
            summarySentence = `Comprar hoy ubica la salida probable en ${primaryTargetMonthName.toLowerCase()}, donde en ${comparableCyclesCount} ciclos comparables la rotación fue ${deltaDays} días más lenta (${eqMedianDays} vs. ${baseMedianDays} días), por lo que esperar o exigir mayor margen reduce el riesgo de inmovilización.`;
        } else if (deltaDays !== null && deltaDays < -5) {
            summarySentence = `Comprar hoy ubica la salida probable en ${primaryTargetMonthName.toLowerCase()}, donde en ${comparableCyclesCount} ciclos comparables la rotación fue ${Math.abs(deltaDays)} días más rápida (${eqMedianDays} vs. ${baseMedianDays} días), favoreciendo entrar ahora frente a esperar.`;
        } else {
            summarySentence = `En ${comparableCyclesCount} ciclos comparables de ${primaryTargetMonthName.toLowerCase()} la rotación observada (${eqMedianDays ?? closedMedianDays} días) fue similar al resto del año (${baseMedianDays ?? closedMedianDays} días), sin diferencia estacional marcada entre comprar hoy o esperar.`;
        }

        buyNowVsWait = {
            canCompare: true,
            status: 'comparable_con_evidencia',
            summarySentence,
            supportingAssumption: `Supuesto: se mantiene una rotación similar a la observada en ${comparableCyclesCount} ciclos anuales comparables de ${targetSegment} (${targetCondition} · ${targetCurrency}) con stock disponible comparable y sin cambios bruscos de plaza.`,
            blockingReasons: []
        };
    } else {
        const blockingReasons = [];
        if (exitWindow.isManualAssumption) {
            blockingReasons.push(`La ventana de salida usa un plazo manual supuesto (${exitWindow.daysUsed} días) en lugar de rotación histórica verificada.`);
        } else if (exitWindow.source === 'datos_insuficientes') {
            blockingReasons.push(`Faltan ventas cerradas comparables (actuales: ${validClosed.length}, mínimo: ${MIN_COMPARABLE_CLOSED_SALES}).`);
        }
        if (comparableCyclesCount < MIN_CYCLES_FOR_REPEATING_PATTERN) {
            blockingReasons.push(
                comparableCyclesCount === 0
                    ? `No hay ciclos históricos registrados en ${primaryTargetMonthName.toLowerCase()} para este segmento y moneda (efecto de ${primaryTargetMonthName.toLowerCase()} indeterminado).`
                    : `Solo existe ${comparableCyclesCount} ciclo observado en ${primaryTargetMonthName.toLowerCase()} (se requieren al menos ${MIN_CYCLES_FOR_REPEATING_PATTERN} para afirmar repetición).`
            );
        }
        if (lowerStockConfounding) {
            blockingReasons.push(lowerStockConfoundingMessage);
        }
        buyNowVsWait = {
            canCompare: false,
            status: 'evidencia_insuficiente',
            summarySentence: `La evidencia disponible no alcanza para afirmar si conviene comprar hoy o esperar respecto de ${primaryTargetMonthName.toLowerCase()}; se muestran la ventana simulada, los eventos de calendario y los antecedentes verificados para decidir con criterio propio.`,
            supportingAssumption: null,
            blockingReasons
        };
    }

    // Explicit statement of what conclusions the observed history DOES and DOES NOT support
    const admissibleConclusions = {
        supported: [
            exitWindow.estimatedExitDate
                ? `Ventana de salida ${exitWindow.isManualAssumption ? 'simulada por supuesto manual' : 'estimada por rotación observada'}: ${exitWindow.estimatedExitDateAr}${exitWindow.windowStartDate !== exitWindow.windowEndDate ? ` (rango P25–P75: ${exitWindow.windowStartDateAr} a ${exitWindow.windowEndDateAr})` : ''}.`
                : 'Se muestran los casos y fechas observadas en el CRM hasta la fecha de evaluación.',
            `Separación verificada de ${validClosed.length} ${validClosed.length === 1 ? 'venta cerrada' : 'ventas cerradas'} (plazo realizado) y ${validOpen.length} ${validOpen.length === 1 ? 'unidad abierta' : 'unidades abiertas'} (antigüedad en stock al ${formatDateAr(evalDate)}).`,
            calendarSection.events.length > 0
                ? `Eventos de calendario visibles en la ventana: ${calendarSection.events.map(e => e.label).join(', ')}.`
                : 'La ventana evaluada no cruza eventos críticos de cambio de año ni recesos estacionales.'
        ],
        notSupported: [
            !canClaimRepeatingPattern
                ? `No se puede afirmar un patrón estacional repetitivo para ${primaryTargetMonthName.toLowerCase()} (ciclos comparables: ${comparableCyclesCount}; mínimo requerido: ${MIN_CYCLES_FOR_REPEATING_PATTERN}).`
                : null,
            lowerStockConfounding ? lowerStockConfoundingMessage : null,
            externalContext.missingSeries.length > 0
                ? `Efecto omitido por series externas faltantes o excluidas a la fecha evaluada: ${externalContext.missingSeries.map(s => s.label).join('; ')}.`
                : null,
            'No se aplica ningún descuento automático por cambio de año calendario ni se reinterpretan operaciones históricas con un tipo de cambio actual.'
        ].filter(Boolean)
    };

    return {
        ok: true,
        readOnly: true,
        outsideCashAndProfitability: true,
        evaluationDate: evalDate,
        evaluationDateAr: formatDateAr(evalDate),
        cohort: {
            segment: targetSegment,
            condition: targetCondition,
            currency: targetCurrency,
            brand: String(brand || '').trim(),
            model: String(model || '').trim()
        },
        observedPeriod,
        rotation: {
            closedSalesCount: validClosed.length,
            openUnitsCount: validOpen.length,
            medianDaysToSell: closedMedianDays,
            p25DaysToSell: closedP25Days,
            p75DaysToSell: closedP75Days,
            averageDaysToSell: closedAvgDays,
            minDaysToSell: closedDaysSorted.length ? closedDaysSorted[0] : null,
            maxDaysToSell: closedDaysSorted.length ? closedDaysSorted[closedDaysSorted.length - 1] : null,
            closedCases: validClosed.slice(0, 25),
            openUnitsAging
        },
        exitWindow,
        yearChangeValuationRule: {
            automaticDiscountApplied: false,
            automaticDiscountPct: 0,
            note: 'Sin quita automática de valor por cambio de año calendario. Cualquier ajuste de precio queda a criterio del propietario.'
        },
        calendarEvents: calendarSection,
        autosportingHistory: {
            primaryTargetMonth,
            primaryTargetMonthName,
            windowTargetMonths,
            comparableCyclesCount,
            minCyclesRequired: MIN_CYCLES_FOR_REPEATING_PATTERN,
            targetPeriodEffectStatus,
            targetPeriodEffectMessage,
            canClaimRepeatingPattern,
            inventoryConfounding: {
                detected: lowerStockConfounding,
                message: lowerStockConfoundingMessage,
                targetAvgSales: eqAvgSales,
                targetAvgAvailableUnits: eqAvgAvail,
                targetAvgTurnoverPct: eqAvgTurnover,
                baselineAvgSales: baseAvgSales,
                baselineAvgAvailableUnits: baseAvgAvail,
                baselineAvgTurnoverPct: baseAvgTurnover
            },
            monthlySeries: annotatedMonthlySeries
        },
        externalContext: {
            ...externalContext,
            historicalFxRule: `Las operaciones históricas se analizan en su moneda original (${targetCurrency}); no se utiliza un tipo de cambio actual para reinterpretar ventas pasadas.`
        },
        buyNowVsWait,
        admissibleConclusions
    };
}
