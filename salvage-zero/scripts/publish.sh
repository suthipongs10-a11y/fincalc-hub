#!/usr/bin/env bash
# Build the place with Rojo and publish it to Roblox through Open Cloud.
# The API key is injected by the environment's network secret for apis.roblox.com;
# set ROBLOX_API_KEY instead when running somewhere without it.
# Roblox Studio must NOT have the place open, or the upload fails with "Server is busy".
set -euo pipefail
cd "$(dirname "$0")/.."
UNIVERSE_ID=10785786727
PLACE_ID=127016372037695
mkdir -p build
rojo build -o build/salvage-zero.rbxl
curl -sS --fail-with-body -X POST \
  "https://apis.roblox.com/universes/v1/${UNIVERSE_ID}/places/${PLACE_ID}/versions?versionType=Published" \
  -H "x-api-key: ${ROBLOX_API_KEY:-injected-by-proxy}" \
  -H "Content-Type: application/octet-stream" \
  --data-binary @build/salvage-zero.rbxl
echo
