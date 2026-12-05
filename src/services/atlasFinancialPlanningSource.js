import Car from '../models/Car.js';
import Installment from '../models/Installment.js';
import Transaction from '../models/Transaction.js';
import FixedExpense from '../models/FixedExpense.js';
import FinanceRecurringRule from '../models/FinanceRecurringRule.js';
import { getTreasuryDashboardData } from './treasuryStrategicService.js';
import { buildAtlasPlanningSnapshot } from './atlasFinancialPlanningSnapshot.js';

export async function loadAtlasPlanningSnapshot({ now = new Date(), horizonDays = 90, getDashboard = getTreasuryDashboardData } = {}) {
    const [dashboard, installments, fixedExpenses, recurringRules, cars] = await Promise.all([
        getDashboard({ readOnly: true }),
        Installment.find({ status: { $ne: 'anulada' }, $or: [
            { status: { $nin: ['pagada'] } }, { $expr: { $lt: ['$paidAmount', '$amount'] } }
        ] }).populate('saleId', 'status vehicleId').populate('vehicleId', 'agencyOwned investor jointOwnership purchasePaymentState consignedBy').limit(3001).lean(),
        FixedExpense.find({}).limit(1001).lean(),
        FinanceRecurringRule.find({ isActive: true, type: 'Egreso' }).limit(1001).lean(),
        Car.find({}).select('-images -coverImage -auditLog -description -documentationFiles -checklistPhotos').limit(3001).lean()
    ]);
    if (installments.length > 3000 || fixedExpenses.length > 1000 || recurringRules.length > 1000 || cars.length > 3000) {
        throw Object.assign(new Error('Hay demasiados registros para una lectura financiera completa. No se usará una muestra parcial.'), { status: 503 });
    }
    const installmentIds = installments.map(item => item._id);
    const fixedTransactionIds = fixedExpenses.flatMap(rule => (rule.instances || []).map(instance => instance.transactionId).filter(Boolean));
    const transactions = await Transaction.find({ $or: [
        { type: 'Egreso', status: 'pendiente' },
        { installmentId: { $in: installmentIds }, status: { $in: ['activo', 'Completado'] } },
        { _id: { $in: fixedTransactionIds }, status: { $ne: 'anulado' } },
        { notes: /\[(?:GASTO_FIJO|RECURRING):/, status: { $ne: 'anulado' } }
    ] }).select('type amount currency date dueDate accountId accountDebitApplied status category concept description notes installmentId installmentPaidAmountApplied vehicleId carId treasuryBoxKey')
        .limit(12001).lean();
    if (transactions.length > 12000) throw Object.assign(new Error('Hay demasiados movimientos para verificar todos los vínculos de la proyección.'), { status: 503 });
    return buildAtlasPlanningSnapshot({ dashboard, installments, fixedExpenses, recurringRules, cars, transactions, now, horizonDays });
}
