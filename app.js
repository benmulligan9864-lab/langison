const app = document.getElementById("app");
const $ = (sel, el = document) => el.querySelector(sel);
const pad = (n, w = 2) => String(n).padStart(w, "0");
const mmss = (s) => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const idFromUrl = (u) => (u || "").split("/").pop().split("?")[0];
const fmt = (n) => Number(n || 0).toLocaleString("en-US");

// Curated artists keyed by their Spotify ID, so library links open the rich page
const CURATED_BY_SPOTIFY = Object.fromEntries(ARTISTS.map((a) => [idFromUrl(a.spotify), a.id]));
const artistHref = (spotifyId) =>
  CURATED_BY_SPOTIFY[spotifyId] ? `#/artist/${CURATED_BY_SPOTIFY[spotifyId]}` : `#/sp/${spotifyId}`;

/* ============ queues: every clickable track list registers one ============ */
// item = { title, artist, cover, uri, preview, url, bpm, ms, feat }
const queues = {};
let renderToken = 0; // ignore async results from a page we've left

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 4000);
}

/* ============ shared bits ============ */
function trackRows(key, items, { numbered = true } = {}) {
  queues[key] = items;
  return `<ul class="tracks">${items.map((t, i) => `
    <li class="track" data-q="${key}" data-i="${i}" data-uri="${t.uri}">
      <span class="t-num"><span>${numbered ? pad(i + 1) : ""}</span></span>
      ${t.cover ? `<img class="t-cover" src="${t.cover}" alt="" loading="lazy">` : `<span></span>`}
      <span class="t-main"><span class="t-title">${esc(t.title)}</span>${t.feat ? `<span class="t-feat">w/ ${esc(t.feat)}</span>` : ""}</span>
      <span class="t-dim">${t.bpm ? `${t.bpm} BPM` : ""}</span>
      <span class="t-dim">${t.ms ? mmss(t.ms / 1000) : ""}</span>
    </li>`).join("")}</ul>`;
}

function connectBanner(text, spotifyUrl) {
  if (SPOTIFY.connected) return "";
  if (!SPOTIFY.configured) return spotifyUrl ? `<a class="btn" href="${spotifyUrl}" target="_blank" rel="noopener">OPEN IN SPOTIFY ↗</a>` : "";
  return `<div class="banner">
    <div><b>CONNECT SPOTIFY</b><br><span>${text}</span></div>
    <button class="btn btn-accent" data-connect>CONNECT ↗</button>
  </div>`;
}

const cardHTML = (href, img, idLine, name, meta) => `
  <a class="card" href="${href}">
    <div class="img-glitch">${img ? `<img class="card-art" src="${img}" alt="" loading="lazy">` : ""}</div>
    <div class="card-body">
      <div class="card-id">${esc(idLine)}</div>
      <div class="card-name">${esc(name)}</div>
      <div class="card-meta">${esc(meta)}</div>
    </div>
  </a>`;

