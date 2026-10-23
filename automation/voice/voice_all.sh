# Voice every episode that still has no take, then render them after the current render queue finishes.
# usage: bash automation/voice/voice_all.sh hf-027 hf-028 ...
cd /home/user/stickman-vids
LOG=${LOG:-/tmp/claude-0/-home-user-stickman-vids/7c25bd26-9425-5459-aee4-cd5943a5a4ce/scratchpad/batch/voice.log}
python3 automation/voice/kokoro_voice.py "$@" 2>&1 | grep -v -i warn >> "$LOG"
while pgrep -f "automation/batch/render.sh" >/dev/null; do sleep 60; done
bash automation/batch/render.sh "$@"
