import assert from 'node:assert/strict';
import {
    normalizeCalendarDate,
    normalizeCurrency,
    normalizeExtractedMovement,
    parseFlexibleAmount,
    validateScreenshotImages
} from '../src/services/bankScreenshotExtractor.js';

const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

assert.equal(parseFlexibleAmount('$ 150.000,50'), 150000.5);
assert.equal(parseFlexibleAmount('1.250.000'), 1250000);
assert.equal(parseFlexibleAmount('-85.000,00'), -85000);
assert.equal(parseFlexibleAmount('2,500.75'), 2500.75);
assert.equal(parseFlexibleAmount(''), null);

assert.equal(normalizeCalendarDate('03/12/2026'), '2026-12-03');
assert.equal(normalizeCalendarDate('2026-12-03'), '2026-12-03');
assert.equal(normalizeCalendarDate('31/02/2026'), null);

assert.equal(normalizeCurrency('U$S', 'ARS'), 'USD');
assert.equal(normalizeCurrency('USD', 'ARS'), 'USD');
assert.equal(normalizeCurrency('$', 'USD'), 'ARS');
assert.equal(normalizeCurrency(null, 'USD'), 'USD');

const mov = normalizeExtractedMovement({
    date: '03/12/2026',
    counterparty: '  Taller Gómez  ',
    bankDescription: 'Transferencia enviada CBU 017... - Taller Gómez',
    amount: '150.000,00',
    direction: 'egreso',
    currency: '$'
}, { defaultCurrency: 'USD', sourceFile: 'galicia.png' });

assert.equal(mov.date, '2026-12-03');
assert.equal(mov.counterparty, 'Taller Gómez');
assert.equal(mov.bankDescription, 'Transferencia enviada CBU 017... - Taller Gómez');
assert.equal(mov.amount, 150000);
assert.equal(mov.signedAmount, -150000);
assert.equal(mov.currency, 'ARS');
assert.equal(mov.sourceFile, 'galicia.png');

assert.throws(() => validateScreenshotImages([]), /al menos una captura/i);
assert.throws(
    () => validateScreenshotImages([{ fileName: 'doc.pdf', mimeType: 'application/pdf', base64: TINY_PNG }]),
    /Formato no soportado/i
);

const validated = validateScreenshotImages([
    { fileName: 'cap.jpg', mimeType: 'image/jpg', base64: `data:image/jpeg;base64,${TINY_PNG}` }
]);
assert.equal(validated.length, 1);
assert.equal(validated[0].mimeType, 'image/jpeg');
assert.equal(validated[0].base64, TINY_PNG);

console.log('PASS: bankScreenshotExtractor unit tests.');
