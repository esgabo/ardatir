import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const w of [320, 390]) {
  const page = await browser.newPage({ viewport: { width: w, height: 700 } });
  await page.goto('http://localhost:4182/#/event/unexpected-party?t=0.45&quality=low');
  await page.waitForSelector('#sidebar .rail-item', { state: 'attached' });
  const log = [];
  const until = async (label, width, want) => {
    await page.setViewportSize({ width, height: 700 });
    const t = Date.now();
    await page.waitForFunction((v) => document.getElementById('sidebar').inert === v, want, { timeout: 20000, polling: 100 });
    log.push(`${label}: inert=${want} after ${Date.now() - t} ms`);
  };
  log.push('load inert=' + await page.evaluate(() => document.getElementById('sidebar').inert));
  for (let i = 0; i < 3; i++) { await until('widen', 1000, false); await until('narrow', w, true); }
  // focus left in the sidebar on a wide screen goes to the menu button when it narrows
  await until('widen', 1000, false);
  await page.focus('#sidebar input[type=search]');
  await until('narrow with focus inside', w, true);
  log.push('focus now: ' + await page.evaluate(() => document.activeElement.id || document.activeElement.tagName));
  console.log(w, log.join(' | ')); await page.close();
}
await browser.close();
