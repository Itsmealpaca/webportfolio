import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const manifestPath = path.join(root, 'src', 'slides-manifest.json');
const port = Number(process.env.PORT || 4174);
const baseUrl = `http://127.0.0.1:${port}`;
const slideQuery = process.argv.slice(2).join(' ').trim();

if (!slideQuery) {
  console.error('Usage: npm run check:slide -- <slide id | label | index>');
  console.error('Example: npm run check:slide -- 2-5');
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const bundledPath = '/Users/macbookair/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright';
    return require(bundledPath);
  }
}

async function fetchOk(url) {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForServer(url, timeoutMs = 10_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await fetchOk(url)) return true;
    await sleep(200);
  }
  return false;
}

async function ensureServer() {
  if (await fetchOk(baseUrl)) return null;

  const child = spawn(process.execPath, ['scripts/dev-server.mjs'], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let log = '';
  child.stdout.on('data', (chunk) => {
    log += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    log += chunk.toString();
  });

  const ready = await waitForServer(baseUrl);
  if (!ready) {
    child.kill('SIGTERM');
    throw new Error(`Dev server did not start on ${baseUrl}\n${log}`);
  }
  return child;
}

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[·._-]/g, '');
}

async function resolveSlide(query) {
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  const normalizedQuery = normalize(query);
  const numericIndex = Number(query);
  const hasSectionSeparator = /[-·._]/.test(query);

  const exactLabelOrFile = manifest.find((slide) => (
    normalize(slide.label) === normalizedQuery ||
    normalize(slide.file).includes(normalizedQuery)
  ));
  if (exactLabelOrFile) return { slide: exactLabelOrFile, index: manifest.indexOf(exactLabelOrFile) };

  const exact = manifest.find((slide, index) => {
    const oneBased = String(index + 1);
    return (
      (!hasSectionSeparator && normalize(slide.id) === normalizedQuery) ||
      oneBased === query
    );
  });
  if (exact) return { slide: exact, index: manifest.indexOf(exact) };

  if (Number.isInteger(numericIndex) && numericIndex >= 1 && numericIndex <= manifest.length) {
    return { slide: manifest[numericIndex - 1], index: numericIndex - 1 };
  }

  const partial = manifest.find((slide) => {
    const haystack = normalize(`${slide.id} ${slide.label} ${slide.file}`);
    return haystack.includes(normalizedQuery);
  });
  if (partial) return { slide: partial, index: manifest.indexOf(partial) };

  const choices = manifest.map((slide, index) => `${index + 1}. ${slide.id} ${slide.label}`).join('\n');
  throw new Error(`Slide not found: ${query}\n\nAvailable slides:\n${choices}`);
}

function safeFileToken(value) {
  return String(value)
    .trim()
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

async function main() {
  const { chromium } = await loadPlaywright();
  const { slide, index } = await resolveSlide(slideQuery);
  const server = await ensureServer();
  let browser;

  try {
    browser = await chromium.launch();
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });

    await page.goto(`${baseUrl}/?print=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__deckPrintReady === true, null, { timeout: 15_000 }).catch(() => {});

    const metrics = await page.evaluate((targetIndex) => {
      const frame = [...document.querySelectorAll('.slide-frame')].find((element) => element.dataset.index === String(targetIndex));
      if (!frame) throw new Error(`slide-frame[data-index="${targetIndex}"] not found`);
      const section = frame.querySelector('.s');
      if (!section) throw new Error('slide section not found');

      const box = (element) => {
        const rect = element.getBoundingClientRect();
        return {
          top: Math.round(rect.top * 10) / 10,
          right: Math.round(rect.right * 10) / 10,
          bottom: Math.round(rect.bottom * 10) / 10,
          left: Math.round(rect.left * 10) / 10,
          width: Math.round(rect.width * 10) / 10,
          height: Math.round(rect.height * 10) / 10,
        };
      };

      const frameBox = box(frame);
      const sectionBox = box(section);
      const bottomGap = Math.round((frameBox.bottom - sectionBox.bottom) * 10) / 10;
      const overflow = Math.round(Math.max(0, sectionBox.bottom - frameBox.bottom) * 10) / 10;

      const grids = [...section.children].filter((element) => getComputedStyle(element).display === 'grid');
      const gridSummaries = grids.map((grid) => {
        const children = [...grid.children].map(box);
        const bottoms = children.map((child) => child.bottom);
        const tops = children.map((child) => child.top);
        return {
          box: box(grid),
          childCount: children.length,
          childTopRange: children.length ? Math.round((Math.max(...tops) - Math.min(...tops)) * 10) / 10 : 0,
          childBottomRange: children.length ? Math.round((Math.max(...bottoms) - Math.min(...bottoms)) * 10) / 10 : 0,
        };
      });

      return { frameBox, sectionBox, bottomGap, overflow, gridSummaries };
    }, index);

    await page.evaluate((targetIndex) => {
      const frame = [...document.querySelectorAll('.slide-frame')].find((element) => element.dataset.index === String(targetIndex));
      frame?.scrollIntoView();
    }, index);
    await page.waitForTimeout(200);

    const visibleClip = await page.evaluate((targetIndex) => {
      const frame = [...document.querySelectorAll('.slide-frame')].find((element) => element.dataset.index === String(targetIndex));
      const rect = frame.getBoundingClientRect();
      return {
        x: Math.max(0, rect.x),
        y: Math.max(0, rect.y),
        width: Math.min(rect.width, window.innerWidth),
        height: Math.min(rect.height, window.innerHeight),
      };
    }, index);

    await fs.mkdir(path.join(root, 'tmp'), { recursive: true });
    const screenshot = path.join(root, 'tmp', `check-slide-${safeFileToken(slide.id)}-${safeFileToken(slide.label)}.png`);
    await page.screenshot({ path: screenshot, clip: visibleClip });

    console.log(JSON.stringify({
      query: slideQuery,
      slideIndex: index + 1,
      slideId: slide.id,
      label: slide.label,
      file: slide.file,
      screenshot,
      ...metrics,
    }, null, 2));
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
