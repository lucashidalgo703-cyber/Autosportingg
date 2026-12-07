import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { createLoginSession } from '../../src/services/authSessionService.js';

const env = await bootIsolatedReplica();
let passed = 0;

try {
    const { AdminUser, Car, Sale, Reservation, StockNegotiationPolicy } = env.models;

    const ownerUser = await AdminUser.create({
        name: 'Propietario Permuta',
        email: 'owner.tradein@autosporting.test',
        passwordHash: 'hash',
        role: 'owner',
        active: true
    });
    const adminUser = await AdminUser.create({
        name: 'Admin Permuta',
        email: 'admin.tradein@autosporting.test',
        passwordHash: 'hash',
        role: 'admin',
        active: true
    });
    const sellerUser = await AdminUser.create({
        name: 'Vendedor Permuta',
        email: 'ventas.tradein@autosporting.test',
        passwordHash: 'hash',
        role: 'ventas',
        permissions: ['stock.negotiation.read', 'stock.read', 'finanzas.read'],
        active: true
    });
    const gestoriaUser = await AdminUser.create({
        name: 'Gestoria Permuta',
        email: 'gestoria.tradein@autosporting.test',
        passwordHash: 'hash',
        role: 'gestoria_contabilidad',
        active: true
    });
    const readOnlyUser = await AdminUser.create({
        name: 'Solo Lectura Permuta',
        email: 'readonly.tradein@autosporting.test',
        passwordHash: 'hash',
        role: 'solo_lectura',
        active: true
    });

    const ownerToken = (await createLoginSession(ownerUser)).token;
    const adminToken = (await createLoginSession(adminUser)).token;
    const sellerToken = (await createLoginSession(sellerUser)).token;
    const gestoriaToken = (await createLoginSession(gestoriaUser)).token;
    const readOnlyToken = (await createLoginSession(readOnlyUser)).token;

    const call = (method, route, body = undefined, token = ownerToken) => env.call(method, route, body, token);
    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`ok ${passed} - ${name}`);
    };

    const daysAgo = (d) => new Date(Date.now() - d * 86400000);
    const daysAhead = (d) => new Date(Date.now() + d * 86400000);

    // Regla general de contado (para verificar regresión de contado y que NO se extiende automáticamente a la permuta)
    await StockNegotiationPolicy.create({
        _id: 'global',
        rule: { mode: 'amount', value: 1500000 },
        revision: 1
    });

    // 3 operaciones cerradas comparables de Auto en ARS para rotación de la entrante (mediana 28 días)
    for (const spec of [
        { name: 'Cronos A', intakeAgo: 70, soldAgo: 46, cost: 13000000, salePrice: 14560000 },
        { name: 'Cronos B', intakeAgo: 58, soldAgo: 30, cost: 14000000, salePrice: 15680000 },
        { name: 'Cronos C', intakeAgo: 45, soldAgo: 13, cost: 15000000, salePrice: 16800000 }
    ]) {
        const soldCar = await Car.create({
            brand: 'Fiat',
            name: spec.name,
            vehicleType: 'Auto',
            year: 2022,
            km: 35000,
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

    // Unidad saliente 100% propia: costo total $20M ($19,2M compra + $800k taller), publicado $24M
    const ownCar = await Car.create({
        brand: 'Toyota',
        name: 'Hilux SRX',
        vehicleType: 'Pickup',
        year: 2023,
        km: 22000,
        fuel: 'Diesel',
        condition: 'Usado',
        plateOrVin: 'AF123CD',
        price: 24000000,
        currency: 'ARS',
        purchasePrice: 19200000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        status: 'Disponible',
        expenses: [{ concept: 'Service y cubiertas', amount: 800000, currency: 'ARS', paidBy: 'agency' }],
        createdAt: daysAgo(40)
    });

    // Unidad saliente compartida 70/30 sin acuerdo de reparto efectivo/permuta
    const sharedCar = await Car.create({
        brand: 'Volkswagen',
        name: 'Amarok V6',
        vehicleType: 'Pickup',
        year: 2023,
        km: 18000,
        fuel: 'Diesel',
        condition: 'Usado',
        plateOrVin: 'AG456EF',
        price: 25000000,
        currency: 'ARS',
        purchasePrice: 20000000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        investor: { name: 'Socio Patagonia', percentage: 30 },
        status: 'Disponible',
        expenses: [],
        createdAt: daysAgo(35)
    });

    // 1. Prueba de aceptación completa vía API como owner
    await test('API simulate-trade-in cumple prueba de aceptación exacta ($8M mínima, $9M ideal, $1M post-cierre contado 1 vez, solo lectura)', async () => {
        const res = await call('POST', `/api/admin/stock/negotiation/${ownCar._id}/simulate-trade-in`, {
            currency: 'ARS',
            outgoingAgreedPrice: 24000000,
            offeredTradeInValue: 17000000,
            incomingVehicleLabel: 'Corolla XEi 2022',
            incomingVehicleType: 'Auto',
            incomingResaleGross: 16000000,
            incomingResaleProvenance: 'estimacion_manual',
            incomingPrepExpenses: 1000000,
            minWheelProfit: 2000000,
            minCashAtClose: 8000000,
            targetWheelProfit: 4000000,
            targetCashAtClose: 8500000
        }, ownerToken);

        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.readOnly, true);
        assert.equal(res.json.outgoing.totalHistoricalCost, 20000000);
        assert.equal(res.json.offer.offeredDifference, 7000000);
        assert.equal(res.json.offer.wheelOwnNetProfit, 2000000);
        assert.equal(res.json.offer.cashAtClose, 7000000);
        assert.equal(res.json.counteroffers.minimum.difference, 8000000);
        assert.equal(res.json.counteroffers.minimum.newTradeInValue, 16000000);
        assert.equal(res.json.counteroffers.minimum.wheelOwnNetProfit, 3000000);
        assert.equal(res.json.counteroffers.ideal.difference, 9000000);
        assert.equal(res.json.counteroffers.ideal.newTradeInValue, 15000000);
        assert.equal(res.json.counteroffers.ideal.wheelOwnNetProfit, 4000000);
        assert.equal(res.json.incoming.rotation.sufficient, true);
        assert.equal(res.json.incoming.rotation.medianRotationDays, 28);

        // Verificar solo lectura: el vehículo y la política no cambiaron en BD
        const carInDb = await Car.findById(ownCar._id).lean();
        const policyInDb = await StockNegotiationPolicy.findById('global').lean();
        assert.equal(carInDb.price, 24000000);
        assert.equal(policyInDb.rule.value, 1500000);
    });

    // 2. Seña ya cobrada en reserva activa se descuenta del efectivo nuevo al cierre
    await test('seña ya cobrada en reserva activa se identifica aparte y no cuenta como ingreso nuevo al cierre', async () => {
        await Reservation.create({
            vehicleId: ownCar._id,
            status: 'activa',
            agreedPrice: 24000000,
            agreedCurrency: 'ARS',
            depositAmount: 500000,
            depositCurrency: 'ARS',
            depositMethod: 'transferencia',
            expiresAt: daysAhead(5)
        });

        const res = await call('POST', `/api/admin/stock/negotiation/${ownCar._id}/simulate-trade-in`, {
            currency: 'ARS',
            outgoingAgreedPrice: 24000000,
            offeredTradeInValue: 16000000, // diferencia = 8M
            incomingVehicleType: 'Auto',
            incomingResaleGross: 16000000,
            incomingPrepExpenses: 1000000,
            minWheelProfit: 2000000,
            minCashAtClose: 8000000
        }, ownerToken);

        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.deposits.alreadyCollectedAmount, 500000);
        // Efectivo nuevo al cierre = 8M - 500k = 7.5M; mínima por liquidez ($8M nuevos) = 8.5M!
        assert.equal(res.json.offer.cashAtClose, 7500000);
        assert.equal(res.json.counteroffers.minimum.difference, 8500000);

        await Reservation.deleteMany({ vehicleId: ownCar._id });
    });

    // 3. Reparto compartido sin definir conserva lo calculable y reporta cifras pendientes
    await test('unidad compartida 70/30 sin acuerdo de reparto efectivo/permuta señala pendientes y conserva importes calculables', async () => {
        const res = await call('POST', `/api/admin/stock/negotiation/${sharedCar._id}/simulate-trade-in`, {
            currency: 'ARS',
            outgoingAgreedPrice: 25000000,
            offeredTradeInValue: 16000000,
            incomingVehicleType: 'Auto',
            incomingResaleGross: 16000000,
            incomingPrepExpenses: 1000000,
            minWheelProfit: 2000000,
            minCashAtClose: 7000000
        }, ownerToken);

        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.offer.offeredDifference, 9000000);
        assert.equal(res.json.offer.wheelTotalNetProfit, 4000000);
        assert.equal(res.json.offer.wheelOwnNetProfit, null);
        assert.equal(res.json.offer.cashAtClose, null);
        assert.equal(res.json.counteroffers.minimum.status, 'pending');
        assert.ok(res.json.pendingFigures.some(p => p.figure === 'efectivoPropioAlCierre'));
        assert.ok(res.json.pendingFigures.some(p => p.figure === 'gananciaPropiaRueda'));
    });

    // 4. Protección estricta de importes por rol en servidor
    await test('solo owner accede a simulate-trade-in; admin, ventas (aun con permisos legacy), gestoría, solo lectura y sin sesión bloqueados', async () => {
        for (const [roleName, token] of [
            ['admin', adminToken],
            ['ventas', sellerToken],
            ['gestoria_contabilidad', gestoriaToken],
            ['solo_lectura', readOnlyToken]
        ]) {
            const denied = await call('POST', `/api/admin/stock/negotiation/${ownCar._id}/simulate-trade-in`, {
                currency: 'ARS',
                outgoingAgreedPrice: 24000000,
                offeredTradeInValue: 17000000,
                incomingResaleGross: 16000000
            }, token);
            assert.equal(denied.status, 403, `Expected 403 for ${roleName}, got ${denied.status}`);
            assert.equal(denied.json.outgoing, undefined);
            assert.equal(denied.json.offer, undefined);
            assert.equal(denied.json.counteroffers, undefined);
            assert.deepEqual(Object.keys(denied.json), ['message']);
            assert.equal(/\d{4,}/.test(JSON.stringify(denied.json)), false);
        }

        const unauth = await call('POST', `/api/admin/stock/negotiation/${ownCar._id}/simulate-trade-in`, {
            incomingResaleGross: 16000000
        }, null);
        assert.equal(unauth.status, 401);
    });

    // 5. Regresión del simulador de contado (mismo flujo y permisos intactos)
    await test('regresión del simulador de contado: GET / y POST /:id/simulate siguen funcionando con sus permisos actuales', async () => {
        const listSeller = await call('GET', '/api/admin/stock/negotiation?search=AF123CD', undefined, sellerToken);
        assert.equal(listSeller.status, 200, JSON.stringify(listSeller.json));
        const item = listSeller.json.items.find(i => i.id === String(ownCar._id));
        assert.ok(item, 'Unidad disponible encontrada en negociación de contado');
        assert.equal(item.totalCost, 20000000);
        assert.equal(item.floor, 21500000);

        const cashSim = await call('POST', `/api/admin/stock/negotiation/${ownCar._id}/simulate`, { amount: 21500000 }, sellerToken);
        assert.equal(cashSim.status, 200, JSON.stringify(cashSim.json));
        assert.equal(cashSim.json.status, 'at_floor');
        assert.equal(cashSim.json.profit, 1500000);
    });

    console.log(`PASS: ${passed} stock trade-in negotiation integration scenarios.`);
} finally {
    await env.stop();
}
