"""Original models for Charbuilder. Run with Blender 5.3 in background mode."""
import bpy, bmesh, math, os, sys, json, struct
from math import radians, sin, cos, pi
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from pathlib import Path
import numpy as np

out = Path(sys.argv[sys.argv.index("--")+1])
out.mkdir(exist_ok=True,parents=True)
scene = bpy.context.scene
def material(name, hx, rough=.38, metal=0., glow=0.):
    m = bpy.data.materials.new(name)
    m.use_nodes=True
    rgb = [int(hx[i:i+2],16)/255 for i in (0,2,4)]
    c = tuple(v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in rgb)+(1.,)
    m.diffuse_color=c
    m.roughness=rough
    m.metallic=metal
    m["glow"]=glow
    shader=m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value=c
    shader.inputs["Roughness"].default_value=rough
    shader.inputs["Metallic"].default_value=metal
    shader.inputs["Emission Color"].default_value=c
    shader.inputs["Emission Strength"].default_value=glow
    return m

orange=material("Tangerine","FF8325",.29,.09)
light=material("Sunflower","FFB531",.32,.11)
cream=material("Porcelain","FFF6E2",.31,.08)
white=material("Chalk","FFFDF6",.42)
ice=material("Blue light","52FFFF",.2,.0,1.5)
red=material("Persimmon","EB423C",.35,.04)
navy=material("Midnight","22263C",.36,.23)
black=material("Glass","10182C",.17,.16)
metal=material("Titanium","62708C",.31,.38)
rubber=material("Rubber","343347",.54,.06)
deep=material("Dark recess","121327",.45,.08)
mint=material("Seafoam","51CE9E")
sea=material("Lagoon","068886")
grass=material("Bud","8FD851")
green=material("Fern","37AE69")
coral=material("Blush","FF7C65")
blue=material("Cornflower","6474FB",.34,.06)
sky=material("Azure","74C9FF",.31,.1)
lilac=material("Periwinkle","B49BFF",.35,.02)
gold=material("Honey","FFB02D",.25,.2)
peach=material("Strawberry","FB799E",.33)
silver=material("Silver","B8C4D8",.3,.42)

LABEL = "Body"
def part(name):
    global LABEL
    LABEL = name

def empty():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

def finish(mat, xyz, rot=(0,0,0), bevel=0, seg=4, smooth=True):
    o=bpy.context.object
    o.location=xyz
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler=[radians(i) for i in rot]
    o.data.materials.append(mat)
    o.name=mat.name
    o["part"]=LABEL
    if bevel:
        b=o.modifiers.new("Roll","BEVEL")
        b.width=bevel
        b.segments=seg
        b.harden_normals=True
        b.limit_method='ANGLE'
        b.angle_limit=.38
        b.use_clamp_overlap=True
    if smooth:
        for p in o.data.polygons:
            p.use_smooth=True
    if bevel:
        w=o.modifiers.new("Surface normals","WEIGHTED_NORMAL")
        w.keep_sharp=True
    return o

def box(at,size,mat=cream,r=.08,rot=(0,0,0),seg=5):
    bpy.ops.mesh.primitive_cube_add(size=1)
    bpy.context.object.dimensions=size
    return finish(mat,at,rot,r,seg)

def oval(at,size,mat=orange,rot=(0,0,0),segments=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=segments//2,radius=1)
    bpy.context.object.scale=size
    return finish(mat,at,rot)

def cyl(at,r,l,mat=navy,rot=(0,0,0),bevel=.03,r2=None,n=40):
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if r2 is None else r2,depth=l)
    return finish(mat,at,rot,bevel)

def tube(a,b,r,mat=navy,bevel=.02):
    a,b=Vector(a),Vector(b)
    o=cyl((a+b)*.5,r,(a-b).length,mat,bevel=bevel)
    o.rotation_euler=(b-a).to_track_quat("Z","Y").to_euler()
    return o

def arc(points,r,mat):
    curve=bpy.data.curves.new("Arc","CURVE")
    curve.dimensions="3D"
    curve.bevel_depth=r
    curve.bevel_resolution=3
    curve.resolution_u=12
    curve.use_fill_caps=True
    spline=curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points)-1)
    for b,co in zip(spline.bezier_points,points):
        b.co=co
        b.handle_left_type=b.handle_right_type="AUTO"
    o=bpy.data.objects.new("Arc",curve)
    scene.collection.objects.link(o)
    o["part"]=LABEL
    curve.materials.append(mat)
    for co in (points[0],points[-1]):
        oval(co,(r,r,r),mat,segments=12)
    return o

