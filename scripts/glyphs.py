"""Turns the letters used by stats.mjs into outlines, so the SVGs need no web font."""
import json,sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
out={}
for k,f in zip(('head','body'),sys.argv[1:3]):
    t=TTFont(f); c=t.getBestCmap(); g=t.getGlyphSet(); s=100/t['head'].unitsPerEm; m={}
    if 'fvar' in t: g=t.getGlyphSet(location={'wght':500})
    for ch in [chr(i) for i in range(32,127)]+['·','’']:
        if ord(ch) not in c: continue
        p=SVGPathPen(g,ntos=lambda v:f'{v:.1f}'.rstrip('0').rstrip('.')); q=g[c[ord(ch)]]; q.draw(TransformPen(p,(s,0,0,-s,0,0))); m[ch]=[round(q.width*s,1),p.getCommands()]
    out[k]=m
json.dump(out,open(sys.argv[3],'w'),ensure_ascii=False,separators=(',',':'))
