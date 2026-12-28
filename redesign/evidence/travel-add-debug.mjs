import { chromium } from 'playwright';

const base = 'http://127.0.0.1:35959';
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const created = await page.request.post(base + '/travel/api/trips', {
  data: { title: 'Draft harbor', start_date: '2027-01-09', end_date: '2027-01-11' },
});
console.log('create', created.status(), await created.text());
const trip = await created.json();
await page.goto(base + '/travel/trips/' + trip.id, { waitUntil: 'networkidle' });
const adds = await page.getByRole('button', { name: 'Add', exact: true }).evaluateAll((nodes) =>
  nodes.map((node) => ({
    tag: node.tagName,
    inMain: Boolean(node.closest('main')),
    inBanner: Boolean(node.closest('header, [role=banner]')),
    expanded: node.getAttribute('aria-expanded'),
    text: node.textContent,
  })),
);
console.log('adds', JSON.stringify(adds, null, 2));
const mainAdd = page.getByRole('main').getByRole('button', { name: 'Add', exact: true });
console.log('mainAdd count', await mainAdd.count());
await mainAdd.click();
await page.waitForTimeout(300);
console.log('after click expanded', await mainAdd.getAttribute('aria-expanded'));
console.log('menuitems', await page.getByRole('menuitem').allTextContents());
const dest = page.getByRole('menuitem', { name: 'Destination', exact: true });
console.log('dest count', await dest.count(), 'visible', await dest.isVisible().catch(() => false));
if (await dest.count()) {
  await dest.click();
  await page.waitForTimeout(400);
}
console.log('dialogs', await page.getByRole('dialog').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-labelledby') + ' ' + n.textContent.slice(0, 80))));
console.log('city fields', await page.getByLabel('Destination city').count());
await page.screenshot({ path: '/tmp/travel-add-debug.png' });
await browser.close();
