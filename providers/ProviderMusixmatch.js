const ProviderMusixmatch = (() => {
	const headers = {
		Host: "apic-appmobile.musixmatch.com",
		authority: "apic-appmobile.musixmatch.com",
		cookie: "x-mxm-token-guid=",
		"X-Cookie": "x-mxm-token-guid=",
		"x-mxm-app-version": "10.1.1",
		"User-Agent": "Musixmatch/2025120901 CFNetwork/3860.300.31 Darwin/25.2.0",
		"X-User-Agent": "Musixmatch/2025120901 CFNetwork/3860.300.31 Darwin/25.2.0",
		"Accept-Language": "en-US,en;q=0.9",
		Connection: "keep-alive",
		Accept: "application/json",
	};

	const DEDICATED_WORKER_TEMPLATE = "https://spicetify-yt-proxy.spicetifylyricplus.workers.dev/?url={url}";

	async function fetchMxm(targetUrl) {
		if (!targetUrl) return null;
		let lastErrorStatus = null;

		// 1. Primary: Official Spicetify.CosmosAsync.get (uses https://cors-proxy.spicetify.app/{url}, zero Cloudflare Worker quota)
		try {
			const res = await Spicetify.CosmosAsync.get(targetUrl, null, headers);
			if (res?.message && typeof res.message === "object") {
				const code = res.message?.header?.status_code;
				if (code !== 401 && code !== 402 && code !== 403) {
					return res;
				}
				lastErrorStatus = code;
				// Server responded with auth/rate-limit status; do not repeat the same token via Worker
				return {
					message: {
						header: {
							status_code: lastErrorStatus === 403 ? 401 : lastErrorStatus,
						},
					},
				};
			}
		} catch (_) {}

		// 2. Fallback: Dedicated Cloudflare Worker CORS Proxy (only if cors-proxy.spicetify.app is unreachable)
		try {
			const proxiedUrl = DEDICATED_WORKER_TEMPLATE.replace("{url}", encodeURIComponent(targetUrl));
			const res = await fetch(proxiedUrl);
			if (res.status === 401 || res.status === 402 || res.status === 403) {
				lastErrorStatus = res.status;
			}
			const text = await res.text();
			if (text) {
				try {
					const data = JSON.parse(text);
					if (data?.message && typeof data.message === "object") {
						const code = data.message?.header?.status_code;
						if (code !== 401 && code !== 402 && code !== 403) {
							return data;
						}
						lastErrorStatus = code;
					}
				} catch (_) {}
			}
		} catch (_) {}

		if (lastErrorStatus) {
			return {
				message: {
					header: {
						status_code: lastErrorStatus === 403 ? 401 : lastErrorStatus,
					},
				},
			};
		}

		return null;
	}

	let lastRefreshAttempt = 0;
	const REFRESH_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes cooldown on repeated failures

	async function refreshMusixmatchToken(force = false) {
		const now = Date.now();
		if (!force && now - lastRefreshAttempt < REFRESH_COOLDOWN_MS) {
			console.warn(`[Lyrics+] Musixmatch token refresh in cooldown (${Math.round((REFRESH_COOLDOWN_MS - (now - lastRefreshAttempt)) / 1000)}s remaining). Skipping.`);
			return null;
		}
		lastRefreshAttempt = now;
		try {
			console.warn("[Lyrics+] Musixmatch token expired or invalid. Refreshing token via proxy...");
			const res = await fetchMxm(
				"https://apic-appmobile.musixmatch.com/ws/1.1/token.get?app_id=mac-ios-v2.0"
			);
			const newToken = res?.message?.body?.user_token;
			if (newToken) {
				CONFIG.providers.musixmatch.token = newToken;
				localStorage.setItem("lyrics-plus:provider:musixmatch:token", newToken);
				console.log("[Lyrics+] Musixmatch token auto-refreshed successfully:", newToken);
				return newToken;
			} else {
				console.warn("[Lyrics+] Musixmatch token.get response had no user_token:", res?.message?.header);
			}
		} catch (e) {
			console.error("[Lyrics+] Failed to auto-refresh Musixmatch token:", e);
		}
		return null;
	}

	function findTranslationStatus(body) {
		if (!body || typeof body !== "object") {
			return null;
		}

		if (Array.isArray(body)) {
			for (const item of body) {
				const result = findTranslationStatus(item);
				if (result) {
					return result;
				}
			}

			return null;
		}

		if (Array.isArray(body.track_lyrics_translation_status)) {
			return body.track_lyrics_translation_status;
		}

		for (const value of Object.values(body)) {
			const result = findTranslationStatus(value);
			if (result) {
				return result;
			}
		}

		return null;
	}

	async function findLyrics(info) {
		const baseURL =
			"https://apic-appmobile.musixmatch.com/ws/1.1/macro.subtitles.get?format=json&namespace=lyrics_richsynched&subtitle_format=mxm&app_id=mac-ios-v2.0&";

		const durr = info.duration / 1000;

		const queryMxm = async (tokenVal) => {
			const params = {
				q_album: info.album,
				q_artist: info.artist,
				q_artists: info.artist,
				q_track: info.title,
				track_spotify_id: info.uri,
				q_duration: durr,
				f_subtitle_length: Math.floor(durr),
				usertoken: tokenVal,
				optional_calls: "track.richsync",
				richsync_compact_type: "words",
				part: "track_lyrics_translation_status,track_structure,track_performer_tagging",
			};

			const finalURL =
				baseURL +
				Object.keys(params)
					.map((key) => `${key}=${encodeURIComponent(params[key])}`)
					.join("&");

			return await fetchMxm(finalURL);
		};

		let currentToken = CONFIG.providers.musixmatch.token;
		let res = await queryMxm(currentToken);

		// If unauthorized (401/402/403), attempt auto-refresh
		let statusCode = res?.message?.header?.status_code;
		if (statusCode === 401 || statusCode === 402 || statusCode === 403) {
			const refreshedToken = await refreshMusixmatchToken();
			if (refreshedToken) {
				res = await queryMxm(refreshedToken);
			}
		}

		let body = res?.message?.body?.macro_calls;
		if (!body) {
			return {
				error: `Musixmatch request failed with status: ${res?.message?.header?.status_code || "Unknown"}`,
				uri: info.uri,
			};
		}

		if (body["matcher.track.get"]?.message?.header?.status_code !== 200) {
			return {
				error: `Requested error: ${body["matcher.track.get"]?.message?.header?.mode || "Track not found"}`,
				uri: info.uri,
			};
		}
		if (body["track.lyrics.get"]?.message?.body?.lyrics?.restricted) {
			return {
				error: "Unfortunately we're not authorized to show these lyrics.",
				uri: info.uri,
			};
		}

		const meta = body?.["matcher.track.get"]?.message?.body;
		const mxmTrack = meta?.track;
		const matchedDuration = mxmTrack?.track_length;
		const spotifyIdMatch = info.uri?.match?.(/^spotify:track:([^:]+)$/);
		const isExactSpotifyId = Boolean(
			mxmTrack?.track_spotify_id &&
			(mxmTrack.track_spotify_id === info.uri || (spotifyIdMatch && mxmTrack.track_spotify_id === spotifyIdMatch[1]))
		);
		const durLimit = isExactSpotifyId ? 25 : 20;
		const durDiff = durr > 0 && matchedDuration > 0 ? Math.abs(matchedDuration - durr) : 0;

		if (durr > 0 && matchedDuration > 0 && durDiff > durLimit) {
			return {
				error: `Musixmatch duration mismatch (${matchedDuration}s vs ${Math.round(durr)}s)`,
				uri: info.uri,
			};
		}

		if (!isExactSpotifyId && mxmTrack) {
			const U = typeof Utils !== "undefined" ? Utils : (typeof window !== "undefined" ? window.LyricsPlus?.Utils : null);
			const candTitle = mxmTrack.track_name || "";
			const candArtist = mxmTrack.artist_name || "";
			if (U?.levenshteinSimilarity && U?.matchArtistNames) {
				const strip = (s) => (U.removeSongFeat && U.removeExtraInfo ? U.removeSongFeat(U.removeExtraInfo(s || "")) : (s || ""));
				const titleSim = Math.max(
					U.levenshteinSimilarity(candTitle, info.title || ""),
					U.levenshteinSimilarity(strip(candTitle), strip(info.title || ""))
				);
				const am = U.matchArtistNames(candArtist, info.artist || "");
				const titleScriptDiff = U.hasCjkScript(info.title) !== U.hasCjkScript(candTitle);
				const strictDurOk = durr > 0 && matchedDuration > 0 && durDiff <= 3;

				if (candTitle && titleSim < 0.45 && !(am.matched && titleScriptDiff && strictDurOk)) {
					return {
						error: `Musixmatch title mismatch (${candTitle} vs ${info.title})`,
						uri: info.uri,
					};
				}
				if (info.artist && candArtist && !am.matched && !(am.scriptMismatch && titleSim >= 0.85 && strictDurOk)) {
					return {
						error: `Musixmatch artist mismatch (${candArtist} vs ${info.artist})`,
						uri: info.uri,
					};
				}
			}
		}

		const translationStatus = findTranslationStatus(body);
		const availableTranslations = Array.isArray(translationStatus) ? [...new Set(translationStatus.map((status) => status?.to).filter(Boolean))] : [];

		Object.defineProperties(body, {
			__musixmatchTranslationStatus: {
				value: availableTranslations,
			},
			__musixmatchTrackId: {
				value: meta?.track?.track_id ?? null,
			},
		});

		return body;
	}

	function parsePerformerData(meta) {
		if (!meta || !meta.track || !meta.track.performer_tagging) {
			return [];
		}

		const tagging = meta.track.performer_tagging;
		const miscTags = meta.track.performer_tagging_misc_tags || {};
		let performerMap = [];
		if (tagging && tagging.content && tagging.content.length > 0) {
			const resources = tagging.resources?.artists || [];
			const resourcesList = Array.isArray(resources) ? resources : Object.values(resources);

			performerMap = tagging.content
				.map((c) => {
					if (!c.performers || c.performers.length === 0) return null;

					const resolvedPerformers = c.performers
						.map((p) => {
							let name = "Unknown";
							if (p.type === "artist") {
								const fqid = p.fqid;
								const idFromFqid = fqid ? parseInt(fqid.split(":")[2]) : null;

								const artist = resourcesList.find((r) => r.artist_id === idFromFqid);
								if (artist) name = artist.artist_name;
							} else if (miscTags[p.type]) {
								name = miscTags[p.type];
							}
							return {
								fqid: p.fqid,
								artist_id: p.fqid ? parseInt(p.fqid.split(":")[2]) : null,
								name: name,
							};
						})
						.filter((p) => p.name !== "Unknown");

					const names = resolvedPerformers.map((p) => p.name);
					if (names.length === 0) return null;

					return {
						name: names.join(", "),
						snippet: c.snippet,
						performers: resolvedPerformers,
					};
				})
				.filter(Boolean);
		}

		const normalizeForMatch = (text) => text.replace(/\s+/g, "").toLowerCase();

		const snippetQueue = [];
		if (performerMap.length > 0) {
			for (const tag of performerMap) {
				if (!tag.snippet) continue;
				const snippetLines = tag.snippet
					.split(/\n+/)
					.map((s) => s.trim())
					.filter(Boolean);
				for (const sLine of snippetLines) {
					if (sLine.length < 2 && !/^[\u3131-\uD79D]/.test(sLine)) continue;
					snippetQueue.push({
						text: normalizeForMatch(sLine),
						raw: sLine,
						performers: tag.performers,
					});
				}
			}
		}
		return snippetQueue;
	}

	function matchSequential(lyricsLines, snippetQueue, getTextCallback = (l) => l.text) {
		if (!snippetQueue || snippetQueue.length === 0) return lyricsLines;

		const normalizeForMatch = (text) => text.replace(/\s+/g, "").toLowerCase();
		let queueCursor = 0;
		const LOOKAHEAD = 5;

		return lyricsLines.map((line) => {
			const lineText = getTextCallback(line) || "♪";
			let normalizedLine = normalizeForMatch(lineText);

			let matchedPerformers = [];

			while (queueCursor < snippetQueue.length) {
				let matchFoundAtOffset = -1;

				for (let i = 0; i < LOOKAHEAD && queueCursor + i < snippetQueue.length; i++) {
					const snippet = snippetQueue[queueCursor + i];

					if (normalizedLine.includes(snippet.text) && snippet.text.length > 0) {
						matchFoundAtOffset = i;
						break;
					}
				}

				if (matchFoundAtOffset !== -1) {
					queueCursor += matchFoundAtOffset;
					const matchedSnippet = snippetQueue[queueCursor];
					matchedPerformers.push(...matchedSnippet.performers);
					normalizedLine = normalizedLine.replace(matchedSnippet.text, "");
					queueCursor++;
				} else {
					break;
				}
			}

			const uniquePerformers = [];
			const sawMap = new Set();
			for (const p of matchedPerformers) {
				const key = p.fqid || p.name;
				if (!sawMap.has(key)) {
					sawMap.add(key);
					uniquePerformers.push(p);
				}
			}

			return {
				...line,
				performers: uniquePerformers,
			};
		});
	}

	function getKaraoke(body) {
		const meta = body?.["matcher.track.get"]?.message?.body;
		if (!meta) {
			return null;
		}

		if (!meta.track.has_richsync || meta.track.instrumental) {
			return null;
		}

		// Optimized in PR #3909: extracted directly from macro_calls payload
		const richsyncCall = body?.["track.richsync.get"];
		if (!richsyncCall || richsyncCall.message.header.status_code !== 200 || !richsyncCall.message.body.richsync) {
			return null;
		}

		const result = richsyncCall.message.body;
		const snippetQueue = parsePerformerData(meta);

		let rawLines;
		try {
			rawLines = JSON.parse(result.richsync.richsync_body);
		} catch (_) {
			return null;
		}
		if (!Array.isArray(rawLines) || !rawLines.length) {
			return null;
		}

		const parsedKaraoke = rawLines
			.map((line) => {
				const startTime = Math.round(Number(line.ts || 0) * 1000);
				const endTime = Math.round(Number(line.te || 0) * 1000);
				const words = Array.isArray(line.l) ? line.l : [];
				if (!words.length) return null;

				const text = words.map((word, index, arr) => {
					const wordText = word.c ?? "";
					const wordOffsetMs = Number(word.o || 0) * 1000;
					const absStart = Math.round(startTime + wordOffsetMs);
					const nextWordOffsetMs = arr[index + 1]?.o !== undefined ? Number(arr[index + 1].o) * 1000 : NaN;
					const rawEnd = !Number.isNaN(nextWordOffsetMs) ? Math.round(startTime + nextWordOffsetMs) : Math.max(absStart, endTime);
					const absEnd = Math.max(absStart, rawEnd);

					return {
						word: wordText,
						startTime: absStart,
						endTime: absEnd,
						time: Math.max(0, absEnd - absStart),
					};
				});

				const originalText = (line.x || text.map((w) => w.word).join("")).trim() || "♪";
				return {
					startTime,
					endTime: Math.max(startTime, endTime),
					text,
					words: text,
					originalText,
				};
			})
			.filter(Boolean);

		if (!parsedKaraoke.length) {
			return null;
		}

		return matchSequential(parsedKaraoke, snippetQueue, (line) => {
			if (Array.isArray(line.text)) {
				return line.text.map((t) => t.word).join("");
			}
			return line.text;
		}).map((line) => {
			const performerNames = (line.performers || [])
				.map((p) => p.name)
				.filter(Boolean)
				.join(", ");
			return {
				...line,
				performer: performerNames || null,
			};
		});
	}

	function getSynced(body) {
		const meta = body?.["matcher.track.get"]?.message?.body;
		if (!meta) {
			return null;
		}

		const hasSynced = meta?.track?.has_subtitles;
		const isInstrumental = meta?.track?.instrumental;

		if (isInstrumental) {
			return [{ text: "♪ Instrumental ♪", startTime: 0 }];
		}
		if (hasSynced) {
			const subtitle = body["track.subtitles.get"]?.message?.body?.subtitle_list?.[0]?.subtitle;
			if (!subtitle) {
				return null;
			}

			const snippetQueue = parsePerformerData(meta);
			const rawLines = JSON.parse(subtitle.subtitle_body);

			return matchSequential(rawLines, snippetQueue, (l) => l.text).map((line) => {
				const lineText = line.text || "♪";
				const performerNames = (line.performers || [])
					.map((p) => p.name)
					.filter(Boolean)
					.join(", ");

				return {
					text: lineText,
					startTime: line.time.total * 1000,
					performer: performerNames || null,
				};
			});
		}

		return null;
	}

	function getUnsynced(body) {
		const meta = body?.["matcher.track.get"]?.message?.body;
		if (!meta) {
			return null;
		}

		const hasUnSynced = meta.track.has_lyrics || meta.track.has_lyrics_crowd;
		const isInstrumental = meta?.track?.instrumental;

		if (isInstrumental) {
			return [{ text: "♪ Instrumental ♪" }];
		}
		if (hasUnSynced) {
			const lyrics = body["track.lyrics.get"]?.message?.body?.lyrics?.lyrics_body;
			if (!lyrics) {
				return null;
			}

			const snippetQueue = parsePerformerData(meta);
			const rawLines = lyrics.split("\n").map((text) => ({ text }));

			return matchSequential(rawLines, snippetQueue, (l) => l.text).map((line) => {
				const performerNames = (line.performers || [])
					.map((p) => p.name)
					.filter(Boolean)
					.join(", ");

				return {
					...line,
					performer: performerNames || null,
				};
			});
		}

		return null;
	}

	async function getTranslation(target) {
		const trackId = typeof target === "object" ? target?.["matcher.track.get"]?.message?.body?.track?.track_id : target;
		if (!trackId) return null;

		const selectedLanguage = CONFIG.visual["musixmatch-translation-language"] || "none";
		if (selectedLanguage === "none") return null;

		const baseURL =
			"https://apic-appmobile.musixmatch.com/ws/1.1/crowd.track.translations.get?translation_fields_set=minimal&comment_format=text&format=json&app_id=mac-ios-v2.0&";

		const queryTranslation = async (tokenVal) => {
			const params = {
				track_id: trackId,
				selected_language: selectedLanguage,
				usertoken: tokenVal,
			};

			const finalURL =
				baseURL +
				Object.keys(params)
					.map((key) => `${key}=${encodeURIComponent(params[key])}`)
					.join("&");

			return await fetchMxm(finalURL);
		};

		let result = await queryTranslation(CONFIG.providers.musixmatch.token);
		const statusCode = result?.message?.header?.status_code;
		if (statusCode === 401 || statusCode === 402 || statusCode === 403) {
			const refreshedToken = await refreshMusixmatchToken();
			if (refreshedToken) {
				result = await queryTranslation(refreshedToken);
			}
		}

		if (result?.message?.header?.status_code !== 200) return null;

		result = result.message.body;

		if (!result?.translations_list?.length) return null;

		return result.translations_list.map(({ translation }) => ({
			translation: translation.description,
			matchedLine: translation.matched_line,
		}));
	}

	let languageMap = null;
	async function getLanguages() {
		if (languageMap) return languageMap;

		try {
			const cached = localStorage.getItem("lyrics-plus:musixmatch-languages");
			if (cached) {
				const tempMap = JSON.parse(cached);
				if (tempMap.__version === 1) {
					delete tempMap.__version;
					languageMap = tempMap;
					return languageMap;
				}
			}
		} catch (e) {
			console.warn("Failed to parse cached languages", e);
		}

		const baseURL = "https://apic-appmobile.musixmatch.com/ws/1.1/languages.get?app_id=mac-ios-v2.0&get_romanized_info=1&";

		const params = {
			usertoken: CONFIG.providers.musixmatch.token,
		};

		const finalURL =
			baseURL +
			Object.keys(params)
				.map((key) => `${key}=${encodeURIComponent(params[key])}`)
				.join("&");

		try {
			let body = await fetchMxm(finalURL);
			if (body?.message?.body?.language_list) {
				languageMap = {};
				body.message.body.language_list.forEach((item) => {
					const lang = item.language;
					if (lang.language_name) {
						const name = lang.language_name.charAt(0).toUpperCase() + lang.language_name.slice(1);
						if (lang.language_iso_code_1) languageMap[lang.language_iso_code_1] = name;
						if (lang.language_iso_code_3) languageMap[lang.language_iso_code_3] = name;
					}
				});
				localStorage.setItem("lyrics-plus:musixmatch-languages", JSON.stringify({ ...languageMap, __version: 1 }));
				return languageMap;
			}
		} catch (e) {
			console.error("Failed to fetch languages", e);
		}
		return {};
	}

	return { findLyrics, fetchLyrics: findLyrics, fetchMxm, getSynced, getUnsynced, getKaraoke, getTranslation, getLanguages, refreshMusixmatchToken };
})();

window.ProviderMusixmatch = ProviderMusixmatch;
if (window.LyricsPlus) {
    window.LyricsPlus.ProviderMusixmatch = ProviderMusixmatch;
}
