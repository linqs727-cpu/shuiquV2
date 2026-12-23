import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


root = Path(__file__).resolve().parents[1]
output = root / '阶段二验收'
original = next((root / 'V36交付审查输入').glob('*/reference/screenshots'))
screens = output / '同状态对比'
screens.mkdir(exist_ok=True)
audit = json.loads((output / '浏览器动效及音效测试.json').read_text(encoding='utf-8'))
font_path = Path('C:/Windows/Fonts/msyh.ttc')
font = ImageFont.truetype(str(font_path), 15) if font_path.is_file() else ImageFont.load_default()

for shot in audit['shots']:
    name, reference = shot['name'], shot['reference']
    if not reference:
        continue
    with Image.open(original / (reference + '.png')) as left, Image.open(output / '候选' / (name + '.png')) as right:
        assert left.size == right.size, (name, left.size, right.size)
        width, height = left.size
        result = Image.new('RGB', (width * 2 + 18, height + 42), '#f2ebdd')
        painter = ImageDraw.Draw(result)
        painter.text((12, 11), 'V36 · 原型', fill='#513e2a', font=font)
        painter.text((width + 24, 11), '原生小程序 Canvas · 浏览器测试宿主', fill='#513e2a', font=font)
        result.paste(left, (4, 37))
        result.paste(right, (width + 14, 37))
        result.save(screens / (name + '.png'), optimize=True)

sections = [
    ('爆破和改向', ['10_level03_rock', '11_level03_explode', '13_level05_wrench_wrong', '14_level05_wrench_rotate']),
    ('商店、背包和筹备', ['15_home_shop_unlocked', '17_shop', '18_bag', '19_prepare06']),
    ('角色和地图', ['20_level08_ten', '21_level10_move_lesson', '22_level10_move_effect', '23_level12_stash_lesson',
                    '24_level12_stashed', '25_level14_spring', '26_level20']),
    ('排行、预览和救援', ['27_rank', '29_levels', '30_level_preview', '31_revive_offer', '33_repair']),
]
for index, (title, names) in enumerate(sections, 1):
    width, height, gap = 390, 445, 10
    grid = Image.new('RGB', (2 * width + gap, ((len(names) + 1) // 2) * height + 30), '#ece6da')
    draw = ImageDraw.Draw(grid)
    draw.text((10, 6), title, fill='#513e2a', font=font)
    for i, name in enumerate(names):
        with Image.open(screens / (name + '.png')) as pair:
            pair.thumbnail((width, height - 20))
            x, y = i % 2 * (width + gap), i // 2 * height + 30
            grid.paste(pair, (x + (width - pair.width) // 2, y))
            draw.text((x + 9, y + height - 20), name, fill='#513e2a', font=ImageFont.truetype('arial.ttf', 13))
    grid.save(output / ('对照速览-' + str(index) + '.png'), optimize=True)
