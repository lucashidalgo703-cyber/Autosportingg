import { Router } from 'express';
import AtlasPlanningScenario from '../models/AtlasPlanningScenario.js';
import { loadAtlasPlanningSnapshot } from '../services/atlasFinancialPlanningSource.js';
import { atlasFinancialCalendar, simulatePurchaseLot } from '../services/atlasFinancialPlanning.js';
import connectDB from '../config/db.js';
import { dateAt } from '../services/financialPilotLiquidity.js';

const badInput = message => Object.assign(new Error(message), { status: 400 });
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const validId = value => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
const balances = { ARS: { usable: null, floor: null }, USD: { usable: null, floor: null } };
const validMoney = value => Number.isSafeInteger(value) && value >= 0 && value <= 1e14;
const validDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value + 'T12:00:00Z')) && new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value;
function validatePurchaseEditor(payload) {
    const has = key => Object.hasOwn(payload, key);
    const invalid = label => { throw badInput('Revisá ' + label + ' del escenario de compra.'); };
    if (has('version') && payload.version !== 1) invalid('la versión');
    for (const key of ['provider', 'location']) if (has(key) && (typeof payload[key] !== 'string' || payload[key].length > 150)) invalid('el proveedor o la ubicación');
    if (has('includeObligations') && typeof payload.includeObligations !== 'boolean') invalid('la opción de compromisos');
    // Required monetary inputs are checked by the calculation engine below.
    // These optional editor fields must also be safe to recover in React.
    if (!Array.isArray(payload.vehicles)) return;
    for (const unit of payload.vehicles) {
        if (!isObject(unit)) invalid('las unidades');
        if (Object.hasOwn(unit, 'name') && typeof unit.name !== 'string') invalid('el nombre de una unidad');
        if (Object.hasOwn(unit, 'sourceId') && unit.sourceId !== null && (typeof unit.sourceId !== 'string' || unit.sourceId.length > 120)) invalid('la referencia de Stock');
        for (const key of ['saleDate', 'collectionDate']) {
            if (unit[key] != null && unit[key] !== '' && (!validDay(unit[key]) || unit[key] < payload.start || unit[key] > dateAt(payload.start, 90))) invalid('las fechas estimadas');
        }
        if (Object.hasOwn(unit, 'receipt') && unit.receipt !== null && !validMoney(unit.receipt)) invalid('el cobro propio estimado');
        if ((unit.collectionDate || unit.receipt != null) && (!unit.collectionDate || !validMoney(unit.receipt) || unit.receipt <= 0)) invalid('la fecha e importe del cobro propio');
        if (unit.saleDate && unit.collectionDate && unit.collectionDate < unit.saleDate) invalid('el orden de venta y cobro');
    }
    if (has('excluded') && (!Array.isArray(payload.excluded) || payload.excluded.length > 40 ||
        new Set(payload.excluded).size !== payload.excluded.length || payload.excluded.some(id => typeof id !== 'string' || !payload.vehicles.some(unit => unit.id === id)))) invalid('las unidades excluidas');
    if (has('discounts') && (!isObject(payload.discounts) || Object.entries(payload.discounts).some(([currency, value]) => !['ARS', 'USD'].includes(currency) || !validMoney(value)))) invalid('los descuentos');
    if (has('sharedCosts') && (!Array.isArray(payload.sharedCosts) || payload.sharedCosts.length > 40 || payload.sharedCosts.some(cost =>
        !isObject(cost) || typeof cost.label !== 'string' || !cost.label.trim() || cost.label.length > 150 ||
        !['ARS', 'USD'].includes(cost.currency) || !['equal', 'value'].includes(cost.method) || !validMoney(cost.amount)))) invalid('los gastos compartidos');
    if (has('paymentPlan')) {
        if (!Array.isArray(payload.paymentPlan) || payload.paymentPlan.length > 40) invalid('el plan de pagos');
        const portions = payload.paymentPlan.map(payment => {
            if (!isObject(payment) || !validDay(payment.date) || payment.date < payload.start || payment.date > dateAt(payload.start, 90) ||
                !['string', 'number'].includes(typeof payment.percent) || !/^\d+(?:\.\d{1,2})?$/.test(String(payment.percent))) invalid('cada cuota del plan de pagos');
            const portion = Math.round(Number(payment.percent) * 100);
            if (!Number.isSafeInteger(portion) || portion <= 0 || portion > 10000) invalid('los porcentajes del plan de pagos');
            return portion;
        });
        if (portions.length && portions.reduce((sum, value) => sum + value, 0) !== 10000) invalid('el total del plan de pagos');
    }
}
function safeJson(value, depth = 0) {
    if (depth > 12) throw badInput('El escenario contiene demasiados niveles.');
    if (value === null || ['string', 'boolean'].includes(typeof value)) return;
    if (typeof value === 'number' && Number.isFinite(value)) return;
    if (Array.isArray(value)) {
        if (value.length > 500) throw badInput('El escenario contiene demasiados elementos.');
        value.forEach(item => safeJson(item, depth + 1));
        return;
    }
    if (!isObject(value)) throw badInput('El escenario debe contener datos JSON válidos.');
    for (const [key, item] of Object.entries(value)) {
        if (key.length > 120 || /[.$]/.test(key) || ['__proto__', 'prototype', 'constructor'].includes(key)) throw badInput('El escenario contiene una clave no válida.');
        safeJson(item, depth + 1);
    }
}
export function validateAtlasScenario(body) {
    if (!isObject(body) || Object.keys(body).some(key => !['name', 'kind', 'payload'].includes(key)) ||
        typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120 ||
        !['purchase_lot', 'calendar'].includes(body.kind) || !isObject(body.payload)) throw badInput('Ingresá un nombre y un escenario de Atlas válido.');
    safeJson(body.payload);
    if (Object.hasOwn(body.payload, 'version') && body.payload.version !== 1) throw badInput('La versión del escenario no es compatible.');
    if (Buffer.byteLength(JSON.stringify(body.payload), 'utf8') > 100000) throw badInput('El escenario supera los 100 KB.');
    if (['balances', 'events', 'token', 'treasuryToken', 'ownerId'].some(key => Object.hasOwn(body.payload, key))) throw badInput('Guardá parámetros de simulación; los saldos se consultan de nuevo al recuperar.');
    try {
        if (body.kind === 'purchase_lot') {
            const { vehicles, combinations, start } = body.payload;
            simulatePurchaseLot({ vehicles, combinations, start, balances });
            validatePurchaseEditor(body.payload);
        } else {
            const { currency, scenario, horizon, view, incomeDelay = 0, extraAmount = 0 } = body.payload;
            if (!['ARS', 'USD'].includes(currency) || !['upcoming', 'day', 'week', 'month'].includes(view) || !validMoney(extraAmount)) throw badInput('Los parámetros del calendario no son válidos.');
            atlasFinancialCalendar({ start: '2026-01-01', balances, events: [], scenario, horizon, incomeDelay });
        }
    } catch (error) { throw badInput(error.message); }
    return { name: body.name.trim(), kind: body.kind, payload: body.payload };
}
const serialize = value => ({ id: String(value._id), name: value.name, kind: value.kind, payload: value.payload,
    createdAt: value.createdAt, updatedAt: value.updatedAt });

