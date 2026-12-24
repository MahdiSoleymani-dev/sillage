import bpy,sys,numpy as np
dst=sys.argv[-1]; n=24; K=64.; M=16.
g=(2**(np.linspace(0,1,n)*np.log2(1+M*K))-1)/K
A=np.ones((n,n*n,4),np.float32)
for b in range(n):
    for r in range(n): A[:,b*n+r,0]=g[r]; A[:,b*n+r,1]=g; A[:,b*n+r,2]=g[b]
o=bpy.data.images.new('lut',n*n,n,float_buffer=True,is_data=False); o.colorspace_settings.name='Linear Rec.709'; o.pixels.foreach_set(A[::-1].ravel())
s=bpy.context.scene; v=s.view_settings; v.view_transform='AgX'; v.look='AgX - Medium High Contrast'; v.exposure=.12
f=s.render.image_settings; f.file_format='WEBP'; f.color_mode='RGB'; f.quality=100; s.render.dither_intensity=0
o.save_render(dst,scene=s)
