"""Generates the app icon set. Run with: python scripts/make-icons.py
Design: a white boxing glove on a strong red field with a gold spark for the "trick".
Red reads as energy, one bold shape stays recognisable at small sizes, and the
gold accent draws the eye in a row of store results."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os

ROOT = os.path.join(os.path.dirname(__file__), '..')
FONT = os.path.join(ROOT, 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.ttf')
OUT = os.path.join(ROOT, 'assets/images')
GLOVE, SPARK = chr(985957), chr(0xF0241)  # boxing-glove, flash
RED, DARK, GOLD, WHITE = (229, 32, 47), (120, 12, 24), (245, 185, 33), (255, 255, 255)
S = 1024

def background(size=S):
    img = Image.new('RGB', (size, size), DARK)
    glow = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(glow)
    d.ellipse([-size * 0.15, -size * 0.25, size * 0.95, size * 0.85], fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.16))
    img.paste(Image.new('RGB', (size, size), RED), mask=glow)
    return img

def glyph(char, px, color):
    font = ImageFont.truetype(FONT, px)
    layer = Image.new('RGBA', (px * 2, px * 2), (0, 0, 0, 0))
    ImageDraw.Draw(layer).text((px, px), char, font=font, fill=color, anchor='mm')
    return layer.crop(layer.getbbox())

def art(scale=1.0, mono=False):
    """Glove and spark on a transparent 1024 canvas, centred."""
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    glove = glyph(GLOVE, int(620 * scale), WHITE)
    gx, gy = (S - glove.width) // 2, (S - glove.height) // 2 + int(80 * scale)
    if not mono:
        shadow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        shadow.paste((0, 0, 0, 110), (gx + 14, gy + 22), glove)
        layer = Image.alpha_composite(layer, shadow.filter(ImageFilter.GaussianBlur(18)))
    layer.paste(glove, (gx, gy), glove)
    spark = glyph(SPARK, int(250 * scale), WHITE if mono else GOLD)
    layer.paste(spark, (gx + int(40 * scale), gy - int(215 * scale)), spark)
    return layer

def save(img, name, size=None):
    if size:
        img = img.resize((size, size), Image.LANCZOS)
    img.save(os.path.join(OUT, name), optimize=True)

full = background().convert('RGBA')
full = Image.alpha_composite(full, art(1.0))
save(full.convert('RGB'), 'icon.png')
save(full.convert('RGB'), 'favicon.png', 48)
save(background(), 'android-icon-background.png')
save(art(0.62), 'android-icon-foreground.png')       # inside the adaptive-icon safe zone
save(art(0.62, mono=True), 'android-icon-monochrome.png')
save(art(1.0), 'splash-icon.png', 400)
print('icons written')
