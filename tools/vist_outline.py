# vist+ outline drawings: 3D models drawn only with their edges, in the brand greens. OUT=/some/folder python3 tools/vist_outline.py lead_d hook_g sheets_d
import math,subprocess,tempfile,sys
from concurrent.futures import ThreadPoolExecutor
import os;S=os.environ.get('OUT','./vist-outline')+'/';os.makedirs(S,exist_ok=True)
D,G,L,W='#394032','#8dab7f','#cfee9d','#f6faf4'
sub=lambda a,b:tuple(p-q for p,q in zip(a,b));dot=lambda a,b:sum(p*q for p,q in zip(a,b))
cross=lambda a,b:(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def nrm(a): l=math.sqrt(dot(a,a)) or 1;return tuple(p/l for p in a)
class Scene:
    def __init__(s,w,h,loc,tgt,f,bg): s.w,s.h,s.loc,s.f,s.bg=w,h,loc,f,bg;s.z=nrm(sub(tgt,loc));s.x=nrm(cross(s.z,(0,0,1)));s.y=cross(s.x,s.z);s.l=[]
    def p(s,a): d=sub(a,s.loc);k=s.f*s.w/dot(d,s.z);return s.w/2+dot(d,s.x)*k,s.h/2-dot(d,s.y)*k
    def line(s,pts,c,w=3,closed=False,o=0): s.l.append((o,'M'+'L'.join('%.1f %.1f'%s.p(a) for a in pts)+('z' if closed else ''),c,w))
    def svg(s): return ''.join(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w*(1.45 if s.w==1200 else 1.15):.1f}" stroke-linejoin="round" stroke-linecap="round"/>' for o,d,c,w in sorted(s.l,key=lambda t:t[0]))
    def box(s,c,z,col,w=3,m=lambda p:p,o=0):
        P=lambda a,b,e:m((c[0]+a*z[0]/2,c[1]+b*z[1]/2,c[2]+e*z[2]/2));q=((-1,-1),(1,-1),(1,1),(-1,1))
        for e in(-1,1): s.line([P(a,b,e) for a,b in q],col,w,True,o)
        for a,b in q: s.line([P(a,b,-1),P(a,b,1)],col,w,o=o)
    def rings(s,R,col,w=3,every=1,m=lambda p:p,closed=True,o=0):   # list of rings: lines round and lines along
        for r in R: s.line([m(p) for p in r],col,w,closed,o)
        for i in range(0,len(R[0]),every): s.line([m(r[i]) for r in R],col,w,o=o)
    def cyl(s,a,b,r,col,w=3,n=24,every=4,k=1,m=lambda p:p,o=0):
        z=nrm(sub(b,a));x=nrm(cross(z,(0,1,0) if abs(z[1])<.9 else (1,0,0)));y=cross(z,x)
        s.rings([[tuple(a[i]+(b[i]-a[i])*t/k+r*(x[i]*math.cos(q*2*math.pi/n)+y[i]*math.sin(q*2*math.pi/n)) for i in range(3)) for q in range(n)] for t in range(k+1)],col,w,every,m,o=o)
    def tube(s,P,rad,col,w=3,n=14,every=2,m=lambda p:p,o=0):   # sweep in the xz plane
        R=[]
        for i,p in enumerate(P):
            t=nrm(sub(P[min(i+1,len(P)-1)],P[max(i-1,0)]));y=(0,1,0);x=nrm(cross(t,y));r=rad[i] if isinstance(rad,list) else rad
            R.append([tuple(p[j]+r*(x[j]*math.cos(q*2*math.pi/n)+y[j]*math.sin(q*2*math.pi/n)) for j in range(3)) for q in range(n)])
        s.rings(R,col,w,every,m,o=o)
    def lattice(s,a,b,t,n,col,w=2.4,o=0,taper=True):
        z=nrm(sub(b,a));x=(0,1,0) if abs(z[1])<.9 else (1,0,0);x=nrm(cross(z,x));y=cross(z,x);q=((-1,-1),(1,-1),(1,1),(-1,1));R=[]
        for i in range(n+1):
            u=i/n;k=t/2*(min(1,.35+u*5,.35+(1-u)*5) if taper else 1);R.append([tuple(a[j]+(b[j]-a[j])*u+k*(x[j]*e+y[j]*f) for j in range(3)) for e,f in q])
        s.rings(R,col,w,1,o=o)
        for i in range(n):
            for k in range(4): s.line([R[i][k],R[i+1][(k+1)%4]] if i%2 else [R[i+1][k],R[i][(k+1)%4]],col,w*.7,o=o)
A=[(1369.68,797.6),(798.33,797.6),(798.33,226.27),(893.55,321.49),(893.55,702.38),(1274.45,702.38)];B=[(703.1,797.6),(703.1,1273.73),(607.88,1178.51),(607.88,797.6),(226.98,797.6),(131.76,702.38),(703.1,702.38)]
B=[(703.1,702.38),(703.1,1273.73),(607.88,1178.51),(607.88,797.6),(226.98,797.6),(131.76,702.38)]
P_=lambda q,k:((q[0]-750.7)/k,(750-q[1])/k)
def sheet(path,mod,dep,closed=True):       # sheet pile line along a path, seen from above: one trapezoid per pile
    out=[];n=len(path)
    for i in range(n if closed else n-1):
        a,b=path[i],path[(i+1)%n];l=math.dist(a,b);c=max(2,2*round(l/mod/2));t=((b[0]-a[0])/l,(b[1]-a[1])/l);nn=(-t[1],t[0]);m=l/c
        for k in range(c):
            e=dep/2*(1 if k%2 else -1)
            for u in(.14,.86): out.append((a[0]+t[0]*m*(k+u)+nn[0]*e,a[1]+t[1]*m*(k+u)+nn[1]*e))
    return out
def lead(bg,c1,c2,c3):
    s=Scene(1920,1080,(-9,-62,66),(-.9,3.0,0),1.08,bg)
    # ground: a grid that the walls go through
    for i in range(-16,17): s.line([(i*4,-40,0),(i*4,56,0)],c3,2,o=0);s.line([(-80,i*4+8,0),(80,i*4+8,0)],c3,2,o=0)
    z0,z1=1.4,-6.5
    for j,poly in enumerate((A,B)):
        q=sheet([P_(p,25) for p in poly],1.35,.8);n=len(q)
        for z,c,w,o in((z1,c2,2.2,1),(z0,c1,5,5)): s.line([(x,y,z) for x,y in q],c,w,True,o)
        for x,y in q: s.line([(x,y,z0),(x,y,z1)],c2,1.7,o=2)
    # crawler crane driving the last pile
    top=P_((798.33,226.27),25);cx,cy=-13.5,14.5
    for dy in(-2.1,2.1):
        st=[(cx+3.2+math.cos(a)*.95,.95+math.sin(a)*.95) for a in[math.pi/2-math.pi*i/8 for i in range(9)]]+[(cx-3.2-math.cos(a)*.95,.95-math.sin(a)*.95) for a in[math.pi/2-math.pi*i/8 for i in range(9)]]
        for yy in(cy+dy-.55,cy+dy+.55): s.line([(x,yy,z) for x,z in st],c1,2.6,True,4)
        for x,z in st[::2]: s.line([(x,cy+dy-.55,z),(x,cy+dy+.55,z)],c1,2,o=4)
        for k in range(-3,4): s.line([(cx+k*.95,cy+dy-.55,1.9),(cx+k*.95,cy+dy+.55,1.9)],c1,2,o=4)
    s.box((cx-1.2,cy,3.4),(6.4,3.4,2.2),c1,3,o=4);s.box((cx+2.9,cy-1.1,3.5),(1.8,1.6,2.4),c1,3,o=4);s.box((cx-4.9,cy,3.3),(1.2,3.8,2.0),c1,3,o=4)
    tip=(top[0]+.5,top[1]-1,15);s.lattice((cx+2,cy,3),tip,1.5,15,c1,2.2,o=4);s.line([(cx-3,cy,4.5),(cx-2.5,cy,8.5),tip],c1,2,o=4);s.line([(cx-4,cy,4.5),(cx-2.5,cy,8.5)],c1,2,o=4)
    hx,hy=tip[0],tip[1]
    for e in(-.35,.35): s.line([(hx+e,hy,15),(hx+e,hy,10.6)],c1,1.8,o=6)
    s.box((hx,hy,9.6),(2.6,1.3,1.9),c1,3.4,o=6);s.box((hx,hy,8.2),(1.2,.8,.9),c1,3,o=6)
    q=sheet([(hx-1.35,hy),(hx+1.35,hy)],1.35,.8,False)
    for z in(7.8,z1+4): s.line([(x,y,z) for x,y in q],c1,4,o=6)
    for x,y in q: s.line([(x,y,7.8),(x,y,z1+4)],c1,2.6,o=6)
    return s
def piles(bg,c1,c2,c3):          # three bored piles: drill, cage, casing
    s=Scene(1200,1500,(-7,-60,19),(0,0,-3.6),3.75,bg);gy=0
    for i in range(-6,7): s.line([(i*2,-7,gy),(i*2,9,gy)],c3,2,o=0);s.line([(-12,i*1.6+1,gy),(12,i*1.6+1,gy)],c3,2,o=0) if -5<=i<=5 else None
    X=(-5.2,0,5.2);bot=-13
    # casing with an auger
    s.cyl((X[0],0,bot+3),(X[0],0,3.4),1.75,c2,2.6,36,6,6,o=1)
    N=220;h=lambda t,r:(X[0]+r*math.cos(t),r*math.sin(t),bot+2+t*.26)
    s.line([h(i*.22,1.45) for i in range(N)],c1,4,o=3);s.line([h(i*.22,.28) for i in range(N)],c1,2,o=3)
    for i in range(0,N,3): s.line([h(i*.22,.28),h(i*.22,1.45)],c1,1.8,o=3)
    s.cyl((X[0],0,bot+2),(X[0],0,6.8),.28,c1,2.4,12,4,1,o=3)
    # rebar cage
    s.cyl((X[1],0,bot),(X[1],0,0),1.75,c3,2.4,36,6,1,o=1)
    for k in range(12): a=k*math.pi/6;s.line([(X[1]+1.35*math.cos(a),1.35*math.sin(a),bot+.6),(X[1]+1.35*math.cos(a),1.35*math.sin(a),5.2)],c1,3,o=3)
    s.line([(X[1]+1.45*math.cos(t*.3),1.45*math.sin(t*.3),bot+.8+t*.3*.115) for t in range(490)],c2,2.6,o=2)
    # finished pile with its head
    s.cyl((X[2],0,bot),(X[2],0,.9),1.75,c1,3,48,3,7,o=2);s.box((X[2],0,1.9),(4.4,4.4,2.0),c2,3.4,o=3)
    for k in range(8): a=k*math.pi/4;s.line([(X[2]+1.2*math.cos(a),1.2*math.sin(a),.9),(X[2]+1.2*math.cos(a),1.2*math.sin(a),4.4)],c1,2.6,o=3)
    return s
def hook(bg,c1,c2,c3):
    s=Scene(1200,1500,(-9,-46,-3),(0,0,2.9),2.95,bg);T=1.05
    for j,poly in enumerate((A,B)):
        q=[P_(p,100) for p in poly]
        for y,o in((-T/2,5),(T/2,4)):
            s.line([(x,y,z) for x,z in q],c1,5,True,o)
        for x,z in q: s.line([(x,-T/2,z),(x,T/2,z)],c1,5,o=4)
        ce=[P_(p,100) for p in poly]
        # inner wall of the tube
        n=len(q);inn=[]
        for i in range(n):
            a,b,c=q[i-1],q[i],q[(i+1)%n];u=nrm((b[0]-a[0],b[1]-a[1],0));v=nrm((c[0]-b[0],c[1]-b[1],0));cr=u[0]*v[1]-u[1]*v[0];ar=sum(q[k][0]*q[(k+1)%n][1]-q[(k+1)%n][0]*q[k][1] for k in range(n));sg=1 if ar>0 else -1
            m=nrm((-(u[1]+v[1]),u[0]+v[0],0));k=.13/max(.3,m[0]*-u[1]+m[1]*u[0]);inn.append((b[0]+m[0]*k*sg,b[1]+m[1]*k*sg))
        for y in(-T/2+.13,T/2-.13): s.line([(x,y,z) for x,z in inn],c2,2.4,True,3)
        for x,z in inn: s.line([(x,-T/2+.13,z),(x,T/2-.13,z)],c2,2.4,o=3)
    H=9.1;key=[(0,.65,.2),(0,.2,.2),(.12,-.15,.21),(.52,-.55,.25),(.62,-1.1,.3),(.3,-1.6,.33),(-.3,-1.68,.31),(-.78,-1.3,.24),(-.86,-.8,.15),(-.72,-.5,.05)]
    P=[];R=[]
    for i in range(len(key)-1):
        a,b,c,d=key[max(i-1,0)],key[i],key[i+1],key[min(i+2,len(key)-1)]
        for k in range(4):
            t=k/4;v=[.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t**3) for j in range(3)];P.append((v[0],0,H+v[1]));R.append(v[2])
    s.tube(P,R,c1,2.2,12,2,o=4)
    s.box((0,0,H+1.1),(1.0,.72,.5),c2,3,o=3);s.cyl((0,0,H+.6),(0,0,H+.9),.3,c2,2.4,16,4,1,o=3)
    for y in(-.42,.42): s.box((0,y,H+2.3),(1.7,.16,2.3),c2,3,o=3)
    for x in(-.38,.38): s.cyl((x,-.3,H+2.45),(x,.3,H+2.45),.62,c2,2.4,28,7,1,o=3)
    for x in(-.95,-.42,.42,.95): s.line([(x,0,H+2.6),(x,0,H+12)],c2,3,o=2)
    k=(-.02,0,H-1.42)
    for x,z in(P_((330,702),100),P_((640,702),100),(P_((846,274),100)[0],P_((846,274),100)[1]-.12),P_((1190,702),100)):
        s.box((x,0,z+.16),(.62,.2,.42),c1,2.6,o=4);s.line([(x,0,z+.38),k],c2,3.4,o=2)
    # wall behind: formwork panels
    for i in range(-3,5): s.line([(i*5.2-1,5,-20),(i*5.2-1,5,30)],c3,2.4,o=0)
    for j in range(-5,8): s.line([(-30,5,j*3.2),(30,5,j*3.2)],c3,2.4,o=0)
    return s
