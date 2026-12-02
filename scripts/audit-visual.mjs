/**
 * Headless Playwright audit of the campus viewer.
 *   node scripts/audit-visual.mjs [baseUrl] [outDir]
 *
 * Uses Chromium + ANGLE/SwiftShader. Screenshots go through CDP
 * Page.captureScreenshot (canvas-friendly). Records console errors, load
 * timing, transfer size, and an rAF FPS proxy at 1280×800 and 390×844.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.argv[2] || 'https://aditano.github.io/Villanova-3D-Recreation/';
const OUT = process.argv[3] || 'docs/screenshots/before';
const VIEWS = ['aerial', 'quad', 'church', 'stadium', 'library', 'pavilion', 'station', 'lancaster', 'walk'];

mkdirSync(OUT, { recursive: true });

const findings = {
  baseUrl: BASE,
  auditedAt: new Date().toISOString(),
  desktop: null,
  mobile: null,
  bundle: null,
  readme: null,
};

function chromeArgs() {
  return [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
  ];
}

async function waitReady(page, timeoutMs = 120000) {
  const started = Date.now();
  await page.waitForFunction(
    () => document.body?.dataset?.ready === '1' || !!window.__campusError,
    null,
    { timeout: timeoutMs },
  );
  const err = await page.evaluate(() => window.__campusError || '');
  if (err) throw new Error(`campus boot failed: ${err}`);
  return Date.now() - started;
}

async function hideHud(page) {
  await page.evaluate(() => {
    document
      .querySelectorAll('.hud-tl,.hud-tr,.hud-nav,.tools,.walk-help,.walk-pad,.loader,.label-layer')
      .forEach((el) => {
        el.style.visibility = 'hidden';
      });
  });
}

async function cdpScreenshot(page, path) {
  const client = await page.context().newCDPSession(page);
  const shot = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(path, Buffer.from(shot.data, 'base64'));
  await client.detach().catch(() => {});
}

async function measureFps(page, seconds = 2.5) {
  return page.evaluate(async (secs) => {
    const samples = [];
    let last = performance.now();
    let frames = 0;
    const end = last + secs * 1000;
    await new Promise((resolve) => {
      const tick = (now) => {
        frames += 1;
        const dt = now - last;
        if (dt >= 200) {
          samples.push((frames * 1000) / dt);
          frames = 0;
          last = now;
        }
        if (now < end) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    if (!samples.length) return { avg: 0, min: 0, max: 0, samples: 0 };
    const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
    return {
      avg: Math.round(avg * 10) / 10,
      min: Math.round(Math.min(...samples) * 10) / 10,
      max: Math.round(Math.max(...samples) * 10) / 10,
      samples: samples.length,
    };
  }, seconds);
}

async function canvasProbe(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('c');
    const gl =
      canvas?.getContext?.('webgl2') ||
      canvas?.getContext?.('webgl') ||
      canvas?.getContext?.('experimental-webgl');
    let glInfo = null;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      glInfo = {
        vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        version: gl.getParameter(gl.VERSION),
      };
    }
    return {
      canvasWidth: canvas?.width || 0,
      canvasHeight: canvas?.height || 0,
      layers: document.getElementById('layers')?.textContent || '',
      ready: document.body?.dataset?.ready === '1',
      hasCampusApi: !!window.__campus?.setView,
      gl: glInfo,
      pixelRatio: window.devicePixelRatio,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
    };
  });
}

async function auditViewport(label, viewport) {
  const browser = await chromium.launch({
    headless: true,
    args: chromeArgs(),
  });
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const consoleMessages = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    consoleMessages.push({ type: msg.type(), text: msg.text() });
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err?.stack || err));
  });

  const transfer = { bytes: 0, requests: 0, byType: {} };
  page.on('response', async (res) => {
    try {
      const headers = res.headers();
      const len = Number(headers['content-length'] || 0);
      let size = len;
      if (!size) {
        try {
          const buf = await res.body();
          size = buf?.byteLength || 0;
        } catch {
          size = 0;
        }
      }
      transfer.bytes += size;
      transfer.requests += 1;
      const ct = (headers['content-type'] || 'unknown').split(';')[0].trim();
      transfer.byType[ct] = (transfer.byType[ct] || 0) + size;
    } catch {
      /* ignore */
    }
  });

  const navStart = Date.now();
  const url = new URL(BASE);
  url.searchParams.set('view', 'aerial');
  url.searchParams.set('clean', '1');
  url.searchParams.set('hour', '15.15');
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded', timeout: 120000 });
  const readyMs = await waitReady(page);
  const loadMs = Date.now() - navStart;

  await hideHud(page);
  await page.waitForTimeout(800);

  const shots = {};
  for (const view of VIEWS) {
    const ok = await page.evaluate(async (name) => {
      if (!window.__campus?.setView) return false;
      await window.__campus.setView(name);
      return true;
    }, view);
    if (!ok) {
      shots[view] = { error: 'setView unavailable' };
      continue;
    }
    await page.waitForTimeout(view === 'walk' ? 1000 : 700);
    await hideHud(page);
    const file = `${label}-${view}.png`;
    const path = join(OUT, file);
    await cdpScreenshot(page, path);
    shots[view] = { file, bytes: statSync(path).size };
    console.log(`wrote ${path}`);
  }

  const fps = await measureFps(page, 2.8);
  const probe = await canvasProbe(page);

  const seriousConsole = consoleMessages
    .filter((m) => m.type === 'error')
    .map((m) => m.text)
    .filter((t) => !/favicon|GL_CLOSE_PATH_NV|THREE\.WebGLShadowMap|Download the React DevTools/i.test(t));

  const result = {
    viewport,
    loadMs,
    readyMs,
    transferBytes: transfer.bytes,
    transferRequests: transfer.requests,
    transferByType: transfer.byType,
    fps,
    probe,
    consoleErrors: seriousConsole,
    pageErrors,
    screenshots: shots,
  };

  await browser.close();
  return result;
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}

