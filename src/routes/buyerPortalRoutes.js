import { Router } from 'express';
import multer from 'multer';
import connectDB from '../config/db.js';
import * as portal from '../services/buyerPortalService.js';
import { gptRequestQuota } from '../services/gptExpenseOAuthService.js';
import { buyerPortalAccessHistory, recordBuyerPortalView } from '../services/buyerPortalAccessService.js';
import { getBuyerDocumentNotification, retryBuyerDocumentNotification } from '../services/buyerDocumentNotificationService.js';
import * as delivery from '../services/buyerDeliveryDocumentService.js';
const paymentService = async (name, ...args) => (await import('../services/buyerPaymentProofService.js'))[name](...args);

const bearer = req => req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
const sessionCookie = 'autosporting_buyer_session';
const rememberedSession = req => {
    const value = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(sessionCookie + '='));
    try { return value ? decodeURIComponent(value.slice(sessionCookie.length + 1)) : ''; }
    catch { return ''; }
};
const cookieOptions = req => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    path: '/api/buyer-portal/' + encodeURIComponent(req.params.token) });
const sameOrigin = req => {
    try {
        const origin = new URL(req.get('origin'));
        return ['http:', 'https:'].includes(origin.protocol) && origin.host.toLowerCase() === String(req.get('host')).toLowerCase()
            && (process.env.NODE_ENV !== 'production' || origin.protocol === 'https:');
    } catch { return false; }
};
const cookieMutationAllowed = req => bearer(req) || sameOrigin(req);
const browserVerificationAllowed = req => req.get('origin') ? sameOrigin(req)
    : !['cross-site', 'same-site'].includes(req.get('sec-fetch-site'));