def badge(x,y,z,r,mat):
    return cyl((x,y,z),r,.045,mat,(90,0,0),.016)

def roundface(at,width,height,depth,r,mat,bulge=0):
    # Rounded outline with straight sides, a curved face and a wrapped rim.
    x,y,z=at
    rings=[]
    pts=[]
    for cx,cz,start in [(width/2-r,height/2-r,0),(-width/2+r,height/2-r,90),
                        (-width/2+r,-height/2+r,180),(width/2-r,-height/2+r,270)]:
        for j in range(10):
            a=radians(start+j*10)
            pts.append((cx+r*cos(a),cz+r*sin(a)))
    verts=[]
    faces=[]
    n=len(pts)
    for s,b in [(1,.5),(1,-.10),(.988,-.36),(.964,-.485),(.925,-.5),(.82,-.5),(.66,-.5),(.45,-.5),(.22,-.5)]:
        rings.append(len(verts))
        for xp,zp in pts:
            yy=y+b*depth-bulge*(1-s*s)
            verts.append((x+xp*s,yy,z+zp*s))
        if len(rings)>1:
            start=rings[-2]
            for i in range(n):
                a=start+i
                c=start+((i+1)%n)
                faces.append((a,c,c+n,a+n))
    faces.append(tuple(range(n-1,-1,-1)))
    faces.append(tuple(range(rings[-1],rings[-1]+n)))
    mesh=bpy.data.meshes.new("Inset panel")
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for p in mesh.polygons:
        p.use_smooth=True
    mesh.materials.append(mat)
    o=bpy.data.objects.new("Inset panel",mesh)
    scene.collection.objects.link(o)
    o["part"]=LABEL
    return o

