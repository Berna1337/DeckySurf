from urllib.parse import urlsplit


def clean(data):
    if not isinstance(data, dict):
        raise ValueError("Invalid preferences")
    urls = data.get("bookmarks", [])
    if not isinstance(urls, list) or len(urls) > 32:
        raise ValueError("Invalid bookmark count")
    for url in urls:
        if not isinstance(url, str) or len(url) > 2048:
            raise ValueError("Invalid bookmark")
        parts = urlsplit(url)
        if parts.scheme != "https" or not parts.hostname or parts.username is not None:
            raise ValueError("HTTPS bookmarks only")
    corner = data.get("corner", 0)
    size = data.get("size", 32)
    if type(corner) is not int or type(size) is not int or corner not in range(4) or size not in range(20, 76):
        raise ValueError("Invalid layout")
    result = dict(bookmarks=list(dict.fromkeys(urls)), corner=corner, size=size)
    if "position" in data:
        pos = data["position"]
        if not isinstance(pos, list) or len(pos) != 2 or any(
                type(v) is not int or not 0 <= v <= 100 for v in pos):
            raise ValueError("Invalid position")
        result["position"] = pos
    if "fitVideo" in data:
        if type(data["fitVideo"]) is not bool:
            raise ValueError("Invalid video setting")
        result["fitVideo"] = data["fitVideo"]
    if "pins" in data:
        pins = data["pins"]
        labels = data.get("labels", {})
        if (not isinstance(pins, list) or len(pins) > 6 or
                any(url not in urls for url in pins) or len(set(pins)) != len(pins)):
            raise ValueError("Invalid quick launch")
        if not isinstance(labels, dict) or any(
                url not in urls or not isinstance(label, str) or len(label) > 40
                for url, label in labels.items()):
            raise ValueError("Invalid bookmark names")
        result.update(pins=pins, labels=labels)
    return result
