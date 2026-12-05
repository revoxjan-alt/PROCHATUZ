#!/usr/bin/env bash
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js kerak: https://nodejs.org"; exit 1; }
node server.js
