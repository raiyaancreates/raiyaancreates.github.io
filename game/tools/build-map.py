"""Draws the 42 territories from Natural Earth country outlines (public domain) and writes ../shared/world.js.
Needs countries.json beside it: world-atlas countries-50m.json turned into GeoJSON with topojson-client.
pip install shapely numpy scipy; python3 build-map.py"""
import json, math, sys
import numpy as np, shapely
from shapely.geometry import shape, Polygon, MultiPolygon, LineString, box
from shapely.ops import unary_union, polylabel, transform
from shapely.affinity import scale as sc, translate as tr
from shapely import make_valid
W=1000
feats=json.load(open('countries.json'))['features']
G={}
for f in feats:
    n=f['properties']['name']; geo=f['geometry']
    if n=='Russia':
        fix=lambda ring:[[x+360 if x<-160 else x,y] for x,y in ring]
        geo={'type':'MultiPolygon','coordinates':[[fix(q) for q in p] for p in geo['coordinates']]}
    g=make_valid(shape(geo)); G[n]=unary_union([G[n],g]) if n in G else g
def wrap(g): # push the far side of Russia past 180
    a=g.intersection(box(-180,-90,-160,90)); b=g.difference(box(-180,-90,-160,90)); return unary_union([tr(a,360,0),b])
G['Russia']=G['Russia'].buffer(0.02)
U=lambda s: unary_union([G[n.strip()] for n in s.split(',')])
def wig(pts,amp=0.7,seed=1):
    r=np.random.default_rng(seed); out=[]
    for (a,b),(c,d) in zip(pts,pts[1:]):
        n=max(2,int(math.hypot(c-a,d-b)/2)); L=math.hypot(c-a,d-b)
        for i in range(n):
            t=i/n; j=(r.random()-.5)*2*amp if i else 0
            out.append((a+(c-a)*t-(d-b)/L*j,b+(d-b)*t+(c-a)/L*j))
    out.append(pts[-1]); return out
