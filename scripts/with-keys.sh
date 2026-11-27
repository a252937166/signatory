#!/usr/bin/env bash
# Runs a command with the demo keys loaded from the macOS keychain, so no secret ever sits in
# a file in this repository. On other systems, set the same variables yourself (.env.example).
#
#   scripts/with-keys.sh pnpm --filter @signatory/scripts deploy
set -euo pipefail
SERVICE="${SIGNATORY_KEYCHAIN_SERVICE:-QDay Aevum Testnet}"
read_key() { security find-generic-password -s "$SERVICE" -a "$1" -w 2>/dev/null || true; }

export DEPLOYER_PRIVATE_KEY="${DEPLOYER_PRIVATE_KEY:-$(read_key deployer)}"
export RELAYER_PRIVATE_KEY="${RELAYER_PRIVATE_KEY:-$(read_key signatory-relayer)}"
export MERCHANT_PRIVATE_KEY="${MERCHANT_PRIVATE_KEY:-$(read_key signatory-merchant)}"
export DRILL_VICTIM_PRIVATE_KEY="${DRILL_VICTIM_PRIVATE_KEY:-$(read_key signatory-drill-victim)}"
export DRILL_ATTACKER_PRIVATE_KEY="${DRILL_ATTACKER_PRIVATE_KEY:-$(read_key signatory-drill-attacker)}"
export BRAKE_PRIVATE_KEY="${BRAKE_PRIVATE_KEY:-$(read_key signatory-brake)}"
export TREASURY_MNEMONIC="${TREASURY_MNEMONIC:-$(read_key signatory-treasury-mnemonic)}"
exec "$@"
