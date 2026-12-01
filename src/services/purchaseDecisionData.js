import { loadAtlasPlanningSnapshot } from './atlasFinancialPlanningSource.js';
import Installment from '../models/Installment.js';
import Transaction from '../models/Transaction.js';
import { isDepositCollection, isGestoriaCollection, salePrincipalBalance } from '../utils/collectionDestination.js';
import { normalizeCurrency } from '../utils/saleCommercial.js';
import { computeIncomeOwnership } from './treasuryStrategicService.js';
import { CONCRETIZED_SALE_STATUSES } from './tradeInChainService.js';
import { localDate, storedDate, purchaseDecisionContext, simulatePurchaseDecision } from './purchaseDecision.js';

const pendingStatus = ['pendiente', 'parcial', 'vencida', 'reprogramada'];
const vehicleLabel = row => [row?.brand, row?.name, row?.year].filter(Boolean).join(' ');
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function ownPortion(amount, currency, sale) {
    const car = sale?.vehicleId;
    const verified = car?.agencyOwned === true && !car.consignedBy && !sale.consignationOwnerId &&
        !sale.vehicleOwnerName && !sale.ownerName;
    return verified ? computeIncomeOwnership({ amount, currency, vehicleId: car }).propioAmount : 0;
}

async function unscheduledCollections(Sale) {
    const coveredSales = await Installment.distinct('saleId', { saleId: { $ne: null }, status: { $ne: 'anulada' } });
    const sales = await Sale.find({ _id: { $nin: coveredSales }, status: { $in: CONCRETIZED_SALE_STATUSES },
        isManualImport: { $ne: true }, paymentMethod: { $in: ['contado', 'permuta'] } })
        .select('status salePrice saleCurrency vehicleId exchangeRate tradeInTotalAmount depositAppliedAmount depositAppliedCurrency reservationId consignationOwnerId vehicleOwnerName')
        .populate('vehicleId', 'brand name year investor jointOwnership consignedBy agencyOwned ownerName').lean();
    const reservations = sales.map(row => row.reservationId).filter(Boolean);
    const transactions = await Transaction.find({
        $or: [{ saleId: { $in: sales.map(row => row._id) } }, { reservationId: { $in: reservations } }],
        status: { $in: ['activo', 'Completado'] }, type: { $in: ['Ingreso', 'Egreso'] }
    }).select('saleId reservationId status type currency amount paymentDestination source description concept').lean();
    const byKey = Map.groupBy(transactions, tx => String(tx.saleId || tx.reservationId));
    return sales.flatMap(sale => {
        const direct = byKey.get(String(sale._id)) || [];
        const deposits = (byKey.get(String(sale.reservationId)) || []).filter(tx => isDepositCollection(tx, sale));
        const amount = salePrincipalBalance(sale, [...direct, ...deposits]);
        if (!(amount > 0)) return [];
        return [{ id: 'sale-' + sale._id, label: vehicleLabel(sale.vehicleId) || 'Saldo de venta',
            status: 'venta ' + sale.status, currency: sale.saleCurrency, amount, dueDate: null,
            available: ownPortion(amount, sale.saleCurrency, sale) }];
    });
}

async function loadContext(getDashboard, Sale) {
    const now = new Date();
    const dashboardRead = getDashboard({ readOnly: true });
    const [dashboard, installments, balances, planning] = await Promise.all([
        dashboardRead,
        Installment.find({ status: { $in: pendingStatus }, isHistoricallyRegularized: { $ne: true } })
            .select('amount paidAmount status currency dueDate rescheduledDate concept vehicleId saleId')
            .populate('vehicleId', 'brand name year')
            .populate({ path: 'saleId', select: 'status vehicleId consignationOwnerId ownerName commissionSettings vehicleOwnerName',
                populate: { path: 'vehicleId', select: 'brand name year investor jointOwnership consignedBy agencyOwned ownerName' } }).lean(),
        unscheduledCollections(Sale),
        loadAtlasPlanningSnapshot({ now, horizonDays: 365, getDashboard: () => dashboardRead })
    ]);
    const pending = installments.flatMap(row => {
        const sale = row.saleId;
        if (sale && !CONCRETIZED_SALE_STATUSES.includes(sale.status)) return [];
        const car = sale?.vehicleId;
        const amount = Math.max(0, Math.round((row.amount - (row.paidAmount || 0)) * 100) / 100);
        const available = ownPortion(amount, row.currency, sale);
        return [{ id: String(row._id), label: vehicleLabel(car || row.vehicleId) || row.concept || 'Cuota',
            status: row.status, currency: row.currency, amount, available, dueDate: row.rescheduledDate || row.dueDate ? storedDate(row.rescheduledDate || row.dueDate) : null }];
    });
    return purchaseDecisionContext(dashboard, [...pending, ...balances], planning);
}

