# usage: vi.sh name,id,date,sig ...
cd /home/user/stickman-vids/studio
for x in "$@"; do IFS=, read n id d s <<< "$x"
 r=$(npx tsx scripts/voice-import.ts $n "https://temp.4d4f16c61d89ec64e760039c4ec50717.r2.cloudflarestorage.com/747475/elevenlabs/text_to_speech/response/$id?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=7685aa30fee07632b83ea58979a398d0%2F20261023%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=$d&X-Amz-Expires=3600&X-Amz-Signature=$s&X-Amz-SignedHeaders=host" 2>&1 | tail -1); echo "$n $r"; done