export function createAtlasFinancialPlanningRouter({ authenticate, unlockTreasury, loadSnapshot = loadAtlasPlanningSnapshot }) {
    const router = Router();
    router.use((req, res, next) => { res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }); next(); });
    router.use(authenticate, (req, res, next) => {
        if (req.user?.role !== 'owner' || !validId(String(req.user.id || req.user.userId || ''))) return res.status(403).json({ message: 'La planificación financiera está reservada al propietario.' });
        next();
    }, unlockTreasury);
    const protect = handler => async (req, res) => {
        try { await connectDB(); await handler(req, res); }
        catch (error) {
            if (!error.status) console.error('Planificación financiera Atlas:', error);
            res.status(error.status || 500).json({ message: error.status ? error.message : 'No se pudo completar la consulta de Atlas.' });
        }
    };
    const owner = req => req.user.id || req.user.userId;
    router.get('/snapshot', protect(async (_req, res) => res.json(await loadSnapshot())));
    router.get('/scenarios', protect(async (req, res) => {
        const values = await AtlasPlanningScenario.find({ ownerId: owner(req) }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();
        res.json({ scenarios: values.map(serialize) });
    }));
    router.post('/scenarios', protect(async (req, res) => {
        const input = validateAtlasScenario(req.body);
        const value = await AtlasPlanningScenario.create({ ...input, ownerId: owner(req), createdBy: req.user.username || String(owner(req)) });
        res.status(201).json({ scenario: serialize(value) });
    }));
    router.get('/scenarios/:id', protect(async (req, res) => {
        if (!validId(req.params.id)) return res.status(400).json({ message: 'El identificador del escenario no es válido.' });
        const value = await AtlasPlanningScenario.findOne({ _id: req.params.id, ownerId: owner(req) }).lean();
        if (!value) return res.status(404).json({ message: 'No se encontró el escenario.' });
        res.json({ scenario: serialize(value) });
    }));
    return router;
}
