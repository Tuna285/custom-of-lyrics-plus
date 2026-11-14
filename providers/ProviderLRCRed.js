const ProviderLRCRed = (() => {
  const baseURL = "https://lrc.red";
  const yamlCache = new Map();
  const MAX_YAML_CACHE = 60;

  function setYamlCache(key, value) {
    if (yamlCache.size >= MAX_YAML_CACHE) {
      const oldestKey = yamlCache.keys().next().value;
      if (oldestKey !== undefined) yamlCache.delete(oldestKey);
    }
    yamlCache.set(key, value);
  }

  async function request(path) {
    const response = await fetch(`${baseURL}${path}`, {
      headers: { "X-Client-ID": `Spicetify/${Spicetify.Config.version} (https://github.com/spicetify/cli)` },
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`lrc.red request failed: ${response.status}`);
    return response;
  }

  function normalize(value) {
    return (value || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }

  function normalizeTitle(value) {
    return normalize(
      (value || "")
        .replace(/\s*[\[(](?:feat(?:uring)?|ft|with)\.?\s+[^)\]]*[\])]/gi, "")
        .replace(/\s+(?:[-–—]\s*)?(?:feat(?:uring)?|ft)\.?\s+.+$/i, ""),
    );
  }

  async function findTrack(info) {
    if (/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(info.isrc || "")) {
      const response = await request(`/s/${info.isrc.toUpperCase()}.json`);
      if (response) return response.json();
    }
    const duration = info.duration / 1000;
    const title = normalizeTitle(info.title);
    const artists = [...(info.artists || []), info.artist].map(normalize).filter(Boolean);
    const sortMatches = (list) =>
      list.sort(
        (a, b) =>
          Number(artists.some((artist) => ` ${normalize(b.artist)} `.includes(` ${artist} `))) -
            Number(artists.some((artist) => ` ${normalize(a.artist)} `.includes(` ${artist} `))) ||
          Number(normalize(b.title) === normalize(info.title)) - Number(normalize(a.title) === normalize(info.title)) ||
          Number(normalize(b.album) === normalize(info.album)) - Number(normalize(a.album) === normalize(info.album)) ||
          Math.abs(a.duration - duration) - Math.abs(b.duration - duration),
      );

    const response = await request(`/search.json?q=${encodeURIComponent(`${info.title} ${info.artist}`)}`);
    const search = response && (await response.json());
    const matches = (search?.hits || []).filter(
      (track) =>
        normalizeTitle(track.title) === title &&
        artists.some((artist) => ` ${normalize(track.artist)} `.includes(` ${artist} `)) &&
        (!duration || Math.abs(track.duration - duration) <= 5),
    );
    if (matches.length) {
      sortMatches(matches);
      return matches[0];
    }

    // Fallback when Romanized/CJK artist names differ (e.g., "sakanaction" vs "サカナクション")
    if (duration > 0) {
      const titleRes = await request(`/search.json?q=${encodeURIComponent(info.title)}`);
      const titleSearch = titleRes && (await titleRes.json());
      const strictMatches = (titleSearch?.hits || []).filter(
        (track) => normalizeTitle(track.title) === title && Math.abs(track.duration - duration) <= 2.5,
      );
      if (strictMatches.length) {
        sortMatches(strictMatches);
        return strictMatches[0];
      }
    }

    return null;
  }

  async function searchTracks(query, info = null, limit = 8) {
    const cleanQ = (query || "").trim();
    if (!cleanQ) return [];

    const results = [];
    const seenIsrc = new Set();

    // Prepend exact ISRC hit on initial search when available
    if (info && /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(info.isrc || "")) {
      const initialQuery = `${info.title || ""} ${info.artist || ""}`.trim().toLowerCase();
      if (!initialQuery || cleanQ.toLowerCase() === initialQuery) {
        try {
          const isrcRes = await request(`/s/${info.isrc.toUpperCase()}.json`);
          const isrcTrack = isrcRes && (await isrcRes.json());
          if (isrcTrack?.isrc) {
            seenIsrc.add(isrcTrack.isrc);
            results.push(isrcTrack);
          }
        } catch (_) {}
      }
    }

    try {
      const response = await request(`/search.json?q=${encodeURIComponent(cleanQ)}`);
      const search = response && (await response.json());
      const hits = Array.isArray(search?.hits) ? search.hits : [];
      for (const hit of hits) {
        if (!hit?.isrc || seenIsrc.has(hit.isrc)) continue;
        seenIsrc.add(hit.isrc);
        results.push(hit);
        if (results.length >= limit) break;
      }
    } catch (_) {}

    return results.slice(0, limit);
  }

  async function fetchLyricsByTrack(track, durationMs = 0) {
    if (!track?.isrc) return null;
    const cacheKey = track.isrc.toUpperCase();
    let yamlText = yamlCache.get(cacheKey);
    if (yamlText === undefined) {
      const response = await request(`/s/${encodeURIComponent(track.isrc)}.lyricsfile.yaml`);
      if (!response) {
        setYamlCache(cacheKey, null);
        return null;
      }
      yamlText = await response.text();
      setYamlCache(cacheKey, yamlText);
    }
    if (!yamlText) return null;
    const lyrics = await Lyricsfile.parseYaml(yamlText, durationMs);
    if (!lyrics?.unsynced?.length && !lyrics?.synced?.length && !lyrics?.karaoke?.length) return null;
    return {
      ...lyrics,
      karaoke: lyrics.karaoke?.length ? lyrics.karaoke : null,
      synced: lyrics.synced?.length ? lyrics.synced : null,
      unsynced: lyrics.unsynced?.length ? lyrics.unsynced : lyrics.synced || null,
      provider: "lrc.red",
      copyright: null,
    };
  }

  async function findLyrics(info) {
    const track = await findTrack(info);
    if (!track) return { error: "No lyrics", uri: info.uri };
    const lyrics = await fetchLyricsByTrack(track, info.duration);
    if (!lyrics) return { error: "No lyrics", uri: info.uri };
    return { ...lyrics, uri: info.uri };
  }

  return { findLyrics, searchTracks, fetchLyricsByTrack };
})();

window.ProviderLRCRed = ProviderLRCRed;
if (window.LyricsPlus) {
  window.LyricsPlus.ProviderLRCRed = ProviderLRCRed;
}