async function referencesFor(input, Car, Sale) {
    const brand = typeof input.brand === 'string' ? input.brand.trim().slice(0, 60) : '';
    const model = typeof input.model === 'string' ? input.model.trim().slice(0, 80) : '';
    if (!brand || !model) return { stock: [], sales: [] };
    const filter = { brand: new RegExp('^' + escape(brand) + '$', 'i'),
        name: new RegExp('(?:^|\\s)' + escape(model) + '(?:$|\\s)', 'i') };
    const [stock, similar] = await Promise.all([
        Car.find({ ...filter, status: { $in: ['Disponible', 'Reservado', 'Pausado'] } })
            .select('brand name year status price currency infoAuto').limit(25).lean(),
        Car.find(filter).distinct('_id')
    ]);
    const delivered = await Sale.find({ vehicleId: { $in: similar }, status: 'entregada' })
        .select('vehicleId clientId saleDate salePrice saleCurrency paymentMethod tradeInTotalAmount')
        .populate('clientId', 'locality').populate('vehicleId', 'brand name year')
        .sort({ saleDate: -1 }).lean();
    const city = delivered.filter(row => /^comodoro rivadavia$/i.test(row.clientId?.locality?.trim())).slice(0, 12);
    const saleIds = city.map(row => row._id);
    const [payments, installments] = await Promise.all([
        Transaction.find({ saleId: { $in: saleIds }, type: 'Ingreso', status: { $in: ['activo', 'Completado'] } })
            .select('saleId amount date currency paymentDestination').lean(),
        Installment.find({ saleId: { $in: saleIds }, status: { $ne: 'anulada' } })
            .select('saleId status').lean()
    ]);
    return { stock: stock.map(row => ({ label: vehicleLabel(row), status: row.status, price: row.price, currency: normalizeCurrency(row.currency),
        infoAuto: row.infoAuto?.valor > 0 ? { price: row.infoAuto.valor, currency: row.infoAuto.currency,
            edition: row.infoAuto.edicion, date: row.infoAuto.lastSyncAt } : null })),
    sales: city.map(row => {
        const belongs = item => String(item.saleId) === String(row._id);
        const receipts = payments.filter(item => belongs(item) && item.currency === row.saleCurrency && !isGestoriaCollection(item));
        const installmentsForSale = installments.filter(belongs);
        const fullyRecorded = !installmentsForSale.some(item => pendingStatus.includes(item.status)) &&
            receipts.length > 0 && receipts.reduce((total, item) => total + item.amount, 0) >= row.salePrice;
        const dates = receipts.map(item => item.date).filter(Boolean);
        const collectionDays = fullyRecorded && dates.length === receipts.length ?
            Math.round((Date.parse(localDate(Math.max(...dates.map(date => date.getTime())))) - Date.parse(localDate(row.saleDate))) / 86400000) : null;
        return { label: vehicleLabel(row.vehicleId), date: localDate(row.saleDate), price: row.salePrice, currency: row.saleCurrency,
            paymentMethod: row.paymentMethod, collectionDays: Number.isFinite(collectionDays) && collectionDays >= 0 ? collectionDays : null };
    }) };
}

export function registerPurchaseDecision(app, { base, guard, protect, getDashboard, Car, Sale }) {
    app.get(base + '/decision', ...guard, protect(async (req, res) => {
        res.json(await loadContext(getDashboard, Sale));
    }));
    app.post(base + '/decision', ...guard, protect(async (req, res) => {
        const context = await loadContext(getDashboard, Sale);
        let result;
        try {
            result = simulatePurchaseDecision(req.body || {}, context);
        } catch (error) {
            if (!(error instanceof RangeError)) throw error;
            return res.status(400).json({ message: error.message });
        }
        const references = await Promise.all(req.body.cars.map(car => referencesFor(car, Car, Sale)));
        res.json({ context, result, references });
    }));
}
