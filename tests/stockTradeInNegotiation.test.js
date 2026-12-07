import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateTradeInNegotiation } from '../src/utils/stockNegotiation.js';
import { summarizeComparableOperations } from '../src/utils/stockOpportunityCost.js';
import { canSimulateStockTradeIn, PERMISSIONS, ROLES } from '../src/utils/adminPermissions.js';

const sampleComparableAutos = summarizeComparableOperations([
    { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-09-10', daysToSell: 24, ownCapital: 12000000, ownNetProfit: 1440000, salePrice: 13440000 },
    { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-15', daysToSell: 28, ownCapital: 14000000, ownNetProfit: 1680000, salePrice: 15680000 },
    { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-11-18', daysToSell: 32, ownCapital: 15000000, ownNetProfit: 1800000, salePrice: 16800000 }
], { currency: 'ARS', vehicleType: 'Auto', targetValue: 16000000 });

test('prueba de aceptación: saliente $20M, reventa entrante $16M brutos, prep $1M post-cierre -> mínima $8M, ideal $9M, $1M descontado 1 vez', () => {
    const vehicle = {
        brand: 'Toyota',
        name: 'Hilux SRX',
        vehicleType: 'Pickup',
        year: 2023,
        price: 24000000,
        currency: 'ARS',
        purchasePrice: 19200000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [{ concept: 'Service y cubiertas', amount: 800000, currency: 'ARS', paidBy: 'agency' }],
        createdAt: '2026-10-15T12:00:00Z'
    };

    const res = simulateTradeInNegotiation({
        vehicle,
        daysBreakdown: { totalDays: 53, daysAvailable: 53, intakeDate: '2026-10-15' },
        incomingBenchmark: sampleComparableAutos,
        cashPolicyRule: { mode: 'amount', value: 1500000 },
        input: {
            currency: 'ARS',
            outgoingAgreedPrice: 24000000,
            offeredTradeInValue: 17000000, // diferencia ofrecida = 24M - 17M = 7M
            incomingVehicleLabel: 'Toyota Corolla 2022',
            incomingVehicleType: 'Auto',
            incomingResaleGross: 16000000,
            incomingResaleProvenance: 'estimacion_manual',
            incomingPrepExpenses: 1000000,
            minWheelProfit: 2000000,
            minCashAtClose: 8000000,
            targetWheelProfit: 4000000,
            targetCashAtClose: 8500000,
            counterofferMode: 'adjust_trade_in'
        }
    });

    // Verificación de base y separación de valor de toma vs reventa estimada
    assert.equal(res.outgoing.totalHistoricalCost, 20000000);
    assert.equal(res.incoming.offeredTradeInValue, 17000000);
    assert.equal(res.incoming.resaleGross, 16000000);
    assert.equal(res.incoming.resaleNet, 15000000);
    assert.equal(res.incoming.prepExpensesPostClose, 1000000);
    assert.equal(res.incoming.resaleProvenance, 'estimacion_manual');

    // Oferta recibida: diferencia = 24M - 17M = 7M; ganancia rueda = 7M + 16M - 20M - 1M = 2M; efectivo al cierre = 7M ($1M se paga post-cierre)
    assert.equal(res.offer.offeredDifference, 7000000);
    assert.equal(res.offer.wheelOwnNetProfit, 2000000);
    assert.equal(res.offer.cashAtClose, 7000000);
    assert.equal(res.offer.cashAfterIncomingPrep, 6000000);
    assert.equal(res.offer.verdict, 'below_min');

    // Diferencia mínima exacta = $8.000.000 (restricción determinante: liquidez mínima $8M; ganancia resultante = $3M >= $2M)
    assert.equal(res.counteroffers.minimum.status, 'ready');
    assert.equal(res.counteroffers.minimum.difference, 8000000);
    assert.equal(res.counteroffers.minimum.requiredByProfit, 7000000);
    assert.equal(res.counteroffers.minimum.requiredByLiquidity, 8000000);
    assert.equal(res.counteroffers.minimum.bindingConstraint, 'liquidity');
    assert.equal(res.counteroffers.minimum.wheelOwnNetProfit, 3000000);
    assert.equal(res.counteroffers.minimum.cashAtClose, 8000000);
    // Nuevo valor de toma manteniendo precio saliente $24M -> $24M - $8M = $16M
    assert.equal(res.counteroffers.minimum.newTradeInValue, 16000000);
    assert.equal(res.counteroffers.minimum.tradeInAdjustment, -1000000);

    // Diferencia ideal exacta = $9.000.000 (restricción determinante: ganancia objetivo $4M; efectivo al cierre = $9M >= $8,5M)
    assert.equal(res.counteroffers.ideal.status, 'ready');
    assert.equal(res.counteroffers.ideal.difference, 9000000);
    assert.equal(res.counteroffers.ideal.requiredByProfit, 9000000);
    assert.equal(res.counteroffers.ideal.requiredByLiquidity, 8500000);
    assert.equal(res.counteroffers.ideal.bindingConstraint, 'profit');
    assert.equal(res.counteroffers.ideal.wheelOwnNetProfit, 4000000);
    assert.equal(res.counteroffers.ideal.cashAtClose, 9000000);
    // Nuevo valor de toma manteniendo precio saliente $24M -> $24M - $9M = $15M
    assert.equal(res.counteroffers.ideal.newTradeInValue, 15000000);
    assert.equal(res.counteroffers.ideal.tradeInAdjustment, -2000000);

    // Rotación de la entrante informada
    assert.equal(res.incoming.rotation.sufficient, true);
    assert.equal(res.incoming.rotation.medianRotationDays, 28);
    assert.equal(res.objectives.cashPolicyExtendedAutomatically, false);
});

test('señas ya cobradas no cuentan como efectivo nuevo al cierre y deuda de compra reduce efectivo sin restarse otra vez de la ganancia', () => {
    const vehicleWithDebt = {
        brand: 'Ford',
        name: 'Territory',
        vehicleType: 'SUV',
        year: 2023,
        price: 24000000,
        currency: 'ARS',
        purchasePrice: 20000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [],
        purchasePaymentState: {
            modality: 'pago_parcial',
            status: 'parcial',
            totalCost: 20000000,
            amountPaid: 17000000,
            pendingDebt: 3000000,
            currency: 'ARS'
        },
        createdAt: '2026-10-10T12:00:00Z'
    };

    const res = simulateTradeInNegotiation({
        vehicle: vehicleWithDebt,
        activeReservation: { depositAmount: 500000, depositCurrency: 'ARS' },
        incomingBenchmark: sampleComparableAutos,
        input: {
            currency: 'ARS',
            outgoingAgreedPrice: 24000000,
            offeredTradeInValue: 16000000, // diferencia = 8M
            incomingResaleGross: 16000000,
            incomingPrepExpenses: 1000000,
            minWheelProfit: 2000000,
            minCashAtClose: 6000000
        }
    });

    // Ganancia rueda (8M + 16M - 20M - 1M) = 3M -> deuda de 3M NO se vuelve a restar de la ganancia!
    assert.equal(res.offer.wheelOwnNetProfit, 3000000);
    // Efectivo nuevo al cierre = 8M - 500k (seña ya cobrada) - 3M (deuda exigible) = 4,5M
    assert.equal(res.deposits.alreadyCollectedAmount, 500000);
    assert.equal(res.outgoing.enforceablePurchaseDebt, 3000000);
    assert.equal(res.offer.cashAtClose, 4500000);
    // Para tener $6M de efectivo nuevo al cierre necesita D = 6M + 500k + 3M = 9,5M
    assert.equal(res.counteroffers.minimum.difference, 9500000);
    assert.equal(res.counteroffers.minimum.cashAtClose, 6000000);
});

test('comisiones dependientes del precio se recalculan correctamente al cambiar el precio saliente en contraoferta', () => {
    const vehicle = {
        brand: 'Chevrolet',
        name: 'Tracker',
        vehicleType: 'SUV',
        year: 2023,
        price: 20000000,
        currency: 'ARS',
        purchasePrice: 18000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [],
        createdAt: '2026-10-01T12:00:00Z'
    };

    const res = simulateTradeInNegotiation({
        vehicle,
        commissionSettings: { mode: 'percent', percent: 5, sourceLabel: 'Panel comercial 5%' },
        incomingBenchmark: sampleComparableAutos,
        input: {
            currency: 'ARS',
            outgoingAgreedPrice: 20000000,
            offeredTradeInValue: 12000000,
            incomingResaleGross: 13000000,
            incomingPrepExpenses: 0,
            minWheelProfit: 2000000,
            minCashAtClose: 6000000,
            counterofferMode: 'adjust_outgoing_price'
        }
    });

    // En modo adjust_outgoing_price: P_out = 12M + D; comm1 = 5% * (12M + D) = 600k + 0.05*D
    // Ganancia = D + 13M - 18M - (600k + 0.05*D) = 0.95*D - 5.6M >= 2M -> 0.95*D >= 7.6M -> D >= 8.000.000!
    // Al D = 8.000.000: P_out = 20.000.000, comm1 = 1.000.000, ganancia = 2.000.000, cash = 8M - 1M = 7M >= 6M!
    assert.equal(res.counteroffers.minimum.status, 'ready');
    assert.equal(res.counteroffers.minimum.difference, 8000000);
    assert.equal(res.counteroffers.minimum.newOutgoingPrice, 20000000);
    assert.equal(res.counteroffers.minimum.commissionLeg1, 1000000);
    assert.equal(res.counteroffers.minimum.wheelOwnNetProfit, 2000000);
    assert.equal(res.counteroffers.minimum.cashAtClose, 7000000);
});

test('reparto compartido sin definir marca pendientes efectivo propio, ganancia propia y contraofertas pero conserva importes calculables', () => {
    // Caso A: socio 70/30 sin acuerdo sobre quién recibe efectivo y permuta
    const sharedCar = {
        brand: 'Volkswagen',
        name: 'Amarok V6',
        vehicleType: 'Pickup',
        year: 2023,
        price: 25000000,
        currency: 'ARS',
        purchasePrice: 20000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        investor: { name: 'Socio Sur', percentage: 30 },
        expenses: [],
        createdAt: '2026-10-01T12:00:00Z'
    };

    const res = simulateTradeInNegotiation({
        vehicle: sharedCar,
        incomingBenchmark: null, // también sin comparables
        input: {
            currency: 'ARS',
            outgoingAgreedPrice: 25000000,
            offeredTradeInValue: 16000000,
            incomingResaleGross: 16000000,
            incomingPrepExpenses: 1000000,
            minWheelProfit: 2000000,
            minCashAtClose: 7000000
        }
    });

    // Conserva los importes que SÍ pueden calcularse
    assert.equal(res.offer.offeredDifference, 9000000);
    assert.equal(res.outgoing.totalHistoricalCost, 20000000);
    assert.equal(res.outgoing.ownHistoricalCapital, 14000000);
    assert.equal(res.incoming.resaleNet, 15000000);
    assert.equal(res.offer.wheelTotalNetProfit, 4000000);

    // Señala con precisión los resultados pendientes
    assert.equal(res.offer.wheelOwnNetProfit, null);
    assert.equal(res.offer.cashAtClose, null);
    assert.equal(res.counteroffers.minimum.status, 'pending');
    assert.equal(res.counteroffers.ideal.status, 'pending');
    const pendingKeys = res.pendingFigures.map(p => p.figure);
    assert.ok(pendingKeys.includes('efectivoPropioAlCierre'));
    assert.ok(pendingKeys.includes('gananciaPropiaRueda'));
    assert.ok(pendingKeys.includes('diferenciaMinima'));
    assert.ok(pendingKeys.includes('diferenciaIdeal'));
    assert.ok(pendingKeys.includes('rotacionEntrante'));
});

test('política de contado no se extiende automáticamente a la rueda si faltan objetivos de permuta', () => {
    const vehicle = {
        brand: 'Peugeot',
        name: '208',
        vehicleType: 'Auto',
        year: 2022,
        price: 15000000,
        currency: 'ARS',
        purchasePrice: 12000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [],
        createdAt: '2026-10-01T12:00:00Z'
    };

    const res = simulateTradeInNegotiation({
        vehicle,
        cashPolicyRule: { mode: 'amount', value: 1500000 },
        incomingBenchmark: sampleComparableAutos,
        input: {
            currency: 'ARS',
            outgoingAgreedPrice: 15000000,
            offeredTradeInValue: 9000000,
            incomingResaleGross: 9500000,
            incomingPrepExpenses: 500000
            // sin minWheelProfit ni minCashAtClose
        }
    });

    assert.equal(res.offer.offeredDifference, 6000000);
    assert.equal(res.offer.wheelOwnNetProfit, 3000000);
    assert.equal(res.offer.cashAtClose, 6000000);
    assert.equal(res.counteroffers.minimum.status, 'pending');
    assert.equal(res.counteroffers.ideal.status, 'pending');
    assert.equal(res.objectives.cashPolicyExtendedAutomatically, false);
});

test('permisos de simulación de permuta: estrictamente owner; admin, ventas, gestoría, administrativo y solo lectura bloqueados', () => {
    assert.equal(canSimulateStockTradeIn({ role: ROLES.OWNER }), true);
    assert.equal(canSimulateStockTradeIn({ role: ROLES.ADMIN }), false);
    assert.equal(canSimulateStockTradeIn({ role: ROLES.VENTAS }), false);
    assert.equal(canSimulateStockTradeIn({ role: ROLES.VENTAS, permissions: [PERMISSIONS.STOCK_NEGOTIATION_READ, PERMISSIONS.STOCK_READ, PERMISSIONS.FINANZAS_READ] }), false);
    assert.equal(canSimulateStockTradeIn({ role: ROLES.GESTORIA_CONTABILIDAD }), false);
    assert.equal(canSimulateStockTradeIn({ role: ROLES.ADMINISTRATIVO }), false);
    assert.equal(canSimulateStockTradeIn({ role: ROLES.SOLO_LECTURA }), false);
    assert.equal(canSimulateStockTradeIn(null), false);
});

test('pre-check seña única: si coexisten reserva activa y borrador con la misma seña aplicada, se cuenta una sola vez', () => {
    const vehicle = {
        brand: 'Toyota', name: 'Hilux', vehicleType: 'Pickup', year: 2023,
        price: 24000000, currency: 'ARS', purchasePrice: 20000000, purchaseCurrency: 'ARS',
        agencyOwned: true, expenses: [], createdAt: '2026-10-01T12:00:00Z'
    };
    const res = simulateTradeInNegotiation({
        vehicle,
        activeReservation: { depositAmount: 500000, depositCurrency: 'ARS' },
        draftSale: { _id: '507f1f77bcf86cd799439099', depositAppliedAmount: 500000, depositAppliedCurrency: 'ARS', saleCurrency: 'ARS' },
        incomingBenchmark: sampleComparableAutos,
        input: {
            currency: 'ARS', outgoingAgreedPrice: 24000000, offeredTradeInValue: 16000000,
            incomingResaleGross: 16000000, incomingPrepExpenses: 1000000,
            minWheelProfit: 2000000, minCashAtClose: 7500000
        }
    });
    assert.equal(res.deposits.alreadyCollectedAmount, 500000);
    assert.equal(res.offer.cashAtClose, 7500000); // 8M - 500k (1 sola vez, nunca 1M)
    assert.equal(res.offer.wheelOwnNetProfit, 3000000); // ganancia no duplica ni descuenta la seña
});
