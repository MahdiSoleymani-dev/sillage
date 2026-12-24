"""lettering mask -> label.webp (1024 square, hairlines a touch heavier) + soft.webp (256, seen through the liquid).  args: src.png outdir"""
import bpy,sys,numpy as np
src,out=sys.argv[sys.argv.index('--')+1:]
im=bpy.data.images.load(src); im.colorspace_settings.name='Non-Color'; w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(h,w,4)[...,0]
def at(x,y):
    x=np.clip(x,0,w-1.001); y=np.clip(y,0,h-1.001); i=x.astype(int); j=y.astype(int); u=x-i; v=y-j
    return (a[j,i]*(1-u)+a[j,i+1]*u)*(1-v)+(a[j+1,i]*(1-u)+a[j+1,i+1]*u)*v
n=1024; X,Y=np.meshgrid((np.arange(n)+.5)*w/n-.5,(np.arange(n)+.5)*h/n-.5); m=at(X,Y)
for k in range(8): t=k*np.pi/4; m=np.maximum(m,at(X+np.cos(t)*1.2,Y+np.sin(t)*1.2))
def save(m,name,q):
    n=len(m); o=bpy.data.images.new(name,n,n); o.colorspace_settings.name='Non-Color'; p=np.ones((n,n,4),np.float32); p[...,:3]=m[...,None]; o.pixels.foreach_set(p.ravel()); o.filepath_raw=f'{out}/{name}.webp'; o.file_format='WEBP'; o.save(quality=q); print('OUT',name,n,float(m.max()))
save(m,'label',84); save(m.reshape(256,4,256,4).mean((1,3)),'soft',80)
