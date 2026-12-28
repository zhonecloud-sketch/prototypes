#!/bin/sh
# Run this from the prototypes root. Copy only the public interface and engines.
set -eu
site="${SITE:-../sites/charbuilder}"
test -f "$site/.openai/hosting.json"
test -f charbuilder/index.html
target="$site/public/charbuilder"
mkdir -p "$target/assets" "$site/engine"
cp charbuilder/engine/*.py charbuilder/engine/*.mjs charbuilder/engine/*.cpp charbuilder/engine/*.cmd charbuilder/engine/*.json charbuilder/engine/requirements.txt "$site/engine/"
cp charbuilder/*.js charbuilder/style.css charbuilder/index.html* "$target/"
cp charbuilder/assets/*.png charbuilder/assets/*.glb charbuilder/assets/*.glb.credit.txt charbuilder/assets/*.woff2 charbuilder/assets/*-OFL.txt "$target/assets/"
for path in three/build/three.module.js three/build/three.core.js three/addons/controls/OrbitControls.js three/addons/loaders/GLTFLoader.js three/addons/utils/SkeletonUtils.js three/addons/utils/BufferGeometryUtils.js three/LICENSE; do
  mkdir -p "$site/public/lib/$(dirname "$path")"
  cp "lib/$path" "$site/public/lib/$path"
done
sed 's@<head>@<head><base href="/charbuilder/">@' charbuilder/index.html > "$site/worker/studio.html"
cp charbuilder/index.html.credit.txt "$site/worker/studio.html.credit.txt"
