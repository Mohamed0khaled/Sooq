#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1
echo ""
echo "  Starting the store... open http://localhost:3000"
echo ""
node server.js
