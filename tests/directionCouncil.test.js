import assert from 'node:assert/strict';
import { test } from 'node:test';
import { councilRoles, deliberateCouncil } from '../src/services/directionCouncil.js';
import { canAccessCrmPath, PERMISSIONS } from '../src/utils/adminPermissions.js';

const expert = { analysis: 'Evaluación', recommendation: 'Avanzar con condiciones', missing: 'Caja disponible' };
const synthesis = { agreements: ['Validar capacidad'], differences: ['Finanzas pide prepago y Comercial propone cuotas'],
    recommendation: 'Aplazar hasta validar capacidad', conditions: ['Confirmar flujo proyectado'] };
const selection = { recommendation: synthesis.recommendation, conditions: synthesis.conditions, findings: [
    { summary: 'Validar capacidad', positions: { finance: 'supports', commercial: 'supports', operations: 'supports', risk: 'supports' } },
    { summary: 'Finanzas pide prepago y Comercial propone cuotas', positions: { finance: 'supports', commercial: 'opposes', operations: 'unclear', risk: 'unclear' } },
    { summary: 'Se rechaza la compra de ocho unidades juntas', positions: { finance: 'opposes', commercial: 'opposes', operations: 'opposes', risk: 'opposes' } },
    { summary: 'Un área presentó una idea aislada', positions: { finance: 'supports', commercial: 'unclear', operations: 'unclear', risk: 'unclear' } }
] };

test('los cuatro especialistas reciben la decisión por separado y el Consejo recibe sus informes', async () => {
    const calls = [];
    const result = await deliberateCouncil('   Ampliar stock   ', {}, async request => {
        calls.push(request);
        if (!request.input.reports) return { selection: expert };
        return { selection };
    });
    assert.equal(calls.length, 5);
    for (const [index, role] of councilRoles.entries()) {
        assert.deepEqual(calls[index].input, { decision: 'Ampliar stock' });
        assert.ok(calls[index].systemPrompt.includes(role.name));
    }
    assert.deepEqual(calls[4].input.reports, result.reports);
    assert.deepEqual(result.synthesis, { ...synthesis, agreements: [...synthesis.agreements, 'Se rechaza la compra de ocho unidades juntas'] });
});

test('Riesgos calcula la variación y Comercial distingue duración y desembolso', async () => {
    let commercialPrompt;
    const result = await deliberateCouncil('Comparar la rotación de 55 días con 90 días.', {}, async request =>
        {
            if (request.systemPrompt.includes('especialista en Comercial')) commercialPrompt = request.systemPrompt;
            return { selection: request.input.reports ? selection : expert };
        });
    assert.equal(result.reports.find(report => report.id === 'risk').duration, '55 → 90 días: 63,64 % de variación en la duración.');
    assert.match(result.reports.find(report => report.id === 'commercial').duration, /63,64 %.*el desembolso inicial se mantiene/);
    assert.match(commercialPrompt, /una rotación más lenta prolonga la inmovilización del mismo desembolso inicial/);
    assert.equal(result.reports.find(report => report.id === 'finance').duration, undefined);
});

test('si falla un especialista, el Consejo no publica una síntesis incompleta', async () => {
    let synthesized = false;
    await assert.rejects(deliberateCouncil('Ampliar stock', {}, async request => {
        synthesized ||= Boolean(request.input.reports);
        return { selection: request.systemPrompt.includes('especialista en Riesgos') ? null : expert };
    }), { status: 502 });
    assert.equal(synthesized, false);
});

test('rechaza decisiones inválidas sin consultar al proveedor', async () => {
    const fail = () => assert.fail('Se consultó al proveedor');
    for (const input of [null, '   ', 'a'.repeat(1801)]) {
        await assert.rejects(deliberateCouncil(input, {}, fail), { status: 400 });
    }
});

test('el espacio se reserva al rol propietario aun cuando un administrador pueda leer el piloto', () => {
    const path = '/admin/consejo-direccion';
    assert.equal(canAccessCrmPath({ role: 'owner' }, path), true);
    assert.equal(canAccessCrmPath({ role: 'admin', permissions: [PERMISSIONS.FINANCIAL_PILOT_READ] }, path), false);
    assert.equal(canAccessCrmPath({ role: 'ventas' }, path), false);
});
