# build/icon.png → build/icon.ico (16~256 여러 크기)
from PIL import Image
import os
d = os.path.join(os.path.dirname(__file__), "..", "build")
im = Image.open(os.path.join(d, "icon.png")).convert("RGBA")
im.save(os.path.join(d, "icon.ico"), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
