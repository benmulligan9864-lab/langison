// Spotify connection: login (PKCE, no server needed), Web API calls,
// and the Web Playback SDK for full-length streaming inside LANGISON.
const SPOTIFY = (() => {
  const CLIENT_ID = (window.LANGISON_CONFIG || {}).SPOTIFY_CLIENT_ID;
  // Spotify doesn't accept "localhost" redirect URIs, so local dev uses 127.0.0.1
  const REDIRECT = location.origin.replace("//localhost", "//127.0.0.1") + location.pathname;
  const SCOPES = [
    "streaming", "user-read-email", "user-read-private",
    "user-follow-read", "user-library-read",
    "playlist-read-private", "playlist-read-collaborative",
    "user-read-playback-state", "user-modify-playback-state",
  ].join(" ");
  const KEY = "langison.spotify";

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} },
    clear() { try { localStorage.removeItem(KEY); } catch {} },
  };

  const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  async function login() {
    if (!CLIENT_ID) { alert("Spotify isn't set up yet: add your Client ID to config.js"); return; }
    if (location.hostname === "localhost") { // keep the verifier on the same origin as the redirect
      location.href = location.href.replace("//localhost", "//127.0.0.1");
      return;
    }
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    sessionStorage.setItem("langison.verifier", verifier);
    sessionStorage.setItem("langison.return", location.hash || "#/");
    const q = new URLSearchParams({
      response_type: "code", client_id: CLIENT_ID, scope: SCOPES,
      redirect_uri: REDIRECT, code_challenge_method: "S256", code_challenge: challenge,
    });
    location.href = `https://accounts.spotify.com/authorize?${q}`;
  }

  async function tokenRequest(params) {
    const r = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
    });
    if (!r.ok) throw new Error("Spotify login failed");
    const t = await r.json();
    const prev = store.get() || {};
    const saved = {
      access: t.access_token,
      refresh: t.refresh_token || prev.refresh,
      expires: Date.now() + (t.expires_in - 60) * 1000,
      scope: t.scope || prev.scope || "",
    };
    store.set(saved);
    return saved;
  }

  // Called once on page load: finishes the login redirect if there is one.
  async function handleRedirect() {
    const p = new URLSearchParams(location.search);
    const code = p.get("code");
    if (!code && !p.get("error")) return;
    const back = sessionStorage.getItem("langison.return") || "#/";
    if (code) {
      try {
        await tokenRequest({
          grant_type: "authorization_code", code, redirect_uri: REDIRECT,
          code_verifier: sessionStorage.getItem("langison.verifier") || "",
        });
      } catch (e) { console.warn(e); }
    }
    history.replaceState(null, "", location.pathname + back);
  }

  // Only one refresh at a time: Spotify rotates the refresh token, so two
  // parallel refreshes would make the second one fail.
  let refreshing = null;
  async function token() {
    const t = store.get();
    if (!t) return null;
    if (Date.now() <= t.expires) return t.access;
    if (!refreshing) {
      refreshing = tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh })
        .catch(() => { store.clear(); return null; })
        .finally(() => { refreshing = null; });
    }
    const fresh = await refreshing;
    return fresh && fresh.access;
  }

  async function api(path, opts = {}, attempt = 0) {
    const tk = await token();
    if (!tk) throw new Error("not-connected");
    const r = await fetch(path.startsWith("http") ? path : `https://api.spotify.com/v1${path}`, {
      ...opts, headers: { Authorization: `Bearer ${tk}`, "Content-Type": "application/json", ...(opts.headers || {}) },
    });
    if (r.status === 429) {
      // Rate limited. Wait and retry a couple of times, then give up rather
      // than hang (Spotify sometimes sends no Retry-After when the quota is spent).
      const wait = +r.headers.get("Retry-After");
      if (attempt < 2 && wait && wait <= 10) {
        await new Promise((res) => setTimeout(res, wait * 1000));
        return api(path, opts, attempt + 1);
      }
      throw new Error("Spotify API 429");
    }
    if (r.status === 204) return null;
    if (!r.ok) throw new Error(`Spotify API ${r.status}`);
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }

  // Follow every "next" link and collect all items. Spotify has been
  // shrinking page sizes for new apps, so if 50 is rejected, retry with 10.
  async function all(path, pick = (d) => d) {
    try { return await walk(path, pick); }
    catch (e) {
      if (/ 400$/.test(e.message) && /limit=50/.test(path)) return walk(path.replace("limit=50", "limit=10"), pick);
      throw e;
    }
  }
  async function walk(path, pick) {
    const out = [];
    let url = path;
    while (url) {
      const d = pick(await api(url));
      out.push(...d.items);
      url = d.next;
    }
    return out;
  }
  const hasScope = (sc) => ((store.get() || {}).scope || "").split(" ").includes(sc);

  /* ---------- Web Playback SDK ---------- */
  let player = null, deviceId = null, sdkError = null;
  const listeners = new Set();
  const onState = (fn) => listeners.add(fn);

  function startPlayer() {
    if (player || !store.get()) return;
    window.onSpotifyWebPlaybackSDKReady = () => {
      player = new Spotify.Player({
        name: "LANGISON",
        getOAuthToken: async (cb) => cb(await token()),
        volume: 0.8,
      });
      player.addListener("ready", ({ device_id }) => { deviceId = device_id; emit(null); });
      player.addListener("not_ready", () => { deviceId = null; });
      player.addListener("player_state_changed", (s) => emit(s));
      player.addListener("account_error", () => { sdkError = "Full songs need Spotify Premium. Playing previews instead."; emit(null); });
      player.addListener("authentication_error", () => { sdkError = "Spotify login expired. Reconnect."; store.clear(); emit(null); });
      player.addListener("initialization_error", () => {
        sdkError = "This browser can't play full Spotify songs (it needs DRM support). Use Chrome, Edge, Firefox or Safari.";
        emit(null);
      });
      player.connect();
    };
    const s = document.createElement("script");
    s.src = "https://sdk.scdn.co/spotify-player.js";
    document.head.appendChild(s);
  }
  function emit(s) { listeners.forEach((fn) => fn(s)); }

  async function play(uris, offset = 0) {
    if (!deviceId) throw new Error("player-not-ready");
    await player.activateElement?.(); // needed on some browsers before audio can start
    await api(`/me/player/play?device_id=${deviceId}`, {
      method: "PUT", body: JSON.stringify({ uris, offset: { position: offset } }),
    });
  }

  return {
    get configured() { return !!CLIENT_ID; },
    get connected() { return !!store.get(); },
    get ready() { return !!deviceId && !sdkError; },
    get error() { return sdkError; },
    get player() { return player; },
    login, logout() { store.clear(); player?.disconnect(); location.reload(); },
    handleRedirect, api, all, startPlayer, onState, play, hasScope,
  };
})();
