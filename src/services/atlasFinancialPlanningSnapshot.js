import { monthlyBase } from '../utils/fixedExpenseBudget.js';
import { stockCurrency, stockOwnership, stockValuation, isActiveStock } from '../utils/inventoryStock.js';
import { dateAt } from './financialPilotLiquidity.js';

const codes = ['ARS', 'USD'];
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' });
export function atlasArgentinaDay(value = new Date()) {
    const parts = dayFormat.formatToParts(new Date(value));
    return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key).value).join('-');
}
// Due dates entered as YYYY-MM-DD are stored at midnight UTC by existing CRM
// forms. Keep that calendar date; actual payment timestamps use Argentina time.
function calendarDay(value) {
    if (!value) return null;
    const date = new Date(value);
    if (!Number.isFinite(+date)) return null;
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) || date.toISOString().endsWith('T00:00:00.000Z')
        ? date.toISOString().slice(0, 10) : atlasArgentinaDay(date);
}
const cents = value => typeof value === 'number' && Number.isFinite(value) && Number.isSafeInteger(Math.round(value * 100)) && Math.abs(value) <= 1e12
    ? Math.round(value * 100) : null;
const idOf = value => String(value?._id || value || '');
const active = tx => ['activo', 'Completado'].includes(tx.status);
const normalName = value => String(value || '').trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const ruleIdentity = rule => [normalName(rule.name), normalName(rule.category), stockCurrency(rule.currency), cents(rule.amount), rule.dueDay || rule.dayOfMonth].join('|');
function dueInPeriod(period, day) {
    const [year, month] = period.split('-').map(Number);
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (!Number.isInteger(day) || day < 1 || day > 31) return null;
    return period + '-' + String(Math.min(day, last)).padStart(2, '0');
}
function periodsThrough(start, end) {
    const periods = [];
    let month = start.slice(0, 7);
    while (month <= end.slice(0, 7)) {
        periods.push(month);
        const [year, number] = month.split('-').map(Number);
        month = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
    }
    return periods;
}

/** Pure adapter. Account balances already contain every active recorded
 * movement. Only pending portions become future flows; no ledger is changed. */
