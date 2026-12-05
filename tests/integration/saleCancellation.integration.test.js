// Real HTTP handlers and MongoDB transactions against a disposable replica set.
// No .env files or production services are used by this harness.
import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';

const isolated = await bootIsolatedReplica();
const { seedMobileCrm } = await import('../fixtures/mobileCrmFixtures.js');
const fixtures = await seedMobileCrm(isolated.models);
const { Car, Sale, Reservation, Transaction, Installment, Account, AuditLog } = isolated.models;
const { getAdminStock } = await import('../../src/services/inventoryStockService.js');
const { getCapitalSummary } = await import('../../src/services/capitalSummaryService.js');
const { reconcileCancelledSaleStockAtomic } = await import('../../src/services/saleCancellationService.js');
const { PERMISSIONS } = await import('../../src/utils/adminPermissions.js');
const adminToken = fixtures.sessions[0].token;
const admin = { id: String(fixtures.users[0]._id), username: fixtures.users[0].name, role: 'admin' };
const call = (method, path, body, token = adminToken) => isolated.call(method, path, body, token);
const plain = value => JSON.parse(JSON.stringify(value));
let passed = 0;
const test = async (name, fn) => {
    try { await fn(); passed++; console.log('OK ' + name); }
    catch (error) { console.error('FAIL ' + name, error); process.exitCode = 1; }
};
const carBase = { brand: 'Prueba', name: 'Unidad anulación', year: 2023, km: 5000, fuel: 'Nafta', condition: 'Usado',
    agencyOwned: true, price: 40000, currency: 'USD', purchasePrice: 30000, purchaseCurrency: 'USD',
    status: 'Vendido', sold: true, soldAt: new Date('2026-01-02T12:00:00Z') };
const operation = async (carChanges = {}, saleChanges = {}) => {
    const car = await Car.create({ ...carBase, ...carChanges });
    const sale = await Sale.create({ vehicleId: car._id, clientId: fixtures.client._id, salePrice: 40000, saleCurrency: 'USD', status: 'confirmada', ...saleChanges });
    return { car, sale };
};
const cancel = sale => call('PATCH', `/api/admin/sales/${sale._id}/cancel`, { reason: 'Operación sin efecto; reintegro al inventario' });