const endpoint = fn => async (req, res) => {
    try { await connectDB(); const result = await fn(req, res); if (!res.headersSent) res.json(result); }
    catch (error) {
        const status = error.status || (error instanceof multer.MulterError ? (error.code === 'LIMIT_FILE_SIZE' ? 413 : 400) : 503);
        // Never log link tokens, verification codes, files, or buyer details.
        if (!res.headersSent) res.status(status).json({ message: error.status ? error.message : status === 413 ? 'Cada archivo admite hasta 3 MB.' : 'No se pudo completar la solicitud. Reintentá.' });
    }
};
const headers = (_req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
    next();
};
const privateUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1, fields: 15, parts: 17, fieldSize: 3000 } }).single('file');
const uploaded = handler => (req, res) => privateUpload(req, res, error => {
    if (error) return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ message: 'Subí un archivo de hasta 3 MB por vez.' });
    void endpoint(handler)(req, res);
});
export function createAdminBuyerPortalRouter({ authenticate }) {
    const router = Router(); router.use(headers, authenticate);
    router.get('/sales/:id', endpoint(req => portal.portalConfiguration(req.user, req.params.id)));
    router.get('/sales/:id/access', endpoint(req => buyerPortalAccessHistory(req.user, req.params.id)));
    router.put('/sales/:id', endpoint(req => portal.configurePortal(req.user, req.params.id, req.body)));
    router.delete('/sales/:id', endpoint(req => portal.revokePortal(req.user, req.params.id)));
    router.patch('/sales/:id/tracking', endpoint(req => portal.updatePortalTracking(req.user, req.params.id, req.body)));
    router.get('/documents', endpoint(req => portal.adminDocuments(req.user, req.query)));
    router.post('/documents', uploaded(req => portal.uploadAdminTradeInDocument(req.user, req.body, req.file)));
    router.patch('/documents/:id', endpoint(req => portal.reviewBuyerDocument(req.user, req.params.id, req.body)));
    router.post('/documents/:id/access', endpoint(req => portal.documentAccess(req.params.id, null, req.user)));
    router.get('/documents/:id/notification', endpoint(req => getBuyerDocumentNotification(req.user, req.params.id)));
    router.post('/documents/:id/notification/retry', endpoint(req => retryBuyerDocumentNotification(req.user, req.params.id)));
    router.patch('/requirements/original', endpoint(req => portal.markOriginal(req.user, req.body)));
    router.get('/sales/:id/delivery-documents', endpoint(req => delivery.adminDeliveryDocuments(req.user, req.params.id)));
    router.post('/sales/:id/delivery-documents', uploaded(req => delivery.uploadDeliveryDocument(req.user, req.params.id, req.body, req.file)));
    router.patch('/delivery-documents/:id', endpoint(req => delivery.editDeliveryDocument(req.user, req.params.id, req.body)));
    router.post('/delivery-documents/:id/publish', endpoint(req => delivery.publishDeliveryDocument(req.user, req.params.id, req.body)));
    router.post('/delivery-documents/:id/withdraw', endpoint(req => delivery.withdrawDeliveryDocument(req.user, req.params.id, req.body)));
    router.post('/delivery-documents/:id/access', endpoint(req => delivery.deliveryDocumentAccess(req.params.id, { adminUser: req.user, download: req.body?.download === true })));
    router.get('/delivery-documents/:id/notification', endpoint(async req => (await import('../services/buyerDeliveryNotificationService.js')).getBuyerDeliveryNotification(req.user, req.params.id)));
    router.post('/delivery-documents/:id/notification/retry', endpoint(async req => (await import('../services/buyerDeliveryNotificationService.js')).retryBuyerDeliveryNotification(req.user, req.params.id)));
    router.get('/sales/:id/payment-proofs', endpoint(req => paymentService('adminPaymentProofs', req.user, req.params.id)));
    router.post('/payment-proofs/:id/review', endpoint(req => paymentService('reviewPaymentProof', req.user, req.params.id, req.body)));
    router.post('/payment-proofs/:id/access', endpoint(req => paymentService('paymentProofAccess', req.params.id, null, req.user, req.body?.download === true)));
    router.get('/payment-proofs/:id/notification', endpoint(async req => (await import('../services/buyerPaymentNotificationService.js')).getBuyerPaymentNotification(req.user, req.params.id)));
    router.post('/payment-proofs/:id/notification/retry', endpoint(async req => (await import('../services/buyerPaymentNotificationService.js')).retryBuyerPaymentNotification(req.user, req.params.id)));
    return router;
}
export function createBuyerPortalRouter() {
    const router = Router(); router.use(headers);
    router.get('/files/:id', endpoint(async (req, res) => {
        const doc = req.query.kind === 'delivery' ? await delivery.readDeliveryPortalFile(req.params.id, req.query.access)
            : req.query.kind === 'payment' ? await paymentService('readPaymentProofFile', req.params.id, req.query.access)
                : req.query.kind === undefined ? await portal.readPrivateDocument(req.params.id, req.query.access)
                    : (() => { throw portal.portalError('Archivo no disponible.', 404); })();
        const extension = ({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' })[doc.mimeType] || 'bin';
        const name = String(doc.fileName || 'documento').replace(/[\x00-\x1f\x7f/\\"']/g, '_').replace(/\.[^.]{1,12}$/, '').slice(0, 140) + '.' + extension;
        const encoded = encodeURIComponent(name).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16));
        res.set({ 'Content-Type': doc.mimeType, 'Content-Disposition': `${doc.download ? 'attachment' : 'inline'}; filename="documento.${extension}"; filename*=UTF-8''${encoded}`,
            'Content-Security-Policy': "sandbox; default-src 'none'; frame-ancestors 'self'", 'Cross-Origin-Resource-Policy': 'same-origin' });
        res.send(doc.buffer);
    }));
    router.get('/:token/info', endpoint(req => portal.portalInfo(req.params.token)));
    router.post('/:token/challenge', endpoint(req => {
        if (!browserVerificationAllowed(req)) throw portal.portalError('Abrí el portal desde su enlace para verificar tu acceso.', 403);
        return portal.sendBuyerChallenge(req.params.token, req.ip);
    }));
    router.post('/:token/verify', endpoint(async (req, res) => {
        if (!browserVerificationAllowed(req)) throw portal.portalError('Abrí el portal desde su enlace para verificar tu acceso.', 403);
        // The browser credential is inaccessible to page scripts and is never
        // returned in JSON or placed in localStorage/sessionStorage.
        const result = await portal.verifyBuyerChallenge(req.params.token, req.body, req.ip);
        res.cookie(sessionCookie, result.sessionToken, { ...cookieOptions(req), expires: result.expiresAt,
            maxAge: Math.max(0, result.expiresAt.getTime() - Date.now()) });
        return { expiresAt: result.expiresAt };
    }));
    router.post('/:token/logout', endpoint(async (req, res) => {
        if (!cookieMutationAllowed(req)) throw portal.portalError('Abrí el portal desde su enlace para cerrar el acceso.', 403);
        const result = await portal.revokeBuyerSession(bearer(req) || rememberedSession(req));
        res.clearCookie(sessionCookie, cookieOptions(req));
        return result;
    }));
    const authenticated = async (req, res, next) => {
        try {
            await connectDB();
            const authorization = bearer(req), remembered = rememberedSession(req);
            if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !authorization && remembered && !sameOrigin(req)) {
                throw portal.portalError('Abrí el portal desde su enlace para continuar.', 403);
            }
            req.buyer = await portal.buyerSession(req.params.token, authorization || remembered);
            await gptRequestQuota('buyer-portal:' + req.buyer.portal._id, 90);
            next();
        } catch (error) { res.status(error.status || 503).json({ message: error.status ? error.message : 'No se pudo validar el acceso.' }); }
    };
    router.get('/:token/session', authenticated, endpoint(async req => {
        const data = await portal.portalData(req.buyer.sale, req.buyer.portal);
        // Operational access history is best effort and contains no credential,
        // raw IP or user-agent. A telemetry failure must not block the buyer.
        try { await recordBuyerPortalView(req.buyer, req); } catch {}
        return { ...data, sessionExpiresAt: new Date(req.buyer.session.exp * 1000) };
    }));
    const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1, fields: 15, parts: 17, fieldSize: 3000 } }).single('file');
    router.post('/:token/documents', authenticated, (req, res) => upload(req, res, error => {
        if (error) return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ message: 'Subí un archivo de hasta 3 MB por vez.' });
        void endpoint(request => portal.uploadBuyerDocument(request.buyer, request.body, request.file))(req, res);
    }));
    router.post('/:token/documents/:id/access', authenticated, endpoint(req => portal.documentAccess(req.params.id, req.buyer)));
    router.delete('/:token/documents/:id', authenticated, endpoint(req => portal.removeBuyerDocument(req.buyer, req.params.id)));
    router.get('/:token/delivery-documents', authenticated, endpoint(req => delivery.buyerDeliveryDocuments(req.buyer)));
    router.post('/:token/delivery-documents/:id/access', authenticated, endpoint(req => delivery.deliveryDocumentAccess(req.params.id, { context: req.buyer, download: req.body?.download === true })));
    router.get('/:token/payments', authenticated, endpoint(req => paymentService('buyerPaymentData', req.buyer)));
    router.post('/:token/payments', authenticated, uploaded(req => paymentService('uploadPaymentProof', req.buyer, req.body, req.file)));
    router.post('/:token/payments/:id/access', authenticated, endpoint(req => paymentService('paymentProofAccess', req.params.id, req.buyer, null, req.body?.download === true)));
    return router;
}
