import bpy,sys,math,random,os
from mathutils import Vector,noise,Matrix
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import cyclesgpu
a=sys.argv[sys.argv.index('--')+1:]
# usage: -- MODE OUT HEIGHT SAMPLES [aspect | nframes [first last]]
MODE=a[0]; OUT=os.path.abspath(a[1]); H=int(a[2]); SPP=int(a[3]); EXTRA=a[4:]
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; C=S.collection
TEMP_NAME="SILLAGE"
# the worlds share this file:  WORLD=amber (default)  |  WORLD=salt  |  WORLD=rose
WORLD=os.environ.get('WORLD','amber'); SALT=WORLD=='salt'; ROSE=WORLD=='rose'
def pick(a,b,c=None): return b if SALT else c if ROSE and c is not None else a
# ---------- materials
def mat(n):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; t.nodes.clear()
    return m,t,t.nodes.new('ShaderNodeOutputMaterial')
def N(t,k,**i):
    n=t.nodes.new('ShaderNode'+k)
    for a,v in i.items():
        a=a.replace('_',' ')
        if a in n.inputs: n.inputs[a].default_value=v
        else: setattr(n,a.replace(' ','_'),v)
    return n
def glass(n,col=(1,1,1,1),ior=1.5,rough=0,absorb=None,dens=0):
    m,t,o=mat(n); g=N(t,'BsdfGlass',Color=col,IOR=ior,Roughness=rough); t.links.new(g.outputs[0],o.inputs[0])
    if absorb:
        v=N(t,'VolumeAbsorption',Color=absorb,Density=dens); t.links.new(v.outputs[0],o.inputs[1])
    return m
def metal(n,col,rough,bump=0,scale=40):
    m,t,o=mat(n); p=N(t,'BsdfPrincipled',Base_Color=col,Metallic=1.0,Roughness=rough); t.links.new(p.outputs[0],o.inputs[0])
    if bump:
        x=N(t,'TexNoise',Scale=scale,Detail=6.0); b=N(t,'Bump',Strength=bump,Distance=.01)
        t.links.new(x.outputs[0],b.inputs['Height']); t.links.new(b.outputs[0],p.inputs['Normal'])
    return m
GOLD=metal('gold',pick((.83,.56,.29,1),(.62,.68,.78,1),(.84,.43,.33,1)),pick(.16,.13)); GOLDS=metal('goldsatin',pick((.80,.55,.30,1),(.62,.68,.78,1),(.84,.43,.33,1)),.3,.08,120)
LABEL=metal('label',pick((1,.80,.54,1),(.86,.92,1,1),(1,.74,.64,1)),.34)
_p=[n for n in LABEL.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0]; _p.inputs['Emission Color'].default_value=pick((1,.74,.44,1),(.80,.90,1,1),(1,.70,.60,1)); _p.inputs['Emission Strength'].default_value=.22
GLASS=glass('glass',(1,.995,.985,1),1.5)
LIQ=glass('liquid',(1,1,1,1),1.36,0,pick((.85,.69,.04,1),(.02,.40,.80,1),(.72,.02,.10,1)),pick(2.8,3.6,3.4))
AMB=glass('amber',pick((1,.93,.8,1),(.97,.985,1,1),(1,.9,.9,1)),1.54,pick(.015,.04),pick((1,.84,.10,1),(.45,.75,1,1),(1,.05,.12,1)),pick(3.4,.9))
# ---------- mesh helpers
def obj(n,v,f,m,smooth=True,wn=False):
    me=bpy.data.meshes.new(n); me.from_pydata(v,[],f); me.validate(); me.update()
    o=bpy.data.objects.new(n,me); C.objects.link(o); me.materials.append(m)
    for p in me.polygons: p.use_smooth=smooth
    if wn:
        w=o.modifiers.new('wn','WEIGHTED_NORMAL'); w.keep_sharp=True; w.weight=100
    return o
def arch(hw,z0,zc,rc,n=72,k=10,lev=None):
    p=[]
    if SALT:                                  # moon flask: a circle standing on a flat
        a0=math.asin((zc-z0)/hw)
        p=[(hw*math.cos(t),zc+hw*math.sin(t)) for t in [-a0+(math.pi+2*a0)*i/120 for i in range(121)]]
        return [(x,min(z,lev)) for x,z in p] if lev else p
    for i in range(n+1):
        t=math.pi*i/n; p.append((hw*math.cos(t),zc+hw*math.sin(t)))
    for i in range(k+1):
        t=math.pi+math.pi/2*i/k; p.append((-hw+rc+rc*math.cos(t),z0+rc+rc*math.sin(t)))
    for i in range(k+1):
        t=1.5*math.pi+math.pi/2*i/k; p.append((hw-rc+rc*math.cos(t),z0+rc+rc*math.sin(t)))
    return [(x,min(z,lev)) for x,z in p] if lev else p
def slab(hw,z0,zc,rc,hd,r,flip=False,lev=None,seg=10):
    """arch extruded along y, edge rounded by r; normals outward unless flip"""
    v=[];rings=[]
    prof=[(r*(1-math.sin(math.pi/2*i/seg)),-hd+r*(1-math.cos(math.pi/2*i/seg))) for i in range(seg+1)]
    prof+= [(d,-y) for d,y in reversed(prof)]
    for d,y in prof:
        L=arch(hw-d,z0+d,zc,max(rc-d,.02),lev=(lev-d) if lev else None)
        rings.append(range(len(v),len(v)+len(L))); v+=[(x,y,z) for x,z in L]
    f=[]; m=len(rings[0])
    for a,b in zip(rings,rings[1:]):
        for i in range(m):
            j=(i+1)%m; f.append((a[i],b[i],b[j],a[j]))
    f.append(tuple(rings[0])); f.append(tuple(reversed(rings[-1])))
    if flip: f=[tuple(reversed(q)) for q in f]
    return v,f
def lathe(pr,m,n,seg=128,flute=0,fr=(0,0),nf=40,fn=None):
    v=[];f=[]
    for r,z in pr:
        for i in range(seg):
            t=2*math.pi*i/seg; rr=r
            if flute and fr[0]<=z<=fr[1]: rr-=flute*(abs(math.sin(nf*t/2))**.7*-1+1)
            if fn: rr=fn(r,z,t)
            v.append((rr*math.cos(t),rr*math.sin(t),z))
    for k in range(len(pr)-1):
        for i in range(seg):
            j=(i+1)%seg; f.append((k*seg+i,k*seg+j,(k+1)*seg+j,(k+1)*seg+i))
    return obj(n,v,f,m)
# ---------- cut crystal: an eight-sided outline with a flat facet all round the front and back
def outline(hw,z0,top,ct,cb,d=0,lev=None):
    W=hw-d; t=top-d; b=z0+d; k=2-2**.5; ct-=k*d; cb-=k*d
    L=[(W,b+cb),(W,t-ct),(W-ct,t),(-W+ct,t),(-W,t-ct),(-W,b+cb),(-W+cb,b),(W-cb,b)]
    return [(x,min(z,lev)) for x,z in L] if lev else L
def gem(hw,z0,top,ct,cb,hd,bev,flip=False,lev=None):
    v=[];f=[]
    for d,y in ((bev,-hd),(0,-hd+bev),(0,hd-bev),(bev,hd)) if bev else ((0,-hd),(0,hd)): v+=[(x,y,z) for x,z in outline(hw,z0,top,ct,cb,d,lev)]
    n=len(v)//8
    for a in range(n-1):
        for i in range(8): j=(i+1)%8; f.append((a*8+i,a*8+8+i,a*8+8+j,a*8+j))
    f.append(tuple(range(8))); f.append(tuple(reversed(range(n*8-8,n*8))))
    if flip: f=[tuple(reversed(q)) for q in f]
    return v,f
