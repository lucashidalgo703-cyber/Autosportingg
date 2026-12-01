import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import Account from '../../src/models/Account.js';
import Car from '../../src/models/Car.js';
import Client from '../../src/models/Client.js';
import FixedExpense from '../../src/models/FixedExpense.js';
import Installment from '../../src/models/Installment.js';
import Quote from '../../src/models/Quote.js';
import Sale from '../../src/models/Sale.js';
import Transaction from '../../src/models/Transaction.js';
import { registerPurchaseAnalyzer } from '../../src/routes/purchaseAnalyzerRoutes.js';
import { recordCrmCollection } from '../../src/services/collectionRecordingService.js';
import { buildTradeInChain } from '../../src/services/tradeInChainService.js';
import { getTreasuryDashboardData } from '../../src/services/treasuryStrategicService.js';

test('rueda Corolla–Amarok, cobro parcial y simulación de Tesorería sin escritura', async () => {
    const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const app = express();
    app.use(express.json());
    registerPurchaseAnalyzer(app, {
        authenticate(req, res, next) { req.user = { role: req.get('x-role') }; next(); },
        unlockTreasury(req, res, next) { if (req.get('x-treasury-token') === 'fixture') next(); else res.sendStatus(403); },
        isAuthorized: user => user.role === 'owner',
        Car, Quote, Sale, getDashboard: getTreasuryDashboardData
    });
    const server = app.listen(0, '127.0.0.1');
    try {
        await once(server, 'listening');
        await mongoose.connect(mongo.getUri());
        const [ars, usd] = await Account.create([
            { name: 'Caja ficticia ARS', currency: 'ARS', balance: 100_000_000 },
            { name: 'Caja ficticia USD', currency: 'USD', balance: 5000 }
        ]);
        const common = { year: 2023, km: 10000, fuel: 'Nafta', condition: 'Usado', currency: 'ARS', purchaseCurrency: 'ARS', agencyOwned: true };
        const [corolla, amarok] = await Car.create([
            { ...common, brand: 'Toyota', name: 'Corolla', price: 37_000_000, purchasePrice: 32_000_000, status: 'Vendido' },
            { ...common, brand: 'Volkswagen', name: 'Amarok', price: 57_500_000, purchasePrice: 55_000_000 }
        ]);
        const purchase = (car, amount) => Transaction.create({ type: 'Egreso', amount, currency: 'ARS',
            description: 'Aporte ficticio', category: 'Compra Vehículo', accountId: ars._id, vehicleId: car._id });
        const aportes = await Promise.all([purchase(corolla, 32_000_000), purchase(amarok, 18_000_000)]);
        assert.equal(aportes.reduce((total, item) => total + item.amount, 0), 50_000_000);

        const origin = await Sale.create({ vehicleId: corolla._id, salePrice: 37_000_000, saleCurrency: 'ARS', status: 'entregada',
            paymentMethod: 'permuta', tradeInTotalAmount: 55_000_000, balanceAfterTradeIn: -18_000_000,
            tradeIns: [{ brand: 'Volkswagen', model: 'Amarok', year: amarok.year, estimatedValue: 55_000_000, linkedStockCarId: amarok._id }] });
        await Car.updateOne({ _id: amarok._id }, { tradeInOrigin: { saleId: origin._id, value: 55_000_000, currency: 'ARS' } });
        let chain = await buildTradeInChain({ carId: amarok.id });
        assert.equal(chain.totals.netProfitByCurrency.ARS, 5_000_000);
        assert.equal(chain.totals.estimatedMarginByCurrency.ARS, 2_500_000);
        assert.deepEqual(chain.totals.cashCollectedByCurrency, {});

        const resale = await Sale.create({ vehicleId: amarok._id, salePrice: 57_500_000, saleCurrency: 'ARS', status: 'borrador' });
        chain = await buildTradeInChain({ carId: amarok.id });
        assert.equal(chain.nodes.find(node => node.carId === amarok.id).concretized, false);
        assert.equal(chain.totals.netProfitByCurrency.ARS, 5_000_000);
        await Sale.updateOne({ _id: resale._id }, { status: 'confirmada' });
        chain = await buildTradeInChain({ carId: amarok.id });
        assert.equal(chain.totals.netProfitByCurrency.ARS, 7_500_000);
        assert.equal(chain.totals.receivableByCurrency.ARS, 57_500_000);
        assert.equal(chain.totals.cashCollectedByCurrency.ARS, undefined);

        const receipt = amount => recordCrmCollection({ username: 'Caja ficticia' }, {
            saleId: resale.id, vehicleId: amarok.id, accountId: ars.id, currency: 'ARS',
            amount, concept: 'Cobro sintético', category: 'Venta Vehículo', paymentDestination: 'purchase'
        }, { strictDestination: true, requireAccount: true });
        assert.equal((await Account.findById(ars._id)).balance, 100_000_000);
        await receipt(10_000_000);
        assert.equal((await Account.findById(ars._id)).balance, 110_000_000);
        chain = await buildTradeInChain({ carId: amarok.id });
        assert.equal(chain.totals.cashCollectedByCurrency.ARS, 10_000_000);
        assert.equal(chain.totals.receivableByCurrency.ARS, 47_500_000);

        const buyer = await Client.create({ fullName: 'Cliente sintético', locality: 'Comodoro Rivadavia' });
        const comparable = await Car.create({ ...common, brand: 'Volkswagen', name: 'Amarok Trendline', price: 36000000, status: 'Vendido' });
        const closed = await Sale.create({ vehicleId: comparable._id, clientId: buyer._id, status: 'entregada',
            salePrice: 36000000, saleCurrency: 'ARS', saleDate: new Date('2026-08-01T15:00:00Z') });
        await Transaction.create({ saleId: closed._id, type: 'Ingreso', amount: 36000000, currency: 'ARS',
            description: 'Cobro comparable ficticio', category: 'Venta Vehículo', accountId: ars._id,
            date: new Date('2026-08-21T15:00:00Z') });
        await FixedExpense.create({ name: 'Alquiler ficticio', category: 'Alquiler', amount: 900000, dueDay: 15 });
        const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/admin/tesoreria-estrategica/purchase-evaluations/decision';
        const headers = { 'x-role': 'owner', 'x-treasury-token': 'fixture', 'content-type': 'application/json' };
        assert.equal((await fetch(endpoint, { headers: { ...headers, 'x-role': 'seller' } })).status, 403);
        assert.equal((await fetch(endpoint, { headers: { ...headers, 'x-treasury-token': '' } })).status, 403);
        const setupState = await Promise.all([mongoose.model('TreasuryBox').countDocuments(), mongoose.model('TreasuryConfig').countDocuments()]);
        const contextResponse = await fetch(endpoint, { headers });
        assert.equal(contextResponse.status, 200, await contextResponse.clone().text());
        const context = await contextResponse.json();
        assert.equal(context.pending.ARS, 47_500_000);
        assert.equal(context.available.USD, 5000);
        assert.ok(context.payments.some(row => row.description === 'Alquiler ficticio' && row.amount === 900000));
        assert.equal(context.receivables[0].id, 'sale-' + resale.id);
        const car = { brand: 'Volkswagen', model: 'Amarok', currency: 'ARS', price: 30_000_000, transport: 0,
            prep: 0, other: 0, commission: 0, sale: 35_000_000, days: 20 };
        const state = async () => Promise.all([Car.find().lean(), Sale.find().lean(), Transaction.find().lean(),
            Account.find().lean(), Installment.find().lean(), mongoose.model('PurchaseEvaluation').countDocuments(),
            mongoose.model('TreasuryBox').countDocuments(), mongoose.model('TreasuryConfig').countDocuments()]);
        const before = await state();
        assert.deepEqual(before.slice(-2), setupState);
        const response = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({
            days: 60, floor: { ARS: 0, USD: 0 }, rate: 25, rateType: 'TNA', rateDate: context.today,
            fundCurrency: 'ARS', cars: [car, car]
        }) });
        assert.equal(response.status, 200, await response.clone().text());
        const { references, result } = await response.json();
        assert.equal(references[0].stock[0].label, 'Volkswagen Amarok 2023');
        assert.equal(references[0].sales[0].collectionDays, 20);
        assert.ok(result.reserved.ARS >= 900000);
        assert.equal(result.timings[0].comparisons[0].options[2].units.length, 2);
        assert.deepEqual(await state(), before);

        await receipt(47_500_000);
        chain = await buildTradeInChain({ carId: amarok.id });
        assert.equal(chain.totals.cashCollectedByCurrency.ARS, 57_500_000);
        assert.equal(chain.totals.receivableByCurrency.ARS, undefined);
        assert.equal(chain.totals.cashCollectedByCurrency.ARS - 50_000_000, 7_500_000);
        assert.equal((await Account.findById(ars._id)).balance, 157_500_000);
        assert.equal((await Account.findById(usd._id)).balance, 5000);
    } finally {
        server.close();
        await mongoose.disconnect();
        await mongo.stop();
    }
});
