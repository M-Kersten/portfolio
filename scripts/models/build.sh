#!/bin/sh
# Rebuild the site's Blender models in public/models (see README.md):
#   PYTHON=/path/to/python-with-bpy scripts/models/build.sh [chip] [tower] [blocks] [mill] [trafo] [rocket] [car] [headset] [table] [camera] [phone] [books] [monitor] [creatures] [workshop] [mailbox] [globe]
# With no names, builds them all. (The globe is put together out of the others'
# parts, so it goes last.)
set -e
cd "$(dirname "$0")"
for model in ${*:-chip tower blocks mill trafo rocket car headset table camera phone books monitor creatures workshop mailbox globe}; do
  "${PYTHON:-python3}" "build_$model.py"
  # meshopt-compressed and quantized; -kn keeps every part's name for the site
  # (the globe is a lot bigger than its windows are deep: finer steps, and its moves at 24 a second)
  case $model in globe) fine="-vp 14 -vt 14 -af 24" ;; *) fine="-vp 12" ;; esac
  npx --yes gltfpack@1.3.0 -i "out/$model-raw.glb" -o "../../public/models/$model.glb" -cc -kn -km $fine -vn 8
  ls -l "../../public/models/$model.glb"
done
