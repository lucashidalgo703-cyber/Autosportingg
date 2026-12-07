// src/routes/permanentAuditRoutes.js
// Rutas de Auditoría empresarial permanente (Intelligence 2.0 - Entrega 5):
// - GET  /api/admin/permanent-audit       -> lectura de incidencias y última corrida persistida (solo propietario)
// - POST /api/admin/permanent-audit/run   -> ejecución manual «Revisar ahora» (solo propietario)
// - GET/POST /api/internal/jobs/permanent-audit -> ejecución automática programada (CRON_SECRET)

import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import connectDB from '../config/db.js';
import {
    executePermanentAudit,
    getPermanentAuditState,
    runPermanentAuditManual
} from '../services/permanentAuditService.js';

const privateHeaders = res => res.set({
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'X-Content-Type-Options': 'nosniff'
});

const endpoint = fn => async (req, res) => {
    try {
        await connectDB();
        res.json(await fn(req));
    } catch (error) {
        const status = error.status || 503;
        if (!error.status) console.error('Auditoría permanente:', error);
        // Never leak financial figures on 401/403 or errors
        res.status(status).json({
            message: error.status ? error.message : 'No se pudo completar la consulta de auditoría permanente.'
        });
    }
};

export function createPermanentAuditRouter({ authenticate }) {
    const router = Router();
    router.use((_req, res, next) => { privateHeaders(res); next(); }, authenticate);
    router.get('/', endpoint(req => getPermanentAuditState(req.user, req.query || {})));
    router.post('/run', endpoint(req => runPermanentAuditManual(req.user, { query: req.query || {} })));
    return router;
}

export function permanentAuditCron(req, res) {
    privateHeaders(res);
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret || process.env.AUTOSPORTING_PERMANENT_AUDIT_SCHEDULE !== '1') {
        return res.status(503).json({ message: 'La ejecución programada de auditoría permanente está deshabilitada.' });
    }
    const expected = Buffer.from('Bearer ' + secret);
    const supplied = Buffer.from(req.get('authorization') || '');
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
        return res.sendStatus(401);
    }
    return endpoint(() => executePermanentAudit({
        trigger: 'programada',
        scope: 'completa',
        triggeredBy: 'Sistema (tarea programada)'
    }))(req, res);
}
