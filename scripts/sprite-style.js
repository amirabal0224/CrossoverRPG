"use strict";

function createSpriteStyle() {
  const auraLayer = document.createElement("canvas");
  auraLayer.width = 48;
  auraLayer.height = 52;
  const auraContext = auraLayer.getContext("2d");
  const auraFrameTime = 150;
  const astaBodies = new WeakMap();
  const sharpenedSprites = new WeakMap();
  const characterFilter = () => "contrast(1.12) saturate(.90)";

  function sharpenCharacter(image) {
    if (!image.complete || !image.naturalWidth) return image;
    if (!sharpenedSprites.has(image)) {
      const frame = document.createElement("canvas");
      frame.width = image.naturalWidth;
      frame.height = image.naturalHeight;
      const pixels = frame.getContext("2d");
      pixels.filter = characterFilter();
      pixels.drawImage(image, 0, 0);
      sharpenedSprites.set(image, frame);
    }
    return sharpenedSprites.get(image);
  }

  function drawCloud(ctx, atlas, region, x, y, width, height) {
    if (atlas.naturalWidth) {
      const [sourceX, sourceY, sourceWidth, sourceHeight] = region;
      const pixelWidth = width / (sourceWidth - 2);
      const pixelHeight = height / (sourceHeight - 2);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(atlas, sourceX, sourceY, sourceWidth, sourceHeight,
        x - pixelWidth, y - pixelHeight, width + pixelWidth * 2, height + pixelHeight * 2);
    }
  }

  function drawAstaBody(ctx, image, x, y, width, height, axisX, axisY) {
    if (!astaBodies.has(image)) {
      const mask = document.createElement("canvas");
      mask.width = width;
      mask.height = height;
      const silhouette = mask.getContext("2d");
      silhouette.drawImage(image, 0, 0);
      silhouette.globalCompositeOperation = "source-in";
      silhouette.fillStyle = "#161820";
      silhouette.fillRect(0, 0, width, height);

      const frame = document.createElement("canvas");
      frame.width = width + 2;
      frame.height = height + 2;
      const pixels = frame.getContext("2d");
      pixels.globalAlpha = .55;
      for (const [dx, dy] of [[0, 1], [1, 0], [2, 1], [1, 2]]) pixels.drawImage(mask, dx, dy);
      pixels.globalAlpha = 1;
      pixels.filter = characterFilter();
      // Keep the extra volume around the torso and arms, above the original V-shaped legs.
      pixels.save();
      pixels.beginPath();
      pixels.rect(axisX - 21, axisY - 38, 44, 21);
      pixels.clip();
      pixels.drawImage(image, 0, 1);
      pixels.drawImage(image, 2, 1);
      pixels.restore();
      pixels.drawImage(image, 1, 1);
      astaBodies.set(image, frame);
    }
    ctx.drawImage(astaBodies.get(image), x - 1, y - 1);
  }

  function beginAura() {
    auraContext.setTransform(1, 0, 0, 1, 0, 0);
    auraContext.clearRect(0, 0, auraLayer.width, auraLayer.height);
    auraContext.setTransform(.5, 0, 0, .5, auraLayer.width / 2, auraLayer.height / 2);
    auraContext.globalAlpha = 1;
    return auraContext;
  }

  function drawAuraLayer(ctx, x, y) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(auraLayer, Math.round(x) - auraLayer.width, Math.round(y) - auraLayer.height,
      auraLayer.width * 2, auraLayer.height * 2);
  }

  function drawIchigoAura(scene, x, y, time, quiet, front = false) {
    const age = quiet ? 600 : Math.floor(time / auraFrameTime) * auraFrameTime;
    const ctx = beginAura();
    if (!front) {
      ctx.save();
      ctx.scale(1, 1.34);
      const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 29);
      glow.addColorStop(0, "#fff18ab0");
      glow.addColorStop(.64, "#ffdb4185");
      glow.addColorStop(1, "#ffc02600");
      ctx.fillStyle = glow;
      ctx.fillRect(-29, -29, 58, 58);
      ctx.restore();
    }

    const count = front ? 6 : 13;
    for (let index = 0; index < count; index++) {
      const angle = front ? -.3 + index * .67 : index * Math.PI * 2 / count;
      const rise = (age / (720 + index * 47) + index * .37) % 1;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const baseX = dx * (front ? 11 : 19);
      const baseY = dy * (front ? 21 : 27);
      const tipX = baseX + dx * (3 + rise * 10);
      const tipY = baseY + dy * (3 + rise * 7) - 3 - rise * 6;
      ctx.globalAlpha = (front ? .66 : .87) * (.36 + .64 * Math.sin(rise * Math.PI));
      ctx.fillStyle = index % 3 ? "#ffdd54" : "#fff1a0";
      ctx.beginPath();
      ctx.moveTo(baseX - 4, baseY + 4);
      ctx.quadraticCurveTo(tipX + 3, tipY + 8, tipX, tipY);
      ctx.quadraticCurveTo(tipX - 3, tipY + 5, baseX + 3, baseY + 5);
      ctx.closePath();
      ctx.fill();
    }
    drawAuraLayer(scene, x, y - 40);
  }

  function drawAstaParticles(scene, x, ground, time, quiet) {
    const ctx = beginAura();
    const age = quiet ? 0 : Math.floor(time / auraFrameTime) * auraFrameTime;
    ctx.fillStyle = "#100f16";
    ctx.strokeStyle = "#df344d";
    ctx.lineWidth = 1.8;
    for (let index = 0; index < 13; index++) {
      const phase = (age / (950 + index * 57) + index * .382) % 1;
      const angle = index * 2.4;
      const chipX = Math.cos(angle) * (22 + phase * 11) + Math.sin(phase * 5 + angle) * 3;
      const chipY = Math.sin(angle) * 4 - phase * (30 + index % 4 * 5);
      const size = (1.4 + index % 3 * .65) * (1 - phase * .38);
      ctx.globalAlpha = Math.min(1, phase * 8, (1 - phase) * 5);
      ctx.beginPath();
      ctx.moveTo(chipX - size, chipY);
      ctx.lineTo(chipX, chipY - size * 1.3);
      ctx.lineTo(chipX + size, chipY - size * .42);
      ctx.lineTo(chipX + size * .45, chipY + size);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(Math.round(chipX / 2) * 2, Math.round(chipY / 2) * 2, 2, 2);
    }
    drawAuraLayer(scene, x, ground);
  }

  return { drawCloud, drawAstaBody, characterFilter, sharpenCharacter, drawIchigoAura, drawAstaParticles,
    cloudScale: () => 1.14 };
}
