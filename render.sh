#!/bin/sh
# ./render.sh MODE OUT HEIGHT SAMPLES [extra]
"/c/Program Files/Blender Foundation/Blender 4.5/blender.exe" -b --factory-startup -P blender/scene.py -- "$@" 2>&1 | grep -E "Error|  File|CLEAR|^OUT"
