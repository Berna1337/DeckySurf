import asyncio
import json
import os

# Only a bounded volume and a boolean mute flag can be supplied by the UI.
_PLAYER = r"""
(() => {
  const level = LEVEL_VALUE, mute = MUTE_VALUE;
  const players = [];
  function collect(root) {
    if (!root) return;
    players.push(...root.querySelectorAll('audio,video'));
    for (const frame of root.querySelectorAll('iframe')) {
      try { collect(frame.contentDocument); } catch {}
    }
  }
  collect(document);
  const playing = players.filter(m => !m.paused && !m.ended);
  const media = playing.find(m => m.webkitAudioDecodedByteCount > 0) ||
                playing[0] || players.find(m => m.readyState > 0) || players[0];
  if (!media) return {found:false};
  if (level !== null) media.volume = level / 100;
  if (mute !== null) media.muted = mute;
  return {found:true, muted:media.muted, level:Math.round(media.volume*100)};
})()
"""

async def pactl(*args):
    runtime = f"/run/user/{os.geteuid()}"
    proc = await asyncio.create_subprocess_exec(
        "/usr/bin/pactl", *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
        env={"HOME": os.path.expanduser("~"), "XDG_RUNTIME_DIR": runtime,
             "PULSE_SERVER": f"unix:{runtime}/pulse/native", "LC_ALL": "C.UTF-8"})
    try:
        data, _ = await asyncio.wait_for(proc.communicate(), 2)
    except asyncio.TimeoutError:
        if proc.returncode is None:
            proc.kill()
        await proc.wait()
        raise
    if proc.returncode:
        raise OSError("Mixer unavailable")
    return data


def game_streams(rows):
    if not isinstance(rows, list):
        raise ValueError("Invalid mixer response")
    for row in rows:
        if not isinstance(row, dict):
            continue
        props, index, volume = row.get("properties"), row.get("index"), row.get("volume")
        if not isinstance(props, dict) or type(index) is not int or index < 0 or not isinstance(volume, dict):
            continue
        binary = str(props.get("application.process.binary") or "").split("/")[-1]
        name = str(props.get("application.name") or binary or "Audio")
        if props.get("media.role") in ("event", "notification", "phone", "communication"):
            continue
        if any(v.lower() in ("steam", "steamwebhelper", "steam webhelper", "steam client webhelper",
                             "discord", "discordcanary", "discordptb") for v in (binary, name)):
            continue
        values = [ch.get("value") for ch in volume.values() if isinstance(ch, dict)]
        if len(values) != len(volume) or not values or any(type(v) is not int or v < 0 for v in values):
            continue
        # PipeWire's serial differentiates recycled node IDs. Do not expose media titles.
        identity = [index, props.get("object.serial"), props.get("application.process.id"), binary, name]
        label = " ".join(name.split())[:48] + f" · #{index}"
        yield {"key": json.dumps(identity), "name": label, "level": round(max(values)*100/65536),
               "muted": row.get("mute") is True}, index, dict(zip(volume, values))
