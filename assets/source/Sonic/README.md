# Sonic

The supplied M.U.G.E.N pack credits k6666orochi and editor SaitoHubb in `Sonic.def`. The animation gallery includes the AIR actions and marks frames whose sprite references are missing from the supplied SFF.

| Battle animation | AIR action |
| --- | --- |
| Idle | 0 |
| Guard | 130 |
| Victory | 181 |
| Attack (one-two combo) | 200, 201 |
| Sudden Spindash | 4100 |
| Super Sonic transformation, dash, and recovery | 3900 |
| Super Sonic charge sparks | 6802 |
| Hurt | 5000 |
| Knockout | 5150 |

The basic Attack uses SND voice entry `200,0` and hit entries `5,1` and `5,2`. Super Sonic uses the original state’s voice entry `3900,2`, dash entry `3901,1`, and hit entry `5,4`. The battle uses AIR action 3900 as one attack against the training dummy.

Run `python scripts/export-sonic.py` from the project root with Pillow installed to regenerate the gallery, battle art catalog, portrait, and battle sounds. The game uses the supplied sprite frames and the sound effects extracted from the pack.
