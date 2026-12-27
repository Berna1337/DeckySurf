# DeckySurf

Browse a guide, watch a video or listen to a podcast while playing in Steam Deck Gaming Mode. Keep up to four tabs open and switch between fullscreen and picture-in-picture (PiP).

## Get started

1. Download the **DeckySurf ZIP** from [GitHub Releases](https://github.com/Berna1337/DeckySurf/releases) and install it through Decky’s Developer settings without unzipping it.
2. Press **…** to open Quick Access, then select **Decky → DeckySurf**.
3. Choose **Google**, **Stremio**, **YouTube** or **Twitch**, or select **Web address** with **A**, type a site such as `example.com` and choose **Open**. DeckySurf adds `https://` automatically.
4. Choose **Fullscreen** to browse. When you’re ready to play, choose **Back to PiP**, then **Return to game**.

**Return to game** only closes Quick Access. If you’re in fullscreen, the browser stays fullscreen.

## Quick launch and bookmarks

Choose **Bookmark** after entering an address, then **Pin** to add it to Quick launch. Up to six bookmarks can appear in the two-column grid.

**Manage bookmarks** lets you change a name or address, including any of the four defaults. Use **Move earlier** or **Move later** to reorder links within either list. **Unpin** keeps the bookmark. **Edit → Remove bookmark** deletes it from both lists.

## Steam Deck controls

Hold **STEAM** and move your thumb across the **right trackpad** to point at links and player controls. Keep holding **STEAM** while you click.

| Action | Control |
| --- | --- |
| Move the pointer | STEAM + right trackpad |
| Left-click | STEAM + R2 or press the right trackpad while holding STEAM |
| Right-click | STEAM + L2 |
| Scroll a page | Swipe up or down on the touchscreen |
| Type on a webpage | Select a text field, then choose Page → Show keyboard |
| Navigate the DeckySurf panel | D-pad to move, A to select |
| Zoom | Page → Zoom − or Zoom + |

In **fullscreen** and **PiP**, the page makes room for the Steam keyboard. This also works in fullscreen with Quick Access closed. Dismiss the keyboard to restore the full height.

In **PiP**, keep the DeckySurf panel open to interact with the page. Closing Quick Access sends input back to the game. In **fullscreen**, you can close Quick Access and keep browsing.

## Tabs and layout

- **New tab** opens a shortcut, bookmark or address in a separate tab. Use the numbered buttons to switch tabs without reloading.
- **Page → Open here** replaces the current page. Each tab remembers its own zoom for fullscreen and PiP.
- In **Layout**, drag the PiP window or its preview. Drag the lower-right corner to resize it, or use the corner buttons and width slider. Return to **Page** to interact with the website.
- The position and size apply to all sites. There are no per-site profiles.
- **Layout → Video fixes** adjusts small YouTube fullscreen players and makes Twitch dialogs scrollable. This switch applies to all tabs and leaves consent choices to you.

## Audio

Open **Audio → Choose game audio** while the game is playing sound. Select the game by name. If it’s missing, choose **Refresh audio**.

Adjust the game and browser separately. Browser volume and mute apply across tabs, so you can control a video while reading a guide. **Hide video** keeps your mix and lets you listen while playing. Some sites pause when hidden.

Closing the last tab or unloading DeckySurf restores the original volume of game streams that are still running.

## Privacy and limitations

DeckySurf stores bookmarks and layout settings locally. Tab labels show the launch site, which may differ from the current page after navigation. Bookmarks can include private query parameters, so avoid saving signed links.

Steam handles cookies, sign-in and media playback. Codec support, DRM, controller input and background playback can vary by site and Steam client version. Zoom and player controls use Decky’s existing local Chromium connection for DeckySurf tabs. The game mixer uses `pactl` and leaves master volume alone.

<details>
<summary>Development</summary>

Use Node 24, npm and Python 3.11+. Run npm ci --ignore-scripts then npm run package. This type-checks and compiles the frontend, runs React DOM tests against a simulated Steam host, tests Python persistence and checks the ZIP. GitHub Actions repeats this process and uploads a build artifact when the repository is hosted. Changes to the alpha version on main trigger prerelease packaging.

TypeScript checks the frontend and esbuild bundles it into one Decky entry point. The session owns browser views independently of the panel. Backend modules ship in py_modules/deckysurf. This is an independent implementation inspired by the BrowserView experiments in Raanh/DeckyPiP and rossimo/decky-pip. No upstream plugin bundle or vendored node_modules is shipped.

</details>
