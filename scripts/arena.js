"use strict";

const idleCycle = 1500;
const idleFrames = [[0, 0], [230, 1], [470, 2], [735, 3], [1010, 2], [1260, 1]];
const astaIdleCycle = 1500;
const astaIdleFrames = [[0, 0], [250, 1], [470, 2], [680, 3], [930, 2], [1150, 1], [1370, 0]];
const attackFrames = [[0, 17], [85, 18], [170, 19], [255, 20], [340, 4], [420, 5],
  [480, 6], [540, 7], [615, 8], [700, 20], [780, 19], [865, 18], [950, 17], [1020, 0]];
const getsugaFrames = [[0, 11], [280, 12], [390, 13], [480, 14], [580, 15], [640, 12],
  [720, 13], [810, 14], [920, 15], [1450, 0]];
const getsugaCharge = 180;
const getsugaRelease = 720;
const meteoriteTiming = { duration: 4680, impact: 2290 };
const meteoritePortraitDuration = 720;
const meteoriteBeats = { plant: 515, transform: 1390, thrust: 1830, pass: 2530,
  retreat: 3420, home: 4060, revert: 4210 };
const bullTiming = { duration: 1750, impact: 1050 };
const motions = {
  attack: { duration: 1120, impact: 540 },
  guard: { duration: 540 },
  getsuga: { duration: 1780, impact: 1120 },
  "bull-thrush": bullTiming,
  "black-meteorite": meteoriteTiming,
  ultimate: ultimateTiming,
  windup: { duration: 560 },
  swing: { duration: 800, impact: 440 },
  block: { duration: 760, impact: 440 },
};
const soundCues = {
  attack: [[0, "attack-voice"], [340, "sword-swing"], [motions.attack.impact, "sword-hit"]],
  getsuga: [
    [getsugaCharge, "charge"], [430, "tensho-voice"], [getsugaRelease, "tensho-release"],
    [motions.getsuga.impact, "tensho-hit"],
  ],
  ultimate: [
    [0, "ultimate-intro"], [ultimateBeats.teleport, "ultimate-jump"], [ultimateBeats.charge, "charge"],
    [ultimateBeats.release - 650, "jujisho-callout"], [ultimateBeats.release, "jujisho-release"],
    [ultimateTiming.impact, "jujisho-blast"],
  ],
  swing: [[motions.swing.impact, "dummy-hit"]],
  block: [[motions.block.impact, "guard-hit"]],
  "bull-thrush": [[180, "asta-bull-thrush-voice"], [810, "asta-meteorite-rush"], [bullTiming.impact, "asta-bull-thrush-hit"]],
  "black-meteorite": [[0, "asta-meteorite-charge"], [meteoriteBeats.plant, "asta-meteorite-hit"],
    [meteoriteBeats.transform - 410, "asta-meteorite-voice"], [meteoriteBeats.transform, "asta-black-transform"],
    [meteoriteTiming.impact, "asta-meteorite-hit"],
    [meteoriteTiming.impact + 290, "asta-meteorite-impact"], [meteoriteBeats.revert, "asta-black-revert"]],
};
const astaSwing = 465;
const astaAttackSounds = [[0, "asta-attack-voice"], [astaSwing, "asta-attack-swing"], [motions.attack.impact, "asta-attack-hit"]];
const astaAttackPoses = [[0, 0], [astaSwing, 1], [625, 2], [780, 3]];
const bullPoses = [[0, ["bullWindup", 0]], [145, ["bullWindup", 1]], [255, ["bullWindup", 3]],
  [350, ["bullWindup", 4]], [465, ["bullWindup", 5]], [540, ["bullLeap", 1]], [655, ["bullLeap", 2]],
  [840, ["bullLeap", 3]], [970, ["bullLeap", 4]], [bullTiming.impact, ["bullLanding", 0]],
  [1130, ["bullLanding", 1]], [1360, ["bullLanding", 3]], [1485, ["bullLanding", 4]], [1610, ["bullLanding", 5]]];
const meteoritePoses = [[0, ["meteorite", 0]], [190, ["meteorite", 1]], [320, ["attack", 0]],
  [445, ["blackTransform", 2]], [meteoriteBeats.plant, ["blackTransform", 0]],
  [1000, ["blackTransform", 3]], [1080, ["blackTransform", 4]], [1180, ["blackTransform", 5]],
  [1280, ["blackTransform", 6]], [1340, ["blackTransform", 7]],
  [meteoriteBeats.transform, ["blackTransform", 8]], [1470, ["blackTransform", 9]],
  [meteoriteBeats.thrust, ["meteorite", 8]], [meteoriteBeats.retreat, ["blackIdle", 0]],
  [meteoriteBeats.revert, ["blackRevert", 0]], [meteoriteBeats.revert + 80, ["blackRevert", 1]],
  [meteoriteBeats.revert + 210, ["blackRevert", 3]], [meteoriteBeats.revert + 290, ["blackRevert", 4]],
  [meteoriteBeats.revert + 380, ["idle", 0]]];
