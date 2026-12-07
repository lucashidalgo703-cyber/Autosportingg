import test from 'node:test';
import assert from 'node:assert/strict';
import {
    calculateStockOpportunityCost,
    compareOpportunityScenarios,
    summarizeComparableOperations
} from '../src/utils/stockOpportunityCost.js';
import { canReadStockOpportunityCost, PERMISSIONS, ROLES } from '../src/utils/adminPermissions.js';

test('comparación directa: $10.700.000 al reinvertir vs $10.400.000 al mantener da ventaja +$300.000 a reinvertir', () => {
    const cmp = compareOpportunityScenarios({
        reinvestFinalOwnNetValue: 10700000,
        holdFinalOwnNetValue: 10400000,
        currency: 'ARS',
        horizonDays: 30
    });

    assert.equal(cmp.calculable, true);
    assert.equal(cmp.difference, 300000);
    assert.equal(cmp.advantage, 'sell_and_reinvest');
    assert.equal(cmp.advantageLabel, 'Vender hoy y reinvertir');
    assert.equal(cmp.estimateLabel, 'Estimación a 30 días');
});

test('comparación directa invertida: $10.400.000 al reinvertir vs $10.700.000 al mantener da -$300.000 y favorece mantener', () => {
    const cmp = compareOpportunityScenarios({
        reinvestFinalOwnNetValue: 10400000,
        holdFinalOwnNetValue: 10700000,
        currency: 'ARS',
        horizonDays: 30
    });

    assert.equal(cmp.calculable, true);
    assert.equal(cmp.difference, -300000);
    assert.equal(cmp.advantage, 'hold');
    assert.equal(cmp.advantageLabel, 'Mantener la unidad');
    assert.equal(cmp.estimateLabel, 'Estimación a 30 días');
});

test('cálculo completo de unidad reproduce exactamente $10.700.000 vs $10.400.000 y su inversión de ventaja', () => {
    // Unidad 100% propia: costo $9.000.000, precio publicado $10.400.000.
    // Oferta vigente hoy: $10.000.000 contado.
    // Benchmark comparable: margen mediano 7% en 30 días -> $10.000.000 * 1.07 = $10.700.000 al reinvertir vs $10.400.000 al mantener (+$300.000).
    const vehicle = {
        brand: 'Toyota',
        name: 'Corolla',
        vehicleType: 'Auto',
        year: 2022,
        price: 10400000,
        currency: 'ARS',
        purchasePrice: 9000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [],
        createdAt: '2026-10-15T12:00:00Z'
    };

    const benchmarkFavorReinvest = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-10', daysToSell: 25, ownCapital: 10000000, ownNetProfit: 700000, salePrice: 10700000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-25', daysToSell: 30, ownCapital: 10000000, ownNetProfit: 700000, salePrice: 10700000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-11-12', daysToSell: 28, ownCapital: 10000000, ownNetProfit: 700000, salePrice: 10700000 }
    ], { currency: 'ARS', vehicleType: 'Auto', targetValue: 10000000 });

    const favorReinvest = calculateStockOpportunityCost({
        vehicle,
        daysBreakdown: { totalDays: 53, daysAvailable: 53, daysPublished: 53, daysPaused: 0, daysReserved: 0, intakeDate: '2026-10-15' },
        exitOffer: {
            price: 10000000,
            currency: 'ARS',
            isVerifiedOffer: true,
            sourceType: 'oferta_vigente_reserva',
            sourceLabel: 'Oferta vigente (Reserva activa con seña)'
        },
        comparableBenchmark: benchmarkFavorReinvest
    });

    assert.equal(favorReinvest.status, 'ready');
    assert.equal(favorReinvest.stockDays.totalDays, 53);
    assert.equal(favorReinvest.capital.ownHistoricalCapital, 9000000);
    assert.equal(favorReinvest.sellToday.netOwnReinvestableCash, 10000000);
    assert.equal(favorReinvest.sellToday.differsFromHistoricalCost, true);
    assert.equal(favorReinvest.exitPrice.isVerifiedOffer, true);
    assert.equal(favorReinvest.holdScenario.finalOwnNetValue, 10400000);
    assert.equal(favorReinvest.reinvestScenario.finalOwnNetValue, 10700000);
    assert.equal(favorReinvest.comparison.difference, 300000);
    assert.equal(favorReinvest.comparison.advantage, 'sell_and_reinvest');

    // Invertido: publicado $10.700.000, oferta hoy $10.000.000 con margen comparable 4% -> $10.400.000 reinvertir vs $10.700.000 mantener (-$300.000)
    const benchmarkFavorHold = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-10', daysToSell: 25, ownCapital: 10000000, ownNetProfit: 400000, salePrice: 10400000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-25', daysToSell: 30, ownCapital: 10000000, ownNetProfit: 400000, salePrice: 10400000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-11-12', daysToSell: 28, ownCapital: 10000000, ownNetProfit: 400000, salePrice: 10400000 }
    ], { currency: 'ARS', vehicleType: 'Auto', targetValue: 10000000 });

    const favorHold = calculateStockOpportunityCost({
        vehicle: { ...vehicle, price: 10700000 },
        daysBreakdown: { totalDays: 53, daysAvailable: 53, daysPublished: 53, daysPaused: 0, daysReserved: 0, intakeDate: '2026-10-15' },
        exitOffer: {
            price: 10000000,
            currency: 'ARS',
            isVerifiedOffer: true,
            sourceType: 'oferta_vigente_reserva',
            sourceLabel: 'Oferta vigente (Reserva activa con seña)'
        },
        comparableBenchmark: benchmarkFavorHold
    });

    assert.equal(favorHold.status, 'ready');
    assert.equal(favorHold.holdScenario.finalOwnNetValue, 10700000);
    assert.equal(favorHold.reinvestScenario.finalOwnNetValue, 10400000);
    assert.equal(favorHold.comparison.difference, -300000);
    assert.equal(favorHold.comparison.advantage, 'hold');
});