/* ============ views ============ */
function homeView() {
  return `
  <div class="page">
    <section class="hero">
      <div class="hero-tag">[ TRANSMISSION ${pad(new Date().getDate())}.${pad(new Date().getMonth() + 1)} ]</div>
      <h1 class="glitch" data-text="Signal">Signal</h1><br>
      <h1 class="glitch" data-text="Lost.">Lost.</h1>
      <p>Deep files on the artists that matter. Histories, aliases, collaborators and the full sound, streamed in full through LANGISON.</p>
      <div class="marquee"><span>${ARTISTS.map((a) => `${a.name} /// ${a.origin.toUpperCase()} /// ${a.genres[0].toUpperCase()} /// `).join("").repeat(2)}</span></div>
    </section>
    <section class="section">
      <div class="section-head"><h2>Featured Files</h2><span>${pad(ARTISTS.length, 3)} DEEP PROFILES</span></div>
      ${featuredGrid()}
    </section>
    <section class="section">
      <div class="section-head"><h2>Library</h2><a href="#/library" class="more">VIEW ALL →</a></div>
      <div class="grid">${LIBRARY.slice(0, 8).map((a) => cardHTML(artistHref(a.id), a.image, "LIBRARY", a.name, "Full discography")).join("")}</div>
    </section>
  </div>`;
}

function featuredGrid() {
  return `<div class="grid">${ARTISTS.map((a, i) =>
    cardHTML(`#/artist/${a.id}`, a.image, `#${pad(i + 1, 3)} / ${a.origin.toUpperCase()}`, a.name, a.genres.join(" · "))).join("")}</div>`;
}

function artistsView() {
  return `<div class="page"><section class="section">
    <div class="section-head"><h2>Featured Files</h2><span>${pad(ARTISTS.length, 3)} ENTRIES</span></div>
    ${featuredGrid()}
  </section></div>`;
}

// Library: followed artists + every artist on your playlists & liked songs
let libFilter = "all", libQuery = "";

function libraryView() {
  if (!SPOTIFY.connected) {
    return `<div class="page"><section class="section">
      ${connectBanner("Load every artist you follow or have on a playlist, with full discographies, and play full songs.")}
      <div class="section-head"><h2>Library</h2><span>${pad(LIBRARY.length, 3)} ARTISTS · SNAPSHOT</span></div>
      <div class="grid">${LIBRARY.map((a) => cardHTML(artistHref(a.id), a.image, "LIBRARY", a.name, "Full discography")).join("")}</div>
    </section></div>`;
  }

  const tk = renderToken;
  const cached = LIBRARY_SCAN.load();
  if (cached) setTimeout(() => tk === renderToken && showLibrary(cached));
  else runScan(tk);

  const needsPlaylistPermission = !SPOTIFY.hasScope("playlist-read-private");
  return `<div class="page"><section class="section">
    ${needsPlaylistPermission ? `<div class="banner">
      <div><b>ONE MORE STEP</b><br><span>Reconnect so LANGISON can read your playlists and pull in every artist on them.</span></div>
      <button class="btn btn-accent" data-connect>RECONNECT ↗</button></div>` : ""}
    <div class="section-head"><h2>Library</h2>
      <span><span id="libCount">SCANNING…</span> · <button class="linkish" id="libRescan">RESCAN</button></span></div>
    <div class="lib-tools">
      <input id="libSearch" type="search" placeholder="SEARCH ARTISTS…" value="${esc(libQuery)}" autocomplete="off">
      <div class="chips" id="libChips"></div>
    </div>
    <div class="grid" id="libGrid"></div>
  </section></div>`;
}

async function runScan(tk, retry = true) {
  try {
    const res = await LIBRARY_SCAN.scan((msg) => { if (tk === renderToken) $("#libCount").textContent = msg.toUpperCase(); });
    if (tk === renderToken) showLibrary(res);
  } catch (e) {
    console.warn("library scan", e);
    if (retry && SPOTIFY.connected) return runScan(tk, false);
    if (tk === renderToken) $("#libCount").textContent = "COULDN'T LOAD. TRY RECONNECTING";
  }
}

function showLibrary(res) {
  const all = res.artists;
  const groups = {
    all: all,
    followed: all.filter((a) => a.followed),
    playlists: all.filter((a) => a.sources.some((s) => s !== "Liked Songs")),
    liked: all.filter((a) => a.sources.includes("Liked Songs")),
  };
  const labels = { all: "ALL", followed: "FOLLOWED", playlists: "ON PLAYLISTS", liked: "LIKED SONGS" };
  $("#libChips").innerHTML = Object.keys(groups).map((k) =>
    `<button class="chip ${k === libFilter ? "on" : ""}" data-filter="${k}">${labels[k]} <span>${groups[k].length}</span></button>`).join("");
  const plist = res.playlistsScanned ? `${res.playlists} PLAYLISTS SCANNED` : "PLAYLISTS NOT SCANNED YET";
  $("#libCount").textContent = `${pad(all.length, 3)} ARTISTS · ${plist}`;

  const q = libQuery.trim().toLowerCase();
  const list = groups[libFilter]
    .filter((a) => !q || a.name.toLowerCase().includes(q))
    .sort((a, b) => b.tracks - a.tracks || +b.followed - +a.followed || a.name.localeCompare(b.name));

  const meta = (a) => {
    const bits = [];
    if (a.tracks) bits.push(`${a.tracks} TRACK${a.tracks > 1 ? "S" : ""} SAVED`);
    if (a.followed) bits.push("FOLLOWED");
    return bits.join(" · ");
  };
  const where = (a) => {
    const s = a.sources.slice(0, 2).join(", ");
    return s ? `${s}${a.sources.length > 2 ? ` +${a.sources.length - 2}` : ""}` : (a.genres || []).slice(0, 2).join(" · ") || "Full discography";
  };
  $("#libGrid").innerHTML = list.length
    ? list.map((a) => cardHTML(artistHref(a.id), a.image || a.cover, meta(a) || "LIBRARY", a.name, where(a))).join("")
    : `<p class="dim">No artists match.</p>`;
  window.__lib = res;
}

document.addEventListener("input", (e) => {
  if (e.target.id !== "libSearch" || !window.__lib) return;
  libQuery = e.target.value;
  showLibrary(window.__lib);
});
document.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-filter]");
  if (chip && window.__lib) { libFilter = chip.dataset.filter; return showLibrary(window.__lib); }
  if (e.target.id === "libRescan") { LIBRARY_SCAN.clear(); runScan(renderToken); }
});

function releasesView() {
  const all = ARTISTS.flatMap((a) => a.discography.map((d) => ({ ...d, artist: a })))
    .sort((x, y) => (+String(y.year).slice(0, 4) || 0) - (+String(x.year).slice(0, 4) || 0));
  return `<div class="page"><section class="section">
    <div class="section-head"><h2>Releases</h2><span>${all.length} ITEMS</span></div>
    <div class="disco">${all.map((d) => relHTML({ ...d, sub: [d.artist.name, d.year, d.type].filter(Boolean).join(" · ") })).join("")}</div>
    <div id="albumPanel"></div>
  </section></div>`;
}

// A release tile. Clicking it expands the full tracklist (when connected).
function relHTML(d) {
  const albumId = idFromUrl(d.url);
  return `
    <div class="rel" data-album="${albumId}" data-title="${esc(d.title)}">
      <div class="img-glitch"><img src="${d.cover}" alt="" loading="lazy"></div>
      <div class="rel-title">${esc(d.title)}</div>
      <div class="rel-meta">${esc(d.sub ?? [d.year, d.type].filter(Boolean).join(" · "))}</div>
    </div>`;
}

function artistView(id) {
  const a = ARTISTS.find((x) => x.id === id);
  if (!a) return notFound();
  const items = a.tracks.map((t) => ({ ...t, artist: a.name, uri: `spotify:track:${idFromUrl(t.url)}` }));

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
          <button class="btn btn-accent" data-playall="top-${a.id}">▶ PLAY</button>
          <a class="btn" href="#/sp/${idFromUrl(a.spotify)}">FULL DISCOGRAPHY →</a>
        </div>
        <div class="tags">${a.genres.map((g, i) => `<span class="tag ${i === 0 ? "inv" : ""}">${g}</span>`).join("")}</div>
      </div>
    </section>

    <section class="stats">
      ${stat("TOP TRACKS", a.tracks.length)}
      ${stat("RELEASES LISTED", a.discography.length)}
      ${stat("COLLABS ON TOP TRACKS", a.tracks.filter((t) => t.feat).length)}
      <div class="stat"><div class="stat-label">BPM RANGE</div><div class="stat-value">${Math.min(...a.tracks.map((t) => t.bpm))}–${Math.max(...a.tracks.map((t) => t.bpm))}</div></div>
    </section>

    <section class="two-col">
      <div>
        <div class="block-title">TOP TRACKS</div>
        ${trackRows(`top-${a.id}`, items)}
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
      <div class="section-head"><h2>Key Releases</h2><span>CLICK FOR TRACKLIST</span></div>
      <div class="disco">${a.discography.map(relHTML).join("")}</div>
      <div id="albumPanel"></div>
    </section>
  </div>`;
}

