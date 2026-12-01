/**
 * On-screen arrow buttons live in the DOM (not in the Phaser canvas), so in
 * phone landscape they can sit in the dark side bars outside the playfield.
 *
 * `touchInput.left/right` is read by GameScene every frame; this module only
 * reports which arrow is currently held and handles the DOM lifecycle.
 */
export const touchInput = {
  left: false,
  right: false,
};

const ROOT_ID = "touch-controls";

function setPressed(button: HTMLElement, pressed: boolean): void {
  button.classList.toggle("is-pressed", pressed);
}

/** Stops movement and clears the pressed look (pause, game over, blur). */
export function resetTouchInput(): void {
  touchInput.left = false;
  touchInput.right = false;
  for (const button of document.querySelectorAll<HTMLElement>(".touch-arrow")) {
    setPressed(button, false);
  }
}

/** Shows or hides the arrows; hiding also stops the cat. */
export function setTouchControlsVisible(visible: boolean): void {
  const root = document.getElementById(ROOT_ID);
  if (!root) return;

  root.hidden = !visible;
  if (!visible) resetTouchInput();
}

/** Wires pointer events once at startup. */
export function setupTouchControls(): void {
  const root = document.getElementById(ROOT_ID);
  if (!root) return;

  const bind = (button: HTMLElement, side: "left" | "right"): void => {
    const press = (event: PointerEvent): void => {
      event.preventDefault();
      // Capture keeps pointerup on this button even if the finger slides off.
      button.setPointerCapture(event.pointerId);
      touchInput[side] = true;
      setPressed(button, true);
    };
    const release = (): void => {
      touchInput[side] = false;
      setPressed(button, false);
    };

    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  };

  for (const button of root.querySelectorAll<HTMLElement>(".touch-arrow")) {
    bind(button, button.dataset.side === "left" ? "left" : "right");
  }

  // Long-press on a button must not open the browser context menu.
  root.addEventListener("contextmenu", (event) => event.preventDefault());
  window.addEventListener("blur", resetTouchInput);
}
