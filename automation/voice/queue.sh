# One production queue, in posting order: voice (free, local) every episode that needs it, then render them all.
# usage: bash automation/voice/queue.sh hf-013 hf-014 ...   (safe to re-run; finished work is skipped)
cd /home/user/stickman-vids
bash automation/voice/produce.sh "$@"