export function buildAtlasPlanningSnapshot({ dashboard, installments = [], transactions = [], fixedExpenses = [], recurringRules = [], cars = [], now = new Date(), horizonDays = 90 }) {
    const start = atlasArgentinaDay(now), end = dateAt(start, horizonDays);
    const warnings = [], events = [], blocked = new Set();
    const warn = (code, message, sourceId, currency, blocking = false) => {
        warnings.push({ code, message, ...(sourceId ? { sourceId } : {}), ...(currency ? { currency } : {}), blocking });
        if (blocking) for (const code of codes.includes(currency) ? [currency] : codes) blocked.add(code);
    };
    const byTransaction = new Map(transactions.filter(active).map(tx => [idOf(tx), tx]));
    const byUncancelledTransaction = new Map(transactions.filter(tx => tx.status !== 'anulado').map(tx => [idOf(tx), tx]));
    const byVehicle = new Map(cars.map(car => [idOf(car), car]));
    const categoryBoxes = new Map((dashboard?.categoryRules || []).map(rule => [normalName(rule.category), rule.boxKey]));
    const add = event => {
        if (!codes.includes(event.currency) || !Number.isSafeInteger(event.amount) || event.amount < 0 || !event.date) {
            warn('invalid_event', 'Hay un compromiso con moneda, importe o fecha sin verificar.', event.sourceId, event.currency, true);
            return;
        }
        if (event.date <= end) events.push(event);
    };

    for (const installment of installments) {
        if (installment.status === 'anulada') continue;
        const sourceId = 'installment:' + idOf(installment), currency = stockCurrency(installment.currency);
        const sale = installment.saleId && typeof installment.saleId === 'object' ? installment.saleId : null;
        if (sale && ['anulada', 'cancelada'].includes(sale.status)) continue;
        const car = installment.vehicleId && typeof installment.vehicleId === 'object' ? installment.vehicleId
            : byVehicle.get(idOf(installment.vehicleId || sale?.vehicleId));
        const ownership = car ? stockOwnership(car) : null;
        // Unknown/consigned capital is never assumed to be the agency's cash.
        const ownPct = ownership?.ownPct ?? (installment.source === 'manual' && !installment.saleId ? 100 : null);
        if (ownPct === null || ['consignacion', 'tercero'].includes(ownership?.type)) {
            warn('income_ownership_unknown', 'Cuota excluida: falta una participación propia verificable o corresponde a un tercero.', sourceId, currency);
            continue;
        }
        const original = cents(installment.amount), paid = cents(installment.paidAmount ?? 0);
        if (original === null || paid === null || paid < 0 || paid > original || !currency) {
            warn('invalid_installment', 'Cuota con importe o moneda inválidos.', sourceId, currency, true);
            continue;
        }
        // Fully reconciled historical quotas are part of opening balances.
        if (installment.isHistoricallyRegularized && paid === original) continue;
        const payments = [...byTransaction.values()].filter(tx => idOf(tx.installmentId) === idOf(installment) && tx.type === 'Ingreso');
        let verified = 0;
        const settled = [];
        for (const tx of payments) {
            const amount = cents(tx.installmentPaidAmountApplied > 0 ? tx.installmentPaidAmountApplied : tx.amount);
            const date = calendarDay(tx.date);
            if (stockCurrency(tx.currency) !== currency || amount === null || amount < 0 || !date || date > start || +new Date(tx.date) > +now) {
                warn('invalid_collection_evidence', 'Cobro asociado sin evidencia compatible con la fecha de corte.', sourceId, currency, true);
                continue;
            }
            const previousOwn = Math.round(verified * ownPct / 100);
            verified += amount;
            settled.push({ movementId: 'transaction:' + idOf(tx), amount: Math.round(verified * ownPct / 100) - previousOwn, date });
        }
        if (verified !== paid) warn('unverified_installment_paid', 'El cobrado de una cuota no coincide con sus movimientos activos. Revisá su conciliación.', sourceId, currency, true);
        if (paid === original && verified === paid) continue;
        const amount = Math.round(original * ownPct / 100);
        add({ id: sourceId, sourceId, label: installment.concept || 'Cuota de cliente', category: 'Cuotas', currency,
            direction: 'in', date: calendarDay(installment.isRescheduled && installment.rescheduledDate || installment.dueDate),
            amount, status: verified !== paid || ['pagada', 'pagada_manual'].includes(installment.status) ? 'pagado'
                : installment.isRescheduled ? 'reprogramado' : installment.status === 'vencida' ? 'vencido' : 'previsto',
            settled, ownershipBasisPoints: Math.round(ownPct * 100) });
    }

    const representedTransactions = new Set();
    const fixedIdentities = new Set();
    for (const rule of fixedExpenses) {
        const periods = new Set([...periodsThrough(start, end), ...(rule.instances || []).filter(item => item.status === 'pendiente').map(item => item.period)]);
        if (rule.isActive !== false || (rule.instances || []).some(item => item.status === 'pendiente')) fixedIdentities.add(ruleIdentity(rule));
        for (const period of [...periods].sort()) {
            const existing = (rule.instances || []).find(item => item.period === period);
            const initial = rule.startPeriod || (rule.instances || []).map(item => item.period).sort()[0] || calendarDay(rule.createdAt)?.slice(0, 7);
            if (!existing && (rule.isActive === false || initial && period < initial)) continue;
            const item = existing || { ...rule, period, status: 'pendiente', amount: monthlyBase(rule, period) };
            if (item.status === 'anulado' || (item.status === 'pagado' && item.paymentMode === 'historico')) continue;
            const currency = stockCurrency(item.currency || rule.currency), sourceId = 'fixed:' + idOf(rule) + ':' + period;
            const linked = byUncancelledTransaction.get(idOf(item.transactionId)) || [...byUncancelledTransaction.values()].find(tx => String(tx.notes || '').includes('[GASTO_FIJO:' + idOf(rule) + ':' + period + ']'));
            if (linked) representedTransactions.add(idOf(linked));
            if (item.status === 'pagado') {
                const account = (dashboard?.accounts || []).find(account => idOf(account) === idOf(linked?.accountId));
                const verifiedPayment = linked && active(linked) && linked.type === 'Egreso' && stockCurrency(linked.currency) === currency &&
                    cents(linked.amount) === cents(item.amount) && linked.accountDebitApplied !== false &&
                    account?.currency === currency && Number.isFinite(+new Date(linked.date)) && +new Date(linked.date) <= +now;
                if (!verifiedPayment) warn('fixed_payment_unverified', 'Gasto fijo marcado pagado sin un movimiento activo compatible y anterior al corte.', sourceId, currency, true);
                continue; // An active payment already changed the opening account balance.
            }
            if (linked && linked.status !== 'pendiente') {
                warn('fixed_status_mismatch', 'Gasto fijo pendiente con un pago activo: conciliá su estado antes de proyectar.', sourceId, currency, true);
                continue;
            }
            const dueDate = calendarDay(item.dueDate) || dueInPeriod(period, item.dueDay || rule.dueDay);
            if (linked && (linked.type !== 'Egreso' || stockCurrency(linked.currency) !== currency || cents(linked.amount) !== cents(item.amount) || calendarDay(linked.dueDate || linked.date) !== dueDate)) {
                warn('fixed_pending_link_mismatch', 'El egreso pendiente vinculado al gasto fijo no coincide en fecha, moneda o importe.', sourceId, currency, true);
            }
            add({ id: sourceId, sourceId, label: item.name || rule.name, category: item.category || rule.category || 'Gastos fijos', currency,
                direction: 'out', date: dueDate, amount: cents(item.amount),
                status: 'pendiente', committed: true, boxKey: categoryBoxes.get(normalName(item.category || rule.category)) || 'operativa', projected: !existing,
                ...(linked ? { linkedTransactionId: idOf(linked) } : {}) });
        }
    }
    for (const rule of recurringRules.filter(rule => rule.isActive !== false && rule.type === 'Egreso')) {
        if (fixedIdentities.has(ruleIdentity(rule))) {
            warn('duplicate_recurring_definition', 'Regla recurrente omitida: ya existe el mismo gasto fijo, categoría y moneda.', 'recurring:' + idOf(rule), stockCurrency(rule.currency));
            continue;
        }
        for (const period of periodsThrough(start, end)) {
            const signature = '[RECURRING:' + idOf(rule) + ':' + period + ']';
            const linked = transactions.find(tx => tx.status !== 'anulado' && String(tx.notes || '').includes(signature));
            if (linked) {
                if (active(linked)) representedTransactions.add(idOf(linked));
                continue; // Pending movements are added once below; paid ones are in opening cash.
            }
            const sourceId = 'recurring:' + idOf(rule) + ':' + period;
            add({ id: sourceId, sourceId, label: rule.name, category: rule.category, currency: stockCurrency(rule.currency), direction: 'out',
                date: dueInPeriod(period, rule.dayOfMonth), amount: cents(rule.amount), status: 'previsto', committed: true,
                boxKey: categoryBoxes.get(normalName(rule.category)) || 'operativa', projected: true });
        }
    }
    for (const tx of transactions) {
        if (tx.type !== 'Egreso' || tx.status !== 'pendiente' || representedTransactions.has(idOf(tx))) continue;
        const sourceId = 'transaction:' + idOf(tx);
        add({ id: sourceId, sourceId, label: tx.concept || tx.description || 'Compromiso pendiente', category: tx.category || 'Egresos',
            currency: stockCurrency(tx.currency), direction: 'out', date: calendarDay(tx.dueDate || tx.date), amount: cents(tx.amount), status: 'pendiente',
            committed: true, boxKey: tx.treasuryBoxKey || categoryBoxes.get(normalName(tx.category)) || 'sin_asignar' });
    }
    // A stock purchase debt is already expressed as the agency's own pending
    // contribution. Never multiply it by ownership percentages again.
    for (const car of cars) {
        const state = car.purchasePaymentState;
        if (!state || !(state.pendingDebt > 0) || !['pendiente', 'parcial', 'conciliacion_pendiente'].includes(state.status)) continue;
        const currency = stockCurrency(state.currency), sourceId = 'stock-debt:' + idOf(car);
        const date = calendarDay(state.expectedDate), amount = cents(state.pendingDebt);
        if (!date) { warn('purchase_debt_date_missing', 'Compra de stock con saldo pendiente y sin fecha prevista.', sourceId, currency, true); continue; }
        const duplicate = transactions.find(tx => tx.type === 'Egreso' && tx.status === 'pendiente' &&
            idOf(tx.vehicleId || tx.carId) === idOf(car) && /compra/i.test(tx.category || '') && stockCurrency(tx.currency) === currency);
        if (duplicate) {
            const matches = cents(duplicate.amount) === amount && calendarDay(duplicate.dueDate || duplicate.date) === date;
            warn('purchase_debt_link_pending', matches ? 'Compromiso de stock representado por su egreso pendiente vinculado.'
                : 'El saldo de compra y su egreso pendiente no coinciden. Conciliá el vínculo para verificar la capacidad.', sourceId, currency, !matches);
            continue;
        }
        add({ id: sourceId, sourceId, label: 'Compra pendiente · ' + [car.brand, car.name].filter(Boolean).join(' '), category: 'Compras de stock',
            currency, direction: 'out', date, amount, status: 'pendiente', committed: true, boxKey: 'stock' });
    }

    const balances = {};
    for (const currency of codes) {
        const row = dashboard?.summary?.byCurrency?.[currency], audit = dashboard?.auditInfo;
        const real = cents(row?.saldoReal), thirdParty = cents(row?.fondosDeTerceros);
        const reserve = (dashboard?.boxes || []).find(box => box.key === 'reserva');
        const reserveTarget = cents(reserve?.['targetMoney' + currency]);
        const protectedBoxes = (dashboard?.boxes || []).filter(box => !['stock', 'reserva'].includes(box.key));
        let protectedAmount = 0;
        const restrictions = {};
        for (const box of protectedBoxes) {
            let bag = cents(box['balance' + currency]);
            if (bag === null || bag < 0) { warn('invalid_protected_balance', 'Saldo de caja protegida sin verificar.', 'box:' + box.key, currency, true); continue; }
            protectedAmount += bag;
            for (const event of events.filter(item => item.currency === currency && item.direction === 'out' && item.boxKey === box.key)
                .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
                const covered = Math.min(event.amount, bag);
                if (covered > 0) restrictions[event.id] = covered;
                bag -= covered;
            }
        }
        const ready = audit?.isReconciliationConfirmed === true && audit.hasPhysicalCashInconsistency === false && row?.isBalanced === true &&
            real !== null && thirdParty !== null && thirdParty >= 0;
        if (!ready) warn('cash_not_verified', 'Falta conciliación verificable de saldos propios para ' + currency + '.', 'treasury:' + currency, currency, true);
        if (!(reserveTarget > 0)) warn('liquidity_floor_missing', 'Configurá el objetivo de la caja Reserva en ' + currency + ' para calcular capacidad.', 'box:reserva', currency);
        balances[currency] = { usable: ready && !blocked.has(currency) ? real - thirdParty - protectedAmount : null,
            floor: reserveTarget > 0 ? reserveTarget : null, restrictions,
            sources: { accounts: (dashboard?.accounts || []).filter(account => account.currency === currency).map(account => 'account:' + idOf(account)),
                reconciliationCutoff: dashboard?.auditInfo?.lastCutoffDate || null, thirdParty, protectedAmount, floor: 'TreasuryBox:reserva:targetMoney' + currency },
            policy: 'Fondos propios menos cajas protegidas; Reserva es el piso. Los compromisos cubiertos por cajas protegidas liberan su restricción al pagarse.' };
    }
    const vehicles = [];
    for (const car of cars.filter(isActiveStock)) {
        const value = stockValuation(car), sourceId = 'car:' + idOf(car);
        if (!value.hasCost || !value.costComplete || !value.ownershipKnown || value.excludedFromCapital || value.ownPct === 0) {
            warn('stock_reference_incomplete', 'Unidad no importable: revisá costo, moneda y participación propia.', sourceId);
            continue;
        }
        const currency = value.purchaseCurrency;
        if (codes.some(code => code !== currency && value.expenses[code] > 0)) {
            warn('stock_mixed_currencies', 'Unidad con gastos en otra moneda: requiere propuesta separada sin conversión automática.', sourceId, currency);
            continue;
        }
        const purchase = cents(value.purchase), directCosts = cents(value.expenses[currency]);
        const sameCurrencyAsking = value.askingCurrency === currency ? cents(value.asking) : null;
        vehicles.push({ id: idOf(car), sourceId, name: [car.brand, car.name, car.year].filter(Boolean).join(' '), currency,
            asked: purchase, negotiated: purchase, directCosts, ownBasisPoints: Math.round(value.ownPct * 100), rotation: null,
            sale: { conservative: null, base: sameCurrencyAsking, favorable: null }, referenceOnly: true,
            sourceNote: 'Referencia histórica de stock; importar no registra otra compra. Venta base es precio publicado, no cobro confirmado.' });
    }
    if (events.length > 3000) throw Object.assign(new Error('Hay más de 3000 vencimientos; no se puede construir una proyección completa.'), { status: 503 });
    return { source: 'real', start, generatedAt: new Date(now).toISOString(), provider: 'Propuesta propia', location: '',
        balances, vehicles, sharedCosts: [], events: events.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), warnings,
        policyVersion: 'atlas-real/1', planningOnly: true };
}
