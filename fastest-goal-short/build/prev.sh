# usage: prev.sh outdir t1,t2,... [cols] [width]   (splits the list over 3 browsers)
cd /home/user/learning-to-code/fastest-goal-short; d=build/$1; rm -rf $d; mkdir -p $d
python3 - "$2" <<'P' | xargs -P 3 -I{} sh -c 'BLUR=0 node render.mjs stills {} '$d' 2>&1 | grep -E "rror|NaN" '
import sys
t=sys.argv[1].split(',')
for i in range(3):
    if t[i::3]: print(','.join(t[i::3]))
P
montage $d/*.png -tile ${3:-9}x -geometry ${4:-300}x+3+3 $d/m.jpg