test('participación distinta del 50 % (70 % AutoSporting / 30 % socio): liquida socio, cuenta gastos una sola vez y separa costo histórico de efectivo liberable', () => {
    const vehicle = {
        brand: 'Ford',
        name: 'Ranger',
        vehicleType: 'Pickup',
        year: 2023,
        price: 12000000,
        currency: 'ARS',
        purchasePrice: 10000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        investor: { name: 'Socio Patagonia', percentage: 30 },
        expenses: [
            { concept: 'Service y cubiertas', amount: 500000, currency: 'ARS', paidBy: 'agency' }
        ],
        createdAt: '2026-10-01T12:00:00Z'
    };

    // Costo total = 10.000.000 + 500.000 = 10.500.000
    // Capital propio = 7.000.000 (70%) + 500.000 (gasto 100% agencia) = 7.500.000
    // Capital socio = 3.000.000 (30%)
    // Borrador venta: $12.000.000 con gasto comercial $100.000 y comisión 0%
    // Ganancia neta operación = 12.000.000 - 10.500.000 - 100.000 = 1.400.000 (gastos contados 1 vez)
    // Socio 30% ganancia = 420.000 -> liquidación socio = 3.000.000 + 420.000 = 3.420.000
    // Efectivo propio neto liberable hoy = 12.000.000 - 100.000 - 3.420.000 = 8.480.000 (== 7.500.000 + 980.000)
    const draftSale = {
        _id: '507f1f77bcf86cd799439011',
        salePrice: 12000000,
        saleCurrency: 'ARS',
        saleExpenses: [{ description: 'Gestoría comercial', amount: 100000, currency: 'ARS' }],
        commissionSettings: { mode: 'fixed', extraAmount: 0 },
        tradeIns: [],
        financingDetails: { hasFinancing: false }
    };

    const benchmark = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'Pickup', saleDate: '2026-09-15', daysToSell: 45, ownCapital: 8000000, ownNetProfit: 960000, salePrice: 11500000 },
        { currency: 'ARS', vehicleType: 'Pickup', saleDate: '2026-10-12', daysToSell: 45, ownCapital: 8500000, ownNetProfit: 1020000, salePrice: 12000000 },
        { currency: 'ARS', vehicleType: 'Pickup', saleDate: '2026-11-18', daysToSell: 45, ownCapital: 9000000, ownNetProfit: 1080000, salePrice: 12500000 }
    ], { currency: 'ARS', vehicleType: 'Pickup', targetValue: 12000000 });

    const res = calculateStockOpportunityCost({
        vehicle,
        draftSale,
        comparableBenchmark: benchmark,
        customReinvestParticipationPct: 70
    });

    assert.equal(res.status, 'ready');
    assert.equal(res.ownership.agencyPct, 70);
    assert.equal(res.ownership.partnerPct, 30);
    assert.equal(res.capital.totalHistoricalCost, 10500000);
    assert.equal(res.capital.ownHistoricalCapital, 7500000);
    assert.equal(res.capital.partnerHistoricalCapital, 3000000);
    assert.equal(res.sellToday.saleExpensesTotal, 100000);
    assert.equal(res.sellToday.netSaleProfit, 1400000);
    assert.equal(res.sellToday.partnerSettlement, 3420000);
    assert.equal(res.sellToday.netOwnReinvestableCash, 8480000);

    // Rotación mediana es 45 días (> 30 días): al día 30 queda vehículo de reemplazo sin vender -> cash = 0 y valor neto estimado separado
    assert.equal(res.reinvestScenario.reinvestmentAgencyParticipationPct, 70);
    assert.equal(res.reinvestScenario.hasUnsoldVehicleAtHorizon, true);
    assert.equal(res.reinvestScenario.cashAtHorizon, 0);
    assert.equal(res.reinvestScenario.unsoldVehicleOwnNetValueAtHorizon, 9158400); // 8.480.000 + (8.480.000 * 12% * 30/45) = 8.480.000 + 678.400
    assert.equal(res.holdScenario.hasUnsoldVehicleAtHorizon, true);
    assert.equal(res.holdScenario.cashAtHorizon, 0);
    assert.equal(res.holdScenario.unsoldVehicleOwnNetValueAtHorizon, 8480000);
    assert.equal(res.comparison.difference, 678400);
    assert.equal(res.comparison.advantage, 'sell_and_reinvest');
});

