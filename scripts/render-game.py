"""blender -b -t 4 -P scripts/render-game.py [-- nome ...]"""
import math
import os
import sys
import bpy as b
from mathutils import Vector

out = os.path.realpath(os.path.join(os.path.dirname(__file__), "../src/assets/game"))
os.makedirs(out, exist_ok=True)
scene = b.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 44
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.quality = 95
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.world.color = (.46, .5, .72)
scene.world.use_nodes = False
b.ops.object.select_all(action="SELECT")
b.ops.object.delete()
b.ops.object.camera_add(location=(0, -12, 0), rotation=(math.pi/2, 0, 0))
scene.camera = b.context.object
scene.camera.data.type = "ORTHO"
for pos, size, energy, color in [
        ((-3,-5,5),4,550,(1,.88,.77)), ((4,-3,1),3,260,(.64,.8,1)),
        ((1,2,3),3,700,(1,.85,.72)), ((-4,1,-1),2,190,(.53,.51,1))]:
    b.ops.object.light_add(type="AREA", location=pos)
    lamp = b.context.object
    lamp.data.shape = "DISK"
    lamp.data.size, lamp.data.energy, lamp.data.color = size, energy, color
    lamp.rotation_euler = (-Vector(pos)).to_track_quat("-Z","Y").to_euler()

def mat(hexval, metal=.12, rough=.26):
    m = b.data.materials.new(hexval)
    m.use_nodes = True
    node = m.node_tree.nodes["Principled BSDF"]
    node.inputs["Base Color"].default_value = (*[(n/255)**2.2 for n in bytes.fromhex(hexval)], 1)
    node.inputs["Metallic"].default_value = metal
    node.inputs["Roughness"].default_value = rough
    node.inputs["Coat Weight"].default_value = .24
    return m

gold, amber, cream = mat("ffb331",.72), mat("c96814",.4), mat("ffe9c0")
navy, ink, ruby = mat("164490"), mat("211947"), mat("d41d49")
purple, lilac, pink = mat("6732dc"), mat("ba7cff"), mat("fb62c9")
teal, aqua, leather = mat("007c89"), mat("3ff1da"), mat("8c351d",.03,.43)
fur, nose, ear = mat("c57942",.01,.57), mat("975235",0,.49), mat("723327",0,.43)
root = None

def finish(m, bevel=0, smooth=True):
    o = b.context.object
    o.parent = root
    o.data.materials.append(m)
    if bevel:
        mod = o.modifiers.new("edge", "BEVEL")
        mod.width, mod.segments = bevel, 5
        mod.harden_normals = True
        o.modifiers.new("normal", "WEIGHTED_NORMAL")
    if smooth:
        for face in o.data.polygons:
            face.use_smooth = True
    return o

def box(loc, size, m, bevel=.04, angle=0):
    b.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = b.context.object
    obj.dimensions = size
    b.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.y = angle
    return finish(m,bevel,False)

def ball(loc, radii, m):
    b.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=28,location=loc)
    b.context.object.scale = radii
    return finish(m)

def disk(x,y,z,r,d,m,axis="y"):
    b.ops.mesh.primitive_cylinder_add(vertices=64,radius=r,depth=d,location=(x,y,z),
        rotation=(math.pi/2,0,0) if axis=="y" else (0,math.pi/2,0))
    return finish(m,min(d*.24,r*.18))

