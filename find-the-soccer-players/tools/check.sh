#!/bin/sh
# Build the map and run every map test. Usage: tools/check.sh [extra options for the "open" test]
cd "$(dirname "$0")/.." && lune run map/build.luau || exit 1
node tools/check_ladders.mjs || exit 1
timeout 110 node tools/check_map.mjs shut > build/shut.txt 2>&1 & S=$!
timeout 110 node tools/check_map.mjs open "$@"; A=$?
wait $S; B=$?
tail -12 build/shut.txt | cut -c1-900
[ $A = 0 ] && [ $B = 0 ] && echo "MAP OK"
