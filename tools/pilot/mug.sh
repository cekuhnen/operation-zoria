#!/bin/zsh
# Makes the right hand that holds the coffee mug at the window: public/pilot/mug*. Needs Blender 5. Takes less than a minute.
# Run it again after a change to src/render/mug.json, or to the shoulder or the arm in src/cockpit/pilot.json.
set -e
cd "$(dirname "$0")"
[ -n "$BLENDER" ] || for b in /Applications/Blender*.app; do BLENDER="$b/Contents/MacOS/Blender"; [[ "$b" == *" "* ]] && break; done
WORK=${1:-$(mktemp -d)}; mkdir -p "$WORK"
run() { "$BLENDER" -b --factory-startup -P "$1" -- "${@:2}" 2>&1 | grep -E "^(HAND|PART|PACKED|  )|Error" || true; }
run parts.py hand_mug "$WORK"
run pack.py "$WORK" ../../public/pilot mug