CUT=(.42,.16); CUTI=(.326,.10); BEV=.16
# ---------- bottle
B=bpy.data.objects.new('bottle',None); C.objects.link(B)
HW,ZC,HD=pick((1.12,2.0,.52),(1.32,1.16,.46),(.92,2.18,.50))
v1,f1=gem(HW,.02,ZC+HW,*CUT,HD,BEV) if ROSE else slab(HW,0.02,ZC,.16,HD,.10)
T=pick(.17,.16,.16); BASE=pick(.42,.36,.46)
v2,f2=gem(HW-T,BASE,ZC+HW-T,*CUTI,HD-.15,0,True) if ROSE else slab(HW-T,BASE,ZC,.14,HD-.15,.09,flip=True)
k=len(v1)
parts=[obj('glass',v1+v2,f1+[tuple(i+k for i in q) for q in f2],GLASS,not ROSE,wn=not ROSE)]
if ROSE: _b=parts[0].modifiers.new('b','BEVEL'); _b.width=.014; _b.segments=3; _b.limit_method='ANGLE'; _b.harden_normals=False
e=.003; LEV=pick(2.52,1.72,2.30)
v,f=gem(HW-T+e,BASE-e,ZC+HW-T+e,*CUTI,HD-.15+e,0,lev=LEV) if ROSE else slab(HW-T+e,BASE-e,ZC,.14,HD-.15+e,.09,lev=LEV)
parts.append(obj('liquid',v,f,LIQ,not ROSE,wn=not ROSE))
top=ZC+HW
parts.append(lathe([(0,top-.1),(.40,top-.1),(.42,top-.07),(.42,top+.06),(.40,top+.09),(.33,top+.09),(.33,top+.17),(0,top+.17)],GOLD,'collar'))
z=top+.15; h=pick(.98,1.16,1.02); R=pick(.56,.45,.47)
pr=[(0,z),(R-.05,z),(R-.015,z+.012),(R,z+.04),(R,z+.12),(R-.02,z+.135)]
pr+=[(R-.004,z+.16+i*(h-.32)/24) for i in range(25)]
pr+=[(R-.02,z+h-.135),(R,z+h-.12),(R,z+h-.05),(R-.012,z+h-.015),(R-.05,z+h),(R-.10,z+h),(R-.12,z+h-.025),(0,z+h-.025)]
FAC=math.pi/8                                 # rose: sixteen lacquer facets, a rose gold inlay on every edge, knurled bands
def phi(t): return (t+FAC/2)%FAC-FAC/2
def faceted(r_,z_,t):
    if z+.155<z_<z+h-.155: f_=phi(t-FAC/2); return (R-.002)*math.cos(FAC/2)/math.cos(phi(t))+(.007 if abs(f_)<math.radians(1.3) else 0)
    if r_>R-.016 and (z+.03<z_<z+.13 or z+h-.13<z_<z+h-.04): return r_-.011*(.5-.5*math.cos(t*96))
    return r_
if ROSE: pr=[(0,z),(R-.05,z),(R-.012,z+.012),(R,z+.032),(R,z+.125),(R-.012,z+.135),(R-.045,z+.140),(R-.045,z+.152)]+[(R-.004,z+.158+i*(h-.316)/24) for i in range(25)]+[(R-.045,z+h-.152),(R-.045,z+h-.140),(R-.012,z+h-.135),(R,z+h-.125),(R,z+h-.045),(R-.012,z+h-.015),(R-.05,z+h),(R-.10,z+h),(R-.12,z+h-.025),(0,z+h-.025)]
cap=lathe(pr,GOLD,'cap',seg=720,flute=0 if ROSE else pick(.035,.028),fr=(z+.155,z+h-.155),nf=48,fn=faceted if ROSE else None); parts.append(cap)
if ROSE:                                      # black lacquer, rose gold at both ends
    m,t,o=mat('lacquer'); p=N(t,'BsdfPrincipled',Base_Color=(.010,.002,.004,1),Roughness=.13,IOR=1.55); p.inputs['Coat Weight'].default_value=1; p.inputs['Coat Roughness'].default_value=.03; t.links.new(p.outputs[0],o.inputs[0]); cap.data.materials.append(m)
    for q in cap.data.polygons: q.material_index=1 if z+.157<q.center.z<z+h-.157 and abs(phi(math.atan2(q.center.y,q.center.x)-FAC/2))>math.radians(1.3) else 0
# amber cabochon set in the cap
bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=R-.13,location=(0,0,z+h-.03)); cb=bpy.context.object; cb.scale.z=.35
cb.data.materials.append(AMB); bpy.ops.object.shade_smooth(); parts.append(cb)
for o in (parts[2],cap):
    m=o.modifiers.new('e','EDGE_SPLIT'); m.split_angle=math.radians(14 if ROSE and o==cap else 50)
# dip tube
parts.append(lathe([(0,BASE+.06),(.028,BASE+.06),(.028,top-.1),(0,top-.1)],glass('tube',ior=1.39),'tube',24))
def text(s,size,zp,font,sp,ex=.006,fat=0):
    c=bpy.data.curves.new(s,'FONT'); c.body=s; c.size=size; c.align_x='CENTER'; c.align_y='CENTER'; c.space_character=sp; c.extrude=ex; c.offset=fat
    c.font=bpy.data.fonts.load('C:/Windows/Fonts/'+font,check_existing=True)
    o=bpy.data.objects.new(s,c); C.objects.link(o); c.materials.append(LABEL); o.rotation_euler=(math.pi/2,0,0); o.location=(0,-HD-.004,zp); parts.append(o)
