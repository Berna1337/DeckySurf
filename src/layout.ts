import type { Host, KeyboardManager, State } from "./types";
// SetBounds uses the main Steam window's logical pixels. The loader's window
// may be tiny and window.screen may describe a much larger desktop.
export function area(
  host: Host | undefined,
  panel: boolean,
  keyboard?: KeyboardManager,
) {
  const viewport = host?.BrowserWindow;
  const valid =
    viewport && viewport.innerWidth >= 480 && viewport.innerHeight >= 270;
  const w = valid ? Math.floor(viewport.innerWidth) : 1280;
  // Steam can publish a keyboard-reduced height even after the keyboard has closed.
  const rawHeight = valid ? Math.floor(viewport.innerHeight) : 800;
  const h =
    w === 1280 && rawHeight < 720 && window.screen?.height !== 720
      ? 800
      : w === 1280 && rawHeight < 720
        ? 720
        : rawHeight;
  // A mounted keyboard tree and a short viewport can both outlive dismissal.
  // Reserve space only while Steam reports that the keyboard is showing.
  const typing = keyboard?.IsShowingVirtualKeyboard?.Value === true;
  let inset = typing ? Math.ceil(h / 2) : 0;
  let above = typing && /top|upper/.test(keyboard?.KeyboardLocation ?? "");
  let left = 0,
    right = panel ? Math.min(360, Math.round(w * 0.42)) : 0;
  try {
    for (const tree of DFL.getGamepadNavigationTrees?.() ?? []) {
      const doc = tree.m_Root?.m_element?.ownerDocument;
      const win = doc?.defaultView;
      if (!win || doc?.hidden) continue;
      if (
        tree.id === "QuickAccess-NA" &&
        win.innerWidth > 100 &&
        win.innerWidth < w * 0.6
      )
        right = win.innerWidth;
      if (
        tree.id === "MainNavMenuContainer" &&
        win.innerWidth > 100 &&
        win.innerWidth < w * 0.6
      )
        left = win.innerWidth;
      if (typing && tree.id === "virtual keyboard") {
        const root = tree.m_Root?.m_element;
        // The navigation root can cover the entire screen, including the backdrop.
        const grid = root?.querySelector?.('[role="grid"]') ?? root;
        const rect = grid?.getBoundingClientRect?.();
        if (rect && rect.height >= h * 0.2 && rect.height <= h * 0.75) {
          inset = Math.ceil(rect.height);
          if (win.innerHeight === h && rect.top >= 0 && rect.bottom <= h) {
            above = rect.top < h - rect.bottom;
            inset = Math.ceil(above ? rect.bottom : h - rect.top);
          }
        } else if (win.innerHeight >= h * 0.25 && win.innerHeight <= h * 0.7) {
          inset = Math.ceil(win.innerHeight);
        }
      }
    }
  } catch {
    /* Menu trees can disappear during a transition. */
  }
  return { w, h, left, right, inset, above };
}
export function rectangle(
  state: State,
  space: ReturnType<typeof area>,
): [number, number, number, number] {
  const { w, h, left, right } = space;
  const room = Math.max(24, w - left - right);
  if (state.mode === "fullscreen")
    return [left, space.above ? space.inset : 0, room, h - space.inset];
  const width = Math.max(
    1,
    Math.min(
      Math.round((w * state.size) / 100),
      room - 24,
      Math.floor(((h - 24) * 16) / 9),
    ),
  );
  const height = Math.round((width * 9) / 16);
  return [
    left + (state.corner % 2 ? room - width - 12 : 12),
    state.corner >= 2 ? h - height - 12 : 12,
    width,
    height,
  ];
}
