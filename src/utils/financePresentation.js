const normalize = value => String(value || '').toLowerCase();

export const ARGENTINA_TIMEZONE = 'America/Argentina/Buenos_Aires';

const argentinaDateFormatter = new Intl.DateTimeFormat('es-AR', {
    timeZone: ARGENTINA_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
});

const argentinaIsoFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: ARGENTINA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

export function formatArgentinaDate(value) {
    if (!value) return '—';
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
        const [y, m, d] = value.trim().split('-');
        return `${d}/${m}/${y}`;
    }
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '—';
    return argentinaDateFormatter.format(date);
}

export function toArgentinaDateInputValue(value) {
    if (!value) return '';
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
        return value.trim();
    }
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return argentinaIsoFormatter.format(date);
}

export function hasUserDetail(tx) {
    return Boolean(String(tx?.userDetail || '').trim());
}

export function isAutosportAccount(account) {
    return /autosport/i.test(String(account?.name || ''));
}

export function findPrimaryAutosportAccount(accounts = [], currency = null) {
    const active = (accounts || []).filter(a => a && a.isActive !== false);
    const byCurrency = currency ? active.filter(a => a.currency === currency) : active;
    const pool = byCurrency.length ? byCurrency : active;
    return (
        pool.find(a => /autosport\s*srl/i.test(String(a.name || '')) && (!currency || a.currency === currency))
        || pool.find(a => isAutosportAccount(a) && (!currency || a.currency === currency))
        || byCurrency.find(a => a.type === 'Banco')
        || byCurrency[0]
        || null
    );
}

export function sortAccountsWithAutosportFirst(accounts = []) {
    return [...(accounts || [])].sort((a, b) => {
        const aExact = /autosport\s*srl/i.test(String(a?.name || '')) ? 2 : (isAutosportAccount(a) ? 1 : 0);
        const bExact = /autosport\s*srl/i.test(String(b?.name || '')) ? 2 : (isAutosportAccount(b) ? 1 : 0);
        if (aExact !== bExact) return bExact - aExact;
        if (a?.currency !== b?.currency) return a?.currency === 'ARS' ? -1 : 1;
        return String(a?.name || '').localeCompare(String(b?.name || ''));
    });
}