text(TEMP_NAME,pick(.31,.32,.285),pick(1.50,1.22,1.46),'GARA.TTF',1.28,.012)
text(pick("OUD & AMBER","SALT & JUNIPER","BLACK ROSE & PLUM"),pick(.130,.126,.108),pick(1.20,.92,1.18),'GARABD.TTF',pick(1.45,1.4,1.22),.006)
text("EXTRAIT DE PARFUM",.078,pick(.66,.60,.68),'GARABD.TTF',1.28)
bpy.context.view_layer.update()
for o in parts[-3:]: print('CLEAR text',o.name,[round(q,2) for q in o.dimensions])
for o in parts: o.parent=B
B.rotation_euler.z=math.radians(-20)
# ---------- floor: black lacquer with a film of water
m,t,o=mat('floor'); p=N(t,'BsdfPrincipled',Base_Color=pick((.006,.004,.003,1),(.001,.003,.009,1),(.006,.001,.003,1)),Roughness=.1,IOR=pick(1.6,1.5))
x=N(t,'TexNoise',Scale=1.3,Detail=3.0); b=N(t,'Bump',Strength=pick(.12,.30),Distance=.05); tc=N(t,'TexCoord')
mp=N(t,'Mapping'); mp.inputs['Scale'].default_value=pick((1,1,1),(.9,2.6,1)); t.links.new(tc.outputs['Object'],mp.inputs[0]); t.links.new(mp.outputs[0],x.inputs['Vector']); t.links.new(x.outputs[0],b.inputs['Height']); t.links.new(b.outputs[0],p.inputs['Normal'])
r=N(t,'TexNoise',Scale=3.0,Detail=8.0); mr=N(t,'MapRange'); mr.inputs[1].default_value=.35; mr.inputs[2].default_value=.75; mr.inputs[3].default_value=.05; mr.inputs[4].default_value=pick(.3,.14)
t.links.new(tc.outputs['Object'],r.inputs['Vector']); t.links.new(r.outputs[0],mr.inputs[0]); t.links.new(mr.outputs[0],p.inputs['Roughness'])
t.links.new(p.outputs[0],o.inputs[0])
obj('floor',[(-30,-18,0),(30,-18,0),(30,12,0),(-30,12,0)],[(0,1,2,3)],m,False)
# ---------- the sun disc
m,t,o=mat('disc'); tc=N(t,'TexCoord'); g=N(t,'TexGradient',gradient_type='SPHERICAL'); ns=N(t,'TexNoise',Scale=pick(2.2,1.7),Detail=pick(9.0,12.0),Distortion=pick(1.2,.35))
cr=N(t,'ValToRGB'); e_=N(t,'Emission',Strength=pick(1.9,.60)); mx=N(t,'Math',operation='MULTIPLY_ADD')
t.links.new(tc.outputs['Object'],g.inputs[0]); t.links.new(tc.outputs['Object'],ns.inputs['Vector'])
mx.inputs[1].default_value=pick(.55,1.75); t.links.new(ns.outputs[0],mx.inputs[0]); 
sb=N(t,'Math',operation='SUBTRACT'); sb.inputs[1].default_value=pick(.16,.62); t.links.new(g.outputs[1],sb.inputs[0]); t.links.new(sb.outputs[0],mx.inputs[2])
t.links.new(mx.outputs[0],cr.inputs[0]); el=cr.color_ramp.elements
el[0].position=0; el[0].color=pick((.035,.007,.001,1),(.012,.035,.12,1)); el[1].position=1; el[1].color=pick((1,.66,.26,1),(.78,.91,1,1))
q=el.new(.38); q.color=pick((.34,.095,.012,1),(.07,.17,.42,1)); q=el.new(.72); q.color=pick((1,.42,.085,1),(.34,.56,.95,1))
t.links.new(cr.outputs[0],e_.inputs[0]); t.links.new(e_.outputs[0],o.inputs[0])
nn=256; d=obj('disc',[(math.cos(2*math.pi*i/nn),0,math.sin(2*math.pi*i/nn)) for i in range(nn)],[tuple(range(nn))],m,False)
d.scale=(2.35,1,2.35); d.location=(0,5,2.75)
if ROSE:                                      # eclipse: the dark disc sits a little off the sun, so light escapes thicker at the upper right
    for q in list(t.nodes): t.nodes.remove(q)
    o=t.nodes.new('ShaderNodeOutputMaterial'); lw=N(t,'TexCoord'); p=N(t,'Emission',Strength=1.0); x=N(t,'TexNoise',Scale=1.5,Detail=10.0,Distortion=.5); cr=N(t,'ValToRGB')
    t.links.new(lw.outputs['Object'],x.inputs['Vector']); t.links.new(x.outputs[0],cr.inputs[0]); t.links.new(cr.outputs[0],p.inputs[0]); t.links.new(p.outputs[0],o.inputs[0])
    cr.color_ramp.elements[0].position=.35; cr.color_ramp.elements[0].color=(.010,.0012,.003,1); cr.color_ramp.elements[1].position=.75; cr.color_ramp.elements[1].color=(.060,.006,.014,1)
    d.scale=(2.28,1,2.28); d.location=(-.085,4.9,2.665)
    m,t,o=mat('corona'); tc=N(t,'TexCoord'); g=N(t,'TexGradient',gradient_type='SPHERICAL'); cr=N(t,'ValToRGB'); e_=N(t,'Emission'); nm=N(t,'VectorMath',operation='NORMALIZE'); x=N(t,'TexNoise',Scale=2.6,Detail=8.0,Roughness=.65); mr=N(t,'MapRange'); mr.inputs[1].default_value=.3; mr.inputs[2].default_value=.72; mr.inputs[3].default_value=.35; mr.inputs[4].default_value=2.3
    t.links.new(tc.outputs['Object'],g.inputs[0]); t.links.new(tc.outputs['Object'],nm.inputs[0]); t.links.new(nm.outputs[0],x.inputs['Vector']); t.links.new(x.outputs[0],mr.inputs[0]); t.links.new(g.outputs[1],cr.inputs[0]); t.links.new(cr.outputs[0],e_.inputs[0]); t.links.new(mr.outputs[0],e_.inputs[1])
    ad=N(t,'AddShader'); tr=N(t,'BsdfTransparent'); t.links.new(e_.outputs[0],ad.inputs[0]); t.links.new(tr.outputs[0],ad.inputs[1]); t.links.new(ad.outputs[0],o.inputs[0])
    el=cr.color_ramp.elements; el[0].position=.02; el[0].color=(0,0,0,1); el[1].position=.444; el[1].color=(2.3,.92,.74,1)
    for a_,q_ in ((.24,(.004,.0003,.001,1)),(.36,(.030,.0015,.005,1)),(.415,(.17,.008,.020,1)),(.436,(.70,.075,.080,1))): q=el.new(a_); q.color=q_
    d=obj('corona',[(math.cos(2*math.pi*i/nn),0,math.sin(2*math.pi*i/nn)) for i in range(nn)],[tuple(range(nn))],m,False); d.scale=(4.2,1,4.2); d.location=(0,5,2.75)
# hidden gold reflector: seen only through the glass, keeps the liquid lit from top to bottom
m,t,o=mat('reflector'); tc=N(t,'TexCoord'); g=N(t,'TexGradient',gradient_type='SPHERICAL'); e_=N(t,'Emission',Color=pick((1,.46,.07,1),(.012,.13,.85,1),(1,.012,.075,1))); mm=N(t,'Math',operation='MULTIPLY'); mm.inputs[1].default_value=pick(1.7,1.7,.62)
t.links.new(tc.outputs['Object'],g.inputs[0]); t.links.new(g.outputs[1],mm.inputs[0]); t.links.new(mm.outputs[0],e_.inputs[1])
ad=N(t,'AddShader'); tr=N(t,'BsdfTransparent'); t.links.new(e_.outputs[0],ad.inputs[0]); t.links.new(tr.outputs[0],ad.inputs[1]); t.links.new(ad.outputs[0],o.inputs[0])
d=obj('reflector',[(-1,0,-1),(1,0,-1),(1,0,1),(-1,0,1)],[(0,1,2,3)],m,False); d.scale=(2.5,1,2.0); d.location=(0,1.4,pick(1.3,1.0,1.35))
d.visible_camera=False; d.visible_glossy=False; d.visible_diffuse=False; d.visible_shadow=False
# ---------- dark plaster wall
m,t,o=mat('wall'); p=N(t,'BsdfPrincipled',Base_Color=pick((.035,.018,.010,1),(.010,.020,.048,1),(.034,.007,.014,1)),Roughness=.75); x=N(t,'TexNoise',Scale=.9,Detail=12.0,Distortion=.6); b=N(t,'Bump',Strength=.5,Distance=.2); tc=N(t,'TexCoord')
t.links.new(tc.outputs['Object'],x.inputs['Vector']); t.links.new(x.outputs[0],b.inputs['Height']); t.links.new(b.outputs[0],p.inputs['Normal']); t.links.new(p.outputs[0],o.inputs[0])
obj('wall',[(-30,6.2,-1),(30,6.2,-1),(30,6.2,20),(-30,6.2,20)],[(0,1,2,3)],m,False)
# ---------- amber stones
def stone(n,loc,s,m,sub=5,amp=.35,fr=1.1,seed=0,stretch=(1,1,1),rot=None,facet=False):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1); o=bpy.context.object; o.name=n
    off=Vector((seed*7.3,seed*3.1,seed*1.7))
    for v in o.data.vertices:
        c=v.co.copy(); k=1+amp*noise.noise(c*fr+off)+amp*.05*noise.noise(c*fr*2.6+off)
        if facet: k=min(k,1.02)-.10*abs(noise.cell(c*2.0+off))
        v.co=c*k
    o.scale=tuple(s*q for q in stretch); o.location=loc; o.rotation_euler=rot or [random.uniform(0,6) for _ in range(3)]
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def cube(n,loc,s,m,seed,rot,**_):
    rnd=random.Random(seed*91+5); v=[];f=[]
    parts_=[((0,0,0),1.0)]+[((rnd.uniform(-.75,.75),rnd.uniform(-.75,.75),rnd.uniform(-.55,.7)),rnd.uniform(.32,.62)) for _ in range(7)]
    for (x,y_,z_),a_ in parts_:
        b=len(v); ax,ay,az=[a_*rnd.uniform(.78,1.05)*.62 for _ in range(3)]
        for i in range(8): v.append((x+ax*(1 if i&1 else -1),y_+ay*(1 if i&2 else -1),z_+az*(1 if i&4 else -1)))
        f+=[tuple(b+i for i in q) for q in ((0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5))]
    o=obj(n,v,f,m,False); o.scale=(s*1.05,)*3; o.location=loc; o.rotation_euler=rot
    bv=o.modifiers.new('b','BEVEL'); bv.width=.035; bv.segments=2; bv.limit_method='ANGLE'
    return o
