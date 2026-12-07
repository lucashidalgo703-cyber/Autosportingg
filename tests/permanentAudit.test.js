import test from 'node:test';
import assert from 'node:assert/strict';
import {
    AUDIT_RULES,
    evaluateDuplicateCashCollections,
    evaluateSoldUnitsStillOffered,
    evaluateStaleReceivableBalances
} from '../src/utils/permanentAuditRules.js';
import { canAccessPermanentAudit, ROLES } from '../src/utils/adminPermissions.js';

const accA = { _id: 'acc-ars-1', name: 'AUTOSPORT SRL', currency: 'ARS', isActive: true };
const accB = { _id: 'acc-ars-2', name: 'Banco Galicia ARS', currency: 'ARS', isActive: true };
const accountsById = new Map([[accA._id, accA], [accB._id, accB]]);

test('Control 1 (válido): cobro de $500.000 vinculado después a su comprobante bancario genera impacto neto de $500.000 (0 incidencias)', () => {
    const res = evaluateDuplicateCashCollections({
        proofs: [{ _id: 'proof-1', saleId: 'sale-1', amount: 500000, currency: 'ARS', concept: 'Entrega inicial', status: 'linked', transactionId: 'tx-1' }],
        transactions: [
            { _id: 'tx-1', type: 'Ingreso', amount: 500000, currency: 'ARS', status: 'activo', accountId: accA._id, saleId: 'sale-1', idempotencyKey: 'col-1' }
        ],
        accountsById
    });
    assert.equal(res.checkedCount, 1);
    assert.equal(res.incidents.length, 0);
    assert.equal(res.unevaluatedCases.length, 0);
});

test('Control 1 (error real): mismo cobro con dos ingresos activos de $500.000 informa $500.000 de exceso en Caja', () => {
    const res = evaluateDuplicateCashCollections({
        proofs: [{ _id: 'proof-dup', saleId: 'sale-1', amount: 500000, currency: 'ARS', concept: 'Transferencia seña', status: 'linked', transactionId: 'tx-1' }],
        transactions: [
            { _id: 'tx-1', type: 'Ingreso', amount: 500000, currency: 'ARS', status: 'activo', accountId: accA._id, saleId: 'sale-1', idempotencyKey: 'col-dup' },
            { _id: 'tx-2', type: 'Ingreso', amount: 500000, currency: 'ARS', status: 'activo', accountId: accA._id, saleId: 'sale-1', buyerPaymentProofId: 'proof-dup', idempotencyKey: 'buyer-proof:proof-dup' }
        ],
        accountsById
    });
    assert.equal(res.incidents.length, 1);
    const inc = res.incidents[0];
    assert.equal(inc.ruleKey, AUDIT_RULES.DUPLICATE_CASH_COLLECTION.key);
    assert.equal(inc.currency, 'ARS');
    assert.equal(inc.expectedValue, 500000);
    assert.equal(inc.observedValue, 1000000);
    assert.equal(inc.difference, 500000);
    assert.match(inc.differenceLabel, /500\.000.*exceso/i);
});

