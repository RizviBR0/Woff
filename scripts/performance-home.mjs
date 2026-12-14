// Read-only lab check against a local production build. No application secrets required.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = new URL(process.env.PERFORMANCE_URL || 'http://127.0.0.1:3000');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
const runs = Number(process.env.PERFORMANCE_RUNS || 1);
assert.ok(Number.isSafeInteger(runs) && runs > 0);
const browser = await chromium.launch({ channel: process.env.PERFORMANCE_BROWSER || 'msedge' });
try {
  for (let run = 1; run <= runs; run++) {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 },
        isMobile: mobile, hasTouch: mobile, reducedMotion: 'no-preference', serviceWorkers: 'block',
      });
      try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.name));
        const cdp = await context.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
        if (mobile) {
          await cdp.send('Network.emulateNetworkConditions', {
            offline: false, latency: 150, downloadThroughput: 131072, uploadThroughput: 131072,
          });
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        }
        await page.addInitScript(() => {
          const stats = window.homeStats = { lcp: 0, cls: 0, longTasks: 0 };
          const observe = (type, callback) =>
            new PerformanceObserver(list => list.getEntries().forEach(callback)).observe({ type, buffered: true });
          observe('largest-contentful-paint', entry => { stats.lcp = Math.round(entry.startTime); });
          observe('layout-shift', entry => { if (!entry.hadRecentInput) stats.cls += entry.value; });
          observe('longtask', () => stats.longTasks++);
        });
        const response = await page.goto(base.origin, { waitUntil: 'load', timeout: 60000 });
        assert.equal(response.status(), 200);
        await page.getByRole('button', { name: 'Start sharing', exact: true }).filter({ visible: true }).first().waitFor();
        await page.waitForTimeout(mobile ? 4000 : 2250);
        const metrics = await page.evaluate(() => {
          const resources = performance.getEntriesByType('resource');
          const bytes = pattern => resources.filter(r => pattern.test(r.name)).reduce((sum, r) => sum + r.transferSize, 0);
          return { ...window.homeStats, jsBytes: bytes(/\.js($|\?)/), fontBytes: bytes(/\.woff2/),
            sessionChecks: resources.filter(r => r.name.includes('/api/auth/get-session')).length };
        });
        const preview = page.locator('#sample-preview');
        const trail = page.locator('section[aria-labelledby="share-title"] canvas');
        await page.waitForFunction(() => !!document.getElementById('sample-preview')?.style.transform);
        await trail.waitFor({ state: 'visible' });
        const origin = await trail.evaluate(el => el.style.transform);
        assert.ok(origin);
        const start = await preview.evaluate(el => el.style.transform);
        await preview.scrollIntoViewIfNeeded();
        await page.waitForFunction(value => document.getElementById('sample-preview').style.transform !== value, start);
        await preview.locator('img').first().evaluate(img => img.decode());
        const sample = await preview.locator('img').first().evaluate(img => ({
          optimized: new URL(img.currentSrc).pathname === '/_next/image',
          sampleBytes: performance.getEntriesByName(img.currentSrc).at(-1)?.encodedBodySize,
        }));
        assert.ok(sample.optimized && sample.sampleBytes > 0);
        // The trail should stop after landing and resume on a reverse scroll,
        // including when the frame loop has gone idle below the walkthrough.
        await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
        await trail.waitFor({ state: 'hidden' });
        await page.waitForSelector('[data-offscreen] [data-airframe]', { state: 'attached' });
        await page.mouse.wheel(0, -100);
        await page.waitForFunction(() => scrollY + innerHeight < document.documentElement.scrollHeight - 20);
        await page.waitForFunction(() => !document.documentElement.classList.contains('lenis-smooth'));
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await trail.waitFor({ state: 'visible' });
        assert.equal(await trail.evaluate(el => el.style.transform), origin);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForFunction(() => document.getElementById('sample-preview').style.transform === '');
        assert.ok(await trail.isHidden());
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ run, mobile, ...metrics, ...sample }));
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
