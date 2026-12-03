#!/usr/bin/env bash
# Set up the Hushfloor factory on a persistent Linux box and install the
# continuous-production service. The dashboard toggle is the on/off switch.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

echo "Hushfloor factory setup"
echo "repo: $ROOT"

if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq ffmpeg python3 python3-pip python3-venv fonts-dejavu-core curl ca-certificates
fi

python3 -m pip install --user -q -r automation/factory/requirements.txt

if [[ ! -d studio/node_modules ]]; then
  (cd studio && npm ci --no-audit --no-fund)
fi
# the 3D renderer
(cd studio && npm install --no-audit --no-fund three@0.166.1 @remotion/three@4.0.537 @react-three/fiber@9.8.2)

mkdir -p "${FACTORY_LIBRARY:-/workspace/hushfloor/library}" \
         "${FACTORY_REMASTER:-/workspace/hushfloor/remastered}" \
         "${KOKORO_DIR:-/workspace/hushfloor/tts}"
TTS="${KOKORO_DIR:-/workspace/hushfloor/tts}"
BASE="https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"
if [[ ! -s "$TTS/kokoro-v1.0.onnx" ]]; then
  curl -fL --retry 3 -o "$TTS/kokoro-v1.0.onnx" "$BASE/kokoro-v1.0.onnx"
fi
if [[ ! -s "$TTS/voices-v1.0.bin" ]]; then
  curl -fL --retry 3 -o "$TTS/voices-v1.0.bin" "$BASE/voices-v1.0.bin"
fi

sudo mkdir -p /etc/hushfloor /opt
if [[ ! -e /opt/hushfloor ]]; then
  sudo ln -s "$ROOT" /opt/hushfloor
fi
if [[ ! -f /etc/hushfloor/factory.env ]]; then
  sudo tee /etc/hushfloor/factory.env >/dev/null <<'EOF'
# Copy from the dashboard vault. Do not commit this file.
FACTORY_KEY=
GEMINI_API_KEY=
SUPABASE_URL=https://jlsiabmtwkjehvitfzjt.supabase.co
FACTORY_URL=https://jlsiabmtwkjehvitfzjt.supabase.co/functions/v1/factory
FACTORY_LIBRARY=/workspace/hushfloor/library
FACTORY_REMASTER=/workspace/hushfloor/remastered
FACTORY_STORAGE=local
FACTORY_ENGINE=viz
KOKORO_DIR=/workspace/hushfloor/tts
KOKORO_VOICE=am_michael
KOKORO_SPEED=0.92
VIZ_CONCURRENCY=2
EOF
  echo "Wrote /etc/hushfloor/factory.env. Fill in FACTORY_KEY and GEMINI_API_KEY."
fi

UNIT_SRC="$ROOT/automation/factory/hushfloor-factory.service"
if command -v systemctl >/dev/null 2>&1; then
  sudo cp "$UNIT_SRC" /etc/systemd/system/hushfloor-factory.service
  sudo systemctl daemon-reload
  sudo systemctl enable hushfloor-factory.service
  echo "Service installed. It stays idle until Continuous production is ON in the dashboard."
  echo "Start it now: sudo systemctl restart hushfloor-factory"
else
  echo "systemd not available. Run the supervisor yourself:"
  echo "  python3 automation/factory/supervise.py"
fi

echo
echo "Deps: ffmpeg, python3, node, Chrome (Remotion downloads a headless shell), Kokoro weights."
echo "Env:  FACTORY_KEY, GEMINI_API_KEY, SUPABASE_URL (see /etc/hushfloor/factory.env)."
echo "The service reads settings.factory.continuous from the factory gateway."
echo "Turn it ON in the dashboard. Turn it OFF there to stop new episodes."