def helmets(bg,c1,c2,c3):
    s=Scene(1200,1500,(0,-26,13.5),(0.02,-.05,.25),7.5,bg);tau=2*math.pi
    def hat(cx,cy,r,c,ink,o):
        n=40;ca,sa=math.cos(r),math.sin(r)
        def m(p): return(cx+p[0]*ca-p[1]*sa,cy+p[0]*sa+p[1]*ca,p[2])
        def z_(x,y): q=max(0,1-(x/.86)**2-(y/1.02)**2);z=q**.43*.86;d=0
            
        Z=lambda f:max(0,math.cos(f))**.72*.84+.1
        def dome(f,t): return math.sin(f)*.86*math.cos(t),math.sin(f)*1.02*math.sin(t),Z(f)
        R=[[dome(max(.05,i/9)*math.pi/2,t*tau/n) for t in range(n)] for i in range(10)]
        def ring(a,b,z,sh=0): return[(math.cos(t*tau/n)*a,math.sin(t*tau/n)*b*(1+sh*max(0,-math.sin(t*tau/n))),z) for t in range(n)]
        s.rings(R+[ring(.88,1.04,.07),ring(.95,1.12,.03,.42),ring(.96,1.13,-.02,.42)],c,2.2,2,m,o=o)
        for rx in(-.36,-.24,-.06,.06,.24,.36):     # ribs over the crown
            e=lambda f:(rx,math.sin(f)*1.02,(max(0,math.cos(f)**2-(rx/.86)**2)**.5)**.72*.84+.115)
            s.line([m(e(math.radians(g))) for g in range(-18,62,5)],c,2.6,o=o)
        # the mark laid on the front of the dome
        def put(u,v):       # project the flat mark onto the front of the dome
            d=nrm((0,-.80,.60));up=nrm((0,.60,.80));o_=(u,v*up[1]-.08,.36+v*up[2]);lo,hi=0,1.6
            for _ in range(30):
                t=(lo+hi)/2;q=tuple(o_[i]+d[i]*t for i in range(3));r2=(q[0]/.86)**2+(q[1]/1.02)**2;ins=r2<1 and q[2]<(1-r2)**.36*.84+.1
                lo,hi=(t,hi) if ins else (lo,t)
            return m(tuple(o_[i]+d[i]*(lo+.012) for i in range(3)))
        for poly in(A,B):
            q=[P_(p,1150) for p in poly];pts=[]
            for i in range(len(q)):
                a,b=q[i],q[(i+1)%len(q)];pts+=[put(a[0]+(b[0]-a[0])*t/6,a[1]+(b[1]-a[1])*t/6) for t in range(6)]
            s.line(pts,ink,7,True,o+1)
    hat(-.55,2.35,.1,c2,c1,1);hat(.6,.1,-.06,c1,c1,3);hat(-.55,-2.1,.05,c3,c1,5)
    return s
