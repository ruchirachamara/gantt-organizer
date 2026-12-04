#!/usr/bin/env bash
set -euo pipefail
cd /azp/agent
if [ ! -f .agent ]; then
  ./config.sh --unattended \
    --url "$AZP_URL" \
    --auth pat \
    --token "$AZP_TOKEN" \
    --pool "${AZP_POOL:-Default}" \
    --agent "${AZP_AGENT_NAME:-docker-gantt-arm}" \
    --acceptTeeEula \
    --work _work \
    --replace
fi
cleanup() {
  ./config.sh remove --unattended --auth pat --token "$AZP_TOKEN" || true
}
trap cleanup EXIT
./run.sh
