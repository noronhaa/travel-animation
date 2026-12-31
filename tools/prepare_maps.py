"""Run with Pillow and NumPy from the project root when source maps change."""
from pathlib import Path
import json
from PIL import Image, ImageFilter
import numpy as np

root = Path('public/maps')
out = root / 'layers-v1'
out.mkdir(exist_ok=True)
# A small grid keeps the original 120 pixels/degree, without decoding the
# whole of East Asia on the phone. Overlap one pixel for bilinear sampling.
span, scale = 12, 120
side = span * scale
overlap = 1
sources = [('asia',72,28),('basewest',93,1),('baseeast',108,42),('baseuk',-12,60)]
regions = []
for name,left,top in sources:
    img = Image.open(root / (name+'.jpg')).convert('RGB')
    regions.append((img,left*scale,top*scale))
world = Image.open(root / 'world.jpg')
tiles = []
for west in range(-12,144,span):
    for south in range(-12,60,span):
        x,y = west*scale, (south+span)*scale
        selected = [(img,l,t) for img,l,t in regions if l < x+side and l+img.width > x
                    and t > y-side and t-img.height < y]
        if not selected:
            continue
        x -= overlap
        y += overlap
        n = side+overlap*2
        tile = world.resize((n,n),Image.Resampling.BICUBIC,box=(
            3600+x/6,1800-y/6,3600+(x+n)/6,1800-(y-n)/6))
        for img,l,t in selected:
            # Feather the boundary where coverage ends.
            dx = np.minimum(x-l+np.arange(n),l+img.width-x-1-np.arange(n))
            dy = np.minimum(t-y+np.arange(n),y-t+img.height-1-np.arange(n))
            alpha = np.clip(np.minimum.outer(dy,dx)*4,0,255).astype('uint8')
            tile.paste(img.crop((x-l,t-y,x-l+n,t-y+n)),mask=Image.fromarray(alpha))
        key = f'{west}_{south}'
        tiles.append(key)
        tile.save(out / (key+'.jpg'), quality=94, subsampling=0, optimize=True)

# Store only the feathered coverage masks. The shader uses the original
# full-resolution JPEG for colour and per-pixel water detection.
names = 'bali thai northvn centralvn java sumatra malay japan visayas palawan seoul hcm london north south'.split()
sheet = Image.new('L',(1500,900))
for i,name in enumerate(names):
    with Image.open(root / (name+'.jpg')) as src:
        green = src.getchannel('G').resize((300,300))
    valid = green.point(lambda g: 255 if g>12 else 0)
    mask = valid.filter(ImageFilter.MinFilter(11)).filter(ImageFilter.GaussianBlur(3))
    sheet.paste(mask, (300*(i%5),300*(i//5)))
sheet.save(out/'coverage.png',optimize=True)
Path('src/mapIndex.json').write_text(json.dumps(dict(span=span,scale=scale,tiles=tiles,masks=names),indent=2)+'\n')