def robot():
    empty()
    # Legs, sprung ankle bands and a two-piece sole
    for side in (-1,1):
        x=.43*side
        part("Leg" + (" L" if side<0 else " R"))
        cyl((x,0,.73),.235,.54,navy)
        for z in (.62,.73,.84): cyl((x,0,z),.253,.055,metal,bevel=.012)
        part("Boot" + (" L" if side<0 else " R"))
        box((x,-.095,.18),(.76,1.00,.27),rubber,.122,seg=6)
        box((x,-.105,.32),(.77,1.035,.32),cream,.151,seg=6)
        box((x,-.085,.455),(.745,.995,.48),orange,.223,seg=7)
        box((x,-.567,.39),(.46,.058,.105),light,.028)
        for i in range(3): box((x+(i-1)*.134,-.592,.185),(.079,.026,.042),navy,.011)
        box((x,-.185,.688),(.305,.20,.045),cream,.02)
        for y in (-.14,.02,.18): box((x+side*.362,y,.436),(.033,.065,.113),navy,.015,rot=(-14,0,0))
    part("Backpack")
    box((0,.45,1.60),(1.54,.65,1.45),navy,.22,seg=7)
    for s in (-1,1):
        box((s*.71,.56,1.6),(.31,.6,1.28),orange,.144)
        box((s*.71,.73,1.42),(.32,.27,.21),rubber,.073)
    part("Torso")
    box((0,0,1.03),(1.31,1.04,.54),rubber,.246,seg=7)
    box((0,0,1.27),(1.48,1.17,.55),orange,.244,seg=7)
    box((0,0,1.65),(1.65,1.30,1.23),cream,.397,seg=10)
    part("Neck")
    cyl((0,0,2.20),.55,.30,navy)
    cyl((0,0,2.175),.62,.14,orange,bevel=.061)
    part("Control panel")
    roundface((0,-.64,1.64),1.061,.578,.115,.162,navy)
    roundface((0,-.697,1.64),.939,.459,.064,.12,rubber)
    roundface((-.202,-.739,1.64),.42,.26,.049,.079,deep)
    for i,c in enumerate([ice,ice,light]):
        box((-.321+i*.12,-.772,1.64),(.073,.034,.139),c,.016)
    badge(.246,-.75,1.64,.141,metal)
    badge(.246,-.782,1.64,.098,orange)
    badge(.21,-.807,1.686,.02,cream)
    part("Buckle")
    box((0,-.625,1.232),(.492,.086,.12),silver,.04)
    box((0,-.678,1.232),(.353,.05,.067),rubber,.018)
    for s in (-1,1):
        part("Torso")
        badge(s*.60,-.587,1.964,.048,metal)
        part("Shoulder" + (" L" if s<0 else " R"))
        oval((s*.87,0,1.894),(.285,.37,.30),navy)
        box((s*.974,-.024,1.844),(.467,.83,.643),orange,.197,rot=(0,-s*12,0),seg=7)
        box((s*.974,-.427,1.872),(.226,.038,.074),cream,.019,rot=(0,-s*12,0))
        start=(s*1.02,0,1.74)
        end=(s*1.27,-.12,1.24)
        part("Arm" + (" L" if s<0 else " R"))
        tube(start,end,.208,metal)
        oval(end,(.223,.235,.22),navy)
        wrist=(s*1.30,-.245,1.035)
        tube((s*1.196,-.065,1.505),wrist,.26,cream,.084)
        tube((s*1.269,-.205,1.20),wrist,.267,orange,.041)
        tube(wrist,(s*1.306,-.266,.935),.205,rubber)
        part("Palm" + (" L" if s<0 else " R"))
        box((s*1.299,-.276,.869),(.482,.51,.452),navy,.184,rot=(0,s*9,0))
        for j in range(3):
            part(f"Finger {j+1}" + (" L" if s<0 else " R"))
            box((s*1.303,-.458+.147*j,.794),(.435,.147,.248),rubber,.069,rot=(0,s*9,0))
        part("Thumb" + (" L" if s<0 else " R"))
        oval((s*1.143,-.462,.932),(.14,.14,.162),navy)
    # Crew helmet, inset glass, ear pads, lit face and ball antenna.
    part("Helmet")
    box((0,0,3.093),(2.55,1.815,1.892),orange,.609,seg=12)
    box((0,.179,3.10),(2.531,1.554,1.844),light,.595,seg=10)
    part("Visor rim")
    roundface((0,-.767,3.066),2.351,1.592,.339,.567,cream,.036)
    roundface((0,-.927,3.055),2.151,1.409,.195,.508,navy,.039)
    part("Visor")
    roundface((0,-1.009,3.055),2.030,1.290,.147,.453,black,.06)
    for side in (-1,1):
        part("Eye" + (" L" if side<0 else " R"))
        oval((side*.424,-1.142,3.117),(.115,.053,.221),ice,segments=32)
        part("Blush" + (" L" if side<0 else " R"))
        for i in range(2):
            box((side*(.588+i*.079),-1.118,2.922),(.046,.034,.093),orange,.016,rot=(0,23,0))
        part("Headphone" + (" L" if side<0 else " R"))
        cyl((side*1.243,0,3.044),.499,.212,navy,(0,90,0),.07)
        cyl((side*1.356,0,3.044),.442,.179,cream,(0,90,0),.065)
        cyl((side*1.459,0,3.044),.328,.065,orange,(0,90,0),.031)
        cyl((side*1.494,0,3.044),.178,.033,light,(0,90,0),.015)
        for j in range(3):
            box((side*1.515,(j-1)*.084,3.04),(.021,.044,.187),navy,.009,rot=(19,0,0))
    part("Smile")
    arc([(-.16,-1.155,2.947),(0,-1.161,2.872),(.16,-1.155,2.947)],.033,ice)
    part("Helmet")
    for side in (-1,1):
        for j in range(3):
            box((side*(.39+j*.116),-.164,4.035),(.058,.271,.022),rubber,.011)
    part("Antenna")
    cyl((0,.057,4.035),.198,.147,navy,bevel=.043)
    cyl((0,.057,4.127),.131,.094,metal,bevel=.028)
    tube((0,.055,4.126),(.096,.064,4.478),.051,navy)
    oval((.102,.064,4.525),(.199,.199,.199),orange)
    part("Helmet")
    for x in (-.39,0,.39):
        box((x,.973,3.019),(.245,.027,.09),navy,.013)


