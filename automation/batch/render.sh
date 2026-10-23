#!/bin/bash
# usage: render.sh hf-011 hf-012 ... ; logs to batch/render.log
cd /home/user/stickman-vids/studio
L=/tmp/claude-0/-home-user-stickman-vids/7c25bd26-9425-5459-aee4-cd5943a5a4ce/scratchpad/batch/render.log
for e in "$@"; do
  [ -f out/$e/post.mp4 ] && [ out/$e/post.mp4 -nt out/$e/final.mp4 ] && { echo "$e skip" >> $L; continue; }
  echo "$e start $(date -u +%T)" >> $L
  npx tsx scripts/build.ts episodes/$e.json > out/$e.build.log 2>&1; rc=$?
  echo "$e build $rc $(grep -oE '[0-9.]+ s · [0-9.]+ MB|QA [0-9]+ errors' out/$e.build.log | tr '\n' ' ')" >> $L
  if [ $rc -ne 0 ]; then grep -A3 "QA gate" out/$e.build.log | head -4 >> $L; fi
  npx tsx scripts/preview.ts $e > out/$e.preview.log 2>&1; echo "$e preview $? $(date -u +%T)" >> $L
done
echo "QUEUE DONE $*" >> $L
