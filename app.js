const app = document.getElementById("app");
const $ = (sel, el = document) => el.querySelector(sel);
const fmt = (n) => n.toLocaleString("en-US");
const pad = (n, w = 2) => String(n).padStart(w, "0");

/* ============ generative glitch artwork ============ */
// Deterministic random from a seed so each artist always gets the same art.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function drawArt(canvas, seed, size = 600) {
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  const r = rng(seed);
  c.fillStyle = "#000";
  c.fillRect(0, 0, size, size);

  const style = Math.floor(r() * 3);
  c.fillStyle = "#fff";

  if (style === 0) {
    // concentric rings
    const cx = size * (0.3 + r() * 0.4), cy = size * (0.3 + r() * 0.4);
    for (let i = 0; i < 40; i++) {
      c.beginPath();
      c.arc(cx, cy, i * size * 0.025, 0, Math.PI * 2);
      c.strokeStyle = "#fff";
      c.lineWidth = r() * 4 + 0.5;
      c.stroke();
    }
  } else if (style === 1) {
    // bars
    for (let x = 0; x < size; x += 4 + r() * 18) {
      c.fillRect(x, 0, r() * 6 + 1, size);
    }
  } else {
    // dot field
    const step = size / 30;
    for (let y = 0; y < size; y += step)
      for (let x = 0; x < size; x += step) {
        const d = Math.hypot(x - size / 2, y - size / 2) / size;
        c.beginPath();
        c.arc(x, y, step * 0.45 * Math.abs(Math.sin(d * 12 + seed)), 0, Math.PI * 2);
        c.fill();
      }
  }

  // glitch: shift random horizontal slices
  for (let i = 0; i < 14; i++) {
    const y = r() * size, h = r() * size * 0.06 + 2;
    const slice = c.getImageData(0, y, size, h);
    c.putImageData(slice, (r() - 0.5) * size * 0.25, y);
  }
  // invert a block
  c.globalCompositeOperation = "difference";
  c.fillRect(r() * size * 0.6, r() * size * 0.6, r() * size * 0.5, r() * size * 0.2);
  c.globalCompositeOperation = "source-over";
}

