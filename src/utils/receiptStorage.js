import cloudinary from '../config/cloudinary.js';

const VALID_URL_RE = /^https:\/\//i;
const VALID_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,/i;
const MAX_URL_LENGTH = 4_500_000;

export function normalizeReceiptImageInput(raw) {
    if (raw === undefined) return undefined;
    if (raw === null || raw === '') return null;
    if (typeof raw !== 'object' || typeof raw.url !== 'string') {
        throw Object.assign(new Error('La captura del comprobante no es válida.'), { status: 400 });
    }
    const url = raw.url.trim();
    if (!url) return null;
    const validScheme = VALID_URL_RE.test(url) || VALID_DATA_IMAGE_RE.test(url);
    if (!validScheme || url.length > MAX_URL_LENGTH) {
        throw Object.assign(new Error('Formato o tamaño de captura de comprobante inválido (usá PNG, JPG o WEBP).'), { status: 400 });
    }
    return {
        url,
        fileName: String(raw.fileName || 'comprobante.png').trim().slice(0, 180),
        mimeType: String(raw.mimeType || 'image/png').trim().slice(0, 60),
        uploadedAt: raw.uploadedAt ? new Date(raw.uploadedAt) : new Date()
    };
}

export function buildReceiptInputFromBase64({ base64, mimeType = 'image/png', fileName = 'comprobante.png' } = {}) {
    const cleanBase64 = String(base64 || '').trim();
    if (!cleanBase64) return null;
    if (VALID_URL_RE.test(cleanBase64) || VALID_DATA_IMAGE_RE.test(cleanBase64)) {
        return { url: cleanBase64, fileName, mimeType };
    }
    const cleanMime = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(String(mimeType || '').toLowerCase())
        ? String(mimeType).toLowerCase()
        : 'image/png';
    return {
        url: `data:${cleanMime};base64,${cleanBase64}`,
        fileName: String(fileName || 'comprobante.png').trim().slice(0, 180),
        mimeType: cleanMime
    };
}

function isCloudinaryConfigured() {
    return Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
    );
}

export async function persistReceiptImage(raw, { folder = 'autosporting/receipts' } = {}) {
    const normalized = normalizeReceiptImageInput(raw);
    if (!normalized) return normalized;
    if (VALID_URL_RE.test(normalized.url)) return normalized;
    if (!isCloudinaryConfigured()) return normalized;

    try {
        const uploaded = await cloudinary.uploader.upload(normalized.url, {
            folder,
            resource_type: 'image'
        });
        if (uploaded?.secure_url && VALID_URL_RE.test(uploaded.secure_url)) {
            return {
                ...normalized,
                url: uploaded.secure_url
            };
        }
    } catch (error) {
        console.warn('[receiptStorage] Cloudinary upload fallback to inline data URL:', error?.message || error);
    }
    return normalized;
}
