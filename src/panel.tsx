import { PositionEditor } from "./position";
import { Bookmarks, linkTitle } from "./bookmarks";
import { React, R, corners, address, sections, tabLimit } from "./types";
import type { Session } from "./session";
export class Boundary extends R.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// Keyboard fallback for native buttons. Steam handles controller focus via Group.
function moveFocus(event: React.KeyboardEvent<HTMLDivElement>) {
  if (event.defaultPrevented || !event.key.startsWith("Arrow")) return;
  const target = event.target as HTMLElement;
  const rows = Array.from(event.currentTarget.children)
    .map((child) =>
      child.matches("button,input")
        ? [child as HTMLElement]
        : Array.from(child.querySelectorAll<HTMLElement>("button,input")),
    )
    .filter((row) => row.length);
  const y = rows.findIndex((row) => row.includes(target));
  if (y < 0) return;
  const x = rows[y].indexOf(target);
  const dy = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
  if (!dy && target.tagName === "INPUT") return;
  const row = rows[y + dy];
  const next = dy
    ? row?.[Math.min(x, (row?.length ?? 0) - 1)]
    : rows[y][x + (event.key === "ArrowRight" ? 1 : -1)];
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus();
}

export function Panel({
  session: s,
  native = false,
}: {
  session: Session;
  native?: boolean;
}) {
  const state = R.useSyncExternalStore(s.subscribe, s.snapshot);
  R.useEffect(() => {
    s.panel(true);
    return () => s.panel(false);
  }, [s]);
  const { draft } = state;
  const TextField = native && DFL.TextField;
  const Group = (native && DFL.Focusable) || "div";
  const active = state.mode !== "closed";
  const pages = s.pages;
  const number = pages.findIndex((p) => p.selected) + 1;
  const launching = !active || !!state.launcher;
  const banner = R.useRef<HTMLDivElement>(null);
  const wasLaunching = R.useRef(launching);
  // Opening the launcher replaces the focused row. Keep the next D-pad press
  // inside the panel and away from Close tab when returning to a live page.
  R.useLayoutEffect(() => {
    if (wasLaunching.current === launching) return;
    wasLaunching.current = launching;
    const root = banner.current?.parentElement;
    if (!root) return;
    const doc = root.ownerDocument;
    if (doc.activeElement !== doc.body && !root.contains(doc.activeElement))
      return;
    const buttons = Array.from(
      root.querySelectorAll<HTMLElement>("button,[role=button]"),
    );
    const target = launching
      ? state.pins.length
        ? linkTitle(state.pins[0], state.labels)
        : "Open"
      : "Return to game";
    buttons.find((b) => b.textContent?.trim() === target)?.focus();
  }, [launching]);
  const button = (
    label: string,
    action: () => void,
    primary = false,
    compact = false,
  ) => {
    const DeckButton = native && DFL.DialogButton;
    const common: React.CSSProperties = {
      width: "100%",
      minWidth: 0,
      minHeight: compact ? 34 : 38,
      padding: "6px 4px",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
      fontSize: compact ? 13 : 14,
      lineHeight: "20px",
      ...(primary
        ? { boxShadow: "inset 0 -3px #66eed0", fontWeight: 700 }
        : {}),
    };
    return DeckButton ? (
      <DeckButton style={common} onClick={action}>
        {label}
      </DeckButton>
    ) : (
      <button
        style={{
          font: "inherit",
          fontWeight: 600,
          background: primary ? "#66eed0" : "#233b50",
          color: primary ? "#052b35" : "white",
          border: 0,
          borderRadius: 6,
          ...common,
        }}
        onClick={action}
      >
        {label}
      </button>
    );
  };
  const pair: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: "repeat(2,minmax(0,1fr))",
    gap: 6,
  };
  // Keep the draft across Quick Access remounts, out of saved preferences.
  const addressProps: React.InputHTMLAttributes<HTMLInputElement> = {
    "aria-label": "Web address",
    placeholder: "example.com",
    value: draft,
    onChange: (e) => s.update({ draft: e.target.value, notice: "" }),
    onKeyDown: (e) => {
      const field = e.target as HTMLInputElement;
      if (
        field.tagName !== "INPUT" ||
        e.key !== "Enter" ||
        e.nativeEvent.isComposing ||
        e.repeat ||
        !field.value.trim()
      )
        return;
      e.preventDefault();
      s.open(field.value);
    },
  };
  function bookmark() {
    try {
      const url = address(
        draft || (state.launcher === "replace" ? state.address : ""),
      );
      if (state.bookmarks.includes(url))
        return s.update({ notice: "Already saved." });
      if (state.bookmarks.length >= 32)
        return s.update({ notice: "Remove a bookmark first." });
      s.save({ bookmarks: [...state.bookmarks, url] });
      s.update({ notice: "Bookmark saved on this Deck." });
    } catch {
      s.update({ notice: "Enter a valid HTTPS address to bookmark." });
    }
  }
  function launch(mode: "new" | "replace") {
    s.update({ draft: "", launcher: mode, notice: "" });
  }
  const header =
    state.launcher === "new"
      ? "New tab"
      : state.launcher === "replace"
        ? "Replace tab " + number
        : active
          ? pages[number - 1]?.name
          : "Where to?";
  const modeName = state.hidden
    ? "Hidden"
    : state.mode === "pip"
      ? "PiP"
      : "Fullscreen";
  return (
    <Group
      flow-children="vertical"
      onKeyDown={moveFocus}
      style={{
        display: "grid",
        gap: 8,
        padding: 12,
        color: "#f3f9ff",
        fontSize: 14,
      }}
    >
      <div
        ref={banner}
        style={{
          background: "linear-gradient(120deg,#0d4253,#102538)",
          padding: "10px 12px",
          borderRadius: 9,
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 4,
          }}
        >
          <strong
            style={{ color: "#70efd5", letterSpacing: 1.6, fontSize: 11 }}
          >
            DECKYSURF
          </strong>
          <small>
            {active
              ? pages.length > 1
                ? modeName + "  ·  Tab " + number + " of " + pages.length
                : modeName
              : "Gaming Mode"}
          </small>
        </div>
        <div
          style={{
            marginTop: 4,
            fontSize: 18,
            fontWeight: 600,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {header}
        </div>
      </div>
      {state.notice && (
        <div role="status" style={{ color: "#ffdc99" }}>
          {state.notice}
        </div>
      )}
      {launching ? (
        <>
          {active && (
            <>
              {button("Cancel", () => {
                s.update({ launcher: undefined, draft: "", notice: "" });
              })}
              <small>
                {state.launcher === "new"
                  ? "Your current page stays open."
                  : "This will replace " + pages[number - 1]?.name + "."}
              </small>
            </>
          )}
          {!!state.pins.length && <strong>Quick launch</strong>}
          {[0, 2, 4]
            .filter((i) => i < state.pins.length)
            .map((start) => (
              <Group key={start} flow-children="horizontal" style={pair}>
                {state.pins.slice(start, start + 2).map((url) => (
                  <R.Fragment key={url}>
                    {button(
                      linkTitle(url, state.labels),
                      () => s.open(url),
                      url === state.pins[0],
                    )}
                  </R.Fragment>
                ))}
              </Group>
            ))}
          <div style={{ minWidth: 0 }}>
            {TextField ? (
              <TextField label="Web address" {...addressProps} />
            ) : (
              <input
                {...addressProps}
                style={{
                  padding: 10,
                  borderRadius: 6,
                  width: "100%",
                  boxSizing: "border-box",
                }}
              />
            )}
          </div>
          <small>Select the address, type a website, then choose Open.</small>
          <Group flow-children="horizontal" style={pair}>
            {button("Open", () => s.open(draft))}
            {button("Bookmark", bookmark)}
          </Group>
          <small>Bookmarks stay on this Deck. Avoid private links.</small>
          <Bookmarks s={s} native={native} button={button} />
        </>
      ) : (
        <>
          <Group flow-children="horizontal" style={pair}>
            {button("Close tab", () => s.close())}
            {button(state.hidden ? "Show video" : "Hide video", () =>
              s.toggleHidden(),
            )}
          </Group>
          <Group flow-children="horizontal" style={pair}>
            {button(state.muted ? "Unmute" : "Mute", () => s.toggleMute())}
            {button(
              "Return to game",
              () => DFL.Navigation?.CloseSideMenus?.(),
              true,
            )}
          </Group>
          {(!state.hidden || pages.length < tabLimit) && (
            <Group
              flow-children="horizontal"
              style={
                !state.hidden && pages.length < tabLimit
                  ? pair
                  : { display: "grid" }
              }
            >
              {!state.hidden &&
                button(
                  state.mode === "pip" ? "Fullscreen" : "Back to PiP",
                  () =>
                    s.switchMode(state.mode === "pip" ? "fullscreen" : "pip"),
                  false,
                  true,
                )}
              {pages.length < tabLimit &&
                button("New tab", () => launch("new"))}
            </Group>
          )}
          {state.mode === "fullscreen" && !state.hidden && (
            <small>Return to game keeps fullscreen on.</small>
          )}
          {pages.length > 1 && (
            <>
              <small style={{ color: "#a9c5d5" }}>
                {pages.length === tabLimit
                  ? "Tabs · close one to add another"
                  : "Switch tab"}
              </small>
              {[0, 2]
                .filter((start) => start < pages.length)
                .map((start) => (
                  <Group key={start} flow-children="horizontal" style={pair}>
                    {pages.slice(start, start + 2).map((page, n) => (
                      <R.Fragment key={page.id}>
                        {button(
                          start + n + 1 + " · " + page.label,
                          () => s.select(page.id),
                          page.selected,
                          true,
                        )}
                      </R.Fragment>
                    ))}
                  </Group>
                ))}
            </>
          )}
          {state.hidden && <small>Show video to return to the page.</small>}
          <Group
            flow-children="horizontal"
            style={{
              ...pair,
              gridTemplateColumns: "repeat(3,minmax(0,1fr))",
              marginTop: 5,
            }}
          >
            {sections.map((section) => (
              <R.Fragment key={section}>
                {button(
                  section,
                  () => s.update({ section, notice: "" }),
                  state.section === section,
                  true,
                )}
              </R.Fragment>
            ))}
          </Group>
          {state.section === "Page" && (
            <>
              {!state.hidden &&
                button("Show keyboard", () => void s.showKeyboard())}
              <Group flow-children="horizontal" style={pair}>
                {button("Back", () => s.navigate("GoBack"))}
                {button("Forward", () => s.navigate("GoForward"))}
              </Group>
              <Group flow-children="horizontal" style={pair}>
                {button("Reload", () => s.navigate("Reload"))}
                {button("Open here", () => launch("replace"))}
              </Group>
              {!state.hidden && (
                <>
                  <strong>
                    {state.zoomStatus === "Unavailable"
                      ? "Zoom unavailable on this tab"
                      : state.zoomStatus === "Connecting"
                        ? "Connecting zoom…"
                        : "Page zoom · " +
                          s.zoom +
                          "%" +
                          (state.zoomStatus === "Applying" ? " …" : "")}
                  </strong>
                  {state.zoomStatus !== "Unavailable" && (
                    <>
                      <Group flow-children="horizontal" style={pair}>
                        {button("Zoom −", () => s.setZoom(s.zoom - 10))}
                        {button("Zoom +", () => s.setZoom(s.zoom + 10))}
                      </Group>
                      <Group flow-children="horizontal" style={pair}>
                        {button("100%", () => s.setZoom(100))}
                        {button(state.mode === "pip" ? "Auto fit" : "75%", () =>
                          s.setZoom(state.mode === "pip" ? 0 : 75),
                        )}
                      </Group>
                    </>
                  )}
                </>
              )}
            </>
          )}
          {state.section === "Audio" && (
            <>
              <label>
                Browser volume · {state.volume}%
                <input
                  aria-label="Volume"
                  style={{
                    width: "100%",
                    margin: "6px 0",
                    accentColor: "#66eed0",
                  }}
                  type="range"
                  min="0"
                  max="100"
                  value={state.volume}
                  onChange={(e) => s.volume(+e.target.value)}
                />
              </label>
              <Group flow-children="horizontal" style={pair}>
                {button("Browser −", () => s.volume(state.volume - 10))}
                {button("Browser +", () => s.volume(state.volume + 10))}
              </Group>
              {state.streams ? (
                <>
                  <strong>Choose your game’s audio</strong>
                  {state.streams.map((stream) => (
                    <R.Fragment key={stream.key}>
                      {button(stream.name, () =>
                        s.update({
                          game: stream,
                          streams: null,
                          mixStatus: "",
                        }),
                      )}
                    </R.Fragment>
                  ))}
                  <Group flow-children="horizontal" style={pair}>
                    {button("Refresh audio", () => void s.mixer())}
                    {button("Cancel", () =>
                      s.update({ streams: null, mixStatus: "" }),
                    )}
                  </Group>
                </>
              ) : state.game ? (
                <>
                  <label>
                    Game volume · {state.game.level}%{" "}
                    {state.game.muted ? "(muted)" : ""}
                    <input
                      aria-label="Game volume"
                      style={{
                        width: "100%",
                        margin: "6px 0",
                        accentColor: "#66eed0",
                      }}
                      type="range"
                      min="0"
                      max="100"
                      value={Math.min(100, state.game.level)}
                      onChange={(e) => s.gameVolume(+e.target.value)}
                    />
                  </label>
                  <Group flow-children="horizontal" style={pair}>
                    {button("Game −", () =>
                      s.gameVolume(state.game!.level - 10),
                    )}
                    {button("Game +", () =>
                      s.gameVolume(state.game!.level + 10),
                    )}
                  </Group>
                  {button(
                    "Change game · " + state.game.name,
                    () => void s.mixer(),
                  )}
                  <small>Closing the last tab restores game volume.</small>
                </>
              ) : (
                button("Choose game audio", () => void s.mixer())
              )}
              {state.mixStatus && (
                <small role="status">{state.mixStatus}</small>
              )}

              {pages.length > 1 && (
                <small>
                  Browser volume and mute apply to players across all tabs.
                </small>
              )}
            </>
          )}
          {state.section === "Layout" && (
            <>
              {state.mode === "pip" && !state.hidden && (
                <PositionEditor session={s} />
              )}
              {button("Video fixes · " + (state.fitVideo ? "On" : "Off"), () =>
                s.save({ fitVideo: !state.fitVideo }),
              )}
              <small>
                Adjust small YouTube players and Twitch dialogs across all tabs.
              </small>
              {state.mode === "fullscreen" && (
                <small>Choose Back to PiP to adjust size and position.</small>
              )}
              {state.mode === "pip" &&
                [0, 2].map((start) => (
                  <Group key={start} flow-children="horizontal" style={pair}>
                    {[start, start + 1].map((c) => (
                      <R.Fragment key={c}>
                        {button(
                          (!state.position && state.corner === c ? "✓ " : "") +
                            corners[c],
                          () => s.save({ corner: c, position: undefined }),
                        )}
                      </R.Fragment>
                    ))}
                  </Group>
                ))}
              {state.mode === "pip" && (
                <>
                  <label>
                    Width · {state.size}%
                    <input
                      aria-label="Width"
                      style={{
                        width: "100%",
                        margin: "6px 0",
                        accentColor: "#66eed0",
                      }}
                      type="range"
                      min="20"
                      max="75"
                      value={state.size}
                      onChange={(e) => s.save({ size: +e.target.value })}
                    />
                  </label>
                </>
              )}
            </>
          )}
        </>
      )}
      <small style={{ color: "#9eb5c4", fontSize: 11 }}>
        {active ? s.diagnostic + " · " : ""}alpha 21
      </small>
    </Group>
  );
}