/* ============ views ============ */
function homeView() {
  const total = ARTISTS.reduce((a, x) => a + x.monthly, 0);
  return `
  <div class="page">
    <section class="hero">
      <div class="hero-tag">[ TRANSMISSION ${pad(new Date().getDate())}.${pad(new Date().getMonth() + 1)} ]</div>
      <h1 class="glitch" data-text="Signal">Signal</h1><br>
      <h1 class="glitch" data-text="Lost.">Lost.</h1>
      <p>An archive of underground electronic artists. Full profiles, gear, histories and sound — no algorithm, no noise. ${fmt(total)} monthly listeners across ${ARTISTS.length} artists.</p>
      <div class="marquee"><span>${ARTISTS.map((a) => `${a.name} /// ${a.origin.toUpperCase()} /// ${a.genres[0].toUpperCase()} /// `).join("")}</span></div>
    </section>
    <section class="section">
      <div class="section-head"><h2>Artists</h2><span>${pad(ARTISTS.length, 3)} ENTRIES</span></div>
      ${gridHTML()}
    </section>
  </div>`;
}

function gridHTML() {
  return `<div class="grid">${ARTISTS.map((a, i) => `
    <a class="card" href="#/artist/${a.id}">
      <canvas class="card-art" data-seed="${a.seed}"></canvas>
      <div class="card-body">
        <div class="card-id">#${pad(i + 1, 3)} — ${a.origin.toUpperCase()}</div>
        <div class="card-name">${a.name}</div>
        <div class="card-meta">${a.genres.join(" · ")}</div>
      </div>
    </a>`).join("")}</div>`;
}

function artistsView() {
  return `<div class="page"><section class="section">
    <div class="section-head"><h2>All Artists</h2><span>SORTED BY ID</span></div>
    ${gridHTML()}
  </section></div>`;
}

function releasesView() {
  const all = ARTISTS.flatMap((a) => a.discography.map((d) => ({ ...d, artist: a })))
    .sort((x, y) => y.year - x.year);
  return `<div class="page"><section class="section">
    <div class="section-head"><h2>Releases</h2><span>${all.length} ITEMS</span></div>
    <div class="disco">${all.map((d, i) => `
      <a class="rel" href="#/artist/${d.artist.id}">
        <canvas data-seed="${d.artist.seed + i * 7}"></canvas>
        <div class="rel-title">${d.title}</div>
        <div class="rel-meta">${d.artist.name} — ${d.year} — ${d.type}</div>
      </a>`).join("")}</div>
  </section></div>`;
}

function artistView(id) {
  const a = ARTISTS.find((x) => x.id === id);
  if (!a) return `<div class="page section"><h2>404 // ARTIST NOT FOUND</h2><a class="back" href="#/">&lt; BACK</a></div>`;

  return `
  <div class="page">
    <section class="artist-hero">
      <div class="art-wrap"><canvas data-seed="${a.seed}"></canvas></div>
      <div class="artist-info">
        <a class="back" href="#/">&lt; BACK TO INDEX</a>
        <div>
          <h1 class="glitch" data-text="${a.name}">${a.name}</h1>
          <div class="artist-real">${a.realName} — ${a.origin} — ${a.active}</div>
        </div>
        <div class="tags">
          ${a.genres.map((g, i) => `<span class="tag ${i === 0 ? "inv" : ""}">${g}</span>`).join("")}
          <span class="tag">${a.label}</span>
        </div>
      </div>
    </section>

    <section class="stats">
      ${stat("MONTHLY LISTENERS", a.monthly)}
      ${stat("RELEASES", a.releases)}
      ${stat("LIVE SHOWS", a.shows)}
      <div class="stat"><div class="stat-label">BPM RANGE</div><div class="stat-value">${a.bpmRange}</div></div>
    </section>

    <section class="two-col">
      <div>
        <div class="block-title">TOP TRACKS</div>
        <ul class="tracks">
          ${a.tracks.map((t, i) => `
            <li class="track" data-artist="${a.id}" data-i="${i}">
              <span class="t-num"><span>${pad(i + 1)}</span></span>
              <span class="t-title">${t.title}</span>
              <span class="t-dim">${t.bpm} BPM</span>
              <span class="t-dim">${t.time}</span>
            </li>`).join("")}
        </ul>
        <div class="block-title" style="margin-top:40px">BIOGRAPHY</div>
        <div class="bio">${a.bio.map((p) => `<p>${p}</p>`).join("")}</div>
      </div>
      <div>
        <div class="block-title">FILE</div>
        <table class="kv">
          <tr><td>Real name</td><td>${a.realName}</td></tr>
          <tr><td>Origin</td><td>${a.origin}</td></tr>
          <tr><td>Active</td><td>${a.active}</td></tr>
          <tr><td>Label</td><td>${a.label}</td></tr>
          ${Object.entries(a.facts).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}
        </table>
        <div class="block-title" style="margin-top:36px">GEAR</div>
        <div class="gear">${a.gear.map((g) => `<span class="tag">${g}</span>`).join("")}</div>
        <div class="block-title" style="margin-top:36px">TIMELINE</div>
        <ul class="timeline">
          ${a.timeline.map(([y, e]) => `<li><span class="yr">${y}</span> <span class="ev">${e}</span></li>`).join("")}
        </ul>
      </div>
    </section>

    <section class="section">
      <div class="section-head"><h2>Discography</h2><span>${a.discography.length} RELEASES</span></div>
      <div class="disco">${a.discography.map((d, i) => `
        <div class="rel">
          <canvas data-seed="${a.seed + i * 7 + 3}"></canvas>
          <div class="rel-title">${d.title}</div>
          <div class="rel-meta">${d.year} — ${d.type}</div>
        </div>`).join("")}</div>
    </section>
  </div>`;
}

function stat(label, n) {
  return `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value" data-count="${n}">0</div></div>`;
}

/* ============ router ============ */
function render() {
  const hash = location.hash.slice(1) || "/";
  const [, page, id] = hash.split("/");
  let html;
  if (page === "artist") html = artistView(id);
  else if (page === "artists") html = artistsView();
  else if (page === "releases") html = releasesView();
  else html = homeView();
  app.innerHTML = html;

  document.querySelectorAll(".topbar nav a").forEach((a) =>
    a.classList.toggle("active", a.getAttribute("href") === "#/" + (page || "") || (!page && a.getAttribute("href") === "#/")));

  app.querySelectorAll("canvas[data-seed]").forEach((cv) => drawArt(cv, +cv.dataset.seed));
  app.querySelectorAll("[data-count]").forEach(countUp);
  app.querySelectorAll(".track").forEach((el) =>
    el.addEventListener("click", () => playTrack(el.dataset.artist, +el.dataset.i)));
  markPlaying();
  window.scrollTo(0, 0);
}