def sprout():
    empty()
    for s in [-1,1]:
        part("Foot" + (" L" if s<0 else " R"))
        oval((.44*s,-.20,.283),(.475,.556,.317),sea,(0,0,-s*17))
        part("Flipper" + (" L" if s<0 else " R"))
        oval((s*.973,-.12,1.041),(.316,.395,.424),mint,(0,s*-30,0))
    part("Body")
    oval((0,0,1.192),(1.144,.907,1.054),mint,segments=56)
    part("Belly")
    oval((0,-.706,.902),(.735,.248,.633),cream)
    for s in [-1,1]:
        part("Eye" + (" L" if s<0 else " R"))
        oval((s*.425,-.849,1.417),(.116,.090,.166),black)
        oval((s*.425-.032,-.929,1.483),(.038,.021,.047),white)
        part("Blush" + (" L" if s<0 else " R"))
        oval((s*.633,-.775,1.254),(.119,.055,.064),coral)
    part("Beak")
    oval((0,-.930,1.25),(.139,.083,.077),gold)
    part("Stem")
    arc([(0,0,2.1),(.007,-.024,2.504),(.064,-.018,2.74)],.055,green)
    part("Leaf L")
    oval((-.343,0,2.546),(.526,.269,.224),grass,(3,30,0))
    part("Leaf R")
    oval((.358,0,2.68),(.57,.286,.245),green,(6,-39,0))
    part("Belly")
    oval((-.39,-.828,.844),(.088,.042,.052),light,rot=(0,30,0))
    oval((-.18,-.912,.761),(.08,.049,.049),light,rot=(0,15,0))
    oval((.315,-.889,.881),(.067,.048,.047),light,rot=(0,-22,0))


def rocket():
    empty()
    part("Nozzle")
    cyl((0,0,.525),.407,.508,navy,bevel=.056,r2=.272)
    cyl((0,0,.341),.423,.147,metal,bevel=.048)
    for s in (-1,1):
        part("Fin" + (" L" if s<0 else " R"))
        oval((s*.612,.02,.90),(.308,.259,.71),blue,(0,-s*20,0))
        oval((s*.814,.015,.392),(.165,.228,.303),blue)
        cyl((s*.816,.015,.181),.178,.176,navy,bevel=.051)
    part("Hull")
    oval((0,0,1.714),(.734,.733,1.381),cream,segments=56)
    part("Collar")
    cyl((0,0,1.0),.562,.16,blue,bevel=.042,r2=.688)
    cyl((0,0,.783),.519,.286,blue,bevel=.058,r2=.613)
    part("Nose cone")
    cyl((0,0,2.577),.706,.578,blue,bevel=.067,r2=.452)
    cyl((0,0,3.025),.516,.568,blue,bevel=.131,r2=.055)
    cyl((0,0,2.341),.708,.102,lilac,bevel=.041,r2=.696)
    part("Hull")
    for i in range(12):
        a=i*pi/6
        oval((.691*sin(a),.691*cos(a),1.161),(.045,.045,.045),gold,segments=16)
    part("Porthole")
    for y,r,m in [(-.662,.489,blue),(-.733,.420,navy),(-.77,.373,sky)]:
        cyl((0,y,1.776),r,.164,m,(90,0,0),.067)
    oval((-.122,-.857,1.905),(.086,.028,.156),white,(0,37,0))
    oval((.19,-.852,1.658),(.041,.032,.076),cream,(0,37,0))


def mushroom():
    empty()
    for s in (-1,1):
        part("Boot" + (" L" if s<0 else " R"))
        oval((s*.342,-.06,.247),(.39,.46,.222),navy)
        part("Hand" + (" L" if s<0 else " R"))
        oval((s*.746,.0,.851),(.192,.242,.388),cream,(0,-s*24,0))
    part("Body")
    oval((0,0,1.017),(.755,.702,.881),cream,segments=48)
    part("Cap")
    oval((0,0,1.736),(1.277,1.175,.182),white,segments=56)
    cap=oval((0,0,1.978),(1.301,1.206,.943),red,segments=64)
    for v in cap.data.vertices:
        if v.co.z < 0: v.co.z *= .28
    for j in range(9):
        a=j*2*pi/9
        oval((1.225*sin(a),1.135*cos(a),2.268),(.194,.091,.173),cream,(20,0,-j*40))
    for j in range(5):
        a=j*2*pi/5+.185
        oval((.728*sin(a),.678*cos(a),2.751),(.222,.243,.084),white,(-25,0,-j*72))
    for s in (-1,1):
        part("Eye" + (" L" if s<0 else " R"))
        oval((s*.29,-.66,1.108),(.081,.055,.127),black)
        part("Blush" + (" L" if s<0 else " R"))
        oval((s*.429,-.584,.955),(.102,.067,.06),peach)
    part("Smile")
    arc([(-.102,-.7,.994),(0,-.709,.937),(.102,-.7,.994)],.026,navy)
    part("Scarf")
    oval((0,-.005,1.437),(.805,.734,.18),gold)
    box((.61,-.447,1.254),(.213,.139,.418),gold,.061,rot=(0,-22,15))


