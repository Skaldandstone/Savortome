import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';

const here = dirname(fileURLToPath(import.meta.url));
const repo = process.argv[2] ? resolve(process.argv[2]) : resolve(here, '../../../..');
const web = resolve(repo, 'apps/web');
const require = createRequire(resolve(web, 'package.json'));
const { build } = require('esbuild');
const { chromium } = require('@playwright/test');
const bundle = await build({
  stdin: { contents: `
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import { ListItems } from './modules/list/ListItems';
    import { useShoppingList } from './modules/list/useShoppingList';
    function ListPanel() {
      const {list, busy, toggle, remove, error} = useShoppingList();
      return <><ListItems items={list?.items ?? []} disabled={busy} onToggle={toggle} onRemove={remove} />
        {error && <p role="alert">{error.message}</p>}</>;
    }
    createRoot(document.getElementById('root')).render(<ListPanel />);
  `, resolveDir: web, loader: 'tsx' },
  bundle: true, write: false, outdir: 'out', jsx: 'automatic',
  tsconfig: resolve(web, 'tsconfig.json'),
  define: { 'process.env': '{}', 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'fixture-api', setup(builder) {
    builder.onResolve({filter: /^(?:@\/lib\/client|@fixture)$/}, () => ({path: resolve(here, 'fake-api.js')}));
  }}],
});
const server = createServer((req, res) => {
  const file = bundle.outputFiles.find(file => req.url === '/' + file.path.split(/[\\/]/).pop());
  if (file) {
    res.setHeader('Content-Type', file.path.endsWith('.css') ? 'text/css' : 'text/javascript');
    res.end(file.contents);
  } else {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end('<!doctype html><html lang="en"><title>Shopping list comparison</title><link rel="stylesheet" href="/stdin.css"><div id="root"></div><script src="/stdin.js"></script></html>');
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME });
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', error => { errors.push(String(error)); console.error(error.message); });
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.getByRole('checkbox', { name: '6 Bananas' }).waitFor().catch(async e => { console.error(await page.locator('body').ariaSnapshot()); throw e; });
  assert.deepEqual(await page.locator('section h3').allTextContents(), ['Produce', 'Dairy & eggs', 'Pantry']);
  const banana = page.getByRole('checkbox', { name: '6 Bananas' });
  await banana.click();
  await page.getByText('1 in the basket', { exact: true }).click();
  await page.waitForFunction(() => document.querySelector('details input:checked:not(:disabled)'));
  assert.ok(await banana.isChecked());
  await banana.click();
  await page.waitForFunction(() => !document.querySelector('details') && !document.querySelector('input:disabled'));
  const milk = page.getByRole('checkbox', { name: '1 l Milk' });
  await page.clock.install({ time: new Date('2026-12-11T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-11T12:01:00Z'));
  await milk.evaluate(input => input.click());
  // Main moves Milk into a collapsed basket. Its input still records that pending state.
  const checkedWhilePending = (await page.locator('input:checked').count()) === 1;
  await page.clock.runFor(500);
  await page.clock.resume();
  const alert = page.getByRole('alert');
  await alert.waitFor();
  assert.equal(await milk.isChecked(), false);
  console.log('Milk while save was pending:', checkedWhilePending ? 'checked' : 'unchecked');
  console.log('Rejected save:', await alert.innerText());
  await milk.click();
  await page.waitForFunction(() => document.querySelector('details input:checked:not(:disabled)'));
  assert.equal(await page.getByRole('alert').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS current web: aisle order, accessible checkbox name/state, check, uncheck, rejected save rollback and retry.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
