const ProviderAMLL = (() => {
  const JSDELIVR_BASE = "https://cdn.jsdelivr.net/gh/amll-dev/amll-ttml-db@main";
  const RAW_GITHUB_BASE = "https://raw.githubusercontent.com/amll-dev/amll-ttml-db/main";
  const INDEX_PATH = "spotify-lyrics/index.jsonl";

  let indexEntriesCache = null;
  let indexLoadPromise = null;
  const missCache = new Set();
  const ttmlCache = new Map();
  const MAX_TTML_CACHE = 60;

  function setTtmlCache(key, value) {
    if (ttmlCache.size >= MAX_TTML_CACHE) {
      const oldestKey = ttmlCache.keys().next().value;
      if (oldestKey !== undefined) ttmlCache.delete(oldestKey);
    }
    ttmlCache.set(key, value);
  }

  function normalizeText(str) {
    if (!str) return "";
    return String(str)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/[()[\]{}【】（）「」『』.,!?;:'"`~@#$%^&*_+=|\\/<>-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeTitle(str) {
    if (!str) return "";
    let clean = String(str);
    if (typeof Utils !== "undefined") {
      if (typeof Utils.removeSongFeat === "function") clean = Utils.removeSongFeat(clean);
      if (typeof Utils.removeExtraInfo === "function") clean = Utils.removeExtraInfo(clean);
    }
    return normalizeText(clean);
  }

  function getMetaValues(metadata, key) {
    if (!metadata) return [];
    const targetKey = key.toLowerCase();
    const out = [];

    if (Array.isArray(metadata)) {
      for (const pair of metadata) {
        if (Array.isArray(pair) && String(pair[0]).toLowerCase() === targetKey) {
          const vals = Array.isArray(pair[1]) ? pair[1] : [pair[1]];
          for (const v of vals) {
            if (v != null && String(v).trim()) out.push(String(v).trim());
          }
        } else if (pair && typeof pair === "object" && String(pair.key || "").toLowerCase() === targetKey) {
          const vals = Array.isArray(pair.value) ? pair.value : [pair.value];
          for (const v of vals) {
            if (v != null && String(v).trim()) out.push(String(v).trim());
          }
        }
      }
      return out;
    }

    if (typeof metadata === "object") {
      for (const [k, v] of Object.entries(metadata)) {
        if (k.toLowerCase() === targetKey && v != null) {
          const vals = Array.isArray(v) ? v : [v];
          for (const item of vals) {
            if (item != null && String(item).trim()) out.push(String(item).trim());
          }
        }
      }
    }

    return out;
  }

  async function fetchTextWithFallback(relPath, timeoutMs = 6000) {
    const cleanPath = relPath.replace(/^\/+/, "");
    const urls = [`${JSDELIVR_BASE}/${cleanPath}`, `${RAW_GITHUB_BASE}/${cleanPath}`];

    for (const url of urls) {
      try {
        const opts = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? { signal: AbortSignal.timeout(timeoutMs) }
          : undefined;
        const res = await fetch(url, opts);
        if (res.ok) {
          return await res.text();
        }
        // Do not hit raw GitHub on definitive 404; only fall back on transient errors/5xx.
        if (res.status === 404) {
          return null;
        }
      } catch (_) {}
    }
    return null;
  }

  function buildIndexEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    const isrcs = getMetaValues(raw.metadata, "isrc").map((s) => s.toUpperCase());
    const spotifyIds = getMetaValues(raw.metadata, "spotifyId");
    const titles = getMetaValues(raw.metadata, "musicName");
    const artists = getMetaValues(raw.metadata, "artists");
    const normTitles = [...new Set(titles.flatMap((t) => [normalizeText(t), normalizeTitle(t)]).filter(Boolean))];
    const toRomaji = typeof Utils !== "undefined" && typeof Utils.kanaToRomaji === "function" ? Utils.kanaToRomaji.bind(Utils) : null;
    const normArtists = [...new Set(artists.flatMap((a) => {
      const n = normalizeText(a);
      const r = toRomaji && /[\u3040-\u30ff]/.test(a || "") ? normalizeText(toRomaji(a)) : "";
      return r && r !== n ? [n, r] : [n];
    }).filter(Boolean))];

    return {
      id: raw.id || spotifyIds[0] || "",
      rawLyricFile: raw.rawLyricFile || "",
      title: titles[0] || "",
      artist: artists.join(", ") || "",
      isrcs,
      spotifyIds,
      normTitles,
      normArtists,
    };
  }

  const INDEX_IDB_KEY = "amll:index_entries:v1";
  const INDEX_IDB_TTL_MS = 24 * 60 * 60 * 1000;

  async function getIndexEntries() {
    if (indexEntriesCache) return indexEntriesCache;
    if (indexLoadPromise) return indexLoadPromise;

    indexLoadPromise = (async () => {
      try {
        if (typeof IDBCache !== "undefined" && typeof IDBCache.get === "function") {
          try {
            const cached = await IDBCache.get(INDEX_IDB_KEY);
            if (Array.isArray(cached) && cached.length > 0) {
              indexEntriesCache = cached;
              return cached;
            }
          } catch (_) {}
        }

        const text = await fetchTextWithFallback(INDEX_PATH, 8000);
        if (!text) return null;

        const entries = [];
        const lines = text.split(/\r?\n/);
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const parsed = JSON.parse(trimmed);
            const entry = buildIndexEntry(parsed);
            if (entry) entries.push(entry);
          } catch (_) {}
        }

        indexEntriesCache = entries;
        if (entries.length > 0 && typeof IDBCache !== "undefined" && typeof IDBCache.set === "function") {
          IDBCache.set(INDEX_IDB_KEY, entries, INDEX_IDB_TTL_MS).catch(() => {});
        }
        return entries;
      } finally {
        indexLoadPromise = null;
      }
    })();

    return indexLoadPromise;
  }

  function findIndexMatch(entries, info, trackId) {
    if (!entries?.length) return null;

    if (trackId) {
      const bySpotifyId = entries.find((e) => e.id === trackId || e.spotifyIds.includes(trackId));
      if (bySpotifyId) return bySpotifyId;
    }

    const isrc = typeof info.isrc === "string" ? info.isrc.trim().toUpperCase() : "";
    if (isrc) {
      const byIsrc = entries.find((e) => e.isrcs.includes(isrc));
      if (byIsrc) return byIsrc;
    }

    const candidateTitles = [normalizeText(info.title), normalizeTitle(info.title)].filter(Boolean);
    const candidateArtists = [...new Set([...(info.artists || []), info.artist].map(normalizeText).filter(Boolean))];

    if (!candidateTitles.length || !candidateArtists.length) return null;

    const U = typeof Utils !== "undefined" ? Utils : (typeof window !== "undefined" ? window.LyricsPlus?.Utils : null);
    const wordArtistMatch = (a, ca) => {
      if (!a || !ca) return false;
      if (a === ca) return true;
      const shorter = a.length <= ca.length ? a : ca;
      const longer = a.length <= ca.length ? ca : a;
      return shorter.length >= 2 && ` ${longer} `.includes(` ${shorter} `);
    };

    return (
      entries.find((entry) => {
        if (!entry.normTitles.some((t) => candidateTitles.includes(t))) return false;
        if (U?.matchArtistNames && entry.artist && info.artist && U.matchArtistNames(entry.artist, info.artist).matched) {
          return true;
        }
        return entry.normArtists.some((a) => candidateArtists.some((ca) => wordArtistMatch(a, ca)));
      }) || null
    );
  }

  async function fetchTtmlForMatch(match) {
    if (!match) return null;
    const cacheKey = match.rawLyricFile || match.id;
    if (cacheKey && ttmlCache.has(cacheKey)) {
      return ttmlCache.get(cacheKey);
    }
    let text = null;
    if (match.rawLyricFile) {
      const encodedFile = match.rawLyricFile
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/");
      text = await fetchTextWithFallback(`raw-lyrics/${encodedFile}`);
    }
    if (!text && match.id) {
      text = await fetchTextWithFallback(`spotify-lyrics/${encodeURIComponent(match.id)}.ttml`);
    }
    if (cacheKey && text) {
      setTtmlCache(cacheKey, text);
    }
    return text || null;
  }

  async function searchEntries(query, info = null, limit = 8) {
    const cleanQ = normalizeText(query);
    if (!cleanQ) return [];
    const tokens = cleanQ.split(" ").filter(Boolean);
    if (!tokens.length) return [];

    const entries = await getIndexEntries();
    if (!entries?.length) return [];

    const trackMatch = typeof info?.uri === "string" ? info.uri.match(/^spotify:track:([A-Za-z0-9]+)$/) : null;
    const trackId = trackMatch ? trackMatch[1] : null;
    const infoIsrc = typeof info?.isrc === "string" ? info.isrc.trim().toUpperCase() : "";
    const normQueryTitle = normalizeTitle(query);
    const titleTokens = normQueryTitle ? normQueryTitle.split(" ").filter(Boolean) : [];

    const scored = [];
    for (const entry of entries) {
      if (!entry) continue;
      const idExact = (trackId && (entry.id === trackId || entry.spotifyIds.includes(trackId))) || (infoIsrc && entry.isrcs.includes(infoIsrc));
      const joinedTitles = entry.normTitles.join(" ");
      const haystack = `${joinedTitles} ${entry.normArtists.join(" ")}`.trim();

      let tokenHits = 0;
      for (const tok of tokens) {
        if (haystack.includes(tok)) tokenHits++;
      }

      const titleMatch = titleTokens.length > 0 && titleTokens.every((tok) => joinedTitles.includes(tok));
      if (!idExact && tokenHits < tokens.length && !titleMatch) continue;

      const exactTitle = entry.normTitles.some((t) => t === cleanQ || t === normQueryTitle);
      const startsTitle = entry.normTitles.some((t) => t.startsWith(cleanQ) || cleanQ.startsWith(t));
      const score = (idExact ? 100 : 0) + (exactTitle ? 30 : 0) + (startsTitle ? 10 : 0) + tokenHits * 3;
      scored.push({ entry, score });
    }

    // Fallback when primary combined query found nothing (e.g. Romanized "Title Artist" vs CJK/Kanji artist)
    if (scored.length === 0 && info?.title) {
      const infoTitleNorm = normalizeTitle(info.title) || normalizeText(info.title);
      const infoTitleTokens = infoTitleNorm ? infoTitleNorm.split(" ").filter(Boolean) : [];
      const U = typeof Utils !== "undefined" ? Utils : (typeof window !== "undefined" ? window.LyricsPlus?.Utils : null);
      if (infoTitleTokens.length > 0) {
        for (const entry of entries) {
          if (!entry) continue;
          const joinedTitles = entry.normTitles.join(" ");
          if (!infoTitleTokens.every((tok) => joinedTitles.includes(tok))) continue;
          const exactTitle = entry.normTitles.some((t) => t === infoTitleNorm);
          const artistMatched = Boolean(U?.matchArtistNames && info.artist && entry.artist && U.matchArtistNames(entry.artist, info.artist).matched);
          const hasCjk = U?.hasCjkScript || ((s) => /[\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/.test(s || ""));
          const scriptDiff = Boolean(info.artist && entry.artist && hasCjk(info.artist) !== hasCjk(entry.artist));
          const score = (artistMatched ? 50 : scriptDiff ? 20 : 0) + (exactTitle ? 30 : 10);
          scored.push({ entry, score });
        }
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => s.entry);
  }

  async function fetchParsedByEntry(entry, durationMs = 0) {
    if (!entry) return null;
    const ttmlText = await fetchTtmlForMatch(entry);
    if (!ttmlText) return null;
    const parsed = typeof TTMLParser !== "undefined" ? TTMLParser.parse(ttmlText, durationMs) : null;
    if (!parsed?.unsynced?.length) return null;
    return parsed;
  }

  async function findLyrics(info) {
    if (!info) return { error: "No lyrics", uri: info?.uri || "" };

    const trackMatch = typeof info.uri === "string" ? info.uri.match(/^spotify:track:([A-Za-z0-9]+)$/) : null;
    const trackId = trackMatch ? trackMatch[1] : null;
    const cacheKey = trackId || info.uri || `${info.title}::${info.artist}`;

    if (missCache.has(cacheKey)) {
      return { error: "No lyrics", uri: info.uri };
    }

    // Tier 1: Direct Spotify Track ID lookup
    let ttmlText = null;
    if (trackId) {
      ttmlText = await fetchTextWithFallback(`spotify-lyrics/${encodeURIComponent(trackId)}.ttml`);
    }

    // Tier 2: Memoized index.jsonl fallback by ISRC or normalized title + artist
    if (!ttmlText) {
      const entries = await getIndexEntries();
      const match = findIndexMatch(entries, info, trackId);
      if (match) {
        ttmlText = await fetchTtmlForMatch(match);
      }
    }

    if (!ttmlText) {
      missCache.add(cacheKey);
      return { error: "No lyrics", uri: info.uri };
    }

    const parsed = typeof TTMLParser !== "undefined" ? TTMLParser.parse(ttmlText, info.duration) : null;
    if (!parsed?.unsynced?.length) {
      return { error: "No lyrics", uri: info.uri };
    }

    return {
      karaoke: parsed.karaoke || null,
      synced: parsed.synced || null,
      unsynced: parsed.unsynced,
      uri: info.uri,
      provider: "amll",
      copyright: null,
    };
  }

  const preloadIndex = () => getIndexEntries().catch(() => null);
  const isIndexLoaded = () => Boolean(indexEntriesCache);

  return { findLyrics, getMetaValues, findIndexMatch, buildIndexEntry, searchEntries, fetchParsedByEntry, preloadIndex, isIndexLoaded };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = ProviderAMLL;
}
