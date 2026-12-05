// Loopback-only disposable preview for unified Finanzas -> Caja y cuentas -> Movimientos.
// Uses only an isolated in-memory MongoDB replica set and fictional data. Never loads .env or sends real email.
import http from 'node:http';
import { bootIsolatedReplica } from '../tests/integration/isolatedReplicaHarness.js';
import { setBankScreenshotExtractor } from '../src/services/bankScreenshotExtractor.js';

const host = '127.0.0.1';
const port = Number(process.env.PREVIEW_PORT || 3200);

const SAMPLE_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const env = await bootIsolatedReplica({ listen: false });
const { seedMobileCrm, localPassword } = await import('../tests/fixtures/mobileCrmFixtures.js');
const { createLoginSession } = await import('../src/services/authSessionService.js');
const fixtures = await seedMobileCrm(env.models);
const { AdminUser, Account, Transaction, Client, Car } = env.models;

// Create a finance read-only user for permission verification
const financeReader = await AdminUser.create({
    name: 'Auditor Finanzas Solo Lectura',
    email: 'lectura.finanzas@example.test',
    passwordHash: fixtures.users[3].passwordHash,
    role: 'solo_lectura',
    permissions: ['finanzas.read', 'caja.read'],
    active: true
});
const financeReaderSession = await createLoginSession(financeReader);

// Configure AUTOSPORT SRL as the primary bank account where payments arrive
const autosportArs = await Account.findByIdAndUpdate(
    fixtures.accounts[1]._id,
    { name: 'AUTOSPORT SRL', type: 'Banco', currency: 'ARS', balance: 1250000, isActive: true },
    { new: true }
);
const secondaryBankArs = await Account.findByIdAndUpdate(
    fixtures.accounts[2]._id,
    { name: 'Banco Secundario ARS', type: 'Banco', currency: 'ARS', balance: 420000, isActive: true },
    { new: true }
);
const autosportUsd = await Account.findByIdAndUpdate(
    fixtures.accounts[3]._id,
    { name: 'AUTOSPORT SRL USD', type: 'Banco', currency: 'USD', balance: 18500, isActive: true },
    { new: true }
);
const refreshedAccounts = await Account.find({ isActive: true }).lean();
const seededClients = await Client.find().limit(10).lean();
const seededCars = await Car.find().limit(10).lean();

// Seed fictional movements:
// 1. Existing transfer WITH prior motif (auto-matches row 0 of uploaded screenshot batch)
const existingWithMotivo = await Transaction.create({
    module: 'crm_v2',
    source: 'manual',
    type: 'Egreso',
    amount: 145000,
    currency: 'ARS',
    concept: 'Transferencia taller oficial',
    description: 'Transferencia taller oficial',
    bankDescription: 'TRANSF ENVIADA CBU 0170099111 - SERVICE SUR',
    beneficiary: 'SERVICE SUR SRL',
    userDetail: 'Service anual Hilux',
    category: 'Taller',
    paymentMethod: 'transferencia',
    date: new Date('2026-12-03T12:00:00Z'),
    accountId: autosportArs._id,
    status: 'activo',
    createdBy: 'admin'
});

// 2. Additional pending movements (without motif & whitespace-only historical) for daily usage + mobile test
const pendingGomeria = await Transaction.create({
    module: 'crm_v2',
    source: 'manual',
    type: 'Egreso',
    amount: 64000,
    currency: 'ARS',
    concept: 'Transferencia enviada',
    description: 'TRANSF ENVIADA ALIAS GOMERIA.CENTRAL',
    bankDescription: 'TRANSF ENVIADA ALIAS GOMERIA.CENTRAL',
    beneficiary: 'GOMERIA CENTRAL SA',
    userDetail: '',
    category: 'Taller',
    paymentMethod: 'transferencia',
    date: new Date('2026-12-02T12:00:00Z'),
    accountId: autosportArs._id,
    status: 'activo',
    createdBy: 'admin'
});

const pendingHistoricalWhitespace = await Transaction.create({
    module: 'crm_v2',
    source: 'manual',
    type: 'Egreso',
    amount: 48500,
    currency: 'ARS',
    concept: 'Débito gestoría histórico',
    description: 'DEBITO TRANSF ESCRIBANIA PEREZ',
    bankDescription: 'DEBITO TRANSF ESCRIBANIA PEREZ',
    beneficiary: 'ESCRIBANIA PEREZ',
    userDetail: '   ', // Whitespace-only historical record -> MUST appear in "Sin motivo"
    category: 'Gastos Varios',
    paymentMethod: 'transferencia',
    date: new Date('2026-12-01T12:00:00Z'),
    accountId: secondaryBankArs._id,
    status: 'activo',
    createdBy: 'admin'
});

const pendingUsd = await Transaction.create({
    module: 'crm_v2',
    source: 'manual',
    type: 'Ingreso',
    amount: 1800,
    currency: 'USD',
    concept: 'Transferencia recibida USD',
    description: 'ACREDITACION TRANSF USD - MARTINEZ JUAN',
    bankDescription: 'ACREDITACION TRANSF USD - MARTINEZ JUAN',
    beneficiary: 'JUAN MARTINEZ',
    category: 'Seña',
    paymentMethod: 'transferencia',
    date: new Date('2026-12-02T12:00:00Z'),
    accountId: autosportUsd._id,
    receiptImage: {
        url: SAMPLE_PNG_DATA_URL,
        fileName: 'comprobante-sena-usd.png',
        mimeType: 'image/png'
    },
    status: 'activo',
    createdBy: 'admin'
});

