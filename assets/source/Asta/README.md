# Asta source assets

Asta MG9 All Forms VERSION FINAL by MateoG9, as supplied for CrossoverRPG. The [shared animation gallery](../../art/animations/index.html?character=asta) includes the Base, Black Form, Black Divider, and Devil Union animations and shared effects. Animation entries retain their AIR action IDs and source line numbers. The viewer flags frame references whose sprite keys are missing in the supplied SFF.

The browser battle uses Base only. Its stand, guard, sword attack, Black Strong, hit reaction, and knockout poses use AIR actions 0, 130, 200, 1100, 5000, and 5150. The slash effects use actions 7512 and 7519. Black Meteorite uses actions 3000 and 3002 for its attack and recovery. Its effects combine the charge from 7410, 7405, and 3003, red energy from 3017, the ground impact from 7014, 8240, 8261, and the second definition of 8262, and the finishing lightning strike and explosion from 7051 and 7350.

The [original sprite and palette files](../../art/Asta/source/) include the byte-for-byte SFF in two ordered parts. The [sound archives and battle clips](../../audio/Asta/) live alongside them. Run `python scripts/export-asta.py` from the repository root to rebuild the animation catalog, frame PNGs, and battle audio.
