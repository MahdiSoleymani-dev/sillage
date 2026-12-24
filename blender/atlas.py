import bpy,sys,numpy as np
src,dst,n,cols,q=(lambda a:(a[0],a[1],int(a[2]),int(a[3]),int(a[4])))(sys.argv[sys.argv.index('--')+1:])
L=[]
for i in range(n):
    im=bpy.data.images.load(f"{src}/cap{i:02d}.png"); im.alpha_mode='CHANNEL_PACKED'; w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); L.append(a.reshape(h,w,4)[::-1])
rows=-(-n//cols); A=np.zeros((rows*h,cols*w,4),np.float32)
for i,a in enumerate(L): A[i//cols*h:(i//cols+1)*h,i%cols*w:(i%cols+1)*w]=a
o=bpy.data.images.new('atlas',cols*w,rows*h,alpha=True); o.alpha_mode='CHANNEL_PACKED'; o.pixels.foreach_set(A[::-1].ravel())
s=bpy.context.scene; s.view_settings.view_transform='Standard'; s.render.image_settings.file_format='WEBP'; s.render.image_settings.color_mode='RGBA'; s.render.image_settings.quality=q
o.save_render(dst,scene=s); print('OUT cell',w,h,'atlas',cols*w,rows*h)
