"""Rebuild the two example geometry textures without changing scene state."""
from pathlib import Path
import array
import json
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
project = json.loads((root / "project.heme").read_text())
suffix = "b" if project["alternate"] else "a"
library = root / "Resources" / f"library-{suffix}.json"
assets = json.loads(library.read_text())
textures = next(item for item in assets["resources"] if item["kind"] == "heme.texture2d")
indices = {item["name"]: item["cell"] for item in json.loads(textures["data"]["data"])}
cells = {item["index"]: item["cell"]["integers"] for item in assets["cells"]}

build = root / "build"
build.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(dir=build) as temp:
    generator = Path(temp) / "world"
    subprocess.run(["c++", "-std=c++17", "-O3", root / "geometry/world.cpp",
                    "-o", generator], check=True)
    subprocess.run([generator], cwd=temp, check=True)
    for name, file in [("Basin and pines", "terrain.bin"), ("Cedar boat", "hull.bin")]:
        w, h, _, offset = cells[indices[name]][:4]
        words = array.array("I", (Path(temp) / file).read_bytes())
        if len(words) != w*h or offset < 0 or offset+w*h > len(assets["texels"]):
            sys.exit(f"Unexpected texture layout for {name}")
        assets["texels"][offset:offset+w*h] = words
    output = Path(temp) / library.name
    output.write_text(json.dumps(assets, separators=(",", ":")) + "\n")
    output.replace(library)
