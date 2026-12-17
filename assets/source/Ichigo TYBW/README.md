# Ichigo TYBW source assets

M.U.G.E.N character pack by Kimisei, edited by JHOY, as supplied for CrossoverRPG. The source includes sprite, sound, palette, animation, and character state data for Base, Bankai, Horn of Salvation Shikai, and Horn of Salvation Bankai.

The [original sprites and palettes](../../art/Ichigo%20TYBW/source/) and [sound archive](../../audio/Ichigo%20TYBW/) sit alongside the [shared animation gallery](../../art/animations/index.html?character=ichigo). The original `Ichigo_TYBW.sff` is stored byte-for-byte in two ordered parts. From the repository root, `python scripts/export-ichigo.py` reads both parts and regenerates the demo’s sprite sheets. `python scripts/export-ichigo-gallery.py` rebuilds Ichigo’s animation catalog, frame images, and ultimate artwork.

| Asset | AIR action |
| --- | --- |
| Base to Bankai | 800 |
| Horn of Salvation Shikai transformation | 814 |
| Bankai to Horn of Salvation Bankai | 2800 |
| Horn of Salvation Shikai to Horn of Salvation Bankai | 15800 |
| Base Getsuga Tenshō wind-up and release | 1000, 1001 |
| Base Getsuga Tenshō charge, projectile, and impact | 1092, 1048, 7050 |
| Sword arc, guard spark, and hit reaction | 215, 7000, 7010 |
| Getsuga Jūjishō charge, slash release, and recovery | 1400, 1401, 1402 |
| Getsuga Jūjishō cross projectile | 1448 |
| Ultimate cut-in art | 4075, 4076, 4080 |

The Getsuga Jūjishō callout uses the spoken line from 0.86 to 2.95 seconds in the [supplied voice clip](https://www.youtube.com/watch?v=ce8Exv4Zi1U).
