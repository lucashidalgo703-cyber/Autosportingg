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
    const accountingUser = await AdminUser.create({
        name: 'Gestoria Memoria',
        email: 'gestoria.memory@autosporting.test',
        passwordHash: 'hash',
        role: 'gestoria_contabilidad',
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
    const accountingToken = (await createLoginSession(accountingUser)).token;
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

    // Unidad saliente 2 (nueva permuta similar donde consultaremos antecedentes comparables y probaremos reconfirmación)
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

    const baseSimInput = {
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
    };

    let savedMemoryId;

    // 1. Guardar decisión + motivo con proyección original inmutable calculada en servidor
    await test('guarda decisión de permuta con motivo y proyección original inmutable calculada en servidor', async () => {
        const res = await call('POST', `/api/admin/stock/negotiation/${outgoingCar1._id}/memory`, {
            decision: 'contraofertar_minima',
            reason: 'Pedimos $8M de diferencia mínima para asegurar $8M de caja al cierre y mantener $3M de ganancia proyectada en la rueda.',
            idempotencyKey: 'idem-car1-001',
            simulationInput: baseSimInput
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

    // 2. Reintento sin duplicación (con misma idempotencyKey y sin idempotencyKey en ventana corta)
    await test('reintento de guardado no duplica registros en memoria empresarial', async () => {
        const countBefore = await BusinessDecisionMemory.countDocuments({ carId: outgoingCar1._id });
        const retryWithKey = await call('POST', `/api/admin/stock/negotiation/${outgoingCar1._id}/memory`, {
            decision: 'contraofertar_minima',
            reason: 'Pedimos $8M de diferencia mínima para asegurar $8M de caja al cierre y mantener $3M de ganancia proyectada en la rueda.',
            idempotencyKey: 'idem-car1-001',
            simulationInput: baseSimInput
        }, ownerToken);
        assert.equal(retryWithKey.status, 200);
        assert.equal(retryWithKey.json._id, savedMemoryId);
        assert.equal(retryWithKey.json.deduplicated, true);

        const retrySamePayload = await call('POST', `/api/admin/stock/negotiation/${outgoingCar1._id}/memory`, {
            decision: 'contraofertar_minima',
            reason: 'Pedimos $8M de diferencia mínima para asegurar $8M de caja al cierre y mantener $3M de ganancia proyectada en la rueda.',
            simulationInput: baseSimInput
        }, ownerToken);
        assert.equal(retrySamePayload.status, 200);
        assert.equal(retrySamePayload.json._id, savedMemoryId);
        assert.equal(retrySamePayload.json.deduplicated, true);

        const countAfter = await BusinessDecisionMemory.countDocuments({ carId: outgoingCar1._id });
        assert.equal(countAfter, countBefore);
    });

    // 3. Cierra Tramo 1 (venta de outgoingCar1 a $24M recibiendo Corolla tomado en $16M -> dif real $8M, Corolla aún en stock)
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
        assert.equal(linked.json.originalProjection.projectedWheelOwnProfit, 3000000);
    });

    // 4. Cierra Tramo 2 (reventa real del Corolla en $16.500.000 con $1.200.000 de gastos reales -> rueda real = $3.300.000, desvío +$300.000)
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
        assert.equal(refreshed.json.outcome.actualWheelTotalProfit, 3300000);
        assert.equal(refreshed.json.outcome.actualWheelOwnProfit, 3300000);
        assert.equal(refreshed.json.outcome.varianceOwnProfit, 300000); // 3.3M real - 3.0M proyectado = +300k
        assert.equal(refreshed.json.outcome.varianceDifference, 0);
        assert.equal(refreshed.json.outcome.actualDaysToResellIncoming, 13);
        const stored = await BusinessDecisionMemory.findById(savedMemoryId).lean();
        assert.equal(stored.originalProjection.projectedWheelOwnProfit, 3000000);
        assert.equal(stored.originalProjection.minDifference, 8000000);
    });

    // 5. Desvío negativo: reventa de entrante por debajo de lo proyectado deja desvío negativo con signo
    await test('desvío negativo conserva el signo (-$900.000) y no modifica la proyección original', async () => {
        const negOutgoing = await Car.create({
            brand: 'Volkswagen',
            name: 'Amarok V6 2022',
            vehicleType: 'Pickup',
            year: 2022,
            km: 48000,
            fuel: 'Diesel',
            condition: 'Usado',
            plateOrVin: 'AF777NN',
            price: 24000000,
            currency: 'ARS',
            purchasePrice: 20000000,
            purchaseCurrency: 'ARS',
            agencyOwned: true,
            status: 'Disponible',
            expenses: [],
            createdAt: daysAgo(40)
        });
        const savedNeg = await call('POST', `/api/admin/stock/negotiation/${negOutgoing._id}/memory`, {
            decision: 'contraofertar_minima',
            reason: 'Tomamos unidad para rotar, proyectando $3M de ganancia.',
            simulationInput: baseSimInput
        }, ownerToken);
        assert.equal(savedNeg.status, 200);
        assert.equal(savedNeg.json.originalProjection.projectedWheelOwnProfit, 3000000);

        const negIncoming = await Car.create({
            brand: 'Peugeot',
            name: '208 Allure',
            vehicleType: 'Auto',
            year: 2022,
            km: 35000,
            fuel: 'Nafta',
            condition: 'Usado',
            plateOrVin: 'AE778NN',
            price: 15500000,
            currency: 'ARS',
            purchasePrice: 16000000,
            purchaseCurrency: 'ARS',
            agencyOwned: true,
            status: 'Vendido',
            sold: true,
            soldAt: daysAgo(1),
            expenses: [{ concept: 'Embrague inesperado', amount: 1400000, currency: 'ARS', paidBy: 'agency' }],
            createdAt: daysAgo(12)
        });
        const negLeg1 = await Sale.create({
            vehicleId: negOutgoing._id,
            status: 'entregada',
            saleDate: daysAgo(12),
            salePrice: 24000000,
            saleCurrency: 'ARS',
            paymentMethod: 'permuta',
            tradeIns: [{
                brand: 'Peugeot',
                model: '208 Allure',
                year: 2022,
                estimatedValue: 16000000,
                currency: 'ARS',
                linkedStockCarId: negIncoming._id
            }],
            commissionSettings: { mode: 'fixed', extraAmount: 0 }
        });
        await Car.updateOne({ _id: negOutgoing._id }, { $set: { status: 'Vendido', sold: true, soldAt: daysAgo(12) } });
        await Car.updateOne({ _id: negIncoming._id }, {
            $set: { tradeInOrigin: { saleId: negLeg1._id, value: 16000000, currency: 'ARS', source: 'sale_flow' } }
        });
        // Reventa en $15.5M con $1.4M de gastos -> Tramo 1 (+$4M) + Tramo 2 ($15.5M - $16M - $1.4M = -$1.9M) = +$2.1M real!
        await Sale.create({
            vehicleId: negIncoming._id,
            status: 'entregada',
            saleDate: daysAgo(1),
            salePrice: 15500000,
            saleCurrency: 'ARS',
            paymentMethod: 'contado',
            commissionSettings: { mode: 'fixed', extraAmount: 0 }
        });

        const linkedNeg = await call('POST', `/api/admin/stock/negotiation/memory/${savedNeg.json._id}/link-outcome`, {
            saleId: String(negLeg1._id)
        }, ownerToken);
        assert.equal(linkedNeg.status, 200, JSON.stringify(linkedNeg.json));
        assert.equal(linkedNeg.json.outcome.status, 'cerrada_completa');
        assert.equal(linkedNeg.json.outcome.actualWheelOwnProfit, 2100000);
        assert.equal(linkedNeg.json.outcome.varianceOwnProfit, -900000); // 2.1M - 3.0M = -900k
        assert.equal(linkedNeg.json.originalProjection.projectedWheelOwnProfit, 3000000);
    });

    // 6. Rechazo sin resultado monetario y anulación de venta vinculada
    await test('rechazo sin resultado monetario y anulación de venta limpian importes reales sin alterar proyección original', async () => {
        const rejected = await call('POST', `/api/admin/stock/negotiation/${outgoingCar2._id}/memory`, {
            decision: 'rechazar_permuta',
            reason: 'El cliente pedía sobrevaluar su usado y no dejaba margen mínimo.',
            idempotencyKey: 'idem-reject-001',
            simulationInput: {
                ...baseSimInput,
                outgoingAgreedPrice: 23500000
            }
        }, ownerToken);
        assert.equal(rejected.status, 200, JSON.stringify(rejected.json));
        assert.equal(rejected.json.outcome.status, 'cancelada_sin_cierre');
        assert.equal(rejected.json.chosenDifference, null);
        assert.equal(rejected.json.chosenTradeInValue, null);
        assert.equal(rejected.json.outcome.actualWheelOwnProfit, null);
        assert.equal(rejected.json.outcome.actualCashCollected, null);
        assert.equal(rejected.json.outcome.varianceOwnProfit, null);

        // Anulación: una decisión vinculada a una venta que luego pasa a 'anulada' limpia resultados monetarios
        const annCar = await Car.create({
            brand: 'Ford',
            name: 'Ranger Limited 2022',
            vehicleType: 'Pickup',
            year: 2022,
            km: 38000,
            fuel: 'Diesel',
            condition: 'Usado',
            plateOrVin: 'AF666AN',
            price: 24000000,
            currency: 'ARS',
            purchasePrice: 20000000,
            purchaseCurrency: 'ARS',
            agencyOwned: true,
            status: 'Disponible',
            expenses: [],
            createdAt: daysAgo(25)
        });
        const memAnn = await call('POST', `/api/admin/stock/negotiation/${annCar._id}/memory`, {
            decision: 'aceptar_oferta',
            reason: 'Aceptamos oferta inicial sujeta a entrega.',
            simulationInput: baseSimInput
        }, ownerToken);
        assert.equal(memAnn.status, 200);

        const annSale = await Sale.create({
            vehicleId: annCar._id,
            status: 'confirmada',
            saleDate: daysAgo(3),
            salePrice: 24000000,
            saleCurrency: 'ARS',
            paymentMethod: 'permuta',
            tradeIns: [{ brand: 'Toyota', model: 'Corolla', year: 2022, estimatedValue: 17000000, currency: 'ARS' }],
            commissionSettings: { mode: 'fixed', extraAmount: 0 }
        });
        const linkedAnn = await call('POST', `/api/admin/stock/negotiation/memory/${memAnn.json._id}/link-outcome`, {
            saleId: String(annSale._id)
        }, ownerToken);
        assert.equal(linkedAnn.status, 200);
        assert.equal(linkedAnn.json.outcome.status, 'parcial_tramo_1');
        assert.equal(linkedAnn.json.outcome.actualLeg1OwnProfit, 4000000);

        // Ahora la venta se anula
        await Sale.updateOne({ _id: annSale._id }, { $set: { status: 'anulada' } });
        const refreshedAnn = await call('POST', `/api/admin/stock/negotiation/memory/${memAnn.json._id}/refresh-outcome`, {}, ownerToken);
        assert.equal(refreshedAnn.status, 200, JSON.stringify(refreshedAnn.json));
        assert.equal(refreshedAnn.json.outcome.status, 'cancelada_sin_cierre');
        assert.equal(refreshedAnn.json.outcome.actualLeg1OwnProfit, null);
        assert.equal(refreshedAnn.json.outcome.actualWheelOwnProfit, null);
        assert.equal(refreshedAnn.json.outcome.actualCashCollected, null);
        assert.equal(refreshedAnn.json.outcome.varianceOwnProfit, null);
        assert.equal(refreshedAnn.json.originalProjection.projectedWheelOwnProfit, memAnn.json.originalProjection.projectedWheelOwnProfit);
    });

    // 7. Verificación de proyección al guardar: si cambió un gasto/costo antes de confirmar devuelve 409 con nuevo importe y pide reconfirmación
    await test('si cambió un precio o gasto antes de confirmar, devuelve 409 con nuevos importes y guarda al reconfirmar', async () => {
        const simBefore = await call('POST', `/api/admin/stock/negotiation/${outgoingCar2._id}/simulate-trade-in`, {
            currency: 'ARS',
            outgoingAgreedPrice: 23500000,
            offeredTradeInValue: 16500000,
            incomingVehicleLabel: 'Toyota Corolla XEi 2022',
            incomingVehicleType: 'Auto',
            incomingResaleGross: 16000000,
            incomingResaleProvenance: 'estimacion_manual',
            incomingPrepExpenses: 1000000,
            minWheelProfit: 2000000,
            minCashAtClose: 7000000,
            targetWheelProfit: 3500000,
            targetCashAtClose: 8000000
        }, ownerToken);
        assert.equal(simBefore.status, 200, JSON.stringify(simBefore.json));
        const seenProjection = {
            outgoingTotalHistoricalCost: simBefore.json.outgoing.totalHistoricalCost,
            outgoingAgreedPrice: simBefore.json.outgoing.agreedPrice,
            chosenDifference: simBefore.json.offer.offeredDifference,
            chosenTradeInValue: simBefore.json.offer.offeredTradeInValue,
            projectedWheelOwnProfit: simBefore.json.offer.wheelOwnNetProfit,
            projectedCashAtClose: simBefore.json.offer.cashAtClose
        };
        assert.equal(seenProjection.outgoingTotalHistoricalCost, 19500000);
        assert.equal(seenProjection.projectedWheelOwnProfit, 2500000); // 7M dif + 16M reventa - 19.5M costo - 1M prep

        // Antes de confirmar, se carga un gasto nuevo de $500.000 en la unidad saliente
        await Car.updateOne({ _id: outgoingCar2._id }, {
            $push: { expenses: { concept: 'Chapa y pintura imprevista', amount: 500000, currency: 'ARS', paidBy: 'agency' } }
        });

        const simInputCar2 = {
            currency: 'ARS',
            outgoingAgreedPrice: 23500000,
            offeredTradeInValue: 16500000,
            incomingVehicleLabel: 'Toyota Corolla XEi 2022',
            incomingVehicleType: 'Auto',
            incomingResaleGross: 16000000,
            incomingResaleProvenance: 'estimacion_manual',
            incomingPrepExpenses: 1000000,
            minWheelProfit: 2000000,
            minCashAtClose: 7000000,
            targetWheelProfit: 3500000,
            targetCashAtClose: 8000000
        };

        const conflict = await call('POST', `/api/admin/stock/negotiation/${outgoingCar2._id}/memory`, {
            decision: 'aceptar_oferta',
            reason: 'Aceptamos oferta para liberar capital.',
            idempotencyKey: 'idem-reconfirm-001',
            seenProjection,
            simulationInput: simInputCar2
        }, ownerToken);

        assert.equal(conflict.status, 409, JSON.stringify(conflict.json));
        assert.equal(conflict.json.code, 'PROJECTION_CHANGED');
        assert.equal(conflict.json.requiresReconfirmation, true);
        assert.equal(conflict.json.currentProjection.outgoingTotalHistoricalCost, 20000000);
        assert.equal(conflict.json.currentProjection.projectedWheelOwnProfit, 2000000);
        assert.ok(conflict.json.changes.some(c => c.field === 'projectedWheelOwnProfit' && c.previousValue === 2500000 && c.currentValue === 2000000));

        // Reconfirmando con la nueva proyección guarda limpiamente
        const reconfirmed = await call('POST', `/api/admin/stock/negotiation/${outgoingCar2._id}/memory`, {
            decision: 'aceptar_oferta',
            reason: 'Aceptamos oferta para liberar capital.',
            idempotencyKey: 'idem-reconfirm-001',
            seenProjection: conflict.json.currentProjection,
            simulationInput: simInputCar2
        }, ownerToken);
        assert.equal(reconfirmed.status, 200, JSON.stringify(reconfirmed.json));
        assert.equal(reconfirmed.json.originalProjection.projectedWheelOwnProfit, 2000000);
        assert.equal(reconfirmed.json.outgoingSnapshot.totalHistoricalCost, 20000000);
    });

    // 8. Al abrir una permuta parecida (outgoingCar2 Pickup -> Auto), devuelve el antecedente con decisión, motivo y resultado real
    await test('al abrir una permuta parecida devuelve antecedente comparable con decisión, motivo, proyección original y resultado real', async () => {
        const res = await call(
            'GET',
            `/api/admin/stock/negotiation/memory/comparables?currency=ARS&outgoingVehicleType=Pickup&incomingVehicleType=Auto&outgoingBrand=Toyota&outgoingValue=23500000&incomingResaleGross=16000000&excludeCarId=${outgoingCar2._id}`,
            undefined,
            ownerToken
        );
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.ok(res.json.precedents.length >= 1);
        const p = res.json.precedents.find(item => item.id === savedMemoryId);
        assert.ok(p);
        assert.equal(p.decision, 'contraofertar_minima');
        assert.match(p.reason, /\$8M de diferencia mínima/);
        assert.equal(p.originalProjection.projectedWheelOwnProfit, 3000000);
        assert.equal(p.outcome.status, 'cerrada_completa');
        assert.equal(p.outcome.actualWheelOwnProfit, 3300000);
        assert.equal(p.outcome.varianceOwnProfit, 300000);
        assert.equal(res.json.aiContext.closedWheelsCount, 2);
    });

    // 9. Protección estricta por rol en LAS CUATRO rutas: 403 NO devuelve importes ni claves financieras
    await test('respuestas 403 en las 4 rutas de memoria empresarial bloquean admin, ventas, gestoría y solo lectura sin devolver importes', async () => {
        for (const [roleName, token] of [
            ['admin', adminToken],
            ['ventas', sellerToken],
            ['gestoria_contabilidad', accountingToken],
            ['solo_lectura', readOnlyToken]
        ]) {
            const rGet = await call('GET', '/api/admin/stock/negotiation/memory/comparables?currency=ARS', undefined, token);
            assert.equal(rGet.status, 403, `GET comparables expected 403 for ${roleName}`);
            assert.deepEqual(Object.keys(rGet.json), ['message']);
            assert.equal(/\d{4,}/.test(JSON.stringify(rGet.json)), false);

            const rPost = await call('POST', `/api/admin/stock/negotiation/${outgoingCar2._id}/memory`, {
                decision: 'aceptar_oferta',
                reason: 'Intento no autorizado',
                seenProjection: { projectedWheelOwnProfit: 1 },
                simulationInput: { incomingResaleGross: 16000000 }
            }, token);
            assert.equal(rPost.status, 403, `POST /:id/memory expected 403 for ${roleName}`);
            assert.deepEqual(Object.keys(rPost.json), ['message']);
            assert.equal(/\d{4,}/.test(JSON.stringify(rPost.json)), false);

            const rLinkOutcome = await call('POST', `/api/admin/stock/negotiation/memory/${savedMemoryId}/link-outcome`, {
                saleId: String(leg1Sale._id)
            }, token);
            assert.equal(rLinkOutcome.status, 403, `POST /memory/:memoryId/link-outcome expected 403 for ${roleName}`);
            assert.deepEqual(Object.keys(rLinkOutcome.json), ['message']);
            assert.equal(/\d{4,}/.test(JSON.stringify(rLinkOutcome.json)), false);

            const rRefresh = await call('POST', `/api/admin/stock/negotiation/memory/${savedMemoryId}/refresh-outcome`, {}, token);
            assert.equal(rRefresh.status, 403, `POST /memory/:memoryId/refresh-outcome expected 403 for ${roleName}`);
            assert.deepEqual(Object.keys(rRefresh.json), ['message']);
            assert.equal(/\d{4,}/.test(JSON.stringify(rRefresh.json)), false);
        }

        const unauth = await call('GET', '/api/admin/stock/negotiation/memory/comparables?currency=ARS', undefined, null);
        assert.equal(unauth.status, 401);
    });

    console.log(`PASS: ${passed} business memory integration scenarios.`);
} finally {
    await env.stop();
}
