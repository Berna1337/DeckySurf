import unittest
from unittest.mock import AsyncMock
from deckysurf.preferences import clean
from deckysurf.browser import _ViewConnection


class SharedLayout(unittest.TestCase):
    def test_roundtrip(self):
        urls = [f"https://site{i}.example/" for i in range(7)]
        settings = dict(bookmarks=urls, pins=urls[5::-1], labels={urls[0]: "First"},
                        corner=0, size=62, position=[71, 23], fitVideo=False)
        self.assertEqual(clean(settings), settings)
        self.assertEqual(clean(dict(settings, pins=[]))["pins"], [])
        for bad in [dict(pins=urls), dict(pins=[urls[0]]*2), dict(position=[-1, 101]),
                    dict(pins=["https://other.example"]), dict(labels={"unknown": "test"}),
                    dict(size=True), dict(position=[0, "x"]), dict(fitVideo=1)]:
            with self.assertRaises(ValueError):
                clean({**settings, **bad})


class Page(unittest.IsolatedAsyncioTestCase):
    async def test_single_isolated_script(self):
        view = _ViewConnection()
        view.request = AsyncMock(side_effect=[{"identifier":"a"}, {}, {"identifier":"b"}])
        self.assertTrue(await view.configure(True))
        self.assertTrue(await view.configure(False))
        first, remove, last = (call.args for call in view.request.await_args_list)
        self.assertEqual(first[0], "Page.addScriptToEvaluateOnNewDocument")
        self.assertEqual(first[1]["worldName"], "DeckySurfLayout")
        self.assertEqual(remove, ("Page.removeScriptToEvaluateOnNewDocument", {"identifier":"a"}))
        self.assertNotEqual(first[1]["source"], last[1]["source"])
