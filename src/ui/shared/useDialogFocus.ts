import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

function activeInRoot(container: HTMLElement): HTMLElement | null {
  const root = container.getRootNode();
  const active =
    root instanceof ShadowRoot || root instanceof Document ? root.activeElement : document.activeElement;
  return active instanceof HTMLElement ? active : null;
}

function isFocusableVisible(el: HTMLElement): boolean {
  if (el.closest("[hidden]") || el.getAttribute("aria-hidden") === "true") return false;
  if (typeof getComputedStyle === "function") {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
  }
  return true;
}

/**
 * Manage modal focus: trap Tab navigation when requested, close on Escape,
 * and restore focus to the opener when unmounting.
 */
export function useDialogFocus(
  containerRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  options: { trapFocus?: boolean } = {},
): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const opener = activeInRoot(container);
    if (!container.contains(opener)) {
      const first = container.querySelector<HTMLElement>(FOCUSABLE);
      first?.focus({ preventScroll: true });
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (options.trapFocus === false || event.key !== "Tab") return;
      const items = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isFocusableVisible);
      if (!items.length) return;
      const current = activeInRoot(container);
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (event.shiftKey) {
        if (!current || current === first || !container.contains(current)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!current || current === last || !container.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    };

    container.addEventListener("keydown", onKeyDown);
    return () => {
      container.removeEventListener("keydown", onKeyDown);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [containerRef, options.trapFocus]);
}
