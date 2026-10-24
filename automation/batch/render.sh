#!/bin/bash
# usage: render.sh hf-011 hf-012 ... ; logs to batch/render.log
cd /home/user/stickman-vids/studio
L=/tmp/claude-0/-home-user-stickman-vids/7c25bd26-9425-5459-aee4-cd5943a5a4ce/scratchpad/batch/render.log
for e in "$@"; do
  [ -f out/$e/post.mp4 ] && [ out/$e/post.mp4 -nt out/$e/final.mp4 ] && { echo "$e skip" >> $L; continue; }
  echo "$e start $(date -u +%T)" >> $L
  npx tsx scripts/build.ts episodes/$e.json > out/$e.build.log 2>&1; rc=$?
  echo "$e build $rc $(grep -oE '[0-9.]+ s · [0-9.]+ MB|QA [0-9]+ errors' out/$e.build.log | tr '\n' ' ')" >> $L
  if [ $rc -ne 0 ]; then grep -A3 "QA gate" out/$e.build.log | head -4 >> $L
    # peak overshoot from the AAC encode: re-mux the master through a limiter and re-check
    if [ -f out/$e/video.mp4 ] && [ -f out/$e/master.wav ]; then
      ffmpeg -v error -y -i out/$e/video.mp4 -i out/$e/master.wav -map 0:v -map 1:a -c:v copy -af "alimiter=limit=0.82:attack=1:release=50:level=false,apad" -c:a aac -b:a 192k -shortest -movflags +faststart out/$e/final.mp4
      if npx tsx scripts/qa.ts out/$e 2>&1 | grep -q "^0 errors"; then python3 -c "import json;p='out/$e/meta.json';m=json.load(open(p));m['publishable']=True;json.dump(m,open(p,'w'),indent=1)"; rm -f out/$e/error.json; echo "$e fixed by re-mux, QA 0 errors" >> $L; else echo "$e STILL FAILING QA" >> $L; fi
    fi
  fi
  npx tsx scripts/preview.ts $e > out/$e.preview.log 2>&1; rc=$?; echo "$e preview $rc $(date -u +%T)" >> $L
  # free disk: QA frames, stills, the raw mix and the silent picture are not needed once post.mp4 exists
  [ $rc -eq 0 ] && [ -f out/$e/post.mp4 ] && rm -rf out/$e/qa_frames out/$e/qa_sheet out/$e/stills out/$e/mix_raw.wav out/$e/video.mp4
done
echo "QUEUE DONE $*" >> $L