def sheets(bg,c1,c2,c3):         # five sheet piles locked together, seen from above
    s=Scene(1200,1500,(-13,-30,25),(0,0,-3.4),4.05,bg)
    for i in range(-8,9): s.line([(i*2,-16,-1.5),(i*2,16,-1.5)],c3,2,o=0);s.line([(-16,i*2,-1.5),(16,i*2,-1.5)],c3,2,o=0)
    P=[(-1.12,0),(-.72,0),(-.42,.95),(.42,.95),(.72,0),(1.12,0)];t=.13
    lock=[(1.12,0),(1.22,.10),(1.16,.24),(1.04,.22)]
    for k,(top,c,w) in enumerate(((.6,c2,2.4),(1.5,c2,2.4),(3.4,c1,3.4),(1.0,c2,2.4),(.3,c2,2.4))):
        g=1 if k%2 else -1;x0=(k-2)*2.24;a=[(x0+x,g*y) for x,y in P];n=len(a);b=[]
        for i in range(n):
            p,q,r=a[max(i-1,0)],a[i],a[min(i+1,n-1)];d=nrm((r[0]-p[0],r[1]-p[1],0));b.append((q[0]-d[1]*t,q[1]+d[0]*t))
        ring=a+b[::-1]
        for z in(top,-9): s.line([(x,y,z) for x,y in ring],c,w*(1.25 if z==top else .8),True,2+k%2)
        for x,y in ring: s.line([(x,y,top),(x,y,-9)],c,w*.8,o=2)
        s.line([(x0+x,g*y,top) for x,y in lock],c,w,o=4)
        s.cyl((x0,g*.95-.1,top-.7),(x0,g*.95+.2,top-.7),.16,c,w*.8,20,20,1,o=3)
    return s
J={};T={'d':('#171c14',L,G,D),'s':(G,D,L,W),'w':(W,D,G,L),'g':(L,D,'#6f8f62',W)}
for f in(lead,piles,hook,helmets,sheets):
    for t in T: J[f.__name__+'_'+t]=(f,T[t])
def shot(n):
    f,a=J[n];s=f(*a);h=S+n+'.html';open(h,'w').write(f'<!doctype html><style>*{{margin:0}}body{{background:{s.bg}}}svg{{display:block}}</style><svg xmlns="http://www.w3.org/2000/svg" width="{s.w}" height="{s.h}">{s.svg()}</svg>')
    subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','--headless=new','--no-first-run','--hide-scrollbars','--user-data-dir='+tempfile.mkdtemp(),f'--window-size={s.w},{s.h}','--screenshot='+S+n+'.png','file://'+h],capture_output=True,timeout=60)
if __name__=='__main__':
    with ThreadPoolExecutor(4) as e:list(e.map(shot,sys.argv[1:] or list(J)))
