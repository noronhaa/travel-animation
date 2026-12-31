#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export npm_config_cache="$PWD/.cache/npm"
if curl -fsS --max-time 2 http://127.0.0.1:5181/ 2>/dev/null | grep -q '<title>TripReel'; then
   open http://127.0.0.1:5181/
   exit 0
fi
if [[ ! -x node_modules/.bin/vite ]]; then npm ci; fi
npm run build
npm run preview -- --open
