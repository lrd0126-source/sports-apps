"""큰 경기 시계용 비트맵 글꼴(BMFont 텍스트 형식) 생성.
가민 기본 숫자 글꼴은 크기가 고정이라 원형 화면을 다 못 쓴다 → 화면 폭에 맞춘 세로로 긴 숫자를 직접 만든다.
사용: python3 tools/make_fonts.py  (resources-fr265 / resources-fr265s 에 .fnt + .png 생성)"""
import os
from PIL import Image, ImageDraw, ImageFont

TTF = "/usr/share/fonts/opentype/inter/InterDisplay-Light.otf"   # 얇은 굵기 (보통 굵기도 실제 시계에선 굵어 보인다는 의견)
CHARS = "0123456789:+"
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
# 기기별 [이름, 숫자 높이(px)] : fr265 = 416px, fr265s = 360px
# 가민 기본 스톱워치처럼 보통 굵기·원래 비율 숫자 (세로로 늘이지 않음) → 폭에 맞는 가장 큰 높이
SIZES = {"fr265": [("ClockXL", 106), ("ClockL", 86), ("ClockM", 72)],
         "fr265s": [("ClockXL", 92), ("ClockL", 74), ("ClockM", 62)]}
PAD = 2            # 줄 위아래 여백
GAP_RATIO = 0.06   # 글자 사이 간격 (숫자 높이 대비)
DIGIT_W = None     # 숫자 폭 / 높이 (세로로 긴 숫자)


BIG = 400


def ink(ch):
    f = ImageFont.truetype(TTF, BIG)
    im = Image.new("L", (BIG * 2, BIG * 2), 0)
    ImageDraw.Draw(im).text((BIG // 2, BIG // 2), ch, font=f, fill=255)
    bb = im.getbbox()
    return im.crop(bb), bb


def glyph(ch, H):
    """잉크 영역을 잘라 세로는 숫자 높이 H, 가로는 모든 글자에 같은 비율로 줄인 알파 이미지.
    반환: (이미지, 숫자 윗선 기준 세로 위치, 칸 폭)"""
    g, bb = ink(ch)
    z, zb = ink("0")
    sy = H / z.height
    sx = sy if DIGIT_W is None else (H * DIGIT_W) / z.width   # None = 원래 비율
    tw, th = max(2, round(g.width * sx)), max(2, round(g.height * sy))
    g = g.resize((tw, th), Image.LANCZOS)
    top = round((bb[1] - zb[1]) * sy)
    cell = round(z.width * sx) if ch.isdigit() else tw   # 숫자는 '0' 폭으로 통일(시간이 흔들리지 않게)
    return g, top, cell


def build(dev, name, H):
    gap = max(2, round(H * GAP_RATIO))
    glyphs = [(ch,) + glyph(ch, H) for ch in CHARS]
    W = sum(g.width + 2 for _, g, _, _ in glyphs)
    LH = H + PAD * 2
    sheet = Image.new("RGBA", (W, LH), (255, 255, 255, 0))
    lines, x = [], 0
    for ch, g, top, cell in glyphs:
        rgba = Image.new("RGBA", g.size, (255, 255, 255, 0))
        rgba.putalpha(g)
        sheet.paste(rgba, (x, 0))
        lines.append(f"char id={ord(ch)} x={x} y=0 width={g.width} height={g.height} "
                     f"xoffset={gap // 2 + (cell - g.width) // 2} yoffset={PAD + top} xadvance={cell + gap} page=0 chnl=15")
        x += g.width + 2
    out = os.path.join(ROOT, f"resources-{dev}", "fonts")
    os.makedirs(out, exist_ok=True)
    png = name.lower() + ".png"
    sheet.save(os.path.join(out, png))
    with open(os.path.join(out, name.lower() + ".fnt"), "w") as fp:
        fp.write(f'info face="{name}" size={LH} bold=1 italic=0 charset="" unicode=1 stretchH=100 '
                 f'smooth=1 aa=1 padding=0,0,0,0 spacing=1,1\n')
        fp.write(f"common lineHeight={LH} base={PAD + H} scaleW={W} scaleH={LH} pages=1 packed=0\n")
        fp.write(f'page id=0 file="{png}"\n')
        fp.write(f"chars count={len(lines)}\n")
        fp.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    for dev, sizes in SIZES.items():
        for name, H in sizes:
            build(dev, name, H)
        with open(os.path.join(ROOT, f"resources-{dev}", "fonts", "fonts.xml"), "w") as fp:
            fp.write("<fonts>\n")
            for name, _ in sizes:
                fp.write(f'    <font id="{name}" filename="{name.lower()}.fnt" antialias="true" />\n')
            fp.write("</fonts>\n")
    print("ok")
