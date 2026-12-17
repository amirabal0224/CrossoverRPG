"use strict";

const byId = (id) => document.getElementById(id);
const canvas = byId("preview");
const ctx = canvas.getContext("2d");
const character = byId("character");
const form = byId("form");
const search = byId("search");
const list = byId("clips");
const play = byId("play");
const frameSlider = byId("frame");
const fileLink = byId("frame-file");
const categories = ["Transformations", "Movement and stances", "Basic attacks", "Guard and reactions",
  "Specials and other moves", "Effects and helpers"];
const libraries = {
  asta: { name: "Asta", data: astaAnimationCatalog, root: "../Asta/animations/", source: "../../source/Asta/README.md" },
  cloud: { name: "Cloud Strife", data: cloudAnimationCatalog, root: "../Cloud%20Strife/animations/",
    source: "../../source/Cloud%20Strife/README.md" },
  ichigo: { name: "Ichigo TYBW", data: animationCatalog, root: "../Ichigo%20TYBW/animations/",
    source: "../../source/Ichigo%20TYBW/README.md" },
  sonic: { name: "Sonic", data: sonicAnimationCatalog, root: "../Sonic/animations/", source: "../../source/Sonic/README.md" },
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

let clip;
let frame = 0;
let playing = false;
let elapsed = 0;
let lastPaint = 0;
let request = 0;
let images = new Map();
let box;
let selectedButton;
let library;
let catalog;
let frameInfo;

function normalize(value) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function bounds(frames) {
  let minX = 0, minY = 0, maxX = 1, maxY = 1;
  for (const [key, x, y, , flip, , sx, sy, degrees] of frames) {
    if (!frameInfo[key]) continue;
    const [, w, h, ax, ay] = frameInfo[key];
    const angle = degrees * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const [px, py] of [[0, 0], [0, h], [w, 0], [w, h]]) {
      const dx = (px - ax) * sx * (flip.includes("H") ? -1 : 1);
      const dy = (py - ay) * sy * (flip.includes("V") ? -1 : 1);
      const left = x + dx * cos - dy * sin;
      const top = y + dx * sin + dy * cos;
      minX = Math.min(minX, left);
      minY = Math.min(minY, top);
      maxX = Math.max(maxX, left);
      maxY = Math.max(maxY, top);
    }
  }
  const scale = Math.min(4, (canvas.width - 42) / (maxX - minX), (canvas.height - 38) / (maxY - minY));
  return { scale, x: canvas.width / 2 - (minX + maxX) / 2 * scale,
    y: canvas.height / 2 - (minY + maxY) / 2 * scale };
}

function frameStyle(blend) {
  if (blend === "A" || blend === "A1") return ["lighter", blend === "A1" ? .75 : 1];
  if (blend === "S") return ["difference", .8];
  const alpha = /^AS(\d+)D(\d+)$/.exec(blend);
  return alpha ? ["lighter", Math.min(1, Number(alpha[1]) / 256)] : ["source-over", 1];
}

function paint() {
  ctx.fillStyle = "#162020";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#202c2c";
  for (let y = 11; y < canvas.height; y += 16) {
    for (let x = 12; x < canvas.width; x += 16) ctx.fillRect(x, y, 1, 1);
  }
  if (!clip) return;

  const [key, x, y, ticks, flip, blend, sx, sy, angle] = clip.frames[frame];
  const info = frameInfo[key];
  const sprite = info && images.get(info[0]);
  const nextIndex = frame + 1 < clip.frames.length ? frame + 1 : (clip.loop ?? 0);
  const next = clip.frames[nextIndex];
  const directives = next[9];
  const phase = ticks > 0 ? Math.min(elapsed / (ticks * 1000 / 60), 1) : 0;
  const interpolate = (kind, now, after) => directives.includes(kind) ? now + (after - now) * phase : now;
  if (sprite?.naturalWidth) {
    const raw = byId("raw").checked;
    const [mode, opacity] = frameStyle(raw ? "" : blend);
    const [, w, h, ax, ay] = info;
    const offsetX = interpolate("offset", x, next[1]);
    const offsetY = interpolate("offset", y, next[2]);
    const scaleX = interpolate("scale", sx, next[6]);
    const scaleY = interpolate("scale", sy, next[7]);
    const degrees = interpolate("angle", angle, next[8]);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = mode;
    ctx.globalAlpha = raw ? 1 : interpolate("blend", opacity, frameStyle(next[5])[1]);
    ctx.translate(Math.round(box.x + offsetX * box.scale), Math.round(box.y + offsetY * box.scale));
    ctx.rotate(degrees * Math.PI / 180);
    ctx.scale(scaleX * (flip.includes("H") ? -1 : 1), scaleY * (flip.includes("V") ? -1 : 1));
    ctx.drawImage(sprite, -ax * box.scale, -ay * box.scale, w * box.scale, h * box.scale);
    ctx.restore();
  }
}

function updateFrame() {
  const [key, , , ticks] = clip.frames[frame];
  frameSlider.value = frame + 1;
  byId("frame-count").value = `${frame + 1} / ${clip.frames.length}`;
  byId("frame-status").textContent = key.startsWith("-") ? "Blank frame in source"
    : !frameInfo[key] ? `Source sprite ${key} is missing`
    : ticks < 0 ? `Sprite ${key} · held frame` : `Sprite ${key} · ${ticks} ${ticks === 1 ? "tick" : "ticks"}`;
  fileLink.hidden = !frameInfo[key];
  if (frameInfo[key]) fileLink.href = library.root + frameInfo[key][0];
  paint();
}

function pause() {
  playing = false;
  play.textContent = "Play";
  cancelAnimationFrame(request);
}