test('excluye cuotas pendientes y vehículos recibidos en permuta del efectivo reinvertible', () => {
    const vehicle = {
        brand: 'Volkswagen',
        name: 'Amarok',
        vehicleType: 'Pickup',
        year: 2021,
        price: 15000000,
        currency: 'ARS',
        purchasePrice: 12000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [],
        createdAt: '2026-10-01T12:00:00Z'
    };

    const draftSale = {
        _id: '507f1f77bcf86cd799439012',
        salePrice: 15000000,
        saleCurrency: 'ARS',
        saleExpenses: [{ description: 'Gastos cierre', amount: 200000, currency: 'ARS' }],
        commissionSettings: { mode: 'fixed', extraAmount: 0 },
        tradeIns: [{ brand: 'Fiat', model: 'Cronos', year: 2020, estimatedValue: 6000000, currency: 'ARS' }],
        financingDetails: { hasFinancing: true, financedBalance: 4000000 }
    };

    const benchmark = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'Pickup', saleDate: '2026-09-10', daysToSell: 20, ownCapital: 5000000, ownNetProfit: 500000, salePrice: 5500000 },
        { currency: 'ARS', vehicleType: 'Pickup', saleDate: '2026-10-10', daysToSell: 25, ownCapital: 5000000, ownNetProfit: 500000, salePrice: 5500000 },
        { currency: 'ARS', vehicleType: 'Pickup', saleDate: '2026-11-10', daysToSell: 28, ownCapital: 5000000, ownNetProfit: 500000, salePrice: 5500000 }
    ], { currency: 'ARS', vehicleType: 'Pickup', targetValue: 15000000 });

    const res = calculateStockOpportunityCost({
        vehicle,
        draftSale,
        comparableBenchmark: benchmark
    });

    assert.equal(res.status, 'ready');
    // Efectivo cobrado hoy = 15.000.000 - 6.000.000 (permuta) - 4.000.000 (cuotas) = 5.000.000; menos 200.000 gastos = 4.800.000 reinvertibles
    assert.equal(res.sellToday.excludedFromReinvestableCash.tradeInsAmount, 6000000);
    assert.equal(res.sellToday.excludedFromReinvestableCash.pendingInstallmentsAmount, 4000000);
    assert.equal(res.sellToday.netOwnReinvestableCash, 4800000);
    assert.equal(res.reinvestScenario.reinvestableOwnCashDeployed, 4800000);
    // Ganancia reinversión solo sobre los 4.800.000 (10% = 480.000), NO sobre los 10.000.000 de permuta+cuotas
    assert.equal(res.reinvestScenario.expectedOwnProfitAtHorizon, 480000);
    assert.equal(res.reinvestScenario.nonCashFromOriginalSale, 10000000);
});

