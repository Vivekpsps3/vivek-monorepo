export { CivilDayService as TownClockService } from '../platform/civil-day.service';

export function focusControl(node: HTMLElement | null | undefined): void {
  if (!node) return;
  const inner = node.matches('a, button') ? node : node.querySelector<HTMLElement>('a, button');
  (inner ?? node).focus();
}
