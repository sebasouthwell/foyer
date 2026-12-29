"""Draws foyer.ico: a doorway of warm light with a play mark."""
import sys
from PIL import Image, ImageDraw
S = 1024
im = Image.new("RGBA", (S, S)); d = ImageDraw.Draw(im)
d.rounded_rectangle((32, 32, S-32, S-32), 210, fill="#17434A")
d.pieslice((262, 190, 762, 690), 180, 360, fill="#FFC65C")
d.rectangle((262, 438, 762, 850), fill="#FFC65C")
d.polygon([(430, 440), (430, 700), (650, 570)], fill="#0C2226")
im.save(sys.argv[1], sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
