import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4210';
const browser = await chromium.launch({
  executablePath: '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
await page.goto(base + '/hub', { waitUntil: 'networkidle' });
await page.getByRole('heading', { name: 'Thursday, October 29' }).waitFor({ timeout: 15000 });

const town = async () => page.evaluate(async () => {
  const response = await fetch('/api/town?tz=America/Los_Angeles', { credentials: 'include' });
  return response.json();
});
const summary = async () => page.evaluate(async () => {
  const response = await fetch('/api/town/summary?tz=America/Los_Angeles', { credentials: 'include' });
  return response.json();
});

const beforeTown = await town();
const open = beforeTown.habits.find(habit => !habit.checked_today);
if (!open) throw new Error('No open habit to check in');
const name = open.name;
const before = await summary();
await page.getByRole('button', { name: `Check in ${name}` }).click();
await page.getByRole('button', { name: `Undo ${name}` }).waitFor({ timeout: 10000 });
const afterCheck = await summary();
const afterCheckTown = await town();
await page.getByRole('button', { name: `Undo ${name}` }).click();
await page.getByRole('button', { name: `Check in ${name}` }).waitFor({ timeout: 10000 });
await page.waitForTimeout(400);
const afterUndo = await summary();
const afterUndoTown = await town();
const habitAfter = afterUndoTown.habits.find(habit => habit.name === name);
console.log(JSON.stringify({
  name,
  before,
  afterCheck,
  afterUndo,
  habitBefore: { checked: open.checked_today, streak: open.streak },
  habitAfterCheck: afterCheckTown.habits.find(habit => habit.name === name),
  habitAfter: { checked: habitAfter?.checked_today, streak: habitAfter?.streak },
  townText: await page.locator('.town-bar').innerText(),
}, null, 2));
await browser.close();