test('precio publicado sin oferta vigente se rotula como estimación y advierte que no acredita venta hoy', () => {
    const vehicle = {
        brand: 'Peugeot',
        name: '208',
        vehicleType: 'Auto',
        year: 2022,
        price: 11000000,
        currency: 'ARS',
        purchasePrice: 9000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [],
        createdAt: '2026-11-01T12:00:00Z'
    };

    const benchmark = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-09-01', daysToSell: 20, ownCapital: 9000000, ownNetProfit: 900000, salePrice: 9900000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-01', daysToSell: 25, ownCapital: 9000000, ownNetProfit: 900000, salePrice: 9900000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-11-01', daysToSell: 22, ownCapital: 9000000, ownNetProfit: 900000, salePrice: 9900000 }
    ], { currency: 'ARS', vehicleType: 'Auto', targetValue: 11000000 });

    const res = calculateStockOpportunityCost({ vehicle, comparableBenchmark: benchmark });
    assert.equal(res.status, 'ready');
    assert.equal(res.exitPrice.isVerifiedOffer, false);
    assert.equal(res.exitPrice.sourceType, 'estimacion_precio_publicado');
    assert.match(res.exitPrice.warning, /no acredita/i);
});

test('historial insuficiente (< 3 operaciones cerradas comparables) devuelve datos insuficientes con dato faltante', () => {
    const vehicle = {
        brand: 'Chevrolet',
        name: 'Cruze',
        vehicleType: 'Auto',
        year: 2022,
        price: 12000000,
        currency: 'ARS',
        purchasePrice: 10000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [],
        createdAt: '2026-10-01T12:00:00Z'
    };

    const insufficientBenchmark = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-10', daysToSell: 25, ownCapital: 9000000, ownNetProfit: 900000, salePrice: 9900000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-11-05', daysToSell: 30, ownCapital: 9500000, ownNetProfit: 950000, salePrice: 10450000 }
    ], { currency: 'ARS', vehicleType: 'Auto', targetValue: 12000000 });

    assert.equal(insufficientBenchmark.sufficient, false);
    assert.equal(insufficientBenchmark.sampleSize, 2);

    const res = calculateStockOpportunityCost({ vehicle, comparableBenchmark: insufficientBenchmark });
    assert.equal(res.status, 'insufficient_data');
    assert.equal(res.statusLabel, 'Datos insuficientes');
    assert.equal(res.comparison.calculable, false);
    assert.ok(res.missingData.some((m) => m.field === 'comparableHistory' && /mínimo requerido: 3/i.test(m.message)));
});

test('permisos: acceso estrictamente reservado al propietario (owner); admin, ventas, gestoría, administrativo y solo lectura bloqueados', () => {
    assert.equal(canReadStockOpportunityCost({ role: ROLES.OWNER }), true);
    assert.equal(canReadStockOpportunityCost({ role: ROLES.ADMIN }), false);
    assert.equal(canReadStockOpportunityCost({ role: ROLES.ADMIN, permissions: [PERMISSIONS.STOCK_READ, PERMISSIONS.FINANZAS_READ, PERMISSIONS.RENTABILIDAD_READ] }), false);
    assert.equal(canReadStockOpportunityCost({ role: ROLES.VENTAS }), false);
    assert.equal(canReadStockOpportunityCost({
        role: ROLES.VENTAS,
        permissions: [PERMISSIONS.STOCK_READ, PERMISSIONS.FINANZAS_READ, PERMISSIONS.RENTABILIDAD_READ]
    }), false);
    assert.equal(canReadStockOpportunityCost({ role: ROLES.GESTORIA_CONTABILIDAD }), false);
    assert.equal(canReadStockOpportunityCost({ role: ROLES.ADMINISTRATIVO }), false);
    assert.equal(canReadStockOpportunityCost({ role: ROLES.SOLO_LECTURA }), false);
    assert.equal(canReadStockOpportunityCost(null), false);
});

