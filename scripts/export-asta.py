"""Import the supplied Asta pack and build its animation catalog and battle assets."""

import argparse
import io
from pathlib import Path
import runpy
import shutil
import struct
import tempfile
import wave


ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "assets/art/Asta"
SOURCE = ROOT / "assets/source/Asta"
AUDIO = ROOT / "assets/audio/Asta"
GALLERY = ART / "animations"
FORMS = {
    "base": "Base",
    "black": "Black Form",
    "divider": "Black Divider",
    "union": "Devil Union",
    "shared": "Shared effects and helpers",
}
TRANSFORMS = {
    10000: "black", 10002: "divider", 10003: "divider", 10005: "divider",
    10006: "union", 10007: "union",
}
BATTLE_ACTIONS = {0: "idle", 130: "guard", 200: "attack", 1100: "skill", 3000: "meteorite",
                  3002: "meteoriteRecovery", 5000: "hurt", 5150: "ko"}
BATTLE_EFFECTS = {
    (7512, 1): "slash", (7519, 1): "skillSlash",
    (7410, 1): "meteoriteFlare", (7405, 1): "meteoriteAura", (3003, 1): "meteoriteWisps",
    (3017, 1): "meteoriteEnergy", (7014, 1): "meteoriteShockwave", (8240, 1): "meteoriteCracks",
    (8261, 1): "meteoriteRocks", (8262, 2): "meteoriteDebris",
    (7051, 1): "meteoriteBolt", (7350, 1): "meteoriteExplosion",
}
MOVE_NAMES = {0: "Standing idle", 130: "Standing guard", 200: "Basic sword attack",
              1100: "Black Strong", 5000: "Standing hit reaction", 5150: "Knockout"}
SOUNDS = {(0, 41): "attack-voice", (5, 47): "attack-swing", (1, 25): "attack-hit",
          (0, 59): "black-strong-voice", (5, 48): "black-strong-swing", (1, 29): "black-strong-hit",
          (0, 76): "meteorite-charge", (0, 202): "meteorite-voice", (6, 9): "meteorite-rush",
          (1, 33): "meteorite-hit", (7, 1): "meteorite-impact"}

shared = runpy.run_path(str(ROOT / "scripts/export-ichigo-gallery.py"))


def classify(action, comment, current_form, line):
    # These blocks follow the boundaries in the supplied Asta.air, including
    # the later Black Divider idle and guard section after its attacks.
    if action in TRANSFORMS:
        form = TRANSFORMS[action]
        return current_form, form, FORMS[form] + " transformation"
    if 3179 <= line < 6331:
        form = "black"
    elif 7908 <= line < 9005:
        form = "divider"
    elif line >= 9005:
        form = "union"
    elif line >= 6331 or action >= 7000:
        form = "shared"
    else:
        form = "base"
    title = MOVE_NAMES.get(action) if form == "base" else None
    return current_form, form, title or comment or f"Action {action}"


def import_source(folder):
    for directory in (SOURCE, ART / "source", AUDIO):
        directory.mkdir(parents=True, exist_ok=True)
    for source in folder.iterdir():
        if source.suffix.lower() in {".air", ".cns", ".cmd", ".def", ".txt"}:
            shutil.copyfile(source, SOURCE / source.name)
        elif source.suffix.lower() == ".act":
            shutil.copyfile(source, ART / "source" / source.name)
        elif source.suffix.lower() == ".snd":
            shutil.copyfile(source, AUDIO / source.name)
    with (folder / "Asta.sff").open("rb") as source:
        for part in ("001", "002"):
            data = source.read(48 * 1024 * 1024)
            (ART / "source" / f"Asta.sff.{part}").write_bytes(data)
        if source.read(1):
            raise ValueError("Asta.sff exceeds its two-part storage layout")


def export_audio():
    data = (AUDIO / "Asta.snd").read_bytes()
    if not data.startswith(b"ElecbyteSnd\0"):
        raise ValueError("Expected an SND archive")
    count, offset = struct.unpack_from("<II", data, 16)
    missing = dict(SOUNDS)
    dest = AUDIO / "battle"
    dest.mkdir(parents=True, exist_ok=True)
    for _ in range(count):
        next_offset, size, group, index = struct.unpack_from("<IIII", data, offset)
        if name := missing.pop((group, index), None):
            sample = data[offset + 16:offset + 16 + size]
            with wave.open(io.BytesIO(sample)) as clip:
                if not clip.getnframes():
                    raise ValueError(f"Empty sound sample: {name}")
            (dest / f"{name}.wav").write_bytes(sample)
        offset = next_offset
    if missing:
        raise ValueError(f"Missing sounds: {missing}")


def export_animations():
    clips = [clip for clip in shared["read_actions"](SOURCE / "Asta.air", classify) if clip["frames"]]
    keys = {frame[0] for clip in clips for frame in clip["frames"]}
    with tempfile.TemporaryFile() as archive:
        for part in ("001", "002"):
            with (ART / "source" / f"Asta.sff.{part}").open("rb") as source:
                shutil.copyfileobj(source, archive)
        sprites, missing, images = shared["export_sprites"](archive, keys, GALLERY)

    catalog = {"forms": FORMS, "sprites": sprites, "missing": missing}
    catalog.update({form: [clip for clip in clips if clip["form"] == form] for form in FORMS})
    shared["write_data"](GALLERY / "catalog.js", "const astaAnimationCatalog = ", catalog)

    actions = {}
    battle_clips = {(action, 1): name for action, name in BATTLE_ACTIONS.items()} | BATTLE_EFFECTS
    for (action, variant), name in battle_clips.items():
        clip = next(clip for clip in clips if (clip["id"], clip["variant"]) == (action, variant))
        actions[name] = [[sprites[key], x, y, ticks, flip] for key, x, y, ticks, flip, *_ in clip["frames"]]
    shared["write_data"](ART / "asta-battle-art.js", "const astaBattleArt = ", actions)
    print(f"{len(clips)} clips, {images} unique PNGs, {len(missing)} missing source references")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, nargs="?", help="Import a supplied Asta pack before exporting")
    args = parser.parse_args()
    if args.folder:
        import_source(args.folder)
    export_animations()
    export_audio()
