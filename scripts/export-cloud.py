"""Import Cloud NV sheets and export positioned frames for the gallery and battle."""

import argparse
import json
from pathlib import Path
from shutil import copy2

from PIL import Image, ImageChops, ImageDraw


ROOT = Path(__file__).resolve().parents[1] / "assets/art/Cloud Strife"
UNIT = "207003107"
PIXEL_ATLAS_WIDTH = 512
CLOUD_IDLE_EXPRESSION = (52, 18, 61, 25)
# The original head drops by one or two pixels as the idle weight shifts.
CLOUD_IDLE_FACE_Y = (0, 1, 2, 1)
PIXEL_DENSITY = 4 / 5
# Shared battle look: near-black outlines, cool cloth and steel, and warm highlights.
STEEL_RAMP = (
    (18, (15, 16, 23)), (35, (27, 30, 41)), (57, (46, 51, 64)),
    (82, (67, 73, 89)), (112, (96, 102, 118)), (147, (133, 140, 155)),
    (187, (177, 184, 196)), (222, (215, 221, 229)), (248, (246, 247, 245)),
)
# Sheet suffix, label, category, cell size, foot anchor and frame hold (60 Hz).
SHEETS = {
    "idle": ("Idle", "Movement and stances", 100, 75, 59, 65, 12),
    "move": ("Movement", "Movement and stances", 84, 73, 55, 66, 8),
    "jump": ("Jump", "Movement and stances", 84, 73, 55, 66, 8),
    "standby": ("Ready stance", "Guard and reactions", 96, 73, 62, 65, 12),
    "dying": ("Hurt", "Guard and reactions", 92, 49, 60, 44, 12),
    "dead": ("Knocked out", "Guard and reactions", 120, 33, 69, 27, 12),
    "atk": ("Sword combo", "Basic attacks", 251, 125, 130, 95, 4),
    "magic_standby": ("Casting stance", "Specials and other moves", 85, 73, 56, 65, 11),
    "magic_atk": ("Cast", "Specials and other moves", 93, 79, 63, 72, 10),
    "limit_atk": ("Limit attack", "Specials and other moves", 273, 157, 191, 123, 5),
    "win_before": ("Victory transition", "Movement and stances", 102, 112, 60, 104, 7),
    "win": ("Victory pose", "Movement and stances", 54, 77, 32, 72, 11),
}

# Trim the recurring idle flare from these action cells. Coordinates follow the
# cropped fighter and blade. Sparks, spell effects and the Limit Burst charge stay intact.
RECOVERY_BODY = [(0, 8), (36, 25), (43, 19), (43, 0), (61, 1), (65, 23),
                 (57, 34), (53, 45), (49, 52), (49, 59), (30, 59), (35, 49), (34, 36), (0, 23)]
ACTION_BODIES = {
    "atk:0": [(9, 7), (24, 5), (32, 13), (40, 0), (54, 5), (52, 25), (46, 38),
              (49, 53), (44, 62), (29, 61), (20, 42), (16, 27), (8, 20)],
    "atk:48": RECOVERY_BODY,
    "limit_atk:45": RECOVERY_BODY,
    "standby": [(0, 18), (32, 28), (33, 3), (51, 2), (63, 25), (59, 36),
                (65, 56), (58, 63), (26, 61), (28, 47), (34, 39), (8, 30), (0, 24)],
    "magic_standby": [(18, 5), (32, 0), (49, 16), (62, 31), (51, 35), (53, 54),
                      (46, 59), (35, 59), (27, 57), (0, 61), (0, 51), (24, 41), (24, 33), (13, 29)],
    "magic_atk": [(32, 0), (51, 0), (55, 21), (66, 34), (59, 40), (59, 59),
                  (52, 63), (33, 61), (29, 58), (0, 63), (0, 51), (32, 40), (33, 28), (15, 30), (12, 21)],
}


def separate_action_art(clip, key, image):
    outline = ACTION_BODIES.get(key, ACTION_BODIES.get(clip))
    if outline is None:
        return None
    mask = Image.new("L", image.size)
    ImageDraw.Draw(mask).polygon(outline, fill=255)
    clean = image.copy()
    pixels = clean.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, alpha = pixels[x, y]
            green_spell = clip.startswith("magic") and g > max(r, b) * 1.18
            stray_flare = y >= 49 and r > max(g, b) * 1.65 and g < 115
            if not green_spell and (not mask.getpixel((x, y)) or stray_flare):
                pixels[x, y] = (r, g, b, 0)
    return clean


def battle_palette(rgb):
    r, g, b = rgb
    lightness = (54 * r + 183 * g + 19 * b) / 256
    chroma = max(rgb) - min(rgb)
    if chroma <= 38 or (lightness < 100 and chroma <= 47):
        _, color = min(STEEL_RAMP, key=lambda tone: abs(tone[0] - lightness))
        return tuple(round(channel * .2 + ramp_channel * .8) for channel, ramp_channel in zip(rgb, color))
    if r > g > b and g >= 100 and r - g < 65:
        # Group Cloud's hair and skin highlights while keeping their existing hue.
        return tuple(min(255, round(channel / 12) * 12) for channel in rgb)
    return rgb


