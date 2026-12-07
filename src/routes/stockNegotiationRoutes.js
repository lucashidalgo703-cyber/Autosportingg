import { Router } from 'express';
import connectDB from '../config/db.js';
import { getStockNegotiation, simulateStockNegotiation, simulateStockTradeInNegotiation, setGeneralNegotiationRule, setVehicleNegotiationRule, clearVehicleNegotiationRule, completeStockNegotiationPlate } from '../services/stockNegotiationService.js';
import { recordTradeInDecisionMemory, linkDecisionMemoryOutcome, findComparableTradeInMemories } from '../services/businessMemoryService.js';

const endpoint = callback => async (req, res) => {
    try { await connectDB(); res.json(await callback(req)); }
    catch (error) {
        const status = error.status || 503;
        const message = error.status ? error.message : 'No se pudo consultar la negociación. Actualizá y volvé a intentar.';
        // Never leak financial payload on 401/403; only attach structured payload on owner-verified 409 reconfirmation.
        if (status === 409 && error.payload && typeof error.payload === 'object') {
            return res.status(409).json({ message, ...error.payload });
        }
        res.status(status).json({ message });
    }
};

export function createStockNegotiationRouter({ authenticate }) {
    const router = Router();
    router.use((_req, res, next) => {
        res.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff' }); next();
    }, authenticate);
    router.get('/', endpoint(req => getStockNegotiation(req.user, req.query)));
    router.get('/memory/comparables', endpoint(req => findComparableTradeInMemories(req.user, req.query)));
    router.post('/memory/:memoryId/link-outcome', endpoint(req => linkDecisionMemoryOutcome(req.user, req.params.memoryId, req.body || {})));
    router.post('/memory/:memoryId/refresh-outcome', endpoint(req => linkDecisionMemoryOutcome(req.user, req.params.memoryId, {})));
    router.post('/:id/memory', endpoint(req => recordTradeInDecisionMemory(req.user, req.params.id, req.body || {})));
    router.put('/rule', endpoint(req => setGeneralNegotiationRule(req.user, req.body)));
    router.put('/:id/rule', endpoint(req => setVehicleNegotiationRule(req.user, req.params.id, req.body)));
    router.delete('/:id/rule', endpoint(req => clearVehicleNegotiationRule(req.user, req.params.id, req.body)));
    router.post('/:id/simulate', endpoint(req => simulateStockNegotiation(req.user, req.params.id, req.body)));
    router.post('/:id/simulate-trade-in', endpoint(req => simulateStockTradeInNegotiation(req.user, req.params.id, req.body)));
    router.patch('/:id/plate', endpoint(req => completeStockNegotiationPlate(req.user, req.params.id, req.body)));
    return router;
}
