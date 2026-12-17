"use strict";

function createBattleAudio(toggle) {
  const root = "assets/audio/Ichigo%20TYBW/battle/";
  // Clip names match the extracted WAVs. Comments identify the original SND entries.
  const levels = {
    "attack-voice": .55,     // 6,0
    "sword-swing": .23,      // 5,90
    "sword-hit": .46,        // 1,62
    "guard-hit": .44,        // 4,1
    "dummy-hit": .41,        // 1,20
    "charge": .26,           // 950,2
    "tensho-voice": .72,     // 6,35
    "tensho-release": .35,   // 5,96
    "tensho-hit": .37,       // 5,95
    "ultimate-intro": .26,   // 950,5
    "ultimate-jump": .34,    // 5,101
    "jujisho-callout": .86,
    "jujisho-release": .16,  // 5,106
    "jujisho-blast": .22,    // 5,107
  };
  const astaRoot = "assets/audio/Asta/battle/";
  const astaLevels = { "attack-voice": .57, "attack-swing": .3, "attack-hit": .43,
    "bull-thrush-voice": .62, "bull-thrush-hit": .42, "black-transform": .23, "black-revert": .30,
    "meteorite-charge": .27, "meteorite-voice": .92, "meteorite-rush": .32,
    "meteorite-hit": .32, "meteorite-impact": .24 };
  const clips = new Map();
  const sonicRoot = "assets/audio/Sonic/battle/";
  const sonicLevels = { "attack-voice": .61, hit: .4, "follow-up-hit": .47, "spin-hit": .46, "spin-release": .35,
    "super-voice": .7, "super-release": .38, "super-hit": .52 };
  for (const [folder, prefix, mix] of [[root, "", levels], [astaRoot, "asta-", astaLevels],
    [sonicRoot, "sonic-", sonicLevels]]) {
    for (const [name, level] of Object.entries(mix)) {
      const clip = new Audio(`${folder}${name}.wav`);
      clip.preload = "auto";
      clip.volume = level;
      clips.set(prefix + name, clip);
    }
  }

  function stop() {
    for (const clip of clips.values()) clip.pause();
  }

  toggle.addEventListener("click", () => {
    const muted = toggle.getAttribute("aria-pressed") === "true";
    toggle.setAttribute("aria-pressed", String(!muted));
    if (!muted) stop();
  });

  return {
    play(name) {
      if (toggle.getAttribute("aria-pressed") === "true") return;
      const clip = clips.get(name);
      clip.currentTime = 0;
      // Playback can be blocked by browser settings. Keep the battle running in that case.
      void clip.play().catch(() => {});
    },
    stop,
  };
}
