"""시계 화면을 PNG 로 그려 보는 도구 (DC 대역의 그리기 기록을 다시 그림).
가민 기본 글꼴은 실제 모양이 아니라 비슷한 크기의 한글 글꼴로 흉내만 냄. 직접 만든 시계 글꼴은 실제 PNG 를 사용."""
import os
from PIL import Image, ImageDraw, ImageFont
from mcrt.runtime import CustomFont, RES_ROOT

PALETTE = [0x000000, 0xFFFFFF, 0xAAAAAA, 0x555555, 0xFF0000, 0xFF5500, 0xFFAA00, 0x00FF00,
           0x00AAFF, 0xAA00FF, 0xFF00AA]
CJK = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"


def rgb(c):
    if c is None or c < 0:
        return (255, 255, 255)
    v = PALETTE[c] if c < len(PALETTE) else c
    return ((v >> 16) & 255, (v >> 8) & 255, v & 255)


def render(dc, path, scale=2):
    W = dc.w
    im = Image.new("RGB", (W, W), (0, 0, 0))
    d = ImageDraw.Draw(im)
    dev = {416: "fr265", 360: "fr265s"}[W]
    for op in dc.ops:
        k = op[0]
        if k == "fc":
            _, x, y, r, c = op; d.ellipse([x - r, y - r, x + r, y + r], fill=rgb(c))
        elif k == "dc":
            _, x, y, r, c, pen = op; d.ellipse([x - r, y - r, x + r, y + r], outline=rgb(c), width=pen)
        elif k == "fr":
            _, x, y, w, h, c = op; d.rectangle([x, y, x + w - 1, y + h - 1], fill=rgb(c))
        elif k == "ln":
            _, a, b, c2, e, c, pen = op; d.line([a, b, c2, e], fill=rgb(c), width=pen)
        elif k == "poly":
            _, pts, c = op; d.polygon(pts, fill=rgb(c))
        elif k == "text":
            _, x, y, font, text, just, c = op
            fh = dc.getFontHeight(font)
            tw = dc.getTextWidthInPixels(text, font)
            x0 = x - tw / 2 if just & 1 else (x if just & 2 else x - tw)
            y0 = y - fh / 2 if just & 4 else y
            if isinstance(font, CustomFont):
                _, adv = font.metrics(W)
                sheet = Image.open(os.path.join(RES_ROOT, f"resources-{dev}", "fonts", font.name.lower() + ".png"))
                cx = x0
                for ch in text:
                    a = adv[ch]
                    g = sheet.crop((int(a["x"]), int(a["y"]), int(a["x"]) + int(a["width"]), int(a["y"]) + int(a["height"])))
                    col = Image.new("RGB", g.size, rgb(c))
                    im.paste(col, (int(cx + int(a["xoffset"])), int(y0 + int(a["yoffset"]))), g.split()[3])
                    cx += int(a["xadvance"])
            else:
                f = ImageFont.truetype(CJK, int(fh * 0.72))
                rw = d.textlength(text, font=f)
                rx = x - rw / 2 if just & 1 else (x if just & 2 else x - rw)
                d.text((rx, y0 + fh * 0.08), text, font=f, fill=rgb(c))
    mask = Image.new("L", (W, W), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, W - 1, W - 1], fill=255)
    out = Image.new("RGB", (W, W), (40, 40, 40))
    out.paste(im, (0, 0), mask)
    out = out.resize((W * scale // 2, W * scale // 2))
    out.save(path)
    return path
