import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { createLoginSession } from '../../src/services/authSessionService.js';

const env = await bootIsolatedReplica();
let passed = 0;

try {
    const { AdminUser, Account, Car, Reservation, Installment, Transaction } = env.models;

    const ownerUser = await AdminUser.create({
        name: 'Propietario Rentabilidad',
        email: 'owner.rent@autosporting.test',
        passwordHash: 'hash',
        role: 'owner',
        active: true
    });
    const ownerToken = (await createLoginSession(ownerUser)).token;

    const call = (method, route, body = undefined, token = ownerToken) => env.call(method, route, body, token);
    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`ok ${passed} - ${name}`);
    };

    const accArs = await Account.create({ name: 'AUTOSPORT SRL', type: 'Banco', currency: 'ARS', balance: 4000000, isActive: true });
    const accUsd = await Account.create({ name: 'AUTOSPORT SRL USD', type: 'Banco', currency: 'USD', balance: 15000, isActive: true });
    const car = await Car.create({
        brand: 'Ford', name: 'EcoSport', year: 2016, km: 95000, fuel: 'Nafta', condition: 'Usado',
        plateOrVin: 'PMP702', price: 15000000, currency: 'ARS', agencyOwned: true, status: 'Disponible'
    });

    await Transaction.create([
        {
            module: 'crm_v2', source: 'cuota', type: 'Ingreso', amount: 1110000, currency: 'ARS',
            description: 'Cobro Cuota 12', concept: 'Cobro Cuota 12', category: 'Cobranzas',
            paymentMethod: 'transferencia', date: new Date('2026-12-07T15:00:00Z'),
            accountId: accArs._id, status: 'activo'
        },
        {
            module: 'crm_v2', source: 'manual', type: 'Egreso', amount: 210000, currency: 'ARS',
            description: 'Service Taller', concept: 'Service Taller', category: 'Taller',
            paymentMethod: 'transferencia', date: new Date('2026-12-08T15:00:00Z'),
            accountId: accArs._id, status: 'activo'
        },
        {
            module: 'crm_v2', source: 'manual', type: 'Ingreso', amount: 500, currency: 'USD',
            description: 'Seña USD', concept: 'Seña USD', category: 'Señas',
            paymentMethod: 'efectivo', date: new Date('2026-12-05T15:00:00Z'),
            accountId: accUsd._id, status: 'activo'
        }
    ]);

    await Reservation.create([
        {
            vehicleId: car._id, status: 'activa',
            agreedPrice: 15000000, agreedCurrency: 'ARS',
            depositAmount: 300000, depositCurrency: 'ARS', depositMethod: 'transferencia',
            depositDate: new Date('2026-12-04T15:00:00Z'),
            expiresAt: new Date('2026-12-20T15:00:00Z')
        },
        {
            vehicleId: car._id, status: 'activa',
            agreedPrice: 12000, agreedCurrency: 'USD',
            depositAmount: 500, depositCurrency: 'USD', depositMethod: 'efectivo',
            depositDate: new Date('2026-11-28T15:00:00Z'),
            expiresAt: new Date('2026-12-22T15:00:00Z')
        }
    ]);

    await Installment.create([
        {
            installmentNumber: 12, concept: 'Cuota 12', amount: 1110000, paidAmount: 110000,
            currency: 'ARS', status: 'parcial', dueDate: new Date('2026-12-15T15:00:00Z')
        },
        {
            installmentNumber: 1, concept: 'Cuota 1 USD', amount: 400, paidAmount: 0,
            currency: 'USD', status: 'pendiente', dueDate: new Date('2026-12-18T15:00:00Z')
        }
    ]);

    await test('GET /api/admin/finance/profitability calcula ingresos, egresos, neto, categorias, senas activas y cuotas pendientes por moneda', async () => {
        const res = await call('GET', '/api/admin/finance/profitability?period=2026-12', undefined, ownerToken);
        assert.equal(res.status, 200, JSON.stringify(res.json));
        assert.equal(res.json.totalsARS.ingresos, 1110000);
        assert.equal(res.json.totalsARS.egresos, 210000);
        assert.equal(res.json.neto.ARS, 900000);
        assert.equal(res.json.categories.ARS.Cobranzas.ingresos, 1110000);
        assert.equal(res.json.categories.ARS.Taller.egresos, 210000);

        assert.equal(res.json.totalsUSD.ingresos, 500);
        assert.equal(res.json.totalsUSD.egresos, 0);
        assert.equal(res.json.neto.USD, 500);

        assert.equal(res.json.activeReservations.countARS, 1);
        assert.equal(res.json.activeReservations.totalARS, 300000);
        assert.equal(res.json.activeReservations.countUSD, 1);
        assert.equal(res.json.activeReservations.totalUSD, 500);

        assert.equal(res.json.pendingInstallments.countARS, 1);
        assert.equal(res.json.pendingInstallments.totalARS, 1000000);
        assert.equal(res.json.pendingInstallments.countUSD, 1);
        assert.equal(res.json.pendingInstallments.totalUSD, 400);
    });

    console.log(`PASS: ${passed} finance profitability tab scenarios.`);
} finally {
    await env.stop();
}
