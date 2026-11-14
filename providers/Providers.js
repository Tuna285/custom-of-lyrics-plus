const Providers = {
	spotify: async (info) => {
		const result = {
			uri: info.uri,
			karaoke: null,
			synced: null,
			unsynced: null,
			provider: "Spotify",
			copyright: null,
		};

		const baseURL = "https://spclient.wg.spotify.com/color-lyrics/v2/track/";
		const id = info.uri.split(":")[2];
		let body;
		try {
			body = await Spicetify.CosmosAsync.get(`${baseURL + id}?format=json&vocalRemoval=false&market=from_token`);
		} catch {
			return { error: "Request error", uri: info.uri };
		}

		const lyrics = body.lyrics;
		if (!lyrics) {
			return { error: "No lyrics", uri: info.uri };
		}

		const lines = (lyrics.lines || []).filter((line) => typeof line?.words === "string" && line.words.trim() !== "");
		if (!lines.length) {
			return { error: "No lyrics", uri: info.uri };
		}

		if (lyrics.syncType === "LINE_SYNCED") {
			result.synced = lines.map((line) => ({
				startTime: Number(line.startTimeMs) || 0,
				text: line.words,
			}));
			result.unsynced = result.synced;
		} else {
			result.unsynced = lines.map((line) => ({
				text: line.words,
			}));
		}

		/**
		 * to distinguish it from the existing Musixmatch, the provider will remain as Spotify.
		 * if Spotify official lyrics support multiple providers besides Musixmatch in the future, please uncomment the under section. */
		// result.provider = lyrics.provider;

		return result;
	},
	musixmatch: async (info) => {
		const result = {
			error: null,
			uri: info.uri,
			karaoke: null,
			synced: null,
			unsynced: null,
			musixmatchTranslation: null,
			provider: "Musixmatch",
			copyright: null,
		};

		let list;
		try {
			list = await ProviderMusixmatch.findLyrics(info);
			if (list.error) {
				throw "";
			}
		} catch {
			result.error = "No lyrics";
			return result;
		}

		const karaoke = ProviderMusixmatch.getKaraoke(list);
		if (karaoke?.length) {
			result.karaoke = karaoke;
		}
		result.musixmatchAvailableTranslations = Array.isArray(list.__musixmatchTranslationStatus)
			? list.__musixmatchTranslationStatus
			: [];
		result.musixmatchTrackId = list.__musixmatchTrackId ?? null;

		const rawSynced = ProviderMusixmatch.getSynced(list);
		const synced = rawSynced && karaoke?.length
			? rawSynced.map((line, idx) => {
					const direct = karaoke[idx];
					const matched =
						direct && Math.abs((line.startTime ?? 0) - (direct.startTime ?? 0)) <= 1500
							? direct
							: karaoke.find((k) => Math.abs((line.startTime ?? 0) - (k.startTime ?? 0)) <= 800);
					return matched?.words
						? {
								...line,
								words: matched.words,
								...(line.performer || !matched.performer ? {} : { performer: matched.performer }),
								...(line.agent || !matched.agent ? {} : { agent: matched.agent }),
								...(line.agentType || !matched.agentType ? {} : { agentType: matched.agentType }),
								...(line.isBackground || !matched.isBackground ? {} : { isBackground: true }),
								...(line.bgVocal || !matched.bgVocal ? {} : { bgVocal: matched.bgVocal }),
								...(typeof line.endTime !== "number" && typeof matched.endTime === "number"
									? { endTime: matched.endTime }
									: {}),
							}
						: line;
				})
			: rawSynced ||
				(karaoke?.length
					? karaoke.map((line) => ({
							text: line.originalText || (Array.isArray(line.text) ? line.text.map((w) => w.word).join("") : "♪"),
							originalText: line.originalText || (Array.isArray(line.text) ? line.text.map((w) => w.word).join("") : "♪"),
							startTime: line.startTime,
							...(typeof line.endTime === "number" ? { endTime: line.endTime } : {}),
							words: line.words || line.text,
							...(line.performer ? { performer: line.performer } : {}),
							...(line.agent ? { agent: line.agent } : {}),
							...(line.agentType ? { agentType: line.agentType } : {}),
							...(line.isBackground ? { isBackground: true } : {}),
							...(line.bgVocal ? { bgVocal: line.bgVocal } : {}),
						}))
					: null);
		if (synced) {
			result.synced = synced;
			result.copyright = list["track.subtitles.get"]?.message?.body?.subtitle_list?.[0]?.subtitle?.lyrics_copyright?.trim() || null;
		}
		const unsynced = synced || ProviderMusixmatch.getUnsynced(list);
		if (unsynced) {
			result.unsynced = unsynced;
			result.copyright =
				result.copyright ||
				list["track.lyrics.get"]?.message?.body?.lyrics?.lyrics_copyright?.trim() ||
				null;
		}
		const translation = await ProviderMusixmatch.getTranslation(list);
		if ((synced || unsynced) && translation) {
			const baseLyrics = synced ?? unsynced;
			result.musixmatchTranslation = baseLyrics.map((line) => ({
				...line,
				text: translation.find((t) => t.matchedLine === line.text)?.translation ?? line.text,
				originalText: line.text,
			}));
			result.musixmatchTranslationLanguage = CONFIG.visual["musixmatch-translation-language"] || null;
		}

		return result;
	},
	amll: (info) => ProviderAMLL.findLyrics(info),
	lrcred: (info) => ProviderLRCRed.findLyrics(info),
	lrclib: async (info) => {
		const result = {
			uri: info.uri,
			karaoke: null,
			synced: null,
			unsynced: null,
			provider: "lrclib",
			copyright: null,
		};

		let list;
		try {
			list = await ProviderLRCLIB.findLyrics(info);
		} catch {
			result.error = "No lyrics";
			return result;
		}

		if (list?.lyricsfile && typeof Lyricsfile !== "undefined") {
			try {
				const parsed = await Lyricsfile.parseYaml(list.lyricsfile, info.duration);
				return { ...parsed, karaoke: parsed.karaoke || null, uri: info.uri, provider: "lrclib", copyright: null };
			} catch (err) {
				console.warn("[Lyrics+] Failed to parse LRCLIB lyricsfile:", err);
			}
		}

		const synced = ProviderLRCLIB.getSynced(list);
		if (synced) {
			result.synced = synced;
		}

		const unsynced = synced || ProviderLRCLIB.getUnsynced(list);

		if (unsynced) {
			result.unsynced = unsynced;
		}

		return result;
	},
	local: async (info) => {
		let result = {
			uri: info.uri,
			karaoke: null,
			synced: null,
			unsynced: null,
			provider: "local",
		};

		try {
			const lyrics = await DBManager.get(info.uri);
			if (!lyrics) {
				throw "No lyrics in DB";
			}

			result = {
				...result,
				...lyrics,
			};
		} catch (e) {
			result.error = "No lyrics";
		}

		return result;
	},
	netease: async (info) => {
		try {
			const data = await ProviderNetease.findLyrics(info);
			if (data.error) return { error: data.error, uri: info.uri };
			return data;
		} catch (e) {
			return { error: `NetEase: ${e.message}`, uri: info.uri };
		}
	},
};

// Expose to global scope
window.Providers = Providers;
if (window.LyricsPlus) {
    window.LyricsPlus.Providers = Providers;
}

