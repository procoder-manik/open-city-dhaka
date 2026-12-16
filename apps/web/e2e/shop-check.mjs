// Manual check: shop robbery + extortion (চাঁদা) in the real game.
// Usage (server on 3100): node e2e/shop-check.mjs <outDir> [tier]
import { chromium } from '@playwright/test';

const out = process.argv[2] ?? '.';
const tier = process.argv[3] ?? 'mobile';
const browser = await chromium.launch({
  args: [
    '--enable-unsafe-webgpu',
    '--use-angle=swiftshader',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript((t) => localStorage.setItem('gfx.tier', t), tier);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto('http://localhost:3100/play?debug=1');
await page.getByTestId('play-btn').click({ timeout: 180000 });
await page.waitForFunction(() => window.__game?.store.getState().status === 'running', null, {
  timeout: 90000,
});
await page.waitForTimeout(2000);
const g = (fn, ...a) => page.evaluate(([f, args]) => window.__game[f](...args), [fn, a]);
const info = () => g('debugInfo');
const npc = async (id) => (await info()).npcs.find((n) => n.id === id);
let fails = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label} ${extra}`);
  if (!ok) fails++;
};

let i = await info();
check(
  'shops offer rob + extort',
  (await npc('shop1')).options.includes('rob') && (await npc('mofiz')).options.includes('extort'),
  JSON.stringify((await npc('mofiz')).options),
);
check('passers-by have no till', (await npc('tourist')).till === null);

// 1. Bare-handed robbery of a calm shopkeeper is laughed off
let taka0 = i.taka;
await g('debugTalk', 'shop1', 'rob');
await page.waitForTimeout(600);
i = await info();
check(
  'calm shopkeeper refuses',
  i.taka === taka0 && i.wanted === 0,
  `taka ${i.taka} wanted ${i.wanted} sub ${i.subtitle}`,
);
await page.waitForTimeout(4000);

// 2. Threaten the tea stall, then ask for protection money
await g('debugTalk', 'mofiz', 'threaten');
await page.waitForTimeout(3000);
taka0 = (await info()).taka;
check('extort after threat', await g('debugTalk', 'mofiz', 'extort'));
await page.waitForTimeout(800);
i = await info();
check('protection money paid', i.taka > taka0, `+${i.taka - taka0} sub ${i.subtitle}`);
check('extort on cooldown', !(await npc('mofiz')).options.includes('extort'));
await page.waitForTimeout(4000);

// 3. Pistol out: rob the shop at gunpoint
await g('debugAttack', 'pistol');
await g('debugSetWanted', 0);
await page.waitForTimeout(500);
taka0 = (await info()).taka;
const cash = (await npc('shop1')).till.cash;
check('rob at gunpoint', await g('debugTalk', 'shop1', 'rob'));
await page.waitForTimeout(700);
i = await info();
check('till taken', i.taka - taka0 === cash, `+${i.taka - taka0} of ${cash}`);
check('robbery raises wanted', i.wanted >= 1, `wanted ${i.wanted}`);
check('till empty, rob gone', !(await npc('shop1')).options.includes('rob'));
const sp = (await npc('shop1')).pos;
await g('debugView', sp[0] - 3, sp[2], -Math.PI / 2, -0.1);
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/shop-robbed.png` });
const st = await page.evaluate(() => window.__game.store.getState());
console.log('headline', st.headline?.text, 'notoriety', st.notoriety);

console.log('errors', errors.length ? errors.slice(0, 5) : 'none');
await browser.close();
process.exit(fails || errors.length ? 1 : 0);
