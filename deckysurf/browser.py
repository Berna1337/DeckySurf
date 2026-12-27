import asyncio
from pathlib import Path
import re

_PAGE = Path(__file__).with_name("page.js").read_text(encoding="utf-8")
_CEF = "127.0.0.1:8080"


class _ViewConnection:
    """One owned browser target. A slow or broken tab never blocks its siblings."""

    def __init__(self):
        self.lock = asyncio.Lock()
        self.http = self.ws = None
        self.serial = 0
        self.closed = False
        self.script_id = None
        self.script_lock = asyncio.Lock()

    async def configure(self, fit):
        async with self.script_lock:
            if self.script_id:
                removed = await self.request("Page.removeScriptToEvaluateOnNewDocument",
                                             {"identifier": self.script_id})
                if removed is None:
                    return False
                self.script_id = None
            result = await self.request("Page.addScriptToEvaluateOnNewDocument", {
                "source": _PAGE.replace("FIT_VIDEO", "true" if fit else "false"),
                "worldName": "DeckySurfLayout", "runImmediately": True,
            })
            self.script_id = (result or {}).get("identifier")
            return bool(self.script_id)


    async def _disconnect(self):
        if self.http:
            await self.http.close()
        self.http = self.ws = None

    async def close(self):
        self.closed = True
        async with self.lock:
            await self._disconnect()

    async def bind(self, token):
        async with self.lock:
            if self.closed:
                return False
            if self.ws is not None:
                return True
            try:
                # Decky ships aiohttp. Keep ordinary browsing usable without it.
                import aiohttp
                self.http = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=1))
                for _ in range(12):
                    if self.closed:
                        break
                    async with self.http.get(f"http://{_CEF}/json", allow_redirects=False) as response:
                        target = owned_target(await response.json(content_type=None), token)
                    if target:
                        self.ws = await asyncio.wait_for(self.http.ws_connect(
                            f"ws://{_CEF}/devtools/page/" + target), 1)
                        return not self.closed
                    await asyncio.sleep(.075)
            except Exception:
                pass
            await self._disconnect()
            return False

    async def request(self, method, params):
        async with self.lock:
            if self.closed or not self.ws:
                return None
            try:
                self.serial += 1
                await self.ws.send_json(dict(id=self.serial, method=method, params=params))
                for _ in range(16):
                    response = await asyncio.wait_for(self.ws.receive_json(), 1)
                    if response.get("id") == self.serial:
                        return response.get("result")
            except Exception:
                await self._disconnect()
            return None


def viewport(width, height, percent):
    """Keep the physical surface unchanged and scale the virtual page into it."""
    if any(type(n) is not int for n in (width, height, percent)):
        raise ValueError("Integer dimensions required")
    if not (1 <= width <= 8192 and 1 <= height <= 8192 and 25 <= percent <= 200):
        raise ValueError("Invalid viewport")
    if percent == 100:
        return "Emulation.clearDeviceMetricsOverride", {}
    scale = percent / 100
    return "Emulation.setDeviceMetricsOverride", {
        "width": round(width / scale), "height": round(height / scale),
        "mobile": False, "deviceScaleFactor": 0, "scale": scale,
        "dontSetVisibleSize": True,
    }


def owned_target(tabs, token):
    # Never attach by domain, page title, list order or user-provided socket URL.
    matches = [t for t in tabs if t.get("type") == "page"
               and t.get("url") == "about:blank#deckysurf-" + token]
    if len(matches) != 1:
        return None
    target = matches[0].get("id", "")
    return target if re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", target) else None