export function getBatchTransactionIds(reconciliation) {
    const ids = [];
    const seen = new Set();
    for (const line of reconciliation?.lines || []) {
        if (line.matchStatus !== 'created' && line.matchStatus !== 'matched') continue;
        const rawRef = line.matchStatus === 'created' ? line.createdTransactionId : line.matchedTransactionId;
        const id = String(rawRef?._id || rawRef || '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        ids.push(id);
    }
    return ids;
}

export function financeDateInputValue(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function calendarDay(value) {
    const match = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(value);
    return date.setHours(0, 0, 0, 0);
}

export function filterFinanceTransactions(transactions, filters = {}, mode = 'todos', batchIds = null) {
    const batchIdSet = Array.isArray(batchIds) ? new Set(batchIds.map(String)) : null;
    const seen = new Set();
    const q = String(filters.search || '').trim().toLowerCase();
    const qDigitsOnly = /^[\s$+\-−0-9.,]+$/.test(q) ? q.replace(/[^0-9]/g, '') : '';

    return (transactions || []).filter(tx => {
        if (!tx || !tx._id) return false;
        const id = String(tx._id);
        if (seen.has(id)) return false;
        seen.add(id);

        if (batchIdSet && !batchIdSet.has(id)) return false;

        const type = normalize(tx.type);
        const amountStr = tx.amount !== undefined && tx.amount !== null
            ? `${tx.amount} ${Number(tx.amount).toLocaleString('es-AR')}`
            : '';
        const accountName = typeof tx.accountId === 'object' ? (tx.accountId?.name || '') : '';
        const text = `${tx.concept || ''} ${tx.description || ''} ${tx.userDetail || ''} ${tx.bankDescription || ''} ${tx.beneficiary || ''} ${tx.category || ''} ${tx.notes || ''} ${accountName} ${amountStr}`.toLowerCase();

        if (mode === 'sin_motivo') {
            if (tx.status === 'anulado' || hasUserDetail(tx)) return false;
        }
        if (mode === 'con_motivo') {
            if (tx.status === 'anulado' || !hasUserDetail(tx)) return false;
        }
        if (mode === 'ingreso' && type !== 'ingreso') return false;
        if (mode === 'egreso' && type !== 'egreso') return false;
        if (mode === 'transferencias' && !text.includes('transfer') && !normalize(tx.paymentMethod).includes('transfer')) return false;

        if (q) {
            const rawAmount = tx.amount !== undefined && tx.amount !== null ? String(tx.amount) : '';
            const matchesText = text.includes(q);
            const matchesDigits = Boolean(qDigitsOnly && rawAmount && rawAmount.replace(/[^0-9]/g, '').includes(qDigitsOnly));
            if (!matchesText && !matchesDigits) return false;
        }

        if (filters.accountId && filters.accountId !== 'todas') {
            const txAccountId = String(tx.accountId?._id || tx.accountId || '');
            if (txAccountId !== String(filters.accountId)) return false;
        }
        if (filters.currency && filters.currency !== 'todas' && tx.currency !== filters.currency) return false;
        if (filters.paymentMethod && filters.paymentMethod !== 'todas' && tx.paymentMethod !== filters.paymentMethod) return false;
        if (filters.status && filters.status !== 'todos' && tx.status !== filters.status) return false;

        const links = { sale: tx.saleId, reservation: tx.reservationId, client: tx.clientId, vehicle: tx.vehicleId, installment: tx.installmentId };
        if (filters.linkedTo === 'unlinked' && Object.values(links).some(Boolean)) return false;
        if (filters.linkedTo && !['todas', 'unlinked'].includes(filters.linkedTo) && !links[filters.linkedTo]) return false;

        if (filters.startDate || filters.endDate) {
            const date = calendarDay(tx.date || tx.createdAt);
            if (!Number.isFinite(date)) return false;
            if (filters.startDate && date < calendarDay(filters.startDate)) return false;
            if (filters.endDate && date > calendarDay(filters.endDate)) return false;
        }
        return true;
    });
}

export function summarizeFinanceInstallments(installments, now = new Date()) {
    const summary = { pending: { ARS: 0, USD: 0 }, paid: { ARS: 0, USD: 0 }, pendingCount: 0, overdueCount: 0, soonCount: 0, futureCount: 0 };
    const today = calendarDay(now);
    const nextWeek = new Date(now);
    nextWeek.setDate(nextWeek.getDate() + 7);
    const lastSoonDay = calendarDay(nextWeek);
    for (const item of installments || []) {
        const status = normalize(item.status);
        if (status === 'anulada') continue;
        const currency = item.currency === 'USD' ? 'USD' : 'ARS';
        const paid = Number(item.paidAmount || 0);
        summary.paid[currency] += paid;
        summary.pending[currency] += Number(item.amount || 0) - paid;
        if (['pagada', 'pagada_manual'].includes(status)) continue;
        summary.pendingCount++;
        const due = calendarDay(item.dueDate);
        if (!Number.isFinite(due)) continue;
        if (due < today) summary.overdueCount++;
        else if (due <= lastSoonDay) summary.soonCount++;
        else summary.futureCount++;
    }
    return summary;
}

export function summarizeFinanceTransactions(transactions) {
    const totals = { ARS: { income: 0, expense: 0 }, USD: { income: 0, expense: 0 } };
    for (const tx of transactions || []) {
        if (tx.status === 'anulado' || tx.status === 'pendiente') continue;
        const currency = tx.currency === 'USD' ? 'USD' : 'ARS';
        if (normalize(tx.type) === 'ingreso') totals[currency].income += Number(tx.amount || 0);
        if (normalize(tx.type) === 'egreso') totals[currency].expense += Number(tx.amount || 0);
    }
    return totals;
}
