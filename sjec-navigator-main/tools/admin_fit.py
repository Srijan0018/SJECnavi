import math, json, numpy as np, cv2
S=21.45
def arc(cx,cy,R,a0,a1,n=16):
    return [(cx+R*math.cos(math.radians(a0+(a1-a0)*i/n)), cy-R*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
UG=[(55,72)]+arc(585,285,213,90,0)+[(798,348),(800,795),(368,797),(368,578),(292,486),(55,486)]
PORCH=[(47,488),(335,488),(335,800),(47,800)]
FW=[(190,167),(440,167),(440,284),(298,284),(298,510),(190,510)]
FE=[(583,437),(693,437),(693,702),(368,702),(368,584),(583,584)]
FS=[(693,362),(773,362),(773,437),(693,437)]
TOW1=[(585,285)]+arc(585,285,195,90,0)
TOW2=[(457,72)]+arc(582,282,210,90,0)[0:]+[(792,420),(637,420),(637,262),(457,262)]
PAV=[(298,282),(583,282),(583,584),(298,584)]
polys=dict(UG=UG,PORCH=PORCH,FW=FW,FE=FE,FS=FS,TOW1=TOW1,TOW2=TOW2,PAV=PAV)
# to metres, y up, origin = UG centroid
def cen(P):
    a=0;cx=0;cy=0
    for i in range(len(P)):
        x0,y0=P[i];x1,y1=P[(i+1)%len(P)];c=x0*y1-x1*y0;a+=c;cx+=(x0+x1)*c;cy+=(y0+y1)*c
    a/=2;return cx/(6*a),cy/(6*a)
ox,oy=cen(UG)
M={k:[((x-ox)/S,-(y-oy)/S) for x,y in P] for k,P in polys.items()}
OSM=[[-89.11,42.18],[-89.02,67.94],[-89.01,71.87],[-80.14,79.44],[-76.75,79.41],[-50.55,79.15],[-50.74,60.47],[-49.04,60.47],[-49.09,48.09],[-58.4,39.51],[-71.47,39.83],[-71.41,42.11]]
oc=cen(OSM)
R=0.25; W=int(100/R)
def rast(P):
    img=np.zeros((W,W),np.uint8)
    pts=np.array([[(x+50)/R,(y+50)/R] for x,y in P],np.int32)
    cv2.fillPoly(img,[pts],1);return img
def xf(P,th,dx,dy):
    c,s=math.cos(th),math.sin(th)
    return [(oc[0]+dx+x*c-y*s, oc[1]+dy+x*s+y*c) for x,y in P]
osm=rast([(x-oc[0],y-oc[1]) for x,y in OSM])
best=(0,)
for deg in range(0,360,2):
    th=math.radians(deg)
    for dx in np.arange(-5,5.1,1.0):
        for dy in np.arange(-5,5.1,1.0):
            P=xf(M['UG'],th,dx,dy)
            img=rast([(x-oc[0],y-oc[1]) for x,y in P])
            i=(img&osm).sum();u=(img|osm).sum()
            if i/u>best[0]: best=(i/u,deg,dx,dy)
print(best)
# refine
b0,d0,x0,y0=best
for deg in np.arange(d0-2,d0+2.1,0.5):
  for dx in np.arange(x0-1,x0+1.1,0.5):
    for dy in np.arange(y0-1,y0+1.1,0.5):
        th=math.radians(deg);P=xf(M['UG'],th,dx,dy);img=rast([(x-oc[0],y-oc[1]) for x,y in P])
        i=(img&osm).sum();u=(img|osm).sum()
        if i/u>best[0]: best=(i/u,deg,dx,dy)
print(best)
json.dump(dict(fit=best,M=M,oc=oc),open('admin_fit.json','w'))
# validate: UG + PORCH union
def rastU(Ps):
    img=np.zeros((W,W),np.uint8)
    for P in Ps: img|=rast(P)
    return img
best2=(0,)
for deg in range(0,360,2):
    th=math.radians(deg)
    for dx in np.arange(-5,5.1,1.0):
        for dy in np.arange(-5,5.1,1.0):
            img=rastU([[(x-oc[0],y-oc[1]) for x,y in xf(M[k],th,dx,dy)] for k in ('UG','PORCH')])
            i=(img&osm).sum();u=(img|osm).sum()
            if i/u>best2[0]: best2=(i/u,deg,dx,dy)
print('union',best2)
