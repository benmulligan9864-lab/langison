// Builds the Library: every artist you follow, plus every artist on your
// playlists and liked songs. Results are cached in this browser for an hour.
const LIBRARY_SCAN = (() => {
  const CACHE = "langison.library.v1";
  const TTL = 60 * 60 * 1000;

  const load = () => {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE));
      return c && Date.now() - c.at < TTL ? c : null;
    } catch { return null; }
  };
  const save = (c) => { try { localStorage.setItem(CACHE, JSON.stringify(c)); } catch {} };
  const clear = () => { try { localStorage.removeItem(CACHE); } catch {} };

  // Spotify renamed playlist "tracks" to "items" for newer apps; support both.
  async function playlistTracks(id) {
    let rows;
    try { rows = await SPOTIFY.all(`/playlists/${id}/items?limit=50`); }
    catch { rows = await SPOTIFY.all(`/playlists/${id}/tracks?limit=50`); }
    return rows.map((r) => r.item || r.track).filter((t) => t && t.type === "track" && !t.is_local);
  }

  async function scan(onProgress = () => {}) {
    const artists = new Map(); // id -> { id, name, image, tracks, followed, sources:Set }
    const touch = (a, cover, source) => {
      if (!a || !a.id) return;
      let e = artists.get(a.id);
      if (!e) artists.set(a.id, (e = { id: a.id, name: a.name, image: null, cover: null, tracks: 0, followed: false, sources: new Set() }));
      if (cover && !e.cover) e.cover = cover;
      if (source) { e.tracks++; e.sources.add(source); }
      return e;
    };
    const addTracks = (tracks, source) => tracks.forEach((t) =>
      t.artists.forEach((a) => touch(a, t.album?.images?.[1]?.url || t.album?.images?.[0]?.url, source)));

    onProgress("Loading artists you follow…");
    const followed = await SPOTIFY.all("/me/following?type=artist&limit=50", (d) => d.artists);
    followed.forEach((a) => {
      const e = touch(a);
      e.followed = true;
      e.image = a.images?.[1]?.url || a.images?.[0]?.url || null;
      e.genres = a.genres || [];
    });

    onProgress("Loading liked songs…");
    try { addTracks((await SPOTIFY.all("/me/tracks?limit=50")).map((r) => r.track).filter(Boolean), "Liked Songs"); }
    catch (e) { console.warn("liked songs", e); }

    let playlists = [];
    let playlistError = null;
    if (SPOTIFY.hasScope("playlist-read-private")) {
      try { playlists = await SPOTIFY.all("/me/playlists?limit=50"); }
      catch (e) { playlistError = e.message; }
      for (let i = 0; i < playlists.length; i++) {
        const p = playlists[i];
        onProgress(`Scanning playlist ${i + 1}/${playlists.length}: ${p.name}`);
        try { addTracks(await playlistTracks(p.id), p.name); }
        catch (e) { console.warn("playlist", p.name, e); } // Spotify-made playlists can be off limits
      }
    }

    const pack = () => ({
      at: Date.now(),
      playlists: playlists.length,
      playlistsScanned: SPOTIFY.hasScope("playlist-read-private"),
      playlistError,
      artists: [...artists.values()].map((e) => ({ ...e, sources: [...e.sources] })),
    });
    save(pack()); // keep what we have even if the photo step below fails

    // Track listings only carry an artist's name, so fetch photos for the rest.
    const missing = [...artists.values()].filter((e) => !e.image).map((e) => e.id);
    for (let i = 0; i < missing.length; i += 50) {
      onProgress(`Loading artist photos ${Math.min(i + 50, missing.length)}/${missing.length}…`);
      try {
        const { artists: batch } = await SPOTIFY.api(`/artists?ids=${missing.slice(i, i + 50).join(",")}`);
        batch.forEach((a) => {
          const e = a && artists.get(a.id);
          if (e) { e.image = a.images?.[1]?.url || a.images?.[0]?.url || null; e.genres = a.genres || []; }
        });
      } catch { break; } // batch lookup not allowed: album covers stand in
    }

    const result = pack();
    save(result);
    return result;
  }

  return { load, scan, clear };
})();
