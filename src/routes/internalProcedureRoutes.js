import { Router } from 'express';
import connectDB from '../config/db.js';
import { changeProcedure, createProcedure, getProcedureCenter, recordProcedureReading, seedProcedureDrafts } from '../services/internalProcedureService.js';
import { refreshOriginalProcedureDrafts } from '../services/internalProcedureDraftRefreshService.js';

const endpoint = handler => async (req, res) => {
    try {
        await connectDB();
        res.json(await handler(req));
    } catch (error) {
        if (!error.status) console.error('Procedimientos internos:', error.name);
        res.status(error.status || 503).json({ message: error.status ? error.message : 'No se pudo completar la consulta de procedimientos.' });
    }
};
export function createInternalProcedureRouter({ authenticate }) {
    const router = Router();
    router.use((_req, res, next) => {
        res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
        next();
    }, authenticate);
    router.get('/', endpoint(req => getProcedureCenter(req.user, req.query)));
    router.post('/', endpoint(req => createProcedure(req.body, req.user)));
    router.post('/seed', endpoint(req => seedProcedureDrafts(req.user, req.body)));
    router.post('/refresh-originals', endpoint(req => refreshOriginalProcedureDrafts(req.user)));
    router.post('/:id/workflow', endpoint(req => changeProcedure(req.params.id, req.body, req.user)));
    router.post('/:id/reading', endpoint(req => recordProcedureReading(req.params.id, req.body, req.user)));
    return router;
}
