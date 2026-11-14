const ProviderLRCRed = (() => {
  const baseURL = "https://lrc.red";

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

  async function findLyrics(info) {
    const track = await findTrack(info);
    if (!track) return { error: "No lyrics", uri: info.uri };
    const response = await request(`/s/${encodeURIComponent(track.isrc)}.lyricsfile.yaml`);
    if (!response) return { error: "No lyrics", uri: info.uri };
    const lyrics = await Lyricsfile.parseYaml(await response.text(), info.duration);
    if (!lyrics?.unsynced?.length) return { error: "No lyrics", uri: info.uri };
    return { ...lyrics, karaoke: lyrics.karaoke || null, uri: info.uri, provider: "lrc.red", copyright: null };
  }

  return { findLyrics };
})();

window.ProviderLRCRed = ProviderLRCRed;
if (window.LyricsPlus) {
  window.LyricsPlus.ProviderLRCRed = ProviderLRCRed;
}