m,t,o=mat('berry'); tc=N(t,'TexCoord'); x=N(t,'TexNoise',Scale=2.4,Detail=8.0,Roughness=.7); cr=N(t,'ValToRGB'); p=N(t,'BsdfPrincipled',Roughness=.42); p.inputs['Coat Weight'].default_value=.25
t.links.new(tc.outputs['Object'],x.inputs['Vector']); t.links.new(x.outputs[0],cr.inputs[0]); t.links.new(cr.outputs[0],p.inputs['Base Color']); t.links.new(p.outputs[0],o.inputs[0])
cr.color_ramp.elements[0].position=.38; cr.color_ramp.elements[0].color=(.012,.022,.085,1); cr.color_ramp.elements[1].position=.68; cr.color_ramp.elements[1].color=(.16,.24,.46,1); BERRY=m
m,t,o=mat('needle'); p=N(t,'BsdfPrincipled',Base_Color=(.035,.105,.095,1),Roughness=.45); t.links.new(p.outputs[0],o.inputs[0]); NEEDLE=m
m,t,o=mat('twig'); p=N(t,'BsdfPrincipled',Base_Color=(.07,.055,.05,1),Roughness=.7); t.links.new(p.outputs[0],o.inputs[0]); TWIG=m
def berry(n,loc,s):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,radius=1,location=loc); o=bpy.context.object; o.name=n; o.scale=(s,s,s*.94)
    for q in o.data.vertices:                  # the three-cornered dimple at the tip
        if q.co.z>.8: a_=math.atan2(q.co.y,q.co.x); q.co.z-=.16*((q.co.z-.8)/.2)**1.5*(1+.5*math.cos(3*a_))
    o.rotation_euler=[random.uniform(-.9,.9),random.uniform(-.9,.9),random.uniform(0,6)]; o.data.materials.append(BERRY); bpy.ops.object.shade_smooth(); return o
def sprig(n,pts,seed,ln=.30,side=0,berries=3):
    rnd=random.Random(seed); P=[Vector(q) for q in pts]; P=[P[0]*2-P[1]]+P+[P[-1]*2-P[-2]]; v=[];f=[]
    def at(s_):
        s_*=len(P)-3; i=min(int(s_),len(P)-4); u=s_-i; a_,b_,c_,d_=P[i:i+4]
        return .5*((2*b_)+(c_-a_)*u+(2*a_-5*b_+4*c_-d_)*u*u+(3*b_-a_-3*c_+d_)*u**3)
    M_=70; sv=[];sf=[]
    for i in range(M_):
        u=i/(M_-1); c_=at(u); d_=(at(min(1,u+.01))-at(max(0,u-.01))).normalized(); e1=d_.orthogonal().normalized(); e2=d_.cross(e1); w_=.020*(1-u*.7)
        for j in range(8): a_=j*math.pi/4; sv.append(c_+e1*math.cos(a_)*w_+e2*math.sin(a_)*w_)
        if i:
            for j in range(8): k_=(j+1)%8; sf.append(((i-1)*8+j,(i-1)*8+k_,i*8+k_,i*8+j))
        if i<3: continue
        for j in range(4):                     # whorls of sharp needles
            a_=j*math.pi/2+i*.9+rnd.uniform(-.3,.3); o_=e1*math.cos(a_)+e2*math.sin(a_); L_=ln*(1.1-u*.55)*rnd.uniform(.75,1.1); dr=(d_*rnd.uniform(.7,1.0)+o_*.8).normalized(); s1=dr.cross(o_).normalized(); s2=dr.cross(s1); b=len(v)
            for h_,wd in ((0,.010),(.35,.017),(.8,.010)):
                for sx,sy in ((1,0),(0,.45),(-1,0),(0,-.45)): v.append(c_+dr*L_*h_+s1*sx*wd+s2*sy*wd)
            v.append(c_+dr*L_)
            for q_ in range(2):
                for e_ in range(4): k_=(e_+1)%4; f.append((b+q_*4+e_,b+q_*4+k_,b+q_*4+4+k_,b+q_*4+4+e_))
            for e_ in range(4): f.append((b+8+e_,b+8+(e_+1)%4,b+12))
    A_=obj(n,v,f,NEEDLE); B_=obj(n+'t',sv,sf,TWIG); L_=[]
    for i in range(berries):
        u=.28+.5*i/max(1,berries-1); L_.append(berry(f'{n}b{i}',at(u)+Vector((rnd.uniform(-.10,.10),-.14,rnd.uniform(-.08,.06))),rnd.uniform(.105,.135)))
    return [A_,B_]+L_
def joined(n,bits,mats):
    v=[];f=[];mi=[]
    for a,b,k in bits: o_=len(v); v+=a; f+=[tuple(i+o_ for i in q) for q in b]; mi+=[k]*len(b)
    o=obj(n,v,f,mats[0]); [o.data.materials.append(m) for m in mats[1:]]
    for q,k in zip(o.data.polygons,mi): q.material_index=k
    return o
def petal(w,l,rc,lip,seed,n=22):
    """grows along +z, hollow side towards +y; rc = radius it is rolled to, lip = how far the rim folds back"""
    v=[];f=[]
    for j in range(n+1):
        t=j/n; W=w*(t+.02)**.5*(1-.30*t**5)
        for i in range(n+1):
            u=i/n*2-1; x=u*W; z_=l*(t-.20*t*u*u-.05*t**8); wv=noise.noise(Vector((u*1.6,t*2.2,seed*3.7)))*.10+noise.noise(Vector((u*4,t*4,seed*1.9)))*.030
            y_=rc*(1-math.cos(x/rc)); x=rc*math.sin(x/rc); e_=max(0,t-.58+.10*u*u)/.42
            v.append(Vector((x,y_-lip*e_**2+wv*w*t+.10*l*math.sin(t*2.6),z_-.45*lip*e_**2.4)))
    for j in range(n):
        for i in range(n): q=j*(n+1)+i; f.append((q,q+1,q+n+2,q+n+1))
    return v,f
