#!/bin/sh
# run.sh <kind> <outdir> [sim.py flags]: Blender with a profile of its own (never the user's).
D=$(cd "$(dirname "$0")" && pwd); export BLENDER_USER_RESOURCES="$2/../profile-$1"; mkdir -p "$BLENDER_USER_RESOURCES"
exec /Applications/Blender.app/Contents/MacOS/Blender --factory-startup -b -P "$D/sim.py" -- "$@"
