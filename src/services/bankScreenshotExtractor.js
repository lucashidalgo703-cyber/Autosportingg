const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const MAX_IMAGES_PER_UPLOAD = 10;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4MB decoded per screenshot
const DEFAULT_VISION_MODEL = 'gpt-4o-mini';
const DEFAULT_TIMEOUT_MS = 35000;

let customExtractorOverride = null;

export function setBankScreenshotExtractor(fn) {
    customExtractorOverride = typeof fn === 'function' ? fn : null;
}

export function normalizeCurrency(raw, fallback = 'ARS') {
    const fallbackNorm = String(fallback || 'ARS').toUpperCase() === 'USD' ? 'USD' : 'ARS';
    if (!raw) return fallbackNorm;
    const text = String(raw).trim().toUpperCase();
    if (text === 'USD' || text.includes('U$S') || text.includes('US$') || text.includes('DOLAR') || text.includes('DÓLAR')) {
        return 'USD';
    }
    if (text === 'ARS' || text === '$' || text.includes('AR$') || text.includes('PESO')) {
        return 'ARS';
    }
    return fallbackNorm;
}

export function normalizeCalendarDate(raw) {
    if (!raw) return null;
    if (raw instanceof Date) {
        if (!Number.isFinite(raw.getTime())) return null;
        return raw.toISOString().slice(0, 10);
    }
    const text = String(raw).trim().split(' ')[0];
    const ymd = text.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (ymd) {
        const y = Number(ymd[1]);
        const m = Number(ymd[2]);
        const d = Number(ymd[3]);
        const probe = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
        if (probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d) {
            return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
        return null;
    }
    const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) {
        const d = Number(dmy[1]);
        const m = Number(dmy[2]);
        const y = Number(dmy[3]);
        const probe = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
        if (probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d) {
            return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
        return null;
    }
    return null;
}

export function parseFlexibleAmount(raw) {
    if (typeof raw === 'number') {
        return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : null;
    }
    if (raw === null || raw === undefined || raw === '') return null;
    let clean = String(raw).trim().replace(/[^0-9.,-]/g, '');
    if (!clean || clean === '-') return null;

    const commas = (clean.match(/,/g) || []).length;
    const dots = (clean.match(/\./g) || []).length;

    if (commas > 0 && dots > 0) {
        if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
            clean = clean.replace(/\./g, '').replace(',', '.');
        } else {
            clean = clean.replace(/,/g, '');
        }
    } else if (commas === 1 && dots === 0) {
        const parts = clean.split(',');
        if (parts[1].length === 1 || parts[1].length === 2) {
            clean = clean.replace(',', '.');
        } else if (parts[1].length === 3) {
            clean = clean.replace(',', '');
        } else {
            clean = clean.replace(',', '.');
        }
    } else if (dots === 1 && commas === 0) {
        const parts = clean.split('.');
        if (parts[1].length === 3) {
            clean = clean.replace('.', '');
        }
    } else if (dots > 1) {
        clean = clean.replace(/\./g, '');
    } else if (commas > 1) {
        clean = clean.replace(/,/g, '');
    }

    const parsed = Number(clean);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
}

export function normalizeExtractedMovement(raw, { defaultCurrency = 'ARS', sourceFile = '' } = {}) {
    const date = normalizeCalendarDate(raw?.date);
    const counterparty = String(raw?.counterparty || raw?.recipient || raw?.sender || '').trim().slice(0, 200);
    const bankDescription = String(raw?.bankDescription || raw?.description || raw?.originalDescription || '').trim().slice(0, 500);
    const parsedAmount = parseFlexibleAmount(raw?.amount);

    let direction = String(raw?.direction || raw?.type || '').trim().toLowerCase();
    if (direction !== 'ingreso' && direction !== 'egreso') {
        if (parsedAmount !== null && parsedAmount < 0) {
            direction = 'egreso';
        } else if (parsedAmount !== null && parsedAmount > 0 && raw?.signedAmount !== undefined && Number(raw.signedAmount) < 0) {
            direction = 'egreso';
        } else if (/enviad|debit|débit|pago|extracc|comisi[oó]n|impuesto|compra/i.test(bankDescription)) {
            direction = 'egreso';
        } else if (/recibid|acredit|cr[eé]dit|dep[oó]sit|cobro/i.test(bankDescription)) {
            direction = 'ingreso';
        } else {
            direction = parsedAmount !== null && parsedAmount > 0 ? 'ingreso' : 'egreso';
        }
    }

    const absAmount = parsedAmount !== null ? Math.abs(parsedAmount) : null;
    const signedAmount = absAmount !== null && absAmount > 0
        ? (direction === 'egreso' ? -absAmount : absAmount)
        : null;

    const currency = normalizeCurrency(raw?.currency, defaultCurrency);

    return {
        sourceFile: String(raw?.sourceFile || sourceFile || '').trim().slice(0, 200),
        date,
        counterparty,
        bankDescription: bankDescription || counterparty,
        amount: absAmount,
        signedAmount,
        direction,
        currency
    };
}