test('venta de $10 M con $6 M al contado y $4 M por cobrar (sin gastos, deudas ni rendimiento) deja $6 M reinvertibles y $10 M de valor propio final; equivalente con permuta', () => {
    const vehicle = {
        brand: 'Toyota',
        name: 'Etios',
        vehicleType: 'Auto',
        year: 2022,
        price: 10000000,
        currency: 'ARS',
        purchasePrice: 8000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [],
        createdAt: '2026-10-10T12:00:00Z'
    };

    const zeroReturnBenchmark = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-09-10', daysToSell: 25, ownCapital: 6000000, ownNetProfit: 0, salePrice: 6000000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-10', daysToSell: 30, ownCapital: 6000000, ownNetProfit: 0, salePrice: 6000000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-11-10', daysToSell: 28, ownCapital: 6000000, ownNetProfit: 0, salePrice: 6000000 }
    ], { currency: 'ARS', vehicleType: 'Auto', targetValue: 10000000 });

    // Caso A: $6M contado + $4M crédito por cobrar
    const creditSale = calculateStockOpportunityCost({
        vehicle,
        draftSale: {
            _id: '507f1f77bcf86cd799439021',
            salePrice: 10000000,
            saleCurrency: 'ARS',
            saleExpenses: [],
            commissionSettings: { mode: 'fixed', extraAmount: 0 },
            tradeIns: [],
            financingDetails: { hasFinancing: true, financedBalance: 4000000 }
        },
        comparableBenchmark: zeroReturnBenchmark
    });

    assert.equal(creditSale.status, 'ready');
    assert.equal(creditSale.sellToday.netOwnReinvestableCash, 6000000);
    assert.equal(creditSale.reinvestScenario.reinvestableOwnCashDeployed, 6000000);
    assert.equal(creditSale.reinvestScenario.cashAtHorizon, 6000000);
    assert.equal(creditSale.reinvestScenario.pendingInstallmentsOwnValue, 4000000);
    assert.equal(creditSale.reinvestScenario.receivedTradeInOwnNetValue, 0);
    assert.equal(creditSale.reinvestScenario.finalOwnNetValue, 10000000);
    assert.equal(creditSale.holdScenario.finalOwnNetValue, 10000000);
    assert.equal(creditSale.comparison.difference, 0);

    // Caso B: equivalente con permuta ($6M contado + $4M vehículo recibido en permuta)
    const tradeInSale = calculateStockOpportunityCost({
        vehicle,
        draftSale: {
            _id: '507f1f77bcf86cd799439022',
            salePrice: 10000000,
            saleCurrency: 'ARS',
            saleExpenses: [],
            commissionSettings: { mode: 'fixed', extraAmount: 0 },
            tradeIns: [{ brand: 'Fiat', model: 'Mobi', year: 2021, estimatedValue: 4000000, currency: 'ARS' }],
            financingDetails: { hasFinancing: false }
        },
        comparableBenchmark: zeroReturnBenchmark
    });

    assert.equal(tradeInSale.status, 'ready');
    assert.equal(tradeInSale.sellToday.netOwnReinvestableCash, 6000000);
    assert.equal(tradeInSale.reinvestScenario.reinvestableOwnCashDeployed, 6000000);
    assert.equal(tradeInSale.reinvestScenario.cashAtHorizon, 6000000);
    assert.equal(tradeInSale.reinvestScenario.receivedTradeInOwnNetValue, 4000000);
    assert.equal(tradeInSale.reinvestScenario.unsoldVehicleOwnNetValueAtHorizon, 4000000);
    assert.equal(tradeInSale.reinvestScenario.hasUnsoldVehicleAtHorizon, true);
    assert.equal(tradeInSale.reinvestScenario.finalOwnNetValue, 10000000);
    assert.equal(tradeInSale.holdScenario.finalOwnNetValue, 10000000);
    assert.equal(tradeInSale.comparison.difference, 0);
});

