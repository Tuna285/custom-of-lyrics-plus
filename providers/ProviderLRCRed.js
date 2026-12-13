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
    const opts = {
      headers: { "X-Client-ID": `Spicetify/${Spicetify.Config.version} (https://github.com/spicetify/cli)` },
    };
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
      opts.signal = AbortSignal.timeout(5000);
    }
    const response = await fetch(`${baseURL}${path}`, opts);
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

  function matchesArtist(candArtist, info) {
    if (!candArtist || !info) return false;
    const U = typeof Utils !== "undefined" ? Utils : (typeof window !== "undefined" ? window.LyricsPlus?.Utils : null);
    if (U?.matchArtistNames && U.matchArtistNames(candArtist, info.artist || "").matched) {
      return true;
    }
    const artists = [...(info.artists || []), info.artist].map(normalize).filter(Boolean);
    const normCand = ` ${normalize(candArtist)} `;
    return artists.some((artist) => artist && normCand.includes(` ${artist} `));
  }

  async function findTrack(info) {
    if (/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(info.isrc || "")) {
      const response = await request(`/s/${info.isrc.toUpperCase()}.json`);
      if (response) return response.json();
    }
    const duration = info.duration / 1000;
    const title = normalizeTitle(info.title);
    const sortMatches = (list) =>
      list.sort(
        (a, b) =>
          Number(matchesArtist(b.artist, info)) - Number(matchesArtist(a.artist, info)) ||
          Number(normalize(b.title) === normalize(info.title)) - Number(normalize(a.title) === normalize(info.title)) ||
          Number(normalize(b.album) === normalize(info.album)) - Number(normalize(a.album) === normalize(info.album)) ||
          Math.abs(a.duration - duration) - Math.abs(b.duration - duration),
      );

    const response = await request(`/search.json?q=${encodeURIComponent(`${info.title} ${info.artist}`)}`);
    const search = response && (await response.json());
    const matches = (search?.hits || []).filter(
      (track) =>
        normalizeTitle(track.title) === title &&
        matchesArtist(track.artist, info) &&
        (!duration || Math.abs(track.duration - duration) <= 5),
    );
    if (matches.length) {
      sortMatches(matches);
      return matches[0];
    }

    // Fallback when Romanized/Kana/CJK artist names differ (e.g., "Tota" vs "とた" or "sakanaction" vs "サカナクション")
    if (duration > 0) {
      const titleRes = await request(`/search.json?q=${encodeURIComponent(info.title)}`);
      const titleSearch = titleRes && (await titleRes.json());
      const U = typeof Utils !== "undefined" ? Utils : (typeof window !== "undefined" ? window.LyricsPlus?.Utils : null);
      const hasCjk = U?.hasCjkScript || ((s) => /[\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/.test(s || ""));
      const strictMatches = (titleSearch?.hits || []).filter((track) => {
        if (normalizeTitle(track.title) !== title) return false;
        if (matchesArtist(track.artist, info)) {
          return Math.abs(track.duration - duration) <= 5;
        }
        const scriptDiff = Boolean(info.artist && track.artist && hasCjk(info.artist) !== hasCjk(track.artist));
        return scriptDiff && Math.abs(track.duration - duration) <= 2.0;
      });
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
    const initialQuery = info ? `${info.title || ""} ${info.artist || ""}`.trim().toLowerCase() : "";
    const isInitialQuery = Boolean(info && (!initialQuery || cleanQ.toLowerCase() === initialQuery));

    // Prepend exact ISRC hit on initial search when available
    if (info && /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(info.isrc || "") && isInitialQuery) {
      try {
        const isrcRes = await request(`/s/${info.isrc.toUpperCase()}.json`);
        const isrcTrack = isrcRes && (await isrcRes.json());
        if (isrcTrack?.isrc) {
          seenIsrc.add(isrcTrack.isrc);
          results.push(isrcTrack);
        }
      } catch (_) {}
    }

    const appendHits = async (qStr) => {
      try {
        const response = await request(`/search.json?q=${encodeURIComponent(qStr)}`);
        const search = response && (await response.json());
        const hits = Array.isArray(search?.hits) ? search.hits : [];
        for (const hit of hits) {
          if (!hit?.isrc || seenIsrc.has(hit.isrc)) continue;
          seenIsrc.add(hit.isrc);
          results.push(hit);
        }
      } catch (_) {}
    };

    await appendHits(cleanQ);

    // If initial "Title Artist" search found no matching artist (e.g. "Spiral Tota" vs "とた"), try clean title
    if (isInitialQuery && info?.title) {
      const hasArtistHit = results.some((h) => matchesArtist(h.artist, info));
      if (!hasArtistHit) {
        const U = typeof Utils !== "undefined" ? Utils : (typeof window !== "undefined" ? window.LyricsPlus?.Utils : null);
        const cleanTitle = U?.removeSongFeat && U?.removeExtraInfo ? U.removeSongFeat(U.removeExtraInfo(info.title)) : info.title;
        if (cleanTitle && cleanTitle.toLowerCase() !== cleanQ.toLowerCase()) {
          await appendHits(cleanTitle);
          results.sort((a, b) => Number(matchesArtist(b.artist, info)) - Number(matchesArtist(a.artist, info)));
        }
      }
    }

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
