import { useLayoutEffect, useRef } from "preact/hooks";

const DIALOGS = '[role="dialog"], [role="alertdialog"], dialog[open]';
const FOCUSABLE = 'button:not(:disabled), input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), '
  + 'select:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';

function topDialog(): Element | undefined {
  return [...document.querySelectorAll(DIALOGS)].at(-1);
}

/** A mounted dialog owns Escape and Tab before global canvas shortcuts. */
export function useDialogKeyboard<T extends HTMLElement = HTMLDivElement>(onClose: () => void, initialFocus?: string) {
  const dialog = useRef<T>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () => [...element.querySelectorAll<HTMLElement>(FOCUSABLE)]
      .filter(control => !control.closest('[hidden], [aria-hidden="true"]') && control.tabIndex >= 0);
    if (topDialog() === element) {
      (initialFocus ? element.querySelector<HTMLElement>(initialFocus) : null)?.focus({ preventScroll: true });
      if (!element.contains(document.activeElement)) (controls()[0] ?? element).focus({ preventScroll: true });
    }
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || topDialog() !== element) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        close.current();
      } else if (event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const targets = controls(), first = targets[0], last = targets.at(-1);
        const active = document.activeElement;
        if (!first) { event.preventDefault(); element.focus(); }
        else if (!element.contains(active) || active === element) {
          event.preventDefault(); (event.shiftKey ? last! : first).focus();
        } else if (event.shiftKey && active === first) { event.preventDefault(); last!.focus(); }
        else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
      }
    };
    // Bubble phase lets a nested dropdown consume Escape before its parent dialog.
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("keydown", keydown);
      if (previous?.isConnected && typeof previous.focus === "function"
        && (element.contains(document.activeElement) || document.activeElement === document.body)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);
  return dialog;
}
