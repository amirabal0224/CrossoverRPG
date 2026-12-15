"""Extract the supplied Ichigo pack's AIR animations and referenced SFF artwork."""

from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import shutil
import struct
import tempfile
import zlib


ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "assets/art/Ichigo TYBW"
SOURCE = ROOT / "assets/source/Ichigo TYBW"
GALLERY = ART / "animations"
ULTIMATE_POSES = (1400, 1401, 1402, 3000, 3001, 3067, 4075, 4080)
# The Base ultimate applies PalFX to its additive layers in the state files.
# Sample long effect loops for the condensed browser cutscene.
ULTIMATE_GLOW = {1448: 1, 1555: 3, 1900: 1, 3015: 2, 3066: 3, 3075: 2, 3080: 3,
                 3085: 2, 3090: 1, 3095: 1, 4076: 1, 7025: 2, 7050: 1, 7406: 3}
FORMS = {
    "base": "Base",
    "bankai": "Bankai",
    "hos-shikai": "Horn of Salvation Shikai",
    "hos-bankai": "Horn of Salvation Bankai",
    "shared": "Shared effects and helpers",
}
# The AIR file groups the four forms in contiguous runs. The Base form's
# transformations have their own leading clips before those runs begin.
FORM_STARTS = {0: "base", 7000: "shared", 2000: "bankai", 2800: "hos-bankai", 15800: "hos-shikai"}
TRANSFORM_FORMS = {800: "bankai", 814: "hos-shikai", 2800: "hos-bankai", 15800: "hos-bankai"}
TRANSFORM_NAMES = {800: "Base to Bankai", 814: "Horn of Salvation Shikai transformation",
                   2800: "Bankai to Horn of Salvation Bankai", 15800: "Shikai to Horn of Salvation Bankai"}
TRANSFORM_PARTS = {
    **dict.fromkeys((805, 810, 812, 825, 826, 832), "bankai"),
    **dict.fromkeys((815, 15870, 15880, 15885, 15890, 15891, 15892, 15894, 15896), "hos-shikai"),
    **dict.fromkeys((2810, 2815, 2825, 2850), "hos-bankai"),
}
MOVE_NAMES = {1000: "Getsuga Tenshō · Wind-up", 1001: "Getsuga Tenshō · Release",
              1045: "Getsuga Tenshō · Projectile helper", 1048: "Getsuga Tenshō · Projectile",
              1049: "Getsuga Tenshō · Wing dash effect", 1092: "Getsuga Tenshō · Charge effect",
              1093: "Getsuga Tenshō · Release effect"}
SPRITE = struct.Struct("<hhHHhhHBBIIHH")
PALETTE = struct.Struct("<hhHHII")
PNG = b"\x89PNG\r\n\x1a\n"


def section(name, action):
    if "transform" in name.lower() or action in TRANSFORM_NAMES:
        return "Transformations"
    if re.search(r"\b(fx|aura|helper|spark|effect|explod)\b", name, re.I):
        return "Effects and helpers"
    if re.match(r"[ABC](?:\s|$)|(?:basic|normal) attack", name, re.I):
        return "Basic attacks"
    if re.search(r"guard|hit high|hit low|recover|fall|bounce|dizzy|liedown|liedead", name, re.I):
        return "Guard and reactions"
    if re.search(r"stand|turn|jump|walk|run|dash|crouch|salto|correr|girando|agach|\bwin\b|intro", name, re.I):
        return "Movement and stances"
    return "Specials and other moves"


def ichigo_action(action, comment, current_form, _line):
    current_form = FORM_STARTS.get(action, current_form)
    form = TRANSFORM_FORMS.get(action, TRANSFORM_PARTS.get(action, current_form))
    title = TRANSFORM_NAMES.get(action, MOVE_NAMES.get(action, comment or f"Action {action}"))
    if action in TRANSFORM_PARTS:
        title = f"{FORMS[form]} transformation · {title}"
    return current_form, form, title


