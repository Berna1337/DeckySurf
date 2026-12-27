import { initialLinks, readLinks } from "./bookmarks";
import { followKeyboard } from "./keyboard";
import { address, sites, owner, notification, tabLimit } from "./types";
import type {
  Api,
  AudioReport,
  Browser,
  Composition,
  Host,
  MixResult,
  Preferences,
  State,
  Tab,
  View,
} from "./types";
import { area, rectangle } from "./layout";
export class Session {
  state: State = {
    mode: "closed",
    draft: "",
    section: "Page",
    pipZoom: 0,
    fullZoom: 100,
    zoomStatus: "Connecting",
    address: "",
    streams: null,
    mixStatus: "",
    volume: 100,
    muted: false,
    hidden: false,
    notice: "",
    ...initialLinks,
    fitVideo: true,
    corner: 0,
    size: 32,
  };
  private tabs: Tab[] = [];
  private current?: Tab;
  private get view() {
    return this.current?.view;
  }
  private get token() {
    return this.current?.token ?? "";
  }
  get pages() {
    return this.tabs.map((tab) => {
      const host = new URL(tab.address).hostname;
      return {
        id: tab.token,
        name: host.replace(/^www\./, ""),
        label:
          this.state.labels[tab.address] ??
          sites.find(([, url]) => new URL(url).hostname === host)?.[0] ??
          host.replace(/^www\./, ""),
        selected: tab === this.current,
      };
    });
  }
  private audioSeq = 0;
  private audioTimer?: number;
  private scaleKey = "";
  private sequence = 0;
  private sizeTimer?: number;
  private layer = notification;
  get zoom() {
    if (this.state.mode === "fullscreen") return this.state.fullZoom;
    const width = this.bounds()[2];
    return (
      this.state.pipZoom ||
      Math.min(100, Math.max(25, Math.floor((width / 640) * 100)))
    );
  }
  setZoom(percent: number) {
    const value = Math.max(25, Math.min(200, percent));
    this.update(
      this.state.mode === "fullscreen"
        ? { fullZoom: value }
        : { pipZoom: percent === 0 ? 0 : value },
    );
    this.scaleKey = "";
    this.applyScale();
  }
  private applyScale() {
    if (!this.current?.connected) return;
    const [, , width, height] = this.bounds();
    const percent = this.zoom;
    const key = [width, height, percent].join(":");
    if (this.scaleKey === key) return;
    this.scaleKey = key;
    const seq = ++this.sequence;
    const token = this.token;
    window.clearTimeout(this.sizeTimer);
    this.update({ zoomStatus: "Applying" });
    this.sizeTimer = window.setTimeout(async () => {
      let ok = false;
      try {
        ok = await this.api.call("scale_view", token, width, height, percent);
      } catch {}
      if (seq === this.sequence && token === this.token)
        this.update({ zoomStatus: ok ? "Ready" : "Unavailable" });
    }, 65);
  }
  private async bind(tab: Tab) {
    const { view, token } = tab;
    let timer: number | undefined;
    let ok = false;
    try {
      view.LoadURL("about:blank#deckysurf-" + token);
      ok = await Promise.race([
        this.api.call("bind_view", token),
        new Promise<false>((resolve) => {
          timer = window.setTimeout(() => resolve(false), 2400);
        }),
      ]);
    } catch {
    } finally {
      window.clearTimeout(timer);
    }
    if (!this.tabs.includes(tab)) return;
    tab.connected = ok;
    if (ok) await this.configure(tab);
    if (!this.tabs.includes(tab)) return;
    tab.binding = false;
    if (!ok) {
      void this.api.call("release_view", token, false).catch(() => {});
      if (this.current === tab) this.update({ zoomStatus: "Unavailable" });
    }
    try {
      // A quick switch can happen while the DevTools connection is pending.
      view.LoadURL(tab.address);
      if (this.current === tab && !this.state.hidden) {
        this.inputEnabled = undefined;
        this.refresh();
      } else this.park(tab);
    } catch {
      this.closeTab(tab, "Steam could not load this page.");
    }
  }
  // Resizing for the on-screen keyboard must not release the text field's focus.
  private inputEnabled?: boolean;
  private setInput(browser: Browser, enabled: boolean) {
    if (!enabled) {
      try {
        browser.SetFocus?.(false);
      } catch {}
    }
    try {
      browser.SetIgnoreInputEvents?.(!enabled);
    } catch {}
    try {
      browser.SetIgnoreMouseEvents?.(!enabled);
    } catch {}
    try {
      browser.SetAcceptsInput?.(enabled);
    } catch {}
  }
  private park(tab: Tab) {
    const browser = tab.view.GetBrowser();
    browser.SetVisible(false);
    this.setInput(browser, false);
    if (tab === this.current) this.inputEnabled = undefined;
  }
  private keyboardTimer?: number;
  private canType(tab: Tab) {
    return (
      this.current === tab &&
      !this.state.hidden &&
      !this.state.launcher &&
      (this.panelOpen || this.state.mode === "fullscreen")
    );
  }
  // Steam can dismiss its keyboard without moving the caret. Another click
  // on the same field then need not produce a new browser focus event.
  showKeyboard() {
    const tab = this.current;
    if (!tab || !this.canType(tab)) return;
    window.clearTimeout(this.keyboardTimer);
    const manager =
      tab.view.m_VirtualKeyboardManager ?? this.host?.VirtualKeyboardManager;
    const ref = tab.view.m_refKeyboard;
    if (!ref?.ShowVirtualKeyboard) {
      this.update({
        notice:
          "This Steam version has no browser keyboard control. Try STEAM + X.",
      });
      return;
    }
    try {
      tab.view.GetBrowser().SetFocus?.(true);
    } catch {}
    try {
      ref.ShowVirtualKeyboard();
      this.update({ notice: "" });
      this.keyboardTimer = window.setTimeout(() => {
        if (
          this.canType(tab) &&
          manager?.IsShowingVirtualKeyboard?.Value === false
        )
          this.update({
            notice:
              "Steam kept the browser keyboard closed. Select a text field and retry.",
          });
      }, 180);
    } catch {
      this.update({ notice: "Steam could not open the browser keyboard." });
    }
  }
  toggleHidden() {
    if (!this.current) return;
    const hidden = !this.state.hidden;
    this.cancelRetries();
    if (hidden) {
      try {
        this.park(this.current);
      } catch {
        this.update({ notice: "Steam could not hide the video." });
        return;
      }
      this.release();
    } else {
      this.acquire();
    }
    this.update({ hidden, notice: "" });
    if (!hidden) this.refresh();
  }
  switchMode(mode: "pip" | "fullscreen") {
    if (!this.view || this.state.hidden || this.state.mode === mode) return;
    this.release();
    this.layer = mode === "fullscreen" ? 2 : notification;
    this.acquire();
    this.update({ mode });
    this.refresh();
  }

