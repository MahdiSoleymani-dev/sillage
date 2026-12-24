import bpy,sys
a=sys.argv[sys.argv.index('--')+1:]; s=bpy.context.scene
s.view_settings.view_transform='Standard'; s.render.image_settings.file_format='WEBP'; s.render.image_settings.color_mode='RGB'
for src,dst,q in zip(*[iter(a)]*3):
    s.render.image_settings.quality=int(q); bpy.data.images.load(src).save_render(dst,scene=s)
