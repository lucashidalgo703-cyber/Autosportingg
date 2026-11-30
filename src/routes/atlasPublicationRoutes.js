import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import connectDB from '../config/db.js';
import { assignPublications, canUsePublicationQuality, getPublicationBoard, recordPriceReview,
    requestExtraReview, syncPublicationTasks, updatePublicationTask } from '../services/atlasPublicationQualityService.js';

const privateHeaders = res => res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
const endpoint = fn => async (req, res) => {
    try {
        await connectDB();
        res.json(await fn(req));
    } catch (error) {
        if (!error.status) console.error('Control de publicaciones:', error.name);
        res.status(error.status || 503).json({ message: error.status ? error.message : 'No se pudo completar la consulta de publicaciones.' });
    }
};
const ownerOnly = (req, res, next) => req.user?.role === 'owner'
    ? next() : res.status(403).json({ message: 'Acción reservada a Dirección.' });

export function createAtlasPublicationRouter({ authenticate }) {
    const router = Router();
    router.use((_req, res, next) => { privateHeaders(res); next(); }, authenticate,
        (req, res, next) => canUsePublicationQuality(req.user) ? next() : res.status(403).json({ message: 'Acceso restringido.' }));
    router.get('/', endpoint(req => getPublicationBoard(req.user, req.query.vehicleId)));
    router.post('/assign', ownerOnly, endpoint(req => assignPublications(req.body)));
    router.post('/sync', ownerOnly, endpoint(() => syncPublicationTasks()));
    router.post('/vehicles/:id/extra', ownerOnly, endpoint(req => requestExtraReview(req.params.id, req.body || {})));
    router.post('/vehicles/:id/price-reviews', ownerOnly, endpoint(req => recordPriceReview(req.params.id, req.body, req.user)));
    router.post('/tasks/:id', endpoint(req => updatePublicationTask(req.params.id, req.body, req.user)));
    return router;
}

export function atlasPublicationCron(req, res) {
    privateHeaders(res);
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret || process.env.AUTOSPORTING_ATLAS_PUBLICATION_SCHEDULE !== '1') {
        return res.status(503).json({ message: 'La agenda automática de publicaciones está deshabilitada.' });
    }
    const expected = Buffer.from('Bearer ' + secret);
    const supplied = Buffer.from(req.get('authorization') || '');
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return res.sendStatus(401);
    return endpoint(() => syncPublicationTasks(new Date(), null, true))(req, res);
}