def flower(n,loc,s,tilt,seed,N_=38):
    rnd=random.Random(seed); bits=[]
    for i in range(N_):
        t=i/(N_-1); sz=.34+.52*t**.8; v,f=petal(sz*.62,sz,.10+.50*t,.02+.30*t**1.4,seed*50+i,16)
        M=Matrix.Rotation(i*2.39996+rnd.uniform(-.2,.2),4,'Z')@Matrix.Translation((0,-.015-.10*t,.16*(1-t)))@Matrix.Rotation(math.radians(-6+76*t**1.5),4,'X')
        bits.append(([M@q for q in v],f,0))
    o=joined(n,bits,[PETAL]); o.scale=(s,)*3; o.location=loc; o.rotation_euler=tilt; return o
def plum(n,loc,s,seed,rot):
    rnd=random.Random(seed); bits=[]; v=[];f=[]; a_,b_=72,48
    def at(th,ph):
        d_=1-.075*math.exp(-(math.sin(ph/2)*4.2)**2)*math.sin(th)**.5-.16*math.exp(-(th/.30)**2); return Vector((math.sin(th)*math.cos(ph),math.sin(th)*math.sin(ph),math.cos(th)*1.08))*d_
    for j in range(b_+1):
        for i in range(a_): v.append(at(math.pi*j/b_,2*math.pi*i/a_))
    for j in range(b_):
        for i in range(a_): k_=(i+1)%a_; f.append((j*a_+i,(j+1)*a_+i,(j+1)*a_+k_,j*a_+k_))
    bits.append((v,f,0))
    for _ in range(70):                        # beads of water
        c_=at(math.acos(rnd.uniform(-.5,.97)),rnd.uniform(0,6.283)); q_=rnd.uniform(.03,.10)*rnd.uniform(.5,1); M=Matrix.Translation(c_*1.0)@c_.to_track_quat('Z','Y').to_matrix().to_4x4()@Matrix.Diagonal((q_,q_,q_*.6,1)); v=[];f=[]
        for j in range(9):
            for i in range(14): t=math.pi*j/8; e_=2*math.pi*i/14; v.append(M@Vector((math.sin(t)*math.cos(e_),math.sin(t)*math.sin(e_),math.cos(t))))
        for j in range(8):
            for i in range(14): k_=(i+1)%14; f.append((j*14+i,(j+1)*14+i,(j+1)*14+k_,j*14+k_))
        bits.append((v,f,1))
    o=joined(n,bits,[PLUM,DROP]); o.scale=(s,)*3; o.location=loc; o.rotation_euler=rot; return o
def cane(n,pts,w_,seed,leaves=4):
    rnd=random.Random(seed); P=[Vector(q) for q in pts]; P=[P[0]*2-P[1]]+P+[P[-1]*2-P[-2]]; v=[];f=[];lv=[]
    def at(s_):
        s_*=len(P)-3; i=min(int(s_),len(P)-4); u=s_-i; a_,b_,c_,d_=P[i:i+4]
        return .5*((2*b_)+(c_-a_)*u+(2*a_-5*b_+4*c_-d_)*u*u+(3*b_-a_-3*c_+d_)*u**3)
    M_=160; th=[]
    for i in range(M_):
        u=i/(M_-1); c_=at(u); d_=(at(min(1,u+.01))-at(max(0,u-.01))).normalized(); e1=d_.cross(Vector((0,1,0))).normalized(); e2=d_.cross(e1)
        for j in range(16): a_=j*math.pi/8; q_=w_*(1-u*.55)*(1+.10*noise.noise(Vector((math.cos(a_)*2,math.sin(a_)*2,u*14+seed)))); v.append(c_+e1*math.cos(a_)*q_+e2*math.sin(a_)*q_)
        if i:
            for j in range(16): k_=(j+1)%16; f.append(((i-1)*16+j,(i-1)*16+k_,i*16+k_,i*16+j))
        if i%9==4: th.append((c_,d_,e1,e2,u))
    bits=[(v,f,0)]
    for c_,d_,e1,e2,u in th:                   # hooked thorns
        a_=rnd.choice((0,math.pi))+rnd.uniform(-.9,.9); o_=e1*math.cos(a_)+e2*math.sin(a_); sd=d_.cross(o_); L_=w_*rnd.uniform(1.7,2.5); v=[];f=[]
        for j in range(9):
            t=j/8; q_=(1-t)**1.2; c2=c_+o_*(w_*(1-u*.55)*.7+L_*t)-d_*L_*.55*t*t
            for i in range(10): e_=2*math.pi*i/10; v.append(c2+d_*math.cos(e_)*w_*1.1*q_+sd*math.sin(e_)*w_*.5*q_)
        for j in range(8):
            for i in range(10): k_=(i+1)%10; f.append((j*10+i,j*10+k_,(j+1)*10+k_,(j+1)*10+i))
        bits.append((v,f,1))
    for i in range(leaves):
        u=.30+.65*i/max(1,leaves-1); c_=at(u); d_=(at(min(1,u+.01))-at(u-.01)).normalized(); side=1 if i%2 else -1; e1=d_.cross(Vector((0,1,0))).normalized()*side; dr=(d_*.55+e1*.8+Vector((0,-.35,0))).normalized(); wd=dr.cross(Vector((.2*side,-1,.3))).normalized(); up=wd.cross(dr); L_=rnd.uniform(.42,.58); v=[];f=[]
        for j in range(25):
            t=j/24; W=L_*.36*math.sin(math.pi*t**.8)**.9*(1+.10*abs(math.sin(t*34)))
            for k_ in range(9): q_=k_/4-1; v.append(c_+dr*L_*(t+.05)+wd*W*q_+up*(abs(q_)*W*.35-.22*L_*t*t+.004*math.sin(t*24+abs(q_)*5)))
        for j in range(24):
            for k_ in range(8): q_=j*9+k_; f.append((q_,q_+1,q_+10,q_+9))
        bits.append((v,f,2))
    return joined(n,bits,[CANE,THORN,LEAF])
def plain(n,col,rough,**k):
    m,t,o=mat(n); p=N(t,'BsdfPrincipled',Base_Color=col,Roughness=rough); [p.inputs[a.replace('_',' ')].__setattr__('default_value',q) for a,q in k.items()]; t.links.new(p.outputs[0],o.inputs[0]); return m,t,p
if ROSE:
    PETAL,t,p=plain('petal',(.20,.003,.016,1),.5,Sheen_Weight=.22,Sheen_Roughness=.35,Sheen_Tint=(1,.16,.24,1)); tl=N(t,'BsdfTranslucent',Color=(.55,.008,.03,1)); mx=N(t,'MixShader'); mx.inputs[0].default_value=.22; o=[q for q in t.nodes if q.type=='OUTPUT_MATERIAL'][0]
    t.links.new(p.outputs[0],mx.inputs[1]); t.links.new(tl.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],o.inputs[0])
    PLUM,t,p=plain('plum',(.03,.004,.02,1),.46,Coat_Weight=.08); tc=N(t,'TexCoord'); x=N(t,'TexNoise',Scale=1.8,Detail=9.0,Roughness=.7); cr=N(t,'ValToRGB'); t.links.new(tc.outputs['Object'],x.inputs['Vector']); t.links.new(x.outputs[0],cr.inputs[0]); t.links.new(cr.outputs[0],p.inputs['Base Color'])
    cr.color_ramp.elements[0].position=.36; cr.color_ramp.elements[0].color=(.035,.003,.028,1); cr.color_ramp.elements[1].position=.72; cr.color_ramp.elements[1].color=(.15,.030,.12,1)
    DROP=glass('drop',ior=1.33); CANE=plain('cane',(.050,.020,.016,1),.5)[0]; THORN=plain('thorn',(.20,.030,.025,1),.32)[0]; LEAF=plain('leaf',(.016,.026,.018,1),.5,Coat_Weight=.0)[0]