// Deterministic fictional screenshot extractor for local preview & browser acceptance test
setBankScreenshotExtractor(async (images) => {
    const fileName = images[0]?.fileName || 'captura-banco.png';
    if (/comprobante/i.test(fileName)) {
        return {
            movements: [
                {
                    sourceFile: fileName,
                    date: '2026-12-03',
                    counterparty: 'LUCÍA FERNÁNDEZ',
                    bankDescription: 'TRANSF RECIBIDA AUTOSPORT SRL - SEÑA RESERVA',
                    amount: 350000,
                    direction: 'ingreso',
                    currency: 'ARS'
                }
            ]
        };
    }
    return {
        movements: [
            {
                sourceFile: fileName,
                date: '2026-12-03',
                counterparty: 'SERVICE SUR SRL',
                bankDescription: 'TRANSF ENVIADA CBU 0170099111 - SERVICE SUR',
                amount: 145000,
                direction: 'egreso',
                currency: 'ARS'
            },
            {
                sourceFile: fileName,
                date: '2026-12-03',
                counterparty: 'TALLER EL RAYO',
                bankDescription: 'TRANSFERENCIA ENVIADA ALIAS CHAPISTA.RAYO',
                amount: 95000,
                direction: 'egreso',
                currency: 'ARS'
            },
            {
                sourceFile: fileName,
                date: '2026-12-03',
                counterparty: 'COMISION INTERNA',
                bankDescription: 'Movimiento duplicado a ignorar',
                amount: 3500,
                direction: 'egreso',
                currency: 'ARS'
            }
        ]
    };
});

process.env.NODE_ENV = 'development';
process.env.NEXT_PUBLIC_API_URL = `http://${host}:${port}`;
delete process.env.TURBOPACK;
delete process.env.IS_TURBOPACK_TEST;

const next = (await import('next')).default;
const nextApp = next({ dev: true, webpack: true, hostname: host, port });
await nextApp.prepare();
const handleNext = nextApp.getRequestHandler();

const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (url.pathname === '/' || url.pathname === '/entrar' || url.pathname === '/entrar-lectura') {
        const isReadOnly = url.pathname === '/entrar-lectura';
        const sessionToken = isReadOnly ? financeReaderSession.token : fixtures.sessions[0].token;
        const userId = isReadOnly ? String(financeReader._id) : String(fixtures.users[0]._id);
        const target = url.searchParams.get('next') || '/admin/finanzas?tab=movimientos';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(`<!doctype html><html><head><meta charset="utf-8"><title>Ingresando...</title></head><body style="background:#0a0a0c;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><p>Ingresando a Finanzas → Movimientos...</p><script>localStorage.setItem('token', ${JSON.stringify(sessionToken)});localStorage.setItem('autosporting_tour_seen_' + ${JSON.stringify(userId)}, 'true');location.replace(${JSON.stringify(target)});</script></body></html>`);
        return;
    }
    if (url.pathname === '/__test-mail.json' || url.pathname === '/__test-fixtures.json') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(url.pathname === '/__test-mail.json' ? env.mailbox : {
            users: [
                ...fixtures.users.map(u => ({ name: u.name, email: u.email, role: u.role, id: String(u._id) })),
                { name: financeReader.name, email: financeReader.email, role: financeReader.role, id: String(financeReader._id) }
            ],
            tokens: {
                admin: fixtures.sessions[0].token,
                sales: fixtures.sessions[1].token,
                financeReadOnly: financeReaderSession.token
            },
            accounts: refreshedAccounts.map(a => ({ id: String(a._id), name: a.name, currency: a.currency, balance: a.balance })),
            clients: seededClients.map(c => ({ id: String(c._id), name: c.fullName || `${c.firstName || ''} ${c.lastName || ''}`.trim() })),
            cars: seededCars.map(c => ({ id: String(c._id), label: `${c.brand || ''} ${c.name || ''}`.trim() })),
            seededTransactions: {
                existingWithMotivo: String(existingWithMotivo._id),
                pendingGomeria: String(pendingGomeria._id),
                pendingHistoricalWhitespace: String(pendingHistoricalWhitespace._id),
                pendingUsd: String(pendingUsd._id)
            }
        }));
        return;
    }

    const nativeNextApi = /^\/api\/admin\/(telefonos|pedidos|infracciones)(\/|$)/.test(url.pathname) || /^\/api-gestoria(\/|$)/.test(url.pathname);
    if (url.pathname.startsWith('/api/') && !nativeNextApi) return env.app(req, res);
    void handleNext(req, res).catch(() => {
        if (!res.headersSent) res.writeHead(500);
        res.end('Error de vista previa local.');
    });
});

let stopping = false;
const stop = async () => {
    if (stopping) return;
    stopping = true;
    setBankScreenshotExtractor(null);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await nextApp.close();
    await env.stop();
    process.exit(0);
};
process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());

await new Promise(resolve => server.listen(port, host, resolve));
console.log(`Vista previa local Movimientos unificados: http://${host}:${port}/admin/finanzas?tab=movimientos`);
console.log(`Cuenta principal: AUTOSPORT SRL (ARS $1.250.000) / AUTOSPORT SRL USD (USD 18.500)`);
console.log(`Login admin: admin@example.test / ${localPassword}`);
console.log(`Login solo lectura finanzas: lectura.finanzas@example.test / ${localPassword}`);
console.log(`Buzón local (códigos 2FA): http://${host}:${port}/__test-mail.json`);
