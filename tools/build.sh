#!/bin/sh
# Regenerates everything in assets/ from scratch. Only needed if you change something in tools/ or the spoken lines.
# Needs: gcc, g++, ffmpeg, python3 with numpy scipy soundfile sherpa-onnx, a clone of zeux/meshoptimizer in $MESHOPT,
# and the "kokoro-multi-lang-v1_0" voice model from the k2-fsa/sherpa-onnx releases in $KOKORO.
set -e
cd "$(dirname "$0")/.."; W=${WORK:-/tmp/canyonballs}; mkdir -p "$W/raw"
gcc -O3 -march=native -ffast-math tools/canyon.c -o "$W/canyon" -lm -lpthread && "$W/canyon" "$W/raw"
g++ -O3 -I"$MESHOPT/src" tools/pack.cpp "$MESHOPT"/src/*.cpp -o "$W/pack" && "$W/pack" "$W/raw" "$W/canyon.bin" 122000
gcc -O3 -march=native -ffast-math tools/sky.c -o "$W/sky" -lm -lpthread && "$W/sky" "$W/sky.ppm" && ffmpeg -v error -y -i "$W/sky.ppm" -q:v 4 -pix_fmt yuvj444p "$W/sky.jpg"
python3 tools/voices.py "$KOKORO" "$W/voice"
python3 tools/crew.py "$KOKORO" "$W/crew" && python3 tools/sfx.py "$W/sfx" "$W/crew"
python3 tools/pack-assets.py "$W/canyon.bin" "$W/sky.jpg" "$W/sfx" "$W/voice"
