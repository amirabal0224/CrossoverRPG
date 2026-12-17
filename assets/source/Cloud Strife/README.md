# Cloud Strife source assets

Cloud’s Neo Vision base sprite sheets use unit ID `207003107` from *Final Fantasy Brave Exvius*. The supplied PNGs are preserved in [art source](../../art/Cloud%20Strife/source/). The [shared gallery](../../art/animations/index.html?character=cloud) includes all twelve sheets, including movement and victory poses. [Sprite set reference](https://www.spriters-resource.com/mobile/finalfantasybraveexvius/asset/193261/)

The exporter reads the original sheets by row and column, skips unused cells, and preserves the anchor when trimming transparent margins. Sprite styling uses a sharpened, outlined battle atlas at four-fifths of the original frame dimensions. It uses cooler cloth and steel tones and groups warm highlights. The demo displays this atlas slightly larger to match the party’s proportions.

Cloud’s idle loops through the supplied body and head poses. The neutral expression from the first idle frame follows the head’s original movement on a shared pixel grid. The exporter masks the trailing idle flare from selected attack, guard, and casting poses in the battle art. The supplied sheets and gallery frames retain their full effects. From the repository root, run `python scripts/export-cloud.py` with Pillow installed to regenerate the gallery frames, catalog, and battle atlases.

| Demo action | Source frames |
| --- | --- |
| Attack | A single-slash sequence from `unit_atk`, timed to match Ichigo and Asta. All 49 source frames are available in the gallery. |
| Guard | All four ready poses from `unit_standby` |
| Hurt and KO | `unit_dying` and `unit_dead` |
| Firaga | All four ready frames followed by all four cast frames, with an in-game fire effect |
| Limit Burst | All 46 frames from `unit_limit_atk` with an opening cut-in cropped from `unit_idle` |

The supplied pack contains sprite art. The demo reuses its existing sword and impact sounds for Cloud’s sword attacks.
