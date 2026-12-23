import hashlib
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


root = Path(__file__).resolve().parents[1]
game = root / 'game'
output = root / '滚动与复活验收'
output.mkdir(exist_ok=True)
config = json.loads((game / 'project.config.json').read_text(encoding='utf-8-sig'))
config.update(appid='touristappid', isGameTourist=True)
manifest = json.loads((root / '阶段二验收' / '资源清单.json').read_text(encoding='utf-8-sig'))
files = {p.relative_to(game).as_posix(): p for p in game.rglob('*')
         if p.is_file() and p.name not in ('project.config.json', 'project.private.config.json')
         and not p.name.startswith('.')}

for preview in (False, True):
    title = '复活模拟验收专用_微信小游戏' if preview else '滚动修复_微信小游戏'
    archive = output / ('水渠大作战_V36_' + title + '.zip')
    project = {**config}
    if preview:
        project.update(projectname='水渠大作战·复活验收专用', description='复活模拟验收专用工程')
    with ZipFile(archive, 'w', ZIP_DEFLATED, compresslevel=7) as bundle:
        for name, file in sorted(files.items()):
            if not (preview and name == 'game.js'):
                bundle.write(file, 'game/' + name)
        if preview:
            bundle.write(root / 'tests' / 'fixtures' / 'revive-preview.js', 'game/revive-preview.js')
            bundle.writestr('game/game.js', """const {createWechat}=require('./platform/wechat');
const {buildGame}=require('./app');
const {createPreviewHost}=require('./revive-preview');
const host=createPreviewHost(wx,createWechat(wx));
buildGame(host).catch(error=>host.report('验收工程启动失败',error));
""")
        bundle.writestr('game/project.config.json', json.dumps(project, ensure_ascii=False, indent=2) + '\n')
    with ZipFile(archive) as bundle:
        assert bundle.testzip() is None
        assert 'game/project.private.config.json' not in bundle.namelist()
        assert ('game/revive-preview.js' in bundle.namelist()) == preview
        assert (b'revive-preview' in bundle.read('game/game.js')) == preview
        for row in manifest:
            assert hashlib.sha256(bundle.read('game/' + row['file'])).hexdigest() == row['sha256'], row['file']
        assert project['appid'] == 'touristappid'
        print(len(bundle.namelist()), 'files,', len(manifest), 'verified asset hashes,', archive.stat().st_size, 'bytes')
