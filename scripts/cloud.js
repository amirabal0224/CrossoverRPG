"use strict";

function cloudTrack(id, frameTime, holds) {
  const { frames } = cloudAnimationCatalog.nv.find((clip) => clip.id === id);
  let duration = 0;
  const starts = frames.map((_, index) => {
    const start = duration;
    duration += frameTime + (holds[index] ?? 0);
    return start;
  });
  return { starts, duration, frameAt(age) { return starts.findLastIndex((start) => age >= start); } };
}

// One clean slash from the full combo, with the same impact beat as the party's Attack.
const cloudAttackPoses = [[0, 0], [90, 12], [175, 13], [250, 14], [355, 15],
  [540, 16], [594, 17], [642, 18], [690, 19], [736, 20], [779, 22], [825, 24],
  [898, 46], [968, 47], [1040, 48]];
const cloudLimit = cloudTrack("limit_atk", 62, {
  0: 125, 1: 100, 2: 100, 3: 100, 20: 35, 27: 45, 37: 75, 39: 650, 45: 185,
});
const cloudVictory = cloudTrack("win_before", 70, {});
const cloudVictoryPose = cloudTrack("win", 170, {});
// Spark centers measured from each source frame's foot anchor, in native pixels.
const cloudLimitContacts = [[20, 102, 37], [27, 117, 31], [37, 124, 37]];
const cloudLimitHits = cloudLimitContacts.map(([frame]) => cloudLimit.starts[frame]);
const cloudLimitBlast = { start: cloudLimitHits.at(-1) + 205, duration: 690 };
const cloudTiming = {
  firaga: { duration: 1700, impact: 1060 },
  "limit-burst": { duration: cloudLimit.duration, impact: cloudLimitHits.at(-1) },
};
const limitRelease = 740;
const cloudIdleCycle = 1500;
const cloudIdlePoses = [[0, 0], [200, 1], [435, 2], [680, 3], [945, 2], [1190, 1], [1400, 0]];
const cloudSounds = {
  attack: [[440, "sword-swing"], [540, "sword-hit"]],
  "limit-burst": [
    ...cloudLimitHits.flatMap((time) => [[time - 85, "sword-swing"], [time, "sword-hit"]]),
    [cloudLimitBlast.start, "jujisho-blast"],
  ],
};

