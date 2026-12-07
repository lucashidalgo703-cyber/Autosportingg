import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePurchaseSeasonality } from '../src/utils/purchaseSeasonality.js';

test('Aceptación 1: evaluación el 15/12/2026 con plazo supuesto de 30 días -> salida 14/01/2027, cruce de año visible y sin quita automática', () => {
    const res = evaluatePurchaseSeasonality({
        evaluationDate: '2026-12-15',
        segment: 'Pickup',
        currency: 'ARS',
        condition: 'Usado',
        manualRotationDays: 30,
        closedSales: [],
        openUnits: [],
        externalIndicators: []
    });

    assert.equal(res.evaluationDate, '2026-12-15');
    assert.equal(res.evaluationDateAr, '15/12/2026');
    assert.equal(res.exitWindow.source, 'supuesto_manual');
    assert.equal(res.exitWindow.isManualAssumption, true);
    assert.equal(res.exitWindow.daysUsed, 30);
    assert.equal(res.exitWindow.estimatedExitDate, '2027-01-14');
    assert.equal(res.exitWindow.estimatedExitDateAr, '14/01/2027');
    assert.equal(res.calendarEvents.crossesYearChange, true);
    assert.ok(res.calendarEvents.events.some(e => e.key === 'cruce_anio_dic_ene' && e.kind === 'evento_calendario'));
    assert.ok(res.calendarEvents.events.some(e => e.key === 'vacaciones_verano'));
    assert.equal(res.yearChangeValuationRule.automaticDiscountApplied, false);
    assert.equal(res.yearChangeValuationRule.automaticDiscountPct, 0);
    assert.equal(res.outsideCashAndProfitability, true);
});

test('Aceptación 2: historial ago-nov de un solo año deja efecto de enero indeterminado y cuenta saliente cerrada + entrante abierta en permuta', () => {
    const res = evaluatePurchaseSeasonality({
        evaluationDate: '2026-12-15',
        segment: 'Auto',
        currency: 'ARS',
        condition: 'Usado',
        manualRotationDays: 30,
        closedSales: [
            {
                carId: 'car-1',
                saleId: 'sale-1',
                label: 'Toyota Corolla 2022',
                segment: 'Auto',
                condition: 'Usado',
                currency: 'ARS',
                intakeDate: '2026-08-05',
                saleDate: '2026-08-29',
                salePrice: 22000000
            },
            {
                carId: 'car-2',
                saleId: 'sale-2',
                label: 'Volkswagen Polo 2023',
                segment: 'Auto',
                condition: 'Usado',
                currency: 'ARS',
                intakeDate: '2026-09-02',
                saleDate: '2026-09-25',
                salePrice: 20500000
            },
            // Permuta: saliente cerrada el 20/10/2026
            {
                carId: 'car-3-outgoing',
                saleId: 'sale-3-tradein',
                label: 'Chevrolet Cruze 2022',
                segment: 'Auto',
                condition: 'Usado',
                currency: 'ARS',
                intakeDate: '2026-09-18',
                saleDate: '2026-10-20',
                salePrice: 23500000,
                paymentMethod: 'permuta',
                hasTradeIn: true
            },
            {
                carId: 'car-4',
                saleId: 'sale-4',
                label: 'Peugeot 208 2023',
                segment: 'Auto',
                condition: 'Usado',
                currency: 'ARS',
                intakeDate: '2026-10-15',
                saleDate: '2026-11-18',
                salePrice: 19800000
            }
        ],
        // Permuta: entrante recibida el 20/10/2026 aún pendiente de reventa al 15/12/2026 (antigüedad 56 días)
        openUnits: [
            {
                carId: 'car-3-incoming',
                label: 'Fiat Cronos 2022',
                segment: 'Auto',
                condition: 'Usado',
                currency: 'ARS',
                status: 'Disponible',
                intakeDate: '2026-10-20',
                isTradeInOrigin: true
            }
        ]
    });

    assert.equal(res.rotation.closedSalesCount, 4);
    assert.equal(res.rotation.openUnitsCount, 1);
    assert.equal(res.rotation.openUnitsAging.count, 1);
    assert.equal(res.rotation.openUnitsAging.medianAgingDays, 56);
    assert.equal(res.rotation.openUnitsAging.units[0].isTradeInOrigin, true);
    assert.match(res.rotation.openUnitsAging.label, /no es plazo de venta realizado/i);

    // Meses visibles: ago a nov 2026
    assert.equal(res.observedPeriod.from, '2026-08-05');
    assert.equal(res.observedPeriod.to, '2026-11-18');
    assert.equal(res.autosportingHistory.primaryTargetMonth, 1); // Enero (salida 14/01/2027)
    assert.equal(res.autosportingHistory.comparableCyclesCount, 0);
    assert.equal(res.autosportingHistory.targetPeriodEffectStatus, 'indeterminado');
    assert.equal(res.autosportingHistory.canClaimRepeatingPattern, false);
    assert.equal(res.buyNowVsWait.canCompare, false);
});