export function validateScreenshotImages(images) {
    if (!Array.isArray(images) || images.length === 0) {
        const err = new Error('Subí al menos una captura bancaria (PNG, JPG o WEBP).');
        err.status = 400;
        throw err;
    }
    if (images.length > MAX_IMAGES_PER_UPLOAD) {
        const err = new Error(`Podés subir hasta ${MAX_IMAGES_PER_UPLOAD} capturas por vez.`);
        err.status = 400;
        throw err;
    }

    return images.map((img, idx) => {
        const fileName = String(img?.fileName || `captura-${idx + 1}.png`).trim().slice(0, 180);
        let mimeType = String(img?.mimeType || '').trim().toLowerCase();
        let base64 = String(img?.base64 || '').trim();

        const dataUriMatch = base64.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
        if (dataUriMatch) {
            if (!mimeType) mimeType = dataUriMatch[1].toLowerCase();
            base64 = dataUriMatch[2];
        }

        if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
        if (!ALLOWED_MIME_TYPES.has(mimeType)) {
            const err = new Error(`Formato no soportado en "${fileName}". Usá capturas PNG, JPG o WEBP.`);
            err.status = 400;
            throw err;
        }
        if (!base64) {
            const err = new Error(`La captura "${fileName}" está vacía.`);
            err.status = 400;
            throw err;
        }

        const buffer = Buffer.from(base64, 'base64');
        if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
            const err = new Error(`La captura "${fileName}" excede el tamaño máximo permitido de 4MB.`);
            err.status = 400;
            throw err;
        }

        return { fileName, mimeType, base64 };
    });
}

function resolveVisionApiKey(env = process.env) {
    return (
        env.BANK_RECONCILIATION_OPENAI_API_KEY?.trim() ||
        env.OPENAI_API_KEY?.trim() ||
        env.AUTOSPORTING_AI_OFFICIAL_OPENAI_KEY?.trim() ||
        env.AUTOSPORTING_OPENAI_TEST_KEY?.trim() ||
        ''
    );
}

const EXTRACTION_JSON_SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['movements'],
    properties: {
        movements: {
            type: 'array',
            items: {
                type: 'object',
                additionalProperties: false,
                required: ['date', 'counterparty', 'bankDescription', 'amount', 'direction', 'currency'],
                properties: {
                    date: { type: ['string', 'null'] },
                    counterparty: { type: 'string' },
                    bankDescription: { type: 'string' },
                    amount: { type: ['number', 'null'] },
                    direction: { type: 'string', enum: ['ingreso', 'egreso'] },
                    currency: { type: ['string', 'null'], enum: ['ARS', 'USD', null] }
                }
            }
        }
    }
};

async function extractSingleScreenshotWithOpenAI(image, { apiKey, model, defaultCurrency, currentYear, transport = fetch, timeoutMs = DEFAULT_TIMEOUT_MS }) {
    const systemPrompt = [
        'Sos un extractor contable de capturas bancarias, comprobantes individuales de transferencia y billeteras virtuales de Argentina (Galicia, Santander, BBVA, Macro, Nación, ICBC, Brubank, Mercado Pago, Ualá, etc.).',
        'Extraé TODOS los movimientos bancarios visibles en la captura (sea un listado de movimientos o un comprobante individual de transferencia), en orden de aparición.',
        'Reglas estrictas:',
        '1. Una entrada por cada movimiento. NO incluyas encabezados, saldos disponibles ni totales de resumen.',
        `2. date: formato YYYY-MM-DD. En Argentina las fechas suelen estar en DD/MM/YYYY o "12 dic". Si falta el año usá ${currentYear}. Si la fecha no aparece o es ilegible devolvé null.`,
        '3. counterparty: nombre del destinatario o remitente (persona, empresa o comercio). Si no aparece devolvé "".',
        '4. bankDescription: conservá la descripción original completa tal cual aparece en el banco (tipo de operación, leyenda, referencia/CBU/alias si figura).',
        '5. amount: número positivo (valor absoluto). En Argentina el punto separa miles y la coma decimales (ej: "$ 150.000,50" -> 150000.5). Si es ilegible devolvé null.',
        '6. direction: "egreso" si es salida de dinero (signo -, transferencia enviada, pago, débito, compra, impuesto, comisión) o "ingreso" si es entrada (signo +, transferencia recibida, acreditación, depósito, cobro).',
        `7. currency: "ARS" para pesos ($ / ARS / AR$) o "USD" para dólares (U$S / US$ / USD). Si no se distingue devolvé "${defaultCurrency}".`,
        '8. Nunca inventes movimientos ni datos que no estén en la imagen.'
    ].join('\n');

    const body = {
        model,
        temperature: 0,
        max_tokens: 2500,
        response_format: {
            type: 'json_schema',
            json_schema: {
                name: 'bank_screenshot_movements',
                strict: true,
                schema: EXTRACTION_JSON_SCHEMA
            }
        },
        messages: [
            { role: 'system', content: systemPrompt },
            {
                role: 'user',
                content: [
                    {
                        type: 'text',
                        text: `Extraé los movimientos de esta captura bancaria (${image.fileName}). Moneda predeterminada de la cuenta: ${defaultCurrency}.`
                    },
                    {
                        type: 'image_url',
                        image_url: {
                            url: `data:${image.mimeType};base64,${image.base64}`,
                            detail: 'high'
                        }
                    }
                ]
            }
        ]
    };

    const response = await transport('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs)
    });

    if (!response.ok) {
        const errText = await response.text().catch(() => '');
        const err = new Error(`El lector automático devolvió HTTP ${response.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`);
        err.status = 502;
        throw err;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
        return [];
    }
    const parsed = JSON.parse(content);
    return Array.isArray(parsed?.movements) ? parsed.movements : [];
}

