"""Import the supplied Sonic M.U.G.E.N pack for the gallery and battle."""

import argparse
from pathlib import Path
import runpy
import shutil
import struct

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "assets/art/Sonic"
SOURCE = ROOT / "assets/source/Sonic"
AUDIO = ROOT / "assets/audio/Sonic"
BATTLE = {0: "idle", 130: "guard", 181: "victory", 200: "attack", 201: "attackFollowUp", 4100: "spindash",
          3900: "superSonic", 6802: "superSpark", 5000: "hurt", 5150: "ko"}
NAMES = {0: "Idle", 130: "Guard", 200: "Basic strike", 201: "Basic strike follow-up", 4100: "Sudden Spindash",
         3000: "Sonic Rush", 3001: "Sonic Rush follow-through", 3050: "Power Boost",
         3051: "Power Boost tornado", 3900: "Super Sonic", 5000: "Hurt", 5150: "Knockout"}
shared = runpy.run_path(str(ROOT / "scripts/export-ichigo-gallery.py"))


def classify(action, comment, current_form, line):
    form = "super" if 3900 <= action < 4000 else "base"
    return form, form, NAMES.get(action, comment or f"Action {action}")


def export_sounds():
    data = (AUDIO / "Sonic.snd").read_bytes()
    count, offset = struct.unpack_from("<II", data, 16)
    sounds = {(200, 0): "attack-voice", (5, 1): "hit", (5, 3): "spin-hit", (5, 6): "rush-hit",
              (400, 2): "spin-release", (5, 2): "follow-up-hit", (5, 4): "super-hit",
              (0, 3): "boost-swing", (3900, 2): "super-voice", (3901, 1): "super-release"}
    output = AUDIO / "battle"
    output.mkdir(parents=True, exist_ok=True)
    for _ in range(count):
        next_offset, size, group, item = struct.unpack_from("<IIII", data, offset)
        if (name := sounds.get((group, item))) is not None:
            (output / f"{name}.wav").write_bytes(data[offset + 16:offset + 16 + size])
        offset = next_offset


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack", nargs="?", type=Path)
    pack = parser.parse_args().pack
    if pack:
        for path in pack.rglob("*"):
            if not path.is_file() or path.name == ".DS_Store":
                continue
            suffix = path.suffix.lower()
            root = AUDIO if suffix == ".snd" else ART / "source" if suffix in {".sff", ".act", ".png"} else SOURCE
            destination = root / path.relative_to(pack)
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, destination)

    gallery = ART / "animations"
    clips = [clip for clip in shared["read_actions"](SOURCE / "Sonic.air", classify) if clip["frames"]]
    keys = {frame[0] for clip in clips for frame in clip["frames"]}
    with (ART / "source/Sonic.sff").open("rb") as archive:
        sprites, missing, _ = shared["export_sprites"](archive, keys, gallery)
    forms = {"base": "Sonic", "super": "Super Sonic"}
    catalog = {"forms": forms, "sprites": sprites, "missing": missing}
    catalog.update({form: [clip for clip in clips if clip["form"] == form] for form in forms})
    shared["write_data"](gallery / "catalog.js", "const sonicAnimationCatalog = ", catalog)
    actions = {}
    for action, name in BATTLE.items():
        clip = next(item for item in clips if item["id"] == action)
        actions[name] = [[sprites[key], dx, dy, ticks, flip]
                         for key, dx, dy, ticks, flip, *_ in clip["frames"] if key in sprites]
    shared["write_data"](ART / "sonic-battle-art.js", "const sonicBattleArt = ", actions)
    path, _, _, axis_x, axis_y = actions["idle"][0][0]
    portrait = Image.open(gallery / path).convert("RGBA")
    portrait.crop((axis_x - 18, axis_y - 60, axis_x + 18, axis_y - 24)).save(ART / "turn-portrait.png")
    export_sounds()
    print(f"Sonic gallery: {len(clips)} clips, {len(sprites)} sprites, {len(missing)} missing source references")


if __name__ == "__main__":
    main()