_stone=stone
def stone(n,loc,s,m,**k):
    i=int(n[-1]); fl_=n.startswith('float')
    if ROSE:
        if fl_:
            v,f=petal(s*1.25,s*2.3,s*1.5,s*(.5+.25*(i%3)),i+3,40); c_=sum(v,Vector())/len(v); o=obj(n,[q-c_ for q in v],f,PETAL); o.location=loc; o.rotation_euler=[(.5,.6,.4),(-.5,-.7,2.6),(1.1,.3,1.2),(.2,-.9,3.6),(1.3,.8,.2),(-.9,.5,2.0)][i]; return o
        if i in(0,2): return flower(n,(1.62 if i else -1.42,-.50 if i else -.85,.20 if i else .17),.74 if i else .68,(.50,.42,0) if i==0 else (.42,-.46,1),i+1)
        if i in(1,4): return plum(n,(-.80 if i==1 else 1.42,-1.45 if i==1 else -1.5,s*(1.0 if i==1 else 1.3)),s*(1.0 if i==1 else 1.3),i,(.25,.5,2.2) if i==1 else (.3,-.4,4))
        v,f=petal(.17,.30,.20,.09,i+9,30); o=obj(n,v,f,PETAL); o.location=(loc[0],loc[1],.07); o.rotation_euler=(1.35,.1,.8 if i==3 else -1.1); return o
    if not SALT: return _stone(n,loc,s,m,**k)
    if (fl_ and i in(1,3,5)) or (not fl_ and i in(1,4)): return berry(n,loc,s*(.78 if fl_ else .95))
    return cube(n,loc,s*(1.0 if fl_ else 1.08),m,k['seed'],[random.uniform(0,6) for _ in range(3)] if fl_ else (random.uniform(-.12,.12),random.uniform(-.12,.12),random.uniform(0,6)))
st=[((-1.52,-.78,.25),.33),((-1.02,-1.25,.14),.19),((1.78,-.35,.3),.38),((1.22,-1.2,.13),.17),((1.75,-1.3,.11),.14),((-1.85,-1.5,.10),.13)]
for i,(l,s) in enumerate(st): stone(f'amber{i}',l,s,AMB,seed=i+1,stretch=(1.15,.95,.8),rot=(random.uniform(-.3,.3),random.uniform(-.3,.3),random.uniform(0,6)))
fl=[((-1.5,.3,3.7),.20),((1.55,-.2,3.25),.24),((1.2,.9,4.75),.13),((-1.15,-.6,4.65),.11),((-1.78,-.3,2.25),.12),((1.72,.4,1.9),.10)]
for i,(l,s) in enumerate(fl): stone(f'float{i}',l,s,AMB,seed=i+20,stretch=(1.3,.9,.8))
# ---------- oud wood shards
m,t,o=mat('wood'); tc=N(t,'TexCoord'); mp=N(t,'Mapping'); mp.inputs['Scale'].default_value=(16,16,1.6)
x=N(t,'TexNoise',Scale=2.2,Detail=12.0,Roughness=.65,Distortion=.5); cr=N(t,'ValToRGB'); p=N(t,'BsdfPrincipled',Roughness=.5); b=N(t,'Bump',Strength=.9,Distance=.05)
t.links.new(tc.outputs['Object'],mp.inputs[0]); t.links.new(mp.outputs[0],x.inputs['Vector']); t.links.new(x.outputs[0],cr.inputs[0]); t.links.new(x.outputs[0],b.inputs['Height']); t.links.new(b.outputs[0],p.inputs['Normal'])
el=cr.color_ramp.elements; el[0].position=.36; el[0].color=pick((.02,.009,.004,1),(.018,.022,.032,1)); el[1].position=.72; el[1].color=pick((.62,.30,.11,1),(.36,.38,.42,1)); q=el.new(.52); q.color=pick((.16,.065,.024,1),(.13,.14,.17,1))
t.links.new(cr.outputs[0],p.inputs['Base Color']); t.links.new(p.outputs[0],o.inputs[0]); WOOD=m
def shard(n,loc,L,w,rot,seed):
    nz,na=200,120; v=[];f=[]; off=Vector((seed*5.1,seed*2.3,0))
    def ring(t): return Vector((math.cos(t),math.sin(t),0))
    for i in range(nz+1):
        u=i/nz
        for j in range(na):
            t=2*math.pi*j/na; c=ring(t)
            sq=1/max(abs(math.cos(t+seed)),abs(math.sin(t+seed))*1.0)**.75          # split, squarish section
            jag=noise.noise(Vector((c.x*5,c.y*5,3))+off)*.5+noise.noise(Vector((c.x*14,c.y*14,7))+off)*.35
            lo=-.5+.16*(jag+.5); hi=.5-.20*(jag*-1+.5)
            z=(lo+(hi-lo)*u)*L
            fib=abs(noise.noise(Vector((c.x*9,c.y*9,z*.35))+off)); g=noise.noise(Vector((c.x*1.6,c.y*1.6,z*.8))+off); st_=noise.noise(Vector((c.x*20,c.y*20,z*.5))+off)
            end=min(1,u/.02,(1-u)/.02)**.5
            rr=w*sq*(.82+.42*g-.38*fib+.10*st_)*(.0 if end==0 else .75+.25*end)*(1-.25*abs(u-.45))
            v.append((rr*c.x+.05*L*math.sin(u*2.2+seed),rr*c.y*.6,z))
    for i in range(nz):
        for j in range(na):
            q=(j+1)%na; f.append((i*na+j,i*na+q,(i+1)*na+q,(i+1)*na+j))
    o=obj(n,v,f,WOOD); o.location=loc; o.rotation_euler=[math.radians(q) for q in rot]; return o
if ROSE:
    cane('w0',[(-2.6,.9,-.05),(-2.15,.8,.75),(-1.75,.7,1.65),(-1.80,.7,2.6),(-2.15,.8,3.2)],.052,1,5); cane('w1',[(2.7,.8,-.05),(2.2,.7,.55),(1.72,.6,1.25),(1.62,.6,2.1),(1.95,.7,2.85)],.055,2,5)
    cane('w2',[(-2.7,.1,.30),(-2.2,-.1,.62),(-1.75,.2,.62),(-1.45,.5,.22)],.040,3,0); cane('w3',[(2.8,.3,.9),(2.3,.2,.95),(1.85,.3,.70),(1.5,.5,.18)],.042,4,0)
else:
    shard('w0',(-2.05,1.1,.80),2.3,.22,(10,38,10),1)
    shard('w1',(2.25,.9,.62),2.2,.23,(-8,-56,-15),2)
    shard('w2',(-2.45,.1,.30),1.8,.17,(12,74,28),3)
    shard('w3',(2.05,1.35,1.05),2.1,.16,(8,-24,-20),4)
if SALT:
    SPR=sprig('j0',[(-2.15,-.15,.12),(-1.85,-.1,.75),(-1.78,.1,1.45),(-1.95,.25,2.15)],3)+sprig('j1',[(2.35,-.6,.10),(1.95,-.75,.20),(1.62,-1.15,.34)],8,.24,0,2)+sprig('j2',[(1.95,.3,.2),(1.85,.2,.9),(2.0,.2,1.65)],5,.28,0,2)
