# Asta source assets

Asta MG9 All Forms VERSION FINAL by MateoG9, as supplied for CrossoverRPG. The [shared animation gallery](../../art/animations/index.html?character=asta) includes the Base, Black Form, Black Divider, and Devil Union animations and shared effects. Animation entries retain their AIR action IDs and source line numbers. The viewer flags frame references whose sprite keys are missing in the supplied SFF.

The browser battle uses Asta’s original Base stance outside of Black Meteorite. Basic Attack uses Asta’s swing from action 1700 and draws the linked effect from 7219 as two cuts centered on the target. Action 7016 supplies a brief contact spark. Bull Thrush uses actions 1200–1202 for its wind-up, leap, and slam.

Black Meteorite opens with the Black Form portrait and streaks (12012 and 12089) inside the shared slanted cut-in behind the fighters. Asta plants his sword and transforms using 10000. The forward thrust combines the extended sword pose from 3000 with the Black Form head and wing from 11901. Asta holds that pose past the target as the red-tinted lightning and explosion (7051 and 7350) play in the foreground. The return stance uses 2000, followed by reversion from 10005. The Black Form wind, lightning, blade trail, dust, and reversion effects use actions 551, 1250, 1460, 8230, and 1080.

The Black Meteorite callout comes from group 0, item 9 of `Asta.snd`. The exporter uses the segment from 6.16 to 9.49 seconds.

The [original sprite and palette files](../../art/Asta/source/) include the byte-for-byte SFF in two ordered parts. The [sound archives and battle clips](../../audio/Asta/) live alongside them. Run `python scripts/export-asta.py` from the repository root to rebuild the animation catalog, frame PNGs, and battle audio.
