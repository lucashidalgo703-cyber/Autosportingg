// Real Chromium E2E acceptance test for UNIFIED Finanzas -> Caja y cuentas -> Movimientos
// Covers: AUTOSPORT SRL live caja, Registrar movimiento + captura + OCR + vínculos, Subir capturas inline -> Completar motivos -> Sin motivo (Enter) -> Con motivo (corregir + recargar), Mobile 390x844, Read-only user.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const base = process.env.PREVIEW_BASE || 'http://127.0.0.1:3200';
const outputDir = path.resolve(process.env.SCREENSHOT_DIR || 'artifacts/motivos');
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(outputDir, { recursive: true });

const PNG_BYTES = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const sampleBatchPngPath = path.join(os.tmpdir(), 'extracto-autosport-dic.png');
const sampleReceiptPngPath = path.join(os.tmpdir(), 'comprobante-sena-autosport.png');
fs.writeFileSync(sampleBatchPngPath, PNG_BYTES);
fs.writeFileSync(sampleReceiptPngPath, PNG_BYTES);

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'movimientos-chrome-'));
const debugPort = 9334;

const chrome = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-extensions',
    'about:blank'
], { stdio: 'ignore' });

async function waitForChromeTarget() {
    for (let i = 0; i < 60; i++) {
        try {
            const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
            if (res.ok) {
                const targets = await res.json();
                const pageTarget = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
                if (pageTarget) return pageTarget.webSocketDebuggerUrl;
            }
        } catch { /* retry */ }
        await new Promise(r => setTimeout(r, 250));
    }
    throw new Error('No se pudo conectar a Chrome DevTools Protocol.');
}

class CdpSession {
    constructor(ws) {
        this.ws = ws;
        this.nextId = 1;
        this.pending = new Map();
        ws.addEventListener('message', (event) => {
            const msg = JSON.parse(event.data);
            if (msg.id && this.pending.has(msg.id)) {
                const { resolve, reject } = this.pending.get(msg.id);
                this.pending.delete(msg.id);
                if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
                else resolve(msg.result);
            }
        });
    }

    send(method, params = {}) {
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }

    async eval(expression) {
        const res = await this.send('Runtime.evaluate', {
            expression: `(async () => { ${expression} })()`,
            awaitPromise: true,
            returnByValue: true
        });
        if (res.exceptionDetails) {
            throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'JS eval error');
        }
        return res.result?.value;
    }

    async waitFor(predicateJs, timeoutMs = 45000, label = predicateJs) {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            const ok = await this.eval(`return Boolean(${predicateJs});`).catch(() => false);
            if (ok) return;
            await new Promise(r => setTimeout(r, 200));
        }
        const snapshot = await this.eval('return document.body?.innerText?.slice(0, 1400) || ""').catch(() => '');
        throw new Error(`Timeout esperando: ${label}\nURL: ${await this.eval('return location.href').catch(() => '')}\nBody:\n${snapshot}`);
    }

    async setViewport(width, height, mobile = false) {
        await this.send('Emulation.setDeviceMetricsOverride', {
            width,
            height,
            deviceScaleFactor: mobile ? 2 : 1,
            mobile
        });
    }

    async screenshot(filePath) {
        const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
    }

    async navigate(url) {
        await this.send('Page.navigate', { url });
        await this.waitFor('document.readyState === "complete"', 60000, `load ${url}`);
    }

    async setAuth(token, userId) {
        await this.eval(`
            localStorage.setItem('token', ${JSON.stringify(token)});
            localStorage.setItem('autosporting_tour_seen_' + ${JSON.stringify(userId)}, 'true');
        `);
    }

    async setInputValue(selectorOrJs, value) {
        const found = await this.eval(`
            const el = ${selectorOrJs};
            if (!el) return false;
            el.focus();
            const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
            if (setter) setter.call(el, ${JSON.stringify(value)});
            else el.value = ${JSON.stringify(value)};
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
        `);
        assert.equal(found, true, `Element not found for setInputValue: ${selectorOrJs}`);
    }

    async click(selectorOrJs) {
        const found = await this.eval(`
            const el = ${selectorOrJs};
            if (!el) return false;
            el.scrollIntoView({ block: 'center' });
            el.click();
            return true;
        `);
        assert.equal(found, true, `Element not found for click: ${selectorOrJs}`);
    }

    async pressEnter() {
        await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
        await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    }
}

