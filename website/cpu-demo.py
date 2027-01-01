"""Generate a sprite-based Ion Wake scene for the software player."""
import json
import math
import shutil
from copy import deepcopy
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = root / "examples/13. Ion Wake"
out = root / "build/ion-cpu"
out.mkdir(parents=True, exist_ok=True)
for name in ("Scenes", "Resources", "Modules"):
    (out / name).mkdir(exist_ok=True)
shutil.copyfile(source / "project.heme", out / "project.heme")
scene_path = "Scenes/1-b.hescene"
library_path = "Resources/library-b.json"
scene = json.loads((source / scene_path).read_text())
library = json.loads((source / library_path).read_text())
resources = {item["kind"]: item["data"] for item in library["resources"]}
cells = scene["cells"]
textures = json.loads(resources["heme.texture2d"]["data"])
scripts = json.loads(resources["heme.scripts"]["data"])
scene["scene_links"] = []
resources["heme.shader"]["data"] = '{"assets":[],"parameters":[]}'
library["cells"][1]["cell"]["integers"][1] = 0

# Reuse the same simulation and emitter triggers. Convert shader uniforms to
# screen positions, hiding expired shots and moving drones after the burst.
lua = scripts[0]["source"]
for old, new in [
    ('emit("bx"..j,b.x)', 'emit("bx"..j,b.flying==1 and b.x or -1000)'),
    ('emit("x"..i,e.x)', 'emit("x"..i,e.f>0.02 and -1000 or e.x)'),
    ('emit("dirX",u) emit("dirY",v)', 'emit("dirX",x+18*u) emit("dirY",y+18*v)'),
    ('emit("age",clock)', 'emit("age",clock<0.65 and clock*15 or 0)'),
    ('emit("charge",chain/needed)', 'emit("charge",chain)'),
    ('emit("shipX",x)', 'emit("shipX",play==0 and -1000 or x)'),
    ('emit("dirX",x+18*u)', 'emit("dirX",play==0 and -1000 or x+18*u)'),
]:
    assert old in lua
    lua = lua.replace(old, new)
scripts[0]["source"] = lua
resources["heme.scripts"]["data"] = json.dumps(scripts)

def texture(name, size, rgb, distance):
    index = len(cells)
    image = deepcopy(library["cells"][0])
    image["index"] = index
    image["cell"]["integers"][:4] = [size, size, 0, len(library["texels"])]
    for y in range(size):
        for x in range(size):
            d = abs(distance(abs(x-size/2+0.5), abs(y-size/2+0.5)))
            alpha = min(1, max(0, 1.45-d) + 0.46*math.exp(-d/3))
            library["texels"].append(int.from_bytes(bytes((*rgb, round(255*alpha))), "little"))
    cells.append(deepcopy(cells[3]))
    library["cells"].append(image)
    textures.append(dict(name=name, cell=index))
    return index

def bind(node, key, prop, member=None):
    def field(i, name, axis=None):
        return dict(node=i, property=name, member=axis, name=False)
    scene["bindings"].append(dict(source=field(8,key), target=field(node,prop,member)))

template = next(n for n in scene["nodes"] if n["id"] == 3)
edge = next(e for e in scene["edges"] if e["source"]["node"] == 3)
def sprite(name, image, x, y, scale=None):
    index = len(cells)
    node = index + 100
    scene["nodes"].append(dict(template,id=node,cell=index,name=name,kind="heme.sprite2d",label="Sprite2D"))
    data = deepcopy(cells[5])
    data["integers"][2:6] = [image, 2**64-1, index+1, 0]
    data["integers"][15] = 0
    data["numbers"][5:] = [0.5,0.5]+[0]*9
    cells.extend([data,deepcopy(cells[4])])
    scene["edges"].insert(scene["edges"].index(edge)+1,dict(edge,source=dict(edge["source"], node=node, port="sprite")))
    bind(node,x,"position","x")
    bind(node,y,"position","y")
    if scale:
        bind(node,scale,"scale")

cyan = (50,250,255)
sprite("Pilot",texture("Pilot",36,cyan,lambda x,y: math.hypot(x,y)-10),"shipX","shipY")
dot = texture("Bolt",14,cyan,lambda x,y: max(0,math.hypot(x,y)-2))
sprite("Sight",dot,"dirX","dirY")
for i in range(1,11):
    sprite(f"Bolt {i}",dot,f"bx{i}",f"by{i}")
drones = [
    texture("Dart",36,(255,30,100),lambda x,y:x+y-12),
    texture("Kite",36,(188,100,255),lambda x,y:max(x,y)-9),
    texture("Spark",36,(255,167,42),lambda x,y:math.hypot(x,y)-8),
]
for i in range(1,13):
    sprite(f"Drone {i}",drones[(i-1)%3],f"x{i}",f"y{i}")
sprite("Pulse",texture("Ring",96,cyan,lambda x,y:math.hypot(x,y)-45),"pulseX","pulseY","age")
scene["nodes"].remove(template)
scene["edges"].remove(edge)
for node, text, x, key in [(23,"CHARGE {value}/5",478,"charge"),(20,"HULL {value}",400,"hull")]:
    label = next(n for n in scene["nodes"] if n["id"] == node)
    data = cells[label["cell"]]
    data["numbers"][0] = x
    data["integers"][14] = len(text)
    data["bytes"] = list(text.encode().ljust(len(data["bytes"]),b"\0"))
    scene["bindings"] = [b for b in scene["bindings"] if b["target"]["node"] != node]
    bind(node,key,"Value")
resources["heme.texture2d"]["data"] = json.dumps(textures)
for path, data in [(scene_path,scene),(library_path,library)]:
    (out / path).write_text(json.dumps(data,separators=(",",":")))
