import json
from pathlib import Path
cities={}
for line in open("data/cities5000.txt"):
    r=line.split('\t')
    if len(r)>14 and len(r[8])==2:
        k=(r[2],r[8])
        if k not in cities or cities[k][0]<int(r[14]): cities[k]=(int(r[14]),float(r[4]),float(r[5]))
for p in json.load(open('public/demo.json')):
    # Use the demo's coordinates but keep the real population, so the demo never affects ranking.
    k=(p['name'],p['code'])
    cities[k]=(cities.get(k,(0,))[0],p['lat'],p['lon'])
with open("public/places.tsv","w") as f:
    for (name,code),(_,lat,lon) in sorted(cities.items(),key=lambda r:-r[1][0]):
        print(name,code,lat,lon,sep='\t',file=f)
print(len(cities))
