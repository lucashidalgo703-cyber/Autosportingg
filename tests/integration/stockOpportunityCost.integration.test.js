import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { createLoginSession } from '../../src/services/authSessionService.js';

const env = await bootIsolatedReplica();
let passed = 0;

try {
    const { AdminUser, Car, Sale, Reservation } = env.models;

    const ownerUser = await AdminUser.create({
        name: 'Propietario Test',
        email: 'owner.oppcost@autosporting.test',
        passwordHash: 'hash',
        role: 'owner',
        active: true
    });

    const sellerUser = await AdminUser.create({
        name: 'Vendedor Test',
        email: 'ventas.oppcost@autosporting.test',
        passwordHash: 'hash',
        role: 'ventas',
        permissions: ['stock.read', 'finanzas.read', 'rentabilidad.read'],
        active: true
    });

    const readOnlyUser = await AdminUser.create({
        name: 'Solo Lectura Test',
        email: 'readonly.oppcost@autosporting.test',
        passwordHash: 'hash',
        role: 'solo_lectura',
        active: true
    });

    const ownerToken = (await createLoginSession(ownerUser)).token;
    const sellerToken = (await createLoginSession(sellerUser)).token;
    const readOnlyToken = (await createLoginSession(readOnlyUser)).token;

    const call = (method, route, body = undefined, token = ownerToken) => env.call(method, route, body, token);
    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`ok ${passed} - ${name}`);
    };

    const daysAgo = (days) => new Date(Date.now() - days * 86400000);
    const daysAhead = (days) => new Date(Date.now() + days * 86400000);

    // Target car 1: 100% own, published $10.400.000, purchase $9.000.000, active reservation offer $10.000.000
    const targetCar = await Car.create({
        brand: 'Toyota',
        name: 'Corolla XEi',
        vehicleType: 'Auto',
        year: 2022,
        km: 38000,
        fuel: 'Nafta',
        condition: 'Usado',
        price: 10400000,
        currency: 'ARS',
        purchasePrice: 9000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        status: 'Disponible',
        expenses: [],
        createdAt: daysAgo(50)
    });

    await Reservation.create({
        vehicleId: targetCar._id,
        status: 'activa',
        agreedPrice: 10000000,
        agreedCurrency: 'ARS',
        depositAmount: 500000,
        depositCurrency: 'ARS',
        depositMethod: 'transferencia',
        expiresAt: daysAhead(5)
    });

    // Target car 2: Shared 70% AutoSporting / 30% socio (non-50% participation)
    const sharedCar = await Car.create({
        brand: 'Ford',
        name: 'Ranger XLT',
        vehicleType: 'Pickup',
        year: 2023,
        km: 25000,
        fuel: 'Diesel',
        condition: 'Usado',
        price: 12000000,
        currency: 'ARS',
        purchasePrice: 10000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        investor: { name: 'Socio Sur', percentage: 30 },
        status: 'Disponible',
        expenses: [
            { concept: 'Alistamiento', amount: 500000, currency: 'ARS', paidBy: 'agency' }
        ],
        createdAt: daysAgo(62)
    });

    // 1. Insufficient comparable closed history (< 3 closed operations)
    await test('historial insuficiente (< 3 operaciones cerradas) informa datos insuficientes y dato faltante', async () => {
        const res = await call('GET', `/api/admin/cars/${targetCar._id}/opportunity-cost`, undefined, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.status, 'insufficient_data');
        assert.equal(res.json.statusLabel, 'Datos insuficientes');
        assert.equal(res.json.comparison.calculable, false);
        assert.ok(res.json.missingData.some((m) => m.field === 'comparableHistory'));
        assert.equal(res.json.capital.ownHistoricalCapital, 9000000);
        assert.equal(res.json.sellToday.netOwnReinvestableCash, 10000000);
        assert.equal(res.json.exitPrice.isVerifiedOffer, true);
    });

    // Seed 3 comparable closed Auto sales in ARS: median margin 7% on own capital, median rotation 28 days (<= 30)
    for (const spec of [
        { name: 'Cronos 1', intakeAgo: 70, soldAgo: 45, cost: 10000000, salePrice: 10700000 }, // 25 days, 7%
        { name: 'Cronos 2', intakeAgo: 58, soldAgo: 30, cost: 10000000, salePrice: 10700000 }, // 28 days, 7%
        { name: 'Cronos 3', intakeAgo: 45, soldAgo: 15, cost: 10000000, salePrice: 10700000 }  // 30 days, 7%
    ]) {
        const soldCar = await Car.create({
            brand: 'Fiat',
            name: spec.name,
            vehicleType: 'Auto',
            year: 2022,
            km: 40000,
            fuel: 'Nafta',
            condition: 'Usado',
            price: spec.salePrice,
            currency: 'ARS',
            purchasePrice: spec.cost,
            purchaseCurrency: 'ARS',
            agencyOwned: true,
            status: 'Vendido',
            sold: true,
            createdAt: daysAgo(spec.intakeAgo)
        });
        await Sale.create({
            vehicleId: soldCar._id,
            status: 'entregada',
            saleDate: daysAgo(spec.soldAgo),
            salePrice: spec.salePrice,
            saleCurrency: 'ARS',
            commissionSettings: { mode: 'fixed', extraAmount: 0 },
            saleExpenses: []
        });
    }

    // 2. Owner gets exact $10.700.000 vs $10.400.000 (+$300.000) and inverted (-$300.000)
    await test('propietario obtiene ventaja +$300.000 ($10.700.000 vs $10.400.000) y al invertir favorece mantener (-$300.000)', async () => {
        const res = await call('GET', `/api/admin/cars/${targetCar._id}/opportunity-cost`, undefined, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.status, 'ready');
        assert.equal(res.json.readOnly, true);
        assert.equal(res.json.stockDays.totalDays >= 49, true);
        assert.equal(res.json.comparison.estimateLabel, 'Estimación a 30 días');
        assert.equal(res.json.holdScenario.finalOwnNetValue, 10400000);
        assert.equal(res.json.reinvestScenario.finalOwnNetValue, 10700000);
        assert.equal(res.json.comparison.difference, 300000);
        assert.equal(res.json.comparison.advantage, 'sell_and_reinvest');
        assert.equal(res.json.benchmark.sampleSize, 3);
        assert.equal(res.json.benchmark.medianMarginOnCostPct, 7);
        assert.equal(res.json.benchmark.medianRotationDays, 28);
        assert.ok(res.json.benchmark.periodStart && res.json.benchmark.periodEnd);
        assert.ok(Array.isArray(res.json.assumptions) && res.json.assumptions.length >= 5);

        // Inverted scenario via read-only simulation params:
        // holdPrice = 10.700.000, exitPrice = 9.719.626,17 -> reinvest = 10.400.000 -> diff = -300.000 (favors hold)
        const inv = await call(
            'GET',
            `/api/admin/cars/${targetCar._id}/opportunity-cost?exitPrice=9719626.17&holdPrice=10700000`,
            undefined,
            ownerToken
        );
        assert.equal(inv.status, 200, JSON.stringify(inv.json));
        assert.equal(inv.json.holdScenario.finalOwnNetValue, 10700000);
        assert.equal(inv.json.reinvestScenario.finalOwnNetValue, 10400000);
        assert.equal(inv.json.comparison.difference, -300000);
        assert.equal(inv.json.comparison.advantage, 'hold');

        // Verify strictly read-only (Car price in DB untouched)
        const carInDb = await Car.findById(targetCar._id).lean();
        assert.equal(carInDb.price, 10400000);
    });

    // 3. Shared participation different from 50% (70/30)
    await test('unidad con participación 70/30 aplica liquidación del socio y separa costo histórico de efectivo liberable', async () => {
        const res = await call('GET', `/api/admin/cars/${sharedCar._id}/opportunity-cost`, undefined, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.status, 'ready');
        assert.equal(res.json.ownership.agencyPct, 70);
        assert.equal(res.json.ownership.partnerPct, 30);
        assert.equal(res.json.capital.ownHistoricalCapital, 7500000);
        assert.equal(res.json.capital.partnerHistoricalCapital, 3000000);
        // Profit = 12.000.000 - 10.500.000 = 1.500.000; partner 30% = 450.000 -> partner settlement = 3.450.000
        // Net own liberatable cash = 12.000.000 - 3.450.000 = 8.550.000
        assert.equal(res.json.sellToday.partnerSettlement, 3450000);
        assert.equal(res.json.sellToday.netOwnReinvestableCash, 8550000);
        assert.equal(res.json.exitPrice.isVerifiedOffer, false);
        assert.equal(res.json.exitPrice.sourceType, 'estimacion_precio_publicado');
        assert.match(res.json.exitPrice.warning, /no acredita/i);
    });

    // 4. Seller role (ventas) & solo_lectura & unauthenticated are strictly denied
    await test('rol vendedor (incluso con permisos legacy), solo lectura y sin sesión quedan bloqueados sin filtrar costos ni ganancias', async () => {
        const sellerRes = await call('GET', `/api/admin/cars/${targetCar._id}/opportunity-cost`, undefined, sellerToken);
        assert.equal(sellerRes.status, 403, JSON.stringify(sellerRes.json));
        assert.equal(sellerRes.json.capital, undefined);
        assert.equal(sellerRes.json.comparison, undefined);

        const readOnlyRes = await call('GET', `/api/admin/cars/${targetCar._id}/opportunity-cost`, undefined, readOnlyToken);
        assert.equal(readOnlyRes.status, 403, JSON.stringify(readOnlyRes.json));

        const unauthRes = await call('GET', `/api/admin/cars/${targetCar._id}/opportunity-cost`, undefined, null);
        assert.equal(unauthRes.status, 401);
    });

    console.log(`PASS: ${passed} stock opportunity cost integration scenarios.`);
} finally {
    await env.stop();
}
