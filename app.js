const app = document.getElementById("app");
const $ = (sel, el = document) => el.querySelector(sel);
const pad = (n, w = 2) => String(n).padStart(w, "0");
const mmss = (s) => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const bpmRange = (a) => {
  const b = a.tracks.map((t) => t.bpm);
  return `${Math.min(...b)}–${Math.max(...b)}`;
};

/* ============ views ============ */
function homeView() {
  const trackCount = ARTISTS.reduce((n, a) => n + a.tracks.length, 0);
  return `
  <div class="page">
    <section class="hero">
      <div class="hero-tag">[ TRANSMISSION ${pad(new Date().getDate())}.${pad(new Date().getMonth() + 1)} ]</div>
      <h1 class="glitch" data-text="Signal">Signal</h1><br>
      <h1 class="glitch" data-text="Lost.">Lost.</h1>
      <p>Deep files on the artists that matter. Histories, aliases, collaborators and the actual sound: ${ARTISTS.length} artists, ${trackCount} tracks, previews straight from Spotify.</p>
      <div class="marquee"><span>${ARTISTS.map((a) => `${a.name} /// ${a.origin.toUpperCase()} /// ${a.genres[0].toUpperCase()} /// `).join("").repeat(2)}</span></div>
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
      <div class="img-glitch"><img class="card-art" src="${a.image}" alt="" loading="lazy"></div>
      <div class="card-body">
        <div class="card-id">#${pad(i + 1, 3)} / ${esc(a.origin.toUpperCase())}</div>
        <div class="card-name">${esc(a.name)}</div>
        <div class="card-meta">${a.genres.join(" · ")}</div>
      </div>
    </a>`).join("")}</div>`;
}

function artistsView() {
  return `<div class="page"><section class="section">
    <div class="section-head"><h2>All Artists</h2><span>${pad(ARTISTS.length, 3)} ENTRIES</span></div>
    ${gridHTML()}
  </section></div>`;
}

function releasesView() {
  const all = ARTISTS.flatMap((a) => a.discography.map((d) => ({ ...d, artist: a })))
    .sort((x, y) => (+String(y.year).slice(0, 4) || 0) - (+String(x.year).slice(0, 4) || 0));
  return `<div class="page"><section class="section">
    <div class="section-head"><h2>Releases</h2><span>${all.length} ITEMS</span></div>
    <div class="disco">${all.map(relHTML).join("")}</div>
  </section></div>`;
}

function relHTML(d) {
  const meta = [d.artist ? d.artist.name : "", d.year, d.type].filter(Boolean).join(" · ");
  return `
    <a class="rel" href="${d.url}" target="_blank" rel="noopener">
      <div class="img-glitch"><img src="${d.cover}" alt="" loading="lazy"></div>
      <div class="rel-title">${esc(d.title)}</div>
      <div class="rel-meta">${esc(meta)}</div>
    </a>`;
}

