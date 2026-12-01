import { setTouchControlsVisible } from "./touchInput";

export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export const menu = element("arcade-menu");
export const dialog = element("arcade-dialog");
export const primaryAction = element<HTMLButtonElement>("arcade-primary");
export const backAction = element<HTMLButtonElement>("arcade-back");

export function showScreen(screen: HTMLElement, firstAction: HTMLElement): void {
  setTouchControlsVisible(false);
  screen.inert = false;
  screen.hidden = false;
  firstAction.focus({ preventScroll: true });
}

export function showDialog(tag: string, title: string, summary: string, action: string): void {
  element("arcade-dialog-tag").textContent = tag;
  element("arcade-dialog-title").textContent = title;
  element("arcade-dialog-summary").textContent = summary;
  primaryAction.textContent = action;
  showScreen(dialog, primaryAction);
}

export function keepDialogFocus(event: KeyboardEvent): void {
  if (event.key !== "Tab" || dialog.hidden) return;
  const actions = event.shiftKey ? [primaryAction, backAction] : [backAction, primaryAction];
  if (document.activeElement !== actions[0]) return;
  event.preventDefault();
  actions[1].focus();
}
