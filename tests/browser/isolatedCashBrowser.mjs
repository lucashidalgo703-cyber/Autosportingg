import http from 'node:http';
import { createRequire } from 'node:module';
import { bootIsolatedReplica } from '../integration/isolatedReplicaHarness.js';
import { seedMobileCrm } from '../fixtures/mobileCrmFixtures.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
export async function withCashBrowser(run) {

    const env = await bootIsolatedReplica({ listen: false });
    let next, browser, handlePage;
    const server = http.createServer((req, res) => {
        if (req.url.startsWith('/api/')) return env.app(req, res);
        return handlePage(req, res);
    });

    try {
        const fixture = await seedMobileCrm(env.models);
        const { users, sessions } = fixture;
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();
        const origin = `http://cuotas.test:${port}`;
        next = (await import('next')).default({ dev: false, hostname: '127.0.0.1', port });
        await next.prepare();
        handlePage = next.getRequestHandler();
        browser = await chromium.launch({
            executablePath: process.env.CHROME_PATH || undefined,
            args: ['--no-proxy-server', '--disable-background-networking',
                '--host-resolver-rules=MAP cuotas.test 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']
        });
        const context = await browser.newContext({ serviceWorkers: 'block' });
        await context.route('**/*', route =>
            new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await context.addInitScript(({ id, token }) => {
            localStorage.setItem('token', token);
            localStorage.setItem('autosporting_tour_seen_' + id, 'true');
        }, { id: users[0].id, token: sessions[0].token });

        await run({ env, fixture, context, origin, port });
    } catch (error) {
        process.exitCode = 1;
        throw error;
    } finally {
        if (browser) await browser.close();
        if (server.listening) {
            server.closeAllConnections();
            await new Promise(resolve => server.close(resolve));
        }
        if (next) await next.close();
        await env.stop();
    }
}
