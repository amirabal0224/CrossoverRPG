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
BATTLE_ACTIONS = {0: "idle", 130: "guard", 180: "victory", 200: "attack", 1700: "waterSlash",
                  1200: "bullWindup", 1201: "bullLeap", 1202: "bullLanding",
                  3000: "meteorite", 10000: "blackTransform", 2000: "blackIdle",
                  11901: "blackThrustForm", 10005: "blackRevert", 5000: "hurt", 5150: "ko"}
BATTLE_EFFECTS = {
    (7219, 1): "waterSlashRelease", (7016, 1): "swordContact",
    (7410, 1): "meteoriteFlare", (7405, 1): "meteoriteAura", (3003, 1): "meteoriteWisps",
    (3017, 1): "meteoriteEnergy", (7014, 1): "meteoriteShockwave", (8240, 1): "meteoriteCracks",
    (8261, 1): "meteoriteRocks", (8262, 2): "meteoriteDebris",
    (7051, 1): "meteoriteBolt", (7350, 1): "meteoriteExplosion",
    (12012, 1): "meteoritePortrait", (12089, 1): "meteoritePortraitStreaks",
    (551, 1): "blackWind", (1250, 1): "blackLightning", (1460, 1): "blackSlashArc",
    (8230, 1): "blackDust", (1080, 1): "blackRevertEffect",
}
MOVE_NAMES = {0: "Standing idle", 130: "Standing guard", 200: "Basic sword attack",
              1100: "Black Strong", 1200: "Bull Thrush · Wind-up", 1201: "Bull Thrush · Leap",
              1202: "Bull Thrush · Landing", 5000: "Standing hit reaction", 5150: "Knockout"}
SOUNDS = {(0, 41): "attack-voice", (5, 47): "attack-swing", (1, 25): "attack-hit",
          (0, 64): "bull-thrush-voice", (1, 27): "bull-thrush-hit",
          (950, 2): "meteorite-charge", (0, 9): "meteorite-voice", (6, 9): "meteorite-rush",
          (1, 33): "meteorite-hit", (7, 1): "meteorite-impact", (2, 2): "black-transform", (2, 1): "black-revert"}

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
                if name == "meteorite-voice":
                    # The named callout follows the intro and a pause in S0,9.
                    rate = clip.getframerate()
                    start = round(6.16 * rate)
                    end = round(9.49 * rate)
                    clip.setpos(start)
                    line = io.BytesIO()
                    with wave.open(line, "wb") as isolated:
                        isolated.setparams(clip.getparams())
                        isolated.writeframes(clip.readframes(end - start))
                    sample = line.getvalue()
            (dest / f"{name}.wav").write_bytes(sample)
        offset = next_offset
    if missing:
        raise ValueError(f"Missing sounds: {missing}")


def export_meteorite_palette(sprite, frame_index):
    path, *geometry = sprite
    png = (GALLERY / path).read_bytes()
    start = png.index(b"PLTE") - 4
    size = struct.unpack_from(">I", png, start)[0]
    palette = bytearray()
    brightness = []
    for red, green, blue in struct.iter_unpack("3B", png[start + 8:start + 8 + size]):
        light = (red * 54 + green * 183 + blue * 19) / (255 * 256)
        # Keep the smoke dark and give even the hottest flame a scarlet core.
        palette.extend((round(240 * light), round(40 * light ** 2), round(30 * light ** 2)))
        brightness.append(light)

    alpha_start = png.index(b"tRNS", start + size + 12) - 4
    alpha_size = struct.unpack_from(">I", png, alpha_start)[0]
    source_alpha = png[alpha_start + 8:alpha_start + 8 + alpha_size]
    # Give the fire a solid core and feather its dark fringe. Later smoke
    # restores the original alpha so it can drift in front of the target.
    smoke = min(1, max(0, (frame_index - 7) / 5))
    alpha = bytes(round(value * (smoke + (1 - smoke) * min(1, light * 4.5)))
                  for value, light in zip(source_alpha, brightness))
    chunk = shared["png_chunk"]
    output = ART / "battle-effects/meteorite" / Path(path).name
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(png[:start] + chunk(b"PLTE", palette)
                       + png[start + size + 12:alpha_start] + chunk(b"tRNS", alpha)
                       + png[alpha_start + alpha_size + 12:])
    return ["../" + output.relative_to(ART).as_posix(), *geometry]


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
    export_battle_art(clips, sprites)
    print(f"{len(clips)} clips, {images} unique PNGs, {len(missing)} missing source references")


def export_battle_art(clips, sprites):
    actions = {}
    battle_clips = {(action, 1): name for action, name in BATTLE_ACTIONS.items()} | BATTLE_EFFECTS
    for (action, variant), name in battle_clips.items():
        clip = next(clip for clip in clips if (clip["id"], clip["variant"]) == (action, variant))
        actions[name] = [[sprites[key], x, y, ticks, flip] for key, x, y, ticks, flip, *_ in clip["frames"]]
    for index, frame in enumerate(actions["meteoriteExplosion"]):
        frame[0] = export_meteorite_palette(frame[0], index)
    actions["meteoritePortraitStreaks"] = actions["meteoritePortraitStreaks"][::4]
    shared["write_data"](ART / "asta-battle-art.js", "const astaBattleArt = ", actions)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, nargs="?", help="Import a supplied Asta pack before exporting")
    args = parser.parse_args()
    if args.folder:
        import_source(args.folder)
    export_animations()
    export_audio()