const apiCall = async (method, route, token, body) => {
    const res = await fetch(`${base}${route}`, {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
};

let cdp;
try {
    const wsUrl = await waitForChromeTarget();
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true });
        ws.addEventListener('error', reject, { once: true });
    });

    cdp = new CdpSession(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('DOM.enable');
    await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'America/Argentina/Buenos_Aires' });

    const fixture = await (await fetch(`${base}/__test-fixtures.json`)).json();
    const adminUser = fixture.users[0];
    const readOnlyUser = fixture.users.find(u => u.email === 'lectura.finanzas@example.test');
    const autosportAcc = fixture.accounts.find(a => a.name === 'AUTOSPORT SRL');
    assert.ok(autosportAcc, 'Seeded AUTOSPORT SRL account missing');

    // --- 1. DESKTOP UNIFIED MOVIMIENTOS FLOW (1440x900) ---
    await cdp.setViewport(1440, 900, false);
    await cdp.navigate(`${base}/login`);
    await cdp.setAuth(fixture.tokens.admin, adminUser.id);
    await cdp.navigate(`${base}/admin/finanzas?tab=movimientos`);
    await cdp.waitFor('document.querySelector(\'[data-account-card="AUTOSPORT SRL"]\')', 60000, 'AUTOSPORT SRL live caja card');

    // Verify no separate Motivos or Conciliación nav buttons exist (unified into Movimientos!)
    const navLabels = await cdp.eval('return Array.from(document.querySelectorAll("section[aria-label=\'Navegación de Finanzas\'] nav button")).map(b => b.innerText.trim());');
    assert.equal(navLabels.some(l => /^Motivos$/i.test(l)), false, 'Motivos must be unified into Movimientos, not a separate tab');
    assert.equal(navLabels.some(l => /^Conciliación$/i.test(l)), false, 'Conciliación must be unified into Movimientos, not a separate tab');

    // Verify initial AUTOSPORT SRL live balance
    const initialBalText = await cdp.eval('return document.querySelector(\'[data-account-balance="AUTOSPORT SRL"]\')?.innerText || "";');
    assert.match(initialBalText, /1\.250\.000/, `Expected initial AUTOSPORT SRL balance 1.250.000, got: ${initialBalText}`);

    // 1A. Manual Registrar movimiento INSIDE Movimientos: attach receipt capture + Leer datos + link client/vehicle -> updates AUTOSPORT SRL live!
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Registrar movimiento"))');
    await cdp.waitFor('document.querySelector("#transaction-account-select")', 15000, 'TransactionModal open');

    // Verify AUTOSPORT SRL is preselected by default
    const preselectedAccId = await cdp.eval('return document.querySelector("#transaction-account-select").value;');
    assert.equal(preselectedAccId, autosportAcc.id, 'AUTOSPORT SRL must be preselected by default in new movement');

    // Attach receipt capture inside modal -> MUST auto-read & prefill immediately without extra click!
    const modalDoc = await cdp.send('DOM.getDocument');
    const receiptInput = await cdp.send('DOM.querySelector', {
        nodeId: modalDoc.root.nodeId,
        selector: 'input[aria-label="Subir captura del comprobante"]'
    });
    assert.ok(receiptInput.nodeId > 0, 'Receipt file input not found inside TransactionModal');
    await cdp.send('DOM.setFileInputFiles', { nodeId: receiptInput.nodeId, files: [sampleReceiptPngPath] });
    await cdp.waitFor('document.body.innerText.includes("Datos leídos de la captura")', 15000, 'Automatic OCR auto-fill feedback');

    // Fill "¿De qué fue?" and link Client + Vehicle
    await cdp.setInputValue('document.querySelector("#transaction-user-detail")', 'Seña reserva Hilux Lucía');
    if (fixture.clients?.[0]?.id) {
        await cdp.setInputValue(
            'Array.from(document.querySelectorAll("label")).find(l => l.textContent.includes("Cliente Asociado")).parentElement.querySelector("select")',
            fixture.clients[0].id
        );
    }
    if (fixture.cars?.[0]?.id) {
        await cdp.setInputValue(
            'Array.from(document.querySelectorAll("label")).find(l => l.textContent.includes("Vehículo Asociado")).parentElement.querySelector("select")',
            fixture.cars[0].id
        );
    }

    await cdp.screenshot(path.join(outputDir, '01-movimientos-modal-captura.png'));

    // Submit manual Ingreso
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Registrar Movimiento")');
    await cdp.waitFor('document.querySelector(\'[data-account-balance="AUTOSPORT SRL"]\')?.innerText.includes("1.600.000")', 20000, 'AUTOSPORT SRL balance updated to 1.600.000');

    // Verify the newly created row has "Ver captura" and linked badges right in Movimientos
    await cdp.waitFor('document.querySelector("table")?.innerText.includes("LUCÍA FERNÁNDEZ")', 15000, 'New Ingreso row visible');
    const rowHasCaptureBtn = await cdp.eval('return Array.from(document.querySelectorAll("table tbody tr")).find(tr => tr.innerText.includes("LUCÍA FERNÁNDEZ"))?.innerText.includes("Ver captura") || false;');
    assert.equal(rowHasCaptureBtn, true, 'Row must show "Ver captura" button');

    // 1B. Subir capturas / extracto INLINE inside Movimientos (no separate tab!)
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Subir capturas / extracto"))');
    await cdp.waitFor('document.querySelector("#reconciliation-account")', 15000, 'Inline Conciliacion panel');
    const reconPreselected = await cdp.eval('return document.querySelector("#reconciliation-account").value;');
    assert.equal(reconPreselected, autosportAcc.id, 'Inline screenshot panel must default to AUTOSPORT SRL');

    const batchDoc = await cdp.send('DOM.getDocument');
    const batchFileInput = await cdp.send('DOM.querySelector', {
        nodeId: batchDoc.root.nodeId,
        selector: 'input[type="file"][accept*="image"][multiple]'
    });
    assert.ok(batchFileInput.nodeId > 0, 'Batch screenshot input not found');
    await cdp.send('DOM.setFileInputFiles', { nodeId: batchFileInput.nodeId, files: [sampleBatchPngPath] });

    await cdp.waitFor('document.querySelector(\'input[aria-label="Fecha fila 1"]\')', 30000, '3 extracted rows');
    assert.equal(await cdp.eval('return document.querySelector(\'input[aria-label="Fecha fila 1"]\').value;'), '2026-12-03');
    assert.equal(await cdp.eval('return document.querySelector(\'select[aria-label="Acción fila 1"]\').value;'), 'match');
    assert.equal(await cdp.eval('return document.querySelector(\'select[aria-label="Acción fila 2"]\').value;'), 'create');
    assert.equal(await cdp.eval('return document.querySelector(\'input[aria-label="¿De qué fue? fila 1"]\').value;'), '');

    // Mark row 3 as Ignore and confirm
    await cdp.setInputValue('document.querySelector(\'select[aria-label="Acción fila 3"]\')', 'ignore');
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim() === "Confirmar carga")');
    await cdp.waitFor('document.querySelector("[role=dialog]")', 15000, 'confirm dialog');
    await cdp.click('Array.from(document.querySelectorAll("[role=dialog] button")).find(b => b.textContent.trim() === "Confirmar carga")');
    await cdp.waitFor('document.body.innerText.includes("Carga bancaria confirmada")', 30000, 'confirmed banner');

    // Verify AUTOSPORT SRL live balance dropped by 95.000 -> 1.505.000
    await cdp.waitFor('document.querySelector(\'[data-account-balance="AUTOSPORT SRL"]\')?.innerText.includes("1.505.000")', 20000, 'AUTOSPORT SRL balance updated to 1.505.000');

    // Snapshot count & balances right after reconciliation
    const txsAfterRecon = (await apiCall('GET', '/api/admin/transactions', fixture.tokens.admin)).data;
    const accsAfterRecon = (await apiCall('GET', '/api/admin/accounts', fixture.tokens.admin)).data;
    const countAfterRecon = txsAfterRecon.length;
    const balancesAfterRecon = Object.fromEntries(accsAfterRecon.map(a => [String(a._id), a.balance]));

    // Click "Completar motivos" -> collapses upload panel & filters Movimientos to the 2 valid batch items on "Sin motivo"
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Completar motivos"))');
    await cdp.waitFor('document.querySelector(\'[data-batch-banner="true"]\')', 15000, 'batch banner inside Movimientos');
    const batchUrl = await cdp.eval('return location.href;');
    assert.match(batchUrl, /tab=movimientos&lote=/);

    const batchSinText = await cdp.eval('return document.querySelector("table")?.innerText || "";');
    assert.match(batchSinText, /03\/12\/2026/);
    assert.match(batchSinText, /AUTOSPORT SRL/);
    assert.match(batchSinText, /TALLER EL RAYO/);
    assert.match(batchSinText, /95\.000/);
    assert.equal(batchSinText.includes('COMISION INTERNA'), false, 'Ignored row must be excluded');

    await cdp.screenshot(path.join(outputDir, '02-movimientos-desktop-lote-sin-motivo.png'));

    // Type "Chapista" inline and press Enter (no modal!)
    await cdp.setInputValue('document.querySelector(\'table input[placeholder="Ej: Chapista"]\')', 'Chapista');
    await cdp.pressEnter();
    await cdp.waitFor('document.body.innerText.includes("No hay movimientos pendientes sin motivo")', 20000, 'row left Sin motivo');

    // Switch to "Con motivo" pill -> verify both "Service anual Hilux" and "Chapista"
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Con motivo"))');
    await cdp.waitFor('document.querySelectorAll("table tbody tr").length === 2', 15000, '2 rows in Con motivo');

    const conMotivoVals = await cdp.eval('return Array.from(document.querySelectorAll(\'table input[placeholder="Ej: Chapista"]\')).map(i => i.value);');
    assert.ok(conMotivoVals.includes('Service anual Hilux'));
    assert.ok(conMotivoVals.includes('Chapista'));

    // Correct "Chapista" -> "Chapista – paragolpes" and click Guardar
    await cdp.setInputValue(
        'Array.from(document.querySelectorAll("table tbody tr")).find(tr => tr.innerText.includes("TALLER EL RAYO")).querySelector(\'input[placeholder="Ej: Chapista"]\')',
        'Chapista – paragolpes'
    );
    await cdp.click(
        'Array.from(document.querySelectorAll("table tbody tr")).find(tr => tr.innerText.includes("TALLER EL RAYO")).querySelector(\'button[data-motivo-save]\')'
    );
    await cdp.waitFor('document.body.innerText.includes("Guardado")', 15000, 'Guardado confirmation');

    // Reload URL and verify persistence + batch restoration
    await cdp.navigate(batchUrl);
    await cdp.waitFor('document.querySelector(\'[data-batch-banner="true"]\')', 45000, 'reload batch view');
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Con motivo"))');
    await cdp.waitFor('document.querySelectorAll("table tbody tr").length === 2', 15000, '2 rows after reload');
    const reloadedVals = await cdp.eval('return Array.from(document.querySelectorAll(\'table input[placeholder="Ej: Chapista"]\')).map(i => i.value);');
    assert.ok(reloadedVals.includes('Chapista – paragolpes'));
    assert.ok(reloadedVals.includes('Service anual Hilux'));

    // Clear batch filter -> switch to Todos -> verify live AUTOSPORT SRL + all movements (including Ver captura & Chapista – paragolpes)
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Quitar filtro del lote"))');
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.trim().startsWith("Todos"))');
    await cdp.waitFor('document.querySelector("table")?.innerText.includes("LUCÍA FERNÁNDEZ")', 15000, 'All movements visible');

    await cdp.screenshot(path.join(outputDir, '03-movimientos-desktop-unificado.png'));

    // Search "paragolpes" -> verify 03/12/2026 + bank description + Chapista – paragolpes
    await cdp.setInputValue('document.querySelector(\'input[placeholder*="¿De qué fue?"]\')', 'paragolpes');
    await cdp.waitFor('document.querySelectorAll("table tbody tr").length === 1', 15000, 'filtered to paragolpes');
    const movRowText = await cdp.eval('return document.querySelector("table tbody tr")?.innerText || "";');
    assert.match(movRowText, /03\/12\/2026/);
    assert.match(movRowText, /TRANSFERENCIA ENVIADA ALIAS CHAPISTA\.RAYO/);

    // Verify movement count & account balances UNCHANGED after annotating/correcting motifs
    const txsFinal = (await apiCall('GET', '/api/admin/transactions', fixture.tokens.admin)).data;
    const accsFinal = (await apiCall('GET', '/api/admin/accounts', fixture.tokens.admin)).data;
    assert.equal(txsFinal.length, countAfterRecon, 'Movement count must stay identical after editing userDetail');
    assert.deepEqual(
        Object.fromEntries(accsFinal.map(a => [String(a._id), a.balance])),
        balancesAfterRecon,
        'Account balances must stay identical after editing userDetail'
    );

    // Also verify Resumen (Caja principal / Dinero disponible) reflects the exact live total (1.505.000 + 420.000 + 1.000.000 = 2.925.000 ARS)
    await cdp.click('Array.from(document.querySelectorAll("section[aria-label=\'Navegación de Finanzas\'] nav button")).find(b => b.textContent.includes("Resumen"))');
    await cdp.waitFor('document.body.innerText.includes("Dinero disponible") && document.body.innerText.includes("2.925.000")', 15000, 'Resumen Caja principal reflects live updated balance');

    console.log('ok desktop - Unificado en Movimientos: AUTOSPORT SRL en vivo ($1.250.000 -> $1.600.000 -> $1.505.000), captura+OCR+vínculos, lote inline -> Completar motivos -> Enter/Guardar + recarga');

    // --- 2. MOBILE FLOW (390x844) ---
    await cdp.setViewport(390, 844, true);
    await cdp.navigate(`${base}/admin/finanzas?tab=movimientos`);
    await cdp.waitFor('document.querySelector(\'[aria-label="Lista de movimientos"] article\')', 45000, 'mobile cards');

    const mobileOverflow = await cdp.eval('return document.documentElement.scrollWidth > window.innerWidth + 2;');
    assert.equal(mobileOverflow, false, 'Mobile unified Movimientos must have zero horizontal overflow');

    // Switch to "Sin motivo" on mobile and save GOMERIA CENTRAL SA using Guardar button
    await cdp.click('Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Sin motivo"))');
    await cdp.waitFor('document.querySelector(\'[aria-label="Lista de movimientos"]\')?.innerText.includes("GOMERIA CENTRAL SA")', 15000, 'mobile Sin motivo');

    await cdp.eval('document.querySelector(\'[aria-label="Lista de movimientos"]\')?.scrollIntoView({ block: "start" });');
    await new Promise(r => setTimeout(r, 250));
    await cdp.screenshot(path.join(outputDir, '04-movimientos-celular.png'));

    await cdp.setInputValue(
        'Array.from(document.querySelectorAll(\'[aria-label="Lista de movimientos"] article\')).find(a => a.innerText.includes("GOMERIA CENTRAL SA")).querySelector(\'input[placeholder="Ej: Chapista"]\')',
        'Gomería – alineación y balanceo'
    );
    await cdp.click(
        'Array.from(document.querySelectorAll(\'[aria-label="Lista de movimientos"] article\')).find(a => a.innerText.includes("GOMERIA CENTRAL SA")).querySelector(\'button[data-motivo-save]\')'
    );
    await cdp.waitFor('!document.querySelector(\'[aria-label="Lista de movimientos"]\')?.innerText.includes("GOMERIA CENTRAL SA")', 20000, 'GOMERIA left Sin motivo on mobile');

    console.log('ok mobile (390x844) - Tarjetas sin desborde horizontal, AUTOSPORT SRL visible y guardado con botón Guardar');

    // --- 3. READ-ONLY FINANCE USER ---
    await cdp.setViewport(1440, 900, false);
    await cdp.navigate(`${base}/login`);
    await cdp.setAuth(fixture.tokens.financeReadOnly, readOnlyUser.id);
    await cdp.navigate(`${base}/admin/finanzas?tab=movimientos`);
    await cdp.waitFor('document.body.innerText.includes("Solo lectura")', 45000, 'read-only badge');
    await cdp.waitFor('document.body.innerText.includes("Chapista – paragolpes")', 15000, 'read-only sees saved motif');

    const roInputs = await cdp.eval('return document.querySelectorAll(\'input[placeholder="Ej: Chapista"]\').length;');
    const roWriteBtns = await cdp.eval('return Array.from(document.querySelectorAll("button")).filter(b => /Registrar movimiento|Subir capturas/.test(b.textContent)).length;');
    assert.equal(roInputs, 0, 'Read-only user must not have inline motivo inputs');
    assert.equal(roWriteBtns, 0, 'Read-only user must not have write action buttons');

    console.log('ok read-only - Usuario solo lectura ve AUTOSPORT SRL y motivos pero sin controles de escritura');
    console.log('PASS: Unified Movimientos real Chromium acceptance suite (Desktop + Mobile + Read-Only).');
} finally {
    try { cdp?.ws?.close(); } catch { /* ignore */ }
    try { chrome.kill(); } catch { /* ignore */ }
    await new Promise(r => setTimeout(r, 400));
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.unlinkSync(sampleBatchPngPath); } catch { /* ignore */ }
    try { fs.unlinkSync(sampleReceiptPngPath); } catch { /* ignore */ }
}
