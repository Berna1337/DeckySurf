import type { KeyboardManager } from "./types";

export function keyboardGrid(root?: HTMLElement) {
  return root?.querySelector?.<HTMLElement>('[role="grid"]') ?? root;
}

// The root can appear after Steam raises its visibility event or be replaced
// during a theme change. The session monitor calls sync even without events.
export function followKeyboard(
  manager: KeyboardManager | undefined,
  refresh: () => void,
) {
  let grid: HTMLElement | undefined;
  let resize: ResizeObserver | undefined;
  let attributes: MutationObserver | undefined;
  let subscription: { Unsubscribe(): void } | undefined;
  let disposed = false;
  function detach() {
    resize?.disconnect();
    attributes?.disconnect();
    grid = undefined;
  }
  function sync() {
    if (disposed) return;
    try {
      const tree = manager?.IsShowingVirtualKeyboard?.Value
        ? DFL.getGamepadNavigationTrees?.().find(
            (t) =>
              t.id === "virtual keyboard" &&
              !t.m_Root?.m_element?.ownerDocument.hidden,
          )
        : undefined;
      const next = keyboardGrid(tree?.m_Root?.m_element);
      if (next === grid) return;
      detach();
      grid = next;
      const host = grid?.ownerDocument.defaultView;
      if (!grid || !host) return;
      if (host.ResizeObserver) {
        resize = new host.ResizeObserver(changed);
        resize.observe(grid);
      }
      if (host.MutationObserver) {
        attributes = new host.MutationObserver(changed);
        attributes.observe(grid, {
          attributes: true,
          attributeFilter: ["class", "style"],
        });
      }
    } catch {
      detach();
    }
  }
  function changed() {
    if (disposed) return;
    sync();
    refresh();
  }
  try {
    subscription = manager?.IsShowingVirtualKeyboard?.Subscribe?.(changed);
  } catch {}
  sync();
  return {
    sync,
    dispose() {
      disposed = true;
      detach();
      try {
        subscription?.Unsubscribe();
      } catch {}
    },
  };
}