function createCloudRenderer(ctx, home, target, spriteStyle) {
  const root = "assets/art/Cloud%20Strife/animations/";
  const { nv: clips, sprites, battlePixels } = cloudAnimationCatalog;
  const animationFrames = Object.fromEntries(clips.map(({ id, frames }) => [id, frames]));
  function loadImage(image, path) {
    return new Promise((resolve) => {
      image.onload = resolve;
      image.onerror = resolve;
      image.src = root + path;
    });
  }
  const pixelAtlas = new Image();
  const ready = loadImage(pixelAtlas, "cloud-battle-pixels.png");
  const scale = spriteStyle.cloudScale();
  const facing = aimBetween(home, target).facing;
  const ratio = (age, from, to) => Math.max(0, Math.min(1, (age - from) / (to - from)));
  const ease = (progress) => progress * progress * (3 - 2 * progress);
  const indexAt = (clip, progress) => Math.min(animationFrames[clip].length - 1,
    Math.floor(progress * animationFrames[clip].length));
  function interpolate(start, end, progress) {
    return { x: start.x + (end.x - start.x) * progress, y: start.y + (end.y - start.y) * progress };
  }

  const strikePosition = (reach, rise, contactHeight) => ({
    x: target.x - facing * reach * scale,
    y: target.y - contactHeight + rise * scale,
  });
  const attackContact = strikePosition(68, 11, 17);
  const limitPositions = cloudLimitContacts.map(([, reach, rise]) => strikePosition(reach, rise, 45));

  function draw(clip, frame, position) {
    const [key] = animationFrames[clip][frame];
    const [, w, h, ax, ay] = sprites[key];
    if (!pixelAtlas.naturalWidth) return;
    ctx.save();
    // Limit Burst's moving shadow is part of the source animation.
    if (clip !== "limit_atk") {
      ctx.fillStyle = "#1a1e20a8";
      ctx.beginPath();
      ctx.ellipse(position.x, position.y, 18 * scale, 3 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.translate(Math.round(position.x), Math.round(position.y));
    ctx.scale(-facing * scale, scale);
    spriteStyle.drawCloud(ctx, pixelAtlas, battlePixels[key], -ax, -ay, w, h);
    ctx.restore();
  }

  function drawIdle(time, quiet, position) {
    const age = quiet ? 0 : time % cloudIdleCycle;
    const frame = cloudIdlePoses.findLast(([start]) => age >= start)[1];
    draw("idle", frame, position);
  }

  function paint({ move = "", age = 0, time, active = false, quiet, ko, victoryAge, position = home }) {
    if (ko) return draw("dead", 0, home);
    if (victoryAge !== null) {
      if (victoryAge < cloudVictory.duration) return draw("win_before", cloudVictory.frameAt(victoryAge), home);
      const age = quiet ? 0 : (victoryAge - cloudVictory.duration) % cloudVictoryPose.duration;
      return draw("win", cloudVictoryPose.frameAt(age), home);
    }
    if (!active) return drawIdle(time, quiet, home);
    if (move === "guard" || move === "block") {
      return draw("standby", indexAt("standby", ratio(age, 0, move === "guard" ? 540 : 760)), position);
    }
    if (move === "swing" && age >= 440 && age < 690) return draw("dying", 0, position);
    if (move === "attack") {
      const frame = cloudAttackPoses.findLast(([start]) => age >= start)[1];
      const travel = ease(ratio(age, 30, 475)) - ease(ratio(age, 785, 1040));
      return draw("atk", frame, quiet ? attackContact : interpolate(home, attackContact, travel));
    }
    if (move === "firaga") {
      if (age < 635) return draw("magic_standby", indexAt("magic_standby", ratio(age, 0, 635)), home);
      return draw("magic_atk", indexAt("magic_atk", ratio(age, 635, 1230)), home);
    }
    if (move === "limit-burst") {
      const frame = cloudLimit.frameAt(age);
      let foot = limitPositions[0];
      if (age < cloudLimitHits[0]) {
        foot = interpolate(home, foot, ease(ratio(age, cloudLimit.starts[11], cloudLimit.starts[19])));
      } else if (age >= cloudLimit.starts[41]) {
        foot = interpolate(limitPositions.at(-1), home, ease(ratio(age, cloudLimit.starts[41], cloudLimit.starts[45])));
      } else {
        const next = cloudLimitHits.findIndex((time) => time > age);
        foot = next < 0 ? limitPositions.at(-1) : interpolate(limitPositions[next - 1], limitPositions[next],
          ease(ratio(age, cloudLimitHits[next - 1] + 110, cloudLimitHits[next])));
      }
      if (quiet && age < cloudLimit.starts[41]) {
        const contact = cloudLimitHits.findLastIndex((time) => age >= time);
        foot = limitPositions[Math.max(0, contact)];
      } else if (quiet) {
        foot = home;
      }
      return draw("limit_atk", frame, foot);
    }
    if (move === "swing") return draw("standby", 0, position);
    return drawIdle(time, quiet, position);
  }

  function paintPortrait({ left: x, top: y, width, height }, progress, opacity) {
    const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
    gradient.addColorStop(0, "#2d1917");
    gradient.addColorStop(.55, "#8f2f1b");
    gradient.addColorStop(1, "#e69743");
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = "#ffc076";
    ctx.globalAlpha *= opacity * .4;
    for (let row = 0; row < 6; row++) {
      ctx.fillRect(x + ((row * 47 + progress * 280) % width), y + height * row / 6, 68, 2);
    }
    if (pixelAtlas.naturalWidth) {
      ctx.globalAlpha = opacity;
      const size = Math.min(width * .54, height * .55);
      const [frameX, frameY] = battlePixels["idle:0"];
      ctx.drawImage(pixelAtlas, frameX + 33, frameY + 4, 25, 26, x + width * .24, y + height * .32, size, size);
    }
  }

  function paintFire(age, quiet) {
    const { impact } = cloudTiming.firaga;
    if (age < 635 || age > impact + 490) return;
    const flight = ratio(age, 635, impact);
    const hit = ratio(age, impact, impact + 490);
    const release = { x: home.x + facing * 22, y: home.y - 39 };
    const contact = { x: target.x, y: target.y - 46 };
    const point = interpolate(release, contact, flight);
    const x = point.x;
    const y = point.y - 16 * Math.sin(Math.PI * flight);
    const size = age < impact ? 12 + flight * 7 : 24 + 19 * hit;
    ctx.save();
    ctx.globalAlpha = 1 - hit;
    const fire = ctx.createRadialGradient(x, y, 1, x, y, size);
    fire.addColorStop(0, "#fff1b0");
    fire.addColorStop(.37, "#ffb238");
    fire.addColorStop(.67, "#f24a18cc");
    fire.addColorStop(1, "#ac1a1000");
    if (!quiet || age >= impact) {
      ctx.fillStyle = fire;
      ctx.fillRect(x - size, y - size, size * 2, size * 2);
    }
    if (!quiet) {
      ctx.fillStyle = "#ffb54c";
      for (let spark = 0; spark < 10; spark++) {
        const angle = spark * Math.PI * .2;
        const spread = size * (.55 + hit);
        ctx.fillRect(x + Math.cos(angle) * spread, y + Math.sin(angle) * spread - 12 * hit, 3, 3);
      }
    }
    ctx.restore();
  }

  function paintLimitImpact(age, quiet) {
    ctx.save();
    ctx.translate(target.x, target.y - 45);
    ctx.scale(facing, 1);
    ctx.lineCap = "round";
    for (const [strike, time] of cloudLimitHits.entries()) {
      const final = strike === cloudLimitHits.length - 1;
      const duration = final ? 650 : 570;
      const elapsed = age - time;
      if (elapsed < 0 || elapsed >= duration) continue;
      const fade = ratio(elapsed, 130, duration);
      const rise = [24, -5, -31][strike];
      ctx.globalAlpha = (quiet ? .55 : .94) * (1 - fade);
      for (const [color, width] of [["#a73b16", final ? 9 : 7], ["#f77625", final ? 5 : 3.5], ["#ffd08a", 1.35]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width * (1 - .60 * fade);
        ctx.beginPath();
        ctx.moveTo(-37, -rise);
        ctx.quadraticCurveTo(0, 0, final ? 37 : 30, rise);
        ctx.stroke();
      }
    }
    ctx.restore();
    const blast = age - cloudLimitBlast.start;
    if (blast >= 0 && blast < cloudLimitBlast.duration) paintLimitBlast(blast, quiet);
  }

  function paintLimitBlast(age, quiet) {
    const life = age / cloudLimitBlast.duration;
    const spread = ease(ratio(life, 0, .82));
    const fade = 1 - ratio(life, .28, 1);
    ctx.save();
    ctx.translate(target.x, target.y - 45);
    ctx.globalAlpha = .82 * fade;
    const radius = (quiet ? 23 : 20 + 57 * spread);
    const flash = ctx.createRadialGradient(0, 0, 1, 0, 0, radius);
    flash.addColorStop(0, "#fff1b8");
    flash.addColorStop(.30, "#ffb140");
    flash.addColorStop(.64, "#e96426dc");
    flash.addColorStop(1, "#56272b00");
    ctx.fillStyle = flash;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    if (!quiet) {
      ctx.strokeStyle = "#ff973f";
      ctx.lineWidth = 1 + 2.6 * fade;
      ctx.beginPath();
      ctx.ellipse(0, 43, 13 + 72 * spread, 3 + 12 * spread, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 18; i++) {
        const angle = i * 2.4;
        const distance = (33 + i % 6 * 11) * spread;
        const x = Math.cos(angle) * distance;
        const y = Math.sin(angle) * distance * .8 - 15 * spread;
        ctx.fillStyle = i % 3 === 0 ? "#ffe7ae" : "#ed7838";
        ctx.fillRect(Math.round(x), Math.round(y), i % 3 === 0 ? 4 : 2, 2);
      }
    }
    ctx.restore();
  }

  return { ready, paint, paintPortrait, paintFire, paintLimitImpact };
}
