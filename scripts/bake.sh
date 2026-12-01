#!/bin/zsh
# Bakt de textures van pasjes en leernerf naar public/ (opnieuw draaien na wijzigingen in cards.js of de nerf).
# Vereist Google Chrome. Gebruik: npm run bake
set -e
cd "$(dirname "$0")/.."
npx vite --port 8790 --strictPort >/tmp/ooste-bake-vite.log 2>&1 &
VITE=$!
trap 'kill $VITE 2>/dev/null' EXIT
sleep 3
PROFILE=$(mktemp -d)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir="$PROFILE" \
  --virtual-time-budget=60000 --dump-dom "http://localhost:8790/ooste-website/scripts/bake.html" 2>/dev/null > /tmp/ooste-bake.html
python3 - <<'EOF'
import base64, html, json, os, re
dom = open('/tmp/ooste-bake.html').read()
m = re.search(r'<pre id="out">(.*?)</pre>', dom, re.S)
files = json.loads(html.unescape(m.group(1)))
for name, url in files.items():
    path = os.path.join('public', name); os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(base64.b64decode(url.split(',', 1)[1]))
    print(f'{os.path.getsize(path)//1024:>5} KB  {path}')
EOF
