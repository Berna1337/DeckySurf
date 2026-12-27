export type ReactAPI = typeof import("react");
declare const SP_REACT: ReactAPI;
export const React = SP_REACT;
export const R = React;
export type Preferences = {
  pins?: string[];
  labels?: Record<string, string>;
  position?: [number, number];
  fitVideo?: boolean;
  bookmarks: string[];
  corner: number;
  size: number;
};
export type Mode = "closed" | "pip" | "fullscreen";
export type Stream = {
  key: string;
  name: string;
  level: number;
  muted: boolean;
};
export type MixResult = { streams?: Stream[]; ok?: boolean; error?: string };
export const tabLimit = 4;
export const sections = ["Page", "Audio", "Layout"] as const;
export type State = Preferences & {
  pins: string[];
  labels: Record<string, string>;
  section: (typeof sections)[number];
  draft: string;
  launcher?: "new" | "replace";
  mode: Mode;
  pipZoom: number;
  fullZoom: number;
  zoomStatus: "Connecting" | "Applying" | "Ready" | "Unavailable";
  address: string;
  streams: Stream[] | null;
  game?: Stream;
  mixStatus: string;
  volume: number;
  muted: boolean;
  hidden: boolean;
  notice: string;
};
export type AudioReport =
  | { found: false }
  | {
      found: true;
      level: number;
      muted: boolean;
    };
export type Browser = {
  SetWindowStackingOrder?(order: number): void;
  SetFocus?(focused: boolean): void;

  SetVisible(v: boolean): void;
  SetBounds(x: number, y: number, w: number, h: number): void;
  SetIgnoreInputEvents?(ignore: boolean): void;
  SetIgnoreMouseEvents?(ignore: boolean): void;
  SetAcceptsInput?(enabled: boolean): void;
  GoBack?(): void;
  GoForward?(): void;
  Reload?(): void;
  ExecuteJavascript?(code: string): void;
  RunJavascript?(code: string): void;
};
export type KeyboardRef = { ShowVirtualKeyboard(): void };
export type KeyboardManager = {
  KeyboardLocation?: string;
  IsShowingVirtualKeyboard?: {
    Subscribe?(listener: (visible: boolean) => void): { Unsubscribe(): void };
    Value: boolean;
  };
};
export type View = {
  m_refKeyboard?: KeyboardRef;
  m_VirtualKeyboardManager?: KeyboardManager;
  GetBrowser(): Browser;
  LoadURL(url: string): void;
  Destroy(): void;
};
export type Tab = {
  token: string;
  view: View;
  address: string;
  binding: boolean;
  connected: boolean;
  pipZoom: number;
  fullZoom: number;
};
export type Composition = {
  AddMinimumCompositionStateRequest(level: number, owner: string): void;
  RemoveMinimumCompositionStateRequest(level: number, owner: string): void;
};
export type Host = {
  VirtualKeyboardManager?: KeyboardManager;
  CreateBrowserView(key: string): View;
  BrowserWindow?: {
    document?: Document;
    innerWidth: number;
    innerHeight: number;
  };
  CompositionStateStore?: Composition;
};
export const owner = "DeckySurf.PiP";
export const notification = 1; // Steam draws the UI but leaves game input with the game.

export type Api = {
  routerHook: {
    addGlobalComponent(key: string, component: () => React.ReactNode): void;
    removeGlobalComponent(key: string): void;
  };
  call(
    method: "player_audio",
    token: string,
    level: number | null,
    mute: boolean | null,
  ): Promise<AudioReport | null>;
  call(
    method: "game_audio",
    key?: string,
    level?: number,
    token?: string,
  ): Promise<MixResult>;
  call(method: "read_preferences"): Promise<Preferences>;
  call(method: string, ...args: unknown[]): Promise<boolean>;
};
declare global {
  const DFL: {
    getGamepadNavigationTrees?(): Array<{
      id: string;
      m_Root?: { m_element?: HTMLElement };
    }>;
    Router?: { WindowStore?: { GamepadUIMainWindowInstance?: Host } };
    findModuleChild?(fn: (m: unknown) => unknown): unknown;
    Navigation?: { CloseSideMenus?(): void };
    Focusable?: React.ComponentType<
      React.HTMLAttributes<HTMLDivElement> & { "flow-children"?: string }
    >;
    TextField?: React.ComponentType<
      React.InputHTMLAttributes<HTMLInputElement> & { label: string }
    >;
    DialogButton?: React.ComponentType<{
      onClick: () => void;
      children: React.ReactNode;
      style: React.CSSProperties;
    }>;
  };
  interface Window {
    __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit: {
      connect(v: number, name: string): Api;
    };
  }
}
export const sites = [
  ["Google", "https://www.google.com/"],
  ["Stremio", "https://web.stremio.com/"],
  ["YouTube", "https://www.youtube.com/"],
  ["Twitch", "https://www.twitch.tv/"],
];
export const corners = ["Top left", "Top right", "Bottom left", "Bottom right"];
export function address(raw: string) {
  const value = raw.trim();
  if (!value || value.length > 2048 || /[\s\\]/.test(value)) throw Error();
  const url = new URL(value.includes("://") ? value : "https://" + value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !url.hostname ||
    url.href.length > 2048
  )
    throw Error();
  return url.href;
}