try {
    await test('anular elimina la marca sold incluso con etiqueta Disponible y reincorpora la unidad y sus totales', async () => {
        const { car, sale } = await operation({ status: 'Disponible' });
        const stockBefore = await getAdminStock({}, admin);
        const capitalBefore = await getCapitalSummary();
        const response = await cancel(sale);
        assert.equal(response.status, 200, JSON.stringify(response.json));
        const savedCar = await Car.findById(car._id).lean();
        const savedSale = await Sale.findById(sale._id).lean();
        assert.equal(savedCar.status, 'Disponible');
        assert.equal(savedCar.sold, false);
        assert.equal(savedCar.soldAt, undefined);
        assert.equal(savedSale.status, 'cancelada');
        assert.equal(savedSale.saleAuditLog.at(-1).oldValue, 'confirmada');
        assert.equal(savedSale.saleAuditLog.at(-1).newValue, 'cancelada');
        assert.equal(savedCar.auditLog.at(-1).oldValue, 'Disponible');
        assert.equal(savedCar.auditLog.at(-1).newValue, 'Disponible');
        assert.ok(savedCar.auditLog.at(-1).details.includes('true → false'));
        const stock = await getAdminStock({ search: 'Unidad anulación', limit: 100 }, admin);
        const capital = await getCapitalSummary();
        assert.ok(stock.cars.some(value => String(value._id) === String(car._id)));
        assert.equal(stock.summary.totalStock, stockBefore.summary.totalStock + 1);
        assert.equal(stock.summary.valorTotalUSD, stockBefore.summary.valorTotalUSD + 40000);
        assert.equal(stock.summary.capitalInvertidoUSD, stockBefore.summary.capitalInvertidoUSD + 30000);
        assert.equal(capital.inventoryAvailableCount, capitalBefore.inventoryAvailableCount + 1);
        assert.equal(capital.totalsByCurrency.USD.valorStockTotalPublicado, capitalBefore.totalsByCurrency.USD.valorStockTotalPublicado + 40000);
        assert.equal(capital.totalsByCurrency.USD.capitalPropioCosto, capitalBefore.totalsByCurrency.USD.capitalPropioCosto + 30000);
        assert.equal(await AuditLog.countDocuments({ action: 'VENTA_ANULADA', entityId: String(sale._id) }), 1);
        const stockHttp = await call('GET', `/api/admin/cars?search=${encodeURIComponent('Unidad anulación')}&limit=100`);
        assert.equal(stockHttp.status, 200);
        assert.ok(stockHttp.json.cars.some(value => value._id === String(car._id)));
    });

    await test('una reserva vigente mantiene Reservado, una vencida no impide volver a Disponible', async () => {
        for (const active of [true, false]) {
            const { car, sale } = await operation();
            await Reservation.create({ vehicleId: car._id, clientId: fixtures.client._id, status: 'activa', agreedPrice: 40000, agreedCurrency: 'USD',
                depositAmount: 1000, depositCurrency: 'USD', depositMethod: 'efectivo', expiresAt: new Date(Date.now() + (active ? 86400000 : -86400000)) });
            assert.equal((await cancel(sale)).status, 200);
            const saved = await Car.findById(car._id).lean();
            assert.equal(saved.status, active ? 'Reservado' : 'Disponible');
            assert.equal(saved.sold, false);
            assert.equal(saved.soldAt, undefined);
            const stock = await getAdminStock({ limit: 500 }, admin);
            if (active) assert.ok(!stock.cars.some(value => String(value._id) === String(car._id)));
            else assert.ok(stock.cars.some(value => String(value._id) === String(car._id)));
        }
    });

    await test('otra operación vigente impide liberar el mismo vehículo', async () => {
        const { car, sale } = await operation({}, { assignedTo: fixtures.users[1]._id });
        await Sale.create({ vehicleId: car._id, salePrice: 41000, saleCurrency: 'USD', status: 'confirmada' });
        const before = plain(await Car.findById(car._id).lean());
        assert.equal((await cancel(sale)).status, 200);
        assert.deepEqual(plain(await Car.findById(car._id).lean()), before);
        assert.equal((await Sale.findById(sale._id)).status, 'cancelada');
        const audit = await AuditLog.findOne({ action: 'VENTA_ANULADA', entityId: String(sale._id) }).lean();
        assert.equal(audit.metadata.stockState, 'otra_venta_vigente');
    });

    await test('finanzas, cuotas, saldo de cuenta, reserva convertida y permuta recibida permanecen intactos', async () => {
        const receivedCar = await Car.create({ ...carBase, name: 'Permuta recibida', status: 'Disponible', sold: false, soldAt: undefined });
        const { car, sale } = await operation({}, { tradeIns: [{ brand: 'Prueba', model: 'Permuta', year: 2020, estimatedValue: 10000,
            currency: 'USD', receivedAt: new Date(), linkedStockCarId: receivedCar._id, shouldEnterStock: true }] });
        const reservation = await Reservation.create({ vehicleId: car._id, status: 'convertida', agreedPrice: 40000, agreedCurrency: 'USD',
            depositAmount: 1000, depositCurrency: 'USD', depositMethod: 'efectivo', expiresAt: new Date(Date.now() + 86400000) });
        const transaction = await Transaction.create({ saleId: sale._id, type: 'Ingreso', amount: 1000, currency: 'USD',
            description: 'Cobro de prueba', category: 'Venta', accountId: fixtures.accounts[3]._id, status: 'activo' });
        const installment = await Installment.create({ saleId: sale._id, vehicleId: car._id, installmentNumber: 1,
            amount: 3000, paidAmount: 1000, currency: 'USD', status: 'parcial', dueDate: new Date() });
        const before = await Promise.all([Transaction.findById(transaction._id).lean(), Installment.findById(installment._id).lean(),
            Account.findById(fixtures.accounts[3]._id).lean(), Reservation.findById(reservation._id).lean(), Car.findById(receivedCar._id).lean()]);
        assert.equal((await cancel(sale)).status, 200);
        const after = await Promise.all([Transaction.findById(transaction._id).lean(), Installment.findById(installment._id).lean(),
            Account.findById(fixtures.accounts[3]._id).lean(), Reservation.findById(reservation._id).lean(), Car.findById(receivedCar._id).lean()]);
        assert.deepEqual(plain(after), plain(before));
        assert.deepEqual(plain((await Sale.findById(sale._id)).tradeIns), plain(sale.tradeIns));
        assert.equal((await Car.findById(car._id)).status, 'Disponible');
    });

    await test('permisos: lectura rechazada; usuario con cancelación no puede anular una operación con cuotas', async () => {
        const { car, sale } = await operation({}, { assignedTo: fixtures.users[1]._id });
        const denied = await call('PATCH', `/api/admin/sales/${sale._id}/cancel`, { reason: 'Prueba de permiso' }, fixtures.sessions[3].token);
        assert.equal(denied.status, 403);
        const salesperson = fixtures.users[1];
        salesperson.permissions = [PERMISSIONS.VENTAS_CANCEL, PERMISSIONS.VENTAS_READ];
        await salesperson.save();
        await Installment.create({ saleId: sale._id, installmentNumber: 1, amount: 1000, currency: 'USD', dueDate: new Date() });
        const financial = await call('PATCH', `/api/admin/sales/${sale._id}/cancel`, { reason: 'Prueba de permiso con cuotas' }, fixtures.sessions[1].token);
        assert.equal(financial.status, 403);
        assert.equal((await Sale.findById(sale._id)).status, 'confirmada');
        assert.equal((await Car.findById(car._id)).sold, true);
        const permitted = await operation({}, { assignedTo: fixtures.users[1]._id });
        assert.equal((await call('PATCH', `/api/admin/sales/${permitted.sale._id}/cancel`, { reason: 'Anulación permitida sin finanzas' }, fixtures.sessions[1].token)).status, 200);
    });

    await test('motivo requerido y repetición no producen cambios ni auditorías duplicadas', async () => {
        const { car, sale } = await operation();
        assert.equal((await call('PATCH', `/api/admin/sales/${sale._id}/cancel`, { reason: '   ' })).status, 400);
        assert.equal((await cancel(sale)).status, 200);
        const before = plain(await Car.findById(car._id).lean());
        assert.equal((await cancel(sale)).status, 400);
        assert.deepEqual(plain(await Car.findById(car._id).lean()), before);
        assert.equal((await Sale.findById(sale._id)).saleAuditLog.filter(value => value.action === 'VENTA_ANULADA').length, 1);
        assert.equal(await AuditLog.countDocuments({ action: 'VENTA_ANULADA', entityId: String(sale._id) }), 1);
    });

    await test('administración conserva la autorización aun con permisos explícitos y auditorías históricas nulas', async () => {
        const { car, sale } = await operation();
        await Car.collection.updateOne({ _id: car._id }, { $set: { auditLog: null } });
        await Sale.collection.updateOne({ _id: sale._id }, { $set: { saleAuditLog: null } });
        fixtures.users[0].permissions = [PERMISSIONS.VENTAS_READ];
        await fixtures.users[0].save();
        try { assert.equal((await cancel(sale)).status, 200); }
        finally { fixtures.users[0].permissions = []; await fixtures.users[0].save(); }
        assert.equal((await Car.findById(car._id)).sold, false);
        assert.equal((await Sale.findById(sale._id)).saleAuditLog.length, 1);
    });

    for (const model of [Car, Sale, AuditLog]) {
        await test(`un fallo al guardar ${model.modelName} revierte vehículo, venta y auditoría`, async () => {
            const { car, sale } = await operation();
            const carBefore = plain(await Car.findById(car._id).lean());
            const saleBefore = plain(await Sale.findById(sale._id).lean());
            const originalSave = model.prototype.save;
            model.prototype.save = async function (...args) {
                const target = model === AuditLog ? this.entityId === String(sale._id) : String(this._id) === String(model === Car ? car._id : sale._id);
                if (target) throw new Error('Fallo de escritura inducido en ' + model.modelName);
                return originalSave.apply(this, args);
            };
            let response;
            try { response = await cancel(sale); }
            finally { model.prototype.save = originalSave; }
            assert.equal(response.status, 500);
            assert.deepEqual(plain(await Car.findById(car._id).lean()), carBefore);
            assert.deepEqual(plain(await Sale.findById(sale._id).lean()), saleBefore);
            assert.equal(await AuditLog.countDocuments({ action: 'VENTA_ANULADA', entityId: String(sale._id) }), 0);
        });
    }

    await test('conciliación explícita repara una anulación histórica, exige la unidad esperada y es idempotente', async () => {
        const { car, sale } = await operation({ status: 'Disponible' }, { status: 'cancelada' });
        await assert.rejects(reconcileCancelledSaleStockAtomic(sale._id, 'Conciliación histórica', admin, null, fixtures.cars[0]._id), error => error.status === 409);
        assert.equal((await Car.findById(car._id)).sold, true);
        const first = await reconcileCancelledSaleStockAtomic(sale._id, 'Conciliación histórica', admin, null, car._id);
        assert.equal(first.changed, true);
        assert.equal(first.stockState, 'Disponible');
        const second = await reconcileCancelledSaleStockAtomic(sale._id, 'Conciliación histórica', admin, null, car._id);
        assert.equal(second.changed, false);
        assert.equal((await Car.findById(car._id)).sold, false);
        assert.equal(await AuditLog.countDocuments({ action: 'STOCK_VENTA_ANULADA_CONCILIADO', entityId: String(sale._id) }), 1);
        const active = await operation();
        await assert.rejects(reconcileCancelledSaleStockAtomic(active.sale._id, 'Conciliación histórica', admin), error => error.status === 409);
        await assert.rejects(reconcileCancelledSaleStockAtomic(sale._id, 'Conciliación histórica', { role: 'ventas' }), error => error.status === 403);
        const paused = await operation({ status: 'Pausado' }, { status: 'cancelada' });
        const pausedBefore = plain(await Car.findById(paused.car._id).lean());
        await assert.rejects(reconcileCancelledSaleStockAtomic(paused.sale._id, 'Conciliación histórica', admin, null, paused.car._id), error => error.status === 409);
        assert.deepEqual(plain(await Car.findById(paused.car._id).lean()), pausedBefore);
    });
} finally {
    console.log(`${passed} pruebas de anulación y stock OK`);
    await isolated.stop();
}
