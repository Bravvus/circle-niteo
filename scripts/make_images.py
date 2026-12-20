# Crea le immagini del sito (icone e anteprima WhatsApp) partendo dal logo dentro pass.css.
# Uso: python3 scripts/make_images.py [percorso-font.ttf]
import base64, io, re, sys
from PIL import Image, ImageDraw, ImageFont

css = open("pass.css", encoding="utf-8").read()
m = re.search(r'data:image/webp;base64,([A-Za-z0-9+/=]+)', css)
logo = Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert("RGB")
logo.save("logo.webp", quality=90)
BG = (0, 0, 0)
GOLD = (216, 183, 122)


def font(size, weight=400):
    path = sys.argv[1] if len(sys.argv) > 1 else None
    if path:
        try:
            f = ImageFont.truetype(path, size)
            try:
                f.set_variation_by_axes([weight])
            except Exception:
                pass
            return f
        except Exception:
            pass
    return ImageFont.truetype("DejaVuSans.ttf", size)


def spaced(draw, text, f, cy, width, spacing, fill):
    widths = [draw.textlength(ch, font=f) for ch in text]
    total = sum(widths) + spacing * (len(text) - 1)
    x = (width - total) / 2
    for ch, w in zip(text, widths):
        draw.text((x, cy), ch, font=f, fill=fill, anchor="lm")
        x += w + spacing


def fit(img, box_w, box_h):
    s = min(box_w / img.width, box_h / img.height)
    return img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)


# Anteprima WhatsApp 1200x630: The Circle × Niteo
nm = re.search(r'data:image/webp;base64,([A-Za-z0-9+/=]+)', open("niteo.css", encoding="utf-8").read())
niteo = Image.open(io.BytesIO(base64.b64decode(nm.group(1)))).convert("RGBA")
og = Image.new("RGB", (1200, 630), BG)
lg = fit(logo, 540, 380)
nt = niteo.resize((230, 230), Image.LANCZOS)
gap = 46
d = ImageDraw.Draw(og)
xf = font(54, 300)
xw = d.textlength("×", font=xf)
total = lg.width + gap + xw + gap + nt.width
x0 = round((1200 - total) / 2)
cy = 245
og.paste(lg, (x0, cy - lg.height // 2))
d.text((x0 + lg.width + gap, cy), "×", font=xf, fill=GOLD, anchor="lm")
og.paste(nt, (round(x0 + lg.width + gap + xw + gap), cy - nt.height // 2), nt)
d.line([(250, 485), (950, 485)], fill=(120, 98, 62), width=1)
spaced(d, "THE CIRCLE × NITEO NIGHT", font(38, 500), 545, 1200, 10, GOLD)
og.save("og.jpg", quality=88, optimize=True)

# Icone app (iPhone e Android)
for size, name in [(180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")]:
    ic = Image.new("RGB", (512, 512), BG)
    lg = fit(logo, 500, 380)
    ic.paste(lg, ((512 - lg.width) // 2, (512 - lg.height) // 2))
    ic.resize((size, size), Image.LANCZOS).save(name, optimize=True)

print("ok")