bpy.context.view_layer.update()
for o in [q for q in bpy.data.objects if q.name[0]=='w' and q.name[1:].isdigit()]+[q for q in bpy.data.objects if q.name.startswith('amber')]:
    P=[o.matrix_world@v.co for v in o.data.vertices]; P=[q for q in P if q.z<3.2]
    m_=min(P,key=lambda q:q.xy.length); gap=m_.xy.length-pick(1.27,1.45,1.10)
    if gap<0: o.location+=Vector((math.copysign(-gap*1.15,o.location.x),0,0))
    print('CLEAR',o.name,round(gap,2))
# ---------- smoke ribbons
def smoke(n,pts,w,seed,dens):
    m,t,o=mat(n); uv=N(t,'TexCoord'); sx=N(t,'SeparateXYZ'); t.links.new(uv.outputs['UV'],sx.inputs[0])
    def M(op,a,b=None,c=None):
        q=N(t,'Math',operation=op)
        for i,z_ in enumerate((a,b,c)):
            if z_ is None: continue
            if isinstance(z_,(int,float)): q.inputs[i].default_value=z_
            else: t.links.new(z_,q.inputs[i])
        return q.outputs[0]
    ed=M('POWER',M('SINE',M('MULTIPLY',sx.outputs[0],math.pi)),1.6); en=M('POWER',M('SINE',M('MULTIPLY',sx.outputs[1],math.pi)),.8)
    mp=N(t,'Mapping'); mp.inputs['Scale'].default_value=(7,1.3,1); t.links.new(uv.outputs['UV'],mp.inputs[0])
    x=N(t,'TexNoise',Scale=1.6,Detail=5.0,Distortion=1.0); t.links.new(mp.outputs[0],x.inputs['Vector'])
    nz=M('MAXIMUM',M('MULTIPLY_ADD',x.outputs[0],2.6,-.85),0)
    al=M('MINIMUM',M('MULTIPLY',M('MULTIPLY',ed,en),M('MULTIPLY',nz,dens)),.7)
    e=N(t,'Emission',Color=pick((1,.60,.30,1),(.42,.62,1,1),(1,.20,.27,1)),Strength=pick(.55,.42,.50)); tr=N(t,'BsdfTransparent'); mx=N(t,'MixShader')
    t.links.new(al,mx.inputs[0]); t.links.new(tr.outputs[0],mx.inputs[1]); t.links.new(e.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],o.inputs[0])
    P=[Vector(q) for q in pts]; P=[P[0]]+P+[P[-1]]; nu,nv=40,240; v=[];f=[];U=[]
    for j in range(nv+1):
        s=j/nv*(len(P)-3); i=min(int(s),len(P)-4); u=s-i; a_,b_,c_,d_=P[i:i+4]
        c=.5*((2*b_)+(c_-a_)*u+(2*a_-5*b_+4*c_-d_)*u*u+(3*b_-a_-3*c_+d_)*u**3)
        tw=seed+j/nv*5.0; W=w*(.35+j/nv*1.1)
        for i2 in range(nu+1):
            k=i2/nu-.5
            v.append(c+Vector((math.cos(tw)*k*W,math.sin(tw)*k*W+.18*W*math.sin(k*7+tw),.25*W*math.sin(k*5+tw*1.3)))); U.append((i2/nu,j/nv))
    for j in range(nv):
        for i in range(nu): q=j*(nu+1)+i; f.append((q,q+1,q+nu+2,q+nu+1))
    ob=obj(n,v,f,m); ul=ob.data.uv_layers.new()
    for l in ob.data.loops: ul.data[l.index].uv=U[l.vertex_index]
    ob.visible_shadow=False