  private host?: Host;
  private lease?: Composition;
  private panelOpen = false;
  private watch?: number;
  private lastRect = "";
  private retries: number[] = [];
  get direct() {
    return !!this.lease;
  }
  get diagnostic() {
    return this.lease
      ? "Native"
      : this.hasFallback
        ? "Fallback"
        : this.state.hidden
          ? "Hidden"
          : "No overlay API";
  }
  panel(open: boolean) {
    this.panelOpen = open;
    if (open && this.state.game && this.mixTimer === undefined)
      void this.mixer(false);
    if (
      open &&
      this.tabs.some((t) => t.connected) &&
      this.audioTimer === undefined
    )
      void this.audio();
    this.refresh();
  }
  private acquire() {
    if (this.lease) return;
    const store = this.host?.CompositionStateStore;
    if (
      !store?.AddMinimumCompositionStateRequest ||
      !store.RemoveMinimumCompositionStateRequest
    )
      return;
    try {
      store.AddMinimumCompositionStateRequest(this.layer, owner);
      this.lease = store;
    } catch {
      /* Use the global composition component on older Steam clients. */
    }
  }
  private release() {
    const store = this.lease;
    this.lease = undefined;
    try {
      store?.RemoveMinimumCompositionStateRequest(this.layer, owner);
    } catch {
      /* Steam window was destroyed. */
    }
  }
  private revision = 0;
  private writes = Promise.resolve();
  private listeners = new Set<() => void>();
  snapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  update(delta: Partial<State>) {
    this.state = { ...this.state, ...delta };
    this.listeners.forEach((fn) => fn());
  }
  constructor(
    private api: Api,
    private hasFallback: boolean,
  ) {
    api
      .call("read_preferences")
      .then((p) => {
        if (!this.revision) {
          this.update({
            corner: p.corner,
            size: p.size,
            position: p.position,
            fitVideo: p.fitVideo ?? true,
            ...readLinks(p),
          });
          for (const tab of this.tabs)
            if (tab.connected) void this.configure(tab);
          this.refresh();
        }
      })
      .catch(() => this.update({ notice: "Could not load preferences." }));
  }
  private async configure(tab: Tab) {
    const fit = this.state.fitVideo ?? true;
    const ok = await this.api
      .call("configure_view", tab.token, fit)
      .catch(() => false);
    if (ok === false && this.current === tab && fit !== false)
      this.update({ notice: "Page adjustments unavailable on this tab." });
  }
  save(delta: Partial<Preferences>) {
    this.revision++;
    this.update(delta);
    if (delta.fitVideo !== undefined)
      for (const tab of this.tabs) if (tab.connected) void this.configure(tab);
    const { corner, size, bookmarks, pins, labels, position, fitVideo } =
      this.state;
    this.writes = this.writes
      .then(async () => {
        await this.api.call("save_preferences", {
          corner,
          size,
          bookmarks,
          pins,
          labels,
          position,
          fitVideo,
        });
      })
      .catch(() => this.update({ notice: "Preferences could not be saved." }));
    this.refresh();
  }
  private cancelRetries() {
    this.retries.forEach((id) => window.clearTimeout(id));
    this.retries = [];
  }
  refresh = () => {
    if (!this.view || this.state.hidden) return;
    this.cancelRetries();
    this.layout();
    if (this.view)
      this.retries = [120, 500, 1300].map((ms) =>
        window.setTimeout(this.layout, ms),
      );
  };
  private layout = () => {
    if (!this.view || this.state.hidden) return;
    try {
      const browser = this.view.GetBrowser();
      const bounds = this.bounds();
      browser.SetBounds(...bounds);
      browser.SetVisible(true);
      this.lastRect = bounds.join(",");
      this.applyScale();
      try {
        browser.SetWindowStackingOrder?.(1);
      } catch {}
      const edit =
        this.panelOpen && this.state.mode === "pip" && this.dragTarget;
      if (edit) {
        const [x, y, w, h] = bounds;
        Object.assign(edit.style, {
          left: x + "px",
          top: y + "px",
          width: w + "px",
          height: h + "px",
        });
      }
      const interactive =
        !edit && (this.panelOpen || this.state.mode === "fullscreen");
      if (this.inputEnabled !== interactive) {
        this.setInput(browser, interactive);
        this.inputEnabled = interactive;
      }
    } catch {
      if (this.current)
        this.closeTab(this.current, "Steam could not position the browser.");
    }
  };
  private get keyboard() {
    return (
      this.view?.m_VirtualKeyboardManager ?? this.host?.VirtualKeyboardManager
    );
  }
  private dragTarget?: HTMLElement;
  get displayDocument() {
    try {
      return this.host?.BrowserWindow?.document;
    } catch {
      return undefined;
    }
  }
  setDragTarget(target?: HTMLElement) {
    this.dragTarget = target;
    this.refresh();
  }
  preview(delta: Partial<Preferences>) {
    this.update(delta);
    this.layout();
  }
  space() {
    return area(this.host, this.panelOpen, this.keyboard);
  }
  private bounds() {
    return rectangle(this.state, this.space());
  }
  private keyboardWatcher?: ReturnType<typeof followKeyboard>;
  private monitor() {
    if (this.watch !== undefined) return;
    this.watch = window.setInterval(() => {
      if (!this.view || this.state.hidden) return;
      this.keyboardWatcher?.sync();
      const bounds = this.bounds();
      if (this.lastRect !== bounds.join(",")) {
        this.refresh();
        this.update({});
      }
    }, 350);
  }
  private clearLayout() {
    this.keyboardWatcher?.dispose();
    this.keyboardWatcher = undefined;
    window.clearTimeout(this.keyboardTimer);
    this.cancelRetries();
    this.sequence++;
    window.clearTimeout(this.sizeTimer);
    this.scaleKey = "";
    this.lastRect = "";
  }
  private activate(tab: Tab, notice = "", hidden = false) {
    this.clearLayout();
    this.current = tab;
    // Keep observing while the side panel is unmounted. The layout monitor
    // also catches late measurements and clients without subscriptions.
    this.keyboardWatcher = followKeyboard(this.keyboard, () => {
      if (this.current === tab) this.refresh();
    });
    this.inputEnabled = undefined;
    if (!hidden) this.acquire();
    this.update({
      mode: this.state.mode === "closed" ? "pip" : this.state.mode,
      address: tab.address,
      hidden,
      launcher: undefined,
      draft: "",
      notice,
      pipZoom: tab.pipZoom,
      fullZoom: tab.fullZoom,
      zoomStatus: tab.binding
        ? "Connecting"
        : tab.connected
          ? "Applying"
          : "Unavailable",
    });
    this.refresh();
    if (this.current) this.monitor();
  }
  private parkCurrent() {
    const tab = this.current;
    if (!tab) return;
    tab.pipZoom = this.state.pipZoom;
    tab.fullZoom = this.state.fullZoom;
    this.park(tab);
  }
  select(token: string) {
    const next = this.tabs.find((tab) => tab.token === token);
    if (!next || next === this.current) return;
    try {
      this.parkCurrent();
    } catch {
      this.update({ notice: "Steam could not switch tabs." });
      return;
    }
    this.activate(next);
  }
  open(raw: string) {
    let url: string;
    try {
      url = address(raw);
    } catch {
      this.update({
        notice: "Enter a valid HTTPS address without credentials.",
      });
      return;
    }
    const host = DFL.Router?.WindowStore?.GamepadUIMainWindowInstance;
    if (!host?.CreateBrowserView)
      return this.update({
        notice: "Steam BrowserView unavailable on this build.",
      });
    if (this.host && this.host !== host) this.closeAll();
    if (this.current && this.state.launcher !== "new") {
      const tab = this.current;
      try {
        if (!tab.binding) tab.view.LoadURL(url);
        tab.address = url;
        this.acquire();
        this.update({
          address: url,
          launcher: undefined,
          draft: "",
          hidden: false,
          notice: "",
        });
        this.refresh();
      } catch {
        this.update({ notice: "Steam could not open this page." });
      }
      return;
    }
    if (this.tabs.length >= tabLimit)
      return this.update({
        notice: "Four tabs are open. Close a tab to add another.",
      });
    let view: View | undefined;
    let tab: Tab;
    try {
      const bytes = window.crypto.getRandomValues(new Uint8Array(16));
      const token = Array.from(bytes, (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      view = host.CreateBrowserView("deckysurf-" + token);
      tab = {
        token,
        view,
        address: url,
        binding: true,
        connected: false,
        pipZoom: 0,
        fullZoom: 100,
      };
      this.parkCurrent();
    } catch {
      try {
        view?.Destroy();
      } catch {}
      this.refresh();
      return this.update({ notice: "Steam could not open another tab." });
    }
    this.host = host;
    this.tabs.push(tab);
    this.activate(tab);
    if (this.tabs.includes(tab)) void this.bind(tab);
  }
  navigate(key: "GoBack" | "GoForward" | "Reload") {
    const b = this.view?.GetBrowser();
    try {
      if (!b?.[key]) throw Error();
      b[key]();
    } catch {
      this.update({ notice: "Navigation unavailable on this Steam build." });
    }
  }
  private mixTimer?: number;
  private mixSeq = 0;
  async mixer(pick = true) {
    if (this.mixTimer !== undefined) {
      await new Promise((resolve) => window.setTimeout(resolve, 130));
      if (!this.view || this.mixTimer !== undefined) return;
    }
    const seq = ++this.mixSeq;
    const key = this.state.game?.key;
    this.update({ mixStatus: "Reading game audio…", streams: null });
    const result: MixResult = await this.api
      .call("game_audio")
      .catch(() => ({ error: "unavailable" }));
    if (seq !== this.mixSeq) return;
    if (!result?.streams)
      return this.update({
        game: undefined,
        mixStatus: "SteamOS mixer unavailable. Browser volume still works.",
      });
    const game = result.streams.find((x) => x.key === key);
    this.update({
      game,
      streams: pick || !game ? result.streams : null,
      mixStatus: !result.streams.length
        ? "Start game audio, then refresh."
        : key && !game
          ? "Game stream changed. Select it again."
          : "",
    });
  }
  gameVolume(value: number) {
    const game = this.state.game;
    if (!game) return;
    const level = Math.min(100, Math.max(0, Math.round(value)));
    const seq = ++this.mixSeq;
    window.clearTimeout(this.mixTimer);
    this.update({ game: { ...game, level }, mixStatus: "" });
    this.mixTimer = window.setTimeout(async () => {
      this.mixTimer = undefined;
      const result: MixResult = await this.api
        .call("game_audio", game.key, level, this.token)
        .catch(() => ({ error: "unavailable" }));
      if (seq === this.mixSeq && !result?.ok)
        this.update({
          game: undefined,
          streams: null,
          mixStatus:
            result?.error === "gone"
              ? "Game stream changed. Select it again."
              : "Could not set game volume. Refresh the mixer.",
        });
    }, 120);
  }
  dismissMixer() {
    this.mixSeq++;
    window.clearTimeout(this.mixTimer);
    this.mixTimer = undefined;
    this.update({ streams: null, mixStatus: "", game: undefined });
  }
  volume(value: number) {
    const level = Math.min(100, Math.max(0, Math.round(value)));
    this.update({ volume: level });
    window.clearTimeout(this.audioTimer);
    this.audioSeq++;
    const targets = this.tabs.slice();
    this.audioTimer = window.setTimeout(
      () => void this.audio(level, level === 0, targets),
      100,
    );
  }
  toggleMute() {
    const muted = !this.state.muted;
    const level = this.audioTimer !== undefined ? this.state.volume : null;
    void this.audio(!muted && this.state.volume === 0 ? 50 : level, muted);
  }
  async audio(
    level: number | null = null,
    mute: boolean | null = null,
    targets = this.tabs.slice(),
  ) {
    window.clearTimeout(this.audioTimer);
    this.audioTimer = undefined;
    const seq = ++this.audioSeq;
    const reading = level === null && mute === null;
    // Keep controls useful while reading a guide over a background video.
    const reports = await Promise.all(
      targets.map(async (tab) => {
        if (!this.tabs.includes(tab)) return null;
        let report: AudioReport | null = null;
        if (tab.connected) {
          try {
            report = await this.api.call(
              "player_audio",
              tab.token,
              level,
              mute,
            );
          } catch {}
        }
        if (seq !== this.audioSeq || !this.tabs.includes(tab)) return null;
        if (report || reading) return report;
        try {
          const b = tab.view.GetBrowser();
          const run = b.ExecuteJavascript ?? b.RunJavascript;
          if (run) {
            const setLevel =
              level === null ? "" : "m.volume=" + level / 100 + ";";
            run.call(
              b,
              'document.querySelectorAll("video,audio").forEach(m=>{if(!m.paused){' +
                setLevel +
                "m.muted=" +
                Boolean(mute) +
                "}})",
            );
            return "fallback" as const;
          }
        } catch {}
        return null;
      }),
    );
    if (seq !== this.audioSeq || !this.current) return;
    const report = reports.find(
      (r): r is Extract<AudioReport, { found: true }> =>
        !!r && r !== "fallback" && r.found,
    );
    if (report) {
      this.update({
        volume: report.level,
        muted: report.muted || report.level === 0,
        ...(reading ? {} : { notice: "" }),
      });
    } else if (!reading) {
      if (reports.includes("fallback"))
        this.update({
          muted: Boolean(mute),
          volume: level ?? this.state.volume,
          notice: "Player state unavailable. Use the site controls if needed.",
        });
      else
        this.update({
          notice: reports.some(Boolean)
            ? "Start playback before adjusting the audio."
            : "Use the player’s own audio controls.",
        });
    }
  }
  close() {
    if (this.current) this.closeTab(this.current);
  }
  closeAll() {
    // Drop inactive views first so teardown never flashes a background tab.
    for (const tab of [...this.tabs])
      if (tab !== this.current) this.closeTab(tab);
    this.close();
  }
  private closeTab(tab: Tab, notice = "") {
    const index = this.tabs.indexOf(tab);
    if (index < 0) return;
    this.tabs.splice(index, 1);
    void this.api
      .call("release_view", tab.token, true)
      .catch(() => false)
      .then((ok) => {
        if (ok === false && !this.current && !this.state.notice)
          this.update({
            notice: "Could not restore game volume. Check the SteamOS mixer.",
          });
      });
    try {
      tab.view.Destroy();
    } catch {
      notice = "Steam could not close the view. Restart Steam.";
    }
    if (tab !== this.current) {
      this.update({ notice });
      return;
    }
    if (this.tabs.length) {
      this.activate(
        this.tabs[Math.min(index, this.tabs.length - 1)],
        notice,
        this.state.hidden,
      );
      return;
    }
    this.current = undefined;
    this.clearLayout();
    this.dismissMixer();
    this.audioSeq++;
    window.clearTimeout(this.audioTimer);
    this.audioTimer = undefined;
    window.clearInterval(this.watch);
    this.watch = undefined;
    this.release();
    this.layer = notification;
    this.host = undefined;
    this.update({
      mode: "closed",
      section: "Page",
      launcher: undefined,
      draft: "",
      hidden: false,
      muted: false,
      volume: 100,
      address: "",
      notice,
      zoomStatus: "Connecting",
      pipZoom: 0,
      fullZoom: 100,
    });
  }
}
