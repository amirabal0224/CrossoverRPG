"""Export the supplied Ichigo battle frames from an SFF v2 archive."""

import argparse
from pathlib import Path
import struct
import zlib


FRAMES = [(1, i) for i in (0, 1, 2, 3, 4, 5, 6, 7, 8)] + [
    (120, 0), (120, 1), (1, 34), (1, 23), (1, 24), (1, 25), (1, 26), (5, 5)
]
CELL_WIDTH, CELL_HEIGHT, COLUMNS = 128, 80, 6
ORIGIN_X, ORIGIN_Y = 58, 66
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
SPRITE = struct.Struct("<hhHHhhHBBIIHH")
PALETTE = struct.Struct("<hhHHII")


def read_at(file, offset, size):
    file.seek(offset)
    return file.read(size)


def paeth(left, above, diagonal):
    baseline = left + above - diagonal
    return min((left, above, diagonal), key=lambda pixel: abs(baseline - pixel))


def decode_indices(png, width, height):
    header = struct.unpack_from(">IIBBBBB", png, 16)
    if png[:8] != PNG_SIGNATURE or header != (width, height, 8, 3, 0, 0, 0):
        raise ValueError("Expected a non-interlaced, indexed PNG")

    chunks = []
    offset = 8
    while offset < len(png):
        size, kind = struct.unpack_from(">I4s", png, offset)
        if kind == b"IDAT":
            chunks.append(png[offset + 8:offset + 8 + size])
        offset += size + 12

    raw = zlib.decompress(b"".join(chunks))
    previous = bytes(width)
    for y in range(height):
        offset = y * (width + 1)
        mode = raw[offset]
        row = bytearray(raw[offset + 1:offset + 1 + width])
        for x in range(width):
            left = row[x - 1] if x else 0
            above = previous[x]
            diagonal = previous[x - 1] if x else 0
            predictors = (0, left, above, (left + above) // 2)
            predictor = paeth(left, above, diagonal) if mode == 4 else predictors[mode]
            row[x] = (row[x] + predictor) & 255
        yield row
        previous = row


def png_chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def export(archive, output):
    width = CELL_WIDTH * COLUMNS
    height = CELL_HEIGHT * ((len(FRAMES) + COLUMNS - 1) // COLUMNS)
    stride = width * 4
    atlas = bytearray(stride * height)
    with archive.open("rb") as file:
        header = file.read(68)
        if header[:12] != b"ElecbyteSpr\x00" or header[15] != 2:
            raise ValueError("Expected an SFF v2 archive")
        sprites_at, count, palettes_at, _, local_at, _, shared_at, _ = struct.unpack_from("<8I", header, 36)
        table = read_at(file, sprites_at, count * SPRITE.size)
        rows = list(SPRITE.iter_unpack(table))
        sprites = {}
        for row in rows:
            sprites.setdefault(row[:2], row)

        for slot, key in enumerate(FRAMES):
            sprite = sprites[key]
            axis_x, axis_y = sprite[4:6]
            while sprite[10] == 0:
                sprite = rows[sprite[6]]
            _, _, w, h, _, _, _, encoding, _, start, size, palette_id, flags = sprite
            if encoding != 10 or size < 4:
                raise ValueError(f"Frame {key} must be embedded as an indexed PNG")
            png = read_at(file, (shared_at if flags & 1 else local_at) + start + 4, size - 4)
            palette_row = read_at(file, palettes_at + palette_id * PALETTE.size, PALETTE.size)
            _, _, _, _, palette_start, palette_size = PALETTE.unpack(palette_row)
            raw_colors = read_at(file, local_at + palette_start, palette_size)
            colors = [raw_colors[i:i + 4] for i in range(0, len(raw_colors), 4)]
            if len(colors) != 256:
                raise ValueError(f"Frame {key} must have a 256-color palette")
            colors[0] = b"\x00" * 4
            cell_x, cell_y = ORIGIN_X - axis_x, ORIGIN_Y - axis_y
            if cell_x < 0 or cell_y < 0 or cell_x + w > CELL_WIDTH or cell_y + h > CELL_HEIGHT:
                raise ValueError(f"Frame {key} does not fit its atlas cell")
            x = slot % COLUMNS * CELL_WIDTH + cell_x
            y = slot // COLUMNS * CELL_HEIGHT + cell_y
            for dy, indices in enumerate(decode_indices(png, w, h)):
                offset = (y + dy) * stride + x * 4
                atlas[offset:offset + w * 4] = b"".join(colors[index] for index in indices)

    scanlines = b"".join(b"\x00" + atlas[y:y + stride] for y in range(0, len(atlas), stride))
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(PNG_SIGNATURE + png_chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
                       + png_chunk(b"IDAT", zlib.compress(scanlines, 9)) + png_chunk(b"IEND", b""))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--output", type=Path, default=Path("assets/art/ichigo-battle.png"))
    args = parser.parse_args()
    export(args.archive, args.output)
