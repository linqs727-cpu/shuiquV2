#!/usr/bin/env python3
"""Verify the immutable V36 delivery reference and the complete asset inventory."""
import collections, hashlib, json, struct, sys, wave
from pathlib import Path
root=Path(__file__).resolve().parents[1]
def read(p): return json.loads((root/p).read_text(encoding='utf-8'))
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def check(cond,msg):
    if not cond: errors.append(msg)
def safe(p):
    q=(root/p).resolve()
    if not q.is_relative_to(root/'assets'): raise ValueError(f'bad asset path {p}')
    return q
errors=[]
src=root/'reference/V36_Demo.html'
check(sha(src)=='fe317374f24fef805d5e17b3c1f1a3d64446b2c2f83cabc7792698062be7b644','original HTML SHA256 mismatch')
manifest=read('reference/asset_manifest.json')
files=manifest['assets']; paths=[f['file'] for f in files]
check(len(set(paths))==len(paths)==manifest['assetCount']==234,'asset count/duplicates')
actual={p.relative_to(root).as_posix() for p in (root/'assets').rglob('*') if p.is_file()}
check(actual==set(paths),f'extra/missing assets, extra={actual-set(paths)}, missing={set(paths)-actual}')
types=collections.Counter(Path(p).suffix.lower() for p in paths)
check(types=={'.png':168,'.wav':65,'.mp3':1},f'asset types: {types}')
for f in files:
    p=safe(f['file'])
    if not p.is_file(): continue
    check(p.stat().st_size==f['bytes'],f'bytes mismatch {p.name}')
    check(sha(p)==f['sha256'],f'SHA256 mismatch {f["file"]}')
    if p.suffix=='.png':
        with p.open('rb') as h: b=h.read(24)
        check(b[:8]==b'\x89PNG\r\n\x1a\n' and len(b)==24,f'invalid PNG {p.name}')
        if len(b)==24: check(struct.unpack('>II',b[16:24])==(f['width'],f['height']),f'size mismatch {p.name}')
    elif p.suffix=='.wav':
        with wave.open(str(p),'rb') as w:
            check(w.getframerate()==f['sampleRate'] and w.getnchannels()==f['channels'] and w.getsampwidth()*8==f['sampleBits'],f'WAV metadata mismatch {p.name}')
            check(abs(w.getnframes()/w.getframerate()-f['durationSeconds'])<=.0011,f'WAV duration mismatch {p.name}')
ui=read('reference/ui_texture_manifest.json')
check(len(ui['assets'])==ui['targetCount']==74,'UI target count')
by_path={f['file']:f for f in files}
for f in ui['assets']:
    check(by_path.get(f['file'],{}).get('sha256')==f['sha256'],f'UI asset mismatch {f["file"]}')
audio=read('reference/audio_manifest.json')
check(audio['audioFileCount']==66,'audio count')
def walk(o):
    if isinstance(o,dict):
        for v in o.values():yield from walk(v)
    elif isinstance(o,list):
        for v in o:yield from walk(v)
    elif isinstance(o,str) and o.startswith('assets/') and o.endswith(('.wav','.mp3','.png')):yield o
for p in walk(audio):check(p in by_path,f'audio mapping missing {p}')
levels=read('levels/V36_levels_01_20.json')
check([x['id'] for x in levels]==list(range(1,21)),'legacy level ID mismatch')
check(read('levels/V36_golden_baseline_01_20.json')['sourceSha256']==sha(src),'golden source mismatch')
check(read('reference/source/V36_source_index.json')['sha256']==sha(src),'source index mismatch')
# Verify exact embedded original media against V36 (not approximate cue WAVs).
import re, base64
html=src.read_text(encoding='utf8')
def embedded(name):
    return json.loads(re.search(r'const '+name+r'=(\{[^\n]+?\});',html)[1])
def datauri(s):return base64.b64decode(s.split(',',1)[1])
embed=embedded('ASSET_DATA');embed['compass']=re.search(r"ASSET_DATA.compass='([^']+)'",html)[1]
for item in read('reference/asset_manifest.original.json')['assets']:
    if item['key'] in embed:
        check(datauri(embed[item['key']])==(root/item['file']).read_bytes(),'embedded PNG mismatch: '+item['key'])
css_imgs={hashlib.sha256(base64.b64decode(x)).hexdigest() for x in re.findall(r'data:image/png;base64,([A-Za-z0-9+/=]+)',html.split('</style>')[0])}
for item in read('reference/asset_manifest.original.json')['cssIcons']:
    check(sha(root/item['file']) in css_imgs,'CSS icon mismatch '+item['key'])
for k,v in embedded('NPC_PORTRAITS').items():
    check(datauri(v)==(root/'assets/npc'/f'{k}.png').read_bytes(),'NPC mismatch '+k)
check(base64.b64decode(re.search(r"const BGM_DATA='([^']+)'",html)[1])==(root/'assets/audio/original/田埂微风_BGM.mp3').read_bytes(),'BGM bytes')
for k,f in zip('123',['一星_鼓掌.wav','二星_欢呼鼓掌.wav','三星_多人欢呼鼓掌.wav']):
    with wave.open(str(root/'assets/audio/original'/f),'rb') as w:
        check(w.getframerate()==24000 and w.readframes(w.getnframes())==base64.b64decode(embedded('CELEBRATION_PCM')[k]),'cheer PCM mismatch '+k)
for e in errors: print('FAIL',e)
if errors: sys.exit(1)
print('PASS: original V36 SHA256; 234 asset paths, bytes, SHA256; 168 PNG dimensions; 65 WAV format/duration; 1 MP3 bytes/hash; 74 UI references; audio paths; level IDs and source linkage.')