def shape(points, depth, m, y=0, bevel=.035):
    n = len(points)
    vs = [(x, y+offset, z) for offset in (-depth/2,depth/2) for x,z in points]
    faces = [list(range(n)), list(reversed(range(n,n*2)))] + [
        (i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    mesh = b.data.meshes.new("body")
    mesh.from_pydata(vs,[],faces)
    obj = b.data.objects.new("body",mesh)
    b.context.collection.objects.link(obj)
    b.context.view_layer.objects.active = obj
    b.ops.object.mode_set(mode="EDIT")
    b.ops.mesh.select_all(action="SELECT")
    b.ops.mesh.normals_make_consistent(inside=False)
    b.ops.object.mode_set(mode="OBJECT")
    return finish(m,bevel,False)

def star(x,y,z,r,m,n=4):
    shape([(x+math.sin(i*math.pi/n)*r*(.43 if i%2 else 1),
            z+math.cos(i*math.pi/n)*r*(.43 if i%2 else 1)) for i in range(n*2)],.06,m,y,.014)

def book():
    for s in [-1,1]:
        a = -.22*s
        box((s*.46,.14,-.06),(.98,.24,1.23),teal,.08,a)
        box((s*.452,-.02,.01),(.89,.23,1.14),cream,.07,a)
        for z in [.32,.09,-.14]:
            box((s*.46,-.145,z),(.54,.025,.047),amber if z==.32 else teal,.012,a)
    box((.67,-.17,-.36),(.16,.055,.49),ruby,.025,-.22)

def brain():
    for s in [-1,1]:
        ball((s*.37,0,.06),(.49,.49,.76),purple)
        for x,y,z,r in [(.32,-.04,.49,.33),(.59,-.07,.27,.32),(.67,0,-.08,.31),
                        (.46,-.06,-.36,.38),(.25,-.36,.34,.24),(.51,-.35,.02,.265),
                        (.24,-.41,-.18,.22),(.26,-.28,-.45,.19),(.31,.21,.12,.39)]:
            ball((s*x,y,z),(r*.99,r,r*1.08),lilac if x<.38 else purple)
        ball((s*.18,0,-.59),(.18,.17,.31),pink)
    star(.78,-.58,.68,.18,cream)

def guided():
    for y,w,h,d,m in [(.18,1.43,1.68,.14,purple),(0,1.33,1.56,.26,cream),(-.17,1.43,1.68,.14,navy)]:
        box((0,y,0),(w,d,h),m,.065)
    box((-.58,-.18,0),(.27,.32,1.7),teal,.115)
    for z in [.55,-.55]:
        box((-.58,-.18,z),(.285,.335,.084),gold,.04)
    disk(.09,-.25,.04,.46,.045,gold)
    disk(.09,-.29,.04,.392,.04,ink)
    star(.09,-.36,.04,.34,aqua)
    for x,z in [(.8,.68),(.8,-.39),(-.24,.61)]: star(x,-.35,z,.133,cream)

def case():
    box((0,0,.55),(.84,.24,.65),gold,.11)
    box((0,0,.57),(.55,.29,.32),ink,.06)
    box((0,0,-.12),(1.91,.65,1.31),leather,.18)
    box((0,-.32,.22),(1.9,.2,.68),mat("c16031",.1,.42),.095)
    for x in [-.61,.61]:
        box((x,-.41,-.12),(.16,.085,1.27),leather,.035)
        box((x,-.47,-.16),(.22,.08,.18),gold,.03)
    box((0,-.45,-.08),(.4,.12,.4),gold,.06)
    disk(0,-.522,-.08,.06,.035,ink)

def bolt():
    pts=[(.04,.98),(-.78,-.13),(-.17,-.13),(-.37,-.99),(.8,.17),(.21,.17),(.47,.98)]
    shape(pts,.35,amber,0,.06)
    shape([(x*.94,z*.94) for x,z in pts],.22,gold,-.18,.05)
    star(.73,-.17,.65,.195,cream)
    star(-.75,-.17,-.59,.14,gold)

def pen():
    box((-.32,0,-.44),(.93,.84,.77),navy,.2)
    disk(-.32,-.41,-.44,.22,.1,gold)
    star(-.32,-.48,-.44,.17,ink)
    box((-.32,0,.01),(.7,.66,.21),gold,.1)
    shape([(-.24,.07),(.05,.68),(.34,.94),(.92,1),(.89,.54),(.55,.06),(.25,.01),(.38,.17),(.06,.07)],.18,ruby)
    box((.23,-.12,.31),(.078,.08,1.5),gold,.036,.78)
    star(.9,-.14,-.39,.18,cream)

def scroll():
    box((0,0,0),(1.36,.19,1.54),cream,.08)
    for z in [.72,-.72]:
        disk(0,0,z,.17,1.66,cream,"x")
        for x in [-.82,.82]: disk(x,0,z,.185,.12,gold,"x")
    for z in [.31,.1,-.11]: box((-.09,-.1,z),(.91,.035,.062),leather,.017)
    for s in [-1,1]: box((.39+.12*s,-.3,-.64),(.2,.065,.62),ruby,.025,-s*.33)
    disk(.39,-.36,-.31,.37,.13,ruby)
    star(.39,-.49,-.31,.28,gold,5)

def medal():
    for s in [-1,1]: box((.25*s,0,.43),(.46,.15,1.04),purple,.06,-s*.42)
    disk(0,-.19,-.22,.74,.19,gold)
    disk(0,-.32,-.22,.61,.085,amber)
    star(0,-.45,-.22,.56,gold,5)

def head():
    # Mesma vista ortográfica do guarda-roupa vetorial, sem olhos e boca fixos.
    def at(x,y,z): return ((x-60)/40,y,(60-z)/40)
    box(at(56,0,43),(1.94,1.49,1.49),fur,.53)
    box(at(33,-.63,47),(.79,.57,.93),nose,.25)
    for x in [24.5,39]:
        ball(at(x,-.923,38),(.055,.027,.076),ear).rotation_euler.y = -.45 if x<30 else .45
    for x,z,r in [(60,31,.025),(56,34,.023),(62,37,.02)]:
        ball(at(x,-.743,z),(r,.01,r),nose)

def calendar():
    box((0,0,0),(1.77,.47,1.57),navy,.15)
    box((0,-.24,-.04),(1.70,.19,1.4),cream,.11)
    box((0,-.32,.47),(1.75,.13,.45),ruby,.065)
    for x in [-.48,.48]: box((x,-.36,.74),(.14,.21,.39),gold,.065)
    for x in [-.51,-.17,.17,.51]:
        for z in [0,-.35]: box((x,-.36,z),(.21,.08,.20),ruby if x==.17 else teal,.04)

def clock():
    disk(0,0,0,.85,.42,gold)
    disk(0,-.24,0,.71,.07,navy)
    for i in range(12):
        a=i*math.pi/6
        box((.59*math.sin(a),-.3,.59*math.cos(a)),(.047,.05,.12),cream,.012,a)
    box((0,-.33,.22),(.077,.05,.51),cream)
    box((.15,-.33,.08),(.36,.06,.08),aqua,.025,-.52)
    disk(0,-.4,0,.106,.1,gold)
    box((0,0,.92),(.38,.32,.21),gold,.05)
    box((.69,0,.64),(.29,.22,.17),ruby,.04,.8)

def scale():
    box((0,0,-.81),(1.16,.64,.2),navy,.09)
    box((0,0,-.68),(.87,.45,.11),gold)
    box((0,0,.02),(.14,.15,1.42),gold)
    box((0,0,.55),(1.69,.14,.12),gold)
    ball((0,0,.71),(.16,.16,.18),gold)
    for s in [-1,1]:
        for t in [-1,1]:
            box((s*.72+t*.13,0,.17),(.046,.047,.83),gold,.015,t*.33)
        ball((s*.72,0,-.21),(.37,.36,.16),gold)
        ball((s*.72,0,-.14),(.32,.31,.1),teal)

def hammer():
    disk(.04,0,.22,.105,1.83,leather,"x")
    for x in [.28,.79]: disk(x,0,.22,.145,.12,gold,"x")
    box((-.52,0,.21),(.55,.6,1.21),leather,.12)
    for z in [-.24,.66]: box((-.52,0,z),(.72,.75,.19),gold,.065)
    box((-.52,0,.22),(.59,.62,.22),gold)
    box((-.23,0,-.72),(1.37,1.05,.26),leather,.1)
    box((-.23,0,-.67),(1.4,1.07,.07),gold)

def folder():
    box((0,.21,0),(1.81,.135,1.3),amber,.06)
    box((-.52,.21,.63),(.77,.13,.28),gold,.06)
    for i in range(3):
        box((0,.1-i*.1,.05),(1.58,.09,1.22),cream,.04,.09*(i-1))
    box((0,-.24,-.19),(1.89,.21,1.08),gold,.09)
    box((.43,-.37,-.12),(.65,.08,.21),cream,.035)

def mug():
    b.ops.mesh.primitive_torus_add(major_radius=.33,minor_radius=.095,location=(.65,0,0),rotation=(math.pi/2,0,0))
    finish(gold)
    for z,r,d,m in [(0,.65,1.19,teal),(.57,.66,.09,gold),(.625,.54,.02,leather),(-.63,.87,.11,cream)]:
        b.ops.mesh.primitive_cylinder_add(vertices=64,radius=r,depth=d,location=(0,0,z))
        finish(m,min(.08,d*.2))
    star(0,-.65,0,.32,gold,5)

def lamp():
    box((0,.12,-.83),(1.19,.78,.19),gold,.09)
    box((-.17,.12,-.16),(.13,.11,1.47),gold,.05,-.34)
    ball((-.38,.11,.46),(.14,.12,.14),gold)
    box((-.04,.12,.67),(.96,.12,.13),gold,.05,-.46)
    ball((.46,0,.03),(.22,.22,.22),cream)
    b.ops.mesh.primitive_cone_add(vertices=48,radius1=.54,radius2=.18,depth=.7,location=(.46,0,.42))
    finish(teal,.065)

def body():
    ball((0,.07,-.63),(.82,.59,.65),fur)
    ball((0,-.16,-.8),(.56,.47,.4),cream)
    for s in [-1,1]:
        ball((s*.42,-.19,-1.19),(.35,.34,.17),nose)
        for i in [-1,0,1]: ball((s*.42+i*.12,-.48,-1.23),(.045,.032,.047),ear)

def paw():
    ball((-.79,0,-.71),(.207,.22,.373),fur).rotation_euler.y=.63
    for i in [-1,0,1]: ball((-.94+i*.073,-.15,-.934+i*.042),(.032,.043,.04),nose)

def ears():
    ball((-.125,.01,1.175),(.211,.151,.23),fur)
    ball((-.125,-.117,1.175),(.132,.056,.137),ear)

def texture(material):
    nodes=material.node_tree.nodes
    noise=nodes.new('ShaderNodeTexNoise')
    noise.inputs["Scale"].default_value=84
    bump=nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value=.35
    bump.inputs["Distance"].default_value=.026
    links=material.node_tree.links
    links.new(noise.outputs["Fac"],bump.inputs["Height"])
    links.new(bump.outputs["Normal"],nodes["Principled BSDF"].inputs["Normal"])
texture(fur)
texture(nose)

parts = {'capi', 'body', 'ear', 'paw'}
assets = dict(calendar=calendar, clock=clock, scale=scale, hammer=hammer, folder=folder, mug=mug,
              lamp=lamp, body=body, ear=ears, paw=paw, aprender=book, memorizar=brain, guiada=guided, casos=case, relampago=bolt, provar=pen, simulado=scroll, medal=medal, capi=head)
for name,model in assets.items():
    if "--" in sys.argv and name not in sys.argv[sys.argv.index("--")+1:]: continue
    root = b.data.objects.new(name,None)
    scene.collection.objects.link(root)
    model()
    if name not in parts: root.rotation_euler = (math.radians(-14),math.radians(-8),math.radians(-21))
    scene.camera.data.ortho_scale = 3.15 if name in parts else 2.45
    scene.render.resolution_x = scene.render.resolution_y = 640 if name in parts else 224
    scene.render.resolution_percentage = 100
    scene.render.filepath = os.path.join(out,name+".webp")
    b.ops.render.render(write_still=True)
    for obj in list(root.children)+[root]: b.data.objects.remove(obj,do_unlink=True)