def sharpen_battle_pixels(image):
    size = tuple(max(1, round(length * PIXEL_DENSITY)) for length in image.size)
    pixels = image.resize(size, Image.Resampling.NEAREST)
    source = pixels.load()
    coverage = image.resize(size, Image.Resampling.BOX).load()
    result = Image.new("RGBA", size)
    output = result.load()
    for y in range(size[1]):
        for x in range(size[0]):
            r, g, b, alpha = source[x, y]
            if alpha < 160:
                # Keep the translucent fire and slash art on a small set of alpha levels.
                output[x, y] = (r, g, b, round(alpha / 32) * 32 if alpha >= 36 else 0)
                continue
            neighbors = [
                source[nx, ny]
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                if 0 <= nx < size[0] and 0 <= ny < size[1] and source[nx, ny][3] >= 160
            ]
            rgb = (r, g, b)
            if neighbors:
                rgb = tuple(min(255, max(0, round(value + .58 * (value - sum(samples) / len(samples)))))
                            for value, samples in zip(rgb, zip(*neighbors)))
            # Recover small color details inside the opaque sprite while keeping its crisp silhouette.
            if coverage[x, y][3] >= 245:
                rgb = tuple(round(sharp * .76 + detail * .24)
                            for sharp, detail in zip(rgb, coverage[x, y][:3]))
            output[x, y] = (*battle_palette(rgb), 255)

    padded = Image.new("RGBA", (size[0] + 2, size[1] + 2))
    padded.paste(result, (1, 1))
    mask = padded.getchannel("A").point(lambda alpha: 210 if alpha >= 224 else alpha // 4)
    outline_alpha = mask
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        outline_alpha = ImageChops.lighter(outline_alpha, ImageChops.offset(mask, dx, dy))
    outlined = Image.new("RGBA", padded.size, "#10111a")
    outlined.putalpha(outline_alpha)
    outlined.alpha_composite(padded)
    return outlined


def export_pixel_atlas(frames, destination):
    regions = {}
    x = y = row_height = 0
    for key, frame in frames.items():
        width, height = frame.size
        if x + width > PIXEL_ATLAS_WIDTH:
            x = 0
            y += row_height
            row_height = 0
        regions[key] = [x, y, width, height]
        x += width
        row_height = max(row_height, height)
    atlas = Image.new("RGBA", (PIXEL_ATLAS_WIDTH, y + row_height))
    for key, frame in frames.items():
        x, y, _, _ = regions[key]
        atlas.paste(frame, (x, y))
    atlas.save(destination)
    return regions


def export():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack", nargs="?", type=Path, default=ROOT / "source")
    pack = parser.parse_args().pack
    source = ROOT / "source"
    gallery = ROOT / "animations"
    source.mkdir(parents=True, exist_ok=True)
    sprites = {}
    battle_pixels = {}
    action_art = {}
    clips = []
    for suffix, (title, category, width, height, ax, ay, ticks) in SHEETS.items():
        name = f"unit_{suffix}_{UNIT}.png"
        if pack.resolve() != source.resolve():
            copy2(pack / name, source / name)
        image = Image.open(source / name).convert("RGBA")
        if image.width % width or image.height % height:
            raise ValueError(f"Unexpected sheet dimensions for {name}: {image.size}")
        directory = gallery / "frames" / suffix
        directory.mkdir(parents=True, exist_ok=True)
        frames = []
        idle_expression = image.crop(CLOUD_IDLE_EXPRESSION) if suffix == "idle" else None
        if idle_expression is not None:
            # Match the adjacent white of the eye while retaining its cool blue iris.
            white = idle_expression.getpixel((5, 3))
            idle_expression.putpixel((5, 2), white)
            portrait = image.crop((44, 4, 70, 30))
            portrait.putpixel((13, 16), white)
            portrait.save(ROOT / "turn-portrait.png")
            left, top, right, bottom = (round(value * PIXEL_DENSITY) for value in CLOUD_IDLE_EXPRESSION)
            styled_expression = idle_expression.resize((right - left, bottom - top), Image.Resampling.NEAREST)
        for top in range(0, image.height, height):
            for left in range(0, image.width, width):
                cell = image.crop((left, top, left + width, top + height))
                bounds = cell.getbbox()
                if not bounds:
                    continue
                number = len(frames)
                if idle_expression is not None:
                    # Every idle cell uses the same sampling grid around the foot anchor.
                    bounds = (0, 0, width, height)
                key = f"{suffix}:{number}"
                trimmed = cell.crop(bounds)
                path = directory / f"{number:02}.png"
                trimmed.save(path)
                sprites[key] = [path.relative_to(gallery).as_posix(), *trimmed.size, ax - bounds[0], ay - bounds[1]]
                clean = separate_action_art(suffix, key, trimmed)
                if idle_expression is not None:
                    clean = trimmed.copy()
                    face_x, face_y = CLOUD_IDLE_EXPRESSION[:2]
                    face_y += CLOUD_IDLE_FACE_Y[number]
                    clean.paste(idle_expression, (face_x, face_y))
                if clean is not None:
                    action_art[key] = clean
                styled = sharpen_battle_pixels(clean if clean is not None else trimmed)
                if idle_expression is not None:
                    # Reuse the same sampled expression; shift the patch with the head, including atlas padding.
                    styled.paste(styled_expression,
                                 (round(face_x * PIXEL_DENSITY) + 1, round(face_y * PIXEL_DENSITY) + 1))
                battle_pixels[key] = styled
                frames.append([key, 0, 0, ticks, "H", "", 1, 1, 0, []])
        if not frames:
            raise ValueError(f"No populated cells in {name}")
        clips.append({"id": suffix, "name": title, "category": category, "form": "nv",
                      "loop": 0 if suffix == "idle" else None, "frames": frames})
    regions = export_pixel_atlas(battle_pixels, gallery / "cloud-battle-pixels.png")
    actions = export_pixel_atlas(action_art, gallery / "cloud-action-art.png")
    data = {"forms": {"nv": "Neo Vision"}, "sprites": sprites, "battlePixels": regions,
            "actionArt": actions, "nv": clips}
    (gallery / "catalog.js").write_text("const cloudAnimationCatalog = " + json.dumps(data, separators=(",", ":")) + ";\n",
                                       encoding="utf-8")


if __name__ == "__main__":
    export()