def read_actions(path=SOURCE / "Ichigo_TYBW.air", classify=ichigo_action):
    current_form = "base"
    clips = []
    counts = Counter()
    comment = ""
    interpolation = []
    source_text = path.read_text(encoding="utf-8-sig", errors="surrogateescape")
    source_text = re.sub(r"[\udc80-\udcff]", lambda match: bytes([ord(match[0]) - 0xdc00]).decode("cp1252", errors="replace"),
                         source_text)
    for line_number, line in enumerate(source_text.splitlines(), 1):
        source, _, note = line.partition(";")
        source = source.strip()
        if match := re.fullmatch(r"\[Begin Action\s+(-?\d+)\]", source, re.I):
            action = int(match[1])
            counts[action] += 1
            current_form, form, title = classify(action, comment, current_form, line_number)
            clips.append({"id": action, "variant": counts[action], "name": title, "line": line_number,
                          "form": form, "category": section(title, action), "loop": None, "frames": []})
            interpolation = []
        elif clips and source.lower() == "loopstart":
            clips[-1]["loop"] = len(clips[-1]["frames"])
        elif clips and source.lower().startswith("interpolate "):
            interpolation.append(source.partition(" ")[2].lower())
        elif clips and re.match(r"^-?\d+\s*,", source):
            g, i, x, y, ticks, *extra = [value.strip() for value in source.split(",")]
            flip, blend, sx, sy, angle, *_ = extra + [""] * 5
            clips[-1]["frames"].append([f"{g}:{i}", int(x), int(y), int(ticks), flip.upper(), blend.upper(),
                                         float(sx or 1), float(sy or 1), float(angle or 0), interpolation])
            interpolation = []
        if source:
            comment = ""
        elif note.strip() and not set(note.strip()) <= {"-", "=", "/", "*"}:
            comment = note.strip()
    return clips


def read_at(file, position, count):
    file.seek(position)
    result = file.read(count)
    if len(result) != count:
        raise ValueError(f"Truncated SFF block at {position}")
    return result


def png_chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def decode_lz5(data, size):
    """Read the SFF v2 LZ5 packet stream, including overlapping backreferences."""
    # Format cross-check: https://github.com/ikemen-engine/Ikemen-GO/blob/develop/src/image.go
    source = iter(data)
    pixels = bytearray()
    recycled = 0
    reused_bits = 0
    while len(pixels) < size:
        control = next(source)
        for bit in range(8):
            packet = next(source)
            if control & (1 << bit):
                length = packet & 63
                if length == 0:
                    distance = (packet << 2 | next(source)) + 1
                    length = next(source) + 3
                else:
                    recycled |= (packet & 192) >> reused_bits
                    reused_bits += 2
                    if reused_bits == 8:
                        distance, recycled, reused_bits = recycled + 1, 0, 0
                    else:
                        distance = next(source) + 1
                    length += 1
                if distance > len(pixels):
                    raise ValueError("Invalid LZ5 backreference")
                for _ in range(min(length, size - len(pixels))):
                    pixels.append(pixels[-distance])
            else:
                length = packet >> 5
                if length == 0:
                    length = next(source) + 8
                pixels.extend(bytes([packet & 31]) * min(length, size - len(pixels)))
            if len(pixels) == size:
                break
    return pixels


def indexed_png(data, palette, width, height, encoding):
    colors = bytes(value for r, g, b, _ in palette for value in (r, g, b))
    transparency = bytes([0] + [255] * (len(palette) - 1))
    table = png_chunk(b"PLTE", colors) + png_chunk(b"tRNS", transparency)
    if encoding in (0, 1, 2, 4):
        size = width * height
        if encoding == 4:
            pixels = decode_lz5(data, size)
        elif encoding == 2:
            source = iter(data)
            pixels = bytearray()
            while len(pixels) < size:
                packet = next(source)
                if packet & 0xC0 == 0x40:
                    pixels.extend(bytes([next(source)]) * (packet & 0x3F))
                else:
                    pixels.append(packet)
        else:
            pixels = data[:size]
        if len(pixels) != size or max(pixels, default=0) >= len(palette):
            raise ValueError("Invalid indexed sprite data")
        scanlines = b"".join(b"\x00" + pixels[i:i + width] for i in range(0, len(pixels), width))
        return (PNG + png_chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 3, 0, 0, 0))
                + table + png_chunk(b"IDAT", zlib.compress(scanlines, 6)) + png_chunk(b"IEND", b""))
    if encoding != 10 or not data.startswith(PNG):
        raise ValueError(f"Unsupported indexed sprite format {encoding}")
    # Keep the existing compressed pixels and use the palette from the SFF table.
    result = bytearray(PNG)
    position = len(PNG)
    while position < len(data):
        size, kind = struct.unpack_from(">I4s", data, position)
        end = position + 12 + size
        if kind == b"PLTE":
            result.extend(table)
        elif kind != b"tRNS":
            result.extend(data[position:end])
        position = end
        if kind == b"IEND":
            break
    return result


def follow_link(rows, index, link_column, length_column):
    seen = set()
    while rows[index][length_column] == 0:
        if index in seen:
            raise ValueError("Circular SFF link")
        seen.add(index)
        index = rows[index][link_column]
    return rows[index]


