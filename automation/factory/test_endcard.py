"""End-card detector: a navy tail is cut, a bright video is left alone."""
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import endcard

def make(path, parts):
    inputs, filters = [], []
    for i, (color, dur) in enumerate(parts):
        inputs += ['-f', 'lavfi', '-i', f'color=c={color}:s=160x284:d={dur}:r=10,format=yuv420p']
        filters.append(f'[{i}:v]')
    filt = ''.join(filters) + f'concat=n={len(parts)}:v=1:a=0'
    subprocess.check_call(['ffmpeg', '-y', '-v', 'error', *inputs, '-filter_complex', filt, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path])

os.makedirs('/tmp/endcard-test', exist_ok=True)
card = '/tmp/endcard-test/card.mp4'
plain = '/tmp/endcard-test/plain.mp4'
make(card, [('0x335577', 7), ('0x070B1A', 3)])
make(plain, [('0x335577', 6), ('0x224433', 4)])
cut = endcard.end_card_start(card)
assert cut is not None and 6.4 <= cut <= 7.6, cut
assert endcard.end_card_start(plain) is None
assert 'on my profile' in endcard.strip_baked_times('Part 2 tonight at 18:15. Follow.') or 'Follow' in endcard.strip_baked_times('Follow. Part 2 tonight at 18:15.')
gone = endcard.strip_baked_times('See you tonight at 18:15 and at 6:15 PM. A new story starts tomorrow. The well pulls.')
assert '18:15' not in gone and '6:15' not in gone and 'tomorrow' not in gone, gone
assert 'tomorrow' in endcard.strip_baked_times('The flood is not till tomorrow, pal.')
print('endcard ok', cut)
