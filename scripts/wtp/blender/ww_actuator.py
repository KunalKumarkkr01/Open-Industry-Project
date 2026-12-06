# The WTP-3 works' pneumatic valve actuator: a double-acting rack-and-pinion actuator in anodised extruded aluminium,
# its black end caps with their cap screws, the pinion boss on top (the position indicator stands on it, drawn by the
# rig), the NAMUR solenoid valve with its coil and DIN plug on the front, and the drive shaft's boss underneath.
# Modelled from scratch (our own work), metres, body length along +X, the solenoid on the front (+Z in glTF).
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python scripts/wtp/blender/ww_actuator.py -- <out.glb>
#
# The origin is the body's centre: wwEquipment.js places it at the actuator's centre above each valve.
import sys
import bpy
import bmesh

out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)

# body: 0.22 long, 0.10 deep, 0.10 tall (Blender Z up; glTF +Z front = Blender -Y)
L, D, H = 0.22, 0.10, 0.10
CAP = 0.016


def material(name, rgb, metal, rough):
    """A glTF-friendly principled material. In: name, linear rgb, metallic, roughness. Out: the material."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*rgb, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    return m


ALU = material('actuatorAnodised', (0.62, 0.64, 0.67), 0.75, 0.38)
BLACK = material('actuatorCap', (0.018, 0.018, 0.02), 0.1, 0.55)
STEEL = material('actuatorScrew', (0.7, 0.7, 0.68), 0.9, 0.3)
COIL = material('actuatorCoil', (0.025, 0.025, 0.03), 0.0, 0.45)
BLUE = material('actuatorSolenoid', (0.03, 0.12, 0.42), 0.3, 0.4)


def box(name, size, loc, mat, bevel=0.0):
    """A box, optionally bevelled. In: name, (x, y, z) size, centre, material, bevel width. Out: the object."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.append(mat)
    return o


def cyl(name, r, h, loc, mat, rot=(0, 0, 0), verts=24):
    """A cylinder. In: name, radius, depth, centre, material, rotation (rad), vertex count. Out: the object."""
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(mat)
    return o


def cut(target, cutter):
    """Subtract cutter from target and delete the cutter. In: two objects. Out: nothing."""
    mod = target.modifiers.new('cut', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.object = cutter
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


parts = []
body = box('body', (L - 2 * CAP, D, H), (0, 0, 0), ALU, 0.006)
# the extrusion's profile grooves along the top and both faces, and the NAMUR air-port pad on the front
for z in (H * 0.3, -H * 0.3):
    for y in (D / 2, -D / 2):
        g = box('groove', (L, 0.008, 0.006), (0, y, z), ALU)
        cut(body, g)
g = box('grooveTop', (L, D * 0.5, 0.008), (0, 0, H / 2), ALU)
cut(body, g)
parts.append(body)
# end caps, each with four cap screws
for s in (-1, 1):
    x = s * (L / 2 - CAP / 2)
    parts.append(box(f'cap{s}', (CAP, D + 0.006, H + 0.006), (x, 0, 0), BLACK, 0.004))
    for y in (-1, 1):
        for z in (-1, 1):
            parts.append(cyl(f'screw{s}{y}{z}', 0.0045, 0.004, (x + s * (CAP / 2 + 0.001), y * D * 0.36, z * H * 0.36), STEEL, (0, 1.5708, 0), 12))
# the pinion boss on top (the indicator's seat) and the shaft boss underneath
parts.append(cyl('pinionTop', 0.018, 0.012, (0, 0, H / 2 + 0.006), ALU, verts=28))
parts.append(cyl('pinionTop2', 0.011, 0.01, (0, 0, H / 2 + 0.017), STEEL, verts=6))
parts.append(cyl('shaftBoss', 0.022, 0.012, (0, 0, -H / 2 - 0.006), ALU, verts=28))
# the NAMUR solenoid on the front face (Blender -Y): its block, the coil standing up, the DIN plug and the exhaust
fy = -D / 2
parts.append(box('namur', (0.05, 0.022, 0.045), (0.035, fy - 0.011, 0.0), BLUE, 0.003))
parts.append(cyl('coil', 0.016, 0.042, (0.035, fy - 0.03, 0.03), COIL, verts=20))
parts.append(box('din', (0.03, 0.026, 0.028), (0.035, fy - 0.03, 0.062), COIL, 0.003))
parts.append(cyl('gland', 0.006, 0.014, (0.035, fy - 0.03, 0.082), COIL, verts=12))
parts.append(cyl('exhaust', 0.006, 0.016, (0.035 + 0.032, fy - 0.011, 0.0), STEEL, (0, 1.5708, 0), 12))
parts.append(cyl('airIn', 0.005, 0.02, (0.012, fy - 0.03, -0.012), STEEL, (1.5708, 0, 0), 12))

bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body.name = 'wwActuator'
bpy.ops.object.shade_auto_smooth(angle=0.6) if hasattr(bpy.ops.object, 'shade_auto_smooth') else None
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_yup=True, export_apply=True)
print('wrote', out, len(body.data.polygons), 'faces')