def export_sprites(file, keys, gallery=GALLERY):
    header = read_at(file, 0, 68)
    if header[:12] != b"ElecbyteSpr\x00" or header[15] != 2:
        raise ValueError("Expected the supplied SFF v2 archive")
    offset, count, pal_offset, pal_count, local, _, shared, _ = struct.unpack_from("<8I", header, 36)
    rows = list(SPRITE.iter_unpack(read_at(file, offset, count * SPRITE.size)))
    palette_rows = list(PALETTE.iter_unpack(read_at(file, pal_offset, pal_count * PALETTE.size)))
    palettes = []
    for index in range(pal_count):
        _, _, _, _, location, length = follow_link(palette_rows, index, 3, 5)
        palettes.append(tuple(struct.iter_unpack("4B", read_at(file, local + location, length))))
    lookup = {}
    for index, row in enumerate(rows):
        lookup.setdefault(f"{row[0]}:{row[1]}", index)

    exported = {}
    missing = []
    stored = {}
    for key in sorted(keys, key=lambda pair: tuple(map(int, pair.split(":")))):
        group, item = key.split(":")
        if int(group) < 0:
            continue  # Negative groups represent an intentional blank frame.
        index = lookup.get(key)
        if index is None:
            missing.append(key)
            continue
        original = rows[index]
        _, _, w, h, _, _, _, encoding, _, location, length, palette, flags = follow_link(rows, index, 6, 10)
        data = read_at(file, (shared if flags & 1 else local) + location + 4, length - 4)
        palette = original[11] if original[11] < pal_count else palette
        png = data if encoding in (11, 12) else indexed_png(data, palettes[palette], w, h, encoding)
        digest = hashlib.sha256(png).digest()
        path = stored.get(digest)
        if path is None:
            path = f"frames/{group}/{item}.png"
            target = gallery / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(png)
            stored[digest] = path
        exported[key] = [path, w, h, original[4], original[5]]
    return exported, missing, len(stored)


def write_data(path, prefix, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(prefix + json.dumps(value, ensure_ascii=True, separators=(",", ":")) + ";\n", encoding="utf-8")


def gold_palette(png):
    offset = png.index(b"PLTE") - 4
    length = struct.unpack_from(">I", png, offset)[0]
    colors = bytearray()
    for r, g, b in struct.iter_unpack("3B", png[offset + 8:offset + 8 + length]):
        light = 2 * ((r + g + b) // 3)
        colors.extend(max(0, min(255, light + shift)) for shift in (0, -15, -115))
    return png[:offset] + png_chunk(b"PLTE", colors) + png[offset + 12 + length:]


def export_ultimate(clips, sprites):
    actions = set(ULTIMATE_POSES) | ULTIMATE_GLOW.keys()
    moves = {}
    recolored = {}
    for clip in clips:
        action = clip["id"]
        if action not in actions or (action in moves and clip["form"] != "base"):
            continue
        source_frames = clip["frames"]
        step = ULTIMATE_GLOW.get(action, 1)
        frames = []
        for start in range(0, len(source_frames), step):
            key, x, y, ticks, flip, _, sx, sy, angle, _ = source_frames[start]
            sprite = sprites.get(key)
            if step > 1:
                ticks = sum(max(0, frame[3]) for frame in source_frames[start:start + step])
            if sprite:
                path, *geometry = sprite
                if action in ULTIMATE_GLOW:
                    if path not in recolored:
                        _, group, file = path.split("/")
                        effect = f"ultimate-effects/{group}-{file}"
                        target = ART / effect
                        target.parent.mkdir(exist_ok=True)
                        target.write_bytes(gold_palette((GALLERY / path).read_bytes()))
                        recolored[path] = effect
                    sprite = [recolored[path], *geometry]
                else:
                    sprite = [f"animations/{path}", *geometry]
            elif int(key.split(":")[0]) >= 0 and action in ULTIMATE_GLOW:
                continue
            frames.append([sprite, x, y, ticks, flip, sx, sy, angle])
        moves[action] = frames
    if moves.keys() != actions:
        raise ValueError(f"Missing ultimate source clips: {actions - moves.keys()}")
    write_data(ART / "ichigo-ultimate-art.js", "const ichigoUltimateArt = ", moves)


def main():
    clips = read_actions()
    keys = {frame[0] for clip in clips for frame in clip["frames"]}
    with tempfile.TemporaryFile() as archive:
        for suffix in ("001", "002"):
            with (ART / f"source/Ichigo_TYBW.sff.{suffix}").open("rb") as part:
                shutil.copyfileobj(part, archive)
        sprites, missing, images = export_sprites(archive, keys)

    write_data(GALLERY / "catalog/index-data.js", "const animationCatalog = ",
               {"forms": FORMS, "sprites": sprites, "missing": missing})
    export_ultimate(clips, sprites)
    for form in FORMS:
        content = [clip for clip in clips if clip["form"] == form]
        write_data(GALLERY / f"catalog/{form}.js", f"animationCatalog[{json.dumps(form)}] = ", content)
        print(f"{FORMS[form]}: {len(content)} clips")
    print(f"{len(clips)} clips, {len(sprites)} available sprite slots, {images} unique PNGs, {len(missing)} missing source references")


if __name__ == "__main__":
    main()
