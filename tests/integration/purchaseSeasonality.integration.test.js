import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Account from '../../src/models/Account.js';
import Car from '../../src/models/Car.js';
import CrmSettings from '../../src/models/CrmSettings.js';
import Installment from '../../src/models/Installment.js';
import Quote from '../../src/models/Quote.js';
import Sale from '../../src/models/Sale.js';
import Transaction from '../../src/models/Transaction.js';
import { registerPurchaseAnalyzer } from '../../src/routes/purchaseAnalyzerRoutes.js';

test('Entrega 4 Estacionalidad: permisos, solo lectura fuera de Caja/Rentabilidad y las 3 pruebas de aceptación vía API', async () => {
    const mongo = await MongoMemoryServer.create();
    const app = express();
    app.use(express.json());

    registerPurchaseAnalyzer(app, {
        authenticate(req, res, next) {
            const role = req.get('x-role');
            if (!role) return res.sendStatus(401);
            req.user = { role, username: 'propietario-test' };
            next();
        },
        unlockTreasury(req, res, next) {
            if (req.get('x-treasury-token') !== 'pin-ok') return res.status(403).json({ message: 'PIN de tesorería requerido.' });
            next();
        },
        isAuthorized: user => user.role === 'owner',
        Car,
        Quote,
        Sale,
        getDashboard: async () => ({})
    });

    const server = app.listen(0, '127.0.0.1');
    try {
        await once(server, 'listening');
        await mongoose.connect(mongo.getUri());

        const baseUrl = `http://127.0.0.1:${server.address().port}/api/admin/tesoreria-estrategica/purchase-evaluations/seasonality`;
        const ownerHeaders = { 'x-role': 'owner', 'x-treasury-token': 'pin-ok' };

        // Sembramos historial agosto–noviembre 2026 (un solo año) incluyendo:
        // - 3 ventas cerradas normales de Auto Usado en ARS
        // - 1 permuta: saliente vendida el 20/10/2026 (cerrada) y entrante recibida el 20/10/2026 aún en stock (abierta)
        // - 1 unidad en USD (no debe mezclarse con ARS)
        const common = { vehicleType: 'Auto', year: 2022, km: 42000, fuel: 'Nafta', condition: 'Usado', currency: 'ARS', purchaseCurrency: 'ARS', agencyOwned: true };

        const [carAug, carSep, carTradeOut, carTradeIn, carNov, carUsd] = await Car.create([
            { ...common, brand: 'Toyota', name: 'Corolla XEi', price: 22500000, status: 'Vendido', sold: true, createdAt: new Date('2026-08-05T12:00:00Z') },
            { ...common, brand: 'Volkswagen', name: 'Polo Highline', price: 20800000, status: 'Vendido', sold: true, createdAt: new Date('2026-09-02T12:00:00Z') },
            { ...common, brand: 'Chevrolet', name: 'Cruze LTZ', price: 23500000, status: 'Vendido', sold: true, createdAt: new Date('2026-09-20T12:00:00Z') },
            { ...common, brand: 'Fiat', name: 'Cronos Precision', price: 16800000, status: 'Disponible', sold: false, createdAt: new Date('2026-10-20T12:00:00Z') },
            { ...common, brand: 'Peugeot', name: '208 Feline', price: 19900000, status: 'Vendido', sold: true, createdAt: new Date('2026-10-15T12:00:00Z') },
            { ...common, brand: 'BMW', name: '118i', currency: 'USD', purchaseCurrency: 'USD', price: 26000, status: 'Vendido', sold: true, createdAt: new Date('2026-09-10T12:00:00Z') }
        ]);

        const tradeOutSale = await Sale.create({
            vehicleId: carTradeOut._id,
            status: 'entregada',
            saleDate: new Date('2026-10-20T15:00:00Z'),
            salePrice: 23500000,
            saleCurrency: 'ARS',
            paymentMethod: 'permuta',
            tradeIns: [{
                brand: 'Fiat',
                model: 'Cronos Precision',
                year: 2022,
                estimatedValue: 15500000,
                currency: 'ARS',
                linkedStockCarId: carTradeIn._id
            }]
        });
        await Car.updateOne({ _id: carTradeIn._id }, {
            $set: { tradeInOrigin: { saleId: tradeOutSale._id, value: 15500000, currency: 'ARS', source: 'sale_flow' } }
        });

        await Sale.create([
            { vehicleId: carAug._id, status: 'entregada', saleDate: new Date('2026-08-29T15:00:00Z'), salePrice: 22500000, saleCurrency: 'ARS', paymentMethod: 'contado' },
            { vehicleId: carSep._id, status: 'entregada', saleDate: new Date('2026-09-25T15:00:00Z'), salePrice: 20800000, saleCurrency: 'ARS', paymentMethod: 'contado' },
            { vehicleId: carNov._id, status: 'entregada', saleDate: new Date('2026-11-18T15:00:00Z'), salePrice: 19900000, saleCurrency: 'ARS', paymentMethod: 'contado' },
            { vehicleId: carUsd._id, status: 'entregada', saleDate: new Date('2026-10-05T15:00:00Z'), salePrice: 26000, saleCurrency: 'USD', paymentMethod: 'contado' }
        ]);

        // Indicadores externos fechados en CrmSettings:
        // 1) Patentamientos 0 km Nacional publicado el 05/12/2026 (ANTES del 15/12/2026) -> ACTIVO con etiqueta Nacional
        // 2) Transferencias usados Nacional (período nov 2026) publicado el 20/12/2026 (DESPUÉS del 15/12/2026) -> EXCLUIDO
        // 3) Dólar Blue publicado el 15/12/2026 -> ACTIVO
        await CrmSettings.collection.insertOne({
            dolarBlueConfig: {
                rate: 1485,
                publishedAt: '15/12/2026 - 17:00',
                lastFetchedAt: new Date('2026-12-15T20:00:00Z'),
                source: 'Ámbito Financiero'
            },
            marketIndicatorSeries: [
                {
                    key: 'patentamientos_0km',
                    label: 'Patentamientos 0 km · Noviembre 2026',
                    value: 38200,
                    unit: 'unidades',
                    referencePeriod: '2026-11',
                    publishedAt: '2026-12-05',
                    source: 'ACARA',
                    geographicScope: 'Nacional',
                    vehicleSegmentScope: '0km',
                    summary: '38.200 patentamientos 0 km a nivel nacional en noviembre 2026.'
                },
                {
                    key: 'transferencias_usados',
                    label: 'Transferencias usados · Noviembre 2026',
                    value: 141900,
                    unit: 'unidades',
                    referencePeriod: '2026-11',
                    publishedAt: '2026-12-20',
                    source: 'CCA / DNRPA',
                    geographicScope: 'Nacional',
                    vehicleSegmentScope: 'usados',
                    summary: 'Publicado después de la fecha evaluada; no debe entrar.'
                }
            ]
        });

        // 1. Permisos y protección de importes
        assert.equal((await fetch(baseUrl)).status, 401);
        for (const role of ['admin', 'ventas', 'solo_lectura']) {
            const denied = await fetch(baseUrl, { headers: { 'x-role': role, 'x-treasury-token': 'pin-ok' } });
            assert.equal(denied.status, 403);
            const json = await denied.json();
            assert.deepEqual(Object.keys(json), ['message']);
            assert.equal(/\d{4,}/.test(JSON.stringify(json)), false);
        }
        assert.equal((await fetch(baseUrl, { headers: { 'x-role': 'owner', 'x-treasury-token': '' } })).status, 403);

        // Snapshot de colecciones antes de consultar (para probar solo lectura y fuera de Caja/Rentabilidad)
        const snapshotDb = async () => Promise.all([
            Car.countDocuments(),
            Sale.countDocuments(),
            Transaction.countDocuments(),
            Account.countDocuments(),
            Installment.countDocuments(),
            mongoose.model('PurchaseEvaluation').countDocuments()
        ]);
        const before = await snapshotDb();

        // 2. Consulta integral que valida las 3 pruebas de aceptación juntas el 15/12/2026 con plazo supuesto de 30 días
        const url = `${baseUrl}?evaluationDate=2026-12-15&segment=Auto&currency=ARS&condition=Usado&manualRotationDays=30`;
        const res = await fetch(url, { headers: ownerHeaders });
        assert.equal(res.status, 200, await res.clone().text());
        const data = await res.json();

        // Aceptación 1: 15/12/2026 + 30 días -> 14/01/2027, cruce de año visible, sin quita automática
        assert.equal(data.evaluationDate, '2026-12-15');
        assert.equal(data.exitWindow.estimatedExitDate, '2027-01-14');
        assert.equal(data.exitWindow.estimatedExitDateAr, '14/01/2027');
        assert.equal(data.exitWindow.isManualAssumption, true);
        assert.equal(data.calendarEvents.crossesYearChange, true);
        assert.ok(data.calendarEvents.events.some(e => e.key === 'cruce_anio_dic_ene'));
        assert.equal(data.yearChangeValuationRule.automaticDiscountApplied, false);

        // Aceptación 2: historial ago-nov de 1 año -> 4 ventas cerradas (incl. saliente de permuta),
        // 1 unidad abierta (entrante de permuta con antigüedad 56 días), efecto de enero indeterminado
        assert.equal(data.rotation.closedSalesCount, 4);
        assert.equal(data.rotation.openUnitsCount, 1);
        assert.equal(data.rotation.openUnitsAging.medianAgingDays, 56);
        assert.equal(data.rotation.openUnitsAging.units[0].label, 'Fiat Cronos Precision 2022');
        assert.equal(data.rotation.openUnitsAging.units[0].isTradeInOrigin, true);
        assert.equal(data.autosportingHistory.primaryTargetMonth, 1);
        assert.equal(data.autosportingHistory.comparableCyclesCount, 0);
        assert.equal(data.autosportingHistory.targetPeriodEffectStatus, 'indeterminado');
        assert.equal(data.buyNowVsWait.canCompare, false);

        // Aceptación 3: indicador publicado el 20/12/2026 (período nov 2026) EXCLUIDO; dato nacional conserva etiqueta
        assert.equal(data.externalContext.excludedFutureIndicators.length, 1);
        assert.equal(data.externalContext.excludedFutureIndicators[0].key, 'transferencias_usados');
        const pat = data.externalContext.activeIndicators.find(i => i.key === 'patentamientos_0km');
        assert.ok(pat);
        assert.equal(pat.geographicScope, 'Nacional');
        assert.equal(pat.vehicleSegmentScope, '0km');
        assert.equal(pat.publishedAt, '2026-12-05');
        assert.ok(data.externalContext.missingSeries.some(m => m.key === 'transferencias_usados'));

        // Solo lectura: cero escrituras en BD / Caja / Rentabilidad
        assert.deepEqual(await snapshotDb(), before);
        assert.equal(data.readOnly, true);
        assert.equal(data.outsideCashAndProfitability, true);

        // 3. Validación de error 400 con parámetro inválido
        const bad = await fetch(`${baseUrl}?evaluationDate=2026-12-15&manualRotationDays=999`, { headers: ownerHeaders });
        assert.equal(bad.status, 400);
    } finally {
        server.close();
        await mongoose.disconnect();
        await mongo.stop();
    }
});
