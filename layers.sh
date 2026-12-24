#!/bin/sh
# ./layers.sh salt   ->  every web layer of one world
W=$1; N=6; K=3; [ "$W" = rose ] && N=12 && K=4; export WORLD=$W; D=hero/img/$W; L=renders/layers/$W; P="$(pwd -W)"; BL="/c/Program Files/Blender Foundation/Blender 4.5/blender.exe"; mkdir -p $D $L/cap
# the empty background, and what stands on the floor as a left and a right cut-out (positions: sides.json -> WORLDS in hero.js)
sh render.sh clean $L/full.png 2000 450 1.0; sh render.sh bare $L/bare.png 2000 450 1.0; sh render.sh mask $L/mask.png 2000 200 1.0; sh render.sh bare $L/bare-d.png 1440 450 1.7778
sh render.sh plate $L/plate-m.png 1600 350 0.6; sh render.sh plate $L/plate-d.png 1440 350 1.7778
sh render.sh floats $D 1800 300; mv $D/floats.json $L/; sh render.sh smoke $D/smoke.webp 1100 120
sh render.sh label $L/label.png 1024 64; "$BL" -b --factory-startup -P blender/label.py -- "$P/$L/label.png" "$P/$D" 2>&1 | grep -E "OUT|Error"; sh render.sh cap $L/cap 2300 220 $N; sh render.sh behind $D/behind.webp 900 150; sh render.sh front $L/front.png 1700 250
"$BL" -b --factory-startup -P blender/split.py -- "$P/$L" "$P/$D" 2>&1 | grep -E "OUT|Error"
"$BL" -b --factory-startup -P blender/atlas.py -- "$P/$L/cap" "$P/$D/cap.webp" $N $K 76 2>&1 | grep -E "OUT|Error"
"$BL" -b --factory-startup -P blender/towebp.py -- "$P/$L/plate-m.png" "$P/$D/still-m.webp" 80 "$P/$L/plate-d.png" "$P/$D/still-d.webp" 80 2>&1 | grep -i error
sh render.sh blend blender/$W.blend 100 64
