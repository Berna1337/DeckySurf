"""Produce a reproducible single-plugin archive without dev dependencies."""
import json
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

package = json.loads(Path("package.json").read_text())
version = package["version"]
plugin = json.loads(Path("plugin.json").read_text())["name"]
assert plugin == "DeckySurf" and package["name"] == plugin.lower()
output = Path(f"{plugin}-{version}.zip")
files = ["plugin.json", "package.json", "main.py", "dist/index.js", "README.md"]
files.append("deckysurf/page.js")
files.extend(sorted(str(p) for p in Path("deckysurf").glob("*.py")))
# Decky adds the installed py_modules directory to its import path.
def destination(name):
    prefix = "py_modules/" if name.startswith("deckysurf/") else ""
    return f"{plugin}/{prefix}{name}"


with ZipFile(output, "w") as archive:
    for name in files:
        entry = ZipInfo(destination(name))
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, Path(name).read_bytes(), compress_type=ZIP_DEFLATED)
with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert archive.namelist() == [destination(name) for name in files]
print(sha256(output.read_bytes()).hexdigest(), output)
