import { Router } from 'express';
import mongoose from 'mongoose';
import Account from '../models/Account.js';
import CashCount from '../models/CashCount.js';
import PhysicalCashEstimate from '../models/PhysicalCashEstimate.js';
import { ROLES } from '../utils/adminPermissions.js';

const eligible = { type: 'Efectivo', currency: 'ARS', isActive: { $ne: false } };
const stale = { message: 'La caja cambió. Revisá los datos actuales antes de guardar.' };

function row(account, estimate, countId) {
    const latestCountId = countId ? String(countId) : null;
    const estimatedWith = estimate?.cashCountId ? String(estimate.cashCountId) : null;
    return {
        id: String(account._id), name: account.name, lastCountId: latestCountId,
        amount: estimate && estimatedWith === latestCountId ? estimate.amount : null,
        revision: estimate?.revision ?? 0
    };
}

export function createPhysicalCashEstimateRouter(authenticate) {
    const router = Router();
    router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); }, authenticate);
    router.use((req, res, next) => {
        if (req.user?.role !== ROLES.OWNER) return res.status(403).json({ message: 'Solo disponible para el propietario.' });
        next();
    });
    router.get('/', async (_req, res) => {
        try {
            const accounts = await Account.find(eligible).select('_id name').sort({ name: 1, _id: 1 }).lean();
            const ids = accounts.map(account => account._id);
            const [estimates, counts] = await Promise.all([
                PhysicalCashEstimate.find({ _id: { $in: ids } }).lean(),
                CashCount.aggregate([
                    { $match: { accountId: { $in: ids }, currency: 'ARS' } },
                    { $sort: { countedAt: -1, _id: -1 } },
                    { $group: { _id: '$accountId', latest: { $first: '$_id' } } }
                ])
            ]);
            const byAccount = new Map(estimates.map(estimate => [String(estimate._id), estimate]));
            const countByAccount = new Map(counts.map(count => [String(count._id), count.latest]));
            return res.json(accounts.map(account => row(account, byAccount.get(String(account._id)), countByAccount.get(String(account._id)))));
        } catch {
            return res.status(503).json({ message: 'No se pudo consultar el efectivo estimado.' });
        }
    });
    router.put('/:accountId', async (req, res) => {
        const { amount, revision, lastCountId } = req.body || {};
        if (!mongoose.isObjectIdOrHexString(req.params.accountId) ||
            (lastCountId !== null && !mongoose.isObjectIdOrHexString(lastCountId)) ||
            !Number.isSafeInteger(revision) || revision < 0 ||
            typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 ||
            !Number.isSafeInteger(Math.round(amount * 100)) || Math.round(amount * 100) / 100 !== amount) {
            return res.status(400).json({ message: 'Revisá la cuenta y el importe en pesos (hasta dos decimales).' });
        }
        try {
            const account = await Account.findOne({ _id: req.params.accountId, ...eligible }).select('_id name').lean();
            if (!account) return res.status(404).json({ message: 'Cuenta de efectivo en pesos no disponible.' });
            const [count, current] = await Promise.all([
                CashCount.findOne({ accountId: account._id, currency: 'ARS' }).sort({ countedAt: -1, _id: -1 }).select('_id').lean(),
                PhysicalCashEstimate.findById(account._id).lean()
            ]);
            const previous = row(account, current, count?._id);
            if (previous.lastCountId !== lastCountId) return res.status(409).json(stale);
            if (previous.amount === amount) return res.json(previous);
            if (previous.revision !== revision) return res.status(409).json(stale);
            const updated = await PhysicalCashEstimate.findOneAndUpdate({ _id: account._id, revision }, {
                $set: { amount, cashCountId: count?._id || null }, $inc: { revision: 1 }
            }, { upsert: !current, new: true, runValidators: true }).lean();
            if (!updated) return res.status(409).json(stale);
            return res.json(row(account, updated, count?._id));
        } catch (err) {
            if (err?.code === 11000) return res.status(409).json(stale);
            return res.status(503).json({ message: 'No se pudo guardar la estimación.' });
        }
    });
    return router;
}