function artistView(id) {
  const a = ARTISTS.find((x) => x.id === id);
  if (!a) return `<div class="page section"><h2>404 // ARTIST NOT FOUND</h2><a class="back" href="#/">&lt; BACK</a></div>`;

  return `
  <div class="page">
    <section class="artist-hero">
      <div class="art-wrap img-glitch"><img src="${a.image}" alt=""></div>
      <div class="artist-info">
        <a class="back" href="#/">&lt; BACK TO INDEX</a>
        <div>
          <h1 class="glitch" data-text="${esc(a.name)}">${esc(a.name)}</h1>
          <div class="artist-real">${esc(a.realName)} / ${esc(a.origin)} / ${esc(a.active)}</div>
        </div>
        <div class="actions">
          <button class="btn btn-accent" id="playAll">▶ PLAY PREVIEWS</button>
          <a class="btn" href="${a.spotify}" target="_blank" rel="noopener">OPEN IN SPOTIFY ↗</a>
        </div>
        <div class="tags">${a.genres.map((g, i) => `<span class="tag ${i === 0 ? "inv" : ""}">${g}</span>`).join("")}</div>
      </div>
    </section>

    <section class="stats">
      ${stat("TOP TRACKS", a.tracks.length)}
      ${stat("RELEASES LISTED", a.discography.length)}
      ${stat("COLLABS ON TOP TRACKS", a.tracks.filter((t) => t.feat).length)}
      <div class="stat"><div class="stat-label">BPM RANGE</div><div class="stat-value">${bpmRange(a)}</div></div>
    </section>

    <section class="two-col">
      <div>
        <div class="block-title">TOP TRACKS · 30s PREVIEWS</div>
        <ul class="tracks">
          ${a.tracks.map((t, i) => `
            <li class="track" data-artist="${a.id}" data-i="${i}">
              <span class="t-num"><span>${pad(i + 1)}</span></span>
              <img class="t-cover" src="${t.cover}" alt="" loading="lazy">
              <span class="t-main"><span class="t-title">${esc(t.title)}</span>${t.feat ? `<span class="t-feat">w/ ${esc(t.feat)}</span>` : ""}</span>
              <span class="t-dim">${t.bpm} BPM</span>
              <span class="t-dim">${mmss(t.ms / 1000)}</span>
            </li>`).join("")}
        </ul>
        <div class="block-title" style="margin-top:40px">BIOGRAPHY</div>
        <div class="bio">${a.bio.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      </div>
      <div>
        <div class="block-title">FILE</div>
        <table class="kv">
          <tr><td>Real name</td><td>${esc(a.realName)}</td></tr>
          <tr><td>Origin</td><td>${esc(a.origin)}</td></tr>
          <tr><td>Active</td><td>${esc(a.active)}</td></tr>
          ${Object.entries(a.facts).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}
        </table>
        <div class="block-title" style="margin-top:36px">TIMELINE</div>
        <ul class="timeline">
          ${a.timeline.map(([y, e]) => `<li><span class="yr">${y}</span> <span class="ev">${esc(e)}</span></li>`).join("")}
        </ul>
      </div>
    </section>

    <section class="section">
      <div class="section-head"><h2>Discography</h2><span>${a.discography.length} RELEASES · OPENS SPOTIFY</span></div>
      <div class="disco">${a.discography.map(relHTML).join("")}</div>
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
  if (page === "artist") app.innerHTML = artistView(id);
  else if (page === "artists") app.innerHTML = artistsView();
  else if (page === "releases") app.innerHTML = releasesView();
  else app.innerHTML = homeView();

  document.querySelectorAll(".topbar nav a").forEach((a) =>
    a.classList.toggle("active", a.getAttribute("href") === "#/" + (page && page !== "artist" ? page : "")));

  app.querySelectorAll("[data-count]").forEach(countUp);
  app.querySelectorAll(".track").forEach((el) =>
    el.addEventListener("click", () => playTrack(el.dataset.artist, +el.dataset.i)));
  const playAll = $("#playAll");
  if (playAll) playAll.addEventListener("click", () => playTrack(id, 0, true));
  markPlaying();
  window.scrollTo(0, 0);
}

// Numbers scramble then settle — glitchy counter
function countUp(el) {
  const target = +el.dataset.count;
  const start = performance.now(), dur = 700;
  (function tick(now) {
    const p = Math.min(1, (now - start) / dur);
    el.textContent = p < 1 ? Math.floor(Math.random() * 99) : target;
    if (p < 1) requestAnimationFrame(tick);
  })(start);
}

/* ============ audio: real Spotify 30s previews ============ */
const audio = new Audio();
audio.crossOrigin = "anonymous"; // Spotify's preview CDN allows this, so the visualizer can read it
let ctx, analyser, current = null;

function ensureAnalyser() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    ctx.createMediaElementSource(audio).connect(analyser);
    analyser.connect(ctx.destination);
  } catch (e) { analyser = null; }
}

function playTrack(artistId, i) {
  const a = ARTISTS.find((x) => x.id === artistId);
  const t = a && a.tracks[i];
  if (!t) return;
  if (current && current.artistId === artistId && current.i === i) return togglePlay();
  ensureAnalyser();
  if (ctx) ctx.resume();
  current = { artistId, i };
  audio.src = t.preview;
  audio.play().catch(() => {});
  $("#nowTitle").textContent = `${a.name} — ${t.title}`;
  $("#bpm").textContent = `${t.bpm} BPM`;
  $("#nowCover").src = t.cover;
  $("#nowCover").hidden = false;
  $("#spotifyLink").href = t.url;
  $("#spotifyLink").hidden = false;
  markPlaying();
}

function togglePlay() {
  if (!current) return playTrack(ARTISTS[0].id, 0);
  if (ctx) ctx.resume();
  audio.paused ? audio.play() : audio.pause();
}

// When a preview ends, roll into the artist's next track
audio.addEventListener("ended", () => {
  if (!current) return;
  const a = ARTISTS.find((x) => x.id === current.artistId);
  const next = (current.i + 1) % a.tracks.length;
  current = null;
  playTrack(a.id, next);
});
audio.addEventListener("play", markPlaying);
audio.addEventListener("pause", markPlaying);
audio.addEventListener("timeupdate", () => {
  $("#time").textContent = `${mmss(audio.currentTime || 0)} / ${mmss(audio.duration || 30)}`;
  $("#progress").style.width = `${(audio.currentTime / (audio.duration || 30)) * 100}%`;
});

function markPlaying() {
  const playing = current && !audio.paused;
  $("#playBtn").textContent = playing ? "❚❚" : "▶";
  document.querySelectorAll(".track").forEach((el) =>
    el.classList.toggle("playing", !!current && el.dataset.artist === current.artistId && +el.dataset.i === current.i));
}
$("#playBtn").addEventListener("click", togglePlay);

/* visualizer */
const viz = $("#viz"), vc = viz.getContext("2d");
const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#fff";
function drawViz() {
  const w = (viz.width = viz.clientWidth * devicePixelRatio), h = (viz.height = 40 * devicePixelRatio);
  vc.clearRect(0, 0, w, h);
  const bars = 64, bw = w / bars;
  const data = new Uint8Array(analyser ? analyser.frequencyBinCount : 0);
  if (analyser) analyser.getByteFrequencyData(data);
  const live = analyser && !audio.paused;
  for (let i = 0; i < bars; i++) {
    const v = live ? data[i] / 255 : 0.04 + Math.random() * 0.03;
    const bh = Math.max(1, v * h);
    vc.fillStyle = live && v > 0.75 ? accent : "#fff";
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
