"""DeckySurf only persists explicitly bookmarked pages and layout preferences."""
import asyncio
import re
import json
from pathlib import Path

import decky

from deckysurf.audio import pactl, game_streams, _PLAYER
from deckysurf.browser import _ViewConnection, viewport, owned_target
from deckysurf.preferences import clean


class Plugin:
    async def _main(self):
        folder = Path(decky.DECKY_PLUGIN_SETTINGS_DIR)
        folder.mkdir(parents=True, exist_ok=True)
        self.mix_lock = asyncio.Lock()
        self.views = {}
        self.unloading = False
        self.originals = {}
        self.path = folder / "preferences.json"
        if folder.name == "DeckySurf" and not self.path.exists():
            self._import_decksurf(folder.parent / "DeckSurf" / "preferences.json")

    def _import_decksurf(self, legacy):
        """Copy validated settings from our old plugin once, leaving the original intact."""
        try:
            if legacy.parent.is_symlink() or legacy.is_symlink() or not legacy.is_file():
                return
            prefs = clean(json.loads(legacy.read_text(encoding="utf-8")))
            with self.path.open("x", encoding="utf-8") as target:
                json.dump(prefs, target)
        except (OSError, ValueError, RecursionError):
            # A missing or unreadable legacy file must not block a fresh install.
            pass

    async def _unload(self):
        async with self.mix_lock:
            self.unloading = True
            views, self.views = self.views, {}
            await self._restore_game_audio()
        await asyncio.gather(*(view.close() for view in views.values()))

    async def bind_view(self, token):
        if not isinstance(token, str) or not re.fullmatch(r"[a-f0-9]{32}", token):
            return False
        async with self.mix_lock:
            if self.unloading:
                return False
            view = self.views.get(token)
            if view is None:
                if len(self.views) >= 4:
                    return False
                self.views[token] = view = _ViewConnection()
        return await view.bind(token)

    async def release_view(self, token, closing=True):
        if not isinstance(token, str):
            return False
        restored = True
        async with self.mix_lock:
            # A debugger timeout still leaves a live browser tab and mixer.
            view = self.views.pop(token, None) if closing else self.views.get(token)
            if view and not self.views:
                restored = await self._restore_game_audio()
        if view:
            await view.close()
        return restored

    async def _restore_game_audio(self):
        # Caller holds mix_lock so a delayed write cannot overwrite the reset.
        if not self.originals:
            return True
        try:
            live = {entry["key"]: (index, channels) for entry, index, channels in
                    game_streams(json.loads(await pactl("-f", "json", "list", "sink-inputs")))}
        except (OSError, ValueError, asyncio.TimeoutError):
            return False
        for key, original in list(self.originals.items()):
            if key in live:
                index, channels = live[key]
                if original.keys() != channels.keys():
                    continue
                try:
                    await pactl("set-sink-input-volume", str(index),
                                *(str(original[channel]) for channel in channels))
                except (OSError, asyncio.TimeoutError):
                    continue
            # A vanished stream must never be restored by index alone.
            del self.originals[key]
        return not self.originals

    async def configure_view(self, token, fit):
        view = self.views.get(token) if isinstance(token, str) else None
        if not view or type(fit) is not bool:
            return False
        return await view.configure(fit)

    async def scale_view(self, token, width, height, percent):
        method, params = viewport(width, height, percent)
        return await self._request(token, method, params) is not None

    async def game_audio(self, key=None, level=None, token=None):
        """Only change an explicitly selected, still matching playback stream."""
        if key is not None and (not isinstance(key, str) or type(level) is not int or not 0 <= level <= 100):
            return {"error": "invalid"}
        async with self.mix_lock:
            try:
                if key is not None and (not isinstance(token, str) or token not in self.views):
                    return {"error": "gone"}
                streams = game_streams(json.loads(await pactl("-f", "json", "list", "sink-inputs")))
                if key is None:
                    return {"streams": [entry for entry, _, _ in streams]}
                for entry, index, channels in streams:
                    if entry["key"] == key:
                        await pactl("set-sink-input-volume", str(index), f"{level}%")
                        self.originals.setdefault(key, channels)
                        return {"ok": True}
                return {"error": "gone"}
            except (OSError, ValueError, asyncio.TimeoutError):
                return {"error": "unavailable"}

    async def player_audio(self, token, level=None, mute=None):
        if mute is not None and type(mute) is not bool:
            return None
        if level is not None and (type(level) is not int or not 0 <= level <= 100):
            return None
        result = await self._request(token, "Runtime.evaluate", {
            "expression": _PLAYER.replace("LEVEL_VALUE", json.dumps(level)).replace("MUTE_VALUE", json.dumps(mute)),
            "returnByValue": True,
        })
        data = (result or {}).get("result", {}).get("value")
        if not isinstance(data, dict):
            return None
        if data.get("found") is False:
            return {"found": False}
        if type(data.get("level")) is not int or not 0 <= data["level"] <= 100:
            return None
        return {"found": True, "level": data["level"], "muted": data.get("muted") is True}

    async def _request(self, token, method, params):
        view = self.views.get(token) if isinstance(token, str) else None
        return await view.request(method, params) if view else None

    async def read_preferences(self):
        try:
            return clean(json.loads(self.path.read_text(encoding="utf-8")))
        except (ValueError, OSError):
            return clean({})

    async def save_preferences(self, data):
        temp = self.path.with_suffix(".tmp")
        temp.write_text(json.dumps(clean(data)), encoding="utf-8")
        temp.replace(self.path)
        return True
