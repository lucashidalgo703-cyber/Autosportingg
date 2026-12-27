import { recordAccountTransfer } from './src/services/accountTransferService.js';
import { getFixedExpensesForPeriod, createFixedExpense, updateFixedExpenseMonthlyInstance, updateMasterFixedExpense, deleteFixedExpense } from './src/services/fixedExpenseService.js';
import { completeSaleAtomic, getSaleVehicleOptions, changeSaleVehicleAtomic } from './src/services/saleCompletionService.js';
import { createReservationAtomic, updateReservationAtomic } from './src/services/reservationCreationService.js';
import { enforceSellerAccess, sellerScope, sellerVehicleDto } from './src/services/sellerAccessService.js';
import { operationalSales, operationalSale, updateOperationalSale } from './src/services/operationalSalesService.js';
import { recordCrmCollection, payInstallmentAtomic, updateInstallmentWithCashSync } from './src/services/collectionRecordingService.js';
import CollectionRecordingOperation from './src/models/CollectionRecordingOperation.js';
import BuyerPaymentProof from './src/models/BuyerPaymentProof.js';
import { isGestoriaCollection, saleDepositSummary } from './src/utils/collectionDestination.js';
import { loadMySaleReview } from './src/services/mySaleReviewService.js';
import { computeCommissionAmount, computeSaleProfit, validateCommissionPercent, parseDecimal, roundMoney } from './src/utils/saleCommercial.js';
import { resolveCarImageUpdate } from './src/utils/carImageOrder.js';
import { getStockPublication, getStockPublicationCar, stockPublicationDto, updateStockImages, updateStockPublication, getCatalogOrder, updateCatalogOrder } from './src/services/stockPublicationService.js';
import { publicCatalogQuery, PUBLIC_CATALOG_SORT } from './src/utils/catalogVisibility.js';
import { buildTradeInChain, validateTradeInLink, resolveOriginForCar } from './src/services/tradeInChainService.js';
import AnalyticsEvent from './src/models/AnalyticsEvent.js';
import CustomerVehicle from './src/models/CustomerVehicle.js';
import WorkshopProvider from './src/models/WorkshopProvider.js';
import WorkshopOrder, { canTransition } from './src/models/WorkshopOrder.js';
import { getDashboardPendientes } from './src/services/dashboardPendientes.js';
import { getDeliveryAlerts } from './src/services/dashboardDeliveryAlerts.js';
import WorkshopProviderQuote from './src/models/WorkshopProviderQuote.js';
import WorkshopEstimate from './src/models/WorkshopEstimate.js';
import { toWorkshopProviderDto, toCustomerVehicleDto, toWorkshopOrderDto, toWorkshopProviderQuoteDto, toWorkshopEstimateDto } from './src/utils/workshopDtos.js';
import { escapeRegex, handleMongoError } from './src/utils/workshopApiUtils.js';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import multer from 'multer';
import connectDB from './src/config/db.js';
import cloudinary from './src/config/cloudinary.js';
import Car from './src/models/Car.js';
import Lead from './src/models/Lead.js';
import Quote from './src/models/Quote.js';
import Client from './src/models/Client.js';
import Task from './src/models/Task.js';
import ActivityLog from './src/models/ActivityLog.js';
import Account from './src/models/Account.js';
import { isExpenseAccount } from './src/utils/expenseAccounts.js';
import { normalizeFinanceDate, financeDateBoundary } from './src/utils/financeDates.js';
import Transaction from './src/models/Transaction.js';
import Reservation from './src/models/Reservation.js';
import Sale from './src/models/Sale.js';
import Installment from './src/models/Installment.js';
import { buildMonthlyPlan } from './src/services/monthlyInstallmentPlan.js';
import {
    buildInstallmentPlanProgressMap,
    getInstallmentPlanProgress,
    resolveInstallmentClient,
    resolveInstallmentVehicle
} from './src/utils/installmentPlanProgress.js';
import { normalizeReceiptImageInput, persistReceiptImage } from './src/utils/receiptStorage.js';
import CrmTask from './src/models/CrmTask.js';
import AdminUser from './src/models/AdminUser.js';
import AuditLog from './src/models/AuditLog.js';
import NotificationReadState from './src/models/NotificationReadState.js';
import TeamGoal from './src/models/TeamGoal.js';
import Check from './src/models/Check.js';
import Loan from './src/models/Loan.js';
import FinanceBudget from './src/models/FinanceBudget.js';
import ExpenseQuotaAssignment from './src/models/ExpenseQuotaAssignment.js';
import { getCapitalSummary } from './src/services/capitalSummaryService.js';
import { getAdminStock, serializeStockCar, canReadStockFinances } from './src/services/inventoryStockService.js';
import { getVehicleOpportunityCost } from './src/services/stockOpportunityCostService.js';
import {
    getExpenseAssignmentSummary,
    assignQuotaToExpense,
    releaseQuotaAssignment,
    searchQuotasForExpense,
    createManualQuotaAndAssign,
    getQuotaCoveredExpenses
} from './src/services/expenseQuotaAssignmentService.js';
import * as xlsx from 'xlsx';
import { importDecemberQuotes } from './src/services/infoAutoDecemberRelease.js';
import { getInfoAutoConfig, saveInfoAutoConfig, testInfoAutoConnection, fetchInfoAutoPrice, syncCarInfoAuto, syncAllStockInfoAuto } from './src/services/infoAutoService.js';
import FinanceRecurringRule from './src/models/FinanceRecurringRule.js';
import CashCount from './src/models/CashCount.js';
import { createPhysicalCashEstimateRouter } from './src/routes/physicalCashEstimateRoutes.js';
import DailyCashClose from './src/models/DailyCashClose.js';
import BankReconciliation from './src/models/BankReconciliation.js';
import { readLedgers, appendLedgerEntry, availablePayments } from './src/services/ownerDebtLedger.js';
import { uploadScreenshotReconciliation, confirmReconciliationDecisions, getPopulatedReconciliation, loadCandidateTransactions, findBestMatchingTransaction, updateTransactionUserDetail } from './src/services/bankReconciliationService.js';
import { extractMovementsFromScreenshots } from './src/services/bankScreenshotExtractor.js';
import Settlement from './src/models/Settlement.js';
import Conversation from './src/models/Conversation.js';
import InternalMessage from './src/models/InternalMessage.js';
import { WhatsAppAdapter } from './src/lib/whatsappAdapter.js';
import { ArturitoService } from './src/services/ArturitoService.js';
import { EmailAdapter } from './src/lib/emailAdapter.js';
import CommunicationLog from './src/models/CommunicationLog.js';
import MessageTemplate from './src/models/MessageTemplate.js';
import NpsSurvey from './src/models/NpsSurvey.js';
import NpsResponse from './src/models/NpsResponse.js';
import ApprovalRequest from './src/models/ApprovalRequest.js';
import { submitIntake, resolveIntake, isIntakeApproval } from './src/services/intakeApprovalService.js';
import Suggestion from './src/models/Suggestion.js';
import TrashRecord from './src/models/TrashRecord.js';
import Opportunity from './src/models/Opportunity.js';
import Mandate from './src/models/Mandate.js';
import PersonalAsset from './src/models/PersonalAsset.js';
import CrmSettings from './src/models/CrmSettings.js';
import Complaint from './src/models/Complaint.js';
import { DailySummaryService } from './src/services/DailySummaryService.js';
import { getNextLeadAssignee, checkLeadSLA } from './src/services/leadRoutingService.js';
import { logAudit, logSystemAudit } from './src/utils/auditLogger.js';
import { getDolarBlueRate, setManualDolarBlueRate, getDolarBlueHistoricalSeries, resolveHistoricalRate } from './src/services/dolarService.js';
import { registerPurchaseAnalyzer } from './src/routes/purchaseAnalyzerRoutes.js';
import * as treasuryStrategicService from './src/services/treasuryStrategicService.js';
import OfflineSyncOperation from './src/models/OfflineSyncOperation.js';
import { hasPermission, isSalesRole, canManageStockMedia, canPublishStock, PERMISSIONS, ROLES } from './src/utils/adminPermissions.js';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import jwt from 'jsonwebtoken';
import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import crypto from 'crypto';

import LoginChallenge from './src/models/LoginChallenge.js';
import {
    createEmailLoginChallenge, resendEmailLoginChallenge, verifyEmailLoginChallenge,
    loadVerifiedChallenge, consumeVerifiedChallenge, hashChallengeToken,
    credentialFingerprint, LoginChallengeError, assertEmailChallengeRecipient
} from './src/services/emailLoginService.js';
import { createLoginSession, validateLoginSession, revokeLoginSession } from './src/services/authSessionService.js';
import { createGptExpenseOAuthRouter } from './src/routes/gptExpenseOAuthRoutes.js';
import { createGptExpenseRouter } from './src/routes/gptExpenseRoutes.js';
import { authenticateGpt } from './src/services/gptExpenseOAuthService.js';
import { createQuickExpenseRouter } from './src/routes/quickExpenseRoutes.js';
import { createAdminBuyerPortalRouter, createBuyerPortalRouter } from './src/routes/buyerPortalRoutes.js';
import { createStockNegotiationRouter } from './src/routes/stockNegotiationRoutes.js';
import { createVehicleInvoiceRouter, createVehicleInvoiceFileRouter } from './src/routes/vehicleInvoiceRoutes.js';
import { createFinancialPilotRouter } from './src/routes/financialPilotRoutes.js';
import { createCapitalHistoryRouter, capitalHistoryCronHandler } from './src/routes/capitalHistoryRoutes.js';
import { createAtlasPublicationRouter, atlasPublicationCron } from './src/routes/atlasPublicationRoutes.js';
import { createPermanentAuditRouter, permanentAuditCron } from './src/routes/permanentAuditRoutes.js';
import { createPostSaleWarrantyRouter } from './src/routes/postSaleWarrantyRoutes.js';
import { startLocalPermanentAuditScheduler } from './src/services/permanentAuditService.js';
import { createAtlasFinancialPlanningRouter } from './src/routes/atlasFinancialPlanningRoutes.js';
import { createInternalProcedureRouter } from './src/routes/internalProcedureRoutes.js';
import { createAcademyRouter } from './src/routes/academyRoutes.js';
import { createProfitabilityRouter } from './src/routes/profitabilityRoutes.js';
import { createStockRotationRouter } from './src/routes/stockRotationRoutes.js';
import { createIssueReportRouter } from './src/routes/issueReportRoutes.js';
import { getIssueReportNotifications } from './src/services/issueReportNotificationService.js';
import { preserveRecordedCarFields } from './src/utils/preserveRecordedCarFields.js';
import { isAvailableStock, stockCurrency } from './src/utils/inventoryStock.js';
import { revisedPurchaseAllocation } from './src/utils/stockPurchaseRevision.js';
import { listFixedExpenseMatches } from './src/services/fixedExpenseMatch.js';
import { isManagedLinkedExpense, mutateLinkedExpense, annulLinkedExpenseBatch } from './src/services/linkedExpenseMutationService.js';

const app = express();
const isFixedExpenseMovement = transaction => Boolean(transaction.fixedExpenseLink) || String(transaction.idempotencyKey || '').startsWith('fixed-expense:')
    || String(transaction.notes || '').includes('[GASTO_FIJO:');
const fixedExpenseMutationMessage = 'Este movimiento corresponde a un gasto fijo. Cambiá su estado desde Finanzas > Gastos Fijos para conservar el historial y los saldos.';
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET?.trim();

// --- AES-256-GCM Encryption logic for 2FA Secrets ---
const TWO_FACTOR_ENCRYPTION_KEY = process.env.TWO_FACTOR_ENCRYPTION_KEY || JWT_SECRET;

if (!TWO_FACTOR_ENCRYPTION_KEY || TWO_FACTOR_ENCRYPTION_KEY.length < 32) {
    console.warn('WARNING: TWO_FACTOR_ENCRYPTION_KEY is not set or is too short. Using a derived fallback key. For production, set a secure 32+ byte string in .env.');
}

const getEncryptionKey = () => {
    return crypto.createHash('sha256').update(String(TWO_FACTOR_ENCRYPTION_KEY)).digest();
};

const encryptData = (text) => {
    try {
        const iv = crypto.randomBytes(12); // GCM standard IV size
        const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
        let encrypted = cipher.update(text, 'utf8', 'base64');
        encrypted += cipher.final('base64');
        const authTag = cipher.getAuthTag().toString('base64');
        return `${iv.toString('base64')}:${authTag}:${encrypted}`;
    } catch (err) {
        console.error('Encryption error:', err);
        throw err;
    }
};

const decryptData = (encryptedData) => {
    if (!encryptedData) return null;
    try {
        const parts = encryptedData.split(':');
        if (parts.length !== 3) return null;
        const iv = Buffer.from(parts[0], 'base64');
        const authTag = Buffer.from(parts[1], 'base64');
        const encryptedText = Buffer.from(parts[2], 'base64');

        const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
        decipher.setAuthTag(authTag);
        let decrypted = decipher.update(encryptedText, 'base64', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (err) {
        console.error('Decryption error or corrupted secret:', err.message);
        return null;
    }
};
// ----------------------------------------------------
const REDIS_URL = process.env.REDIS_URL?.trim();
const REDIS_TOKEN = process.env.REDIS_TOKEN?.trim();
const isRedisConfigured = Boolean(REDIS_URL && REDIS_TOKEN);

const callRedis = async (commands) => {
    if (!isRedisConfigured) return null;
    try {
        const url = REDIS_URL.endsWith('/') ? `${REDIS_URL}pipeline` : `${REDIS_URL}/pipeline`;
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${REDIS_TOKEN}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(commands),
            signal: AbortSignal.timeout(3000)
        });
        if (!res.ok) {
            console.error(`Redis REST API returned error status: ${res.status}`);
            return null;
        }
        return await res.json();
    } catch (err) {
        console.error('Redis query error:', err.message);
        return null;
    }
};

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS_PER_IDENTITY = 5;
const LOGIN_MAX_ATTEMPTS_PER_IP = 20;
const loginAttempts = new Map();

// Connect to MongoDB (disabled at top-level to prevent Serverless/NextJS TDZ)
// connectDB();

// Middleware
app.use(cors());
app.use(express.json({
    limit: '15mb',
    verify: (req, res, buf) => {
        // Solo guardamos el rawBody si es para el webhook de whatsapp
        if (req.originalUrl && req.originalUrl.startsWith('/api/webhooks/whatsapp')) {
            req.rawBody = buf;
        }
    }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/api/gpt/oauth', createGptExpenseOAuthRouter());
app.use('/api/gpt', createGptExpenseRouter({ authenticateGpt }));

// Configure Multer for Cloudinary
const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'autosporting-cars',
        allowedFormats: ['jpg', 'png', 'jpeg', 'webp'],
    },
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 2 * 1024 * 1024, // 2MB por archivo (límite duro post-compresión)
        files: 20
    }
});

// Configure Multer for Suggestions
const suggestionStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'autosporting-suggestions',
        allowedFormats: ['jpg', 'png', 'jpeg', 'webp', 'pdf'],
        resource_type: 'auto'
    },
});

const uploadSuggestions = multer({
    storage: suggestionStorage,
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB per file
        files: 5
    },
    fileFilter: (req, file, cb) => {
        const allowedMimes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
        if (allowedMimes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error(`Tipo de archivo no permitido: ${file.mimetype}. Solo PNG, JPG, WEBP y PDF.`));
        }
    }
});

// Configure Multer for Docs
const docsStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'autosporting-docs',
        allowedFormats: ['jpg', 'png', 'jpeg', 'webp', 'pdf'],
        resource_type: 'auto'
    },
});

const uploadDocs = multer({
    storage: docsStorage,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 6
    },
    fileFilter: (req, file, cb) => {
        const allowedMimes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
        if (allowedMimes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error(`Tipo de archivo no permitido: ${file.mimetype}. Solo PNG, JPG, WEBP y PDF.`));
        }
    }
});

const getClientIp = (req) => {
    const forwardedFor = req.headers['x-forwarded-for'];
    if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
        return forwardedFor.split(',')[0].trim();
    }
    return req.ip || req.socket?.remoteAddress || 'unknown';
};

const getLoginAttemptKeys = (req) => {
    const ip = getClientIp(req);
    const email = typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : 'missing-email';

    const emailHash = crypto.createHash('sha256').update(email).digest('hex');

    return {
        ipKey: `login:ip:${ip}`,
        identityKey: `login:identity:${emailHash}`
    };
};

const getActiveLoginAttempt = (key) => {
    const attempt = loginAttempts.get(key);
    if (!attempt) return null;

    if (Date.now() - attempt.firstAttemptAt >= LOGIN_WINDOW_MS) {
        loginAttempts.delete(key);
        return null;
    }

    return attempt;
};

const incrementLoginAttempt = (key) => {
    const attempt = getActiveLoginAttempt(key);
    if (!attempt) {
        loginAttempts.set(key, { count: 1, firstAttemptAt: Date.now() });
        return;
    }

    attempt.count += 1;
    loginAttempts.set(key, attempt);
};

const recordFailedLogin = async (req) => {
    const { ipKey, identityKey } = getLoginAttemptKeys(req);
    let usedRedis = false;

    if (isRedisConfigured) {
        const result = await callRedis([
            ["INCR", ipKey],
            ["TTL", ipKey],
            ["INCR", identityKey],
            ["TTL", identityKey]
        ]);

        if (result && Array.isArray(result) && result.length === 4) {
            const ipTtl = result[1]?.result;
            const idTtl = result[3]?.result;

            const expireCmds = [];
            if (ipTtl === -1) {
                expireCmds.push(["EXPIRE", ipKey, Math.ceil(LOGIN_WINDOW_MS / 1000)]);
            }
            if (idTtl === -1) {
                expireCmds.push(["EXPIRE", identityKey, Math.ceil(LOGIN_WINDOW_MS / 1000)]);
            }

            if (expireCmds.length > 0) {
                await callRedis(expireCmds);
            }
            usedRedis = true;
        }
    }

    if (!usedRedis) {
        incrementLoginAttempt(ipKey);
        incrementLoginAttempt(identityKey);
    }
};

const clearLoginAttempts = async (req) => {
    const { identityKey } = getLoginAttemptKeys(req);
    let usedRedis = false;

    if (isRedisConfigured) {
        const result = await callRedis([
            ["DEL", identityKey]
        ]);

        if (result && Array.isArray(result) && result.length === 1) {
            usedRedis = true;
        }
    }

    if (!usedRedis) {
        loginAttempts.delete(identityKey);
    }
};

const requireJwtConfiguration = (req, res, next) => {
    if (!JWT_SECRET) {
        console.error('Authentication unavailable: JWT_SECRET is not configured.');
        return res.status(503).json({ message: 'Servicio de autenticacion no disponible.' });
    }
    next();
};

const enforceLoginRateLimit = async (req, res, next) => {
    const { ipKey, identityKey } = getLoginAttemptKeys(req);
    let ipCount = 0;
    let identityCount = 0;
    let usedRedis = false;

    if (isRedisConfigured) {
        const result = await callRedis([["MGET", ipKey, identityKey]]);
        if (result && Array.isArray(result) && result[0]?.result) {
            const [ipVal, identityVal] = result[0].result;
            ipCount = ipVal ? parseInt(ipVal, 10) : 0;
            identityCount = identityVal ? parseInt(identityVal, 10) : 0;
            usedRedis = true;
        }
    }

    if (!usedRedis) {
        const ipAttempt = getActiveLoginAttempt(ipKey);
        const identityAttempt = getActiveLoginAttempt(identityKey);
        ipCount = ipAttempt?.count || 0;
        identityCount = identityAttempt?.count || 0;
    }

    if (
        ipCount >= LOGIN_MAX_ATTEMPTS_PER_IP ||
        identityCount >= LOGIN_MAX_ATTEMPTS_PER_IDENTITY
    ) {
        res.setHeader('Retry-After', String(Math.ceil(LOGIN_WINDOW_MS / 1000)));
        return res.status(429).json({
            message: 'Demasiados intentos. Espera unos minutos antes de volver a intentar.'
        });
    }

    next();
};

// Authentication Middleware
const authenticateToken = async (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!JWT_SECRET) return res.status(503).json({ message: 'Servicio de autenticación no disponible.' });
    const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null;
    if (!token) return res.sendStatus(401);
    try {
        const user = await validateLoginSession(token);
        if (!user) return res.status(401).json({ message: 'Sesión inválida o vencida. Iniciá sesión nuevamente.' });
        req.user = user;
        await enforceSellerAccess(req, res);
        next();
    } catch (error) {
        if (error.status) return res.status(error.status).json({ message: error.message });
        return res.status(503).json({ message: 'No se pudo validar la sesión. Reintentá en unos instantes.' });
    }
};

const requirePermission = (permission, allowedRoles = [ROLES.OWNER, ROLES.ADMIN]) => {
    return (req, res, next) => {
        const roleAllowed = allowedRoles.includes(req.user?.role);
        if (roleAllowed || hasPermission(req.user, permission)) {
            return next();
        }

        return res.status(403).json({ message: 'No tenes permisos para realizar esta accion.' });
    };
};

const requireAnyPermission = (permissions, allowedRoles = [ROLES.OWNER, ROLES.ADMIN]) => {
    return (req, res, next) => {
        const roleAllowed = allowedRoles.includes(req.user?.role);
        const permissionAllowed = permissions.some((permission) => hasPermission(req.user, permission));

        if (roleAllowed || permissionAllowed) {
            return next();
        }

        return res.status(403).json({ message: 'No tenes permisos para realizar esta accion.' });
    };
};

// Routes
app.use('/api/admin/quick-expenses', createQuickExpenseRouter({ authenticate: authenticateToken }));
app.use('/api/admin/buyer-portal', createAdminBuyerPortalRouter({ authenticate: authenticateToken }));
// --- Checklist de equipamiento del stock ---

app.get('/api/admin/stock/checklist', authenticateToken, async (req, res) => {
    try {
        const user = req.user;
        const userRole = String(user?.role || '').toLowerCase();
        const canAccess = ['owner', 'admin', 'ventas', 'administrativo', 'gestoria_contabilidad'].includes(userRole) ||
            Boolean(user?.id || user?._id || user?.userId) ||
            hasPermission(user, PERMISSIONS.STOCK_READ) ||
            hasPermission(user, PERMISSIONS.STOCK_NEGOTIATION_READ) ||
            hasPermission(user, PERMISSIONS.STOCK_SUBMIT);

        if (!canAccess) {
            return res.status(403).json({ message: 'No tenés permisos para consultar el checklist de stock.' });
        }

        await connectDB();
        const cars = (await Car.find({ sold: { $ne: true } })
            .select('_id brand name model version year plateOrVin km color status sold coverImage images hasManuals hasDuplicateKeys hasCricket hasWheelWrench hasOfficialServices hasAsDecal checklistPhotos createdAt')
            .sort({ status: 1, brand: 1, name: 1 })
            .lean()).filter(isAvailableStock);

        res.json({ ok: true, cars });
    } catch (error) {
        console.error('GET /api/admin/stock/checklist error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

app.patch('/api/admin/stock/checklist/:id', authenticateToken, async (req, res) => {
    try {
        const user = req.user;
        const userRole = String(user?.role || '').toLowerCase();
        const canAccess = ['owner', 'admin', 'ventas', 'administrativo', 'gestoria_contabilidad'].includes(userRole) ||
            Boolean(user?.id || user?._id || user?.userId) ||
            hasPermission(user, PERMISSIONS.STOCK_WRITE) ||
            hasPermission(user, PERMISSIONS.STOCK_SUBMIT) ||
            hasPermission(user, PERMISSIONS.STOCK_NEGOTIATION_READ);

        if (!canAccess) {
            return res.status(403).json({ message: 'No tenés permisos para modificar el checklist de equipamiento.' });
        }

        await connectDB();
        const car = await Car.findById(req.params.id);
        if (!car) {
            return res.status(404).json({ ok: false, message: 'Vehículo no encontrado.' });
        }

        const normalizeVal = (val) => {
            if (val === undefined || val === null) return undefined;
            const str = String(val).trim();
            if (str.toLowerCase() === 'si' || str.toLowerCase() === 'sí') return 'Sí';
            if (str.toLowerCase() === 'no') return 'No';
            if (str.toLowerCase() === 'parcial') return 'Parcial';
            return str;
        };

        const updates = {};
        if (req.body.hasManuals !== undefined) {
            car.hasManuals = normalizeVal(req.body.hasManuals);
            updates.hasManuals = car.hasManuals;
        }
        if (req.body.hasDuplicateKeys !== undefined) {
            car.hasDuplicateKeys = normalizeVal(req.body.hasDuplicateKeys);
            updates.hasDuplicateKeys = car.hasDuplicateKeys;
        }
        if (req.body.hasCricket !== undefined) {
            car.hasCricket = normalizeVal(req.body.hasCricket);
            updates.hasCricket = car.hasCricket;
        }
        if (req.body.hasWheelWrench !== undefined) {
            car.hasWheelWrench = normalizeVal(req.body.hasWheelWrench);
            updates.hasWheelWrench = car.hasWheelWrench;
        }
        if (req.body.hasOfficialServices !== undefined) {
            car.hasOfficialServices = normalizeVal(req.body.hasOfficialServices);
            updates.hasOfficialServices = car.hasOfficialServices;
        }
        if (req.body.hasAsDecal !== undefined) {
            const decal = normalizeVal(req.body.hasAsDecal);
            if (!['Sí', 'No'].includes(decal)) return res.status(400).json({ ok: false, message: 'Indicá Sí o No para Calco AS.' });
            car.hasAsDecal = decal;
            updates.hasAsDecal = decal;
        }
        if (req.body.checklistPhotos && typeof req.body.checklistPhotos === 'object') {
            if (!car.checklistPhotos) car.checklistPhotos = {};
            const photoKeys = ['manuals', 'duplicateKeys', 'cricket', 'wheelWrench', 'officialServices', 'asDecal'];
            for (const pKey of photoKeys) {
                if (req.body.checklistPhotos[pKey] !== undefined) {
                    car.checklistPhotos[pKey] = String(req.body.checklistPhotos[pKey] || '').trim();
                    updates[`checklistPhotos.${pKey}`] = car.checklistPhotos[pKey];
                }
            }
        }

        const userName = user?.name || user?.username || user?.email || 'Lucas';
        if (!car.auditLog) car.auditLog = [];
        car.auditLog.push({
            action: 'CHECKLIST_EQUIPAMIENTO',
            field: 'equipamiento',
            details: `Checklist de equipamiento actualizado por ${userName}: ${JSON.stringify(updates)}`,
            user: userName,
            source: 'CRM_STOCK_CHECKLIST'
        });

        await car.save();

        res.json({
            ok: true,
            car: {
                _id: car._id,
                hasManuals: car.hasManuals,
                hasDuplicateKeys: car.hasDuplicateKeys,
                hasCricket: car.hasCricket,
                hasWheelWrench: car.hasWheelWrench,
                hasOfficialServices: car.hasOfficialServices,
                hasAsDecal: car.hasAsDecal,
                checklistPhotos: car.checklistPhotos || {}
            }
        });
    } catch (error) {
        console.error('PATCH /api/admin/stock/checklist/:id error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

app.use('/api/admin/stock/negotiation', createStockNegotiationRouter({ authenticate: authenticateToken }));
app.use('/api/admin/vehicle-invoices', createVehicleInvoiceRouter({ authenticate: authenticateToken }));
app.use('/api/vehicle-invoice-files', createVehicleInvoiceFileRouter());
app.use('/api/admin/autosporting-ai', createFinancialPilotRouter({ authenticate: authenticateToken }));
app.use('/api/admin/capital-history', createCapitalHistoryRouter({ authenticate: authenticateToken }));
app.use('/api/admin/publication-quality', createAtlasPublicationRouter({ authenticate: authenticateToken }));
app.get('/api/internal/jobs/publication-quality', atlasPublicationCron);
app.use('/api/admin/permanent-audit', createPermanentAuditRouter({ authenticate: authenticateToken }));
app.use('/api/admin/postventa/garantias', createPostSaleWarrantyRouter({ authenticate: authenticateToken }));
app.get('/api/internal/jobs/permanent-audit', permanentAuditCron);
app.post('/api/internal/jobs/permanent-audit', permanentAuditCron);
startLocalPermanentAuditScheduler();
app.use('/api/admin/academy/procedures', createInternalProcedureRouter({ authenticate: authenticateToken }));
app.use('/api/admin/academy', createAcademyRouter({ authenticate: authenticateToken }));
app.use('/api/admin/profitability', createProfitabilityRouter({ authenticate: authenticateToken }));
app.use('/api/admin/stock/rotation', createStockRotationRouter({ authenticate: authenticateToken }));
app.use('/api/admin/issue-reports', createIssueReportRouter({ authenticate: authenticateToken }));
app.get('/api/internal/jobs/capital-history', capitalHistoryCronHandler);
app.post('/api/internal/jobs/capital-history', capitalHistoryCronHandler);
app.use('/api/buyer-portal', createBuyerPortalRouter());

// Helper functions for password hashing using native crypto
const hashPassword = (password) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
};

const verifyPassword = (password, hash) => {
    try {
        if (!hash || !hash.includes(':')) return false;
        const [salt, key] = hash.split(':');
        if (!salt || !key) return false;

        const hashBuffer = crypto.scryptSync(password, salt, 64);
        const keyBuffer = Buffer.from(key, 'hex');

        // Prevent timing attacks
        if (hashBuffer.length !== keyBuffer.length) return false;
        return crypto.timingSafeEqual(hashBuffer, keyBuffer);
    } catch (e) {
        console.error('Error verifying password:', e);
        return false;
    }
};

// Login Endpoint
app.post('/api/login', requireJwtConfiguration, enforceLoginRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        const { email, password } = req.body;

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password
        ) {
            await recordFailedLogin(req);
            return res.status(400).json({ message: 'Email y contrasena son obligatorios.' });
        }

        await connectDB();
        if (mongoose.connection.readyState !== 1) {
            console.error('Authentication unavailable: MongoDB connection could not be established.');
            return res.status(503).json({ message: 'Servicio de autenticacion no disponible.' });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const user = await AdminUser.findOne({ email: normalizedEmail });
        const isValid = Boolean(user?.active) && verifyPassword(password, user.passwordHash);

        if (isValid) {
            await clearLoginAttempts(req);
            return res.json(await createEmailLoginChallenge(user, req));
        }

        await recordFailedLogin(req);

        await logAudit({
            req,
            action: 'LOGIN_FALLIDO',
            module: 'usuarios',
            entityType: 'User',
            entityLabel: normalizedEmail,
            description: `Intento de login fallido para ${normalizedEmail}`
        });

        res.status(401).json({ message: 'Credenciales invalidas.' });

    } catch (error) {
        if (error instanceof LoginChallengeError) return sendLoginChallengeError(res, error);
        console.error('Login unavailable');
        res.status(500).json({ message: 'Error interno de autenticacion.' });
    }
});

function sendLoginChallengeError(res, error) {
    if (error instanceof LoginChallengeError) {
        if (error.retryAfter) res.setHeader('Retry-After', String(error.retryAfter));
        return res.status(error.status).json({ message: error.message,
            ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}),
            ...(error.attemptsRemaining !== undefined ? { attemptsRemaining: error.attemptsRemaining } : {})
        });
    }
    // Never serialize provider errors or requests that may contain an OTP.
    console.error('Email login operation unavailable');
    return res.status(503).json({ message: 'No se pudo completar la verificación. Reintentá en unos instantes.' });
}

async function completeVerifiedLogin(challengeId, req) {
    const challenge = await consumeVerifiedChallenge(challengeId);
    const user = await AdminUser.findById(challenge.userId);
    if (!user?.active || credentialFingerprint(user) !== challenge.credentialFingerprint) {
        throw new LoginChallengeError(401, 'La cuenta cambió. Iniciá sesión nuevamente.');
    }
    await assertEmailChallengeRecipient(challenge, user);
    const session = await createLoginSession(user);
    await AdminUser.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
    await logAudit({ req, action: 'LOGIN_EXITOSO', module: 'usuarios', entityType: 'User',
        entityId: user._id, entityLabel: user.email, description: 'Ingreso con correo verificado.' });
    return session;
}

app.post('/api/login/email/verify', requireJwtConfiguration, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        await connectDB();
        const { challengeId, code } = req.body;
        const challenge = await verifyEmailLoginChallenge(challengeId, code);
        const user = await AdminUser.findById(challenge.userId);
        if (!user?.active || credentialFingerprint(user) !== challenge.credentialFingerprint) {
            throw new LoginChallengeError(401, 'La cuenta cambió. Iniciá sesión nuevamente.');
        }
        await assertEmailChallengeRecipient(challenge, user);
        if (user.twoFactorEnabled) return res.json({ require2FA: true, challengeId });
        return res.json(await completeVerifiedLogin(challengeId, req));
    } catch (error) { return sendLoginChallengeError(res, error); }
});

app.post('/api/login/email/resend', requireJwtConfiguration, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        await connectDB();
        return res.json(await resendEmailLoginChallenge(req.body.challengeId, req));
    } catch (error) { return sendLoginChallengeError(res, error); }
});

app.post('/api/login/2fa', requireJwtConfiguration, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
        await connectDB();
        const { challengeId, code, recoveryCode } = req.body;
        const challenge = await loadVerifiedChallenge(challengeId);
        const user = await AdminUser.findById(challenge.userId);
        if (!user?.active || !user.twoFactorEnabled || credentialFingerprint(user) !== challenge.credentialFingerprint) {
            throw new LoginChallengeError(401, 'Solicitud inválida. Iniciá sesión nuevamente.');
        }
        await assertEmailChallengeRecipient(challenge, user);
        // Reserve each TOTP attempt atomically across concurrent server instances.
        const attempt = await LoginChallenge.findOneAndUpdate({
            _id: hashChallengeToken(challengeId), status: 'email_verified',
            expiresAt: { $gt: new Date() }, totpAttempts: { $lt: 5 }
        }, { $inc: { totpAttempts: 1 } }, { new: true });
        if (!attempt) throw new LoginChallengeError(401, 'Solicitud agotada o vencida. Iniciá sesión nuevamente.');
        let verified = false;
        if (typeof code === 'string' && /^\d{6}$/.test(code)) {
            const secret = decryptData(user.twoFactorSecret);
            verified = Boolean(secret) && speakeasy.totp.verify({ secret, encoding: 'base32', token: code, window: 1 });
        } else if (typeof recoveryCode === 'string' && recoveryCode.length <= 100) {
            const hashedInput = crypto.createHash('sha256').update(recoveryCode).digest('hex');
            // Recovery codes are one-use even across separate login requests.
            const used = await AdminUser.updateOne({ _id: user._id, recoveryCodes: hashedInput }, {
                $pull: { recoveryCodes: hashedInput }
            });
            verified = used.modifiedCount === 1;
        }
        if (!verified) throw new LoginChallengeError(401, 'Código inválido.');
        return res.json(await completeVerifiedLogin(challengeId, req));
    } catch (error) { return sendLoginChallengeError(res, error); }
});

app.post('/api/logout', authenticateToken, async (req, res) => {
    try {
        await revokeLoginSession(req.user.sid);
        return res.sendStatus(204);
    } catch { return res.status(503).json({ message: 'No se pudo cerrar la sesión en el servidor.' }); }
});

// GET Current Auth User (Diagnostic)
app.get('/api/admin/auth/me', authenticateToken, async (req, res) => {
    try {
        const id = req.user?.id || req.user?.userId;
        const isValid = mongoose.Types.ObjectId.isValid(id);
        res.json({
            ok: true,
            user: {
                id,
                userId: id,
                email: req.user?.email,
                username: req.user?.username,
                role: req.user?.role,
                permissions: req.user?.permissions
            },
            hasValidObjectId: isValid
        });
    } catch (err) {
        res.status(500).json({ message: 'Error interno de autenticaci├│n me' });
    }
});

// GET Admin Users
app.get('/api/admin/users', authenticateToken, requirePermission(PERMISSIONS.USUARIOS_READ), async (req, res) => {
    try {
        if (req.user.role !== 'owner' && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Sin permisos para ver usuarios' });
        }
        const users = await AdminUser.find().select('-passwordHash').sort({ createdAt: -1 });
        res.json(users);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET Active Admin Users (for assignedTo dropdowns)
app.get('/api/admin/users/active', authenticateToken, async (req, res) => {
    try {
        const users = await AdminUser.find({ active: true }).select('name email role').sort({ name: 1 });
        res.json(users);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// POST Create Admin User
app.post('/api/admin/users', authenticateToken, requirePermission(PERMISSIONS.USUARIOS_WRITE), async (req, res) => {
    try {
        if (req.user.role !== 'owner' && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Sin permisos para crear usuarios' });
        }
        const { name, email, password, role, permissions } = req.body;

        if (role && !Object.values(ROLES).includes(role)) return res.status(400).json({ message: 'Rol no válido.' });
        if (permissions && (!Array.isArray(permissions) || permissions.some(permission => !Object.values(PERMISSIONS).includes(permission)))) return res.status(400).json({ message: 'Permisos no válidos.' });
        if (req.user.role !== 'owner' && permissions?.includes(PERMISSIONS.PUBLICATION_CONTENT_CORRECT)) {
            return res.status(403).json({ message: 'Sólo el propietario puede autorizar correcciones de contenido.' });
        }
        if (role === ROLES.OWNER && req.user.role !== ROLES.OWNER) return res.status(403).json({ message: 'Sólo el titular puede asignar el rol Owner.' });
        if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || typeof password !== 'string' || password.length < 8) {
            return res.status(400).json({ message: 'Completá nombre, email válido y contraseña de al menos 8 caracteres.' });
        }

        const existing = await AdminUser.findOne({ email: email.toLowerCase() });
        if (existing) return res.status(400).json({ message: 'El email ya est├í en uso' });

        const newUser = new AdminUser({
            name,
            email: email.toLowerCase(),
            passwordHash: hashPassword(password),
            role: role || 'solo_lectura',
            permissions: permissions || []
        });

        await newUser.save();

        await logAudit({
            req,
            action: 'USUARIO_CREADO',
            module: 'usuarios',
            entityType: 'User',
            entityId: newUser._id,
            entityLabel: newUser.email,
            description: `Usuario creado con rol ${newUser.role}`,
            metadata: { email: newUser.email, role: newUser.role }
        });

        res.status(201).json(newUser);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// PATCH Edit Admin User
app.patch('/api/admin/users/:id', authenticateToken, requirePermission(PERMISSIONS.USUARIOS_WRITE), async (req, res) => {
    try {
        if (req.user.role !== 'owner' && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Sin permisos para editar usuarios' });
        }
        const { name, email, role, active, permissions } = req.body;

        const userToUpdate = await AdminUser.findById(req.params.id);
        if (!userToUpdate) return res.status(404).json({ message: 'Usuario no encontrado' });
        if (role && !Object.values(ROLES).includes(role)) return res.status(400).json({ message: 'Rol no válido.' });
        if (permissions && (!Array.isArray(permissions) || permissions.some(permission => !Object.values(PERMISSIONS).includes(permission)))) return res.status(400).json({ message: 'Permisos no válidos.' });
        if (req.user.role !== 'owner' && permissions && permissions.includes(PERMISSIONS.PUBLICATION_CONTENT_CORRECT) !==
            Boolean(userToUpdate.permissions?.includes(PERMISSIONS.PUBLICATION_CONTENT_CORRECT))) {
            return res.status(403).json({ message: 'Sólo el propietario puede cambiar el permiso de corrección de contenido.' });
        }
        if ((userToUpdate.role === ROLES.OWNER || role === ROLES.OWNER) && req.user.role !== ROLES.OWNER) return res.status(403).json({ message: 'Sólo el titular puede modificar una cuenta Owner o asignar ese rol.' });
        if (email !== undefined && (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) return res.status(400).json({ message: 'Email no válido.' });

        // Regla: No desactivar ni quitar rol owner al ├║ltimo owner
        if ((active === false || (role && role !== 'owner')) && userToUpdate.role === 'owner') {
            const ownerCount = await AdminUser.countDocuments({ role: 'owner', active: true });
            if (ownerCount <= 1 && userToUpdate.active) {
                return res.status(400).json({ message: 'No se puede desactivar o degradar al ├║ltimo Owner del sistema.' });
            }
        }

        if (name) userToUpdate.name = name;
        if (email) userToUpdate.email = email.toLowerCase();
        if (role) userToUpdate.role = role;
        if (active !== undefined) userToUpdate.active = active;
        if (permissions) userToUpdate.permissions = permissions;

        await userToUpdate.save();

        const actionStr = (active !== undefined && active !== userToUpdate.active)
            ? (active ? 'USUARIO_ACTIVADO' : 'USUARIO_DESACTIVADO')
            : (role ? 'ROL_ACTUALIZADO' : 'USUARIO_EDITADO');

        await logAudit({
            req,
            action: actionStr,
            module: 'usuarios',
            entityType: 'User',
            entityId: userToUpdate._id,
            entityLabel: userToUpdate.email,
            description: `Usuario editado: ${userToUpdate.email}`,
            metadata: { role: userToUpdate.role, active: userToUpdate.active }
        });

        res.json(userToUpdate);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// PATCH Change Password
app.patch('/api/admin/users/:id/password', authenticateToken, requirePermission(PERMISSIONS.USUARIOS_WRITE), async (req, res) => {
    try {
        if (req.user.role !== 'owner' && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Sin permisos para cambiar contrase├▒as' });
        }
        const { password } = req.body;
        if (!password) return res.status(400).json({ message: 'Contrase├▒a requerida' });

        const userToUpdate = await AdminUser.findById(req.params.id);
        if (!userToUpdate) return res.status(404).json({ message: 'Usuario no encontrado' });
        if (userToUpdate.role === ROLES.OWNER && req.user.role !== ROLES.OWNER) return res.status(403).json({ message: 'Sólo el titular puede modificar la contraseña de una cuenta Owner.' });

        userToUpdate.passwordHash = hashPassword(password);
        await userToUpdate.save();

        await logAudit({
            req,
            action: 'PASSWORD_ACTUALIZADA',
            module: 'usuarios',
            entityType: 'User',
            entityId: userToUpdate._id,
            entityLabel: userToUpdate.email,
            description: `Contrase├▒a actualizada para ${userToUpdate.email}`
        });

        res.json({ message: 'Contrase├▒a actualizada correctamente' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// POST Client Audit Logs
app.post('/api/admin/audit-logs/client-event', authenticateToken, requireAnyPermission([PERMISSIONS.CLIENTES_WRITE, PERMISSIONS.LEADS_WRITE]), async (req, res) => {
    try {
        const { action, module, entityType, entityId, entityLabel, description, metadata } = req.body;

        // Whitelist de acciones permitidas desde el cliente
        const allowedActions = ['REPORTE_EXPORTADO_CSV', 'REPORTE_IMPRESO'];

        if (!allowedActions.includes(action)) {
            return res.status(400).json({ message: 'Acci├│n no permitida desde el cliente' });
        }

        await logAudit({
            req,
            action,
            module: module || 'reportes',
            entityType,
            entityId,
            entityLabel,
            description,
            metadata
        });

        res.status(201).json({ message: 'Log registrado' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET /api/admin/audit-logs
app.get('/api/admin/audit-logs', authenticateToken, requirePermission(PERMISSIONS.AUDITORIA_READ), async (req, res) => {
    try {
        if (!req.user || (req.user.role !== 'owner' && req.user.role !== 'admin')) {
            return res.status(403).json({ message: 'Sin permisos de auditoria' });
        }
        const { user, role, module, action, startDate, endDate, search, page = 1, limit = 50 } = req.query;
        let query = {};

        if (user) query.userId = user;
        if (role) query.userRole = role;
        if (module) query.module = module;
        if (action) query.action = action;

        if (startDate || endDate) {
            query.createdAt = {};
            if (startDate) query.createdAt.$gte = new Date(startDate);
            if (endDate) query.createdAt.$lte = new Date(endDate);
        }

        if (search) {
            query.$or = [
                { userName: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { entityLabel: { $regex: search, $options: 'i' } }
            ];
        }

        const skip = (Number(page) - 1) * Number(limit);
        const logs = await AuditLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).lean();
        const total = await AuditLog.countDocuments(query);

        res.json({ logs, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});



// GET public cars (Sanitized & Optimized)
app.get('/api/public/cars', async (req, res) => {
    try {
        await connectDB();
        // Cache público en CDN Vercel durante 15s, con revalidación en segundo plano por 30s.
        // Ventana máxima de desactualización: 15 segundos (ideal para concesionarias con cambios eventuales).
        res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
        // Only return visible/public cars. We use $ne: false so existing cars without the field are still visible.
        // We exclude specifically 'Vendido', 'Reservado', 'Pausado', 'Cancelado', 'Eliminado'
        const cars = await Car.find(publicCatalogQuery())
            .select('brand name year km price currency fuel fuelType transmission condition vehicleType type category status featured coverImage images imagePosition imagePositions')
            .sort(PUBLIC_CATALOG_SORT)
            .lean();
        res.json(cars);
    } catch (error) {
        res.status(500).json({ error: 'No se pudo cargar el catálogo de vehículos.' });
    }
});

// GET single public car (Sanitized & Optimized)
app.get('/api/public/cars/:id', async (req, res) => {
    try {
        await connectDB();
        // Ventana máxima de 30s en borde
        res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
        const car = await Car.findOne({ _id: req.params.id, ...publicCatalogQuery() })
            // A public catalogue detail must not inherit newly added CRM fields.
            // CarDetail uses description, specifications and gallery positions.
            .select('brand name model version year km price currency fuel fuelType transmission condition vehicleType type category status featured coverImage images imagePosition imagePositions description color equipment features doors seats traction motor power gearbox infoAuto.brandName infoAuto.modelName infoAuto.versionName infoAuto.year')
            .lean();

        if (!car) {
            return res.status(404).json({ message: 'Car not found' });
        }
        res.json(car);
    } catch (error) {
        res.status(500).json({ error: 'No se pudo cargar el vehículo.' });
    }
});

// POST create new car (Protected)
const pendingIntakeResponse = (res, approval) => res.status(202).json({ pendingApproval: true,
    message: 'Solicitud recibida · Pendiente de autorización del titular. Podés seguirla desde Autorizaciones.', approval });

app.post('/api/admin/intake/vehicles', authenticateToken, requirePermission(PERMISSIONS.STOCK_SUBMIT), async (req, res, next) => {
    try {
        const key = String(req.get('Idempotency-Key') || '');
        if (!/^[a-zA-Z0-9_-]{16,100}$/.test(key)) return res.status(400).json({ message: 'Volvé a abrir el formulario para identificar el envío.' });
        next();
    } catch (error) { res.status(error.status || 500).json({ message: 'No se pudo recuperar el envío. Reintentá.' }); }
}, upload.array('images', 20), async (req, res) => {
    try {
        // Use the same storage and URL validation as stock image uploads.
        const imageUpdate = resolveCarImageUpdate({ body: { images: [] }, files: req.files, cloudName: process.env.CLOUDINARY_CLOUD_NAME || '' });
        if (imageUpdate.error) return res.status(400).json({ message: imageUpdate.error });
        const approval = await submitIntake({ kind: 'vehicle', input: req.body, user: req.user, req,
            key: req.get('Idempotency-Key'), images: imageUpdate.images || [] });
        return pendingIntakeResponse(res, approval);
    } catch (error) { res.status(error.status || 400).json({ message: error.message || 'No se pudo enviar el alta.' }); }
});

app.post('/api/cars', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), upload.array('images', 20), async (req, res) => {
    try {
        const imageUpdate = resolveCarImageUpdate({
            body: req.body,
            files: req.files,
            cloudName: process.env.CLOUDINARY_CLOUD_NAME || ''
        });
        if (imageUpdate.error) return res.status(400).json({ message: imageUpdate.error });

        await connectDB();
        const carData = { ...req.body };
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        delete carData.imageOrder;
        if (imageUpdate.provided) {
            carData.images = imageUpdate.images;
            carData.coverImage = imageUpdate.coverImage;
        }

        const isTradeIn = carData.receivedAsTradeIn === true || carData.receivedAsTradeIn === 'true' || Boolean(carData.tradeInOriginSaleId);
        let originSale = null;
        let tradeInIndex = -1;
        let takenValue = null;
        let takenCurrency = null;

        if (isTradeIn && carData.tradeInOriginSaleId) {
            if (!mongoose.isValidObjectId(carData.tradeInOriginSaleId)) {
                return res.status(400).json({ message: 'Seleccioná una venta de origen válida para el vehículo recibido en parte de pago.' });
            }
            originSale = await Sale.findById(carData.tradeInOriginSaleId).select('vehicleId status tradeIns saleCurrency').lean();
            if (!originSale) {
                return res.status(404).json({ message: 'La venta de origen seleccionada no existe.' });
            }
            if (originSale.status === 'cancelada') {
                return res.status(409).json({ message: 'La venta de origen está anulada y no puede vincularse.' });
            }
            if (!originSale.vehicleId) {
                return res.status(409).json({ message: 'La venta de origen no tiene un vehículo principal vinculado.' });
            }
            takenValue = parseDecimal(carData.tradeInOriginValue ?? carData.purchasePrice);
            if (!Number.isFinite(takenValue) || takenValue < 0) {
                return res.status(400).json({ message: 'Ingresá un valor de toma válido para el vehículo recibido en parte de pago.' });
            }
            takenCurrency = ['ARS', 'USD'].includes(carData.tradeInOriginCurrency)
                ? carData.tradeInOriginCurrency
                : (carData.purchaseCurrency === 'ARS' ? 'ARS' : 'USD');

            if (carData.tradeInOriginItemId) {
                tradeInIndex = (originSale.tradeIns || []).findIndex((t) => String(t._id) === String(carData.tradeInOriginItemId));
                if (tradeInIndex < 0) {
                    return res.status(404).json({ message: 'El ítem de permuta seleccionado no existe en la venta de origen.' });
                }
                if (originSale.tradeIns[tradeInIndex].linkedStockCarId) {
                    return res.status(409).json({ message: 'Ese vehículo recibido ya está vinculado a otra unidad de stock.' });
                }
            }

            carData.purchasePrice = roundMoney(takenValue);
            carData.purchaseCurrency = takenCurrency;
            carData.tradeInOrigin = {
                saleId: originSale._id,
                ...(carData.tradeInOriginItemId ? { tradeInId: carData.tradeInOriginItemId } : {}),
                value: roundMoney(takenValue),
                currency: takenCurrency,
                linkedAt: new Date(),
                linkedBy: user,
                source: 'manual_link'
            };
        }

        delete carData.receivedAsTradeIn;
        delete carData.tradeInOriginSaleId;
        delete carData.tradeInOriginItemId;
        delete carData.tradeInOriginValue;
        delete carData.tradeInOriginCurrency;

        let purchasePayment = carData.purchasePayment;
        if (typeof purchasePayment === 'string') {
            try { purchasePayment = JSON.parse(purchasePayment); } catch (_) { purchasePayment = null; }
        }
        delete carData.purchasePayment;

        if (typeof carData.investor === 'string') {
            try { carData.investor = JSON.parse(carData.investor); } catch (_) { delete carData.investor; }
        }
        if (typeof carData.imagePositions === 'string') {
            try { carData.imagePositions = JSON.parse(carData.imagePositions); } catch (_) {}
        }
        if (Array.isArray(carData.imagePositions) && carData.imagePositions.length > 0 && carData.imagePositions[0]) {
            carData.imagePosition = carData.imagePositions[0];
        }

        if (parseDecimal(carData.purchasePrice) > 0 && !stockCurrency(carData.purchaseCurrency)) {
            return res.status(400).json({ message: 'Elegí explícitamente ARS o USD para el costo de compra o toma.' });
        }
        if (carData.purchaseCurrency) carData.purchaseCurrency = stockCurrency(carData.purchaseCurrency) || carData.purchaseCurrency;
        const newCar = new Car({
            ...carData,
            auditLog: [{
                action: 'ALTA',
                field: 'all',
                details: originSale
                    ? `Vehículo creado y vinculado como recibido en parte de pago de la venta ${originSale._id} (valor de toma ${roundMoney(takenValue)} ${takenCurrency})`
                    : `Vehículo creado manualmente desde CRM`,
                user,
                source: 'CRM_V2'
            }]
        });

        const savedCar = await newCar.save();

        // Procesamiento del pago de compra de unidades propias (si aplica)
        if (savedCar.agencyOwned && purchasePayment && typeof purchasePayment === 'object') {
            const modality = purchasePayment.modality || 'ya_pagado_historico';
            const cost = Number(savedCar.purchasePrice) || 0;
            const curr = savedCar.purchaseCurrency === 'ARS' ? 'ARS' : 'USD';
            let amountPaid = 0;
            let pendingDebt = 0;
            let status = 'pagado';
            let createdTx = null;

            const isSharedCar = Boolean(savedCar.investor && Number(savedCar.investor.percentage) > 0);
            const partnerPct = isSharedCar ? Number(savedCar.investor.percentage) : 0;
            const agencyCost = isSharedCar ? Math.round(cost * ((100 - partnerPct) / 100)) : cost;
            const partnerContribution = cost - agencyCost;

            if (modality === 'pagar_ahora') {
                amountPaid = isSharedCar ? agencyCost : cost;
                pendingDebt = 0;
                status = 'pagado';
            } else if (modality === 'pago_parcial') {
                const targetLimit = isSharedCar ? agencyCost : cost;
                amountPaid = Math.min(targetLimit, Math.max(0, Number(purchasePayment.amountPaid) || 0));
                pendingDebt = Math.max(0, targetLimit - amountPaid);
                status = pendingDebt === 0 ? 'pagado' : 'parcial';
            } else if (modality === 'pendiente') {
                amountPaid = 0;
                pendingDebt = isSharedCar ? agencyCost : cost;
                status = 'pendiente';
            } else {
                amountPaid = isSharedCar ? agencyCost : cost;
                pendingDebt = 0;
                status = 'pagado';
            }

            if (amountPaid > 0 && modality !== 'ya_pagado_historico' && purchasePayment.accountId) {
                const targetAccount = await Account.findById(purchasePayment.accountId);
                if (targetAccount) {
                    targetAccount.balance = (targetAccount.balance || 0) - amountPaid;
                    await targetAccount.save();

                    const normMethod = (pm) => {
                        const s = String(pm || '').toLowerCase();
                        if (s.includes('transf')) return 'transferencia';
                        if (s.includes('efect')) return 'efectivo';
                        if (s.includes('cheq')) return 'cheque';
                        if (s.includes('tarj')) return 'tarjeta';
                        return 'otro';
                    };

                    const validCompanies = ['LHIVER', 'AUTOTERRA', 'AKAR', 'ALWAYS SAS'];
                    const matchedCompany = validCompanies.find(c => c.toLowerCase() === String(savedCar.investor?.name || '').toLowerCase()) || undefined;

                    createdTx = new Transaction({
                        type: 'Egreso',
                        category: matchedCompany ? 'Pago Empresas' : 'compra_vehiculo',
                        amount: amountPaid,
                        currency: curr,
                        accountId: targetAccount._id,
                        date: new Date(),
                        concept: `Compra de vehículo: ${savedCar.brand} ${savedCar.name} (${savedCar.plateOrVin || 'S/P'})${isSharedCar ? ` (Co-inversión ${partnerPct}% con ${savedCar.investor?.name})` : ''}`,
                        description: `Adquisición de stock propio.${isSharedCar ? ` Inversión a medias (${partnerPct}% con ${savedCar.investor?.name}. Aporte socio: ${curr} ${partnerContribution.toLocaleString('es-AR')}).` : ''} ${purchasePayment.reference ? `Ref: ${purchasePayment.reference}` : ''}`.trim(),
                        status: 'activo',
                        module: 'crm_v2',
                        carId: savedCar._id,
                        vehicleId: savedCar._id,
                        paymentMethod: normMethod(purchasePayment.paymentMethod),
                        reference: purchasePayment.reference || null,
                        payeeCompany: matchedCompany,
                        createdBy: user
                    });
                    await createdTx.save();

                    if (purchasePayment.deductFromStrategicBox) {
                        try {
                            await treasuryStrategicService.adjustBoxBalance({
                                boxKey: 'stock',
                                currency: curr,
                                adjustmentAmount: -amountPaid,
                                reason: `Pago compra vehículo: ${savedCar.brand} ${savedCar.name} (${savedCar.plateOrVin || 'S/P'})`
                            }, user);
                        } catch (boxErr) {
                            console.error('Error ajustando caja estratégica stock:', boxErr);
                        }
                    }
                }
            }

            savedCar.purchasePaymentState = {
                modality,
                status,
                totalCost: cost,
                amountPaid,
                pendingDebt,
                agencyCost,
                partnerContribution,
                isSharedInvestment: isSharedCar,
                partnerCompany: savedCar.investor?.name || '',
                partnerPercentage: partnerPct,
                currency: curr,
                accountId: purchasePayment.accountId || null,
                accountName: purchasePayment.accountName || null,
                deductFromStrategicBox: Boolean(purchasePayment.deductFromStrategicBox),
                strategicBoxKey: 'stock',
                paymentDate: amountPaid > 0 ? new Date() : null,
                expectedFundsNote: purchasePayment.expectedFundsNote || '',
                expectedFundsSaleId: purchasePayment.expectedFundsSaleId || null,
                payments: amountPaid > 0 ? [{
                    date: new Date(),
                    amount: amountPaid,
                    currency: curr,
                    accountId: purchasePayment.accountId || null,
                    accountName: purchasePayment.accountName || null,
                    paymentMethod: purchasePayment.paymentMethod || 'Transferencia bancaria',
                    reference: purchasePayment.reference || '',
                    isSharedInvestment: isSharedCar,
                    partnerCompany: savedCar.investor?.name || '',
                    partnerPercentage: partnerPct,
                    deductedFromBox: Boolean(purchasePayment.deductFromStrategicBox),
                    boxKey: 'stock',
                    transactionId: createdTx ? createdTx._id : null,
                    user
                }] : []
            };

            await savedCar.save();
        }

        if (originSale) {
            const now = new Date();
            if (tradeInIndex >= 0) {
                await Sale.updateOne(
                    { _id: originSale._id },
                    {
                        $set: {
                            [`tradeIns.${tradeInIndex}.linkedStockCarId`]: savedCar._id,
                            [`tradeIns.${tradeInIndex}.shouldEnterStock`]: true,
                            [`tradeIns.${tradeInIndex}.enteredStockAt`]: now
                        },
                        $push: {
                            saleAuditLog: {
                                action: 'VEHICULO_RECIBIDO_VINCULADO',
                                field: 'tradeIns',
                                details: `Se dio de alta y vinculó el vehículo ${savedCar.brand} ${savedCar.name} (${savedCar._id}) como parte de pago (${roundMoney(takenValue)} ${takenCurrency}).`,
                                user,
                                source: 'CRM_V2',
                                date: now
                            }
                        }
                    },
                    { runValidators: false }
                );
            } else {
                const newTradeInEntry = {
                    brand: savedCar.brand || 'S/D',
                    model: savedCar.name || 'S/D',
                    year: savedCar.year || new Date().getFullYear(),
                    plate: savedCar.plateOrVin || '',
                    mileage: savedCar.km || 0,
                    estimatedValue: roundMoney(takenValue),
                    currency: takenCurrency,
                    shouldEnterStock: true,
                    linkedStockCarId: savedCar._id,
                    enteredStockAt: now,
                    receivedAt: now,
                    receivedBy: user
                };
                await Sale.updateOne(
                    { _id: originSale._id },
                    {
                        $push: {
                            tradeIns: newTradeInEntry,
                            saleAuditLog: {
                                action: 'VEHICULO_RECIBIDO_VINCULADO',
                                field: 'tradeIns',
                                details: `Se dio de alta y vinculó el vehículo ${savedCar.brand} ${savedCar.name} (${savedCar._id}) como parte de pago (${roundMoney(takenValue)} ${takenCurrency}).`,
                                user,
                                source: 'CRM_V2',
                                date: now
                            }
                        }
                    },
                    { runValidators: false }
                );
            }
        }

        await logAudit({
            req,
            action: 'VEHICULO_CREADO',
            module: 'stock',
            entityType: 'Car',
            entityId: savedCar._id,
            entityLabel: `${savedCar.brand} ${savedCar.name}`,
            description: originSale
                ? `Se dio de alta un vehículo recibido en parte de pago (venta ${originSale._id}).`
                : `Se dio de alta un nuevo vehículo en stock.`
        });

        res.status(201).json(savedCar);
    } catch (error) {
        console.error("POST /api/cars error:", error);
        res.status(400).json({ message: error.message });
    }
});

// GET resumen liviano de cajas estratégicas y dinero sin asignar (para modales de pagos y compras)
app.get('/api/admin/treasury/boxes-summary', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        await connectDB();
        const data = await treasuryStrategicService.getTreasuryDashboardData();
        res.json({
            ok: true,
            boxes: (data.boxes || []).map(b => ({
                key: b.key,
                name: b.name,
                priority: b.priority,
                balanceARS: b.balanceARS || 0,
                balanceUSD: b.balanceUSD || 0
            })),
            totalCuentasARS: data.totalCuentasARS || 0,
            totalCuentasUSD: data.totalCuentasUSD || 0,
            totalCajasARS: data.totalCajasARS || 0,
            totalCajasUSD: data.totalCajasUSD || 0,
            unallocatedARS: data.unallocatedARS || 0,
            unallocatedUSD: data.unallocatedUSD || 0,
            reconciliationDifferenceARS: 0,
            reconciliationDifferenceUSD: 0
        });
    } catch (error) {
        console.error('GET /api/admin/treasury/boxes-summary error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// GET diagnóstico integral de movimientos, conciliación y saldos (solo lectura)
app.get('/api/admin/tesoreria-estrategica/diagnostic-audit', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        await connectDB();
        const auditResult = await treasuryStrategicService.runTreasuryDiagnosticAudit();
        res.json(auditResult);
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/diagnostic-audit error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// POST registrar abono / pago de compra de vehículo propio
app.post('/api/admin/cars/:id/purchase-payment', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';
        const car = await Car.findById(req.params.id);
        if (!car) {
            return res.status(404).json({ ok: false, message: 'Vehículo no encontrado.' });
        }

        const {
            amount,
            accountId,
            paymentMethod = 'Transferencia bancaria',
            reference = '',
            receiptUrl = '',
            effectiveDate,
            concept = '',
            deductFromStrategicBox = false,
            strategicBoxKey = null,
            notes = '',
            payeeCompany,
            isSharedInvestment,
            partnerCompany,
            partnerPercentage = 50
        } = req.body;

        const numAmount = Number(amount);
        if (!numAmount || numAmount <= 0) {
            return res.status(400).json({ ok: false, message: 'El importe a pagar debe ser mayor a 0.' });
        }
        if (!accountId) {
            return res.status(400).json({ ok: false, message: 'Debés seleccionar una cuenta física de origen.' });
        }

        const account = await Account.findById(accountId);
        if (!account) {
            return res.status(404).json({ ok: false, message: 'Cuenta no encontrada.' });
        }

        // Validación de fondos suficientes en la cuenta de salida
        if ((account.balance || 0) < numAmount) {
            return res.status(400).json({
                ok: false,
                message: `Fondos insuficientes en la cuenta "${account.name}". Saldo disponible: ${account.currency} ${(account.balance || 0).toLocaleString('es-AR')}, requerido: ${account.currency} ${numAmount.toLocaleString('es-AR')}.`
            });
        }

        const curr = car.purchaseCurrency === 'ARS' ? 'ARS' : 'USD';
        const totalCost = Number(car.purchasePrice) || Number(car.purchasePaymentState?.totalCost) || 0;
        const paymentsList = car.purchasePaymentState?.payments || [];
        const currentPaid = paymentsList.length > 0 
            ? paymentsList.reduce((acc, p) => acc + (Number(p.amount) || 0), 0)
            : (Number(car.purchasePaymentState?.amountPaid) || 0);

        const effectiveIsShared = isSharedInvestment !== undefined
            ? Boolean(isSharedInvestment)
            : Boolean(car.purchasePaymentState?.isSharedInvestment || (car.investor && Number(car.investor.percentage) > 0));

        const effectivePartnerPct = effectiveIsShared
            ? Math.min(99, Math.max(1, Number(partnerPercentage || car.purchasePaymentState?.partnerPercentage || car.investor?.percentage || 50)))
            : 0;

        const effectivePartnerCompany = partnerCompany || payeeCompany || car.purchasePaymentState?.partnerCompany || car.investor?.name || (effectiveIsShared ? 'LHIVER' : '');
        const agencyPct = effectiveIsShared ? Math.max(0, 100 - effectivePartnerPct) : 100;

        const agencyCost = effectiveIsShared ? Math.round(totalCost * (agencyPct / 100)) : totalCost;
        const partnerContribution = effectiveIsShared ? (totalCost - agencyCost) : 0;

        const currentPending = Math.max(0, agencyCost - currentPaid);

        if (currentPending <= 0 || car.purchasePaymentState?.status === 'pagado') {
            return res.status(400).json({
                ok: false,
                message: 'Esta unidad ya se encuentra totalmente pagada. No registra saldo pendiente de compra.'
            });
        }

        if (numAmount > currentPending + 0.01) {
            return res.status(400).json({
                ok: false,
                message: `El importe a pagar (${curr} ${numAmount.toLocaleString('es-AR')}) no puede superar el saldo pendiente del compromiso de la agencia (${curr} ${currentPending.toLocaleString('es-AR')}).`
            });
        }

        // Obtener resumen de tesorería y saldos disponibles
        const treasuryDashboard = await treasuryStrategicService.getTreasuryDashboardData();
        const tSummary = treasuryDashboard.summary || treasuryDashboard;
        const unallocatedFunds = roundMoney(Number(curr === 'USD' ? (tSummary.unallocatedUSD ?? treasuryDashboard.unallocatedUSD ?? 0) : (tSummary.unallocatedARS ?? treasuryDashboard.unallocatedARS ?? 0)));
        const boxesList = treasuryDashboard.boxes || [];

        // Resolución de la asignación estratégica utilizada (stock, unallocated, u otra caja)
        let resolvedBoxKey = strategicBoxKey ? String(strategicBoxKey).trim().toLowerCase() : null;
        if (!resolvedBoxKey) {
            if (deductFromStrategicBox) {
                const stockBox = boxesList.find(b => b.key === 'stock');
                const stockBal = curr === 'USD' ? (stockBox?.balanceUSD || 0) : (stockBox?.balanceARS || 0);
                resolvedBoxKey = (stockBal >= numAmount) ? 'stock' : (unallocatedFunds >= numAmount ? 'unallocated' : 'stock');
            } else {
                resolvedBoxKey = 'unallocated';
            }
        }

        const chosenBox = resolvedBoxKey !== 'unallocated'
            ? boxesList.find(b => b.key === resolvedBoxKey)
            : null;

        if (resolvedBoxKey === 'unallocated') {
            if (unallocatedFunds < numAmount) {
                return res.status(400).json({
                    ok: false,
                    message: `Fondos sin asignar insuficientes en ${curr} (${curr} ${Math.max(0, unallocatedFunds).toLocaleString('es-AR')} disponibles, requerido: ${curr} ${numAmount.toLocaleString('es-AR')}). Toda salida debe tener respaldo en dinero disponible.`
                });
            }
        } else {
            const availableInBox = curr === 'USD' ? (chosenBox?.balanceUSD || 0) : (chosenBox?.balanceARS || 0);
            if (availableInBox < numAmount) {
                return res.status(400).json({
                    ok: false,
                    message: `Fondos insuficientes en la caja estratégica "${chosenBox?.name || resolvedBoxKey}". Saldo disponible: ${curr} ${availableInBox.toLocaleString('es-AR')}, requerido: ${curr} ${numAmount.toLocaleString('es-AR')}.`
                });
            }
        }

        const newPaid = currentPaid + numAmount;
        const newPending = Math.max(0, agencyCost - newPaid);
        const newStatus = newPending === 0 ? 'pagado' : 'parcial';

        // 1. Descontar saldo de la cuenta física una sola vez
        const prevAccountBal = Number(account.balance || 0);
        account.balance = roundMoney(prevAccountBal - numAmount);
        await account.save();

        // 2. Coordinar con la asignación estratégica elegida o dinero sin asignar
        let prevFundBal = 0;
        let nextFundBal = 0;
        let fundLabel = '';

        if (resolvedBoxKey === 'unallocated') {
            prevFundBal = unallocatedFunds;
            nextFundBal = roundMoney(unallocatedFunds - numAmount);
            fundLabel = 'Dinero sin asignar';
        } else {
            fundLabel = chosenBox?.name || `Caja ${resolvedBoxKey}`;
            prevFundBal = curr === 'USD' ? (chosenBox?.balanceUSD || 0) : (chosenBox?.balanceARS || 0);
            nextFundBal = roundMoney(prevFundBal - numAmount);

            await treasuryStrategicService.adjustBoxBalance({
                boxKey: resolvedBoxKey,
                currency: curr,
                adjustmentAmount: -numAmount,
                reason: `Pago compra vehículo: ${car.brand} ${car.name} (${car.plateOrVin || 'S/P'})`
            }, user);
        }

        // 3. Registrar transacción de egreso única vinculada
        const normMethod = (pm) => {
            const s = String(pm || '').toLowerCase();
            if (s.includes('transf')) return 'transferencia';
            if (s.includes('efect')) return 'efectivo';
            if (s.includes('cheq')) return 'cheque';
            if (s.includes('tarj')) return 'tarjeta';
            return 'otro';
        };

        const validCompanies = ['LHIVER', 'AUTOTERRA', 'AKAR', 'ALWAYS SAS'];
        const matchedPayeeCompany = validCompanies.find(c => c.toLowerCase() === String(payeeCompany || effectivePartnerCompany || '').toLowerCase()) || undefined;

        const txDate = effectiveDate ? new Date(effectiveDate) : new Date();
        const tx = new Transaction({
            type: 'Egreso',
            category: matchedPayeeCompany ? 'Pago Empresas' : 'compra_vehiculo',
            amount: numAmount,
            currency: curr,
            accountId: account._id,
            treasuryBoxKey: resolvedBoxKey === 'unallocated' ? null : resolvedBoxKey,
            isTreasuryExpenseSynced: true,
            date: txDate,
            concept: concept || `Pago compra vehículo: ${car.brand} ${car.name} (${car.plateOrVin || 'S/P'})${effectiveIsShared ? ` (Co-inversión con ${effectivePartnerCompany})` : ''}`,
            description: `Abono de saldo por adquisición de unidad.${effectiveIsShared ? ` Inversión a medias (${effectivePartnerPct}% con ${effectivePartnerCompany}. Aporte socio: ${curr} ${partnerContribution.toLocaleString('es-AR')}).` : ''} Origen estratégico: ${fundLabel} (${curr} ${prevFundBal.toLocaleString('es-AR')} -> ${curr} ${nextFundBal.toLocaleString('es-AR')}). ${reference ? `Ref: ${reference}. ` : ''}${receiptUrl ? `Comprobante: ${receiptUrl}. ` : ''}${notes}`.trim(),
            receiptUrl: receiptUrl || null,
            status: 'activo',
            module: 'crm_v2',
            carId: car._id,
            vehicleId: car._id,
            paymentMethod: normMethod(paymentMethod),
            reference: reference || null,
            payeeCompany: matchedPayeeCompany,
            createdBy: user,
            transactionAuditLog: [{
                action: 'PAGO_COMPRA_VINCULADO',
                user,
                date: new Date(),
                details: `Pago de ${curr} ${numAmount.toLocaleString('es-AR')} debitado de cuenta ${account.name} (Saldo: ${curr} ${prevAccountBal.toLocaleString('es-AR')} -> ${curr} ${account.balance.toLocaleString('es-AR')}) y consumido de ${fundLabel} (Saldo: ${curr} ${prevFundBal.toLocaleString('es-AR')} -> ${curr} ${nextFundBal.toLocaleString('es-AR')}).`
            }]
        });
        await tx.save();

        // 4. Actualizar estado del vehículo
        const existingPayments = car.purchasePaymentState?.payments || [];
        car.purchasePaymentState = {
            ...(car.purchasePaymentState?.toObject ? car.purchasePaymentState.toObject() : car.purchasePaymentState),
            modality: car.purchasePaymentState?.modality || (newPending === 0 ? 'pagar_ahora' : 'pendiente'),
            status: newStatus,
            totalCost,
            amountPaid: newPaid,
            pendingDebt: newPending,
            agencyCost,
            partnerContribution,
            isSharedInvestment: effectiveIsShared,
            partnerCompany: effectivePartnerCompany,
            partnerPercentage: effectivePartnerPct,
            payeeCompany: matchedPayeeCompany || payeeCompany || '',
            currency: curr,
            paymentDate: txDate,
            strategicBoxKey: resolvedBoxKey,
            deductFromStrategicBox: resolvedBoxKey !== 'unallocated',
            payments: [
                ...existingPayments,
                {
                    date: txDate,
                    amount: numAmount,
                    currency: curr,
                    accountId: account._id,
                    accountName: account.name,
                    paymentMethod,
                    reference,
                    receiptUrl: receiptUrl || '',
                    payeeCompany: matchedPayeeCompany || payeeCompany || '',
                    isSharedInvestment: effectiveIsShared,
                    partnerCompany: effectivePartnerCompany,
                    partnerPercentage: effectivePartnerPct,
                    notes: notes || concept || `Pago compra: ${car.brand} ${car.name}`,
                    deductedFromBox: resolvedBoxKey !== 'unallocated',
                    boxKey: resolvedBoxKey,
                    strategicBoxKey: resolvedBoxKey,
                    transactionId: tx._id,
                    linkedExistingTx: false,
                    user
                }
            ]
        };

        if (effectiveIsShared) {
            car.investor = {
                name: effectivePartnerCompany,
                percentage: effectivePartnerPct
            };
        }

        if (!Array.isArray(car.auditLog)) car.auditLog = [];
        car.auditLog.push({
            action: 'PAGO_COMPRA',
            field: 'purchasePaymentState',
            details: `Se registró un pago de ${curr} ${numAmount.toLocaleString('es-AR')} desde la cuenta ${account.name} consumiendo ${fundLabel}.${effectiveIsShared ? ` Inversión a medias (${effectivePartnerPct}% con ${effectivePartnerCompany}). Aporte socio: ${curr} ${partnerContribution.toLocaleString('es-AR')}.` : ''} Saldo pendiente agencia: ${curr} ${newPending.toLocaleString('es-AR')}.`,
            user,
            source: 'CRM_V2',
            date: new Date()
        });

        await car.save();

        await logAudit({
            req,
            action: 'VEHICULO_PAGO_COMPRA',
            module: 'stock',
            entityType: 'Car',
            entityId: car._id,
            entityLabel: `${car.brand} ${car.name}`,
            description: `Se registró un pago de compra por ${curr} ${numAmount.toLocaleString('es-AR')} (Cuenta: ${account.name}, Fondo: ${fundLabel}).`
        });

        res.json({
            ok: true,
            car,
            transaction: tx,
            balances: {
                account: {
                    id: account._id,
                    name: account.name,
                    currency: account.currency,
                    previousBalance: prevAccountBal,
                    resultingBalance: account.balance
                },
                strategicFund: {
                    type: resolvedBoxKey === 'unallocated' ? 'unallocated' : 'box',
                    key: resolvedBoxKey,
                    name: fundLabel,
                    currency: curr,
                    previousBalance: prevFundBal,
                    resultingBalance: nextFundBal
                }
            },
            message: 'Pago de compra registrado exitosamente.'
        });
    } catch (error) {
        console.error('Error POST /api/admin/cars/:id/purchase-payment:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// POST vincular egreso existente a la compra de la unidad (sin volver a descontarlo)
app.post('/api/admin/cars/:id/link-purchase-expense', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';
        const car = await Car.findById(req.params.id);
        if (!car) {
            return res.status(404).json({ ok: false, message: 'Vehículo no encontrado.' });
        }

        const { transactionId, reason, notes = '' } = req.body;
        if (!transactionId) {
            return res.status(400).json({ ok: false, message: 'Debés seleccionar una transacción de egreso existente.' });
        }
        if (!reason || !reason.trim()) {
            return res.status(400).json({ ok: false, message: 'El motivo de la conciliación o vinculación es obligatorio.' });
        }

        const tx = await Transaction.findById(transactionId);
        if (!tx) {
            return res.status(404).json({ ok: false, message: 'Transacción no encontrada.' });
        }
        if (tx.type !== 'Egreso') {
            return res.status(400).json({ ok: false, message: 'La transacción seleccionada debe ser de tipo Egreso.' });
        }

        // Vincular transacción al vehículo (sin volver a debitar fondos)
        tx.carId = car._id;
        tx.vehicleId = car._id;
        await tx.save();

        const account = tx.accountId ? await Account.findById(tx.accountId) : null;
        const totalCost = Number(car.purchasePrice) || Number(car.purchasePaymentState?.totalCost) || 0;
        const paymentsList = car.purchasePaymentState?.payments || [];
        const currentPaid = paymentsList.length > 0 
            ? paymentsList.reduce((acc, p) => acc + (Number(p.amount) || 0), 0)
            : (Number(car.purchasePaymentState?.amountPaid) || 0);

        const txAmount = Number(tx.amount) || 0;
        const newPaid = currentPaid + txAmount;
        const newPending = Math.max(0, totalCost - newPaid);
        const newStatus = newPending === 0 ? 'pagado' : 'parcial';

        if (!car.purchasePaymentState) car.purchasePaymentState = {};

        car.purchasePaymentState = {
            ...(car.purchasePaymentState?.toObject ? car.purchasePaymentState.toObject() : car.purchasePaymentState),
            modality: 'vinculado_egreso',
            status: newStatus,
            totalCost,
            amountPaid: newPaid,
            pendingDebt: newPending,
            currency: tx.currency || car.purchaseCurrency || 'USD',
            payments: [
                ...paymentsList,
                {
                    date: tx.date || new Date(),
                    amount: txAmount,
                    currency: tx.currency || 'USD',
                    accountId: tx.accountId,
                    accountName: account?.name || 'Cuenta asociada en egreso',
                    paymentMethod: tx.paymentMethod || 'Transferencia',
                    reference: tx.reference || '',
                    receiptUrl: tx.receiptUrl || '',
                    notes: `[Egreso vinculado] ${notes || tx.concept || ''}. Motivo: ${reason.trim()}`.trim(),
                    deductedFromBox: false,
                    transactionId: tx._id,
                    linkedExistingTx: true,
                    user
                }
            ]
        };

        if (!Array.isArray(car.auditLog)) car.auditLog = [];
        car.auditLog.push({
            action: 'VINCULO_EGRESO_COMPRA',
            field: 'purchasePaymentState',
            details: `Se vinculó egreso existente de ${tx.currency} ${txAmount.toLocaleString('es-AR')} (Tx #${tx._id}) sin duplicar salida de dinero. Motivo: ${reason.trim()}. Nuevo saldo pendiente: ${newPending.toLocaleString('es-AR')}.`,
            user,
            source: 'CRM_V2',
            date: new Date()
        });

        await car.save();

        await logAudit({
            req,
            action: 'VEHICULO_VINCULO_EGRESO',
            module: 'stock',
            entityType: 'Car',
            entityId: car._id,
            entityLabel: `${car.brand} ${car.name}`,
            description: `Se vinculó egreso contable preexistente #${tx._id} por ${tx.currency} ${txAmount.toLocaleString('es-AR')} sin duplicar movimientos.`
        });

        res.json({ ok: true, car, message: 'Egreso existente vinculado exitosamente sin volver a debitar fondos.' });
    } catch (error) {
        console.error('Error linking purchase expense:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// PATCH actualizar datos del compromiso de pago (fecha prevista, fondos esperados, observaciones con motivo obligatorio)
app.patch('/api/admin/cars/:id/purchase-commitment', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';
        const car = await Car.findById(req.params.id);
        if (!car) {
            return res.status(404).json({ ok: false, message: 'Vehículo no encontrado.' });
        }

        const { expectedDate, expectedFundsNote, commitNotes, reason, isSharedInvestment, partnerCompany, partnerPercentage } = req.body;
        if (!reason || !reason.trim()) {
            return res.status(400).json({ ok: false, message: 'El motivo de la modificación del compromiso es obligatorio.' });
        }

        if (!car.purchasePaymentState) car.purchasePaymentState = {};

        const previousData = {
            expectedDate: car.purchasePaymentState.expectedDate,
            expectedFundsNote: car.purchasePaymentState.expectedFundsNote,
            commitNotes: car.purchasePaymentState.commitNotes,
            isSharedInvestment: car.purchasePaymentState.isSharedInvestment,
            partnerCompany: car.purchasePaymentState.partnerCompany,
            partnerPercentage: car.purchasePaymentState.partnerPercentage
        };

        if (expectedDate !== undefined) {
            car.purchasePaymentState.expectedDate = expectedDate ? new Date(expectedDate) : null;
        }
        if (expectedFundsNote !== undefined) {
            car.purchasePaymentState.expectedFundsNote = String(expectedFundsNote).trim();
        }
        if (commitNotes !== undefined) {
            car.purchasePaymentState.commitNotes = String(commitNotes).trim();
        }

        if (isSharedInvestment !== undefined) {
            const isShared = Boolean(isSharedInvestment);
            const partnerPct = isShared ? Math.min(99, Math.max(1, Number(partnerPercentage || 50))) : 0;
            const companyName = isShared ? String(partnerCompany || car.purchasePaymentState.partnerCompany || 'LHIVER').trim() : '';

            car.purchasePaymentState.isSharedInvestment = isShared;
            car.purchasePaymentState.partnerCompany = companyName;
            car.purchasePaymentState.partnerPercentage = partnerPct;

            const totalCost = Number(car.purchasePrice) || Number(car.purchasePaymentState.totalCost) || 0;
            const agencyCost = isShared ? Math.round(totalCost * ((100 - partnerPct) / 100)) : totalCost;
            const partnerContribution = totalCost - agencyCost;

            car.purchasePaymentState.agencyCost = agencyCost;
            car.purchasePaymentState.partnerContribution = partnerContribution;

            const paid = (car.purchasePaymentState.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0) || Number(car.purchasePaymentState.amountPaid) || 0;
            const newPending = Math.max(0, agencyCost - paid);
            car.purchasePaymentState.pendingDebt = newPending;

            if (car.purchasePaymentState.status !== 'conciliacion_pendiente') {
                if (newPending === 0 && (paid > 0 || agencyCost === 0)) {
                    car.purchasePaymentState.status = 'pagado';
                } else if (paid > 0) {
                    car.purchasePaymentState.status = 'parcial';
                } else {
                    car.purchasePaymentState.status = 'pendiente';
                }
            }

            car.investor = isShared ? { name: companyName, percentage: partnerPct } : { name: '', percentage: 0 };
        }

        if (!Array.isArray(car.purchasePaymentState.commitAuditLog)) {
            car.purchasePaymentState.commitAuditLog = [];
        }

        const logEntry = {
            date: new Date(),
            user,
            reason: reason.trim(),
            changes: {
                previous: previousData,
                next: {
                    expectedDate: car.purchasePaymentState.expectedDate,
                    expectedFundsNote: car.purchasePaymentState.expectedFundsNote,
                    commitNotes: car.purchasePaymentState.commitNotes,
                    isSharedInvestment: car.purchasePaymentState.isSharedInvestment,
                    partnerCompany: car.purchasePaymentState.partnerCompany,
                    partnerPercentage: car.purchasePaymentState.partnerPercentage
                }
            }
        };

        car.purchasePaymentState.commitAuditLog.push(logEntry);

        if (!Array.isArray(car.auditLog)) car.auditLog = [];
        car.auditLog.push({
            action: 'MODIFICACION_COMPROMISO_COMPRA',
            field: 'purchasePaymentState',
            details: `Modificación del compromiso de compra. Motivo: ${reason.trim()}.${car.purchasePaymentState.isSharedInvestment ? ` Inversión a medias (${car.purchasePaymentState.partnerPercentage}% con ${car.purchasePaymentState.partnerCompany}). Saldo pendiente: ${car.purchasePaymentState.pendingDebt}.` : ''} Previsión fondos: "${car.purchasePaymentState.expectedFundsNote || 'S/D'}", Fecha prevista: ${car.purchasePaymentState.expectedDate ? new Date(car.purchasePaymentState.expectedDate).toLocaleDateString('es-AR') : 'S/F'}.`,
            user,
            source: 'CRM_V2',
            date: new Date()
        });

        await car.save();

        res.json({ ok: true, car, message: 'Datos del compromiso actualizados exitosamente.' });
    } catch (error) {
        console.error('Error updating purchase commitment:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// GET empresas cargadas en el sistema (LHIVER, AUTOTERRA, AKAR, ALWAYS SAS y registradas)
app.get('/api/admin/companies', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const base = ['LHIVER', 'AUTOTERRA', 'AKAR', 'ALWAYS SAS'];
        const fromTx = await Transaction.distinct('payeeCompany', { payeeCompany: { $ne: null } });
        const allCompanies = Array.from(new Set([...base, ...(fromTx || [])].filter(Boolean)));
        res.json({ ok: true, companies: allCompanies });
    } catch (e) {
        res.json({ ok: true, companies: ['LHIVER', 'AUTOTERRA', 'AKAR', 'ALWAYS SAS'] });
    }
});

// GET egresos disponibles para vincular a la compra de una unidad
app.get('/api/admin/cars/:id/linkable-expenses', authenticateToken, requirePermission(PERMISSIONS.STOCK_READ), async (req, res) => {
    try {
        await connectDB();
        const car = await Car.findById(req.params.id);
        if (!car) return res.status(404).json({ ok: false, message: 'Vehículo no encontrado' });

        const search = req.query.search ? String(req.query.search).trim() : '';
        const query = {
            type: 'Egreso',
            module: 'crm_v2'
        };

        if (search) {
            const regex = new RegExp(search, 'i');
            query.$or = [
                { concept: regex },
                { description: regex },
                { reference: regex },
                { category: regex }
            ];
        }

        const transactions = await Transaction.find(query)
            .populate('accountId', 'name currency balance')
            .sort({ date: -1 })
            .limit(40)
            .lean();

        res.json({ ok: true, transactions });
    } catch (error) {
        console.error('Error fetching linkable expenses:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// GET export XLSX for Admin
app.get('/api/admin/cars/export', authenticateToken, requirePermission(PERMISSIONS.STOCK_READ), async (req, res) => {
    try {
        await connectDB();
        const cars = await Car.find().sort({ createdAt: -1 }).lean();

        // Data preparation
        const data = cars.map(car => {
            const origen = car.agencyOwned ? 'Propio' : (car.consignedBy ? 'Consignacion' : 'Tercero');
            return {
                'Marca': car.brand || '',
                'Modelo': car.name || '',
                'Version/Detalle': car.description || '',
                'Año': car.year || '',
                'Kilometraje': car.km || 0,
                'Combustible': car.fuel || '',
                'Dominio': car.plateOrVin || '',
                'Precio Publicado': car.price || 0,
                'Moneda': car.currency || '',
                'Estado': car.status || '',
                'Origen': origen,
                'Propietario': car.ownerName || car.consignedBy || '',
                'Notas': car.notes || ''
            };
        });

        const worksheet = xlsx.utils.json_to_sheet(data);
        const workbook = xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(workbook, worksheet, 'Stock');

        const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="stock-autosporting.xlsx"');
        res.send(buffer);
    } catch (error) {
        console.error('Error exporting cars:', error);
        res.status(500).json({ message: error.message });
    }
});

// GET combined dashboard data (Optimized single request with surgical field projection)
app.get('/api/admin/dashboard', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        
        // Ejecutar las consultas en paralelo con proyección quirúrgica y tolerancia a fallos:
        // Excluimos checklists pesados y descripciones extensas que sobrecargan el payload.
        const [cars, sales, transactions, installments, dolarBlue, dolarBlueHistory, crmSettings] = await Promise.all([
            Car.find({})
                .select('brand name model year status sold price currency purchasePrice purchaseCurrency agencyOwned isSharedInvestment investor expenses fechaIngresoStock createdAt coverImage visibleEnWeb consignedBy documentation plateOrVin plate auditLog')
                .lean(),
            Sale.find({})
                .select('saleDate createdAt status salePrice saleCurrency vehicleId salesperson assignedTo createdBy consignationOwnerId vehicleOwnerName notes paymentMethod clientId buyerName financingDetails exchangeRate saleExpenses commissionSettings tradeIns tradeInTotalAmount depositAppliedAmount depositAppliedCurrency')
                .populate('vehicleId', 'brand name year purchasePrice purchaseCurrency plateOrVin plate agencyOwned consignedBy expenses investor jointOwnership tradeInOrigin')
                .populate('clientId', 'fullName name')
                .lean(),
            // Se incluyen los campos necesarios para conciliar cobros con ventas y con la distribución de Tesorería.
            // Solo subcampos numéricos de treasuryBreakdown (sin destinationBreakdown/appliedAllocations) para no inflar el payload.
            Transaction.find({})
                .select('amount currency type date createdAt status saleId carId vehicleId installmentId source category concept description exchangeRate isTreasuryDistributed isTreasuryDistributionReversed thirdPartyAmount thirdPartyCapitalReturn thirdPartyProfitShare treasuryBreakdown.totalCollected treasuryBreakdown.ownGrossAmount treasuryBreakdown.thirdPartyAmount treasuryBreakdown.thirdPartyCapitalReturn treasuryBreakdown.thirdPartyProfitShare treasuryBreakdown.operationPendingCostsReserved treasuryBreakdown.capitalRecoveredToStock treasuryBreakdown.marginCollected treasuryBreakdown.distributableMargin treasuryBreakdown.marginDistributed treasuryBreakdown.extraReinvestmentToStock treasuryBreakdown.essentialShortfallsCovered treasuryBreakdown.reserveCovered treasuryBreakdown.remainderDistributed treasuryBreakdown.obligationsSeparated treasuryBreakdown.taxObligationsSeparated treasuryBreakdown.pendingDistributionAmount treasuryBreakdown.schemeKey')
                .lean(),
            Installment.find({})
                .select('amount currency status dueDate')
                .lean(),
            getDolarBlueRate(false).catch(() => null),
            getDolarBlueHistoricalSeries(false).catch(() => null),
            CrmSettings.findOne({}).lean().catch(() => null)
        ]);
        
        const cockpitTargetUSD = crmSettings?.cockpitMonthlyTargetUSD || 110000;
        res.json({ cars, sales, transactions, installments, dolarBlue, dolarBlueHistory, cockpitTargetUSD, user: req.user });
    } catch (error) {
        console.error('Error fetching dashboard data:', error);
        res.status(500).json({ message: 'Error fetching dashboard data' });
    }
});

// GET Cotización Dólar Blue (Ámbito Financiero con caché)
app.get('/api/dolar-blue', async (req, res) => {
    try {
        const forceRefresh = req.query.refresh === 'true';
        const data = await getDolarBlueRate(forceRefresh);
        res.json({ ok: true, data });
    } catch (error) {
        console.error('Error en GET /api/dolar-blue:', error);
        res.status(500).json({ ok: false, message: error.message || 'Error obteniendo cotización' });
    }
});

// GET Serie Histórica Dólar Blue (Ámbito Financiero con caché)
app.get('/api/dolar-blue/history', async (req, res) => {
    try {
        const forceRefresh = req.query.refresh === 'true';
        const data = await getDolarBlueHistoricalSeries(forceRefresh);
        res.json({ ok: true, data });
    } catch (error) {
        console.error('Error en GET /api/dolar-blue/history:', error);
        res.status(500).json({ ok: false, message: error.message || 'Error obteniendo serie histórica' });
    }
});

// PATCH Actualizar Objetivo Mensual del Cockpit CEO (persistido en backend con auditoría)
app.patch('/api/admin/dashboard/cockpit-target', authenticateToken, async (req, res) => {
    try {
        const canWrite = hasPermission(req.user, PERMISSIONS.FINANZAS_WRITE) || 
                         hasPermission(req.user, PERMISSIONS.METAS_WRITE) ||
                         hasPermission(req.user, PERMISSIONS.SETTINGS_WRITE);
        if (!canWrite) {
            return res.status(403).json({ ok: false, message: 'Sin permisos para modificar el objetivo comercial del cockpit.' });
        }

        const { targetUSD } = req.body;
        const num = Number(targetUSD);
        if (!Number.isFinite(num) || num <= 0) {
            return res.status(400).json({ ok: false, message: 'El objetivo mensual debe ser un número positivo válido.' });
        }

        await connectDB();
        let settings = await CrmSettings.findOne();
        if (!settings) {
            settings = new CrmSettings();
        }
        const oldTarget = settings.cockpitMonthlyTargetUSD || 110000;
        settings.cockpitMonthlyTargetUSD = num;
        settings.updatedBy = req.user._id;
        await settings.save();

        await logAudit({
            req,
            action: 'COCKPIT_TARGET_UPDATE',
            module: 'cockpit',
            entityType: 'CrmSettings',
            entityId: settings._id,
            description: `Objetivo mensual del Cockpit CEO actualizado de USD ${oldTarget.toLocaleString('es-AR')} a USD ${num.toLocaleString('es-AR')} por ${req.user.name || req.user.username || 'Admin'}.`,
            metadata: { oldTarget, newTarget: num }
        });

        res.json({ ok: true, targetUSD: num, message: 'Objetivo comercial actualizado con éxito en el servidor.' });
    } catch (err) {
        console.error('Error actualizando objetivo del cockpit:', err);
        res.status(500).json({ ok: false, message: err.message || 'Error al guardar el objetivo comercial en el servidor.' });
    }
});

// POST Actualizar Cotización Manual de Dólar Blue (Admin)
app.post('/api/admin/dolar-blue/manual', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { rate } = req.body;
        if (!rate || isNaN(Number(rate)) || Number(rate) <= 0) {
            return res.status(400).json({ ok: false, message: 'La cotización debe ser un número positivo válido.' });
        }
        const data = await setManualDolarBlueRate(rate);
        res.json({ ok: true, data });
    } catch (error) {
        console.error('Error en POST /api/admin/dolar-blue/manual:', error);
        res.status(400).json({ ok: false, message: error.message || 'Error configurando cotización manual' });
    }
});

// GET Resumen de Capital Patrimonial (Stock + Caja + Cartera − Deudas)
app.get('/api/admin/stock/capital-summary', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ, []), async (req, res) => {
    try {
        await connectDB();
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        const summary = await getCapitalSummary();
        res.json({ ok: true, data: summary });
    } catch (error) {
        console.error('Error en GET /api/admin/stock/capital-summary:', error);
        res.status(500).json({ ok: false, message: error.message || 'Error calculando resumen de capital' });
    }
});

// GET all cars for Admin (Protected, Full Data)
app.get('/api/admin/cars', authenticateToken, requirePermission(PERMISSIONS.STOCK_READ), async (req, res) => {
    try {
        await connectDB();
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.json(await getAdminStock(req.query, req.user));
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message });
    }
});

// GET dashboard upcoming dues (vencimientos próximos)
app.get('/api/admin/dashboard/alertas-entregas', authenticateToken, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
        await connectDB();
        res.json(await getDeliveryAlerts(req.user, req.query));
    } catch (error) {
        if ([400, 403].includes(error.status)) return res.status(error.status).json({ message: error.message });
        console.error('No se pudieron leer las alertas operativas', error.message);
        res.status(500).json({ message: 'No se pudieron consultar las alertas.' });
    }
});

app.get('/api/admin/dashboard/pendientes', authenticateToken, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
        await connectDB();
        res.json(await getDashboardPendientes(req.user, req.query));
    } catch (error) {
        if (error.status === 400 || error.status === 403) return res.status(error.status).json({ message: error.message });
        console.error('Error al leer los pendientes del dashboard:', error.message);
        res.status(500).json({ message: 'No se pudieron cargar los pendientes.' });
    }
});

app.get('/api/admin/dashboard/upcoming-dues', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

        // Vencimientos próximos: cuotas que vencen en los próximos 7 días (o ya vencidas pero no pagadas)
        const sevenDaysFromNow = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);
        sevenDaysFromNow.setHours(23, 59, 59, 999);

        const query = {
            status: { $in: ['pendiente', 'parcial'] },
            dueDate: { $lte: sevenDaysFromNow }
        };

        const upcomingDues = await Installment.find(query)
            .populate('clientId', 'name fullName email phone')
            .populate('vehicleId', 'brand name model year price currency plateOrVin')
            .sort({ dueDate: 1 })
            .limit(15)
            .lean();

        res.json(upcomingDues);
    } catch (error) {
        console.error('Error fetching upcoming dues:', error);
        res.status(500).json({ message: 'Error al obtener vencimientos próximos' });
    }
});

// GET single car for Admin (Protected, Full Data)
app.get('/api/admin/cars/:id', authenticateToken, requirePermission(PERMISSIONS.STOCK_READ), async (req, res) => {
    try {
        // Historical missing fields must remain visible as missing, rather than
        // acquiring schema defaults that could imply verified availability.
        const car = await Car.findById(req.params.id).lean();
        if (!car) return res.status(404).json({ message: 'Car not found' });
        res.json(serializeStockCar(car, canReadStockFinances(req.user)));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// GET read-only 30-day opportunity cost for a Stock vehicle (Owner / authorized cost & profit roles)
app.get('/api/admin/cars/:id/opportunity-cost', authenticateToken, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
        await connectDB();
        const analysis = await getVehicleOpportunityCost(req.user, req.params.id, req.query || {});
        res.json(analysis);
    } catch (error) {
        res.status(error.status || 500).json({ ok: false, message: error.message || 'Error al calcular costo de oportunidad.' });
    }
});

// POST append internal note to a car
app.post('/api/admin/cars/:id/notes', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const note = (req.body?.note || '').toString().trim();
        if (!note) return res.status(400).json({ message: 'La observacion es obligatoria.' });
        if (note.length > 1000) return res.status(400).json({ message: 'La observacion no puede superar 1000 caracteres.' });

        const car = await Car.findById(req.params.id);
        if (!car) return res.status(404).json({ message: 'Vehiculo no encontrado' });

        const previousNotes = car.notes || '';
        const timestamp = new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
        const entry = '[' + timestamp + '] ' + note;
        car.notes = previousNotes ? previousNotes + '\n\n' + entry : entry;

        const user = req.user ? (req.user.email || req.user.username || req.user.role) : 'System';
        if (!car.auditLog) car.auditLog = [];
        car.auditLog.push({
            action: 'OBSERVACION',
            field: 'notes',
            oldValue: previousNotes,
            newValue: car.notes,
            details: note,
            user,
            source: 'CRM_V2'
        });

        await car.save();
        res.json(car);
    } catch (error) {
        console.error('Error appending car note:', error);
        res.status(500).json({ message: error.message || 'Error al guardar observacion' });
    }
});

// Generic upload endpoint for images and documents
app.post('/api/admin/upload', authenticateToken, upload.array('files', 20), async (req, res) => {
    try {
        const missingCloudinaryVars = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']
            .filter((key) => !process.env[key]);

        if (missingCloudinaryVars.length > 0) {
            return res.status(500).json({
                message: 'Cloudinary no esta configurado para subir imagenes.',
                detail: `Faltan variables de entorno: ${missingCloudinaryVars.join(', ')}`
            });
        }

        const uploadedFiles = req.files ? req.files.map(file => ({
            name: file.originalname,
            url: file.path,
            type: file.mimetype,
            size: file.size
        })) : [];

        return res.status(200).json({ uploadedFiles });
    } catch (error) {
        console.error('Error in /api/admin/upload:', error);
        return res.status(500).json({ error: error.message });
    }
});

// Dedicated PUT endpoint for docs
app.put('/api/admin/cars/:id/docs', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), uploadDocs.any(), async (req, res) => {
    try {
        await connectDB();
        const car = await Car.findById(req.params.id);
        if (!car) return res.status(404).json({ error: 'Car not found' });

        if (!car.documentationFiles) {
            car.documentationFiles = {};
        }

        let updated = false;

        if (req.files && req.files.length > 0) {
            for (const file of req.files) {
                // file.fieldname should be like 'tituloAutomotor', 'cedulaVerde', etc.
                const validFields = ['tituloAutomotor', 'cedulaVerde', 'verificacionPolicial', 'informeDominio', 'formulario08', 'libreDeudaPatentes'];
                if (validFields.includes(file.fieldname)) {
                    car.documentationFiles[file.fieldname] = file.path;
                    updated = true;
                }
            }
        }

        if (updated) {
            car.markModified('documentationFiles');
            car.auditLog.push({
                action: 'EDICION',
                field: 'documentationFiles',
                oldValue: {},
                newValue: car.documentationFiles,
                details: `Archivos de documentación actualizados`,
                user: req.user ? (req.user.email || req.user.role) : 'System',
                source: 'CRM_V2'
            });
            await car.save();
        }

        return res.status(200).json({ 
            message: 'Archivos actualizados',
            documentationFiles: car.documentationFiles
        });
    } catch (error) {
        console.error('Error in PUT /api/admin/cars/:id/docs:', error);
        return res.status(500).json({ error: error.message });
    }
});

app.delete('/api/admin/cars/:id/docs/:docKey', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const car = await Car.findById(req.params.id);
        if (!car) return res.status(404).json({ error: 'Car not found' });

        const docKey = req.params.docKey;
        if (!car.documentationFiles || !car.documentationFiles[docKey]) {
            return res.status(404).json({ error: 'Document not found' });
        }

        const deletedUrl = car.documentationFiles[docKey];
        car.documentationFiles[docKey] = undefined;
        car.markModified('documentationFiles');

        car.auditLog.push({
            action: 'EDICION',
            field: 'documentationFiles',
            oldValue: { [docKey]: deletedUrl },
            newValue: car.documentationFiles,
            details: `Archivo de documentación eliminado: ${docKey}`,
            user: req.user ? (req.user.email || req.user.role) : 'System',
            source: 'CRM_V2'
        });

        await car.save();
        return res.status(200).json({ message: 'Documento eliminado', documentationFiles: car.documentationFiles });
    } catch (error) {
        console.error('Error in DELETE /api/admin/cars/:id/docs/:docKey:', error);
        return res.status(500).json({ error: error.message });
    }
});
// Photo and catalogue actions are independent of general inventory editing.
const publicationEndpoint = callback => async (req, res) => {
    try { await connectDB(); res.json(await callback(req)); }
    catch (error) { res.status(error.status || 503).json({ message: error.status ? error.message : 'No se pudo guardar o consultar el catálogo. Reintentá.' }); }
};
app.get('/api/admin/stock/publication', authenticateToken, publicationEndpoint(req => getStockPublication(req.user, req.query)));
app.get('/api/admin/stock/publication/order', authenticateToken, publicationEndpoint(req => getCatalogOrder(req.user)));
app.patch('/api/admin/stock/publication/order', authenticateToken, publicationEndpoint(req => updateCatalogOrder(req.user, req.body)));
app.get('/api/admin/stock/publication/:id', authenticateToken, publicationEndpoint(async req => stockPublicationDto(await getStockPublicationCar(req.user, req.params.id), req.user)));
app.patch('/api/admin/cars/:id/publication', authenticateToken, publicationEndpoint(req => updateStockPublication(req.user, req.params.id, req.body)));
const prepareStockImages = async (req, res, next) => {
    try {
        if (!canManageStockMedia(req.user)) return res.status(403).json({ message: 'No tenés permiso para modificar fotos.' });
        await connectDB();
        req.stockPublicationCar = await getStockPublicationCar(req.user, req.params.id, { imageEdit: true });
        next();
    } catch (error) { res.status(error.status || 503).json({ message: error.status ? error.message : 'No se pudo consultar el vehículo. Reintentá.' }); }
};
app.put('/api/admin/cars/:id/images', authenticateToken, prepareStockImages, upload.array('images', 20),
    publicationEndpoint(req => updateStockImages(req.user, req.params.id, req.body, req.files || [], req.stockPublicationCar)));
app.patch('/api/admin/cars/:id/images', authenticateToken, prepareStockImages,
    publicationEndpoint(req => updateStockImages(req.user, req.params.id, req.body, [], req.stockPublicationCar)));

// PATCH update car
app.patch('/api/admin/cars/:id', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), upload.array('images', 20), async (req, res) => {
    try {
        await connectDB();
        const carId = req.params.id;
        let updates = req.body;
        const user = req.user ? (req.user.email || req.user.role) : 'System';

        const rawCar = await Car.findById(carId).lean();
        const car = rawCar ? Car.hydrate(rawCar) : null;
        if (!car) {
            return res.status(404).json({ message: 'Car not found' });
        }

        const imageUpdate = resolveCarImageUpdate({
            body: updates,
            files: req.files,
            existingImages: car.images || [],
            existingCoverImage: car.coverImage || '',
            cloudName: process.env.CLOUDINARY_CLOUD_NAME || ''
        });
        if (imageUpdate.error) return res.status(400).json({ message: imageUpdate.error });

        const newAuditLogs = [];
        const {
            _id,
            auditLog,
            createdAt,
            soldAt,
            expenses,
            documentation,
            images,
            imageOrder,
            purchasePriceChangeType,
            purchasePriceJustification,
            purchasePriceExpenseConcept,
            ...otherUpdates
        } = updates;

        const oldPurchasePrice = car.purchasePrice !== undefined && car.purchasePrice !== null ? Number(car.purchasePrice) : 0;
        if (otherUpdates.purchasePrice !== undefined && parseDecimal(otherUpdates.purchasePrice) > 0
            && !stockCurrency(otherUpdates.purchaseCurrency ?? rawCar.purchaseCurrency)) {
            return res.status(400).json({ message: 'Elegí explícitamente ARS o USD para el costo de compra o toma.' });
        }
        const oldPurchaseCurrency = car.purchaseCurrency || (car.currency === 'U$S' || car.currency === 'USD' ? 'USD' : 'ARS');
        const oldPrice = car.price !== undefined && car.price !== null ? Number(car.price) : 0;
        const oldStatus = rawCar.status;

        const incomingPurchasePriceProvided = otherUpdates.purchasePrice !== undefined && otherUpdates.purchasePrice !== null && String(otherUpdates.purchasePrice).trim() !== '';
        const parsedIncomingPurchasePrice = incomingPurchasePriceProvided ? parseDecimal(otherUpdates.purchasePrice) : NaN;

        if (incomingPurchasePriceProvided && (Number.isNaN(parsedIncomingPurchasePrice) || parsedIncomingPurchasePrice < 0)) {
            return res.status(400).json({
                message: 'Ingresá un valor de toma o costo de compra válido (número positivo).'
            });
        }

        const nextPurchasePrice = incomingPurchasePriceProvided ? roundMoney(parsedIncomingPurchasePrice) : oldPurchasePrice;
        const nextPurchaseCurrency = otherUpdates.purchaseCurrency || oldPurchaseCurrency;

        const purchasePriceChanged = incomingPurchasePriceProvided && Math.abs(nextPurchasePrice - oldPurchasePrice) > 0.001;
        const correctingCost = purchasePriceChanged && String(purchasePriceChangeType || '').trim() === 'correccion_precio';
        if (typeof otherUpdates.investor === 'string') otherUpdates.investor = JSON.parse(otherUpdates.investor);
        if (correctingCost || otherUpdates.investor !== undefined || otherUpdates.purchaseCurrency !== undefined) {
            const revision = { ...otherUpdates };
            if (!correctingCost) delete revision.purchasePrice;
            else revision.purchasePrice = nextPurchasePrice;
            Object.assign(otherUpdates, revisedPurchaseAllocation(rawCar, revision));
            if (otherUpdates.investor !== undefined) {
                newAuditLogs.push({ action: 'EDICION', field: 'investor', oldValue: rawCar.investor,
                    newValue: otherUpdates.investor, details: 'Participación del inversor actualizada sin movimiento de caja.', user, source: 'CRM_V2' });
            }
        }

        if (purchasePriceChanged) {
            const cleanJustification = String(purchasePriceJustification || '').trim();
            const cleanChangeType = String(purchasePriceChangeType || '').trim();

            if (!cleanJustification) {
                return res.status(400).json({
                    message: 'Debe ingresar una justificación obligatoria para modificar el precio de compra o valor de toma.'
                });
            }
            if (!['correccion_precio', 'gasto_adicional'].includes(cleanChangeType)) {
                return res.status(400).json({
                    message: 'Debe indicar si el cambio corresponde a una corrección del precio de compra/toma (correccion_precio) o a un gasto adicional del vehículo (gasto_adicional).'
                });
            }

            if (cleanChangeType === 'gasto_adicional') {
                const diffAmount = nextPurchasePrice - oldPurchasePrice;
                if (diffAmount <= 0) {
                    return res.status(400).json({
                        message: 'Para registrar la diferencia como gasto adicional del vehículo, el nuevo monto debe ser mayor al costo base actual. Si desea reducir o corregir el valor base, elija "Corrección del precio de compra/toma".'
                    });
                }

                // No duplicar costos: conservar purchasePrice original y agregar únicamente el gasto adicional a car.expenses
                delete otherUpdates.purchasePrice;
                const expenseConcept = String(purchasePriceExpenseConcept || '').trim() || `Gasto adicional: ${cleanJustification}`;
                if (!Array.isArray(car.expenses)) car.expenses = [];
                car.expenses.push({
                    concept: expenseConcept,
                    amount: diffAmount,
                    currency: nextPurchaseCurrency === 'USD' || nextPurchaseCurrency === 'U$S' ? 'USD' : 'ARS',
                    date: new Date(),
                    note: cleanJustification
                });

                const prevTotalCost = oldPurchasePrice + (car.expenses.slice(0, -1).reduce((s, e) => s + Number(e.amount || 0), 0));
                const newTotalCost = prevTotalCost + diffAmount;

                newAuditLogs.push({
                    action: 'GASTO',
                    field: 'expenses',
                    oldValue: `${oldPurchaseCurrency} ${prevTotalCost.toLocaleString('es-AR')} (Base: ${oldPurchasePrice.toLocaleString('es-AR')})`,
                    newValue: `${nextPurchaseCurrency} ${newTotalCost.toLocaleString('es-AR')} (+ Gasto: ${diffAmount.toLocaleString('es-AR')})`,
                    changeType: 'gasto_adicional',
                    justification: cleanJustification,
                    details: `[Gasto adicional del vehículo] Se sumó gasto "${expenseConcept}" por ${nextPurchaseCurrency} ${diffAmount.toLocaleString('es-AR')} sin alterar el valor de compra/toma base (${oldPurchaseCurrency} ${oldPurchasePrice.toLocaleString('es-AR')}). Motivo: ${cleanJustification}`,
                    user,
                    source: 'CRM_V2'
                });
            } else {
                // correccion_precio: actualiza el precio de compra/toma base sin crear gasto adicional ni egreso duplicado
                otherUpdates.purchasePrice = nextPurchasePrice;
                otherUpdates.purchaseCurrency = nextPurchaseCurrency;
                car.purchasePrice = nextPurchasePrice;
                car.purchaseCurrency = nextPurchaseCurrency;

                // Sincronizar tradeInOrigin y la venta de origen para unidades tomadas en permuta
                let targetSaleId = car.tradeInOrigin?.saleId;
                let targetTradeInId = car.tradeInOrigin?.tradeInId;

                if (!targetSaleId) {
                    const linkedSale = await Sale.findOne({
                        'tradeIns.linkedStockCarId': car._id,
                        status: { $ne: 'cancelada' }
                    });
                    if (linkedSale) {
                        targetSaleId = linkedSale._id;
                        const matched = (linkedSale.tradeIns || []).find(t => t.linkedStockCarId && String(t.linkedStockCarId) === String(car._id));
                        if (matched?._id) targetTradeInId = matched._id;
                    }
                }

                if (targetSaleId) {
                    if (!car.tradeInOrigin) car.tradeInOrigin = {};
                    car.tradeInOrigin.saleId = targetSaleId;
                    if (targetTradeInId) car.tradeInOrigin.tradeInId = targetTradeInId;
                    car.tradeInOrigin.value = nextPurchasePrice;
                    car.tradeInOrigin.currency = nextPurchaseCurrency;
                    if (!car.tradeInOrigin.linkedAt) car.tradeInOrigin.linkedAt = new Date();
                    if (!car.tradeInOrigin.linkedBy) car.tradeInOrigin.linkedBy = user;
                    if (!car.tradeInOrigin.source) car.tradeInOrigin.source = 'manual_link';
                    car.markModified('tradeInOrigin');

                    // Mantener integridad comercial con la venta que recibió la permuta (sin alterar caja física)
                    const saleDoc = await Sale.findById(targetSaleId);
                    if (saleDoc && Array.isArray(saleDoc.tradeIns)) {
                        const tIndex = saleDoc.tradeIns.findIndex(t =>
                            (targetTradeInId && String(t._id) === String(targetTradeInId)) ||
                            (t.linkedStockCarId && String(t.linkedStockCarId) === String(car._id))
                        );
                        if (tIndex >= 0) {
                            saleDoc.tradeIns[tIndex].estimatedValue = nextPurchasePrice;
                            saleDoc.tradeIns[tIndex].currency = nextPurchaseCurrency;
                            saleDoc.tradeInTotalAmount = roundMoney(saleDoc.tradeIns.reduce((sum, ti) => sum + (Number(ti.estimatedValue) || 0), 0));
                            saleDoc.balanceAfterTradeIn = Math.max(0, roundMoney((Number(saleDoc.salePrice) || 0) - saleDoc.tradeInTotalAmount));
                            if (!saleDoc.saleAuditLog) saleDoc.saleAuditLog = [];
                            saleDoc.saleAuditLog.push({
                                action: 'VEHICULO_RECIBIDO_VALOR_CORREGIDO',
                                field: 'tradeIns',
                                details: '[Valor de toma actualizado] ' + car.brand + ' ' + car.name + ' (' + car._id + '): de ' + oldPurchaseCurrency + ' ' + oldPurchasePrice.toLocaleString('es-AR') + ' a ' + nextPurchaseCurrency + ' ' + nextPurchasePrice.toLocaleString('es-AR') + '. Motivo: ' + cleanJustification,
                                user,
                                source: 'CRM_V2',
                                date: new Date()
                            });
                            await saleDoc.save();
                        }
                    }
                }

                newAuditLogs.push({
                    action: 'COSTO_COMPRA',
                    field: 'purchasePrice',
                    oldValue: `${oldPurchaseCurrency} ${oldPurchasePrice.toLocaleString('es-AR')}`,
                    newValue: `${nextPurchaseCurrency} ${nextPurchasePrice.toLocaleString('es-AR')}`,
                    changeType: 'correccion_precio',
                    justification: cleanJustification,
                    details: `[Corrección de compra/toma] Costo base actualizado de ${oldPurchaseCurrency} ${oldPurchasePrice.toLocaleString('es-AR')} a ${nextPurchaseCurrency} ${nextPurchasePrice.toLocaleString('es-AR')}. Motivo: ${cleanJustification}`,
                    user,
                    source: 'CRM_V2'
                });
            }
        }

        if (otherUpdates.price !== undefined && Math.abs(Number(otherUpdates.price) - oldPrice) > 0.001) {
            newAuditLogs.push({
                action: 'PRECIO',
                field: 'price',
                oldValue: `${car.currency || 'USD'} ${oldPrice.toLocaleString('es-AR')}`,
                newValue: `${otherUpdates.currency || car.currency || 'USD'} ${Number(otherUpdates.price).toLocaleString('es-AR')}`,
                details: `Precio publicado modificado de ${oldPrice.toLocaleString('es-AR')} a ${Number(otherUpdates.price).toLocaleString('es-AR')}`,
                user,
                source: 'CRM_V2'
            });
        }

        if (typeof otherUpdates.visibleEnWeb === 'boolean' && otherUpdates.visibleEnWeb !== (car.visibleEnWeb !== false)) {
            newAuditLogs.push({ action: 'VISIBILIDAD', field: 'visibleEnWeb', oldValue: car.visibleEnWeb !== false,
                newValue: otherUpdates.visibleEnWeb, details: 'Visibilidad de la publicación actualizada.', user, source: 'CRM_V2' });
        }
        if (otherUpdates.status !== undefined && otherUpdates.status !== oldStatus) {
            newAuditLogs.push({
                action: 'ESTADO',
                field: 'status',
                oldValue: oldStatus,
                newValue: otherUpdates.status,
                details: `Estado operativo cambiado de ${oldStatus} a ${otherUpdates.status}`,
                user,
                source: 'CRM_V2'
            });
        }

        if (otherUpdates.imagePositions !== undefined) {
            let parsedPos = otherUpdates.imagePositions;
            if (typeof parsedPos === 'string') {
                try { parsedPos = JSON.parse(parsedPos); } catch (_) {}
            }
            if (Array.isArray(parsedPos)) {
                car.imagePositions = parsedPos;
                if (parsedPos[0]) car.imagePosition = parsedPos[0];
                car.markModified('imagePositions');
            }
            delete otherUpdates.imagePositions;
        }

        if (otherUpdates.infoAuto !== undefined) {
            let parsedInfoAuto = otherUpdates.infoAuto;
            if (typeof parsedInfoAuto === 'string') {
                try { parsedInfoAuto = JSON.parse(parsedInfoAuto); } catch (_) {}
            }
            if (parsedInfoAuto && typeof parsedInfoAuto === 'object') {
                car.infoAuto = {
                    ...(car.infoAuto ? (car.infoAuto.toObject ? car.infoAuto.toObject() : car.infoAuto) : {}),
                    ...parsedInfoAuto
                };
                car.markModified('infoAuto');
            }
            delete otherUpdates.infoAuto;
        }

        Object.keys(otherUpdates).forEach(key => {
            car[key] = otherUpdates[key];
        });

        if (imageUpdate.provided) {
            car.images = imageUpdate.images;
            car.coverImage = imageUpdate.coverImage;
        }

        if (documentation) {
            let parsedDocs = documentation;
            if (typeof documentation === 'string') {
                try {
                    parsedDocs = JSON.parse(documentation);
                } catch (e) {
                    console.error("Error parsing documentation", e);
                }
            }
            if (typeof parsedDocs === 'object') {
                const nextDocumentation = { ...car.documentation, ...parsedDocs };
                const changedDocs = Object.keys(parsedDocs).filter((key) => {
                    return String(car.documentation?.[key] || '') !== String(parsedDocs[key] || '');
                });

                if (changedDocs.length > 0) {
                    newAuditLogs.push({
                        action: 'EDICION',
                        field: 'documentation',
                        oldValue: car.documentation,
                        newValue: nextDocumentation,
                        details: `Documentacion registral actualizada: ${changedDocs.join(', ')}`,
                        user,
                        source: 'CRM_V2'
                    });
                }

                car.documentation = nextDocumentation;
                car.markModified('documentation');
            }
        }

        if (createdAt !== undefined) {
            if (createdAt === null || createdAt === '') {
                car.createdAt = undefined;
            } else {
                const newCreatedAt = new Date(createdAt);
                if (!isNaN(newCreatedAt)) {
                    const oldTime = car.createdAt ? new Date(car.createdAt).getTime() : 0;
                if (oldTime !== newCreatedAt.getTime()) {
                    newAuditLogs.push({
                        action: 'EDICION',
                        field: 'createdAt',
                        oldValue: car.createdAt,
                        newValue: newCreatedAt,
                        details: `Fecha de ingreso modificada a ${newCreatedAt.toLocaleDateString('es-AR')}`,
                        user,
                        source: 'CRM_V2'
                    });
                    car.createdAt = newCreatedAt;
                }
            }
        }
        }

        if (soldAt !== undefined) {
            if (soldAt === null || soldAt === '') {
                car.soldAt = undefined;
            } else {
                const newSoldAt = new Date(soldAt);
                if (!isNaN(newSoldAt)) {
                    const oldTime = car.soldAt ? new Date(car.soldAt).getTime() : 0;
                    if (oldTime !== newSoldAt.getTime()) {
                        newAuditLogs.push({
                            action: 'EDICION',
                            field: 'soldAt',
                            oldValue: car.soldAt,
                            newValue: newSoldAt,
                            details: `Fecha de venta modificada a ${newSoldAt.toLocaleDateString('es-AR')}`,
                            user,
                            source: 'CRM_V2'
                        });
                        car.soldAt = newSoldAt;
                    }
                }
            }
        }

        // Expenses
        if (expenses !== undefined && Array.isArray(expenses)) {
            // Check for new expenses
            const oldLength = car.expenses ? car.expenses.length : 0;
            if (expenses.length > oldLength) {
                const newExp = expenses[expenses.length - 1]; // Assume the new one is appended
                newAuditLogs.push({
                    action: 'GASTO',
                    field: 'expenses',
                    newValue: newExp,
                    details: `Gasto agregado: ${newExp.concept} por ${newExp.currency} ${newExp.amount}${newExp.note ? ` (${newExp.note})` : ''}`,
                    user,
                    source: 'CRM_V2'
                });
            }
            car.expenses = expenses;
        }

        if (newAuditLogs.length > 0) {
            if (!car.auditLog) car.auditLog = [];
            car.auditLog.push(...newAuditLogs);
        }

        preserveRecordedCarFields(car, rawCar, updates);
        const updatedCar = await car.save();

        if (newAuditLogs.length > 0) {
            await logAudit({
                req,
                action: 'VEHICULO_EDITADO',
                module: 'stock',
                entityType: 'Car',
                entityId: updatedCar._id,
                entityLabel: `${updatedCar.brand} ${updatedCar.name}`,
                description: `Se editaron ${newAuditLogs.length} campos del veh├¡culo.`,
                metadata: { changes: newAuditLogs.map(l => ({ field: l.field, oldValue: l.oldValue, newValue: l.newValue })) }
            });
        }

        res.json(await Car.findById(updatedCar._id).lean());
    } catch (error) {
        console.error("PATCH error:", error);
        res.status(400).json({ message: error.message });
    }
});

// PUT reorder cars (Protected)
app.put('/api/cars/reorder/batch', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        const { orderedIds } = req.body; // Array of IDs in desired order
        if (!orderedIds || !Array.isArray(orderedIds)) {
            return res.status(400).json({ message: 'Invalid data format' });
        }

        const operations = orderedIds.map((id, index) => ({
            updateOne: {
                filter: { _id: id },
                update: { order: index }
            }
        }));

        await Car.bulkWrite(operations);
        res.json({ message: 'Order updated successfully' });
    } catch (error) {
        console.error('Reorder Error:', error);
        res.status(500).json({ message: error.message });
    }
});

// PUT swap order of two cars (Protected)
app.put('/api/cars/reorder/swap', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        const { id1, id2, direction } = req.body;

        if (!id1) {
            return res.status(400).json({ message: 'El ID1 es obligatorio.' });
        }
        if (!mongoose.Types.ObjectId.isValid(id1)) {
            return res.status(400).json({ message: 'Formato de ID1 no válido.' });
        }

        await connectDB();

        const cars = await Car.find({}).sort({ order: 1, createdAt: -1 });
        const index1 = cars.findIndex(c => c._id.toString() === id1);
        if (index1 === -1) {
            return res.status(404).json({ message: 'Vehículo 1 no encontrado.' });
        }

        let resolvedId2 = id2;
        if (!resolvedId2) {
            if (!direction) {
                return res.status(400).json({ message: 'Debe proporcionar ID2 o una dirección (direction).' });
            }
            let index2;
            if (direction === 'up') {
                index2 = index1 - 1;
            } else if (direction === 'down') {
                index2 = index1 + 1;
            } else {
                return res.status(400).json({ message: 'Dirección no válida (debe ser up o down).' });
            }

            if (index2 < 0 || index2 >= cars.length) {
                return res.status(400).json({ message: 'Movimiento fuera de límites.' });
            }
            resolvedId2 = cars[index2]._id.toString();
        }

        if (id1 === resolvedId2) {
            return res.status(400).json({ message: 'Los IDs a intercambiar no pueden ser idénticos.' });
        }
        if (!mongoose.Types.ObjectId.isValid(resolvedId2)) {
            return res.status(400).json({ message: 'Formato de ID2 no válido.' });
        }

        const car1 = await Car.findById(id1);
        const car2 = await Car.findById(resolvedId2);

        if (!car1 || !car2) {
            return res.status(404).json({ message: 'Uno o ambos vehículos no fueron encontrados.' });
        }

        const needsNormalization = cars.some((c, i) => c.order === undefined || (i > 0 && c.order === cars[i - 1].order));

        if (needsNormalization) {
            const ops = cars.map((c, i) => ({
                updateOne: {
                    filter: { _id: c._id },
                    update: { order: i }
                }
            }));
            await Car.bulkWrite(ops);
            cars.forEach((c, i) => c.order = i);

            const updatedCar1 = cars.find(c => c._id.toString() === id1);
            const updatedCar2 = cars.find(c => c._id.toString() === resolvedId2);
            if (updatedCar1) car1.order = updatedCar1.order;
            if (updatedCar2) car2.order = updatedCar2.order;
        }

        const tempOrder = car1.order;
        car1.order = car2.order;
        car2.order = tempOrder;

        await Promise.all([
            Car.updateOne({ _id: id1 }, { order: car1.order }),
            Car.updateOne({ _id: resolvedId2 }, { order: car2.order })
        ]);

        res.json({ message: 'Orden intercambiado correctamente.' });
    } catch (error) {
        console.error('Swap Error:', error);
        res.status(500).json({ message: error.message });
    }
});

// DELETE car (Protected, Safe Delete)
app.delete('/api/cars/:id', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { reason } = req.body;

        if (!reason) {
            return res.status(400).json({ message: 'Se requiere un motivo para eliminar el veh├¡culo.' });
        }

        const car = await Car.findById(req.params.id);
        if (!car) return res.status(404).json({ message: 'Veh├¡culo no encontrado.' });

        // Reglas de negocio para borrado seguro:
        if (car.visibleEnWeb !== false) {
            return res.status(400).json({ message: 'No se puede eliminar un veh├¡culo visible en web. Ocultalo primero.' });
        }

        // Check active reservations
        const activeReservations = await Reservation.find({ vehicleId: car._id, status: 'activa' });
        if (activeReservations.length > 0) {
            return res.status(400).json({ message: 'El veh├¡culo tiene una reserva activa asociada. Cancelala primero.' });
        }

        // Check active sales
        const activeSales = await Sale.find({ vehicleId: car._id });
        if (activeSales.length > 0) {
            return res.status(400).json({ message: 'El veh├¡culo est├í asociado como unidad principal en una venta. Cancel├í la venta primero.' });
        }

        // Limpiar linkedStockCarId en permutas donde se ingres├│ este veh├¡culo de prueba
        const salesWithTradeIn = await Sale.find({ "tradeIns.linkedStockCarId": car._id });
        for (let sale of salesWithTradeIn) {
            let updated = false;
            for (let tradeIn of sale.tradeIns) {
                if (tradeIn.linkedStockCarId && tradeIn.linkedStockCarId.toString() === car._id.toString()) {
                    tradeIn.linkedStockCarId = null;
                    updated = true;
                }
            }
            if (updated) await sale.save();
        }

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 60);
        await TrashRecord.create({
            entityType: 'Car',
            entityId: car._id,
            snapshot: car.toObject(),
            deletedBy: req.user?.userId || req.user?.id || req.user?.username || 'System',
            expiresAt
        });

        await Car.findByIdAndDelete(req.params.id);

        await logAudit({
            req,
            action: 'VEHICULO_STOCK_ELIMINADO',
            module: 'stock',
            entityType: 'Car',
            entityId: car._id,
            entityLabel: `${car.brand} ${car.name} (${car.plateOrVin || 'S/D'})`,
            description: `Motivo: ${reason}`,
            metadata: {
                reason,
                status: car.status,
                salesCleaned: salesWithTradeIn.length
            }
        });

        res.json({ message: 'Veh├¡culo eliminado con ├®xito.' });
    } catch (error) {
        console.error("Delete Error:", error);
        res.status(500).json({ message: error.message });
    }
});

// --- CLIENTS ROUTES ---

// GET all clients
app.get('/api/admin/clients', authenticateToken, requirePermission(PERMISSIONS.CLIENTES_READ), async (req, res) => {
    try {
        await connectDB();
        const { search, type, source, status, segment, limit = 50, page = 1 } = req.query;
        let query = {};

        if (search) {
            const regex = new RegExp(search, 'i');
            query.$or = [
                { fullName: regex },
                { phoneNormalized: regex },
                { emailNormalized: regex },
                { locality: regex }
            ];
        }
        if (type) query.type = type;
        if (source) query.source = source;
        if (status) query.status = status;

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const parsedLimit = parseInt(limit);

        const reqUserId = req.user?.id ? new mongoose.Types.ObjectId(req.user.id) : null;
        if (segment === 'mis-clientes' && reqUserId) {
            query.assignedTo = reqUserId;
        } else if (segment === 'vendieron') {
            query.type = { $in: ['vendedor', 'ambos'] };
        }

        if (segment === 'contactados' || segment === 'sin-contactar' || segment === 'compraron') {
            const pipeline = [];
            if (Object.keys(query).length > 0) pipeline.push({ $match: query });

            if (segment === 'contactados' || segment === 'sin-contactar') {
                pipeline.push({ $lookup: { from: 'leads', localField: '_id', foreignField: 'clientId', as: 'relatedLeads' } });
                if (segment === 'sin-contactar') {
                    pipeline.push({
                        $match: {
                            $and: [
                                { $or: [{ interactions: { $exists: false } }, { interactions: { $size: 0 } }] },
                                { $or: [{ relatedLeads: { $size: 0 } }, { "relatedLeads": { $not: { $elemMatch: { crmStatus: { $ne: 'nuevo' } } } } }] }
                            ]
                        }
                    });
                } else if (segment === 'contactados') {
                    pipeline.push({
                        $match: {
                            $or: [
                                { "interactions.0": { $exists: true } },
                                { "relatedLeads": { $elemMatch: { crmStatus: { $ne: 'nuevo' } } } }
                            ]
                        }
                    });
                }
            } else if (segment === 'compraron') {
                pipeline.push({ $lookup: { from: 'sales', localField: '_id', foreignField: 'clientId', as: 'relatedSales' } });
                pipeline.push({
                    $match: { "relatedSales": { $elemMatch: { status: { $nin: ['cancelada', 'borrador'] } } } }
                });
            }

            const countPipeline = [...pipeline, { $count: 'total' }];
            const countResult = await Client.aggregate(countPipeline);
            const total = countResult.length > 0 ? countResult[0].total : 0;

            pipeline.push({ $sort: { createdAt: -1 } }, { $skip: skip }, { $limit: parsedLimit }, { $project: { relatedLeads: 0, relatedSales: 0 } });
            const clients = await Client.aggregate(pipeline);
            return res.json({ clients, total, pages: Math.ceil(total / parsedLimit) });
        }

        const clients = await Client.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .lean();

        const total = await Client.countDocuments(query);

        res.json({ clients, total, pages: Math.ceil(total / limit) });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// GET single client
app.get('/api/admin/clients/:id', authenticateToken, requirePermission(PERMISSIONS.CLIENTES_READ), async (req, res) => {
    try {
        const client = await Client.findById(req.params.id);
        if (!client) return res.status(404).json({ message: 'Client not found' });
        res.json(client);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST validate import
app.post('/api/admin/clients/validate-import', authenticateToken, requirePermission(PERMISSIONS.CLIENTES_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { rows } = req.body;
        if (!Array.isArray(rows)) return res.status(400).json({ message: 'Rows must be an array' });

        const results = [];
        for (const row of rows) {
            let status = 'valid';
            let message = 'Listo para importar';
            let existingClient = null;

            // Normalize fields for check
            const phoneNormalized = row.phone ? String(row.phone).replace(/\D/g, '') : '';
            const emailNormalized = row.email ? String(row.email).toLowerCase().trim() : '';
            const dniCuit = row.dni ? String(row.dni).trim() : '';

            // Check duplicates
            const orConditions = [];
            if (phoneNormalized) orConditions.push({ phoneNormalized });
            if (emailNormalized) orConditions.push({ emailNormalized });
            if (dniCuit) orConditions.push({ dniCuit });

            if (orConditions.length > 0) {
                existingClient = await Client.findOne({ $or: orConditions }).lean();
            }

            if (existingClient) {
                status = 'duplicate';
                message = 'Cliente duplicado (coincide teléfono, email o DNI)';
            } else if (!row.firstName && !row.fullName) {
                status = 'error';
                message = 'Falta el nombre/apellido';
            } else if (!phoneNormalized && !emailNormalized) {
                status = 'error';
                message = 'Debe tener teléfono o email';
            }

            results.push({ ...row, _importStatus: status, _importMessage: message, _duplicateId: existingClient?._id });
        }

        res.json({ results });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST bulk insert clients
app.post('/api/admin/clients/bulk', authenticateToken, requirePermission(PERMISSIONS.CLIENTES_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { clients } = req.body;
        if (!Array.isArray(clients)) return res.status(400).json({ message: 'Clients must be an array' });

        const toInsert = clients.map(clientData => {
            const client = new Client({
                firstName: clientData.firstName || '',
                lastName: clientData.lastName || '',
                fullName: clientData.fullName || `${clientData.firstName || ''} ${clientData.lastName || ''}`.trim(),
                phone: clientData.phone || '',
                email: clientData.email || '',
                dniCuit: clientData.dni || '',
                locality: clientData.locality || '',
                type: clientData.type || 'potencial',
                source: clientData.source || 'otro',
                notes: clientData.notes || 'Importado via Excel',
                createdBy: req.user?.id || 'CRM_V2'
            });

            client.clientAuditLog.push({
                action: 'CREACION',
                details: 'Cliente importado masivamente',
                user: req.user?.id || 'CRM_V2'
            });

            return client;
        });

        const inserted = await Client.insertMany(toInsert);

        await logAudit({
            req,
            action: 'IMPORTACION_MASIVA',
            module: 'clientes',
            entityType: 'Client',
            description: `Se importaron ${inserted.length} clientes masivamente.`
        });

        res.json({ ok: true, count: inserted.length });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST new client
app.post('/api/admin/clients', authenticateToken, requireAnyPermission([PERMISSIONS.CLIENTES_WRITE, PERMISSIONS.CLIENTES_SUBMIT]), async (req, res) => {
    try {
        if (req.user.role === ROLES.VENTAS || !hasPermission(req.user, PERMISSIONS.CLIENTES_WRITE)) {
            if (!hasPermission(req.user, PERMISSIONS.CLIENTES_SUBMIT)) return res.status(403).json({ message: 'No tenés permiso para solicitar altas de clientes.' });
            const approval = await submitIntake({ kind: 'client', input: req.body, user: req.user, req, key: req.get('Idempotency-Key') });
            return pendingIntakeResponse(res, approval);
        }
        const payload = req.body;

        // Basic Validation
        if (!payload.firstName && !payload.fullName) {
            return res.status(400).json({ message: 'El nombre es obligatorio.' });
        }
        if (!payload.phone && !payload.email) {
            return res.status(400).json({ message: 'Debe proveer un tel├®fono o un email.' });
        }

        // Sanitization using explicitly allowed fields
        const allowedFields = [
            'firstName', 'lastName', 'fullName', 'phone', 'email', 'dniCuit',
            'locality', 'province', 'address', 'type', 'source', 'status', 'tags', 'notes', 'assignedTo'
        ];

        let sanitizedData = {};
        allowedFields.forEach(field => {
            if (payload[field] !== undefined) {
                sanitizedData[field] = payload[field];
            }
        });

        if (sanitizedData.assignedTo === "") {
            sanitizedData.assignedTo = null;
        }

        sanitizedData.createdBy = req.user?.username || 'Admin';
        sanitizedData.clientAuditLog = [{
            action: 'CREACION',
            date: new Date(),
            user: sanitizedData.createdBy,
            source: 'CRM_V2',
            details: 'Cliente creado desde CRM'
        }];

        const newClient = new Client(sanitizedData);
        const savedClient = await newClient.save();

        await logAudit({
            req,
            action: 'CLIENTE_CREADO',
            module: 'clientes',
            entityType: 'Client',
            entityId: savedClient._id,
            entityLabel: savedClient.fullName || savedClient.firstName,
            description: `Se cre├│ el cliente ${savedClient.fullName || savedClient.firstName}.`,
            metadata: { type: savedClient.type, source: savedClient.source }
        });

        res.status(201).json(savedClient);
    } catch (error) {
        const status = error.status || 400;
        if (status >= 500) console.error('Error creating client:', error);
        res.status(status).json({ message: error.message });
    }
});

// PATCH update client
app.patch('/api/admin/clients/:id', authenticateToken, requirePermission(PERMISSIONS.CLIENTES_WRITE), async (req, res) => {
    try {
        const client = await Client.findById(req.params.id);
        if (!client) return res.status(404).json({ message: 'Client not found' });

        const payload = req.body;
        const allowedFields = [
            'firstName', 'lastName', 'fullName', 'phone', 'email', 'dniCuit',
            'locality', 'province', 'address', 'type', 'source', 'status', 'tags', 'notes', 'lastContactDate'
        ];

        const user = req.user?.username || 'Admin';
        const newAuditLogs = [];

        if (payload.assignedTo !== undefined) {
            let oldAssigned = client.assignedTo ? client.assignedTo.toString() : null;
            let newAssigned = payload.assignedTo === "" ? null : payload.assignedTo;
            if (oldAssigned !== newAssigned) {
                client.assignedTo = newAssigned;
                client.assignedAt = new Date();

                await logAudit({
                    req,
                    action: newAssigned ? 'RESPONSABLE_ASIGNADO' : 'RESPONSABLE_REMOVIDO',
                    module: 'clientes',
                    entityType: 'Client',
                    entityId: client._id,
                    entityLabel: client.fullName,
                    description: `Se reasign├│ el cliente.`,
                    metadata: { oldAssigned, newAssigned }
                });
            }
        }


        allowedFields.forEach(field => {
            if (payload[field] !== undefined && payload[field] !== client[field] && JSON.stringify(payload[field]) !== JSON.stringify(client[field])) {
                newAuditLogs.push({
                    action: 'ACTUALIZACION',
                    field: field,
                    oldValue: client[field],
                    newValue: payload[field],
                    user: user,
                    source: 'CRM_V2',
                    details: `Campo ${field} actualizado`
                });
                client[field] = payload[field];
            }
        });

        // Interactions are added separately if sent
        if (payload.newInteraction) {
            client.interactions.push({
                ...payload.newInteraction,
                user: user,
                date: new Date()
            });
            client.lastContactDate = new Date();
        }

        if (newAuditLogs.length > 0) {
            client.clientAuditLog.push(...newAuditLogs);
        }

        const updatedClient = await client.save();

        if (newAuditLogs.length > 0) {
            await logAudit({
                req,
                action: 'CLIENTE_EDITADO',
                module: 'clientes',
                entityType: 'Client',
                entityId: updatedClient._id,
                entityLabel: updatedClient.fullName || updatedClient.firstName,
                description: `Se editaron campos del cliente.`,
                metadata: { changes: newAuditLogs.map(l => ({ field: l.field, oldValue: l.oldValue, newValue: l.newValue })) }
            });
        }

        res.json(updatedClient);
    } catch (error) {
        console.error('Error updating client:', error);
        res.status(400).json({ message: error.message });
    }
});

// --- ADMIN LEADS ROUTES (CRM V2) ---

// GET admin leads
app.get('/api/admin/leads', authenticateToken, requirePermission(PERMISSIONS.LEADS_READ), async (req, res) => {
    try {
        const { search, crmStatus, priority, source, sourceDetail, clientId, unlinked, vehicleId, limit = 50, skip = 0 } = req.query;
        let query = {};

        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { phone: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } }
            ];
        }

        if (crmStatus) query.crmStatus = crmStatus;
        if (priority) query.priority = priority;
        if (source) query.source = source;
        if (sourceDetail) query.sourceDetail = sourceDetail;
        if (vehicleId) query.vehicleId = vehicleId;

        if (unlinked === 'true') {
            query.clientId = null;
        } else if (clientId) {
            query.clientId = clientId;
        }

        const leads = await Lead.find(query)
            .populate('vehicleId', 'brand name year plateOrVin price currency')
            .populate('clientId', 'fullName phone email')
            .populate('assignedTo', 'name email role')
            .sort({ createdAt: -1 })
            .skip(parseInt(skip))
            .limit(parseInt(limit))
            .lean();

        const total = await Lead.countDocuments(query);

        res.json({ leads, total, skip: parseInt(skip), limit: parseInt(limit) });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// GET single admin lead
app.get('/api/admin/leads/:id', authenticateToken, requirePermission(PERMISSIONS.LEADS_READ), async (req, res) => {
    try {
        const lead = await Lead.findById(req.params.id)
            .populate('vehicleId', 'brand name year plateOrVin price currency status')
            .populate('clientId', 'fullName firstName lastName phone email')
            .populate('assignedTo', 'name email role');
        if (!lead) return res.status(404).json({ message: 'Lead not found' });
        res.json(lead);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST new admin lead
app.post('/api/admin/leads', authenticateToken, requirePermission(PERMISSIONS.LEADS_WRITE), async (req, res) => {
    try {
        const payload = req.body;

        if (!payload.name) return res.status(400).json({ message: 'Name is required' });
        if (!payload.phone && !payload.email) return res.status(400).json({ message: 'Contact info is required' });

        const allowedFields = [
            'name', 'phone', 'email', 'clientId', 'vehicleId', 'source',
            'crmStatus', 'priority', 'assignedTo', 'nextActionDate', 'pipelineStage'
        ];

        let sanitizedData = {};
        allowedFields.forEach(field => {
            if (payload[field] !== undefined) {
                sanitizedData[field] = payload[field];
            }
        });

        if (sanitizedData.assignedTo === "") sanitizedData.assignedTo = null;
        if (!sanitizedData.assignedTo && req.user?.userId) {
            sanitizedData.assignedTo = req.user.userId;
            sanitizedData.assignedAt = new Date();
        }
        if (sanitizedData.vehicleId === "") sanitizedData.vehicleId = null;
        if (sanitizedData.clientId === "") sanitizedData.clientId = null;

        const user = req.user?.username || 'Admin';

        if (payload.notes) {
            sanitizedData.notes = [{ text: payload.notes, date: new Date() }];
        }

        sanitizedData.leadAuditLog = [{
            action: 'CREACION',
            date: new Date(),
            user: user,
            source: 'CRM_V2',
            details: 'Lead creado desde CRM V2'
        }];

        sanitizedData.sourceDetail = 'manual_crm';

        const newLead = new Lead(sanitizedData);
        const savedLead = await newLead.save();

        await logAudit({
            req,
            action: 'LEAD_CREADO',
            module: 'leads',
            entityType: 'Lead',
            entityId: savedLead._id,
            entityLabel: savedLead.name,
            description: `Se cre├│ el lead ${savedLead.name}.`,
            metadata: { source: savedLead.source, status: savedLead.crmStatus }
        });

        res.status(201).json(savedLead);
    } catch (error) {
        console.error('Error creating admin lead:', error);
        res.status(400).json({ message: error.message });
    }
});

// PATCH update admin lead
app.patch('/api/admin/leads/:id', authenticateToken, requirePermission(PERMISSIONS.LEADS_WRITE), async (req, res) => {
    try {
        const lead = await Lead.findById(req.params.id);
        if (!lead) return res.status(404).json({ message: 'Lead not found' });

        const payload = req.body;
        const allowedFields = [
            'name', 'phone', 'email', 'vehicleId', 'source',
            'crmStatus', 'priority', 'assignedTo', 'nextActionDate', 'pipelineStage', 'lastContactDate'
        ];

        const user = req.user?.username || 'Admin';
        const newAuditLogs = [];

        if (payload.assignedTo === "") payload.assignedTo = null;
        if (payload.vehicleId === "") payload.vehicleId = null;
        if (payload.clientId === "") payload.clientId = null;

        allowedFields.forEach(field => {
            if (payload[field] !== undefined && payload[field] !== lead[field] && JSON.stringify(payload[field]) !== JSON.stringify(lead[field])) {
                let action = 'ACTUALIZACION';
                if (field === 'crmStatus') action = 'CAMBIO_ESTADO';
                if (field === 'priority') action = 'CAMBIO_PRIORIDAD';
                if (field === 'vehicleId') action = 'CAMBIO_VEHICULO';
                if (field === 'assignedTo') {
                    action = 'CAMBIO_ASIGNACION';
                    lead.assignedAt = new Date();
                    lead.slaAlertGenerated = false;
                }

                newAuditLogs.push({
                    action: action,
                    field: field,
                    oldValue: lead[field],
                    newValue: payload[field],
                    user: user,
                    source: 'CRM_V2',
                    details: `Campo ${field} actualizado`
                });
                lead[field] = payload[field];
            }
        });

        if (payload.newTask) {
            const newTaskObj = {
                ...payload.newTask,
                user: user,
                createdAt: new Date()
            };
            lead.tasks.push(newTaskObj);
            newAuditLogs.push({
                action: 'TAREA',
                field: 'tasks',
                user: user,
                source: 'CRM_V2',
                details: `Nueva tarea: ${payload.newTask.title}`
            });

            // Native backend logic to auto-update nextActionDate based on new task dueDate
            if (payload.newTask.dueDate) {
                const newTaskDate = new Date(payload.newTask.dueDate);
                if (!lead.nextActionDate || newTaskDate < new Date(lead.nextActionDate)) {
                    lead.nextActionDate = newTaskDate;
                }
            }
        }

        if (payload.newNote) {
            lead.notes.push({
                text: payload.newNote,
                date: new Date()
            });
            lead.lastContactDate = new Date();
        }

        if (newAuditLogs.length > 0) {
            lead.leadAuditLog.push(...newAuditLogs);
        }

        const updatedLead = await lead.save();

        if (newAuditLogs.length > 0) {
            await logAudit({
                req,
                action: 'LEAD_EDITADO',
                module: 'leads',
                entityType: 'Lead',
                entityId: updatedLead._id,
                entityLabel: updatedLead.name,
                description: `Se actualiz├│ el lead (tareas/notas o campos).`,
                metadata: { changes: newAuditLogs.length }
            });
        }

        res.json(updatedLead);
    } catch (error) {
        console.error('Error updating admin lead:', error);
        res.status(400).json({ message: error.message });
    }
});

// PATCH link client to lead
app.patch('/api/admin/leads/:id/link-client', authenticateToken, requirePermission(PERMISSIONS.LEADS_WRITE), async (req, res) => {
    try {
        const { clientId } = req.body;
        if (!clientId) return res.status(400).json({ message: 'Client ID is required' });

        const lead = await Lead.findById(req.params.id);
        if (!lead) return res.status(404).json({ message: 'Lead not found' });

        const client = await Client.findById(clientId);
        if (!client) return res.status(404).json({ message: 'Client not found in DB' });

        const user = req.user?.username || 'Admin';

        lead.clientId = clientId;
        lead.lastActivityAt = new Date();

        lead.leadAuditLog.push({
            action: 'VINCULACION_CLIENTE',
            field: 'clientId',
            newValue: clientId,
            user: user,
            source: 'CRM_V2',
            details: `Vinculado al cliente: ${client.fullName || client.firstName}`
        });

        const updatedLead = await lead.save();
        res.json(updatedLead);
    } catch (error) {
        console.error('Error linking client to lead:', error);
        res.status(400).json({ message: error.message });
    }
});

// PATCH update task status
app.patch('/api/admin/leads/:id/tasks/:taskId', authenticateToken, requireAnyPermission([PERMISSIONS.LEADS_WRITE, PERMISSIONS.AGENDA_WRITE]), async (req, res) => {
    try {
        const { status } = req.body;
        if (!status || !['pendiente', 'completada', 'cancelada'].includes(status)) {
            return res.status(400).json({ message: 'Invalid status' });
        }

        const lead = await Lead.findById(req.params.id);
        if (!lead) return res.status(404).json({ message: 'Lead not found' });

        const task = lead.tasks.id(req.params.taskId);
        if (!task) return res.status(404).json({ message: 'Task not found' });

        if (task.status === status) {
            return res.json(lead);
        }

        const user = req.user?.username || 'Admin';
        task.status = status;

        let action = 'ACTUALIZACION';
        let detailMsg = `Tarea actualizada: ${task.title}`;

        if (status === 'completada') {
            task.completedAt = new Date();
            action = 'TAREA_COMPLETADA';
            detailMsg = `Tarea completada: ${task.title}`;
        } else if (status === 'cancelada') {
            action = 'TAREA_CANCELADA';
            detailMsg = `Tarea cancelada: ${task.title}`;
        }

        lead.leadAuditLog.push({
            action: action,
            field: 'tasks',
            user: user,
            source: 'CRM_V2',
            details: detailMsg
        });

        const updatedLead = await lead.save();
        res.json(updatedLead);
    } catch (error) {
        console.error('Error updating lead task:', error);
        res.status(400).json({ message: error.message });
    }
});

// --- ANALYTICS ROUTES (PUBLIC) ---
app.post('/api/public/analytics/events', async (req, res) => {
    try {
        const { sessionId, event, path, metadata, utmSource, utmMedium, utmCampaign, vehicleId } = req.body;
        if (!sessionId || !event) return res.status(400).json({ error: 'Missing required fields' });
        
        const parsedVehicleId = vehicleId && /^[0-9a-fA-F]{24}$/.test(String(vehicleId)) ? vehicleId : null;

        const newEvent = new AnalyticsEvent({
            sessionId,
            event,
            path,
            vehicleId: parsedVehicleId,
            metadata: metadata || {},
            utmSource,
            utmMedium,
            utmCampaign,
            timestamp: new Date()
        });
        await newEvent.save();
        res.status(201).json({ success: true });
    } catch (error) {
        console.error('Analytics Error:', error.message);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// --- LEADS ROUTES (LEGACY) ---

// POST new lead from public website (No Authentication Required)
app.post('/api/leads/public', async (req, res) => {
    try {
        await connectDB();
        const { name, phone, message, vehicleId, email, sourceDetail, utmSource, utmMedium, utmCampaign, pageUrl } = req.body;

        // Basic validations
        if (!name || !phone) return res.status(400).json({ message: 'Name and phone are required' });

        // Sanitize and limit lengths (basic protection)
        const sanitizedName = String(name).substring(0, 100).trim();
        const sanitizedPhone = String(phone).substring(0, 50).trim();
        const phoneNormalized = sanitizedPhone.replace(/[\s\-\(\)\+]/g, '');
        const sanitizedEmail = email ? String(email).substring(0, 100).trim() : undefined;
        const sanitizedMessage = message ? String(message).substring(0, 1000).trim() : undefined;

        // Vehicle Validation
        let parsedVehicleId = undefined;
        if (vehicleId) {
            // Check if vehicleId is a valid ObjectId (24 hex characters)
            if (/^[0-9a-fA-F]{24}$/.test(String(vehicleId))) {
                parsedVehicleId = vehicleId;
            } else {
                console.warn('Invalid vehicleId received on public lead endpoint:', vehicleId);
            }
        }

        const allowedSourceDetails = ["contact_form", "vehicle_detail_whatsapp", "financing_whatsapp", "manual_crm", "unknown"];
        const finalSourceDetail = allowedSourceDetails.includes(sourceDetail) ? sourceDetail : "unknown";

        // Idempotency / Deduplication Logic
        // Check if a lead with the same phone was created in the last 48 hours
        const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
        const existingLead = await Lead.findOne({
            phoneNormalized: phoneNormalized,
            createdAt: { $gte: fortyEightHoursAgo }
        }).sort({ createdAt: -1 });

        if (existingLead) {
            // Merge logic: append note, update utms if they were empty, update lastActivityAt
            const appendText = `[NUEVA CONSULTA - IDEMPOTENCIA]\nOrigen: ${finalSourceDetail}\nVehículo ID: ${parsedVehicleId || 'N/A'}\nMensaje: ${sanitizedMessage || 'Sin mensaje'}\nUTM Source: ${utmSource || 'N/A'}\nURL: ${pageUrl || 'N/A'}`;
            existingLead.notes.push({ text: appendText, date: new Date() });
            existingLead.lastActivityAt = new Date();
            
            if (!existingLead.utmSource && utmSource) existingLead.utmSource = utmSource;
            if (!existingLead.utmMedium && utmMedium) existingLead.utmMedium = utmMedium;
            if (!existingLead.utmCampaign && utmCampaign) existingLead.utmCampaign = utmCampaign;
            if (!existingLead.pageUrl && pageUrl) existingLead.pageUrl = pageUrl;

            existingLead.leadAuditLog.push({
                action: 'CONSULTA_DUPLICADA_MERGE',
                field: 'notes',
                details: 'Se fusionó una nueva consulta del mismo cliente dentro de las 48hs.',
                user: 'Web Pública',
                source: 'CRM_V2'
            });

            await existingLead.save();

            return res.status(200).json({
                success: true,
                message: 'Consulta recibida y agrupada'
            });
        }

        // Proceed with creating new Lead
        const notes = sanitizedMessage ? [{ text: `Mensaje web: ${sanitizedMessage}`, date: new Date() }] : [];
        const crmStatus = 'nuevo';
        const priority = 'media';
        const source = 'web'; // Must match Enum

        // Audit log
        const leadAuditLog = [{
            action: 'CREACION_WEB',
            field: 'lead',
            details: 'Lead creado desde formulario web público',
            date: new Date(),
            user: 'Web Pública',
            source: 'CRM_V2'
        }];

        let automaticAssignment = null;
        try {
            automaticAssignment = await getNextLeadAssignee({
                source,
                sourceDetail: finalSourceDetail
            });
            if (automaticAssignment?.user) {
                leadAuditLog.push({
                    action: 'ASIGNACION_AUTOMATICA',
                    field: 'assignedTo',
                    newValue: automaticAssignment.user._id,
                    details: `Round-robin ${automaticAssignment.channelKey}: ${automaticAssignment.user.name || automaticAssignment.user.email}`,
                    user: 'Sistema'
                });
            }
        } catch (routingError) {
            console.error('Lead routing failed; lead will remain unassigned:', routingError.message);
        }

        const newLead = new Lead({
            name: sanitizedName,
            phone: sanitizedPhone,
            phoneNormalized: phoneNormalized,
            email: sanitizedEmail,
            emailNormalized: sanitizedEmail ? sanitizedEmail.toLowerCase() : undefined,
            pipelineStage: 'Nuevo Contacto',
            vehicleId: parsedVehicleId,
            notes: notes,
            crmStatus: crmStatus,
            priority: priority,
            source: source,
            sourceDetail: finalSourceDetail,
            pageUrl: pageUrl,
            utmSource: utmSource,
            utmMedium: utmMedium,
            utmCampaign: utmCampaign,
            leadAuditLog: leadAuditLog,
            assignedTo: automaticAssignment?.user?._id || null,
            assignedAt: automaticAssignment?.assignedAt || null,
            lastActivityAt: new Date()
        });

        const savedLead = await newLead.save();

        // Safe response without exposing internals
        res.status(201).json({
            success: true,
            message: 'Consulta recibida'
        });
    } catch (error) {
        console.error('Error on /api/leads/public:', error.message);
        res.status(400).json({ success: false, message: 'Error procesando la solicitud' });
    }
});

// GET all leads
app.get('/api/leads', authenticateToken, async (req, res) => {
    try {
        const leads = await Lead.find().populate('vehicleId').sort({ createdAt: -1 });
        res.json(leads);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST new lead
app.post('/api/leads', authenticateToken, requirePermission(PERMISSIONS.LEADS_WRITE), async (req, res) => {
    try {
        const { name, phone, pipelineStage, vehicleId, notes } = req.body;
        // If vehicleId is an empty string, set it to undefined to avoid CastError
        const parsedVehicleId = vehicleId ? vehicleId : undefined;
        const newLead = new Lead({ name, phone, pipelineStage, vehicleId: parsedVehicleId, notes });
        const savedLead = await newLead.save();

        await ActivityLog.create({
            action: 'Nuevo Contacto',
            target: name,
            details: `Tom├ís cre├│ un nuevo prospecto en estado ${pipelineStage}`,
            user: 'Tom├ís'
        });

        res.status(201).json(savedLead);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// PUT update lead
app.put('/api/leads/:id', authenticateToken, requirePermission(PERMISSIONS.LEADS_WRITE), async (req, res) => {
    try {
        const { name, phone, pipelineStage, vehicleId, notes, assignedTo } = req.body;
        const lead = await Lead.findById(req.params.id);
        if (!lead) return res.status(404).json({ message: 'Lead not found' });

        let oldAssigned = lead.assignedTo ? lead.assignedTo.toString() : null;
        let newAssigned = assignedTo === "" ? null : assignedTo;

        if (assignedTo !== undefined && oldAssigned !== newAssigned) {
            lead.assignedTo = newAssigned;
            lead.assignedAt = new Date();
            await logAudit({
                req,
                action: newAssigned ? 'RESPONSABLE_ASIGNADO' : 'RESPONSABLE_REMOVIDO',
                module: 'leads',
                entityType: 'Lead',
                entityId: lead._id,
                entityLabel: lead.name,
                description: `Se reasign├│ el lead.`,
                metadata: { oldAssigned, newAssigned }
            });
        }


        lead.name = name || lead.name;
        lead.phone = phone || lead.phone;

        // Handle unsetting vehicleId
        if (vehicleId === null || vehicleId === '') {
            lead.vehicleId = undefined;
        } else if (vehicleId !== undefined) {
            lead.vehicleId = vehicleId;
        }

        if (notes) lead.notes = notes;

        // Pipeline stage change logic and Car sync
        if (pipelineStage && pipelineStage !== lead.pipelineStage) {
            lead.pipelineStage = pipelineStage;

            await ActivityLog.create({
                action: 'Actualizaci├│n CRM',
                target: lead.name,
                details: `Tom├ís movi├│ el contacto a la etapa: ${pipelineStage}`,
                user: 'Tom├ís'
            });

            // Sync with Car status if needed
            if (lead.vehicleId) {
                let newCarStatus = null;
                if (pipelineStage === 'Se├▒ado') {
                    newCarStatus = 'Reservado';
                    await Car.findByIdAndUpdate(lead.vehicleId, { status: 'Reservado' });
                } else if (pipelineStage === 'Entregado / Vendido') {
                    newCarStatus = 'Vendido';
                    await Car.findByIdAndUpdate(lead.vehicleId, { status: 'Vendido', sold: true });
                }

                if (newCarStatus) {
                    const linkedCar = await Car.findById(lead.vehicleId);
                    if (linkedCar) {
                         await ActivityLog.create({
                             action: 'Auto ' + newCarStatus,
                             target: `${linkedCar.brand} ${linkedCar.name}`,
                             details: `El veh├¡culo pas├│ a estado ${newCarStatus} por un cierre en CRM.`,
                             user: 'Sistema'
                         });
                    }
                }
            }
        } else if (notes && notes.length > lead.notes.length) {
            await ActivityLog.create({
                action: 'Nueva Nota',
                target: lead.name,
                details: `Tom├ís a├▒adi├│ una nota al historial.`,
                user: 'Tom├ís'
            });
        }

        const updatedLead = await lead.save();
        const populatedLead = await Lead.findById(updatedLead._id).populate('vehicleId');
        res.json(populatedLead);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// DELETE lead
app.delete('/api/leads/:id', authenticateToken, requirePermission(PERMISSIONS.LEADS_WRITE), async (req, res) => {
    try {
        const lead = await Lead.findById(req.params.id);
        if (!lead) return res.status(404).json({ message: 'Lead not found' });
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 60);
        await TrashRecord.create({
            entityType: 'Lead',
            entityId: lead._id,
            snapshot: lead.toObject(),
            deletedBy: req.user?.userId || req.user?.id || req.user?.username || 'System',
            expiresAt
        });

        await Lead.findByIdAndDelete(req.params.id);
        res.json({ message: 'Lead removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- TASKS ROUTES ---
app.get('/api/tasks', authenticateToken, async (req, res) => {
    try {
        const tasks = await Task.find().sort({ dueDate: 1 });
        res.json(tasks);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/tasks', authenticateToken, requirePermission(PERMISSIONS.AGENDA_WRITE), async (req, res) => {
    try {
        const { title, dueDate } = req.body;
        const newTask = new Task({ title, dueDate });
        const savedTask = await newTask.save();
        res.status(201).json(savedTask);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.put('/api/tasks/:id', authenticateToken, requirePermission(PERMISSIONS.AGENDA_WRITE), async (req, res) => {
    try {
        const task = await Task.findById(req.params.id);
        if (!task) return res.status(404).json({ message: 'Task not found' });

        task.status = req.body.status || task.status;
        const updatedTask = await task.save();
        res.json(updatedTask);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.delete('/api/tasks/:id', authenticateToken, requirePermission(PERMISSIONS.AGENDA_WRITE), async (req, res) => {
    try {
        const task = await Task.findById(req.params.id);
        if (!task) return res.status(404).json({ message: 'Task not found' });

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 60);
        await TrashRecord.create({
            entityType: 'Task',
            entityId: task._id,
            snapshot: task.toObject(),
            deletedBy: req.user?.userId || req.user?.id || req.user?.username || 'System',
            expiresAt
        });

        await Task.findByIdAndDelete(req.params.id);
        res.json({ message: 'Task removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- DASHBOARD STATS ROUTE ---
app.get('/api/stats/dashboard', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const stockCount = await Car.countDocuments({ status: 'Disponible' });
        const leadsCount = await Lead.countDocuments({ pipelineStage: { $ne: 'Entregado / Vendido' } });

        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);
        const startOfNextMonth = new Date(startOfMonth);
        startOfNextMonth.setMonth(startOfNextMonth.getMonth() + 1);

        // Unidades Vendidas este mes
        const soldCarsThisMonth = await Sale.countDocuments({
            status: { $nin: ['cancelada', 'borrador'] },
            saleDate: { $gte: startOfMonth, $lt: startOfNextMonth }
        });

        // Or we can count Leads sold this month, both work. Let's use cars to reflect actual stock sales.

        const recentActivity = await ActivityLog.find().sort({ createdAt: -1 }).limit(5);

        res.json({
            stockCount,
            leadsCount,
            soldCarsThisMonth,
            recentActivity
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- FINANCE ACCOUNTS ROUTES ---
// Admin Accounts Routes (Secure)
const ownerLedgerEndpoint = run => async (req, res) => {
    try {
        if (req.user.role !== ROLES.OWNER) return res.sendStatus(403);
        await connectDB();
        res.json(await run(req));
    } catch (err) {
        if (err.code === 11000 || err.name === 'VersionError') return res.status(409).json({ message: 'La cuenta cambió. Actualizá antes de continuar.' });
        res.status(err.status || 500).json({ message: err.status ? err.message : 'No se pudo consultar o guardar la deuda.' });
    }
};
app.get('/api/admin/finance/my-ledgers', authenticateToken, ownerLedgerEndpoint(req => readLedgers(req.user)));
app.get('/api/admin/finance/my-ledgers/:id/payments', authenticateToken, ownerLedgerEndpoint(req => availablePayments(req.user, req.params.id)));
app.post('/api/admin/finance/my-ledgers/:id/entries', authenticateToken, ownerLedgerEndpoint(async req => {
    await appendLedgerEntry(req.user, req.params.id, req.body || {});
    return { ok: true };
}));

app.get('/api/admin/accounts', authenticateToken, requirePermission(PERMISSIONS.CAJA_READ), async (req, res) => {
    try {
        await connectDB();
        let query = {};
        if (req.query.currency) query.currency = req.query.currency;
        if (req.query.isActive !== undefined) query.isActive = req.query.isActive === 'true';

        const accounts = await Account.find(query).sort({ name: 1 });
        res.json(accounts);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/accounts', authenticateToken, requirePermission(PERMISSIONS.CAJA_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { name, type, currency, openingBalance, isActive } = req.body;
        if (!name || !currency) {
            return res.status(400).json({ message: 'Nombre y moneda son requeridos' });
        }

        const balance = openingBalance ? Number(openingBalance) : 0;
        if (balance < 0) {
            return res.status(400).json({ message: 'El saldo inicial no puede ser negativo' });
        }

        const newAccount = new Account({
            name,
            type,
            currency,
            balance,
            isActive: isActive !== undefined ? isActive : true
        });

        const savedAccount = await newAccount.save();

        if (balance > 0) {
            const initTx = new Transaction({
                type: 'Ingreso',
                amount: balance,
                currency,
                description: `Saldo inicial de caja - ${name}`,
                concept: 'Saldo inicial',
                category: 'Saldo inicial',
                date: new Date(),
                accountId: savedAccount._id,
                module: 'crm_v2',
                source: 'manual',
                status: 'activo'
            });
            await initTx.save();
        }

        res.status(201).json(savedAccount);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.patch('/api/admin/accounts/:id', authenticateToken, requirePermission(PERMISSIONS.CAJA_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { name, type, currency, isActive } = req.body;
        const account = await Account.findById(req.params.id);
        if (!account) return res.status(404).json({ message: 'Cuenta no encontrada' });

        if (currency && currency !== account.currency) {
            const txCount = await Transaction.countDocuments({ accountId: account._id, status: 'activo' });
            if (txCount > 0) {
                return res.status(400).json({ message: 'No se puede cambiar la moneda de una cuenta con movimientos.' });
            }
            account.currency = currency;
        }

        if (name) account.name = name;
        if (type) account.type = type;
        if (isActive !== undefined) account.isActive = isActive;

        if (req.body.openingBalance !== undefined) {
            const newBalance = Number(req.body.openingBalance);
            if (newBalance !== account.balance) {
                const diff = newBalance - account.balance;
                const adjustmentTx = new Transaction({
                    accountId: account._id,
                    type: diff > 0 ? 'Ingreso' : 'Egreso',
                    amount: Math.abs(diff),
                    currency: account.currency,
                    description: 'Ajuste manual de saldo desde edición',
                    category: 'Ajuste',
                    concept: 'Ajuste manual',
                    source: 'manual',
                    status: 'activo',
                    createdBy: req.user ? (req.user.email || req.user.role) : 'System'
                });
                await adjustmentTx.save();
                account.balance = newBalance;
            }
        }

        const updatedAccount = await account.save();
        res.json(updatedAccount);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.delete('/api/admin/accounts/:id', authenticateToken, requirePermission(PERMISSIONS.CAJA_WRITE), async (req, res) => {
    try {
        await connectDB();
        const account = await Account.findById(req.params.id);
        if (!account) return res.status(404).json({ message: 'Cuenta no encontrada' });

        account.isActive = false;
        await account.save();
        res.json({ message: 'Cuenta desactivada correctamente.' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/accounts/recalculate', authenticateToken, requirePermission(PERMISSIONS.CAJA_WRITE), async (req, res) => {
    try {
        await connectDB();
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';
        const isPreview = req.query.preview === 'true' || req.body?.preview === true;
        const accounts = await Account.find();
        let recalculatedCount = 0;
        const differences = [];

        for (const account of accounts) {
            const transactions = await Transaction.find({ accountId: account._id, status: 'activo' });
            let realBalance = 0;
            transactions.forEach(tx => {
                const t = (tx.type || '').toLowerCase();
                if (t === 'ingreso') realBalance += Number(tx.amount) || 0;
                if (t === 'egreso') realBalance -= Number(tx.amount) || 0;
            });

            if (account.balance !== realBalance) {
                differences.push({
                    accountId: account._id,
                    name: account.name,
                    currency: account.currency,
                    currentBalance: account.balance,
                    calculatedBalance: realBalance,
                    diff: realBalance - account.balance
                });

                if (!isPreview) {
                    account.balance = realBalance;
                    await account.save();
                    recalculatedCount++;
                }
            }
        }

        if (isPreview) {
            return res.json({
                ok: true,
                preview: true,
                totalAccounts: accounts.length,
                differencesCount: differences.length,
                differences
            });
        }

        await logAudit({
            req,
            action: 'RECALCULO_SALDOS_CUENTAS',
            module: 'finanzas',
            entityType: 'Account',
            entityLabel: 'Todas las cuentas',
            description: `Se recalculó el saldo de todas las cuentas a partir de sus movimientos reales. Cuentas corregidas: ${recalculatedCount}.`,
            metadata: { recalculatedCount, user }
        });

        res.json({ ok: true, message: `Saldos recalculados exitosamente. Cuentas actualizadas: ${recalculatedCount}`, differences });
    } catch (error) {
        console.error('Error recalculating balances:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// GET historial y extracto de movimientos por cuenta
app.get('/api/admin/accounts/:id/movements', authenticateToken, requirePermission(PERMISSIONS.CAJA_READ), async (req, res) => {
    try {
        await connectDB();
        const account = await Account.findById(req.params.id);
        if (!account) return res.status(404).json({ ok: false, message: 'Cuenta no encontrada' });

        const { from, to, type } = req.query;
        let query = {
            accountId: account._id,
            status: { $ne: 'anulado' }
        };

        if (from || to) {
            query.date = {};
            if (from) query.date.$gte = financeDateBoundary(from);
            if (to) query.date.$lte = financeDateBoundary(to, { end: true });
        }

        if (type && type !== 'todos') {
            query.type = new RegExp(`^${type}$`, 'i');
        }

        const transactions = await Transaction.find(query)
            .sort({ date: -1, createdAt: -1 })
            .lean();

        let totalIngresos = 0;
        let totalEgresosOperativos = 0;
        let totalEgresosStock = 0;
        let totalTransferencias = 0;
        let totalAjustes = 0;

        transactions.forEach(tx => {
            const txType = (tx.type || '').toLowerCase();
            const txCat = (tx.category || '').toLowerCase();
            const amt = Number(tx.amount) || 0;

            if (txType === 'ingreso') {
                totalIngresos += amt;
            } else if (txType === 'egreso') {
                if (txCat.includes('compra_vehiculo') || txCat.includes('compra') || txCat.includes('stock')) {
                    totalEgresosStock += amt;
                } else {
                    totalEgresosOperativos += amt;
                }
            } else if (txType.includes('transferencia')) {
                totalTransferencias += amt;
            } else if (txType.includes('ajuste') || txCat.includes('ajuste')) {
                totalAjustes += amt;
            }
        });

        const totalEgresos = totalEgresosOperativos + totalEgresosStock;
        const netFlow = totalIngresos - totalEgresos;

        res.json({
            ok: true,
            account: {
                _id: account._id,
                name: account.name,
                type: account.type,
                currency: account.currency,
                currentBalance: account.balance
            },
            summary: {
                totalIngresos,
                totalEgresos,
                totalEgresosStock,
                totalEgresosOperativos,
                totalTransferencias,
                totalAjustes,
                netFlow,
                movementsCount: transactions.length
            },
            movements: transactions
        });
    } catch (error) {
        console.error('GET /api/admin/accounts/:id/movements error:', error);
        res.status(error.status || 500).json({ ok: false, message: error.message });
    }
});

// GET resumen categorizado de gastos y compromisos
app.get('/api/admin/finance/expenses-summary', authenticateToken, requirePermission(PERMISSIONS.CAJA_READ), async (req, res) => {
    try {
        await connectDB();
        const { from, to } = req.query;
        let query = {
            status: { $ne: 'anulado' },
            type: { $regex: /^egreso$/i }
        };

        if (from || to) {
            query.date = {};
            if (from) query.date.$gte = new Date(from);
            if (to) query.date.$lte = new Date(new Date(to).setHours(23, 59, 59, 999));
        }

        const [txs, pendingCars] = await Promise.all([
            Transaction.find(query).sort({ date: -1 }).lean(),
            Car.find({
                agencyOwned: true,
                'purchasePaymentState.pendingDebt': { $gt: 0 }
            }).select('brand name plateOrVin purchasePrice purchaseCurrency purchasePaymentState').lean()
        ]);

        const categories = {
            sueldos: { label: 'Sueldos y Personal', totalARS: 0, totalUSD: 0, count: 0 },
            comisiones: { label: 'Comisiones de Ventas', totalARS: 0, totalUSD: 0, count: 0 },
            taller: { label: 'Taller / Mantenimiento', totalARS: 0, totalUSD: 0, count: 0 },
            gastos_personales: { label: 'Gastos Personales / Retiros', totalARS: 0, totalUSD: 0, count: 0 },
            proveedores: { label: 'Proveedores y Servicios', totalARS: 0, totalUSD: 0, count: 0 },
            compra_vehiculos: { label: 'Compra de Vehículos (Stock)', totalARS: 0, totalUSD: 0, count: 0 },
            otros: { label: 'Otros Gastos Operativos', totalARS: 0, totalUSD: 0, count: 0 }
        };

        let grandTotalARS = 0;
        let grandTotalUSD = 0;

        txs.forEach(tx => {
            const cat = (tx.category || '').toLowerCase();
            const desc = (tx.concept || tx.description || '').toLowerCase();
            const amt = Number(tx.amount) || 0;
            const curr = tx.currency === 'USD' ? 'USD' : 'ARS';

            let group = 'otros';
            if (cat.includes('sueldo') || desc.includes('sueldo') || cat.includes('salario') || cat.includes('empleado')) {
                group = 'sueldos';
            } else if (cat.includes('comision') || desc.includes('comision') || cat.includes('comisión')) {
                group = 'comisiones';
            } else if (cat.includes('taller') || desc.includes('taller') || cat.includes('mantenimiento') || cat.includes('mecanic') || cat.includes('chapa')) {
                group = 'taller';
            } else if (cat.includes('personal') || desc.includes('retiro personal') || cat.includes('retiro') || desc.includes('socio')) {
                group = 'gastos_personales';
            } else if (cat.includes('proveedor') || desc.includes('proveedor') || cat.includes('servicio') || cat.includes('luz') || cat.includes('alquiler')) {
                group = 'proveedores';
            } else if (cat.includes('compra_vehiculo') || cat.includes('compra') || desc.includes('compra de vehículo') || desc.includes('adquisición')) {
                group = 'compra_vehiculos';
            }

            if (curr === 'USD') {
                categories[group].totalUSD += amt;
                grandTotalUSD += amt;
            } else {
                categories[group].totalARS += amt;
                grandTotalARS += amt;
            }
            categories[group].count++;
        });

        // Deuda de compras pendientes (compromisos)
        let pendingPurchasesUSD = 0;
        let pendingPurchasesARS = 0;
        pendingCars.forEach(c => {
            const debt = Number(c.purchasePaymentState?.pendingDebt) || 0;
            if (c.purchaseCurrency === 'ARS') pendingPurchasesARS += debt;
            else pendingPurchasesUSD += debt;
        });

        res.json({
            ok: true,
            grandTotalARS,
            grandTotalUSD,
            categories,
            totalTransactions: txs.length,
            pendingCommitments: {
                carsCount: pendingCars.length,
                pendingPurchasesARS,
                pendingPurchasesUSD,
                cars: pendingCars.map(c => ({
                    _id: c._id,
                    brand: c.brand,
                    name: c.name,
                    plate: c.plateOrVin,
                    pendingDebt: c.purchasePaymentState?.pendingDebt,
                    currency: c.purchaseCurrency || 'USD',
                    expectedFundsNote: c.purchasePaymentState?.expectedFundsNote || ''
                }))
            }
        });
    } catch (error) {
        console.error('GET /api/admin/finance/expenses-summary error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// Legacy Accounts Routes (Maintains backwards compatibility)
app.get('/api/accounts', authenticateToken, requirePermission(PERMISSIONS.CAJA_READ), async (req, res) => {
    try {
        await connectDB();
        const accounts = await Account.find().sort({ name: 1 });
        res.json(accounts);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/accounts', authenticateToken, requirePermission(PERMISSIONS.CAJA_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { name, type, currency, openingBalance } = req.body;
        if (!name || !currency) {
            return res.status(400).json({ message: 'Nombre y moneda son requeridos' });
        }

        const balance = openingBalance ? Number(openingBalance) : 0;
        if (balance < 0) {
            return res.status(400).json({ message: 'El saldo inicial no puede ser negativo' });
        }

        const newAccount = new Account({
            name,
            type,
            currency,
            balance
        });

        const savedAccount = await newAccount.save();

        if (balance > 0) {
            const initTx = new Transaction({
                type: 'Ingreso',
                amount: balance,
                currency,
                description: `Saldo inicial de caja - ${name}`,
                concept: 'Saldo inicial',
                category: 'Saldo inicial',
                date: new Date(),
                accountId: savedAccount._id,
                module: 'crm_v2',
                source: 'manual',
                status: 'activo'
            });
            await initTx.save();
        }

        res.status(201).json(savedAccount);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.delete('/api/accounts/:id', authenticateToken, requirePermission(PERMISSIONS.CAJA_WRITE), async (req, res) => {
    try {
        await connectDB();
        const account = await Account.findById(req.params.id);
        if (!account) return res.status(404).json({ message: 'Cuenta no encontrada' });
        account.isActive = false;
        await account.save();
        res.json({ message: 'Cuenta desactivada correctamente.' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});


// --- FINANCE TRANSACTIONS ROUTES (LEGACY) ---
app.get('/api/transactions', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const transactions = await Transaction.find()
            .populate('accountId')
            .populate('carId')
            .sort({ date: -1, createdAt: -1 });
        res.json(transactions);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/transactions', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { type, amount, currency, description, category, date, accountId, carId, notes } = req.body;
        if (!type || !amount || !currency || !description || !category || !accountId) {
            return res.status(400).json({ message: 'Campos requeridos faltantes' });
        }

        const account = await Account.findById(accountId);
        if (!account) {
            return res.status(404).json({ message: 'Cuenta no encontrada' });
        }

        if (account.currency !== currency) {
            return res.status(400).json({ message: 'La moneda del movimiento no coincide con la de la cuenta' });
        }
        if (String(type).toLowerCase() === 'egreso' && !isExpenseAccount(account, currency)) return res.status(400).json({ message: 'Los gastos solo pueden salir de Autosport o Efectivo.' });

        const txAmount = Number(amount);
        const newTx = new Transaction({
            type,
            amount: txAmount,
            currency,
            description,
            category,
            date: normalizeFinanceDate(date),
            accountId,
            carId: carId ? carId : undefined,
            notes
        });

        const savedTx = await newTx.save();

        const balanceChange = type === 'Ingreso' ? txAmount : -txAmount;
        account.balance += balanceChange;
        await account.save();

        if (savedTx.type === 'Egreso') {
            await treasuryStrategicService.syncExpenseWithTreasury(savedTx, { isNew: true, user: req.user?.username || 'Admin' });
        } else if (savedTx.type === 'Ingreso' && savedTx.status === 'activo') {
            await treasuryStrategicService.registerCollectionForTreasury(savedTx, { user: req.user });
        }

        const populatedTx = await Transaction.findById(savedTx._id)
            .populate('accountId')
            .populate('carId');

        res.status(201).json(populatedTx);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.delete('/api/transactions/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const tx = await Transaction.findById(req.params.id);
        if (!tx) return res.status(404).json({ message: 'Transacción no encontrada' });
        if (isFixedExpenseMovement(tx)) return res.status(409).json({ message: fixedExpenseMutationMessage });
        if (await CollectionRecordingOperation.exists({ transactionId: tx._id })) {
            return res.json(await treasuryStrategicService.annulCollectionAndReverse(tx._id, { user: req.user?.username || 'Admin' }));
        }
        if (isManagedLinkedExpense(tx)) {
            try {
                const updated = await mutateLinkedExpense({ id: req.params.id, annul: true, user: req.user, req });
                return res.json({ message: 'Gasto anulado junto con su cuenta, costo de unidad y Tesorería.', transaction: updated });
            } catch (error) {
                if (error.status) return res.status(error.status).json({ error: error.code, message: error.message });
                throw error;
            }
        }
        const oldStatus = tx.status;

        const account = await Account.findById(tx.accountId);
        if (account && (oldStatus === 'activo' || oldStatus === 'Completado')) {
            const revertChange = tx.type === 'Ingreso' ? -tx.amount : tx.amount;
            account.balance += revertChange;
            await account.save();
        }

        tx.status = 'anulado';
        await tx.save();

        if (tx.type === 'Egreso') {
            await treasuryStrategicService.syncExpenseWithTreasury(tx, {
                statusChanged: true,
                oldStatus,
                user: req.user?.username || 'Admin'
            });
        } else if (tx.type === 'Ingreso') {
            await treasuryStrategicService.reverseIncomeDistribution(tx, {
                user: req.user?.username || 'Admin',
                reason: 'Anulación de cobro'
            });
        }

        res.json({ message: 'Transacción anulada y balance de caja revertido' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- RESERVATIONS ROUTES ---

// GET all reservations
app.get('/api/admin/reservations', authenticateToken, requirePermission(PERMISSIONS.RESERVAS_READ), async (req, res) => {
    try {
        await connectDB();
        const { vehicleId, leadId, clientId, status } = req.query;
        let query = {};

        if (vehicleId) query.vehicleId = vehicleId;
        if (leadId) query.leadId = leadId;
        if (clientId) query.clientId = clientId;
        if (status) query.status = status;

        Object.assign(query, sellerScope(req.user));
        const reservations = await Reservation.find(query)
            .populate({
                path: 'clientId',
                select: 'firstName lastName fullName phone email'
            })
            .populate({
                path: 'leadId',
                select: 'name phone sourceDetail crmStatus'
            })
            .populate({
                path: 'vehicleId',
                select: isSalesRole(req.user) ? 'brand name year plateOrVin price currency status images' : 'brand name year plateOrVin price currency status purchasePrice purchaseCurrency'
            })
            .sort({ createdAt: -1 })
            .select('-reservationAuditLog')
            .lean();

        res.json(reservations);
    } catch (error) {
        console.error('Error fetching reservations:', error);
        res.status(500).json({ message: error.message });
    }
});

// GET reservation by id
app.get('/api/admin/reservations/:id', authenticateToken, requirePermission(PERMISSIONS.RESERVAS_READ), async (req, res) => {
    try {
        await connectDB();
        const reservation = await Reservation.findById(req.params.id)
            .populate('clientId')
            .populate('leadId')
            .populate('vehicleId');

        if (!reservation) return res.status(404).json({ message: 'Reservation not found' });

        res.json(reservation);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST create reservation
app.post('/api/admin/reservations', authenticateToken, requirePermission(PERMISSIONS.RESERVAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const savedReservation = await createReservationAtomic({ payload: req.body, user: req.user });
        res.status(201).json(savedReservation);
    } catch (error) {
        res.status(error.status || 400).json({ message: error.message });
    }
});

// PATCH update reservation
app.patch('/api/admin/reservations/:id', authenticateToken, requirePermission(PERMISSIONS.RESERVAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const reservation = await updateReservationAtomic({ id: req.params.id, payload: req.body, user: req.user, req });
        res.json(reservation);
    } catch (error) {
        res.status(error.status || 400).json({ message: error.message });
    }
});

// DELETE reservation
app.delete('/api/admin/reservations/:id', authenticateToken, requirePermission(PERMISSIONS.RESERVAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const reservation = await Reservation.findById(req.params.id);

        if (!reservation) {
            return res.status(404).json({ error: 'Reserva no encontrada.' });
        }

        if (reservation.status !== 'cancelada' && reservation.status !== 'convertida') {
            return res.status(400).json({ error: 'Solo se pueden eliminar reservas canceladas o convertidas.' });
        }

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 60);
        await TrashRecord.create({
            entityType: 'Reservation',
            entityId: reservation._id,
            snapshot: reservation.toObject(),
            deletedBy: req.user?.userId || req.user?.id || req.user?.username || 'System',
            expiresAt
        });

        await Reservation.findByIdAndDelete(req.params.id);
        res.json({ message: 'Reserva eliminada exitosamente.' });
    } catch (error) {
        console.error('Error deleting reservation:', error);
        res.status(500).json({ error: 'Error interno al eliminar la reserva.' });
    }
});

// PATCH link client to reservation
app.patch('/api/admin/reservations/:id/link-client', authenticateToken, requirePermission(PERMISSIONS.RESERVAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { clientId } = req.body;
        if (!clientId) return res.status(400).json({ error: 'Falta clientId' });

        const reservation = await Reservation.findById(req.params.id);
        if (!reservation) return res.status(404).json({ error: 'Reservation not found' });

        const client = await Client.findById(clientId);
        if (!client) return res.status(404).json({ error: 'Client not found' });

        const user = req.user?.username || 'Admin';
        const oldClient = reservation.clientId ? reservation.clientId.toString() : null;

        reservation.clientId = client._id;
        reservation.updatedBy = user;

        reservation.reservationAuditLog.push({
            action: 'CLIENTE_VINCULADO',
            field: 'clientId',
            oldValue: oldClient,
            newValue: client._id.toString(),
            details: `Cliente vinculado a la reserva: ${client.fullName || client.firstName}`,
            user: user,
            source: 'CRM_V2'
        });

        await logAudit({
            req,
            action: 'RESERVA_CLIENTE_VINCULADO',
            module: 'reservas',
            entityType: 'Reservation',
            entityId: reservation._id,
            entityLabel: 'Reserva',
            description: `Se vincul├│ el cliente ${client.fullName || client.firstName} a la reserva.`,
            metadata: { clientId: client._id, oldClient }
        });

        await reservation.save();

        const populatedReservation = await Reservation.findById(reservation._id)
            .populate('clientId', 'firstName lastName fullName phone email')
            .populate('vehicleId', 'brand name year plateOrVin price currency status')
            .lean();

        res.json(populatedReservation);
    } catch (error) {
        console.error('Error linking client to reservation:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- MANDATES ROUTES ---

// GET mandates
app.get('/api/admin/mandates', authenticateToken, requireAnyPermission([PERMISSIONS.STOCK_READ]), async (req, res) => {
    try {
        await connectDB();
        const mandates = await Mandate.find()
            .populate('linkedCarId', 'brand name year price currency status plateOrVin')
            .sort({ createdAt: -1 })
            .lean();
        res.json(mandates);
    } catch (error) {
        console.error('Error fetching mandates:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST mandate
app.post('/api/admin/mandates', authenticateToken, requireAnyPermission([PERMISSIONS.STOCK_WRITE]), async (req, res) => {
    let newMandate = null;
    try {
        await connectDB();
        const { createCar, ...mandateData } = req.body;

        mandateData.createdBy = req.user?.id || req.user?.userId;
        mandateData.createdByUsername = req.user?.username || req.user?.name || 'Admin';

        newMandate = new Mandate(mandateData);
        await newMandate.save();

        if (createCar) {
            try {
                const carData = {
                    brand: newMandate.brand,
                    name: newMandate.model,
                    year: newMandate.year,
                    km: newMandate.mileage || 0,
                    fuel: 'Nafta', // Valor por defecto ya que no se pide en mandato modal
                    condition: 'Usado',
                    price: newMandate.value || 0,
                    currency: newMandate.currency || 'USD',
                    plateOrVin: newMandate.plate,
                    color: newMandate.color,
                    engineNumber: newMandate.engineNumber,
                    chassisNumber: newMandate.chassisNumber,
                    agencyOwned: false,
                    consignedBy: newMandate.clientName,
                    ownerName: newMandate.clientName,
                    ownerPhone: newMandate.phone,
                    ownerEmail: newMandate.email,
                    status: 'Disponible' // Como se requirió
                };

                const car = new Car(carData);
                await car.save();

                newMandate.linkedCarId = car._id;
                await newMandate.save();
            } catch (carError) {
                console.error('Error creating linked Car, rolling back Mandate:', carError);
                await Mandate.findByIdAndDelete(newMandate._id);
                return res.status(500).json({ error: 'Error al crear vehículo vinculado. Mandato revertido.' });
            }
        }

        res.status(201).json(newMandate);
    } catch (error) {
        console.error('Error creating mandate:', error);
        res.status(500).json({ error: error.message });
    }
});

// PATCH mandate
app.patch('/api/admin/mandates/:id', authenticateToken, requireAnyPermission([PERMISSIONS.STOCK_WRITE]), async (req, res) => {
    try {
        await connectDB();
        const mandate = await Mandate.findById(req.params.id);
        if (!mandate) return res.status(404).json({ error: 'Mandato no encontrado' });

        Object.assign(mandate, req.body);
        await mandate.save();

        res.json(mandate);
    } catch (error) {
        console.error('Error updating mandate:', error);
        res.status(500).json({ error: error.message });
    }
});

// DELETE mandate (Soft delete)
app.delete('/api/admin/mandates/:id', authenticateToken, requireAnyPermission([PERMISSIONS.STOCK_WRITE]), async (req, res) => {
    try {
        await connectDB();
        const mandate = await Mandate.findById(req.params.id);
        if (!mandate) return res.status(404).json({ error: 'Mandato no encontrado' });

        mandate.status = 'borrado';
        await mandate.save();

        res.json({ message: 'Mandato eliminado (soft delete)' });
    } catch (error) {
        console.error('Error deleting mandate:', error);
        res.status(500).json({ error: error.message });
    }
});

// --- OPPORTUNITIES ROUTES ---

// GET opportunities
app.get('/api/admin/opportunities', authenticateToken, requireAnyPermission([PERMISSIONS.OPORTUNIDADES_READ, PERMISSIONS.STOCK_READ]), async (req, res) => {
    try {
        await connectDB();
        const opportunities = await Opportunity.find()
            .sort({ createdAt: -1 })
            .lean();
        res.json(opportunities);
    } catch (error) {
        console.error('Error fetching opportunities:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST opportunity
app.post('/api/admin/opportunities', authenticateToken, requireAnyPermission([PERMISSIONS.OPORTUNIDADES_WRITE, PERMISSIONS.STOCK_WRITE]), async (req, res) => {
    try {
        await connectDB();
        const data = req.body;

        // Asignar creador usando el patron existente
        data.createdBy = req.user?.id || req.user?.userId;
        data.createdByUsername = req.user?.username || req.user?.name || 'Admin';

        const opportunity = new Opportunity(data);
        await opportunity.save();
        res.status(201).json(opportunity);
    } catch (error) {
        console.error('Error creating opportunity:', error);
        res.status(500).json({ error: error.message });
    }
});

// PATCH opportunity
app.patch('/api/admin/opportunities/:id', authenticateToken, requireAnyPermission([PERMISSIONS.OPORTUNIDADES_WRITE, PERMISSIONS.STOCK_WRITE]), async (req, res) => {
    try {
        await connectDB();
        const opportunity = await Opportunity.findById(req.params.id);
        if (!opportunity) return res.status(404).json({ error: 'Oportunidad no encontrada' });

        if (isSalesRole(req.user) && String(opportunity.createdBy) !== String(req.user.id || req.user.userId)) return res.status(403).json({ error: 'Sólo podés editar las oportunidades que cargaste.' });
        const { createdBy: ignoredCreator, createdByUsername: ignoredUsername, _id: ignoredId, ...changes } = req.body;
        Object.assign(opportunity, changes);
        await opportunity.save();

        res.json(opportunity);
    } catch (error) {
        console.error('Error updating opportunity:', error);
        res.status(500).json({ error: error.message });
    }
});

// DELETE opportunity (Soft delete)
app.delete('/api/admin/opportunities/:id', authenticateToken, requireAnyPermission([PERMISSIONS.OPORTUNIDADES_WRITE, PERMISSIONS.STOCK_WRITE]), async (req, res) => {
    try {
        await connectDB();
        const opportunity = await Opportunity.findById(req.params.id);
        if (!opportunity) return res.status(404).json({ error: 'Oportunidad no encontrada' });

        if (isSalesRole(req.user) && String(opportunity.createdBy) !== String(req.user.id || req.user.userId)) return res.status(403).json({ error: 'Sólo podés eliminar las oportunidades que cargaste.' });
        opportunity.status = 'borrada';
        await opportunity.save();

        res.json({ message: 'Oportunidad eliminada (soft delete)' });
    } catch (error) {
        console.error('Error deleting opportunity:', error);
        res.status(500).json({ error: error.message });
    }
});

// Documentation-only operation views are separate from commercial sales access.
app.get('/api/admin/gestoria/sales', authenticateToken, requirePermission(PERMISSIONS.GESTORIA_READ), async (req, res) => {
    try { res.json(await operationalSales(req.user)); }
    catch (error) { res.status(error.status || 500).json({ message: error.status ? error.message : 'No se pudieron consultar los expedientes.' }); }
});
app.get('/api/admin/gestoria/sales/:id', authenticateToken, requirePermission(PERMISSIONS.GESTORIA_READ), async (req, res) => {
    try { res.json(await operationalSale(req.user, req.params.id)); }
    catch (error) { res.status(error.status || 500).json({ message: error.status ? error.message : 'No se pudo consultar el expediente.' }); }
});
app.patch('/api/admin/gestoria/sales/:id', authenticateToken, requirePermission(PERMISSIONS.GESTORIA_WRITE), async (req, res) => {
    try { res.json(await updateOperationalSale(req.user, req.params.id, req.body)); }
    catch (error) { res.status(error.status || (error.name === 'ValidationError' ? 400 : 500)).json({ message: error.status ? error.message : 'No se pudo actualizar el expediente. Revisá los datos.' }); }
});

// --- SALES ROUTES ---

const canViewSaleCostAndProfit = (user) => Boolean(
    user && !isSalesRole(user) && (['owner', 'admin'].includes(user.role) || hasPermission(user, PERMISSIONS.FINANZAS_READ))
);

const stripVehicleCostFields = (vehicleObj) => {
    if (!vehicleObj || typeof vehicleObj !== 'object') return vehicleObj;
    const copy = { ...vehicleObj };
    delete copy.purchasePrice;
    delete copy.purchaseCurrency;
    delete copy.expenses;
    delete copy.auditLog;
    delete copy.tradeInOrigin;
    delete copy.resolvedTradeInOrigin;
    delete copy.investor;
    delete copy.jointOwnership;
    return copy;
};

async function buildPopulatedSaleResponse(saleId, reqUser) {
    const sale = await Sale.findOne({ _id: saleId, ...sellerScope(reqUser) })
        .populate({
            path: 'clientId',
            select: 'firstName lastName fullName phone email documentNumber'
        })
        .populate('leadId')
        .populate('vehicleId')
        .populate('reservationId')
        .populate('postSaleResponsible')
        .populate('expedienteResponsible')
        .populate('assignedTo');

    if (!sale) return null;

    const transactions = await Transaction.find({
        saleId: sale._id,
        status: 'activo',
        module: 'crm_v2'
    }).lean();

    const depositSummary = saleDepositSummary(sale, transactions);
    const depositApplied = depositSummary.appliedDeposit;
    // Retain known collections for historical records with no rate; their pending
    // balance remains unknown until the missing conversion is recorded.
    let netoCobrado = (depositSummary.remainingAppliedDeposit ?? 0) + (depositSummary.foreignDepositCollections ?? 0);

    transactions.forEach(tx => {
        if (tx.currency === sale.saleCurrency && !isGestoriaCollection(tx)) {
            if (tx.type === 'Ingreso') netoCobrado += tx.amount;
            else if (tx.type === 'Egreso') netoCobrado -= tx.amount;
        }
    });

    const tradeInValue = sale.tradeInTotalAmount || 0;
    const totalToCollect = Math.max(0, sale.salePrice - tradeInValue);
    const pendingBalance = depositSummary.missingExchangeRate ? null : roundMoney(totalToCollect - netoCobrado);

    let collectionStatus = 'sin_cobro';
    if (netoCobrado >= totalToCollect) {
        collectionStatus = netoCobrado > totalToCollect && totalToCollect > 0 ? 'sobrecobrada' : 'cobrada';
    } else if (netoCobrado > 0) {
        collectionStatus = 'parcial';
    }

    if (totalToCollect === 0 && netoCobrado === 0) {
        collectionStatus = 'cobrada';
    }
    if (depositSummary.missingExchangeRate) collectionStatus = 'cotizacion_pendiente';

    const saleObj = sale.toObject();
    saleObj.finance = {
        netoCobrado,
        pendingBalance,
        collectionStatus,
        depositApplied,
        missingExchangeRate: depositSummary.missingExchangeRate,
        tradeInValue,
        totalToCollect
    };

    const allowCostAndProfit = canViewSaleCostAndProfit(reqUser);
    saleObj.canViewCostAndProfit = allowCostAndProfit;

    if (allowCostAndProfit) {
        let legacyOrigin = null;
        if (saleObj.vehicleId && typeof saleObj.vehicleId === 'object' && !saleObj.vehicleId.tradeInOrigin?.saleId) {
            legacyOrigin = await resolveOriginForCar(saleObj.vehicleId);
            if (legacyOrigin) {
                saleObj.vehicleId.resolvedTradeInOrigin = legacyOrigin;
            }
        }
        saleObj.profitability = computeSaleProfit({
            salePrice: saleObj.salePrice,
            saleCurrency: saleObj.saleCurrency,
            vehicle: saleObj.vehicleId || null,
            legacyTradeInOrigin: legacyOrigin,
            vehicleExpenses: saleObj.vehicleId?.expenses || [],
            saleExpenses: saleObj.saleExpenses || [],
            commissionSettings: saleObj.commissionSettings,
            exchangeRate: saleObj.exchangeRate || null
        });
    } else {
        if (saleObj.vehicleId && typeof saleObj.vehicleId === 'object') {
            saleObj.vehicleId = isSalesRole(reqUser) ? sellerVehicleDto(saleObj.vehicleId) : stripVehicleCostFields(saleObj.vehicleId);
        }
        saleObj.profitability = {
            restricted: true,
            calculable: false,
            statusLabel: 'Restringido por permisos',
            missingReasons: []
        };
    }

    return saleObj;
}

// GET all sales
app.get('/api/admin/sales', authenticateToken, requirePermission(PERMISSIONS.VENTAS_READ), async (req, res) => {
    try {
        const reviewRequested = req.query.scope === 'commission-review';
        if (reviewRequested && (req.user.role !== 'owner' || !hasPermission(req.user, PERMISSIONS.FINANZAS_READ) || !canViewSaleCostAndProfit(req.user))) {
            return res.status(403).json({ message: 'Solo el titular puede revisar sus comisiones.' });
        }
        if (reviewRequested && Object.keys(req.query).some(key => key !== 'scope')) {
            return res.status(400).json({ message: 'La conciliación requiere el historial completo.' });
        }
        await connectDB();
        const { vehicleId, clientId, leadId, status } = req.query;
        let query = {};

        if (vehicleId) query.vehicleId = vehicleId;
        if (clientId) query.clientId = clientId;
        if (leadId) query.leadId = leadId;
        if (status) query.status = status;

        Object.assign(query, sellerScope(req.user));
        const sales = await Sale.find(query)
            .populate({
                path: 'clientId',
                select: 'firstName lastName fullName phone email documentNumber'
            })
            .populate({
                path: 'leadId',
                select: 'name phone sourceDetail crmStatus'
            })
            .populate({
                path: 'vehicleId',
                select: 'brand name model year plateOrVin price currency status purchasePrice purchaseCurrency expenses tradeInOrigin investor jointOwnership agencyOwned consignedBy ownerName'
                    + (reviewRequested ? ' purchasePaymentState.isSharedInvestment purchasePaymentState.partnerPercentage isSharedInvestment origin origen' : '')
            })
            .populate({
                path: 'reservationId',
                select: 'status depositAmount depositCurrency expiresAt'
            })
            .populate({
                path: 'postSaleResponsible',
                select: 'name firstName lastName email'
            })
            .populate({
                path: 'assignedTo',
                select: 'name firstName lastName email'
            })
            .populate({
                path: 'expedienteResponsible',
                select: 'name firstName lastName email'
            })
            .sort({ saleDate: -1, createdAt: -1 })
            .select('-saleAuditLog -postSaleChecklist -documentationChecklist -deliveryChecklist')
            .lean();

        const saleIds = sales.map(s => s._id);
        const transactions = await Transaction.find({
            saleId: { $in: saleIds },
            status: 'activo',
            module: 'crm_v2'
        }).lean();

        const txsBySale = {};
        transactions.forEach(tx => {
            const sid = String(tx.saleId);
            if (!txsBySale[sid]) txsBySale[sid] = [];
            txsBySale[sid].push(tx);
        });

        const allowCostAndProfit = canViewSaleCostAndProfit(req.user);

        // Resolver orígenes de toma históricos en batch para vehículos sin tradeInOrigin.saleId
        const legacyOriginByCarId = {};
        if (allowCostAndProfit) {
            const carIdsNeedingLegacyCheck = sales
                .map(s => s.vehicleId)
                .filter(v => v && typeof v === 'object' && !v.tradeInOrigin?.saleId)
                .map(v => v._id);
            if (carIdsNeedingLegacyCheck.length > 0) {
                const legacyOriginSales = await Sale.find({
                    'tradeIns.linkedStockCarId': { $in: carIdsNeedingLegacyCheck },
                    status: { $ne: 'cancelada' }
                }).select('_id saleCurrency tradeIns').lean();
                for (const ls of legacyOriginSales) {
                    for (const t of ls.tradeIns || []) {
                        if (t.linkedStockCarId) {
                            legacyOriginByCarId[String(t.linkedStockCarId)] = {
                                saleId: ls._id,
                                value: t.estimatedValue,
                                currency: t.currency || ls.saleCurrency
                            };
                        }
                    }
                }
            }
        }

        const salesWithFinance = sales.map(sale => {
            const saleTxs = txsBySale[String(sale._id)] || [];
            const depositSummary = saleDepositSummary(sale, saleTxs);
            const depositApplied = depositSummary.appliedDeposit;
            let netoCobrado = (depositSummary.remainingAppliedDeposit ?? 0) + (depositSummary.foreignDepositCollections ?? 0);

            saleTxs.forEach(tx => {
                if (tx.currency === sale.saleCurrency && !isGestoriaCollection(tx)) {
                    if (tx.type === 'Ingreso') netoCobrado += tx.amount;
                    else if (tx.type === 'Egreso') netoCobrado -= tx.amount;
                }
            });

            const tradeInValue = sale.tradeInTotalAmount || 0;
            const totalToCollect = Math.max(0, sale.salePrice - tradeInValue);
            const pendingBalance = depositSummary.missingExchangeRate ? null : roundMoney(totalToCollect - netoCobrado);

            let collectionStatus = 'sin_cobro';
            if (netoCobrado >= totalToCollect) {
                collectionStatus = netoCobrado > totalToCollect && totalToCollect > 0 ? 'sobrecobrada' : 'cobrada';
            } else if (netoCobrado > 0) {
                collectionStatus = 'parcial';
            }

            if (totalToCollect === 0 && netoCobrado === 0) {
                collectionStatus = 'cobrada';
            }
            if (depositSummary.missingExchangeRate) collectionStatus = 'cotizacion_pendiente';

            sale.finance = {
                netoCobrado,
                pendingBalance,
                collectionStatus,
                depositApplied,
                missingExchangeRate: depositSummary.missingExchangeRate,
                tradeInValue,
                totalToCollect
            };
            sale.canViewCostAndProfit = allowCostAndProfit;

            if (allowCostAndProfit) {
                const legacyOrigin = sale.vehicleId?._id ? (legacyOriginByCarId[String(sale.vehicleId._id)] || null) : null;
                if (legacyOrigin && sale.vehicleId && typeof sale.vehicleId === 'object') {
                    sale.vehicleId.resolvedTradeInOrigin = legacyOrigin;
                }
                sale.profitability = computeSaleProfit({
                    salePrice: sale.salePrice,
                    saleCurrency: sale.saleCurrency,
                    vehicle: sale.vehicleId || null,
                    legacyTradeInOrigin: legacyOrigin,
                    vehicleExpenses: sale.vehicleId?.expenses || [],
                    saleExpenses: sale.saleExpenses || [],
                    commissionSettings: sale.commissionSettings,
                    exchangeRate: sale.exchangeRate || null
                });
            } else {
                if (sale.vehicleId && typeof sale.vehicleId === 'object') {
                    sale.vehicleId = stripVehicleCostFields(sale.vehicleId);
                }
                sale.profitability = {
                    restricted: true,
                    calculable: false,
                    statusLabel: 'Restringido por permisos',
                    missingReasons: []
                };
            }
            return sale;
        });

        if (reviewRequested) {
            res.set('Cache-Control', 'private, no-store');
            let review = null;
            try {
                review = await loadMySaleReview(req.user, salesWithFinance);
            } catch (error) {
                console.error('No se pudo leer la conciliación de Mis Ventas', error.name);
                return res.status(503).json({ message: 'No se pudo verificar el historial de comisiones.' });
            }
            return res.json({ sales: salesWithFinance, review });
        }
        res.json(salesWithFinance);
    } catch (error) {
        console.error('Error fetching sales:', error);
        res.status(500).json({ message: error.message });
    }
});

// Búsqueda de ventas para asociar a cuotas / cuentas por cobrar
app.get('/api/admin/sales/search-for-installments', authenticateToken, requirePermission(PERMISSIONS.VENTAS_READ), async (req, res) => {
    try {
        await connectDB();
        const { q = '', limit = 20 } = req.query;
        const trimmed = String(q || '').trim();

        const filter = {
            status: { $nin: ['cancelada', 'borrador'] }, ...sellerScope(req.user)
        };

        if (trimmed) {
            const regex = new RegExp(trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

            // Buscar clientes que coincidan
            const matchingClients = await Client.find({
                $or: [
                    { firstName: regex },
                    { lastName: regex },
                    { fullName: regex },
                    { dni: regex },
                    { documentNumber: regex }
                ]
            }).select('_id').lean();
            const clientIds = matchingClients.map(c => c._id);

            // Buscar autos que coincidan
            const matchingCars = await Car.find({
                $or: [
                    { brand: regex },
                    { name: regex },
                    { model: regex },
                    { plateOrVin: regex }
                ]
            }).select('_id').lean();
            const carIds = matchingCars.map(c => c._id);

            const idMatches = [];
            if (mongoose.Types.ObjectId.isValid(trimmed)) {
                idMatches.push({ _id: new mongoose.Types.ObjectId(trimmed) });
            }

            filter.$or = [
                ...idMatches,
                { customerName: regex },
                { buyerName: regex },
                { operationNumber: regex },
                ...(clientIds.length > 0 ? [{ clientId: { $in: clientIds } }] : []),
                ...(carIds.length > 0 ? [{ vehicleId: { $in: carIds } }] : [])
            ];
        }

        const sales = await Sale.find(filter)
            .populate('clientId', 'firstName lastName fullName phone documentNumber')
            .populate('vehicleId', 'brand name model year plateOrVin')
            .sort({ saleDate: -1, createdAt: -1 })
            .limit(Number(limit) || 20)
            .lean();

        const saleIds = sales.map(s => s._id);

        const [transactions, existingInstallments] = await Promise.all([
            Transaction.find({
                saleId: { $in: saleIds },
                type: 'ingreso',
                status: 'activo'
            }).select('saleId amount currency').lean(),
            Installment.find({
                saleId: { $in: saleIds },
                status: { $ne: 'anulada' }
            }).select('saleId installmentNumber amount currency status paidAmount').lean()
        ]);

        const txsBySale = {};
        transactions.forEach(tx => {
            const sid = String(tx.saleId);
            if (!txsBySale[sid]) txsBySale[sid] = 0;
            txsBySale[sid] += Number(tx.amount) || 0;
        });

        const instBySale = {};
        existingInstallments.forEach(inst => {
            const sid = String(inst.saleId);
            if (!instBySale[sid]) instBySale[sid] = [];
            instBySale[sid].push(inst);
        });

        const results = sales.map(s => {
            const sid = String(s._id);
            const totalCollected = txsBySale[sid] || 0;
            const salePrice = Number(s.salePrice) || 0;
            const pendingBalance = Math.max(0, salePrice - totalCollected);
            const insts = instBySale[sid] || [];
            const clientName = s.clientId
                ? `${s.clientId.firstName || ''} ${s.clientId.lastName || ''}`.trim() || s.clientId.fullName
                : s.customerName || 'Cliente directo';
            const vehicleDesc = s.vehicleId
                ? `${s.vehicleId.brand || ''} ${s.vehicleId.name || s.vehicleId.model || ''} (${s.vehicleId.year || ''})`.trim()
                : 'Vehículo s/d';
            const plate = s.vehicleId?.plateOrVin || '';
            const maxInstallmentNumber = insts.reduce((max, i) => Math.max(max, Number(i.installmentNumber) || 0), 0);

            return {
                _id: s._id,
                operationNumber: s.operationNumber || null,
                saleDate: s.saleDate || s.createdAt,
                currency: s.saleCurrency || s.currency || 'ARS',
                salePrice,
                totalCollected,
                pendingBalance,
                client: {
                    _id: s.clientId?._id || null,
                    name: clientName,
                    phone: s.clientId?.phone || s.customerPhone || '',
                    documentNumber: s.clientId?.documentNumber || ''
                },
                vehicle: {
                    _id: s.vehicleId?._id || null,
                    description: vehicleDesc,
                    plate: plate
                },
                installmentsCount: insts.length,
                installmentsTotal: insts.reduce((sum, i) => sum + (Number(i.amount) || 0), 0),
                nextInstallmentNumber: maxInstallmentNumber + 1
            };
        });

        res.json({ ok: true, sales: results });
    } catch (error) {
        console.error('Error searching sales for installments:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// GET sale by id
// Includes unavailable units so an existing operation can be opened from the sale modal.
app.get('/api/admin/sales/vehicle-options', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        res.json(await getSaleVehicleOptions(req.query, req.user));
    } catch (error) { res.status(400).json({ message: error.message }); }
});

app.get('/api/admin/sales/:id', authenticateToken, requirePermission(PERMISSIONS.VENTAS_READ), async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Sale ID inválido' });
        }
        const saleObj = await buildPopulatedSaleResponse(req.params.id, req.user);
        if (!saleObj) return res.status(404).json({ message: 'Sale not found' });

        res.json(saleObj);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});


// Confirm a sale and its stock/reservation changes in one database transaction.
app.post('/api/admin/sales', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const sale = await completeSaleAtomic({ payload: req.body, user: req.user, reservationId: req.body.reservationId,
            request: { ip: req.ip, userAgent: req.headers['user-agent'] } });
        res.status(201).json(sale);
    } catch (error) {
        res.status(error.status || 400).json({ message: error.message, ...(error.details || {}) });
    }
});

// Helper function to normalize trade-in data safely
const normalizeTradeInVehicle = (tradeIn) => {
    if (!tradeIn) return null;
    const safeNum = (val) => {
        if (val === '' || val === null || val === undefined) return undefined;
        const num = Number(val);
        return isNaN(num) ? undefined : num;
    };
    const safeRequiredNum = (val) => {
        if (val === '' || val === null || val === undefined) return 0;
        const num = Number(val);
        return isNaN(num) ? 0 : num;
    };

    const normalized = {
        brand: tradeIn.brand || 'S/D',
        model: tradeIn.model || 'S/D',
        version: tradeIn.version || '',
        year: safeNum(tradeIn.year),
        plate: tradeIn.plate || '',
        mileage: safeNum(tradeIn.mileage),
        estimatedValue: safeRequiredNum(tradeIn.estimatedValue),
        currency: tradeIn.currency || 'ARS',
        conditionNotes: tradeIn.conditionNotes || '',
        mechanicalNotes: tradeIn.mechanicalNotes || '',
        documentationStatus: tradeIn.documentationStatus || 'pendiente',
        hasDebt: Boolean(tradeIn.hasDebt),
        debtAmount: safeNum(tradeIn.debtAmount) || 0,
        hasLien: Boolean(tradeIn.hasLien),
        transferStatus: tradeIn.transferStatus || 'pendiente',
        shouldEnterStock: Boolean(tradeIn.shouldEnterStock)
    };
    if (tradeIn._id && mongoose.Types.ObjectId.isValid(tradeIn._id)) normalized._id = tradeIn._id;
    if (tradeIn.linkedStockCarId && mongoose.Types.ObjectId.isValid(tradeIn.linkedStockCarId)) {
        normalized.linkedStockCarId = tradeIn.linkedStockCarId;
    }
    if (tradeIn.enteredStockAt) normalized.enteredStockAt = tradeIn.enteredStockAt;
    return normalized;
};

// Reuse the same transaction for the existing reservation detail workflow.
app.post('/api/admin/reservations/:id/convert-to-sale', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID de reserva inválido.' });
        const sale = await completeSaleAtomic({ payload: req.body, user: req.user, reservationId: req.params.id,
            request: { ip: req.ip, userAgent: req.headers['user-agent'] } });
        res.status(201).json(sale);
    } catch (error) {
        res.status(error.status || 400).json({ error: error.message, message: error.message, ...(error.details || {}) });
    }
});

// PATCH link client to sale
app.patch('/api/admin/sales/:id/link-client', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { clientId } = req.body;
        if (!clientId) return res.status(400).json({ error: 'Falta clientId' });

        const sale = await Sale.findById(req.params.id);
        if (!sale) return res.status(404).json({ error: 'Sale not found' });

        const client = await Client.findById(clientId);
        if (!client) return res.status(404).json({ error: 'Client not found' });

        const user = req.user?.username || 'Admin';
        const oldClient = sale.clientId ? sale.clientId.toString() : null;

        sale.clientId = client._id;
        sale.updatedBy = user;

        if (!sale.saleAuditLog) sale.saleAuditLog = [];
        sale.saleAuditLog.push({
            action: 'CLIENTE_VINCULADO',
            field: 'clientId',
            oldValue: oldClient,
            newValue: client._id.toString(),
            details: `Cliente vinculado a la venta: ${client.fullName || client.firstName}`,
            user: user,
            source: 'CRM_V2'
        });

        await logAudit({
            req,
            action: 'VENTA_CLIENTE_VINCULADO',
            module: 'ventas',
            entityType: 'Sale',
            entityId: sale._id,
            entityLabel: 'Venta',
            description: `Se vincul├│ el cliente ${client.fullName || client.firstName} a la venta.`,
            metadata: { clientId: client._id, oldClient }
        });

        await sale.save();

        const populatedSale = await buildPopulatedSaleResponse(sale._id, req.user);
        res.json(populatedSale);
    } catch (error) {
        console.error('Error linking client to sale:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST create and link client to sale
app.post('/api/admin/sales/:id/create-link-client', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const saleId = req.params.id;
        const sale = await Sale.findById(saleId);
        if (!sale) return res.status(404).json({ error: 'Venta no encontrada' });

        const user = req.user?.username || 'Admin';

        // Extract data from the sale itself if it exists, or from req.body
        const fullName = req.body.fullName || sale.buyerName || sale.vehicleOwnerName || 'Cliente de Venta Histórica';
        const phone = req.body.phone || sale.buyerPhone || '0000000000';
        const email = req.body.email || sale.buyerEmail || '';
        const dni = req.body.dni || sale.buyerDni || '';

        // Create the new client
                const newClient = new Client({
            firstName: fullName.split(' ')[0],
            lastName: fullName.split(' ').slice(1).join(' '),
            fullName: fullName,
            phone: phone,
            email: email,
            dniCuit: dni,
            source: 'otro',
            type: 'comprador',
            status: 'activo'
        });

        await newClient.save();

        const oldClient = sale.clientId ? sale.clientId.toString() : null;
        sale.clientId = newClient._id;
        sale.updatedBy = user;

        if (!sale.saleAuditLog) sale.saleAuditLog = [];
        sale.saleAuditLog.push({
            action: 'CLIENTE_CREADO_Y_VINCULADO',
            field: 'clientId',
            oldValue: oldClient,
            newValue: newClient._id.toString(),
            details: `Cliente creado manualmente desde la venta y vinculado: ${fullName}`,
            user: user,
            source: 'CRM_V2'
        });

        await sale.save();

        await logAudit({
            req,
            action: 'VENTA_CLIENTE_CREADO_Y_VINCULADO',
            module: 'ventas',
            entityType: 'Sale',
            entityId: sale._id,
            entityLabel: 'Venta',
            description: `Se creó y vinculó el cliente ${fullName} a la venta.`,
            metadata: { clientId: newClient._id }
        });

        const populatedSale = await buildPopulatedSaleResponse(sale._id, req.user);
        res.json({ ok: true, sale: populatedSale, client: newClient });
    } catch (err) {
        console.error("Error creating and linking client:", err);
        res.status(500).json({ error: 'Error interno del servidor al crear y vincular cliente' });
    }
});

app.patch('/api/admin/sales/:id/link-vehicle', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { vehicleId } = req.body;
        if (!vehicleId) return res.status(400).json({ error: 'Falta vehicleId' });

        const sale = await Sale.findById(req.params.id);
        if (!sale) return res.status(404).json({ error: 'Sale not found' });

        const vehicle = await Car.findById(vehicleId);
        if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });

        const user = req.user?.username || 'Admin';
        const oldVehicle = sale.vehicleId ? sale.vehicleId.toString() : null;

        sale.vehicleId = vehicle._id;
        sale.updatedBy = user;

        if (!sale.saleAuditLog) sale.saleAuditLog = [];
        sale.saleAuditLog.push({
            action: 'VEHICULO_VINCULADO',
            field: 'vehicleId',
            oldValue: oldVehicle,
            newValue: vehicle._id.toString(),
            details: `Vehículo vinculado a la venta: ${vehicle.brand} ${vehicle.name}`,
            user: user,
            source: 'CRM_V2'
        });

        await logAudit({
            req,
            action: 'VENTA_VEHICULO_VINCULADO',
            module: 'ventas',
            entityType: 'Sale',
            entityId: sale._id,
            entityLabel: 'Venta',
            description: `Se vinculó el vehículo ${vehicle.brand} ${vehicle.name} a la venta.`,
            metadata: { vehicleId: vehicle._id, oldVehicle }
        });

        await sale.save();

        const populatedSale = await buildPopulatedSaleResponse(sale._id, req.user);
        res.json(populatedSale);
    } catch (error) {
        console.error('Error linking vehicle to sale:', error);
        res.status(500).json({ error: error.message });
    }
});

// Vista previa comparativa para cambio de vehículo en una venta
app.post('/api/admin/sales/:id/change-vehicle/preview', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { id } = req.params;
        const { newVehicleId } = req.body;

        if (!newVehicleId) {
            return res.status(400).json({ ok: false, message: 'Debés seleccionar el nuevo vehículo.' });
        }

        const sale = await Sale.findById(id).populate('vehicleId').lean();
        if (!sale) return res.status(404).json({ ok: false, message: 'Venta no encontrada.' });
        if (sale.status === 'cancelada') {
            return res.status(400).json({ ok: false, message: 'No se puede cambiar de vehículo en una venta cancelada.' });
        }

        const newCar = await Car.findById(newVehicleId).lean();
        if (!newCar) return res.status(404).json({ ok: false, message: 'El nuevo vehículo seleccionado no existe.' });

        if (sale.vehicleId?._id?.toString() === newCar._id.toString()) {
            return res.status(400).json({ ok: false, message: 'El vehículo seleccionado es el mismo que ya está asignado a la venta.' });
        }

        const existingSale = await Sale.findOne({
            vehicleId: newCar._id,
            _id: { $ne: sale._id },
            status: { $in: ['señado', 'confirmada', 'pendiente_entrega', 'entregada'] }
        }).lean();

        if (existingSale) {
            return res.status(400).json({
                ok: false,
                message: `El vehículo ${newCar.brand} ${newCar.name} (${newCar.plateOrVin || 'Sin patente'}) ya se encuentra asignado a otra venta activa.`
            });
        }

        const prevCar = sale.vehicleId || null;
        const prevPurchase = Number(prevCar?.purchasePrice) || 0;
        const newPurchase = Number(newCar.purchasePrice) || 0;
        const costDiff = newPurchase - prevPurchase;

        const prevInvestorPct = Number(prevCar?.investor?.percentage) || 0;
        const newInvestorPct = Number(newCar.investor?.percentage) || 0;
        const investorDiff = newInvestorPct - prevInvestorPct;

        const salePrice = Number(sale.salePrice) || 0;
        const newCarPrice = Number(newCar.price) || 0;
        const hasPriceDiff = newCarPrice !== salePrice;

        const documentsChecklist = [
            { key: 'form_08', label: 'Formulario 08 / Transferencia de dominio', checked: false },
            { key: 'verif_policial', label: 'Verificación Policial (F-12)', checked: false },
            { key: 'informe_dominio', label: 'Informe de dominio e inhibición', checked: false },
            { key: 'seguro', label: 'Seguro y baja/alta de cobertura', checked: false },
            { key: 'recibo_entrega', label: 'Póliza / Recibo y Acta de entrega de la unidad', checked: false }
        ];

        res.json({
            ok: true,
            preview: {
                previousVehicle: prevCar ? {
                    id: prevCar._id,
                    brand: prevCar.brand,
                    name: prevCar.name,
                    year: prevCar.year,
                    plateOrVin: prevCar.plateOrVin,
                    price: prevCar.price,
                    currency: prevCar.currency,
                    purchasePrice: prevCar.purchasePrice,
                    purchaseCurrency: prevCar.purchaseCurrency,
                    investor: prevCar.investor
                } : null,
                newVehicle: {
                    id: newCar._id,
                    brand: newCar.brand,
                    name: newCar.name,
                    year: newCar.year,
                    plateOrVin: newCar.plateOrVin,
                    price: newCar.price,
                    currency: newCar.currency,
                    purchasePrice: newCar.purchasePrice,
                    purchaseCurrency: newCar.purchaseCurrency,
                    investor: newCar.investor,
                    status: newCar.status
                },
                saleTerms: {
                    salePrice: sale.salePrice,
                    saleCurrency: sale.saleCurrency,
                    status: sale.status
                },
                costDiff,
                investorDiff,
                hasPriceDiff,
                priceWarning: hasPriceDiff
                    ? `Atención: El nuevo vehículo tiene precio publicado de ${newCar.currency || '$'} ${newCarPrice.toLocaleString('es-AR')}, pero la venta conservará el precio pactado de ${sale.saleCurrency} ${salePrice.toLocaleString('es-AR')}.`
                    : null,
                documentsChecklist
            }
        });
    } catch (error) {
        console.error('Error in POST /api/admin/sales/:id/change-vehicle/preview:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// Ejecución atómica de cambio de vehículo en una venta con auditoría bidireccional
app.post('/api/admin/sales/:id/change-vehicle', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const changed = await changeSaleVehicleAtomic({ saleId: req.params.id, payload: req.body, user: req.user,
            request: { ip: req.ip, userAgent: req.headers['user-agent'] } });
        const sale = await buildPopulatedSaleResponse(changed._id, req.user);
        res.json({ ok: true, message: `Vehículo cambiado exitosamente a ${changed.vehicleLabel}.`, sale });
    } catch (error) {
        res.status(error.status || 400).json({ ok: false, message: error.message, ...(error.details || {}) });
    }
});

app.post('/api/admin/sales/:id/create-link-vehicle', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { brand, name, plateOrVin } = req.body;
        if (!brand || !name) return res.status(400).json({ error: 'Marca y modelo son obligatorios' });

        const sale = await Sale.findById(req.params.id);
        if (!sale) return res.status(404).json({ error: 'Sale not found' });

        const user = req.user?.username || 'Admin';

        // Create the ghost vehicle
        const newVehicle = new Car({
            brand,
            name,
            plateOrVin: plateOrVin || '',
            year: new Date().getFullYear(),
            km: 0,
            fuel: 'Nafta',
            condition: 'Usado',
            price: sale.totalAmount || 0,
            currency: sale.currency || 'USD',
            status: 'Vendido',
            notes: `Vehículo creado manualmente desde la venta ${sale._id}`,
            auditLog: [{
                action: 'CREACION_MANUAL_DESDE_VENTA',
                details: `Creado al vuelo desde la venta ${sale._id}`,
                user: user,
                source: 'CRM_V2'
            }]
        });

        await newVehicle.save();

        const oldVehicle = sale.vehicleId ? sale.vehicleId.toString() : null;
        sale.vehicleId = newVehicle._id;
        sale.updatedBy = user;

        if (!sale.saleAuditLog) sale.saleAuditLog = [];
        sale.saleAuditLog.push({
            action: 'VEHICULO_CREADO_Y_VINCULADO',
            field: 'vehicleId',
            oldValue: oldVehicle,
            newValue: newVehicle._id.toString(),
            details: `Vehículo creado manualmente y vinculado: ${newVehicle.brand} ${newVehicle.name}`,
            user: user,
            source: 'CRM_V2'
        });

        await logAudit({
            req,
            action: 'VENTA_VEHICULO_CREADO_VINCULADO',
            module: 'ventas',
            entityType: 'Sale',
            entityId: sale._id,
            entityLabel: 'Venta',
            description: `Se creó y vinculó el vehículo ${newVehicle.brand} ${newVehicle.name} a la venta.`,
            metadata: { vehicleId: newVehicle._id, oldVehicle }
        });

        await sale.save();

        const populatedSale = await buildPopulatedSaleResponse(sale._id, req.user);
        res.json(populatedSale);
    } catch (error) {
        console.error('Error creating/linking vehicle to sale:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST backfill client from reservation
app.post('/api/admin/sales/:id/backfill-client-from-reservation', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const sale = await Sale.findById(req.params.id);
        if (!sale) return res.status(404).json({ error: 'Sale not found' });
        if (!sale.reservationId) return res.status(400).json({ error: 'La venta no proviene de una reserva' });

        const reservation = await Reservation.findById(sale.reservationId);
        if (!reservation) return res.status(404).json({ error: 'Reservation not found' });
        if (!reservation.clientId) return res.status(400).json({ error: 'La reserva origen no tiene cliente vinculado' });

        const user = req.user?.username || 'Admin';
        const oldClient = sale.clientId ? sale.clientId.toString() : null;

        sale.clientId = reservation.clientId;
        sale.updatedBy = user;

        if (!sale.saleAuditLog) sale.saleAuditLog = [];
        sale.saleAuditLog.push({
            action: 'BACKFILL_CLIENTE_RESERVA',
            field: 'clientId',
            oldValue: oldClient,
            newValue: reservation.clientId.toString(),
            details: `Cliente copiado autom├íticamente desde la reserva de origen`,
            user: user,
            source: 'CRM_V2'
        });

        await logAudit({
            req,
            action: 'VENTA_BACKFILL_CLIENTE',
            module: 'ventas',
            entityType: 'Sale',
            entityId: sale._id,
            entityLabel: 'Venta',
            description: `Se copi├│ el cliente de la reserva ${reservation._id} a la venta.`,
            metadata: { clientId: reservation.clientId, reservationId: reservation._id }
        });

        await sale.save();

        const populatedSale = await buildPopulatedSaleResponse(sale._id, req.user);
        res.json(populatedSale);
    } catch (error) {
        console.error('Error backfilling client from reservation:', error);
        res.status(500).json({ error: error.message });
    }
});

// DELETE sale
app.delete('/api/admin/sales/:id', authenticateToken, requirePermission(PERMISSIONS.VENTAS_CANCEL), async (req, res) => {
    try {
        await connectDB();
        const sale = await Sale.findById(req.params.id);

        if (!sale) {
            return res.status(404).json({ error: 'Venta no encontrada.' });
        }

        if (sale.status !== 'cancelada') {
            return res.status(400).json({ error: 'Solo se pueden eliminar ventas canceladas.' });
        }

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 60);
        await TrashRecord.create({
            entityType: 'Sale',
            entityId: sale._id,
            snapshot: sale.toObject(),
            deletedBy: req.user?.userId || req.user?.id || req.user?.username || 'System',
            expiresAt
        });

        await Sale.findByIdAndDelete(req.params.id);
        res.json({ message: 'Venta eliminada exitosamente.' });
    } catch (error) {
        console.error('Error deleting sale:', error);
        res.status(500).json({ error: 'Error interno al eliminar la venta.' });
    }
});

// PATCH cancel sale
app.patch('/api/admin/sales/:id/cancel', authenticateToken, requirePermission(PERMISSIONS.VENTAS_CANCEL), async (req, res) => {
    try {
        await connectDB();
        const { reason } = req.body;
        if (!reason || reason.trim() === '') {
            return res.status(400).json({ error: 'El motivo de anulaci├│n es obligatorio.' });
        }

        const sale = await Sale.findById(req.params.id);
        if (!sale) return res.status(404).json({ error: 'Sale not found' });

        if (sale.status === 'cancelada') {
            return res.status(400).json({ error: 'La venta ya se encuentra anulada.' });
        }

        const userRole = req.user?.role || 'solo_lectura';
        const user = req.user?.username || 'Admin';

        // Check for financial records to enforce permissions
        const transactions = await Transaction.find({ saleId: sale._id });
        const installments = await Installment.find({ saleId: sale._id });

        if (transactions.length > 0 || installments.length > 0) {
            if (!['owner', 'admin'].includes(userRole)) {
                return res.status(403).json({ error: 'La venta tiene movimientos o cuotas. Solo un administrador puede anularla.' });
            }
        } else {
            const perms = req.user?.permissions || [];
            if (!['owner', 'admin'].includes(userRole) && !perms.includes('ventas.cancel')) {
                return res.status(403).json({ error: 'No tienes permisos para anular ventas.' });
            }
        }

        sale.status = 'cancelada';
        sale.cancelledAt = new Date();
        sale.cancelledBy = user;
        sale.cancellationReason = reason;

        if (!sale.saleAuditLog) sale.saleAuditLog = [];
        sale.saleAuditLog.push({
            action: 'VENTA_ANULADA',
            field: 'status',
            oldValue: sale.status,
            newValue: 'cancelada',
            details: `Motivo: ${reason}`,
            user: user,
            source: 'CRM_V2'
        });

        await logAudit({
            req,
            action: 'VENTA_ANULADA',
            module: 'ventas',
            entityType: 'Sale',
            entityId: sale._id,
            entityLabel: 'Venta',
            description: `Se anul├│ la venta por motivo: ${reason}.`,
            metadata: { reason }
        });

        await sale.save();

        // Return updated sale
        const populatedSale = await buildPopulatedSaleResponse(sale._id, req.user);
        res.json(populatedSale);
    } catch (error) {
        console.error('Error cancelling sale:', error);
        res.status(500).json({ error: error.message });
    }
});

const invalidTradeIn = (message) => {
    const error = new Error(message);
    error.status = 400;
    throw error;
};

const calculateSaleTradeInAmounts = (sale, tradeIns = sale.tradeIns || []) => {
    const saleCurrency = sale.saleCurrency || 'ARS';
    if (!['ARS', 'USD'].includes(saleCurrency)) invalidTradeIn('Elegí ARS o USD como moneda de la venta.');
    const toSaleCurrency = (value, currency) => {
        const amount = Number(value ?? 0);
        if (!Number.isFinite(amount) || amount < 0) invalidTradeIn('Revisá los valores de toma y la seña aplicada.');
        if (!['ARS', 'USD'].includes(currency)) invalidTradeIn('Elegí ARS o USD como moneda de las permutas y la seña.');
        if (!amount || currency === saleCurrency) return amount;
        const rate = Number(sale.exchangeRate);
        if (!Number.isFinite(rate) || rate <= 0) {
            invalidTradeIn('Registrá la cotización ARS por USD en condiciones comerciales para aplicar permutas o seña en otra moneda.');
        }
        const converted = currency === 'USD' ? amount * rate : amount / rate;
        if (!Number.isFinite(converted)) invalidTradeIn('Revisá los valores de toma y la cotización de las permutas.');
        return converted;
    };
    const rawTradeInTotal = tradeIns.reduce((sum, item) => sum + toSaleCurrency(item.estimatedValue, item.currency || 'ARS'), 0);
    const appliedDeposit = toSaleCurrency(sale.depositAppliedAmount, sale.depositAppliedCurrency || saleCurrency);
    const price = Number(sale.salePrice ?? 0);
    if (!Number.isFinite(rawTradeInTotal) || !Number.isFinite(appliedDeposit) || !Number.isFinite(price) || price < 0) {
        invalidTradeIn('Revisá el precio de venta, los valores de toma y la cotización de las permutas.');
    }
    const tradeInTotalAmount = roundMoney(rawTradeInTotal);
    const balanceAfterTradeIn = roundMoney(price - appliedDeposit - tradeInTotalAmount);
    if (!Number.isFinite(tradeInTotalAmount) || !Number.isFinite(balanceAfterTradeIn)) {
        invalidTradeIn('Revisá los valores de toma y la cotización de las permutas.');
    }
    return { tradeInTotalAmount, balanceAfterTradeIn, appliedDeposit };
};

// PATCH update trade-ins for a sale
app.patch('/api/admin/sales/:id/trade-ins', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { tradeIns, paymentBreakdown, exchangeRate } = req.body;

        const sale = await Sale.findById(req.params.id);
        if (!sale) return res.status(404).json({ error: 'Sale not found' });

        const user = req.user?.username || 'Admin';

        // Solo permitir editar si no est├í cancelada
        if (sale.status === 'cancelada') {
            return res.status(400).json({ error: 'No se puede editar una venta anulada.' });
        }

        if (!Array.isArray(tradeIns)) {
            return res.status(400).json({ error: 'Enviá la lista de vehículos recibidos en permuta.' });
        }

        let nextExchangeRate = sale.exchangeRate;
        if (exchangeRate !== undefined) {
            const parsedRate = typeof exchangeRate === 'number' || typeof exchangeRate === 'string' ? parseDecimal(exchangeRate) : NaN;
            const normalizedRate = roundMoney(parsedRate);
            if (!Number.isFinite(parsedRate) || parsedRate <= 0 || !Number.isFinite(normalizedRate) || normalizedRate <= 0) {
                invalidTradeIn('Ingresá una cotización ARS por USD mayor a cero para el dólar tomado.');
            }
            nextExchangeRate = normalizedRate;
        }
        const previousExchangeRate = sale.exchangeRate;
        const valuationSnapshot = items => items.map(item => ({
            brand: item.brand, model: item.model, year: item.year,
            estimatedValue: item.estimatedValue, currency: item.currency
        }));
        const previousValuations = valuationSnapshot(sale.tradeIns);
        const existingById = new Map(sale.tradeIns.map(item => [String(item._id), item.toObject()]));
        const seenIds = new Set();
        const nextTradeIns = tradeIns.map((item, index) => {
            const label = `la permuta ${index + 1}`;
            if (!item || typeof item !== 'object' || Array.isArray(item)) invalidTradeIn(`Revisá los datos de ${label}.`);
            let existing;
            if (item._id !== undefined) {
                const id = String(item._id);
                existing = existingById.get(id);
                if (!existing || seenIds.has(id)) invalidTradeIn(`La identificación de ${label} no corresponde a esta venta o está repetida.`);
                seenIds.add(id);
            }
            const source = { ...existing, ...item };
            const brand = typeof source.brand === 'string' ? source.brand.trim() : '';
            const model = typeof source.model === 'string' ? source.model.trim() : '';
            const year = Number(source.year);
            if (!brand || !model || !Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() + 2) {
                invalidTradeIn(`Completá marca, modelo y año válido de ${label}.`);
            }
            const estimatedValue = Number(source.estimatedValue);
            if (source.estimatedValue === '' || source.estimatedValue === null || source.estimatedValue === undefined || !Number.isFinite(estimatedValue) || estimatedValue < 0) {
                invalidTradeIn(`Ingresá un valor de toma válido para ${label}.`);
            }
            const currency = source.currency || 'ARS';
            if (!['ARS', 'USD'].includes(currency)) invalidTradeIn(`Elegí ARS o USD como moneda de ${label}.`);
            for (const [key, name] of [['mileage', 'kilometraje'], ['debtAmount', 'importe de deuda']]) {
                if (source[key] !== undefined && source[key] !== null && source[key] !== '' && (!Number.isFinite(Number(source[key])) || Number(source[key]) < 0)) {
                    invalidTradeIn(`Ingresá un ${name} válido para ${label}.`);
                }
            }
            const normalized = normalizeTradeInVehicle({ ...source, brand, model, year, estimatedValue, currency });
            // Keep the identity used by buyer documents and stock links, including metadata
            // omitted by the compact commercial editor.
            for (const key of ['color', 'vin', 'engineNumber', 'ownerName', 'ownerDni']) {
                if (source[key] !== undefined) normalized[key] = source[key];
            }
            if (existing) {
                for (const key of ['_id', 'linkedStockCarId', 'enteredStockAt', 'receivedAt', 'receivedBy']) {
                    if (existing[key] !== undefined) normalized[key] = existing[key];
                    else delete normalized[key];
                }
                if (existing.linkedStockCarId) normalized.shouldEnterStock = existing.shouldEnterStock;
            } else {
                delete normalized.linkedStockCarId;
                delete normalized.enteredStockAt;
                normalized.receivedAt = new Date();
                normalized.receivedBy = user;
            }
            return normalized;
        });
        const { tradeInTotalAmount, balanceAfterTradeIn } = calculateSaleTradeInAmounts({ ...sale.toObject(), exchangeRate: nextExchangeRate }, nextTradeIns);
        sale.tradeIns = nextTradeIns;
        sale.exchangeRate = nextExchangeRate;
        sale.tradeInTotalAmount = tradeInTotalAmount;
        sale.balanceAfterTradeIn = balanceAfterTradeIn;
        if (paymentBreakdown !== undefined) sale.paymentBreakdown = paymentBreakdown;
        sale.updatedBy = user;

        if (!sale.saleAuditLog) sale.saleAuditLog = [];
        if (nextExchangeRate !== previousExchangeRate) {
            sale.saleAuditLog.push({
                action: 'COTIZACION_ACTUALIZADA', field: 'exchangeRate',
                oldValue: previousExchangeRate ?? null, newValue: nextExchangeRate,
                details: `Dólar tomado para las permutas: 1 USD = ${nextExchangeRate} ARS.`,
                user, source: 'CRM_V2'
            });
        }
        sale.saleAuditLog.push({
            action: 'VEHICULOS_RECIBIDOS_ACTUALIZADOS',
            field: 'tradeIns',
            oldValue: { tradeIns: previousValuations, exchangeRate: previousExchangeRate ?? null },
            newValue: { tradeIns: valuationSnapshot(nextTradeIns), exchangeRate: nextExchangeRate ?? null, tradeInTotalAmount, currency: sale.saleCurrency },
            details: `Se actualizaron los veh├¡culos recibidos en parte de pago. Valor total tomado: ${tradeInTotalAmount}`,
            user: user,
            source: 'CRM_V2'
        });

        // Persist the rate, original valuations, converted total and embedded audit in
        // one document write, after validating every vehicle and monetary field.
        await sale.validate();
        await sale.save();

        await logAudit({
            req,
            action: 'VEHICULOS_RECIBIDOS_ACTUALIZADOS',
            module: 'ventas',
            entityType: 'Sale',
            entityId: sale._id,
            entityLabel: 'Venta',
            description: `Se actualizaron los veh├¡culos en parte de pago de la venta ${sale._id}.`,
            metadata: { tradeInTotalAmount, currency: sale.saleCurrency, exchangeRate: nextExchangeRate ?? null,
                tradeIns: valuationSnapshot(nextTradeIns), count: tradeIns.length }
        });

        const populatedSale = await buildPopulatedSaleResponse(sale._id, req.user);
        res.json(populatedSale);
    } catch (error) {
        console.error('Error updating trade-ins:', error);
        res.status(error.status || (error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 500)).json({ error: error.message });
    }
});

const buildCarFromTradeIn = ({ sale, tradeIn, tradeInIndex }) => {
    const year = Number(tradeIn.year);
    const mileage = Number(tradeIn.mileage || 0);
    const estimatedValue = Number(tradeIn.estimatedValue || 0);
    const name = `${tradeIn.brand} ${tradeIn.model} ${tradeIn.version || ""} ${tradeIn.year || ""}`.trim();

    if (!name) throw new Error("El nombre del veh├¡culo generado qued├│ vac├¡o.");

    return {
        name,
        brand: tradeIn.brand,
        year: isNaN(year) ? new Date().getFullYear() : year,
        km: isNaN(mileage) ? 0 : mileage,
        fuel: 'Nafta', // Default allowed
        condition: 'Usado', // Default allowed
        price: isNaN(estimatedValue) ? 0 : estimatedValue,
        currency: tradeIn.currency === 'USD' ? 'U$S' : '$',
        status: 'Disponible',
        visibleEnWeb: false,
        plateOrVin: tradeIn.plate || '',
        purchasePrice: isNaN(estimatedValue) ? 0 : estimatedValue,
        purchaseCurrency: tradeIn.currency === 'USD' ? 'USD' : 'ARS',
        notes: `Veh├¡culo ingresado como parte de pago de venta ${sale._id}. \nEstado documental: ${tradeIn.documentationStatus}. \nObservaciones: ${tradeIn.conditionNotes || ''} ${tradeIn.mechanicalNotes || ''}`
    };
};

// POST create stock car from trade-in
app.post('/api/admin/sales/:id/trade-ins/:tradeInIndex/create-stock-car', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    let carPayload = null;
    try {
        await connectDB();
        const { id, tradeInIndex } = req.params;
        const index = parseInt(tradeInIndex, 10);

        const sale = await Sale.findById(id).populate('clientId', 'firstName fullName');
        if (!sale) return res.status(404).json({ error: 'Sale not found' });

        if (!sale.tradeIns || !sale.tradeIns[index]) {
            return res.status(404).json({ error: 'Veh├¡culo recibido no encontrado en ese ├¡ndice.' });
        }

        const tradeIn = sale.tradeIns[index];

        if (tradeIn.linkedStockCarId) {
            return res.status(400).json({ error: 'Este veh├¡culo ya ha sido ingresado al stock.' });
        }

        const user = req.user?.username || 'Admin';

        if (!tradeIn.brand || !tradeIn.model || !tradeIn.estimatedValue) {
            return res.status(400).json({ error: "Faltan datos obligatorios para ingresar el veh├¡culo al stock." });
        }

        // Crear nuevo Car en stock usando mapper seguro
        carPayload = buildCarFromTradeIn({ sale, tradeIn, tradeInIndex: index });
        carPayload.tradeInOrigin = {
            saleId: sale._id,
            tradeInId: tradeIn._id,
            value: Number(tradeIn.estimatedValue) || 0,
            currency: tradeIn.currency === 'USD' ? 'USD' : 'ARS',
            linkedAt: new Date(),
            linkedBy: user,
            source: 'sale_flow'
        };
        const newCar = new Car(carPayload);
        const savedCar = await newCar.save();

        // Actualizar el tradeIn en la venta de forma segura sin ownerDocument
        const now = new Date();
        await Sale.updateOne(
            { _id: sale._id },
            {
                $set: {
                    [`tradeIns.${index}.linkedStockCarId`]: savedCar._id,
                    [`tradeIns.${index}.shouldEnterStock`]: true,
                    [`tradeIns.${index}.enteredStockAt`]: now
                },
                $push: {
                    saleAuditLog: {
                        action: 'VEHICULO_RECIBIDO_INGRESADO_A_STOCK',
                        field: 'tradeIns',
                        details: `Veh├¡culo ${tradeIn.brand} ${tradeIn.model} ingresado a stock con ID ${savedCar._id}`,
                        user: user,
                        source: 'CRM_V2',
                        date: now
                    }
                }
            },
            { runValidators: false }
        );

        try {
            await logAudit({
                req,
                action: 'VEHICULO_RECIBIDO_INGRESADO_A_STOCK',
                module: 'ventas',
                entityType: 'Sale',
                entityId: sale._id,
                entityLabel: 'Venta',
                description: `Se ingres├│ el veh├¡culo recibido ${tradeIn.brand} ${tradeIn.model} al stock de AutoSporting.`,
                metadata: { stockCarId: savedCar._id, tradeInIndex: index }
            });
        } catch (auditErr) {
            console.error("Error logging audit for create-stock-car:", auditErr);
        }

        const populatedSale = await buildPopulatedSaleResponse(sale._id, req.user);

        res.json({ sale: populatedSale, car: savedCar });
    } catch (error) {
        console.error("Error creating stock car from trade-in:", {
            error: error.message,
            validationErrors: error.errors,
            payload: carPayload,
            saleId: req.params.id,
            tradeInIndex: req.params.tradeInIndex,
        });
        res.status(500).json({
            error: 'No se pudo ingresar el veh├¡culo al stock. Revis├í los datos del veh├¡culo recibido.',
            details: error.message
        });
    }
});

// PATCH update sale
app.patch('/api/admin/sales/:id', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (req.body.appendSaleExpense !== undefined) {
            const input = req.body.appendSaleExpense;
            const description = typeof input?.description === 'string' ? input.description.trim() : '';
            const amount = roundMoney(Number(input?.amount));
            if (!/^[0-9a-f]{24}$/.test(input?._id || '') || !description || !Number.isFinite(Number(input?.amount)) || amount <= 0 ||
                !['ARS', 'USD'].includes(input.currency) || !['agency', 'investor', 'shared'].includes(input.paidBy)) {
                return res.status(400).json({ message: 'Revisá el concepto, importe, moneda y quién paga el gasto.' });
            }
            const expenseId = new mongoose.Types.ObjectId(input._id);
            const scope = { _id: req.params.id, ...sellerScope(req.user), status: { $ne: 'cancelada' } };
            const expense = { _id: expenseId, description, amount, currency: input.currency, paidBy: input.paidBy, status: 'Pendiente' };
            const update = await Sale.updateOne({ ...scope, 'saleExpenses._id': { $ne: expenseId } }, {
                $push: {
                    saleExpenses: expense,
                    saleAuditLog: {
                        action: 'GASTO_AGREGADO', field: 'saleExpenses', newValue: expense,
                        details: 'Gasto agregado desde Condiciones Comerciales', user: req.user?.username || 'Admin', source: 'CRM_V2'
                    }
                }
            }, { runValidators: true });
            if (!update.matchedCount && !await Sale.exists({ ...scope, 'saleExpenses._id': expenseId })) {
                return res.status(404).json({ message: 'La venta no está disponible para agregar gastos.' });
            }
            return res.json(await buildPopulatedSaleResponse(req.params.id, req.user));
        }

        const {
            status,
            paymentMethod,
            salePrice,
            saleCurrency,
            depositAppliedAmount,
            depositAppliedCurrency,
            notes,
            documentationChecklist,
            deliveryChecklist,
            documentationStatus,
            deliveryStatus,
            estimatedDeliveryDate,
            actualDeliveryDate,
            postSaleStatus,
            postSaleChecklist,
            postSaleNotes,
            satisfactionRating,
            commissionSettings,
            saleExpenses,
            financingDetails,
            syncInstallmentPlan,
            exchangeRate
        } = req.body;

        const sale = await Sale.findById(req.params.id);
        if (!sale) return res.status(404).json({ message: 'Sale not found' });

        const user = req.user?.username || 'Admin';
        const oldStatus = sale.status;
        if (oldStatus === 'cancelada' && status !== undefined && status !== 'cancelada') {
            return res.status(409).json({ message: 'Una venta anulada no puede reactivarse. Creá una nueva operación para volver a validar la unidad.', code: 'SALE_CANCELLED' });
        }

        const tradeInTermKeys = ['salePrice', 'saleCurrency', 'exchangeRate', 'depositAppliedAmount', 'depositAppliedCurrency'];
        const previousTradeInTerms = Object.fromEntries(tradeInTermKeys.map(key => [key, sale[key]]));
        const candidateTradeInTerms = {
            ...sale.toObject(),
            ...(salePrice !== undefined && { salePrice: Number(salePrice) }),
            ...(saleCurrency !== undefined && { saleCurrency }),
            ...(depositAppliedAmount !== undefined && { depositAppliedAmount: Number(depositAppliedAmount) }),
            ...(depositAppliedCurrency !== undefined && { depositAppliedCurrency }),
            ...(exchangeRate !== undefined && { exchangeRate: exchangeRate === '' || exchangeRate === null ? undefined : roundMoney(parseDecimal(exchangeRate)) })
        };
        const tradeInTermsChanged = terms => tradeInTermKeys.some(key => (terms[key] ?? null) !== (previousTradeInTerms[key] ?? null));
        // Validate future currencies and exchange rate before assignments, audit writes or
        // installment synchronization. The financing branch resolves the final price below.
        const validatedTradeInAmounts = tradeInTermsChanged(candidateTradeInTerms) || financingDetails?.hasFinancing
            ? calculateSaleTradeInAmounts(candidateTradeInTerms)
            : null;
        const wasFinanced = Boolean(sale.financingDetails?.hasFinancing) || String(sale.paymentMethod || '').toLowerCase() === 'financiado';
        let hasChanges = false;
        const updateTradeInAmounts = () => {
            if (!tradeInTermsChanged(sale)) return;
            const amounts = validatedTradeInAmounts || calculateSaleTradeInAmounts(sale);
            const finalPrice = Number(sale.salePrice);
            const balance = roundMoney(finalPrice - amounts.appliedDeposit - amounts.tradeInTotalAmount);
            if (!Number.isFinite(finalPrice) || finalPrice < 0 || !Number.isFinite(balance)) {
                invalidTradeIn('Revisá el precio final de la operación y los valores aplicados.');
            }
            sale.tradeInTotalAmount = amounts.tradeInTotalAmount;
            sale.balanceAfterTradeIn = balance;
            hasChanges = true;
        };

        if (exchangeRate !== undefined) {
            const parsedRate = exchangeRate === '' || exchangeRate === null ? undefined : parseDecimal(exchangeRate);
            if (parsedRate !== undefined && (!Number.isFinite(parsedRate) || parsedRate <= 0)) {
                return res.status(400).json({ message: 'La cotización USD/ARS debe ser mayor a cero.', code: 'EXCHANGE_RATE_INVALID' });
            }
            const nextRate = parsedRate !== undefined ? roundMoney(parsedRate) : undefined;
            if ((sale.exchangeRate ?? undefined) !== nextRate) {
                sale.saleAuditLog.push({
                    action: 'COTIZACION_ACTUALIZADA',
                    field: 'exchangeRate',
                    oldValue: sale.exchangeRate ?? null,
                    newValue: nextRate ?? null,
                    details: nextRate
                        ? `Cotización USD/ARS registrada en la venta: ${nextRate}`
                        : 'Cotización USD/ARS quitada de la venta',
                    user,
                    source: 'CRM_V2'
                });
                sale.exchangeRate = nextRate;
                hasChanges = true;
            }
        }

        if (req.body.assignedTo !== undefined) {
            let oldAssigned = sale.assignedTo ? sale.assignedTo.toString() : null;
            let newAssigned = req.body.assignedTo === "" ? null : req.body.assignedTo;
            if (oldAssigned !== newAssigned) {
                sale.assignedTo = newAssigned;
                sale.assignedAt = new Date();
                hasChanges = true;

                await logAudit({
                    req,
                    action: newAssigned ? 'RESPONSABLE_ASIGNADO' : 'RESPONSABLE_REMOVIDO',
                    module: 'ventas',
                    entityType: 'Sale',
                    entityId: sale._id,
                    entityLabel: 'Venta',
                    description: `Se reasign├│ la venta.`,
                    metadata: { oldAssigned, newAssigned }
                });
            }
        }

        if (paymentMethod !== undefined && paymentMethod !== sale.paymentMethod) {
            sale.saleAuditLog.push({
                action: 'METODO_PAGO_ACTUALIZADO',
                field: 'paymentMethod',
                oldValue: sale.paymentMethod,
                newValue: paymentMethod,
                details: `Método de pago actualizado a ${paymentMethod}`,
                user: user,
                source: 'CRM_V2'
            });
            sale.paymentMethod = paymentMethod;
            hasChanges = true;
        }

        if (salePrice !== undefined && Number(salePrice) !== Number(sale.salePrice || 0)) {
            sale.saleAuditLog.push({
                action: 'PRECIO_VENTA_ACTUALIZADO',
                field: 'salePrice',
                oldValue: sale.salePrice,
                newValue: Number(salePrice),
                details: `Precio de venta actualizado de ${sale.salePrice || 0} a ${salePrice}`,
                user: user,
                source: 'CRM_V2'
            });
            sale.salePrice = Number(salePrice);
            hasChanges = true;
        }

        if (saleCurrency !== undefined && saleCurrency !== sale.saleCurrency) {
            sale.saleCurrency = saleCurrency;
            hasChanges = true;
        }

        if (depositAppliedAmount !== undefined && Number(depositAppliedAmount) !== Number(sale.depositAppliedAmount || 0)) {
            sale.saleAuditLog.push({
                action: 'SENA_ACTUALIZADA',
                field: 'depositAppliedAmount',
                oldValue: sale.depositAppliedAmount,
                newValue: Number(depositAppliedAmount),
                details: `Se├▒a aplicada actualizada de ${sale.depositAppliedAmount || 0} a ${depositAppliedAmount}`,
                user: user,
                source: 'CRM_V2'
            });
            sale.depositAppliedAmount = Number(depositAppliedAmount);
            hasChanges = true;
        }

        if (depositAppliedCurrency !== undefined && depositAppliedCurrency !== sale.depositAppliedCurrency) {
            sale.depositAppliedCurrency = depositAppliedCurrency;
            hasChanges = true;
        }

        // Comisión: se valida acá y se aplica/recalcula después de resolver el precio final (ver más abajo).
        let commissionInput = null;
        if (commissionSettings !== undefined && commissionSettings !== null) {
            const requestedMode = commissionSettings.mode === 'percent' ? 'percent' : 'fixed';
            if (requestedMode === 'percent') {
                const check = validateCommissionPercent(commissionSettings.percent);
                if (!check.ok) return res.status(400).json({ message: check.message, code: 'COMMISSION_INVALID' });
                commissionInput = { mode: 'percent', percent: check.value };
            } else {
                const fixedAmount = parseDecimal(commissionSettings.extraAmount ?? 0);
                if (!Number.isFinite(fixedAmount) || fixedAmount < 0) {
                    return res.status(400).json({ message: 'El importe de la comisión no puede ser negativo.', code: 'COMMISSION_INVALID' });
                }
                commissionInput = { mode: 'fixed', extraAmount: roundMoney(fixedAmount) };
            }
            if (['ARS', 'USD'].includes(commissionSettings.extraCurrency)) {
                commissionInput.extraCurrency = commissionSettings.extraCurrency;
            }
        }

        if (saleExpenses !== undefined) {
            sale.saleExpenses = saleExpenses;
            hasChanges = true;
            sale.saleAuditLog.push({
                action: 'GASTOS_ACTUALIZADOS',
                field: 'saleExpenses',
                oldValue: null,
                newValue: saleExpenses,
                details: 'Gastos de venta actualizados',
                user: user,
                source: 'CRM_V2'
            });
        }

        if (notes !== undefined && notes !== sale.notes) {
            sale.saleAuditLog.push({
                action: 'NOTAS_ACTUALIZADAS',
                field: 'notes',
                oldValue: sale.notes,
                newValue: notes,
                details: 'Notas comerciales actualizadas',
                user: user,
                source: 'CRM_V2'
            });
            sale.notes = notes;
            hasChanges = true;
        }

        if (financingDetails !== undefined) {
            if (financingDetails && financingDetails.hasFinancing) {
                const cashPrice = Number(financingDetails.cashPrice);
                const downPayment = Number(financingDetails.downPayment || 0);
                const installmentsCount = Number(financingDetails.installmentsCount || 0);
                const calculationMode = financingDetails.calculationMode === 'by_installment' ? 'by_installment' : 'by_rate';
                const customInstallmentAmount = Number(financingDetails.customInstallmentAmount || financingDetails.installmentAmount || 0);
                let interestRate = Number(financingDetails.interestRate || 0);

                if (isNaN(cashPrice) || cashPrice <= 0) {
                    return res.status(400).json({ message: 'El precio al contado debe ser mayor que cero.' });
                }
                if (isNaN(downPayment) || downPayment < 0 || downPayment > cashPrice) {
                    return res.status(400).json({ message: 'La entrega inicial debe estar entre cero y el precio al contado.' });
                }

                const financedBalance = Math.max(0, cashPrice - downPayment);
                const planActive = financedBalance > 0;
                if (planActive) {
                    if (![3, 6, 12, 18, 24].includes(installmentsCount)) {
                        return res.status(400).json({ message: 'La cantidad de cuotas debe ser 3, 6, 12, 18 o 24 cuando exista saldo financiado.' });
                    }
                }

                // Cálculos según modo: por cuota pactada o por porcentaje
                let interestAmount = 0;
                let totalFinancedWithInterest = 0;
                let installmentAmount = 0;
                let lastInstallmentAmount = 0;
                let roundingAdjustment = 0;

                if (planActive && calculationMode === 'by_installment' && customInstallmentAmount > 0) {
                    installmentAmount = customInstallmentAmount;
                    lastInstallmentAmount = customInstallmentAmount;
                    totalFinancedWithInterest = customInstallmentAmount * installmentsCount;
                    if (totalFinancedWithInterest < financedBalance) {
                        return res.status(400).json({ message: 'El total de las cuotas no puede ser menor al saldo financiado.' });
                    }
                    interestAmount = Math.max(0, totalFinancedWithInterest - financedBalance);
                    interestRate = financedBalance > 0 ? Number(((interestAmount / financedBalance) * 100).toFixed(2)) : 0;
                    roundingAdjustment = 0;
                } else {
                    if (isNaN(interestRate) || interestRate < 0) {
                        return res.status(400).json({ message: 'El interés total del plan no puede ser negativo.' });
                    }
                    interestAmount = (financedBalance * interestRate) / 100;
                    totalFinancedWithInterest = financedBalance + interestAmount;
                    if (installmentsCount > 0 && totalFinancedWithInterest > 0) {
                        const baseInst = Math.floor(totalFinancedWithInterest / installmentsCount);
                        roundingAdjustment = totalFinancedWithInterest - (baseInst * installmentsCount);
                        installmentAmount = baseInst;
                        lastInstallmentAmount = baseInst + roundingAdjustment;
                    }
                }

                const totalOperationPrice = downPayment + totalFinancedWithInterest;

                // Verificar si ya existen pagos registrados para impedir modificaciones silenciosas
                const existingInstallments = await Installment.find({ 
                    saleId: sale._id, 
                    status: { $ne: 'anulada' } 
                });
                const hasPaidInstallments = existingInstallments.some(inst => 
                    (inst.paidAmount && inst.paidAmount > 0) || 
                    ['pagada', 'parcial', 'pagada_manual'].includes(inst.status)
                );

                if (hasPaidInstallments) {
                    const prevFin = sale.financingDetails || {};
                    const termsChanged = 
                        Number(prevFin.cashPrice) !== cashPrice ||
                        Number(prevFin.downPayment) !== downPayment ||
                        Number(prevFin.installmentAmount || 0) !== installmentAmount ||
                        Number(prevFin.installmentsCount || 0) !== (planActive ? installmentsCount : 0);

                    if (termsChanged) {
                        return res.status(400).json({ 
                            message: 'No se pueden modificar las condiciones de financiación porque ya existen cuotas con pagos registrados. Anulá o regularizá los cobros antes de alterar el plan.' 
                        });
                    }
                }

                sale.financingDetails = {
                    hasFinancing: true,
                    cashPrice,
                    downPayment,
                    installmentsCount: planActive ? installmentsCount : undefined,
                    interestRate,
                    financedBalance,
                    interestAmount,
                    totalFinancedWithInterest,
                    installmentAmount,
                    lastInstallmentAmount,
                    totalOperationPrice,
                    roundingAdjustment,
                    includesDeposit: Boolean(financingDetails.includesDeposit),
                    calculationMode,
                    customInstallmentAmount: calculationMode === 'by_installment' ? installmentAmount : undefined
                };

                // Actualizar precio de venta al total de la operación y plazo
                sale.salePrice = totalOperationPrice;
                sale.installmentsCount = planActive ? installmentsCount : 0;
                updateTradeInAmounts();

                sale.saleAuditLog.push({
                    action: 'FINANCIACION_ACTUALIZADA',
                    field: 'financingDetails',
                    newValue: sale.financingDetails,
                    details: `Financiación actualizada: ${installmentsCount} cuotas de ${installmentAmount} (última: ${lastInstallmentAmount}). Total financiado: ${totalFinancedWithInterest}. Operación: ${totalOperationPrice}.`,
                    user: user,
                    source: 'CRM_V2'
                });
                hasChanges = true;

                // Sincronizar cuotas en el módulo operativo si fue solicitado y no hay pagos registrados
                if (syncInstallmentPlan && !hasPaidInstallments && installmentsCount > 0 && totalFinancedWithInterest > 0) {
                    await Installment.deleteMany({
                        saleId: sale._id,
                        status: { $in: ['pendiente', 'vencida'] },
                        paidAmount: { $lte: 0 }
                    });

                    const newInsts = [];
                    const startDate = new Date();
                    startDate.setMonth(startDate.getMonth() + 1);

                    const cleanClientId = sale.clientId?._id || sale.clientId;
                    const cleanVehicleId = sale.vehicleId?._id || sale.vehicleId;

                    for (let i = 0; i < installmentsCount; i++) {
                        const dueDate = new Date(startDate);
                        dueDate.setMonth(dueDate.getMonth() + i);
                        const isLast = i === installmentsCount - 1;
                        const amount = isLast ? lastInstallmentAmount : installmentAmount;

                        newInsts.push(new Installment({
                            saleId: sale._id,
                            ...(cleanClientId && { clientId: cleanClientId }),
                            ...(cleanVehicleId && { vehicleId: cleanVehicleId }),
                            installmentNumber: i + 1,
                            dueDate,
                            amount,
                            currency: sale.saleCurrency || 'ARS',
                            status: 'pendiente',
                            notes: `Cuota ${i + 1} de ${installmentsCount} pactada en condiciones comerciales. Total operación: ${totalOperationPrice}`,
                            createdBy: user,
                            installmentAuditLog: [{
                                action: 'PLAN_GENERADO',
                                details: `Cuota ${i + 1} sincronizada desde Condiciones Comerciales.`,
                                user: user
                            }]
                        }));
                    }
                    if (newInsts.length > 0) {
                        await Installment.insertMany(newInsts);
                    }
                }
            } else if (financingDetails === null || financingDetails.hasFinancing === false) {
                // Venta sin financiación: no se exigen ni se guardan datos de cuotas.
                // Las cuotas existentes nunca se borran automáticamente.
                const existingInstallments = await Installment.find({
                    saleId: sale._id,
                    status: { $ne: 'anulada' }
                }).lean();
                const hasPaidInstallments = existingInstallments.some(inst =>
                    (inst.paidAmount && inst.paidAmount > 0) ||
                    ['pagada', 'parcial', 'pagada_manual'].includes(inst.status)
                );
                if (wasFinanced && existingInstallments.length > 0) {
                    const hasPayments = hasPaidInstallments;
                    return res.status(409).json({
                        message: hasPayments
                            ? 'No se puede pasar la venta a contado: tiene cuotas con cobros registrados. Anulá o regularizá esos cobros primero; no se borró ningún dato.'
                            : `No se puede pasar la venta a contado: tiene ${existingInstallments.length} cuota(s) activa(s) todavía exigibles. Cancelá el plan de cuotas desde Condiciones Comerciales (con vista previa) y después cambiá a contado; no se borró ningún dato.`,
                        code: hasPayments ? 'SALE_HAS_PAID_INSTALLMENTS' : 'SALE_HAS_ACTIVE_INSTALLMENT_PLAN',
                        activeInstallments: existingInstallments.length
                    });
                }
                sale.financingDetails = { hasFinancing: false };
                sale.installmentsCount = 0;
                sale.saleAuditLog.push({
                    action: 'FINANCIACION_DESACTIVADA',
                    field: 'financingDetails',
                    details: 'Financiación desactivada en condiciones comerciales.',
                    user: user,
                    source: 'CRM_V2'
                });
                hasChanges = true;
            }
        }

        updateTradeInAmounts();

        // ===== COMISIÓN (después de resolver precio y financiación) =====
        {
            const currentCs = sale.toObject().commissionSettings || {};
            const targetMode = commissionInput ? commissionInput.mode : (currentCs.mode === 'percent' ? 'percent' : null);
            if (targetMode) {
                const nextCs = { ...currentCs };
                if (commissionInput?.extraCurrency) nextCs.extraCurrency = commissionInput.extraCurrency;
                nextCs.isManual = true;
                if (targetMode === 'percent') {
                    const percent = commissionInput ? commissionInput.percent : currentCs.percent;
                    const base = Number(sale.salePrice) || 0; // precio total pactado (en financiadas: entrega + cuotas con interés)
                    nextCs.mode = 'percent';
                    nextCs.percent = percent;
                    nextCs.base = base;
                    nextCs.baseCurrency = sale.saleCurrency;
                    nextCs.extraCurrency = sale.saleCurrency;
                    nextCs.extraAmount = computeCommissionAmount(base, percent);
                } else {
                    nextCs.mode = 'fixed';
                    nextCs.percent = undefined;
                    nextCs.base = undefined;
                    nextCs.baseCurrency = undefined;
                    nextCs.extraAmount = commissionInput.extraAmount;
                }
                const changed = ['mode', 'percent', 'base', 'baseCurrency', 'extraAmount', 'extraCurrency']
                    .some((k) => (nextCs[k] ?? null) !== (currentCs[k] ?? null));
                if (changed) {
                    sale.commissionSettings = nextCs;
                    sale.saleAuditLog.push({
                        action: 'COMISION_ACTUALIZADA',
                        field: 'commissionSettings',
                        oldValue: { mode: currentCs.mode || 'fixed', percent: currentCs.percent, base: currentCs.base, extraAmount: currentCs.extraAmount, extraCurrency: currentCs.extraCurrency },
                        newValue: { mode: nextCs.mode, percent: nextCs.percent, base: nextCs.base, extraAmount: nextCs.extraAmount, extraCurrency: nextCs.extraCurrency },
                        details: nextCs.mode === 'percent'
                            ? `Comisión ${nextCs.percent}% sobre ${nextCs.base} ${nextCs.baseCurrency} = ${nextCs.extraAmount} (calculada por el servidor). Pendiente de pago: no genera egreso.`
                            : `Comisión fija actualizada a ${nextCs.extraAmount} ${nextCs.extraCurrency}. Pendiente de pago: no genera egreso.`,
                        user: user,
                        source: 'CRM_V2'
                    });
                    hasChanges = true;
                }
            }
        }

        if (documentationStatus !== undefined && documentationStatus !== sale.documentationStatus) {
            sale.saleAuditLog.push({
                action: 'DOCUMENTACION_ESTADO',
                field: 'documentationStatus',
                oldValue: sale.documentationStatus,
                newValue: documentationStatus,
                details: `Estado de documentaci├│n actualizado a ${documentationStatus}`,
                user: user,
                source: 'CRM_V2'
            });
            sale.documentationStatus = documentationStatus;
            hasChanges = true;
        }

        if (deliveryStatus !== undefined && deliveryStatus !== sale.deliveryStatus) {
            sale.saleAuditLog.push({
                action: 'ENTREGA_ESTADO',
                field: 'deliveryStatus',
                oldValue: sale.deliveryStatus,
                newValue: deliveryStatus,
                details: `Estado de entrega actualizado a ${deliveryStatus}`,
                user: user,
                source: 'CRM_V2'
            });
            sale.deliveryStatus = deliveryStatus;

            if (deliveryStatus === 'entregado' && !sale.actualDeliveryDate) {
                sale.actualDeliveryDate = new Date();
                sale.saleAuditLog.push({
                    action: 'ENTREGA_FECHA_REAL',
                    field: 'actualDeliveryDate',
                    oldValue: null,
                    newValue: sale.actualDeliveryDate,
                    details: `Fecha de entrega asignada autom├íticamente al marcar como entregado`,
                    user: user,
                    source: 'CRM_V2'
                });
            }
            hasChanges = true;
        }

        if (documentationChecklist !== undefined) {
            sale.documentationChecklist = documentationChecklist;
            sale.saleAuditLog.push({
                action: 'CHECKLIST_DOCUMENTACION',
                field: 'documentationChecklist',
                details: 'Checklist de documentaci├│n actualizado',
                user: user,
                source: 'CRM_V2'
            });
            hasChanges = true;
        }

        if (deliveryChecklist !== undefined) {
            sale.deliveryChecklist = deliveryChecklist;
            sale.saleAuditLog.push({
                action: 'CHECKLIST_ENTREGA',
                field: 'deliveryChecklist',
                details: 'Checklist de entrega actualizado',
                user: user,
                source: 'CRM_V2'
            });
            hasChanges = true;
        }

        if (estimatedDeliveryDate !== undefined && new Date(estimatedDeliveryDate).getTime() !== new Date(sale.estimatedDeliveryDate).getTime()) {
            sale.saleAuditLog.push({
                action: 'ESTIMATED_DELIVERY_DATE_UPDATED',
                field: 'estimatedDeliveryDate',
                oldValue: sale.estimatedDeliveryDate,
                newValue: estimatedDeliveryDate,
                details: 'Fecha estimada de entrega actualizada',
                user: user,
                source: 'CRM_V2'
            });
            sale.estimatedDeliveryDate = estimatedDeliveryDate;
            hasChanges = true;
        }

        if (actualDeliveryDate !== undefined && new Date(actualDeliveryDate).getTime() !== new Date(sale.actualDeliveryDate).getTime()) {
            sale.saleAuditLog.push({
                action: 'ACTUAL_DELIVERY_DATE_UPDATED',
                field: 'actualDeliveryDate',
                oldValue: sale.actualDeliveryDate,
                newValue: actualDeliveryDate,
                details: 'Fecha real de entrega actualizada',
                user: user,
                source: 'CRM_V2'
            });
            sale.actualDeliveryDate = actualDeliveryDate;
            hasChanges = true;
        }

        // POSTVENTA
        if (postSaleStatus !== undefined && postSaleStatus !== sale.postSaleStatus) {
            sale.saleAuditLog.push({
                action: 'POSTVENTA_ESTADO',
                field: 'postSaleStatus',
                oldValue: sale.postSaleStatus,
                newValue: postSaleStatus,
                details: `Estado de postventa actualizado a ${postSaleStatus}`,
                user: user,
                source: 'CRM_V2'
            });
            sale.postSaleStatus = postSaleStatus;
            hasChanges = true;
        }

        if (postSaleChecklist !== undefined) {
            // merge con el existente si hace falta, o sobrescribir todo el objeto
            sale.postSaleChecklist = { ...sale.postSaleChecklist, ...postSaleChecklist };
            sale.saleAuditLog.push({
                action: 'CHECKLIST_POSTVENTA',
                field: 'postSaleChecklist',
                details: 'Checklist de postventa actualizado',
                user: user,
                source: 'CRM_V2'
            });
            hasChanges = true;
        }

        if (postSaleNotes !== undefined && postSaleNotes !== sale.postSaleNotes) {
            sale.saleAuditLog.push({
                action: 'POSTVENTA_NOTAS',
                field: 'postSaleNotes',
                oldValue: sale.postSaleNotes,
                newValue: postSaleNotes,
                details: 'Notas de postventa actualizadas',
                user: user,
                source: 'CRM_V2'
            });
            sale.postSaleNotes = postSaleNotes;
            hasChanges = true;
        }

        if (satisfactionRating !== undefined && satisfactionRating !== sale.satisfactionRating) {
            sale.saleAuditLog.push({
                action: 'SATISFACCION_ACTUALIZADA',
                field: 'satisfactionRating',
                oldValue: sale.satisfactionRating,
                newValue: satisfactionRating,
                details: `Nivel de satisfacci├│n actualizado a ${satisfactionRating}`,
                user: user,
                source: 'CRM_V2'
            });
            sale.satisfactionRating = satisfactionRating;
            hasChanges = true;
        }

        if (status !== undefined && status !== oldStatus) {
            if (!['borrador', 'confirmada', 'pendiente_entrega', 'entregada', 'cancelada'].includes(status)) {
                return res.status(400).json({ message: 'Invalid status' });
            }

            sale.status = status;
            hasChanges = true;

            sale.saleAuditLog.push({
                action: 'CAMBIO_ESTADO',
                field: 'status',
                oldValue: oldStatus,
                newValue: status,
                details: `Estado de venta actualizado a ${status}`,
                user: user,
                source: 'CRM_V2'
            });
        }

        if (hasChanges) {
            sale.updatedBy = user;
            const updatedSale = await sale.save();

            await logAudit({
                req,
                action: 'VENTA_EDITADA',
                module: 'ventas',
                entityType: 'Sale',
                entityId: updatedSale._id,
                entityLabel: `Venta ID: ${updatedSale._id}`,
                description: `Se actualiz├│ la venta (estado: ${updatedSale.status}, documentacion: ${updatedSale.documentationStatus}, entrega: ${updatedSale.deliveryStatus}, postventa: ${updatedSale.postSaleStatus}).`,
                metadata: { status: updatedSale.status }
            });
        }

        const populatedSale = await buildPopulatedSaleResponse(sale._id, req.user);
        res.json(populatedSale);
    } catch (error) {
        console.error('Error updating sale:', error);
        if (error?.name === 'ValidationError') {
            const details = Object.values(error.errors || {}).map((e) => e.message).filter(Boolean);
            return res.status(400).json({
                message: `No se pudo guardar la venta: ${details.join(' ') || 'hay datos inválidos.'} Revisá los datos ingresados; no se perdió nada de lo cargado.`,
                code: 'SALE_VALIDATION_FAILED'
            });
        }
        res.status(400).json({ message: error.message });
    }
});

// --- CANCELACIÓN EXPLÍCITA DEL PLAN DE CUOTAS (previo a pasar una venta a contado) ---
const summarizeInstallmentPlan = async (saleId) => {
    const active = await Installment.find({ saleId, status: { $ne: 'anulada' } }).sort({ installmentNumber: 1 }).lean();
    const isPaid = (i) => (i.paidAmount && i.paidAmount > 0) || ['pagada', 'parcial', 'pagada_manual'].includes(i.status);
    const withPayments = active.filter(isPaid);
    const cancellable = active.filter((i) => !isPaid(i));
    const totalsByCurrency = {};
    for (const i of cancellable) {
        totalsByCurrency[i.currency] = roundMoney((totalsByCurrency[i.currency] || 0) + (Number(i.amount) || 0));
    }
    return {
        activeCount: active.length,
        withPaymentsCount: withPayments.length,
        blocked: withPayments.length > 0,
        blockedReason: withPayments.length > 0
            ? 'El plan tiene cuotas con cobros o regularizadas. Anulá o revertí esos cobros antes de cancelar el plan.'
            : null,
        cancellable: cancellable.map((i) => ({
            _id: i._id, installmentNumber: i.installmentNumber, dueDate: i.dueDate,
            amount: i.amount, currency: i.currency, status: i.status
        })),
        totalsByCurrency
    };
};

app.get('/api/admin/sales/:id/installment-plan/cancel-preview', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const sale = await Sale.findById(req.params.id).select('_id').lean();
        if (!sale) return res.status(404).json({ message: 'Venta no encontrada' });
        res.json(await summarizeInstallmentPlan(sale._id));
    } catch (error) {
        console.error('cancel-preview error:', error);
        res.status(500).json({ message: 'No se pudo generar la vista previa de la cancelación del plan.' });
    }
});

app.post('/api/admin/sales/:id/installment-plan/cancel', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { reason, installmentIds, confirm } = req.body || {};
        if (confirm !== true) return res.status(400).json({ message: 'Falta la confirmación explícita de la cancelación.' });
        if (typeof reason !== 'string' || reason.trim().length < 5) {
            return res.status(400).json({ message: 'Indicá el motivo de la cancelación del plan (mínimo 5 caracteres).' });
        }
        const sale = await Sale.findById(req.params.id);
        if (!sale) return res.status(404).json({ message: 'Venta no encontrada' });

        const plan = await summarizeInstallmentPlan(sale._id);
        if (plan.blocked) return res.status(409).json({ message: plan.blockedReason, code: 'PLAN_HAS_PAYMENTS' });
        if (plan.cancellable.length === 0) return res.status(409).json({ message: 'La venta no tiene cuotas activas para cancelar.', code: 'PLAN_NOT_ACTIVE' });

        const current = plan.cancellable.map((i) => String(i._id)).sort();
        const expected = Array.isArray(installmentIds) ? installmentIds.map(String).sort() : [];
        if (current.length !== expected.length || current.some((id, idx) => id !== expected[idx])) {
            return res.status(409).json({ message: 'El plan cambió desde la vista previa. Volvé a revisarlo antes de confirmar.', code: 'PLAN_CHANGED' });
        }

        const user = req.user?.username || 'Admin';
        const note = reason.trim();
        const cancelledAt = new Date();
        for (const id of current) {
            const inst = await Installment.findById(id);
            if (!inst || inst.status === 'anulada' || (inst.paidAmount || 0) > 0) continue;
            inst.status = 'anulada';
            inst.updatedBy = user;
            inst.installmentAuditLog.push({ action: 'CUOTA_ANULADA', user, date: cancelledAt, details: `Plan de cuotas cancelado: ${note}` });
            await inst.save();
        }

        sale.saleAuditLog.push({
            action: 'PLAN_CUOTAS_CANCELADO',
            field: 'installments',
            oldValue: plan.cancellable.map((i) => ({ n: i.installmentNumber, amount: i.amount, currency: i.currency, status: i.status })),
            newValue: 'anulada',
            details: `Plan de cuotas cancelado (${plan.cancellable.length} cuota/s anuladas, no borradas). Motivo: ${note}`,
            user,
            source: 'CRM_V2'
        });
        sale.updatedBy = user;
        await sale.save();

        await logAudit({
            req,
            action: 'PLAN_CUOTAS_CANCELADO',
            module: 'ventas',
            entityType: 'Sale',
            entityId: sale._id,
            entityLabel: `Venta ID: ${sale._id}`,
            description: `Se canceló el plan de cuotas (${plan.cancellable.length} cuotas). Motivo: ${note}`,
            metadata: { installmentIds: current, totalsByCurrency: plan.totalsByCurrency }
        });

        res.json({ ok: true, cancelled: plan.cancellable.length, totalsByCurrency: plan.totalsByCurrency });
    } catch (error) {
        console.error('cancel installment plan error:', error);
        res.status(500).json({ message: 'No se pudo cancelar el plan de cuotas.' });
    }
});

// --- CADENAS DE PERMUTAS (vehículos recibidos en parte de pago) ---
app.post('/api/admin/cars/:id/link-trade-in', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { saleId, tradeInId, value, currency, confirm } = req.body || {};
        if (confirm !== true) return res.status(400).json({ message: 'Confirmá el vínculo para continuar.' });
        const takenValue = parseDecimal(value);
        if (!Number.isFinite(takenValue) || takenValue < 0) {
            return res.status(400).json({ message: 'Ingresá el valor de toma acordado del vehículo.' });
        }
        if (!['ARS', 'USD'].includes(currency)) return res.status(400).json({ message: 'Indicá la moneda del valor de toma.' });
        if (!mongoose.isValidObjectId(saleId)) return res.status(400).json({ message: 'Seleccioná la venta de origen.' });

        const check = await validateTradeInLink({ carId: req.params.id, saleId });
        if (!check.ok) return res.status(409).json({ message: check.message, code: check.code });

        const sale = await Sale.findById(saleId).select('tradeIns').lean();
        let tradeInIndex = -1;
        if (tradeInId) {
            tradeInIndex = (sale.tradeIns || []).findIndex((t) => String(t._id) === String(tradeInId));
            if (tradeInIndex < 0) return res.status(404).json({ message: 'El vehículo recibido indicado no existe en esa venta.' });
            const linked = sale.tradeIns[tradeInIndex].linkedStockCarId;
            if (linked && String(linked) !== String(req.params.id)) {
                return res.status(409).json({ message: 'Ese vehículo recibido ya está vinculado a otro vehículo de stock.', code: 'TRADE_IN_ALREADY_LINKED' });
            }
        }

        const user = req.user?.username || 'Admin';
        const now = new Date();
        // Atómico: solo vincula si el vehículo todavía no tiene origen (evita duplicados por carrera)
        const upd = await Car.updateOne(
            { _id: req.params.id, 'tradeInOrigin.saleId': { $exists: false } },
            {
                $set: {
                    purchasePrice: roundMoney(takenValue),
                    purchaseCurrency: currency,
                    tradeInOrigin: {
                        saleId, ...(tradeInId ? { tradeInId } : {}), value: roundMoney(takenValue), currency,
                        linkedAt: now, linkedBy: user, source: 'manual_link'
                    }
                },
                $push: { auditLog: { action: 'EDICION', field: 'tradeInOrigin', details: `Vinculado como recibido en parte de pago de la venta ${saleId} (valor de toma ${roundMoney(takenValue)} ${currency}).`, user, source: 'CRM_V2' } }
            }
        );
        if (upd.modifiedCount !== 1) return res.status(409).json({ message: 'El vehículo ya está vinculado.', code: 'ALREADY_LINKED' });

        const saleUpdate = {
            $push: { saleAuditLog: { action: 'VEHICULO_RECIBIDO_VINCULADO', field: 'tradeIns', details: `Se vinculó el vehículo ${req.params.id} como recibido en parte de pago (valor de toma ${roundMoney(takenValue)} ${currency}).`, user, source: 'CRM_V2', date: now } }
        };
        if (tradeInIndex >= 0) {
            saleUpdate.$set = { [`tradeIns.${tradeInIndex}.linkedStockCarId`]: req.params.id, [`tradeIns.${tradeInIndex}.enteredStockAt`]: now };
        }
        await Sale.updateOne({ _id: saleId }, saleUpdate, { runValidators: false });
        res.json(await buildTradeInChain({ carId: req.params.id, canViewCostAndProfit: canViewSaleCostAndProfit(req.user) }));
    } catch (error) {
        console.error('link-trade-in error:', error);
        res.status(500).json({ message: 'No se pudo vincular el vehículo.' });
    }
});

app.post('/api/admin/cars/:id/unlink-trade-in', authenticateToken, requirePermission(PERMISSIONS.VENTAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { confirm, reason } = req.body || {};
        if (confirm !== true || typeof reason !== 'string' || reason.trim().length < 5) {
            return res.status(400).json({ message: 'Confirmá y explicá el motivo (mínimo 5 caracteres) para desvincular.' });
        }
        const car = await Car.findById(req.params.id).select('tradeInOrigin').lean();
        if (!car?.tradeInOrigin?.saleId) return res.status(409).json({ message: 'El vehículo no está vinculado a una venta de origen.' });
        const user = req.user?.username || 'Admin';
        const originSaleId = car.tradeInOrigin.saleId;
        await Car.updateOne({ _id: req.params.id }, {
            $unset: { tradeInOrigin: '' },
            $push: { auditLog: { action: 'EDICION', field: 'tradeInOrigin', details: `Vínculo de permuta quitado. Motivo: ${reason.trim()}`, user, source: 'CRM_V2' } }
        });
        await Sale.updateOne(
            { _id: originSaleId, 'tradeIns.linkedStockCarId': req.params.id },
            {
                $unset: { 'tradeIns.$.linkedStockCarId': '' },
                $push: { saleAuditLog: { action: 'VEHICULO_RECIBIDO_DESVINCULADO', field: 'tradeIns', details: `Se quitó el vínculo con el vehículo ${req.params.id}. Motivo: ${reason.trim()}`, user, source: 'CRM_V2', date: new Date() } }
            },
            { runValidators: false }
        );
        res.json({ ok: true });
    } catch (error) {
        console.error('unlink-trade-in error:', error);
        res.status(500).json({ message: 'No se pudo desvincular el vehículo.' });
    }
});

app.get('/api/admin/cars/:id/trade-in-chain', authenticateToken, requirePermission(PERMISSIONS.VENTAS_READ), async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Id inválido.' });
        const exchangeRate = req.query.exchangeRate ? parseDecimal(req.query.exchangeRate) : null;
        res.json(await buildTradeInChain({ carId: req.params.id, exchangeRate, canViewCostAndProfit: canViewSaleCostAndProfit(req.user) }));
    } catch (error) {
        console.error('trade-in-chain error:', error);
        res.status(500).json({ message: 'No se pudo calcular el historial de permutas.' });
    }
});

app.get('/api/admin/sales/:id/trade-in-chain', authenticateToken, requirePermission(PERMISSIONS.VENTAS_READ), async (req, res) => {
    try {
        await connectDB();
        const sale = await Sale.findById(req.params.id).select('vehicleId').lean();
        if (!sale) return res.status(404).json({ message: 'Venta no encontrada' });
        if (!sale.vehicleId) return res.json({ nodes: [], totals: {}, notes: {} });
        const exchangeRate = req.query.exchangeRate ? parseDecimal(req.query.exchangeRate) : null;
        res.json(await buildTradeInChain({ carId: sale.vehicleId, exchangeRate, canViewCostAndProfit: canViewSaleCostAndProfit(req.user) }));
    } catch (error) {
        console.error('sale trade-in-chain error:', error);
        res.status(500).json({ message: 'No se pudo calcular el historial de permutas.' });
    }
});

// --- CRM V2 FINANCE ENDPOINTS ---

// Helper function to resolve CRM V2 Master Account (AUTOSPORT SRL / AUTOSPORT SRL USD)
async function getOrCreateCrmV2Account(currency) {
    const normalizedCurrency = currency === 'USD' ? 'USD' : 'ARS';
    const preferredName = normalizedCurrency === 'USD' ? 'AUTOSPORT SRL USD' : 'AUTOSPORT SRL';
    let account = await Account.findOne({
        isActive: { $ne: false },
        currency: normalizedCurrency,
        name: { $regex: /^autosport\s*srl/i }
    }).sort({ createdAt: 1 });

    if (!account) {
        account = await Account.findOne({
            isActive: { $ne: false },
            currency: normalizedCurrency
        }).sort({ createdAt: 1 });
    }

    if (!account) {
        account = new Account({
            name: preferredName,
            type: normalizedCurrency === 'ARS' ? 'Banco' : 'Efectivo',
            currency: normalizedCurrency,
            balance: 0,
            isActive: true
        });
        await account.save();
    }
    return account;
}

// GET admin transactions
app.get('/api/admin/transactions', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const query = { module: 'crm_v2' };

        // Apply filters
        if (req.query.type && req.query.type !== 'todas') {
            query.type = req.query.type === 'ingreso' ? 'Ingreso' : 'Egreso';
        }
        if (req.query.currency && req.query.currency !== 'todas') {
            query.currency = req.query.currency;
        }
        if (req.query.paymentMethod && req.query.paymentMethod !== 'todas') {
            query.paymentMethod = req.query.paymentMethod;
        }
        if (req.query.status && req.query.status !== 'todos') {
            query.status = req.query.status;
        }
        if (req.query.startDate || req.query.endDate) {
            query.date = {};
            if (req.query.startDate) query.date.$gte = financeDateBoundary(req.query.startDate);
            if (req.query.endDate) query.date.$lte = financeDateBoundary(req.query.endDate, { end: true });
        }
        if (req.query.search) {
            const searchRegex = new RegExp(req.query.search, 'i');
            query.$or = [
                { concept: searchRegex },
                { description: searchRegex },
                { userDetail: searchRegex },
                { bankDescription: searchRegex },
                { beneficiary: searchRegex },
                { category: searchRegex },
                { notes: searchRegex }
            ];
        }

        if (req.query.linkedTo && req.query.linkedTo !== 'todas') {
            if (req.query.linkedTo === 'unlinked') {
                query.saleId = { $exists: false };
                query.reservationId = { $exists: false };
                query.clientId = { $exists: false };
                query.vehicleId = { $exists: false };
            } else if (req.query.linkedTo === 'sale') {
                query.saleId = { $exists: true };
            } else if (req.query.linkedTo === 'reservation') {
                query.reservationId = { $exists: true };
            } else if (req.query.linkedTo === 'client') {
                query.clientId = { $exists: true };
            } else if (req.query.linkedTo === 'vehicle') {
                query.vehicleId = { $exists: true };
            }
        }

        // Extra query support for specific sale links (for the sale finance panel)
        if (req.query.saleId) {
            query.saleId = req.query.saleId;
        }

        const transactions = await Transaction.find(query).sort({ date: -1 }).lean();
        res.json(transactions);
    } catch (error) {
        console.error('GET /api/admin/transactions error:', error);
        return res.status(error.status || 500).json({
            ok: false,
            error: 'No se pudieron cargar los movimientos financieros.'
        });
    }
});

// GET consolidated finance deposits / senas
app.get('/api/admin/finance/deposits', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });

        const [reservations, sales, transactions] = await Promise.all([
            Reservation.find({ depositAmount: { $gt: 0 } })
                .populate('clientId', 'fullName firstName lastName phone')
                .populate('leadId', 'name phone')
                .populate('vehicleId', 'brand name model plateOrVin')
                .lean(),
            Sale.find({ depositAppliedAmount: { $gt: 0 } })
                .populate('clientId', 'fullName firstName lastName phone')
                .populate('vehicleId', 'brand name model plateOrVin')
                .populate('reservationId', 'depositAmount depositCurrency status')
                .lean(),
            Transaction.find({
                module: 'crm_v2',
                status: { $ne: 'anulado' },
                $or: [
                    { category: /se├▒a|sena|reserva/i },
                    { concept: /se├▒a|sena|reserva/i },
                    { notes: /se├▒a|sena|reserva/i },
                    { reservationId: { $exists: true } }
                ]
            }).lean()
        ]);

        const formatClient = (client, fallback) => {
            if (client?.fullName) return client.fullName;
            const name = `${client?.firstName || ''} ${client?.lastName || ''}`.trim();
            return name || fallback || 'Sin cliente';
        };

        const formatVehicle = (vehicle, fallback) => {
            if (!vehicle) return fallback || 'Sin vehiculo';
            return [vehicle.brand, vehicle.name || vehicle.model, vehicle.plateOrVin ? `(${vehicle.plateOrVin})` : '']
                .filter(Boolean)
                .join(' ')
                .trim() || fallback || 'Sin vehiculo';
        };

        const items = [];

        reservations.forEach((reservation) => {
            const status = reservation.status === 'devuelta' ? 'devuelta' : 'recibida';
            items.push({
                id: `reservation-${reservation._id}`,
                source: 'reservation',
                sourceLabel: 'Reserva',
                status,
                amount: Number(reservation.depositAmount || 0),
                currency: reservation.depositCurrency || 'USD',
                method: reservation.depositMethod || 'sin metodo',
                date: reservation.depositDate || reservation.createdAt,
                vehicle: formatVehicle(reservation.vehicleId),
                client: formatClient(reservation.clientId, reservation.leadId?.name),
                notes: reservation.notes || reservation.conditions || '',
                reservationId: reservation._id,
                clientId: reservation.clientId?._id,
                vehicleId: reservation.vehicleId?._id
            });
        });

        sales.forEach((sale) => {
            items.push({
                id: `sale-${sale._id}`,
                source: 'sale',
                sourceLabel: 'Venta',
                status: 'aplicada',
                amount: Number(sale.depositAppliedAmount || 0),
                currency: sale.depositAppliedCurrency || sale.saleCurrency || 'USD',
                method: sale.paymentMethod || 'sin metodo',
                date: sale.saleDate || sale.createdAt,
                vehicle: formatVehicle(sale.vehicleId),
                client: formatClient(sale.clientId, 'Sin cliente'),
                notes: sale.notes || '',
                saleId: sale._id,
                reservationId: sale.reservationId?._id || sale.reservationId,
                clientId: sale.clientId?._id,
                vehicleId: sale.vehicleId?._id
            });
        });

        transactions.forEach((tx) => {
            const searchText = `${tx.concept || ''} ${tx.description || ''} ${tx.category || ''} ${tx.notes || ''}`.toLowerCase();
            const status = tx.type === 'Egreso'
                ? 'devuelta'
                : searchText.includes('aplic')
                    ? 'aplicada'
                    : 'recibida';

            items.push({
                id: `transaction-${tx._id}`,
                source: 'transaction',
                sourceLabel: 'Movimiento',
                status,
                amount: Number(tx.amount || 0),
                currency: tx.currency || 'USD',
                method: tx.paymentMethod || 'sin metodo',
                date: tx.date || tx.createdAt,
                vehicle: tx.vehicleId ? 'Vehiculo vinculado' : 'Sin vehiculo',
                client: tx.clientId ? 'Cliente vinculado' : 'Sin cliente',
                notes: tx.notes || tx.concept || tx.description || '',
                transactionId: tx._id,
                saleId: tx.saleId,
                reservationId: tx.reservationId,
                clientId: tx.clientId,
                vehicleId: tx.vehicleId
            });
        });

        items.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

        const summary = items.reduce((acc, item) => {
            const currency = item.currency === 'ARS' ? 'ARS' : 'USD';
            if (item.status === 'recibida') acc.received[currency] += item.amount;
            if (item.status === 'aplicada') acc.applied[currency] += item.amount;
            if (item.status === 'devuelta') acc.returned[currency] += item.amount;
            return acc;
        }, {
            received: { ARS: 0, USD: 0 },
            applied: { ARS: 0, USD: 0 },
            returned: { ARS: 0, USD: 0 }
        });

        const activeCount = reservations.filter((reservation) => reservation.status === 'activa' && Number(reservation.depositAmount || 0) > 0).length;

        res.json({ items, summary: { ...summary, activeCount } });
    } catch (error) {
        console.error('GET /api/admin/finance/deposits error:', error);
        return res.status(500).json({
            ok: false,
            error: 'No se pudieron cargar las se├▒as financieras.'
        });
    }
});

// GET admin transactions export
app.get('/api/admin/transactions/export', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const transactions = await Transaction.find({ module: 'crm_v2', status: { $ne: 'anulado' } })
            .populate('accountId', 'name')
            .sort({ date: -1 });

        const header = ['Fecha', 'Descripcion', 'De que fue', 'Destinatario / Remitente', 'Descripcion Banco', 'Categoria', 'Caja', 'Moneda', 'Tipo', 'Monto'];
        const rows = transactions.map(tx => [
            new Date(tx.date || tx.createdAt).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric' }),
            `"${(tx.concept || tx.description || '').replace(/"/g, '""')}"`,
            `"${(tx.userDetail || '').replace(/"/g, '""')}"`,
            `"${(tx.beneficiary || '').replace(/"/g, '""')}"`,
            `"${(tx.bankDescription || '').replace(/"/g, '""')}"`,
            `"${(tx.category || '').replace(/"/g, '""')}"`,
            `"${(tx.accountId?.name || (tx.accountAssignmentStatus === 'pending' ? 'Cuenta sin asignar' : '')).replace(/"/g, '""')}"`,
            tx.currency,
            tx.type,
            tx.amount
        ]);

        const csvContent = [header.join(','), ...rows.map(r => r.join(','))].join('\n');

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="movimientos.csv"');
        res.send('\uFEFF' + csvContent); // UTF-8 BOM
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// GET admin transactions monthly-close
app.get('/api/admin/transactions/monthly-close', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const transactions = await Transaction.find({ module: 'crm_v2', status: { $ne: 'anulado' } });

        const aggregated = {};
        transactions.forEach(tx => {
            const d = new Date(tx.date || tx.createdAt);
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            if (!aggregated[key]) {
                aggregated[key] = {
                    period: key,
                    ARS: { income: 0, expense: 0, net: 0 },
                    USD: { income: 0, expense: 0, net: 0 }
                };
            }
            const curr = tx.currency === 'USD' ? 'USD' : 'ARS';
            if (tx.type === 'Ingreso' || tx.type === 'ingreso') {
                aggregated[key][curr].income += Number(tx.amount);
                aggregated[key][curr].net += Number(tx.amount);
            } else {
                aggregated[key][curr].expense += Number(tx.amount);
                aggregated[key][curr].net -= Number(tx.amount);
            }
        });

        const result = Object.values(aggregated).sort((a, b) => b.period.localeCompare(a.period));
        res.json(result);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST admin transactions bulk-annul
app.post('/api/admin/transactions/bulk-annul', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { ids, confirmText } = req.body;
        if (confirmText !== 'ANULAR MOVIMIENTOS') {
            return res.status(400).json({ message: 'Confirmación inválida' });
        }
        if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ message: 'No se proporcionaron IDs' });
        }

        const selectedTransactions = await Transaction.find({ _id: { $in: ids }, module: 'crm_v2' }).select('idempotencyKey notes fixedExpenseLink');
        if (selectedTransactions.some(isFixedExpenseMovement)) return res.status(409).json({ message: fixedExpenseMutationMessage });

        try {
            const linkedResult = await annulLinkedExpenseBatch({ ids, user: req.user, req });
            if (linkedResult) return res.json(linkedResult);
        } catch (error) {
            if (error.status) return res.status(error.status).json({ error: error.code, message: error.message });
            throw error;
        }

        let annulledCount = 0;
        for (const id of ids) {
            const tx = await Transaction.findOne({ _id: id, module: 'crm_v2' });
            if (tx && tx.status !== 'anulado') {
                if (await CollectionRecordingOperation.exists({ transactionId: tx._id })) {
                    await treasuryStrategicService.annulCollectionAndReverse(tx._id, { user: req.user?.username || 'Admin' });
                    annulledCount++;
                    continue;
                }
                const oldStatus = tx.status;
                if (oldStatus === 'activo' || oldStatus === 'Completado') {
                    const account = await Account.findById(tx.accountId);
                    if (account) {
                        const revertChange = (tx.type === 'Ingreso' || tx.type === 'ingreso') ? -Number(tx.amount) : Number(tx.amount);
                        account.balance += revertChange;
                        await account.save();
                    }
                }
                tx.status = 'anulado';
                await tx.save();
                if (tx.type === 'Egreso') {
                    await treasuryStrategicService.syncExpenseWithTreasury(tx, {
                        statusChanged: true,
                        oldStatus,
                        user: req.user?.username || 'Admin'
                    });
                } else if (tx.type === 'Ingreso' || tx.type === 'ingreso') {
                    await treasuryStrategicService.reverseIncomeDistribution(tx, {
                        user: req.user?.username || 'Admin',
                        reason: 'Anulación masiva de transacciones'
                    });
                }
                annulledCount++;
            }
        }

        res.json({ message: `${annulledCount} transacciones anuladas exitosamente.` });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// DELETE admin transaction by id
app.delete('/api/admin/transactions/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const tx = await Transaction.findOne({ _id: req.params.id, module: 'crm_v2' });
        if (!tx) return res.status(404).json({ message: 'Transacción no encontrada' });
        if (isFixedExpenseMovement(tx)) return res.status(409).json({ message: fixedExpenseMutationMessage });
        if (await CollectionRecordingOperation.exists({ transactionId: tx._id })) {
            return res.json(await treasuryStrategicService.annulCollectionAndReverse(tx._id, { user: req.user?.username || 'Admin' }));
        }
        if (isManagedLinkedExpense(tx)) {
            try {
                const updated = await mutateLinkedExpense({ id: req.params.id, annul: true, user: req.user, req });
                return res.json({ message: 'Gasto anulado junto con su cuenta, costo de unidad y Tesorería.', transaction: updated });
            } catch (error) {
                if (error.status) return res.status(error.status).json({ error: error.code, message: error.message });
                throw error;
            }
        }
        if (tx.status === 'anulado') return res.status(400).json({ message: 'La transacción ya está anulada' });

        const oldStatus = tx.status;
        if (oldStatus === 'activo' || oldStatus === 'Completado') {
            const account = await Account.findById(tx.accountId);
            if (account) {
                const revertChange = (tx.type === 'Ingreso' || tx.type === 'ingreso') ? -Number(tx.amount) : Number(tx.amount);
                account.balance += revertChange;
                await account.save();
            }
        }

        tx.status = 'anulado';
        await tx.save();

        if (tx.type === 'Egreso') {
            await treasuryStrategicService.syncExpenseWithTreasury(tx, {
                statusChanged: true,
                oldStatus,
                user: req.user?.username || 'Admin'
            });
        } else if (tx.type === 'Ingreso' || tx.type === 'ingreso') {
            await treasuryStrategicService.reverseIncomeDistribution(tx, {
                user: req.user?.username || 'Admin',
                reason: 'Anulación de cobro desde Finanzas'
            });
        }

        try {
            if (typeof logAudit === 'function') {
                await logAudit({
                    req,
                    action: 'TRANSACCION_ANULADA',
                    module: 'finanzas',
                    entityType: 'Transaction',
                    entityId: tx._id,
                    entityLabel: 'Transacción',
                    description: `Transacción ${tx.type} de ${tx.currency} ${tx.amount} anulada.`,
                });
            }
        } catch (auditErr) {
            console.error('Audit log error on delete transaction:', auditErr);
        }

        res.json({ message: 'Transacción anulada y balance revertido' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// GET admin transaction by id
app.get('/api/admin/transactions/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const transaction = await Transaction.findOne({ _id: req.params.id, module: 'crm_v2' });
        if (!transaction) return res.status(404).json({ message: 'Transaction not found' });
        res.json(transaction);
    } catch (error) {
        console.error('GET /api/admin/transactions/:id error:', error);
        return res.status(500).json({
            ok: false,
            error: 'No se pudo cargar el movimiento financiero.'
        });
    }
});

// normalizeReceiptImageInput & persistReceiptImage imported from ./src/utils/receiptStorage.js

// POST parse a single receipt/transfer screenshot to prefill a manual Ingreso/Egreso form
app.post('/api/admin/transactions/parse-receipt', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const { fileName, mimeType, base64, imageDataUrl, defaultCurrency = 'ARS' } = req.body || {};
        let resolvedBase64 = typeof base64 === 'string' ? base64.trim() : '';
        let resolvedMime = mimeType || 'image/png';
        if (!resolvedBase64 && typeof imageDataUrl === 'string') {
            const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(imageDataUrl.trim());
            if (match) {
                resolvedMime = match[1];
                resolvedBase64 = match[2];
            }
        }
        const result = await extractMovementsFromScreenshots(
            [{ fileName: fileName || 'comprobante.png', mimeType: resolvedMime, base64: resolvedBase64 }],
            { defaultCurrency }
        );
        const first = result.movements[0] || null;
        const extracted = first ? {
            type: first.direction === 'ingreso' ? 'ingreso' : 'egreso',
            amount: first.amount,
            currency: first.currency || defaultCurrency,
            date: first.date || '',
            beneficiary: first.counterparty || '',
            bankDescription: first.bankDescription || ''
        } : null;
        return res.json({
            extracted,
            movement: first,
            movements: result.movements,
            warnings: result.warnings || [],
            usedAutomaticOcr: result.usedAutomaticOcr
        });
    } catch (error) {
        return res.status(error.status || 500).json({ message: error.message || 'No se pudo leer la captura.' });
    }
});

// POST admin transaction (manual only)
app.post('/api/admin/transactions', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const { type, category, concept, userDetail, bankDescription, receiptImage, amount, currency, paymentMethod, date, notes, status, saleId, reservationId, clientId, vehicleId, installmentId, payeeCompany, payeeVehicle, beneficiary, dueDate, targetUser, accountId: explicitAccountId, treasuryBoxKey, idempotencyKey } = req.body;

        // Idempotencia para evitar cobros o movimientos duplicados
        const cleanIdempotencyKey = idempotencyKey || req.headers['x-idempotency-key'];
        if (cleanIdempotencyKey) {
            const existingTx = await Transaction.findOne({ idempotencyKey: String(cleanIdempotencyKey).trim() });
            if (existingTx) {
                return res.status(200).json(existingTx);
            }
        }

        const normalizedTypeLower = String(type || '').toLowerCase();
        // Validations
        if (!normalizedTypeLower || !['ingreso', 'egreso'].includes(normalizedTypeLower)) return res.status(400).json({ message: 'Type is required and must be ingreso/egreso' });
        if (!currency || !['ARS', 'USD'].includes(currency)) return res.status(400).json({ message: 'Currency is required and must be ARS/USD' });
        if (amount === undefined || amount < 0) return res.status(400).json({ message: 'Amount is required and must be >= 0' });
        if (!concept) return res.status(400).json({ message: 'Concept is required' });
        if (!category) return res.status(400).json({ message: 'Category is required' });

        // Vínculos opcionales (Verificación de existencia)
        if (saleId) {
            const sale = await Sale.findById(saleId);
            if (!sale) return res.status(400).json({ message: 'La Venta vinculada no existe' });
        }
        if (reservationId) {
            const reservation = await Reservation.findById(reservationId);
            if (!reservation) return res.status(400).json({ message: 'La Reserva vinculada no existe' });
        }
        if (clientId) {
            const client = await Client.findById(clientId);
            if (!client) return res.status(400).json({ message: 'El Cliente vinculado no existe' });
        }
        if (vehicleId) {
            const vehicle = await Car.findById(vehicleId);
            if (!vehicle) return res.status(400).json({ message: 'El Vehículo vinculado no existe' });
        }
        if (installmentId) {
            const installment = await Installment.findById(installmentId);
            if (!installment) return res.status(400).json({ message: 'La Cuota vinculada no existe' });
        }

        const transactionDate = normalizeFinanceDate(date);
        const normalizedReceiptImage = await persistReceiptImage(receiptImage, { folder: 'autosporting/receipts' });
        // Resolve accountId safely
        let account = null;
        if (normalizedTypeLower === 'egreso' && (!explicitAccountId || !mongoose.isValidObjectId(explicitAccountId))) return res.status(400).json({ message: 'Seleccioná Autosport o Efectivo como cuenta de origen del gasto.' });
        if (explicitAccountId && mongoose.isValidObjectId(explicitAccountId)) {
            account = await Account.findById(explicitAccountId);
            if (!account || account.isActive === false) return res.status(400).json({ message: 'La cuenta seleccionada no está disponible o está inactiva.' });
            if (account.currency !== currency) return res.status(400).json({ message: `La cuenta ${account.name} opera en ${account.currency} y no coincide con la moneda del movimiento (${currency}).` });
        }
        if (!account) {
            account = await getOrCreateCrmV2Account(currency);
        }
        if (normalizedTypeLower === 'egreso' && !isExpenseAccount(account, currency)) return res.status(400).json({ message: 'Los gastos solo pueden salir de Autosport o Efectivo.' });

        if (normalizedTypeLower === 'ingreso' && (!status || status === 'activo')) {
            let isTreasuryUnlocked = false;
            try {
                const token = req.headers['x-treasury-token'] || req.headers['x-treasury-auth'];
                if (token) isTreasuryUnlocked = jwt.verify(token, JWT_SECRET).purpose === 'strategic_treasury';
            } catch { /* keep the existing pending-distribution circuit */ }
            const result = await recordCrmCollection(req.user, { ...req.body, receiptImage: normalizedReceiptImage || undefined, accountId: account._id,
                idempotencyKey: cleanIdempotencyKey || undefined }, { isTreasuryUnlocked });
            if (!result.duplicate) {
                try { await logAudit({ req, action: 'MOVIMIENTO_CREADO', module: 'finanzas', entityType: 'Transaction',
                    entityId: result.transaction._id, entityLabel: `Ingreso - ${concept}`,
                    description: `Se creó un movimiento financiero por ${currency} ${result.transaction.amount}.`,
                    metadata: { type: 'Ingreso', amount: result.transaction.amount, currency } }); } catch { /* transaction history remains durable */ }
            }
            return res.status(result.duplicate ? 200 : 201).json({ ...result.transaction.toObject(), treasuryIntegration: result.treasuryIntegration });
        }

        const newTx = new Transaction({
            module: 'crm_v2',
            source: req.body.source || (saleId ? 'venta' : (reservationId ? 'reserva' : 'manual')),
            type: normalizedTypeLower === 'ingreso' ? 'Ingreso' : 'Egreso', // map to legacy enum
            category,
            concept,
            description: bankDescription ? String(bankDescription).trim() : concept, // map to legacy required field
            bankDescription: bankDescription ? String(bankDescription).trim() : undefined,
            userDetail: userDetail ? String(userDetail).trim() : undefined,
            receiptImage: normalizedReceiptImage || undefined,
            receiptStatus: normalizedReceiptImage?.url ? 'cargado' : 'no_aplica',
            amount: Number(amount),
            currency,
            paymentMethod,
            date: transactionDate,
            notes,
            accountId: account._id, // map to legacy required field
            accountAssignmentStatus: 'assigned',
            accountDebitApplied: normalizedTypeLower === 'egreso' && (!status || status === 'activo') ? true : undefined,
            treasuryBoxKey: treasuryBoxKey || null,
            idempotencyKey: cleanIdempotencyKey ? String(cleanIdempotencyKey).trim() : undefined,
            status: status || 'activo',
            saleId: saleId || undefined,
            reservationId: reservationId || undefined,
            clientId: clientId || undefined,
            vehicleId: vehicleId || undefined,
            installmentId: installmentId || undefined,
            payeeCompany: payeeCompany || undefined,
            payeeVehicle: payeeVehicle || undefined,
            targetUser: targetUser || undefined,
            beneficiary: beneficiary || undefined,
            dueDate: dueDate ? new Date(dueDate) : undefined,
            createdBy: req.user?.username || 'Admin',
            transactionAuditLog: [{
                action: 'CREACION_MANUAL',
                details: `Movimiento manual creado: ${concept}`,
                user: req.user?.username || 'Admin',
                source: 'CRM_V2'
            }]
        });

        const savedTx = await newTx.save();

        // Update account balance only if 'activo'
        if (savedTx.status === 'activo') {
            if (savedTx.type === 'Ingreso') {
                account.balance += savedTx.amount;
            } else {
                account.balance -= savedTx.amount;
            }
            await account.save();
        }

        // Sincronización automática con cajas estratégicas de Tesorería
        let treasuryIntegration = null;
        if (savedTx.type === 'Egreso') {
            await treasuryStrategicService.syncExpenseWithTreasury(savedTx, { isNew: true, user: req.user?.username });
        } else if (savedTx.type === 'Ingreso' && savedTx.status === 'activo') {
            let isTreasuryUnlocked = false;
            const tTok = req.headers['x-treasury-token'] || req.headers['x-treasury-auth'];
            if (tTok) {
                try {
                    const dec = jwt.verify(tTok, JWT_SECRET);
                    isTreasuryUnlocked = dec.purpose === 'strategic_treasury';
                } catch (_) { /* ignore expired token */ }
            }
            treasuryIntegration = await treasuryStrategicService.registerCollectionForTreasury(savedTx, {
                isTreasuryUnlocked,
                user: req.user
            });
        }

        await logAudit({
            req,
            action: 'MOVIMIENTO_CREADO',
            module: 'finanzas',
            entityType: 'Transaction',
            entityId: savedTx._id,
            entityLabel: `${savedTx.type} - ${savedTx.concept}`,
            description: `Se creó un movimiento financiero por ${savedTx.currency} ${savedTx.amount}.`,
            metadata: { type: savedTx.type, amount: savedTx.amount, currency: savedTx.currency }
        });

        const responseObj = savedTx.toObject();
        if (treasuryIntegration) {
            responseObj.treasuryIntegration = treasuryIntegration;
        }
        res.status(201).json(responseObj);
    } catch (error) {
        console.error('POST /api/admin/transactions error:', error);
        return res.status(error.status || 500).json({
            ok: false,
            error: 'No se pudo crear el movimiento financiero.'
        });
    }
});

// PATCH admin transaction userDetail («¿De qué fue?») sin alterar importes, fechas ni saldos
app.patch('/api/admin/transactions/:id/detail', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const user = req.user?.username || req.user?.email || 'Admin';
        const updated = await updateTransactionUserDetail({
            transactionId: req.params.id,
            userDetail: req.body?.userDetail,
            expectedUpdatedAt: req.body?.expectedUpdatedAt,
            expectedUserDetail: req.body?.expectedUserDetail,
            forceOverwrite: Boolean(req.body?.forceOverwrite),
            user
        });
        return res.json(updated);
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({
                code: error.code,
                message: error.message,
                ...(error.currentTransaction ? { currentTransaction: error.currentTransaction } : {})
            });
        }
        console.error('PATCH /api/admin/transactions/:id/detail error:', error);
        return res.status(500).json({ message: 'No se pudo actualizar el motivo del movimiento.' });
    }
});

// PATCH admin transaction
app.patch('/api/admin/transactions/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const { category, concept, userDetail, receiptImage, accountId, paymentMethod, date, notes, status, saleId, reservationId, clientId, vehicleId, installmentId, payeeCompany, payeeVehicle, beneficiary, dueDate, targetUser, amount, type, currency } = req.body;

        const tx = await Transaction.findOne({ _id: req.params.id, module: 'crm_v2' });
        if (!tx) return res.status(404).json({ message: 'Transaction not found' });
        if (isFixedExpenseMovement(tx)) return res.status(409).json({ message: fixedExpenseMutationMessage });
        if (await CollectionRecordingOperation.exists({ transactionId: tx._id }) || await BuyerPaymentProof.exists({ transactionId: tx._id })) {
            const same = (a, b, field) => {
                if (field === 'type') return String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
                if (field === 'amount') return Number(a) === Number(b);
                return String(a ?? '') === String(b ?? '');
            };
            const financialFields = ['amount', 'currency', 'type', 'accountId', 'saleId', 'reservationId', 'clientId', 'vehicleId', 'installmentId', 'gestoriaId', 'paymentDestination', 'paymentSplits'];
            if (financialFields.some(field => Object.prototype.hasOwnProperty.call(req.body, field) && !same(req.body[field], tx[field], field))) {
                return res.status(409).json({ message: 'Este cobro tiene una imputación confirmada. Anulalo y registrá la corrección para conservar los saldos.' });
            }
            if (status !== undefined && status !== tx.status) {
                if (status !== 'anulado') return res.status(409).json({ message: 'Un cobro anulado debe corregirse con un nuevo movimiento.' });
                return res.json(await treasuryStrategicService.annulCollectionAndReverse(tx._id, { user: req.user?.username || 'Admin' }));
            }
        }
        if (isManagedLinkedExpense(tx)) {
            try { return res.json(await mutateLinkedExpense({ id: req.params.id, patch: req.body, user: req.user, req })); }
            catch (error) {
                if (error.status) return res.status(error.status).json({ error: error.code, message: error.message });
                throw error;
            }
        }

        const normalizedTransactionDate = date === undefined ? undefined : normalizeFinanceDate(date);
        // Check the final expense account before editing links or financial balances.
        let expenseTargetAccount = null;
        const finalExpenseType = String(type ?? tx.type).toLowerCase() === 'egreso';
        if (finalExpenseType && (status ?? tx.status) !== 'anulado') {
            const selectedAccountId = accountId === undefined ? tx.accountId : accountId;
            if (req.body.accountUnassigned === true || !selectedAccountId || !mongoose.isValidObjectId(selectedAccountId)) return res.status(400).json({ message: 'Seleccioná Autosport o Efectivo como cuenta de origen del gasto.' });
            expenseTargetAccount = await Account.findById(selectedAccountId);
            if (!isExpenseAccount(expenseTargetAccount, currency ?? tx.currency)) return res.status(400).json({ message: 'Seleccioná Autosport o Efectivo en la moneda del gasto.' });
        }

        const user = req.user?.username || 'Admin';
        let hasChanges = false;

        if (category !== undefined && category !== tx.category) {
            tx.category = category;
            hasChanges = true;
        }

        if (targetUser !== undefined && targetUser !== tx.targetUser) {
            tx.targetUser = targetUser;
            hasChanges = true;
        }

        if (concept !== undefined && concept !== tx.concept) {
            if (!tx.bankDescription) tx.description = concept; // sync legacy field without clobbering bank description
            tx.concept = concept;
            hasChanges = true;
        }

        if (userDetail !== undefined) {
            const normalizedUserDetail = String(userDetail || '').trim();
            const prevUserDetail = tx.userDetail || '';
            if (normalizedUserDetail !== prevUserDetail) {
                tx.userDetail = normalizedUserDetail;
                tx.transactionAuditLog.push({
                    action: 'EDICION_DETALLE',
                    field: 'userDetail',
                    oldValue: prevUserDetail,
                    newValue: normalizedUserDetail,
                    details: 'Detalle "¿De qué fue?" actualizado',
                    user: user,
                    source: 'CRM_V2'
                });
                hasChanges = true;
            }
        }

        if (receiptImage !== undefined) {
            const normalizedReceiptImage = receiptImage === null ? null : await persistReceiptImage(receiptImage, { folder: 'autosporting/receipts' });
            const prevReceiptKey = `${tx.receiptImage?.url || ''}|${tx.receiptImage?.fileName || ''}`;
            const nextReceiptKey = `${normalizedReceiptImage?.url || ''}|${normalizedReceiptImage?.fileName || ''}`;
            if (prevReceiptKey !== nextReceiptKey) {
                tx.receiptImage = normalizedReceiptImage || undefined;
                tx.receiptStatus = normalizedReceiptImage?.url ? 'cargado' : (tx.receiptStatus === 'cargado' ? 'pendiente' : tx.receiptStatus);
                hasChanges = true;
            }
        }

        if (paymentMethod !== undefined && paymentMethod !== tx.paymentMethod) {
            tx.paymentMethod = paymentMethod;
            hasChanges = true;
        }

        if (date !== undefined) {
            tx.date = normalizedTransactionDate;
            hasChanges = true;
        }

        if (notes !== undefined && notes !== tx.notes) {
            tx.notes = notes;
            hasChanges = true;
        }

        if (beneficiary !== undefined && beneficiary !== tx.beneficiary) {
            tx.beneficiary = beneficiary;
            hasChanges = true;
        }

        if (dueDate !== undefined) {
            tx.dueDate = dueDate ? new Date(dueDate) : undefined;
            hasChanges = true;
        }

        // Actualizaci├│n de V├¡nculos
        const updateLink = async (field, value, model, name) => {
            if (value !== undefined && String(tx[field] || '') !== String(value || '')) {
                if (value) {
                    const entity = await model.findById(value);
                    if (!entity) throw new Error(`${name} vinculado no existe`);
                }
                tx[field] = value || undefined;
                hasChanges = true;
                tx.transactionAuditLog.push({
                    action: 'VINCULO_ACTUALIZADO',
                    field: field,
                    details: `V├¡nculo de ${name} actualizado`,
                    user: user,
                    source: 'CRM_V2'
                });
            }
        };

        await updateLink('saleId', saleId, Sale, 'Venta');
        await updateLink('reservationId', reservationId, Reservation, 'Reserva');
        await updateLink('clientId', clientId, Client, 'Cliente');
        await updateLink('vehicleId', vehicleId, Car, 'Veh├¡culo');
        await updateLink('installmentId', installmentId, Installment, 'Cuota');

        // Handle Financial and Status Transitions
        const oldStatus = tx.status;
        const oldType = tx.type;
        const oldAmount = tx.amount;
        const oldCurrency = tx.currency;
        const oldAccountId = tx.accountId;
        
        const incomingStatus = status !== undefined ? status : tx.status;
        const incomingType = type !== undefined ? (type === 'ingreso' ? 'Ingreso' : (type === 'egreso' ? 'Egreso' : type)) : tx.type;
        const incomingAmount = amount !== undefined ? Number(amount) : tx.amount;
        const incomingCurrency = currency !== undefined ? currency : tx.currency;
        let targetAccount = expenseTargetAccount;
        if (accountId !== undefined && accountId) {
            if (!mongoose.isValidObjectId(accountId)) return res.status(400).json({ message: 'La cuenta seleccionada no es válida.' });
            targetAccount = await Account.findById(accountId);
            if (!targetAccount || targetAccount.isActive === false) return res.status(400).json({ message: 'La cuenta seleccionada no está disponible o está inactiva.' });
            if (targetAccount.currency !== incomingCurrency) return res.status(400).json({ message: `La cuenta ${targetAccount.name} opera en ${targetAccount.currency} y no coincide con la moneda del movimiento (${incomingCurrency}).` });
        }
        const incomingAccountId = targetAccount ? targetAccount._id : oldAccountId;
        const accountChanged = String(oldAccountId || '') !== String(incomingAccountId || '');
        
        const financialChanged = 
            oldStatus !== incomingStatus ||
            oldType !== incomingType ||
            oldAmount !== incomingAmount ||
            oldCurrency !== incomingCurrency ||
            accountChanged;

        if (financialChanged) {
            // 1. Revert old effect if it was activo
            if (oldStatus === 'activo') {
                const oldAccount = await Account.findById(oldAccountId);
                if (oldAccount) {
                    if (oldType === 'Ingreso') oldAccount.balance -= oldAmount;
                    if (oldType === 'Egreso' && tx.accountDebitApplied !== false) oldAccount.balance += oldAmount;
                    await oldAccount.save();
                }
            }
            
            // 2. Apply changes to tx
            if (status !== undefined && status !== oldStatus) {
                tx.status = status;
                tx.transactionAuditLog.push({
                    action: status === 'anulado' ? 'ANULACION' : 'CAMBIO_ESTADO',
                    field: 'status',
                    oldValue: oldStatus,
                    newValue: status,
                    details: `Estado cambiado a ${status}`,
                    user: user,
                    source: 'CRM_V2'
                });
                hasChanges = true;
            }
            
            if (type !== undefined && incomingType !== oldType) {
                tx.type = incomingType;
                hasChanges = true;
            }
            
            if (amount !== undefined && incomingAmount !== oldAmount) {
                tx.amount = incomingAmount;
                hasChanges = true;
            }
            
            if (currency !== undefined && incomingCurrency !== oldCurrency) {
                tx.currency = incomingCurrency;
                const newAccount = targetAccount || await getOrCreateCrmV2Account(incomingCurrency);
                tx.accountId = newAccount._id;
                hasChanges = true;
            }
            
            // 3. Apply new effect if it is now activo
            if (accountChanged && targetAccount && String(tx.accountId || '') !== String(targetAccount._id)) {
                tx.accountId = targetAccount._id;
                hasChanges = true;
            }
            if (tx.status === 'activo') {
                const currentAccount = await Account.findById(tx.accountId);
                if (currentAccount) {
                    if (tx.type === 'Ingreso') currentAccount.balance += tx.amount;
                    if (tx.type === 'Egreso') currentAccount.balance -= tx.amount;
                    await currentAccount.save();
                }
            }
            if (tx.type === 'Egreso') {
                tx.accountDebitApplied = tx.status === 'activo';
                tx.accountAssignmentStatus = 'assigned';
            }

            // Sincronización automática con cajas estratégicas de Tesorería
            if (tx.type === 'Egreso' || oldType === 'Egreso') {
                await treasuryStrategicService.syncExpenseWithTreasury(tx, {
                    statusChanged: oldStatus !== tx.status,
                    oldStatus,
                    user
                });
            } else if (tx.type === 'Ingreso' || oldType === 'Ingreso') {
                if ((oldStatus === 'activo' || oldStatus === 'Completado') && tx.status !== 'activo' && tx.status !== 'Completado') {
                    await treasuryStrategicService.reverseIncomeDistribution(tx, {
                        user,
                        reason: `Cambio de estado a ${tx.status}`
                    });
                } else if (oldStatus !== 'activo' && tx.status === 'activo') {
                    await treasuryStrategicService.registerCollectionForTreasury(tx, { user: req.user });
                }
            }
        }

        if (hasChanges && status !== 'anulado') {
            tx.transactionAuditLog.push({
                action: 'EDICION',
                details: 'Datos del movimiento editados',
                user: user,
                source: 'CRM_V2'
            });
        }

        if (hasChanges) {
            tx.updatedBy = user;
            const updatedTx = await tx.save();

            await logAudit({
                req,
                action: (status === 'anulado') ? 'MOVIMIENTO_ANULADO' : 'MOVIMIENTO_EDITADO',
                module: 'finanzas',
                entityType: 'Transaction',
                entityId: updatedTx._id,
                entityLabel: `${updatedTx.type} - ${updatedTx.concept}`,
                description: `Se actualiz├│ el movimiento financiero (estado: ${updatedTx.status}).`,
                metadata: { status: updatedTx.status }
            });

            res.json(updatedTx);
        } else {
            res.json(tx);
        }
    } catch (error) {
        console.error('PATCH /api/admin/transactions/:id error:', error);
        return res.status(error.status || 500).json({
            ok: false,
            error: 'No se pudo actualizar el movimiento financiero.'
        });
    }
});

// ========================================== //
// ======= ASIGNACIONES CUOTAS-GASTOS ======= //
// ========================================== //

app.get('/api/admin/expenses/:id/quota-assignments', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const summary = await getExpenseAssignmentSummary(req.params.id);
        res.json(summary);
    } catch (error) {
        console.error('GET /api/admin/expenses/:id/quota-assignments error:', error);
        res.status(error.message.includes('no encontrado') ? 404 : 400).json({ message: error.message });
    }
});

app.post('/api/admin/expenses/:id/quota-assignments', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const { installmentId, assignedAmount, notes } = req.body;
        const user = req.user?.username || req.user?.email || 'Admin';

        const updatedSummary = await assignQuotaToExpense({
            expenseId: req.params.id,
            installmentId,
            assignedAmount,
            user,
            notes
        });

        await logAudit({
            req,
            action: 'CUOTA_ASIGNADA_A_GASTO',
            module: 'finanzas',
            entityType: 'ExpenseQuotaAssignment',
            entityId: req.params.id,
            entityLabel: `Asignación a gasto ${req.params.id}`,
            description: `Se asignó cuota ${installmentId} por ${assignedAmount} al gasto ${req.params.id}.`,
            metadata: { expenseId: req.params.id, installmentId, assignedAmount }
        });

        res.status(201).json(updatedSummary);
    } catch (error) {
        console.error('POST /api/admin/expenses/:id/quota-assignments error:', error);
        res.status(400).json({ message: error.message });
    }
});

app.patch('/api/admin/quota-assignments/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const { status, assignedAmount, releaseReason, notes } = req.body;
        const user = req.user?.username || req.user?.email || 'Admin';

        const assignment = await ExpenseQuotaAssignment.findById(req.params.id);
        if (!assignment) return res.status(404).json({ message: 'Asignación no encontrada' });

        if (status === 'liberada') {
            const summary = await releaseQuotaAssignment(assignment._id, user, releaseReason);
            return res.json(summary);
        }

        if (assignedAmount !== undefined) {
            const summary = await assignQuotaToExpense({
                expenseId: assignment.expenseId,
                installmentId: assignment.installmentId,
                assignedAmount,
                user,
                notes: notes || assignment.notes
            });
            return res.json(summary);
        }

        res.json({ message: 'Sin cambios solicitados' });
    } catch (error) {
        console.error('PATCH /api/admin/quota-assignments/:id error:', error);
        res.status(400).json({ message: error.message });
    }
});

app.delete('/api/admin/quota-assignments/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const user = req.user?.username || req.user?.email || 'Admin';
        const reason = req.query.reason || 'Asignación eliminada por el usuario';

        const summary = await releaseQuotaAssignment(req.params.id, user, reason);

        await logAudit({
            req,
            action: 'ASIGNACION_CUOTA_LIBERADA',
            module: 'finanzas',
            entityType: 'ExpenseQuotaAssignment',
            entityId: req.params.id,
            entityLabel: `Asignación ${req.params.id} liberada`,
            description: `Se liberó la asignación ${req.params.id}.`,
            metadata: { assignmentId: req.params.id, reason }
        });

        res.json(summary);
    } catch (error) {
        console.error('DELETE /api/admin/quota-assignments/:id error:', error);
        res.status(400).json({ message: error.message });
    }
});

app.get('/api/admin/installments/search-for-expense', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const { currency, search, expenseId, limit } = req.query;
        const results = await searchQuotasForExpense({
            currency,
            search,
            expenseId,
            limit: limit ? parseInt(limit, 10) : 50
        });
        res.json({ ok: true, installments: results });
    } catch (error) {
        console.error('GET /api/admin/installments/search-for-expense error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/installments/manual-and-assign', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const user = req.user?.username || req.user?.email || 'Admin';

        const result = await createManualQuotaAndAssign({
            ...req.body,
            user
        });

        if (result.duplicateWarning) {
            return res.status(200).json({
                duplicateWarning: true,
                duplicates: result.duplicates,
                message: result.message
            });
        }

        await logAudit({
            req,
            action: 'CUOTA_MANUAL_CREADA_DESDE_GASTO',
            module: 'cuotas',
            entityType: 'Installment',
            entityId: result.installment._id,
            entityLabel: `Cuota manual ${result.installment.concept || ''}`,
            description: `Se creó cuota manual para deudor ${result.installment.customerName} por ${result.installment.currency} ${result.installment.amount}.`,
            metadata: { installmentId: result.installment._id, expenseId: req.body.expenseId }
        });

        res.status(201).json(result);
    } catch (error) {
        console.error('POST /api/admin/installments/manual-and-assign error:', error);
        res.status(400).json({ message: error.message });
    }
});

app.get('/api/admin/installments/:id/expense-assignments', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const result = await getQuotaCoveredExpenses(req.params.id);
        res.json(result);
    } catch (error) {
        console.error('GET /api/admin/installments/:id/expense-assignments error:', error);
        res.status(error.message.includes('no encontrada') ? 404 : 400).json({ message: error.message });
    }
});

// ========================================== //
// ============ INSTALLMENTS V2 ============= //
// ========================================== //

app.get('/api/admin/installments', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const query = {};
        if (req.query.saleId) query.saleId = req.query.saleId;
        if (req.query.clientId) query.clientId = req.query.clientId;
        if (req.query.vehicleId) query.vehicleId = req.query.vehicleId;
        if (req.query.status) query.status = req.query.status;

        const installments = await Installment.find(query)
            .populate({
                path: 'saleId',
                select: '_id salePrice saleCurrency salesperson status saleDate financingDetails installmentsCount',
                populate: [
                    { path: 'clientId', select: 'firstName lastName fullName phone dni dniCuit email' },
                    { path: 'vehicleId', select: 'brand name year plateOrVin color' }
                ]
            })
            .populate('clientId', 'firstName lastName fullName phone dni dniCuit email')
            .populate('vehicleId', 'brand name year plateOrVin color')
            .sort({ dueDate: 1, installmentNumber: 1 })
            .lean();

        const planProgressMap = buildInstallmentPlanProgressMap(installments);

        // Buscar transacciones asociadas
        const installmentIds = installments.map(i => i._id);
        const transactions = await Transaction.find({
            installmentId: { $in: installmentIds },
            status: { $ne: 'anulado' }
        }).lean();

        // Agrupar transacciones por installmentId
        const txByInstallment = {};
        transactions.forEach(tx => {
            const instId = tx.installmentId.toString();
            if (!txByInstallment[instId]) txByInstallment[instId] = [];
            txByInstallment[instId].push(tx);
        });

        // Inyectar financeSummary
        const enrichedInstallments = installments.map(inst => {
            const instId = inst._id.toString();
            const instTxs = txByInstallment[instId] || [];

            const financeSummary = {
                ingresosARS: 0,
                egresosARS: 0,
                balanceARS: 0,
                ingresosUSD: 0,
                egresosUSD: 0,
                balanceUSD: 0,
                linkedTransactions: instTxs
            };

            instTxs.forEach(tx => {
                const amount = Number(tx.amount) || 0;
                if (tx.currency === 'ARS') {
                    if (tx.type === 'Ingreso') financeSummary.ingresosARS += amount;
                    if (tx.type === 'Egreso') financeSummary.egresosARS += amount;
                } else if (tx.currency === 'USD') {
                    if (tx.type === 'Ingreso') financeSummary.ingresosUSD += amount;
                    if (tx.type === 'Egreso') financeSummary.egresosUSD += amount;
                }
            });

            financeSummary.balanceARS = financeSummary.ingresosARS - financeSummary.egresosARS;
            financeSummary.balanceUSD = financeSummary.ingresosUSD - financeSummary.egresosUSD;

            const client = resolveInstallmentClient(inst);
            const vehicle = resolveInstallmentVehicle(inst);
            const planProgress = getInstallmentPlanProgress(inst, planProgressMap);

            return {
                ...inst,
                client,
                vehicle,
                totalInstallments: planProgress.totalInstallments,
                planProgress,
                financeSummary
            };
        });

        res.json(enrichedInstallments);
    } catch (error) {
        console.error('Error fetching installments:', error);
        res.status(500).json({ message: error.message });
    }
});

// 1. Vista mensual con navegación por mes/año, criterios, estados, buscador y pendientes anteriores
app.get('/api/admin/installments/monthly', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const {
            month,
            year,
            criteria = 'original', // 'original' | 'rescheduled' | 'collected'
            status = 'todas',      // 'todas' | 'pendiente' | 'pagada' | 'reprogramada'
            search = '',
            onlyPreviousPending = 'false'
        } = req.query;

        const now = new Date();
        const y = parseInt(year) || now.getFullYear();
        const m = parseInt(month) || (now.getMonth() + 1);

        // Rango mensual en zona horaria Argentina (UTC-3)
        const startOfMonth = new Date(Date.UTC(y, m - 1, 1, 3, 0, 0, 0));
        const endOfMonth = new Date(Date.UTC(y, m, 1, 2, 59, 59, 999));

        const allActiveInstallments = await Installment.find({ status: { $ne: 'anulada' } })
            .populate({
                path: 'saleId',
                select: '_id salePrice saleCurrency salesperson status saleDate financingDetails installmentsCount',
                populate: [
                    { path: 'clientId', select: 'firstName lastName fullName phone dni dniCuit email' },
                    { path: 'vehicleId', select: 'brand name year plateOrVin color price currency purchasePrice' }
                ]
            })
            .populate('clientId', 'firstName lastName fullName phone dni dniCuit email')
            .populate('vehicleId', 'brand name year plateOrVin color price currency purchasePrice')
            .sort({ dueDate: 1, installmentNumber: 1 })
            .lean();

        const planProgressMap = buildInstallmentPlanProgressMap(allActiveInstallments);

        const installmentIds = allActiveInstallments.map(i => i._id);
        const transactions = await Transaction.find({
            installmentId: { $in: installmentIds },
            status: { $ne: 'anulado' }
        }).lean();

        const txByInstallment = {};
        transactions.forEach(tx => {
            const instId = tx.installmentId?.toString();
            if (instId) {
                if (!txByInstallment[instId]) txByInstallment[instId] = [];
                txByInstallment[instId].push(tx);
            }
        });

        // Contar cuotas pendientes de meses anteriores
        let previousPendingCount = 0;
        allActiveInstallments.forEach(inst => {
            const paid = Number(inst.paidAmount || 0);
            const total = Number(inst.amount || 0);
            const isFullyPaid = paid >= total || inst.status === 'pagada' || inst.status === 'pagada_manual';
            const effDue = inst.isRescheduled && inst.rescheduledDate ? new Date(inst.rescheduledDate) : new Date(inst.originalDueDate || inst.dueDate);
            if (!isFullyPaid && effDue < startOfMonth) {
                previousPendingCount++;
            }
        });

        const showOnlyPrev = onlyPreviousPending === 'true';

        const filteredByDate = allActiveInstallments.filter(inst => {
            const origDue = new Date(inst.originalDueDate || inst.dueDate);
            const effDue = inst.isRescheduled && inst.rescheduledDate ? new Date(inst.rescheduledDate) : origDue;
            const paid = Number(inst.paidAmount || 0);
            const total = Number(inst.amount || 0);
            const isFullyPaid = paid >= total || inst.status === 'pagada' || inst.status === 'pagada_manual';

            if (showOnlyPrev) {
                return !isFullyPaid && effDue < startOfMonth;
            }

            if (criteria === 'rescheduled') {
                return effDue >= startOfMonth && effDue <= endOfMonth;
            } else if (criteria === 'collected') {
                const txs = txByInstallment[inst._id.toString()] || [];
                const hasTxInMonth = txs.some(tx => {
                    const txDate = new Date(tx.date || tx.createdAt);
                    return txDate >= startOfMonth && txDate <= endOfMonth;
                });
                const paidDate = inst.paidDate || inst.paymentDate;
                const hasPaidDateInMonth = paidDate && (new Date(paidDate) >= startOfMonth && new Date(paidDate) <= endOfMonth);
                return hasTxInMonth || hasPaidDateInMonth;
            } else {
                return origDue >= startOfMonth && origDue <= endOfMonth;
            }
        });

        const enrichedItems = filteredByDate.map(inst => {
            const instId = inst._id.toString();
            const instTxs = txByInstallment[instId] || [];
            const amount = Number(inst.amount || 0);
            const paidAmount = Number(inst.paidAmount || 0);
            const pendingAmount = Math.max(0, amount - paidAmount);
            const currency = inst.currency === 'USD' ? 'USD' : 'ARS';

            const origDueDate = inst.originalDueDate ? new Date(inst.originalDueDate) : new Date(inst.dueDate);
            const effectiveDueDate = inst.isRescheduled && inst.rescheduledDate ? new Date(inst.rescheduledDate) : origDueDate;

            const isFullyPaid = paidAmount >= amount || inst.status === 'pagada' || inst.status === 'pagada_manual';
            const isPartial = paidAmount > 0 && !isFullyPaid;
            const isRescheduled = Boolean(inst.isRescheduled && !isFullyPaid);

            let mainStatus = 'PENDIENTE';
            if (isFullyPaid) {
                mainStatus = 'PAGADO';
            } else if (isRescheduled) {
                mainStatus = 'REPROGRAMADO';
            }

            const today = new Date();
            const isOverdue = !isFullyPaid && today > effectiveDueDate;
            const daysOverdue = isOverdue ? Math.max(1, Math.floor((today - effectiveDueDate) / (1000 * 60 * 60 * 24))) : 0;
            const isAgreedDateOverdue = Boolean(isRescheduled && inst.rescheduledDate && today > new Date(inst.rescheduledDate));

            const client = resolveInstallmentClient(inst);
            const vehicle = resolveInstallmentVehicle(inst);
            const planProgress = getInstallmentPlanProgress(inst, planProgressMap);

            return {
                ...inst,
                client,
                vehicle,
                totalInstallments: planProgress.totalInstallments,
                planProgress,
                currency,
                amount,
                paidAmount,
                pendingAmount,
                originalDueDate: origDueDate,
                effectiveDueDate,
                mainStatus,
                isFullyPaid,
                isPartial,
                isRescheduled,
                isOverdue,
                daysOverdue,
                isAgreedDateOverdue,
                linkedTransactions: instTxs
            };
        });

        const filteredByStatus = enrichedItems.filter(item => {
            if (status === 'todas') return true;
            if (status === 'pendiente') return item.mainStatus === 'PENDIENTE';
            if (status === 'pagada') return item.mainStatus === 'PAGADO';
            if (status === 'reprogramada') return item.mainStatus === 'REPROGRAMADO';
            return true;
        });

        const finalItems = filteredByStatus.filter(item => {
            if (!search || !search.trim()) return true;
            const q = search.trim().toLowerCase();
            const clientText = `${item.client?.fullName || ''} ${item.client?.firstName || ''} ${item.client?.lastName || ''} ${item.client?.phone || ''} ${item.client?.dni || ''}`.toLowerCase();
            const vehicleText = `${item.vehicle?.brand || ''} ${item.vehicle?.name || ''} ${item.vehicle?.plateOrVin || ''}`.toLowerCase();
            const saleText = `${item.saleId?._id || ''}`.toLowerCase();
            return clientText.includes(q) || vehicleText.includes(q) || saleText.includes(q);
        });

        const summary = {
            ars: {
                totalExpected: 0,
                totalCollected: 0,
                totalPending: 0,
                countTotal: 0,
                countPaid: 0,
                countPending: 0,
                countRescheduled: 0
            },
            usd: {
                totalExpected: 0,
                totalCollected: 0,
                totalPending: 0,
                countTotal: 0,
                countPaid: 0,
                countPending: 0,
                countRescheduled: 0
            }
        };

        enrichedItems.forEach(item => {
            const bucket = item.currency === 'USD' ? summary.usd : summary.ars;
            bucket.totalExpected += item.amount;
            bucket.totalCollected += item.paidAmount;
            bucket.totalPending += item.pendingAmount;
            bucket.countTotal++;
            if (item.mainStatus === 'PAGADO') bucket.countPaid++;
            else if (item.mainStatus === 'REPROGRAMADO') bucket.countRescheduled++;
            else bucket.countPending++;
        });

        res.json({
            ok: true,
            month: m,
            year: y,
            criteria,
            status,
            previousPendingCount,
            summary,
            items: finalItems,
            totalItems: finalItems.length
        });
    } catch (error) {
        console.error('Error in GET /api/admin/installments/monthly:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});


app.get('/api/admin/installments/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Installment ID inv├ílido' });
        }
        if (isSalesRole(req.user)) return res.status(403).json({ message: 'Sin permisos financieros' });
        const installment = await Installment.findById(req.params.id)
            .populate('clientId', 'firstName lastName fullName phone email')
            .populate('vehicleId', 'brand name year price currency plateOrVin')
            .populate('saleId', 'salePrice saleCurrency status paymentMethod')
            .lean();

        if (!installment) return res.status(404).json({ message: 'Installment not found' });

        const transactions = await Transaction.find({
            installmentId: installment._id,
            status: { $ne: 'anulado' }
        }).lean();

        const financeSummary = {
            ingresosARS: 0,
            egresosARS: 0,
            balanceARS: 0,
            ingresosUSD: 0,
            egresosUSD: 0,
            balanceUSD: 0,
            linkedTransactions: transactions
        };

        transactions.forEach(tx => {
            const amount = Number(tx.amount) || 0;
            if (tx.currency === 'ARS') {
                if (tx.type === 'Ingreso') financeSummary.ingresosARS += amount;
                if (tx.type === 'Egreso') financeSummary.egresosARS += amount;
            } else if (tx.currency === 'USD') {
                if (tx.type === 'Ingreso') financeSummary.ingresosUSD += amount;
                if (tx.type === 'Egreso') financeSummary.egresosUSD += amount;
            }
        });

        financeSummary.balanceARS = financeSummary.ingresosARS - financeSummary.egresosARS;
        financeSummary.balanceUSD = financeSummary.ingresosUSD - financeSummary.egresosUSD;

        res.json({ ...installment, financeSummary });
    } catch (error) {
        console.error('Error fetching installment details:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/installments/monthly-plan', authenticateToken,
    requirePermission(PERMISSIONS.FINANZAS_WRITE), requirePermission(PERMISSIONS.CLIENTES_READ), async (req, res) => {
    const input = req.body ?? {};
    const { clientId, planId } = input;
    if (![clientId, planId].every(id => typeof id === 'string' && mongoose.isValidObjectId(id))) {
        return res.status(400).json({ message: 'Seleccioná un cliente del CRM y volvé a intentar.' });
    }
    let schedule;
    try {
        schedule = buildMonthlyPlan(input);
    } catch (error) {
        return res.status(400).json({ message: error.message });
    }
    try {
        await connectDB();
        const client = await Client.findById(clientId).select('fullName firstName lastName phone').lean();
        if (!client) return res.status(404).json({ message: 'El cliente ya no está disponible.' });
        const author = req.user.email || req.user.role;
        const existing = async () => {
            const rows = await Installment.find({ monthlyPlanId: planId }).sort({ installmentNumber: 1 }).lean();
            if (!rows.length) return null;
            if (rows.length !== schedule.length || rows.some((row, i) => String(row.clientId) !== clientId ||
                +row.originalDueDate !== +schedule[i].originalDueDate || row.amount !== schedule[i].amount || row.currency !== schedule[i].currency)) {
                return res.status(409).json({ message: 'El identificador ya corresponde a otro plan.' });
            }
            return res.json({ count: rows.length, firstDueDate: schedule[0].dueDate });
        };
        try {
            await mongoose.connection.transaction(session => Installment.insertMany(schedule.map((row, i) => ({
                ...row,
                ...(i === 0 && { _id: planId }),
                monthlyPlanId: planId,
                monthlyPlanSize: schedule.length,
                source: 'manual',
                clientId: client._id,
                customerName: client.fullName || [client.firstName, client.lastName].filter(Boolean).join(' '),
                customerPhone: client.phone,
                concept: 'Plan mensual de cuotas',
                status: 'pendiente',
                createdBy: author,
                installmentAuditLog: [{ action: 'PLAN_GENERADO', user: author }]
            })), { session }));
        } catch (error) {
            if (error.code === 11000) {
                const response = await existing();
                if (response) return response;
            }
            throw error;
        }
        res.status(201).json({ count: schedule.length, firstDueDate: schedule[0].dueDate });
    } catch (error) {
        console.error('Error creando plan mensual:', error);
        res.status(500).json({ message: 'No se pudo crear el plan mensual.' });
    }
});

app.patch('/api/admin/installments/:id/monthly-plan-status', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    const { collected } = req.body ?? {};
    if (!mongoose.isValidObjectId(req.params.id) || typeof collected !== 'boolean') {
        return res.status(400).json({ message: 'Estado de cuota inválido.' });
    }
    try {
        await connectDB();
        const author = req.user.email || req.user.role;
        const planItem = { _id: req.params.id, monthlyPlanId: { $exists: true }, source: 'manual' };
        const item = await Installment.findOne(planItem).lean();
        if (!item) return res.status(404).json({ message: 'Cuota del plan no encontrada.' });
        if (await Transaction.exists({ installmentId: item._id, status: { $ne: 'anulado' } })) {
            return res.status(409).json({ message: 'La cuota tiene un movimiento registrado. Revisá el cobro desde su historial.' });
        }
        const states = collected
            ? { status: { $in: ['pendiente', 'vencida', 'reprogramada'] }, paidAmount: 0 }
            : { status: 'pagada_manual', monthlyPlanCollected: true, paidAmount: item.amount };
        const fields = {
            monthlyPlanCollected: collected,
            status: collected ? 'pagada_manual' : item.isRescheduled ? 'reprogramada' : 'pendiente',
            paidAmount: collected ? item.amount : 0,
            updatedBy: author
        };
        const updated = await Installment.findOneAndUpdate({ ...planItem, ...states, updatedAt: item.updatedAt }, {
            $set: { ...fields, ...(collected && { paymentDate: new Date() }) },
            ...(!collected && { $unset: { paymentDate: 1 } }),
            $push: { installmentAuditLog: {
                action: collected ? 'CUOTA_MARCADA_PAGADA_MANUAL' : 'CUOTA_EDITADA',
                details: collected ? 'Marcada como cobrada sin asiento de caja.' : 'Marca de cobro revertida.',
                user: author
            } }
        }, { new: true, runValidators: true });
        if (!updated) return res.status(409).json({ message: 'La cuota cambió. Actualizá la lista y revisá su estado.' });
        res.json(updated);
    } catch (error) {
        console.error('Error al actualizar estado de cuota mensual:', error);
        res.status(500).json({ message: 'No se pudo actualizar la cuota.' });
    }
});

app.post('/api/admin/installments', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const user = req.user ? (req.user.email || req.user.role) : 'System';
        const { saleId, clientId, vehicleId, installmentNumber, dueDate, amount, currency, notes, status, source, customerName, customerPhone, concept, paymentMethod } = req.body;
        const isManual = source === 'manual';

        if ((!isManual && !saleId) || (!isManual && !installmentNumber) || !dueDate || amount === undefined || !currency) {
            return res.status(400).json({
                message: 'Faltan campos obligatorios: número de cuota, vencimiento, importe o moneda.',
                missing: {
                    saleId: !isManual && !saleId,
                    installmentNumber: !isManual && !installmentNumber,
                    dueDate: !dueDate,
                    amount: amount === undefined,
                    currency: !currency
                }
            });
        }

        const sanitizeOptionalObjectId = (value) => {
            if (!value) return undefined;
            if (typeof value === "string" && value.trim() === "") return undefined;
            return value;
        };

        let cleanSaleId = sanitizeOptionalObjectId(saleId);
        let cleanClientId = sanitizeOptionalObjectId(clientId);
        let cleanVehicleId = sanitizeOptionalObjectId(vehicleId);

        if (!isManual && (!cleanSaleId || !mongoose.Types.ObjectId.isValid(cleanSaleId))) {
            return res.status(400).json({ message: "saleId inválido o faltante" });
        }
        if (cleanSaleId && !mongoose.Types.ObjectId.isValid(cleanSaleId)) {
            return res.status(400).json({ message: "saleId inválido" });
        }

        // Si viene vinculada a venta, verificar existencia y autocompletar cliente/vehículo si faltan
        if (cleanSaleId) {
            const saleDoc = await Sale.findById(cleanSaleId).lean();
            if (!saleDoc) {
                return res.status(404).json({ message: "La venta asociada no existe." });
            }
            if (!cleanClientId && saleDoc.clientId) {
                cleanClientId = String(saleDoc.clientId);
            }
            if (!cleanVehicleId && saleDoc.vehicleId) {
                cleanVehicleId = String(saleDoc.vehicleId);
            }

            // Prevención de duplicación de cuotas: verificar si ya existe este número de cuota activa
            const instNum = Number(installmentNumber) || 1;
            const existingDuplicate = await Installment.findOne({
                saleId: cleanSaleId,
                installmentNumber: instNum,
                status: { $ne: 'anulada' }
            }).lean();

            if (existingDuplicate) {
                return res.status(409).json({
                    message: `Ya existe la cuota número ${instNum} para esta venta. Por favor verificá los números o editá la cuota existente.`
                });
            }
        }

        if (cleanClientId && !mongoose.Types.ObjectId.isValid(cleanClientId)) {
            return res.status(400).json({ message: "clientId inválido" });
        }
        if (cleanVehicleId && !mongoose.Types.ObjectId.isValid(cleanVehicleId)) {
            return res.status(400).json({ message: "vehicleId inválido" });
        }

        const newInstallment = new Installment({
            ...(cleanSaleId && { saleId: cleanSaleId }),
            ...(cleanClientId && { clientId: cleanClientId }),
            ...(cleanVehicleId && { vehicleId: cleanVehicleId }),
            source: isManual ? 'manual' : 'venta',
            customerName: isManual ? customerName : undefined,
            customerPhone: isManual ? customerPhone : undefined,
            concept: isManual ? concept : undefined,
            paymentMethod: isManual ? paymentMethod : undefined,
            installmentNumber: isManual ? (installmentNumber || 1) : installmentNumber,
            dueDate,
            amount,
            currency,
            status: status || 'pendiente',
            notes,
            createdBy: user,
            installmentAuditLog: [{
                action: 'CUOTA_CREADA',
                details: isManual ? 'Cuenta por cobrar manual creada' : 'Cuota manual creada',
                user: user
            }]
        });

        const savedInstallment = await newInstallment.save();

        await logAudit({
            req,
            action: 'CUOTA_CREADA',
            module: 'cuotas',
            entityType: 'Installment',
            entityId: savedInstallment._id,
            entityLabel: `Cuota ${savedInstallment.installmentNumber} (${savedInstallment.currency} ${savedInstallment.amount})`,
            description: `Se cre├│ la cuota manual n├║mero ${savedInstallment.installmentNumber} por ${savedInstallment.currency} ${savedInstallment.amount}.`,
            metadata: { saleId: savedInstallment.saleId, amount: savedInstallment.amount, currency: savedInstallment.currency }
        });

        res.status(201).json(savedInstallment);
    } catch (error) {
        console.error('Error creating installment:', error);
        res.status(400).json({ message: error.message });
    }
});

app.post('/api/admin/installments/:id/pay', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        let isTreasuryUnlocked = false;
        try {
            const token = req.headers['x-treasury-token'] || req.headers['x-treasury-auth'];
            if (token) isTreasuryUnlocked = jwt.verify(token, JWT_SECRET).purpose === 'strategic_treasury';
        } catch { /* a locked treasury keeps the collection pending distribution */ }
        const result = await payInstallmentAtomic(req.user, req.params.id,
            { ...req.body, idempotencyKey: req.body.idempotencyKey || req.headers['x-idempotency-key'] }, { isTreasuryUnlocked });
        if (!result.duplicate) {
            try { await logAudit({ req, action: 'COBRO_CUOTA', module: 'cuotas', entityType: 'Installment',
                entityId: result.installment._id, entityLabel: `Cuota ${result.installment.installmentNumber}`,
                description: `Cobro de ${result.transaction.currency} ${result.transaction.amount} registrado.` }); } catch { /* installment and transaction keep their own audit */ }
        }
        res.json({ message: 'Cobro registrado correctamente', installment: result.installment,
            transaction: result.transaction, treasuryIntegration: result.treasuryIntegration, duplicate: result.duplicate });
    } catch (error) {
        res.status(error.status || 503).json({ message: error.status ? error.message : 'No se pudo registrar el cobro. Reintentá con el mismo identificador.' });
    }
});

app.patch('/api/admin/installments/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Installment ID inválido' });
        }
        const { installment: updatedInst, cashSync, hasChanges, actionStr, auditDetails } = await updateInstallmentWithCashSync(
            req.user,
            req.params.id,
            req.body || {}
        );

        if (hasChanges) {
            try {
                await logAudit({
                    req,
                    action: actionStr,
                    module: 'cuotas',
                    entityType: 'Installment',
                    entityId: updatedInst._id,
                    entityLabel: `Cuota ${updatedInst.installmentNumber}`,
                    description: auditDetails || `Se actualizó la cuota (estado: ${updatedInst.status}).`,
                    metadata: {
                        status: updatedInst.status,
                        amount: updatedInst.amount,
                        currency: updatedInst.currency,
                        cashSync
                    }
                });
            } catch { /* installment and transaction keep their own audit */ }
        }

        res.json({ ...updatedInst, cashSync });
    } catch (error) {
        console.error('Error updating installment:', error);
        res.status(error.status || 400).json({ message: error.message });
    }
});

app.delete('/api/admin/installments/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Installment ID inv├ílido' });
        }
        if (!req.user || (req.user.role !== 'owner' && req.user.role !== 'admin')) {
            return res.status(403).json({ message: 'Solo owner/admin pueden eliminar cuotas.' });
        }

        const installment = await Installment.findById(req.params.id);
        if (!installment) return res.status(404).json({ message: 'Cuota no encontrada' });

        const linkedTx = await Transaction.findOne({
            installmentId: installment._id,
            status: { $ne: 'anulado' }
        });

        if (linkedTx) {
            return res.status(400).json({
                message: 'No se puede eliminar esta cuota porque tiene movimientos financieros vinculados. Pod├®s anularla, pero no borrarla.'
            });
        }

        if (installment.paidAmount > 0 || installment.status === 'pagada') {
            return res.status(400).json({
                message: 'No se puede eliminar una cuota que registra cobros o figura pagada.'
            });
        }

        installment.status = 'anulada';
        await installment.save();

        await logAudit({
            req,
            action: 'CUOTA_ELIMINADA_DEFINITIVAMENTE',
            module: 'cuotas',
            entityType: 'Installment',
            entityId: installment._id,
            entityLabel: `Cuota ${installment.installmentNumber}`,
            description: `Se elimin├│ definitivamente la cuota ${installment.installmentNumber} de importe ${installment.amount}.`,
            metadata: { saleId: installment.saleId }
        });

        res.json({ message: 'Cuota eliminada definitivamente.' });

    } catch (error) {
        console.error('Error deleting installment:', error);
        res.status(500).json({ message: error.message });
    }
});

// ==========================================
// CUOTAS Y COBRANZAS: VISTA MENSUAL, REPROGRAMACIONES Y AUDITORÍA
// ==========================================

// 2. Reprogramar cuota con nueva fecha y motivo obligatorio
app.post('/api/admin/installments/:id/reschedule', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { id } = req.params;
        const { newDate, reason, notes } = req.body;

        if (!reason || !String(reason).trim()) {
            return res.status(400).json({ ok: false, message: 'El motivo de la reprogramación es obligatorio.' });
        }
        if (!newDate) {
            return res.status(400).json({ ok: false, message: 'La nueva fecha acordada es obligatoria.' });
        }
        const parsedNewDate = new Date(newDate);
        if (isNaN(parsedNewDate.getTime())) {
            return res.status(400).json({ ok: false, message: 'La fecha ingresada no es válida.' });
        }

        const installment = await Installment.findById(id);
        if (!installment) return res.status(404).json({ ok: false, message: 'Cuota no encontrada' });

        if (installment.status === 'pagada' || installment.status === 'pagada_manual' || (installment.paidAmount >= installment.amount)) {
            return res.status(400).json({ ok: false, message: 'No se puede reprogramar una cuota que ya está completamente pagada.' });
        }
        if (installment.status === 'anulada') {
            return res.status(400).json({ ok: false, message: 'No se puede reprogramar una cuota anulada.' });
        }

        if (!installment.originalDueDate) {
            installment.originalDueDate = installment.dueDate;
        }

        const previousDate = installment.rescheduledDate || installment.dueDate;
        const userStr = req.user?.name || req.user?.email || req.user?.username || 'Admin';

        if (!installment.rescheduleHistory) {
            installment.rescheduleHistory = [];
        }

        installment.rescheduleHistory.push({
            previousDate,
            newDate: parsedNewDate,
            reason: String(reason).trim(),
            notes: notes ? String(notes).trim() : '',
            user: userStr,
            date: new Date()
        });

        installment.isRescheduled = true;
        installment.rescheduledDate = parsedNewDate;
        installment.rescheduledReason = String(reason).trim();
        installment.rescheduledBy = userStr;
        installment.status = 'reprogramada';

        if (!installment.installmentAuditLog) installment.installmentAuditLog = [];
        installment.installmentAuditLog.push({
            action: 'CUOTA_REPROGRAMADA',
            user: userStr,
            date: new Date(),
            description: `Cuota reprogramada al ${parsedNewDate.toLocaleDateString('es-AR')}. Motivo: ${String(reason).trim()}`,
            metadata: { previousDate, newDate: parsedNewDate, reason: String(reason).trim() }
        });

        await installment.save();

        res.json({
            ok: true,
            message: 'Cuota reprogramada con éxito.',
            installment
        });
    } catch (error) {
        console.error('Error in POST /api/admin/installments/:id/reschedule:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 3. Cancelar reprogramación y restaurar fecha original
app.post('/api/admin/installments/:id/cancel-reschedule', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { id } = req.params;
        const { cancelReason } = req.body;

        if (!cancelReason || !String(cancelReason).trim()) {
            return res.status(400).json({ ok: false, message: 'El motivo para cancelar la reprogramación es obligatorio.' });
        }

        const installment = await Installment.findById(id);
        if (!installment) return res.status(404).json({ ok: false, message: 'Cuota no encontrada' });

        if (!installment.isRescheduled) {
            return res.status(400).json({ ok: false, message: 'Esta cuota no tiene una reprogramación activa para cancelar.' });
        }

        const userStr = req.user?.name || req.user?.email || req.user?.username || 'Admin';

        if (Array.isArray(installment.rescheduleHistory) && installment.rescheduleHistory.length > 0) {
            const activeResched = [...installment.rescheduleHistory].reverse().find(r => !r.isCancelled);
            if (activeResched) {
                activeResched.isCancelled = true;
                activeResched.cancelReason = String(cancelReason).trim();
            }
        }

        installment.isRescheduled = false;
        installment.rescheduledDate = null;
        installment.rescheduledReason = null;
        installment.rescheduledBy = null;

        const now = new Date();
        const origDueDate = new Date(installment.originalDueDate || installment.dueDate);
        const paid = Number(installment.paidAmount || 0);
        const amount = Number(installment.amount || 0);

        if (paid >= amount) {
            installment.status = 'pagada';
        } else if (paid > 0) {
            installment.status = 'parcial';
        } else if (now > origDueDate) {
            installment.status = 'vencida';
        } else {
            installment.status = 'pendiente';
        }

        if (!installment.installmentAuditLog) installment.installmentAuditLog = [];
        installment.installmentAuditLog.push({
            action: 'CUOTA_REPROGRAMACION_CANCELADA',
            user: userStr,
            date: new Date(),
            description: `Reprogramación cancelada. Se restableció el vencimiento original. Motivo: ${String(cancelReason).trim()}`,
            metadata: { cancelReason: String(cancelReason).trim() }
        });

        await installment.save();

        res.json({
            ok: true,
            message: 'Reprogramación cancelada y vencimiento original restablecido.',
            installment
        });
    } catch (error) {
        console.error('Error in POST /api/admin/installments/:id/cancel-reschedule:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 4. Consultar historial completo de reprogramaciones, cobros y auditoría de una cuota
app.get('/api/admin/installments/:id/history', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const { id } = req.params;
        const installment = await Installment.findById(id)
            .populate({
                path: 'saleId',
                select: '_id salePrice saleCurrency salesperson status saleDate financingDetails installmentsCount',
                populate: [
                    { path: 'clientId', select: 'firstName lastName fullName phone dni dniCuit email' },
                    { path: 'vehicleId', select: 'brand name year plateOrVin color' }
                ]
            })
            .populate('clientId', 'firstName lastName fullName phone dni dniCuit email')
            .populate('vehicleId', 'brand name year plateOrVin color')
            .lean();
        if (!installment) return res.status(404).json({ ok: false, message: 'Cuota no encontrada' });

        const siblingFilter = installment.saleId?._id
            ? { saleId: installment.saleId._id, status: { $ne: 'anulada' } }
            : (installment.monthlyPlanId
                ? { monthlyPlanId: installment.monthlyPlanId, status: { $ne: 'anulada' } }
                : { _id: installment._id });
        const siblingInstallments = await Installment.find(siblingFilter)
            .select('_id saleId monthlyPlanId monthlyPlanSize installmentNumber amount paidAmount status clientId vehicleId')
            .lean();
        const planProgressMap = buildInstallmentPlanProgressMap(
            siblingInstallments.map((item) => (String(item._id) === String(installment._id) ? installment : item))
        );
        const planProgress = getInstallmentPlanProgress(installment, planProgressMap);
        const client = resolveInstallmentClient(installment);
        const vehicle = resolveInstallmentVehicle(installment);

        const transactions = await Transaction.find({
            installmentId: installment._id,
            status: { $ne: 'anulado' }
        }).sort({ date: -1 }).lean();

        res.json({
            ok: true,
            installment: {
                ...installment,
                client,
                vehicle,
                totalInstallments: planProgress.totalInstallments,
                planProgress
            },
            client,
            vehicle,
            planProgress,
            rescheduleHistory: installment.rescheduleHistory || [],
            installmentAuditLog: installment.installmentAuditLog || [],
            transactions
        });
    } catch (error) {
        console.error('Error in GET /api/admin/installments/:id/history:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/sales/:id/installments/generate', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Sale ID inv├ílido' });
        }
        const user = req.user ? (req.user.email || req.user.role) : 'System';
        const saleId = req.params.id;
        const { totalAmount, baseAmount, interestPercent, currency, installmentsCount, firstDueDate, frequency, notes, allowAppend } = req.body;

        const base = Number(baseAmount || totalAmount);
        const interest = Number(interestPercent || 0);
        const finalTotal = Math.round(base * (1 + interest / 100));

        if (!finalTotal || finalTotal <= 0) return res.status(400).json({ message: 'Total amount must be greater than 0' });
        if (!installmentsCount || installmentsCount <= 0) return res.status(400).json({ message: 'Installments count must be greater than 0' });
        if (!firstDueDate) return res.status(400).json({ message: 'First due date is required' });

        const sale = await Sale.findById(saleId);
        if (!sale) return res.status(404).json({ message: 'Sale not found' });

        const existingInstallments = await Installment.find({ saleId, status: { $ne: 'anulada' } }).sort({ installmentNumber: -1 });

        if (existingInstallments.length > 0 && !allowAppend) {
            return res.status(400).json({ message: 'Ya existen cuotas activas para esta venta.' });
        }

        let startNumber = 1;
        if (existingInstallments.length > 0) {
            startNumber = existingInstallments[0].installmentNumber + 1;
        }

        const baseInstAmount = Math.floor(finalTotal / installmentsCount);
        const remainder = finalTotal - (baseInstAmount * installmentsCount);

        const newInstallments = [];
        let currentDate = new Date(firstDueDate);

        const sanitizeOptionalObjectId = (value) => {
            if (!value) return undefined;
            if (typeof value === "string" && value.trim() === "") return undefined;
            if (typeof value === "object" && value._id) return value._id;
            return value;
        };
        const cleanClientId = sanitizeOptionalObjectId(sale.clientId);
        const cleanVehicleId = sanitizeOptionalObjectId(sale.vehicleId);

        for (let i = 0; i < installmentsCount; i++) {
            let amount = baseInstAmount;
            if (i === installmentsCount - 1) {
                amount += remainder;
            }

            newInstallments.push(new Installment({
                saleId: sale._id,
                ...(cleanClientId && { clientId: cleanClientId }),
                ...(cleanVehicleId && { vehicleId: cleanVehicleId }),
                installmentNumber: startNumber + i,
                dueDate: new Date(currentDate),
                amount,
                currency,
                status: 'pendiente',
                notes: notes || `Generada en plan de ${installmentsCount} cuotas. Base: ${base}. Inter├®s: ${interest}%.`,
                createdBy: user,
                installmentAuditLog: [{
                    action: 'PLAN_GENERADO',
                    details: `Cuota ${i+1} de ${installmentsCount} generada por sistema. Base: ${base}. Inter├®s: ${interest}%.`,
                    user: user
                }]
            }));

            // Frequency = mensual por ahora
            currentDate.setMonth(currentDate.getMonth() + 1);
        }

        const savedInstallments = await Installment.insertMany(newInstallments);
        res.status(201).json(savedInstallments);

    } catch (error) {
        console.error('Error generating installments:', error);
        res.status(400).json({ message: error.message });
    }
});

app.delete('/api/admin/sales/:id/installments', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Sale ID inválido' });
        }

        const saleId = req.params.id;

        // Removed safety checks per user request: deleting plan forcefully.

        await Installment.updateMany({ saleId }, { status: 'anulada' });

        await logAudit({
            req,
            action: 'PLAN_ELIMINADO',
            module: 'cuotas',
            entityType: 'Sale',
            entityId: saleId,
            entityLabel: `Venta ${saleId}`,
            description: `Se eliminó completamente el plan de cuotas de la venta.`,
            metadata: { saleId }
        });

        res.json({ message: 'Plan de cuotas eliminado exitosamente.' });
    } catch (error) {
        console.error('Error deleting installment plan:', error);
        res.status(500).json({ message: error.message });
    }
});


// ====================
// CRM TASKS ENDPOINTS
// ====================

const mySpaceTaskMarker = /\[MI_ESPACIO_[A-Z_]+\]/i;
const isPersonalCrmTask = description => mySpaceTaskMarker.test(String(description || ''));
const canAdministerPersonalTasks = user => ['owner', 'admin'].includes(user?.role);
const ownsCrmTask = (task, user) => Boolean(task.assignedTo) && String(task.assignedTo) === String(user.id);

// GET all active tasks
app.get('/api/admin/crm-tasks', authenticateToken, requirePermission(PERMISSIONS.AGENDA_READ), async (req, res) => {
    try {
        await connectDB();
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        const query = req.query.scope === 'my-space' ? { assignedTo: req.user.id }
            : req.user.role === 'owner' ? {}
                : { $or: [{ source: { $ne: 'publication_quality' },
                    ...(!canAdministerPersonalTasks(req.user) && { description: { $not: mySpaceTaskMarker } }) },
                { assignedTo: req.user.id }] };
        const tasks = await CrmTask.find(query)
            .populate('clientId', 'firstName lastName fullName phone')
            .populate('vehicleId', 'brand name plate')
            .populate('saleId', '_id')
            .populate('installmentId', 'installmentNumber amount currency')
            .sort({ dueDate: 1 });
        res.json(tasks);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST new task
app.post('/api/admin/crm-tasks', authenticateToken, requirePermission(PERMISSIONS.AGENDA_WRITE), async (req, res) => {
    try {
        await connectDB();

        // Validation to prevent empty string cast to ObjectId errors
        const cleanObjectId = (val) => {
            if (!val) return undefined;
            if (typeof val === 'object') return val._id || val.id || undefined;
            const text = String(val).trim();
            return text ? text : undefined;
        };

        const taskData = { ...req.body };
        if (taskData.source === 'publication_quality' || Object.hasOwn(taskData, 'publication')) {
            return res.status(403).json({ message: 'Usá Control de publicaciones.' });
        }
        if (taskData.clientId) taskData.clientId = cleanObjectId(taskData.clientId);
        if (taskData.vehicleId) taskData.vehicleId = cleanObjectId(taskData.vehicleId);
        if (taskData.saleId) taskData.saleId = cleanObjectId(taskData.saleId);
        if (taskData.installmentId) taskData.installmentId = cleanObjectId(taskData.installmentId);
        if (taskData.leadId) taskData.leadId = cleanObjectId(taskData.leadId);
        if (isPersonalCrmTask(taskData.description)) {
            taskData.assignedTo = req.user.id;
            taskData.assignedAt = new Date();
        }

        const newTask = new CrmTask({
            ...taskData,
            user: req.user?.username || 'CRM_V2'
        });

        const savedTask = await newTask.save();
        res.status(201).json(savedTask);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// PATCH task
app.patch('/api/admin/crm-tasks/:id', authenticateToken, requirePermission(PERMISSIONS.AGENDA_WRITE), async (req, res) => {
    try {
        await connectDB();

        const updateData = { ...req.body };
        const task = await CrmTask.findById(req.params.id);
        if (!task) return res.status(404).json({ message: 'Task not found' });
        if (task.source === 'publication_quality' || updateData.source === 'publication_quality' || Object.hasOwn(updateData, 'publication')) {
            return res.status(403).json({ message: 'Usá Control de publicaciones.' });
        }

        const wasPersonal = isPersonalCrmTask(task.description);
        const becomesPersonal = isPersonalCrmTask(updateData.description === undefined ? task.description : updateData.description);
        if (!canAdministerPersonalTasks(req.user)) {
            if ((wasPersonal || becomesPersonal) && !ownsCrmTask(task, req.user)) {
                return res.status(404).json({ message: 'Tarea no encontrada.' });
            }
            if (wasPersonal || becomesPersonal) {
                const requestedAssignee = updateData.assignedTo?._id || updateData.assignedTo;
                if (requestedAssignee !== undefined && String(requestedAssignee) !== String(req.user.id)) {
                    return res.status(403).json({ message: 'No podés reasignar una tarea personal.' });
                }
                updateData.assignedTo = req.user.id;
                // Editing the visible description must not accidentally publish
                // private notes to the shared calendar by removing their marker.
                if (wasPersonal && !becomesPersonal) {
                    updateData.description = task.description.match(mySpaceTaskMarker)[0] + '\n' + String(updateData.description || '');
                }
            }
            // Recheck ownership/privacy at save time if another screen reassigns
            // or privatizes the task after the initial read.
            task.$where = { assignedTo: task.assignedTo || null,
                description: task.description === undefined ? { $exists: false } : task.description };
        }

        let oldAssigned = task.assignedTo ? task.assignedTo.toString() : null;
        let newAssigned = updateData.assignedTo === "" ? null : updateData.assignedTo;

        if (updateData.assignedTo !== undefined && oldAssigned !== newAssigned) {
            task.assignedTo = newAssigned;
            task.assignedAt = new Date();

            await logAudit({
                req,
                action: newAssigned ? 'RESPONSABLE_ASIGNADO' : 'RESPONSABLE_REMOVIDO',
                module: 'agenda',
                entityType: 'CrmTask',
                entityId: task._id,
                entityLabel: task.title,
                description: `Se reasign├│ la tarea.`,
                metadata: { oldAssigned, newAssigned }
            });
        }

        // Handle completion/cancellation dates
        if (updateData.status === 'completada') {
            task.status = 'completada';
            task.completedAt = new Date();
        } else if (updateData.status === 'cancelada') {
            task.status = 'cancelada';
            task.canceledAt = new Date();
        } else if (updateData.status === 'pendiente') {
            task.status = 'pendiente';
            task.completedAt = undefined;
            task.canceledAt = undefined;
        }

        if (updateData.title) task.title = updateData.title;
        if (updateData.description !== undefined) task.description = updateData.description;
        if (updateData.priority) task.priority = updateData.priority;
        if (updateData.dueDate) task.dueDate = updateData.dueDate;
        if (updateData.dueTime !== undefined) task.dueTime = updateData.dueTime;

        await task.save();
        res.json(task);
    } catch (error) {
        if (error.name === 'DocumentNotFoundError') return res.status(409).json({ message: 'La tarea cambió en otra pantalla. Actualizá antes de guardar.' });
        res.status(400).json({ message: error.message });
    }
});

// ========================================== //
// ============ NOTIFICACIONES ============= //
// ========================================== //

app.get('/api/admin/notifications', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const userRole = req.user?.role || 'solo_lectura';
        const userId = req.user?.userId || req.user?.email || 'unknown';
        const perms = req.user?.permissions || [];

        const isOwnerAdmin = ['owner', 'admin'].includes(userRole);
        const isVentas = isSalesRole(req.user);
        const canReadFinance = isOwnerAdmin || perms.includes('finanzas.read');
        const canReadInstallments = isOwnerAdmin || perms.includes('cuotas.read');
        const canReadTasks = isOwnerAdmin || perms.includes('agenda.read') || isVentas;
        const canReadDocs = isOwnerAdmin || perms.includes('documentacion.read') || isVentas;
        const canReadPostventa = isOwnerAdmin || perms.includes('postventa.read') || isVentas;
        const canReadReservations = isOwnerAdmin || perms.includes('reservas.read') || isVentas;
        const canReadLeads = isOwnerAdmin || perms.includes('leads.read') || isVentas;

        let rawNotifs = [];
        const now = new Date();
        const startOfToday = new Date(now.setHours(0,0,0,0));
        const in7Days = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);

        // 1. CUOTAS
        if (canReadInstallments) {
            const ownSaleIds = isVentas ? await Sale.find(sellerScope(req.user)).distinct('_id') : null;
            const installments = await Installment.find({ status: { $in: ['pendiente', 'parcial'] }, ...(isVentas ? { saleId: { $in: ownSaleIds } } : {}) })
                .select('dueDate installmentNumber currency amount saleId status')
                .populate('saleId', 'clientId vehicleId')
                .lean();

            installments.forEach(inst => {
                if (!inst.dueDate) return;
                const dueDate = new Date(inst.dueDate);
                dueDate.setHours(0,0,0,0);

                if (dueDate < startOfToday) {
                    rawNotifs.push({
                        type: 'installment_overdue',
                        severity: 'danger',
                        title: 'Cuota Vencida',
                        description: `La cuota ${inst.installmentNumber} (${inst.currency} ${inst.amount}) está vencida.`,
                        module: 'cuotas',
                        entityType: 'Installment',
                        entityId: inst._id.toString(),
                        href: '/admin/cuotas',
                        dueDate: inst.dueDate
                    });
                } else if (dueDate <= in7Days) {
                    rawNotifs.push({
                        type: 'installment_due_soon',
                        severity: 'warning',
                        title: 'Cuota Próxima a Vencer',
                        description: `La cuota ${inst.installmentNumber} vence el ${new Date(inst.dueDate).toLocaleDateString('es-AR')}.`,
                        module: 'cuotas',
                        entityType: 'Installment',
                        entityId: inst._id.toString(),
                        href: '/admin/cuotas',
                        dueDate: inst.dueDate
                    });
                }
            });
        }

        // 2. TAREAS (CrmTasks)
        if (canReadTasks) {
            const tasksQuery = { status: 'pendiente', ...(req.user.role === 'owner' ? {} : {
                $or: [{ source: { $ne: 'publication_quality' } }, { assignedTo: req.user.id }]
            }) };
            const tasks = await CrmTask.find(tasksQuery)
                .select('title dueDate status assignedTo')
                .lean();

            tasks.forEach(task => {
                if (!isOwnerAdmin && task.assignedTo && task.assignedTo.toString() !== req.user?.userId) return;

                if (!task.dueDate) return;
                const dueDate = new Date(task.dueDate);
                dueDate.setHours(0,0,0,0);

                if (dueDate < startOfToday) {
                    rawNotifs.push({
                        type: 'task_overdue',
                        severity: 'danger',
                        title: 'Tarea Vencida',
                        description: task.title,
                        module: 'agenda',
                        entityType: 'CrmTask',
                        entityId: task._id.toString(),
                        href: '/admin/agenda',
                        dueDate: task.dueDate
                    });
                } else if (dueDate.getTime() === startOfToday.getTime()) {
                    rawNotifs.push({
                        type: 'task_today',
                        severity: 'warning',
                        title: 'Tarea para Hoy',
                        description: task.title,
                        module: 'agenda',
                        entityType: 'CrmTask',
                        entityId: task._id.toString(),
                        href: '/admin/agenda',
                        dueDate: task.dueDate
                    });
                }
            });
        }

        // 3. DOCUMENTACION / ENTREGAS / POSTVENTA
        if (canReadDocs || canReadPostventa) {
            const activeSales = await Sale.find({ status: { $in: ['confirmada', 'pendiente_entrega', 'entregada'] }, ...sellerScope(req.user) })
                .select('assignedTo documentationStatus expedienteStatus deliveryStatus actualDeliveryDate status postSaleStatus createdAt estimatedDeliveryDate updatedAt')
                .lean();

            activeSales.forEach(sale => {
                if (!isOwnerAdmin && sale.assignedTo && sale.assignedTo.toString() !== req.user?.userId) return;

                // Doc
                if (canReadDocs && sale.documentationStatus !== 'completo' && !['entregado', 'cancelado'].includes(sale.expedienteStatus)) {
                    rawNotifs.push({
                        type: 'documentation_pending',
                        severity: 'warning',
                        title: 'Documentaci├│n Incompleta',
                        description: `La venta ${sale._id.toString().slice(-6).toUpperCase()} tiene doc pendiente.`,
                        module: 'documentacion',
                        entityType: 'Sale',
                        entityId: sale._id.toString(),
                        href: '/admin/documentacion',
                        dueDate: sale.createdAt
                    });
                }
                // Entrega
                if (canReadDocs && sale.deliveryStatus !== 'entregado' && sale.status !== 'entregada' && !sale.actualDeliveryDate) {
                    rawNotifs.push({
                        type: 'delivery_pending',
                        severity: 'info',
                        title: 'Entrega Pendiente',
                        description: `Veh├¡culo pendiente de entrega (Venta ${sale._id.toString().slice(-6).toUpperCase()}).`,
                        module: 'documentacion',
                        entityType: 'Sale',
                        entityId: sale._id.toString(),
                        href: '/admin/documentacion',
                        dueDate: sale.estimatedDeliveryDate || sale.createdAt
                    });
                }
                // Postventa
                if (canReadPostventa && sale.postSaleStatus === 'incidencia') {
                    rawNotifs.push({
                        type: 'postventa_incident',
                        severity: 'danger',
                        title: 'Incidencia Postventa',
                        description: `Hay una incidencia abierta en la venta ${sale._id.toString().slice(-6).toUpperCase()}.`,
                        module: 'postventa',
                        entityType: 'Sale',
                        entityId: sale._id.toString(),
                        href: `/admin/postventa`,
                        dueDate: sale.updatedAt
                    });
                }
            });
        }

        // 4. RESERVAS
        if (canReadReservations) {
            const reservations = await Reservation.find({ status: 'activa', ...sellerScope(req.user) }).lean();
            reservations.forEach(res => {
                if (!isOwnerAdmin && res.assignedTo && res.assignedTo.toString() !== req.user?.userId) return;
                rawNotifs.push({
                    type: 'reservation_pending',
                    severity: 'info',
                    title: 'Reserva Activa',
                    description: `Reserva activa pendiente de conversi├│n.`,
                    module: 'reservas',
                    entityType: 'Reservation',
                    entityId: res._id.toString(),
                    href: '/admin/reservas',
                    dueDate: res.validUntil || res.createdAt
                });
            });
        }

        // 5. LEADS
        if (canReadLeads) {
            const leads = await Lead.find({ crmStatus: { $in: ['nuevo', 'contactado', 'interesado', 'seguimiento'] } }).lean();
            leads.forEach(lead => {
                if (!isOwnerAdmin && lead.assignedTo && lead.assignedTo.toString() !== req.user?.userId) return;

                const lastAct = new Date(lead.lastActivityAt || lead.createdAt);
                if ((now - lastAct) > 3 * 24 * 60 * 60 * 1000) {
                    rawNotifs.push({
                        type: 'lead_without_followup',
                        severity: 'warning',
                        title: 'Lead sin seguimiento',
                        description: `El lead ${lead.name} lleva 3 d├¡as sin actividad.`,
                        module: 'leads',
                        entityType: 'Lead',
                        entityId: lead._id.toString(),
                        href: '/admin/leads',
                        dueDate: lastAct
                    });
                }
            });
        }



        // 5. AUDITOR├ìA CR├ìTICA (Solo owner/admin)
        if (isOwnerAdmin) {
            const criticalLogs = await AuditLog.find({
                action: { $in: ['LOGIN_FALLIDO', 'CUOTA_ELIMINADA_DEFINITIVAMENTE', 'MOVIMIENTO_ANULADO', 'ROL_ACTUALIZADO'] },
                createdAt: { $gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) } // ultimos 3 dias
            }).lean();

            criticalLogs.forEach(log => {
                rawNotifs.push({
                    type: 'audit_critical',
                    severity: 'danger',
                    title: 'Alerta de Seguridad',
                    description: `${log.action} por ${log.userId}`,
                    module: 'auditoria',
                    entityType: 'AuditLog',
                    entityId: log._id.toString(),
                    href: '/admin/auditoria',
                    dueDate: log.createdAt
                });
            });
        }

        // 6. METAS (TEAM GOALS)
        const canReadGoals = isOwnerAdmin || perms.includes('metas.read');
        if (canReadGoals) {
            const activeGoals = await TeamGoal.find({ active: true }).populate('userId', 'name email role active').lean();
            if (activeGoals.length > 0) {
                const goalsProgress = await getGoalsProgress(activeGoals);
                goalsProgress.forEach(goal => {
                    // Si no es admin y es una meta de otro usuario, ignorar
                    const reqUserId = req.user?.userId || req.user?._id;
                    if (!isOwnerAdmin && reqUserId && goal.userId?._id?.toString() !== reqUserId.toString()) return;

                    const nowTime = new Date().getTime();
                    const startT = new Date(goal.startDate).getTime();
                    const endT = new Date(goal.endDate).getTime();
                    const timePassedPercent = Math.min(((nowTime - startT) / (endT - startT)) * 100, 100);

                    const baseNotif = {
                        module: 'metas',
                        entityType: 'TeamGoal',
                        entityId: goal.goalId.toString(),
                        href: '/admin/metas',
                        dueDate: goal.endDate
                    };

                    if (goal.status === 'vencido') {
                        rawNotifs.push({ ...baseNotif, type: 'goal_overdue', severity: 'danger', title: 'Meta Vencida', description: `La meta de ${goal.userId?.name} cerr├│ sin cumplirse al 100%.` });
                    } else if (goal.overallPercent >= 120) {
                        rawNotifs.push({ ...baseNotif, type: 'goal_exceeded', severity: 'success', title: 'Meta Superada', description: `┬í${goal.userId?.name} super├│ la meta (${goal.overallPercent}%)!` });
                    } else if (goal.status === 'cumplido') {
                        rawNotifs.push({ ...baseNotif, type: 'goal_completed', severity: 'success', title: 'Meta Cumplida', description: `┬í${goal.userId?.name} alcanz├│ el 100% de la meta!` });
                    } else if (goal.status === 'sin_avance' && (nowTime - startT) > 3 * 24 * 60 * 60 * 1000) {
                        rawNotifs.push({ ...baseNotif, type: 'goal_no_progress', severity: 'warning', title: 'Meta Sin Avance', description: `La meta de ${goal.userId?.name} lleva varios d├¡as en 0%.` });
                    } else if (goal.overallPercent < timePassedPercent - 20 && timePassedPercent > 10) {
                        // Atrasado: va un 20% por detr├ís del tiempo ideal
                        rawNotifs.push({ ...baseNotif, type: 'goal_behind', severity: 'warning', title: 'Meta Atrasada', description: `${goal.userId?.name} va por debajo del progreso esperado (${goal.overallPercent}%).` });
                    } else if ((endT - nowTime) <= 3 * 24 * 60 * 60 * 1000 && (endT - nowTime) > 0 && goal.overallPercent < 100) {
                        rawNotifs.push({ ...baseNotif, type: 'goal_due_soon', severity: 'warning', title: 'Meta Pr├│xima a Vencer', description: `La meta de ${goal.userId?.name} vence en menos de 3 d├¡as y va al ${goal.overallPercent}%.` });
                    }
                });
            }
        }

        rawNotifs.push(...await getIssueReportNotifications(req.user));

        // Generar notificationKey para cada una
        const notifications = rawNotifs.map(n => {
            const keyBase = `${n.module}_${n.type}_${n.entityId}_${n.dueDate ? new Date(n.dueDate).getTime() : 'nodate'}`;
            n.id = keyBase; // usamos la misma key como id para el map del front
            n.createdAt = n.dueDate || new Date(); // fallback para ordenar
            return n;
        });

        // Filtrar le├¡das
        const keys = notifications.map(n => n.id);
        const readStates = await NotificationReadState.find({ userId, notificationKey: { $in: keys } }).lean();
        const readKeys = new Set(readStates.map(rs => rs.notificationKey));

        const finalNotifs = notifications.map(n => ({
            ...n,
            read: readKeys.has(n.id)
        })).sort((a, b) => {
            const aNewReport = a.type === 'issue_report_created' && !a.read;
            const bNewReport = b.type === 'issue_report_created' && !b.read;
            return Number(bNewReport) - Number(aNewReport) || new Date(b.createdAt) - new Date(a.createdAt);
        }).slice(0, 100);

        res.json(finalNotifs);
    } catch (error) {
        console.error('Error fetching notifications:', error);
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/notifications/:key/read', authenticateToken, async (req, res) => {
    try {
        const userId = req.user?.userId || req.user?.email || 'unknown';
        const { key } = req.params;

        await NotificationReadState.findOneAndUpdate(
            { userId, notificationKey: key },
            { readAt: new Date() },
            { upsert: true }
        );

        res.json({ message: 'Marked as read' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/notifications/read-all', authenticateToken, async (req, res) => {
    try {
        const userId = req.user?.userId || req.user?.email || 'unknown';
        const { keys } = req.body; // array de ids/keys

        if (keys && Array.isArray(keys) && keys.length > 0) {
            const operations = keys.map(key => ({
                updateOne: {
                    filter: { userId, notificationKey: key },
                    update: { readAt: new Date() },
                    upsert: true
                }
            }));
            await NotificationReadState.bulkWrite(operations);

            await logAudit({
                req,
                action: 'NOTIFICACIONES_MARCADAS_LEIDAS',
                module: 'sistema',
                entityType: 'Notification',
                entityLabel: 'Bulk',
                description: `Se marcaron ${keys.length} notificaciones como le├¡das.`,
                metadata: { count: keys.length }
            });
        }

        res.json({ message: 'All requested marked as read' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});



// ========================================== //
// ============ TEAM DASHBOARD ============== //
// ========================================== //

app.get('/api/admin/team-dashboard', authenticateToken, requirePermission(PERMISSIONS.PRODUCTIVIDAD_READ), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canReadTeam = ['owner', 'admin'].includes(userRole) || perms.includes('equipo.read');
        if (!canReadTeam) {
            return res.status(403).json({ message: 'Sin permisos para ver el dashboard del equipo.' });
        }

        const activeUsers = await AdminUser.find({ active: true }).select('name email role lastLoginAt').lean();

        const tasks = await CrmTask.find({ status: 'pendiente' }).select('title dueDate assignedTo priority').lean();
        const leads = await Lead.find({ crmStatus: { $in: ['nuevo', 'contactado', 'interesado', 'seguimiento'] } }).select('name crmStatus assignedTo lastActivityAt').lean();
        const reservations = await Reservation.find({ status: 'activa' }).select('status assignedTo expiresAt _id').lean();
        const sales = await Sale.find({ status: { $in: ['confirmada', 'pendiente_entrega', 'entregada'] } }).select('status documentationStatus postSaleStatus assignedTo _id').lean();

        // Audit Logs (recent 100 max for active users context)
        const recentLogs = await AuditLog.find({
            createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
        }).sort({ createdAt: -1 }).limit(200).select('userId action module entityLabel createdAt').lean();

        // Obtener Metas Activas y Progreso
        const activeGoals = await TeamGoal.find({ active: true }).lean();
        const goalsProgress = await getGoalsProgress(activeGoals);

        // Agrupar por assignedTo
        const teamData = activeUsers.map(user => {
            const uid = user._id.toString();
            const uTasks = tasks.filter(t => t.assignedTo && t.assignedTo.toString() === uid);
            const uLeads = leads.filter(l => l.assignedTo && l.assignedTo.toString() === uid);
            const uReservations = reservations.filter(r => r.assignedTo && r.assignedTo.toString() === uid);
            const uSales = sales.filter(s => s.assignedTo && s.assignedTo.toString() === uid);

            const today = new Date().setHours(0,0,0,0);
            const overdueTasks = uTasks.filter(t => t.dueDate && new Date(t.dueDate).setHours(0,0,0,0) < today);

            const uLogs = recentLogs.filter(l => l.userId === user.email || l.userId === user.name).slice(0, 5);

            const uGoals = goalsProgress.filter(g => g.userId?._id?.toString() === uid || g.userId?.toString() === uid);

            let goalSummary = {
                activeGoals: uGoals.length,
                completedGoals: uGoals.filter(g => g.status === 'cumplido' || g.status === 'superado').length,
                behindGoals: uGoals.filter(g => g.status === 'atrasado').length,
                overdueGoals: uGoals.filter(g => g.status === 'vencido').length,
                exceededGoals: uGoals.filter(g => g.status === 'superado').length,
                averageCompletion: uGoals.length ? Math.round(uGoals.reduce((a, b) => a + b.overallPercent, 0) / uGoals.length) : 0,
                mainStatus: uGoals.length === 0 ? 'sin_meta' :
                            uGoals.some(g => g.status === 'vencido') ? 'vencido' :
                            uGoals.some(g => g.status === 'atrasado') ? 'atrasado' :
                            uGoals.some(g => g.status === 'proximo_vencer') ? 'proximo_vencer' :
                            uGoals.every(g => g.status === 'cumplido' || g.status === 'superado') ? 'cumplido' : 'en_progreso'
            };

            return {
                ...user,
                stats: {
                    pendingTasks: uTasks.length,
                    overdueTasks: overdueTasks.length,
                    activeLeads: uLeads.length,
                    activeReservations: uReservations.length,
                    activeSales: uSales.length,
                    pendingDocs: uSales.filter(s => s.documentationStatus !== 'completo').length,
                    criticalPostSales: uSales.filter(s => ['incidencia', 'pendiente', 'contactado'].includes(s.postSaleStatus)).length
                },
                recentActivity: uLogs,
                goalSummary
            };
        });

        const unassigned = {
            tasks: tasks.filter(t => !t.assignedTo),
            leads: leads.filter(l => !l.assignedTo),
            reservations: reservations.filter(r => !r.assignedTo),
            sales: sales.filter(s => !s.assignedTo)
        };

        const globalStats = {
            totalUsers: activeUsers.length,
            totalVentas: activeUsers.filter(u => u.role === 'ventas').length,
            totalAdmin: activeUsers.filter(u => u.role === 'administrativo').length,
            totalTasks: tasks.length,
            totalOverdueTasks: tasks.filter(t => t.dueDate && new Date(t.dueDate).setHours(0,0,0,0) < new Date().setHours(0,0,0,0)).length,
            totalLeads: leads.length,
            totalUnassignedLeads: unassigned.leads.length,
            totalSales: sales.length,
            totalCriticalPostSales: sales.filter(s => ['incidencia', 'pendiente', 'contactado'].includes(s.postSaleStatus)).length
        };

        res.json({
            teamData,
            unassigned,
            globalStats
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/team-dashboard/:userId', authenticateToken, requirePermission(PERMISSIONS.PRODUCTIVIDAD_READ), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canReadTeam = ['owner', 'admin'].includes(userRole) || perms.includes('equipo.read');
        if (!canReadTeam) {
            return res.status(403).json({ message: 'Sin permisos para ver el dashboard del equipo.' });
        }

        const targetUserId = req.params.userId;
        const targetUser = await AdminUser.findById(targetUserId).select('name email role active lastLoginAt').lean();

        if (!targetUser) return res.status(404).json({ message: 'Usuario no encontrado' });

        const tasks = await CrmTask.find({ assignedTo: targetUserId }).lean();
        const leads = await Lead.find({ assignedTo: targetUserId }).lean();
        const reservations = await Reservation.find({ assignedTo: targetUserId }).populate('clientId', 'fullName').populate('vehicleId', 'brand name model year').lean();
        const sales = await Sale.find({ assignedTo: targetUserId }).populate('clientId', 'fullName').populate('vehicleId', 'brand name model year').lean();

        const recentLogs = await AuditLog.find({
            userId: { $in: [targetUser.email, targetUser.name] },
            createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }).sort({ createdAt: -1 }).limit(30).lean();

        const activeGoals = await TeamGoal.find({ userId: targetUserId, active: true }).lean();
        const goalsProgress = await getGoalsProgress(activeGoals);

        res.json({
            user: targetUser,
            tasks,
            leads,
            reservations,
            sales,
            recentLogs,
            goals: goalsProgress
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ========================================== //
// ============ PRODUCTIVIDAD =============== //
// ========================================== //
app.get('/api/admin/team-productivity', authenticateToken, requirePermission(PERMISSIONS.PRODUCTIVIDAD_READ), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canReadProd = ['owner', 'admin'].includes(userRole) || perms.includes('productividad.read');
        if (!canReadProd) {
            return res.status(403).json({ message: 'Sin permisos para ver productividad.' });
        }

        let { period, userId, role, module } = req.query;

        // Determinar fechas
        const now = new Date();
        let fromDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000); // 30d default
        if (period === '7d') fromDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        else if (period === '90d') fromDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        else if (period === 'year') fromDate = new Date(now.getFullYear(), 0, 1);

        // Filtro usuarios
        let userFilter = { active: true };
        if (userId) userFilter._id = userId;
        if (role) userFilter.role = role;

        const users = await AdminUser.find(userFilter).select('name email role lastLoginAt').lean();
        const userEmailsAndNames = users.flatMap(u => [u.email, u.name]);

        // Filtro AuditLog
        let auditQuery = {
            createdAt: { $gte: fromDate },
            userId: { $in: userEmailsAndNames }
        };
        if (module) auditQuery.module = module;

        const logs = await AuditLog.find(auditQuery).select('userId module action createdAt').lean();

        // Obtener estado actual de las entidades asignadas a los usuarios
        const userIdsObj = users.map(u => u._id);
        const tasks = await CrmTask.find({ assignedTo: { $in: userIdsObj } }).select('status dueDate assignedTo').lean();
        const leads = await Lead.find({ assignedTo: { $in: userIdsObj } }).select('crmStatus assignedTo').lean();
        const sales = await Sale.find({ assignedTo: { $in: userIdsObj } }).select('status postSaleStatus documentationStatus assignedTo').lean();
        const reservations = await Reservation.find({ assignedTo: { $in: userIdsObj } }).select('status assignedTo').lean();

        // Procesar datos diarios globales
        const dailyActivityMap = {};
        const moduleActivityMap = {};

        logs.forEach(log => {
            const dateStr = new Date(log.createdAt).toISOString().split('T')[0];

            if (!dailyActivityMap[dateStr]) dailyActivityMap[dateStr] = new Set();
            dailyActivityMap[dateStr].add(log._id.toString());

            if (!moduleActivityMap[log.module]) moduleActivityMap[log.module] = 0;
            moduleActivityMap[log.module]++;
        });

        const dailyActivity = Object.entries(dailyActivityMap).map(([date, actionsSet]) => ({
            date,
            actions: actionsSet.size
        })).sort((a,b) => a.date.localeCompare(b.date));

        // Metas
        const activeGoals = await TeamGoal.find({ active: true }).lean();
        const goalsProgress = await getGoalsProgress(activeGoals);

        // Procesar datos por usuario
        const today = new Date().setHours(0,0,0,0);
        const usersProductivity = users.map(user => {
            const uidStr = user._id.toString();
            const uLogs = logs.filter(l => l.userId === user.email || l.userId === user.name);
            const uTasks = tasks.filter(t => t.assignedTo?.toString() === uidStr);
            const uLeads = leads.filter(l => l.assignedTo?.toString() === uidStr);
            const uSales = sales.filter(s => s.assignedTo?.toString() === uidStr);
            const uReservations = reservations.filter(r => r.assignedTo?.toString() === uidStr);

            const completedTasks = uTasks.filter(t => t.status === 'completada').length;
            const pendingTasks = uTasks.filter(t => t.status === 'pendiente');
            const overdueTasks = pendingTasks.filter(t => t.dueDate && new Date(t.dueDate).setHours(0,0,0,0) < today).length;

            const leadsWorked = uLogs.filter(l => l.module === 'leads').length;
            const salesUpdated = uLogs.filter(l => l.module === 'ventas').length;
            const postSaleDocs = uSales.filter(s => s.documentationStatus === 'completo' || s.postSaleStatus === 'cerrado').length;

            const score = completedTasks + leadsWorked + salesUpdated + postSaleDocs - (overdueTasks * 2);

            let lastActivityDate = null;
            if (uLogs.length > 0) {
                lastActivityDate = uLogs.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt))[0].createdAt;
            }

            const uGoals = goalsProgress.filter(g => g.userId?._id?.toString() === uidStr || g.userId?.toString() === uidStr);
            let goalSummary = {
                activeGoals: uGoals.length,
                completedGoals: uGoals.filter(g => g.status === 'cumplido' || g.status === 'superado').length,
                behindGoals: uGoals.filter(g => g.status === 'atrasado').length,
                overdueGoals: uGoals.filter(g => g.status === 'vencido').length,
                exceededGoals: uGoals.filter(g => g.status === 'superado').length,
                averageCompletion: uGoals.length ? Math.round(uGoals.reduce((a, b) => a + b.overallPercent, 0) / uGoals.length) : 0,
                mainStatus: uGoals.length === 0 ? 'sin_meta' :
                            uGoals.some(g => g.status === 'vencido') ? 'vencido' :
                            uGoals.some(g => g.status === 'atrasado') ? 'atrasado' :
                            uGoals.some(g => g.status === 'proximo_vencer') ? 'proximo_vencer' :
                            uGoals.every(g => g.status === 'cumplido' || g.status === 'superado') ? 'cumplido' : 'en_progreso'
            };

            return {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                totalActions: uLogs.length,
                lastActivityAt: lastActivityDate,
                tasksCompleted: completedTasks,
                tasksOverdue: overdueTasks,
                leadsWorked,
                reservationsManaged: uReservations.length,
                salesUpdated,
                postSaleManaged: postSaleDocs,
                score,
                goalSummary
            };
        }).sort((a,b) => b.score - a.score);

        // Resumen
        const summary = {
            totalActions: logs.length,
            activeUsers: users.length,
            usersNoActivity: usersProductivity.filter(u => u.totalActions === 0).length,
            totalTasksCompleted: tasks.filter(t => t.status === 'completada').length,
            totalTasksOverdue: tasks.filter(t => t.status === 'pendiente' && t.dueDate && new Date(t.dueDate).setHours(0,0,0,0) < today).length,
            totalLeadsWorked: leads.length,
            totalSalesUpdated: sales.length,
            totalPostSalesManaged: sales.filter(s => s.documentationStatus === 'completo' || s.postSaleStatus === 'cerrado').length
        };

        const lowActivityUsers = usersProductivity.filter(u => u.totalActions === 0 || u.tasksOverdue > 5);

        res.json({
            summary,
            usersProductivity,
            dailyActivity,
            moduleActivityMap,
            lowActivityUsers
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ========================================== //
// ====== COMUNICACIONES (COMM LOGS) ======== //
// ========================================== //

app.get('/api/admin/communication-logs', authenticateToken, requirePermission(PERMISSIONS.COMMUNICATIONLOGS_READ), async (req, res) => {
    try {
        await connectDB();
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const userId = req.user?.id || req.user?.userId;

        const canRead = ['owner', 'admin'].includes(userRole) || perms.includes('communicationLogs.read') || perms.includes('ventas.read');
        if (!canRead) return res.status(403).json({ message: 'Sin permisos para ver comunicaciones.' });

        const {
            entityType, entityId, clientId, leadId, saleId, reservationId, vehicleId, assignedTo, channel, outcome, importantOnly, limit
        } = req.query;

        let query = { isDeleted: false };

        if (entityType) query.entityType = entityType;
        if (entityId) query.entityId = entityId;
        if (clientId) query.clientId = clientId;
        if (leadId) query.leadId = leadId;
        if (saleId) query.saleId = saleId;
        if (reservationId) query.reservationId = reservationId;
        if (vehicleId) query.vehicleId = vehicleId;
        if (channel) query.channel = channel;
        if (outcome) query.outcome = outcome;
        if (importantOnly === 'true') query.isImportant = true;

        if (userRole === 'ventas' || (!['owner', 'admin'].includes(userRole) && perms.includes('communicationLogs.read') && !perms.includes('equipo.read'))) {
            // Vendedores solo ven lo suyo
            query.$or = [
                { assignedTo: userId },
                { createdBy: userId }
            ];
            if (assignedTo && assignedTo === userId) query.assignedTo = assignedTo;
        } else {
            if (assignedTo) query.assignedTo = assignedTo;
        }

        let dbQuery = CommunicationLog.find(query).sort({ contactDate: -1, createdAt: -1 });
        if (limit) dbQuery = dbQuery.limit(parseInt(limit));

        const logs = await dbQuery.populate('createdBy', 'name email').populate('assignedTo', 'name email').lean();
        res.json(logs);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/communication-logs', authenticateToken, requirePermission(PERMISSIONS.COMMUNICATIONLOGS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const authUserId = req.user?.id || req.user?.userId;

        if (!authUserId || !mongoose.Types.ObjectId.isValid(authUserId)) {
            return res.status(401).json({ message: 'Usuario autenticado no v├ílido. Se requiere un usuario registrado con ID v├ílido.' });
        }

        const canWrite = ['owner', 'admin'].includes(userRole) || perms.includes('communicationLogs.write') || perms.includes('ventas.write');
        if (!canWrite) return res.status(403).json({ message: 'Sin permisos para crear comunicaciones.' });

        const cleanObjectId = (val) => (val && val.trim() !== '') ? val : null;

        const payload = req.body;
        delete payload.createdBy; // No aceptar desde el front

        let finalAssignedTo = cleanObjectId(payload.assignedTo) || authUserId;

        const newLog = new CommunicationLog({
            ...payload,
            createdBy: authUserId,
            assignedTo: finalAssignedTo
        });

        if (payload.shouldCreateTask && payload.nextActionDate) {
            const newTask = new CrmTask({
                title: `Seguimiento: ${payload.title}`,
                description: payload.notes ? payload.notes.substring(0, 500) : 'Generado desde historial de comunicaci├│n.',
                dueDate: payload.nextActionDate,
                assignedTo: finalAssignedTo,
                user: req.user?.username || req.user?.email || 'CRM_V2',
                priority: payload.isImportant ? 'alta' : 'media',
                leadId: cleanObjectId(payload.leadId),
                clientId: cleanObjectId(payload.clientId),
                saleId: cleanObjectId(payload.saleId),
                vehicleId: cleanObjectId(payload.vehicleId),
                source: 'manual'
            });
            await newTask.save();
            newLog.relatedTaskId = newTask._id;

            await logAudit({
                req,
                action: 'TAREA_CREADA',
                module: 'agenda',
                entityType: 'Task',
                entityId: newTask._id,
                entityLabel: newTask.title,
                description: `Tarea de seguimiento creada. Resumen: ${newTask.title}`
            });
        }

        await newLog.save();
        await logAudit({
            req,
            action: 'COMUNICACION_CREADA',
            module: 'communications',
            entityType: payload.entityType,
            entityId: newLog._id,
            entityLabel: newLog.title,
            description: `Canal: ${newLog.channel}, Resultado: ${newLog.outcome}`
        });

        res.status(201).json(newLog);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/communication-logs/:id', authenticateToken, requirePermission(PERMISSIONS.COMMUNICATIONLOGS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canWrite = ['owner', 'admin'].includes(userRole) || perms.includes('communicationLogs.write') || perms.includes('ventas.write');
        if (!canWrite) return res.status(403).json({ message: 'Sin permisos para editar comunicaciones.' });

        const allowedUpdates = ['channel', 'direction', 'outcome', 'title', 'notes', 'contactDate', 'nextActionDate', 'isImportant'];
        const updateData = {};
        Object.keys(req.body).forEach(key => {
            if (allowedUpdates.includes(key)) updateData[key] = req.body[key];
        });

        const updatedLog = await CommunicationLog.findOneAndUpdate(
            { _id: req.params.id, isDeleted: false },
            { $set: updateData },
            { new: true }
        );

        if (!updatedLog) return res.status(404).json({ message: 'Log no encontrado o eliminado.' });

        await logAudit({
            req,
            action: 'COMUNICACION_EDITADA',
            module: 'communications',
            entityType: updatedLog.entityType,
            entityId: updatedLog._id,
            entityLabel: updatedLog.title,
            description: `Resultado modificado a: ${updatedLog.outcome}`
        });

        res.json(updatedLog);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.delete('/api/admin/communication-logs/:id', authenticateToken, requirePermission(PERMISSIONS.COMMUNICATIONLOGS_DELETE), async (req, res) => {
    try {
        await connectDB();
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canDelete = ['owner', 'admin'].includes(userRole) || perms.includes('communicationLogs.delete');
        if (!canDelete) return res.status(403).json({ message: 'Sin permisos para eliminar comunicaciones.' });

        const log = await CommunicationLog.findOneAndUpdate(
            { _id: req.params.id },
            { $set: { isDeleted: true } }
        );

        if (!log) return res.status(404).json({ message: 'Log no encontrado.' });

        await logAudit({
            req,
            action: 'COMUNICACION_ARCHIVADA',
            module: 'communications',
            entityType: log.entityType,
            entityId: log._id,
            entityLabel: log.title,
            description: `Log archivado/eliminado.`
        });

        res.json({ message: 'Log eliminado exitosamente.' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ========================================== //
// ======== PLANTILLAS DE MENSAJES ========== //
// ========================================== //

app.get('/api/admin/message-templates', authenticateToken, requirePermission(PERMISSIONS.MESSAGETEMPLATES_READ), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const canRead = ['owner', 'admin', 'ventas', 'administrativo'].includes(userRole) || perms.includes('messageTemplates.read');

        if (!canRead) return res.status(403).json({ message: 'Sin permisos para ver plantillas.' });

        const { category, channel, activeOnly, search } = req.query;
        let query = {};

        if (category) query.category = category;
        if (channel) query.channel = channel;
        if (activeOnly === 'true') query.isActive = true;
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { body: { $regex: search, $options: 'i' } }
            ];
        }

        const templates = await MessageTemplate.find(query).sort({ category: 1, name: 1 }).lean();
        res.json(templates);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/message-templates', authenticateToken, requirePermission(PERMISSIONS.MESSAGETEMPLATES_WRITE), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const userId = req.user?.id || req.user?.userId;

        const canWrite = ['owner', 'admin'].includes(userRole) || perms.includes('messageTemplates.write');
        if (!canWrite) return res.status(403).json({ message: 'Sin permisos para crear plantillas.' });

        const newTemplate = new MessageTemplate({
            ...req.body,
            createdBy: userId
        });

        await newTemplate.save();

        await logAudit({
            req,
            action: 'PLANTILLA_CREADA',
            module: 'configuracion',
            entityType: 'MessageTemplate',
            entityId: newTemplate._id,
            entityLabel: newTemplate.name,
            description: `Categor├¡a: ${newTemplate.category}`
        });

        res.status(201).json(newTemplate);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/message-templates/:id', authenticateToken, requirePermission(PERMISSIONS.MESSAGETEMPLATES_WRITE), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const userId = req.user?.id || req.user?.userId;

        const canWrite = ['owner', 'admin'].includes(userRole) || perms.includes('messageTemplates.write');
        if (!canWrite) return res.status(403).json({ message: 'Sin permisos para editar plantillas.' });

        const updatedTemplate = await MessageTemplate.findByIdAndUpdate(
            req.params.id,
            { ...req.body, updatedBy: userId },
            { new: true }
        );

        if (!updatedTemplate) return res.status(404).json({ message: 'Plantilla no encontrada' });

        await logAudit({
            req,
            action: 'PLANTILLA_EDITADA',
            module: 'configuracion',
            entityType: 'MessageTemplate',
            entityId: updatedTemplate._id,
            entityLabel: updatedTemplate.name,
            description: `Plantilla editada. Activa: ${updatedTemplate.isActive}`
        });

        res.json(updatedTemplate);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.delete('/api/admin/message-templates/:id', authenticateToken, requirePermission(PERMISSIONS.MESSAGETEMPLATES_DELETE), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const userId = req.user?.id || req.user?.userId;

        const canDelete = ['owner', 'admin'].includes(userRole) || perms.includes('messageTemplates.delete');
        if (!canDelete) return res.status(403).json({ message: 'Sin permisos para desactivar plantillas.' });

        const template = await MessageTemplate.findByIdAndUpdate(
            req.params.id,
            { isActive: false, updatedBy: userId },
            { new: true }
        );

        if (!template) return res.status(404).json({ message: 'Plantilla no encontrada' });

        await logAudit({
            req,
            action: 'PLANTILLA_DESACTIVADA',
            module: 'configuracion',
            entityType: 'MessageTemplate',
            entityId: template._id,
            entityLabel: template.name,
            description: `Plantilla desactivada.`
        });

        res.json({ message: 'Plantilla desactivada', template });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Endpoint semilla interna para inicializar plantillas base
app.post('/api/admin/message-templates/init', authenticateToken, requirePermission(PERMISSIONS.MESSAGETEMPLATES_WRITE), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        if (!['owner', 'admin'].includes(userRole)) return res.status(403).json({ message: 'Sin permisos.' });

        const count = await MessageTemplate.countDocuments();
        if (count > 0) return res.json({ message: 'Las plantillas ya fueron inicializadas.' });

        const baseTemplates = [
            {
                name: 'Primer contacto lead',
                category: 'lead',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, ┬┐c├│mo est├ís? Te habla {{vendedor}} de AutoSporting. Recibimos tu consulta por {{vehiculo}}. ┬┐Quer├®s que te pase m├ís informaci├│n y coordinamos para verlo?',
                variables: ['nombre_cliente', 'vendedor', 'vehiculo'],
                isSystem: true
            },
            {
                name: 'Seguimiento lead sin respuesta',
                category: 'lead',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, ┬┐c├│mo est├ís? Te escribo nuevamente por la consulta del {{vehiculo}}. Si segu├¡s interesado, puedo pasarte detalles, opciones de financiaci├│n o coordinar una visita.',
                variables: ['nombre_cliente', 'vehiculo'],
                isSystem: true
            },
            {
                name: 'Pedido de documentaci├│n',
                category: 'documentation',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, para avanzar con la operaci├│n necesitamos que nos env├¡es la documentaci├│n correspondiente. Apenas la recibamos, seguimos con el proceso.',
                variables: ['nombre_cliente'],
                isSystem: true
            },
            {
                name: 'Confirmaci├│n de reserva',
                category: 'reservation',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, te confirmamos que la reserva del {{vehiculo}} qued├│ registrada. Cualquier novedad te vamos avisando por este medio.',
                variables: ['nombre_cliente', 'vehiculo'],
                isSystem: true
            },
            {
                name: 'Aviso de cuota pr├│xima',
                category: 'installment',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, te recordamos que el pr├│ximo vencimiento de tu cuota es el d├¡a {{fecha_vencimiento}} por {{monto_cuota}}. Cualquier consulta estamos a disposici├│n.',
                variables: ['nombre_cliente', 'fecha_vencimiento', 'monto_cuota'],
                isSystem: true
            },
            {
                name: 'Aviso de cuota vencida',
                category: 'installment',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, te contactamos porque figura pendiente el pago de la cuota con vencimiento {{fecha_vencimiento}}. Avisanos por favor cu├índo podr├¡as regularizarlo.',
                variables: ['nombre_cliente', 'fecha_vencimiento'],
                isSystem: true
            },
            {
                name: 'Postventa 24 hs',
                category: 'post_sale',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, ┬┐c├│mo est├ís? Te escribimos desde AutoSporting para saber c├│mo fue todo con tu veh├¡culo y si necesit├ís algo despu├®s de la entrega.',
                variables: ['nombre_cliente'],
                isSystem: true
            },
            {
                name: 'Pedido de rese├▒a Google',
                category: 'review',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, nos alegra que hayas confiado en AutoSporting. Si tu experiencia fue buena, nos ayudar├¡a mucho que nos dejes una rese├▒a en Google: {{link_google_reviews}}',
                variables: ['nombre_cliente', 'link_google_reviews'],
                isSystem: true
            },
            {
                name: 'Invitaci├│n a visitar agencia',
                category: 'lead',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, si quer├®s pod├®s acercarte a la agencia para ver la unidad personalmente y resolver cualquier duda. Coordinamos el horario que te quede c├│modo.',
                variables: ['nombre_cliente'],
                isSystem: true
            },
            {
                name: 'Reclamo postventa recibido',
                category: 'post_sale',
                channel: 'whatsapp',
                body: 'Hola {{nombre_cliente}}, recibimos tu consulta/reclamo y vamos a revisarlo internamente para darte una respuesta lo antes posible.',
                variables: ['nombre_cliente'],
                isSystem: true
            }
        ];

        const userId = req.user?.id || req.user?.userId;
        const templatesToSave = baseTemplates.map(t => ({ ...t, createdBy: userId }));

        await MessageTemplate.insertMany(templatesToSave);
        res.json({ message: 'Plantillas base creadas exitosamente.' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ========================================== //
// ============ METAS (GOALS) =============== //
// ========================================== //

app.get('/api/admin/team-goals', authenticateToken, requirePermission(PERMISSIONS.METAS_READ), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canRead = ['owner', 'admin'].includes(userRole) || perms.includes('metas.read');
        if (!canRead) {
            return res.status(403).json({ message: 'Sin permisos para ver metas.' });
        }

        const goals = await TeamGoal.find().populate('userId', 'name email role active').sort({ createdAt: -1 }).lean();
        res.json(goals);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/team-goals', authenticateToken, requirePermission(PERMISSIONS.METAS_WRITE), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canWrite = ['owner', 'admin'].includes(userRole) || perms.includes('metas.write');
        if (!canWrite) {
            return res.status(403).json({ message: 'Sin permisos para crear metas.' });
        }

        const newGoal = new TeamGoal({
            ...req.body,
            createdBy: req.user.email
        });

        await newGoal.save();

        await logAudit({
            userId: req.user.email,
            action: 'META_CREADA',
            module: 'equipo',
            description: `Meta creada para ${req.body.userId}`,
            entityId: newGoal._id,
            entityType: 'TeamGoal',
            metadata: { targets: req.body.targets }
        });

        res.status(201).json(newGoal);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.patch('/api/admin/team-goals/:id', authenticateToken, requirePermission(PERMISSIONS.METAS_WRITE), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canWrite = ['owner', 'admin'].includes(userRole) || perms.includes('metas.write');
        if (!canWrite) {
            return res.status(403).json({ message: 'Sin permisos para editar metas.' });
        }

        const goal = await TeamGoal.findById(req.params.id);
        if (!goal) return res.status(404).json({ message: 'Meta no encontrada' });

        const previousTargets = goal.targets;
        const wasActive = goal.active;

        Object.assign(goal, req.body);
        goal.updatedBy = req.user.email;

        await goal.save();

        let actionLog = 'META_EDITADA';
        if (wasActive && req.body.active === false) actionLog = 'META_DESACTIVADA';
        else if (!wasActive && req.body.active === true) actionLog = 'META_REACTIVADA';

        await logAudit({
            userId: req.user.email,
            action: actionLog,
            module: 'equipo',
            description: `Meta ${actionLog} para ${goal.userId}`,
            entityId: goal._id,
            entityType: 'TeamGoal',
            metadata: { prev: previousTargets, new: goal.targets }
        });

        res.json(goal);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// Funci├│n helper para calcular progreso
async function getGoalsProgress(activeGoals) {
    if (!activeGoals || !activeGoals.length) return [];

    const userIds = activeGoals.map(g => g.userId?._id || g.userId).filter(id => id);

    const users = await AdminUser.find({ _id: { $in: userIds } }).select('email name').lean();
    const userEmails = users.map(u => u.email);
    const userNames = users.map(u => u.name);
    const userIdentifiers = [...userEmails, ...userNames];

    const minDate = new Date(Math.min(...activeGoals.map(g => new Date(g.startDate))));
    const maxDate = new Date(Math.max(...activeGoals.map(g => new Date(g.endDate))));

    const logs = await AuditLog.find({
        createdAt: { $gte: minDate, $lte: maxDate },
        userId: { $in: userIdentifiers }
    }).lean();

    const tasks = await CrmTask.find({ assignedTo: { $in: userIds }, updatedAt: { $gte: minDate, $lte: maxDate } }).lean();
    const sales = await Sale.find({ assignedTo: { $in: userIds }, updatedAt: { $gte: minDate, $lte: maxDate } }).lean();

    return activeGoals.map(goal => {
        const uIdStr = (goal.userId?._id || goal.userId).toString();
        const userFound = users.find(u => u._id.toString() === uIdStr);
        if (!userFound) return null;

        const gStart = new Date(goal.startDate).getTime();
        const gEnd = new Date(goal.endDate).getTime();

        const uLogs = logs.filter(l =>
            (l.userId === userFound.email || l.userId === userFound.name) &&
            new Date(l.createdAt).getTime() >= gStart &&
            new Date(l.createdAt).getTime() <= gEnd
        );

        const uTasks = tasks.filter(t =>
            t.assignedTo?.toString() === uIdStr &&
            t.status === 'completada' &&
            new Date(t.updatedAt).getTime() >= gStart &&
            new Date(t.updatedAt).getTime() <= gEnd
        );

        const uSales = sales.filter(s =>
            s.assignedTo?.toString() === uIdStr &&
            new Date(s.updatedAt).getTime() >= gStart &&
            new Date(s.updatedAt).getTime() <= gEnd
        );

        const realValues = {
            tasksCompleted: uTasks.length,
            leadsWorked: uLogs.filter(l => l.module === 'leads' && ['LEAD_EDITADO', 'LEAD_ESTADO_ACTUALIZADO', 'LEAD_CREADO'].includes(l.action)).length,
            reservationsManaged: uLogs.filter(l => l.module === 'reservas' && ['RESERVA_EDITADA', 'RESERVA_CREADA', 'RESERVA_CONVERTIDA_A_VENTA'].includes(l.action)).length,
            salesUpdated: uLogs.filter(l => l.module === 'ventas' && ['VENTA_EDITADA', 'VENTA_ESTADO_ACTUALIZADO', 'VENTA_CREADA'].includes(l.action)).length,
            documentationCompleted: uSales.filter(s => s.documentationStatus === 'completo').length,
            postSalesManaged: uSales.filter(s => s.postSaleStatus === 'cerrado').length,
            reviewsRequested: 0,
            reviewsReceived: 0
        };

        let totalPercent = 0;
        let targetCount = 0;
        const progressDetail = {};

        Object.entries(goal.targets || {}).forEach(([key, targetVal]) => {
            if (targetVal > 0) {
                targetCount++;
                const real = realValues[key] || 0;
                let p = (real / targetVal) * 100;
                if (p > 100) p = 100;
                totalPercent += p;
                progressDetail[key] = { target: targetVal, real, percent: Math.round(p) };
            }
        });

        const overallPercent = targetCount > 0 ? Math.round(totalPercent / targetCount) : 0;
        let status = 'en_progreso';
        const now = new Date().getTime();
        const timePassedPercent = Math.min(((now - gStart) / (gEnd - gStart)) * 100, 100);

        if (overallPercent >= 120) status = 'superado';
        else if (overallPercent >= 100) status = 'cumplido';
        else if (now > gEnd) status = 'vencido';
        else if (overallPercent === 0 && (now - gStart) > 3 * 24 * 60 * 60 * 1000) status = 'sin_avance';
        else if ((gEnd - now) <= 3 * 24 * 60 * 60 * 1000 && overallPercent < 100) status = 'proximo_vencer';
        else if (overallPercent < timePassedPercent - 20 && timePassedPercent > 10) status = 'atrasado';

        return {
            goalId: goal._id,
            userId: goal.userId, // populate preserve
            periodType: goal.periodType,
            periodLabel: goal.periodLabel,
            startDate: goal.startDate,
            endDate: goal.endDate,
            targets: goal.targets,
            progress: progressDetail,
            overallPercent,
            status,
            notes: goal.notes
        };
    }).filter(g => g !== null);
}

app.get('/api/admin/team-goals/progress', authenticateToken, requirePermission(PERMISSIONS.METAS_READ), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canRead = ['owner', 'admin'].includes(userRole) || perms.includes('metas.read');
        if (!canRead) {
            return res.status(403).json({ message: 'Sin permisos para ver el progreso de las metas.' });
        }

        const activeGoals = await TeamGoal.find({ active: true,
            ...(userRole === 'ventas' ? { userId: req.user.id || req.user.userId || req.user._id } : {})
        }).populate('userId', 'name email role active').lean();

        if (!activeGoals.length) {
            return res.json([]);
        }

        const progressData = await getGoalsProgress(activeGoals);
        res.json(progressData);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ========================================== //
// ============ QUICK ASSIGN ================ //
// ========================================== //
app.patch('/api/admin/assignments', authenticateToken, requirePermission(PERMISSIONS.ASIGNACIONES_WRITE), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];

        const canAssign = ['owner', 'admin'].includes(userRole) || perms.includes('asignaciones.write');
        if (!canAssign) {
            return res.status(403).json({ message: 'Sin permisos para asignar responsables.' });
        }

        const { entityType, entityId, assignedTo } = req.body;

        if (!['lead', 'reservation', 'sale', 'task'].includes(entityType)) {
            return res.status(400).json({ message: 'Tipo de entidad no v├ílido.' });
        }

        const newAssigned = assignedTo === "" || assignedTo === null ? null : assignedTo;

        let Model;
        let moduleName;
        let entityLabel = entityType;

        switch(entityType) {
            case 'lead': Model = Lead; moduleName = 'leads'; break;
            case 'reservation': Model = Reservation; moduleName = 'reservas'; break;
            case 'sale': Model = Sale; moduleName = 'ventas'; break;
            case 'task': Model = CrmTask; moduleName = 'agenda'; break;
        }

        const doc = await Model.findById(entityId);
        if (!doc) return res.status(404).json({ message: 'Entidad no encontrada.' });

        if (entityType === 'lead') entityLabel = doc.name;
        if (entityType === 'task') entityLabel = doc.title;

        let oldAssigned = doc.assignedTo ? doc.assignedTo.toString() : null;

        if (oldAssigned !== newAssigned) {
            doc.assignedTo = newAssigned;
            doc.assignedAt = new Date();
            await doc.save();

            let actionType = 'RESPONSABLE_CAMBIADO';
            if (!oldAssigned && newAssigned) actionType = 'RESPONSABLE_ASIGNADO';
            if (oldAssigned && !newAssigned) actionType = 'RESPONSABLE_REMOVIDO';

            await logAudit({
                req,
                action: actionType,
                module: moduleName,
                entityType: Model.modelName,
                entityId: doc._id,
                entityLabel: entityLabel,
                description: `Asignaci├│n r├ípida desde Team Dashboard.`,
                metadata: { oldAssigned, newAssigned }
            });
        }

        res.json(doc);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});


// ========================================== //
// ============ CRM SETTINGS ================ //
// ========================================== //
async function getOrCreateCrmSettings() {
    try {
        let settings = await CrmSettings.findOne();
        if (settings) return settings;

        const defaultSettings = new CrmSettings();
        defaultSettings.updatedBy = undefined; // Avoid ObjectId cast errors
        await defaultSettings.save();
        return defaultSettings;
    } catch (err) {
        console.error("getOrCreateCrmSettings error:", err);
        // Fallback in memory si falla Mongoose
        return {
            agencyName: "AutoSporting",
            mainPhone: "",
            commercialEmail: "",
            address: "",
            googleReviewsUrl: "",
            defaultCurrency: "ARS",
            businessHours: {
                mondayToFriday: "09:00 - 18:00",
                saturday: "09:00 - 13:00",
                sunday: "Cerrado"
            },
            thresholds: {
                leadWithoutFollowupDays: 7,
                oldReservationDays: 7,
                postSalePendingDays: 7,
                installmentDueSoonDays: 3,
                stockCriticalDays: 90,
                taskOverdueGraceDays: 0
            },
            notifications: {
                enableGoalAlerts: true,
                enableInstallmentAlerts: true,
                enableTaskAlerts: true,
                enableDataQualityAlerts: false
            }
        };
    }
}
app.get('/api/admin/settings', authenticateToken, requireAnyPermission([PERMISSIONS.SETTINGS_READ, PERMISSIONS.SETTINGS_WRITE]), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const canRead = ['owner', 'admin'].includes(userRole) || perms.includes('settings.read') || perms.includes('settings.write');

        if (!canRead) {
            return res.status(403).json({ message: 'Sin permisos para ver la configuraci├│n general.' });
        }

        const settings = await getOrCreateCrmSettings();
        res.json({ ok: true, settings });
    } catch (error) {
        console.error("GET /api/admin/settings error:", error);
        res.status(500).json({ ok: false, error: 'No se pudo cargar la configuraci├│n general.' });
    }
});

app.patch('/api/admin/settings', authenticateToken, requirePermission(PERMISSIONS.SETTINGS_WRITE), async (req, res) => {
    try {
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const canWrite = ['owner', 'admin'].includes(userRole) || perms.includes('settings.write');

        if (!canWrite) {
            return res.status(403).json({ message: 'Sin permisos para editar la configuraci├│n general.' });
        }

        let settings = await CrmSettings.findOne();
        if (!settings) {
            settings = new CrmSettings();
        }

        const allowedUpdates = [
            'agencyName', 'mainPhone', 'commercialEmail', 'address', 'googleReviewsUrl',
            'defaultCurrency', 'businessHours', 'thresholds', 'notifications', 'assistantConfig', 'leadRouting'
        ];

        const updates = Object.keys(req.body);
        const isValidOperation = updates.every(update => allowedUpdates.includes(update));

        if (!isValidOperation) {
            return res.status(400).json({ message: 'Updates no v├ílidos o campos no permitidos.' });
        }

        updates.forEach(update => {
            settings[update] = req.body[update];
        });

        // Validar ObjectID y seteamos updatedBy de forma segura
        if (req.user?.userId && mongoose.Types.ObjectId.isValid(req.user.userId)) {
            settings.updatedBy = req.user.userId;
        } else {
            settings.updatedBy = undefined; // Avoid cast error in "Master Admin" which lacks real user object
        }

        await settings.save();

        await logAudit({
            req,
            action: 'CONFIGURACION_ACTUALIZADA',
            module: 'configuracion',
            entityType: 'CrmSettings',
            entityId: settings._id,
            entityLabel: 'Configuraci├│n General',
            description: `Configuraci├│n general actualizada.`,
            metadata: { updatedFields: updates }
        });

        res.json({ ok: true, settings });
    } catch (error) {
        console.error("PATCH /api/admin/settings error:", error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// ========================================== //
// ============== INFOAUTO API ============== //

app.post('/api/admin/infoauto/lote-diciembre', authenticateToken, async (req, res) => {
    if (req.user?.role !== 'owner') return res.status(403).json({message:'Esta carga requiere una sesión de titular.'});
    try {
        await connectDB();
        const result = await importDecemberQuotes(req.body?.manifest, req.body?.action, req.user);
        return res.json(result);
    } catch (error) {
        const status = [400,403,409].includes(error.status) ? error.status : 500;
        if (status === 500) console.error('Error en el pase InfoAuto de diciembre', error.name, error.code);
        return res.status(status).json({message:status === 500 ? 'No se pudo completar la operación. Comprobá el estado del lote.' : error.message});
    }
});
// ========================================== //
app.get('/api/admin/infoauto/config', authenticateToken, requireAnyPermission([PERMISSIONS.SETTINGS_READ, PERMISSIONS.SETTINGS_WRITE, PERMISSIONS.STOCK_READ]), async (req, res) => {
    try {
        await connectDB();
        const config = await getInfoAutoConfig();
        const sanitized = {
            ...config,
            hasPassword: Boolean(config.password),
            password: config.password ? '••••••••' : ''
        };
        res.json({ ok: true, config: sanitized });
    } catch (error) {
        console.error('GET /api/admin/infoauto/config error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

const handleSaveInfoAutoConfig = async (req, res) => {
    try {
        await connectDB();
        const updates = req.body || {};
        if (updates.password === '••••••••') {
            delete updates.password;
        }
        const saved = await saveInfoAutoConfig(updates, req.user?.id);
        res.json({ ok: true, config: saved });
    } catch (error) {
        console.error('Save /api/admin/infoauto/config error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
};

app.post('/api/admin/infoauto/config', authenticateToken, requireAnyPermission([PERMISSIONS.SETTINGS_WRITE, PERMISSIONS.SETTINGS_READ, PERMISSIONS.STOCK_WRITE]), handleSaveInfoAutoConfig);
app.put('/api/admin/infoauto/config', authenticateToken, requireAnyPermission([PERMISSIONS.SETTINGS_WRITE, PERMISSIONS.SETTINGS_READ, PERMISSIONS.STOCK_WRITE]), handleSaveInfoAutoConfig);
app.patch('/api/admin/infoauto/config', authenticateToken, requireAnyPermission([PERMISSIONS.SETTINGS_WRITE, PERMISSIONS.SETTINGS_READ, PERMISSIONS.STOCK_WRITE]), handleSaveInfoAutoConfig);

app.post('/api/admin/infoauto/test', authenticateToken, requireAnyPermission([PERMISSIONS.SETTINGS_WRITE, PERMISSIONS.SETTINGS_READ, PERMISSIONS.STOCK_WRITE]), async (req, res) => {
    try {
        await connectDB();
        const currentConfig = await getInfoAutoConfig();
        const configToTest = {
            ...currentConfig,
            ...(req.body || {})
        };
        if (req.body?.password === '••••••••') {
            configToTest.password = currentConfig.password;
        }
        const testResult = await testInfoAutoConnection(configToTest);
        if (testResult.ok && testResult.status) {
            await saveInfoAutoConfig({ status: testResult.status });
        }
        res.json(testResult);
    } catch (error) {
        console.error('POST /api/admin/infoauto/test error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

app.get('/api/admin/infoauto/lookup', authenticateToken, requirePermission(PERMISSIONS.STOCK_READ), async (req, res) => {
    try {
        await connectDB();
        const { codia, brand, model, year } = req.query;
        const result = await fetchInfoAutoPrice({ codia, brand, model, year: Number(year) || undefined });
        res.json(result);
    } catch (error) {
        console.error('GET /api/admin/infoauto/lookup error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/cars/:id/sync-infoauto', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const carId = req.params.id;
        const forcedData = req.body || {};
        const synced = await syncCarInfoAuto(carId, forcedData);
        res.json({ ok: true, infoAuto: synced });
    } catch (error) {
        console.error('POST /api/admin/cars/:id/sync-infoauto error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/infoauto/sync-all', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const result = await syncAllStockInfoAuto();
        res.json({ ok: true, ...result });
    } catch (error) {
        console.error('POST /api/admin/infoauto/sync-all error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// ========================================== //
// ============ SYSTEM HEALTH =============== //
// ========================================== //
app.get('/api/admin/system-health', authenticateToken, requirePermission(PERMISSIONS.SYSTEMHEALTH_READ), async (req, res) => {
    try {
        await connectDB();
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const canRead = ['owner', 'admin'].includes(userRole) || perms.includes('systemHealth.read');

        if (!canRead) {
            return res.status(403).json({ message: 'Sin permisos para ver la salud del sistema.' });
        }

        const startPing = Date.now();
        let dbConnected = false;
        if (mongoose.connection.readyState === 1) {
            try {
                await mongoose.connection.db.admin().ping();
                dbConnected = true;
            } catch(e) {}
        }
        const latencyMs = Date.now() - startPing;

        const cloudinaryMissingVars = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']
            .filter((key) => !process.env[key]);
        const emailStatus = EmailAdapter.getStatus();
        const whatsappStatus = WhatsAppAdapter.getStatus();
        const integrations = {
            mongodb: {
                key: 'mongodb',
                name: 'MongoDB Atlas',
                provider: 'mongoose',
                configured: !!process.env.MONGODB_URI,
                status: dbConnected ? 'ok' : 'critical',
                detail: dbConnected ? 'Conexion activa con MongoDB.' : 'MongoDB no responde o no esta conectado.',
                missing: process.env.MONGODB_URI ? [] : ['MONGODB_URI']
            },
            cloudinary: {
                key: 'cloudinary',
                name: 'Cloudinary',
                provider: 'cloudinary',
                configured: cloudinaryMissingVars.length === 0,
                status: cloudinaryMissingVars.length === 0 ? 'ok' : 'warning',
                detail: cloudinaryMissingVars.length === 0
                    ? 'Credenciales de Cloudinary presentes.'
                    : 'Faltan variables para subir imagenes.',
                missing: cloudinaryMissingVars
            },
            email: emailStatus,
            whatsapp: whatsappStatus
        };

        const [
            usersCount, activeUsersCount, carsCount, clientsCount, leadsCount,
            salesCount, reservationsCount, tasksCount, commLogsCount,
            templatesCount, installmentsCount, recentLogs, ownerCount
        ] = await Promise.all([
            AdminUser.countDocuments(),
            AdminUser.countDocuments({ status: 'activo' }),
            Car.countDocuments(),
            Client.countDocuments(),
            Lead.countDocuments(),
            Sale.countDocuments(),
            Reservation.countDocuments(),
            CrmTask.countDocuments(),
            CommunicationLog.countDocuments(),
            MessageTemplate.countDocuments(),
            Installment.countDocuments(),
            AuditLog.find().sort({ createdAt: -1 }).limit(10).lean(),
            AdminUser.countDocuments({ role: 'owner', status: 'activo' })
        ]);

        const checks = [
            {
                name: 'Conexi├│n a Base de Datos',
                status: dbConnected ? 'ok' : 'critical',
                description: dbConnected ? 'MongoDB conectada.' : 'Falla al conectar a MongoDB.',
                suggestedAction: dbConnected ? '' : 'Revisar servidor de base de datos y credenciales.'
            },
            {
                name: 'Usuario Owner Activo',
                status: ownerCount > 0 ? 'ok' : 'critical',
                description: ownerCount > 0 ? 'Hay al menos un Owner activo.' : 'No hay usuarios Owner activos.',
                suggestedAction: ownerCount > 0 ? '' : 'Usar Master Password para crear un Owner.'
            },
            {
                name: 'Latencia de Base de Datos',
                status: latencyMs < 500 ? 'ok' : (latencyMs < 1500 ? 'warning' : 'critical'),
                description: `Latencia de ${latencyMs}ms.`,
                suggestedAction: latencyMs < 500 ? '' : 'Considerar optimizaci├│n de base de datos.'
            }
        ];

        const warnings = checks.filter(c => c.status !== 'ok');

        res.json({
            ok: true,
            generatedAt: new Date().toISOString(),
            environment: process.env.NODE_ENV || 'development',
            database: {
                connected: dbConnected,
                status: dbConnected ? 'Online' : 'Offline',
                latencyMs
            },
            integrations,
            counts: {
                users: usersCount,
                activeUsers: activeUsersCount,
                cars: carsCount,
                clients: clientsCount,
                leads: leadsCount,
                sales: salesCount,
                reservations: reservationsCount,
                tasks: tasksCount,
                communicationLogs: commLogsCount,
                messageTemplates: templatesCount,
                installments: installmentsCount
            },
            recentActivity: recentLogs,
            checks,
            warnings
        });
    } catch (error) {
        console.error("GET /api/admin/system-health error:", error);
        res.status(500).json({ ok: false, error: 'No se pudo cargar la salud del sistema.' });
    }
});

// ========================================== //
// ============ DATA QUALITY ================ //
// ========================================== //
app.get('/api/admin/data-quality', authenticateToken, requirePermission(PERMISSIONS.DATAQUALITY_READ), async (req, res) => {
    try {
        await connectDB();
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const userId = req.user?.userId;

        const canRead = ['owner', 'admin'].includes(userRole) || perms.includes('dataQuality.read');
        if (!canRead) {
            return res.status(403).json({ message: 'Sin permisos para ver la calidad de datos.' });
        }

        const isRestricted = !['owner', 'admin'].includes(userRole);

        const summary = { totalIssues: 0, critical: 0, warning: 0, info: 0 };
        const sections = {
            clients: [], leads: [], stock: [], reservations: [],
            sales: [], installments: [], tasks: [], communications: [],
            documentation: [], users: []
        };

        const addIssue = (section, severity, title, description, entityType, entityId, href, suggestedAction) => {
            sections[section].push({
                severity, title, description, entityType, entityId, href, suggestedAction,
                detectedAt: new Date().toISOString()
            });
            summary.totalIssues++;
            summary[severity]++;
        };

        const settingsDoc = await getOrCreateCrmSettings();
        const settings = settingsDoc.toObject ? settingsDoc.toObject() : settingsDoc;
        const thresholds = settings.thresholds || {
            leadWithoutFollowupDays: 7,
            oldReservationDays: 7,
            postSalePendingDays: 7
        };

        const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

        // A & B: Clients & Leads duplicados y hu├®rfanos
        // Hacemos query base dependiendo del user restricted
        const clientQuery = isRestricted ? { assignedTo: userId } : {};
        const leadQuery = isRestricted ? { assignedTo: userId } : {};

        // Leads sin responsable
        const orphanLeads = await Lead.find({ ...leadQuery, status: { $nin: ['perdido', 'convertido'] }, assignedTo: null }).lean();
        orphanLeads.forEach(l => {
            addIssue('leads', 'warning', 'Lead sin responsable', `El lead "${l.name}" no tiene vendedor asignado.`, 'lead', l._id, `/admin/leads/${l._id}`, 'Asignar responsable');
        });

        // Leads sin seguimiento
        const oldLeads = await Lead.find({
            ...leadQuery,
            status: { $nin: ['perdido', 'convertido'] },
            updatedAt: { $lt: daysAgo(thresholds.leadWithoutFollowupDays) }
        }).lean();
        for (const l of oldLeads) {
            addIssue('leads', 'warning', 'Lead sin seguimiento reciente', `El lead "${l.name}" lleva m├ís de ${thresholds.leadWithoutFollowupDays} d├¡as sin actualizaci├│n.`, 'lead', l._id, `/admin/leads/${l._id}`, 'Contactar o cerrar');
        }

        // E: Reservas viejas
        const resQuery = isRestricted ? { assignedTo: userId } : {};
        const oldReservations = await Reservation.find({
            ...resQuery,
            status: 'activa',
            createdAt: { $lt: daysAgo(thresholds.oldReservationDays) }
        }).lean();
        oldReservations.forEach(r => {
            addIssue('reservations', 'warning', 'Reserva antigua sin cerrar', `Reserva de m├ís de ${thresholds.oldReservationDays} d├¡as sin convertirse ni cancelarse.`, 'reservation', r._id, `/admin/reservas`, 'Gestionar reserva');
        });

        // F & G: Ventas sin cliente o responsable
        const saleQuery = isRestricted ? { assignedTo: userId } : {};
        const orphanSales = await Sale.find(saleQuery).lean();
        orphanSales.forEach(s => {
            if (!s.clientId) {
                addIssue('sales', 'critical', 'Venta sin cliente asociado', `Expediente ${s._id} no tiene cliente v├ílido.`, 'sale', s._id, `/admin/ventas/${s._id}`, 'Vincular cliente');
            }
            if (!s.assignedTo) {
                addIssue('sales', 'warning', 'Venta sin responsable', `Expediente ${s._id} no tiene responsable.`, 'sale', s._id, `/admin/ventas/${s._id}`, 'Asignar responsable');
            }
            if (s.status === 'entregado' && s.documentationStatus !== 'completo') {
                addIssue('documentation', 'warning', 'Venta entregada con documentaci├│n incompleta', `Expediente ${s._id} figurar como entregado pero falta documentaci├│n.`, 'sale', s._id, `/admin/ventas/${s._id}`, 'Completar documentaci├│n');
            }
            if (s.status === 'entregado' && s.postSaleStatus === 'pendiente' && new Date(s.updatedAt) < daysAgo(thresholds.postSalePendingDays)) {
                addIssue('documentation', 'info', 'Postventa sin seguimiento', `Venta entregada hace m├ís de ${thresholds.postSalePendingDays} d├¡as sin avance en postventa.`, 'sale', s._id, `/admin/ventas/${s._id}`, 'Contactar cliente');
            }
        });

        // H & I: Stock
        // Si el usuario es restricted (ventas) solo mostramos si le concierne, pero Stock es general.
        // Lo dejamos visible solo si no es restricted para evitar abrumar, o general si tiene permiso.
        // Mejor dejarlo general, no hay asignado en Car.
        const soldVisible = await Car.find({ status: { $in: ['Vendido', 'Se├▒ado'] }, isVisibleOnWeb: true }).lean();
        soldVisible.forEach(c => {
            addIssue('stock', 'critical', 'Veh├¡culo vendido/se├▒ado visible en web', `El veh├¡culo ${c.make} ${c.model} est├í publicado.`, 'car', c._id, `/admin/stock/${c._id}`, 'Ocultar publicaci├│n');
        });
        const reservedAvailable = await Car.find({ status: 'Disponible' }).lean(); // Deber├¡amos cruzar con reservas activas.
        const activeResVehicles = oldReservations.map(r => r.vehicleId?.toString()).filter(Boolean);
        reservedAvailable.forEach(c => {
            if (activeResVehicles.includes(c._id.toString())) {
                addIssue('stock', 'warning', 'Veh├¡culo reservado pero figura disponible', `El veh├¡culo ${c.make} ${c.model} tiene reserva activa.`, 'car', c._id, `/admin/stock/${c._id}`, 'Actualizar estado');
            }
        });

        // J: Cuotas sin venta
        if (!isRestricted) { // Solo si es admin para proteger algo de info (no devolvemos importes, pero por las dudas)
            const orphanInstallments = await Installment.find({ saleId: null }).lean();
            orphanInstallments.forEach(i => {
                addIssue('installments', 'critical', 'Cuota sin venta', `Hay una cuota sin expediente asociado.`, 'installment', i._id, `/admin/cuotas`, 'Revisar origen');
            });
        }

        // K: Tareas vencidas sin responsable
        const taskQuery = isRestricted ? { assignedTo: userId } : {};
        const oldTasks = await CrmTask.find({ ...taskQuery, status: 'pendiente', dueDate: { $lt: new Date() } }).lean();
        oldTasks.forEach(t => {
            if (!t.assignedTo) {
                addIssue('tasks', 'warning', 'Tarea vencida sin responsable', `"${t.title}" est├í vencida y no tiene asignado.`, 'task', t._id, `/admin/agenda`, 'Asignar responsable');
            }
        });

        res.json({
            ok: true,
            generatedAt: new Date().toISOString(),
            summary,
            sections
        });
    } catch (error) {
        console.error('Error Data Quality:', error);
        res.status(500).json({ message: error.message });
    }
});

// ========================================== //
// ============ EXPORTS ===================== //
// ========================================== //

function toCSV(data, fields) {
    const BOM = '\uFEFF';
    const header = fields.join(';');
    const rows = data.map(item => {
        return fields.map(field => {
            let val = item[field];
            if (val === null || val === undefined) val = '';
            if (val instanceof Date) val = val.toISOString();
            else if (typeof val === 'object') {
                if (val && val._id) val = val._id.toString();
                else val = JSON.stringify(val);
            }
            val = String(val).replace(/"/g, '""');
            if (val.includes(';') || val.includes('"') || val.includes('\n')) {
                val = `"${val}"`;
            }
            return val;
        }).join(';');
    });
    return BOM + header + '\n' + rows.join('\n');
}

app.get('/api/admin/exports', authenticateToken, requireAnyPermission([PERMISSIONS.EXPORTS_READ, PERMISSIONS.EXPORTS_AUDIT]), async (req, res) => {
    try {
        await connectDB();
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const canRead = ['owner', 'admin'].includes(userRole) || perms.includes('exports.read');
        const canAudit = ['owner', 'admin'].includes(userRole) || perms.includes('exports.audit');

        if (!canRead && !canAudit) {
            return res.json({ ok: true, available: [] });
        }

        const available = [];
        if (canRead) {
            available.push('stock', 'clientes', 'leads', 'reservas', 'ventas', 'cuotas', 'tareas', 'comunicaciones', 'plantillas', 'metas');
        }
        if (canAudit) {
            available.push('auditoria');
        }
        res.json({ ok: true, available });
    } catch(e) {
        res.status(500).json({ ok: false, error: e.message });
    }
});

app.get('/api/admin/exports/:type', authenticateToken, requireAnyPermission([PERMISSIONS.EXPORTS_READ, PERMISSIONS.EXPORTS_AUDIT]), async (req, res) => {
    try {
        const { type } = req.params;
        const userRole = req.user?.role || 'solo_lectura';
        const perms = req.user?.permissions || [];
        const isRestricted = !['owner', 'admin'].includes(userRole);
        const userId = req.user?.userId;

        const canRead = ['owner', 'admin'].includes(userRole) || perms.includes('exports.read');
        const canAudit = ['owner', 'admin'].includes(userRole) || perms.includes('exports.audit');

        if (type === 'auditoria' && !canAudit) {
            return res.status(403).json({ message: 'Sin permisos para exportar auditor├¡a.' });
        }
        if (type !== 'auditoria' && !canRead) {
            return res.status(403).json({ message: 'Sin permisos para exportar datos.' });
        }

        let data = [];
        let fields = [];

        const baseQuery = isRestricted ? { assignedTo: userId } : {};

        switch(type) {
            case 'stock':
                data = await Car.find().lean();
                fields = ['_id', 'make', 'model', 'version', 'year', 'domain', 'status', 'isVisibleOnWeb', 'createdAt', 'updatedAt'];
                break;
            case 'clientes':
                data = await Client.find(baseQuery).lean();
                fields = ['_id', 'firstName', 'lastName', 'phone', 'email', 'documentType', 'documentNumber', 'assignedTo', 'createdAt', 'updatedAt'];
                break;
            case 'leads':
                data = await Lead.find(baseQuery).lean();
                fields = ['_id', 'name', 'phone', 'email', 'status', 'source', 'assignedTo', 'vehicleId', 'createdAt', 'updatedAt'];
                break;
            case 'reservas':
                data = await Reservation.find(baseQuery).lean();
                fields = ['_id', 'clientId', 'leadId', 'vehicleId', 'status', 'assignedTo', 'createdAt', 'updatedAt'];
                break;
            case 'ventas':
                data = await Sale.find(baseQuery).lean();
                fields = ['_id', 'clientId', 'vehicleId', 'status', 'saleDate', 'deliveryDate', 'assignedTo', 'createdAt', 'updatedAt'];
                break;
            case 'cuotas':
                data = await Installment.find(baseQuery).lean();
                fields = ['_id', 'saleId', 'status', 'dueDate', 'createdAt', 'updatedAt'];
                break;
            case 'tareas':
                data = await CrmTask.find(baseQuery).lean();
                fields = ['_id', 'title', 'status', 'dueDate', 'assignedTo', 'source', 'createdAt', 'updatedAt'];
                break;
            case 'comunicaciones':
                data = await CommunicationLog.find(isRestricted ? { $or: [{ createdBy: userId }, { assignedTo: userId }] } : {}).lean();
                fields = ['_id', 'entityType', 'entityId', 'channel', 'direction', 'outcome', 'title', 'createdBy', 'assignedTo', 'contactDate', 'createdAt'];
                data.forEach(item => { if (item.notes) item.notesPreview = item.notes.substring(0, 120); });
                fields.push('notesPreview');
                break;
            case 'plantillas':
                data = await MessageTemplate.find().lean();
                fields = ['_id', 'name', 'category', 'channel', 'isActive', 'isSystem', 'createdAt', 'updatedAt'];
                data.forEach(item => { if (item.body) item.bodyPreview = item.body.substring(0, 150); });
                fields.push('bodyPreview');
                break;
            case 'metas':
                data = await TeamGoal.find(isRestricted ? { userId: userId } : {}).lean();
                fields = ['_id', 'userId', 'period', 'startDate', 'endDate', 'status', 'createdAt', 'updatedAt'];
                break;
            case 'auditoria':
                data = await AuditLog.find().sort({ createdAt: -1 }).lean();
                fields = ['_id', 'action', 'module', 'entityType', 'entityId', 'userId', 'createdAt'];
                data.forEach(item => { if (item.metadata) item.metadataSummary = JSON.stringify(item.metadata).substring(0, 120); });
                fields.push('metadataSummary');
                break;
            default:
                return res.status(400).json({ message: 'Tipo de exportaci├│n no v├ílido.' });
        }

        const csvContent = toCSV(data, fields);
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `autosporting_${type}_${dateStr}.csv`;

        // Registrar auditor├¡a
        await logAudit({
            req,
            action: 'EXPORTACION_GENERADA',
            module: 'exportaciones',
            description: `Export├│ ${data.length} registros de ${type}.`,
            metadata: { type, count: data.length }
        });

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(csvContent);

    } catch(e) {
        console.error("GET /api/admin/exports/:type error:", e);
        res.status(500).json({ ok: false, error: e.message });
    }
});

import PersonalTransaction from './src/models/PersonalTransaction.js';

app.get('/api/admin/personal-transactions', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const query = hasPermission(req.user, PERMISSIONS.FINANZAS_READ) ? {} : { userId: req.user.userId || req.user.id };
        const transactions = await PersonalTransaction.find(query).sort({ transactionDate: -1, createdAt: -1 }).lean();
        res.json(transactions);
    } catch (error) {
        console.error('GET /api/admin/personal-transactions error:', error);
        res.status(500).json({ message: 'Error interno al obtener transacciones personales' });
    }
});

app.post('/api/admin/personal-transactions', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const userId = req.user.userId || req.user.id;
        const userLabel = req.user ? (req.user.email || req.user.role) : 'System';

        let targetUserId = req.body.userId || userId;
        if (targetUserId !== userId && !hasPermission(req.user, PERMISSIONS.FINANZAS_WRITE)) {
            targetUserId = userId; // Force own userId
        }

        const data = { ...req.body, userId: targetUserId, createdBy: userLabel };
        const newTransaction = new PersonalTransaction(data);
        const saved = await newTransaction.save();
        res.status(201).json(saved);
    } catch (error) {
        console.error('POST /api/admin/personal-transactions error:', error);
        res.status(500).json({ message: 'Error interno al crear transacción personal', error: error.message });
    }
});

app.post('/api/admin/personal-transactions/copy-fixed', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const userId = req.user.userId || req.user.id;
        const userLabel = req.user ? (req.user.email || req.user.role) : 'System';

        const { fromMonth, toMonth } = req.body;
        if (!fromMonth || !toMonth) {
            return res.status(400).json({ message: 'Se requieren fromMonth y toMonth (YYYY-MM)' });
        }

        const [fromYear, fromM] = fromMonth.split('-');
        const [toYear, toM] = toMonth.split('-');
        
        const fromDateStart = new Date(fromYear, fromM - 1, 1);
        const fromDateEnd = new Date(fromYear, fromM, 0, 23, 59, 59);

        const toDateStart = new Date(toYear, toM - 1, 1);
        const toDateEnd = new Date(toYear, toM, 0, 23, 59, 59);

        const queryBase = hasPermission(req.user, PERMISSIONS.FINANZAS_READ) ? {} : { userId };
        
        // Buscar egresos fijos del mes anterior
        const fixedExpensesFrom = await PersonalTransaction.find({
            ...queryBase,
            type: 'egreso',
            $or: [{ expenseType: 'fijo' }, { frequency: 'mensual' }],
            transactionDate: { $gte: fromDateStart, $lte: fromDateEnd }
        }).lean();

        if (fixedExpensesFrom.length === 0) {
            return res.json({ message: 'No hay gastos fijos en el mes de origen para copiar.', count: 0 });
        }

        // Buscar egresos del mes actual para no duplicar
        const expensesTo = await PersonalTransaction.find({
            ...queryBase,
            type: 'egreso',
            transactionDate: { $gte: toDateStart, $lte: toDateEnd }
        }).lean();

        let count = 0;
        for (const exp of fixedExpensesFrom) {
            // Verificar si ya existe (mismo concepto, y aproxima monto)
            const exists = expensesTo.some(t => 
                t.concept === exp.concept && t.currency === exp.currency
            );

            if (!exists) {
                const newData = {
                    ...exp,
                    _id: undefined,
                    createdAt: undefined,
                    updatedAt: undefined,
                    transactionDate: new Date(toYear, toM - 1, new Date(exp.transactionDate).getDate()),
                    status: 'pendiente',
                    createdBy: userLabel
                };
                delete newData._id;
                delete newData.__v;
                await new PersonalTransaction(newData).save();
                count++;
            }
        }

        res.json({ message: `Se copiaron ${count} gastos fijos exitosamente.`, count });
    } catch (error) {
        console.error('POST /api/admin/personal-transactions/copy-fixed error:', error);
        res.status(500).json({ message: 'Error interno al copiar gastos fijos', error: error.message });
    }
});

app.patch('/api/admin/personal-transactions/:id', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const { id } = req.params;
        const userId = req.user.userId || req.user.id;
        const userLabel = req.user ? (req.user.email || req.user.role) : 'System';

        const query = hasPermission(req.user, PERMISSIONS.FINANZAS_WRITE) ? { _id: id } : { _id: id, userId };

        const updateData = { ...req.body, updatedBy: userLabel };
        if (!hasPermission(req.user, PERMISSIONS.FINANZAS_WRITE)) {
            delete updateData.userId;
        }

        const updated = await PersonalTransaction.findOneAndUpdate(
            query,
            updateData,
            { new: true, runValidators: true }
        );
        if (!updated) {
            return res.status(404).json({ message: 'Transacción personal no encontrada o sin permisos' });
        }
        res.json(updated);
    } catch (error) {
        console.error('PATCH /api/admin/personal-transactions error:', error);
        res.status(500).json({ message: 'Error interno al actualizar transacción personal', error: error.message });
    }
});

app.delete('/api/admin/personal-transactions/:id', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const { id } = req.params;
        const userId = req.user.userId || req.user.id;
        const query = hasPermission(req.user, PERMISSIONS.FINANZAS_WRITE) ? { _id: id } : { _id: id, userId };

        const deleted = await PersonalTransaction.findOneAndUpdate(query, { status: 'cancelado' }, { new: true });
        if (!deleted) {
            return res.status(404).json({ message: 'Transacción personal no encontrada o sin permisos' });
        }
        res.json({ message: 'Transacción personal eliminada' });
    } catch (error) {
        console.error('DELETE /api/admin/personal-transactions error:', error);
        res.status(500).json({ message: 'Error interno al eliminar transacción personal', error: error.message });
    }
});

// =======================
// QUOTES (COTIZACIONES) ROUTES
// =======================

app.get('/api/admin/quotes', authenticateToken, requireAnyPermission([PERMISSIONS.COTIZACIONES_READ]), async (req, res) => {
    try {
        await connectDB();
        const { search, status, sellerId, dateFrom, dateTo, limit = 50, page = 1 } = req.query;
        let query = {};

        if (status) query.status = status;
        if (sellerId) query.assignedTo = sellerId;

        if (dateFrom || dateTo) {
            query.issueDate = {};
            if (dateFrom) query.issueDate.$gte = new Date(dateFrom);
            if (dateTo) {
                const to = new Date(dateTo);
                to.setHours(23, 59, 59, 999);
                query.issueDate.$lte = to;
            }
        }

        if (search) {
            const isNum = !isNaN(parseInt(search));
            let orConditions = [];

            if (isNum) {
                orConditions.push({ quoteNumber: parseInt(search) });
            }
            orConditions.push({ vehicleDescription: { $regex: new RegExp(search, 'i') } });
            orConditions.push({ notes: { $regex: new RegExp(search, 'i') } });

            // Search in related Client
            const matchedClients = await Client.find({ fullName: { $regex: new RegExp(search, 'i') } }).select('_id').lean();
            if (matchedClients.length > 0) {
                orConditions.push({ clientId: { $in: matchedClients.map(c => c._id) } });
            }

            // Search in related Car
            const matchedCars = await Car.find({
                $or: [
                    { brand: { $regex: new RegExp(search, 'i') } },
                    { model: { $regex: new RegExp(search, 'i') } },
                    { name: { $regex: new RegExp(search, 'i') } }
                ]
            }).select('_id').lean();
            if (matchedCars.length > 0) {
                orConditions.push({ vehicleId: { $in: matchedCars.map(c => c._id) } });
            }

            query.$or = orConditions;
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const parsedLimit = parseInt(limit);

        const quotes = await Quote.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parsedLimit)
            .populate('clientId', 'firstName lastName fullName phone email dniCuit')
            .populate('vehicleId', 'brand model name year price')
            .populate('assignedTo', 'firstName lastName email')
            .lean();

        const total = await Quote.countDocuments(query);

        res.json({ quotes, total, pages: Math.ceil(total / parsedLimit) });
    } catch (error) {
        console.error('GET /api/admin/quotes error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/quotes/:id', authenticateToken, requireAnyPermission([PERMISSIONS.COTIZACIONES_READ]), async (req, res) => {
    try {
        await connectDB();
        const quote = await Quote.findById(req.params.id)
            .populate('clientId', 'firstName lastName fullName phone email dniCuit locality')
            .populate('vehicleId', 'brand model year price currency mileage domain')
            .populate('assignedTo', 'firstName lastName email')
            .lean();

        if (!quote) return res.status(404).json({ message: 'Cotización no encontrada' });
        res.json(quote);
    } catch (error) {
        console.error('GET /api/admin/quotes/:id error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/quotes/migrate-drafts', authenticateToken, requireAnyPermission([PERMISSIONS.COTIZACIONES_WRITE]), async (req, res) => {
    try {
        res.json({ migrated: 0, message: "No hay borradores legacy para migrar." });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/quotes', authenticateToken, requireAnyPermission([PERMISSIONS.COTIZACIONES_WRITE]), async (req, res) => {
    try {
        await connectDB();

        // Auto-generate quoteNumber
        const lastQuote = await Quote.findOne({}, 'quoteNumber').sort({ quoteNumber: -1 });
        const nextNumber = lastQuote && lastQuote.quoteNumber ? lastQuote.quoteNumber + 1 : 1000;

        const payload = req.body;
        payload.quoteNumber = nextNumber;
        payload.createdBy = req.user?.id || 'CRM_V2';
        payload.quoteAuditLog = [{
            action: 'CREACION',
            details: 'Cotización inicial creada',
            user: req.user?.id || 'CRM_V2'
        }];

        const quote = new Quote(payload);
        const saved = await quote.save();

        await logAudit({
            req,
            action: 'CREACION',
            module: 'cotizaciones',
            entityId: saved._id,
            entityType: 'Quote',
            description: `Cotización #${saved.quoteNumber} creada`
        });

        res.status(201).json(saved);
    } catch (error) {
        console.error('POST /api/admin/quotes error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/quotes/:id', authenticateToken, requireAnyPermission([PERMISSIONS.COTIZACIONES_WRITE]), async (req, res) => {
    try {
        await connectDB();
        const { id } = req.params;
        const payload = req.body;

        const quote = await Quote.findById(id);
        if (!quote) return res.status(404).json({ message: 'Cotización no encontrada' });

        // Add to audit log
        quote.quoteAuditLog.push({
            action: payload.status && payload.status !== quote.status ? 'CAMBIO_ESTADO' : 'ACTUALIZACION',
            details: payload.auditMessage || 'Cotización actualizada',
            user: req.user?.id || 'CRM_V2'
        });

        payload.updatedBy = req.user?.id || 'CRM_V2';

        Object.assign(quote, payload);
        const updated = await quote.save();

        res.json(updated);
    } catch (error) {
        console.error('PATCH /api/admin/quotes error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.delete('/api/admin/quotes/:id', authenticateToken, requireAnyPermission([PERMISSIONS.COTIZACIONES_DELETE]), async (req, res) => {
    try {
        await connectDB();
        const quote = await Quote.findById(req.params.id);
        if (!quote) return res.status(404).json({ message: 'Cotización no encontrada' });

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 60);
        await TrashRecord.create({
            entityType: 'Quote',
            entityId: quote._id,
            snapshot: quote.toObject(),
            deletedBy: req.user.userId,
            expiresAt
        });

        await Quote.findByIdAndDelete(req.params.id);

        await logAudit({
            req,
            action: 'ELIMINACION_PAPELERA',
            module: 'cotizaciones',
            entityId: req.params.id,
            details: `Cotización movida a papelera`
        });

        res.status(200).json({ message: 'Cotización eliminada exitosamente' });
    } catch (error) {
        console.error('DELETE /api/admin/quotes error:', error);
        res.status(500).json({ message: error.message });
    }
});

// =======================
// STOCK (CARS) IMPORT ROUTES
// =======================

app.post('/api/admin/cars/validate-import', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { rows } = req.body;
        if (!Array.isArray(rows)) return res.status(400).json({ message: 'Se esperaba un array de filas.' });

        const results = [];
        let validCount = 0;
        let duplicateCount = 0;
        let errorCount = 0;

        for (const [index, row] of rows.entries()) {
            const rowIndex = index + 2; // Excel row logic

            if (!row.brand || !row.name) {
                results.push({ row: rowIndex, status: 'error', data: row, message: 'Falta marca o modelo' });
                errorCount++;
                continue;
            }

            // Normalization
            const plate = row.plateOrVin ? String(row.plateOrVin).trim().toUpperCase() : null;
            let statusEnum = 'Disponible';
            if (row.status) {
                const s = String(row.status).toLowerCase();
                if (s.includes('vendi')) statusEnum = 'Vendido';
                else if (s.includes('reserv') || s.includes('seña')) statusEnum = 'Reservado';
                else if (s.includes('paus')) statusEnum = 'Pausado';
            }

            let currency = 'USD';
            if (row.currency && String(row.currency).toUpperCase().includes('AR')) currency = 'ARS';

            // Check for duplicate by plateOrVin
            if (plate) {
                const existing = await Car.findOne({
                    $or: [
                        { plateOrVin: plate },
                        { dominio: plate }
                    ]
                }).lean();

                if (existing) {
                    results.push({ row: rowIndex, status: 'duplicate', data: row, message: `Patente/VIN duplicado (${plate})` });
                    duplicateCount++;
                    continue;
                }
            }

            // If we reach here, it's valid
            const cleanData = {
                brand: row.brand,
                name: row.name,
                year: Number(row.year) || new Date().getFullYear(),
                km: Number(row.km) || 0,
                price: Number(row.price) || 0,
                currency,
                fuel: row.fuel || 'Nafta',
                condition: row.condition || 'Usado',
                plateOrVin: plate,
                status: statusEnum,
                vehicleType: row.vehicleType || 'Auto',
                publishedOnML: row.publishedOnML || 'No'
            };

            results.push({ row: rowIndex, status: 'valid', data: cleanData });
            validCount++;
        }

        res.json({ results, summary: { validCount, duplicateCount, errorCount } });
    } catch (error) {
        console.error('POST /api/admin/cars/validate-import error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/cars/bulk', authenticateToken, requirePermission(PERMISSIONS.STOCK_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { cars } = req.body;

        if (!Array.isArray(cars) || cars.length === 0) {
            return res.status(400).json({ message: 'No hay autos para importar.' });
        }

        const toInsert = cars.map(car => ({
            ...car,
            auditLog: [{
                action: 'CREACION',
                details: 'Importación masiva XLSX',
                user: req.user?.id || 'CRM_V2'
            }]
        }));

        const inserted = await Car.insertMany(toInsert);

        // Global audit
        await logAudit({
            req,
            action: 'CREACION_MASIVA',
            module: 'stock',
            entityId: null,
            entityType: 'Car',
            description: `Se importaron ${inserted.length} vehículos desde XLSX`
        });

        res.json({ message: 'Importación exitosa', count: inserted.length });
    } catch (error) {
        console.error('POST /api/admin/cars/bulk error:', error);
        res.status(500).json({ message: error.message });
    }
});


// --- TESORERIA ROUTES ---

// Dashboard (Aggregates)
app.get('/api/admin/tesoreria/dashboard', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const accounts = await Account.find().lean();

        // Cuentas por cobrar/pagar de Installment
        const installments = await Installment.find({ status: { $in: ['pendiente', 'vencida'] } }).lean();
        let cuentasPorCobrar = { ARS: 0, USD: 0 };
        installments.forEach(inst => {
            const bal = Number(inst.amount) - Number(inst.paidAmount || 0);
            if (bal > 0) {
                if (inst.currency === 'USD') cuentasPorCobrar.USD += bal;
                else cuentasPorCobrar.ARS += bal;
            }
        });

        // Cheques en cartera
        const checks = await Check.find({ status: 'en_cartera' }).lean();

        // Ventas / Expedientes
        const sales = await Sale.find()
            .populate('vehicleId', 'brand name plateOrVin')
            .populate('clientId', 'firstName lastName fullName phone')
            .lean();

        res.json({ accounts, cuentasPorCobrar, checks, sales });
    } catch (error) {
        console.error('GET /api/admin/tesoreria/dashboard error:', error);
        res.status(500).json({ message: error.message });
    }
});

// Transfers between accounts
app.post('/api/admin/tesoreria/transfer', authenticateToken, requirePermission(PERMISSIONS.CAJA_WRITE), async (req, res) => {
    try {
        await connectDB();
        const result = await recordAccountTransfer(req.user, { ...req.body,
            idempotencyKey: req.body.idempotencyKey || req.headers['x-idempotency-key'] });
        res.json(result);
    } catch (error) {
        if (!error.status) console.error('Error al transferir entre cuentas:', error);
        res.status(error.status || 503).json({ message: error.status ? error.message : 'No se pudo confirmar la transferencia. Reintentá con la misma orden.' });
    }
});

// Arqueo
app.post('/api/admin/tesoreria/arqueo', authenticateToken, requirePermission(PERMISSIONS.CAJA_WRITE), async (req, res) => {
    try {
        const { accountId, declaredBalance, systemBalance, notes } = req.body;

        await logAudit({
            req,
            action: 'ARQUEO_CAJA',
            module: 'finanzas',
            entityId: accountId,
            entityType: 'Account',
            description: `Arqueo de cuenta. Sistema: ${systemBalance}, Declarado: ${declaredBalance}. Notas: ${notes || '-'}`
        });

        res.json({ message: 'Arqueo registrado' });
    } catch (error) {
        console.error('POST /api/admin/tesoreria/arqueo error:', error);
        res.status(500).json({ message: error.message });
    }
});

// --- TESORERÍA ESTRATÉGICA (ACCESO PRIVADO CON PIN, CONCILIACIÓN Y CAJAS) ---

const verifyTreasuryStrategicAuth = (req, res, next) => {
    const treasuryToken = req.headers['x-treasury-token'] || req.headers['x-treasury-auth'];
    if (!treasuryToken) {
        return res.status(403).json({
            ok: false,
            requirePin: true,
            message: 'Se requiere validación de PIN para acceder a Tesorería Estratégica.'
        });
    }

    try {
        const decoded = jwt.verify(treasuryToken, JWT_SECRET);
        if (decoded.purpose !== 'strategic_treasury' || decoded.userId !== (req.user.id || req.user.userId)) {
            return res.status(403).json({
                ok: false,
                requirePin: true,
                message: 'Autorización de Tesorería no válida para este usuario.'
            });
        }
        req.treasuryAuth = decoded;
        next();
    } catch (err) {
        return res.status(403).json({
            ok: false,
            requirePin: true,
            isExpired: err.name === 'TokenExpiredError',
            message: 'La sesión temporal de 15 minutos ha expirado. Por favor ingresá tu PIN nuevamente.'
        });
    }
};

const requireTreasuryPrivilegedRole = (req, res, next) => {
    if (req.user?.role === ROLES.OWNER || req.user?.role === ROLES.ADMIN) {
        return next();
    }
    return res.status(403).json({
        ok: false,
        message: 'Acceso restringido únicamente al propietario o administrador general.'
    });
};

const canEvaluatePurchase = user => user?.role === ROLES.OWNER || (
    user?.role === ROLES.ADMIN && Boolean(user.id || user.userId) &&
    (process.env.PURCHASE_ANALYZER_ADMIN_IDS || '').split(',').map(id => id.trim()).includes(String(user.id || user.userId))
);
app.use('/api/admin/tesoreria-estrategica/atlas', createAtlasFinancialPlanningRouter({
    authenticate: authenticateToken,
    unlockTreasury: verifyTreasuryStrategicAuth
}));
registerPurchaseAnalyzer(app, {
    authenticate: authenticateToken,
    unlockTreasury: verifyTreasuryStrategicAuth,
    isAuthorized: canEvaluatePurchase,
    Car,
    Quote,
    Sale,
    getDashboard: treasuryStrategicService.getTreasuryDashboardData
});

app.get('/api/admin/tesoreria-estrategica/purchase-analyzer-access', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ allowed: canEvaluatePurchase(req.user) });
});

// 1. Estado de seguridad (sin exponer PIN)
app.get('/api/admin/tesoreria-estrategica/status', authenticateToken, requireTreasuryPrivilegedRole, async (req, res) => {
    try {
        const status = await treasuryStrategicService.getSecurityStatus();
        res.json({ ok: true, status });
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/status error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 2. Configurar PIN inicial (primer acceso)
app.post('/api/admin/tesoreria-estrategica/pin/setup', authenticateToken, requireTreasuryPrivilegedRole, async (req, res) => {
    try {
        const { pin, confirmPin } = req.body;
        const result = await treasuryStrategicService.setupInitialPin(pin, confirmPin, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/pin/setup error:', error);
        res.status(error.statusCode || 400).json({ ok: false, message: error.message });
    }
});

// 3. Verificar PIN (emite autorización de 15 min o bloquea tras 5 intentos)
app.post('/api/admin/tesoreria-estrategica/pin/verify', authenticateToken, requireTreasuryPrivilegedRole, async (req, res) => {
    try {
        const { pin } = req.body;
        const result = await treasuryStrategicService.verifyPin(pin, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/pin/verify error:', error);
        res.status(error.statusCode || 400).json({
            ok: false,
            message: error.message,
            isLocked: Boolean(error.isLocked),
            lockRemainingMinutes: error.lockRemainingMinutes || 0,
            remainingAttempts: error.remainingAttempts
        });
    }
});

// 4. Cambiar PIN (verificando el actual)
app.post('/api/admin/tesoreria-estrategica/pin/change', authenticateToken, requireTreasuryPrivilegedRole, async (req, res) => {
    try {
        const { currentPin, newPin, confirmNewPin } = req.body;
        const result = await treasuryStrategicService.changePin(currentPin, newPin, confirmNewPin, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/pin/change error:', error);
        res.status(error.statusCode || 400).json({ ok: false, message: error.message });
    }
});

// 5. Recuperar PIN con reautenticación de contraseña del propietario
app.post('/api/admin/tesoreria-estrategica/pin/recover', authenticateToken, requireTreasuryPrivilegedRole, async (req, res) => {
    try {
        const { password, newPin, confirmNewPin } = req.body;
        const result = await treasuryStrategicService.recoverPinWithPassword(password, newPin, confirmNewPin, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/pin/recover error:', error);
        res.status(error.statusCode || 400).json({ ok: false, message: error.message });
    }
});

// 6. Obtener Datos completos de Tesorería Estratégica (Protegido por PIN)
app.get('/api/admin/tesoreria-estrategica/data', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const data = await treasuryStrategicService.getTreasuryDashboardData();
        res.json({ ok: true, data });
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/data error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 7. Ejecutar Asistente de Conciliación y Saldo Inicial
app.post('/api/admin/tesoreria-estrategica/reconcile', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.executeReconciliation(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/reconcile error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 8. Traspaso entre Cajas Estratégicas
app.post('/api/admin/tesoreria-estrategica/boxes/transfer', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.transferBetweenBoxes(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/boxes/transfer error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 9. Asignar / Distribuir Saldos a Cajas
app.post('/api/admin/tesoreria-estrategica/boxes/distribute', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.distributeToBoxes(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/boxes/distribute error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 9b. Consultar Historial de Movimientos de Tesorería Estratégica (Paginado y Filtrable)
app.get('/api/admin/tesoreria-estrategica/history', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.getTreasuryHistory(req.query, req.user);
        res.json(result);
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/history error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 9c. Modificar Configuración de Caja (Nombre, Metas, Presupuestos, Estado) con Motivo Obligatorio
app.post('/api/admin/tesoreria-estrategica/boxes/config', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.updateBoxConfig(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/boxes/config error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 9d. Ajustar Saldo Asignado de Caja (Con Vista Previa, Motivo Obligatorio y Sin Saldos Negativos)
app.post('/api/admin/tesoreria-estrategica/boxes/adjust', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.adjustBoxBalance(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/boxes/adjust error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/tesoreria-estrategica/boxes/adjust/preview', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.adjustBoxBalance({ ...req.body, previewOnly: true }, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/boxes/adjust/preview error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 9e. Revertir Ajuste o Transferencia Manual de Tesorería (Con Motivo y Auditoría Permanente)
app.post('/api/admin/tesoreria-estrategica/adjustments/revert', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.revertAdjustment(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/adjustments/revert error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 10. Regularización de cuotas históricas sin duplicar caja
app.post('/api/admin/tesoreria-estrategica/installments/regularize', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const { installmentIds, reason, cutoffDate } = req.body;
        const result = await treasuryStrategicService.regularizeHistoricalInstallments(installmentIds, reason, cutoffDate, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/installments/regularize error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 11. Distribuir Cobro Específico a Cajas (Bandeja de Cobros)
app.post('/api/admin/tesoreria-estrategica/incomes/distribute', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.distributeSingleIncome(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/incomes/distribute error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 12. Obtener Reglas de Vinculación Categoría -> Caja
app.get('/api/admin/tesoreria-estrategica/rules', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const rules = await treasuryStrategicService.getCategoryRules();
        res.json({ ok: true, rules });
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/rules error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 13. Guardar / Actualizar Reglas de Categorías
app.post('/api/admin/tesoreria-estrategica/rules', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const { rules } = req.body;
        const result = await treasuryStrategicService.updateCategoryRules(rules, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/rules error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 14. Reclasificar Gasto Histórico sin Alterar Cuentas Conciliadas
app.post('/api/admin/tesoreria-estrategica/expenses/reclassify', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.reclassifyExpense(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/expenses/reclassify error:', error);
        res.status(error.status || 400).json({ ok: false, message: error.message });
    }
});

// 15. Confirmar corte inicial sobre saldo actual
app.post('/api/admin/tesoreria-estrategica/confirm-initial-cutoff', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.confirmInitialCutoff(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/confirm-initial-cutoff error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 16. Organizar saldo inicial entre cajas sin tocar cuentas
app.post('/api/admin/tesoreria-estrategica/organize-initial-balance', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.organizeInitialBalance(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/organize-initial-balance error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 17. Obtener cuotas pendientes agrupadas por cliente y venta
app.get('/api/admin/tesoreria-estrategica/installments/grouped', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.getGroupedPendingInstallments();
        res.json(result);
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/installments/grouped error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 18. Regularizar cuotas en lote sin duplicar caja ni saldo
app.post('/api/admin/tesoreria-estrategica/installments/batch-regularize', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.batchRegularizeInstallments(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/installments/batch-regularize error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 19. Revertir lote de regularización histórica
app.post('/api/admin/tesoreria-estrategica/installments/batch-revert', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.revertBatchRegularization(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/installments/batch-revert error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});


// 19b. Búsqueda de ventas para "Registrar cobro y distribuir"
app.get('/api/admin/tesoreria-estrategica/sales-search', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const results = await treasuryStrategicService.searchSalesForCollection({
            q: req.query.q,
            saleId: req.query.saleId,
            limit: req.query.limit
        });
        res.json(results);
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/sales-search error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 19c. Resumen de venta para modal de cobro y distribución
app.get('/api/admin/tesoreria-estrategica/sales/:saleId/summary', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const summary = await treasuryStrategicService.getSaleTreasurySummary(req.params.saleId);
        res.json(summary);
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/sales/:saleId/summary error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 19d. Resumen de venta para panel de detalle de venta (acceso desde Ventas)
app.get('/api/admin/sales/:saleId/treasury-summary', authenticateToken, async (req, res) => {
    try {
        if (isSalesRole(req.user) && !hasPermission(req.user, PERMISSIONS.FINANZAS_READ) && !hasPermission(req.user, PERMISSIONS.FINANZAS_WRITE)) {
            return res.status(403).json({ message: 'No tenés permiso para consultar las finanzas de esta operación.' });
        }
        const summary = await treasuryStrategicService.getSaleTreasurySummary(req.params.saleId);
        res.json(summary);
    } catch (error) {
        console.error('GET /api/admin/sales/:saleId/treasury-summary error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 19e. Previsualización server-side de propuesta de cobro y distribución
app.post('/api/admin/tesoreria-estrategica/incomes/preview-distribution', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const preview = await treasuryStrategicService.previewSaleCollectionDistribution(req.body);
        res.json(preview);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/incomes/preview-distribution error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 19f. Reversión / Anulación de un cobro o de su distribución
app.post('/api/admin/tesoreria-estrategica/incomes/:id/revert', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const { revertDistributionOnly = false, reason = 'Reversión desde Tesorería Estratégica' } = req.body || {};
        const userName = req.user?.username || req.user?.name || 'Admin';
        
        let result = null;
        if (revertDistributionOnly) {
            result = await treasuryStrategicService.reverseIncomeDistribution(req.params.id, {
                user: userName,
                reason
            });
        } else {
            result = await treasuryStrategicService.annulCollectionAndReverse(req.params.id, {
                user: userName,
                reason
            });
        }
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/incomes/:id/revert error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 20. Cobro único con distribución inmediata o posterior (Cobrar y Distribuir)
app.post('/api/admin/tesoreria-estrategica/incomes/collect-and-distribute', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.collectAndDistribute(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/incomes/collect-and-distribute error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 21. Configuración de parámetros de tesorería (Horizonte, reservas, presupuestos)
app.post('/api/admin/tesoreria-estrategica/config', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.updateTreasuryConfig(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/config error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 22. Categorizar gastos en lote
app.post('/api/admin/tesoreria-estrategica/expenses/bulk-categorize', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.bulkCategorizeExpenses(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/expenses/bulk-categorize error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 23. Obtener o Simular Reparto Sugerido Determinístico de Tesorería
app.get('/api/admin/tesoreria-estrategica/suggested-allocation', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.calculateSuggestedAllocation(req.query, req.user);
        res.json(result);
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/suggested-allocation error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/tesoreria-estrategica/suggested-allocation', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.calculateSuggestedAllocation(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/suggested-allocation error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 24. Vista previa de regularización histórica de cuotas
app.post('/api/admin/tesoreria-estrategica/installments/batch-regularize/preview', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.previewBatchRegularization(req.body);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/installments/batch-regularize/preview error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 25. Vista previa y ejecución de recuperación segura de cobros posteriores al corte hacia la bandeja
app.get('/api/admin/tesoreria-estrategica/recover-pending-incomes/preview', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.previewRecoverableIncomes();
        res.json(result);
    } catch (error) {
        console.error('GET /api/admin/tesoreria-estrategica/recover-pending-incomes/preview error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/tesoreria-estrategica/recover-pending-incomes', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.recoverPendingIncomes(req.body, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/recover-pending-incomes error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 26. Simulador de capacidad de compra de vehículos (solo lectura, sin tocar saldos)
app.post('/api/admin/tesoreria-estrategica/simulate-purchase', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.simulateVehiclePurchase(req.body);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/simulate-purchase error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 27. Vista previa de transferencia entre cajas y edición de cajas (sin modificar saldos bancarios)
app.post('/api/admin/tesoreria-estrategica/boxes/transfer/preview', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.transferBetweenBoxes({ ...(req.body || {}), previewOnly: true }, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/boxes/transfer/preview error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/tesoreria-estrategica/boxes/distribute/preview', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.distributeToBoxes({ ...(req.body || {}), previewOnly: true }, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/boxes/distribute/preview error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 28. Vista previa de conciliación inicial y activación de reglas (sin reiniciar cajas ni cuentas)
app.post('/api/admin/tesoreria-estrategica/reconcile/preview', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.previewInitialReconciliationAndActivation(req.body || {});
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/reconcile/preview error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

// 29. Vista previa y ejecución explícita de redistribución de fondos existentes
app.post('/api/admin/tesoreria-estrategica/redistribute/preview', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.previewRedistributeExistingFunds(req.body || {});
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/redistribute/preview error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/tesoreria-estrategica/redistribute/execute', authenticateToken, requireTreasuryPrivilegedRole, verifyTreasuryStrategicAuth, async (req, res) => {
    try {
        const result = await treasuryStrategicService.executeRedistributeExistingFunds(req.body || {}, req.user);
        res.json(result);
    } catch (error) {
        console.error('POST /api/admin/tesoreria-estrategica/redistribute/execute error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});


// ==========================================
// MODO OFFLINE CRM v1 (Etapa 4)
// ==========================================

// 1. Preparar dispositivo: descargar datos autorizados según el rol del usuario (NUNCA expone Tesorería Estratégica privada)
app.get('/api/admin/offline/bootstrap', authenticateToken, async (req, res) => {
    try {
        const user = req.user;
        const userId = String(user.id || user._id || user.username);
        const includePhotos = req.query.includePhotos !== 'false';

        const canReadStock = hasPermission(user, PERMISSIONS.STOCK_READ);
        const canReadClients = hasPermission(user, PERMISSIONS.CLIENTES_READ);
        const canReadSales = hasPermission(user, PERMISSIONS.VENTAS_READ);
        const canReadInstallments = hasPermission(user, PERMISSIONS.CUOTAS_READ) || hasPermission(user, PERMISSIONS.COBRANZAS_READ) || canReadSales;
        const canReadFinances = hasPermission(user, PERMISSIONS.FINANZAS_READ) || hasPermission(user, PERMISSIONS.CAJA_READ);

        const [vehiclesRaw, clientsRaw, salesRaw, installmentsRaw, expensesRaw] = await Promise.all([
            canReadStock
                ? Car.find({}).sort({ updatedAt: -1 }).limit(500).lean()
                : Promise.resolve([]),
            canReadClients
                ? Client.find({}).sort({ updatedAt: -1 }).limit(500).lean()
                : Promise.resolve([]),
            canReadSales
                ? Sale.find({})
                    .populate('vehicleId', 'brand name year plateOrVin price currency purchasePrice status')
                    .populate('clientId', 'fullName phone email dniCuit')
                    .sort({ saleDate: -1 })
                    .limit(300)
                    .lean()
                : Promise.resolve([]),
            canReadInstallments
                ? Installment.find({})
                    .populate('vehicleId', 'brand name year plateOrVin')
                    .populate('clientId', 'fullName phone')
                    .sort({ dueDate: 1 })
                    .limit(600)
                    .lean()
                : Promise.resolve([]),
            canReadFinances
                ? Transaction.find({ type: 'Egreso', status: { $ne: 'anulado' } })
                    .populate('vehicleId', 'brand name year plateOrVin')
                    .sort({ date: -1 })
                    .limit(300)
                    .lean()
                : Promise.resolve([])
        ]);

        const vehicles = vehiclesRaw.map(v => ({
            ...serializeStockCar(v, canReadStockFinances(user)),
            coverImage: includePhotos ? (v.coverImage || (Array.isArray(v.images) && v.images[0]) || null) : null,
            images: includePhotos ? (Array.isArray(v.images) ? v.images.slice(0, 3) : []) : []
        }));

        const availableStockCount = vehicles.filter(v => v.status === 'Disponible').length;
        const reservedStockCount = vehicles.filter(v => v.status === 'Reservado').length;
        const soldStockCount = vehicles.filter(v => v.status === 'Vendido').length;
        const pendingInstallmentsCount = installmentsRaw.filter(i => i.status === 'pendiente' || i.status === 'vencida').length;

        res.json({
            ok: true,
            syncedAt: new Date().toISOString(),
            storageNamespace: `autosporting_offline_v1_${userId}`,
            userScope: {
                userId,
                username: user.username,
                role: user.role
            },
            includePhotos,
            treasuryStrategicExcluded: true,
            summary: {
                vehiclesCount: vehicles.length,
                availableStockCount,
                reservedStockCount,
                soldStockCount,
                clientsCount: clientsRaw.length,
                salesCount: salesRaw.length,
                installmentsCount: installmentsRaw.length,
                pendingInstallmentsCount,
                expensesCount: expensesRaw.length
            },
            data: {
                vehicles,
                clients: clientsRaw,
                sales: salesRaw,
                installments: installmentsRaw,
                expenses: expensesRaw
            }
        });
    } catch (error) {
        console.error('GET /api/admin/offline/bootstrap error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 2. Sincronizar cola offline con idempotencia, detección de conflictos y borradores financieros pendientes de confirmación
app.post('/api/admin/offline/sync', authenticateToken, async (req, res) => {
    try {
        const user = req.user;
        const userId = String(user.id || user._id || user.username);
        const username = user.username || user.name || 'CRM_V2';
        const operations = Array.isArray(req.body?.operations) ? req.body.operations : [];

        if (operations.length === 0) {
            return res.status(400).json({ ok: false, message: 'No se recibieron operaciones para sincronizar.' });
        }

        const results = [];
        let appliedCount = 0;
        let pendingConfirmationCount = 0;
        let conflictCount = 0;
        let rejectedCount = 0;
        let duplicateCount = 0;

        for (const op of operations) {
            const idempotencyKey = String(op.idempotencyKey || '').trim();
            const operationType = String(op.operationType || '').trim();
            const entityType = op.entityType ? String(op.entityType).trim() : null;
            const entityId = op.entityId ? String(op.entityId).trim() : null;
            const payload = op.payload && typeof op.payload === 'object' ? op.payload : {};
            const expectedUpdatedAt = op.expectedUpdatedAt ? new Date(op.expectedUpdatedAt) : null;

            if (!idempotencyKey || !operationType) {
                rejectedCount++;
                results.push({
                    idempotencyKey: idempotencyKey || null,
                    operationType: operationType || null,
                    status: 'rejected',
                    errorMessage: 'Cada operación offline requiere idempotencyKey y operationType.'
                });
                continue;
            }

            // Verificar idempotencia: si ya se procesó esta clave, devolver el resultado guardado sin duplicar registros
            const existingOp = await OfflineSyncOperation.findOne({ idempotencyKey }).lean();
            if (existingOp) {
                duplicateCount++;
                results.push({
                    idempotencyKey,
                    operationType: existingOp.operationType,
                    status: existingOp.status,
                    deduplicated: true,
                    requiresServerConfirmation: existingOp.requiresServerConfirmation,
                    confirmationStatus: existingOp.confirmationStatus,
                    entityId: existingOp.entityId,
                    resultData: existingOp.resultData,
                    conflictDetails: existingOp.conflictDetails,
                    errorMessage: existingOp.errorMessage
                });
                continue;
            }

            // 1. OBSERVACIONES / NOTAS (sobre vehículo o cliente)
            if (operationType === 'observation') {
                const targetType = entityType || (payload.vehicleId ? 'Car' : 'Client');
                const targetId = entityId || payload.vehicleId || payload.clientId;
                const noteText = String(payload.note || payload.notes || '').trim();

                if (!targetId || !mongoose.Types.ObjectId.isValid(targetId) || !noteText) {
                    const savedRej = await OfflineSyncOperation.create({
                        idempotencyKey, userId, username, operationType, entityType: targetType, entityId: targetId,
                        payload, status: 'rejected', errorMessage: 'ID de entidad o texto de observación inválido.'
                    });
                    rejectedCount++;
                    results.push({ idempotencyKey, operationType, status: 'rejected', errorMessage: savedRej.errorMessage });
                    continue;
                }

                if (targetType === 'Car' || targetType === 'vehicle') {
                    const car = await Car.findById(targetId);
                    if (!car) {
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Car', entityId: targetId,
                            payload, status: 'conflict',
                            conflictDetails: { reason: 'DELETED_ON_SERVER', message: 'El vehículo ya no existe en el servidor.' }
                        });
                        conflictCount++;
                        results.push({
                            idempotencyKey, operationType, status: 'conflict',
                            conflictDetails: { reason: 'DELETED_ON_SERVER', message: 'El vehículo ya no existe en el servidor.' }
                        });
                        continue;
                    }

                    if (expectedUpdatedAt && car.updatedAt && new Date(car.updatedAt).getTime() > expectedUpdatedAt.getTime() + 1000) {
                        const conflictDetails = {
                            reason: 'MODIFIED_ON_SERVER',
                            message: 'El vehículo fue modificado en el servidor después de la descarga offline.',
                            serverUpdatedAt: car.updatedAt,
                            expectedUpdatedAt
                        };
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Car', entityId: targetId,
                            payload, expectedUpdatedAt, status: 'conflict', conflictDetails
                        });
                        conflictCount++;
                        results.push({ idempotencyKey, operationType, status: 'conflict', conflictDetails });
                        continue;
                    }

                    car.notes = car.notes ? `${car.notes}\n[Offline ${username}]: ${noteText}` : `[Offline ${username}]: ${noteText}`;
                    car.auditLog.push({
                        action: 'OBSERVACION',
                        field: 'notes',
                        newValue: noteText,
                        details: `Observación sincronizada desde modo offline (${idempotencyKey})`,
                        user: username,
                        date: new Date()
                    });
                    await car.save();

                    await OfflineSyncOperation.create({
                        idempotencyKey, userId, username, operationType, entityType: 'Car', entityId: String(car._id),
                        payload, expectedUpdatedAt, status: 'applied',
                        resultData: { vehicleId: String(car._id), updatedAt: car.updatedAt }
                    });
                    appliedCount++;
                    results.push({
                        idempotencyKey, operationType, status: 'applied',
                        entityId: String(car._id), resultData: { vehicleId: String(car._id), updatedAt: car.updatedAt }
                    });
                    continue;
                } else {
                    const client = await Client.findById(targetId);
                    if (!client) {
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Client', entityId: targetId,
                            payload, status: 'conflict',
                            conflictDetails: { reason: 'DELETED_ON_SERVER', message: 'El cliente ya no existe en el servidor.' }
                        });
                        conflictCount++;
                        results.push({
                            idempotencyKey, operationType, status: 'conflict',
                            conflictDetails: { reason: 'DELETED_ON_SERVER', message: 'El cliente ya no existe en el servidor.' }
                        });
                        continue;
                    }

                    if (expectedUpdatedAt && client.updatedAt && new Date(client.updatedAt).getTime() > expectedUpdatedAt.getTime() + 1000) {
                        const conflictDetails = {
                            reason: 'MODIFIED_ON_SERVER',
                            message: 'La ficha del cliente fue modificada en el servidor después de la descarga offline.',
                            serverUpdatedAt: client.updatedAt,
                            expectedUpdatedAt
                        };
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Client', entityId: targetId,
                            payload, expectedUpdatedAt, status: 'conflict', conflictDetails
                        });
                        conflictCount++;
                        results.push({ idempotencyKey, operationType, status: 'conflict', conflictDetails });
                        continue;
                    }

                    client.interactions.push({
                        type: 'nota',
                        date: new Date(),
                        note: noteText,
                        user: username
                    });
                    client.notes = client.notes ? `${client.notes}\n[Offline]: ${noteText}` : noteText;
                    client.lastActivityAt = new Date();
                    await client.save();

                    await OfflineSyncOperation.create({
                        idempotencyKey, userId, username, operationType, entityType: 'Client', entityId: String(client._id),
                        payload, expectedUpdatedAt, status: 'applied',
                        resultData: { clientId: String(client._id), updatedAt: client.updatedAt }
                    });
                    appliedCount++;
                    results.push({
                        idempotencyKey, operationType, status: 'applied',
                        entityId: String(client._id), resultData: { clientId: String(client._id), updatedAt: client.updatedAt }
                    });
                    continue;
                }
            }

            // 2. PERITAJES / TASACIONES DE CAMPO (appraisal)
            if (operationType === 'appraisal') {
                const targetId = entityId || payload.vehicleId;
                if (targetId && mongoose.Types.ObjectId.isValid(targetId)) {
                    const car = await Car.findById(targetId);
                    if (!car) {
                        const conflictDetails = { reason: 'DELETED_ON_SERVER', message: 'El vehículo a peritar no existe en el servidor.' };
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Car', entityId: targetId,
                            payload, status: 'conflict', conflictDetails
                        });
                        conflictCount++;
                        results.push({ idempotencyKey, operationType, status: 'conflict', conflictDetails });
                        continue;
                    }

                    if (expectedUpdatedAt && car.updatedAt && new Date(car.updatedAt).getTime() > expectedUpdatedAt.getTime() + 1000) {
                        const conflictDetails = {
                            reason: 'MODIFIED_ON_SERVER',
                            message: 'El vehículo fue modificado en el servidor mientras estaba sin conexión.',
                            serverUpdatedAt: car.updatedAt,
                            expectedUpdatedAt
                        };
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Car', entityId: targetId,
                            payload, expectedUpdatedAt, status: 'conflict', conflictDetails
                        });
                        conflictCount++;
                        results.push({ idempotencyKey, operationType, status: 'conflict', conflictDetails });
                        continue;
                    }

                    const summaryNote = `[Peritaje Offline - ${username}]: Valuación ${payload.currency || 'ARS'} ${payload.valuation || 0}. Estado general: ${payload.conditionNotes || 'S/D'}`;
                    if (payload.valuation !== undefined && Number(payload.valuation) > 0) {
                        car.consignmentValuation = Number(payload.valuation);
                    }
                    car.notes = car.notes ? `${car.notes}\n${summaryNote}` : summaryNote;
                    car.auditLog.push({
                        action: 'OBSERVACION',
                        field: 'consignmentValuation',
                        newValue: payload.valuation,
                        details: summaryNote,
                        user: username,
                        date: new Date()
                    });
                    await car.save();

                    await OfflineSyncOperation.create({
                        idempotencyKey, userId, username, operationType, entityType: 'Car', entityId: String(car._id),
                        payload, expectedUpdatedAt, status: 'applied',
                        resultData: { vehicleId: String(car._id), consignmentValuation: car.consignmentValuation }
                    });
                    appliedCount++;
                    results.push({
                        idempotencyKey, operationType, status: 'applied',
                        entityId: String(car._id), resultData: { vehicleId: String(car._id), consignmentValuation: car.consignmentValuation }
                    });
                    continue;
                } else {
                    // Peritaje de vehículo aún no ingresado a stock -> queda guardado como registro operativo sincronizado
                    await OfflineSyncOperation.create({
                        idempotencyKey, userId, username, operationType, entityType: 'AppraisalRecord', entityId: null,
                        payload, status: 'applied',
                        resultData: { savedAppraisal: payload }
                    });
                    appliedCount++;
                    results.push({ idempotencyKey, operationType, status: 'applied', resultData: { savedAppraisal: payload } });
                    continue;
                }
            }

            // 3. BORRADOR DE CLIENTE (client_draft)
            if (operationType === 'client_draft') {
                const fullName = String(payload.fullName || `${payload.firstName || ''} ${payload.lastName || ''}`).trim();
                if (!fullName) {
                    await OfflineSyncOperation.create({
                        idempotencyKey, userId, username, operationType, entityType: 'Client',
                        payload, status: 'rejected', errorMessage: 'El nombre del cliente es obligatorio.'
                    });
                    rejectedCount++;
                    results.push({ idempotencyKey, operationType, status: 'rejected', errorMessage: 'El nombre del cliente es obligatorio.' });
                    continue;
                }

                const newClient = new Client({
                    firstName: payload.firstName || fullName.split(' ')[0],
                    lastName: payload.lastName || fullName.split(' ').slice(1).join(' '),
                    fullName,
                    phone: payload.phone || '',
                    email: payload.email || '',
                    dniCuit: payload.dniCuit || '',
                    locality: payload.locality || '',
                    province: payload.province || '',
                    notes: payload.notes ? `[Creado Offline]: ${payload.notes}` : '[Creado Offline]',
                    createdBy: username,
                    clientAuditLog: [{
                        action: 'CREACION_OFFLINE',
                        details: `Ficha de cliente creada sin conexión y sincronizada (${idempotencyKey})`,
                        user: username,
                        date: new Date()
                    }]
                });
                await newClient.save();

                await OfflineSyncOperation.create({
                    idempotencyKey, userId, username, operationType, entityType: 'Client', entityId: String(newClient._id),
                    payload, status: 'applied',
                    resultData: { clientId: String(newClient._id), fullName: newClient.fullName }
                });
                appliedCount++;
                results.push({
                    idempotencyKey, operationType, status: 'applied',
                    entityId: String(newClient._id), resultData: { clientId: String(newClient._id), fullName: newClient.fullName }
                });
                continue;
            }

            // 4. GASTO REGISTRADO OFFLINE (expense) -> Si afecta vehículo sin cuenta bancaria, o gasto pendiente de confirmación contable
            if (operationType === 'expense') {
                const amount = Number(payload.amount || 0);
                const concept = String(payload.concept || payload.description || '').trim();
                const currency = payload.currency === 'USD' ? 'USD' : 'ARS';

                if (!concept || isNaN(amount) || amount <= 0) {
                    await OfflineSyncOperation.create({
                        idempotencyKey, userId, username, operationType,
                        payload, status: 'rejected', errorMessage: 'Concepto y monto positivo son obligatorios para registrar un gasto.'
                    });
                    rejectedCount++;
                    results.push({ idempotencyKey, operationType, status: 'rejected', errorMessage: 'Concepto y monto positivo son obligatorios.' });
                    continue;
                }

                if (payload.vehicleId && mongoose.Types.ObjectId.isValid(payload.vehicleId) && !payload.accountId) {
                    const car = await Car.findById(payload.vehicleId);
                    if (!car) {
                        const conflictDetails = { reason: 'DELETED_ON_SERVER', message: 'El vehículo asociado al gasto ya no existe.' };
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Car', entityId: String(payload.vehicleId),
                            payload, status: 'conflict', conflictDetails
                        });
                        conflictCount++;
                        results.push({ idempotencyKey, operationType, status: 'conflict', conflictDetails });
                        continue;
                    }

                    car.expenses.push({
                        concept,
                        amount,
                        currency,
                        date: payload.date ? new Date(payload.date) : new Date(),
                        note: payload.notes || 'Sincronizado desde modo offline'
                    });
                    car.auditLog.push({
                        action: 'GASTO',
                        field: 'expenses',
                        newValue: `${concept} (${currency} ${amount})`,
                        details: `Gasto de unidad cargado en modo offline (${idempotencyKey})`,
                        user: username,
                        date: new Date()
                    });
                    await car.save();

                    await OfflineSyncOperation.create({
                        idempotencyKey, userId, username, operationType, entityType: 'Car', entityId: String(car._id),
                        payload, status: 'applied',
                        resultData: { vehicleId: String(car._id), expenseAdded: { concept, amount, currency } }
                    });
                    appliedCount++;
                    results.push({
                        idempotencyKey, operationType, status: 'applied',
                        entityId: String(car._id), resultData: { vehicleId: String(car._id), expenseAdded: { concept, amount, currency } }
                    });
                    continue;
                }

                // Si incluye cuenta o impacto financiero -> queda como borrador pendiente de confirmación en el servidor sin descontar saldos todavía
                const draftOp = await OfflineSyncOperation.create({
                    idempotencyKey,
                    userId,
                    username,
                    operationType,
                    entityType: 'Transaction',
                    entityId: payload.accountId ? String(payload.accountId) : null,
                    payload: { ...payload, concept, amount, currency, type: 'Egreso' },
                    status: 'pending_confirmation',
                    requiresServerConfirmation: true,
                    confirmationStatus: 'pending',
                    resultData: {
                        message: 'El gasto con impacto contable quedó registrado como borrador pendiente de confirmación en el servidor.'
                    }
                });
                pendingConfirmationCount++;
                results.push({
                    idempotencyKey,
                    operationType,
                    status: 'pending_confirmation',
                    requiresServerConfirmation: true,
                    confirmationStatus: 'pending',
                    draftId: String(draftOp._id),
                    resultData: draftOp.resultData
                });
                continue;
            }

            // 5. OPERACIONES CON IMPACTO CONTABLE O FINANCIERO (financial_draft: ventas, cobros, pagos de cuotas, movimientos de cuentas o distribuciones)
            // Regla estricta Etapa 4: NUNCA impactan saldos contables ni cajas automáticamente desde el navegador; quedan pendientes de confirmación en servidor
            if (operationType === 'financial_draft') {
                // Verificar si la entidad referenciada sigue vigente o tuvo conflicto
                if (payload.saleId && mongoose.Types.ObjectId.isValid(payload.saleId)) {
                    const sale = await Sale.findById(payload.saleId).lean();
                    if (!sale) {
                        const conflictDetails = { reason: 'DELETED_ON_SERVER', message: 'La venta asociada ya no existe en el servidor.' };
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Sale', entityId: String(payload.saleId),
                            payload, status: 'conflict', conflictDetails
                        });
                        conflictCount++;
                        results.push({ idempotencyKey, operationType, status: 'conflict', conflictDetails });
                        continue;
                    }
                    if (sale.status === 'cancelada' || sale.status === 'anulada') {
                        const conflictDetails = { reason: 'SALE_CANCELLED_ON_SERVER', message: 'La venta asociada fue anulada o cancelada en el servidor.' };
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Sale', entityId: String(payload.saleId),
                            payload, status: 'conflict', conflictDetails
                        });
                        conflictCount++;
                        results.push({ idempotencyKey, operationType, status: 'conflict', conflictDetails });
                        continue;
                    }
                }

                if (payload.installmentId && mongoose.Types.ObjectId.isValid(payload.installmentId)) {
                    const inst = await Installment.findById(payload.installmentId).lean();
                    if (!inst) {
                        const conflictDetails = { reason: 'DELETED_ON_SERVER', message: 'La cuota asociada ya no existe en el servidor.' };
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Installment', entityId: String(payload.installmentId),
                            payload, status: 'conflict', conflictDetails
                        });
                        conflictCount++;
                        results.push({ idempotencyKey, operationType, status: 'conflict', conflictDetails });
                        continue;
                    }
                    if (inst.status === 'pagada' || inst.status === 'cancelada_por_cambio_condicion') {
                        const conflictDetails = {
                            reason: 'INSTALLMENT_ALREADY_CLOSED',
                            message: `La cuota #${inst.installmentNumber} ya figura como ${inst.status} en el servidor.`
                        };
                        await OfflineSyncOperation.create({
                            idempotencyKey, userId, username, operationType, entityType: 'Installment', entityId: String(payload.installmentId),
                            payload, status: 'conflict', conflictDetails
                        });
                        conflictCount++;
                        results.push({ idempotencyKey, operationType, status: 'conflict', conflictDetails });
                        continue;
                    }
                }

                const draftOp = await OfflineSyncOperation.create({
                    idempotencyKey,
                    userId,
                    username,
                    operationType: 'financial_draft',
                    entityType: entityType || payload.draftKind || 'FinancialOperation',
                    entityId: entityId || payload.installmentId || payload.saleId || payload.vehicleId || null,
                    payload,
                    expectedUpdatedAt,
                    status: 'pending_confirmation',
                    requiresServerConfirmation: true,
                    confirmationStatus: 'pending',
                    resultData: {
                        message: 'Borrador financiero recibido. Requiere confirmación explícita en el servidor antes de impactar saldos de cuentas, cuotas o cajas.'
                    }
                });

                pendingConfirmationCount++;
                results.push({
                    idempotencyKey,
                    operationType: 'financial_draft',
                    status: 'pending_confirmation',
                    requiresServerConfirmation: true,
                    confirmationStatus: 'pending',
                    draftId: String(draftOp._id),
                    resultData: draftOp.resultData
                });
                continue;
            }

            // Tipo desconocido
            await OfflineSyncOperation.create({
                idempotencyKey, userId, username, operationType: 'observation',
                payload, status: 'rejected', errorMessage: `Tipo de operación offline no soportado: ${operationType}`
            });
            rejectedCount++;
            results.push({
                idempotencyKey,
                operationType,
                status: 'rejected',
                errorMessage: `Tipo de operación offline no soportado: ${operationType}`
            });
        }

        res.json({
            ok: true,
            syncedAt: new Date().toISOString(),
            summary: {
                totalReceived: operations.length,
                appliedCount,
                pendingConfirmationCount,
                conflictCount,
                rejectedCount,
                duplicateCount
            },
            results
        });
    } catch (error) {
        console.error('POST /api/admin/offline/sync error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// 3. Listar borradores financieros y conflictos offline pendientes de revisión
app.get('/api/admin/offline/pending-confirmations', authenticateToken, async (req, res) => {
    try {
        const items = await OfflineSyncOperation.find({
            $or: [
                { requiresServerConfirmation: true, confirmationStatus: 'pending' },
                { status: 'conflict' }
            ]
        }).sort({ createdAt: -1 }).limit(100).lean();

        res.json({ ok: true, items });
    } catch (error) {
        console.error('GET /api/admin/offline/pending-confirmations error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});


app.get('/api/admin/checks', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const { status, month, direction, search } = req.query;
        let query = {};
        if (status) query.status = status;
        if (direction) query.direction = direction;
        if (month) { // YYYY-MM
            const [y, m] = month.split('-');
            if (y && m) {
                const startDate = new Date(y, m - 1, 1);
                const endDate = new Date(y, m, 0, 23, 59, 59);
                query.dueDate = { $gte: startDate, $lte: endDate };
            }
        }
        if (search) {
            query.$or = [
                { number: { $regex: search, $options: 'i' } },
                { bank: { $regex: search, $options: 'i' } },
                { issuerName: { $regex: search, $options: 'i' } },
                { beneficiaryName: { $regex: search, $options: 'i' } }
            ];
        }
        const checks = await Check.find(query).sort({ dueDate: 1 }).lean();
        res.json(checks);
    } catch (error) {
        console.error('GET /api/admin/checks error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/checks', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        if (!req.body.amount || req.body.amount <= 0) {
            return res.status(400).json({ message: 'El monto debe ser mayor a 0' });
        }
        if (req.body.direction && !['recibido', 'emitido'].includes(req.body.direction)) {
            return res.status(400).json({ message: 'La dirección debe ser recibido o emitido' });
        }
        if (req.body.direction === 'emitido' && !req.body.beneficiaryName) {
            return res.status(400).json({ message: 'Debe especificar el beneficiario para un cheque emitido' });
        }
        if ((!req.body.direction || req.body.direction === 'recibido') && !req.body.issuerName) {
            return res.status(400).json({ message: 'Debe especificar el librador para un cheque recibido' });
        }

        const newCheck = new Check({ ...req.body, createdBy: req.user.username });
        const saved = await newCheck.save();
        await logAudit({
            req, action: 'CREACION', module: 'finanzas', entityId: saved._id, entityType: 'Check', description: `Cheque ${saved.number} registrado`
        });
        res.status(201).json(saved);
    } catch (error) {
        console.error('POST /api/admin/checks error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/checks/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'ID de cheque inválido' });
        }
        const existingCheck = await Check.findById(req.params.id);
        if (!existingCheck) return res.status(404).json({ message: 'Cheque no encontrado' });

        if (existingCheck.transactionId && req.body.status && req.body.status !== existingCheck.status) {
            return res.status(409).json({ message: 'No se puede cambiar el estado de un cheque ya imputado en caja.' });
        }

        const newStatus = req.body.status;
        const isNowCobrado = newStatus === 'depositado' || newStatus === 'cobrado';
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        let newTxId = null;
        let accountIdToRollback = null;
        let previousBalance = null;

        if (isNowCobrado && !existingCheck.transactionId) {
            // Must create transaction
            const checkAccountId = req.body.accountId || existingCheck.accountId;
            if (!checkAccountId) {
                return res.status(400).json({ message: 'Debe especificar una cuenta para depositar/cobrar el cheque' });
            }
            const account = await Account.findById(checkAccountId);
            if (!account) return res.status(404).json({ message: 'Cuenta no encontrada' });
            if (account.currency !== existingCheck.currency) {
                return res.status(400).json({ message: 'Moneda de la cuenta no coincide con la moneda del cheque' });
            }

            const direction = existingCheck.direction || 'recibido';

            const newTx = new Transaction({
                type: direction === 'emitido' ? 'Egreso' : 'Ingreso',
                amount: existingCheck.amount,
                currency: existingCheck.currency,
                description: `Cheque ${existingCheck.number} (${existingCheck.bank}) ${direction === 'emitido' ? 'cobrado' : 'depositado'}`,
                concept: direction === 'emitido' ? 'Pago con Cheque' : 'Cobro de Cheque',
                category: 'Cheques',
                paymentMethod: 'cheque',
                date: new Date(),
                accountId: account._id,
                saleId: existingCheck.saleId,
                clientId: existingCheck.clientId,
                notes: `Cheque ID: ${existingCheck._id}`,
                module: 'crm_v2',
                source: 'otro',
                status: 'activo',
                createdBy: user,
                transactionAuditLog: [{ action: 'CREACION', details: `Generado al marcar cheque ${existingCheck.number} como ${newStatus}`, user: user }]
            });

            await newTx.save();

            newTxId = newTx._id;
            accountIdToRollback = account._id;
            previousBalance = account.balance;

            try {
                if (direction === 'emitido') {
                    account.balance -= existingCheck.amount;
                } else {
                    account.balance += existingCheck.amount;
                }
                await account.save();

                req.body.transactionId = newTx._id;
                req.body.depositedAt = newStatus === 'depositado' ? new Date() : existingCheck.depositedAt;
                req.body.paidAt = newStatus === 'cobrado' ? new Date() : existingCheck.paidAt;
            } catch (err) {
                await Transaction.findByIdAndDelete(newTx._id);
                throw new Error(`Error al actualizar saldo de cuenta: ${err.message}`);
            }

            try {
                if (direction === 'emitido') {
                    await treasuryStrategicService.syncExpenseWithTreasury(newTx, { isNew: true, user });
                } else {
                    await treasuryStrategicService.registerCollectionForTreasury(newTx, { user: req.user });
                }
            } catch (trErr) {
                console.error('Error sincronizando cheque en tesorería:', trErr);
            }
        }

        let updated;
        try {
            updated = await Check.findByIdAndUpdate(req.params.id, { ...req.body, updatedBy: user, updatedAt: Date.now() }, { new: true, runValidators: true });

            if (!updated) {
                throw new Error('Cheque no encontrado al intentar guardar');
            }
        } catch (updateError) {
            // Rollback
            if (newTxId) {
                await Transaction.findByIdAndDelete(newTxId);
            }
            if (accountIdToRollback && previousBalance !== null) {
                await Account.findByIdAndUpdate(accountIdToRollback, { balance: previousBalance });
            }
            throw updateError;
        }

        try {
            if (typeof logAudit === 'function') {
                await logAudit({
                    req, action: 'MODIFICACION', module: 'finanzas', entityId: updated._id, entityType: 'Check', description: `Cheque ${updated.number} actualizado a estado ${updated.status}`
                });
            }
        } catch (logErr) {
            console.warn('Error en logAudit:', logErr.message);
        }

        res.json(updated);
    } catch (error) {
        console.error('PATCH /api/admin/checks/:id error:', error);
        res.status(500).json({ message: error.message });
    }
});

// --- PAGOS A PROPIETARIOS Y POR COBRAR/PAGAR (PAYABLES/RECEIVABLES) ---

app.get('/api/admin/finance/payables', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const { status, search } = req.query;

        const sales = await Sale.find({
            status: { $in: ['confirmada', 'pendiente_entrega', 'entregada'] }
        }).populate('vehicleId', 'brand name model year plateOrVin ownerName purchasePrice purchaseCurrency price currency agencyOwned consignmentStatus').lean();

        let payables = sales.filter(sale => {
            return sale.vehicleOwnerName || sale.ownerName || (sale.vehicleId && sale.vehicleId.ownerName);
        });

        const payablesWithData = await Promise.all(payables.map(async (sale) => {
            const txs = await Transaction.find({
                saleId: sale._id,
                category: { $regex: /pago a propietario/i },
                status: 'activo'
            }).lean();

            let paidARS = 0;
            let paidUSD = 0;

            txs.forEach(tx => {
                if (tx.currency === 'ARS') paidARS += tx.amount;
                if (tx.currency === 'USD') paidUSD += tx.amount;
            });

            const hasPayments = paidARS > 0 || paidUSD > 0;
            const currentStatus = hasPayments ? 'con_pagos' : 'sin_pagos';

            return {
                saleId: sale._id,
                vehicle: sale.vehicleId,
                ownerName: sale.vehicleOwnerName || sale.ownerName || (sale.vehicleId ? sale.vehicleId.ownerName : 'Desconocido'),
                ownerPhone: sale.vehicleOwnerPhone || '',
                salePrice: sale.salePrice,
                saleCurrency: sale.saleCurrency,
                purchasePrice: sale.vehicleId ? sale.vehicleId.purchasePrice : null,
                purchaseCurrency: sale.vehicleId ? sale.vehicleId.purchaseCurrency : null,
                paidToOwnerARS: paidARS,
                paidToOwnerUSD: paidUSD,
                amountDueToOwner: null,
                dueExplanation: "Monto adeudado no disponible en el modelo actual; registrar pago manual.",
                status: currentStatus
            };
        }));

        let filtered = payablesWithData;
        if (status && status !== 'todos') {
            filtered = filtered.filter(p => p.status === status);
        }
        if (search) {
            const s = search.toLowerCase();
            filtered = filtered.filter(p =>
                (p.ownerName && p.ownerName.toLowerCase().includes(s)) ||
                (p.vehicle && p.vehicle.plateOrVin && p.vehicle.plateOrVin.toLowerCase().includes(s)) ||
                (p.vehicle && p.vehicle.name && p.vehicle.name.toLowerCase().includes(s)) ||
                (p.vehicle && p.vehicle.brand && p.vehicle.brand.toLowerCase().includes(s)) ||
                (p.vehicle && p.vehicle.model && p.vehicle.model.toLowerCase().includes(s))
            );
        }

        res.json(filtered);
    } catch (error) {
        console.error('GET /api/admin/finance/payables error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/payables/:id/pay', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const saleId = req.params.id;
        const { accountId, amount, currency, notes } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        const parsedAmount = Number(amount);
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            return res.status(400).json({ message: 'El monto debe ser mayor a 0' });
        }
        if (currency !== 'ARS' && currency !== 'USD') {
            return res.status(400).json({ message: 'Moneda inválida (debe ser ARS o USD)' });
        }
        if (!accountId) {
            return res.status(400).json({ message: 'Debe especificar una cuenta' });
        }

        const sale = await Sale.findById(saleId).populate('vehicleId');
        if (!sale) return res.status(404).json({ message: 'Venta no encontrada' });

        const ownerName = sale.vehicleOwnerName || sale.ownerName || (sale.vehicleId ? sale.vehicleId.ownerName : null);
        if (!ownerName) {
            return res.status(400).json({ message: 'No se puede registrar pago: la venta no tiene propietario asociado.' });
        }

        const account = await Account.findById(accountId);
        if (!account || account.isActive === false) return res.status(404).json({ message: 'Cuenta no encontrada o inactiva' });
        if (account.currency !== currency) return res.status(400).json({ message: 'La moneda de la cuenta no coincide' });
        if (!isExpenseAccount(account, currency)) return res.status(400).json({ message: 'Los gastos solo pueden salir de Autosport o Efectivo.' });

        const newTx = new Transaction({
            type: 'Egreso',
            category: 'Pago a Propietario',
            concept: 'Pago a Propietario',
            amount: parsedAmount,
            currency: currency,
            description: `Pago a propietario ${ownerName} por vehículo ${sale.vehicleId ? sale.vehicleId.name : ''}`,
            date: new Date(),
            accountId: account._id,
            saleId: sale._id,
            vehicleId: sale.vehicleId ? sale.vehicleId._id : undefined,
            notes: notes || '',
            module: 'crm_v2',
            source: 'otro',
            status: 'activo',
            createdBy: user,
            transactionAuditLog: [{ action: 'CREACION', details: `Pago a propietario registrado`, user: user }]
        });

        await newTx.save();

        try {
            account.balance -= parsedAmount;
            await account.save();
        } catch (err) {
            await Transaction.findByIdAndDelete(newTx._id);
            throw new Error(`Error al actualizar saldo de cuenta: ${err.message}`);
        }

        if (typeof logAudit === 'function') {
            try {
                await logAudit({
                    req, action: 'CREACION', module: 'finanzas', entityId: newTx._id, entityType: 'Transaction', description: `Pago a propietario ${ownerName} por ${parsedAmount} ${currency}`
                });
            } catch (e) {
                console.warn('Error en logAudit:', e.message);
            }
        }

        res.status(201).json(newTx);
    } catch (error) {
        console.error('POST /api/admin/finance/payables/:id/pay error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/finance/receivables-payables', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const pendingInstallments = await Installment.find({
            status: { $in: ['pendiente', 'vencida', 'parcial'] }
        }).lean();

        let cuotasARS = 0;
        let cuotasUSD = 0;
        pendingInstallments.forEach(inst => {
            const balance = Number(inst.amount || 0) - Number(inst.paidAmount || 0);
            if (inst.currency === 'ARS') cuotasARS += balance;
            if (inst.currency === 'USD') cuotasUSD += balance;
        });

        const receivables = {
            cuotas: {
                ARS: cuotasARS,
                USD: cuotasUSD,
                explanation: ""
            },
            ventas: {
                ARS: 0,
                USD: 0,
                explanation: "Saldo exacto de venta no disponible sin conciliación de precio vs pagos."
            },
            gastosComprador: {
                ARS: 0,
                USD: 0,
                explanation: "Dato no modelado."
            }
        };

        const pendingSettlements = await Settlement.find({
            status: { $in: ['borrador', 'revisada', 'aprobada'] }
        }).lean();

        let comisionesARS = 0;
        let comisionesUSD = 0;
        pendingSettlements.forEach(settle => {
            if (settle.currency === 'ARS') comisionesARS += Number(settle.totalAmount || 0);
            if (settle.currency === 'USD') comisionesUSD += Number(settle.totalAmount || 0);
        });

        const salesForPayables = await Sale.find({
            status: { $in: ['confirmada', 'pendiente_entrega', 'entregada'] }
        }).populate('vehicleId', 'ownerName').lean();

        let countPendingOwnerPayments = 0;

        await Promise.all(salesForPayables.map(async (sale) => {
            const ownerName = sale.vehicleOwnerName || sale.ownerName || (sale.vehicleId && sale.vehicleId.ownerName);
            if (ownerName) {
                const txs = await Transaction.find({
                    saleId: sale._id,
                    category: { $regex: /pago a propietario/i },
                    status: 'activo'
                }).lean();
                if (txs.length === 0) {
                    countPendingOwnerPayments++;
                }
            }
        }));

        const payables = {
            propietarios: {
                ARS: 0,
                USD: 0,
                countPendingOwnerPayments: countPendingOwnerPayments,
                explanation: "Monto a propietario requiere carga manual."
            },
            registros: {
                ARS: 0,
                USD: 0,
                explanation: "Dato no modelado."
            },
            comisiones: {
                ARS: comisionesARS,
                USD: comisionesUSD,
                explanation: ""
            }
        };

        res.json({ porCobrar: receivables, porPagar: payables });
    } catch (error) {
        console.error('GET /api/admin/finance/receivables-payables error:', error);
        res.status(500).json({ message: error.message });
    }
});


// --- TARJETA, RETIROS Y PRESTAMOS ---

app.get('/api/admin/finance/card-expenses', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const txs = await Transaction.find({
            module: 'crm_v2',
            $or: [{ paymentMethod: 'tarjeta' }, { category: 'Tarjeta' }]
        }).sort({ date: -1 }).lean();
        res.json(txs);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/card-expenses', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { accountId, amount, currency, description, concept } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        if (!accountId) return res.status(400).json({ message: 'Debe especificar una cuenta' });
        const parsedAmount = Number(amount);
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return res.status(400).json({ message: 'El monto debe ser mayor a 0' });
        if (currency !== 'ARS' && currency !== 'USD') return res.status(400).json({ message: 'Moneda inválida (debe ser ARS o USD)' });

        const account = await Account.findById(accountId);
        if (!account || account.isActive === false) return res.status(404).json({ message: 'Cuenta no encontrada o inactiva' });
        if (account.currency !== currency) return res.status(400).json({ message: 'La moneda de la cuenta no coincide' });
        if (!isExpenseAccount(account, currency)) return res.status(400).json({ message: 'Los gastos solo pueden salir de Autosport o Efectivo.' });

        const newTx = new Transaction({
            type: 'Egreso',
            category: 'Tarjeta',
            concept: concept || 'Gasto Tarjeta',
            paymentMethod: 'tarjeta',
            amount: parsedAmount,
            currency,
            description: description || 'Gasto Tarjeta',
            date: new Date(),
            accountId: account._id,
            module: 'crm_v2',
            source: 'otro',
            status: 'activo',
            createdBy: user
        });
        await newTx.save();

        try {
            account.balance -= parsedAmount;
            await account.save();
        } catch (err) {
            await Transaction.findByIdAndDelete(newTx._id);
            throw new Error(`Error al actualizar saldo de cuenta: ${err.message}`);
        }

        try {
            await treasuryStrategicService.syncExpenseWithTreasury(newTx, { isNew: true, user });
        } catch (trErr) {
            console.error('Error sincronizando gasto tarjeta en tesorería:', trErr);
        }

        res.status(201).json(newTx);
    } catch (error) {
        console.error('POST /api/admin/finance/card-expenses error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/finance/withdrawals', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const txs = await Transaction.find({
            category: 'Retiro'
        }).sort({ date: -1 }).lean();
        res.json(txs);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/withdrawals', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { accountId, amount, currency, personName, reason, notes } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        if (!accountId) return res.status(400).json({ message: 'Debe especificar una cuenta' });
        const parsedAmount = Number(amount);
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return res.status(400).json({ message: 'El monto debe ser mayor a 0' });
        if (currency !== 'ARS' && currency !== 'USD') return res.status(400).json({ message: 'Moneda inválida (debe ser ARS o USD)' });

        const account = await Account.findById(accountId);
        if (!account || account.isActive === false) return res.status(404).json({ message: 'Cuenta no encontrada o inactiva' });
        if (account.currency !== currency) return res.status(400).json({ message: 'La moneda de la cuenta no coincide' });
        if (!isExpenseAccount(account, currency)) return res.status(400).json({ message: 'Los gastos solo pueden salir de Autosport o Efectivo.' });

        const desc = `Retiro${personName ? ' por ' + personName : ''}${reason ? ': ' + reason : ''}`;

        const newTx = new Transaction({
            type: 'Egreso',
            category: 'Retiro',
            concept: 'Retiro',
            amount: parsedAmount,
            currency,
            description: desc,
            notes: notes || '',
            date: new Date(),
            accountId: account._id,
            module: 'crm_v2',
            source: 'otro',
            status: 'activo',
            createdBy: user
        });
        await newTx.save();

        try {
            account.balance -= parsedAmount;
            await account.save();
        } catch (err) {
            await Transaction.findByIdAndDelete(newTx._id);
            throw new Error(`Error al actualizar saldo de cuenta: ${err.message}`);
        }

        try {
            await treasuryStrategicService.syncExpenseWithTreasury(newTx, { isNew: true, user });
        } catch (trErr) {
            console.error('Error sincronizando retiro en tesorería:', trErr);
        }

        res.status(201).json(newTx);
    } catch (error) {
        console.error('POST /api/admin/finance/withdrawals error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/finance/loans', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const query = {};
        if (req.query.status && ['pendiente', 'devuelto'].includes(req.query.status)) {
            query.status = req.query.status;
        }

        const loans = await Loan.find(query).populate('accountId transactionId returnTransactionId').sort({ date: -1 }).lean();
        res.json(loans);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/loans', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { personName, accountId, amount, currency, expectedReturnDate, reason } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        if (!personName) return res.status(400).json({ message: 'Falta el nombre de la persona' });
        if (!accountId) return res.status(400).json({ message: 'Debe especificar una cuenta' });
        const parsedAmount = Number(amount);
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return res.status(400).json({ message: 'El monto debe ser mayor a 0' });
        if (currency !== 'ARS' && currency !== 'USD') return res.status(400).json({ message: 'Moneda inválida (debe ser ARS o USD)' });

        const account = await Account.findById(accountId);
        if (!account || account.isActive === false) return res.status(404).json({ message: 'Cuenta no encontrada o inactiva' });
        if (account.currency !== currency) return res.status(400).json({ message: 'La moneda de la cuenta no coincide' });
        if (!isExpenseAccount(account, currency)) return res.status(400).json({ message: 'Los gastos solo pueden salir de Autosport o Efectivo.' });

        const newTx = new Transaction({
            type: 'Egreso',
            category: 'Préstamo',
            concept: 'Préstamo otorgado',
            amount: parsedAmount,
            currency,
            description: `Préstamo otorgado a ${personName}`,
            notes: reason || '',
            date: new Date(),
            accountId: account._id,
            module: 'crm_v2',
            source: 'otro',
            status: 'activo',
            createdBy: user
        });
        await newTx.save();

        let newLoan;
        try {
            newLoan = new Loan({
                personName,
                amount: parsedAmount,
                currency,
                expectedReturnDate,
                reason,
                accountId: account._id,
                transactionId: newTx._id,
                createdBy: user
            });
            await newLoan.save();
        } catch (err) {
            await Transaction.findByIdAndDelete(newTx._id);
            throw new Error(`Error al crear préstamo: ${err.message}`);
        }

        try {
            account.balance -= parsedAmount;
            await account.save();
        } catch (err) {
            await Transaction.findByIdAndDelete(newTx._id);
            await Loan.findByIdAndDelete(newLoan._id);
            throw new Error(`Error al actualizar saldo de cuenta: ${err.message}`);
        }

        try {
            await treasuryStrategicService.syncExpenseWithTreasury(newTx, { isNew: true, user });
        } catch (trErr) {
            console.error('Error sincronizando préstamo en tesorería:', trErr);
        }

        res.status(201).json(newLoan);
    } catch (error) {
        console.error('POST /api/admin/finance/loans error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/finance/loans/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { status, targetAccountId } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        if (status !== 'devuelto') {
            return res.status(400).json({ message: 'Solo se permite marcar el préstamo como devuelto. La anulación requiere reversión contable y no está habilitada en esta fase.' });
        }

        const loan = await Loan.findById(req.params.id);
        if (!loan) return res.status(404).json({ message: 'Préstamo no encontrado' });

        if (loan.status === 'devuelto' || loan.returnTransactionId) {
            return res.status(409).json({ message: 'El préstamo ya fue devuelto' });
        }

        if (!targetAccountId) return res.status(400).json({ message: 'Falta cuenta destino para devolución' });

        const account = await Account.findById(targetAccountId);
        if (!account || account.isActive === false) return res.status(404).json({ message: 'Cuenta no encontrada o inactiva' });
        if (account.currency !== loan.currency) return res.status(400).json({ message: 'La moneda de la cuenta no coincide con el préstamo' });

        const returnTx = new Transaction({
            type: 'Ingreso',
            category: 'Préstamo',
            concept: 'Devolución préstamo',
            amount: loan.amount,
            currency: loan.currency,
            description: `Devolución de préstamo de ${loan.personName}`,
            date: new Date(),
            accountId: account._id,
            module: 'crm_v2',
            source: 'otro',
            status: 'activo',
            createdBy: user
        });
        await returnTx.save();

        const previousBalance = account.balance;
        try {
            account.balance += loan.amount;
            await account.save();
        } catch (err) {
            await Transaction.findByIdAndDelete(returnTx._id);
            throw new Error(`Error al actualizar saldo de cuenta: ${err.message}`);
        }

        try {
            loan.status = 'devuelto';
            loan.returnedAt = new Date();
            loan.returnTransactionId = returnTx._id;
            loan.updatedBy = user;
            await loan.save();
        } catch (err) {
            account.balance = previousBalance;
            await account.save();
            await Transaction.findByIdAndDelete(returnTx._id);
            throw new Error(`Error al actualizar préstamo: ${err.message}`);
        }

        res.json(loan);
    } catch (error) {
        console.error('PATCH /api/admin/finance/loans/:id error:', error);
        res.status(500).json({ message: error.message });
    }
});


// --- PRESUPUESTOS ---

app.get('/api/admin/finance/budgets', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const query = { isActive: { $ne: false } };
        if (req.query.period) query.period = req.query.period;

        const budgets = await FinanceBudget.find(query).sort({ category: 1 }).lean();

        if (req.query.period) {
            const periodStr = req.query.period; // YYYY-MM
            const [year, month] = periodStr.split('-');
            const startDate = new Date(year, month - 1, 1);
            const endDate = new Date(year, month, 0, 23, 59, 59, 999);

            const transactions = await Transaction.find({
                status: 'activo',
                module: 'crm_v2',
                date: { $gte: startDate, $lte: endDate }
            }).lean();

            const executedByCategory = {};
            transactions.forEach(tx => {
                const key = `${tx.category}_${tx.currency}`;
                if (!executedByCategory[key]) executedByCategory[key] = 0;
                if (tx.type === 'Egreso') {
                    executedByCategory[key] += tx.amount;
                }
            });

            budgets.forEach(b => {
                const key = `${b.category}_${b.currency}`;
                b.executedAmount = executedByCategory[key] || 0;
            });
        }

        res.json(budgets);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/budgets', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { period, category, plannedAmount, currency, notes } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        if (!period || !/^\d{4}-\d{2}$/.test(period)) return res.status(400).json({ message: 'Período inválido. Formato esperado YYYY-MM' });
        if (!category) return res.status(400).json({ message: 'La categoría es requerida' });

        const parsedPlannedAmount = Number(plannedAmount);
        if (!Number.isFinite(parsedPlannedAmount) || parsedPlannedAmount < 0) return res.status(400).json({ message: 'Monto planeado debe ser mayor o igual a 0' });
        if (currency !== 'ARS' && currency !== 'USD') return res.status(400).json({ message: 'Moneda inválida' });

        const budget = new FinanceBudget({
            period, category, plannedAmount: parsedPlannedAmount, currency, notes, createdBy: user
        });
        await budget.save();
        res.status(201).json(budget);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'Ya existe un presupuesto para esta categoría y moneda en el período seleccionado' });
        }
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/finance/budgets/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        const updates = {};
        if (req.body.category !== undefined) updates.category = req.body.category;
        if (req.body.notes !== undefined) updates.notes = req.body.notes;

        if (req.body.plannedAmount !== undefined) {
            const parsedPlannedAmount = Number(req.body.plannedAmount);
            if (!Number.isFinite(parsedPlannedAmount) || parsedPlannedAmount < 0) return res.status(400).json({ message: 'Monto planeado debe ser mayor o igual a 0' });
            updates.plannedAmount = parsedPlannedAmount;
        }

        updates.updatedBy = user;

        const budget = await FinanceBudget.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
        if (!budget) return res.status(404).json({ message: 'Presupuesto no encontrado' });
        res.json(budget);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.delete('/api/admin/finance/budgets/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';
        const budget = await FinanceBudget.findByIdAndUpdate(req.params.id, { isActive: false, updatedBy: user }, { new: true });
        if (!budget) return res.status(404).json({ message: 'Presupuesto no encontrado' });
        res.json({ message: 'Presupuesto eliminado (soft-delete)' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- RECURRENCIAS ---

app.get('/api/admin/finance/recurrences', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const query = req.query.includeInactive === 'true' ? {} : { isActive: { $ne: false } };
        const rules = await FinanceRecurringRule.find(query).populate('accountId').sort({ dayOfMonth: 1 }).lean();
        res.json(rules);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/recurrences', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { name, type, category, amount, currency, dayOfMonth, accountId } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        if (!name || !type || !category || !accountId) return res.status(400).json({ message: 'Faltan campos requeridos' });

        const parsedAmount = Number(amount);
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return res.status(400).json({ message: 'Monto debe ser mayor a 0' });

        if (currency !== 'ARS' && currency !== 'USD') return res.status(400).json({ message: 'Moneda inválida' });

        const parsedDay = Number(dayOfMonth);
        if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31) return res.status(400).json({ message: 'Día del mes inválido (1-31)' });

        if (type !== 'Ingreso' && type !== 'Egreso') return res.status(400).json({ message: 'Tipo debe ser Ingreso o Egreso' });

        const account = await Account.findById(accountId);
        if (!account || account.isActive === false) return res.status(404).json({ message: 'Cuenta no encontrada o inactiva' });
        if (account.currency !== currency) return res.status(400).json({ message: 'La moneda de la cuenta no coincide' });
        if (type === 'Egreso' && !isExpenseAccount(account, currency)) return res.status(400).json({ message: 'Los gastos solo pueden salir de Autosport o Efectivo.' });

        const rule = new FinanceRecurringRule({
            name, type, category, amount: parsedAmount, currency, dayOfMonth: parsedDay, accountId, createdBy: user
        });
        await rule.save();
        res.status(201).json(rule);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/finance/recurrences/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        const existing = await FinanceRecurringRule.findById(req.params.id);
        if (!existing) return res.status(404).json({ message: 'Regla no encontrada' });

        const updates = {};
        if (req.body.name !== undefined) updates.name = req.body.name;
        if (req.body.category !== undefined) updates.category = req.body.category;
        if (req.body.isActive !== undefined) updates.isActive = req.body.isActive;

        if (req.body.type !== undefined) {
            if (req.body.type !== 'Ingreso' && req.body.type !== 'Egreso') return res.status(400).json({ message: 'Tipo debe ser Ingreso o Egreso' });
            updates.type = req.body.type;
        }

        if (req.body.amount !== undefined) {
            const parsedAmount = Number(req.body.amount);
            if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return res.status(400).json({ message: 'Monto debe ser mayor a 0' });
            updates.amount = parsedAmount;
        }

        if (req.body.dayOfMonth !== undefined) {
            const parsedDay = Number(req.body.dayOfMonth);
            if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31) return res.status(400).json({ message: 'Día del mes inválido (1-31)' });
            updates.dayOfMonth = parsedDay;
        }

        const finalCurrency = req.body.currency ?? existing.currency;
        const finalAccountId = req.body.accountId ?? existing.accountId;

        if (req.body.currency !== undefined) updates.currency = finalCurrency;
        if (req.body.accountId !== undefined) updates.accountId = finalAccountId;

        if (req.body.accountId !== undefined || req.body.currency !== undefined || (updates.type ?? existing.type) === 'Egreso') {
            if (req.body.accountId !== undefined && !req.body.accountId) return res.status(400).json({ message: 'Cuenta inválida' });
            if (req.body.currency !== undefined && req.body.currency !== 'ARS' && req.body.currency !== 'USD') return res.status(400).json({ message: 'Moneda inválida' });

            const account = await Account.findById(finalAccountId);
            if (!account || account.isActive === false) return res.status(400).json({ message: 'Cuenta no encontrada o inactiva' });
            if (account.currency !== finalCurrency) return res.status(400).json({ message: 'La moneda de la cuenta no coincide' });
            if ((updates.type ?? existing.type) === 'Egreso' && !isExpenseAccount(account, finalCurrency)) return res.status(400).json({ message: 'Los gastos solo pueden salir de Autosport o Efectivo.' });
        }

        updates.updatedBy = user;
        const rule = await FinanceRecurringRule.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
        res.json(rule);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.delete('/api/admin/finance/recurrences/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';
        const rule = await FinanceRecurringRule.findByIdAndUpdate(req.params.id, { isActive: false, updatedBy: user }, { new: true });
        if (!rule) return res.status(404).json({ message: 'Regla no encontrada' });
        res.json({ message: 'Regla desactivada (eliminación lógica)' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/recurrences/generate-month', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { period } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        if (!period || !/^\d{4}-\d{2}$/.test(period)) {
            return res.status(400).json({ message: 'Período inválido. Formato esperado YYYY-MM' });
        }

        const [yearStr, monthStr] = period.split('-');
        const year = parseInt(yearStr);
        const month = parseInt(monthStr);

        const rules = await FinanceRecurringRule.find({ isActive: true });
        let created = 0;
        let skipped = 0;
        let errors = 0;
        const transactions = [];

        for (const rule of rules) {
            const signature = `[RECURRING:${rule._id}:${period}]`;
            const escapedSignature = signature.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

            const existing = await Transaction.findOne({
                status: 'activo',
                notes: { $regex: escapedSignature }
            });

            if (existing) {
                skipped++;
                continue;
            }

            try {
                const account = await Account.findById(rule.accountId);
                if (!account || account.isActive === false) throw new Error('Cuenta inactiva o no existe');
                if (account.currency !== rule.currency) throw new Error('Moneda mismatch');
                if (rule.type === 'Egreso' && !isExpenseAccount(account, rule.currency)) throw new Error('Los gastos solo pueden salir de Autosport o Efectivo.');

                // clamp date to max days of the month
                const maxDays = new Date(year, month, 0).getDate();
                const actualDay = Math.min(rule.dayOfMonth, maxDays);
                const txDate = normalizeFinanceDate(`${year}-${String(month).padStart(2, '0')}-${String(actualDay).padStart(2, '0')}`);

                const newTx = new Transaction({
                    type: rule.type,
                    category: rule.category,
                    concept: rule.name,
                    amount: rule.amount,
                    currency: rule.currency,
                    date: txDate,
                    accountId: account._id,
                    module: 'crm_v2',
                    source: 'otro',
                    status: 'activo',
                    notes: `${signature} Generado por recurrencia ${rule.name}`,
                    createdBy: user
                });
                await newTx.save();

                try {
                    if (rule.type === 'Ingreso') account.balance += rule.amount;
                    else account.balance -= rule.amount;
                    await account.save();
                } catch (err) {
                    await Transaction.findByIdAndDelete(newTx._id);
                    throw err;
                }

                try {
                    if (rule.type === 'Egreso') {
                        await treasuryStrategicService.syncExpenseWithTreasury(newTx, { isNew: true, user });
                    } else if (rule.type === 'Ingreso') {
                        await treasuryStrategicService.registerCollectionForTreasury(newTx, { user: req.user });
                    }
                } catch (trErr) {
                    console.error('Error sincronizando recurrencia en tesorería:', trErr);
                }

                transactions.push(newTx);
                created++;
            } catch (err) {
                console.error(`Error generando regla ${rule._id}:`, err);
                errors++;
            }
        }

        res.json({ created, skipped, errors, transactions });
    } catch (error) {
        console.error('POST /api/admin/finance/recurrences/generate-month error:', error);
        res.status(500).json({ message: error.message });
    }
});


// --- GASTOS FIJOS MENSUALES ---

app.get('/api/admin/finance/fixed-expenses', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const readOnly = req.query.view === 'summary';
        const data = await getFixedExpensesForPeriod(req.query.period, { readOnly });
        res.set('Cache-Control', 'no-store').json({ ok: true, ...(readOnly ? { period: data.period, summary: data.summary } : data) });
    } catch (error) {
        console.error('GET /api/admin/finance/fixed-expenses error:', error);
        res.status(error.status || 500).json({ ok: false, message: error.message });
    }
});

app.post('/api/admin/finance/fixed-expenses', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const user = req.user?.username || req.user?.email || 'User';
        const expense = await createFixedExpense(req.body, user);
        res.status(201).json({ ok: true, expense });
    } catch (error) {
        console.error('POST /api/admin/finance/fixed-expenses error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

app.get('/api/admin/finance/fixed-expenses/:id/matches', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const items = await listFixedExpenseMatches(req.params.id, req.query.period);
        res.set('Cache-Control', 'no-store').json({ ok: true, items });
    } catch (error) {
        res.status(400).json({ ok: false, message: error.message });
    }
});

app.patch('/api/admin/finance/fixed-expenses/:id/month', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const user = req.user?.username || req.user?.email || 'User';
        const period = req.body.period;
        const result = await updateFixedExpenseMonthlyInstance(req.params.id, period, req.body, user);
        res.json({ ok: true, ...result });
    } catch (error) {
        console.error('PATCH /api/admin/finance/fixed-expenses/:id/month error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

app.put('/api/admin/finance/fixed-expenses/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const user = req.user?.username || req.user?.email || 'User';
        const rule = await updateMasterFixedExpense(req.params.id, req.body, user);
        res.json({ ok: true, rule });
    } catch (error) {
        console.error('PUT /api/admin/finance/fixed-expenses/:id error:', error);
        res.status(400).json({ ok: false, message: error.message });
    }
});

app.delete('/api/admin/finance/fixed-expenses/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const user = req.user?.username || req.user?.email || 'User';
        const result = await deleteFixedExpense(req.params.id, user);
        res.json(result);
    } catch (error) {
        console.error('DELETE /api/admin/finance/fixed-expenses/:id error:', error);
        res.status(500).json({ ok: false, message: error.message });
    }
});

// --- ARQUEOS Y CIERRE DE CAJA ---

app.use('/api/admin/dashboard/physical-cash-estimates', createPhysicalCashEstimateRouter(authenticateToken));

app.get('/api/admin/finance/cash-counts', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const query = {};
        if (req.query.accountId) query.accountId = req.query.accountId;
        if (req.query.currency) query.currency = req.query.currency;

        const counts = await CashCount.find(query).populate('accountId').sort({ countedAt: -1 }).lean();
        res.json(counts);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/cash-counts', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { accountId, declaredBalance, notes } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        if (!accountId) return res.status(400).json({ message: 'Cuenta requerida' });
        const parsedDeclared = Number(declaredBalance);
        if (!Number.isFinite(parsedDeclared)) return res.status(400).json({ message: 'Saldo declarado inválido' });

        const account = await Account.findById(accountId);
        if (!account || account.isActive === false) return res.status(404).json({ message: 'Cuenta no encontrada o inactiva' });

        const systemBalance = account.balance;
        const difference = parsedDeclared - systemBalance;

        const cashCount = new CashCount({
            accountId,
            accountName: account.name,
            currency: account.currency,
            systemBalance,
            declaredBalance: parsedDeclared,
            difference,
            notes,
            createdBy: user
        });

        await cashCount.save();
        res.status(201).json(cashCount);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/finance/daily-closes', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const closes = await DailyCashClose.find().sort({ date: -1, sequence: -1 }).lean();
        res.json(closes);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/daily-closes', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        const { notes, force } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        function getArgentinaDateString(date = new Date()) {
            const parts = new Intl.DateTimeFormat('en-US', {
                timeZone: 'America/Argentina/Buenos_Aires',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).formatToParts(date);

            const map = Object.fromEntries(parts.map(part => [part.type, part.value]));
            return `${map.year}-${map.month}-${map.day}`;
        }

        const dateStr = getArgentinaDateString();

        const existingCloses = await DailyCashClose.find({ date: dateStr }).sort({ sequence: -1 });

        let sequence = 1;
        if (existingCloses.length > 0) {
            if (force !== true) {
                return res.status(409).json({
                    message: 'Ya existe un cierre para el día de hoy',
                    latestClose: existingCloses[0]
                });
            }
            sequence = existingCloses[0].sequence + 1;
        }

        const accounts = await Account.find({ isActive: { $ne: false } }).lean();
        let totalsARS = 0;
        let totalsUSD = 0;
        const accountSnapshots = [];

        for (const acc of accounts) {
            accountSnapshots.push({
                accountId: acc._id,
                name: acc.name,
                currency: acc.currency,
                balance: acc.balance,
                type: acc.type
            });

            if (acc.currency === 'ARS') totalsARS += acc.balance;
            if (acc.currency === 'USD') totalsUSD += acc.balance;
        }

        const close = new DailyCashClose({
            date: dateStr,
            sequence,
            accountSnapshots,
            totalsARS,
            totalsUSD,
            notes,
            createdBy: user
        });

        await close.save();
        res.status(201).json(close);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/finance/daily-closes/export', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        const closes = await DailyCashClose.find().sort({ date: -1, sequence: -1 }).lean();

        let csv = '\uFEFF'; // BOM for UTF-8
        csv += 'Fecha,Secuencia,CerradoEn,Cuenta,Tipo,Moneda,Saldo,TotalARS,TotalUSD,Usuario,Notas\n';

        const csvSafe = (value) => `"${String(value ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;

        for (const close of closes) {
            const closedAtStr = new Date(close.closedAt).toLocaleString('es-AR').replace(/,/g, '');

            for (const snap of close.accountSnapshots) {
                const row = [
                    csvSafe(close.date),
                    close.sequence,
                    csvSafe(closedAtStr),
                    csvSafe(snap.name),
                    csvSafe(snap.type),
                    csvSafe(snap.currency),
                    snap.balance,
                    close.totalsARS,
                    close.totalsUSD,
                    csvSafe(close.createdBy),
                    csvSafe(close.notes)
                ];
                csv += row.join(',') + '\n';
            }
        }

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="cierres-caja.csv"');
        res.send(csv);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- CONCILIACIÓN BANCARIA ---

function parseCSVLine(line, delimiter = ',') {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (inQuotes) {
            if (char === '"') {
                if (i + 1 < line.length && line[i + 1] === '"') {
                    current += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                current += char;
            }
        } else {
            if (char === '"') {
                inQuotes = true;
            } else if (char === delimiter) {
                result.push(current);
                current = '';
            } else {
                current += char;
            }
        }
    }
    result.push(current);
    return result;
}

function parseAmountAny(str) {
    let clean = (str || '').toString().trim().replace(/[^0-9.,-]/g, '');
    const commas = (clean.match(/,/g) || []).length;
    const dots = (clean.match(/\./g) || []).length;

    if (commas > 0 && dots > 0) {
        if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
            // e.g. 1.500.000,00 -> 1500000.00
            clean = clean.replace(/\./g, '').replace(',', '.');
        } else {
            // e.g. 1,500,000.00 -> 1500000.00
            clean = clean.replace(/,/g, '');
        }
    } else if (commas === 1 && dots === 0) {
        const parts = clean.split(',');
        if (parts[1].length === 1 || parts[1].length === 2) {
            // e.g. 1500,00 -> 1500.00
            clean = clean.replace(',', '.');
        } else if (parts[1].length === 3) {
            // e.g. 1500,000 -> 1500000
            clean = clean.replace(',', '');
        } else {
            // generic fallback
            clean = clean.replace(',', '.');
        }
    } else if (dots === 1 && commas === 0) {
        const parts = clean.split('.');
        if (parts[1].length === 3) {
            // e.g. 1.500 -> 1500
            clean = clean.replace('.', '');
        }
        // else keep dot as decimal
    } else if (dots > 1) {
        clean = clean.replace(/\./g, '');
    } else if (commas > 1) {
        clean = clean.replace(/,/g, '');
    }

    const parsed = Number(clean);
    return Number.isFinite(parsed) ? parsed : null;
}

function parseDateAny(str) {
    const clean = (str || '').toString().trim().split(' ')[0];

    // Explicit matches first
    const matchDMY = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (matchDMY) {
        const d = parseInt(matchDMY[1], 10);
        const m = parseInt(matchDMY[2], 10) - 1;
        const y = parseInt(matchDMY[3], 10);
        const date = new Date(Date.UTC(y, m, d, 12, 0, 0));
        if (date.getUTCFullYear() === y && date.getUTCMonth() === m && date.getUTCDate() === d) return date;
        return null;
    }

    const matchYMD = clean.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (matchYMD) {
        const y = parseInt(matchYMD[1], 10);
        const m = parseInt(matchYMD[2], 10) - 1;
        const d = parseInt(matchYMD[3], 10);
        const date = new Date(Date.UTC(y, m, d, 12, 0, 0));
        if (date.getUTCFullYear() === y && date.getUTCMonth() === m && date.getUTCDate() === d) return date;
        return null;
    }

    // Fallback exactly to clean
    const dIso = new Date(clean);
    if (!isNaN(dIso)) return dIso;

    return null;
}

app.post('/api/admin/finance/reconciliation/upload-screenshots', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { accountId, reconciliationId, images } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';
        const { reconciliation, appended } = await uploadScreenshotReconciliation({
            accountId,
            reconciliationId,
            images,
            user
        });
        res.status(appended ? 200 : 201).json(reconciliation);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/reconciliation/upload', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { accountId, base64Csv, fileName } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';

        if (!accountId || !base64Csv) return res.status(400).json({ message: 'Cuenta y archivo son requeridos' });

        const account = await Account.findById(accountId);
        if (!account || account.isActive === false) return res.status(404).json({ message: 'Cuenta no encontrada o inactiva' });

        const buffer = Buffer.from(base64Csv, 'base64');
        if (buffer.length > 1024 * 1024) return res.status(400).json({ message: 'El archivo excede el límite de 1MB' });

        const csvText = buffer.toString('utf-8');
        const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
        if (lines.length > 1000) return res.status(400).json({ message: 'El archivo excede el límite de 1000 líneas útiles' });

        const firstLine = lines[0] || '';
        const delimiter = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';

        const recentTransactions = await loadCandidateTransactions([account._id]);
        const usedMatchIds = new Set();
        const reconciliationLines = [];

        for (let i = 0; i < lines.length; i++) {
            const rawLine = lines[i];
            const cols = parseCSVLine(rawLine, delimiter);
            if (cols.length < 3) continue;

            const csvDate = parseDateAny(cols[0]);
            const csvDescription = cols[1]?.trim();
            const csvAmount = parseAmountAny(cols[2]);

            if (!csvDate || !csvDescription || csvAmount === null) continue;

            const bestMatch = findBestMatchingTransaction(
                { csvDate, csvAmount, currency: account.currency, targetAccountId: account._id, csvDescription },
                recentTransactions,
                usedMatchIds,
                3
            );
            if (bestMatch) usedMatchIds.add(String(bestMatch._id));

            reconciliationLines.push({
                rowIndex: i,
                rawLine: rawLine.substring(0, 200),
                csvDate,
                csvDescription: csvDescription.substring(0, 300),
                counterparty: '',
                currency: account.currency,
                csvAmount,
                userDetail: '',
                targetAccountId: account._id,
                matchStatus: bestMatch ? 'matched' : 'unmatched',
                matchedTransactionId: bestMatch ? bestMatch._id : null
            });
        }

        if (reconciliationLines.length === 0) {
            return res.status(400).json({ message: 'No se encontraron líneas válidas en el CSV' });
        }

        const reconciliation = new BankReconciliation({
            accountId,
            accountName: account.name,
            currency: account.currency,
            sourceType: 'csv',
            status: 'pendiente',
            sourceFileName: fileName || 'upload.csv',
            sourceFiles: [fileName || 'upload.csv'],
            createdBy: user,
            lines: reconciliationLines
        });

        await reconciliation.save();
        const populated = await getPopulatedReconciliation(reconciliation._id);
        const payload = populated.toObject();
        payload.candidateTransactions = recentTransactions;
        res.status(201).json(payload);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message });
    }
});

app.get('/api/admin/finance/reconciliation/:id', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const reconciliation = await getPopulatedReconciliation(req.params.id);
        if (!reconciliation) return res.status(404).json({ message: 'Conciliación no encontrada' });
        const activeAccounts = await Account.find({ isActive: { $ne: false } }).select('_id').lean();
        const payload = reconciliation.toObject();
        payload.candidateTransactions = await loadCandidateTransactions(activeAccounts.map(a => a._id));
        res.json(payload);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message });
    }
});

app.post('/api/admin/finance/reconciliation/:id/confirm', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { decisions } = req.body;
        const user = req.user ? (req.user.username || req.user.email || req.user.role) : 'System';
        const updatedReconciliation = await confirmReconciliationDecisions({
            reconciliationId: req.params.id,
            decisions,
            user
        });
        res.json(updatedReconciliation);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message });
    }
});

// --- AFIP / IMPUESTOS ---

app.get('/api/admin/finance/tax-summary', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const { period, currency = 'ARS' } = req.query; // YYYY-MM
        if (!period || !/^\d{4}-\d{2}$/.test(period)) {
            return res.status(400).json({ message: 'Periodo inválido (YYYY-MM esperado)' });
        }
        if (currency !== 'ARS' && currency !== 'USD') {
            return res.status(400).json({ message: 'Moneda inválida. Debe ser ARS o USD' });
        }

        const [year, month] = period.split('-');
        const startDate = new Date(year, month - 1, 1);
        const endDate = new Date(year, month, 0, 23, 59, 59, 999);

        const txs = await Transaction.find({
            date: { $gte: startDate, $lte: endDate },
            status: 'activo',
            module: 'crm_v2',
            currency
        }).lean();

        const summary = {
            A: { movs: 0, ingresos: 0, egresos: 0, ivaCobrado: 0, ivaPagado: 0 },
            B: { movs: 0, ingresos: 0, egresos: 0, ivaCobrado: 0, ivaPagado: 0 },
            C: { movs: 0, ingresos: 0, egresos: 0, ivaCobrado: 0, ivaPagado: 0 },
            Exenta: { movs: 0, ingresos: 0, egresos: 0, ivaCobrado: 0, ivaPagado: 0 },
            'Sin clasificar': { movs: 0, ingresos: 0, egresos: 0, ivaCobrado: 0, ivaPagado: 0 }
        };

        for (const tx of txs) {
            const cat = tx.fiscalCategory || 'Sin clasificar';
            if (!summary[cat]) summary[cat] = { movs: 0, ingresos: 0, egresos: 0, ivaCobrado: 0, ivaPagado: 0 };

            summary[cat].movs++;
            if (tx.type === 'Ingreso') {
                summary[cat].ingresos += tx.amount;
                if (tx.ivaRate) summary[cat].ivaCobrado += (tx.amount * tx.ivaRate) / 100;
            } else {
                summary[cat].egresos += tx.amount;
                if (tx.ivaRate) summary[cat].ivaPagado += (tx.amount * tx.ivaRate) / 100;
            }
        }

        res.json(summary);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/api/admin/finance/tax-movements', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const { period, currency = 'ARS' } = req.query; // YYYY-MM
        if (!period || !/^\d{4}-\d{2}$/.test(period)) {
            return res.status(400).json({ message: 'Periodo inválido (YYYY-MM esperado)' });
        }
        if (currency !== 'ARS' && currency !== 'USD') {
            return res.status(400).json({ message: 'Moneda inválida. Debe ser ARS o USD' });
        }

        const [year, month] = period.split('-');
        const startDate = new Date(year, month - 1, 1);
        const endDate = new Date(year, month, 0, 23, 59, 59, 999);

        const txs = await Transaction.find({
            date: { $gte: startDate, $lte: endDate },
            status: 'activo',
            module: 'crm_v2',
            currency
        }).populate('accountId', 'name currency').sort({ date: -1 }).lean();

        res.json(txs);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.patch('/api/admin/transactions/:id/fiscal', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { fiscalCategory, ivaRate, invoiceNumber, taxNotes } = req.body;

        const tx = await Transaction.findOne({ _id: req.params.id, module: 'crm_v2' });
        if (!tx) return res.status(404).json({ message: 'Transacción no encontrada o módulo inválido' });

        if (fiscalCategory !== undefined) {
            if (!['A', 'B', 'C', 'Exenta', 'Sin clasificar'].includes(fiscalCategory)) {
                return res.status(400).json({ message: 'Categoría fiscal inválida' });
            }
            tx.fiscalCategory = fiscalCategory;
        }

        if (ivaRate !== undefined) {
            const parsedRate = Number(ivaRate);
            if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100) {
                return res.status(400).json({ message: 'Tasa de IVA inválida. Debe ser numérico entre 0 y 100.' });
            }
            tx.ivaRate = parsedRate;
        }

        if (invoiceNumber !== undefined) {
            const cleanInv = invoiceNumber.toString().trim();
            if (cleanInv.length > 80) return res.status(400).json({ message: 'Número de factura muy largo (max 80 chars)' });
            tx.invoiceNumber = cleanInv;
        }

        if (taxNotes !== undefined) {
            const cleanNotes = taxNotes.toString().trim();
            if (cleanNotes.length > 500) return res.status(400).json({ message: 'Notas muy largas (max 500 chars)' });
            tx.taxNotes = cleanNotes;
        }

        await tx.save();
        res.json(tx);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// --- LIQUIDACIONES Y COMISIONES ---

app.get('/api/admin/finance/profitability', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const { period } = req.query; // YYYY-MM
        if (!period || !/^\d{4}-\d{2}$/.test(period)) {
            return res.status(400).json({ message: 'Periodo inválido' });
        }

        const [yearStr, monthStr] = period.split('-');
        const y = parseInt(yearStr, 10);
        const m = parseInt(monthStr, 10);
        // Rango mensual en zona horaria Argentina (UTC-3)
        const startDate = new Date(Date.UTC(y, m - 1, 1, 3, 0, 0, 0));
        const endDate = new Date(Date.UTC(y, m, 1, 2, 59, 59, 999));

        // 1. Transacciones (ingresos/egresos operativos activos del periodo)
        const txs = await Transaction.find({
            date: { $gte: startDate, $lte: endDate },
            status: 'activo',
            module: 'crm_v2'
        }).lean();

        const categories = { ARS: {}, USD: {} };
        const neto = { ARS: 0, USD: 0 };
        const totalsARS = { ingresos: 0, egresos: 0 };
        const totalsUSD = { ingresos: 0, egresos: 0 };

        for (const tx of txs) {
            const cur = String(tx.currency || 'ARS').toUpperCase() === 'USD' ? 'USD' : 'ARS';
            const cat = String(tx.category || 'Sin categoría').trim() || 'Sin categoría';
            const amount = Number(tx.amount || 0);
            if (!Number.isFinite(amount)) continue;

            if (!categories[cur][cat]) {
                categories[cur][cat] = { ingresos: 0, egresos: 0 };
            }
            if (String(tx.type || '').toLowerCase() === 'ingreso') {
                categories[cur][cat].ingresos = roundMoney(categories[cur][cat].ingresos + amount);
                neto[cur] = roundMoney(neto[cur] + amount);
                if (cur === 'ARS') totalsARS.ingresos = roundMoney(totalsARS.ingresos + amount);
                else totalsUSD.ingresos = roundMoney(totalsUSD.ingresos + amount);
            } else {
                categories[cur][cat].egresos = roundMoney(categories[cur][cat].egresos + amount);
                neto[cur] = roundMoney(neto[cur] - amount);
                if (cur === 'ARS') totalsARS.egresos = roundMoney(totalsARS.egresos + amount);
                else totalsUSD.egresos = roundMoney(totalsUSD.egresos + amount);
            }
        }

        // 2. Señas activas vigentes (Reservation usa status: 'activa', depositAmount, depositCurrency)
        const reservations = await Reservation.find({ status: 'activa' }).lean();
        const resArs = reservations.filter(r => String(r.depositCurrency || r.agreedCurrency || 'ARS').toUpperCase() !== 'USD');
        const resUsd = reservations.filter(r => String(r.depositCurrency || r.agreedCurrency || 'ARS').toUpperCase() === 'USD');

        const activeReservations = {
            count: reservations.length,
            countARS: resArs.length,
            countUSD: resUsd.length,
            totalARS: roundMoney(resArs.reduce((acc, r) => acc + Number(r.depositAmount || 0), 0)),
            totalUSD: roundMoney(resUsd.reduce((acc, r) => acc + Number(r.depositAmount || 0), 0)),
        };

        // 3. Cuotas Pendientes del período (pendientes, parciales, vencidas o reprogramadas con saldo > 0)
        const rawInstallments = await Installment.find({
            status: { $in: ['pendiente', 'parcial', 'vencida', 'reprogramada'] }
        }).lean();

        const periodPendingInstallments = rawInstallments.filter(inst => {
            const pending = Math.max(0, Number(inst.amount || 0) - Number(inst.paidAmount || 0));
            if (pending <= 0) return false;
            const effDue = inst.isRescheduled && inst.rescheduledDate
                ? new Date(inst.rescheduledDate)
                : new Date(inst.originalDueDate || inst.dueDate);
            return effDue >= startDate && effDue <= endDate;
        });

        const instArs = periodPendingInstallments.filter(i => String(i.currency || 'ARS').toUpperCase() !== 'USD');
        const instUsd = periodPendingInstallments.filter(i => String(i.currency || 'ARS').toUpperCase() === 'USD');

        const pendingInstallments = {
            count: periodPendingInstallments.length,
            countARS: instArs.length,
            countUSD: instUsd.length,
            totalARS: roundMoney(instArs.reduce((acc, i) => acc + Math.max(0, Number(i.amount || 0) - Number(i.paidAmount || 0)), 0)),
            totalUSD: roundMoney(instUsd.reduce((acc, i) => acc + Math.max(0, Number(i.amount || 0) - Number(i.paidAmount || 0)), 0)),
        };

        res.json({
            period,
            neto,
            categories,
            totalsARS,
            totalsUSD,
            activeReservations,
            pendingInstallments
        });

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/api/admin/finance/seller-commissions', authenticateToken, requirePermission(PERMISSIONS.FINANZAS_READ), async (req, res) => {
    try {
        await connectDB();
        const { period, status } = req.query;

        const query = {};
        if (period) query.period = period;
        if (status) query.status = status; // pendiente, pagada, anulada

        const settlements = await Settlement.find(query).sort({ createdAt: -1 }).lean();
        res.json(settlements);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/api/admin/finance/seller-commissions/manual', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'owner' && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Sin permisos para cargar liquidaciones manuales' });
        }
        await connectDB();
        const { username, date, amount, currency, notes, saleId } = req.body;

        if (!username || typeof username !== 'string' || username.trim() === '') {
            return res.status(400).json({ message: 'El usuario/vendedor es requerido' });
        }
        if (!date) {
            return res.status(400).json({ message: 'La fecha es requerida' });
        }
        const parsedDate = new Date(date);
        if (isNaN(parsedDate.getTime())) {
            return res.status(400).json({ message: 'Fecha inválida' });
        }
        const period = date.slice(0, 7); // YYYY-MM

        if (!notes || typeof notes !== 'string' || notes.trim() === '') {
            return res.status(400).json({ message: 'El motivo es obligatorio' });
        }
        if (!['ARS', 'USD'].includes(currency)) {
            return res.status(400).json({ message: 'La moneda debe ser ARS o USD' });
        }
        if (amount === undefined || amount === null || typeof amount !== 'number' || !Number.isFinite(amount) || amount === 0) {
            return res.status(400).json({ message: 'El monto es requerido y no puede ser 0' });
        }

        const adjustmentType = amount > 0 ? 'bono' : 'descuento';
        const actionUser = req.user.username || req.user.name || req.user.email || req.user.userId || 'Sistema';

        const includedSales = [];
        if (saleId) {
            includedSales.push({
                saleId,
                amount,
                notes
            });
        }

        const settlement = new Settlement({
            username: username.trim(),
            period,
            includedSales,
            totalAmount: amount,
            status: 'borrador',
            adjustments: [{
                description: notes.trim(),
                amount: amount,
                type: adjustmentType
            }],
            notes: notes.trim(),
            currency,
            history: [{ action: 'CREACION_MANUAL', user: actionUser, notes: notes.trim() }],
            createdBy: req.user.userId || req.user.id
        });

        await settlement.save();

        await logAudit({
            req,
            action: 'CREACION_MANUAL_COMISION',
            module: 'finanzas',
            entityId: settlement._id,
            entityType: 'Settlement',
            description: `Comisión manual cargada para ${username} por ${currency} ${amount}. Motivo: ${notes}${saleId ? ` (Venta vinculada: ${saleId})` : ''}`
        });

        res.status(201).json(settlement);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.get('/api/admin/settlements', authenticateToken, requirePermission(PERMISSIONS.LIQUIDACIONES_READ), async (req, res) => {
    try {
        const query = {};
        if (req.query.status) query.status = req.query.status;
        if (req.query.period) query.period = req.query.period;
        if (req.query.username) query.username = req.query.username;

        const settlements = await Settlement.find(query)
            .sort({ createdAt: -1 })
            .lean();
        res.json(settlements);
    } catch (error) {
        console.error('GET /api/admin/settlements error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/settlements/pending-sales/:username', authenticateToken, requirePermission(PERMISSIONS.LIQUIDACIONES_READ), async (req, res) => {
    try {
        const { username } = req.params;

        // Find user by username
        const user = await AdminUser.findOne({ username });
        if (!user) return res.status(404).json({ message: 'Usuario no encontrado' });

        // Buscamos liquidaciones activas (no anuladas) de este usuario
        const activeSettlements = await Settlement.find({
            username,
            status: { $ne: 'anulada' }
        }).select('includedSales.saleId').lean();

        const alreadyIncludedSaleIds = activeSettlements.flatMap(s => s.includedSales.map(is => is.saleId.toString()));

        // Buscamos ventas confirmadas o entregadas asignadas al vendedor que no estén ya liquidadas
        const sales = await Sale.find({
            $or: [{ salesperson: username }, { assignedTo: user._id }],
            status: { $in: ['confirmada', 'entregada'] },
            _id: { $nin: alreadyIncludedSaleIds }
        }).populate('vehicleId', 'brand model year').lean();

        res.json(sales);
    } catch (error) {
        console.error('GET /api/admin/settlements/pending-sales error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/settlements', authenticateToken, requirePermission(PERMISSIONS.LIQUIDACIONES_WRITE), async (req, res) => {
    try {
        const { period, username, includedSales, adjustments, totalAmount, currency, notes } = req.body;

        // Double check no sale is already in an active settlement
        const saleIds = includedSales.map(s => s.saleId);
        const existingSettlement = await Settlement.findOne({
            status: { $ne: 'anulada' },
            'includedSales.saleId': { $in: saleIds }
        });

        if (existingSettlement) {
            return res.status(400).json({ message: 'Una o más ventas ya están incluidas en otra liquidación activa' });
        }

        const newSettlement = new Settlement({
            period,
            username,
            includedSales,
            adjustments,
            totalAmount,
            currency,
            status: 'borrador',
            createdBy: req.user.username,
            history: [{
                action: 'CREADA',
                user: req.user.username,
                notes: notes || 'Borrador inicial creado'
            }]
        });

        const saved = await newSettlement.save();

        await logAudit({
            req, action: 'CREACION', module: 'finanzas', entityId: saved._id, entityType: 'Settlement',
            description: `Liquidación ${period} para ${username} creada (${currency} ${totalAmount})`
        });

        res.status(201).json(saved);
    } catch (error) {
        console.error('POST /api/admin/settlements error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/settlements/:id', authenticateToken, requirePermission(PERMISSIONS.LIQUIDACIONES_WRITE), async (req, res) => {
    try {
        const { status, notes, accountId, adjustments, totalAmount } = req.body;
        const settlement = await Settlement.findById(req.params.id);

        if (!settlement) return res.status(404).json({ message: 'Liquidación no encontrada' });

        const allowedStatuses = ['borrador', 'revisada', 'aprobada', 'pagada', 'anulada'];
        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({ message: 'Estado inválido' });
        }

        if (settlement.status === 'pagada') {
            if (status !== 'anulada') {
                return res.status(400).json({ message: 'Una liquidación pagada no puede editarse salvo para ser anulada' });
            }
        }

        // Si se actualizan montos o ajustes (sólo en borrador/revisada)
        if (['borrador', 'revisada'].includes(settlement.status)) {
            if (adjustments) settlement.adjustments = adjustments;
            if (totalAmount) settlement.totalAmount = totalAmount;
        }

        const oldStatus = settlement.status;
        settlement.status = status;
        settlement.updatedBy = req.user.username;

        if (status === 'pagada' && oldStatus !== 'pagada') {
            const parsedTotal = Number(settlement.totalAmount);
            if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
                return res.status(400).json({ message: 'Monto total inválido o negativo' });
            }
            if (settlement.currency !== 'ARS' && settlement.currency !== 'USD') {
                return res.status(400).json({ message: 'Moneda de liquidación inválida' });
            }
            if (!accountId) return res.status(400).json({ message: 'Se requiere una cuenta de origen para pagar' });

            const account = await Account.findById(accountId);
            if (!account) return res.status(404).json({ message: 'Cuenta origen no encontrada' });
            if (account.isActive === false) return res.status(400).json({ message: 'La cuenta origen está inactiva' });
            if (account.currency !== settlement.currency) return res.status(400).json({ message: 'La moneda de la cuenta no coincide con la liquidación' });
            if (!isExpenseAccount(account, settlement.currency)) return res.status(400).json({ message: 'Los gastos solo pueden salir de Autosport o Efectivo.' });

            const signature = `[SETTLEMENT_PAYMENT:${settlement._id}]`;
            let savedTx = await Transaction.findOne({
                accountId: account._id,
                module: 'crm_v2',
                status: 'activo',
                notes: signature
            });

            if (!savedTx) {
                const prevBalance = account.balance;
                let txIdCreated = null;
                try {
                    const tx = new Transaction({
                        type: 'Egreso',
                        amount: parsedTotal,
                        currency: settlement.currency,
                        description: `Pago liquidación comisiones ${settlement.period} a ${settlement.username}`,
                        category: 'Comisiones',
                        accountId: account._id,
                        concept: 'Honorarios y Comisiones',
                        module: 'crm_v2',
                        source: 'manual',
                        status: 'activo',
                        notes: signature,
                        paymentMethod: 'transferencia',
                        date: new Date(),
                        createdBy: req.user.username,
                        transactionAuditLog: [{ action: 'CREACION', details: 'Pago generado por liquidación', user: req.user.username }]
                    });

                    savedTx = await tx.save();
                    txIdCreated = savedTx._id;

                    account.balance -= parsedTotal;
                    await account.save();

                    settlement.paymentInfo = {
                        paymentDate: new Date(),
                        transactionId: savedTx._id,
                        accountId: account._id
                    };

                    settlement.history.push({
                        action: status.toUpperCase(),
                        user: req.user.username,
                        notes: notes || `Estado cambiado a ${status}`
                    });

                    await settlement.save();

                    try {
                        await treasuryStrategicService.syncExpenseWithTreasury(savedTx, { isNew: true, user: req.user.username });
                    } catch (trErr) {
                        console.error('Error sincronizando liquidación de comisión en tesorería:', trErr);
                    }

                } catch (err) {
                    if (txIdCreated) await Transaction.deleteOne({ _id: txIdCreated });
                    await Account.updateOne({ _id: account._id }, { $set: { balance: prevBalance } });
                    return res.status(500).json({ message: 'Error procesando el pago (rollback ejecutado).', error: err.message });
                }
            } else {
                // Si la transacción ya existía (idempotencia)
                settlement.paymentInfo = {
                    paymentDate: new Date(),
                    transactionId: savedTx._id,
                    accountId: account._id
                };
                settlement.history.push({
                    action: status.toUpperCase(),
                    user: req.user.username,
                    notes: notes || `Estado cambiado a ${status} (Idempotencia recuperada)`
                });
                await settlement.save();
            }
        } else {
            // Si no es un pago, guardar normalmente
            settlement.history.push({
                action: status.toUpperCase(),
                user: req.user.username,
                notes: notes || `Estado cambiado a ${status}`
            });
            await settlement.save();
        }

        const updated = settlement;

        try {
            await logAudit({
                req, action: 'MODIFICACION', module: 'finanzas', entityId: updated._id, entityType: 'Settlement',
                description: `Liquidación ${updated.period} de ${updated.username} pasó a ${status}`
            });
        } catch (auditErr) {
            console.error('Audit fail on settlement payment:', auditErr);
        }

        res.json(updated);
    } catch (error) {
        console.error('PATCH /api/admin/settlements/:id error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.delete('/api/admin/settlements/:id', authenticateToken, requirePermission(PERMISSIONS.LIQUIDACIONES_WRITE), async (req, res) => {
    try {
        const settlement = await Settlement.findById(req.params.id);
        if (!settlement) return res.status(404).json({ message: 'Liquidación no encontrada' });
        
        if (settlement.status === 'pagada') {
            return res.status(400).json({ message: 'No se puede eliminar una liquidación que ya fue pagada. Debe anularse o eliminarse el pago asociado primero.' });
        }
        
        await Settlement.deleteOne({ _id: req.params.id });
        
        try {
            await logAudit({
                req, action: 'ELIMINACION', module: 'finanzas', entityId: req.params.id, entityType: 'Settlement',
                description: `Liquidación ${settlement.period} de ${settlement.username} fue eliminada`
            });
        } catch (auditErr) {
            console.error('Audit fail on settlement delete:', auditErr);
        }
        
        res.json({ message: 'Liquidación eliminada' });
    } catch (error) {
        console.error('DELETE /api/admin/settlements/:id error:', error);
        res.status(500).json({ message: error.message });
    }
});

// Sync Gestoria
app.post('/api/admin/settlements/sync-gestoria', authenticateToken, requirePermission(PERMISSIONS.LIQUIDACIONES_WRITE), async (req, res) => {
    try {
        // Find Gestoria models dynamically since it may not be imported
        const Gestoria = mongoose.model('Gestoria');
        const gestorias = await Gestoria.find({
            status: 'Finalizado',
            cost: { $gt: 0 },
            gestorName: { $exists: true, $ne: '' }
        });

        // Find already settled
        const existingSettlements = await Settlement.find({ type: 'gestoria', status: { $ne: 'anulada' } });
        const settledIds = new Set();
        existingSettlements.forEach(s => {
            if (s.includedGestorias) {
                s.includedGestorias.forEach(g => settledIds.add(g.gestoriaId.toString()));
            }
        });

        const elegibles = gestorias.filter(g => !settledIds.has(g._id.toString()));

        if (elegibles.length === 0) {
            return res.json({ message: 'No hay expedientes nuevos para sincronizar', count: 0 });
        }

        const groups = {};
        elegibles.forEach(g => {
            const periodDate = g.actualEndDate || g.updatedAt;
            const period = new Date(periodDate).toISOString().slice(0, 7);
            const key = `${g.gestorName}_${g.currency}_${period}`;
            if (!groups[key]) {
                groups[key] = {
                    gestorName: g.gestorName,
                    currency: g.currency,
                    period: period,
                    gestorias: [],
                    totalAmount: 0
                };
            }
            groups[key].gestorias.push(g);
            groups[key].totalAmount += g.cost;
        });

        const newSettlements = [];
        for (const key in groups) {
            const g = groups[key];
            let settlement = await Settlement.findOne({
                type: 'gestoria',
                beneficiaryName: g.gestorName,
                period: g.period,
                currency: g.currency,
                status: { $ne: 'anulada' }
            });

            if (settlement) {
                // Check if any of these are already in it to avoid duplicates
                const existingIds = new Set((settlement.includedGestorias || []).map(x => x.gestoriaId.toString()));
                const toAdd = g.gestorias.filter(x => !existingIds.has(x._id.toString()));
                if (toAdd.length > 0) {
                    settlement.includedGestorias.push(...toAdd.map(x => ({
                        gestoriaId: x._id,
                        amount: x.cost
                    })));
                    settlement.totalAmount += toAdd.reduce((sum, x) => sum + x.cost, 0);
                    await settlement.save();
                    newSettlements.push(settlement);
                }
            } else {
                settlement = new Settlement({
                    period: g.period,
                    type: 'gestoria',
                    beneficiaryName: g.gestorName,
                    totalAmount: g.totalAmount,
                    currency: g.currency,
                    includedGestorias: g.gestorias.map(x => ({
                        gestoriaId: x._id,
                        amount: x.cost
                    })),
                    status: 'borrador',
                    createdBy: req.user.username
                });
                await settlement.save();
                newSettlements.push(settlement);
            }
        }

        res.json({ message: 'Sincronización completada', count: newSettlements.length });
    } catch (error) {
        console.error('POST /sync-gestoria error:', error);
        res.status(500).json({ message: error.message });
    }
});

// Clean Duplicates - Preview
app.post('/api/admin/settlements/clean-duplicates/preview', authenticateToken, requirePermission(PERMISSIONS.LIQUIDACIONES_READ), async (req, res) => {
    try {
        const all = await Settlement.find({ status: { $ne: 'anulada' } }).lean();
        const duplicates = [];
        const seen = new Map(); // period_beneficiary/username_type

        for (const s of all) {
            const key = `${s.period}_${s.beneficiaryName || s.username || 'unknown'}_${s.type}`;
            if (seen.has(key)) {
                duplicates.push(s);
            } else {
                seen.set(key, s);
            }
        }

        res.json({ duplicates });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Clean Duplicates - Confirm
app.post('/api/admin/settlements/clean-duplicates/confirm', authenticateToken, requirePermission(PERMISSIONS.LIQUIDACIONES_WRITE), async (req, res) => {
    try {
        const { ids } = req.body;
        if (!ids || !Array.isArray(ids)) return res.status(400).json({ message: 'IDs invalidos' });

        await Settlement.updateMany({ _id: { $in: ids } }, { $set: { status: 'anulada' } });
        res.json({ message: `Se anularon ${ids.length} liquidaciones duplicadas` });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// My Commissions endpoint (for Ventas)
app.get('/api/admin/my-commissions', authenticateToken, requirePermission(PERMISSIONS.COMISIONES_READ), async (req, res) => {
    try {
        const canReadOthers = !isSalesRole(req.user) && hasPermission(req.user, PERMISSIONS.LIQUIDACIONES_READ);
        let targetUsername = req.user.username;

        if (canReadOthers && req.query.seller) {
            targetUsername = req.query.seller;
        }

        const user = await AdminUser.findOne({ name: targetUsername }).select('_id');
        let ambiguousLegacyBeneficiary = false;
        if (isSalesRole(req.user)) {
            const canonical = value => String(value || '').normalize('NFKC').trim().toLocaleLowerCase('es');
            const names = await AdminUser.find({}).select('name').lean();
            // Historical settlements store a display name rather than an ID.
            // Include inactive accounts in ambiguity checks and reveal no
            // history when a name could identify more than one account.
            ambiguousLegacyBeneficiary = names.filter(account => canonical(account.name) === canonical(targetUsername)).length !== 1;
        }

        const query = { username: targetUsername };
        if (req.query.period && /^\d{4}-\d{2}$/.test(req.query.period)) {
            query.period = req.query.period;
        }

        // Mis liquidaciones
        const settlements = await Settlement.find(query).sort({ createdAt: -1 }).lean();

        // Mis ventas pendientes (ignorar si se está filtrando un periodo específico histórico)
        let pendingSales = [];
        if (!req.query.period) {
            // Necesitamos todas las liquidaciones para saber qué ventas ya se incluyeron
            const allSettlementsForUser = req.query.period ?
                await Settlement.find({ username: targetUsername }).lean() :
                settlements;

            const alreadyIncludedSaleIds = allSettlementsForUser
                .filter(s => s.status !== 'anulada')
                .flatMap(s => s.includedSales.map(is => is.saleId.toString()));

            pendingSales = await Sale.find({
                ...(isSalesRole(req.user) ? sellerScope(req.user) : { $or: [{ salesperson: targetUsername }, { assignedTo: user?._id }] }),
                status: { $in: ['confirmada', 'entregada'] },
                _id: { $nin: alreadyIncludedSaleIds }
            }).select('_id assignedTo vehicleId status salePrice saleCurrency commissionSettings.sellerPct commissionSettings.isManual')
                .populate('vehicleId', 'brand name model year').lean();
        }

        res.json({ settlements: ambiguousLegacyBeneficiary ? [] : settlements, pendingSales, targetUsername,
            warning: ambiguousLegacyBeneficiary ? 'Las liquidaciones históricas necesitan revisión de administración para confirmar a qué cuenta corresponden. Tus operaciones propias siguen disponibles.' : null });
    } catch (error) {
        console.error('GET /api/admin/my-commissions error:', error);
        res.status(500).json({ message: error.message });
    }
});


// --- MENSAJERIA INTERNA ---

app.get('/api/admin/messages/conversations', authenticateToken, requirePermission(PERMISSIONS.MENSAJES_READ), async (req, res) => {
    try {
        const username = req.user.username;

        // Sync General channel
        const allUsers = await AdminUser.find({ isActive: true }).select('username').lean();
        const activeUsernames = allUsers.map(u => u.username);
        let generalConv = await Conversation.findOne({ type: 'general' });
        if (!generalConv) {
            generalConv = new Conversation({
                type: 'general',
                subject: 'General',
                participants: activeUsernames
            });
            await generalConv.save();
        } else {
            const sortedCurrent = [...generalConv.participants].sort().join(',');
            const sortedActive = [...activeUsernames].sort().join(',');
            if (sortedCurrent !== sortedActive) {
                generalConv.participants = activeUsernames;
                await generalConv.save();
            }
        }

        // Obtenemos conversaciones donde el usuario es participante
        const conversations = await Conversation.find({ participants: username })
            .sort({ lastMessageAt: -1 })
            .lean();

        // Para cada conversación, buscar el último mensaje y el contador de no leídos
        const enrichedConversations = await Promise.all(conversations.map(async (conv) => {
            const clearedAt = conv.clearedAt && conv.clearedAt[username] ? new Date(conv.clearedAt[username]) : null;
            const queryLast = { conversationId: conv._id };
            if (clearedAt) queryLast.createdAt = { $gt: clearedAt };

            const lastMessage = await InternalMessage.findOne(queryLast)
                .sort({ createdAt: -1 })
                .lean();

            const queryUnread = {
                conversationId: conv._id,
                author: { $ne: username },
                readBy: { $ne: username }
            };
            if (clearedAt) queryUnread.createdAt = { $gt: clearedAt };

            const unreadCount = await InternalMessage.countDocuments(queryUnread);

            return {
                ...conv,
                lastMessage,
                unreadCount
            };
        }));

        res.json(enrichedConversations);
    } catch (error) {
        console.error('GET /api/admin/messages/conversations error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/messages/conversations', authenticateToken, requirePermission(PERMISSIONS.MENSAJES_WRITE), async (req, res) => {
    try {
        const { participants, subject, relatedEntity, isGroup, groupName } = req.body;
        const currentUsername = req.user.username;

        if (!participants || participants.length === 0) {
            return res.status(400).json({ message: 'Se requieren participantes' });
        }

        // Asegurar que el usuario creador esté en los participantes
        const allParticipants = [...new Set([...participants, currentUsername])];

        if (allParticipants.length < 2) {
            return res.status(400).json({ message: 'La conversación debe tener al menos otro participante' });
        }

        let type = 'direct';
        if (isGroup) type = 'group';

        // Si es 1-a-1 y no hay relatedEntity ni subject, ver si ya existe una conversación
        if (type === 'direct' && allParticipants.length === 2 && !subject && !relatedEntity) {
            const existing = await Conversation.findOne({
                type: { $ne: 'group' },
                participants: { $all: allParticipants, $size: 2 },
                subject: { $exists: false },
                relatedEntity: { $exists: false }
            });
            if (existing) {
                return res.json(existing);
            }
        }

        const newConv = new Conversation({
            participants: allParticipants,
            type,
            groupName,
            subject,
            relatedEntity
        });

        const savedConv = await newConv.save();
        res.status(201).json(savedConv);
    } catch (error) {
        console.error('POST /api/admin/messages/conversations error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/messages/conversations/:id/messages', authenticateToken, requirePermission(PERMISSIONS.MENSAJES_READ), async (req, res) => {
    try {
        const conversationId = req.params.id;
        const username = req.user.username;

        const conv = await Conversation.findById(conversationId);
        if (!conv) return res.status(404).json({ message: 'Conversación no encontrada' });
        if (!conv.participants.includes(username)) {
            return res.status(403).json({ message: 'No tienes acceso a esta conversación' });
        }

        const clearedAt = conv.clearedAt && conv.clearedAt.get(username);
        const query = { conversationId };
        if (clearedAt) {
            query.createdAt = { $gt: clearedAt };
        }

        const messages = await InternalMessage.find(query)
            .sort({ createdAt: 1 }) // Orden cronológico (antiguos primero)
            .lean();

        res.json(messages);
    } catch (error) {
        console.error('GET /api/admin/messages/conversations/:id/messages error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/messages/conversations/:id/messages', authenticateToken, requirePermission(PERMISSIONS.MENSAJES_WRITE), async (req, res) => {
    try {
        const conversationId = req.params.id;
        const { content, attachments } = req.body;
        const username = req.user.username;

        if ((!content || content.trim() === '') && (!attachments || attachments.length === 0)) {
            return res.status(400).json({ message: 'El contenido o adjuntos son requeridos' });
        }

        // Validate attachments
        let validAttachments = [];
        if (attachments && Array.isArray(attachments) && attachments.length > 0) {
            if (attachments.length > 4) return res.status(400).json({ message: 'Máximo 4 archivos permitidos' });
            let totalSize = 0;
            const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'];
            const blockedExts = ['.exe', '.bat', '.cmd', '.sh', '.msi', '.scr', '.ps1', '.js', '.vbs', '.jar', '.com'];

            for (const file of attachments) {
                if (file.size > 2 * 1024 * 1024) return res.status(400).json({ message: `El archivo ${file.filename} supera los 2 MB` });
                totalSize += file.size;

                if (!allowedTypes.includes(file.contentType)) return res.status(400).json({ message: `Tipo de archivo no permitido: ${file.contentType}` });

                const lowerName = (file.filename || '').toLowerCase();
                if (blockedExts.some(ext => lowerName.endsWith(ext))) {
                    return res.status(400).json({ message: `Archivo ejecutable bloqueado: ${file.filename}` });
                }

                validAttachments.push({
                    filename: file.filename,
                    contentType: file.contentType,
                    size: file.size,
                    url: file.url
                });
            }
            if (totalSize > 6 * 1024 * 1024) return res.status(400).json({ message: 'El total de archivos supera los 6 MB' });
        }

        const conv = await Conversation.findById(conversationId);
        if (!conv) return res.status(404).json({ message: 'Conversación no encontrada' });
        if (!conv.participants.includes(username)) {
            return res.status(403).json({ message: 'No tienes acceso a esta conversación' });
        }

        const newMsg = new InternalMessage({
            conversationId,
            author: username,
            content: content || '',
            attachments: validAttachments,
            readBy: [username] // El autor ya lo leyó
        });

        const savedMsg = await newMsg.save();

        // Actualizar conversación: limpiar archivados para que reaparezca y setear lastMessageAt
        conv.lastMessageAt = new Date();
        conv.archivedBy = [];
        await conv.save();

        res.status(201).json(savedMsg);
    } catch (error) {
        console.error('POST /api/admin/messages/conversations/:id/messages error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/messages/conversations/:id/read', authenticateToken, requirePermission(PERMISSIONS.MENSAJES_READ), async (req, res) => {
    try {
        const conversationId = req.params.id;
        const username = req.user.username;

        const conv = await Conversation.findById(conversationId);
        if (!conv || !conv.participants.includes(username)) {
            return res.status(403).json({ message: 'Acceso denegado' });
        }

        await InternalMessage.updateMany(
            { conversationId, readBy: { $ne: username } },
            { $addToSet: { readBy: username } }
        );

        res.json({ message: 'Mensajes marcados como leídos' });
    } catch (error) {
        console.error('PATCH /api/admin/messages/conversations/:id/read error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/messages/conversations/:id/archive', authenticateToken, requirePermission(PERMISSIONS.MENSAJES_WRITE), async (req, res) => {
    try {
        const conversationId = req.params.id;
        const username = req.user.username;
        const { archive } = req.body; // boolean

        const conv = await Conversation.findById(conversationId);
        if (!conv || !conv.participants.includes(username)) {
            return res.status(403).json({ message: 'Acceso denegado' });
        }

        if (archive) {
            if (!conv.archivedBy.includes(username)) {
                conv.archivedBy.push(username);
            }
        } else {
            conv.archivedBy = conv.archivedBy.filter(u => u !== username);
        }

        await conv.save();
        res.json({ message: archive ? 'Conversación archivada' : 'Conversación desarchivada' });
    } catch (error) {
        console.error('PATCH /api/admin/messages/conversations/:id/archive error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/messages/conversations/:id/clear-history', authenticateToken, requirePermission(PERMISSIONS.MENSAJES_WRITE), async (req, res) => {
    try {
        const conversationId = req.params.id;
        const username = req.user.username;

        const conv = await Conversation.findById(conversationId);
        if (!conv || !conv.participants.includes(username)) {
            return res.status(403).json({ message: 'Acceso denegado' });
        }

        if (!conv.clearedAt) {
            conv.clearedAt = new Map();
        }
        conv.clearedAt.set(username, new Date());

        await conv.save();
        res.json({ message: 'Historial borrado localmente' });
    } catch (error) {
        console.error('POST /api/admin/messages/conversations/:id/clear-history error:', error);
        res.status(500).json({ message: error.message });
    }
});


// --- WHATSAPP ---

app.get('/api/admin/whatsapp/config', authenticateToken, requirePermission(PERMISSIONS.WHATSAPP_READ), (req, res) => {
    res.json({ configured: WhatsAppAdapter.isConfigured() });
});

app.get('/api/admin/whatsapp/inbox', authenticateToken, requirePermission(PERMISSIONS.WHATSAPP_READ), async (req, res) => {
    try {
        // Obtenemos los últimos mensajes de whatsapp
        const logs = await CommunicationLog.find({ channel: 'whatsapp' })
            .populate('clientId leadId')
            .sort({ contactDate: -1 })
            .lean();

        // Agrupamos por cliente/lead
        const grouped = {};
        for (const log of logs) {
            const key = log.clientId ? `client_${log.clientId._id}` : log.leadId ? `lead_${log.leadId._id}` : `unknown_${log._id}`;
            if (!grouped[key]) {
                grouped[key] = {
                    contact: log.clientId || log.leadId,
                    type: log.clientId ? 'client' : 'lead',
                    messages: []
                };
            }
            grouped[key].messages.push(log);
        }

        res.json(Object.values(grouped));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/whatsapp/templates', authenticateToken, requirePermission(PERMISSIONS.WHATSAPP_READ), (req, res) => {
    try {
        let templates = [];
        if (process.env.WHATSAPP_TEMPLATES_JSON) {
            try {
                templates = JSON.parse(process.env.WHATSAPP_TEMPLATES_JSON);
            } catch (e) {
                console.error('Error parseando WHATSAPP_TEMPLATES_JSON:', e.message);
            }
        }
        res.json(templates);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/whatsapp/send', authenticateToken, requirePermission(PERMISSIONS.WHATSAPP_WRITE), async (req, res) => {
    try {
        const { to, text, clientId, leadId, wasAiAssisted, suggestedMessage, templateName, templateLanguage } = req.body;

        if (!clientId && !leadId) {
            return res.status(400).json({ message: 'Se requiere especificar a qué cliente o lead pertenece el mensaje' });
        }

        if (!to || (!text && !templateName)) {
            return res.status(400).json({ message: 'Destinatario y texto o plantilla son requeridos' });
        }

        // Validate entity exists
        let entityExists = false;
        if (clientId) entityExists = await Client.exists({ _id: clientId });
        else if (leadId) entityExists = await Lead.exists({ _id: leadId });

        if (!entityExists) {
            return res.status(404).json({ message: 'La entidad asociada (cliente o lead) no existe. No se enviará el mensaje.' });
        }

        // Validate 24h window if sending free text
        if (!templateName) {
            const lastInbound = await CommunicationLog.findOne({
                channel: 'whatsapp',
                direction: 'inbound',
                $or: [{ clientId }, { leadId }]
            }).sort({ contactDate: -1 }).select('contactDate');

            const isWithin24h = lastInbound && ((new Date() - new Date(lastInbound.contactDate)) / (1000 * 60 * 60)) < 24;

            if (!isWithin24h) {
                return res.status(403).json({ message: 'Fuera de la ventana de 24h. Meta requiere el uso de plantillas pre-aprobadas.' });
            }
        }

        if (templateName) {
            let templates = [];
            if (process.env.WHATSAPP_TEMPLATES_JSON) {
                try { templates = JSON.parse(process.env.WHATSAPP_TEMPLATES_JSON); } catch(e){}
            }
            if (!templates.some(t => t.name === templateName)) {
                return res.status(400).json({ message: 'La plantilla solicitada no está configurada.' });
            }
        }

        // Enviamos el mensaje
        let result;
        if (templateName) {
            result = await WhatsAppAdapter.sendTemplateMessage(to, templateName, templateLanguage || 'es_AR', []);
        } else {
            result = await WhatsAppAdapter.sendMessage(to, text);
        }
        const externalId = result?.messages?.[0]?.id || null;

        // Creamos el log
        const newLog = new CommunicationLog({
            entityType: clientId ? 'client' : 'lead',
            entityId: clientId || leadId,
            clientId: clientId || null,
            leadId: leadId || null,
            createdBy: req.user.userId,
            channel: 'whatsapp',
            direction: 'outbound',
            title: templateName ? `Plantilla de WhatsApp a ${to}` : `Mensaje de WhatsApp a ${to}`,
            notes: text || `[Plantilla: ${templateName}]`,
            externalId,
            deliveryStatus: externalId ? 'sent' : 'failed'
        });

        await newLog.save();

        if (wasAiAssisted) {
            await logAudit({
                req,
                action: 'AI_ASSISTED_SEND',
                module: 'whatsapp',
                entityType: clientId ? 'Client' : 'Lead',
                entityId: clientId || leadId,
                entityLabel: to,
                description: 'Mensaje de WhatsApp enviado con asistencia de Arturito',
                metadata: {
                    suggestedMessage: suggestedMessage || '',
                    finalMessage: text,
                    wasEdited: (suggestedMessage || '') !== text,
                    channel: 'whatsapp'
                }
            });
        }

        res.status(201).json({ message: 'Mensaje enviado', log: newLog });
    } catch (error) {
        // Logs tecnicos para error (no loguear texto ni phone completo por PII)
        console.error('WhatsApp Send Error para entidad:', req.body.clientId || req.body.leadId, 'Error:', error.message);

        // Creamos log de error si podemos identificar al cliente
        if (req.body.clientId || req.body.leadId) {
            const errLog = new CommunicationLog({
                entityType: req.body.clientId ? 'client' : 'lead',
                entityId: req.body.clientId || req.body.leadId,
                clientId: req.body.clientId || null,
                leadId: req.body.leadId || null,
                createdBy: req.user.userId,
                channel: 'whatsapp',
                direction: 'outbound',
                title: `Error enviando WhatsApp`,
                notes: `Fallo de envío. Error técnico: ${error.message}`,
                deliveryStatus: 'failed',
                errorMessage: error.message
            });
            await errLog.save();
        }

        res.status(400).json({ message: error.message });
    }
});

app.patch('/api/admin/whatsapp/associate', authenticateToken, requirePermission(PERMISSIONS.WHATSAPP_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { leadId, clientId, phone } = req.body;
        if (!clientId) {
            return res.status(400).json({ message: 'Se requiere el id del cliente' });
        }

        const client = await Client.findById(clientId);
        if (!client) {
            return res.status(404).json({ message: 'Cliente no encontrado' });
        }

        const query = { channel: 'whatsapp' };
        if (leadId) {
            query.leadId = leadId;
        } else if (phone) {
            query.$or = [
                { to: phone },
                { title: { $regex: phone } }
            ];
        } else {
            return res.status(400).json({ message: 'Se requiere leadId o teléfono para buscar la conversación' });
        }

        // Migrate all matching logs to have the new clientId and entityType client
        const result = await CommunicationLog.updateMany(
            query,
            { $set: { clientId, leadId: null, entityType: 'client' } }
        );

        await logAudit({
            req,
            action: 'WHATSAPP_ASSOCIATE_CLIENT',
            module: 'whatsapp',
            entityType: 'Client',
            entityId: clientId,
            description: `Conversación de WhatsApp vinculada al cliente ${client.firstName} ${client.lastName}. Registros actualizados: ${result.modifiedCount}`
        });

        res.json({ message: 'Conversación vinculada con éxito', modifiedCount: result.modifiedCount });
    } catch (error) {
        console.error('PATCH /api/admin/whatsapp/associate error:', error);
        res.status(500).json({ message: error.message });
    }
});


// --- ARTURITO IA ---
app.get('/api/admin/arturito/status', authenticateToken, requirePermission(PERMISSIONS.WHATSAPP_READ), async (req, res) => {
    try {
        const status = await ArturitoService.getStatus();
        res.json(status);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

app.post('/api/admin/arturito/suggest-reply', authenticateToken, requirePermission(PERMISSIONS.WHATSAPP_WRITE), async (req, res) => {
    try {
        const { contactType, contactId } = req.body;
        if (!contactType || !contactId) return res.status(400).json({ message: 'contactType y contactId son requeridos' });

        const normalizedContactType = String(contactType).toLowerCase();
        if (!['client', 'lead'].includes(normalizedContactType)) {
            return res.status(400).json({ message: 'contactType debe ser client o lead' });
        }

        let contact = null;
        if (normalizedContactType === 'client') {
            contact = await Client.findById(contactId);
        } else {
            contact = await Lead.findById(contactId).populate('vehicleId', 'brand name year price currency plateOrVin');
        }

        if (!contact) return res.status(404).json({ message: 'Contacto no encontrado' });

        const recentLogs = await CommunicationLog.find({
            entityType: normalizedContactType,
            entityId: contactId,
            channel: 'whatsapp'
        }).sort({ contactDate: -1 }).limit(10).lean();

        const trimForPrompt = (value, max = 800) => String(value || '').slice(0, max);
        const chatHistory = recentLogs.reverse().map(log => {
            const prefix = log.direction === 'inbound' ? 'Cliente:' : 'Asesor:';
            return `${prefix} ${trimForPrompt(log.notes)}`;
        }).join('\n').slice(-6000) || 'Sin mensajes previos.';

        const contactName = contact.fullName || contact.name || `${contact.firstName || ''} ${contact.lastName || ''}`.trim() || contact.phone || 'Contacto sin nombre';
        const vehicleInfo = contact.vehicleId
            ? [contact.vehicleId.brand, contact.vehicleId.name, contact.vehicleId.year, contact.vehicleId.price ? `${contact.vehicleId.currency || ''} ${contact.vehicleId.price}`.trim() : ''].filter(Boolean).join(' ')
            : 'No especificado';

        const suggestion = await ArturitoService.suggestReply({
            contactName,
            contactType: normalizedContactType,
            vehicleInfo,
            chatHistory
        });

        res.json({ suggestion });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// --- CORREOS ---

app.get('/api/admin/emails/config', authenticateToken, requirePermission(PERMISSIONS.CORREOS_READ), (req, res) => {
    res.json({ configured: EmailAdapter.isConfigured() });
});



// --- NPS (Net Promoter Score) ---

app.post('/api/admin/nps/generate', authenticateToken, requirePermission(PERMISSIONS.NPS_WRITE), async (req, res) => {
    try {
        const { clientId, saleId } = req.body;

        if (!clientId) {
            return res.status(400).json({ message: 'Client ID is required' });
        }

        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7); // Expira en 7 dias

        const survey = new NpsSurvey({
            token,
            client: clientId,
            sale: saleId || null,
            seller: req.user.userId,
            expiresAt,
            generatedBy: req.user.userId
        });

        await survey.save();

        res.status(201).json({
            message: 'Survey generated',
            survey,
            url: `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/encuesta/${token}`
        });
    } catch (error) {
        console.error('NPS Generate Error:', error);
        res.status(500).json({ message: error.message });
    }
});


app.post('/api/admin/nps/manual', authenticateToken, requirePermission(PERMISSIONS.NPS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { clientId, score, comment = '', callDate } = req.body;
        const numericScore = Number(score);

        if (!clientId) return res.status(400).json({ message: 'Cliente requerido' });
        if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 10) {
            return res.status(400).json({ message: 'El puntaje debe estar entre 0 y 10' });
        }

        const client = await Client.findById(clientId).select('_id').lean();
        if (!client) return res.status(404).json({ message: 'Cliente no encontrado' });

        const responseDate = callDate ? new Date(callDate) : new Date();
        if (Number.isNaN(responseDate.getTime())) {
            return res.status(400).json({ message: 'Fecha de llamada invalida' });
        }

        const expiresAt = new Date(responseDate);
        expiresAt.setDate(expiresAt.getDate() + 7);
        const generatedBy = req.user.userId || req.user.id;
        const token = 'manual-' + crypto.randomBytes(16).toString('hex');

        const survey = new NpsSurvey({
            token,
            client: clientId,
            seller: generatedBy,
            status: 'completed',
            expiresAt,
            generatedBy
        });
        await survey.save();

        try {
            const npsResponse = new NpsResponse({
                survey: survey._id,
                score: numericScore,
                comment: comment.toString().slice(0, 1000),
                followUpStatus: numericScore <= 6 ? 'pending' : 'resolved',
                createdAt: responseDate,
                updatedAt: responseDate
            });
            await npsResponse.save();
            res.status(201).json({ survey, response: npsResponse });
        } catch (responseError) {
            await NpsSurvey.deleteOne({ _id: survey._id });
            throw responseError;
        }
    } catch (error) {
        console.error('NPS Manual Error:', error);
        res.status(500).json({ message: error.message || 'Error al registrar llamada NPS' });
    }
});

app.get('/api/admin/nps/dashboard', authenticateToken, requirePermission(PERMISSIONS.NPS_READ), async (req, res) => {
    try {
        const responses = await NpsResponse.find()
            .populate({
                path: 'survey',
                populate: { path: 'client sale seller' }
            })
            .sort({ createdAt: -1 })
            .lean();

        let promoters = 0;
        let passives = 0;
        let detractors = 0;
        const recentResponses = [];
        const actionRequired = [];

        responses.forEach(r => {
            if (r.classification === 'promoter') promoters++;
            else if (r.classification === 'passive') passives++;
            else if (r.classification === 'detractor') detractors++;

            if (recentResponses.length < 20) {
                recentResponses.push(r);
            }

            if (r.classification === 'detractor' && r.followUpStatus === 'pending') {
                actionRequired.push(r);
            }
        });

        const total = promoters + passives + detractors;
        const npsScore = total > 0 ? Math.round(((promoters / total) - (detractors / total)) * 100) : 0;

        res.json({
            metrics: { total, promoters, passives, detractors, npsScore },
            recentResponses,
            actionRequired
        });
    } catch (error) {
        console.error('NPS Dashboard Error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/nps/follow-up/:id', authenticateToken, requirePermission(PERMISSIONS.NPS_WRITE), async (req, res) => {
    try {
        const { status, notes, responsible } = req.body;
        const response = await NpsResponse.findByIdAndUpdate(
            req.params.id,
            { followUpStatus: status, followUpNotes: notes, responsible: responsible },
            { new: true }
        );

        if (!response) return res.status(404).json({ message: 'Response not found' });

        await logAudit({ req, action: 'UPDATE', module: 'Nps', entityType: 'NpsResponse', entityId: response._id, metadata: { status, notes, responsible } });

        res.json(response);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/public/nps/:token', async (req, res) => {
    try {
        const survey = await NpsSurvey.findOne({ token: req.params.token });

        if (!survey) return res.status(404).json({ message: 'Encuesta no encontrada' });
        if (survey.status === 'completed') return res.status(400).json({ message: 'La encuesta ya fue completada', code: 'ALREADY_COMPLETED' });
        if (new Date() > new Date(survey.expiresAt) || survey.status === 'expired') return res.status(400).json({ message: 'La encuesta ha expirado', code: 'EXPIRED' });

        res.json({ valid: true, expiresAt: survey.expiresAt });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/public/nps/:token', async (req, res) => {
    try {
        const { score, comment } = req.body;

        if (score === undefined || score < 0 || score > 10) return res.status(400).json({ message: 'Calificación inválida' });

        const survey = await NpsSurvey.findOne({ token: req.params.token });

        if (!survey) return res.status(404).json({ message: 'Encuesta no encontrada' });
        if (survey.status === 'completed') return res.status(400).json({ message: 'La encuesta ya fue completada' });
        if (new Date() > new Date(survey.expiresAt)) return res.status(400).json({ message: 'La encuesta ha expirado' });

        const npsResponse = new NpsResponse({ survey: survey._id, score, comment });
        await npsResponse.save();

        survey.status = 'completed';
        await survey.save();

        res.status(201).json({ message: 'Gracias por tu respuesta' });
    } catch (error) {
        console.error('NPS Submit Error:', error);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});


// --- AUTORIZACIONES (APPROVALS) ---

app.post('/api/admin/approvals', authenticateToken, requirePermission(PERMISSIONS.APPROVALS_READ), async (req, res) => {
    // APPROVALS_READ is enough to *request*, APPROVALS_WRITE is to *approve*.
    try {
        const { actionType, entityType, entityId, summary, reason } = req.body;

        if (isIntakeApproval({ actionType }) || req.body.intakePayload !== undefined) {
            return res.status(400).json({ message: 'Solicitá el alta desde Clientes o Negociación para validar sus datos.' });
        }

        if (!actionType || !entityType || !entityId || !reason) {
            return res.status(400).json({ message: 'Faltan campos requeridos' });
        }

        const request = new ApprovalRequest({
            requester: req.user.userId,
            actionType,
            entityType,
            entityId,
            summary,
            reason,
            history: [{ status: 'pending', changedBy: req.user.userId, notes: reason }]
        });

        await request.save();
        await logAudit({ req, action: 'CREATE', module: 'Approvals', entityType: 'ApprovalRequest', entityId: request._id, metadata: { actionType, entityId }, strict: true });

        res.status(201).json(request);
    } catch (error) {
        console.error('Approval Request Error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/approvals', authenticateToken, requirePermission(PERMISSIONS.APPROVALS_READ), async (req, res) => {
    try {
        const { status } = req.query;
        let query = {};

        // Ventas solo ve sus propias solicitudes, admin ve todas
        if (!['owner', 'admin'].includes(req.user.role)) {
            query.requester = req.user.userId;
        }

        if (status) query.status = status;

        const requests = await ApprovalRequest.find(query)
            .populate('requester', 'name email')
            .populate('approver', 'name email')
            .sort({ createdAt: -1 })
            .lean();

        res.json(requests);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/approvals/:id', authenticateToken, requirePermission(PERMISSIONS.APPROVALS_READ), async (req, res) => {
    try {
        const { status, resolutionNotes } = req.body;

        if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Solicitud no encontrada.' });
        const targetRequest = await ApprovalRequest.findById(req.params.id).select('actionType');
        if (isIntakeApproval(targetRequest)) {
            const result = await resolveIntake({ id: req.params.id, status, resolutionNotes, user: req.user, req });
            return res.json(result);
        }
        if (!hasPermission(req.user, PERMISSIONS.APPROVALS_WRITE) && !['owner', 'admin'].includes(req.user.role)) {
            return res.status(403).json({ message: 'No tenés permiso para resolver esta solicitud.' });
        }

        if (!['approved', 'rejected', 'executed', 'cancelled'].includes(status)) {
            return res.status(400).json({ message: 'Estado inválido' });
        }

        const request = await ApprovalRequest.findById(req.params.id);
        if (!request) return res.status(404).json({ message: 'Solicitud no encontrada' });

        if (request.status === 'executed' || request.status === 'cancelled') {
            return res.status(400).json({ message: 'La solicitud ya no puede cambiar de estado' });
        }

        request.status = status;
        if (status === 'approved' || status === 'rejected') {
            request.approver = req.user.userId;
            request.resolutionNotes = resolutionNotes || '';
        }

        request.history.push({
            status,
            changedBy: req.user.userId,
            notes: resolutionNotes || ''
        });

        await request.save();
        await logAudit({ req, action: 'UPDATE', module: 'Approvals', entityType: 'ApprovalRequest', entityId: request._id, metadata: { status }, strict: true });

        res.json(request);
    } catch (error) {
        res.status(error.status || 500).json({ message: error.message });
    }
});

// --- CLIENTES DORMIDOS (DORMANT) ---

app.get('/api/admin/dormidos', authenticateToken, requirePermission(PERMISSIONS.DORMANT_READ), async (req, res) => {
    try {
        const { days = 30, responsable } = req.query;
        const thresholdDate = new Date();
        thresholdDate.setDate(thresholdDate.getDate() - parseInt(days));

        let clientQuery = {
            $or: [
                { lastContactDate: { $lt: thresholdDate } },
                { lastContactDate: null, createdAt: { $lt: thresholdDate } }
            ]
        };

        if (responsable) clientQuery.assignedTo = responsable;

        // Ventas solo ve sus asignados
        if (req.user.role === ROLES.VENTAS) {
            clientQuery.assignedTo = req.user.userId;
        }

        // Buscar clientes inactivos
        let dormantClients = await Client.find(clientQuery)
            .populate('assignedTo', 'name email')
            .lean();

        // Filtrar clientes que tienen ventas activas o cerradas exitosas (no anuladas)
        // Optimizacion: buscar todas las ventas de estos clientes
        const clientIds = dormantClients.map(c => c._id);
        const activeSales = await Sale.find({
            client: { $in: clientIds },
            status: { $in: ['pending', 'approved', 'delivered'] } // asumimos que si hay venta activa, no esta dormido
        }).select('client').lean();

        const activeClientIds = new Set(activeSales.map(s => s.client.toString()));

        // Filtrar los que no estan en activeClientIds
        dormantClients = dormantClients.filter(c => !activeClientIds.has(c._id.toString()));

        // Agregar leads inactivos
        let leadQuery = { ...clientQuery };
        if (leadQuery.lastContactDate) {
             leadQuery.lastContactDate = clientQuery.$or[0].lastContactDate;
             delete leadQuery.$or;
        }

        const dormantLeads = await Lead.find({
            $or: [
                { lastContactDate: { $lt: thresholdDate } },
                { lastContactDate: null, createdAt: { $lt: thresholdDate } }
            ],
            status: { $ne: 'closed_won' } // no incluir leads que ya son clientes cerrados
        }).populate('assignedTo', 'name email').lean();

        let finalLeads = dormantLeads;
        if (responsable || req.user.role === ROLES.VENTAS) {
             const resp = responsable || req.user.userId;
             finalLeads = dormantLeads.filter(l => {
                 if (!l.assignedTo) return false;
                 const assignedId = typeof l.assignedTo === 'object' && l.assignedTo !== null
                     ? (l.assignedTo._id ? l.assignedTo._id.toString() : null)
                     : l.assignedTo.toString();
                 return assignedId === resp;
             });
        }

        // Formatear salida unificada
        const results = [
            ...dormantClients.map(c => ({ ...c, type: 'client', daysInactive: Math.floor((new Date() - new Date(c.lastContactDate || c.createdAt)) / (1000 * 60 * 60 * 24)) })),
            ...finalLeads.map(l => ({ ...l, type: 'lead', daysInactive: Math.floor((new Date() - new Date(l.lastContactDate || l.createdAt)) / (1000 * 60 * 60 * 24)) }))
        ].sort((a, b) => b.daysInactive - a.daysInactive); // Ordenar por mas inactivos primero

        res.json(results);
    } catch (error) {
        console.error('Dormant API Error:', error);
        res.status(500).json({ message: error.message });
    }
});


// --- CLIENT DELETE (SOFT) ---
app.delete('/api/admin/clients/:id', authenticateToken, requirePermission(PERMISSIONS.CLIENTES_WRITE), async (req, res) => {
    try {
        const client = await Client.findById(req.params.id);
        if (!client) return res.status(404).json({ message: 'Client not found' });

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 60);
        await TrashRecord.create({
            entityType: 'Client',
            entityId: client._id,
            snapshot: client.toObject(),
            deletedBy: req.user.userId,
            expiresAt
        });

        await Client.findByIdAndDelete(req.params.id);
        await logAudit({ req, action: 'DELETE', module: 'Clients', entityType: 'Client', entityId: req.params.id, metadata: { softDelete: true }, strict: true });

        res.json({ message: 'Client removed and sent to trash' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- SUGERENCIAS ---
app.get('/api/admin/suggestions', authenticateToken, async (req, res) => {
    try {
        const suggestions = await Suggestion.find()
            .populate('author', 'name email')
            .populate('comments.author', 'name email')
            .sort({ priority: -1, createdAt: -1 })
            .lean();
        res.json(suggestions);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/suggestions', authenticateToken, (req, res) => {
    uploadSuggestions.array('attachments', 5)(req, res, async (err) => {
        if (err) {
            return res.status(400).json({ message: err.message || 'Error al procesar archivos adjuntos.' });
        }

        try {
            if (req.files) {
                const totalSize = req.files.reduce((acc, f) => acc + (f.size || f.bytes || 0), 0);
                if (totalSize > 15 * 1024 * 1024) {
                    return res.status(413).json({ message: 'El tamaño total de los adjuntos excede los 15MB.' });
                }
            }

            const { title, description, category, priority } = req.body;

            const attachments = (req.files || []).map(f => ({
                name: f.originalname || f.filename || 'Archivo adjunto',
                url: f.path || f.secure_url,
                contentType: f.mimetype,
                size: f.size || f.bytes || 0,
                publicId: f.filename || f.public_id
            }));

            const sug = new Suggestion({
                title, description, category, priority,
                author: req.user.userId,
                attachments
            });
            await sug.save();
            res.status(201).json(sug);
        } catch (error) {
            console.error('POST /suggestions error:', error);
            res.status(500).json({ message: error.message });
        }
    });
});

app.patch('/api/admin/suggestions/:id', authenticateToken, requirePermission(PERMISSIONS.SUGGESTIONS_MANAGE), async (req, res) => {
    try {
        const { status, commentText } = req.body;
        const sug = await Suggestion.findById(req.params.id);
        if (!sug) return res.status(404).json({ message: 'No encontrada' });

        if (status) sug.status = status;
        if (commentText) {
            sug.comments.push({
                text: commentText,
                author: req.user.userId
            });
        }
        await sug.save();
        res.json(sug);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- PAPELERA ---
app.get('/api/admin/trash', authenticateToken, requirePermission(PERMISSIONS.TRASH_READ), async (req, res) => {
    try {
        // Limpiar expirados primero
        await TrashRecord.deleteMany({ expiresAt: { $lt: new Date() } });

        const records = await TrashRecord.find()
            .populate('deletedBy', 'name email')
            .sort({ createdAt: -1 })
            .lean();
        res.json(records);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/trash/restore/:id', authenticateToken, requirePermission(PERMISSIONS.TRASH_RESTORE), async (req, res) => {
    try {
        const record = await TrashRecord.findById(req.params.id);
        if (!record) return res.status(404).json({ message: 'No encontrado' });

        const { entityType, snapshot } = record;

        let Model;
        if (entityType === 'Client') Model = Client;
        else if (entityType === 'Lead') Model = Lead;
        else if (entityType === 'Quote') Model = Quote;
        else if (entityType === 'Sale') Model = Sale;
        else if (entityType === 'Gestoria') Model = Gestoria;
        else return res.status(400).json({ message: 'Tipo no soportado' });

        // Integrity checks
        if (entityType === 'Sale') {
            if (snapshot.clientId) {
                const clientExists = await Client.findById(snapshot.clientId);
                if (!clientExists) return res.status(400).json({ message: 'No se puede restaurar la venta: El cliente asociado ya no existe.' });
            }
            if (snapshot.vehicleId) {
                const carExists = await Car.findById(snapshot.vehicleId);
                if (!carExists) return res.status(400).json({ message: 'No se puede restaurar la venta: El vehículo asociado ya no existe en el catálogo.' });
            }
        } else if (entityType === 'Gestoria') {
            if (snapshot.clientId) {
                const clientExists = await Client.findById(snapshot.clientId);
                if (!clientExists) return res.status(400).json({ message: 'No se puede restaurar el expediente: El cliente asociado ya no existe.' });
            }
            if (snapshot.vehicleId) {
                const carExists = await Car.findById(snapshot.vehicleId);
                if (!carExists) return res.status(400).json({ message: 'No se puede restaurar el expediente: El vehículo asociado ya no existe en el catálogo.' });
            }
            if (snapshot.saleId) {
                const saleExists = await Sale.findById(snapshot.saleId);
                if (!saleExists) return res.status(400).json({ message: 'No se puede restaurar el expediente: La venta asociada ya no existe.' });
            }
        }

        // Verificar duplicados
        const existing = await Model.findById(snapshot._id);
        if (existing) {
            return res.status(400).json({ message: 'El registro ya existe o fue restaurado previamente.' });
        }

        // Restaurar insertando el snapshot (respetando _id original)
        const newDoc = new Model(snapshot);
        await newDoc.save();

        await TrashRecord.findByIdAndDelete(req.params.id);
        await logAudit({ req, action: 'RESTORE', module: 'Trash', entityType, entityId: newDoc._id, strict: true });

        res.json({ message: 'Restaurado con éxito', entity: newDoc });
    } catch (error) {
        console.error('RESTORE ERROR:', error);
        res.status(500).json({ message: error.message });
    }
});

app.delete('/api/admin/trash/:id', authenticateToken, requirePermission(PERMISSIONS.TRASH_DELETE), async (req, res) => {
    try {
        await connectDB();
        const record = await TrashRecord.findById(req.params.id);
        if (!record) return res.status(404).json({ message: 'Registro no encontrado en la papelera' });

        await TrashRecord.findByIdAndDelete(req.params.id);

        await logAudit({
            req,
            action: 'TRASH_DESTROY',
            module: 'papelera',
            entityType: record.entityType,
            entityId: record.entityId,
            description: `Elemento de papelera destruido definitivamente por ${req.user.username || 'sistema'}. Tipo: ${record.entityType}, ID original: ${record.entityId}`
        });

        res.json({ message: 'Eliminado definitivamente' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});


// --- 7C CONFIGURACION & BACKUPS ---
app.patch('/api/admin/settings/features', authenticateToken, requirePermission(PERMISSIONS.SETTINGS_WRITE), async (req, res) => {
    try {
        const settings = await getOrCreateCrmSettings();
        if (!settings.featureFlags) settings.featureFlags = {};

        // Merge updates
        const updates = req.body;
        for (const [key, value] of Object.entries(updates)) {
            settings.featureFlags[key] = value;
        }

        const id = req.user?.userId || req.user?.id; if (id && mongoose.Types.ObjectId.isValid(id)) { settings.updatedBy = id; } else { settings.updatedBy = undefined; } settings.markModified('featureFlags');
        await settings.save();
        res.json(settings.featureFlags);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.patch('/api/admin/settings/assistant', authenticateToken, requirePermission(PERMISSIONS.SETTINGS_WRITE), async (req, res) => {
    try {
        const payload = req.body?.assistantConfig || req.body || {};
        const allowedProviders = ['openai', 'anthropic', 'custom'];
        const provider = payload.provider || 'openai';

        if (!allowedProviders.includes(provider)) {
            return res.status(400).json({ ok: false, message: 'Proveedor de IA no valido.' });
        }

        const id = req.user?.userId || req.user?.id;
        const updatedBy = id && mongoose.Types.ObjectId.isValid(id) ? id : undefined;

        const assistantConfig = {
            enabled: Boolean(payload.enabled),
            provider
        };

        const settings = await CrmSettings.findOneAndUpdate(
            {},
            {
                $set: {
                    assistantConfig: assistantConfig,
                    updatedBy: updatedBy
                }
            },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );

        res.json({ ok: true, assistantConfig: settings.assistantConfig });
    } catch (error) {
        console.error('PATCH /api/admin/settings/assistant error:', error);
        res.status(500).json({ ok: false, message: 'No se pudo guardar la configuracion de Arturito.' });
    }
});
app.patch('/api/admin/settings/daily-summary', authenticateToken, requirePermission(PERMISSIONS.SETTINGS_WRITE), async (req, res) => {
    try {
        const settings = await getOrCreateCrmSettings();
        const current = settings.dailySummary?.toObject?.() || settings.dailySummary || {};
        const currentSections = current.sections || {};

        const nextDailySummary = {
            enabled: current.enabled ?? false,
            sendTime: current.sendTime || '08:00',
            recipients: Array.isArray(current.recipients) ? current.recipients : [],
            channel: current.channel || 'internal',
            sections: {
                newLeads: currentSections.newLeads ?? true,
                unansweredConversations: currentSections.unansweredConversations ?? true,
                dailySales: currentSections.dailySales ?? true,
                dueInstallments: currentSections.dueInstallments ?? true,
                openComplaints: currentSections.openComplaints ?? true,
                criticalAlerts: currentSections.criticalAlerts ?? true
            }
        };

        const { enabled, sendTime, recipients, channel, sections } = req.body || {};

        if (enabled !== undefined) nextDailySummary.enabled = Boolean(enabled);
        if (sendTime !== undefined) nextDailySummary.sendTime = String(sendTime);
        if (Array.isArray(recipients)) nextDailySummary.recipients = recipients.map(item => String(item).trim()).filter(Boolean);
        if (channel !== undefined) {
            if (!['internal', 'email', 'whatsapp'].includes(channel)) {
                return res.status(400).json({ message: 'Canal de resumen diario no valido.' });
            }
            nextDailySummary.channel = channel;
        }
        if (sections && typeof sections === 'object') {
            const allowedSections = ['newLeads', 'unansweredConversations', 'dailySales', 'dueInstallments', 'openComplaints', 'criticalAlerts'];
            for (const key of allowedSections) {
                if (sections[key] !== undefined) nextDailySummary.sections[key] = Boolean(sections[key]);
            }
        }

        settings.dailySummary = nextDailySummary;

        const id = req.user.userId || req.user.id;
        if (id && mongoose.Types.ObjectId.isValid(id)) {
            settings.updatedBy = id;
        } else {
            settings.updatedBy = undefined;
        }

        await settings.save();
        res.json(settings.dailySummary);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/settings/daily-summary/preview', authenticateToken, requirePermission(PERMISSIONS.SETTINGS_READ), async (req, res) => {
    try {
        const settings = await getOrCreateCrmSettings();
        const config = settings.dailySummary || {};
        const sections = config.sections || {
            newLeads: true, unansweredConversations: true, dailySales: true,
            dueInstallments: true, openComplaints: true, criticalAlerts: true
        };
        const metrics = await DailySummaryService.generateData(sections);
        const payload = DailySummaryService.formatToMarkdown(metrics, new Date());

        res.json({ payload, metrics });
    } catch (error) {
        console.error('Preview error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/jobs/daily-summary', async (req, res) => {
    try {
        // Authorization check: CRON_SECRET or Admin Auth
        const cronSecret = process.env.CRON_SECRET;
        const authHeader = req.headers.authorization;
        let authorized = false;

        if (cronSecret && req.headers['x-cron-secret'] === cronSecret) {
            authorized = true;
        } else if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.split(' ')[1];
            try {
                const decoded = await validateLoginSession(token);
                if (decoded && (decoded.role === 'admin' || decoded.role === 'owner')) {
                    authorized = true;
                }
            } catch (e) {}
        }

        if (!authorized) {
            return res.status(401).json({ message: 'No autorizado' });
        }

        await connectDB();
        const settings = await CrmSettings.findOne(); // getOrCreateCrmSettings requires auth context usually, but wait, settings are singleton
        let config = {};
        if (settings) {
            config = settings.dailySummary;
        }

        const result = await DailySummaryService.runJob(config);
        res.json(result);

    } catch (error) {
        console.error('Job endpoint error:', error);
        res.status(500).json({ message: error.message });
    }
});

app.get('/api/admin/backups/export', authenticateToken, async (req, res) => {
    if (req.user.role !== 'owner' && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Solo owner o admin pueden exportar backups' });
    }
    try {
        // Obtenemos un snapshot de las colecciones más críticas
        const clients = await Client.find().lean();
        const leads = await Lead.find().lean();
        const quotes = await Quote.find().lean();
        const sales = await Sale.find().lean();

        const backup = {
            metadata: {
                timestamp: new Date().toISOString(),
                generatedBy: req.user.userId,
                version: '1.0'
            },
            data: {
                clients,
                leads,
                quotes,
                sales
            }
        };

        await logAudit({ req, action: 'EXPORT', module: 'Backups', entityType: 'System', metadata: { type: 'Database Backup' }, strict: true });

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', 'attachment; filename=autosporting-backup-' + Date.now() + '.json');
        res.send(JSON.stringify(backup, null, 2));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- 2FA ENDPOINTS ---
app.get('/api/admin/2fa/status', authenticateToken, async (req, res) => {
    try {
        const user = await AdminUser.findById(req.user.id || req.user.userId);
        res.json({ active: !!user?.twoFactorEnabled });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/2fa/generate', authenticateToken, async (req, res) => {
    try {
        const user = await AdminUser.findById(req.user.userId);
        if (!user) return res.status(404).json({ message: 'User not found' });

        const secret = speakeasy.generateSecret({
            name: `AutoSporting (${user.email})`
        });

        // Enviar solo de forma temporal (no guardar en DB hasta verificar)
        const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

        res.json({
            secret: secret.base32,
            qrCode: qrCodeUrl
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/2fa/verify', authenticateToken, async (req, res) => {
    try {
        const { token, secret } = req.body;
        const user = await AdminUser.findById(req.user.userId);

        const verified = speakeasy.totp.verify({
            secret: secret,
            encoding: 'base32',
            token: token
        });

        if (verified) {
            try {
                user.twoFactorSecret = encryptData(secret);
            } catch (err) {
                return res.status(500).json({ message: 'No se puede habilitar 2FA sin TWO_FACTOR_ENCRYPTION_KEY configurada en producción.' });
            }

            user.twoFactorEnabled = true;

            // Generar códigos de recuperación
            const recoveryCodes = Array.from({length: 8}, () => crypto.randomBytes(4).toString('hex'));
            user.recoveryCodes = recoveryCodes.map(code => crypto.createHash('sha256').update(code).digest('hex'));

            await user.save();
            await logAudit({ req, action: 'UPDATE', module: 'Security', entityType: 'AdminUser', entityId: user._id, metadata: { action: '2FA Enabled' }, strict: true });

            res.json({
                message: '2FA activado correctamente',
                recoveryCodes // Only shown once
            });
        } else {
            res.status(400).json({ message: 'Código inválido' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/2fa/disable', authenticateToken, async (req, res) => {
    try {
        const { token } = req.body;
        const user = await AdminUser.findById(req.user.userId);

        if (!user.twoFactorEnabled) return res.status(400).json({ message: '2FA no está activo' });

        const secret = decryptData(user.twoFactorSecret);
        if (!secret) {
            return res.status(500).json({ message: 'El secreto 2FA está corrupto o la clave de cifrado ha cambiado. Contacte a un administrador para restablecer su 2FA.' });
        }

        // Verificar token actual para desactivar
        const verified = speakeasy.totp.verify({
            secret: secret,
            encoding: 'base32',
            token: token
        });

        if (!verified) return res.status(400).json({ message: 'Código inválido' });

        user.twoFactorEnabled = false;
        user.twoFactorSecret = null;
        user.recoveryCodes = [];
        await user.save();

        await logAudit({ req, action: 'UPDATE', module: 'Security', entityType: 'AdminUser', entityId: user._id, metadata: { action: '2FA Disabled' }, strict: true });

        res.json({ message: '2FA desactivado' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- WHATSAPP WEBHOOKS ---
app.get('/api/webhooks/whatsapp', (req, res) => {
    const verify_token = process.env.WHATSAPP_VERIFY_TOKEN || 'autosporting_webhook_token';
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode && token) {
        if (mode === 'subscribe' && token === verify_token) {
            console.log('WEBHOOK_VERIFIED');
            res.status(200).send(challenge);
        } else {
            res.sendStatus(403);
        }
    } else {
        res.sendStatus(400);
    }
});

app.post('/api/webhooks/whatsapp', async (req, res) => {
    try {
        await connectDB();
        const body = req.body;

        // Validacion de firma (si hay APP_SECRET)
        if (process.env.WHATSAPP_APP_SECRET) {
            const signature = req.headers['x-hub-signature-256'];
            if (!signature) {
                if (process.env.NODE_ENV === 'production') return res.sendStatus(401);
                console.warn('Falta firma x-hub-signature-256 en webhook de WhatsApp');
            } else if (req.rawBody) {
                const hmac = crypto.createHmac('sha256', process.env.WHATSAPP_APP_SECRET);
                const digest = 'sha256=' + hmac.update(req.rawBody).digest('hex');
                if (signature !== digest) {
                    console.error('Firma de Webhook de WhatsApp invalida');
                    return res.sendStatus(401);
                }
            }
        }

        if (body.object === 'whatsapp_business_account') {
            for (const entry of body.entry) {
                for (const change of entry.changes) {
                    const value = change.value;

                    // Manejo de statuses
                    if (value.statuses && value.statuses.length > 0) {
                        for (const status of value.statuses) {
                            let updates = { deliveryStatus: status.status };
                            if (status.status === 'failed' && status.errors) {
                                updates.errorMessage = JSON.stringify(status.errors);
                            }
                            await CommunicationLog.updateOne(
                                { externalId: status.id },
                                { $set: updates }
                            );
                        }
                    }

                    // Manejo de mensajes entrantes
                    if (value.messages && value.messages.length > 0) {
                        for (const msg of value.messages) {
                            const from = msg.from;
                            const text = msg.text?.body || '';
                            const messageId = msg.id;

                            // Normalizacion simple para busqueda local
                            let searchPhone = WhatsAppAdapter.formatPhoneNumber(from) || from;

                            let entityType = null;
                            let entityId = null;

                            let client = await Client.findOne({ phone: new RegExp(searchPhone, 'i') });
                            if (client) {
                                entityType = 'client';
                                entityId = client._id;
                            } else {
                                let lead = await Lead.findOne({ phone: new RegExp(searchPhone, 'i') });
                                if (lead) {
                                    entityType = 'lead';
                                    entityId = lead._id;
                                }
                            }

                            if (!entityId) {
                                // Crear Lead automatico
                                let contactName = 'Contacto WhatsApp';
                                if (value.contacts && value.contacts.length > 0) {
                                    const c = value.contacts.find(c => c.wa_id === from);
                                    if (c && c.profile?.name) contactName = c.profile.name;
                                }

                                let automaticAssignment = null;
                                try {
                                    automaticAssignment = await getNextLeadAssignee({
                                        source: 'whatsapp',
                                        sourceDetail: 'unknown'
                                    });
                                } catch (routingError) {
                                    console.error('WhatsApp lead routing failed:', routingError.message);
                                }

                                const newLead = new Lead({
                                    firstName: contactName,
                                    name: contactName,
                                    phone: searchPhone,
                                    source: 'whatsapp',
                                    sourceDetail: 'unknown',
                                    crmStatus: 'nuevo',
                                    assignedTo: automaticAssignment?.user?._id || null,
                                    assignedAt: automaticAssignment?.assignedAt || null,
                                    leadAuditLog: automaticAssignment?.user ? [{
                                        action: 'ASIGNACION_AUTOMATICA',
                                        field: 'assignedTo',
                                        newValue: automaticAssignment.user._id,
                                        details: `Round-robin ${automaticAssignment.channelKey}: ${automaticAssignment.user.name || automaticAssignment.user.email}`,
                                        user: 'Sistema',
                                        source: 'WHATSAPP_WEBHOOK'
                                    }] : []
                                });
                                await newLead.save();
                                entityType = 'lead';
                                entityId = newLead._id;
                            }

                            const intention = await ArturitoService.classifyMessage(text);
                            const intentionTag = intention ? `\n[Intención: ${intention}]` : `\n[Intención: sin_clasificar]`;

                            if (intention === 'compra' || intention === 'financiacion' || intention === 'permuta') {
                                if (entityType === 'lead') {
                                    await Lead.updateOne({ _id: entityId }, { $set: { priority: 'alta' } });
                                }
                            }

                            const configuredSystemUserId = process.env.SYSTEM_USER_ID;
                            let createdBy = null;
                            if (configuredSystemUserId && mongoose.Types.ObjectId.isValid(configuredSystemUserId)) {
                                const systemUser = await AdminUser.findById(configuredSystemUserId).select('_id').lean();
                                if (systemUser) createdBy = systemUser._id;
                            }
                            if (!createdBy) {
                                const fallbackUser = await AdminUser.findOne({ role: 'owner', active: { $ne: false } }).select('_id').lean()
                                    || await AdminUser.findOne({ active: { $ne: false } }).select('_id').lean();
                                createdBy = fallbackUser?._id;
                            }

                            if (!createdBy) {
                                continue; // Imposible cumplir createdBy
                            }

                            const newLog = new CommunicationLog({
                                entityType: entityType,
                                entityId: entityId,
                                channel: 'whatsapp',
                                direction: 'inbound',
                                contactDate: new Date(),
                                title: `Mensaje de WhatsApp entrante`,
                                createdBy,
                                notes: text + intentionTag,
                                externalId: messageId,
                                deliveryStatus: 'delivered'
                            });

                            if (entityType === 'client') newLog.clientId = entityId;
                            if (entityType === 'lead') newLog.leadId = entityId;

                            await newLog.save();
                        }
                    }
                }
            }
            res.status(200).send('EVENT_RECEIVED');
        } else {
            res.sendStatus(404);
        }
    } catch (err) {
        console.error("WhatsApp Webhook Error", err.message); // No se hace console.log(body) por seguridad
        res.status(200).send('ERROR_HANDLED_SAFELY'); // Fast 200, no romper Meta
    }
});

// --- EMAILS ENDPOINTS ---
app.post('/api/admin/emails/send', authenticateToken, requirePermission(PERMISSIONS.CORREOS_WRITE), async (req, res) => {
    try {
        const { to, subject, html, clientId, leadId, attachments } = req.body;

        if (!clientId && !leadId) {
            return res.status(400).json({ message: 'Se requiere un clientId o leadId para enviar un correo y registrarlo correctamente.' });
        }

        const entityType = clientId ? 'client' : 'lead';
        const entityId = clientId || leadId;
        const createdBy = req.user.userId || req.user.id;

        let validAttachments = [];
        if (attachments && Array.isArray(attachments)) {
            for (const file of attachments) {
                const sizeEstimate = file.content ? file.content.length * 0.75 : 0;
                if (sizeEstimate > 5 * 1024 * 1024) {
                    return res.status(400).json({ message: `El archivo ${file.filename} excede 5MB permitidos.` });
                }

                const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
                if (!allowedTypes.includes(file.contentType)) {
                    return res.status(400).json({ message: `El tipo de archivo ${file.contentType} no esta permitido.` });
                }

                const safeName = file.filename.replace(/[^a-zA-Z0-9.-]/g, '_');

                validAttachments.push({
                    filename: safeName,
                    content: Buffer.from(file.content.split('base64,').pop() || file.content, 'base64'),
                    contentType: file.contentType
                });
            }
        }

        const info = await EmailAdapter.sendEmail(to, subject, html, validAttachments);

        const log = new CommunicationLog({
            entityType,
            entityId,
            clientId,
            leadId,
            createdBy,
            channel: 'email',
            direction: 'outbound',
            title: `Correo: ${subject}`,
            contactDate: new Date(),
            notes: `Asunto: ${subject}\n\n${html.replace(/<[^>]+>/g, ' ')}`, // Clean HTML for notes
            deliveryStatus: 'sent',
            externalId: info.messageId
        });
        await log.save();

        res.json({ message: 'Correo enviado correctamente', messageId: info.messageId });
    } catch (err) {
        const { clientId, leadId, subject } = req.body;
        const createdBy = req.user?.userId || req.user?.id;

        if ((clientId || leadId) && createdBy) {
            try {
                const entityType = clientId ? 'client' : 'lead';
                const entityId = clientId || leadId;

                const log = new CommunicationLog({
                    entityType,
                    entityId,
                    clientId,
                    leadId,
                    createdBy,
                    channel: 'email',
                    direction: 'outbound',
                    title: `Correo Fallido: ${subject || 'Sin asunto'}`,
                    contactDate: new Date(),
                    notes: `Fallo al enviar Asunto: ${subject}`,
                    deliveryStatus: 'failed',
                    errorMessage: err.message
                });
                await log.save();
            } catch (logErr) {
                console.error("Fallo al guardar log de error de email:", logErr);
            }
        }

        res.status(500).json({ message: err.message });
    }
});

// --- COMPANY ROUTE ---
app.get('/api/admin/company/subscription-summary', authenticateToken, requirePermission(PERMISSIONS.SETTINGS_READ), async (req, res) => {
    try {
        res.json({
            enabled: false,
            subscriptionExpiresAt: null,
            daysLeft: null,
            paymentEmail: null,
            planLabel: null
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- EMAIL CONFIG (OAUTH MOCK) ---
app.get('/api/admin/email/oauth-config', authenticateToken, requirePermission(PERMISSIONS.CORREOS_READ), async (req, res) => {
    try {
        await connectDB();
        let settings = await CrmSettings.findOne({});
        if (!settings) settings = new CrmSettings();
        const config = settings.emailConfig ? settings.emailConfig.toObject() : { provider: 'smtp', status: 'disconnected' };
        if (config) {
            delete config.clientSecret;
        }
        res.json(config);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/email/oauth-config', authenticateToken, requirePermission(PERMISSIONS.CORREOS_WRITE), async (req, res) => {
    try {
        const { clientId, clientSecret } = req.body;
        if (!clientId || !clientSecret) return res.status(400).json({ message: "Client ID y Client Secret requeridos" });

        await connectDB();
        let settings = await CrmSettings.findOne({});
        if (!settings) settings = new CrmSettings();

        settings.emailConfig = {
            provider: 'gmail-oauth',
            clientId,
            clientSecret,
            connectedBy: req.user.username || req.user.name || req.user.email,
            connectedAt: new Date(),
            status: 'connected'
        };
        await settings.save();

        await logAudit({
            req,
            action: 'EMAIL_OAUTH_CONFIG_UPDATE',
            module: 'correos',
            entityType: 'CrmSettings',
            entityId: settings._id.toString(),
            description: `Configuración de Google OAuth actualizada por ${req.user.username || 'sistema'}. Client ID: ${clientId}`
        });

        const config = settings.emailConfig.toObject();
        delete config.clientSecret;
        res.json(config);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.delete('/api/admin/email/oauth-config', authenticateToken, requirePermission(PERMISSIONS.CORREOS_WRITE), async (req, res) => {
    try {
        await connectDB();
        let settings = await CrmSettings.findOne({});
        if (!settings) settings = new CrmSettings();

        settings.emailConfig = {
            provider: 'smtp',
            clientId: "",
            clientSecret: "",
            connectedBy: "",
            connectedAt: null,
            status: 'disconnected'
        };
        await settings.save();

        await logAudit({
            req,
            action: 'EMAIL_OAUTH_CONFIG_DISCONNECT',
            module: 'correos',
            entityType: 'CrmSettings',
            entityId: settings._id.toString(),
            description: `Google OAuth desconectado por ${req.user.username || 'sistema'}.`
        });

        res.json({ message: 'Configuración borrada', emailConfig: { provider: 'smtp', status: 'disconnected' } });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- MI ESPACIO (PERSONAL ASSETS) ROUTES ---

app.get('/api/admin/my-space/assets', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const assets = await PersonalAsset.find({ userId: req.user.id, status: 'activo' }).sort({ createdAt: -1 }).lean();
        res.json(assets);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/my-space/assets', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const assetData = {
            ...req.body,
            userId: req.user.id,
            createdByUsername: req.user.username || req.user.name || req.user.email
        };
        const asset = new PersonalAsset(assetData);
        await asset.save();
        res.status(201).json(asset);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.patch('/api/admin/my-space/assets/:id', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const asset = await PersonalAsset.findOne({ _id: req.params.id, userId: req.user.id });
        if (!asset) return res.status(404).json({ message: 'Asset not found or unauthorized' });

        Object.assign(asset, req.body, { userId: req.user.id }); // force userId to stay the same
        await asset.save();
        res.json(asset);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.delete('/api/admin/my-space/assets/:id', authenticateToken, async (req, res) => {
    try {
        await connectDB();
        const asset = await PersonalAsset.findOne({ _id: req.params.id, userId: req.user.id });
        if (!asset) return res.status(404).json({ message: 'Asset not found or unauthorized' });

        asset.status = 'borrado';
        await asset.save();
        res.json({ message: 'Asset deleted logically', id: asset._id });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// --- RECLAMOS (COMPLAINTS) ROUTES ---
const complaintSaleFields = 'clientId vehicleId saleDate operationNumber';
const complaintSaleDetails = [
    { path: 'clientId', select: 'fullName firstName lastName phone' },
    { path: 'vehicleId', select: 'brand name model year plateOrVin' }
];
const complaintSalePopulation = user => ({
    path: 'saleId',
    match: sellerScope(user),
    select: complaintSaleFields,
    populate: complaintSaleDetails
});

const complaintSaleFilter = user => ({
    ...sellerScope(user),
    status: { $ne: 'borrador' }
});

async function validateComplaintSale(saleId, user) {
    return typeof saleId === 'string' && /^[a-f\d]{24}$/i.test(saleId)
        && await Sale.exists({ ...complaintSaleFilter(user), _id: saleId });
}

app.get('/api/admin/reclamos/ventas', authenticateToken, requirePermission(PERMISSIONS.RECLAMOS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const term = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
        const clientIdParam = typeof req.query.clientId === 'string' ? req.query.clientId.trim() : '';
        const filter = complaintSaleFilter(req.user);
        if (clientIdParam && /^[a-f\d]{24}$/i.test(clientIdParam)) {
            filter.clientId = clientIdParam;
        }
        if (term) {
            const regex = new RegExp(escapeRegex(term), 'i');
            const [clientIds, carIds] = await Promise.all([
                Client.find({ $or: [{ fullName: regex }, { firstName: regex }, { lastName: regex }] }).distinct('_id'),
                Car.find({ $or: [{ plateOrVin: regex }, { brand: regex }, { name: regex }, { model: regex }] }).distinct('_id')
            ]);
            filter.$or = [
                { clientId: { $in: clientIds } },
                { vehicleId: { $in: carIds } },
                { operationNumber: regex }
            ];
            if (/^[a-f\d]{24}$/i.test(term)) filter.$or.push({ _id: term });
        }
        const sales = await Sale.find(filter)
            .select(complaintSaleFields)
            .populate(complaintSaleDetails)
            .sort({ saleDate: -1, _id: -1 })
            .limit(25)
            .lean();
        res.json(sales);
    } catch {
        res.status(500).json({ message: 'No se pudieron cargar las ventas.' });
    }
});

app.get('/api/admin/reclamos', authenticateToken, requirePermission(PERMISSIONS.RECLAMOS_READ), async (req, res) => {
    try {
        await connectDB();
        const { status, priority, assignedTo } = req.query;
        let query = {};
        if (status) query.status = status;
        if (priority) query.priority = priority;
        if (assignedTo) query.assignedTo = assignedTo;

        const reclamos = await Complaint.find(query)
            .populate('assignedTo', 'name email')
            .populate('createdBy', 'name email')
            .populate('client', 'fullName firstName lastName phone email')
            .populate(complaintSalePopulation(req.user))
            .sort({ createdAt: -1 })
            .lean();

        res.json(reclamos);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/api/admin/reclamos', authenticateToken, requirePermission(PERMISSIONS.RECLAMOS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const { title, description, status = 'abierto', priority, assignedTo, client, phone, reference, type, sla, saleId } = req.body;

        if (!title || title.trim() === '') {
            return res.status(400).json({ message: 'El título del reclamo es obligatorio.' });
        }
        if (!description || description.trim() === '') {
            return res.status(400).json({ message: 'La descripción del reclamo es obligatoria.' });
        }
        const validPriorities = ['low', 'medium', 'high', 'urgent'];
        if (priority && !validPriorities.includes(priority)) {
            return res.status(400).json({ message: 'La prioridad seleccionada no es válida.' });
        }

        if (saleId != null && saleId !== '' && !await validateComplaintSale(saleId, req.user)) {
            return res.status(400).json({ message: 'La venta seleccionada no está disponible.' });
        }

        if (!['abierto', 'en_curso', 'cerrado'].includes(status)) {
            return res.status(400).json({ message: 'El estado seleccionado no es válido.' });
        }

        const newComplaint = new Complaint({
            title,
            description,
            status,
            priority: priority || 'medium',
            assignedTo: assignedTo || null,
            client: client || null,
            saleId: saleId || null,
            phone,
            reference,
            type: type || 'Otro',
            sla,
            createdBy: req.user.userId || req.user.id
        });
        await newComplaint.save();
        res.status(201).json(newComplaint);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.patch('/api/admin/reclamos/:id', authenticateToken, requirePermission(PERMISSIONS.RECLAMOS_WRITE), async (req, res) => {
    try {
        await connectDB();
        const reclamo = await Complaint.findById(req.params.id);
        if (!reclamo) return res.status(404).json({ message: 'Reclamo no encontrado' });

        const { title, description, status, priority, assignedTo, newNote, phone, reference, type, sla, client, saleId } = req.body;

        if (saleId != null && saleId !== '' && !await validateComplaintSale(saleId, req.user)) {
            return res.status(400).json({ message: 'La venta seleccionada no está disponible.' });
        }

        if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
            return res.status(400).json({ message: 'El título del reclamo es obligatorio.' });
        }
        if (description !== undefined && (typeof description !== 'string' || !description.trim())) {
            return res.status(400).json({ message: 'La descripción del reclamo es obligatoria.' });
        }

        if (title !== undefined) reclamo.title = title.trim();
        if (description !== undefined) reclamo.description = description.trim();
        if (saleId !== undefined) reclamo.saleId = saleId || null;
        if (status) reclamo.status = status;
        if (priority) reclamo.priority = priority;
        if (assignedTo !== undefined) reclamo.assignedTo = assignedTo || null;
        if (phone !== undefined) reclamo.phone = phone;
        if (reference !== undefined) reclamo.reference = reference;
        if (type !== undefined) reclamo.type = type;
        if (sla !== undefined) reclamo.sla = sla;
        if (client !== undefined) reclamo.client = client || null;

        if (newNote && newNote.trim() !== '') {
            reclamo.notes.push({
                text: newNote.trim(),
                author: req.user.userId || req.user.id
            });
        }

        reclamo.updatedBy = req.user.userId || req.user.id;
        await reclamo.save();

        const updatedReclamo = await Complaint.findById(reclamo._id)
            .populate('assignedTo', 'name email')
            .populate('createdBy', 'name email')
            .populate('client', 'fullName firstName lastName phone email')
            .populate(complaintSalePopulation(req.user))
            .populate('notes.author', 'name email');

        res.json(updatedReclamo);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error("Global Error Handler (Timestamp: " + new Date().toISOString() + ")");
    console.dir(err, { depth: null, colors: true });

    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.message === 'Unexpected field') {
            return res.status(400).json({
                message: `Upload Error: ${err.message}. (Field: ${err.field || 'unknown'})`,
                detail: 'Make sure the field name is "images" and you are not uploading more than 20 files.'
            });
        }
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
                message: 'Las imágenes son demasiado pesadas. Comprimilas o subilas en tandas.'
            });
        }
        return res.status(400).json({ message: `Multer Error: ${err.message}`, detail: err });
    }
    if (err.message === 'Invalid image file') {
        return res.status(400).json({ message: 'Invalid file format. Only images (jpg, png, jpeg, webp) are allowed.' });
    }
    if (err) {
        return res.status(500).json({ message: err.message || 'Internal Server Error', error: err.toString() });
    }
    next();
});

// --- DAILY SUMMARY SCHEDULER ---
if (process.env.ENABLE_DAILY_SUMMARY_SCHEDULER === 'true') {
    console.log('[DailySummary] Scheduler enabled. Checking every 60s...');
    setInterval(async () => {
        try {
            await connectDB();
            const settings = await CrmSettings.findOne();
            if (!settings || !settings.dailySummary || !settings.dailySummary.enabled) return;

            const config = settings.dailySummary;
            const targetTime = config.sendTime || '08:00';

            // Format current time in local timezone (HH:MM)
            const localTime = new Date().toLocaleTimeString('en-GB', {
                timeZone: process.env.DAILY_SUMMARY_TIMEZONE || 'America/Argentina/Buenos_Aires',
                hour: '2-digit',
                minute: '2-digit'
            });

            if (localTime === targetTime) {
                console.log(`[DailySummary] Time match (${localTime}). Triggering job...`);
                await DailySummaryService.runJob(config);
            }
        } catch (error) {
            console.error('[DailySummary] Scheduler Error:', error);
        }
    }, 60000); // Check every minute
}





// ==========================================
// WORKSHOP MODULE ROUTES (FASE 2)
// ==========================================

const workshopStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'autosporting-workshop',
        allowedFormats: ['jpg', 'png', 'jpeg', 'webp']
    },
});

const uploadWorkshop = multer({
    storage: workshopStorage,
    fileFilter: (req, file, cb) => {
        const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (allowedMimeTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('LIMIT_UNEXPECTED_FILE'), false);
        }
    },
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 12
    }
});

const cleanupWorkshopUploads = async (files) => {
    if (!files || files.length === 0) return;
    try {
        const publicIds = files.map(f => f.filename);
        for (const id of publicIds) {
            await cloudinary.uploader.destroy(id);
        }
    } catch (err) {
        console.error('[Workshop] Failed to cleanup cloudinary files:', err.message);
    }
};

class ValidationError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const uploadOrPass = (req, res, next) => {
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('application/json')) {
        return next();
    }
    if (contentType.includes('multipart/form-data')) {
        return uploadWorkshop.array('photos', 12)(req, res, async (err) => {
            if (err) {
                if (req.files && req.files.length > 0) {
                    await cleanupWorkshopUploads(req.files);
                    req.files = [];
                }
                let friendlyMessage = 'Error en el procesamiento de imágenes de taller.';
                if (err.message === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_UNEXPECTED_FILE') {
                    friendlyMessage = 'Solo se permiten imágenes (JPEG, PNG, WEBP).';
                } else if (err.code === 'LIMIT_FILE_SIZE') {
                    friendlyMessage = 'El tamaño del archivo no puede superar los 5MB.';
                } else if (err.code === 'LIMIT_FILE_COUNT') {
                    friendlyMessage = 'No se permiten más de 12 fotos.';
                }
                return res.status(400).json({ message: friendlyMessage });
            }
            next();
        });
    }
    return res.status(415).json({ message: 'Content-Type no soportado. Debe ser application/json o multipart/form-data.' });
};

const parseChecklist = (val) => {
    if (val === undefined || val === null) return [];
    if (Array.isArray(val)) return val.map(String);
    if (typeof val === 'string') {
        try {
            const parsed = JSON.parse(val);
            if (Array.isArray(parsed)) return parsed.map(String);
            throw new Error('Checklist must be an array');
        } catch (e) {
            throw new Error('checklist tiene un formato JSON inválido.');
        }
    }
    throw new Error('El campo checklist debe ser un array de strings o un string JSON válido');
};

// ---------------- PROVIDERS ----------------

const validateProviderData = (data, isUpdate = false) => {
    const { name, specialties, contacts, acceptedCurrencies, active } = data;

    if (!isUpdate || name !== undefined) {
        if (!name || typeof name !== 'string' || !name.trim()) {
            throw new ValidationError(400, 'El nombre es obligatorio y debe ser un texto no vacío.');
        }
    }

    if (specialties !== undefined) {
        if (!Array.isArray(specialties) || !specialties.every(s => typeof s === 'string')) {
            throw new ValidationError(400, 'Specialties debe ser un array de strings.');
        }
    }

    if (contacts !== undefined) {
        if (!Array.isArray(contacts)) {
            throw new ValidationError(400, 'Contacts debe ser un array de objetos.');
        }
        for (const contact of contacts) {
            if (typeof contact !== 'object' || contact === null) {
                throw new ValidationError(400, 'Cada contacto debe ser un objeto.');
            }
            const { name: cName, phone, email, role } = contact;
            if (cName !== undefined && cName !== null && typeof cName !== 'string') {
                throw new ValidationError(400, 'El nombre del contacto debe ser un texto.');
            }
            if (phone !== undefined && phone !== null && typeof phone !== 'string') {
                throw new ValidationError(400, 'El teléfono del contacto debe ser un texto.');
            }
            if (email !== undefined && email !== null && typeof email !== 'string') {
                throw new ValidationError(400, 'El email del contacto debe ser un texto.');
            }
            if (role !== undefined && role !== null && typeof role !== 'string') {
                throw new ValidationError(400, 'El rol del contacto debe ser un texto.');
            }
        }
    }

    if (acceptedCurrencies !== undefined) {
        if (!Array.isArray(acceptedCurrencies) || !acceptedCurrencies.every(c => ['ARS', 'USD'].includes(c))) {
            throw new ValidationError(400, 'AcceptedCurrencies debe ser un array con los valores "ARS" o "USD".');
        }
    }

    if (active !== undefined && typeof active !== 'boolean') {
        throw new ValidationError(400, 'El campo active debe ser un booleano.');
    }
};

app.get('/api/admin/workshop/providers', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        const { active, search, specialty, page = 1, limit = 100 } = req.query;

        const query = {};
        if (active !== undefined) query.active = active === 'true';
        if (specialty) query.specialties = specialty;
        if (search) {
            const regex = new RegExp(escapeRegex(search), 'i');
            query.$or = [
                { name: regex },
                { businessName: regex },
                { cuit: regex }
            ];
        }

        const limitNum = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 100);
        const pageNum = Math.max(parseInt(page, 10) || 1, 1);
        const skip = (pageNum - 1) * limitNum;

        const providers = await WorkshopProvider.find(query)
            .sort({ name: 1 })
            .skip(skip)
            .limit(limitNum)
            .lean();

        const total = await WorkshopProvider.countDocuments(query);

        res.json({
            data: providers.map(p => toWorkshopProviderDto(p, req.user)),
            total,
            page: pageNum,
            pages: Math.ceil(total / limitNum)
        });
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.get('/api/admin/workshop/providers/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'ID inválido' });
        }
        const provider = await WorkshopProvider.findById(req.params.id).lean();
        if (!provider) {
            return res.status(404).json({ message: 'Proveedor no encontrado' });
        }
        res.json(toWorkshopProviderDto(provider, req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/providers', authenticateToken, requirePermission(PERMISSIONS.TALLER_ADMIN), async (req, res) => {
    try {
        try {
            validateProviderData(req.body, false);
        } catch (e) {
            return res.status(400).json({ message: e.message });
        }

        const { name, businessName, cuit, specialties, contacts, paymentConditions, acceptedCurrencies, defaultWarranty, notes } = req.body;

        const provider = new WorkshopProvider({
            name, businessName, cuit, specialties, contacts, paymentConditions, acceptedCurrencies, defaultWarranty, notes
        });

        await provider.save();

        await logAudit({
            req,
            action: 'PROVEEDOR_CREADO',
            module: 'taller',
            entityType: 'WorkshopProvider',
            entityId: provider._id,
            entityLabel: provider.name,
            description: `Proveedor creado: ${provider.name}`,
            strict: false
        });

        res.status(201).json(toWorkshopProviderDto(provider.toObject(), req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.patch('/api/admin/workshop/providers/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_ADMIN), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        try {
            validateProviderData(req.body, true);
        } catch (e) {
            return res.status(400).json({ message: e.message });
        }

        const provider = await WorkshopProvider.findById(req.params.id);
        if (!provider) return res.status(404).json({ message: 'Proveedor no encontrado' });

        const allowedFields = ['name', 'businessName', 'cuit', 'specialties', 'contacts', 'paymentConditions', 'acceptedCurrencies', 'defaultWarranty', 'notes', 'active'];
        let deactivated = false;

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                if (field === 'active' && req.body.active === false && provider.active === true) {
                    deactivated = true;
                }
                provider[field] = req.body[field];
            }
        }

        await provider.save();

        await logAudit({
            req,
            action: deactivated ? 'PROVEEDOR_DESACTIVADO' : 'PROVEEDOR_MODIFICADO',
            module: 'taller',
            entityType: 'WorkshopProvider',
            entityId: provider._id,
            entityLabel: provider.name,
            description: `Proveedor modificado: ${provider.name}`,
            strict: deactivated
        });

        res.json(toWorkshopProviderDto(provider.toObject(), req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

// ---------------- VEHICLES ----------------

app.get('/api/admin/workshop/vehicles', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        const { plate, clientId, brand, model, page = 1, limit = 100 } = req.query;

        const query = {};
        if (plate) query.plate = new RegExp(escapeRegex(plate), 'i');
        if (clientId) {
            if (!mongoose.Types.ObjectId.isValid(clientId)) {
                return res.status(400).json({ message: 'El parámetro clientId es inválido' });
            }
            query.clientId = clientId;
        }
        if (brand) query.brand = new RegExp(escapeRegex(brand), 'i');
        if (model) query.model = new RegExp(escapeRegex(model), 'i');

        const limitNum = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 100);
        const pageNum = Math.max(parseInt(page, 10) || 1, 1);
        const skip = (pageNum - 1) * limitNum;

        const vehicles = await CustomerVehicle.find(query)
            .populate('clientId', 'name lastName email phone dni')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean();

        const total = await CustomerVehicle.countDocuments(query);

        res.json({
            data: vehicles.map(toCustomerVehicleDto),
            total,
            page: pageNum,
            pages: Math.ceil(total / limitNum)
        });
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.get('/api/admin/workshop/vehicles/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });
        const vehicle = await CustomerVehicle.findById(req.params.id)
            .populate('clientId', 'name lastName email phone dni')
            .lean();
        if (!vehicle) return res.status(404).json({ message: 'Vehículo no encontrado' });
        res.json(toCustomerVehicleDto(vehicle));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/vehicles', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        const { clientId, brand, model, version, year, plate, vin, color, km } = req.body;

        if (!clientId || !mongoose.Types.ObjectId.isValid(clientId)) return res.status(400).json({ message: 'Cliente válido es obligatorio' });

        const client = await Client.findById(clientId).lean();
        if (!client) return res.status(404).json({ message: 'Cliente no encontrado' });

        const vehicle = new CustomerVehicle({
            clientId, brand, model, version, year, plate, vin, color, km, ownersHistory: []
        });

        await vehicle.save();

        await logAudit({
            req,
            action: 'VEHICULO_CLIENTE_CREADO',
            module: 'taller',
            entityType: 'CustomerVehicle',
            entityId: vehicle._id,
            entityLabel: vehicle.plate,
            description: `Vehículo creado: ${vehicle.plate}`
        });

        res.status(201).json(toCustomerVehicleDto(vehicle.toObject()));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.patch('/api/admin/workshop/vehicles/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const vehicle = await CustomerVehicle.findById(req.params.id);
        if (!vehicle) return res.status(404).json({ message: 'Vehículo no encontrado' });

        const allowedFields = ['brand', 'model', 'version', 'year', 'vin', 'color', 'km', 'active'];

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                vehicle[field] = req.body[field];
            }
        }

        await vehicle.save();

        await logAudit({
            req,
            action: 'VEHICULO_CLIENTE_MODIFICADO',
            module: 'taller',
            entityType: 'CustomerVehicle',
            entityId: vehicle._id,
            entityLabel: vehicle.plate,
            description: `Vehículo modificado: ${vehicle.plate}`
        });

        res.json(toCustomerVehicleDto(vehicle.toObject()));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/vehicles/:id/transfer', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID de vehículo inválido' });

        const { newClientId } = req.body;
        if (!newClientId || !mongoose.Types.ObjectId.isValid(newClientId)) {
            return res.status(400).json({ message: 'ID de cliente nuevo inválido' });
        }

        const newClient = await Client.findById(newClientId).lean();
        if (!newClient) return res.status(404).json({ message: 'Cliente nuevo no encontrado' });

        const vehicle = await CustomerVehicle.findById(req.params.id);
        if (!vehicle) return res.status(404).json({ message: 'Vehículo no encontrado' });

        if (vehicle.clientId.toString() === newClientId) {
            return res.status(400).json({ message: 'El cliente ya es el propietario actual' });
        }

        const oldClientId = vehicle.clientId;

        const updatedVehicle = await CustomerVehicle.findOneAndUpdate(
            { _id: vehicle._id, clientId: oldClientId },
            {
                $set: { clientId: newClientId },
                $push: { ownersHistory: { clientId: oldClientId, date: new Date() } }
            },
            { new: true, runValidators: true }
        );

        if (!updatedVehicle) {
            const currentVehicle = await CustomerVehicle.findById(req.params.id);
            if (!currentVehicle) {
                return res.status(404).json({ message: 'Vehículo no encontrado' });
            }
            if (currentVehicle.clientId.toString() === newClientId) {
                return res.json(toCustomerVehicleDto(currentVehicle.toObject()));
            }
            return res.status(409).json({ message: 'Conflicto: el propietario del vehículo cambió concurrentemente.' });
        }

        await logAudit({
            req,
            action: 'VEHICULO_CLIENTE_TRANSFERIDO',
            module: 'taller',
            entityType: 'CustomerVehicle',
            entityId: updatedVehicle._id,
            entityLabel: updatedVehicle.plate,
            description: `Vehículo ${updatedVehicle.plate} transferido a nuevo dueño`,
            strict: true
        });

        res.json(toCustomerVehicleDto(updatedVehicle.toObject()));
    } catch (err) {
        handleMongoError(err, res);
    }
});

// ---------------- ORDERS ----------------

const validateAdminUser = async (userId, fieldName) => {
    if (userId === undefined || userId === null || userId === '' || userId === 'null') return;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
        throw new ValidationError(400, `El campo ${fieldName} debe ser un ID de usuario válido.`);
    }
    const adminUser = await AdminUser.findById(userId).lean();
    if (!adminUser) {
        throw new ValidationError(400, `El usuario especificado en ${fieldName} no existe.`);
    }
    if (adminUser.active !== true) {
        throw new ValidationError(400, `El usuario especificado en ${fieldName} no está activo.`);
    }
};

app.get('/api/admin/workshop/orders', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        const { status, clientId, providerId, page = 1, limit = 100 } = req.query;

        const query = {};
        if (status) {
            const ORDER_STATUSES = [
                'ingresado', 'cotizando', 'esperando_aprobacion', 'aprobado',
                'enviado_proveedor', 'en_trabajo', 'terminado_proveedor',
                'recibido', 'listo', 'entregado', 'cancelado', 'en_garantia'
            ];
            if (!ORDER_STATUSES.includes(status)) {
                return res.status(400).json({ message: 'El parámetro status es inválido' });
            }
            query.status = status;
        }
        if (clientId) {
            if (!mongoose.Types.ObjectId.isValid(clientId)) {
                return res.status(400).json({ message: 'El parámetro clientId es inválido' });
            }
            query.clientId = clientId;
        }
        if (providerId) {
            if (!mongoose.Types.ObjectId.isValid(providerId)) {
                return res.status(400).json({ message: 'El parámetro providerId es inválido' });
            }
            query.providerId = providerId;
        }

        const limitNum = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 100);
        const pageNum = Math.max(parseInt(page, 10) || 1, 1);
        const skip = (pageNum - 1) * limitNum;

        const orders = await WorkshopOrder.find(query)
            .populate('clientId', 'name lastName email phone dni')
            .populate('providerId', 'name businessName')
            .populate('assignedTo', 'name email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean();

        const total = await WorkshopOrder.countDocuments(query);

        res.json({
            data: orders.map(o => toWorkshopOrderDto(o, req.user)),
            total,
            page: pageNum,
            pages: Math.ceil(total / limitNum)
        });
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.get('/api/admin/workshop/orders/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });
        const order = await WorkshopOrder.findById(req.params.id)
            .populate('clientId', 'name lastName email phone dni')
            .populate('providerId', 'name businessName')
            .populate('assignedTo', 'name email')
            .lean();
        if (!order) return res.status(404).json({ message: 'Orden no encontrada' });
        res.json(toWorkshopOrderDto(order, req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/orders', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), uploadOrPass, async (req, res) => {
    let filesUploaded = req.files || [];
    try {
        const { customerVehicleId, providerId, assignedTo, sellerId, fuelLevel, damage, accessories, requestedWork } = req.body;

        let checklist;
        try {
            checklist = parseChecklist(req.body.checklist);
        } catch (e) {
            throw new ValidationError(400, e.message);
        }

        let parsedKm = undefined;
        if (req.body.km !== undefined && req.body.km !== null && req.body.km !== '') {
            parsedKm = Number(req.body.km);
            if (isNaN(parsedKm) || parsedKm < 0 || !Number.isFinite(parsedKm)) {
                throw new ValidationError(400, 'El kilometraje (km) debe ser un número finito mayor o igual a 0.');
            }
        }

        if (!customerVehicleId || !mongoose.Types.ObjectId.isValid(customerVehicleId)) {
            throw new ValidationError(400, 'Vehículo válido es obligatorio');
        }

        if (providerId && !mongoose.Types.ObjectId.isValid(providerId)) {
            throw new ValidationError(400, 'ID de proveedor inválido');
        }

        if (assignedTo) {
            await validateAdminUser(assignedTo, 'assignedTo');
        }

        if (sellerId) {
            await validateAdminUser(sellerId, 'sellerId');
        }

        await connectDB();

        const vehicle = await CustomerVehicle.findById(customerVehicleId);
        if (!vehicle) {
            throw new ValidationError(404, 'Vehículo no encontrado');
        }

        if (vehicle.active === false) {
            throw new ValidationError(400, 'El vehículo está inactivo.');
        }

        const clientId = vehicle.clientId;
        const client = await Client.findById(clientId).lean();
        if (!client) {
            throw new ValidationError(404, 'Cliente no encontrado');
        }

        const activeOrder = await WorkshopOrder.findOne({
            customerVehicleId: vehicle._id,
            status: { $nin: ['entregado', 'cancelado'] }
        });
        if (activeOrder) {
            throw new ValidationError(409, 'El vehículo ya posee una orden de taller activa.');
        }

        if (providerId) {
            const provider = await WorkshopProvider.findById(providerId).lean();
            if (!provider || !provider.active) {
                throw new ValidationError(400, 'Proveedor no encontrado o inactivo');
            }
        }

        const photos = filesUploaded.map(f => ({
            url: f.path,
            publicId: f.filename,
            name: f.originalname,
            contentType: f.mimetype,
            size: f.size
        }));

        const actorId = req.user.userId || req.user.id;
        const actorLabel = req.user.username || req.user.name || req.user.email || String(actorId);

        const stateHistory = [{
            status: 'ingresado',
            changedBy: actorId,
            actorLabel: actorLabel,
            note: 'Orden creada'
        }];

        const vehicleSnapshot = {
            plate: vehicle.plate,
            brand: vehicle.brand,
            model: vehicle.model,
            km: vehicle.km || 0
        };

        const order = new WorkshopOrder({
            clientId,
            customerVehicleId,
            providerId,
            assignedTo: (assignedTo === 'null' || assignedTo === '') ? null : assignedTo,
            sellerId: (sellerId === 'null' || sellerId === '') ? null : sellerId,
            status: 'ingresado',
            vehicleSnapshot,
            km: parsedKm,
            fuelLevel,
            checklist,
            damage,
            accessories,
            requestedWork,
            photos,
            stateHistory
        });

        await order.save();

        await logAudit({
            req,
            action: 'ORDEN_TALLER_CREADA',
            module: 'taller',
            entityType: 'WorkshopOrder',
            entityId: order._id,
            entityLabel: String(order.orderNumber),
            description: `Orden de taller creada: ${order.orderNumber}`
        });

        res.status(201).json(toWorkshopOrderDto(order.toObject(), req.user));

    } catch (err) {
        try {
            if (filesUploaded && filesUploaded.length > 0) {
                await cleanupWorkshopUploads(filesUploaded);
            }
        } catch (cleanupErr) {
            console.error('[Workshop] Failed to cleanup cloudinary files during error handling:', cleanupErr.message);
        }

        if (err instanceof ValidationError) {
            return res.status(err.status).json({ message: err.message });
        }
        handleMongoError(err, res);
    }
});

app.patch('/api/admin/workshop/orders/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const order = await WorkshopOrder.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Orden no encontrada' });

        const allowedFields = ['providerId', 'assignedTo', 'sellerId', 'km', 'fuelLevel', 'checklist', 'damage', 'accessories', 'requestedWork', 'admissionDate', 'deliveryDate'];

        if (req.body.checklist !== undefined) {
            let checklist;
            try {
                checklist = parseChecklist(req.body.checklist);
            } catch (e) {
                return res.status(400).json({ message: e.message });
            }
            req.body.checklist = checklist;
        }

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                if (field === 'assignedTo') {
                    if (req.body.assignedTo === 'null' || req.body.assignedTo === '' || req.body.assignedTo === null) {
                        order.assignedTo = null;
                    } else {
                        await validateAdminUser(req.body.assignedTo, 'assignedTo');
                        order.assignedTo = req.body.assignedTo;
                    }
                } else if (field === 'sellerId') {
                    if (req.body.sellerId === 'null' || req.body.sellerId === '' || req.body.sellerId === null) {
                        order.sellerId = null;
                    } else {
                        await validateAdminUser(req.body.sellerId, 'sellerId');
                        order.sellerId = req.body.sellerId;
                    }
                } else if (field === 'providerId') {
                    if (req.body.providerId === 'null' || req.body.providerId === '' || req.body.providerId === null) {
                        order.providerId = null;
                    } else {
                        if (!mongoose.Types.ObjectId.isValid(req.body.providerId)) {
                            return res.status(400).json({ message: 'providerId inválido' });
                        }
                        const provider = await WorkshopProvider.findById(req.body.providerId).lean();
                        if (!provider || !provider.active) {
                            return res.status(400).json({ message: 'Proveedor no encontrado o inactivo' });
                        }
                        order.providerId = req.body.providerId;
                    }
                } else if (field === 'km') {
                    if (req.body.km !== null && req.body.km !== '') {
                        const parsedKm = Number(req.body.km);
                        if (isNaN(parsedKm) || parsedKm < 0 || !Number.isFinite(parsedKm)) {
                            return res.status(400).json({ message: 'El kilometraje (km) debe ser un número finito mayor o igual a 0.' });
                        }
                        order.km = parsedKm;
                    } else {
                        order.km = undefined;
                    }
                } else {
                    if ((field === 'admissionDate' || field === 'deliveryDate') && req.body[field]) {
                        if (isNaN(Date.parse(req.body[field]))) {
                            return res.status(400).json({ message: `${field} fecha inválida` });
                        }
                    }
                    order[field] = req.body[field];
                }
            }
        }

        await order.save();

        await logAudit({
            req,
            action: 'ORDEN_TALLER_MODIFICADA',
            module: 'taller',
            entityType: 'WorkshopOrder',
            entityId: order._id,
            entityLabel: String(order.orderNumber),
            description: `Orden de taller modificada: ${order.orderNumber}`
        });

        res.json(toWorkshopOrderDto(order.toObject(), req.user));
    } catch (err) {
        if (err instanceof ValidationError) {
            return res.status(err.status).json({ message: err.message });
        }
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/orders/:id/transition', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const { toStatus, note } = req.body;
        if (!toStatus) return res.status(400).json({ message: 'toStatus es requerido' });

        const order = await WorkshopOrder.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Orden no encontrada' });

        if (toStatus === 'cancelado') {
            return res.status(400).json({ message: 'Use el endpoint /cancel para cancelar órdenes' });
        }

        if (order.status === toStatus) {
            return res.json(toWorkshopOrderDto(order.toObject(), req.user));
        }

        if (!canTransition(order.status, toStatus)) {
            return res.status(400).json({ message: `Transición inválida desde ${order.status} a ${toStatus}` });
        }

        if (toStatus === 'esperando_aprobacion') {
            const hasValidEstimate = await WorkshopEstimate.findOne({
                workshopOrderId: order._id,
                status: { $in: ['listo_para_enviar', 'enviado', 'aprobado', 'parcialmente_aprobado'] }
            });
            if (!hasValidEstimate) {
                return res.status(400).json({ message: 'La orden de trabajo solo puede pasar de cotizando a esperando_aprobacion si existe una versión de presupuesto válida lista para enviar o enviada.' });
            }
        }

        const oldStatus = order.status;
        const actorId = req.user.userId || req.user.id;
        const actorLabel = req.user.username || req.user.name || req.user.email || String(actorId);

        const newHistoryRecord = {
            status: toStatus,
            changedBy: actorId,
            actorLabel: actorLabel,
            note: note || `Transición de ${oldStatus} a ${toStatus}`
        };

        const updatedOrder = await WorkshopOrder.findOneAndUpdate(
            { _id: order._id, status: oldStatus },
            {
                $set: { status: toStatus },
                $push: { stateHistory: newHistoryRecord }
            },
            { new: true, runValidators: true }
        );

        if (!updatedOrder) {
            const currentOrder = await WorkshopOrder.findById(req.params.id);
            if (!currentOrder) {
                return res.status(404).json({ message: 'Orden no encontrada' });
            }
            if (currentOrder.status === toStatus) {
                return res.json(toWorkshopOrderDto(currentOrder.toObject(), req.user));
            }
            return res.status(409).json({ message: 'Conflicto: el estado de la orden cambió concurrentemente.' });
        }

        await logAudit({
            req,
            action: 'ORDEN_TALLER_TRANSICION',
            module: 'taller',
            entityType: 'WorkshopOrder',
            entityId: updatedOrder._id,
            entityLabel: String(updatedOrder.orderNumber),
            description: `Orden ${updatedOrder.orderNumber} pasó a ${toStatus}`
        });

        res.json(toWorkshopOrderDto(updatedOrder.toObject(), req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/orders/:id/cancel', authenticateToken, requirePermission(PERMISSIONS.TALLER_ADMIN), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const { reason } = req.body;
        if (typeof reason !== 'string') {
            return res.status(400).json({ message: 'El motivo de cancelación debe ser un texto válido.' });
        }
        const trimmedReason = reason.trim();
        if (!trimmedReason) {
            return res.status(400).json({ message: 'El motivo de cancelación es obligatorio' });
        }
        if (trimmedReason.length > 1000) {
            return res.status(400).json({ message: 'El motivo de cancelación no puede superar los 1000 caracteres.' });
        }

        const order = await WorkshopOrder.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Orden no encontrada' });

        if (order.status === 'cancelado') {
            if (order.activeVehicleId) {
                await WorkshopOrder.updateOne({ _id: order._id }, { $unset: { activeVehicleId: '' } });
                order.activeVehicleId = undefined;
            }
            return res.json(toWorkshopOrderDto(order.toObject(), req.user));
        }

        if (order.status !== 'ingresado' && order.status !== 'cotizando') {
            return res.status(400).json({ message: 'Solo se puede cancelar una orden en estado ingresado o cotizando' });
        }

        const oldStatus = order.status;
        const actorId = req.user.userId || req.user.id;
        const actorLabel = req.user.username || req.user.name || req.user.email || String(actorId);

        const newHistoryRecord = {
            status: 'cancelado',
            changedBy: actorId,
            actorLabel: actorLabel,
            note: trimmedReason
        };

        const updatedOrder = await WorkshopOrder.findOneAndUpdate(
            { _id: order._id, status: oldStatus },
            {
                $set: { status: 'cancelado' },
                $unset: { activeVehicleId: '' },
                $push: { stateHistory: newHistoryRecord }
            },
            { new: true, runValidators: true }
        );

        if (!updatedOrder) {
            const currentOrder = await WorkshopOrder.findById(req.params.id);
            if (!currentOrder) {
                return res.status(404).json({ message: 'Orden no encontrada' });
            }
            if (currentOrder.status === 'cancelado') {
                if (currentOrder.activeVehicleId) {
                    await WorkshopOrder.updateOne({ _id: currentOrder._id }, { $unset: { activeVehicleId: '' } });
                    currentOrder.activeVehicleId = undefined;
                }
                return res.json(toWorkshopOrderDto(currentOrder.toObject(), req.user));
            }
            return res.status(409).json({ message: 'Conflicto: la orden cambió de estado concurrentemente.' });
        }

        await logAudit({
            req,
            action: 'ORDEN_TALLER_CANCELADA',
            module: 'taller',
            entityType: 'WorkshopOrder',
            entityId: updatedOrder._id,
            entityLabel: String(updatedOrder.orderNumber),
            description: `Orden ${updatedOrder.orderNumber} CANCELADA. Motivo: ${trimmedReason}`,
            strict: true
        });

        res.json(toWorkshopOrderDto(updatedOrder.toObject(), req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});


// ==========================================
// WORKSHOP QUOTES AND ESTIMATES (FASE 3)
// ==========================================

const round2 = (num) => Math.round((num + Number.EPSILON) * 100) / 100;

app.post('/api/admin/workshop/quotes', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        const { workshopOrderId, providerId, currency, items, notes } = req.body;
        if (!workshopOrderId || !mongoose.Types.ObjectId.isValid(workshopOrderId)) {
            return res.status(400).json({ message: 'workshopOrderId es requerido e inválido' });
        }
        if (!providerId || !mongoose.Types.ObjectId.isValid(providerId)) {
            return res.status(400).json({ message: 'providerId es requerido e inválido' });
        }
        if (!currency || !['ARS', 'USD'].includes(currency)) {
            return res.status(400).json({ message: 'Moneda inválida. Debe ser ARS o USD' });
        }
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ message: 'items debe ser un array no vacío' });
        }

        const order = await WorkshopOrder.findById(workshopOrderId);
        if (!order) return res.status(404).json({ message: 'Orden de taller no encontrada' });

        const lastQuote = await WorkshopProviderQuote.findOne({ workshopOrderId }).sort({ version: -1 });
        const version = lastQuote ? lastQuote.version + 1 : 1;

        let totalCost = 0;
        const formattedItems = items.map(item => {
            if (!item.type || !['labor', 'part', 'subcontracted'].includes(item.type)) {
                throw new Error('Tipo de ítem inválido. Debe ser labor, part o subcontracted');
            }
            if (!item.description || typeof item.description !== 'string' || !item.description.trim()) {
                throw new Error('La descripción del ítem es requerida');
            }
            const quantity = Number(item.quantity);
            if (isNaN(quantity) || quantity <= 0) {
                throw new Error('La cantidad debe ser mayor a 0');
            }
            const providerCost = Number(item.providerCost);
            if (isNaN(providerCost) || providerCost < 0) {
                throw new Error('El costo del proveedor no puede ser negativo');
            }

            const itemCost = round2(quantity * providerCost);
            totalCost += itemCost;

            return {
                type: item.type,
                description: item.description.trim(),
                quantity,
                providerCost: round2(providerCost)
            };
        });

        const newQuote = new WorkshopProviderQuote({
            workshopOrderId,
            providerId,
            version,
            currency,
            items: formattedItems,
            totalCost: round2(totalCost),
            notes: notes || '',
            status: 'borrador'
        });

        await newQuote.save();

        await logAudit({
            req,
            action: 'COTIZACION_PROVEEDOR_CREADA',
            module: 'taller',
            entityType: 'WorkshopProviderQuote',
            entityId: newQuote._id,
            entityLabel: `V${version} - Orden ${order.orderNumber}`,
            description: `Cotización de proveedor creada para orden ${order.orderNumber} (Versión ${version})`,
            strict: true
        });

        res.status(201).json(toWorkshopProviderQuoteDto(newQuote, req.user));
    } catch (err) {
        if (err.message && (err.message.startsWith('Tipo') || err.message.startsWith('La') || err.message.startsWith('El'))) {
            return res.status(400).json({ message: err.message });
        }
        handleMongoError(err, res);
    }
});

app.get('/api/admin/workshop/quotes', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        const { workshopOrderId } = req.query;
        const query = {};
        if (workshopOrderId) {
            if (!mongoose.Types.ObjectId.isValid(workshopOrderId)) {
                return res.status(400).json({ message: 'workshopOrderId inválido' });
            }
            query.workshopOrderId = workshopOrderId;
        }

        const quotes = await WorkshopProviderQuote.find(query).populate('providerId').sort({ version: -1 });
        const dtos = quotes
            .map(q => toWorkshopProviderQuoteDto(q, req.user))
            .filter(q => q !== null);
        res.json(dtos);
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.get('/api/admin/workshop/quotes/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const quote = await WorkshopProviderQuote.findById(req.params.id).populate('providerId');
        if (!quote) return res.status(404).json({ message: 'Cotización no encontrada' });

        const dto = toWorkshopProviderQuoteDto(quote, req.user);
        if (!dto) {
            return res.status(403).json({ message: 'No tiene permisos para ver los costos del taller' });
        }
        res.json(dto);
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.put('/api/admin/workshop/quotes/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const quote = await WorkshopProviderQuote.findById(req.params.id);
        if (!quote) return res.status(404).json({ message: 'Cotización no encontrada' });

        const linkedEstimate = await WorkshopEstimate.findOne({ providerQuoteId: quote._id, status: { $in: ['enviado', 'aprobado', 'parcialmente_aprobado'] } });
        if (linkedEstimate) {
            return res.status(400).json({ message: 'No se puede modificar la cotización porque está asociada a un presupuesto enviado o aprobado.' });
        }

        const { providerId, currency, items, notes, status } = req.body;

        if (providerId && !mongoose.Types.ObjectId.isValid(providerId)) {
            return res.status(400).json({ message: 'providerId inválido' });
        }
        if (currency && !['ARS', 'USD'].includes(currency)) {
            return res.status(400).json({ message: 'Moneda inválida' });
        }

        if (providerId) quote.providerId = providerId;
        if (currency) quote.currency = currency;
        if (notes !== undefined) quote.notes = notes;
        if (status && ['borrador', 'aprobado', 'rechazado', 'reemplazado'].includes(status)) {
            quote.status = status;
        }

        if (items) {
            if (!Array.isArray(items) || items.length === 0) {
                return res.status(400).json({ message: 'items debe ser un array no vacío' });
            }
            let totalCost = 0;
            quote.items = items.map(item => {
                if (!item.type || !['labor', 'part', 'subcontracted'].includes(item.type)) {
                    throw new Error('Tipo de ítem inválido');
                }
                if (!item.description || typeof item.description !== 'string' || !item.description.trim()) {
                    throw new Error('La descripción del ítem es requerida');
                }
                const quantity = Number(item.quantity);
                if (isNaN(quantity) || quantity <= 0) {
                    throw new Error('La cantidad debe ser mayor a 0');
                }
                const providerCost = Number(item.providerCost);
                if (isNaN(providerCost) || providerCost < 0) {
                    throw new Error('El costo del proveedor no puede ser negativo');
                }

                const itemCost = round2(quantity * providerCost);
                totalCost += itemCost;

                return {
                    type: item.type,
                    description: item.description.trim(),
                    quantity,
                    providerCost: round2(providerCost)
                };
            });
            quote.totalCost = round2(totalCost);
        }

        await quote.save();

        await logAudit({
            req,
            action: 'COTIZACION_PROVEEDOR_MODIFICADA',
            module: 'taller',
            entityType: 'WorkshopProviderQuote',
            entityId: quote._id,
            entityLabel: `V${quote.version}`,
            description: `Cotización de proveedor modificada (Versión ${quote.version})`,
            strict: true
        });

        res.json(toWorkshopProviderQuoteDto(quote, req.user));
    } catch (err) {
        if (err.message && (err.message.startsWith('Tipo') || err.message.startsWith('La') || err.message.startsWith('El'))) {
            return res.status(400).json({ message: err.message });
        }
        handleMongoError(err, res);
    }
});

app.delete('/api/admin/workshop/quotes/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const quote = await WorkshopProviderQuote.findById(req.params.id);
        if (!quote) return res.status(404).json({ message: 'Cotización no encontrada' });

        const linkedEstimate = await WorkshopEstimate.findOne({ providerQuoteId: quote._id });
        if (linkedEstimate) {
            return res.status(400).json({ message: 'No se puede eliminar la cotización porque está asociada a un presupuesto comercial.' });
        }

        await quote.deleteOne();

        await logAudit({
            req,
            action: 'COTIZACION_PROVEEDOR_ELIMINADA',
            module: 'taller',
            entityType: 'WorkshopProviderQuote',
            entityId: quote._id,
            entityLabel: `V${quote.version}`,
            description: `Cotización de proveedor eliminada (Versión ${quote.version})`,
            strict: true
        });

        res.json({ message: 'Cotización eliminada exitosamente' });
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/estimates', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        const { workshopOrderId, providerQuoteId, currency, items, notes } = req.body;
        if (!workshopOrderId || !mongoose.Types.ObjectId.isValid(workshopOrderId)) {
            return res.status(400).json({ message: 'workshopOrderId es requerido e inválido' });
        }
        if (providerQuoteId && !mongoose.Types.ObjectId.isValid(providerQuoteId)) {
            return res.status(400).json({ message: 'providerQuoteId inválido' });
        }
        if (!currency || !['ARS', 'USD'].includes(currency)) {
            return res.status(400).json({ message: 'Moneda inválida. Debe ser ARS o USD' });
        }
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ message: 'items debe ser un array no vacío' });
        }

        const order = await WorkshopOrder.findById(workshopOrderId);
        if (!order) return res.status(404).json({ message: 'Orden de taller no encontrada' });

        const lastEstimate = await WorkshopEstimate.findOne({ workshopOrderId }).sort({ version: -1 });
        const version = lastEstimate ? lastEstimate.version + 1 : 1;

        let totalCost = 0;
        let totalPrice = 0;

        const formattedItems = items.map(item => {
            if (!item.type || !['labor', 'part', 'subcontracted'].includes(item.type)) {
                throw new Error('Tipo de ítem inválido. Debe ser labor, part o subcontracted');
            }
            if (!item.description || typeof item.description !== 'string' || !item.description.trim()) {
                throw new Error('La descripción del ítem es requerida');
            }
            const quantity = Number(item.quantity);
            if (isNaN(quantity) || quantity <= 0) {
                throw new Error('La cantidad debe ser mayor a 0');
            }
            const providerCost = Number(item.providerCost || 0);
            if (isNaN(providerCost) || providerCost < 0) {
                throw new Error('El costo del proveedor no puede ser negativo');
            }
            const clientPrice = Number(item.clientPrice);
            if (isNaN(clientPrice) || clientPrice < 0) {
                throw new Error('El precio al cliente no puede ser negativo');
            }

            const itemCost = round2(quantity * providerCost);
            const itemPrice = round2(quantity * clientPrice);

            totalCost += itemCost;
            totalPrice += itemPrice;

            return {
                type: item.type,
                description: item.description.trim(),
                quantity,
                providerCost: round2(providerCost),
                clientPrice: round2(clientPrice)
            };
        });

        const profit = round2(totalPrice - totalCost);
        const margin = totalPrice > 0 ? round2((profit / totalPrice) * 100) : 0;

        const newEstimate = new WorkshopEstimate({
            workshopOrderId,
            providerQuoteId: providerQuoteId || null,
            version,
            currency,
            items: formattedItems,
            totalCost: round2(totalCost),
            totalPrice: round2(totalPrice),
            profit,
            margin,
            notes: notes || '',
            status: 'borrador'
        });

        await newEstimate.save();

        await logAudit({
            req,
            action: 'PRESUPUESTO_COMERCIAL_CREADO',
            module: 'taller',
            entityType: 'WorkshopEstimate',
            entityId: newEstimate._id,
            entityLabel: `V${version} - Orden ${order.orderNumber}`,
            description: `Presupuesto comercial creado para orden ${order.orderNumber} (Versión ${version})`,
            strict: true
        });

        res.status(201).json(toWorkshopEstimateDto(newEstimate, req.user));
    } catch (err) {
        if (err.message && (err.message.startsWith('Tipo') || err.message.startsWith('La') || err.message.startsWith('El') || err.message.startsWith('La cantidad') || err.message.startsWith('El precio'))) {
            return res.status(400).json({ message: err.message });
        }
        handleMongoError(err, res);
    }
});

app.get('/api/admin/workshop/estimates', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        const { workshopOrderId } = req.query;
        const query = {};
        if (workshopOrderId) {
            if (!mongoose.Types.ObjectId.isValid(workshopOrderId)) {
                return res.status(400).json({ message: 'workshopOrderId inválido' });
            }
            query.workshopOrderId = workshopOrderId;
        }

        const estimates = await WorkshopEstimate.find(query).sort({ version: -1 });
        const dtos = estimates.map(e => toWorkshopEstimateDto(e, req.user));
        res.json(dtos);
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.get('/api/admin/workshop/estimates/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const estimate = await WorkshopEstimate.findById(req.params.id);
        if (!estimate) return res.status(404).json({ message: 'Presupuesto no encontrado' });

        res.json(toWorkshopEstimateDto(estimate, req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.put('/api/admin/workshop/estimates/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const estimate = await WorkshopEstimate.findById(req.params.id);
        if (!estimate) return res.status(404).json({ message: 'Presupuesto no encontrado' });

        if (!['borrador', 'listo_para_enviar'].includes(estimate.status)) {
            return res.status(400).json({ message: `No se puede modificar el presupuesto porque está en estado: ${estimate.status}. Solo se permiten modificaciones en borrador o listo para enviar.` });
        }

        const { providerQuoteId, currency, items, notes, status } = req.body;

        if (providerQuoteId && !mongoose.Types.ObjectId.isValid(providerQuoteId)) {
            return res.status(400).json({ message: 'providerQuoteId inválido' });
        }
        if (currency && !['ARS', 'USD'].includes(currency)) {
            return res.status(400).json({ message: 'Moneda inválida' });
        }

        if (providerQuoteId !== undefined) estimate.providerQuoteId = providerQuoteId || null;
        if (currency) estimate.currency = currency;
        if (notes !== undefined) estimate.notes = notes;
        if (status && ['borrador', 'listo_para_enviar', 'enviado', 'parcialmente_aprobado', 'aprobado', 'rechazado', 'vencido', 'reemplazado'].includes(status)) {
            estimate.status = status;
        }

        if (items) {
            if (!Array.isArray(items) || items.length === 0) {
                return res.status(400).json({ message: 'items debe ser un array no vacío' });
            }
            let totalCost = 0;
            let totalPrice = 0;

            estimate.items = items.map(item => {
                if (!item.type || !['labor', 'part', 'subcontracted'].includes(item.type)) {
                    throw new Error('Tipo de ítem inválido. Debe ser labor, part o subcontracted');
                }
                if (!item.description || typeof item.description !== 'string' || !item.description.trim()) {
                    throw new Error('La descripción del ítem es requerida');
                }
                const quantity = Number(item.quantity);
                if (isNaN(quantity) || quantity <= 0) {
                    throw new Error('La cantidad debe ser mayor a 0');
                }
                const providerCost = Number(item.providerCost || 0);
                if (isNaN(providerCost) || providerCost < 0) {
                    throw new Error('El costo del proveedor no puede ser negativo');
                }
                const clientPrice = Number(item.clientPrice);
                if (isNaN(clientPrice) || clientPrice < 0) {
                    throw new Error('El precio al cliente no puede ser negativo');
                }

                const itemCost = round2(quantity * providerCost);
                const itemPrice = round2(quantity * clientPrice);

                totalCost += itemCost;
                totalPrice += itemPrice;

                return {
                    type: item.type,
                    description: item.description.trim(),
                    quantity,
                    providerCost: round2(providerCost),
                    clientPrice: round2(clientPrice)
                };
            });

            estimate.totalCost = round2(totalCost);
            estimate.totalPrice = round2(totalPrice);
            estimate.profit = round2(totalPrice - totalCost);
            estimate.margin = totalPrice > 0 ? round2((estimate.profit / totalPrice) * 100) : 0;
        }

        await estimate.save();

        await logAudit({
            req,
            action: 'PRESUPUESTO_COMERCIAL_MODIFICADO',
            module: 'taller',
            entityType: 'WorkshopEstimate',
            entityId: estimate._id,
            entityLabel: `V${estimate.version}`,
            description: `Presupuesto comercial modificado (Versión ${estimate.version})`,
            strict: true
        });

        res.json(toWorkshopEstimateDto(estimate, req.user));
    } catch (err) {
        if (err.message && (err.message.startsWith('Tipo') || err.message.startsWith('La') || err.message.startsWith('El') || err.message.startsWith('La cantidad') || err.message.startsWith('El precio'))) {
            return res.status(400).json({ message: err.message });
        }
        handleMongoError(err, res);
    }
});

app.delete('/api/admin/workshop/estimates/:id', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const estimate = await WorkshopEstimate.findById(req.params.id);
        if (!estimate) return res.status(404).json({ message: 'Presupuesto no encontrado' });

        if (estimate.status !== 'borrador') {
            return res.status(400).json({ message: 'Solo se pueden eliminar presupuestos en estado borrador.' });
        }

        await estimate.deleteOne();

        await logAudit({
            req,
            action: 'PRESUPUESTO_COMERCIAL_ELIMINADO',
            module: 'taller',
            entityType: 'WorkshopEstimate',
            entityId: estimate._id,
            entityLabel: `V${estimate.version}`,
            description: `Presupuesto comercial eliminado (Versión ${estimate.version})`,
            strict: true
        });

        res.json({ message: 'Presupuesto eliminado exitosamente' });
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/estimates/:id/revision', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const original = await WorkshopEstimate.findById(req.params.id);
        if (!original) return res.status(404).json({ message: 'Presupuesto no encontrado' });

        if (['borrador', 'listo_para_enviar', 'enviado'].includes(original.status)) {
            original.status = 'reemplazado';
            await original.save();
        }

        const lastEstimate = await WorkshopEstimate.findOne({ workshopOrderId: original.workshopOrderId }).sort({ version: -1 });
        const version = lastEstimate ? lastEstimate.version + 1 : 1;

        const clone = new WorkshopEstimate({
            workshopOrderId: original.workshopOrderId,
            providerQuoteId: original.providerQuoteId,
            version,
            currency: original.currency,
            items: original.items.map(i => ({
                type: i.type,
                description: i.description,
                quantity: i.quantity,
                providerCost: i.providerCost,
                clientPrice: i.clientPrice
            })),
            totalCost: original.totalCost,
            totalPrice: original.totalPrice,
            profit: original.profit,
            margin: original.margin,
            notes: original.notes,
            status: 'borrador'
        });

        await clone.save();

        await logAudit({
            req,
            action: 'PRESUPUESTO_COMERCIAL_REVISION',
            module: 'taller',
            entityType: 'WorkshopEstimate',
            entityId: clone._id,
            entityLabel: `V${version}`,
            description: `Se creó una revisión V${version} desde la versión V${original.version}`,
            strict: true
        });

        res.status(201).json(toWorkshopEstimateDto(clone, req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/estimates/:id/ready', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const estimate = await WorkshopEstimate.findById(req.params.id);
        if (!estimate) return res.status(404).json({ message: 'Presupuesto no encontrado' });

        if (estimate.status !== 'borrador') {
            return res.status(400).json({ message: 'Solo se puede marcar como listo para enviar un presupuesto en estado borrador.' });
        }

        estimate.status = 'listo_para_enviar';
        await estimate.save();

        await logAudit({
            req,
            action: 'PRESUPUESTO_COMERCIAL_LISTO',
            module: 'taller',
            entityType: 'WorkshopEstimate',
            entityId: estimate._id,
            entityLabel: `V${estimate.version}`,
            description: `Presupuesto comercial versión V${estimate.version} marcado como listo para enviar`,
            strict: true
        });

        res.json(toWorkshopEstimateDto(estimate, req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/estimates/:id/send', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const estimate = await WorkshopEstimate.findById(req.params.id);
        if (!estimate) return res.status(404).json({ message: 'Presupuesto no encontrado' });

        if (estimate.status !== 'listo_para_enviar' && estimate.status !== 'borrador') {
            return res.status(400).json({ message: 'Solo se puede enviar un presupuesto en estado borrador o listo para enviar.' });
        }

        estimate.status = 'enviado';
        await estimate.save();

        await logAudit({
            req,
            action: 'PRESUPUESTO_COMERCIAL_ENVIADO',
            module: 'taller',
            entityType: 'WorkshopEstimate',
            entityId: estimate._id,
            entityLabel: `V${estimate.version}`,
            description: `Presupuesto comercial versión V${estimate.version} enviado al cliente`,
            strict: true
        });

        res.json(toWorkshopEstimateDto(estimate, req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.post('/api/admin/workshop/estimates/:id/status', authenticateToken, requirePermission(PERMISSIONS.TALLER_WRITE), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'ID inválido' });

        const { status } = req.body;
        const validStatuses = ['aprobado', 'parcialmente_aprobado', 'rechazado', 'vencido', 'reemplazado'];
        if (!status || !validStatuses.includes(status)) {
            return res.status(400).json({ message: `Estado inválido. Debe ser uno de: ${validStatuses.join(', ')}` });
        }

        const estimate = await WorkshopEstimate.findById(req.params.id);
        if (!estimate) return res.status(404).json({ message: 'Presupuesto no encontrado' });

        if (status === 'aprobado' && estimate.providerQuoteId) {
            await WorkshopProviderQuote.findByIdAndUpdate(estimate.providerQuoteId, { status: 'aprobado' });
        } else if (status === 'rechazado' && estimate.providerQuoteId) {
            await WorkshopProviderQuote.findByIdAndUpdate(estimate.providerQuoteId, { status: 'rechazado' });
        }

        estimate.status = status;
        await estimate.save();

        await logAudit({
            req,
            action: 'PRESUPUESTO_COMERCIAL_ESTADO_CAMBIADO',
            module: 'taller',
            entityType: 'WorkshopEstimate',
            entityId: estimate._id,
            entityLabel: `V${estimate.version}`,
            description: `Presupuesto comercial versión V${estimate.version} cambiado a estado: ${status}`,
            strict: true
        });

        res.json(toWorkshopEstimateDto(estimate, req.user));
    } catch (err) {
        handleMongoError(err, res);
    }
});

app.get('/api/admin/workshop/orders/:orderId/estimates', authenticateToken, requirePermission(PERMISSIONS.TALLER_READ), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) return res.status(400).json({ message: 'ID de orden inválido' });

        const estimates = await WorkshopEstimate.find({ workshopOrderId: req.params.orderId }).sort({ version: -1 });
        const dtos = estimates.map(e => toWorkshopEstimateDto(e, req.user));
        res.json(dtos);
    } catch (err) {
        handleMongoError(err, res);
    }
});


// ==========================================
// INTERNAL CRON JOBS
// ==========================================

const handleLeadSlaCron = async (req, res) => {
    try {
        const cronSecret = process.env.CRON_SECRET;

        if (!cronSecret || cronSecret.trim() === '') {
            return res.status(503).json({ message: 'CRON_SECRET not configured' });
        }

        const authHeader = req.headers['authorization'];
        if (!authHeader || authHeader === 'Bearer undefined' || authHeader !== `Bearer ${cronSecret}`) {
            return res.status(401).json({ message: 'Unauthorized cron request' });
        }

        const result = await checkLeadSLA();
        res.json(result);
    } catch (err) {
        console.error('Error running lead SLA cron:', err);
        res.status(500).json({ error: err.message });
    }
};

app.get('/api/internal/jobs/lead-sla', handleLeadSlaCron);
app.post('/api/internal/jobs/lead-sla', handleLeadSlaCron);

// ==========================================

if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
}

export default app;