async function probeBundle(base) {
  const browser = await chromium.launch({ headless: true, args: chromeArgs() });
  const page = await browser.newPage();
  const assets = [];
  page.on('response', async (res) => {
    const url = res.url();
    if (!/\.(js|css|json|wasm)(\?|$)/i.test(url) && !url.includes('/assets/')) return;
    try {
      const buf = await res.body();
      assets.push({
        url: url.replace(base.replace(/\/$/, ''), '').replace(base, ''),
        fullUrl: url,
        bytes: buf.byteLength,
        status: res.status(),
        type: (res.headers()['content-type'] || '').split(';')[0],
      });
    } catch {
      /* ignore */
    }
  });
  const url = new URL(base);
  url.searchParams.set('view', 'aerial');
  url.searchParams.set('clean', '1');
  await page.goto(url.toString(), { waitUntil: 'networkidle', timeout: 120000 });
  try {
    await waitReady(page, 90000);
  } catch (err) {
    console.warn('bundle probe ready wait:', err.message);
  }
  await browser.close();
  const js = assets.filter((a) => /javascript|\.js$/i.test(a.type + a.fullUrl));
  const css = assets.filter((a) => /css/i.test(a.type + a.fullUrl));
  const json = assets.filter((a) => /json/i.test(a.type + a.fullUrl));
  const sum = (list) => list.reduce((a, b) => a + b.bytes, 0);
  return {
    assets: assets
      .map(({ fullUrl, ...rest }) => rest)
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 20),
    jsBytes: sum(js),
    cssBytes: sum(css),
    jsonBytes: sum(json),
    totalListed: sum(assets),
    format: {
      js: formatBytes(sum(js)),
      css: formatBytes(sum(css)),
      json: formatBytes(sum(json)),
      total: formatBytes(sum(assets)),
    },
  };
}

async function main() {
  const readme = readFileSync('README.md', 'utf8');
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const mainSrc = readFileSync('src/main.js', 'utf8');
  const checks = [];
  const push = (id, ok, detail) => checks.push({ id, ok, detail });
  push('license-gpl', pkg.license === 'GPL-3.0-or-later' && /GPL-3\.0/i.test(readme), `package license=${pkg.license}`);
  push('run-scripts', /npm run dev/.test(readme) && /npm run build/.test(readme), 'README documents npm run dev/build');
  push('pages-url', readme.includes('aditano.github.io/Villanova-3D-Recreation'), 'GitHub Pages URL present');
  push('data-path', readme.includes('public/data/villanova.json') && existsSync('public/data/villanova.json'), 'Campus JSON path matches repo');
  push('odbl', /ODbL/i.test(readme), 'OSM ODbL attribution present');
  push('no-ssao-claim', /no screen-space ambient occlusion/i.test(readme), 'README admits no SSAO');
  push('camera-presets', /Aerial · Quad · Church · Stadium · Library · Pavilion · Station · Lancaster · Rotate/.test(readme), 'Camera presets listed');
  push('tone-mapping', /ACESFilmicToneMapping/.test(mainSrc) && /SRGBColorSpace/.test(mainSrc), 'ACES + sRGB present in main.js');
  push('hemi-light', /HemisphereLight/.test(mainSrc), 'Hemisphere light present');
  push(
    'soft-shadows',
    /PCFSoftShadowMap|shadow\.radius/.test(mainSrc),
    /PCFSoftShadowMap/.test(mainSrc) ? 'PCFSoftShadowMap enabled' : 'PCFShadowMap with radius (softness partial)',
  );
  push('antialias', /antialias:\s*true/.test(mainSrc), 'WebGL antialias requested');
  push('mobile-pixel-ratio', /innerWidth\s*<\s*800/.test(mainSrc), 'Lower pixel ratio / shadows on small screens');

  findings.readme = {
    checks,
    notes: checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'} ${c.id}: ${c.detail}`),
  };

  console.log('Probing bundle…');
  findings.bundle = await probeBundle(BASE);
  console.log('Auditing desktop 1280×800…');
  findings.desktop = await auditViewport('desktop', { width: 1280, height: 800 });
  console.log('Auditing mobile 390×844…');
  findings.mobile = await auditViewport('mobile', { width: 390, height: 844 });

  writeFileSync(join(OUT, 'audit-raw.json'), JSON.stringify(findings, null, 2));
  console.log(`wrote ${join(OUT, 'audit-raw.json')}`);
  console.log(
    JSON.stringify(
      {
        desktopReadyMs: findings.desktop.readyMs,
        mobileReadyMs: findings.mobile.readyMs,
        desktopFps: findings.desktop.fps,
        mobileFps: findings.mobile.fps,
        bundle: findings.bundle.format,
        desktopConsole: findings.desktop.consoleErrors,
        mobileConsole: findings.mobile.consoleErrors,
        desktopPageErrors: findings.desktop.pageErrors,
        mobilePageErrors: findings.mobile.pageErrors,
        readmeFails: findings.readme.checks.filter((c) => !c.ok).map((c) => c.id),
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
