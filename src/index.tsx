import { React, R, notification } from "./types";
import { Session } from "./session";
import { Panel, Boundary } from "./panel";
// Steam's composition hook is private and can move between client builds.
function compositionHook() {
  try {
    const hook = DFL.findModuleChild?.((module) => {
      if (!module || typeof module !== "object") return;
      return Object.values(module).find(
        (fn) =>
          typeof fn === "function" &&
          ["Add", "Change", "Remove"].every((verb) =>
            String(fn).includes(verb + "MinimumCompositionStateRequest"),
          ) &&
          !String(fn).includes("m_mapCompositionStateRequests"),
      );
    });
    if (typeof hook === "function") return hook as (level: number) => void;
  } catch {
    /* The browser may still work in the Steam UI. */
  }
}

export default function DeckySurf() {
  const bridge =
    window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit;
  const api = bridge.connect(2, "DeckySurf");
  const useComposition = compositionHook();
  const session = new Session(api, !!useComposition);
  function Surface({ level }: { level: number }) {
    useComposition?.(level);
    return null;
  }
  function Overlay() {
    const state = R.useSyncExternalStore(session.subscribe, session.snapshot);
    return state.mode === "closed" || state.hidden || session.direct ? null : (
      <Boundary fallback={null}>
        <Surface level={state.mode === "fullscreen" ? 2 : notification} />
      </Boundary>
    );
  }
  api.routerHook.addGlobalComponent("DeckySurfSurface", Overlay);
  window.addEventListener("resize", session.refresh);
  return {
    name: "DeckySurf",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        width="1em"
        height="1em"
      >
        <rect x="2" y="4" width="20" height="16" rx="3" />
        <path d="M3 9h18M6 6.5h2" />
        <rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor" />
      </svg>
    ),
    titleView: <strong>DeckySurf</strong>,
    content: (
      <Boundary
        fallback={<div>DeckySurf panel unavailable. Reload the plugin.</div>}
      >
        <Boundary fallback={<Panel session={session} />}>
          <Panel session={session} native />
        </Boundary>
      </Boundary>
    ),
    onDismount() {
      window.removeEventListener("resize", session.refresh);
      session.closeAll();
      api.routerHook.removeGlobalComponent("DeckySurfSurface");
    },
  };
}