export async function extractMovementsFromScreenshots(rawImages, { defaultCurrency = 'ARS', env = process.env, transport = fetch } = {}) {
    const images = validateScreenshotImages(rawImages);
    const currencyFallback = normalizeCurrency(defaultCurrency, 'ARS');

    if (customExtractorOverride) {
        const result = await customExtractorOverride(images, { defaultCurrency: currencyFallback });
        const rawMovements = Array.isArray(result) ? result : (result?.movements || []);
        const warnings = Array.isArray(result?.warnings) ? result.warnings : [];
        return {
            movements: rawMovements.map(m => normalizeExtractedMovement(m, { defaultCurrency: currencyFallback, sourceFile: m.sourceFile })),
            warnings,
            usedAutomaticOcr: result?.usedAutomaticOcr ?? true
        };
    }

    const apiKey = resolveVisionApiKey(env);
    if (!apiKey) {
        // Fallback: produce one editable placeholder row per uploaded screenshot so the user can review and complete manually.
        return {
            movements: images.map(img => ({
                sourceFile: img.fileName,
                date: null,
                counterparty: '',
                bankDescription: '',
                amount: null,
                signedAmount: null,
                direction: 'egreso',
                currency: currencyFallback
            })),
            warnings: [
                'El lector automático de capturas no está configurado en el servidor (falta OPENAI_API_KEY). Se creó una fila editable por captura para que puedas completar los datos y confirmar.'
            ],
            usedAutomaticOcr: false
        };
    }

    const model = env.BANK_RECONCILIATION_VISION_MODEL?.trim() || env.OPENAI_VISION_MODEL?.trim() || DEFAULT_VISION_MODEL;
    const currentYear = new Date().getFullYear();
    const movements = [];
    const warnings = [];

    for (const img of images) {
        try {
            const rawItems = await extractSingleScreenshotWithOpenAI(img, {
                apiKey,
                model,
                defaultCurrency: currencyFallback,
                currentYear,
                transport
            });
            if (!rawItems.length) {
                warnings.push(`No se detectaron movimientos automáticamente en "${img.fileName}". Se agregó una fila vacía para completarla manualmente.`);
                movements.push({
                    sourceFile: img.fileName,
                    date: null,
                    counterparty: '',
                    bankDescription: '',
                    amount: null,
                    signedAmount: null,
                    direction: 'egreso',
                    currency: currencyFallback
                });
            } else {
                for (const item of rawItems) {
                    movements.push(normalizeExtractedMovement(item, { defaultCurrency: currencyFallback, sourceFile: img.fileName }));
                }
            }
        } catch (error) {
            console.error(`Bank screenshot extraction error (${img.fileName}):`, error.message);
            warnings.push(`No se pudo leer automáticamente "${img.fileName}" (${error.message}). Se agregó una fila editable para completarla manualmente.`);
            movements.push({
                sourceFile: img.fileName,
                date: null,
                counterparty: '',
                bankDescription: '',
                amount: null,
                signedAmount: null,
                direction: 'egreso',
                currency: currencyFallback
            });
        }
    }

    return { movements, warnings, usedAutomaticOcr: true };
}
