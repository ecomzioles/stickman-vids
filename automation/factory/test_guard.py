import guard
v = lambda n: [{'status': 'scheduled'}] * n
assert guard.clamp_ahead(99) == 30 and guard.clamp_ahead(None) == 3
assert guard.allowed_new_videos(v(110), 8) == 0
assert guard.allowed_new_videos(v(50), 30) == 10
assert guard.allowed_new_videos(v(0), 8, used_mb=1000) == 0
assert guard.allowed_new_videos(v(0), 8, used_mb=100, avg_mb=8) == 8
print('guard ok')
assert guard.allowed_new_videos(v(76), 50, cap=guard.cap_for('github')) == 50
assert guard.allowed_new_videos(v(76), 50, cap=guard.cap_for('supabase')) == 0
