#!/usr/bin/env bash
# Render the whole video in 150-frame chunks (resumable), 2 at a time, then join them.
set -e
cd "$(dirname "$0")"
mkdir -p build/chunks
TOTAL=$(python3 -c "import json,math;print(math.ceil(json.load(open('build/timeline.json'))['duration']*30))")
CH=150
render_chunk() {
  local s=$1 e=$2 f=build/chunks/c$(printf %05d $1).mp4
  [ -f "$f" ] && return 0
  node render.mjs video "$f" "$s" "$e" > "$f.log" 2>&1
}
export -f render_chunk
seq 0 $CH $((TOTAL-1)) | xargs -P 2 -I{} bash -c 'render_chunk {} $(( {} + '"$CH"' ))'
ls build/chunks/c*.mp4 | sort | sed "s/^build\/chunks\//file '/; s/$/'/" > build/chunks/list.txt
ffmpeg -y -loglevel error -f concat -safe 0 -i build/chunks/list.txt -c copy build/video_noaudio.mp4
echo "joined $(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 build/video_noaudio.mp4) frames (expected $TOTAL)"
