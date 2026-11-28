"""Detect the baked navy end card (last 6–8 s) and strip slot times from text."""
import re, subprocess
import numpy as np

# "tonight at 18:15", "6:15 PM", "new story tomorrow". Not story lines like "not till tomorrow".
BAKED = re.compile(
    r"\b(?:tonight|today|tomorrow)\s+at\s+\d{1,2}[:.]\d{2}(?:\s*[ap]\.?m\.?)?\b"
    r"|\b\d{1,2}[:.]\d{2}\s*[ap]\.?m\.?\b"
    r"|\b(?:a )?new story (?:starts )?tomorrow\b",
    re.I,
)
NAVY = np.array([7, 11, 26], dtype=np.float32)


def strip_baked_times(text: str) -> str:
    s = BAKED.sub('', text or '')
    s = re.sub(r'\s{2,}', ' ', s)
    s = re.sub(r'\s+([,.])', r'\1', s).strip(' ,')
    return s


def probe_duration(path: str) -> float:
    out = subprocess.check_output(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
        text=True,
    )
    return float(out.strip() or 0)


def end_card_start(path: str, window: float = 12.0, min_run: float = 1.6) -> float | None:
    """Seconds where a flat navy card begins, if one fills the tail of the file.

    Samples the last `window` seconds. A frame is a card when it is close to
    #070B1A and almost flat. Returns the start of the trailing solid run.
    """
    dur = probe_duration(path)
    if dur < 3:
        return None
    start = max(0.0, dur - window)
    w, h, fps = 24, 24, 4
    raw = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-ss', f'{start:.3f}', '-i', path,
        '-vf', f'fps={fps},scale={w}:{h}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
    ])
    frame = w * h * 3
    n = len(raw) // frame
    if n < 3:
        return None
    arr = np.frombuffer(raw[: n * frame], dtype=np.uint8).reshape(n, h, w, 3).astype(np.float32)
    mean = arr.mean(axis=(1, 2))
    std = arr.std(axis=(1, 2)).mean(axis=1)
    close = np.max(np.abs(mean - NAVY), axis=1) < 30
    flat = std < 18
    card = close & flat
    # trailing run, walking back from the last frame
    run = 0
    for flag in card[::-1]:
        if not flag:
            break
        run += 1
    if run < min_run * fps:
        return None
    begin = n - run
    at = start + begin / fps
    # only the closing card, not a dark shot in the middle of the story
    if dur - at > 10:
        return None
    if at < 1:
        return None
    return round(at, 2)
