"""把 AI 生成的卡牌立绘（PNG 1024x1536）处理为 WebP 卡牌资源。

流程：按文件名关键字匹配 face -> 中心裁切为 5:7 -> 缩放 480x672 -> WebP(q80)。
输出：packages/client/public/cards/card_{face}.webp
"""
import os
import sys

from PIL import Image

SRC_DIR = os.path.dirname(os.path.abspath(__file__)) + "/cards"
OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..",
                 "packages", "client", "public", "cards")
)

TARGET_W = 480
TARGET_H = 672  # 5:7
MAX_BYTES = 60 * 1024  # 单张目标 ≤60KB（不必强压到 45KB）

# face -> 唯一关键字（孙悟空用「半身像」排除「全身像」废稿）
MAPPING = [
    (5, "孙悟空_齐天大圣_半身像"),
    (8, "猪八戒"),
    (3, "沙僧"),
    (10, "唐僧"),
    (13, "牛魔王"),
    (12, "白骨精"),
    (11, "蜘蛛精"),
    (9, "红孩儿"),
    (7, "黄风怪"),
    (6, "黑熊精"),
    (4, "小钻风"),
    (14, "如来"),
    (15, "观音"),
    (1, "筋斗云"),
    (2, "乾坤袋"),
    (99, "太极"),
]


def center_crop_to_ratio(img, ratio_w, ratio_h):
    """中心裁切到目标宽高比（不放大，只裁短边）"""
    w, h = img.size
    target_ratio = ratio_w / ratio_h
    cur_ratio = w / h
    if cur_ratio > target_ratio:
        # 太宽 -> 裁宽度
        new_w = int(round(h * target_ratio))
        left = (w - new_w) // 2
        return img.crop((left, 0, left + new_w, h))
    elif cur_ratio < target_ratio:
        # 太高 -> 裁高度
        new_h = int(round(w * ratio_h / ratio_w))
        top = (h - new_h) // 2
        return img.crop((0, top, w, top + new_h))
    return img


def main():
    files = os.listdir(SRC_DIR)
    os.makedirs(OUT_DIR, exist_ok=True)

    results = []
    for face, keyword in MAPPING:
        matched = [f for f in files if keyword in f]
        if len(matched) != 1:
            print(f"[FAIL] face={face} keyword={keyword!r} matched={matched}",
                  file=sys.stderr)
            sys.exit(1)
        src = os.path.join(SRC_DIR, matched[0])
        img = Image.open(src).convert("RGB")
        img = center_crop_to_ratio(img, 5, 7)
        img = img.resize((TARGET_W, TARGET_H), Image.LANCZOS)
        out_path = os.path.join(OUT_DIR, f"card_{face}.webp")

        # 质量从 80 递减，直到 ≤MAX_BYTES（或到最低档 50）
        quality = 80
        while True:
            img.save(out_path, "WEBP", quality=quality, method=6)
            size = os.path.getsize(out_path)
            if size <= MAX_BYTES or quality <= 50:
                break
            quality -= 5

        results.append((face, f"card_{face}.webp", size, img.size, quality))
        print(f"card_{face}.webp  {size:>7,}B  q={quality}  "
              f"{img.size[0]}x{img.size[1]}  <- {matched[0]}")

    print("\n=== 汇总 ===")
    for face, name, size, dim, quality in sorted(results):
        print(f"{name:>16}  {size:>7,}B  q={quality}  {dim[0]}x{dim[1]}")
    print(f"共 {len(results)} 张")


if __name__ == "__main__":
    main()
