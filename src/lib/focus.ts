/** Touch-only screens (phones, tablets without a mouse or trackpad): an on-screen keyboard, no focus rings. */
export function touchOnly(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches
}

const NO_KEYBOARD = new Set(['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file', 'image'])

/** A field that brings up the on-screen keyboard when focused. */
function opensKeyboard(el: HTMLElement): boolean {
  if (el instanceof HTMLTextAreaElement) return true
  if (el instanceof HTMLInputElement) return !NO_KEYBOARD.has(el.type)
  return el.isContentEditable
}

/**
 * Moves focus for keyboard users. On a touch-only screen it never focuses a text
 * field (that would pop up the keyboard: the user taps the field to type) and never
 * scrolls the page to the element, so nothing on screen moves.
 */
export function focusTo(el: HTMLElement | null | undefined, options?: FocusOptions) {
  if (!el) return
  if (!touchOnly()) return el.focus(options)
  if (!opensKeyboard(el)) el.focus({ ...options, preventScroll: true })
}