test('Control 1 (válidos): dos cobros independientes iguales, pago dividido por cuentas y reversión + reemisión', () => {
    const res = evaluateDuplicateCashCollections({
        proofs: [
            // Pago dividido $300k Cuenta A + $200k Cuenta B = $500k
            { _id: 'proof-split', saleId: 'sale-2', amount: 500000, currency: 'ARS', concept: 'Cobro dividido', status: 'confirmed', transactionId: 'tx-s1' },
            // Reversión (anulado) + reemisión (activo) = $500k neto
            { _id: 'proof-reissue', saleId: 'sale-3', amount: 500000, currency: 'ARS', concept: 'Cobro reemitido', status: 'confirmed', transactionId: 'tx-r2' }
        ],
        transactions: [
            // Dos cobros independientes iguales de $500.000 (orígenes distintos)
            { _id: 'tx-ind-1', type: 'Ingreso', amount: 500000, currency: 'ARS', status: 'activo', accountId: accA._id, idempotencyKey: 'indep-1' },
            { _id: 'tx-ind-2', type: 'Ingreso', amount: 500000, currency: 'ARS', status: 'activo', accountId: accA._id, idempotencyKey: 'indep-2' },
            // Pago dividido
            { _id: 'tx-s1', type: 'Ingreso', amount: 300000, currency: 'ARS', status: 'activo', accountId: accA._id, buyerPaymentProofId: 'proof-split' },
            { _id: 'tx-s2', type: 'Ingreso', amount: 200000, currency: 'ARS', status: 'activo', accountId: accB._id, buyerPaymentProofId: 'proof-split' },
            // Reversión + reemisión
            { _id: 'tx-r1', type: 'Ingreso', amount: 500000, currency: 'ARS', status: 'anulado', accountId: accA._id, buyerPaymentProofId: 'proof-reissue' },
            { _id: 'tx-r2', type: 'Ingreso', amount: 500000, currency: 'ARS', status: 'activo', accountId: accA._id, buyerPaymentProofId: 'proof-reissue' }
        ],
        accountsById
    });
    assert.equal(res.incidents.length, 0);
    assert.equal(res.unevaluatedCases.length, 0);
});

test('Control 1 (fuente incompleta): movimiento sin cuenta registrada queda como sin evaluar', () => {
    const res = evaluateDuplicateCashCollections({
        proofs: [{ _id: 'proof-inc', amount: 500000, currency: 'ARS', concept: 'Sin cuenta', status: 'linked', transactionId: 'tx-no-acc' }],
        transactions: [{ _id: 'tx-no-acc', type: 'Ingreso', amount: 500000, currency: 'ARS', status: 'activo', accountId: 'acc-deleted' }],
        accountsById
    });
    assert.equal(res.incidents.length, 0);
    assert.equal(res.unevaluatedCases.length, 1);
});

test('Control 2 (error real + casos válidos): detecta unidad vendida aún disponible, respeta reserva, venta anulada, reingreso posterior y unidad compartida', () => {
    const carsById = new Map([
        // Error real: vendida y sigue Disponible (unidad compartida 70/30)
        ['car-sold-open', {
            _id: 'car-sold-open', brand: 'Toyota', name: 'Hilux SRX', year: 2023, plateOrVin: 'AF801AA',
            status: 'Disponible', sold: false, visibleEnWeb: true, price: 32000000, currency: 'ARS',
            agencyOwned: true, jointOwnership: { hasPartner: true, agencyPercentage: 70, partnerPercentage: 30, partnerName: 'Socio Sur' }
        }],
        // Válido: vendida y retirada correctamente
        ['car-sold-ok', {
            _id: 'car-sold-ok', brand: 'Ford', name: 'Ranger', year: 2022, status: 'Vendido', sold: true, visibleEnWeb: true, price: 28000000, currency: 'ARS', agencyOwned: true
        }],
        // Válido: reservada sin venta finalizada
        ['car-reserved', {
            _id: 'car-reserved', brand: 'Toyota', name: 'Corolla', year: 2022, status: 'Reservado', sold: false, price: 22000000, currency: 'ARS', agencyOwned: true
        }],
        // Válido: venta cancelada -> vuelve a Disponible
        ['car-cancelled', {
            _id: 'car-cancelled', brand: 'Peugeot', name: '208', year: 2023, status: 'Disponible', sold: false, price: 19000000, currency: 'ARS', agencyOwned: true
        }],
        // Válido: vendida antes, reingresada luego en nuevo período de tenencia
        ['car-reentered', {
            _id: 'car-reentered', brand: 'Volkswagen', name: 'Amarok', year: 2021, plateOrVin: 'AE100ZZ',
            status: 'Disponible', sold: false, price: 30000000, currency: 'ARS', agencyOwned: true,
            auditLog: [{ action: 'REINGRESO', details: 'Reingreso por toma en permuta', date: new Date('2026-10-15T12:00:00Z') }]
        }]
    ]);

    const res = evaluateSoldUnitsStillOffered({
        carsById,
        reservationsByCarId: new Map([['car-reserved', [{ _id: 'res-1', vehicleId: 'car-reserved', status: 'activa' }]]]),
        sales: [
            { _id: 'sale-err', vehicleId: 'car-sold-open', status: 'entregada', saleDate: new Date('2026-11-01T15:00:00Z'), salePrice: 32000000, saleCurrency: 'ARS' },
            { _id: 'sale-ok', vehicleId: 'car-sold-ok', status: 'entregada', saleDate: new Date('2026-11-02T15:00:00Z'), salePrice: 28000000, saleCurrency: 'ARS' },
            { _id: 'sale-canc', vehicleId: 'car-cancelled', status: 'cancelada', saleDate: new Date('2026-11-03T15:00:00Z'), salePrice: 19000000, saleCurrency: 'ARS' },
            { _id: 'sale-old', vehicleId: 'car-reentered', status: 'entregada', saleDate: new Date('2026-06-01T15:00:00Z'), salePrice: 27000000, saleCurrency: 'ARS' },
            // Venta con vehículo faltante -> sin evaluar
            { _id: 'sale-missing-car', vehicleId: 'car-ghost', status: 'confirmada', saleDate: new Date('2026-11-10T15:00:00Z'), salePrice: 15000000, saleCurrency: 'ARS' }
        ]
    });

    assert.equal(res.incidents.length, 1);
    assert.equal(res.incidents[0].entityId, 'car-sold-open');
    assert.equal(res.incidents[0].difference, 32000000);
    assert.match(res.incidents[0].verificationMethod, /Inversión compartida.*70%.*30%/);
    assert.equal(res.unevaluatedCases.length, 1);
});