def cat():
    empty()
    for s in (-1,1):
        part("Foot" + (" L" if s<0 else " R"))
        oval((s*.349,-.137,.236),(.347,.396,.226),cream)
        part("Sleeve" + (" L" if s<0 else " R"))
        oval((s*.673,-.056,.92),(.255,.272,.49),lilac,(0,-s*18,0))
        part("Paw" + (" L" if s<0 else " R"))
        oval((s*.762,-.147,.625),(.229,.229,.228),cream)
    part("Hoodie")
    oval((0,0,.929),(.76,.647,.825),blue,segments=48)
    oval((0,-.501,.84),(.47,.185,.43),lilac)
    for x in (-.131,.131):
        oval((x,-.666,1.033),(.041,.045,.092),gold)
    part("Hood")
    oval((0,.09,1.893),(1.14,.93,1.136),lilac,segments=54)
    oval((0,-.356,1.872),(1.077,.761,.967),blue,segments=52)
    for s in (-1,1):
        part("Ear" + (" L" if s<0 else " R"))
        cyl((s*.711,-.226,2.689),.44,.942,lilac,(0,s*17,0),.103,r2=.065,n=32)
        oval((s*.738,-.502,2.644),(.167,.088,.309),peach,(0,s*15,0))
    part("Head")
    oval((0,-.572,1.866),(.986,.622,.826),cream,segments=56)
    for s in (-1,1):
        part("Eye" + (" L" if s<0 else " R"))
        oval((s*.427,-1.139,1.955),(.102,.067,.161),black)
        oval((s*.422-.025,-1.196,2.021),(.032,.026,.042),white)
        part("Blush" + (" L" if s<0 else " R"))
        oval((s*.61,-1.051,1.762),(.114,.045,.062),peach)
        part("Whiskers" + (" L" if s<0 else " R"))
        arc([(s*.667,-1.071,1.854),(s*.867,-1.043,1.895),(s*1.01,-.957,1.966)],.019,navy)
        arc([(s*.649,-1.062,1.771),(s*.843,-1.03,1.726),(s*.999,-.962,1.698)],.019,navy)
        part("Mouth")
        arc([(0,-1.221,1.818),(s*.071,-1.219,1.754),(s*.161,-1.2,1.787)],.021,navy)
    part("Nose")
    oval((0,-1.2,1.858),(.089,.052,.058),coral)
    part("Scarf")
    oval((0,-.221,1.258),(.864,.551,.19),gold)
    oval((.443,-.593,1.037),(.178,.15,.32),gold,(0,24,0))
    part("Tail")
    arc([(.51,.24,.64),(1.01,.26,.618),(1.21,.134,.867),(1.176,.073,1.351)],.135,cream)
    oval((1.176,.073,1.351),(.145,.144,.176),orange)


