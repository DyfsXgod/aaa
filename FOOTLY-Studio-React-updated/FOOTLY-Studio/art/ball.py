import bpy,math,os,sys
from mathutils import Vector,Matrix
from math import *
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=36
sc.cycles.use_denoising=False
sc.cycles.max_bounces=3
sc.render.film_transparent=True
sc.render.resolution_x=sc.render.resolution_y=int(sys.argv[-1])
sc.render.resolution_percentage=100
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Very High Contrast'
sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=os.path.abspath('ball.png')
def material(i):
 m=bpy.data.materials.new(str(i));m.use_nodes=True;nt=m.node_tree;N=nt.nodes;L=nt.links.new
 bs=N.get('Principled BSDF');bs.inputs['Roughness'].default_value=.43;bs.inputs['Metallic'].default_value=.16
 if i==3:
  bs.inputs['Base Color'].default_value=(.001,.002,.001,1);return m
 tex=N.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(os.path.abspath('tex%d.png'%i))
 L(tex.outputs['Color'],bs.inputs['Base Color'])
 L(tex.outputs['Color'],bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=.26
 coord=N.new('ShaderNodeTexCoord')
 noi=N.new('ShaderNodeTexVoronoi');noi.inputs['Scale'].default_value=218;noi.inputs['Randomness'].default_value=.55;L(coord.outputs['Generated'],noi.inputs['Vector'])
 bump=N.new('ShaderNodeBump');bump.inputs['Distance'].default_value=.002;bump.inputs['Strength'].default_value=.52
 L(noi.outputs['Distance'],bump.inputs['Height']);L(bump.outputs['Normal'],bs.inputs['Normal'])
 return m
mats=[material(i) for i in range(4)]
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1)
ico=bpy.context.object
vs=[v.co.copy().normalized() for v in ico.data.vertices]
faces=[list(f.vertices) for f in ico.data.polygons]
bpy.data.objects.remove(ico,do_unlink=True)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=.982);bpy.context.object.data.materials.append(mats[3])
def corner(i,j):return (vs[i]*2+vs[j]).normalized()
def panel(poly,mat):
 n=len(poly);center=sum(poly,Vector()).normalized();a=(poly[0]-center.dot(poly[0])*center).normalized();b=a.cross(center)
 poly.sort(key=lambda v:atan2(v.dot(b),v.dot(a)))
 verts=[center*1.004];faces=[];uvs=[(.5,.5)]
 def add(v,r,h=1):
  rad=(v-center*center.dot(v)).length
  uvs.append((.5+.49*v.dot(b)*r/scale,.5+.49*v.dot(a)*r/scale))
  verts.append((center*dp*(1-r)+v*r).normalized()*h)
 dp=center.dot(poly[0]);scale=math.sqrt(1-dp*dp);per=24*n
 rings=[(j/20,1.004-.003*(j/20)**3) for j in range(1,20)]+[(.966,1),(.98,.998),(.986,.994),(.988,.985),(.988,.977)]
 for k,(r,h) in enumerate(rings):
  for j,v in enumerate(poly):
   for t in range(24):
    add(v.lerp(poly[(j+1)%n],t/24),r,h)
  for t in range(per):
   idx=k*per+1+t;ne=k*per+1+(t+1)%per
   faces.append((0,ne,idx) if k==0 else (idx-per,ne-per,ne,idx))
 mesh=bpy.data.meshes.new('Footly');mesh.from_pydata(verts,[],faces);mesh.update()
 if mesh.polygons[0].normal.dot(center)<0:mesh.flip_normals()
 uv=mesh.uv_layers.new()
 for loop in mesh.loops:uv.data[loop.index].uv=uvs[loop.vertex_index]
 for p in mesh.polygons:p.use_smooth=True
 o=bpy.data.objects.new('Panel',mesh);sc.collection.objects.link(o);o.data.materials.append(mats[mat]);return a,b,center
for i in range(12):
 near=[j for j in range(12) if .4<vs[i].dot(vs[j])<.5]
 frame=panel([corner(i,j) for j in near],0 if i==0 else 2)
 if i==0:up,right,front=frame
for i,j,k in faces:panel([corner(i,j),corner(j,i),corner(i,k),corner(k,i),corner(k,j),corner(j,k)],1)
R=Matrix([right,up,front])
rot=Matrix.Rotation(radians(-16),3,'Z')@Matrix.Rotation(radians(-13),3,'Y')@Matrix.Rotation(radians(-8),3,'X')@R
for o in sc.objects:o.matrix_world=rot.to_4x4()
bpy.ops.object.camera_add(location=(0,0,4.7))
cam=bpy.context.object;cam.data.lens=80;sc.camera=cam
def light(pos,color,w,sz,sy):
 bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
 d=o.data;d.color=color;d.energy=w;d.shape='RECTANGLE';d.size=sz;d.size_y=sy
light((-2.3,3,2.1),(.83,.96,1),230,3,1.2)
light((1.45,1.45,-1.25),(.05,1,.42),315,2.3,.6)
light((2.3,-1,1.35),(.68,.77,.94),45,2,1.3)
light((-1.4,-1.6,-1.1),(.07,1,.43),190,1.9,.45)
light((.5,0,3),(.95,.97,1),22,3,3)
bpy.ops.render.render(write_still=True)