test('deuda de compra distingue costo histórico, capital propio desembolsado y efectivo disponible después de pagos exigibles', () => {
    const vehicleWithDebt = {
        brand: 'Volkswagen',
        name: 'Taos',
        vehicleType: 'SUV',
        year: 2023,
        price: 11000000,
        currency: 'ARS',
        purchasePrice: 10000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [{ concept: 'Estética', amount: 500000, currency: 'ARS', paidBy: 'agency' }],
        purchasePaymentState: {
            modality: 'pago_parcial',
            status: 'parcial',
            totalCost: 10000000,
            amountPaid: 6000000,
            pendingDebt: 4000000,
            currency: 'ARS'
        },
        createdAt: '2026-10-01T12:00:00Z'
    };

    const benchmark10 = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'SUV', saleDate: '2026-09-10', daysToSell: 25, ownCapital: 7000000, ownNetProfit: 700000, salePrice: 7700000 },
        { currency: 'ARS', vehicleType: 'SUV', saleDate: '2026-10-10', daysToSell: 30, ownCapital: 7000000, ownNetProfit: 700000, salePrice: 7700000 },
        { currency: 'ARS', vehicleType: 'SUV', saleDate: '2026-11-10', daysToSell: 28, ownCapital: 7000000, ownNetProfit: 700000, salePrice: 7700000 }
    ], { currency: 'ARS', vehicleType: 'SUV', targetValue: 11000000 });

    const res = calculateStockOpportunityCost({
        vehicle: vehicleWithDebt,
        comparableBenchmark: benchmark10
    });

    assert.equal(res.status, 'ready');
    // Costo histórico propio = 10.000.000 + 500.000 = 10.500.000
    assert.equal(res.capital.ownHistoricalCapital, 10500000);
    // Capital propio desembolsado = 6.000.000 (pagado) + 500.000 (gasto) = 6.500.000
    assert.equal(res.capital.ownDisbursedCapital, 6500000);
    // Deuda de compra exigible = 4.000.000
    assert.equal(res.capital.enforceablePurchaseDebt, 4000000);
    // Efectivo disponible hoy tras pago exigible = 11.000.000 - 4.000.000 = 7.000.000 (= 6.500.000 desembolsado + 500.000 ganancia)
    assert.equal(res.sellToday.netOwnReinvestableCash, 7000000);
    // Patrimonio neto al mantener tras deuda exigible = 7.000.000; al reinvertir 7.000.000 al 10% = 7.700.000 -> ventaja +700.000
    assert.equal(res.holdScenario.finalOwnNetValue, 7000000);
    assert.equal(res.reinvestScenario.finalOwnNetValue, 7700000);
    assert.equal(res.comparison.difference, 700000);
});

