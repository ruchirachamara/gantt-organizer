#!/usr/bin/env bash
# Registers a self-hosted agent in the Azure DevOps "Default" pool (no hosted parallel-job grant).
# Usage:
#   export AZURE_DEVOPS_EXT_PAT='<PAT with Agent Pools Read & manage>'
#   ./scripts/setup-self-hosted-agent.sh
set -euo pipefail

ORG_URL="${ADO_ORG_URL:-https://dev.azure.com/ruchirafutureinminds}"
POOL="${ADO_AGENT_POOL:-Default}"
AGENT_DIR="${ADO_AGENT_DIR:-$HOME/azdo-agent-gantt}"
AGENT_NAME="${ADO_AGENT_NAME:-$(hostname -s)-gantt}"

if [ -z "${AZURE_DEVOPS_EXT_PAT:-}" ]; then
  echo "Create a PAT at: ${ORG_URL}/_usersSettings/tokens" >&2
  echo "Scopes: Agent Pools (Read & manage). Then:" >&2
  echo "  export AZURE_DEVOPS_EXT_PAT='...'" >&2
  echo "  $0" >&2
  exit 1
fi

ARCH=$(uname -m)
case "$ARCH" in
  arm64) PACKAGE="vsts-agent-osx-arm64-3.248.0.tar.gz" ;;
  *) PACKAGE="vsts-agent-osx-x64-3.248.0.tar.gz" ;;
esac

mkdir -p "$AGENT_DIR"
cd "$AGENT_DIR"
if [ ! -f ./config.sh ]; then
  echo "Downloading agent $PACKAGE ..."
  curl -fsSL "https://download.agent.dev.azure.com/agent/3.248.0/$PACKAGE" -o agent.tgz
  tar xzf agent.tgz
  rm -f agent.tgz
fi

./config.sh --unattended \
  --url "$ORG_URL" \
  --auth pat \
  --token "$AZURE_DEVOPS_EXT_PAT" \
  --pool "$POOL" \
  --agent "$AGENT_NAME" \
  --acceptTeeEula \
  --work _work \
  --replace

echo "Starting agent (Ctrl+C to stop; or run ./run.sh later from $AGENT_DIR) ..."
./run.sh
