// Fixed script in a separate Chromium world. No input values or keys are read.
(() => {
  if (window !== window.top) return;
  globalThis.cleanupDeckySurf?.();
  let sheet;
  const host = location.hostname;
  const youtube = /^(www\.|m\.)?youtube\.com$/.test(host);
  const twitch = /^(www\.|m\.|player\.)?twitch\.tv$/.test(host);
  const videoCSS = youtube
    ? `
    @media (max-height: 480px) {
      ytd-watch-flexy[fullscreen] #player-container-outer,
      ytd-watch-flexy[fullscreen] #player-container-inner,
      ytd-watch-flexy[fullscreen] #player,
      #movie_player.ytp-fullscreen, #movie_player:fullscreen {
        min-height: 0 !important; height: 100dvh !important;
        max-height: 100dvh !important; min-width: 0 !important;
      }
      #movie_player.ytp-fullscreen video.html5-main-video,
      #movie_player:fullscreen video.html5-main-video {
        inset: 0 !important; width: 100% !important; height: 100% !important;
        object-fit: contain !important;
      }
      .ytp-fullscreen .ytp-chrome-bottom {max-width: 96vw !important;left:2vw !important}
    }`
    : twitch
      ? `
    @media (max-height: 540px), (max-width: 760px) {
      [data-a-target="consent-banner"], [data-a-target="consent-banner"] > div,
      [role="dialog"][aria-modal="true"], #onetrust-banner-sdk {
        max-height: 90dvh !important; max-width: 98vw !important;
        min-width: 0 !important; overflow: auto !important; box-sizing: border-box !important;
      }
      [data-a-target="consent-banner"] button { white-space: normal !important; }
      [data-a-target="video-player"], .video-player__container {
        min-height: 0 !important; min-width: 0 !important; max-height: 100dvh !important;
      }
      [data-a-target="video-player"]:fullscreen video {object-fit:contain !important;}
    }`
      : "";
  // A resize can move the caret behind the keyboard. Leave focus and
  // selection alone; only scroll fields that have actually moved offscreen.
  let frame;
  function reveal() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const field = document.activeElement;
      if (
        !field?.matches(
          'input,textarea,[contenteditable="true"],[role="textbox"]',
        )
      )
        return;
      const rect = field.getBoundingClientRect();
      if (
        rect.top < 0 ||
        rect.bottom > innerHeight ||
        rect.left < 0 ||
        rect.right > innerWidth
      )
        field.scrollIntoView({
          block: "nearest",
          inline: "nearest",
          behavior: "instant",
        });
    });
  }
  window.addEventListener("resize", reveal);
  globalThis.cleanupDeckySurf = () => {
    window.removeEventListener("resize", reveal);
    cancelAnimationFrame(frame);
    if (sheet)
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (s) => s !== sheet,
      );
  };
  if (FIT_VIDEO && videoCSS) {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(videoCSS);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
})();
