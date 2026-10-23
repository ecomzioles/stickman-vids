B=/tmp/claude-0/-home-user-stickman-vids/7c25bd26-9425-5459-aee4-cd5943a5a4ce/scratchpad/batch
until grep -q "QUEUE DONE hf-011" $B/render.log; do sleep 30; done
bash $B/render.sh hf-016 hf-017 hf-018 hf-019 hf-020 hf-021 hf-022 hf-023 hf-024 hf-025 hf-026 hf-027
