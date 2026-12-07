import assert from 'node:assert/strict';
import { bootIsolatedReplica } from './isolatedReplicaHarness.js';
import { createLoginSession } from '../../src/services/authSessionService.js';
import { getVehicleDetailedProfitability } from '../../src/services/vehicleProfitabilityService.js';

const env = await bootIsolatedReplica();
let passed = 0;

try {
    const { AdminUser, Account, Car, Client, Sale, Complaint, Transaction } = env.models;

    const ownerUser = await AdminUser.create({ name: 'Propietario Posventa', email: 'owner.pv@autosporting.test', passwordHash: 'hash', role: 'owner', active: true });
    const sellerUser = await AdminUser.create({ name: 'Vendedor Posventa', email: 'ventas.pv@autosporting.test', passwordHash: 'hash', role: 'ventas', permissions: ['postventa.read', 'postventa.write'], active: true });
    const adminStaffUser = await AdminUser.create({ name: 'Administrativo Posventa', email: 'adm.pv@autosporting.test', passwordHash: 'hash', role: 'administrativo', active: true });
    const readOnlyUser = await AdminUser.create({ name: 'Solo Lectura Posventa', email: 'ro.pv@autosporting.test', passwordHash: 'hash', role: 'solo_lectura', active: true });

    const ownerToken = (await createLoginSession(ownerUser)).token;
    const sellerToken = (await createLoginSession(sellerUser)).token;
    const adminStaffToken = (await createLoginSession(adminStaffUser)).token;
    const readOnlyToken = (await createLoginSession(readOnlyUser)).token;

    const call = (method, route, body = undefined, token = ownerToken) => env.call(method, route, body, token);
    const test = async (name, fn) => {
        await fn();
        passed++;
        console.log(`ok ${passed} - ${name}`);
    };

    const accountArs = await Account.create({ name: 'AUTOSPORT SRL', type: 'Banco', currency: 'ARS', balance: 10000000, isActive: true });
    const client = await Client.create({ fullName: 'Laura Gómez', locality: 'Comodoro Rivadavia' });

    // Venta 100% propia: costo $20M, vendida $24M -> Rentabilidad base = $4.000.000
    const carOwn = await Car.create({
        brand: 'Toyota', name: 'Corolla XEi', year: 2022, km: 36000, fuel: 'Nafta', condition: 'Usado',
        plateOrVin: 'AF333PV', price: 24000000, currency: 'ARS', purchasePrice: 20000000, purchaseCurrency: 'ARS',
        agencyOwned: true, status: 'Vendido', sold: true, soldAt: new Date('2026-09-01T15:00:00Z'), createdAt: new Date('2026-08-10T12:00:00Z')
    });
    const saleOwn = await Sale.create({
        vehicleId: carOwn._id, clientId: client._id, status: 'entregada',
        saleDate: new Date('2026-09-01T15:00:00Z'), actualDeliveryDate: new Date('2026-09-01T15:00:00Z'),
        salePrice: 24000000, saleCurrency: 'ARS', paymentMethod: 'contado',
        commissionSettings: { mode: 'fixed', extraAmount: 0 }, saleExpenses: []
    });
    const complaint = await Complaint.create({
        title: 'Ruido en embrague al salir en primera',
        description: 'El cliente reportó tironeo y ruido en embrague tras la entrega.',
        status: 'abierto', priority: 'high', client: client._id, saleId: saleOwn._id,
        type: 'Mecánico', createdBy: ownerUser._id
    });

    let caseId;

    // 1. Alta de caso vinculado a venta y reclamo: nace pendiente de decisión humana y NO altera Rentabilidad todavía
    await test('alta de caso vinculado a venta y reclamo nace pendiente de decisión humana sin alterar Rentabilidad', async () => {
        const created = await call('POST', '/api/admin/postventa/garantias', {
            saleId: String(saleOwn._id),
            complaintId: String(complaint._id),
            title: 'Falla en embrague post-entrega',
            description: 'Diagnóstico en taller por vibración en kit de embrague.',
            defectCategory: 'mecanico',
            reportedAt: '2026-10-05T15:00:00Z'
        }, ownerToken);

        assert.equal(created.status, 200, JSON.stringify(created.json));
        caseId = created.json.warrantyCase._id;
        assert.equal(created.json.warrantyCase.coverageDecision, 'pendiente_decision');
        assert.equal(created.json.warrantyCase.complaint.title, 'Ruido en embrague al salir en primera');
        assert.equal(created.json.warrantyCase.timeline.legalBaseExpiryDate, '2026-12-01'); // 3 meses usados (Ley 24.240 Art. 11)

        const profBefore = await getVehicleDetailedProfitability(String(carOwn._id));
        assert.equal(profBefore.vehicle.agencyNetProfit, 4000000);
    });

    // 2. Registrar reparación en taller (14 días): prolonga plazo legal Art. 16 de 01/12/2026 a 15/12/2026
    await test('registrar reparación en taller prolonga automáticamente el vencimiento legal (Ley 24.240 Art. 16)', async () => {
        const rep = await call('POST', `/api/admin/postventa/garantias/${caseId}/repairs`, {
            providerName: 'Taller Patagonia Service',
            description: 'Cambio de kit de embrague completo + traslado en grúa',
            admittedAt: '2026-10-06T12:00:00Z',
            deliveredAt: '2026-10-20T12:00:00Z',
            daysInRepair: 14,
            repairCost: 300000,
            freightCost: 50000,
            currency: 'ARS'
        }, ownerToken);

        assert.equal(rep.status, 200, JSON.stringify(rep.json));
        assert.equal(rep.json.warrantyCase.timeline.repairSuspensionDays, 14);
        assert.equal(rep.json.warrantyCase.timeline.extendedExpiryDate, '2026-12-15');
    });

    // 3. Decisión humana de cobertura aprobada (aún pendiente de pago): imputa $350.000 a Rentabilidad inmediatamente
    await test('decisión humana de cobertura imputa gasto propio ($350.000) a Rentabilidad aun estando pendiente de pago', async () => {
        const decided = await call('PATCH', `/api/admin/postventa/garantias/${caseId}/decision`, {
            coverageDecision: 'cubierta_total',
            responsibility: 'agencia',
            totalApprovedCost: 350000,
            reason: 'Falla mecánica dentro de los 3 meses de garantía legal (Ley 24.240 Art. 11); reparación y traslado cubiertos por AutoSporting.'
        }, ownerToken);

        assert.equal(decided.status, 200, JSON.stringify(decided.json));
        assert.equal(decided.json.warrantyCase.coverageDecision, 'cubierta_total');
        assert.equal(decided.json.warrantyCase.financialImpact.ownCostAmount, 350000);
        assert.equal(decided.json.warrantyCase.financialImpact.paymentStatus, 'pendiente_pago');
        assert.equal(decided.json.warrantyCase.financialImpact.accruedInProfitability, true);

        const profAccrued = await getVehicleDetailedProfitability(String(carOwn._id));
        assert.equal(profAccrued.vehicle.agencyNetProfit, 3650000); // $4.000.000 - $350.000 devengado
        assert.equal(profAccrued.vehicle.postSaleWarranty.pendingPaymentOwnExpense, 350000);
        assert.equal(profAccrued.vehicle.postSaleWarranty.paidOwnExpense, 0);
    });

    // 4. Pago posterior vinculado a egreso de Caja + deduplicación contra saleExpenses: sigue descontado UNA SOLA VEZ ($3.650.000)
    await test('al pagarse después (y aun si se registra también en saleExpenses), el gasto propio sigue imputado una sola vez', async () => {
        const paymentTx = await Transaction.create({
            type: 'Egreso', amount: 350000, currency: 'ARS',
            description: 'Pago Taller Patagonia Service · garantía embrague',
            category: 'Taller / Posventa', accountId: accountArs._id,
            status: 'activo', saleId: saleOwn._id, vehicleId: carOwn._id
        });

        const paid = await call('PATCH', `/api/admin/postventa/garantias/${caseId}/payment`, {
            paidAmount: 350000,
            linkedTransactionId: String(paymentTx._id)
        }, ownerToken);
        assert.equal(paid.status, 200, JSON.stringify(paid.json));
        assert.equal(paid.json.warrantyCase.financialImpact.paymentStatus, 'pagado');

        const profAfterPay = await getVehicleDetailedProfitability(String(carOwn._id));
        assert.equal(profAfterPay.vehicle.agencyNetProfit, 3650000); // sigue exactamente $3.650.000 (1 sola vez!)
        assert.equal(profAfterPay.vehicle.postSaleWarranty.paidOwnExpense, 350000);
        assert.equal(profAfterPay.vehicle.postSaleWarranty.pendingPaymentOwnExpense, 0);

        // Si además alguien carga el mismo gasto en sale.saleExpenses, deduplica y mantiene $3.650.000
        await Sale.updateOne({ _id: saleOwn._id }, {
            $push: { saleExpenses: { description: 'Falla en embrague post-entrega', amount: 350000, currency: 'ARS', status: 'Pagado' } }
        });
        const profDedup = await getVehicleDetailedProfitability(String(carOwn._id));
        assert.equal(profDedup.vehicle.agencyNetProfit, 3650000);
        assert.equal(profDedup.vehicle.postSaleWarranty.alreadyCountedCount, 1);
    });

    // 5. Unidad compartida 70/30 con responsabilidad compartida_socio: imputa 70% propio y 30% socio
    await test('en unidad compartida 70/30 imputa 70% propio ($700k) y 30% socio ($300k) en Rentabilidad', async () => {
        const carShared = await Car.create({
            brand: 'Volkswagen', name: 'Amarok V6', year: 2023, km: 28000, fuel: 'Diesel', condition: 'Usado',
            plateOrVin: 'AF703SH', price: 35000000, currency: 'ARS', purchasePrice: 30000000, purchaseCurrency: 'ARS',
            agencyOwned: true, jointOwnership: { hasPartner: true, agencyPercentage: 70, partnerPercentage: 30, partnerName: 'Socio Patagonia' },
            status: 'Vendido', sold: true, soldAt: new Date('2026-10-01T15:00:00Z'), createdAt: new Date('2026-09-10T12:00:00Z')
        });
        const saleShared = await Sale.create({
            vehicleId: carShared._id, clientId: client._id, status: 'entregada',
            saleDate: new Date('2026-10-01T15:00:00Z'), actualDeliveryDate: new Date('2026-10-01T15:00:00Z'),
            salePrice: 35000000, saleCurrency: 'ARS', paymentMethod: 'contado',
            commissionSettings: { mode: 'fixed', extraAmount: 0 }, saleExpenses: []
        });
        const created = await call('POST', '/api/admin/postventa/garantias', {
            saleId: String(saleShared._id),
            title: 'Inyector defectuoso en garantía'
        }, ownerToken);
        const sharedCaseId = created.json.warrantyCase._id;

        await call('PATCH', `/api/admin/postventa/garantias/${sharedCaseId}/decision`, {
            coverageDecision: 'cubierta_total',
            responsibility: 'compartida_socio',
            totalApprovedCost: 1000000,
            reason: 'Reparación cubierta en garantía compartida según acuerdo 70/30.'
        }, ownerToken);

        // Base neta: $5.000.000 (Agencia $3.500.000 / Socio $1.500.000) -> tras -$1.000.000 compartido: $4.000.000 (Agencia $2.800.000 / Socio $1.200.000)
        const profShared = await getVehicleDetailedProfitability(String(carShared._id));
        assert.equal(profShared.vehicle.netProfit, 4000000);
        assert.equal(profShared.vehicle.agencyNetProfit, 2800000);
        assert.equal(profShared.vehicle.partnerNetProfit, 1200000);
    });

    // 6. Protección por rol: ventas ve datos operativos sin importes financieros y recibe 403 al decidir cobertura; solo_lectura 403
    await test('permisos en servidor: ventas ve solo datos operativos sin importes y recibe 403 en decisiones; solo_lectura bloqueado', async () => {
        const sellerList = await call('GET', '/api/admin/postventa/garantias', undefined, sellerToken);
        assert.equal(sellerList.status, 200);
        assert.equal(sellerList.json.canViewFinancials, false);
        assert.equal(sellerList.json.canDecideCoverage, false);
        assert.equal(sellerList.json.cases[0].financialImpact, null);
        assert.equal(sellerList.json.cases[0].financialsRedacted, true);

        const sellerDecide = await call('PATCH', `/api/admin/postventa/garantias/${caseId}/decision`, {
            coverageDecision: 'cubierta_total',
            responsibility: 'agencia',
            totalApprovedCost: 100,
            reason: 'Intento no autorizado'
        }, sellerToken);
        assert.equal(sellerDecide.status, 403);
        assert.deepEqual(Object.keys(sellerDecide.json), ['message']);

        const roGet = await call('GET', '/api/admin/postventa/garantias', undefined, readOnlyToken);
        assert.equal(roGet.status, 200);
        assert.equal(roGet.json.canViewFinancials, false);
        assert.equal(roGet.json.cases[0].financialImpact, null);

        const roPost = await call('POST', '/api/admin/postventa/garantias', { saleId: String(saleOwn._id), title: 'Intento solo lectura' }, readOnlyToken);
        assert.equal(roPost.status, 403);
        assert.deepEqual(Object.keys(roPost.json), ['message']);

        const staffGet = await call('GET', '/api/admin/postventa/garantias', undefined, adminStaffToken);
        assert.equal(staffGet.status, 403);
        assert.deepEqual(Object.keys(staffGet.json), ['message']);

        const unauth = await call('GET', '/api/admin/postventa/garantias', undefined, null);
        assert.equal(unauth.status, 401);
    });

    console.log(`PASS: ${passed} post-sale warranty integration scenarios.`);
} finally {
    await env.stop();
}
