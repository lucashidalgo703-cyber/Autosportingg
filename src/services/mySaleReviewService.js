import Car from '../models/Car.js';
import { projectOwnerHistory, reconcileOwnerEvidence } from './ownerCommissionProjection.js';
import { commissionHistory, linkedResales } from '../utils/mySaleCommission.js';
import Account from '../models/Account.js';
import FixedExpense from '../models/FixedExpense.js';
import Installment from '../models/Installment.js';
import Settlement from '../models/Settlement.js';
import Transaction from '../models/Transaction.js';
import { getMonthPeriod } from './fixedExpenseService.js';
import { reviewCommissions } from '../utils/commissionEvidence.js';
import { isMySaleOrReservation } from '../utils/saleOwnership.js';

export async function loadMySaleReview(user, sales, previewPlan = null) {
    if (user?.role !== 'owner' || !user.username) throw new Error('Solo titular');
    const owner = String(user.id || user._id || user.userId || '');
    if (!owner) throw new Error('Falta titular');
    const plan = previewPlan ?? await Account.db.db.collection('ownerCommissionReviews').findOne({ _id: owner });
    const cars = plan?.supplements?.length ? await Car.find({
        _id: { $in: plan.supplements.flatMap(line => [line.vehicleId, line.originId]) }
    }).select('brand name year plateOrVin status purchasePrice purchaseCurrency currency expenses tradeInOrigin investor jointOwnership purchasePaymentState.isSharedInvestment purchasePaymentState.partnerPercentage agencyOwned consignedBy isSharedInvestment origin origen').lean() : [];
    const projection = projectOwnerHistory({ user, sales, cars, plan: plan || {
        _id: owner, version: 1, exclude: [], lines: [], supplements: []
    } });
    const history = commissionHistory(sales, projection);
    const own = history.filter(s => isMySaleOrReservation(s, user));
    const linkedSales = linkedResales(own, history);
    const scoped = [...own, ...linkedSales].filter(s => !s.commissionOnly);
    const saleIds = scoped.map(s => s._id);
    const reservations = scoped.map(s => s.reservationId?._id || s.reservationId).filter(Boolean);
    // Keep the exact receipt and installment references on the server.
    const confirmedCollections = new Map();
    for (const rule of plan?.lines || []) {
        const change = projection.changes[rule.saleId];
        if (rule.confirmedCollections && change && !change.blocked) {
            confirmedCollections.set(rule.saleId, rule.confirmedCollections);
        }
    }
    // The ordinary fixed-expense listing materializes a monthly instance.
    // This owner preview must never create one.
    const [accounts, rules, installments, settlements] = await Promise.all([
        Account.find({ isActive: { $ne: false } }).select('name isActive currency balance').lean(),
        FixedExpense.find().select('isActive startPeriod currency amount amountHistory instances.period instances.status instances.currency instances.amount').lean(),
        Installment.find({ saleId: { $in: saleIds }, status: { $ne: 'anulada' } }).select('saleId installmentNumber currency status amount paidAmount').lean(),
        Settlement.find({ status: { $ne: 'anulada' } }).select('type username includedSales.saleId includedSales.amount paymentInfo.transactionId paymentInfo.accountId status totalAmount currency').lean()
    ]);
    const transactions = await Transaction.find({ $or: [
        { saleId: { $in: saleIds } }, { reservationId: { $in: reservations } },
        { _id: { $in: settlements.filter(s => s.status === 'pagada' && s.type === 'ventas')
            .map(s => s.paymentInfo?.transactionId).filter(Boolean) } },
        { installmentId: { $in: installments.map(i => i._id) } },
        { type: 'Egreso', status: 'pendiente' },
        { type: 'Egreso', accountAssignmentStatus: 'pending' },
        { type: 'Egreso', beneficiary: { $exists: true }, saleId: null, $or: [
            { category: /com(?:i?s|ic)ion/i }, { description: /com(?:i?s|ic)ion/i }
        ] }
    ] }).select('saleId reservationId installmentId status type currency amount paymentDestination gestoriaId source concept description category beneficiary accountId accountAssignmentStatus accountDebitApplied date idempotencyKey').lean();
    const review = reviewCommissions({ user, sales: own, linkedSales, confirmedCollections, transactions, accounts, rules, installments, settlements,
        ignoredPayments: plan?.ignoredPayments, period: getMonthPeriod() });
    return reconcileOwnerEvidence(review, projection, plan || {});
}
