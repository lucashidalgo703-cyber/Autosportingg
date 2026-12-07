import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildMemoryContextForAI,
    computeMemoryOutcomeVariance,
    rankComparableDecisions
} from '../src/utils/businessMemory.js';
import { canAccessBusinessMemory, PERMISSIONS, ROLES } from '../src/utils/adminPermissions.js';

test('computeMemoryOutcomeVariance calcula desvíos exactos con signo sin mutar la proyección original', () => {
    const originalProjection = Object.freeze({
        offeredDifference: 8000000,
        projectedWheelTotalProfit: 3000000,
        projectedWheelOwnProfit: 3000000
    });

    const positive = computeMemoryOutcomeVariance({
        originalProjection,
        chosenDifference: 8500000,
        actualOutcome: {
            actualWheelTotalProfit: 3400000,
            actualWheelOwnProfit: 3400000,
            actualDifference: 8500000
        }
    });
    assert.equal(positive.varianceOwnProfit, 400000);
    assert.equal(positive.varianceTotalProfit, 400000);
    assert.equal(positive.varianceDifference, 0);

    const negative = computeMemoryOutcomeVariance({
        originalProjection,
        chosenDifference: 8500000,
        actualOutcome: {
            actualWheelTotalProfit: 2650000,
            actualWheelOwnProfit: 2650000,
            actualDifference: 8200000
        }
    });
    assert.equal(negative.varianceOwnProfit, -350000);
    assert.equal(negative.varianceDifference, -300000);
});

test('rankComparableDecisions prioriza misma moneda, segmento saliente/entrante y ruedas cerradas con resultado real', () => {
    const records = [
        {
            _id: 'm1',
            carId: 'car-old-1',
            currency: 'ARS',
            decision: 'contraofertar_ideal',
            decisionLabel: 'Contraofertar diferencia ideal',
            reason: 'Priorizamos liquidez antes de fin de mes',
            chosenDifference: 9000000,
            createdAt: '2026-10-20T12:00:00Z',
            outgoingSnapshot: { brand: 'Toyota', model: 'Hilux', year: 2023, vehicleType: 'Pickup', totalHistoricalCost: 20000000 },
            incomingSnapshot: { vehicleLabel: 'Corolla 2022', vehicleType: 'Auto', resaleGross: 16000000 },
            originalProjection: { outgoingAgreedPrice: 24000000, projectedWheelOwnProfit: 4000000 },
            outcome: { status: 'cerrada_completa', actualWheelOwnProfit: 3800000, varianceOwnProfit: -200000, actualTotalWheelDays: 29 }
        },
        {
            _id: 'm2',
            carId: 'car-old-2',
            currency: 'ARS',
            decision: 'aceptar_oferta',
            decisionLabel: 'Aceptar oferta',
            reason: 'Auto chico de rotación muy rápida',
            chosenDifference: 4000000,
            createdAt: '2026-11-01T12:00:00Z',
            outgoingSnapshot: { brand: 'Fiat', model: 'Cronos', year: 2022, vehicleType: 'Auto', totalHistoricalCost: 11000000 },
            incomingSnapshot: { vehicleLabel: 'Mobi 2020', vehicleType: 'Auto', resaleGross: 8000000 },
            originalProjection: { outgoingAgreedPrice: 13000000, projectedWheelOwnProfit: 1500000 },
            outcome: { status: 'pendiente' }
        },
        {
            _id: 'm3',
            carId: 'car-usd',
            currency: 'USD',
            decision: 'aceptar_oferta',
            reason: 'Otra moneda (debe excluirse)',
            createdAt: '2026-11-10T12:00:00Z',
            outgoingSnapshot: { brand: 'Toyota', model: 'Hilux', vehicleType: 'Pickup' },
            incomingSnapshot: { vehicleLabel: 'Corolla', vehicleType: 'Auto', resaleGross: 15000 },
            originalProjection: { outgoingAgreedPrice: 25000, projectedWheelOwnProfit: 3000 },
            outcome: { status: 'cerrada_completa', actualWheelOwnProfit: 3100 }
        }
    ];

    const ranked = rankComparableDecisions(records, {
        currency: 'ARS',
        outgoingVehicleType: 'Pickup',
        incomingVehicleType: 'Auto',
        outgoingBrand: 'Toyota',
        outgoingValue: 24000000,
        incomingResaleGross: 16000000,
        excludeCarId: 'car-current'
    });

    assert.equal(ranked.length, 2); // excluyó USD
    assert.equal(ranked[0].id, 'm1');
    assert.equal(ranked[0].outcome.status, 'cerrada_completa');
    assert.equal(ranked[0].outcome.actualWheelOwnProfit, 3800000);
    assert.ok(ranked[0].matchScore > ranked[1].matchScore);

    const aiCtx = buildMemoryContextForAI(ranked, { currency: 'ARS' });
    assert.equal(aiCtx.totalPrecedentsFound, 2);
    assert.equal(aiCtx.closedWheelsCount, 1);
    assert.equal(aiCtx.precedents[0].projectedOwnProfit, 4000000);
    assert.equal(aiCtx.precedents[0].actualOwnProfit, 3800000);
    assert.equal(aiCtx.precedents[0].varianceOwnProfit, -200000);
});

test('permisos de memoria empresarial: exclusivamente owner; admin, ventas, gestoría, administrativo y solo lectura bloqueados', () => {
    assert.equal(canAccessBusinessMemory({ role: ROLES.OWNER }), true);
    assert.equal(canAccessBusinessMemory({ role: ROLES.ADMIN }), false);
    assert.equal(canAccessBusinessMemory({ role: ROLES.VENTAS }), false);
    assert.equal(canAccessBusinessMemory({ role: ROLES.VENTAS, permissions: [PERMISSIONS.STOCK_NEGOTIATION_READ, PERMISSIONS.STOCK_READ, PERMISSIONS.FINANZAS_READ] }), false);
    assert.equal(canAccessBusinessMemory({ role: ROLES.GESTORIA_CONTABILIDAD }), false);
    assert.equal(canAccessBusinessMemory({ role: ROLES.ADMINISTRATIVO }), false);
    assert.equal(canAccessBusinessMemory({ role: ROLES.SOLO_LECTURA }), false);
    assert.equal(canAccessBusinessMemory(null), false);
});