test('Aceptación 3: indicador publicado después de la fecha evaluada queda excluido aunque describa un período anterior; dato nacional conserva etiqueta de alcance', () => {
    const res = evaluatePurchaseSeasonality({
        evaluationDate: '2026-12-15',
        segment: 'Auto',
        currency: 'ARS',
        condition: 'Usado',
        manualRotationDays: 30,
        externalIndicators: [
            // Publicado el 20/12/2026 describiendo noviembre 2026 -> DEBE quedar excluido!
            {
                key: 'transferencias_usados',
                label: 'Transferencias de usados (noviembre 2026)',
                value: 142500,
                unit: 'unidades',
                referencePeriod: '2026-11',
                publishedAt: '2026-12-20',
                source: 'CCA / DNRPA',
                geographicScope: 'Nacional',
                vehicleSegmentScope: 'usados'
            },
            // Publicado el 05/12/2026 describiendo noviembre 2026 -> ACTIVO y conserva etiqueta Nacional + 0 km
            {
                key: 'patentamientos_0km',
                label: 'Patentamientos 0 km (noviembre 2026)',
                value: 38200,
                unit: 'unidades',
                referencePeriod: '2026-11',
                publishedAt: '2026-12-05',
                source: 'ACARA',
                geographicScope: 'Nacional',
                vehicleSegmentScope: '0km'
            },
            // Dólar fechado al 15/12/2026 -> ACTIVO
            {
                key: 'dolar_blue',
                label: 'Dólar Blue (venta)',
                value: 1480,
                unit: 'ARS / USD',
                referencePeriod: '2026-12',
                publishedAt: '2026-12-15',
                source: 'Ámbito Financiero',
                geographicScope: 'Nacional',
                vehicleSegmentScope: 'macro'
            }
        ]
    });

    assert.equal(res.externalContext.activeIndicators.length, 2);
    assert.equal(res.externalContext.excludedFutureIndicators.length, 1);
    assert.equal(res.externalContext.excludedFutureIndicators[0].key, 'transferencias_usados');
    assert.match(res.externalContext.excludedFutureIndicators[0].exclusionReason, /después de la fecha evaluada/i);

    const pat = res.externalContext.activeIndicators.find(i => i.key === 'patentamientos_0km');
    assert.ok(pat);
    assert.equal(pat.geographicScope, 'Nacional');
    assert.match(pat.geographicNotice, /Alcance nacional/i);
    assert.equal(pat.vehicleSegmentScope, '0km');
    assert.match(pat.segmentNotice, /0 km.*diferenciado.*usados/i);

    // Como transferencias_usados fue excluido, aparece en missingSeries
    assert.ok(res.externalContext.missingSeries.some(m => m.key === 'transferencias_usados'));
});

test('análisis con fecha pasada solo usa datos disponibles a esa fecha y convierte ventas posteriores en unidades abiertas', () => {
    const res = evaluatePurchaseSeasonality({
        evaluationDate: '2026-10-15',
        segment: 'Auto',
        currency: 'ARS',
        condition: 'Usado',
        manualRotationDays: 20,
        closedSales: [
            // Vendido antes del 15/10 -> cerrada
            {
                carId: 'past-1',
                saleId: 's-1',
                label: 'Auto A',
                segment: 'Auto',
                condition: 'Usado',
                currency: 'ARS',
                intakeDate: '2026-09-01',
                saleDate: '2026-10-01',
                salePrice: 18000000
            },
            // Ingresó el 01/10 pero se vendió recién el 05/11 -> al 15/10 estaba ABIERTA (14 días)!
            {
                carId: 'past-2',
                saleId: 's-2',
                label: 'Auto B',
                segment: 'Auto',
                condition: 'Usado',
                currency: 'ARS',
                intakeDate: '2026-10-01',
                saleDate: '2026-11-05',
                salePrice: 19000000
            },
            // Ingresó el 20/10 (después del 15/10) -> NO existía, debe excluirse
            {
                carId: 'future-3',
                saleId: 's-3',
                label: 'Auto C',
                segment: 'Auto',
                condition: 'Usado',
                currency: 'ARS',
                intakeDate: '2026-10-20',
                saleDate: '2026-11-10',
                salePrice: 20000000
            }
        ]
    });

    assert.equal(res.rotation.closedSalesCount, 1);
    assert.equal(res.rotation.openUnitsCount, 1);
    assert.equal(res.rotation.openUnitsAging.units[0].carId, 'past-2');
    assert.equal(res.rotation.openUnitsAging.units[0].agingDays, 14);
});

