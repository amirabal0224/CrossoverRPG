"use strict";

const sonicTiming = {
  attack: { duration: 925, impact: 540 },
  guard: { duration: 370 },
  spindash: { duration: 1000, impact: 530 },
  "super-sonic": { duration: 4430, impact: 3280 },
};
const sonicSuper = { transform: 420, launch: 1330, retreat: 3500, land: 4180 };
const sonicSuperHits = [1570, 2125, 2660, sonicTiming["super-sonic"].impact];
const sonicAttackHits = [275, sonicTiming.attack.impact];
const sonicSounds = {
  attack: [[75, "sonic-attack-voice"], [sonicAttackHits[0], "sonic-hit"],
    [sonicAttackHits[1], "sonic-follow-up-hit"]],
  spindash: [[245, "sonic-spin-release"], [sonicTiming.spindash.impact, "sonic-spin-hit"]],
  "super-sonic": [[0, "sonic-super-voice"], [sonicSuper.launch, "sonic-super-release"],
    ...sonicSuperHits.map((time, index) => [time,
      index === sonicSuperHits.length - 1 ? "sonic-super-hit" : "sonic-follow-up-hit"])],
};
const sonicCutIn = 590;

function createSonicRenderer(ctx, home, target) {
  const images = new Map();
  const clips = Object.fromEntries(Object.entries(sonicBattleArt).map(([name, frames]) => {
    let duration = 0;
    const poses = frames.map((frame) => {
      const [[path], , , ticks] = frame;
      if (!images.has(path)) {
        const image = new Image();
        image.src = "assets/art/Sonic/animations/" + path;
        images.set(path, image);
      }
      duration += Math.max(1, ticks);
      return { frame, end: duration };
    });
    return [name, { poses, duration }];
  }));
  const portrait = new Image();
  portrait.src = "assets/art/Sonic/source/Alternate%20Big%20Portrait/Alternate.png";
  const ready = Promise.allSettled([...images.values(), portrait].map((image) => image.decode()));
  const aim = aimBetween(home, target);
  const bodyWidth = .93;
  const bodyHeight = 1.06;
  const strike = (reach) => aimBetween(home, { x: target.x - aim.facing * reach, y: target.y });
  const jab = strike(51);
  const followUp = strike(39);
  const phase = (age, start, end) => Math.max(0, Math.min(1, (age - start) / (end - start)));
  const chest = { x: target.x, y: target.y - 49 };
  const hover = { x: home.x, y: home.y - 65 };
  const passes = [
    [sonicSuper.launch, 1680, hover, 68],
    [1920, 2230, { x: target.x - 79, y: target.y - 104 }, 62],
    [2460, 2770, { x: target.x + 107, y: target.y - 14 }, 60],
    [3030, sonicSuper.retreat, { x: target.x - 69, y: target.y - 150 }, 0],
  ].map(([start, exit, from, overshoot], index) => {
    const heading = aimBetween(from, chest);
    const contact = heading.point(1 - 41 / heading.length);
    const end = overshoot ? heading.point(1 + overshoot / heading.length) : contact;
    return { start, hit: sonicSuperHits[index], exit, from, contact, end, heading };
  });
  const returnApex = { x: (target.x + home.x) / 2, y: Math.min(home.y, target.y) - 114 };
  const landing = { x: home.x, y: home.y - 49 };
  const glide = (start, end, age, before, after) => aimBetween(start, end).point(phase(age, before, after));

  function superMotion(age) {
    const index = passes.findLastIndex(({ start }) => age >= start);
    const pass = passes[index];
    if (age >= sonicSuper.retreat) {
      const start = passes.at(-1).contact;
      const apexTime = sonicSuper.retreat + 260;
      return {
        core: age < apexTime ? glide(start, returnApex, age, sonicSuper.retreat, apexTime)
          : glide(returnApex, landing, age, apexTime, sonicSuper.land),
        heading: aimBetween(start, landing),
      };
    }
    if (age <= pass.exit) {
      const core = age < pass.hit ? glide(pass.from, pass.contact, age, pass.start, pass.hit)
        : glide(pass.contact, pass.end, age, pass.hit, pass.exit);
      return { core, heading: pass.heading, dash: age < pass.hit + 105 || pass.end !== pass.contact };
    }
    const next = passes[index + 1];
    return { core: glide(pass.end, next.from, age, pass.exit, next.start),
      heading: aimBetween(pass.end, next.from) };
  }

  function pose(name, tick) {
    const { poses } = clips[name];
    return (poses.find(({ end }) => tick < end) ?? poses.at(-1))?.frame;
  }

  function draw(frame, { x, y }, opacity = 1, scaleX = bodyWidth, scaleY = bodyHeight, facing = aim.facing) {
    if (!frame) return;
    const [[path, width, height, axisX, axisY], dx, dy, , flip] = frame;
    const image = images.get(path);
    if (!image.naturalWidth) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = opacity;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scaleX * facing * (flip.includes("H") ? -1 : 1),
      scaleY * (flip.includes("V") ? -1 : 1));
    ctx.drawImage(image, dx - axisX, dy - axisY, width, height);
    ctx.restore();
  }

  function drawDash(frame, core, heading, opacity = 1) {
    ctx.save();
    ctx.translate(core.x, core.y);
    ctx.rotate(heading.angle);
    draw(frame, { x: 0, y: 51 }, opacity, bodyWidth, bodyHeight, heading.facing);
    ctx.restore();
  }

  function paint({ time, quiet, ko, victoryAge, move, age = 0, position = home }) {
    const between = (start, end) => phase(age, start, end);
    const impact = sonicTiming[move]?.impact;
    let frame = pose("idle", quiet ? 0 : (time % 800) / 800 * clips.idle.duration);
    let trail = 0;
    let motion;
    if (ko) {
      frame = pose("ko", Infinity);
    } else if (victoryAge !== null) {
      frame = pose("victory", victoryAge * 60 / 1000);
    } else if (move === "attack") {
      const firstHit = sonicAttackHits[0];
      const followUpStart = 405;
      frame = age < followUpStart
        ? pose("attack", 5 * between(0, firstHit) + 12 * between(firstHit, followUpStart))
        : pose("attackFollowUp", 4 * between(followUpStart, impact) + 12 * between(impact, 810));
      if (age < followUpStart) {
        position = jab.point(quiet ? 1 : between(60, firstHit));
      } else {
        const advance = quiet ? 1 : between(followUpStart, impact);
        const retreat = quiet ? 1 : 1 - between(660, 890);
        position = jab.point(retreat);
        position.x += (followUp.point(retreat).x - position.x) * advance;
      }
    } else if (move === "spindash") {
      frame = pose("spindash", 30 * between(0, 245) + 28 * between(245, impact) + 54 * between(impact, 1000));
      trail = between(245, impact) - between(impact, 665);
      position = strike(29).point(quiet ? 1 : between(245, impact) - between(580, 875));
    } else if (move === "super-sonic") {
      const { transform, launch, land } = sonicSuper;
      if (age >= land) {
        frame = pose("superSonic", 112 + 21 * between(land, sonicTiming[move].duration));
      } else if (age < launch) {
        frame = pose("superSonic", 36 * between(0, transform) + 32 * between(transform, 930)
          + 20 * between(930, launch));
        if (!quiet) position = { x: home.x, y: home.y - 16 * between(140, transform) };
      } else if (quiet) {
        frame = pose("superSonic", 44);
      } else {
        motion = superMotion(age);
        const { core, dash } = motion;
        position = { x: core.x, y: core.y + 49 };
        frame = pose("superSonic", dash ? 88 + Math.floor(age / 37) % 24 : 37 + Math.floor(age / 56) % 30);
      }
    } else if (move === "guard" || move === "block") {
      frame = pose("guard", clips.guard.duration * between(0, sonicTiming.guard.duration));
    } else if (move === "swing" && age >= 440 && age < 680) {
      frame = pose("hurt", clips.hurt.duration * between(440, 680));
    }

    ctx.save();
    ctx.fillStyle = "#171d22a8";
    ctx.beginPath();
    ctx.ellipse(position.x, motion ? target.y : position.y, 20, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (!quiet && trail > 0) {
      for (const distance of [28, 14]) {
        const offset = aim.point(-distance / aim.length);
        draw(frame, { x: position.x + offset.x - home.x,
          y: position.y + offset.y - home.y }, trail * (distance === 28 ? .18 : .36));
      }
    }
    if (motion?.dash) {
      for (const offset of [52, 28]) {
        const ghostAge = Math.max(passes[0].start, age - offset);
        const ghost = superMotion(ghostAge);
        if (ghost.dash) drawDash(frame, ghost.core, ghost.heading, offset === 52 ? .23 : .43);
      }
      drawDash(frame, motion.core, motion.heading);
    } else {
      draw(frame, position, 1, bodyWidth, bodyHeight, motion?.heading.facing ?? aim.facing);
    }
  }

  function paintSuperEnergy(age) {
    const { transform, launch } = sonicSuper;
    if (age < transform - 80 || age >= sonicSuper.retreat) return;
    if (age >= launch) {
      const pass = passes.findLast(({ start }) => start <= age);
      if (age >= pass.exit) return;
      const from = superMotion(Math.max(pass.start, age - 91)).core;
      const to = superMotion(age).core;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy);
      if (length < 2) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = pass.end === pass.contact ? 1 - phase(age, pass.hit, pass.hit + 125) : .88;
      for (const [offset, width, color] of [[-8, 2, "#fcab47"], [0, 5, "#ffda6d"], [7, 2, "#fff5af"]]) {
        const x = -dy * offset / length;
        const y = dx * offset / length;
        const beam = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
        beam.addColorStop(0, "#ffb43a00");
        beam.addColorStop(1, color);
        ctx.strokeStyle = beam;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(from.x + x, from.y + y);
        ctx.lineTo(to.x + x, to.y + y);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    const life = phase(age, transform - 80, launch);
    ctx.save();
    const y = home.y - 57;
    const radius = 37 + 28 * life;
    const glow = ctx.createRadialGradient(home.x, y, 6, home.x, y, radius);
    glow.addColorStop(0, "#ffcf597e");
    glow.addColorStop(1, "#ff9e1a00");
    ctx.fillStyle = glow;
    ctx.fillRect(home.x - radius, y - radius, radius * 2, radius * 2);
    for (let i = 0; i < 7; i++) {
      const lift = (life * 1.6 + i / 7) % 1;
      const x = home.x + Math.sin(i * 2.4 + lift * 5) * (19 + 14 * lift);
      draw(pose("superSpark", lift * clips.superSpark.duration), { x, y: home.y - 15 - lift * 92 },
        .85 * (1 - lift), .45, .45);
    }
    ctx.restore();
  }

  function paintSuperImpact(age, quiet) {
    const pass = passes.findLast(({ hit }) => age >= hit);
    if (!pass) return;
    const final = pass === passes.at(-1);
    const hit = age - pass.hit;
    const life = hit / (final ? 650 : 235);
    if (life >= 1) return;
    const y = chest.y;
    const power = final ? 1 : .52;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = (1 - life) * (quiet ? .45 : .8);
    ctx.strokeStyle = "#ffd36b";
    ctx.lineWidth = 3 * (1 - life) + 1;
    ctx.beginPath();
    ctx.ellipse(chest.x, y, (12 + life * 72) * power, (9 + life * 43) * power, pass.heading.angle, 0, Math.PI * 2);
    ctx.stroke();
    if (!quiet) {
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6 + pass.heading.angle;
        const range = (14 + life * 68) * power * (i % 2 ? .76 : 1);
        const dx = Math.cos(angle);
        const dy = Math.sin(angle) * .65;
        ctx.beginPath();
        ctx.moveTo(target.x + dx * range, y + dy * range);
        ctx.lineTo(target.x + dx * (range + 16 * (1 - life)), y + dy * (range + 16 * (1 - life)));
        ctx.stroke();
      }
      if (final) {
        const wave = phase(hit, 65, 630);
        ctx.globalAlpha = .52 * (1 - wave) * phase(hit, 0, 90);
        ctx.beginPath();
        ctx.ellipse(target.x, target.y + 1, 9 + wave * 88, 3 + wave * 11, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function paintPortrait({ left, top, width, height }, progress, opacity) {
    ctx.save();
    const streak = ctx.createLinearGradient(left, top + height, left + width, top);
    streak.addColorStop(0, "#10263c");
    streak.addColorStop(.58, "#86622c");
    streak.addColorStop(1, "#182e4c");
    ctx.globalAlpha = opacity;
    ctx.fillStyle = streak;
    ctx.fillRect(left, top, width, height);
    ctx.fillStyle = "#96dfff60";
    for (let line = 0; line < 7; line++) {
      const x = left + ((line * .23 + progress * 1.3) % 1) * width;
      ctx.fillRect(x, top + height * (.17 + line * .105), width * .17, 1);
    }
    if (portrait.naturalWidth) {
      const portraitHeight = Math.min(height * .82, width * .74);
      const portraitWidth = portraitHeight * portrait.naturalWidth / portrait.naturalHeight;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(portrait, left + (width - portraitWidth) / 2, top + (height - portraitHeight) / 2,
        portraitWidth, portraitHeight);
    }
    ctx.restore();
  }

  return { ready, paint, paintSuperEnergy, paintSuperImpact, paintPortrait };
}
