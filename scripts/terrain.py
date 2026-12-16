"""Run from repository root with GDAL and a folder containing the three rasters listed in docs/experience.md."""
import sys,math,json,subprocess
from osgeo import gdal
gdal.UseExceptions()
folder=sys.argv[1]+'/'
sites=json.loads(subprocess.check_output(['node','--input-type=module','-e','import {sites} from "./app/sites.ts";console.log(JSON.stringify(sites))']))
sea=gdal.Open(folder+'south.tif').ReadAsArray()
out={}
for s in sites:
 lat,lon=s['lat'],s['lon']
 mask=gdal.Open(folder+('S27E153' if lat>-27 else 'S30E153')+'.tif')
 x,y=mask.GetGeoTransform()[0::3][:2]
 def point(a,r):
  return lat+math.cos(math.radians(a))*r/111200,lon+math.sin(math.radians(a))*r/(111200*math.cos(math.radians(lat)))
 def cell(a,r):
  p,q=point(a,r)
  return int((y-p)*12000),int((q-x)*12000)
 i,j=cell(0,0); R=880
 m=mask.GetRasterBand(1).ReadAsArray(j-R,i-R,R*2+1,R*2+1)
 def water(i1,j1):return m[R+i1-i,R+j1-j]==80
 def anchor():
  for r in range(0,501,10):
   for a in range(0,360,15):
    u,v=cell(a,r)
    if all(water(u+k,v+l) for k in (-1,0,1) for l in (-1,0,1)):return u,v,r
  raise ValueError(s['name'])
 u,v,off=anchor()
 def fetch(a):
  land=0
  for r in range(20,6001,10):
   k,l=cell(a,r)
   land=0 if water(k+u-i,l+v-j) else land+1
   if land==3:return r-20
  return 6000
 distances=[fetch(a*22.5) for a in range(16)]
 bearing=s['facing'] if not s['tidal'] else 90
 depths=[]
 for a in range(-20,21,10):
  for r in range(400,1201,200):
   p,q=point(bearing+a,r)
   z=float(sea[int((-15-p)*240),int((q-150)*240)])
   if -100<z<=-1:depths.append(-z)
 out[s['name']]={'anchor':off,'fetch':distances,'depth':round(sorted(depths)[len(depths)//2],1) if len(depths)>=5 else None}
 print(s['name'],out[s['name']])
json.dump(out,open('docs/terrain.json','w'),indent=2)