test('una baja en ventas con menor stock disponible y tasa de salida similar NO atribuye menor demanda', () => {
    // 2 ciclos de enero con solo 1 unidad disponible y 1 vendida (100% salida),
    // vs octubre/noviembre con 4 unidades disponibles y 4 vendidas (100% salida).
    const closedSales = [
        // Enero 2025: 1 disponible, 1 vendida
        { carId: 'e25-1', saleId: 'se25-1', segment: 'SUV', condition: 'Usado', currency: 'ARS', intakeDate: '2025-01-02', saleDate: '2025-01-22', salePrice: 30000000 },
        // Enero 2026: 1 disponible, 1 vendida
        { carId: 'e26-1', saleId: 'se26-1', segment: 'SUV', condition: 'Usado', currency: 'ARS', intakeDate: '2026-01-03', saleDate: '2026-01-23', salePrice: 32000000 },
        // Enero 2026 segunda unidad para llegar a 3 ventas en enero (2 ciclos, avg 1.5 ventas / 1.5 stock vs baseline 4 ventas / 4 stock)
        { carId: 'e26-2', saleId: 'se26-2', segment: 'SUV', condition: 'Usado', currency: 'ARS', intakeDate: '2026-01-05', saleDate: '2026-01-25', salePrice: 32500000 },
        // Octubre 2026: 4 disponibles, 4 vendidas
        { carId: 'o26-1', saleId: 'so26-1', segment: 'SUV', condition: 'Usado', currency: 'ARS', intakeDate: '2026-10-01', saleDate: '2026-10-21', salePrice: 33000000 },
        { carId: 'o26-2', saleId: 'so26-2', segment: 'SUV', condition: 'Usado', currency: 'ARS', intakeDate: '2026-10-02', saleDate: '2026-10-22', salePrice: 33500000 },
        { carId: 'o26-3', saleId: 'so26-3', segment: 'SUV', condition: 'Usado', currency: 'ARS', intakeDate: '2026-10-03', saleDate: '2026-10-23', salePrice: 34000000 },
        { carId: 'o26-4', saleId: 'so26-4', segment: 'SUV', condition: 'Usado', currency: 'ARS', intakeDate: '2026-10-04', saleDate: '2026-10-24', salePrice: 34500000 }
    ];

    const res = evaluatePurchaseSeasonality({
        evaluationDate: '2026-12-26',
        segment: 'SUV',
        currency: 'ARS',
        condition: 'Usado',
        closedSales
    });

    assert.equal(res.exitWindow.source, 'rotacion_observada');
    assert.equal(res.autosportingHistory.primaryTargetMonth, 1);
    assert.equal(res.autosportingHistory.comparableCyclesCount, 2);
    assert.equal(res.autosportingHistory.inventoryConfounding.detected, true);
    assert.match(res.autosportingHistory.inventoryConfounding.message, /no alcanza para atribuir menor demanda/i);
    assert.equal(res.buyNowVsWait.canCompare, false);
});

test('con 2+ ciclos comparables y stock comparable habilita comparación en una frase comprar hoy vs esperar con supuesto explícito', () => {
    const closedSales = [
        // Enero 2025: 2 ventas lentas (45d) sobre 3 disponibles
        { carId: 'j25-1', saleId: 'sj25-1', segment: 'Pickup', condition: 'Usado', currency: 'ARS', intakeDate: '2024-12-01', saleDate: '2025-01-15', salePrice: 38000000 },
        { carId: 'j25-2', saleId: 'sj25-2', segment: 'Pickup', condition: 'Usado', currency: 'ARS', intakeDate: '2024-12-05', saleDate: '2025-01-20', salePrice: 39000000 },
        // Enero 2026: 2 ventas lentas (48d) sobre 3 disponibles
        { carId: 'j26-1', saleId: 'sj26-1', segment: 'Pickup', condition: 'Usado', currency: 'ARS', intakeDate: '2025-12-01', saleDate: '2026-01-18', salePrice: 41000000 },
        { carId: 'j26-2', saleId: 'sj26-2', segment: 'Pickup', condition: 'Usado', currency: 'ARS', intakeDate: '2025-12-02', saleDate: '2026-01-20', salePrice: 42000000 },
        // Octubre 2026: 3 ventas rápidas (20d) sobre 3 disponibles
        { carId: 'o26-1', saleId: 'so26-1', segment: 'Pickup', condition: 'Usado', currency: 'ARS', intakeDate: '2026-10-01', saleDate: '2026-10-21', salePrice: 43000000 },
        { carId: 'o26-2', saleId: 'so26-2', segment: 'Pickup', condition: 'Usado', currency: 'ARS', intakeDate: '2026-10-03', saleDate: '2026-10-23', salePrice: 43500000 },
        { carId: 'o26-3', saleId: 'so26-3', segment: 'Pickup', condition: 'Usado', currency: 'ARS', intakeDate: '2026-10-05', saleDate: '2026-10-25', salePrice: 44000000 }
    ];

    const res = evaluatePurchaseSeasonality({
        evaluationDate: '2026-12-15',
        segment: 'Pickup',
        currency: 'ARS',
        condition: 'Usado',
        closedSales
    });

    assert.equal(res.exitWindow.source, 'rotacion_observada');
    assert.equal(res.autosportingHistory.comparableCyclesCount, 2);
    assert.equal(res.autosportingHistory.canClaimRepeatingPattern, true);
    assert.equal(res.buyNowVsWait.canCompare, true);
    assert.ok(res.buyNowVsWait.summarySentence.length > 20);
    assert.match(res.buyNowVsWait.supportingAssumption, /Supuesto:/);
});
