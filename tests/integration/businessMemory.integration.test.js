import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { createLoginSession } from '../../src/services/authSessionService.js';

const env = await bootIsolatedReplica();
let passed = 0;

try {
    const { AdminUser, Car, Sale, BusinessDecisionMemory } = env.models;

    const ownerUser = await AdminUser.create({
        name: 'Propietario Memoria',
        email: 'owner.memory@autosporting.test',
        passwordHash: 'hash',
        role: 'owner',
        active: true
    });
    const adminUser = await AdminUser.create({
        name: 'Admin Memoria',
        email: 'admin.memory@autosporting.test',
        passwordHash: 'hash',
        role: 'admin',
        active: true
    });
    const sellerUser = await AdminUser.create({
        name: 'Vendedor Memoria',
        email: 'ventas.memory@autosporting.test',
        passwordHash: 'hash',
        role: 'ventas',
        permissions: ['stock.negotiation.read', 'stock.read', 'finanzas.read', 'rentabilidad.read'],
        active: true
    });
    const readOnlyUser = await AdminUser.create({
        name: 'Solo Lectura Memoria',
        email: 'readonly.memory@autosporting.test',
        passwordHash: 'hash',
        role: 'solo_lectura',
        active: true
    });

    const ownerToken = (await createLoginSession(ownerUser)).token;
    const adminToken = (await createLoginSession(adminUser)).token;
    const sellerToken = (await createLoginSession(sellerUser)).token;
    const readOnlyToken = (await createLoginSession(readOnlyUser)).token;

    const call = (method, route, body = undefined, token = ownerToken) => env.call(method, route, body, token);
    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`ok ${passed} - ${name}`);
    };

    const daysAgo = (d) => new Date(Date.now() - d * 86400000);

    // Unidad saliente 1 (caso histórico que vamos a decidir, cerrar tramo 1 y luego cerrar tramo 2)
    // Costo total $20M ($19.2M compra + $800k taller), publicado $24M
    const outgoingCar1 = await Car.create({
        brand: 'Toyota',
        name: 'Hilux SRX 2023',
        vehicleType: 'Pickup',
        year: 2023,
        km: 24000,
        fuel: 'Diesel',
        condition: 'Usado',
        plateOrVin: 'AF801AA',
        price: 24000000,
        currency: 'ARS',
        purchasePrice: 19200000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        status: 'Disponible',
        expenses: [{ concept: 'Service y cubiertas', amount: 800000, currency: 'ARS', paidBy: 'agency' }],
        createdAt: daysAgo(55)
    });

    // Unidad saliente 2 (nueva permuta similar donde consultaremos antecedentes comparables)
    const outgoingCar2 = await Car.create({
        brand: 'Toyota',
        name: 'Hilux SRV 2023',
        vehicleType: 'Pickup',
        year: 2023,
        km: 29000,
        fuel: 'Diesel',
        condition: 'Usado',
        plateOrVin: 'AF902BB',
        price: 23500000,
        currency: 'ARS',
        purchasePrice: 19500000,
        purchaseCurrency: 'ARS',
        agencyOwned: true,
        status: 'Disponible',
        expenses: [],
        createdAt: daysAgo(20)
    });

    let savedMemoryId;

    // 1. Guardar decisión + motivo con proyección original inmutable calculada en servidor
    await test('guarda decisión de permuta con motivo y proyección original inmutable calculada en servidor', async () => {
        const res = await call('POST', `/api/admin/stock/negotiation/${outgoingCar1._id}/memory`, {
            decision: 'contraofertar_minima',
            reason: 'Pedimos $8M de diferencia mínima para asegurar $8M de caja al cierre y mantener $3M de ganancia proyectada en la rueda.',
            simulationInput: {
                currency: 'ARS',
                outgoingAgreedPrice: 24000000,
                offeredTradeInValue: 17000000,
                incomingVehicleLabel: 'Toyota Corolla XEi 2022',
                incomingVehicleType: 'Auto',
                incomingResaleGross: 16000000,
                incomingResaleProvenance: 'estimacion_manual',
                incomingPrepExpenses: 1000000,
                minWheelProfit: 2000000,
                minCashAtClose: 8000000,
                targetWheelProfit: 4000000,
                targetCashAtClose: 8500000
            }
        }, ownerToken);

        assert.equal(res.status, 200, JSON.stringify(res.json));
        savedMemoryId = res.json._id;
        assert.ok(savedMemoryId);
        assert.equal(res.json.decision, 'contraofertar_minima');
        assert.equal(res.json.chosenDifference, 8000000);
        assert.equal(res.json.chosenTradeInValue, 16000000);
        assert.equal(res.json.originalProjection.minDifference, 8000000);
        assert.equal(res.json.originalProjection.idealDifference, 9000000);
        assert.equal(res.json.originalProjection.projectedWheelOwnProfit, 3000000);
        assert.equal(res.json.originalProjection.projectedCashAtClose, 8000000);
        assert.equal(res.json.outcome.status, 'pendiente');
    });

    // 2. Cierra Tramo 1 (venta de outgoingCar1 a $24M recibiendo Corolla tomado en $16M -> dif real $8M, Corolla aún en stock)
    let leg1Sale;
    let incomingCar;
    await test('al cerrar Tramo 1 vincula resultado parcial sin alterar la proyección original', async () => {
        incomingCar = await Car.create({
            brand: 'Toyota',
            name: 'Corolla XEi',
            vehicleType: 'Auto',
            year: 2022,
            km: 41000,
            fuel: 'Nafta',
            condition: 'Usado',
            plateOrVin: 'AE555CC',
            price: 16500000,
            currency: 'ARS',
            purchasePrice: 16000000,
            purchaseCurrency: 'ARS',
            agencyOwned: true,
            status: 'Disponible',
            expenses: [{ concept: 'Preparación y pintura', amount: 1200000, currency: 'ARS', paidBy: 'agency' }],
            createdAt: daysAgo(15)
        });

        leg1Sale = await Sale.create({
            vehicleId: outgoingCar1._id,
            status: 'entregada',
            saleDate: daysAgo(15),
            salePrice: 24000000,
            saleCurrency: 'ARS',
            paymentMethod: 'permuta',
            tradeIns: [{
                brand: 'Toyota',
                model: 'Corolla XEi',
                year: 2022,
                estimatedValue: 16000000,
                currency: 'ARS',
                linkedStockCarId: incomingCar._id
            }],
            commissionSettings: { mode: 'fixed', extraAmount: 0 },
            saleExpenses: []
        });

        await Car.updateOne({ _id: outgoingCar1._id }, { $set: { status: 'Vendido', sold: true, soldAt: daysAgo(15) } });
        await Car.updateOne({ _id: incomingCar._id }, {
            $set: {
                tradeInOrigin: { saleId: leg1Sale._id, value: 16000000, currency: 'ARS', source: 'sale_flow' }
            }
        });

        const linked = await call('POST', `/api/admin/stock/negotiation/memory/${savedMemoryId}/link-outcome`, {
            saleId: String(leg1Sale._id)
        }, ownerToken);

        assert.equal(linked.status, 200, JSON.stringify(linked.json));
        assert.equal(linked.json.outcome.status, 'parcial_tramo_1');
        assert.equal(linked.json.outcome.actualDifference, 8000000);
        assert.equal(linked.json.outcome.actualLeg1OwnProfit, 4000000); // 24M - 20M
        assert.equal(linked.json.outcome.actualWheelOwnProfit, null); // entrante aún sin revender!
        // Proyección original inmutable
        assert.equal(linked.json.originalProjection.projectedWheelOwnProfit, 3000000);
    });

    // 3. Cierra Tramo 2 (reventa real del Corolla en $16.500.000 con $1.200.000 de gastos reales -> rueda real = $3.300.000, desvío +$300.000)
    await test('al cerrar Tramo 2 calcula ganancia real de la rueda completa ($3,3M), desvío (+$300k) y conserva proyección original ($3M)', async () => {
        await Sale.create({
            vehicleId: incomingCar._id,
            status: 'entregada',
            saleDate: daysAgo(2),
            salePrice: 16500000,
            saleCurrency: 'ARS',
            paymentMethod: 'contado',
            commissionSettings: { mode: 'fixed', extraAmount: 0 },
            saleExpenses: []
        });
        await Car.updateOne({ _id: incomingCar._id }, { $set: { status: 'Vendido', sold: true, soldAt: daysAgo(2) } });

        const refreshed = await call('POST', `/api/admin/stock/negotiation/memory/${savedMemoryId}/refresh-outcome`, {}, ownerToken);
        assert.equal(refreshed.status, 200, JSON.stringify(refreshed.json));
        assert.equal(refreshed.json.outcome.status, 'cerrada_completa');
        assert.equal(refreshed.json.outcome.actualIncomingResalePrice, 16500000);
        assert.equal(refreshed.json.outcome.actualIncomingExpenses, 1200000);
        // Tramo 1: 24M - 20M = +4M; Tramo 2: 16.5M - 16M (toma) - 1.2M (gastos) = -700k -> Rueda real = +$3.300.000
        // (Equivalente sin toma: $8M dif + $16.5M reventa - $20M costo saliente - $1.2M gastos entrante = $3.300.000!)
        assert.equal(refreshed.json.outcome.actualWheelTotalProfit, 3300000);
        assert.equal(refreshed.json.outcome.actualWheelOwnProfit, 3300000);
        assert.equal(refreshed.json.outcome.varianceOwnProfit, 300000); // 3.3M real - 3.0M proyectado = +300k
        assert.equal(refreshed.json.outcome.varianceDifference, 0);
        assert.equal(refreshed.json.outcome.actualDaysToResellIncoming, 13);
        // Proyección original permanece inmutable en BD
        const stored = await BusinessDecisionMemory.findById(savedMemoryId).lean();
        assert.equal(stored.originalProjection.projectedWheelOwnProfit, 3000000);
        assert.equal(stored.originalProjection.minDifference, 8000000);
    });

    // 4. Al abrir una permuta parecida (outgoingCar2 Pickup -> Auto), devuelve el antecedente con decisión, motivo y resultado real
    await test('al abrir una permuta parecida devuelve antecedente comparable con decisión, motivo, proyección original y resultado real', async () => {
        const res = await call(
            'GET',
            `/api/admin/stock/negotiation/memory/comparables?currency=ARS&outgoingVehicleType=Pickup&incomingVehicleType=Auto&outgoingBrand=Toyota&outgoingValue=23500000&incomingResaleGross=16000000&excludeCarId=${outgoingCar2._id}`,
            undefined,
            ownerToken
        );
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.precedents.length, 1);
        const p = res.json.precedents[0];
        assert.equal(p.decision, 'contraofertar_minima');
        assert.match(p.reason, /\$8M de diferencia mínima/);
        assert.equal(p.originalProjection.projectedWheelOwnProfit, 3000000);
        assert.equal(p.outcome.status, 'cerrada_completa');
        assert.equal(p.outcome.actualWheelOwnProfit, 3300000);
        assert.equal(p.outcome.varianceOwnProfit, 300000);
        // Contexto listo para consulta de IA
        assert.equal(res.json.aiContext.closedWheelsCount, 1);
        assert.equal(res.json.aiContext.precedents[0].actualOwnProfit, 3300000);
    });

    // 5. Protección estricta por rol: respuestas 403 NO devuelven importes ni claves financieras
    await test('respuestas 403 en memoria empresarial bloquean admin, ventas y solo lectura sin devolver importes', async () => {
        for (const [roleName, token] of [
            ['admin', adminToken],
            ['ventas', sellerToken],
            ['solo_lectura', readOnlyToken]
        ]) {
            const rGet = await call('GET', '/api/admin/stock/negotiation/memory/comparables?currency=ARS', undefined, token);
            assert.equal(rGet.status, 403, `GET comparables expected 403 for ${roleName}`);
            assert.deepEqual(Object.keys(rGet.json), ['message']);
            assert.equal(/\d{4,}/.test(JSON.stringify(rGet.json)), false);

            const rPost = await call('POST', `/api/admin/stock/negotiation/${outgoingCar2._id}/memory`, {
                decision: 'aceptar_oferta',
                reason: 'Intento no autorizado',
                simulationInput: { incomingResaleGross: 16000000 }
            }, token);
            assert.equal(rPost.status, 403, `POST memory expected 403 for ${roleName}`);
            assert.deepEqual(Object.keys(rPost.json), ['message']);

            const rLink = await call('POST', `/api/admin/stock/negotiation/memory/${savedMemoryId}/refresh-outcome`, {}, token);
            assert.equal(rLink.status, 403, `POST refresh-outcome expected 403 for ${roleName}`);
            assert.deepEqual(Object.keys(rLink.json), ['message']);
        }

        const unauth = await call('GET', '/api/admin/stock/negotiation/memory/comparables?currency=ARS', undefined, null);
        assert.equal(unauth.status, 401);
    });

    console.log(`PASS: ${passed} business memory integration scenarios.`);
} finally {
    await env.stop();
}
