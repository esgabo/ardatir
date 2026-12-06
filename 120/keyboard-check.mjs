// usage: node check.mjs <baseUrl> <outDir>
import { chromium } from 'playwright';
import fs from 'node:fs';
const [base, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const report = [];
const where = (page) => page.evaluate(() => {
  const a = document.activeElement, sb = document.getElementById('sidebar');
  return { inside: sb.contains(a), id: a.id, fk: a.dataset?.fk ?? '', tag: a.tagName };
});
async function tabs(page, n = 60, key = 'Tab') {
  let inside = 0; const seen = new Set();
  for (let i = 0; i < n; i++) { await page.keyboard.press(key); const w = await where(page); if (w.inside) { inside++; seen.add(w.fk || w.tag); } }
  return { inside, distinct: seen.size };
}
for (const [w, hgt] of [[320, 640], [390, 844], [1280, 800]]) for (const lang of ['en', 'es']) {
  const ctx = await browser.newContext({ viewport: { width: w, height: hgt } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/event/unexpected-party?t=0.45&lang=${lang}&quality=low`);
  await page.waitForSelector('#sidebar .rail-item'); await page.waitForTimeout(2500);
  // the 3D stage drifts on its own: hide it so two builds can be compared pixel for pixel
  await page.addStyleTag({ content: '#viewport,.stage-labels,#flash{visibility:hidden!important} *{transition:none!important;animation:none!important;caret-color:transparent!important}' });
  const shot = async (name) => { await page.mouse.move(w - 1, hgt - 1); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${w}-${lang}-${name}.png` }); };
  const r = { size: `${w}x${hgt}`, lang };
  const blur = () => page.evaluate(() => document.activeElement.blur());
  const sbScroll = () => page.evaluate(() => { const s = document.getElementById('sidebar'); return [s.scrollLeft, s.scrollTop, getComputedStyle(s).overflow]; });
  if (w <= 720) {
    await shot('closed');
    r.closedTab = await tabs(page); r.closedShiftTab = await tabs(page, 60, 'Shift+Tab');
    await blur(); await page.focus('#menu'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    r.focusOnOpen = await where(page);
    await blur(); await page.evaluate(() => document.querySelector('#sidebar .sb-close').focus());
    await shot('open');
    r.openTab = await tabs(page, 40);
    await page.evaluate(() => document.querySelector('#sidebar .sb-close').focus()); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    r.focusAfterClose = await where(page);
    r.closedAgainTab = await tabs(page);
    await page.focus('#menu'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    r.focusAfterEscape = await where(page);
  } else {
    await shot('open');
    r.openTab = await tabs(page, 40);
    await blur(); await page.click('#sidebar .rail-toggle'); await blur(); await page.waitForTimeout(300);
    await shot('closed');
    r.collapsedTab = await tabs(page, 60);
    r.inert = await page.evaluate(() => document.getElementById('sidebar').inert);
  }
  r.sidebar = await sbScroll(); r.errors = errors;
  report.push(r); await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
for (const r of report) console.log(JSON.stringify(r));
