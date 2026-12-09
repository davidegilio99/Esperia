#!/bin/sh
# Copia il prototipo dal ramo "prototipo-guidato" nella cartella prototipo/, servita su /prototipo/.
# Il prototipo usa gli stessi modelli, texture e librerie della cartella principale (<base href="../">).
set -e
B=${1:-prototipo-guidato}
cd "$(git rev-parse --show-toplevel)"
mkdir -p prototipo/js
git show "$B:index.html" | sed \
 -e 's#<meta charset="utf-8">#<meta charset="utf-8">\n<base href="../">#' \
 -e 's#<link rel="manifest" href="manifest.webmanifest">#<link rel="manifest" href="prototipo/manifest.webmanifest">#' \
 -e 's#<script type="module" src="js/view3d.js"></script>#<script type="module" src="prototipo/js/view3d.js"></script>#' \
 > prototipo/index.html
git show "$B:js/view3d.js" > prototipo/js/view3d.js
for f in $(git ls-tree --name-only "$B" models/ | grep '/bld_'); do git show "$B:$f" > "$f"; done
echo "Prototipo aggiornato da $B"
