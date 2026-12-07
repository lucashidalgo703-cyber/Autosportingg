import test from 'node:test';
import assert from 'node:assert/strict';
import {
    computePostSaleWarrantyImpactForSale,
    computeWarrantyCostAllocation,
    computeWarrantyTimeline,
    LEGAL_WARRANTY_REFERENCES
} from '../src/utils/postSaleWarranty.js';
import {
    canManagePostSaleWarrantyDecision,
    canReadPostSaleWarrantyFinancials,
    PERMISSIONS,
    ROLES
} from '../src/utils/adminPermissions.js';

test('Ley 24.240 Art. 11 y Art. 16 + CCCN Arts. 1054/1055: plazos usados (3m), 0km (6m), prolongación por reparación y orden público', () => {
    // Usado entregado 01/09/2026: base 3 meses = 01/12/2026; 14 días en taller -> prolongado al 15/12/2026
    const used = computeWarrantyTimeline({
        deliveryDate: '2026-09-01',
        vehicleCondition: 'Usado',
        contractualWarrantyMonths: 1, // menor al mínimo legal -> no puede reducir los 3 meses!
        repairs: [{ admittedAt: '2026-10-01', deliveredAt: '2026-10-15', daysInRepair: 14 }],
        reportedAt: '2026-12-10',
        referenceDate: '2026-12-10'
    });
    assert.equal(used.legalMinMonths, 3);
    assert.equal(used.effectiveMonths, 3);
    assert.equal(used.contractualIgnoredBecauseShorter, true);
    assert.equal(used.legalBaseExpiryDate, '2026-12-01');
    assert.equal(used.repairSuspensionDays, 14);
    assert.equal(used.extendedExpiryDate, '2026-12-15');
    assert.equal(used.hiddenDefectExpiryDate, '2027-03-01');
    assert.equal(used.withinLegalWarrantyAtReport, true);
    assert.equal(used.daysRemaining, 5);
    assert.equal(used.status, 'por_vencer');
    assert.ok(LEGAL_WARRANTY_REFERENCES.length >= 3);

    // 0 km entregado 01/09/2026: mínimo legal 6 meses = 01/03/2027
    const brandNew = computeWarrantyTimeline({
        deliveryDate: '2026-09-01',
        vehicleCondition: '0km',
        referenceDate: '2026-12-10'
    });
    assert.equal(brandNew.legalMinMonths, 6);
    assert.equal(brandNew.legalBaseExpiryDate, '2027-03-01');
    assert.equal(brandNew.withinLegalWarrantyAtReference, true);

    // Sin fecha de entrega: no inventa vencimiento
    const missingDelivery = computeWarrantyTimeline({ deliveryDate: null, vehicleCondition: 'Usado' });
    assert.equal(missingDelivery.status, 'sin_fecha_entrega');
    assert.equal(missingDelivery.extendedExpiryDate, null);
});

test('Decisión humana y reparto de responsabilidad: pendiente o rechazada no imputan gasto propio; compartida respeta porcentaje', () => {
    const pending = computeWarrantyCostAllocation({ coverageDecision: 'pendiente_decision', responsibility: 'agencia', totalApprovedCost: 500000 });
    assert.equal(pending.ownCostAmount, 0);
    assert.equal(pending.accruedInProfitability, false);

    const rejected = computeWarrantyCostAllocation({ coverageDecision: 'rechazada', responsibility: 'cliente', totalApprovedCost: 500000 });
    assert.equal(rejected.ownCostAmount, 0);
    assert.equal(rejected.accruedInProfitability, false);

    const provider = computeWarrantyCostAllocation({ coverageDecision: 'cubierta_total', responsibility: 'proveedor', totalApprovedCost: 500000 });
    assert.equal(provider.ownCostAmount, 0);
    assert.equal(provider.thirdPartyCostAmount, 500000);

    const shared = computeWarrantyCostAllocation({ coverageDecision: 'cubierta_total', responsibility: 'compartida_socio', totalApprovedCost: 1000000, vehicleAgencyPct: 70 });
    assert.equal(shared.accruedInProfitability, true);
    assert.equal(shared.ownCostAmount, 700000);
    assert.equal(shared.partnerCostAmount, 300000);
});

test('Imputación única a Rentabilidad: devenga aunque esté pendiente de pago, no duplica al pagar después ni si ya existe en saleExpenses', () => {
    const unpaidCase = {
        _id: 'case-1',
        title: 'Reparación embrague garantía',
        coverageDecision: 'cubierta_total',
        responsibility: 'agencia',
        financialImpact: { currency: 'ARS', ownCostAmount: 350000, partnerCostAmount: 0, paymentStatus: 'pendiente_pago' }
    };

    // 1) Pendiente de pago -> ya imputado a Rentabilidad ($350.000)
    const rUnpaid = computePostSaleWarrantyImpactForSale({ warrantyCases: [unpaidCase], saleCurrency: 'ARS' });
    assert.equal(rUnpaid.incrementalOwnExpense, 350000);
    assert.equal(rUnpaid.pendingPaymentOwnExpense, 350000);
    assert.equal(rUnpaid.paidOwnExpense, 0);

    // 2) Pagado después -> sigue imputado UNA SOLA VEZ ($350.000)
    const paidCase = {
        ...unpaidCase,
        financialImpact: { ...unpaidCase.financialImpact, paymentStatus: 'pagado', paidAmount: 350000, linkedTransactionId: 'tx-1' }
    };
    const rPaid = computePostSaleWarrantyImpactForSale({ warrantyCases: [paidCase], saleCurrency: 'ARS' });
    assert.equal(rPaid.incrementalOwnExpense, 350000);
    assert.equal(rPaid.pendingPaymentOwnExpense, 0);
    assert.equal(rPaid.paidOwnExpense, 350000);

    // 3) Si además se cargó el mismo gasto en saleExpenses (vinculado o mismo concepto/importe), NO se descuenta dos veces!
    const rDedup = computePostSaleWarrantyImpactForSale({
        warrantyCases: [{ ...paidCase, financialImpact: { ...paidCase.financialImpact, linkedSaleExpenseId: 'se-99' } }],
        saleExpenses: [{ _id: 'se-99', description: 'Reparación embrague garantía', amount: 350000, currency: 'ARS' }],
        saleCurrency: 'ARS'
    });
    assert.equal(rDedup.totalApprovedOwnExpense, 350000);
    assert.equal(rDedup.incrementalOwnExpense, 0);
    assert.equal(rDedup.alreadyCountedCount, 1);
});

test('Permisos de posventa y garantías: decisiones humanas para owner/admin y cifras financieras bloqueadas para ventas/solo lectura', () => {
    assert.equal(canManagePostSaleWarrantyDecision({ role: ROLES.OWNER }), true);
    assert.equal(canManagePostSaleWarrantyDecision({ role: ROLES.ADMIN }), true);
    assert.equal(canManagePostSaleWarrantyDecision({ role: ROLES.VENTAS, permissions: [PERMISSIONS.POSTVENTA_WRITE] }), false);
    assert.equal(canReadPostSaleWarrantyFinancials({ role: ROLES.OWNER }), true);
    assert.equal(canReadPostSaleWarrantyFinancials({ role: ROLES.VENTAS, permissions: [PERMISSIONS.POSTVENTA_READ, PERMISSIONS.RENTABILIDAD_READ] }), false);
    assert.equal(canReadPostSaleWarrantyFinancials({ role: ROLES.SOLO_LECTURA }), false);
});
