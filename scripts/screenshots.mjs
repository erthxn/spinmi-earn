import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'screenshots');
const chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome-stable';
const port = Number(process.env.SCREENSHOT_PORT || 4173);
const base = `http://127.0.0.1:${port}`;

const screens = [
  { name: '01-welcome', path: '/?mock=1&screen=welcome' },
  { name: '01b-welcome-nonpremium', path: '/?mock=1&screen=welcome&premium=0' },
  { name: '02-signup', path: '/?mock=1&screen=signup' },
  { name: '03-what-youll-do', path: '/?mock=1&screen=whatyoulldo' },
  { name: '04-status', path: '/?mock=1&screen=status&registered=1&status=pending' },
  { name: '05-dashboard-tasks', path: '/?mock=1&registered=1&status=approved&tab=tasks' },
  { name: '06-dashboard-payouts', path: '/?mock=1&registered=1&status=approved&tab=payouts' },
  { name: '07-dashboard-profile', path: '/?mock=1&registered=1&status=approved&tab=profile' },
  { name: '08-dashboard-help', path: '/?mock=1&registered=1&status=approved&tab=help' },
];

function waitForServer() {
  return new Promise((resolveReady, reject) => {
    const started = Date.now();
    const tick = () => {
      fetch(base, { redirect: 'manual' })
        .then((res) => {
          if (res.ok || res.status === 200 || res.status === 304) resolveReady();
          else if (Date.now() - started > 30000) reject(new Error(`preview status ${res.status}`));
          else setTimeout(tick, 250);
        })
        .catch(() => {
          if (Date.now() - started > 30000) reject(new Error('preview did not start'));
          else setTimeout(tick, 250);
        });
    };
    tick();
  });
}

const preview = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port)], {
  cwd: root,
  stdio: 'inherit',
});

try {
  await mkdir(outDir, { recursive: true });
  await waitForServer();
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
    defaultViewport: { width: 390, height: 844, deviceScaleFactor: 2 },
  });
  const paths = [];
  for (const screen of screens) {
    const page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(base + screen.path, { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForSelector('main.app', { timeout: 10000 });
    const file = resolve(outDir, `${screen.name}.png`);
    await page.screenshot({ path: file, type: 'png' });
    paths.push(file);
    await page.close();
  }
  await browser.close();
  await writeFile(resolve(outDir, 'index.txt'), paths.join('\n') + '\n');
  console.log(paths.join('\n'));
} finally {
  preview.kill('SIGTERM');
}