smoke('s1',[(-1.7,1,.5),(-1.95,1.2,1.5),(-1.6,1.3,2.5),(-1.75,1.4,3.6),(-1.0,1.5,4.6),(-1.2,1.5,6.2)],.75,.4,.8)
smoke('s2',[(1.85,1.2,.6),(1.65,1.2,1.6),(1.95,1.3,2.6),(1.45,1.4,3.7),(1.75,1.5,4.7),(.8,1.5,6.3)],.7,2.0,.7)
# ---------- lights
def area(n,loc,tgt,sx,sy,pw,col):
    l=bpy.data.lights.new(n,'AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=pw; l.color=col
    o=bpy.data.objects.new(n,l); C.objects.link(o); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; return o
area('stripL',(-4.2,-2.6,3.2),(0,0,2.3),.7,5.5,170,pick((1,.86,.70),(.72,.86,1),(1,.84,.80)))
area('stripR',(4.4,-.6,3.0),(0,0,2.3),.5,5.0,190,pick((1,.72,.45),(.40,.62,1),(1,.42,.44)))
area('top',(0,-1.5,8.5),(0,0,2),3,1.5,150,pick((1,.82,.62),(.62,.80,1),(1,.74,.70)))
area('front',(-1.5,-9,5.5),(0,0,1.2),2.5,2.5,70,pick((1,.85,.72),(.80,.90,1),(1,.86,.82)))
area('card',(-6.4,-7.7,2.6),(0,-.5,1.5),3,4.5,pick(42,42,12),pick((1,.88,.74),(.86,.93,1),(1,.88,.85)))
area('kickL',(-4.5,-1.0,.9),(-1.6,.8,1.2),1.2,1.2,60,pick((1,.70,.42),(.50,.72,1),(1,.46,.46)))
area('kickR',(4.5,-1.4,.9),(1.7,.8,1.2),1.2,1.2,60,pick((1,.70,.42),(.50,.72,1),(1,.46,.46)))
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=pick((.010,.005,.003,1),(.002,.005,.013,1),(.010,.002,.005,1))
# ---------- camera
c=bpy.data.cameras.new('cam'); co=bpy.data.objects.new('cam',c); C.objects.link(co); S.camera=co
c.sensor_fit='VERTICAL'; c.sensor_height=36; c.lens=36*16/8.3; co.location=(0,-16,3.1); co.rotation_euler=(Vector((0,0,1.75))-co.location).to_track_quat('-Z','Y').to_euler()
c.shift_y=-.05; c.dof.use_dof=True; c.dof.focus_distance=15.6; c.dof.aperture_fstop=.35
# ---------- render
R=S.render; R.engine='CYCLES'; cyclesgpu.enable()
y=S.cycles; y.samples=SPP; y.use_adaptive_sampling=True; y.adaptive_threshold=.012; y.use_denoising=True; y.denoiser='OPENIMAGEDENOISE'
y.max_bounces=24; y.transmission_bounces=20; y.glossy_bounces=8; y.transparent_max_bounces=24; y.volume_bounces=0; y.sample_clamp_indirect=6; y.blur_glossy=.5
S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=.12
R.use_persistent_data=True
O=bpy.data.objects
FLOATS=[o for o in O if o.name.startswith('float')]; SMOKE=[O['s1'],O['s2']]
def size(w,h): R.resolution_x=int(w); R.resolution_y=int(h); R.resolution_percentage=100
def out(path,fmt='PNG',q=90,rgba=False):
    R.image_settings.file_format=fmt; R.image_settings.color_mode='RGBA' if rgba else 'RGB'
    if fmt=='WEBP': R.image_settings.quality=q
    R.filepath=path; bpy.ops.render.render(write_still=True); print('OUT',path)
REST=math.radians(-20)
# the part of the frame that changes while the bottle turns, as fractions of frame height
CW,CT,CB=.35,.095,.985
def only(keep):
    """camera sees only `keep`; everything else still lights and refracts"""
    for o in O:
        if o.type in('MESH','FONT') and o not in keep: o.visible_camera=False
    R.film_transparent=True
if MODE=='still':
    size(H*1080/2340,H); out(OUT)
elif MODE=='plate':
    for o in FLOATS+SMOKE: o.hide_render=True
    if MODE=="plate" and float(EXTRA[0])>1:   # wide view: keep the right-hand strip light's mirror image off the floor
        k=bpy.data.collections.new('lit'); [k.objects.link(o) for o in O if o.type in('MESH','FONT') and o.name!='floor']
        O['stripR'].light_linking.receiver_collection=k
    size(round(H*float(EXTRA[0])),H); out(OUT)
elif MODE=='spin':
    for o in FLOATS+SMOKE: o.hide_render=True
    n=int(EXTRA[0]); L=range(n) if len(EXTRA)<2 else [int(q) for q in EXTRA[1].split(',')]
    size(round(H*.6),H); R.use_border=R.use_crop_to_border=True
    w_=CW/.6; R.border_min_x=.5-w_/2; R.border_max_x=.5+w_/2; R.border_min_y=1-CB; R.border_max_y=1-CT
    for i in L:
        B.rotation_euler.z=REST+2*math.pi*i/n; out(f"{OUT}/{i:02d}.webp",'WEBP',int(EXTRA[2]) if len(EXTRA)>2 else 74)
elif MODE=='smoke':
    only(SMOKE); size(round(H*.6),H); out(OUT,'WEBP',70,True)
elif MODE=='floats':
    import json
    from bpy_extras.object_utils import world_to_camera_view as W
    only(FLOATS); size(round(H*.6),H); R.use_border=R.use_crop_to_border=True; J=[]
    bpy.context.view_layer.update()
    for k,o in enumerate(FLOATS):
        for q in FLOATS: q.visible_camera=(q==o)
        P=[W(S,co,o.matrix_world@v.co) for v in o.data.vertices]; pad=.012
        x0,x1=min(p.x for p in P)-pad/.6,max(p.x for p in P)+pad/.6; y0,y1=min(p.y for p in P)-pad,max(p.y for p in P)+pad
        x0=max(0,x0);x1=min(1,x1)
        R.border_min_x,R.border_max_x,R.border_min_y,R.border_max_y=x0,x1,y0,y1
        out(f"{OUT}/f{k}.webp",'WEBP',82,True)
        J.append(dict(x=round((x0-.5)*.6,4),y=round(1-y1,4),w=round((x1-x0)*.6,4),h=round(y1-y0,4),d=round(o.location.y,2)))
    json.dump(J,open(f"{OUT}/floats.json",'w'))
elif MODE=='clean':          # the scene with the bottle lifted out; the page draws the bottle live
    for o in FLOATS+SMOKE+parts: o.hide_render=True
    if float(EXTRA[0])>1:
        k=bpy.data.collections.new('lit'); [k.objects.link(o) for o in O if o.type in('MESH','FONT') and o.name!='floor']
        O['stripR'].light_linking.receiver_collection=k
    size(round(H*float(EXTRA[0])),H); out(OUT)
elif MODE in('bare','mask'): # the scene without anything standing on the floor  /  the outline of those things
    PROPS=[o for o in O if o.name.startswith('amber') or (o.name[0]=='w' and o.name[1:].isdigit()) or (SALT and o in SPR)]
    for o in FLOATS+SMOKE+parts+(PROPS if MODE=='bare' else []): o.hide_render=True
    print('OUT props',[o.name for o in PROPS])
    if MODE=='mask': only(PROPS); O['floor'].visible_camera=True; O['floor'].is_holdout=True
    elif float(EXTRA[0])>1:
        k=bpy.data.collections.new('lit'); [k.objects.link(o) for o in O if o.type in('MESH','FONT') and o.name!='floor']
        O['stripR'].light_linking.receiver_collection=k
    size(round(H*float(EXTRA[0])),H); out(OUT,rgba=MODE=='mask')
elif MODE=='behind':         # near-linear copy of the clean scene, for what is seen through the glass
    for o in FLOATS+SMOKE+parts: o.hide_render=True
    S.view_settings.view_transform='Standard'; S.view_settings.look='None'; S.view_settings.exposure=-1.2
    c.dof.use_dof=False; size(round(H*.6),H); out(OUT,'WEBP',82)
elif MODE=='cap':            # one flute of cap rotation, cut into steps
    n=int(EXTRA[0]); only([O['cap'],O['collar'],cb]); size(round(H*.6),H); R.use_border=R.use_crop_to_border=True
    for o in FLOATS+SMOKE: o.hide_render=True
    from bpy_extras.object_utils import world_to_camera_view as W
    bpy.context.view_layer.update(); P=[W(S,co,o.matrix_world@v.co) for o in (O['cap'],O['collar'],cb) for v in o.data.vertices]
    b=[min(p.x for p in P)-.01,max(p.x for p in P)+.01,min(p.y for p in P)-.005,max(p.y for p in P)+.005]
    R.border_min_x,R.border_max_x,R.border_min_y,R.border_max_y=b
    print('OUT capbox',[round((b[0]-.5)*.6,5),round(1-b[3],5),round((b[1]-b[0])*.6,5),round(b[3]-b[2],5)])
    for i in range(n):
        B.rotation_euler.z=REST+math.radians(pick(7.5,7.5,22.5))*i/n; out(f"{OUT}/cap{i:02d}.png",rgba=True)
elif MODE=='front':          # stones that stand nearer than the bottle
    L=[O[f'amber{i}'] for i in ((0,1,2,3,4,5) if ROSE else (0,1,3,4,5))]; only(L); O['floor'].visible_camera=True; O['floor'].is_holdout=True; size(round(H*.6),H)
    for o in FLOATS+SMOKE: o.hide_render=True
    R.use_border=R.use_crop_to_border=True; R.border_min_x,R.border_max_x=0,1; R.border_min_y,R.border_max_y=.24,.44; out(OUT,rgba=True)
elif MODE=='label':          # lettering as a flat mask, 1.6 x 1.2 units centred on z=1.1
    for o in O:
        if o.type in('MESH','LIGHT'): o.hide_render=True
    m,t,o_=mat('flat'); e=N(t,'Emission'); t.links.new(e.outputs[0],o_.inputs[0])
    for o in parts:
        if o.type=='FONT': o.data.materials.clear(); o.data.materials.append(m)
    B.rotation_euler.z=0; w.node_tree.nodes['Background'].inputs[0].default_value=(0,0,0,1); S.view_settings.view_transform='Raw'; S.view_settings.look='None'; S.view_settings.exposure=0
    c.type='ORTHO'; c.shift_y=0; c.ortho_scale=1.2; c.dof.use_dof=False; co.location=(0,-16,1.1); co.rotation_euler=(math.pi/2,0,0)
    y.use_denoising=False; size(H*4//3,H); out(OUT)
elif MODE=='probe':
    from bpy_extras.object_utils import world_to_camera_view as W
    size(round(H*.6),H); bpy.context.view_layer.update()
    for q in [(0,0,0),(1,0,0),(0,0,4),(1,-2,1),(-1,3,2)]: p=W(S,co,Vector(q)); print('OUT',q,round((p.x-.5)*.6,5),round(1-p.y,5))
    print('OUT cam',list(co.location),list(co.matrix_world.col[0])[:3],list(co.matrix_world.col[1])[:3],list(co.matrix_world.col[2])[:3])
elif MODE=='blend':
    bpy.ops.wm.save_as_mainfile(filepath=OUT)
