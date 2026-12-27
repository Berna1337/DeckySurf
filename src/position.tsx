import { React, R } from "./types";
import type { Session } from "./session";
import type { Preferences } from "./types";
const clamp = (n: number, min: number, max: number) =>
  Math.round(Math.max(min, Math.min(max, n)));

type Target = { size: number; position: [number, number] };

// Positions represent fractions of the remaining travel after sizing. This
// makes a right-aligned player stay right-aligned when Quick Access closes.
function connect(element: HTMLElement, s: Session, preview: boolean) {
  let drag:
    | {
        id: number;
        x: number;
        y: number;
        resize: boolean;
        start: Target;
        width: number;
        height: number;
        before: Partial<Preferences>;
      }
    | undefined;
  function down(e: PointerEvent) {
    if (drag || e.button !== 0) return;
    const box = element.getBoundingClientRect();
    const { corner, size, position } = s.state;
    const desktop = s.space();
    const width = preview ? box.width : desktop.w;
    const height = preview ? box.height : desktop.h;
    const w = preview ? (box.width * size) / 100 : box.width;
    const h = preview ? (w * 9) / 16 : box.height;
    if (!width || !height) return;
    const start: Target = {
      size,
      position: position ?? [(corner % 2) * 100, corner >= 2 ? 100 : 0],
    };
    const left = preview ? ((width - w) * start.position[0]) / 100 : 0;
    const top = preview ? ((height - h) * start.position[1]) / 100 : 0;
    const x = e.clientX - box.left - left,
      y = e.clientY - box.top - top;
    if (x < 0 || x > w || y < 0 || y > h) return;
    const handle = preview ? Math.min(24, w * 0.4, h * 0.65) : 48;
    const resize = x >= w - handle && y >= h - handle;
    element.setPointerCapture?.(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      resize,
      start,
      width,
      height,
      before: { size, position },
    };
    e.preventDefault();
  }
  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const { x, y, width, height, start, resize } = drag;
    const dx = e.clientX - x,
      dy = e.clientY - y;
    const desktop = s.space();
    const w = preview ? width : width - desktop.left - desktop.right - 24;
    const h = preview ? height : height - desktop.inset - 24;
    const item = Math.min(w, (h * 16) / 9, (width * start.size) / 100);
    const shift = Math.abs(dx) >= Math.abs(dy) ? dx : (dy * 16) / 9;
    const size = resize
      ? clamp(start.size + (shift * 100) / width, 20, 75)
      : start.size;
    const [px, py] = start.position;
    const position: [number, number] = resize
      ? start.position
      : [
          clamp(px + (dx * 100) / Math.max(1, w - item), 0, 100),
          clamp(py + (dy * 100) / Math.max(1, h - (item * 9) / 16), 0, 100),
        ];
    s.preview({ size, position });
  }
  function finish(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const before = drag.before;
    drag = undefined;
    if (e.type === "pointerup")
      s.save({ position: s.state.position, size: s.state.size });
    else s.preview(before);
  }
  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", finish);
  element.addEventListener("lostpointercapture", finish);
  element.addEventListener("pointercancel", finish);
  return () => {
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", finish);
    element.removeEventListener("lostpointercapture", finish);
    element.removeEventListener("pointercancel", finish);
    if (drag) s.preview(drag.before);
  };
}

export function PositionEditor({ session: s }: { session: Session }) {
  const mini = R.useRef<HTMLDivElement>(null);
  R.useLayoutEffect(() => {
    const release = connect(mini.current!, s, true);
    const doc = s.displayDocument;
    if (!doc?.body) return release;
    const target = doc.createElement("div");
    target.style.cssText =
      "position:fixed;touch-action:none;cursor:move;z-index:2147483646;user-select:none;";
    doc.body.appendChild(target);
    const disconnect = connect(target, s, false);
    s.setDragTarget(target);
    return () => {
      release();
      disconnect();
      target.remove();
      s.setDragTarget(undefined);
    };
  }, [s]);
  const { size, corner, position } = s.state;
  const [x, y] = position ?? [(corner % 2) * 100, corner >= 2 ? 100 : 0];
  return (
    <>
      <small>
        Drag the window or its preview. Drag the lower-right corner to resize.
        Leave Layout to browse.
      </small>
      <div
        ref={mini}
        aria-label="PiP preview"
        style={{
          position: "relative",
          background: "#0b1722",
          borderRadius: 7,
          aspectRatio: "16 / 10",
          touchAction: "none",
          userSelect: "none",
          cursor: "move",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: size + "%",
            aspectRatio: "16 / 9",
            left: x + "%",
            top: y + "%",
            transform: "translate(-" + x + "%,-" + y + "%)",
            background: "#164960",
            boxShadow: "inset 0 0 0 2px #66eed0",
            borderRadius: 5,
          }}
        >
          <span
            style={{
              position: "absolute",
              bottom: 1,
              right: 4,
              color: "#adffec",
              fontSize: 18,
            }}
          >
            ↘
          </span>
        </div>
      </div>
    </>
  );
}
