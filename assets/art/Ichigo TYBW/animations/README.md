# Ichigo TYBW animation gallery

Open [index.html](index.html) in a browser to browse the four forms and shared effects. Filter by form and search by move name or AIR action ID. Use the frame controls to play at different speeds, step through a move, or open a frame as a transparent PNG.

The gallery includes all 883 action definitions from the supplied AIR file, including three action IDs with alternate definitions. It retains blank frames, held frames, frame offsets, and loop points. Where the AIR references a sprite absent from the archive, the viewer keeps that frame in the sequence and labels the missing sprite. Individual AIR clips can be inspected on their own. In M.U.G.E.N, some moves combine several clips with state-driven motion, effects, palette changes, and sound.

The form catalogs are under `catalog/`. Extracted images are under `frames/`, with identical image data shared across animations. An action’s frame panel links directly to its current image. Rebuild the catalogs and artwork with `python scripts/export-ichigo-gallery.py` from the repository root.

[Original Ichigo source notes](../../../source/Ichigo%20TYBW/README.md)
