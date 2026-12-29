#!/bin/zsh
# Makes the pilot's body for the 3D cockpit: public/pilot/. Needs Blender 5. Takes about two minutes.
# Run it again after a change to src/cockpit/pilot.json, or to THROTTLE or DESK in src/cockpit/seat.ts.
set -e
cd "$(dirname "$0")"
[ -n "$BLENDER" ] || for b in /Applications/Blender*.app; do BLENDER="$b/Contents/MacOS/Blender"; [[ "$b" == *" "* ]] && break; done
WORK=${1:-$(mktemp -d)}; mkdir -p "$WORK"
run() { "$BLENDER" -b --factory-startup -P "$1" -- "${@:2}" 2>&1 | grep -E "^(CLOTH|HAND|PART|PACKED|  wrist)|Error" || true; }
# The cloth first, all four limbs at the same time; then everything else.
for n in arm_right arm_left leg_right leg_left; do run cloth.py $n "$WORK/$n.npz" & done; wait
for n in arm_right arm_left leg_right leg_left hand_right hand_left boot_right boot_left torso; do run parts.py $n "$WORK" & done; wait
run pack.py "$WORK" ../../public/pilot
