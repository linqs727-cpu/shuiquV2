#!/usr/bin/env python3
"""Numeric comparison of already-aligned baseline and candidate screenshots."""
import argparse, json
from PIL import Image, ImageChops
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('baseline');p.add_argument('candidate')
p.add_argument('--crop',nargs=4,type=int,metavar=('X','Y','W','H'))
p.add_argument('--threshold',type=int,default=12)
p.add_argument('--max-changed',type=float,default=.02)
a=p.parse_args()
assert 0<=a.threshold<=255 and 0<=a.max_changed<=1,'bad thresholds'
x,y=[Image.open(s).convert('RGBA') for s in (a.baseline,a.candidate)]
if x.size!=y.size: p.error('different sizes; align with real captures, do not resample')
if a.crop:
    l,t,w,h=a.crop
    if l<0 or t<0 or w<=0 or h<=0 or l+w>x.width or t+h>x.height: p.error('invalid crop')
    x,y=(z.crop((l,t,l+w,t+h)) for z in (x,y))
d=ImageChops.difference(x,y)
bands=d.split()
maxband=bands[0]
for b in bands[1:]: maxband=ImageChops.lighter(maxband,b)
count=x.width*x.height
ratio=sum(maxband.histogram()[a.threshold+1:])/count
mae=sum(sum(i*n for i,n in enumerate(b.histogram())) for b in bands)/(count*4)
ok=ratio<=a.max_changed
print(json.dumps({'size':x.size,'crop':a.crop,'channelThreshold':a.threshold,'changedPixelRatio':ratio,'maxChangedRatio':a.max_changed,'meanAbsoluteDifferenceRGBA':mae,'maximumChannelDifference':maxband.getextrema()[1],'withinSuggestedTolerance':ok},indent=2))
raise SystemExit(0 if ok else 1)