// Any Spotify artist, loaded live: profile, top tracks and the whole discography
function liveArtistView(spotifyId) {
  const snap = LIBRARY.find((x) => x.id === spotifyId) || {};
  if (!SPOTIFY.connected) {
    return `<div class="page">
      <section class="artist-hero">
        <div class="art-wrap img-glitch">${snap.image ? `<img src="${snap.image}" alt="">` : ""}</div>
        <div class="artist-info">
          <a class="back" href="#/library">&lt; BACK TO LIBRARY</a>
          <h1 class="glitch" data-text="${esc(snap.name || "ARTIST")}">${esc((snap.name || "ARTIST").toUpperCase())}</h1>
          ${connectBanner("Connect to load this artist's full discography and play full songs.", `https://open.spotify.com/artist/${spotifyId}`)}
        </div>
      </section></div>`;
  }

  const tk = renderToken;
  (async () => {
    try {
      // Spotify caps this list at 10 per page (SPOTIFY.all follows the pages)
      const [artist, albums] = await Promise.all([
        SPOTIFY.api(`/artists/${spotifyId}`),
        SPOTIFY.all(`/artists/${spotifyId}/albums?include_groups=album,single,compilation&market=from_token&limit=10`),
      ]);
      if (tk !== renderToken) return;
      const name = artist.name;
      $("#liveName").textContent = name.toUpperCase();
      $("#liveName").dataset.text = name.toUpperCase();
      $("#liveSub").textContent = (artist.genres || []).join(" · ") || "Artist";
      if (artist.images?.[0]) $("#liveImg").innerHTML = `<img src="${artist.images[0].url}" alt="">`;
      $("#liveStats").innerHTML =
        stat("FOLLOWERS", artist.followers?.total || 0) +
        stat("ALBUMS", albums.filter((x) => x.album_type === "album").length) +
        stat("SINGLES & EPs", albums.filter((x) => x.album_type === "single").length) +
        stat("COMPILATIONS", albums.filter((x) => x.album_type === "compilation").length);
      $("#liveStats").querySelectorAll("[data-count]").forEach(countUp);

      // Spotify no longer gives new apps "top tracks", so lead with the latest release
      const newest = [...albums].sort((x, y) => y.release_date.localeCompare(x.release_date))[0];
      if (newest) {
        const tracks = await SPOTIFY.all(`/albums/${newest.id}/tracks?limit=50`);
        if (tk !== renderToken) return;
        const cover = newest.images?.[1]?.url || newest.images?.[0]?.url;
        const items = tracks.map((t) => ({
          title: t.name, artist: t.artists.map((x) => x.name).join(", "),
          feat: t.artists.filter((x) => x.id !== spotifyId).map((x) => x.name).join(", "),
          cover, uri: t.uri, url: t.external_urls.spotify, ms: t.duration_ms,
        }));
        $("#liveTopTitle").textContent = `LATEST: ${newest.name.toUpperCase()} · ${newest.release_date.slice(0, 4)}`;
        $("#liveTop").innerHTML = trackRows(`live-${spotifyId}`, items);
      } else {
        $("#liveTop").innerHTML = `<p class="dim">No releases found.</p>`;
      }
      $("#livePlay").dataset.playall = `live-${spotifyId}`;

      // de-duplicate releases that appear in several markets/editions
      const seen = new Set();
      const rels = albums.filter((r) => { const k = r.name.toLowerCase() + r.album_type; if (seen.has(k)) return false; seen.add(k); return true; })
        .sort((x, y) => y.release_date.localeCompare(x.release_date));
      $("#liveCount").textContent = `${rels.length} RELEASES · CLICK FOR TRACKLIST`;
      $("#liveDisco").innerHTML = rels.map((r) => relHTML({
        title: r.name, cover: r.images?.[0]?.url, url: r.external_urls.spotify,
        sub: `${r.release_date.slice(0, 4)} · ${r.album_type.toUpperCase()} · ${r.total_tracks} TRK`,
      })).join("");
      markPlaying();
    } catch (e) {
      if (tk === renderToken) $("#liveSub").textContent = "Couldn't load from Spotify. Try reconnecting.";
    }
  })();

  return `
  <div class="page">
    <section class="artist-hero">
      <div class="art-wrap img-glitch" id="liveImg">${snap.image ? `<img src="${snap.image}" alt="">` : ""}</div>
      <div class="artist-info">
        <a class="back" href="#/library">&lt; BACK TO LIBRARY</a>
        <div>
          <h1 class="glitch" id="liveName" data-text="${esc((snap.name || "LOADING").toUpperCase())}">${esc((snap.name || "LOADING…").toUpperCase())}</h1>
          <div class="artist-real" id="liveSub">Loading from Spotify…</div>
        </div>
        <div class="actions"><button class="btn btn-accent" id="livePlay">▶ PLAY</button></div>
      </div>
    </section>
    <section class="stats" id="liveStats"></section>
    <section class="section">
      <div class="block-title" id="liveTopTitle">LATEST RELEASE</div>
      <div id="liveTop"><p class="dim">Loading…</p></div>
    </section>
    <section class="section">
      <div class="section-head"><h2>Discography</h2><span id="liveCount">LOADING…</span></div>
      <div class="disco" id="liveDisco"></div>
      <div id="albumPanel"></div>
    </section>
  </div>`;
}

const notFound = () => `<div class="page section"><h2>404 // NOT FOUND</h2><a class="back" href="#/">&lt; BACK</a></div>`;
const stat = (label, n) => `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value" data-count="${n}">0</div></div>`;

/* ============ album tracklists ============ */
async function openAlbum(el) {
  const albumId = el.dataset.album;
  const panel = $("#albumPanel");
  if (!SPOTIFY.connected) {
    const url = `https://open.spotify.com/album/${albumId}`;
    if (!panel) return window.open(url, "_blank", "noopener");
    if (!SPOTIFY.configured) return window.open(url, "_blank", "noopener");
    panel.innerHTML = `<div class="album-panel">${connectBanner("Connect to open full tracklists and play whole albums.")}</div>`;
    return;
  }
  document.querySelectorAll(".rel.open").forEach((x) => x.classList.remove("open"));
  el.classList.add("open");
  if (!panel) return;
  const host = panel;
  host.innerHTML = `<div class="album-panel"><p class="dim">Loading tracklist…</p></div>`;
  try {
    const [album, tracks] = await Promise.all([
      SPOTIFY.api(`/albums/${albumId}`),
      SPOTIFY.all(`/albums/${albumId}/tracks?limit=50`),
    ]);
    const cover = album.images?.[1]?.url || album.images?.[0]?.url;
    const items = tracks.map((t) => ({
      title: t.name, artist: t.artists.map((x) => x.name).join(", "),
      feat: t.artists.slice(1).map((x) => x.name).join(", "), cover, uri: t.uri,
      url: t.external_urls.spotify, ms: t.duration_ms,
    }));
    host.innerHTML = `<div class="album-panel">
      <div class="album-head">
        <img src="${cover}" alt="">
        <div>
          <div class="block-title">${esc(album.album_type.toUpperCase())} · ${album.release_date.slice(0, 4)} · ${esc(album.label || "")}</div>
          <h3>${esc(album.name)}</h3>
          <button class="btn btn-accent" data-playall="album-${albumId}">▶ PLAY ALBUM</button>
        </div>
      </div>
      ${trackRows(`album-${albumId}`, items)}
    </div>`;
    markPlaying();
    host.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch {
    host.innerHTML = `<div class="album-panel"><p class="dim">Couldn't load this release.</p></div>`;
  }
}

/* ============ router ============ */
function render() {
  renderToken++;
  const hash = location.hash.slice(1) || "/";
  const [, page, id] = hash.split("/");
  if (page === "artist") app.innerHTML = artistView(id);
  else if (page === "sp") app.innerHTML = liveArtistView(id);
  else if (page === "artists") app.innerHTML = artistsView();
  else if (page === "library") app.innerHTML = libraryView();
  else if (page === "releases") app.innerHTML = releasesView();
  else app.innerHTML = homeView();

  const navKey = page === "sp" ? "library" : page === "artist" ? "artists" : page || "";
  document.querySelectorAll(".topbar nav a").forEach((a) =>
    a.classList.toggle("active", a.getAttribute("href") === "#/" + navKey));

  app.querySelectorAll("[data-count]").forEach(countUp);
  markPlaying();
  window.scrollTo(0, 0);
}

// One click handler for everything dynamic on the page
document.addEventListener("click", (e) => {
  const tr = e.target.closest(".track");
  if (tr) return playQueue(tr.dataset.q, +tr.dataset.i);
  const pa = e.target.closest("[data-playall]");
  if (pa && pa.dataset.playall) return playQueue(pa.dataset.playall, 0);
  if (e.target.closest("[data-connect]")) return SPOTIFY.login();
  const rel = e.target.closest(".rel[data-album]");
  if (rel) return openAlbum(rel);
});

function countUp(el) {
  const target = +el.dataset.count;
  const start = performance.now(), dur = 700;
  (function tick(now) {
    const p = Math.min(1, (now - start) / dur);
    el.textContent = p < 1 ? fmt(Math.floor(Math.random() * Math.max(99, target))) : fmt(target);
    if (p < 1) requestAnimationFrame(tick);
  })(start);
}

/* ============ playback ============ */
// Two engines: full songs via Spotify (when connected + Premium),
// or 30s previews through a normal <audio> element as a fallback.
const audio = new Audio();
audio.crossOrigin = "anonymous";
let ctx, analyser;
let now = null;           // { key, i, item }
let mode = "preview";     // "preview" | "full"
let sdkState = null;      // last Spotify player state

function ensureAnalyser() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    ctx.createMediaElementSource(audio).connect(analyser);
    analyser.connect(ctx.destination);
  } catch { analyser = null; }
}

async function playQueue(key, i) {
  const items = queues[key];
  const item = items && items[i];
  if (!item) return;
  if (now && now.key === key && now.i === i) return togglePlay();

  if (SPOTIFY.ready) {
    try {
      audio.pause();
      mode = "full";
      now = { key, i, item };
      setNowPlaying(item);
      await SPOTIFY.play(items.map((t) => t.uri), i);
      return;
    } catch (e) { console.warn(e); toast("Couldn't start Spotify playback. Using preview."); }
  }

  if (item.preview) {
    mode = "preview";
    now = { key, i, item };
    ensureAnalyser();
    ctx && ctx.resume();
    audio.src = item.preview;
    audio.play().catch(() => {});
    setNowPlaying(item);
    if (!SPOTIFY.connected) toast("Playing a 30s preview. Connect Spotify for full songs.");
    else if (SPOTIFY.error) toast(SPOTIFY.error);
    return;
  }

  if (!SPOTIFY.connected) { toast("Connect Spotify to play full songs."); return SPOTIFY.login(); }
  toast(SPOTIFY.error || "Player is still starting. Try again in a second.");
}

function setNowPlaying(item) {
  $("#nowTitle").textContent = `${item.artist} — ${item.title}`;
  $("#bpm").textContent = mode === "full" ? "FULL" : "PREVIEW";
  $("#bpm").classList.toggle("full", mode === "full");
  if (item.cover) { $("#nowCover").src = item.cover; $("#nowCover").hidden = false; }
  $("#spotifyLink").href = item.url;
  $("#spotifyLink").hidden = false;
  markPlaying();
}

function togglePlay() {
  if (!now) {
    const first = Object.keys(queues)[0];
    return first ? playQueue(first, 0) : undefined;
  }
  if (mode === "full" && SPOTIFY.player) return SPOTIFY.player.togglePlay();
  ctx && ctx.resume();
  audio.paused ? audio.play() : audio.pause();
}

const isPlaying = () => (mode === "full" ? sdkState && !sdkState.paused : !audio.paused);

function markPlaying() {
  $("#playBtn").textContent = now && isPlaying() ? "❚❚" : "▶";
  const uri = now && now.item.uri;
  document.querySelectorAll(".track").forEach((el) => el.classList.toggle("playing", !!uri && el.dataset.uri === uri));
}

// preview engine events
audio.addEventListener("ended", () => {
  if (!now || mode !== "preview") return;
  const { key, i } = now;
  now = null;
  if (queues[key] && i + 1 < queues[key].length) playQueue(key, i + 1);
  else markPlaying();
});
["play", "pause"].forEach((ev) => audio.addEventListener(ev, markPlaying));
audio.addEventListener("timeupdate", () => {
  if (mode === "preview") setProgress(audio.currentTime, audio.duration || 30);
});

// full-song engine events (Spotify keeps the queue; we mirror its state)
SPOTIFY.onState((s) => {
  updateConnectUI();
  if (!s) return;
  sdkState = { ...s, at: performance.now() };
  const cur = s.track_window?.current_track;
  if (cur && mode === "full") {
    const art = cur.album?.images?.[0]?.url;
    const known = Object.values(queues).flat().find((t) => t.uri === cur.uri || t.uri === cur.linked_from?.uri);
    now = { ...(now || {}), item: known || { title: cur.name, artist: cur.artists.map((a) => a.name).join(", "), cover: art, uri: cur.uri, url: `https://open.spotify.com/track/${cur.id}` } };
    setNowPlaying(now.item);
  }
  markPlaying();
});

function setProgress(pos, dur) {
  $("#time").textContent = `${mmss(pos || 0)} / ${mmss(dur || 0)}`;
  $("#progress").style.width = `${dur ? (pos / dur) * 100 : 0}%`;
}
setInterval(() => {
  if (mode !== "full" || !sdkState) return;
  const pos = sdkState.paused ? sdkState.position : sdkState.position + (performance.now() - sdkState.at);
  setProgress(pos / 1000, sdkState.duration / 1000);
}, 250);

$("#playBtn").addEventListener("click", togglePlay);
// click the progress bar to seek
$(".progress").addEventListener("click", (e) => {
  const f = e.offsetX / e.currentTarget.clientWidth;
  if (mode === "full" && sdkState) SPOTIFY.player.seek(f * sdkState.duration);
  else if (audio.duration) audio.currentTime = f * audio.duration;
});

/* visualizer: real FFT for previews; Spotify's stream is protected, so in
   full mode the bars are driven by a synthetic pulse instead */
const viz = $("#viz"), vc = viz.getContext("2d");
const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#fff";
function drawViz(t) {
  const w = (viz.width = viz.clientWidth * devicePixelRatio), h = (viz.height = 40 * devicePixelRatio);
  vc.clearRect(0, 0, w, h);
  const bars = 64, bw = w / bars;
  const data = new Uint8Array(analyser ? analyser.frequencyBinCount : 0);
  if (analyser) analyser.getByteFrequencyData(data);
  const playing = now && isPlaying();
  const beat = Math.pow(Math.max(0, Math.sin(t / 140)), 6);
  for (let i = 0; i < bars; i++) {
    let v;
    if (!playing) v = 0.04 + Math.random() * 0.03;
    else if (mode === "preview" && analyser) v = data[i] / 255;
    else v = Math.max(0.05, (1 - i / bars) * (0.35 + 0.55 * beat) + Math.random() * 0.25 * (1 - i / bars * 0.6));
    const bh = Math.max(1, v * h);
    vc.fillStyle = playing && v > 0.75 ? accent : "#fff";
    vc.fillRect(i * bw, h - bh, bw - 2, bh);
  }
  requestAnimationFrame(drawViz);
}
requestAnimationFrame(drawViz);

/* connect button in the top bar */
function updateConnectUI() {
  const b = $("#connectBtn");
  if (!SPOTIFY.configured) { b.hidden = true; return; }
  b.hidden = false;
  if (!SPOTIFY.connected) { b.textContent = "CONNECT"; b.title = "Connect Spotify to stream full songs"; }
  else if (SPOTIFY.error) { b.textContent = "PREVIEWS"; b.title = SPOTIFY.error; }
  else if (SPOTIFY.ready) { b.textContent = "● LIVE"; b.title = "Streaming full songs. Click to disconnect"; }
  else { b.textContent = "STARTING…"; }
}
$("#connectBtn").addEventListener("click", () => {
  if (!SPOTIFY.connected) return SPOTIFY.login();
  if (SPOTIFY.error) return toast(SPOTIFY.error);
  if (confirm("Disconnect Spotify from LANGISON?")) SPOTIFY.logout();
});

/* clock */
setInterval(() => {
  const d = new Date();
  $("#clock").textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} // LIVE`;
}, 1000);

/* install as a desktop app */
let installPrompt = null;
const installed = () => matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
  if (!installed()) $("#installBtn").hidden = false;
});
$("#installBtn").addEventListener("click", async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  installPrompt = null;
  $("#installBtn").hidden = true;
  if (outcome === "accepted") toast("LANGISON installed. Find it in your apps.");
});
window.addEventListener("appinstalled", () => { $("#installBtn").hidden = true; });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

/* boot */
(async () => {
  await SPOTIFY.handleRedirect();
  updateConnectUI();
  SPOTIFY.startPlayer();
  window.addEventListener("hashchange", render);
  render();
})();
