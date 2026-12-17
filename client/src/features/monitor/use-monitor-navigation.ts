import { useRef, type FocusEvent } from 'react';

import { useNavInput, type NavAction } from '@/features/menu/hooks/use-nav-input';

const CONTROLS = 'button:not([disabled]), select:not([disabled]), [role="combobox"]';

function navKey(action: NavAction): string | null {
  if (action.up) {
    return 'ArrowUp';
  }
  if (action.down) {
    return 'ArrowDown';
  }
  if (action.confirm) {
    return 'Enter';
  }
  return action.back ? 'Escape' : null;
}

function handleSelect(element: HTMLSelectElement, action: NavAction): boolean {
  if (action.back) {
    element.blur();
    return true;
  }
  if (!action.up && !action.down) {
    return false;
  }
  const delta = action.up ? -1 : 1;
  element.selectedIndex = Math.max(
    0,
    Math.min(element.options.length - 1, element.selectedIndex + delta),
  );
  element.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function handleOpenControl(action: NavAction): boolean {
  const active = document.activeElement;
  if (active instanceof HTMLSelectElement) {
    return handleSelect(active, action);
  }
  if (!(active instanceof HTMLElement) || active.closest('[role="listbox"]') === null) {
    return false;
  }
  const key = navKey(action);
  if (key !== null) {
    active.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }
  return true;
}

export function useMonitorNavigation(onBack: () => void) {
  const containerRef = useRef<HTMLDivElement>(null);
  const focusedRef = useRef<HTMLElement | null>(null);

  useNavInput((action) => {
    if (handleOpenControl(action)) {
      return;
    }
    if (action.back) {
      onBack();
      return;
    }
    const container = containerRef.current;
    if (container === null) {
      return;
    }
    const controls = Array.from(container.querySelectorAll<HTMLElement>(CONTROLS)).filter(
      (element) => element.offsetWidth > 0 || element.offsetHeight > 0,
    );
    const index = controls.findIndex((element) => element === focusedRef.current);
    if (action.confirm) {
      controls.at(Math.max(0, index))?.click();
      return;
    }
    const delta = action.up || action.left ? -1 : 1;
    const next = index < 0 ? 0 : (index + delta + controls.length) % controls.length;
    controls.at(next)?.focus();
  });

  const onFocusCapture = (event: FocusEvent<HTMLDivElement>): void => {
    if (event.target.matches(CONTROLS)) {
      focusedRef.current = event.target;
    }
  };

  return { containerRef, onFocusCapture };
}
