import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


root = Path(__file__).resolve().parents[1]
output = root / '阶段二界面对照'
dest = output / '同状态截图'
dest.mkdir(exist_ok=True)
audit = json.loads((output / '界面实测.json').read_text(encoding='utf-8'))
titles = [
    '01 商店 · 满包与未解锁', '02 商店 · 金币不足', '03 背包 · 六格库存',
    '04 背包 · 空位与未扩容', '05 筹备 · 第 6 关指定阿石', '06 筹备 · 第 8 关指定阿十',
    '07 选关 · 下一关与锁定关卡', '08 排行 · 闯关排行', '09 排行 · 第 2 关单关挑战',
    '10 商店 · 可买与未解锁并存', '11 筹备 · 已解锁角色可选',
    '12 筹备 · 320×568 窄屏', '13 商店 · 320×568 窄屏',
]
font_path = Path('C:/Windows/Fonts/msyh.ttc')
font = ImageFont.truetype(str(font_path), 16) if font_path.exists() else ImageFont.load_default()
for title, state in zip(titles, audit['states'], strict=True):
    name = state['name']
    with Image.open(output / (name + '-V36.png')) as left, Image.open(output / (name + '-Canvas.png')) as right:
        assert left.size == right.size
        w, h = left.size
        pair = Image.new('RGB', (w*2+24, h+68), '#f2ebdd')
        draw = ImageDraw.Draw(pair)
        labels = ['V36 原型', '微信小游戏 Canvas · 浏览器宿主']
        draw.text((10, 5), title, font=font, fill='#513e2a')
        for i, shot in enumerate([left, right]):
            x = 6+i*(w+12)
            draw.text((x+4, 30), labels[i], font=font, fill='#513e2a')
            pair.paste(shot, (x, 62))
        pair.save(dest / (name+'.png'), optimize=True)