// Numbers scramble then settle — glitchy counter
function countUp(el) {
  const target = +el.dataset.count;
  const start = performance.now(), dur = 900;
  (function tick(now) {
    const p = Math.min(1, (now - start) / dur);
    el.textContent = p < 1 ? fmt(Math.floor(target * p + Math.random() * target * (1 - p) * 0.2)) : fmt(target);
    if (p < 1) requestAnimationFrame(tick);
  })(start);
}

/* ============ audio: a tiny synthesized techno loop ============ */
// Placeholder until real audio files are wired in. Each track gets a
// different pattern based on its BPM and index.
let ctx, analyser, timer, current = null, step = 0, nextTime = 0;

function ensureAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  analyser.connect(ctx.destination);
}

function kick(t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
  g.gain.setValueAtTime(0.9, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  o.connect(g).connect(analyser); o.start(t); o.stop(t + 0.4);
}
function hat(t, open) {
  const len = open ? 0.18 : 0.04;
  const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; f.type = "highpass"; f.frequency.value = 7000;
  g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(analyser); s.start(t);
}
function bass(t, freq, cutoff) {
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = "sawtooth"; o.frequency.value = freq;
  f.type = "lowpass"; f.Q.value = 14;
  f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.15);
  g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  o.connect(f).connect(g).connect(analyser); o.start(t); o.stop(t + 0.2);
}

function schedule() {
  const { bpm, seed } = current;
  const r = rng(seed);
  const pattern = Array.from({ length: 16 }, () => r());
  const notes = [55, 55, 65.4, 49, 73.4];
  const sixteenth = 60 / bpm / 4;
  while (nextTime < ctx.currentTime + 0.1) {
    const s = step % 16;
    if (s % 4 === 0) kick(nextTime);
    if (s % 4 === 2) hat(nextTime, true);
    else if (pattern[s] > 0.4) hat(nextTime, false);
    if (pattern[(s + 5) % 16] > 0.45) bass(nextTime, notes[Math.floor(pattern[s] * notes.length)], 400 + pattern[s] * 2400);
    nextTime += sixteenth; step++;
  }
}

function playTrack(artistId, i) {
  ensureAudio();
  const a = ARTISTS.find((x) => x.id === artistId);
  const t = a.tracks[i];
  if (current && current.artistId === artistId && current.i === i) return togglePlay();
  current = { artistId, i, bpm: t.bpm, seed: a.seed * 31 + i * 7, title: `${a.name} — ${t.title}` };
  start();
}

function start() {
  ctx.resume();
  clearInterval(timer);
  step = 0; nextTime = ctx.currentTime + 0.05;
  timer = setInterval(schedule, 25);
  $("#playBtn").textContent = "❚❚";
  $("#nowTitle").textContent = current.title;
  $("#bpm").textContent = current.bpm + " BPM";
  markPlaying();
}
function stop() {
  clearInterval(timer); timer = null;
  $("#playBtn").textContent = "▶";
  markPlaying();
}
function togglePlay() {
  if (!current) { const a = ARTISTS[0]; return playTrack(a.id, 0); }
  timer ? stop() : start();
}
function markPlaying() {
  document.querySelectorAll(".track").forEach((el) =>
    el.classList.toggle("playing", !!timer && current && el.dataset.artist === current.artistId && +el.dataset.i === current.i));
}
$("#playBtn").addEventListener("click", togglePlay);

/* visualizer */
const viz = $("#viz"), vc = viz.getContext("2d");
function drawViz() {
  const w = (viz.width = viz.clientWidth * devicePixelRatio), h = (viz.height = 40 * devicePixelRatio);
  vc.clearRect(0, 0, w, h);
  vc.fillStyle = "#fff";
  const bars = 64, bw = w / bars;
  const data = new Uint8Array(analyser ? analyser.frequencyBinCount : 0);
  if (analyser) analyser.getByteFrequencyData(data);
  for (let i = 0; i < bars; i++) {
    const v = analyser && timer ? data[i] / 255 : 0.04 + Math.random() * 0.03;
    const bh = Math.max(1, v * h);
    vc.fillRect(i * bw, h - bh, bw - 2, bh);
  }
  requestAnimationFrame(drawViz);
}
drawViz();

/* clock */
setInterval(() => {
  const d = new Date();
  $("#clock").textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} // LIVE`;
}, 1000);

window.addEventListener("hashchange", render);
render();
