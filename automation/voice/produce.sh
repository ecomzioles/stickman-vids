# Fresh voice (free, local Kokoro) + render for episodes, in order. Waits for any other render queue first.
# usage: bash automation/voice/produce.sh hf-011 hf-012 ...
cd /home/user/stickman-vids/studio
L=${LOG:-/tmp/claude-0/-home-user-stickman-vids/7c25bd26-9425-5459-aee4-cd5943a5a4ce/scratchpad/batch/voice.log}
for e in "$@"; do
  [ -f out/$e/voice/raw.mp3 ] && continue
  npx tsx scripts/build.ts episodes/$e.json > out/$e.voicereq.log 2>&1   # stops at the voice step (exit 10) and writes tts-request.json
  python3 -u ../automation/voice/kokoro_voice.py $e >> $L 2>&1
done
while pgrep -f "automation/batch/render.sh" >/dev/null; do sleep 60; done
bash ../automation/batch/render.sh "$@"
