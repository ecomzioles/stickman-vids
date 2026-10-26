"""Storage guard: the factory may never queue more video than the 1 GB bucket can hold."""
MAX_AHEAD_DAYS = 14
QUEUE_CAP = 60            # scheduled videos allowed at once (~8 MB each -> ~500 MB, leaves headroom)
DEFAULT_MB = 8.5
BUCKET_MB = 1024
STOP_AT = 0.85            # stop making videos once the bucket is this full

def clamp_ahead(days):
    return max(1, min(int(days or 3), MAX_AHEAD_DAYS))

def queued_videos(vault):
    return sum(1 for v in vault if v.get('status') == 'scheduled')

def allowed_new_videos(vault, want_videos, used_mb=None, avg_mb=DEFAULT_MB):
    """How many new videos may be made right now (0 when the queue or the bucket is full)."""
    room = QUEUE_CAP - queued_videos(vault)
    if used_mb is not None:
        room = min(room, int((BUCKET_MB * STOP_AT - used_mb) / max(avg_mb, 1)))
    return max(0, min(int(want_videos), room))