function advance(time) {
  elapsed += Math.min(time - lastPaint, 120) * Number(byId("speed").value);
  lastPaint = time;
  const previous = frame;
  // Zero-duration frames can be inspected with the scrubber. Playback skips them.
  for (let steps = 0; steps < clip.frames.length; steps++) {
    const ticks = clip.frames[frame][3];
    const duration = ticks * 1000 / 60;
    if (ticks < 0) { pause(); break; }
    if (elapsed < duration) break;
    elapsed -= duration;
    if (frame + 1 < clip.frames.length) frame++;
    else if (byId("loop").checked && clip.frames.length > 1) frame = clip.loop ?? 0;
    else { pause(); break; }
  }
  if (frame !== previous) updateFrame();
  else paint();
  if (playing) request = requestAnimationFrame(advance);
}

function start() {
  if (!clip || clip.frames.length === 1) return;
  if (clip.frames[frame][3] < 0 || frame === clip.frames.length - 1) {
    frame = 0;
    elapsed = 0;
  }
  playing = true;
  play.textContent = "Pause";
  lastPaint = performance.now();
  request = requestAnimationFrame(advance);
}

function seek(index) {
  pause();
  frame = Math.max(0, Math.min(index, clip.frames.length - 1));
  elapsed = 0;
  updateFrame();
}

function selectClip(choice, button) {
  pause();
  selectedButton?.setAttribute("aria-pressed", "false");
  selectedButton = button;
  selectedButton.setAttribute("aria-pressed", "true");
  clip = choice;
  frame = 0;
  elapsed = 0;
  images = new Map();
  const loaded = images;
  box = bounds(clip.frames);

  byId("clip-name").textContent = clip.name;
  const variants = catalog.filter((candidate) => candidate.id === clip.id).length;
  const variant = variants > 1 ? ` · Definition ${clip.variant} of ${variants}` : "";
  const source = clip.line ? `Action ${clip.id}${variant} · AIR line ${clip.line}` : `Sheet ${clip.id}`;
  byId("clip-meta").textContent = `${library.name} · ${library.data.forms[clip.form]} · ${source}`;
  byId("controls").hidden = false;
  frameSlider.max = clip.frames.length;
  play.disabled = clip.frames.length === 1;
  byId("previous").disabled = clip.frames.length === 1;
  byId("next").disabled = clip.frames.length === 1;
  updateFrame();

  const sheets = new Set(clip.frames.map(([key]) => frameInfo[key]?.[0]).filter(Boolean));
  Promise.all([...sheets].map((path) => {
    const image = new Image();
    loaded.set(path, image);
    return new Promise((resolve) => {
      image.onload = resolve;
      image.onerror = resolve;
      image.src = library.root + path;
    });
  })).then(() => {
    if (images !== loaded) return;
    paint();
    if (!reduced.matches && !playing && frame === 0) start();
  });
}

function element(tag, content) {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
}

function renderList() {
  const terms = normalize(search.value).trim().split(/\s+/).filter(Boolean);
  const entries = (form.value === "all" ? catalog : library.data[form.value]).filter((entry) => {
    const query = normalize(`${entry.name} ${entry.id} ${entry.category} ${library.data.forms[entry.form]}`);
    return terms.every((term) => query.includes(term));
  });
  byId("count").textContent = `${entries.length} ${entries.length === 1 ? "animation" : "animations"}`;
  list.replaceChildren();
  let first;
  let firstWithArt;
  let current;
  for (const category of categories) {
    const group = entries.filter((entry) => entry.category === category);
    if (!group.length) continue;
    const section = document.createElement("section");
    section.className = "clip-group";
    const items = document.createElement("ul");
    items.className = "clip-list";
    section.append(element("h3", category), items);
    for (const entry of group) {
      const button = element("button", entry.name);
      button.type = "button";
      button.append(element("small", entry.variant > 1 ? `${entry.id} · ${entry.variant}` : entry.id));
      button.setAttribute("aria-pressed", String(entry === clip));
      button.addEventListener("click", () => selectClip(entry, button));
      const item = document.createElement("li");
      item.append(button);
      items.append(item);
      first ??= [entry, button];
      if (!firstWithArt && entry.frames.some(([key]) => frameInfo[key])) firstWithArt = [entry, button];
      if (entry === clip) current = button;
    }
    list.append(section);
  }
  if (current) selectedButton = current;
  else if (first) selectClip(...(firstWithArt ?? first));
  else {
    pause();
    clip = undefined;
    images = new Map();
    byId("clip-name").textContent = "No matching animations";
    byId("clip-meta").textContent = "";
    byId("frame-status").textContent = "";
    byId("controls").hidden = true;
    paint();
  }
}

function selectCharacter() {
  library = libraries[character.value];
  catalog = Object.keys(library.data.forms).flatMap((key) => library.data[key]);
  frameInfo = library.data.sprites;
  byId("source-notes").href = library.source;
  form.replaceChildren();
  for (const [key, name] of [["all", "All forms"], ...Object.entries(library.data.forms)]) {
    const option = element("option", name);
    option.value = key;
    form.append(option);
  }
  form.value = Object.hasOwn(library.data.forms, "base") ? "base" : Object.keys(library.data.forms)[0];
  search.value = "";
  renderList();
}

const initial = new URLSearchParams(location.search).get("character");
if (Object.hasOwn(libraries, initial)) character.value = initial;
character.addEventListener("change", selectCharacter);
form.addEventListener("change", renderList);
search.addEventListener("input", renderList);
frameSlider.addEventListener("input", () => seek(Number(frameSlider.value) - 1));
byId("raw").addEventListener("change", paint);
byId("previous").addEventListener("click", () => seek(frame - 1));
byId("next").addEventListener("click", () => seek(frame + 1));
play.addEventListener("click", () => playing ? pause() : start());
selectCharacter();
