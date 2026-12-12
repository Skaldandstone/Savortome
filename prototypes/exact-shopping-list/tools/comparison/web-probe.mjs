// Run against the locally served Exact release build. Inspect the browser's checkbox roles directly.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../../../apps/web/package.json', import.meta.url));
const {chromium} = require('@playwright/test');
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:18089');
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw Error('Expected a local Exact build');
const browser = await chromium.launch({executablePath: process.env.CHROME});
try {
  const page = await browser.newPage({viewport: {width: 390, height: 844}});
  page.setDefaultTimeout(15000);
  await page.goto(url.href);
  const milk = page.getByRole('checkbox', {name: '1 l Milk', exact: true});
  await milk.waitFor();
  const headings = await page.getByRole('heading', {level: 2}).allTextContents();
  assert.deepEqual(headings, ['Produce','Dairy & eggs','Pantry']);
  assert.equal(await milk.isChecked(), false);
  await page.getByRole('button', {name: 'Simulate a failed save'}).click();
  await milk.focus();
  await page.keyboard.press('Space');
  await page.getByRole('alert').waitFor();
  assert.equal(await milk.isChecked(), false);
  await milk.click();
  await page.waitForFunction(() => Boolean(document.querySelector('input:checked:not(:disabled)')));
  assert.ok(await milk.isChecked());
  await page.reload();
  await milk.waitFor();
  assert.ok(await milk.isChecked());
  console.log('PASS Exact release in Chromium: aisle order, accessible checkbox name and state, keyboard rollback, retry, persistence.');
} finally {
  await browser.close();
}
