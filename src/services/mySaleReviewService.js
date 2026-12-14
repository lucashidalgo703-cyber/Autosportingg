import Car from '../models/Car.js';
import { projectOwnerHistory, reconcileOwnerEvidence } from './ownerCommissionProjection.js';
import { commissionHistory } from '../utils/mySaleCommission.js';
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
    const own = commissionHistory(sales, projection).filter(s => isMySaleOrReservation(s, user));
    const saleIds = own.filter(s => !s.commissionOnly).map(s => s._id);
    const reservations = own.map(s => s.reservationId).filter(Boolean);
    // The ordinary fixed-expense listing materializes a monthly instance.
    // This owner preview must never create one.
    const [accounts, rules, installments, settlements] = await Promise.all([
        Account.find({ isActive: { $ne: false } }).select('name isActive currency balance').lean(),
        FixedExpense.find().select('isActive startPeriod currency amount instances.period instances.status instances.currency instances.amount').lean(),
        Installment.find({ saleId: { $in: saleIds }, status: { $ne: 'anulada' } }).select('saleId currency status amount paidAmount').lean(),
        Settlement.find({ status: { $ne: 'anulada' } }).select('includedSales.saleId paymentInfo.transactionId status').lean()
    ]);
    const transactions = await Transaction.find({ $or: [
        { saleId: { $in: saleIds } }, { reservationId: { $in: reservations } },
        { installmentId: { $in: installments.map(i => i._id) } },
        { type: 'Egreso', status: 'pendiente' },
        { type: 'Egreso', accountAssignmentStatus: 'pending' },
        { type: 'Egreso', beneficiary: { $exists: true }, saleId: null, $or: [
            { category: /com(?:i?s|ic)ion/i }, { description: /com(?:i?s|ic)ion/i }
        ] }
    ] }).select('saleId reservationId installmentId status type currency amount paymentDestination gestoriaId source concept description category beneficiary accountId accountAssignmentStatus accountDebitApplied date idempotencyKey').lean();
    const review = reviewCommissions({ user, sales: own, transactions, accounts, rules, installments, settlements,
        ignoredPayments: plan?.ignoredPayments, period: getMonthPeriod() });
    return reconcileOwnerEvidence(review, projection, plan || {});
}
