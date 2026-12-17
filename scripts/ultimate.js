"use strict";

const ultimateTiming = { duration: 4550, impact: 2910 };
const ultimateBeats = {
  teleport: 790, charge: 1140, hold: 2030, slash: 2690, release: 2722, followThrough: 3000, recovery: 3920,
};

function createIchigoUltimate(ctx, hero, dummy, heroScale, moon, spriteStyle) {
  const bodyActions = new Set([1400, 1401, 1402, 3000, 3001]);
  const images = new Map();
  const root = "assets/art/Ichigo%20TYBW/";
  const clips = Object.fromEntries(Object.entries(ichigoUltimateArt).map(([id, frames]) => [id, {
    frames: frames.filter((frame) => frame[3] !== 0),
    ticks: frames.reduce((total, frame) => total + (frame[3] === 0 ? 0 : Math.max(1, frame[3])), 0),
  }]));
  const paths = new Set(Object.values(clips).flatMap(({ frames }) => frames.flatMap(([sprite]) => sprite ? [sprite[0]] : [])));
  const ready = Promise.all([...paths].map((path) => new Promise((resolve) => {
    const image = new Image();
    images.set(path, image);
    image.onload = resolve;
    image.onerror = resolve;
    image.src = root + path;
  })));

  const limit = (value) => Math.max(0, Math.min(value, 1));
  const fade = (age, start, end) => limit((age - start) / (end - start));
  const ease = (value) => value * value * (3 - 2 * value);

  function draw(action, progress, x, y, { scale = 1, opacity = 1, light = false, center = false,
    angle = 0, stretchY = 1, facing = 1, blend = light ? "lighter" : "source-over", paintContent } = {}) {
    if (opacity <= 0) return;
    const { frames, ticks } = clips[action];
    let index = Math.min(Math.floor(limit(progress) * ticks), ticks - 1);
    const frame = frames.find((entry) => {
      index -= Math.max(1, entry[3]);
      return index < 0;
    }) ?? frames.at(-1);
    const [sprite, dx, dy, , flip, sx, sy, rotation] = frame;
    if (!sprite) return;
    const [path, w, h, ax, ay] = sprite;
    const image = images.get(path);
    if (!image?.complete || !image.naturalWidth) return;
    ctx.save();
    ctx.imageSmoothingEnabled = light;
    ctx.globalAlpha = limit(opacity);
    ctx.globalCompositeOperation = blend;
    ctx.translate(Math.round(x + dx * scale), Math.round(y + dy * scale));
    ctx.rotate((angle + rotation) * Math.PI / 180);
    ctx.scale(sx * facing * (flip.includes("H") ? -1 : 1), sy * stretchY * (flip.includes("V") ? -1 : 1));
    const left = -(center ? w / 2 : ax) * scale;
    const top = -(center ? h / 2 : ay) * scale;
    const width = w * scale;
    const height = h * scale;
    ctx.drawImage(bodyActions.has(action) ? spriteStyle.sharpenCharacter(image) : image, left, top, width, height);
    if (paintContent) {
      // Match the slanted opening in the original frame art.
      ctx.beginPath();
      ctx.moveTo(left, top);
      ctx.lineTo(left + width * .632, top);
      ctx.lineTo(left + width, top + height);
      ctx.lineTo(left + width * .368, top + height);
      ctx.closePath();
      ctx.clip();
      paintContent({ left, top, width, height });
    }
    ctx.restore();
  }

  function glow(x, y, radius, brightness) {
    if (brightness <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const gold = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gold.addColorStop(0, `rgba(255, 196, 48, ${brightness})`);
    gold.addColorStop(.48, `rgba(255, 161, 18, ${brightness * .38})`);
    gold.addColorStop(1, "rgba(255, 145, 15, 0)");
    ctx.fillStyle = gold;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function drawCutIn(age, duration, paintPortrait) {
    const start = paintPortrait ? 0 : 50;
    const entrance = ease(fade(age, start, 280));
    const exit = ease(fade(age, duration - 165, duration));
    const x = 115 + 177 * entrance - 110 * exit;
    const progress = fade(age, start, duration);
    const opacity = entrance * (1 - exit);
    const panel = { scale: .48, center: true, opacity };
    const paintContent = paintPortrait && ((bounds) => paintPortrait(bounds, progress, opacity));
    glow(x, 154, 300, opacity * .31);
    draw(4075, progress, x, 171, { ...panel, opacity: opacity * .75, paintContent });
    if (!paintPortrait) draw(4080, progress, x, 171, panel);
    draw(4076, progress, x, 171, { ...panel, light: true });
  }

  function drawCrossImpact(x, y, angle, elapsed) {
    if (elapsed >= 600) return;
    const life = elapsed / 600;
    const expansion = ease(fade(life, 0, .66));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle * Math.PI / 180);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = .83 * (1 - life);
    for (const [color, thickness] of [["#ee9b35", 5], ["#fff1a9", 1.7]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness * (1 - life * .75);
      const span = 15 + 65 * expansion;
      ctx.beginPath();
      ctx.moveTo(-span, 0);
      ctx.lineTo(span, 0);
      ctx.moveTo(0, -span * .83);
      ctx.lineTo(0, span * .83);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffd367";
    for (let i = 0; i < 14; i++) {
      const direction = i * 2.4;
      const radius = (12 + (46 + i % 4 * 11) * expansion);
      const size = i % 3 === 0 ? 2 : 1;
      ctx.fillRect(Math.round(Math.cos(direction) * radius), Math.round(Math.sin(direction) * radius * .8),
        size * 2, size);
    }
    ctx.restore();
  }

  function paint(age, paintBackdrop, view, drawDummy, quiet, drawAlly) {
    const { duration, impact } = ultimateTiming;
    const { teleport, charge, hold, slash, release, followThrough, recovery: recover } = ultimateBeats;
    const hitProgress = fade(age, impact, recover + 130);
    const aftermath = fade(age, impact, duration);
    const hit = age >= impact;
    const approach = aimBetween(hero, dummy);
    const chargeX = moon.x - approach.facing * 67;
    const chargeY = moon.y + 9;
    const target = dummy.x;
    const hitY = dummy.y - 49;
    const launchOffset = Math.min(35, Math.abs(target - chargeX) / 2);
    const shot = aimBetween({ x: chargeX + approach.facing * launchOffset, y: chargeY - 45 },
      { x: target, y: hitY });
    const { facing } = shot;
    const angle = shot.angle * 180 / Math.PI;
    const aerialPose = { scale: heroScale, facing, angle };

    ctx.save();
    paintBackdrop();
    const { left, top, width, height } = view;
    const recovery = fade(age, recover + 60, duration);
    ctx.fillStyle = `rgba(15, 17, 25, ${quiet ? .15 : .48 * (1 - recovery)})`;
    ctx.fillRect(left, top, width, height);
    if (!quiet && age < teleport) drawCutIn(age, teleport);
    drawAlly();
    if (hit && !quiet) {
      draw(3067, aftermath, target, dummy.y, { facing, scale: .67, stretchY: .36, opacity: .82 * (1 - recovery) });
      glow(target, hitY, 170, .32 * (1 - aftermath));
    }
    drawDummy(target, hit ? .52 * (1 - hitProgress) : 0, false, age);

    if (quiet) {
      draw(hit ? 1401 : 1400, hit ? .6 : 1, hero.x, hero.y, { scale: heroScale, facing: approach.facing });
      if (hit) draw(3085, hitProgress, target, hitY, { facing, scale: .35, light: true, center: true, opacity: .53 });
      ctx.restore();
      return;
    }

    if (age < teleport) {
      draw(7406, fade(age, 0, 320), hero.x, hero.y - 33,
        { facing, scale: .6, light: true, center: true, opacity: .8 * (1 - fade(age, 110, 320)) });
      draw(3000, fade(age, 0, teleport), hero.x, hero.y, { scale: heroScale, facing: shot.facing });
    } else if (age < charge) {
      const dash = ease(fade(age, teleport, charge));
      draw(7025, dash, hero.x, hero.y - 31,
        { facing, scale: .52, light: true, center: true, opacity: 1 - dash });
      draw(7025, dash, chargeX, chargeY - 30,
        { facing, scale: .54, light: true, center: true, opacity: Math.sin(dash * Math.PI) });
      const jumpY = hero.y + (chargeY - hero.y) * dash - 12 * Math.sin(dash * Math.PI);
      draw(3001, dash, hero.x + (chargeX - hero.x) * dash, jumpY, { ...aerialPose, angle: angle * dash });
    } else if (age < slash) {
      const power = fade(age, charge, slash);
      const ring = fade(age, charge + 50, charge + 630);
      const cross = fade(age, charge + 180, slash);
      glow(chargeX + 29 * shot.facing, chargeY - 45, 295, .26 + cross * .40);
      draw(3095, ring, chargeX + 25 * shot.facing, chargeY - 40,
        { facing, scale: .28 + ring * .78, light: true, center: true, opacity: .8 * (1 - fade(age, charge + 550, charge + 1000)) });
      draw(3090, power * 2 % 1, chargeX + 7 * shot.facing, chargeY - 42,
        { facing, scale: .32, light: true, center: true, angle: -25 * facing, opacity: .58 });
      draw(3080, power, chargeX - 7 * shot.facing, chargeY - 18,
        { facing, scale: .56, light: true, center: true, angle: 90 * facing, opacity: .73 });
      draw(1900, .24 + cross * .42, chargeX + 28 * shot.facing, chargeY - 34,
        { facing, scale: .9, light: true, center: true, opacity: fade(age, charge + 180, charge + 410) });
      // Finish the original windup early enough to hold its final stance before releasing.
      draw(1400, fade(age, charge, hold), chargeX, chargeY, aerialPose);
    } else if (age < recover) {
      const launch = fade(age, release, impact);
      if (age >= release && !hit) {
        const { x: shotX, y: shotY } = shot.point(launch);
        const trail = shot.point(launch - 69 / (shot.length || 1));
        glow(shotX, shotY, 156, .40);
        draw(1900, .66 + launch * .28, chargeX + 28 * shot.facing, chargeY - 34,
          { facing, scale: .9, light: true, center: true, opacity: .85 * (1 - launch) });
        draw(3015, launch, trail.x, trail.y,
          { scale: .61, light: true, center: true, angle, facing: shot.facing, opacity: .66 });
        draw(1448, launch, shotX, shotY,
          { scale: .50 + .13 * launch, angle, facing: shot.facing, light: true });
      }
      draw(1401, fade(age, slash, followThrough), chargeX, chargeY, aerialPose);
    } else {
      const returnProgress = ease(fade(age, recover, recover + 285));
      draw(1402, recovery, chargeX + (hero.x - chargeX) * returnProgress,
        chargeY + (hero.y - chargeY) * returnProgress, { ...aerialPose, angle: angle * (1 - returnProgress) });
    }
    if (hit) {
      const firstBlast = fade(age, impact, impact + 480);
      draw(7050, firstBlast, target, hitY, { facing, scale: .59, light: true, center: true, opacity: .72 * (1 - firstBlast) });
      draw(3075, firstBlast, target, dummy.y - 3, { facing, scale: .67, light: true, opacity: .46 * (1 - firstBlast) });
      draw(1555, hitProgress, target - 14 * facing, hitY + 12,
        { facing, scale: .66 + hitProgress * .25, light: true, center: true, opacity: .45 * (1 - hitProgress) });
      draw(3085, hitProgress, target, hitY + 4,
        { facing, scale: .66 + hitProgress * .55, light: true, blend: "screen", center: true, opacity: .68 * (1 - hitProgress) });
      // Use the burning part of the source loop while Ichigo recovers, then fade it out.
      draw(3066, .13 + aftermath * .54, target - 8 * facing, dummy.y - 15,
        { facing, scale: .75, light: true, opacity: .65 * fade(age, impact, impact + 240) * (1 - fade(age, duration - 330, duration)) });
      drawCrossImpact(target, hitY, angle, age - impact);
    }

    ctx.fillStyle = `rgba(11, 14, 19, ${.88 * (1 - recovery)})`;
    ctx.fillRect(left, top, width, 18);
    ctx.fillRect(left, top + height - 18, width, 18);
    ctx.restore();
  }

  return { ready, paint, drawCutIn };
}
