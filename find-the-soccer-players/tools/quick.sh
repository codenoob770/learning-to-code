#!/bin/sh
# Fast test, one scene at a time (a few seconds). Usage: tools/quick.sh [scene ...]
cd "$(dirname "$0")/.." && lune run map/build.luau || exit 1
node tools/check_ladders.mjs
[ $# = 0 ] && set -- stadium city beach jungle desert snow volcano candy school caves moon tower
for z in "$@"; do echo "$z"; done | xargs -P 4 -I{} sh -c 'node tools/check_map.mjs open zone={} --stuck > build/o_{}.txt 2>&1; node tools/check_map.mjs shut zone={} > build/s_{}.txt 2>&1'
for z in "$@"; do grep -hE "UNREACH|LEAK|BALL|got to|rror" "build/o_$z.txt" "build/s_$z.txt"; done | sort -u | cut -c1-220
echo "quick test finished"
