import { expect } from '@playwright/test';
import { formatDateRange, formatDay } from '../../../packages/browser/runtime/calendar-format.mjs';

export { formatDateRange, formatDay };

/** Both trip forms label each day with formatDay and offer Full, Half, and None. */
export function ptoChoice(page, day) {
  return page.getByRole('radiogroup', { name: formatDay(day), exact: true });
}

export function ptoOption(page, day, label) {
  return ptoChoice(page, day).getByRole('radio', { name: label, exact: true });
}

/** Section titles stay visible as the one sans page heading. */
export async function expectSectionHeading(page, name) {
  const heading = page.getByRole('heading', { level: 1, name, exact: true });
  await expect(heading).toHaveCount(1);
  await expect(heading).toBeVisible();
  await expect(heading).not.toHaveClass(/ui-page-header__title--concealed/);
  return heading;
}

/** Page Add, not the masthead Add. Item names are the seven menuitems. */
export function pageAddButton(page) {
  return page.getByRole('main').getByRole('button', { name: 'Add', exact: true });
}

/** Trip-detail Add menu. Item names are the seven menuitems. */
export async function openTripAdd(page, name) {
  await pageAddButton(page).click();
  await page.getByRole('menuitem', { name, exact: true }).click();
}

/** Inline buttons at wide widths, one row menu at narrow widths. */
export async function removeRow(row) {
  const menu = row.getByRole('button', { name: /^Actions for / });
  const inline = row.getByRole('button', { name: /^Remove/ });
  await menu.or(inline).first().waitFor();
  if (await menu.isVisible()) {
    await menu.click();
    await row.getByRole('menuitem', { name: /^Remove/ }).click();
    return;
  }
  await inline.click();
}

export async function runRowAction(row, action) {
  const menu = row.getByRole('button', { name: /^Actions for / });
  const inline = row.getByRole('button', { name: action, exact: true });
  await menu.or(inline).first().waitFor();
  if (await menu.isVisible()) {
    await menu.click();
    await row.getByRole('menuitem', { name: action, exact: true }).click();
    return;
  }
  await inline.click();
}

/** The date line is projected into the page header, not a sibling of the h1. */
export function tripHeader(page, title) {
  return page.locator('ui-page-header').filter({
    has: page.getByRole('heading', { level: 1, name: title, exact: true }),
  });
}

/** Open one Plan a trip form. The other two stay out of the document. */
export async function chooseTripStart(page, mode) {
  const label = mode === 'flight' ? 'Flight/date' : mode === 'calendar' ? 'Calendar booking' : 'Manual';
  const choice = page.getByRole('radio', { name: label, exact: true });
  if ((await choice.getAttribute('aria-checked')) !== 'true') await choice.click();
}

/** Desktop shows the map with the itinerary. Phone uses List / Map, and older openers still work. */
export async function openTripMap(page) {
  const map = page.getByRole('region', { name: 'Trip map', exact: true });
  const show = page.getByRole('button', { name: 'Show map', exact: true });
  const phoneMap = page.getByRole('button', { name: 'Map', exact: true });
  await map.or(show).or(phoneMap).first().waitFor();
  if (await map.isVisible()) return map;
  if (await page.locator('#trip-map, .leaflet-container').first().isVisible()) return map;
  if (await show.isVisible()) {
    await show.click();
    return map;
  }
  await phoneMap.click();
  return map;
}

/** Fixed-date fixtures can move into the collapsed past-trip list over time. */
export async function openTripFromList(page, title) {
  const heading = page.getByRole('heading', { name: title, exact: true, includeHidden: true });
  await heading.waitFor({ state: 'attached' });
  if (!(await heading.isVisible())) {
    await page.locator('details').filter({ has: heading }).locator('summary').click();
  }
  await heading.click();
}
