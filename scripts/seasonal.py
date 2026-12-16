"""Rebuild offshore seasonal references using NOAA VIIRS monthly composites."""
from collections import defaultdict
from statistics import median
import sys, pathlib, csv, json, math, urllib.request
root=pathlib.Path(sys.argv[1])
sites=json.load(open('docs/waters.json'))
products={}
for k,var in [('chla','chlor_a'),('kd490','kd_490')]:
 grids=defaultdict(list)
 for region,box in [('Sun','[(-26.37):1:(-26.82)][(153.12):1:(153.21)]'),('Gold','[(-27.93):1:(-28.27)][(153.44):1:(153.62)]')]:
  path=root/(k+'Mon'+region+'.csv')
  if not path.exists():
   url='https://coastwatch.noaa.gov/erddap/griddap/noaacwNPPVIIRSSQ'+k+'Monthly.csv?'+var+'[(2019-01-01T12:00:00Z):1:(2026-10-01T12:00:00Z)][0]'+box
   urllib.request.urlretrieve(url,path)
  reader=csv.reader(open(path))
  assert next(reader)[-1]==var
  next(reader)
  for stamp,alt,y,x,value in reader:
   v=float(value)
   if float(alt)==0 and 0<v<(6 if k=='kd490' else 100):
    grids[float(y),float(x)].append([stamp[:7],v])
 for name,(y,x,*_) in sites.items():
  def dist(p):return 111*math.hypot(y-p[0],.89*(x-p[1]))
  p=min((p for p,data in grids.items() if len(data)>=48),key=dist)
  assert dist(p)<12
  vals=grids[p]
  seasons=[]
  for month in range(1,13):
   v=[v for d,v in vals if (int(d[5:])-month)%12 in (11,0,1)]
   assert len(v)>=6
   seasons.append(round(median(v),4))
  products.setdefault(name,{})[k]={'lat':round(p[0],5),'lon':round(p[1],5),'count':len(vals),'months':seasons}
  print(name,k,len(vals),round(dist(p),1),seasons[-1])
json.dump(products,open('docs/seasonal.json','w'),indent=2)