test('Control 3: saldo $2.000.000 con cobro $500.000 -> $1.500.000; comprobante vinculado no vuelve a restar; reversión total devuelve $2.000.000', () => {
    const sale = { _id: 'sale-c3', status: 'confirmada', salePrice: 2000000, saleCurrency: 'ARS' };

    // 1) Válido: $2M - $500k = $1.5M, con comprobante vinculado al mismo cobro (no resta de nuevo)
    const okLinked = evaluateStaleReceivableBalances({
        sales: [sale],
        installments: [{ _id: 'inst-1', saleId: 'sale-c3', installmentNumber: 1, amount: 2000000, paidAmount: 500000, currency: 'ARS', status: 'parcial', dueDate: new Date('2026-12-20') }],
        transactions: [{ _id: 'tx-c1', type: 'Ingreso', amount: 500000, installmentPaidAmountApplied: 500000, currency: 'ARS', status: 'activo', installmentId: 'inst-1', saleId: 'sale-c3' }],
        proofs: [{ _id: 'p-1', targetType: 'installment', targetId: 'inst-1', status: 'linked', transactionId: 'tx-c1' }]
    });
    assert.equal(okLinked.incidents.length, 0);

    // 2) Error: cuota no actualizó paidAmount (sigue informando $2M cuando debería ser $1.5M)
    const errStale = evaluateStaleReceivableBalances({
        sales: [sale],
        installments: [{ _id: 'inst-2', saleId: 'sale-c3', installmentNumber: 1, amount: 2000000, paidAmount: 0, currency: 'ARS', status: 'pendiente', dueDate: new Date('2026-12-20') }],
        transactions: [{ _id: 'tx-c2', type: 'Ingreso', amount: 500000, installmentPaidAmountApplied: 500000, currency: 'ARS', status: 'activo', installmentId: 'inst-2', saleId: 'sale-c3' }],
        proofs: []
    });
    assert.equal(errStale.incidents.length, 1);
    assert.equal(errStale.incidents[0].expectedValue, 1500000);
    assert.equal(errStale.incidents[0].observedValue, 2000000);
    assert.equal(errStale.incidents[0].difference, 500000);

    // 3) Error: comprobante vinculado descontó dos veces (informa $1M en lugar de $1.5M)
    const errDouble = evaluateStaleReceivableBalances({
        sales: [sale],
        installments: [{ _id: 'inst-3', saleId: 'sale-c3', installmentNumber: 1, amount: 2000000, paidAmount: 1000000, currency: 'ARS', status: 'parcial', dueDate: new Date('2026-12-20') }],
        transactions: [{ _id: 'tx-c3', type: 'Ingreso', amount: 500000, installmentPaidAmountApplied: 500000, currency: 'ARS', status: 'activo', installmentId: 'inst-3', saleId: 'sale-c3' }],
        proofs: [{ _id: 'p-3', targetType: 'installment', targetId: 'inst-3', status: 'linked', transactionId: 'tx-c3' }]
    });
    assert.equal(errDouble.incidents.length, 1);
    assert.equal(errDouble.incidents[0].expectedValue, 1500000);
    assert.equal(errDouble.incidents[0].observedValue, 1000000);
    assert.equal(errDouble.incidents[0].difference, -500000);

    // 4) Reversión total del cobro devuelve saldo esperado a $2.000.000
    const okReversed = evaluateStaleReceivableBalances({
        sales: [sale],
        installments: [{ _id: 'inst-4', saleId: 'sale-c3', installmentNumber: 1, amount: 2000000, paidAmount: 0, currency: 'ARS', status: 'pendiente', dueDate: new Date('2026-12-20') }],
        transactions: [{ _id: 'tx-c4', type: 'Ingreso', amount: 500000, installmentPaidAmountApplied: 500000, currency: 'ARS', status: 'anulado', installmentId: 'inst-4', saleId: 'sale-c3' }],
        proofs: []
    });
    assert.equal(okReversed.incidents.length, 0);

    // 5) Reversión total sin restaurar paidAmount -> incidencia (esperado $2M vs observado $1.5M)
    const errUnreversed = evaluateStaleReceivableBalances({
        sales: [sale],
        installments: [{ _id: 'inst-5', saleId: 'sale-c3', installmentNumber: 1, amount: 2000000, paidAmount: 500000, currency: 'ARS', status: 'parcial', dueDate: new Date('2026-12-20') }],
        transactions: [{ _id: 'tx-c5', type: 'Ingreso', amount: 500000, installmentPaidAmountApplied: 500000, currency: 'ARS', status: 'anulado', installmentId: 'inst-5', saleId: 'sale-c3' }],
        proofs: []
    });
    assert.equal(errUnreversed.incidents.length, 1);
    assert.equal(errUnreversed.incidents[0].expectedValue, 2000000);
    assert.equal(errUnreversed.incidents[0].observedValue, 1500000);
    assert.equal(errUnreversed.incidents[0].difference, -500000);

    // 6) Ajuste autorizado (pagada_manual) respetado sin falso positivo
    const okManual = evaluateStaleReceivableBalances({
        sales: [sale],
        installments: [{ _id: 'inst-6', saleId: 'sale-c3', installmentNumber: 1, amount: 2000000, paidAmount: 2000000, currency: 'ARS', status: 'pagada_manual', dueDate: new Date('2026-12-20') }],
        transactions: [],
        proofs: []
    });
    assert.equal(okManual.incidents.length, 0);
});

test('Permisos: auditoría empresarial permanente reservada exclusivamente al propietario (owner)', () => {
    assert.equal(canAccessPermanentAudit({ role: ROLES.OWNER }), true);
    for (const role of [ROLES.ADMIN, ROLES.VENTAS, ROLES.GESTORIA_CONTABILIDAD, ROLES.ADMINISTRATIVO, ROLES.SOLO_LECTURA]) {
        assert.equal(canAccessPermanentAudit({ role, permissions: ['auditoria.read', 'finanzas.read'] }), false);
    }
    assert.equal(canAccessPermanentAudit(null), false);
});
