#!/usr/bin/env bash
# Upload a GLB as a Roblox Model asset and print the asset ID.
# Usage: art/upload.sh art/build/thing.glb "Display Name"
set -euo pipefail
FILE="$1"; NAME="$2"
REQ=$(printf '{"assetType":"Model","displayName":"%s","description":"Salvage Zero","creationContext":{"creator":{"userId":"12098859213"}}}' "$NAME")
OP=$(curl -sS --fail-with-body -X POST https://apis.roblox.com/assets/v1/assets \
  -H "x-api-key: ${ROBLOX_API_KEY:-injected-by-proxy}" \
  --form-string "request=${REQ}" -F "fileContent=@${FILE};type=model/gltf-binary" \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['operationId'])")
for _ in $(seq 1 12); do
  sleep 6
  OUT=$(curl -sS "https://apis.roblox.com/assets/v1/operations/${OP}" -H "x-api-key: ${ROBLOX_API_KEY:-injected-by-proxy}")
  if echo "$OUT" | grep -q '"done":true'; then echo "$OUT"; exit 0; fi
done
echo "still processing: operation ${OP}" >&2; exit 1