def west(pts,seed=1,amp=.7): p=wig(pts,amp,seed); return Polygon([(-400,90)]+[(-400,-90)]+[(p[-1][0],-90)]+p[::-1]+[(p[0][0],90)]).buffer(0)
def south(pts,seed=1,amp=.7): p=wig(pts,amp,seed); return Polygon([(-400,-90)]+[(-400,p[0][1])]+p+[(400,p[-1][1]),(400,-90)]).buffer(0)
T={}
us=G['United States of America']; ca=G['Canada']; ru=G['Russia']; cn=U('China,Taiwan,Hong Kong,Macao'); kz=G['Kazakhstan']; au=G['Australia']; idn=G['Indonesia']
T['Alaska']=us.intersection(box(-180,51,-129,75))
low=us.intersection(box(-128,24,-60,50))
cut=west([(-97,55),(-97,43),(-100,37),(-100,24)],2)
T['Western United States']=low.intersection(cut); T['Eastern United States']=low.difference(cut)
s60=south([(-142,60),(-110,60),(-94,60),(-60,62.6)],3,.4)
T['Northwest Territory']=ca.difference(s60)
cs=ca.intersection(s60); w1=west([(-101,65),(-101,48)],4); w2=west([(-79.4,65),(-79.4,47),(-74.5,44.8)],5,.4)
T['Alberta']=cs.intersection(w1); T['Ontario']=cs.difference(w1).intersection(w2); T['Quebec']=cs.difference(w2)
T['Greenland']=G['Greenland']
T['Central America']=U('Mexico,Guatemala,Belize,Honduras,El Salvador,Nicaragua,Costa Rica,Panama')
T['Venezuela']=unary_union([U('Venezuela,Colombia,Guyana,Suriname'),G['France'].intersection(box(-60,0,-50,8))])
T['Peru']=unary_union([U('Peru,Bolivia'),G['Ecuador'].intersection(box(-83,-10,-60,5))]); T['Brazil']=G['Brazil']
T['Argentina']=U('Argentina,Chile,Uruguay,Paraguay').intersection(box(-80,-60,-50,0))
T['Iceland']=G['Iceland']; T['Great Britain']=U('United Kingdom,Ireland,Isle of Man')
T['Scandinavia']=U('Norway,Sweden,Finland,Åland').intersection(box(0,54,35,72))
T['Northern Europe']=U('Germany,Poland,Czechia,Austria,Netherlands,Belgium,Luxembourg,Denmark,Slovakia,Switzerland,Liechtenstein')
T['Southern Europe']=unary_union([U('Italy,San Marino,Vatican,Slovenia,Croatia,Bosnia and Herz.,Serbia,Montenegro,Albania,Macedonia,Greece,Bulgaria,Romania,Hungary,Kosovo'),G['Turkey'].intersection(box(20,39,28.9,43))])
T['Western Europe']=unary_union([G['France'].intersection(box(-6,41,10,52)),U('Spain,Portugal').intersection(box(-10,35.9,5,45)),U('Andorra,Monaco')])
ural_w=west([(61,85),(60,69),(58,60),(57,50)],6); ural_e=west([(75,85),(73,70),(74,60),(77,50)],7); sib_e=west([(110,85),(108,72),(104,62),(99,56),(97,48)],8)
T['Eastern Europe']=unary_union([ru.intersection(ural_w),U('Ukraine,Belarus,Estonia,Latvia,Lithuania,Moldova,Georgia,Armenia,Azerbaijan')])
r2=ru.difference(ural_w); T['Ural']=r2.intersection(ural_e); r3=r2.difference(ural_e); T['Siberia']=r3.intersection(sib_e); r4=r3.difference(sib_e)
kam=west([(161,85),(158,68),(147,61),(131,58),(121,56),(119,48)],9); r5=r4.intersection(kam); T['Kamchatka']=r4.difference(kam)
irk=south([(95,61.5),(115,61),(135,60)],10); T['Irkutsk']=r5.intersection(irk); T['Yakutsk']=r5.difference(irk)
kzw=west([(70,60),(69,50),(69,40)],11)
T['Afghanistan']=unary_union([kz.intersection(kzw),U('Afghanistan,Turkmenistan,Uzbekistan')])
mon=Polygon(wig([(105,55),(105,41.2),(112,40.5),(119,39.5),(121,38.5)],.4,12)+[(140,38),(140,56)]).buffer(0)
T['Mongolia']=unary_union([G['Mongolia'],cn.intersection(mon),U('North Korea,South Korea')])
T['China']=unary_union([cn.difference(mon),kz.difference(kzw),U('Kyrgyzstan,Tajikistan')])
T['Japan']=G['Japan']; T['India']=U('India,Pakistan,Nepal,Bhutan,Bangladesh,Sri Lanka,Siachen Glacier')
T['Siam']=unary_union([U('Myanmar,Thailand,Laos,Cambodia,Vietnam'),G['Malaysia'].intersection(box(98,0,105,8))])
T['Middle East']=unary_union([G['Turkey'].difference(box(20,39,28.9,43)),U('Syria,Lebanon,Israel,Palestine,Jordan,Iraq,Iran,Saudi Arabia,Yemen,Oman,United Arab Emirates,Qatar,Kuwait,Bahrain,Cyprus,N. Cyprus')])
T['North Africa']=U("Morocco,W. Sahara,Algeria,Tunisia,Mauritania,Mali,Niger,Chad,Senegal,Gambia,Guinea-Bissau,Guinea,Sierra Leone,Liberia,Côte d'Ivoire,Ghana,Togo,Benin,Burkina Faso,Nigeria")
T['Egypt']=U('Egypt,Libya'); T['East Africa']=U('Sudan,S. Sudan,Ethiopia,Eritrea,Djibouti,Somalia,Somaliland,Kenya,Uganda,Tanzania,Rwanda,Burundi')
T['Congo']=U('Dem. Rep. Congo,Congo,Central African Rep.,Cameroon,Gabon,Eq. Guinea'); T['South Africa']=U('South Africa,Lesotho,eSwatini,Namibia,Botswana,Zimbabwe,Mozambique,Zambia,Angola,Malawi').intersection(box(5,-36,42,0)); T['Madagascar']=G['Madagascar']
T['Indonesia']=unary_union([idn.intersection(box(90,-12,130.2,10)),G['Malaysia'].intersection(box(105,0,125,9)),U('Brunei,Timor-Leste')])
T['New Guinea']=unary_union([idn.intersection(box(130.2,-12,142,2)),G['Papua New Guinea']])
aw=west([(133.5,-5),(134,-22),(133,-45)],13); T['Western Australia']=au.intersection(aw); T['Eastern Australia']=au.difference(aw)

