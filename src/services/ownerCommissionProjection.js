import { stockOwnership } from '../utils/inventoryStock.js';
import { computeSaleProfit, roundMoney } from '../utils/saleCommercial.js';
import { isMySaleOrReservation } from '../utils/saleOwnership.js';

const id = v => String(v?._id || v || '');
const active = s => ['entregada', 'confirmada', 'pendiente_entrega'].includes(s.status);
const plate = car => String(car?.plateOrVin || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Read both current and legacy agreements. A missing or conflicting split
// must not silently become 100% agency, or an assumed 50/50.
export function commissionShare(car, fallback) {
    if (!car) return null;
    const joint = car.jointOwnership || {};
    const purchase = car.purchasePaymentState || {};
    const investment = joint.hasPartner || purchase.isSharedInvestment || car.isSharedInvestment ||
        car.investor?.name || car.investor?.percentage > 0;
    const known = stockOwnership(car);
    // A zero investor percentage is not evidence of full agency ownership.
    if (!known.ownershipKnown || known.type === 'tercero' || known.type === 'consignacion') return null;
    if (!investment) return known.type === 'propio' && fallback === known.ownPct ? known.ownPct : null;
    const percentages = [
        car.investor?.percentage > 0 ? car.investor.percentage : null,
        joint.hasPartner ? joint.partnerPercentage : null,
        joint.hasPartner && joint.agencyPercentage != null ? 100 - joint.agencyPercentage : null,
        purchase.isSharedInvestment ? purchase.partnerPercentage : null
    ].filter(v => v != null);
    if (!percentages.length ||
        percentages.some(v => !Number.isFinite(v) || v < 0 || v > 100 || roundMoney(100 - v) !== known.ownPct)) return null;
    return known.ownPct;
}

function matches(sale, rule) {
    const p = sale.profitability;
    return active(sale) && sale.canViewCostAndProfit && id(sale.vehicleId) === rule.vehicleId
        && sale.salePrice === rule.price && sale.saleCurrency === rule.currency
        && p?.calculable && commissionShare(sale.vehicleId, p.agencySharePercentage) === rule.share && p.acquisitionCost === rule.cost
        && !p.excludedExpensesCount && [rule.bookExpenses, rule.expenses].includes(p.totalExpenses)
        && [rule.bookTrade, rule.trades.reduce((sum, t) => sum + t.estimatedValue, 0)].includes(sale.tradeInTotalAmount || 0);
}

// No lookup by client name or by plate alone. A reconciled line never writes a
// Sale, Account, Transaction, Settlement, Car or Installment.
export function projectOwnerHistory({ user, sales, plan, cars }) {
    const owner = id(user.id || user._id || user.userId);
    if (!owner || user.role !== 'owner' || plan._id !== owner || plan.version !== 1) throw Error('Conciliación inválida');
    const own = new Map(sales.filter(s => isMySaleOrReservation(s, user)).map(s => [id(s), s]));
    // A held sale must stay out of the owner's calculation, even if the
    // vehicle is relinked later. The import verifies the original pair of IDs.
    const excluded = plan.exclude.map(row => row.saleId);
    const held = new Set(excluded);
    const changes = {};
    const supplements = [];
    const issues = [];
    const byCar = new Map(cars.map(c => [id(c), c]));
    for (const sale of own.values()) {
        if (!active(sale) || held.has(id(sale))) continue;
        const share = commissionShare(sale.vehicleId, sale.profitability?.agencySharePercentage);
        if (share == null) changes[id(sale)] = { blocked: true };
        else if (share < 100 || share !== sale.profitability?.agencySharePercentage) changes[id(sale)] = { share };
    }
    for (const rule of plan.lines) {
        const sale = own.get(rule.saleId);
        if (!sale || !matches(sale, rule)) {
            issues.push('Revisar los datos actuales de ' + rule.label);
            if (sale) changes[rule.saleId] = { blocked: true };
            continue;
        }
        changes[rule.saleId] = {
            share: rule.share, expenses: rule.expenses, trades: rule.trades.length ? rule.trades : null,
            // Show the currently matched installments instead of a stale historical note.
            note: rule.confirmedCollections ? undefined : rule.note, confirmed: rule.confirmed
        };
    }
    for (const line of plan.supplements) {
        const car = byCar.get(line.vehicleId);
        const source = byCar.get(line.originId);
        const present = sales.filter(s => s.status !== 'cancelada' && (
            [line.vehicleId, line.originId].includes(id(s.vehicleId))
            || (plate(car).length >= 6 && plate(s.vehicleId) === plate(car) && s.vehicleId.year === car.year)
        ));
        if (present.length) {
            issues.push('Ya existe una venta de ' + line.label + '. Se omite el antecedente hasta revisar el expediente.');
            continue;
        }
        const profitability = computeSaleProfit({ salePrice: line.price, saleCurrency: line.currency,
            vehicle: car, vehicleExpenses: car?.expenses || [] });
        if (!car || car.status !== 'Vendido' || !source || !plate(car) || plate(source) !== plate(car)
            || source.year !== car.year || !profitability.calculable || profitability.totalExpenses !== line.expenses
            || profitability.acquisitionCost !== line.cost || commissionShare(car, profitability.agencySharePercentage) !== line.share) {
            issues.push('Revisar ficha histórica de ' + line.label);
            continue;
        }
        const key = 'history-' + line.vehicleId;
        supplements.push({
            _id: key, commissionOnly: true, assignedTo: owner, salesperson: user.username,
            vehicleId: { _id: line.vehicleId, brand: car.brand, name: car.name, year: car.year, plateOrVin: car.plateOrVin },
            saleDate: null, salePrice: line.price, saleCurrency: line.currency, status: 'entregada',
            paymentMethod: 'permuta', tradeIns: line.trades, tradeInTotalAmount: line.trades.reduce((v, t) => v + t.estimatedValue, 0),
            canViewCostAndProfit: true, profitability, commissionShare: line.share
        });
        changes[key] = { note: line.note, confirmed: true };
    }
    return { excluded, changes, supplements, issues, asOf: plan.asOf, pending: plan.pending };
}

export function reconcileOwnerEvidence(review, projection, plan) {
    const issues = projection.issues;
    const expected = plan.advance;
    if (expected && !review.advances.some(p => p.transactionId === expected.transactionId
        && p.amount === expected.amount && p.currency === expected.currency)) {
        issues.push('Revisar el anticipo del titular antes de calcular el saldo.');
    }
    for (const [key, change] of Object.entries(projection.changes)) {
        const e = review.rows[key];
        if (!e || change.blocked) continue;
        e.note = change.note;
        // A confirmation concerns the original sale, not a new refund,
        // commission payment, settlement or outstanding installment.
        e.confirmed = !!change.confirmed && !e.pending && !e.manual && !e.payments.length
            && !e.refunded && !e.warnings.includes('Incluida en liquidación');
    }
    return { ...review, projection, incomplete: issues.length > 0 };
}
