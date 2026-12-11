# 유령 아이콘(kongi.ico) 만들기
from PIL import Image, ImageDraw
S=256; im=Image.new("RGBA",(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
d.pieslice((28,10,228,210),180,360,fill=(250,250,252,255),outline=(90,90,110,255),width=10)
d.rectangle((28,110,228,220),fill=(250,250,252,255))
for i in range(4):
    x=28+i*50; d.ellipse((x,195,x+50,245),fill=(250,250,252,255))
d.line((28,110,28,220),fill=(90,90,110,255),width=10); d.line((228,110,228,220),fill=(90,90,110,255),width=10)
d.ellipse((80,90,106,124),fill=(40,40,60,255)); d.ellipse((150,90,176,124),fill=(40,40,60,255))
d.ellipse((115,140,141,160),fill=(40,40,60,255))
im.save("kongi.ico",sizes=[(16,16),(32,32),(48,48),(256,256)])