# --- a board projection of our own: roomier Europe and islands, narrower oceans
from scipy.interpolate import PchipInterpolator as P
X=P([-190,-170,-125,-95,-62,-25,-10,45,75,105,145,190],[-25,10,118,212,318,385,418,632,722,805,915,995])
Y=P([-60,-56,-35,-10,10,35,50,60,72,84],[572,562,505,432,366,262,172,112,52,14])
BUL=[]  # x,y,strength,radius
def bulge(name,s,r): BUL.append((name,s,r))
def proj(g):
    def f(x,y,z=None):
        return X(np.asarray(x)),Y(np.asarray(y))
    return transform(f,shapely.segmentize(g,1.2))
M={k:proj(make_valid(v)) for k,v in T.items()}
for (cx,cy,s,r) in [(505,205,.5,85),(180,315,.4,45),(312,405,.42,75),(800,345,.3,55)]:
    def f(x,y,z=None):
        x=np.asarray(x);y=np.asarray(y);d=np.exp(-((x-cx)**2+(y-cy)**2)/r**2);return x+(x-cx)*s*d,y+(y-cy)*s*d
    M={k:transform(f,v) for k,v in M.items()}
def polys(g): return [p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon']
ISO={'Iceland':(1.8,14,-2),'Great Britain':(1.5,-14,4),'Japan':(1.75,20,4),'Madagascar':(1.7,16,0),'New Guinea':(1.7,8,-8),'Indonesia':(1.3,-6,2),'Greenland':(.95,-6,8),'Western Australia':None,'Eastern Australia':None}
for k,v in ISO.items():
    if v: M[k]=tr(sc(M[k],v[0],v[0],origin='centroid'),v[1],v[2])
o=unary_union([M['Western Australia'],M['Eastern Australia']]).centroid
for k in ('Western Australia','Eastern Australia'): M[k]=tr(sc(M[k],1.22,1.12,origin=o),0,-6)
MIN={'Indonesia':28,'Northwest Territory':60,'Great Britain':60,'Japan':30,'Argentina':40}
for k,v in M.items():
    v=make_valid(v.buffer(.15)); ps=sorted(polys(v),key=lambda p:-p.area); m=MIN.get(k,45); M[k]=MultiPolygon([Polygon(p.exterior) for i,p in enumerate(ps) if i==0 or p.area>m])
# islands: puff up & soften so they read as chunky board shapes
for k,b in {'Indonesia':2.2,'Japan':2.4,'New Guinea':1.2,'Great Britain':1,'Central America':2.4,'Iceland':1}.items(): M[k]=M[k].buffer(b)
names=list(M); 
# exact coverage: earlier wins overlaps
order=sorted(names,key=lambda n:M[n].area); used=None
for n in order:
    g=M[n] if used is None else M[n].difference(used); M[n]=make_valid(g); used=M[n] if used is None else unary_union([used,M[n]])
# close hairline gaps between neighbours
arr=[MultiPolygon(polys(shapely.set_precision(M[n],.05))) for n in names]
arr=[MultiPolygon([p for i,p in enumerate(sorted(polys(a),key=lambda p:-p.area)) if i==0 or p.area>20]) for a in arr]
simp=shapely.coverage_simplify(arr,2.6)
M={n:MultiPolygon(polys(make_valid(s))) for n,s in zip(names,simp)}
CONT={'North America':('Alaska,Northwest Territory,Greenland,Alberta,Ontario,Quebec,Western United States,Eastern United States,Central America',5),'South America':('Venezuela,Peru,Brazil,Argentina',2),'Europe':('Iceland,Great Britain,Scandinavia,Eastern Europe,Northern Europe,Western Europe,Southern Europe',5),'Africa':('North Africa,Egypt,East Africa,Congo,South Africa,Madagascar',3),'Asia':('Ural,Siberia,Yakutsk,Kamchatka,Irkutsk,Mongolia,Japan,China,Afghanistan,Middle East,India,Siam',7),'Australia':('Indonesia,New Guinea,Western Australia,Eastern Australia',2)}
ab={'Ukraine':'Eastern Europe','NWT':'Northwest Territory','WUS':'Western United States','EUS':'Eastern United States','CAm':'Central America','GB':'Great Britain','Scand':'Scandinavia','NEur':'Northern Europe','WEur':'Western Europe','SEur':'Southern Europe','NAfrica':'North Africa','EAfrica':'East Africa','SAfrica':'South Africa','Afghan':'Afghanistan','MidEast':'Middle East','NGuinea':'New Guinea','WAus':'Western Australia','EAus':'Eastern Australia'}
E=[tuple(ab.get(t,t) for t in e.split('-')) for e in '''Alaska-NWT Alaska-Alberta Alaska-Kamchatka NWT-Alberta NWT-Ontario NWT-Greenland Greenland-Ontario Greenland-Quebec Greenland-Iceland Alberta-Ontario Alberta-WUS Ontario-Quebec Ontario-WUS Ontario-EUS Quebec-EUS WUS-EUS WUS-CAm EUS-CAm CAm-Venezuela Venezuela-Peru Venezuela-Brazil Peru-Brazil Peru-Argentina Brazil-Argentina Brazil-NAfrica Iceland-GB Iceland-Scand GB-Scand GB-NEur GB-WEur Scand-NEur Scand-Ukraine Ukraine-NEur Ukraine-SEur NEur-WEur NEur-SEur WEur-SEur Ukraine-Ural Ukraine-Afghan Ukraine-MidEast SEur-MidEast SEur-Egypt SEur-NAfrica WEur-NAfrica NAfrica-Egypt NAfrica-EAfrica NAfrica-Congo Egypt-EAfrica Egypt-MidEast EAfrica-Congo EAfrica-SAfrica EAfrica-Madagascar EAfrica-MidEast Congo-SAfrica SAfrica-Madagascar Ural-Siberia Ural-China Ural-Afghan Siberia-Yakutsk Siberia-Irkutsk Siberia-Mongolia Siberia-China Yakutsk-Kamchatka Yakutsk-Irkutsk Kamchatka-Irkutsk Kamchatka-Mongolia Kamchatka-Japan Irkutsk-Mongolia Mongolia-Japan Mongolia-China China-Afghan China-India China-Siam Afghan-MidEast Afghan-India MidEast-India India-Siam Siam-Indonesia Indonesia-NGuinea Indonesia-WAus NGuinea-WAus NGuinea-EAus WAus-EAus'''.split()]
order=[n for c in CONT.values() for n in c[0].split(',')]; assert sorted(order)==sorted(names),set(order)^set(names)
S={frozenset(e) for e in E}; sea=[]
for i,a in enumerate(order):
    for b in order[i+1:]:
        L=M[a].buffer(.9).intersection(M[b].buffer(.9)).area/1.8
        if frozenset((a,b)) in S:
            if L<7: sea.append((a,b))
        elif L>3: print('TOUCH but no route:',a,'-',b,round(L,1))
print('sea lanes',len(sea),sea)
minx=min(m.bounds[0] for m in M.values());miny=min(m.bounds[1] for m in M.values());maxx=max(m.bounds[2] for m in M.values());maxy=max(m.bounds[3] for m in M.values());print('bounds',minx,miny,maxx,maxy)
out={'lands':[],'regions':[],'sea':[]}
idx={n:i for i,n in enumerate(order)}
for n in order:
    big=max(polys(M[n]),key=lambda p:p.area); c=polylabel(big,1); r=big.exterior.distance(c)
    ax={'Western Europe':(441,190),'Great Britain':(418,139),'Kamchatka':(941,84),'Northwest Territory':(120,88),'Egypt':(545,306),'Western Australia':(848,466),'Eastern Australia':(909,472),'Argentina':(306,490),'Peru':(268,440)}.get(n,(c.x,c.y))
    out['lands'].append({'name':n,'p':[[[round(x,1),round(y,1)] for x,y in p.exterior.coords[:-1]] for p in polys(M[n])],'x':round(ax[0],1),'y':round(ax[1],1),'rad':round(r,1),'area':round(M[n].area),'n':sorted(idx[next(iter(e-{n}))] for e in S if n in e)})
for c,(l,b) in CONT.items(): out['regions'].append({'name':c,'lands':[idx[n] for n in l.split(',')],'bonus':b})
out['sea']=[[idx[a],idx[b]] for a,b in sea]
for i,r in enumerate(out['regions']):
    for l in r['lands']: out['lands'][l]['r']=i
open('../shared/world.js','w').write("// Made by tools/build-map.py from Natural Earth (public domain). Each land: outline polygons, where the army stands, neighbours, region.\nexport const WORLD = "+json.dumps({'w':1010,'h':578,**{**out,'lands':[{k:v for k,v in l.items() if k!='area'} for l in out['lands']]}},separators=(',',':'),ensure_ascii=False)+";\n")
print('small:',sorted([(l['rad'],l['area'],l['name']) for l in out['lands']])[:14]); print('bytes',len(json.dumps(out)))
