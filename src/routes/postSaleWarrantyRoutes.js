// src/routes/postSaleWarrantyRoutes.js
// Rutas de Posventa y Garantías (Intelligence 2.0 - Entrega 6).

import { Router } from 'express';
import connectDB from '../config/db.js';
import {
    addPostSaleWarrantyRepair,
    createPostSaleWarrantyCase,
    decidePostSaleWarrantyCoverage,
    getSalePostSaleWarrantyDossier,
    listPostSaleWarrantyCases,
    recordPostSaleWarrantyPayment
} from '../services/postSaleWarrantyService.js';

const endpoint = fn => async (req, res) => {
    try {
        await connectDB();
        res.json(await fn(req));
    } catch (error) {
        const status = error.status || 503;
        if (!error.status) console.error('Posventa y garantías:', error);
        res.status(status).json({
            message: error.status ? error.message : 'No se pudo completar la consulta de posventa y garantías.'
        });
    }
};

export function createPostSaleWarrantyRouter({ authenticate }) {
    const router = Router();
    router.use((_req, res, next) => {
        res.set({
            'Cache-Control': 'private, no-store',
            'Referrer-Policy': 'no-referrer',
            'X-Robots-Tag': 'noindex, nofollow, noarchive',
            'X-Content-Type-Options': 'nosniff'
        });
        next();
    }, authenticate);

    router.get('/', endpoint(req => listPostSaleWarrantyCases(req.user, req.query || {})));
    router.get('/sale/:saleId', endpoint(req => getSalePostSaleWarrantyDossier(req.user, req.params.saleId, req.query || {})));
    router.post('/', endpoint(req => createPostSaleWarrantyCase(req.user, req.body || {})));
    router.patch('/:id/decision', endpoint(req => decidePostSaleWarrantyCoverage(req.user, req.params.id, req.body || {})));
    router.post('/:id/repairs', endpoint(req => addPostSaleWarrantyRepair(req.user, req.params.id, req.body || {})));
    router.patch('/:id/payment', endpoint(req => recordPostSaleWarrantyPayment(req.user, req.params.id, req.body || {})));
    return router;
}
