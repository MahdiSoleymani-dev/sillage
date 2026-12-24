"""lift what stands on the floor (with its reflection) off the background, as a left and a right picture.
   Finds the thinnest layer that gives the full picture back when laid over the empty one.
   args: dirWithPngs outDir   needs full.png bare.png mask.png (square) and bare-d.png, front.png"""
import bpy,sys,json,os,numpy as np
src,out=sys.argv[sys.argv.index('--')+1:]
def rd(f):
    im=bpy.data.images.load(f'{src}/{f}'); im.colorspace_settings.name='Non-Color'; im.alpha_mode='CHANNEL_PACKED'; w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); return a.reshape(h,w,4)[::-1]
def wr(a,f,q):
    h,w=a.shape[:2]; im=bpy.data.images.new(f,w,h,alpha=True); im.colorspace_settings.name='Non-Color'; im.alpha_mode='CHANNEL_PACKED'; b=np.ones((h,w,4),np.float32); b[...,:a.shape[2]]=a; im.pixels.foreach_set(b[::-1].ravel())
    im.filepath_raw=f'{out}/{f}.webp'; im.file_format='WEBP'; im.save(quality=q)
C=rd('full.png')[...,:3]; B=rd('bare.png')[...,:3]; M=rd('mask.png')[...,3]; H=C.shape[0]; W=C.shape[1]
a=np.maximum((C-B)/(1.001-B),(B-C)/(B+.05)).max(2); a=np.clip(a,0,1)
def blur(x,r):
    for ax in(0,1):
        p=np.pad(x,[(r+1,r) if i==ax else (0,0) for i in(0,1)],mode='edge').cumsum(ax,dtype=np.float64); n=2*r+1; x=((p[n:]-p[:-n]) if ax==0 else (p[:,n:]-p[:,:-n]))/n
    return x.astype(np.float32)
# render noise is not part of any object: keep only differences that hold together, close to the objects or on the floor below them
k=np.clip((blur(blur(a,7),7)-.045)/.10,0,1); k=k*k*(3-2*k); near=np.clip(blur(blur(M,14),14)*6,0,1); Y=np.arange(H)[:,None]/H; X=np.abs(np.arange(W)/W-.5)[None]
fl=np.clip((Y-.56)/.03,0,1)*np.clip((.90-Y)/.12,0,1)*np.clip((X-.06)/.04,0,1)*np.clip((.47-X)/.04,0,1); a=np.maximum(a*k*np.maximum(fl,near),M)
rgb=np.clip((C-(1-a[...,None])*B)/np.maximum(a,1e-3)[...,None],0,1)
back=rgb*a[...,None]+(1-a[...,None])*B; print('OUT error',float(np.abs(back-C).mean()),float(np.abs(back-C).max()))
# fill the colour under fully clear pixels, so the encoder has no hard edges to fight with
J={}
def part(rgb,a,x0,x1,name,q,top=0.,hh=1.):
    s=a[:,x0:x1]; ys=np.where((s>.012).any(1))[0]; xs=np.where((s>.012).any(0))[0]; y0,y1=ys[0],ys[-1]+1; l,r=xs[0]+x0,xs[-1]+1+x0
    c=rgb[y0:y1,l:r].copy(); m=a[y0:y1,l:r]; c[m<.004]=c[m>.5].mean(0) if (m>.5).any() else 0
    wr(np.dstack([c,m]),name,q); n=a.shape[0]/hh; J[name]=[round(float((l-a.shape[1]/2)/n),5),round(float(top+y0/n),5),round(float((r-l)/n),5)]; print('OUT',name,J[name],c.shape)
part(rgb,a,0,W//2,'side-l',74); part(rgb,a,W//2,W,'side-r',74)
F=rd('front.png'); w=F.shape[1]; n=w/.6; part(F[...,:3],F[...,3],0,w//2,'front-l',84,.56,F.shape[0]/n); part(F[...,:3],F[...,3],w//2,w,'front-r',84,.56,F.shape[0]/n)
x=round(H*.2); wr(B[:,x:W-x],'plate-m',82); wr(rd('bare-d.png')[...,:3],'plate-d',82)
json.dump(J,open(f'{src}/sides.json','w')); print('OUT json',json.dumps(J))
