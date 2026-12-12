import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Use the workspace's React DOM renderer to run the mobile hook with real React updates.
const web = new URL('../apps/web/', import.meta.url);
const { chromium } = createRequire(new URL('package.json', web))('@playwright/test');

test('mobile shopping list rolls back rejected checks and unchecks and accepts a retry', async t => {
  const bundle = await build({
    bundle: true,
    write: false,
    stdin: {
      resolveDir: fileURLToPath(web),
      contents: `
        import { createElement } from 'react';
        import { createRoot } from 'react-dom/client';
        import { useShoppingList } from '../mobile/modules/list/useShoppingList';
        function Probe() {
          window.shopping = useShoppingList();
          return null;
        }
        createRoot(document.body).render(createElement(Probe));
      `,
    },
    plugins: [{
      name: 'shopping-api',
      setup(builder) {
        builder.onResolve({ filter: /^@\/lib\/client$/ }, () => ({ path: 'client', namespace: 'fixture' }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents: 'export const api = window.api',
        }));
      },
    }],
  });
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.evaluate(() => {
    window.writes = [];
    window.api = {
      getList: async () => ({ items: [{ id: 'milk', checked: false }], itemCount: 1, checkedCount: 0 }),
      cartProviders: async () => [],
      setListItemChecked(id, checked) {
        window.writes.push({ id, checked });
        window.save = Promise.withResolvers();
        return window.save.promise;
      },
    };
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.waitForFunction(() => window.shopping?.list);

  async function toggle(checked) {
    await page.evaluate(value => { window.shopping.toggle('milk', value); }, checked);
    await page.waitForFunction(() => window.shopping.busy);
  }
  async function snapshot() {
    return page.evaluate(() => {
      const { list, error } = window.shopping;
      return [list.items[0].checked, list.checkedCount, error];
    });
  }
  async function reject() {
    await page.evaluate(() => window.save.reject(new Error('Try again')));
    await page.waitForFunction(() => !window.shopping.busy);
  }

  await toggle(true);
  const pending = await snapshot();
  await reject();
  assert.deepEqual(await snapshot(), [false, 0, 'Try again']);
  assert.deepEqual(pending, [true, 1, null]);

  // Both retry taps arrive before React has rendered the disabled checkbox.
  await page.evaluate(() => {
    window.shopping.toggle('milk', true);
    window.shopping.toggle('milk', true);
  });
  await page.waitForFunction(() => window.shopping.busy);
  assert.equal(await page.evaluate(() => window.writes.length), 2);
  assert.deepEqual(await snapshot(), [true, 1, null]);
  await page.evaluate(() => window.save.resolve({
    items: [{ id: 'milk', checked: true }], itemCount: 1, checkedCount: 1,
  }));
  await page.waitForFunction(() => !window.shopping.busy);
  assert.deepEqual(await snapshot(), [true, 1, null]);

  await toggle(false);
  assert.deepEqual(await snapshot(), [false, 0, null]);
  await reject();
  assert.deepEqual(await snapshot(), [true, 1, 'Try again']);
  assert.deepEqual(await page.evaluate(() => window.writes), [
    { id: 'milk', checked: true }, { id: 'milk', checked: true }, { id: 'milk', checked: false },
  ]);
});
