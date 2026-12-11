// Takes a screenshot of every page after `nuxt generate` and saves it as the page's
// Open Graph image in /og. nx-meta-tags.vue links each page to its image.

import { execSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
// Netlify builds to dist (netlify-static preset), local builds to .output/public.
const PUBLIC_DIR = ['dist', '.output/public']
  .map((directory) => join(ROOT, directory, '200.html'))
  .filter((shellPath) => existsSync(shellPath))
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  .map((shellPath) => dirname(shellPath))[0];
const OG_DIR = PUBLIC_DIR && join(PUBLIC_DIR, 'og');
const PORT = 4178;

// Open Graph ratio (1.91:1) at a desktop width.
const VIEWPORT = { width: 1440, height: 756 };
const SCALE = 1;
const QUALITY = 82;
// Waits for the preloader, the reveal animations, a few lines of the home terminal and
// the boot of the /projects terminal.
const CAPTURE_DELAY = 8000;
const CONCURRENCY = 3;

const MIME_TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.wasm': 'application/wasm',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const getPageRoutes = (directory = join(ROOT, 'app/pages'), segments = []) =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      return getPageRoutes(join(directory, entry.name), [...segments, entry.name]);
    }

    if (!entry.name.endsWith('.vue') || entry.name.includes('[')) return [];

    const name = entry.name.replace(/\.vue$/, '');
    return [`/${(name === 'index' ? segments : [...segments, name]).join('/')}`];
  });

const getProjectRoutes = () =>
  readdirSync(join(ROOT, 'content/projects'))
    .filter((fileName) => fileName.endsWith('.md'))
    .map(
      (fileName) => `/projects/${fileName.replace(/^\d+\./, '').replace(/\.md$/, '')}`
    );

// Keep in sync with getOgImageName in nx-meta-tags.vue.
const getImageName = (route) =>
  route === '/' ? 'home' : route.slice(1).replace(/\//g, '-');

const startServer = (fallback) => {
  const server = createServer((request, response) => {
    const pathname = decodeURIComponent(
      new URL(request.url, 'http://localhost').pathname
    );
    const candidates = [pathname, join(pathname, 'index.html')].map((path) =>
      join(PUBLIC_DIR, normalize(path))
    );
    const file = candidates.find((path) => existsSync(path) && extname(path));
    const body = file ? readFileSync(file) : fallback;

    response.writeHead(200, {
      'Content-Type': (file && MIME_TYPES[extname(file)]) || 'text/html',
    });
    response.end(body);
  });

  return new Promise((resolve) => server.listen(PORT, () => resolve(server)));
};

// Does nothing when the browser is already installed, such as in a cached build.
const installChromium = () => {
  execSync('npx playwright install chromium --only-shell', { stdio: 'inherit' });
};

const capture = async (context, route) => {
  const page = await context.newPage();

  await page.goto(`http://localhost:${PORT}${route}`, { waitUntil: 'networkidle' });
  await page.locator('h1').first().waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(CAPTURE_DELAY);

  const image = await page.screenshot({ type: 'jpeg', quality: QUALITY });
  await page.close();

  writeFileSync(join(OG_DIR, `${getImageName(route)}.jpg`), image);
};

const run = async () => {
  if (!PUBLIC_DIR) {
    throw new Error(
      'No 200.html in dist or .output/public. Run `nuxt generate` first.'
    );
  }

  const routes = [...getPageRoutes(), ...getProjectRoutes()];

  mkdirSync(OG_DIR, { recursive: true });
  installChromium();

  const server = await startServer(readFileSync(join(PUBLIC_DIR, '200.html')));
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
  });

  try {
    const queue = [...routes];
    const worker = async () => {
      for (let route = queue.shift(); route; route = queue.shift()) {
        await capture(context, route);
        console.log(`[og] ${route}`);
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  } finally {
    await browser.close();
    server.close();
  }

  console.log(`[og] wrote ${routes.length} images to ${OG_DIR}`);
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