test('operación con socio sin dato de reparto indica qué cifras quedan pendientes (participación faltante y reparto mixto no pactado)', () => {
    const benchmark = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-09-10', daysToSell: 25, ownCapital: 8000000, ownNetProfit: 800000, salePrice: 8800000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-10', daysToSell: 28, ownCapital: 8000000, ownNetProfit: 800000, salePrice: 8800000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-11-10', daysToSell: 26, ownCapital: 8000000, ownNetProfit: 800000, salePrice: 8800000 }
    ], { currency: 'ARS', vehicleType: 'Auto', targetValue: 10000000 });

    // Caso 1: socio registrado sin porcentaje de reparto
    const missingPct = calculateStockOpportunityCost({
        vehicle: {
            brand: 'Honda',
            name: 'HR-V',
            vehicleType: 'Auto',
            year: 2022,
            price: 10000000,
            currency: 'ARS',
            purchasePrice: 8500000,
            purchaseCurrency: 'ARS',
            jointOwnership: { hasPartner: true, partnerName: 'Socio Sin Porcentaje' },
            createdAt: '2026-10-01T12:00:00Z'
        },
        comparableBenchmark: benchmark
    });

    assert.equal(missingPct.status, 'insufficient_data');
    const pendingKeys1 = missingPct.pendingFigures.map((p) => p.figure);
    assert.ok(pendingKeys1.includes('capitalPropioInmovilizado'));
    assert.ok(pendingKeys1.includes('liquidacionAlSocio'));
    assert.ok(pendingKeys1.includes('efectivoPropioNetoLiberable'));
    assert.ok(pendingKeys1.includes('comparacion30Dias'));

    // Caso 2: socio 70/30 en venta con permuta sin regla pactada de reparto efectivo vs permuta
    const missingMixedRule = calculateStockOpportunityCost({
        vehicle: {
            brand: 'Honda',
            name: 'Civic',
            vehicleType: 'Auto',
            year: 2022,
            price: 10000000,
            currency: 'ARS',
            purchasePrice: 8000000,
            purchaseCurrency: 'ARS',
            agencyOwned: true,
            investor: { name: 'Socio Sur', percentage: 30 },
            createdAt: '2026-10-01T12:00:00Z'
        },
        draftSale: {
            _id: '507f1f77bcf86cd799439029',
            salePrice: 10000000,
            saleCurrency: 'ARS',
            saleExpenses: [],
            commissionSettings: { mode: 'fixed', extraAmount: 0 },
            tradeIns: [{ brand: 'Fiat', model: 'Argo', year: 2020, estimatedValue: 4000000, currency: 'ARS' }],
            financingDetails: { hasFinancing: false }
        },
        comparableBenchmark: benchmark
    });

    assert.equal(missingMixedRule.status, 'insufficient_data');
    assert.equal(missingMixedRule.capital.ownHistoricalCapital, 5600000);
    assert.equal(missingMixedRule.sellToday.netOwnReinvestableCash, null);
    assert.ok(missingMixedRule.pendingFigures.some((p) => p.figure === 'efectivoPropioNetoLiberable'));
    assert.ok(missingMixedRule.missingData.some((m) => m.field === 'partnerNonCashSplit'));
});

test('borrador interno sin seña NO es «oferta vigente», y gastos de mantenimiento desconocidos se distinguen de $0 real', () => {
    const vehicle = {
        brand: 'Renault',
        name: 'Sandero',
        vehicleType: 'Auto',
        year: 2022,
        price: 10000000,
        currency: 'ARS',
        purchasePrice: 8500000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        expenses: [],
        createdAt: '2026-10-01T12:00:00Z'
    };

    const benchmark = summarizeComparableOperations([
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-09-10', daysToSell: 25, ownCapital: 8000000, ownNetProfit: 800000, salePrice: 8800000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-10-10', daysToSell: 28, ownCapital: 8000000, ownNetProfit: 800000, salePrice: 8800000 },
        { currency: 'ARS', vehicleType: 'Auto', saleDate: '2026-11-10', daysToSell: 26, ownCapital: 8000000, ownNetProfit: 800000, salePrice: 8800000 }
    ], { currency: 'ARS', vehicleType: 'Auto', targetValue: 10000000 });

    const withInternalDraft = calculateStockOpportunityCost({
        vehicle,
        draftSale: {
            _id: '507f1f77bcf86cd799439030',
            salePrice: 9800000,
            saleCurrency: 'ARS',
            depositAppliedAmount: 0,
            saleExpenses: [],
            commissionSettings: { mode: 'fixed', extraAmount: 0 },
            tradeIns: [],
            financingDetails: { hasFinancing: false }
        },
        comparableBenchmark: benchmark
    });

    assert.equal(withInternalDraft.exitPrice.isVerifiedOffer, false);
    assert.equal(withInternalDraft.exitPrice.sourceType, 'estimacion_borrador_interno');
    assert.match(withInternalDraft.exitPrice.warning, /no cuenta con reserva ni seña/i);

    // Gastos de mantenimiento desconocidos (null) vs confirmados en $0
    assert.equal(withInternalDraft.holdingCostInfo.status, 'unknown');
    assert.equal(withInternalDraft.holdingCostInfo.amount, null);
    assert.match(withInternalDraft.holdingCostInfo.label, /desconocido/i);

    const withConfirmedZero = calculateStockOpportunityCost({
        vehicle,
        comparableBenchmark: benchmark,
        incrementalHoldingCost: 0
    });
    assert.equal(withConfirmedZero.holdingCostInfo.status, 'verified_zero');
    assert.equal(withConfirmedZero.holdingCostInfo.amount, 0);
});
