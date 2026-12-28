// Start the web app first. TOUR_URL may also point at an isolated Hero fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const playwright = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = new URL(process.env.TOUR_URL || 'http://127.0.0.1:3218/');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Use a local tour preview');
const engines = (process.env.TOUR_BROWSER || 'chromium').replace(/^all$/, 'chromium,webkit').split(',');
const chrome = process.env.CHROME_PATH || (process.platform === 'win32' && fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
const results = [];
const viewports = [{ width: 360, height: 780 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1440, height: 900 }];
const fractions = [.15, .26, .32, .36, .4, .46, .65, .95];

async function settled(page) {
  const key = Math.random();
  await page.waitForFunction(key => {
    const nodes = ['piso', 'fila-izq', 'fila-der', 'detalle', 'local', 'exterior', 'primer-plano', 'patio'];
    const signature = nodes.map(id => document.getElementById(id)?.getAttribute('style')).join('|');
    const previous = window.__tourTestSettle;
    const state = previous?.key === key ? previous : { key, started: performance.now(), count: 0 };
    state.count = state.signature === signature ? state.count + 1 : 0;
    state.signature = signature;
    window.__tourTestSettle = state;
    return performance.now() - state.started > 160 && state.count >= 4;
  }, key, { polling: 'raf', timeout: 10000 });
}

async function move(page, fraction) {
  await page.evaluate(fraction => {
    const stage = document.querySelector('.as-tour #recorrido');
    const hero = document.querySelector('.as-tour .hero');
    const origin = stage.getBoundingClientRect().top + scrollY;
    scrollTo({ top: origin + fraction * (stage.offsetHeight - hero.offsetHeight), behavior: 'instant' });
    dispatchEvent(new Event('scroll'));
  }, fraction);
  await settled(page);
}

async function geometry(page) {
  return page.evaluate(() => {
    const floor = document.querySelector('.as-tour #piso');
    const patio = document.querySelector('.as-tour #patio');
    const style = getComputedStyle(floor);
    const matrix = new DOMMatrix(style.transform);
    const match = style.clipPath.match(/^polygon\((.*)\)$/);
    if (!match) throw new Error('The pavement needs an explicit visible polygon');
    const coordinate = (token, size) => parseFloat(token) * (token.endsWith('%') ? size / 100 : 1);
    const vertices = match[1].split(',').map(pair => {
      const [x, y] = pair.trim().split(/\s+/);
      const source = { x: coordinate(x, floor.offsetWidth), y: coordinate(y, floor.offsetHeight) };
      const projected = matrix.transformPoint(new DOMPoint(source.x, source.y, 0, 1));
      return { ...source, W: projected.w, X: projected.x / projected.w, Y: projected.y / projected.w };
    });
    const patioStyle = getComputedStyle(patio);
    return {
      visible: patioStyle.visibility === 'visible' && Number(patioStyle.opacity) > .001,
      vertices,
      finiteLayers: ['piso', 'fila-izq', 'fila-der', 'detalle', 'local', 'exterior'].every(id => {
        const transform = getComputedStyle(document.getElementById(id)).transform;
        return Array.from(new DOMMatrix(transform).toFloat64Array()).every(Number.isFinite);
      }),
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
    };
  });
}

for (const engine of engines) {
  assert.ok(['chromium', 'webkit'].includes(engine), 'TOUR_BROWSER must be chromium, webkit, or all');
  const browser = await playwright[engine].launch({ headless: true, ...(engine === 'chromium' && chrome ? { executablePath: chrome } : {}) });
  async function check(name, viewport, body, options = {}) {
    if (process.env.TOUR_CASE && !name.includes(process.env.TOUR_CASE)) return;
    const context = await browser.newContext({ viewport, isMobile: viewport.width < 1000, hasTouch: viewport.width < 1000, ...options });
    const errors = [];
    let page;
    try {
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
        return route.continue();
      });
      page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(15000);
      await body(page);
      assert.deepEqual(errors, [], 'The tour must not throw browser errors');
      results.push({ engine, name, passed: true });
      console.log(`PASS ${engine}: ${name}`);
    } catch (error) {
      const state = await page?.evaluate(() => ({
        hero: document.querySelector('.as-tour .hero')?.className,
        images: [...document.querySelectorAll('.as-tour #cine img')].map(image => ({ src: image.currentSrc || image.src, complete: image.complete, width: image.naturalWidth })),
      })).catch(() => null);
      results.push({ engine, name, passed: false, error: error.message, browserErrors: errors, state });
      console.error(`FAIL ${engine}: ${name}: ${error.message}`);
      if (errors.length) console.error(JSON.stringify({ browserErrors: errors }));
      if (state) console.error(JSON.stringify(state));
    } finally {
      await context.close();
    }
  }
  async function load(page) {
    await page.goto(base.href, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.locator('.as-tour .hero.ready').waitFor({ state: 'attached', timeout: 60000 });
    await settled(page);
  }
  try {
    for (const viewport of viewports) {
      await check(`pavement advances and reverses at ${viewport.width}x${viewport.height}`, viewport, async page => {
        await load(page);
        let visibleSamples = 0;
        for (const fraction of [...fractions, ...fractions.slice().reverse(), 0]) {
          await move(page, fraction);
          const sample = await geometry(page);
          assert.ok(sample.finiteLayers, `Non-finite layer transform at ${fraction}`);
          assert.equal(sample.overflow, false, `Horizontal overflow at ${fraction}`);
          if (!sample.visible) continue;
          visibleSamples++;
          for (const vertex of sample.vertices) {
            assert.ok(vertex.W > 0, `Pavement vertex behind camera at scroll ${fraction}: ${JSON.stringify(vertex)}`);
            assert.ok(Number.isFinite(vertex.X) && Number.isFinite(vertex.Y), `Unbounded projection at ${fraction}`);
          }
        }
        assert.ok(visibleSamples >= 8, 'Exercise the pavement in both directions while it is visible');
      });
    }

    await check('resize without geometry changes preserves an in-flight camera', viewports[1], async page => {
      await load(page);
      await move(page, 0);
      const result = await page.evaluate(() => {
        const ids = ['piso', 'detalle', 'local', 'exterior'];
        const transforms = () => ids.map(id => document.getElementById(id).style.transform);
        const nativeRequest = window.requestAnimationFrame;
        const pending = [];
        window.requestAnimationFrame = callback => { pending.push(callback); return 100000 + pending.length; };
        let before, after;
        try {
          const stage = document.querySelector('.as-tour #recorrido'), hero = document.querySelector('.as-tour .hero');
          const origin = stage.getBoundingClientRect().top + scrollY;
          scrollTo({ top: origin + .36 * (stage.offsetHeight - hero.offsetHeight), behavior: 'instant' });
          dispatchEvent(new Event('scroll'));
          before = transforms();
          dispatchEvent(new Event('resize'));
          after = transforms();
        } finally {
          window.requestAnimationFrame = nativeRequest;
          pending.forEach(callback => nativeRequest.call(window, callback));
        }
        return { before, after, queued: pending.length };
      });
      assert.ok(result.queued > 0, 'The scroll must have queued a camera frame');
      assert.deepEqual(result.after, result.before, 'A browser-chrome resize must not snap to the scroll target before the first animation frame');
      await settled(page);
    });

    await check('fixed hero keeps the same photo when viewport aspect changes', { width: 844, height: 1200 }, async page => {
      await load(page);
      await page.evaluate(() => {
        document.querySelector('.as-tour .hero').style.height = '1000px';
        document.querySelector('.as-tour #recorrido').style.height = '4000px';
        dispatchEvent(new Event('resize'));
      });
      await move(page, .95);
      const framing = () => page.evaluate(() => {
        const hero = document.querySelector('.as-tour .hero');
        return {
          width: hero.offsetWidth, height: hero.offsetHeight,
          portraitViewport: matchMedia('(max-aspect-ratio:93/100)').matches,
          tallOpacity: Number(getComputedStyle(document.getElementById('exterior')).opacity),
          wideOpacity: Number(getComputedStyle(document.getElementById('local')).opacity),
        };
      });
      const before = await framing();
      assert.ok(before.width / before.height < .93 && before.portraitViewport);
      assert.ok(before.tallOpacity > .99 && before.wideOpacity < .01, 'The portrait hero should use its tall photo');
      await page.setViewportSize({ width: 844, height: 390 });
      await page.evaluate(() => dispatchEvent(new Event('resize')));
      await settled(page);
      const after = await framing();
      assert.equal(after.portraitViewport, false, 'Change the viewport aspect independently from the fixed hero');
      assert.equal(after.width, before.width);
      assert.equal(after.height, before.height);
      assert.equal(after.tallOpacity, before.tallOpacity, 'The same hero geometry must keep its photo');
      assert.equal(after.wideOpacity, before.wideOpacity, 'Browser chrome must not switch the scene source');
    });

    await check('scene controls remain reversible after phone rotation', viewports[1], async page => {
      await load(page);
      for (const index of [3, 0, 1]) {
        await page.locator('.as-tour .planos button').nth(index).click();
        await page.waitForFunction(index => {
          const stage = document.querySelector('.as-tour #recorrido'), hero = document.querySelector('.as-tour .hero');
          const origin = stage.getBoundingClientRect().top + scrollY;
          const target = origin + [0, .26, .46, .95][index] * (stage.offsetHeight - hero.offsetHeight);
          return Math.abs(scrollY - target) < 2;
        }, index);
        await settled(page);
        assert.equal(await page.locator('.as-tour .planos button').nth(index).getAttribute('aria-current'), 'step');
      }
      await page.setViewportSize(viewports[2]);
      await move(page, .36);
      const sample = await geometry(page);
      assert.ok(sample.visible);
      assert.ok(sample.vertices.every(vertex => vertex.W > 0), 'Rotated pavement stays in front of the camera');
      assert.equal(sample.overflow, false);
    });

    if (engine === 'chromium') await check('a vertical touch gesture scrolls the phone tour', viewports[1], async page => {
      await load(page);
      await move(page, 0);
      const start = await page.evaluate(() => scrollY);
      const session = await page.context().newCDPSession(page);
      try {
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 640 }], gestureSourceType: 'touch' });
        for (let step = 1; step <= 8; step++) {
          await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 640 - step * 55 }], gestureSourceType: 'touch' });
          await page.waitForTimeout(18);
        }
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], gestureSourceType: 'touch' });
        await page.waitForFunction(start => scrollY > start + 20, start);
        await settled(page);
        const sample = await geometry(page);
        assert.equal(sample.overflow, false);
        assert.ok(sample.finiteLayers);
        if (sample.visible) assert.ok(sample.vertices.every(vertex => vertex.W > 0));
      } finally {
        await session.detach();
      }
    });

    await check('reduced motion keeps scene controls usable', viewports[1], async page => {
      await load(page);
      const start = await page.evaluate(() => scrollY);
      assert.ok(await page.evaluate(() => document.querySelector('.as-tour #recorrido').offsetHeight - document.querySelector('.as-tour .hero').offsetHeight <= 1));
      for (const index of [3, 2, 0]) {
        await page.locator('.as-tour .planos button').nth(index).click();
        assert.equal(await page.locator('.as-tour .planos button').nth(index).getAttribute('aria-current'), 'step');
      }
      assert.equal(await page.evaluate(() => scrollY), start, 'Reduced motion does not run a long scrolling tour');
    }, { reducedMotion: 'reduce' });

    await check('an unavailable layer leaves a usable poster fallback', viewports[1], async page => {
      await page.route('**/portada/imagenes/frente.webp', route => route.abort());
      await page.goto(base.href, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.locator('.as-tour .hero.poster-only').waitFor({ state: 'attached' });
      await page.waitForFunction(() => document.querySelector('.as-tour #poster').naturalWidth > 0);
      const fallback = await page.evaluate(() => {
        const hero = document.querySelector('.as-tour .hero'), poster = document.querySelector('.as-tour #poster');
        return { hidden: poster.hidden, opacity: Number(getComputedStyle(poster).opacity), range: document.querySelector('.as-tour #recorrido').offsetHeight - hero.offsetHeight };
      });
      assert.equal(fallback.hidden, false);
      assert.equal(fallback.opacity, 1);
      assert.ok(fallback.range <= 1, 'A failed layer must not leave a long blank scroll region');
      assert.ok(await page.locator('.as-tour .quick a').first().isVisible());
    });
  } finally {
    await browser.close();
  }
}

console.log(JSON.stringify({ url: base.href, results }, null, 2));
process.exitCode = results.some(result => !result.passed) ? 1 : 0;
