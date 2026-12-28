// Records paths, then runs the exported tests: they must pass on the good pages and fail on the broken ones.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const recorder = readFileSync('extension/recorder.js', 'utf8');
const local = (p) => pathToFileURL(`pages/${p}.html`).href;
const T = (n) => Array(n).fill('Tab');
const runs = {
  menu: [local('menu'), ['Tab', 'Tab', 'Enter', ...T(6), 'Shift+Tab']],
  modal: [local('modal'), ['Tab', 'Enter', 'Tab', 'Space', 'Tab', 'Tab', 'Escape', 'Tab']],
  form: [local('form'), [...T(5), 'ArrowRight', ...T(2), 'Enter']],
  playwright_dev: ['https://playwright.dev/', T(20)],
  github_login: ['https://github.com/login', T(10)],
};

rmSync('tests', { recursive: true, force: true });
for (const d of ['tests/good', 'tests/broken']) mkdirSync(d, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
for (const [id, [url, keys]] of Object.entries(runs)) {
  const page = await browser.newPage();
  await page.goto(url);
  await page.evaluate(recorder);
  await page.waitForTimeout(2000); // a person waits to see the page before pressing Tab
  for (const k of keys) { await page.keyboard.press(k); await page.waitForTimeout(250); }
  const code = await page.evaluate(recorder);
  await page.close();
  writeFileSync(`tests/good/${id}.spec.ts`, code);
  if (url.startsWith('file:')) writeFileSync(`tests/broken/${id}.spec.ts`, code.replace(`goto('${url}')`, `goto('${url}?broken')`));
  console.log(id, 'assertions:', code.match(/toBeFocused/g)?.length ?? 0, 'warnings:', code.match(/WARNING/g)?.length ?? 0, 'keys:', keys.length);
}
await browser.close();

for (const [dir, extra] of [['good', '--repeat-each=3'], ['broken', '']]) {
  console.log(`\n== ${dir}`);
  try { console.log(execSync(`npx playwright test tests/${dir} --reporter=line ${extra}`, { encoding: 'utf8' }).slice(-600)); }
  catch (e) { console.log(e.stdout.split('\n').filter((l) => /Error|Locator|Expected|Received|passed|failed|flaky|›/.test(l)).slice(0, 30).join('\n')); }
}