def render(name,focus,width,angle,elevation,extra=False):
    scene.render.engine="CYCLES"
    scene.cycles.samples=15
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=6
    scene.render.resolution_x=640
    scene.render.resolution_y=640
    scene.render.resolution_percentage=100
    scene.render.film_transparent=True
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.use_stamp=False
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=.2
    scene.world=bpy.data.worlds.new("Studio")
    scene.world.use_nodes=True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value=(.66,.73,.93,1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value=.57
    def look(o):
        o.rotation_euler=(Vector((0,0,focus))-o.location).to_track_quat('-Z','Y').to_euler()
    for loc,power,size,c in [((-4,-4,7.8),676,4.8,(1,.91,.82)),((4,-4,5),382,4.6,(.81,.9,1)),((2.4,3.5,7),990,3.8,(1.,.94,.91))]:
        bpy.ops.object.light_add(type='AREA',location=loc)
        o=bpy.context.object
        o.data.energy=power
        o.data.shape="DISK"
        o.data.size=size
        o.data.color=c
        look(o)
    bpy.ops.object.camera_add(location=(8*sin(radians(angle)), -8*cos(radians(angle)),focus+elevation))
    camera=bpy.context.object
    camera.data.type='ORTHO'
    camera.data.ortho_scale=width
    look(camera)
    scene.camera=camera
    bpy.context.view_layer.update()
    rotation=camera.matrix_world.to_3x3().copy()
    target=Vector((0,0,focus))
    arm=(camera.location-target).length
    for direction,yaw in [("front",0),("right",90),("back",180),("left",-90)]:
        camera.rotation_euler=(rotation@Matrix.Rotation(radians(yaw),3,'Y')).to_euler()
        camera.location=target + camera.rotation_euler.to_matrix()@Vector((0,0,arm))
        bpy.context.view_layer.update()
        suffix="" if not yaw else ("-"+direction)
        if "--guides" in sys.argv:
            projection(camera,name+suffix,width)
        if (not yaw or extra) and not ("--extra-only" in sys.argv and not yaw) and "--guides-only" not in sys.argv:
            scene.render.filepath=str(out/(name+suffix+".png"))
            bpy.ops.render.render(write_still=True)


def projection(camera,name,width):
    # The modelling worker receives only labelled 2D outlines. These
    # temporary coordinates let the offline annotator handle occlusion.
    g=bpy.context.evaluated_depsgraph_get()
    groups={}
    for source in scene.objects:
        if "part" not in source: continue
        obj=source.evaluated_get(g)
        mesh=obj.to_mesh()
        mesh.calc_loop_triangles()
        transform=camera.matrix_world.inverted()@obj.matrix_world
        p=np.array([tuple(transform@v.co) for v in mesh.vertices],dtype=np.float32)
        p*=np.array([640/width,-640/width,640/width])
        p[:,:2]+=319.5
        groups.setdefault(source["part"],[]).append(p[[tuple(t.vertices) for t in mesh.loop_triangles]])
        obj.to_mesh_clear()
    np.savez(out/(name+".npz"),**{k:np.concatenate(v) for k,v in groups.items()})


def export_model(name,focus,width,yaw,elevation):
    path=out/(name+".glb")
    # Group metal, glass and enamel by material. Bake soft ambient occlusion
    # into vertex colours so the example needs no external textures or lights.
    graph=bpy.context.evaluated_depsgraph_get()
    groups={}
    verts=[]
    faces=[]
    for source in scene.objects:
        if source.type not in {"MESH","CURVE"}: continue
        obj=source.evaluated_get(graph)
        mesh=obj.to_mesh()
        mesh.calc_loop_triangles()
        mat=mesh.materials[0]
        slot=groups.setdefault((source["part"],mat),{"indices":[],"positions":[],"normals":[]})
        offset=len(verts)
        matrix=Matrix.Rotation(radians(-90),4,"X")@obj.matrix_world
        m=matrix.to_3x3()
        world=[matrix@v.co for v in mesh.vertices]
        verts.extend(world)
        table={}
        for tri in mesh.loop_triangles:
            faces.append([i+offset for i in tri.vertices])
            for i,loop in zip(tri.vertices,tri.loops):
                n=(m@mesh.corner_normals[loop].vector).normalized()
                k=(i,*[round(c,4) for c in n])
                if k not in table:
                    table[k]=len(slot["positions"])
                    slot["positions"].append(world[i])
                    slot["normals"].append(n)
                slot["indices"].append(table[k])
        obj.to_mesh_clear()
    tree=BVHTree.FromPolygons(verts,faces,all_triangles=True)
    samples=18
    dirs=[]
    for i in range(samples):
        a=i*2.39996323
        r=((i+.5)/samples)**.5
        dirs.append(Vector((r*cos(a),r*sin(a),(1-r*r)**.5)))
    def ao(p,n):
        rotate=Vector((0,0,1)).rotation_difference(n)
        value=0
        start=p+n*.002
        for ray in dirs:
            d=tree.ray_cast(start,rotate@ray,.61)[-1]
            if d is not None: value+=1-(d/.61)**.64
        return int(255*max(.25,(1-.95*value/samples)**1.6))
    data=bytearray()
    views=[]
    accessors=[]
    materials=[]
    primitives=[]
    def attribute(array,kind,ctype,normalized=False):
        a=np.array(array,dtype={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[ctype])
        idx=len(accessors)
        row=dict(bufferView=idx,componentType=ctype,count=len(a),type=kind)
        if kind=="VEC3":
            row.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
        if normalized: row["normalized"]=True
        raw=a.tobytes()
        views.append(dict(buffer=0,byteOffset=len(data),byteLength=len(raw),target=34963 if kind=="SCALAR" else 34962))
        data.extend(raw)
        data.extend(bytes(-len(data)%4))
        accessors.append(row)
        return idx
    labels=list(dict.fromkeys(label for label,_ in groups))
    nodes=[]
    meshes=[]
    parts=[]
    mat4=Matrix.Rotation(math.atan2(elevation,8),3,"X")@Matrix.Rotation(radians(-yaw),3,"Y")
    inv=np.array(mat4)
    pivots={}
    for i,label in enumerate(labels):
        positions=np.vstack([np.array(g["positions"]) for (part,mat),g in groups.items() if part==label])
        pivots[label]=.5*(positions.min(0)+positions.max(0))
        pos=((pivots[label]-[0,focus,0])@inv.T/width).tolist()
        nodes.append(dict(name=label,mesh=i,translation=pos,extras={"partIndex":i}))
        meshes.append(dict(name=label,primitives=[]))
        parts.append(dict(name=label,triangles=0,category="Sample"))
    for (label,mat),g in groups.items():
        albedo=list(mat.diffuse_color)
        m=dict(name=mat.name,pbrMetallicRoughness=dict(baseColorFactor=albedo,
               roughnessFactor=mat.roughness,metallicFactor=mat.metallic))
        if mat["glow"]:
            m["emissiveFactor"]=albedo[:3]
        colour=[]
        for p,n in zip(g["positions"],g["normals"]):
            c=ao(p,n)
            colour.append([c,c,c,255])
        position=((np.array(g["positions"])-pivots[label])@inv.T/width).tolist()
        attrs={"POSITION":attribute(position,"VEC3",5126),
               "NORMAL":attribute(np.array(g["normals"])@inv.T,"VEC3",5126),
               "COLOR_0":attribute(colour,"VEC4",5121,True)}
        indices=attribute(g["indices"],"SCALAR",5123 if len(position)<65535 else 5125)
        i=labels.index(label)
        meshes[i]["primitives"].append(dict(attributes=attrs,indices=indices,material=len(materials)))
        parts[i]["triangles"]+=len(g["indices"])//3
        materials.append(m)
    cameras=[dict(angle=a,x=0,y=0,size=640,width=640,height=640) for a in (0,90,180,-90)]
    extras=dict(creator="zhone",title=name.title(),method="source",triangles=len(faces),parts=parts,views=cameras)
    gltf=dict(asset=dict(version="2.0",extras=extras),
              scene=0,scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,
              meshes=meshes,materials=materials,
              accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(data))])
    meta=json.dumps(gltf,separators=(",",":")).encode()
    meta+=b" "*(-len(meta)%4)
    path.write_bytes(struct.pack("<4sIII4s",b"glTF",2,28+len(meta)+len(data),len(meta),b"JSON")+meta+
                     struct.pack("<I4s",len(data),b"BIN\x00")+data)
    Path(str(path)+".credit.txt").write_text("Creator: zhone\n")
    print(name,len(verts),"vertices",len(faces),"triangles",len(data),"bytes")


if __name__=="__main__":
    for name,fn,z,width,angle,el in [("pico",robot,2.36,5.20,7,.50),("orbit",rocket,1.66,3.69,16,1.4),
            ("sprout",sprout,1.52,3.39,-9,1.03),("button",mushroom,1.46,3.32,10,1.4),("mika",cat,1.54,3.45,-11,1.15)]:
        fn()
        if "--extra-only" not in sys.argv:
            export_model(name,z,width,angle,el)
        if "--mesh-only" not in sys.argv:
            render(name,z,width,angle,el,True)
