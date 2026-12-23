"""Generate full-size side-by-side browser comparisons from the run manifest."""
from pathlib import Path
import json

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat

root = Path(__file__).resolve().parents[1]
delivery = root / "阶段一验收"
out = delivery / "同状态对比"
out.mkdir(exist_ok=True)
original = root / "V36交付审查输入" / "水渠大作战_V36_Codex交付包"
original_shots = original / "reference" / "screenshots"
supplement = root / "V36审查成果" / "首关补充证据"
candidate = delivery / "候选"
audit = json.loads((candidate / "测试记录.json").read_text(encoding="utf-8"))
font_path = Path("C:/Windows/Fonts/msyh.ttc")
font = ImageFont.truetype(str(font_path), 16)
title_font = ImageFont.truetype(str(font_path), 18)
titles = [
    "首访村庄", "阿石剧情", "首次教学", "局部引导", "修渠小诀窍", "首次撤回教学",
    "撤回飞回手牌", "首次放水教学", "完整铺渠", "流水推进", "金色丰收", "三星结算",
    "通关后村庄", "弃件", "失败结算", "一星复耕", "两星复耕", "短屏结算",
]


def stats(left, right):
    difference = ImageChops.difference(left, right)
    channels = difference.split()
    maximum = ImageChops.lighter(ImageChops.lighter(channels[0], channels[1]), channels[2])
    count = left.width * left.height
    return {
        "mean_abs_rgb": round(sum(ImageStat.Stat(difference).mean) / 3, 3),
        "pixels_max_channel_diff_gt_12_percent": round(100 * sum(maximum.histogram()[13:]) / count, 3),
        "size": list(left.size),
    }


pairs = []
metrics = []
for shot, title in zip(audit["shots"], titles, strict=True):
    source = original_shots / (shot["baseline"] + ".png")
    if not source.exists():
        source = supplement / source.name
    baseline = Image.open(source).convert("RGB")
    port = Image.open(candidate / (shot["name"] + ".png")).convert("RGB")
    assert baseline.size == port.size, shot["name"]
    width, height = baseline.size
    panel = Image.new("RGB", (width * 2 + 36, height + 75), "#f0eadb")
    text = ImageDraw.Draw(panel)
    text.text((12, 10), title, fill="#283a2c", font=title_font)
    text.text((12, 36), "原型 V36 · Chrome", fill="#354e36", font=font)
    text.text((width + 24, 36), "原生工程 · Chrome 微信 API 适配", fill="#354e36", font=font)
    panel.paste(baseline, (12, 61))
    panel.paste(port, (width + 24, 61))
    panel.save(out / (shot["name"] + ".png"))
    pairs.append(panel)
    row = {"state": title, "pair": shot["name"] + ".png", **stats(baseline, port)}
    if shot["name"] == "04_guide":
        # Stable scene art above the field, outside the dynamic guide, sign and HUD.
        box = (0, 118, 390, 287)
        row["stable_scene"] = {"crop": box, **stats(baseline.crop(box), port.crop(box))}
    metrics.append(row)

select = [0, 1, 2, 4, 9, 11]
thumbs = []
for index in select:
    panel = pairs[index].copy()
    panel.thumbnail((385, 450), Image.Resampling.LANCZOS)
    thumbs.append(panel)
index = Image.new("RGB", (1183, 906), "#f0eadb")
for i, thumbnail in enumerate(thumbs):
    index.paste(thumbnail, (9+(i%3)*391, 3+(i//3)*451))
index.save(delivery / "同状态对比索引.png")
(out / "像素差异.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2)+chr(10), encoding="utf-8")
print(f"PASS: {len(pairs)} same-size pairs. Stable scene:", metrics[3]["stable_scene"])