const battlefield = {
  party: [{ x: 196, y: 247 }, { x: 115, y: 252 }, { x: 130, y: 227 }, { x: 74, y: 248 }],
  enemies: [{ x: 425, y: 247 }, { x: 472, y: 270 }, { x: 492, y: 225 }, { x: 534, y: 266 }, { x: 558, y: 228 }],
  heroScale: 4 / 3,
  dummyScale: .72,
};
// Starting cell and frame count in the effect sheet exported from Ichigo's SFF.
const effectsClips = {
  charge: [0, 13], projectile: [13, 32], getsugaHit: [45, 5],
  swordHit: [50, 5], guardHit: [55, 8], dummyHit: [63, 4],
};

function aimBetween(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const facing = dx < 0 ? -1 : 1;
  return {
    facing,
    angle: Math.atan2(dy * facing, Math.abs(dx)),
    length: Math.hypot(dx, dy),
    point(progress) { return { x: from.x + dx * progress, y: from.y + dy * progress }; },
  };
}

function createArena(canvas, audio) {
  const width = 640;
  const height = 320;
  const moon = { x: 324, y: 99 };
  const bitmapScale = canvas.width / width;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(bitmapScale, 0, 0, canvas.height / height, 0, 0);
  const { heroScale, dummyScale } = battlefield;
  const slots = [...battlefield.party, ...battlefield.enemies];
  const positions = slots.map((slot) => ({ ...slot }));
  const hero = positions[0];
  const asta = positions[1];
  const dummy = positions[battlefield.party.length];
  const ultimate = createIchigoUltimate(ctx, hero, dummy, heroScale, moon);
  const scenery = document.createElement("canvas");
  scenery.width = width;
  scenery.height = height;
  const background = scenery.getContext("2d");
  const atlas = new Image();
  // Frames from the supplied Ichigo TYBW pack by Kimisei, edited by JHOY.
  atlas.src = "assets/art/Ichigo%20TYBW/ichigo-battle.png";
  const ichigoKo = new Image();
  ichigoKo.src = "assets/art/Ichigo%20TYBW/animations/frames/5/8.png";
  const astaImages = new Map();
  for (const frames of Object.values(astaBattleArt)) {
    for (const [[path]] of frames) {
      if (astaImages.has(path)) continue;
      const image = new Image();
      image.src = "assets/art/Asta/animations/" + path;
      astaImages.set(path, image);
    }
  }
  const effects = new Image();
  effects.src = "assets/art/Ichigo%20TYBW/ichigo-battle-effects.png";
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let animation = null;
  let playback = 0;
  let timers = [];
  let finishMotion;
  let outcome = "";
  let woundUp = false;
  let idleStart;
  const knockedOut = new Set();

  function fitFormation() {
    const aspect = canvas.clientWidth / canvas.clientHeight;
    // Cover crops the sides on intermediate aspect ratios. Fit the formation inside that view.
    const fit = aspect > 4 / 3 && aspect < 2 ? aspect / 2 : 1;
    for (const [index, slot] of slots.entries()) {
      positions[index].x = Math.round(width / 2 + (slot.x - width / 2) * fit);
    }
  }
  fitFormation();
  new ResizeObserver(fitFormation).observe(canvas);

  function rect(context, color, x, y, w, h) {
    context.fillStyle = color;
    context.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function polygon(context, color, points) {
    context.fillStyle = color;
    context.beginPath();
    for (const [x, y] of points) context.lineTo(x, y);
    context.closePath();
    context.fill();
  }

  function ellipse(context, color, x, y, rx, ry) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  function drawScenery() {
    let seed = 810;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const sky = background.createLinearGradient(0, 0, 0, 200);
    sky.addColorStop(0, "#1c3947");
    sky.addColorStop(.54, "#4e7575");
    sky.addColorStop(1, "#c3aa7c");
    rect(background, sky, 0, 0, width, 320);
    ellipse(background, "#e0bd8655", moon.x, moon.y, 41, 41);
    ellipse(background, "#f2cc8f", moon.x, moon.y, 27, 27);

    for (let i = 0; i < 48; i++) {
      rect(background, i % 3 ? "#b2c1b624" : "#e9cba92e", random() * width, 25 + random() * 120, 7 + random() * 48, 1 + random() * 3);
    }

    const ridges = [
      ["#547579", 170, 95, 16], ["#3d6268", 190, 132, 22], ["#294b51", 207, 164, 20],
    ];
    for (const [color, floor, crest, range] of ridges) {
      const points = [[0, floor]];
      for (let x = 0; x <= width; x += 16) {
        const slope = 1 - Math.abs(x - 320) / 320;
        const y = crest + slope * 36 + Math.round(random() * range / 3) * 3;
        points.push([x, y]);
      }
      points.push([width, floor]);
      polygon(background, color, points);
    }

    for (let i = 0; i < 78; i++) {
      const x = Math.round(random() * width);
      const y = 181 + Math.round(random() * 32);
      const h = 6 + Math.round(random() * (x < 140 || x > 500 ? 44 : 20));
      const color = y > 198 ? "#213e3e" : "#355657";
      rect(background, color, x, y - h, 2, h);
      for (let tier = 0; tier < 3; tier++) {
        const top = y - Math.round(h * (1 - tier / 5));
        const spread = Math.max(2, Math.round(h * (tier + 3) / 20));
        polygon(background, color, [[x, top], [x - spread, top + h / 2], [x + spread, top + h / 2]]);
      }
    }

    rect(background, "#1b3539", 0, 204, width, 116);
    polygon(background, "#505a55", [[95, 207], [548, 207], [640, 289], [640, 320], [0, 320], [0, 291]]);
    polygon(background, "#696e61", [[105, 209], [536, 209], [640, 300], [640, 311], [0, 311], [0, 300]]);
    polygon(background, "#727363", [[101, 240], [540, 240], [640, 299], [640, 316], [0, 316], [0, 304]]);

    for (const y of [220, 235, 253, 275, 301]) {
      rect(background, "#505751", 0, y, width, 2);
      rect(background, "#84816c", 0, y + 2, width, 1);
    }
    for (let i = 0; i < 780; i++) {
      const x = Math.round(random() * width);
      const y = 209 + Math.round(random() * 111);
      const edge = Math.max(0, 101 - (y - 209) * 1.18);
      if (x > edge && x < width - edge) {
        rect(background, i % 3 ? "#272b2728" : "#d7c69b35", x, y, 1 + Math.round(random() * 5), 1);
      }
    }

    for (const x of [46, 580]) {
      rect(background, "#1a3032", x - 7, 185, 29, 35);
      rect(background, "#35494a", x, 101, 16, 111);
      rect(background, "#59635b", x, 101, 5, 111);
      rect(background, "#203437", x + 13, 101, 3, 111);
      rect(background, "#6d7466", x - 4, 98, 24, 5);
      rect(background, "#2a3d3d", x - 5, 210, 27, 8);
      rect(background, "#bd9b62", x - 8, 114, 32, 2);
      polygon(background, "#834436", [[x - 5, 116], [x + 21, 116], [x + 21, 165], [x + 8, 176], [x - 5, 165]]);
      rect(background, "#a76147", x - 4, 116, 4, 47);
      polygon(background, "#d0a66b", [[x + 8, 126], [x + 15, 139], [x + 8, 152], [x + 1, 139]]);
      polygon(background, "#834436", [[x + 8, 131], [x + 12, 139], [x + 8, 147], [x + 4, 139]]);
    }
    const shade = background.createLinearGradient(0, 279, 0, 320);
    shade.addColorStop(0, "#181e2100");
    shade.addColorStop(1, "#181e2190");
    rect(background, shade, 0, 279, width, 41);
  }

  function drawDummy(x, tilt, active, time) {
    ctx.save();
    ctx.translate(Math.round(x), dummy.y - 1);
    ctx.scale(dummyScale, dummyScale);
    ctx.rotate(tilt);
    polygon(ctx, "#29302c", [[-31, 0], [31, 0], [24, -11], [-24, -11]]);
    rect(ctx, "#42473a", -23, -11, 46, 6);
    rect(ctx, "#362720", -5, -79, 12, 70);
    rect(ctx, "#986b42", -4, -79, 5, 69);
    polygon(ctx, "#503425", [[-36, -64], [-16, -75], [17, -75], [34, -65], [35, -55], [15, -57], [-14, -57], [-35, -55]]);
    rect(ctx, "#bd8d48", -31, -66, 63, 5);
    polygon(ctx, "#795133", [[-19, -74], [19, -74], [23, -58], [16, -34], [0, -29], [-16, -34], [-23, -58]]);
    polygon(ctx, "#b48149", [[-17, -71], [16, -71], [18, -52], [13, -37], [-13, -37], [-18, -52]]);
    rect(ctx, "#4e3d2d", -19, -54, 38, 5);
    rect(ctx, "#ddbd78", -18, -54, 36, 2);
    polygon(ctx, "#6d4b30", [[-15, -83], [-10, -99], [9, -99], [16, -85], [10, -75], [-10, -75]]);
    polygon(ctx, "#c49655", [[-11, -82], [-8, -96], [8, -96], [12, -85], [7, -78], [-8, -78]]);
    polygon(ctx, "#e2bd71", [[-11, -93], [-7, -97], [11, -97], [15, -92], [14, -88], [-15, -88]]);
    rect(ctx, "#865539", -7, -84, 14, 2);
    rect(ctx, "#55412c", -7, -89, 3, 3);
    rect(ctx, "#55412c", 4, -89, 3, 3);
    rect(ctx, "#cd9b57", -10, -45, 21, 2);
    rect(ctx, "#e9cf8b", -29, -65, 4, 7);
    rect(ctx, "#e9cf8b", 25, -65, 4, 7);
    if (active) {
      const glow = time < 200 ? "#d68c53" : "#e9b377";
      rect(ctx, glow, -9, -63, 18, 2);
    }
    ctx.restore();
  }

  function fraction(value, start, end) {
    return Math.max(0, Math.min((value - start) / (end - start), 1));
  }

  function smooth(value) {
    return value * value * (3 - 2 * value);
  }

  function poseAt(poses, age) {
    return poses.findLast(([start]) => age >= start)[1];
  }

  function drawAsta(clip, index, x, y, scale, { angle = 0, facing = 1, blend = "source-over",
    breath = 1, sway = 0, opacity = 1, stretchY = 1, filter = "none" } = {}) {
    const [[path, w, h, ax, ay], dx, dy, , flip] = astaBattleArt[clip][index];
    const image = astaImages.get(path);
    if (!image.naturalWidth) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = blend;
    ctx.globalAlpha = opacity;
    ctx.filter = filter;
    ctx.translate(Math.round(x * bitmapScale) / bitmapScale, Math.round(y * bitmapScale) / bitmapScale);
    ctx.rotate(angle);
    ctx.scale(scale * facing * (flip.includes("H") ? -1 : 1), scale * stretchY * (flip.includes("V") ? -1 : 1));
    ctx.transform(1, 0, sway, breath, 0, 0);
    ctx.drawImage(image, dx - ax, dy - ay, w, h);
    ctx.restore();
  }

  function drawAstaStand(x, y, idleAge, facing) {
    if (knockedOut.has("asta")) {
      drawAsta("ko", 0, x, y, heroScale, { facing });
      return;
    }
    const phase = idleAge / astaIdleCycle * Math.PI * 2;
    // Breathe around the AIR sprite origin to keep his feet in place.
    drawAsta("idle", poseAt(astaIdleFrames, idleAge), x, y, heroScale,
      { facing, breath: 1 + (1 - Math.cos(phase)) * .014, sway: .018 * Math.sin(phase) });
  }

  function drawAstaThrust(x, y, facing) {
    const [[formPath]] = astaBattleArt.blackThrustForm[0];
    const [[posePath, width, height, axisX, axisY]] = astaBattleArt.meteorite[8];
    const form = astaImages.get(formPath);
    const pose = astaImages.get(posePath);
    if (!form.naturalWidth || !pose.naturalWidth) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x * bitmapScale) / bitmapScale, Math.round(y * bitmapScale) / bitmapScale);
    ctx.scale(heroScale * facing, heroScale);
    ctx.translate(-axisX, -axisY);

    // The wing and transformed head come from the Black Form Meteorite source.
    // Keep the complete original thrust silhouette from the neck down.
    ctx.save();
    ctx.translate(24, -9);
    ctx.beginPath();
    for (const [wingX, wingY] of [[5, 2], [26, 2], [45, 15], [39, 25], [34, 34], [22, 29], [10, 16]]) {
      ctx.lineTo(wingX, wingY);
    }
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(form, 0, 0);
    ctx.restore();
    ctx.drawImage(pose, 0, 21, width, height - 21, 0, 21, width, height - 21);
    ctx.drawImage(form, 37, 13, 20, 17, 56, 5, 20, 17);
    ctx.restore();
  }

  function meteoritePosition(age, aim) {
    const thrust = fraction(age, meteoriteBeats.thrust, meteoriteTiming.impact) ** 2;
    const pass = 1 - (1 - fraction(age, meteoriteTiming.impact, meteoriteBeats.pass)) ** 2;
    const retreat = smooth(fraction(age, meteoriteBeats.retreat, meteoriteBeats.home));
    const contact = Math.max(0, aim.length - 94);
    // Keep the fighter well clear of the blast, with room for the extended blade.
    const aspect = canvas.clientWidth / canvas.clientHeight;
    const edge = aspect > 4 / 3 && aspect < 2 ? height * aspect / 2 : width / 2;
    const targetOffset = (dummy.x - width / 2) * aim.facing;
    const room = edge - 114 - targetOffset;
    const landing = aim.length + Math.max(49, Math.min(91, room));
    const distance = contact * thrust + (landing - contact) * pass;
    return aim.point(distance * (1 - retreat) / (aim.length || 1));
  }

  function drawAstaEffect(clip, progress, x, y, scale, style) {
    if (progress < 0 || progress >= 1) return;
    const frame = Math.floor(progress * astaBattleArt[clip].length);
    drawAsta(clip, frame, x, y, scale, style);
  }

  function drawMeteoriteCharge(age, fighter, aim) {
    const plant = (age - meteoriteBeats.plant) / 480;
    const swordX = asta.x + 12 * aim.facing;
    const contact = (age - meteoriteBeats.plant) / 200;
    drawAstaEffect("swordContact", contact, swordX, asta.y - 1, .27,
      { blend: "lighter", stretchY: .56, opacity: .95 * (1 - contact) });
    drawAstaEffect("meteoriteShockwave", plant, swordX, asta.y, .29 + .28 * plant,
      { blend: "lighter", stretchY: .61, opacity: .8 * (1 - plant) });
    drawAstaEffect("meteoriteCracks", (age - meteoriteBeats.plant) / 900, swordX, asta.y, .30,
      { blend: "multiply", stretchY: .48, opacity: .78 });
    const wisps = (age - meteoriteBeats.plant) / 560;
    drawAstaEffect("meteoriteWisps", wisps, asta.x, asta.y - 18, 1.3,
      { blend: "lighter", opacity: .83 * (1 - wisps) });
    const flare = (age - meteoriteBeats.plant - 300) / 590;
    drawAstaEffect("meteoriteFlare", flare, asta.x, asta.y - 37, .38,
      { blend: "lighter", opacity: .64 * (1 - flare) });
    const aura = (age - meteoriteBeats.plant - 245) / 790;
    drawAstaEffect("meteoriteAura", aura, fighter.x, fighter.y - 38, .45,
      { blend: "lighter", opacity: .72 * (1 - aura ** 3) });
    const wind = (age - 970) / 600;
    drawAstaEffect("blackWind", wind, asta.x, asta.y - 12, .74,
      { blend: "lighter", opacity: .82 * (1 - wind) });
    const transform = (age - meteoriteBeats.transform + 90) / 440;
    drawAstaEffect("blackLightning", transform, asta.x, asta.y + 13, .44,
      { blend: "lighter", filter: "hue-rotate(180deg) saturate(1.6)", opacity: .78 * (1 - transform ** 2) });
  }

  function drawBlackThrust(age, fighter, aim) {
    const thrust = (age - meteoriteBeats.thrust) / (meteoriteTiming.impact - meteoriteBeats.thrust);
    if (thrust < 0 || thrust >= 1) return;
    const bladeX = fighter.x + 76 * aim.facing;
    const bladeY = fighter.y - 22;
    drawMeteoriteGlow(bladeX, bladeY, 63, .28 * Math.sin(Math.PI * thrust));
    drawAstaEffect("blackDust", thrust, fighter.x - 25 * aim.facing, fighter.y, .51,
      { blend: "lighter", filter: "sepia(1) saturate(3) hue-rotate(325deg)", opacity: .62 * (1 - thrust) });
    drawAstaEffect("meteoriteFlare", .26 + .51 * thrust, bladeX - 35 * aim.facing, bladeY, .27,
      { blend: "lighter", angle: aim.angle, stretchY: .28, opacity: .63 * Math.sin(Math.PI * thrust) });
    drawAstaEffect("blackSlashArc", thrust, bladeX, bladeY, .24,
      { blend: "lighter", angle: aim.angle - aim.facing * Math.PI / 2, facing: aim.facing,
        stretchY: .45, opacity: .74 * (1 - thrust) });
  }

  function drawMeteoriteGlow(x, y, radius, opacity) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(255, 40, 63, ${opacity})`);
    glow.addColorStop(1, "rgba(255, 15, 38, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function paintMeteoritePortrait(panel, progress, opacity) {
    const { left, top, width: panelWidth, height: panelHeight } = panel;
    const x = left + panelWidth / 2;
    const y = top + panelHeight / 2;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = "#17060b";
    ctx.fillRect(left, top, panelWidth, panelHeight);
    ctx.restore();
    drawAstaEffect("meteoritePortraitStreaks", progress, x, y, panelHeight / 400,
      { blend: "lighter", stretchY: 1.28, opacity: .78 * opacity });
    drawAsta("meteoritePortrait", 0, x - 51, y + 18, panelHeight * .78 / 317, { opacity });
  }

  function drawMeteoriteEmbers(age, x, y) {
    const life = age / 780;
    if (life >= 1) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "#ff4c55";
    for (let index = 0; index < 20; index++) {
      const angle = index * 2.39996;
      const speed = 52 + index % 5 * 18;
      const dx = Math.cos(angle) * speed;
      const dy = Math.sin(angle) * speed * .68 - 32;
      const distance = .15 + .85 * life;
      const endX = x + dx * distance;
      const endY = y + dy * distance + 30 * life ** 2;
      ctx.globalAlpha = .86 * (1 - life);
      ctx.lineWidth = index % 3 === 0 ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(endX - dx * .10 * (1 - life), endY - dy * .10 * (1 - life));
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMeteoriteImpact(age, bladeY, targetY, quiet) {
    const contact = age / 225;
    drawAstaEffect("swordContact", contact, dummy.x, bladeY, quiet ? .24 : .31,
      { blend: "lighter", angle: -.28, stretchY: .63, opacity: .88 * (1 - contact) });
    const burst = age / 770;
    const light = "lighter";
    drawAstaEffect("meteoriteEnergy", burst, dummy.x, targetY, quiet ? .29 : .45 + .31 * burst,
      { blend: light, opacity: 1 - burst });
    if (quiet) return;

    const ground = dummy.y - 2;
    const flare = age / 540;
    if (flare < 1) {
      drawMeteoriteGlow(dummy.x, bladeY, 92 + 44 * flare, .38 * (1 - flare));
      drawAstaEffect("meteoriteFlare", flare, dummy.x, bladeY, .34,
        { blend: light, stretchY: .45, opacity: .76 * (1 - flare) });
    }
    const ring = age / 620;
    drawAstaEffect("meteoriteAura", ring, dummy.x, ground - 5, .35 + .52 * ring,
      { blend: light, stretchY: .43, opacity: .84 * (1 - ring) });
    drawMeteoriteEmbers(age, dummy.x, bladeY);

    const waves = age / 655;
    drawAstaEffect("meteoriteCracks", age / 1140, dummy.x, ground, .72,
      { blend: "multiply", stretchY: .47, opacity: .85 * (1 - age / 1140) });
    drawAstaEffect("meteoriteShockwave", waves, dummy.x, ground, .49 + waves * .61,
      { blend: light, filter: "sepia(1) saturate(3) hue-rotate(325deg)", stretchY: .62, opacity: .82 * (1 - waves) });
    const rocks = (age - 240) / 765;
    drawAstaEffect("meteoriteRocks", rocks, dummy.x, ground + 5, .68,
      { opacity: .98 * (1 - rocks ** 2) });
    const debris = (age - 280) / 760;
    drawAstaEffect("meteoriteDebris", debris, dummy.x, targetY + 11, .68 + .41 * debris,
      { opacity: .97 * (1 - debris ** 2) });

    const bolt = (age - 210) / 235;
    drawAstaEffect("meteoriteBolt", bolt, dummy.x, ground, .63,
      { blend: light, filter: "hue-rotate(145deg) saturate(1.6)", opacity: .83 * (1 - bolt) });
    const blast = (age - 290) / 900;
    drawAstaEffect("meteoriteExplosion", blast, dummy.x, ground + 11, .71,
      { opacity: 1 - smooth(fraction(blast, .42, 1)) });
  }

  function drawEffect(clip, elapsed, duration, x, y, scale, opacity = 1,
    { angle = 0, facing = 1, stretchY = 1, pivotX = 96, pivotY = 88 } = {}) {
    if (elapsed < 0 || elapsed >= duration || !effects.complete || !effects.naturalWidth) return;
    const [first, count] = effectsClips[clip];
    const frame = first + Math.floor(elapsed / duration * count);
    const cellWidth = 192;
    const cellHeight = 176;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(facing * scale, scale * stretchY);
    ctx.drawImage(effects, frame % 8 * cellWidth, Math.floor(frame / 8) * cellHeight,
      cellWidth, cellHeight, -pivotX, -pivotY, cellWidth, cellHeight);
    ctx.restore();
  }

  function paint(time) {
    const move = animation?.name ?? "";
    const age = animation ? fraction(time - animation.start, 0, animation.duration) * motions[move].duration : 0;
    const quiet = reducedMotion.matches;
    const idling = !quiet && (!move || move === "windup") && outcome !== "defeat";
    if (idleStart === undefined || !idling) idleStart = time;
    const idleAge = (time - idleStart) % idleCycle;
    const astaIdleAge = quiet ? 0 : time % astaIdleCycle;
    if (move === "ultimate") {
      ultimate.paint(age, scenery, drawDummy, quiet, () => {
        ellipse(ctx, "#1a1e20a8", asta.x, asta.y, 23.5 * heroScale, 3.5 * heroScale);
        drawAstaStand(asta.x, asta.y, astaIdleAge, aimBetween(asta, dummy).facing);
      });
      requestAnimationFrame(paint);
      return;
    }
    const breathPhase = idleAge / idleCycle * Math.PI * 2;
    const breath = 1 + (1 - Math.cos(breathPhase)) * .014;
    const sway = Math.sin(breathPhase) * .018;
    const hitAt = motions[move]?.impact ?? 0;
    const impactAge = age - hitAt;
    const recoil = smooth(fraction(impactAge, 0, 90)) * (1 - smooth(fraction(impactAge, 110, 330)));
    let heroFrame = poseAt(idleFrames, idleAge);
    const isAsta = animation?.actor === "asta";
    const acting = isAsta ? asta : hero;
    const aim = aimBetween(acting, dummy);
    let fighter = acting;
    let astaClip;
    let astaFrame;
    let astaShadowY;
    let tilt = woundUp ? .16 : 0;
    if (move === "attack") {
      heroFrame = poseAt(attackFrames, age);
      astaClip = "attack";
      astaFrame = poseAt(astaAttackPoses, age);
      const approach = quiet ? 0 : smooth(fraction(age, 0, 350)) - smooth(fraction(age, 695, 1040));
      const reach = Math.max(0, aim.length - 51) / (aim.length || 1);
      fighter = aim.point(approach * reach);
    }
    if (move === "bull-thrush") {
      [astaClip, astaFrame] = poseAt(bullPoses, age);
      if (!quiet) {
        const leap = fraction(age, 465, hitAt);
        const advance = smooth(leap) - smooth(fraction(age, 1240, 1640));
        fighter = aim.point(advance * Math.max(0, 1 - 58 / (aim.length || 1)));
        astaShadowY = fighter.y;
        fighter.y -= 72 * Math.sin(Math.PI * leap);
      }
    }
    if (move === "black-meteorite") {
      [astaClip, astaFrame] = poseAt(meteoritePoses, age);
      if (!quiet) fighter = meteoritePosition(age, aim);
    }
    if (move === "guard" || move === "block") {
      heroFrame = age < 105 ? 9 : 10;
      astaClip = "guard";
      astaFrame = 0;
    }
    if (move === "getsuga") heroFrame = poseAt(getsugaFrames, age);
    if (move === "attack" || move === "getsuga" || move === "bull-thrush" || move === "black-meteorite") {
      tilt += .24 * recoil;
    }
    if (move === "windup") tilt = .16 * smooth(fraction(age, 0, 380));
    if (move === "swing" || move === "block") {
      tilt = .16 - .43 * smooth(fraction(age, 200, hitAt)) + .27 * smooth(fraction(age, hitAt + 60, 745));
      if (!quiet) fighter = aim.point(-recoil * (move === "block" ? 3 : 11) / (aim.length || 1));
    }
    if (move === "swing" && impactAge >= 0 && impactAge < 240) {
      heroFrame = 16;
      astaClip = "hurt";
      astaFrame = 0;
    }
    if (outcome === "victory") tilt = 1.19;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scenery, 0, 0);
    if (move === "black-meteorite" && !quiet) {
      const dim = fraction(age, 0, 270) * (1 - fraction(age, meteoriteBeats.retreat, meteoriteBeats.revert));
      rect(ctx, `rgba(13, 15, 21, ${dim * .45})`, 0, 0, width, height);
      if (age < meteoritePortraitDuration) ultimate.drawCutIn(age, meteoritePortraitDuration, paintMeteoritePortrait);
    }
    const { x: heroX, y: heroY } = isAsta ? hero : fighter;
    const { x: astaX, y: astaY } = isAsta ? fighter : asta;
    const heroCenter = fighter.y - 32 * heroScale;
    const dummyCenter = dummy.y - 67 * dummyScale;
    ellipse(ctx, "#1a1e20a8", heroX, heroY, 23.5 * heroScale, 3.5 * heroScale);
    ellipse(ctx, "#1a1e20a8", dummy.x, dummy.y, 44 * dummyScale, 7 * dummyScale);
    drawDummy(dummy.x, tilt, woundUp || move === "windup", age);
    if (knockedOut.has("ichigo")) {
      if (ichigoKo.naturalWidth) ctx.drawImage(ichigoKo, Math.round(heroX - 34 * heroScale),
        Math.round(heroY - 19 * heroScale), 68 * heroScale, 27 * heroScale);
    } else if (atlas.naturalWidth) {
      ctx.save();
      const pose = isAsta ? poseAt(idleFrames, idleAge) : heroFrame;
      ctx.translate(Math.round(heroX * bitmapScale) / bitmapScale, Math.round(heroY * bitmapScale) / bitmapScale);
      // Breathe around the foot anchor so changes above it never slide the stance.
      ctx.transform(aim.facing, 0, sway * aim.facing, breath, 0, 0);
      ctx.drawImage(atlas, pose % 6 * 128, Math.floor(pose / 6) * 80, 128, 80,
        -58 * heroScale, -66 * heroScale, 128 * heroScale, 80 * heroScale);
      ctx.restore();
    }
    ellipse(ctx, "#1a1e20a8", astaX, astaShadowY ?? astaY, 23.5 * heroScale, 3.5 * heroScale);
    if (move === "black-meteorite" && !quiet && impactAge < 0) {
      drawMeteoriteCharge(age, fighter, aim);
      drawBlackThrust(age, fighter, aim);
    }
    if (isAsta && astaClip && !knockedOut.has("asta")) {
      const plant = age - meteoriteBeats.plant;
      const settle = move === "black-meteorite" && !quiet && plant >= 0 && plant < 165 ? 1 - plant / 165 : 0;
      if (astaClip === "meteorite" && astaFrame === 8) drawAstaThrust(astaX, astaY, aim.facing);
      else drawAsta(astaClip, astaFrame, astaX, astaY, heroScale, { facing: aim.facing, breath: 1 - settle * .07 });
    } else drawAstaStand(astaX, astaY, astaIdleAge, aimBetween(asta, dummy).facing);

    if (move === "attack" && !isAsta) {
      const x = dummy.x - 7 * aim.facing;
      drawEffect("swordHit", impactAge, 285, x, dummyCenter, quiet ? .49 : .78, .88,
        { angle: aim.angle, facing: aim.facing, stretchY: quiet ? 1 : 1.36 });
      if (!quiet) drawEffect("getsugaHit", impactAge, 195, x, dummyCenter, .4, .72,
        { angle: aim.angle, facing: aim.facing });
    }
    if (move === "attack" && isAsta) {
      const swing = (age - astaSwing) / 210;
      if (!quiet) drawAstaEffect("slash", swing, fighter.x + (19 + swing * 30) * aim.facing,
        fighter.y - 36, .44, { angle: aim.angle + aim.facing * (-.35 + .64 * swing), facing: aim.facing,
          blend: "lighter", opacity: .89 * (1 - swing ** 2) });
      const contact = impactAge / 225;
      drawAstaEffect("swordContact", contact, dummy.x, dummyCenter, quiet ? .22 : .31,
        { angle: aim.angle, facing: aim.facing, blend: "lighter", opacity: .85 * (1 - contact) });
    }
    if (move === "bull-thrush" && impactAge >= 0 && impactAge < 580) {
      const slam = impactAge / 580;
      drawAstaEffect("meteoriteShockwave", slam, dummy.x, dummy.y - 2, .38 + .32 * slam,
        { blend: "lighter", stretchY: .60, opacity: .89 * (1 - slam) });
      if (!quiet) drawAstaEffect("meteoriteDebris", slam, dummy.x, dummyCenter + 18, .64,
        { opacity: .93 * (1 - slam) });
    }
    if (move === "black-meteorite") {
      if (impactAge >= 0) drawMeteoriteImpact(impactAge, dummy.y - 24, dummyCenter, quiet);
      const revert = (age - meteoriteBeats.revert) / 360;
      if (!quiet) drawAstaEffect("blackRevertEffect", revert, astaX, astaY, 1.48,
        { opacity: .88 * (1 - revert) });
    }
    if (move === "getsuga") {
      const release = getsugaRelease;
      if (!quiet) {
        drawEffect("charge", age - getsugaCharge, release - getsugaCharge, heroX + 23 * aim.facing, heroCenter - 6, .96, .85);
        // This sheet's leading ground contact is near pixel (164, 170) within its cell.
        // Move that contact from just in front of the caster's feet to the target's feet.
        const start = Math.min(.45, 28 / (aim.length || 1));
        const travel = fraction(age, release, hitAt);
        const contact = aim.point(start + (1 - start) * travel);
        drawEffect("projectile", age - release, hitAt - release + 125, contact.x, contact.y, .94,
          1 - .72 * fraction(age, hitAt + 10, hitAt + 125),
          { angle: aim.angle, facing: aim.facing, pivotX: 164, pivotY: 170 });
      }
      drawEffect("getsugaHit", impactAge, 340, dummy.x + 4 * aim.facing, dummyCenter, quiet ? .6 : 1.18, .86,
        { angle: aim.angle, facing: aim.facing });
    }
    if (move === "block") drawEffect("guardHit", impactAge, 270, fighter.x + 20 * aim.facing, heroCenter - 5, .55, .88,
      { angle: aim.angle, facing: aim.facing });
    if (move === "swing") drawEffect("dummyHit", impactAge, 300, fighter.x + 8 * aim.facing, heroCenter - 5, .42, .75,
      { angle: aim.angle, facing: -aim.facing });
    requestAnimationFrame(paint);
  }

  drawScenery();
  requestAnimationFrame(paint);

  function cancel() {
    playback++;
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    animation = null;
    finishMotion?.();
    finishMotion = undefined;
  }

  return {
    async play(name, actor, onImpact) {
      const token = ++playback;
      if (name === "ultimate") await ultimate.ready;
      if (token !== playback) return;
      const motion = motions[name];
      const duration = reducedMotion.matches ? Math.round(motion.duration * .32) : motion.duration;
      const delay = (time) => Math.round(duration * time / motion.duration);
      animation = { name, actor, duration, start: performance.now() };
      const cues = name === "attack" && actor === "asta" ? astaAttackSounds : soundCues[name] ?? [];
      for (const [time, clip] of cues) {
        if (time === 0) audio.play(clip);
        else timers.push(setTimeout(() => audio.play(clip), delay(time)));
      }
      if (onImpact) timers.push(setTimeout(onImpact, delay(motion.impact)));
      return new Promise((resolve) => {
        finishMotion = resolve;
        timers.push(setTimeout(cancel, duration));
      });
    },
    cancel,
    setKnockedOut(id, value) { if (value) knockedOut.add(id); else knockedOut.delete(id); },
    setOutcome(value) { outcome = value; },
    setWoundUp(value) { woundUp = value; },
  };
}
