// Run "npm i @types/react" to have this type package available in workspace
/// <reference types="react" />
/// <reference path="../../globals.d.ts" />

/** @type {React} */
const react = Spicetify.React;
const { useState, useEffect, useCallback, useMemo, useRef } = react;
/** @type {import("react").ReactDOM} */
const spotifyVersion = Spicetify.Platform.version;

// Define a function called "render" to specify app entry point
// This function will be used to mount app to main view.
function render() {
	syncConfigWithLocalStorage();
	return react.createElement(LyricsContainer, null);
}

function getConfig(name, defaultVal = true) {
	const value = localStorage.getItem(name);
	return value ? value === "true" : defaultVal;
}

// APP_NAME is already declared in utils/Config.js
const MUSIXMATCH_TRANSLATION_PREFIX_DEFAULT = "musixmatchTranslation:";
const MUSIXMATCH_TRANSLATION_PREFIX_GLOBAL_KEY = "__lyricsPlusMusixmatchTranslationPrefix";
const MUSIXMATCH_TRANSLATION_FETCH_MESSAGE = "Fetching translation...";
const MUSIXMATCH_TRANSLATION_FETCH_FAILED_MESSAGE = "Failed to fetch translation, please try again in a few minutes";
const MUSIXMATCH_TRANSLATION_PREFIX =
	typeof window !== "undefined" && typeof window[MUSIXMATCH_TRANSLATION_PREFIX_GLOBAL_KEY] === "string"
		? window[MUSIXMATCH_TRANSLATION_PREFIX_GLOBAL_KEY]
		: MUSIXMATCH_TRANSLATION_PREFIX_DEFAULT;

if (typeof window !== "undefined") {
	window[MUSIXMATCH_TRANSLATION_PREFIX_GLOBAL_KEY] = MUSIXMATCH_TRANSLATION_PREFIX;
}

function syncConfigWithLocalStorage() {
	if (typeof CONFIG === "undefined") return;

	if (typeof CONFIG.providersOrder !== "undefined") {
		CONFIG.providersOrder = localStorage.getItem("lyrics-plus:services-order") || CONFIG.providersOrder;
	}

	try {
		CONFIG.providersOrder = JSON.parse(CONFIG.providersOrder);
		if (!Array.isArray(CONFIG.providersOrder) || Object.keys(CONFIG.providers).length !== CONFIG.providersOrder.length) {
			throw "";
		}
	} catch {
		CONFIG.providersOrder = Object.keys(CONFIG.providers);
		localStorage.setItem("lyrics-plus:services-order", JSON.stringify(CONFIG.providersOrder));
	}

	CONFIG.locked = Number.parseInt(CONFIG.locked);
	CONFIG.visual["lines-before"] = Number.parseInt(CONFIG.visual["lines-before"]);
	CONFIG.visual["lines-after"] = Number.parseInt(CONFIG.visual["lines-after"]);
	CONFIG.visual["font-size"] = Number.parseInt(CONFIG.visual["font-size"]);
	const parsedActiveScale = Number(CONFIG.visual["active-line-scale"]);
	CONFIG.visual["active-line-scale"] = Number.isFinite(parsedActiveScale) ? parsedActiveScale : 116;
	CONFIG.visual["ja-detect-threshold"] = Number.parseInt(CONFIG.visual["ja-detect-threshold"]);
	CONFIG.visual["hans-detect-threshold"] = Number.parseInt(CONFIG.visual["hans-detect-threshold"]);

	if (CONFIG.visual["translate:translated-lyrics-source"] === "musixmatchTranslation") {
		const language = CONFIG.visual["musixmatch-translation-language"];
		const normalizedLanguage = language && language !== "none" ? language : "none";
		const upgradedValue = normalizedLanguage !== "none" ? `${MUSIXMATCH_TRANSLATION_PREFIX}${normalizedLanguage}` : "none";
		CONFIG.visual["translate:translated-lyrics-source"] = upgradedValue;
		localStorage.setItem(`${APP_NAME}:visual:translate:translated-lyrics-source`, upgradedValue);
	}

	if (typeof CONFIG.visual["translate:translated-lyrics-source"] === "string") {
		const sourceValue = CONFIG.visual["translate:translated-lyrics-source"];
		if (sourceValue.startsWith(MUSIXMATCH_TRANSLATION_PREFIX)) {
			const language = sourceValue.slice(MUSIXMATCH_TRANSLATION_PREFIX.length) || "none";
			if (CONFIG.visual["musixmatch-translation-language"] !== language) {
				CONFIG.visual["musixmatch-translation-language"] = language;
				localStorage.setItem(`${APP_NAME}:visual:musixmatch-translation-language`, language);
			}
		}
	}

	if (
		CONFIG.visual.translate &&
		typeof CONFIG.visual["translate:translated-lyrics-source"] === "string" &&
		CONFIG.visual["translate:translated-lyrics-source"] !== "none"
	) {
		CONFIG.visual.translate = false;
		localStorage.setItem(`${APP_NAME}:visual:translate`, "false");
	}
}

// CACHE and emptyState are declared in utils/Config.js
if (typeof window.CACHE !== "undefined") {
	CACHE = window.CACHE;
}
if (typeof window.emptyState !== "undefined") {
	Object.assign(emptyState, {
		musixmatchAvailableTranslations: null,
		musixmatchTrackId: null,
		musixmatchTranslationLanguage: null,
	});
}

let lyricContainerUpdate;
let reloadLyrics;
let refreshMusixmatchTranslation;

const fontSizeLimit = { min: 16, max: 256, step: 4 };

const activeLineScaleLimit = { min: 100, max: 135, step: 2 };

function computeLineScaleVars(rawScalePct, alignment = "center") {
	const parsed = Number(rawScalePct);
	const pct = Math.max(
		activeLineScaleLimit.min,
		Math.min(activeLineScaleLimit.max, Number.isFinite(parsed) ? parsed : 116)
	);
	const inactiveScale = Number((100 / pct).toFixed(4));
	const hoverScale = Number(((1 + inactiveScale) / 2).toFixed(4));
	const originX =
		alignment === "left"
			? "calc(var(--lyrics-font-size, 32px) * 0.6)"
			: alignment === "right"
				? "calc(100% - var(--lyrics-font-size, 32px) * 0.6)"
				: "center";
	return {
		"--lyrics-active-scale": "1",
		"--lyrics-inactive-scale": String(inactiveScale),
		"--lyrics-hover-scale": String(hoverScale),
		"--lyrics-transform-origin": `${originX} center`,
	};
}

const thresholdSizeLimit = { min: 0, max: 100, step: 5 };

function resolveTranslationSource(source) {
	if (typeof source !== "string") {
		return { key: source, language: null };
	}

	if (source.startsWith(MUSIXMATCH_TRANSLATION_PREFIX)) {
		const language = source.slice(MUSIXMATCH_TRANSLATION_PREFIX.length) || null;
		return { key: "musixmatchTranslation", language };
	}

	return { key: source, language: null };
}

class LyricsContainer extends react.Component {
	constructor() {
		super();
		window.lyricContainer = this;
		this.state = {
			karaoke: null,
			synced: null,
			unsynced: null,
			genius: null,
			genius2: null,
			currentLyrics: null,
			romaji: null,
			furigana: null,
			hiragana: null,
			hangul: null,
			romaja: null,
			katakana: null,
			cn: null,
			hk: null,
			tw: null,
			musixmatchTranslation: null,
			musixmatchTranslationLanguage: null,
			musixmatchAvailableTranslations: [],
			musixmatchTrackId: null,
			neteaseTranslation: null,
			uri: "",
			provider: "",
			colors: {
				background: "",
				inactive: "",
			},
			tempo: "0.25s",
			tempoBpm: null,
			tonality: null,
			explicitMode: -1,
			lockMode: CONFIG.locked,
			mode: -1,
			isLoading: false,
			versionIndex: 0,
			versionIndex2: 0,
			isFullscreen: false,
			isFADMode: false,
			splitEligible: Boolean(
				CONFIG.visual["split-artwork-layout"] !== "off" &&
				CONFIG.visual["split-artwork-layout"] !== false &&
				typeof document !== "undefined" &&
				!document.getElementById("fad-lyrics-plus-container") &&
				(typeof window !== "undefined" ? window.innerWidth >= 560 : false)
			),
			isCached: false,
			language: null,
			error: null,
			preTranslateChip: null,
		};
		this.currentTrackUri = "";
		this.nextTrackUri = "";
		this.availableModes = [];
		this.styleVariables = {};
		this.fullscreenContainer = document.createElement("div");
		this.fullscreenContainer.id = "lyrics-fullscreen-container";
		this.mousetrap = null;
		this.containerRef = react.createRef(null);
		this.translator = null;
		this.initMoustrap();
		// Cache last state
		this.languageOverride = CONFIG.visual["translate:detect-language-override"];
		this.translate = CONFIG.visual.translate;
		this.reRenderLyricsPage = false;
		this.displayMode = null;
		this.currentMusixmatchLanguage = CONFIG.visual["musixmatch-translation-language"];
		this._musixmatchTranslationRequestId = null;
	}

	infoFromTrack(track) {
		const meta = track?.metadata;
		if (!meta) {
			return null;
		}
		const year = meta.year || (meta.release_date ? meta.release_date.slice(0, 4) : null);
		const isExplicit = meta.is_explicit === "true" || meta.is_explicit === true;
		return {
			duration: Number(meta.duration),
			album: meta.album_title,
			artist: meta.artist_name,
			artists: Object.entries(meta)
				.filter(([key]) => /^artist_name(?::\d+)?$/.test(key))
				.map(([, name]) => name),
			title: meta.title,
			uri: track.uri,
			isrc: meta.isrc || track.external_ids?.isrc,
			image: meta.image_url,
			year: year || null,
			isExplicit: !!isExplicit,
		};
	}

	async fetchColors(uri) {
		let vibrant = 0;
		try {
			try {
				const { fetchExtractedColorForTrackEntity } = Spicetify.GraphQL.Definitions;
				const { data } = await Spicetify.GraphQL.Request(fetchExtractedColorForTrackEntity, { uri });
				const { hex } = data.trackUnion.albumOfTrack.coverArt.extractedColors.colorDark;
				vibrant = Number.parseInt(hex.replace("#", ""), 16);
			} catch {
				const colors = await Spicetify.CosmosAsync.get(`https://spclient.wg.spotify.com/colorextractor/v1/extract-presets?uri=${uri}&format=json`);
				vibrant = colors.entries[0].color_swatches.find((color) => color.preset === "VIBRANT_NON_ALARMING").color;
			}
		} catch {
			vibrant = 8747370;
		}

		this.setState({
			colors: {
				background: Utils.convertIntToRGB(vibrant),
				inactive: Utils.convertIntToRGB(vibrant, 3),
			},
		});
	}

	async fetchTempo(uri) {
		try {
			const audio = await Spicetify.CosmosAsync.get(
				`https://spclient.wg.spotify.com/audio-attributes/v1/audio-features/${uri.split(":")[2]}?format=json`
			);
			let tempo = audio?.tempo;

			const MIN_TEMPO = 60;
			const MAX_TEMPO = 150;
			const MAX_PERIOD = 0.4;
			if (!tempo) tempo = 105;
			if (tempo < MIN_TEMPO) tempo = MIN_TEMPO;
			if (tempo > MAX_TEMPO) tempo = MAX_TEMPO;

			let period = MAX_PERIOD - ((tempo - MIN_TEMPO) / (MAX_TEMPO - MIN_TEMPO)) * MAX_PERIOD;
			period = Math.round(period * 100) / 100;

			const pitchClasses = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
			let tonality = null;
			if (typeof audio?.key === "number" && audio.key >= 0 && audio.key < 12) {
				const pitch = pitchClasses[audio.key];
				const modeStr = audio.mode === 1 ? "Major" : "Minor";
				const ts = audio.time_signature ? `${audio.time_signature}/4` : null;
				tonality = ts ? `${pitch} ${modeStr}, ${ts}` : `${pitch} ${modeStr}`;
			}
			const tempoBpm = audio?.tempo ? Math.round(audio.tempo) : null;

			this.setState({
				tempo: `${String(period)}s`,
				tempoBpm,
				tonality,
			});
		} catch {
			this.setState({
				tempo: "0.25s",
				tempoBpm: null,
				tonality: null,
			});
		}
	}

	toggleReasoning = () => {
		this.setState((prevState) => ({
			isReasoningVisible: !prevState.isReasoningVisible,
		}));
	};

	openVideoSettingsModal() {
		if (typeof window.LyricsPlus?.openVideoSettingsModal === "function") {
			window.LyricsPlus.openVideoSettingsModal(this);
		}
	}

	async fetchVideoBackground(info) {
		if (!CONFIG.visual["video-background"]) {
			if (this.state.videoBackground) {
				this.setState({ videoBackground: null });
			}
			return;
		}
		if (!info || !info.uri) return;

		if (this._videoFetchTimeout) {
			clearTimeout(this._videoFetchTimeout);
			this._videoFetchTimeout = null;
		}

		// Debounce video search by 350ms to prevent request spam when user skips songs rapidly
		this._videoFetchTimeout = setTimeout(async () => {
			this._videoFetchTimeout = null;
			if (this.currentTrackUri !== info.uri && this.state.uri !== info.uri) return;
			if (window.VideoManager && typeof window.VideoManager.fetchVideoForTrack === "function") {
				try {
					const videoData = await window.VideoManager.fetchVideoForTrack(info);
					if (this.currentTrackUri === info.uri || this.state.uri === info.uri) {
						this.setState({ videoBackground: videoData });
					}
				} catch (e) {
					console.warn("[Lyrics+] Failed to fetch video background:", e);
				}
			}
		}, 350);
	}

	async refreshMusixmatchTranslation() {
		const selectedLanguage = CONFIG.visual["musixmatch-translation-language"] || "none";
		const availableTranslations = this.state.musixmatchAvailableTranslations || [];
		const trackId = this.state.musixmatchTrackId;
		const currentUri = this.state.uri;
		const currentRequestId = Symbol("musixmatchTranslationRequest");
		this._musixmatchTranslationRequestId = currentRequestId;
		const isLatestRequest = () => this._musixmatchTranslationRequestId === currentRequestId;
		const finishRequest = () => {
			if (isLatestRequest()) {
				this._musixmatchTranslationRequestId = null;
			}
		};

		const clearTranslation = () => {
			if (this.state.musixmatchTranslation !== null || this.state.musixmatchTranslationLanguage !== null) {
				this.setState({
					musixmatchTranslation: null,
					musixmatchTranslationLanguage: null,
				});
			}
			if (CACHE[currentUri]) {
				CACHE[currentUri].musixmatchTranslation = null;
				CACHE[currentUri].musixmatchTranslationLanguage = null;
			}
		};

		if (!trackId || !selectedLanguage || selectedLanguage === "none") {
			clearTranslation();
			finishRequest();
			return;
		}

		if (!availableTranslations.includes(selectedLanguage)) {
			clearTranslation();
			finishRequest();
			return;
		}

		const baseLyrics = this.state.synced ?? this.state.unsynced;
		if (!baseLyrics) {
			finishRequest();
			return;
		}

		const currentLanguage = selectedLanguage;

		Spicetify.showNotification(MUSIXMATCH_TRANSLATION_FETCH_MESSAGE, false, 1000);

		this.setState({
			musixmatchTranslation: null,
			musixmatchTranslationLanguage: null,
		});

		let translation;
		try {
			translation = await ProviderMusixmatch.getTranslation(trackId);
		} catch (error) {
			console.error(error);
			if (isLatestRequest()) {
				Spicetify.showNotification(MUSIXMATCH_TRANSLATION_FETCH_FAILED_MESSAGE, true, 3000);
				if (CACHE[currentUri]) {
					CACHE[currentUri].musixmatchTranslation = null;
					CACHE[currentUri].musixmatchTranslationLanguage = null;
				}
			}
			finishRequest();
			return;
		}

		if (!translation) {
			if (isLatestRequest()) {
				Spicetify.showNotification(MUSIXMATCH_TRANSLATION_FETCH_FAILED_MESSAGE, true, 3000);
				if (CACHE[currentUri]) {
					CACHE[currentUri].musixmatchTranslation = null;
					CACHE[currentUri].musixmatchTranslationLanguage = null;
				}
			}
			finishRequest();
			return;
		}

		if (
			currentLanguage !== CONFIG.visual["musixmatch-translation-language"] ||
			trackId !== this.state.musixmatchTrackId ||
			currentUri !== this.state.uri ||
			!isLatestRequest()
		) {
			finishRequest();
			return;
		}

		const latestBaseLyrics = this.state.synced ?? this.state.unsynced;
		if (!latestBaseLyrics) {
			finishRequest();
			return;
		}

		const mappedTranslation = latestBaseLyrics.map((line) => {
			const originalText = line.originalText ?? line.text;
			const matched = translation.find((entry) => Utils.processLyrics(entry.matchedLine) === Utils.processLyrics(originalText));

			return {
				...line,
				text: matched?.translation ?? line.text,
				originalText,
			};
		});

		if (!isLatestRequest()) {
			finishRequest();
			return;
		}

		this.setState({
			musixmatchTranslation: mappedTranslation,
			musixmatchTranslationLanguage: currentLanguage,
		});
		if (CACHE[currentUri]) {
			CACHE[currentUri].musixmatchTranslation = mappedTranslation;
			CACHE[currentUri].musixmatchTranslationLanguage = currentLanguage;
		}
		finishRequest();
	}

	_ensureKaraokeSynced(data) {
		if (!data || !Array.isArray(data.karaoke) || data.karaoke.length === 0) return data;
		const next = { ...data };
		if (Array.isArray(next.synced) && next.synced.length > 0) {
			next.synced = next.synced.map((line, idx) => {
				if (line?.words?.length) return line;
				const direct = next.karaoke[idx];
				const matched =
					direct && Math.abs((line.startTime ?? 0) - (direct.startTime ?? 0)) <= 1500
						? direct
						: next.karaoke.find((k) => Math.abs((line.startTime ?? 0) - (k.startTime ?? 0)) <= 800);
				const words = matched?.words || (Array.isArray(matched?.text) ? matched.text : null);
				return words?.length
					? {
							...line,
							words,
							...(typeof line.endTime !== "number" && typeof matched.endTime === "number"
								? { endTime: matched.endTime }
								: {}),
						}
					: line;
			});
		} else {
			next.synced = next.karaoke.map((line) => {
				const words = line.words || (Array.isArray(line.text) ? line.text : null);
				const joined = line.originalText || (Array.isArray(words) ? words.map((w) => w.word).join("") : "♪");
				return {
					text: joined || "♪",
					originalText: joined || "♪",
					startTime: line.startTime,
					...(typeof line.endTime === "number" ? { endTime: line.endTime } : {}),
					...(words ? { words } : {}),
					...(line.performer ? { performer: line.performer } : {}),
					...(line.agent ? { agent: line.agent } : {}),
					...(line.agentType ? { agentType: line.agentType } : {}),
					...(line.isBackground ? { isBackground: true } : {}),
					...(line.bgVocal ? { bgVocal: line.bgVocal } : {}),
				};
			});
		}
		return next;
	}

	async tryServices(trackInfo, mode = -1) {
		const currentMode = CONFIG.modes[mode] || "";
		const finalData = { ...emptyState, uri: trackInfo.uri };
		const isValidData = (data) => Boolean(data && !data.error && (data.karaoke || data.synced || data.unsynced || data.genius));

		const eligibleIds = [];
		for (let i = 0; i < CONFIG.providersOrder.length; i++) {
			const id = CONFIG.providersOrder[i];
			const service = CONFIG.providers[id];
			if (spotifyVersion >= "1.2.31" && id === "genius") continue;
			if (!service?.on) continue;
			if (mode !== -1 && !service.modes?.includes(mode)) continue;
			eligibleIds.push(id);
		}

		const runProvider = (id) => {
			const providerFn = Providers[id];
			if (typeof providerFn !== "function") {
				return Promise.resolve(null);
			}
			const timeoutMs =
				id === "amll"
					? typeof ProviderAMLL !== "undefined" && ProviderAMLL?.isIndexLoaded?.()
						? 5000
						: 10000
					: 4500;
			let timer = null;
			const invoke = Promise.resolve()
				.then(() => providerFn(trackInfo))
				.catch((e) => {
					if (typeof console !== "undefined" && console.error) {
						console.error(e);
					}
					return null;
				});
			if (typeof setTimeout !== "function") {
				return invoke;
			}
			const timeoutPromise = new Promise((resolve) => {
				timer = setTimeout(() => resolve({ error: "timeout", provider: id }), timeoutMs);
			});
			return Promise.race([invoke, timeoutPromise]).finally(() => {
				if (timer !== null && typeof clearTimeout === "function") {
					clearTimeout(timer);
				}
			});
		};

		// Primary wave runs non-proxy providers in parallel; proxy-heavy providers (e.g. netease)
		// are deferred to secondary wave unless primary finds neither karaoke nor synced lyrics.
		const primaryIds = eligibleIds.filter((id) => id !== "netease");
		const secondaryIds = eligibleIds.filter((id) => id === "netease");

		if (mode === -1) {
			const resolvePrimaryAuto = () => {
				if (primaryIds.length === 0) return Promise.resolve({ winner: null, results: [] });
				const results = new Array(primaryIds.length);
				const settled = new Array(primaryIds.length).fill(false);
				const canKaraoke = primaryIds.map((id) => Boolean(CONFIG.providers[id]?.modes?.includes(KARAOKE)));

				return new Promise((resolve) => {
					let done = false;
					let remaining = primaryIds.length;

					const tryFinish = () => {
						if (done) return;
						let karaokeBlocked = false;
						for (let i = 0; i < primaryIds.length; i++) {
							if (settled[i]) {
								if (isValidData(results[i]) && results[i].karaoke?.length) {
									done = true;
									resolve({ winner: this._ensureKaraokeSynced({ ...results[i], _allProvidersChecked: true }), results });
									return;
								}
							} else if (canKaraoke[i]) {
								karaokeBlocked = true;
								break;
							}
						}

						if (!karaokeBlocked) {
							for (let i = 0; i < primaryIds.length; i++) {
								if (!settled[i]) break;
								if (isValidData(results[i]) && results[i].synced?.length) {
									done = true;
									resolve({ winner: { ...results[i], _allProvidersChecked: true }, results });
									return;
								}
							}
						}

						if (remaining === 0) {
							done = true;
							resolve({ winner: null, results });
						}
					};

					for (let i = 0; i < primaryIds.length; i++) {
						runProvider(primaryIds[i]).then((res) => {
							results[i] = res;
							settled[i] = true;
							remaining--;
							tryFinish();
						});
					}
				});
			};

			const { winner, results: primaryResults } = await resolvePrimaryAuto();
			if (winner) return winner;

			const primarySynced = primaryResults.find((d) => isValidData(d) && d.synced?.length);
			if (primarySynced) {
				return { ...primarySynced, _allProvidersChecked: true };
			}

			const secondaryResults = secondaryIds.length ? await Promise.all(secondaryIds.map(runProvider)) : [];
			const secKaraoke = secondaryResults.find((d) => isValidData(d) && d.karaoke?.length);
			if (secKaraoke) {
				return this._ensureKaraokeSynced({ ...secKaraoke, _allProvidersChecked: true });
			}
			const secSynced = secondaryResults.find((d) => isValidData(d) && d.synced?.length);
			if (secSynced) {
				return { ...secSynced, _allProvidersChecked: true };
			}

			const byId = new Map();
			primaryIds.forEach((id, i) => byId.set(id, primaryResults[i]));
			secondaryIds.forEach((id, i) => byId.set(id, secondaryResults[i]));
			for (const id of eligibleIds) {
				const d = byId.get(id);
				if (isValidData(d) && (d.unsynced || d.genius)) {
					return { ...d, _allProvidersChecked: true };
				}
			}

			return this._ensureKaraokeSynced(finalData);
		}

		const resolveExplicitWave = (ids) => {
			if (ids.length === 0) return Promise.resolve([]);
			const results = new Array(ids.length);
			const settled = new Array(ids.length).fill(false);
			return new Promise((resolve) => {
				let done = false;
				let remaining = ids.length;
				const tryFinish = () => {
					if (done) return;
					for (let i = 0; i < ids.length; i++) {
						if (!settled[i]) break;
						if (isValidData(results[i]) && results[i][currentMode]) {
							done = true;
							resolve(results.slice(0, i + 1));
							return;
						}
					}
					if (remaining === 0) {
						done = true;
						resolve(results);
					}
				};
				for (let i = 0; i < ids.length; i++) {
					runProvider(ids[i]).then((res) => {
						results[i] = res;
						settled[i] = true;
						remaining--;
						tryFinish();
					});
				}
			});
		};

		const mergeExplicitWave = (waveResults) => {
			for (const data of waveResults) {
				if (!isValidData(data)) continue;

				for (const key in data) {
					if (!finalData[key]) {
						finalData[key] = data[key];
					}
				}

				if (!data[currentMode]) continue;

				if (data.provider !== "local" && finalData.provider && finalData.provider !== data.provider) {
					const styledMode = currentMode.charAt(0).toUpperCase() + currentMode.slice(1);
					finalData.copyright = `${styledMode} lyrics provided by ${data.provider}\n${finalData.copyright || ""}`.trim();
				}

				if (finalData.musixmatchTranslation && typeof finalData.musixmatchTranslation[0]?.startTime === "undefined" && finalData.synced) {
					finalData.musixmatchTranslation = finalData.synced.map((line) => ({
						...line,
						text:
							finalData.musixmatchTranslation.find((l) => Utils.processLyrics(l.originalText) === Utils.processLyrics(line.text))?.text ?? line.text,
					}));
				}

				return this._ensureKaraokeSynced(finalData);
			}
			return null;
		};

		const primaryExplicit = await resolveExplicitWave(primaryIds);
		const explicitWinner = mergeExplicitWave(primaryExplicit);
		if (explicitWinner) return explicitWinner;

		if (secondaryIds.length) {
			const secondaryExplicit = await resolveExplicitWave(secondaryIds);
			const secWinner = mergeExplicitWave(secondaryExplicit);
			if (secWinner) return secWinner;
		}

		return this._ensureKaraokeSynced(finalData);
	}

	async fetchLyrics(track, mode = -1, refresh = false) {
		const info = this.infoFromTrack(track);
		if (!info) {
			this.setState({ error: "No track info" });
			return;
		}
		this.currentTrackInfo = info;

		const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
		if (unified?.ready && !unified._userTracksLoaded) {
			await unified.ready();
		}

		// Update track-scoped pronoun mode: default to 'default' (Auto) unless user saved a custom choice for this track
		const TrackSettings = window.LyricsPlus?.TrackSettings || window.TrackSettings;
		if (TrackSettings && info.uri) {
			CONFIG.visual["translate:pronoun-mode"] = TrackSettings.getPronoun(info.uri);
		}

		let isCached = this.lyricsSaved(info.uri);

		if (CONFIG.visual.colorful) {
			this.fetchColors(info.uri);
		}

		this._tempoPromise = this.fetchTempo(info.uri);
		this.resetDelay();
		this.fetchVideoBackground(info);

		let tempState;
		// 0. Always check permanent user_tracks first (survives Clear Cache & updates)
		let cachedLyrics = null;
		const userTrack = !refresh && info.uri ? unified?.getUserTrackSync?.(info.uri) : null;
		if (userTrack?.lyrics && (userTrack.lyrics.synced || userTrack.lyrics.unsynced || userTrack.lyrics.karaoke || userTrack.lyrics.genius)) {
			cachedLyrics = userTrack.lyrics;
			CACHE[info.uri] = { ...CACHE[info.uri], ...userTrack.lyrics, uri: info.uri };
			isCached = true;
		}

		// 1. Check RAM cache next
		const hasAnyLyrics = (d) => Boolean(d && (d.karaoke || d.synced || d.unsynced || d.genius));
		const matchesMode = (d) => Boolean(d?.[CONFIG.modes?.[mode]] || (mode === SYNCED && d?.karaoke));
		if (!cachedLyrics && !refresh) {
			const ramEntry = CACHE[info.uri];
			if (ramEntry && (mode === -1 ? hasAnyLyrics(ramEntry) : matchesMode(ramEntry))) {
				cachedLyrics = ramEntry;
			}

			// 2. If RAM cache missed, check IndexedDB (DBManager -> lyrics-cache) before showing loader or fetching from network
			if (!cachedLyrics && typeof DBManager !== "undefined" && info.uri) {
				try {
					const dbData = await DBManager.get(info.uri);
					if (hasAnyLyrics(dbData) && (mode === -1 || matchesMode(dbData))) {
						cachedLyrics = dbData;
						CACHE[info.uri] = dbData;
						isCached = true;
					}
				} catch (e) {
					console.warn("[Lyrics+] DBManager lookup error:", e);
				}
			}
		}

		// if lyrics are cached
		if (cachedLyrics) {
			cachedLyrics = this._ensureKaraokeSynced(cachedLyrics);
			const baseLyrics = cachedLyrics?.synced || cachedLyrics?.karaoke || cachedLyrics?.unsynced || cachedLyrics?.genius || null;
			tempState = { ...emptyState, ...cachedLyrics, currentLyrics: baseLyrics, isCached, album: info.album, year: info.year, isExplicit: info.isExplicit };
			if (cachedLyrics?.mode) {
				this.state.explicitMode = cachedLyrics?.mode;
				tempState = { ...tempState, mode: cachedLyrics?.mode };
			}
		} else {
			this.setState({ ...emptyState, isLoading: true, isCached: false });

			let resp;
			try {
				resp = await this.tryServices(info, mode);
				if (resp) resp = this._ensureKaraokeSynced(resp);
			} catch (err) {
				console.error("[Lyrics+] tryServices error:", err);
				this.setState({ isLoading: false });
				return;
			}

			if (resp?.provider) {
				// Cache lyrics in RAM
				CACHE[resp.uri] = resp;

				// Auto-persist lyrics to IndexedDB (lyrics-cache) for instant offline playback
				if (typeof DBManager !== "undefined" && (resp.synced || resp.unsynced || resp.karaoke || resp.genius)) {
					DBManager.set(resp.uri, resp).catch((e) => console.warn("[Lyrics+] Auto-persist to DBManager failed:", e));
				}
			}

			// This is True when lyrics are cached in DBManager or localStorage
			isCached = this.lyricsSaved(resp?.uri || info.uri);

			// In case user skips tracks too fast and multiple callbacks
			// set wrong lyrics to current track.
			const isMatch = !resp?.uri || resp.uri === this.currentTrackUri || info.uri === this.currentTrackUri;
			if (isMatch) {
				const baseLyrics = resp?.synced || resp?.karaoke || resp?.unsynced || resp?.genius || null;
				tempState = { ...emptyState, ...resp, currentLyrics: baseLyrics, isLoading: false, isCached, album: info.album, year: info.year, isExplicit: info.isExplicit };
			} else {
				this.setState({ isLoading: false });
				return;
			}
		}

		const selectedMusixmatchLanguage = CONFIG.visual["musixmatch-translation-language"] || "none";
		const shouldRefreshMusixmatchTranslation =
			tempState.musixmatchTrackId &&
			selectedMusixmatchLanguage !== "none" &&
			Array.isArray(tempState.musixmatchAvailableTranslations) &&
			tempState.musixmatchAvailableTranslations.includes(selectedMusixmatchLanguage) &&
			(tempState.musixmatchTranslationLanguage !== selectedMusixmatchLanguage || !tempState.musixmatchTranslation);
		if (
			selectedMusixmatchLanguage !== "none" &&
			(!Array.isArray(tempState.musixmatchAvailableTranslations) || !tempState.musixmatchAvailableTranslations.includes(selectedMusixmatchLanguage))
		) {
			if (
				typeof CONFIG.visual["translate:translated-lyrics-source"] === "string" &&
				CONFIG.visual["translate:translated-lyrics-source"].startsWith(MUSIXMATCH_TRANSLATION_PREFIX)
			) {
				CONFIG.visual["translate:translated-lyrics-source"] = "none";
				localStorage.setItem(`${APP_NAME}:visual:translate:translated-lyrics-source`, "none");
			}
			CONFIG.visual["musixmatch-translation-language"] = "none";
			localStorage.setItem(`${APP_NAME}:visual:musixmatch-translation-language`, "none");
		}
		const translationOverrides = shouldRefreshMusixmatchTranslation ? { musixmatchTranslation: null, musixmatchTranslationLanguage: null } : {};

		let finalMode = mode;
		if (mode === -1) {
			if (this.state.explicitMode !== -1) {
				finalMode = this.state.explicitMode;
			} else if (this.state.lockMode !== -1) {
				finalMode = this.state.lockMode;
			} else {
				// Auto switch
				if (tempState.karaoke) {
					finalMode = KARAOKE;
				} else if (tempState.synced) {
					finalMode = SYNCED;
				} else if (tempState.unsynced) {
					finalMode = UNSYNCED;
				} else if (tempState.genius) {
					finalMode = GENIUS;
				}
			}
		}

		const newLyrics = tempState.synced || tempState.karaoke || tempState.unsynced || tempState.genius || [];
		const defaultLanguage = Utils.detectLanguage(newLyrics);
		tempState.language = defaultLanguage;

		this.lyricsSource(tempState, finalMode);

		// if song changed one time
		if (tempState.uri !== this.state.uri || refresh) {
			// when a song starts for the first time and language-override is selected, the lyrics are converted to the specified language.
			// however, when switching it off again, the detected language needs to be known, so defaultLanguage has been introduced.
			const language =
				CONFIG.visual["translate:detect-language-override"] !== "off" ? CONFIG.visual["translate:detect-language-override"] : defaultLanguage;
			const friendlyLanguage = language && new Intl.DisplayNames(["en"], { type: "language" }).of(language.split("-")[0])?.toLowerCase();
			const targetConvert = CONFIG.visual[`translation-mode:${friendlyLanguage}`];

			const isLegacyConvert = Boolean(
				targetConvert && targetConvert !== "none" && !String(targetConvert).startsWith("gemini")
			);
			const isMemory = isLegacyConvert ? CACHE[tempState.uri]?.[targetConvert] : null;
			if (CONFIG.visual.translate && defaultLanguage && isLegacyConvert && !isMemory) {
				this.translateLyrics(language, newLyrics, targetConvert).then((translated) => {
					if (!translated) return;
					const res = { [targetConvert]: translated };
					// Cache translated lyrics
					CACHE[tempState.uri] = { ...CACHE[tempState.uri], ...res };
					if (this.state.uri === tempState.uri) {
						this.setState({ ...res });
					}
				});
			}

			// reset and apply
			const currentLyricsToApply = (this.state.uri === tempState.uri && this.state.currentLyrics)
				? this.state.currentLyrics
				: tempState.currentLyrics;

			this.setState(
				{
					furigana: null,
					romaji: null,
					hiragana: null,
					katakana: null,
					hangul: null,
					romaja: null,
					cn: null,
					hk: null,
					tw: null,
					neteaseTranslation: null,
					...tempState,
					currentLyrics: currentLyricsToApply,
					...translationOverrides,
					language: defaultLanguage,
				},
				() => {
					this.currentMusixmatchLanguage = CONFIG.visual["musixmatch-translation-language"];
					if (shouldRefreshMusixmatchTranslation) {
						this.refreshMusixmatchTranslation();
					}
				}
			);
			return;
		}

		const currentLyricsToApply = (this.state.uri === tempState.uri && this.state.currentLyrics)
			? this.state.currentLyrics
			: tempState.currentLyrics;

		this.setState({ ...tempState, currentLyrics: currentLyricsToApply, ...translationOverrides, language: defaultLanguage }, () => {
			this.currentMusixmatchLanguage = CONFIG.visual["musixmatch-translation-language"];
			if (shouldRefreshMusixmatchTranslation) {
				this.refreshMusixmatchTranslation();
			}
		});
	}

	lyricsSource(lyricsState, mode) {
		if (window.LyricsPlus?.TranslationCoordinator) {
			window.LyricsPlus.TranslationCoordinator.lyricsSource(this, lyricsState, mode);
		}
	}

	resetTranslationCache(uri, modesToClear) {
		if (window.LyricsPlus?.TranslationCoordinator) {
			window.LyricsPlus.TranslationCoordinator.resetTranslationCache(this, uri, modesToClear);
		}
	}

	_setCurrentLyrics(arr) {
		if (!Array.isArray(arr)) {
			if (this.state.currentLyrics !== arr) {
				this.setState({ currentLyrics: arr });
			}
			return;
		}
		const source = this.state.synced || this.state.unsynced;
		const newLyrics = this._reattachTiming(arr, source);
		
		// Prevent infinite render loop by checking if new lyrics are identical to current state
		let isSame = Array.isArray(this.state.currentLyrics) && this.state.currentLyrics.length === newLyrics.length;
		if (isSame) {
			for (let i = 0; i < newLyrics.length; i++) {
				if (
					this.state.currentLyrics[i].text !== newLyrics[i].text ||
					this.state.currentLyrics[i].text2 !== newLyrics[i].text2 ||
					this.state.currentLyrics[i].originalText !== newLyrics[i].originalText ||
					this.state.currentLyrics[i].startTime !== newLyrics[i].startTime ||
					this.state.currentLyrics[i].endTime !== newLyrics[i].endTime ||
					this.state.currentLyrics[i].words !== newLyrics[i].words
				) {
					isSame = false;
					break;
				}
			}
		}
		
		if (!isSame) {
			this.setState({ currentLyrics: newLyrics });
		}
	}

	_reattachTiming(target, source) {
		if (!Array.isArray(target)) return target;
		if (!Array.isArray(source) || source.length !== target.length) return target;
		const needsRepair = target.some((l, i) => {
			if (!l) return false;
			if (typeof l.startTime !== "number" || !isFinite(l.startTime)) return true;
			const src = source[i];
			return Boolean(
				src && (
					(!l.words && src.words) ||
					(!l.performer && src.performer) ||
					(!l.agent && src.agent) ||
					(!l.agentType && src.agentType) ||
					(!l.isBackground && src.isBackground) ||
					(!l.bgVocal && src.bgVocal)
				)
			);
		});
		if (!needsRepair) return target;
		return target.map((line, i) => {
			const src = source[i];
			if (!src) return line;
			const srcStart = typeof src.startTime === "number" ? src.startTime : Number(src.startTime);
			const srcEnd = typeof src.endTime === "number" ? src.endTime : Number(src.endTime);
			return {
				...line,
				startTime: (typeof line?.startTime === "number" && isFinite(line.startTime))
					? line.startTime
					: (isFinite(srcStart) ? srcStart : src.startTime),
				endTime: (typeof line?.endTime === "number" && isFinite(line.endTime))
					? line.endTime
					: (isFinite(srcEnd) ? srcEnd : src.endTime),
				...(!line?.words && src.words ? { words: src.words } : {}),
				...(!line?.performer && src.performer ? { performer: src.performer } : {}),
				...(!line?.agent && src.agent ? { agent: src.agent } : {}),
				...(!line?.agentType && src.agentType ? { agentType: src.agentType } : {}),
				...(!line?.isBackground && src.isBackground ? { isBackground: true } : {}),
				...(!line?.bgVocal && src.bgVocal ? { bgVocal: src.bgVocal } : {}),
			};
		});
	}

	provideLanguageCode(lyrics) {
		if (!lyrics) return;

		if (CONFIG.visual["translate:detect-language-override"] !== "off") {
			return CONFIG.visual["translate:detect-language-override"];
		}
		return Utils.detectLanguage(lyrics) || this.state.language;
	}

	async translateLyrics(language, lyrics, targetConvert) {
		if (
			!language ||
			!Array.isArray(lyrics) ||
			!targetConvert ||
			targetConvert === "none" ||
			String(targetConvert).startsWith("gemini")
		) {
			return lyrics;
		}

		Spicetify.showNotification("Converting...", false, 1000);
		if (!this.translator) {
			this.translator = new Translator(language);
		}
		await this.translator.awaitFinished(language);

		let result;
		try {
			if (language === "ja") {
				// Japanese
				const map = {
					romaji: { target: "romaji", mode: "spaced" },
					furigana: { target: "hiragana", mode: "furigana" },
					hiragana: { target: "hiragana", mode: "normal" },
					katakana: { target: "katakana", mode: "normal" },
				};

				if (!map[targetConvert]) return lyrics;

				result = await Promise.all(
					lyrics.map(async (lyric) => await this.translator.romajifyText(lyric.text, map[targetConvert].target, map[targetConvert].mode))
				);
			} else if (language === "ko") {
				// Korean
				if (targetConvert !== "romaja") return lyrics;
				result = await Promise.all(lyrics.map(async (lyric) => await this.translator.convertToRomaja(lyric.text, "romaji")));
			} else if (language === "zh-hans") {
				// Chinese (Simplified)
				const map = {
					cn: { from: "cn", target: "cn" },
					tw: { from: "cn", target: "tw" },
					hk: { from: "cn", target: "hk" },
				};

				// prevent conversion between the same language.
				if (targetConvert === "cn") {
					Spicetify.showNotification("No conversion is needed", false, 1000);
					return lyrics;
				}

				if (!map[targetConvert]) return lyrics;

				result = await Promise.all(
					lyrics.map(async (lyric) => await this.translator.convertChinese(lyric.text, map[targetConvert].from, map[targetConvert].target))
				);
			} else if (language === "zh-hant") {
				// Chinese (Traditional)
				const map = {
					cn: { from: "t", target: "cn" },
					hk: { from: "t", target: "hk" },
					tw: { from: "t", target: "tw" },
				};

				// prevent conversion between the same language.
				if (targetConvert === "tw") {
					Spicetify.showNotification("No conversion is needed", false, 1000);
					return lyrics;
				}

				if (!map[targetConvert]) return lyrics;

				result = await Promise.all(
					lyrics.map(async (lyric) => await this.translator.convertChinese(lyric.text, map[targetConvert].from, map[targetConvert].target))
				);
			}

			if (!Array.isArray(result)) return lyrics;
			const res = Utils.processTranslatedLyrics(result, lyrics);
			Spicetify.showNotification("Converting...", false, 0);
			return res;
		} catch (error) {
			Spicetify.showNotification("Convert Error!", true);
			console.error(error);
		}
	}

	resetDelay() {
		const uri = Spicetify.Player?.data?.item?.uri;
		const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
		if (uri && unified?.getTrackDelaySync) {
			CONFIG.visual.delay = unified.getTrackDelaySync(uri);
			return;
		}
		CONFIG.visual.delay = (uri ? Number(localStorage.getItem(`lyrics-delay:${uri}`)) : 0) || 0;
	}

	async onVersionChange(items, index) {
		if (this.state.mode === GENIUS) {
			this.setState({
				...emptyLine,
				genius2: this.state.genius2,
				isLoading: true,
			});
			const lyrics = await ProviderGenius.fetchLyricsVersion(items, index);
			this.setState({
				genius: lyrics,
				versionIndex: index,
				isLoading: false,
			});
		}
	}

	async onVersionChange2(items, index) {
		if (this.state.mode === GENIUS) {
			this.setState({
				...emptyLine,
				genius: this.state.genius,
				isLoading: true,
			});
			const lyrics = await ProviderGenius.fetchLyricsVersion(items, index);
			this.setState({
				genius2: lyrics,
				versionIndex2: index,
				isLoading: false,
			});
		}
	}

	saveLocalLyrics(uri, lyrics) {
		if (lyrics.genius) {
			lyrics.unsynced = lyrics.genius.split("<br>").map((lyc) => {
				return {
					text: lyc.replace(/<[^>]*>/g, ""),
				};
			});
			lyrics.genius = null;
		}

		const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
		const meta = this.currentTrackInfo ? { title: this.currentTrackInfo.title, artist: this.currentTrackInfo.artist } : null;
		if (unified?.patchUserTrack) {
			unified.patchUserTrack(uri, {
				lyrics: { ...lyrics, updatedAt: Date.now() },
				...(meta ? { meta } : {}),
			}).catch((e) => console.warn("[Lyrics+] Failed to save to UnifiedDB:", e));
		} else {
			const localLyrics = JSON.parse(localStorage.getItem(`${APP_NAME}:local-lyrics`)) || {};
			localLyrics[uri] = lyrics;
			localStorage.setItem(`${APP_NAME}:local-lyrics`, JSON.stringify(localLyrics));
		}

		if (typeof DBManager !== "undefined") {
			DBManager.set(uri, lyrics).catch((e) => console.warn("[Lyrics+] Failed to save to DBManager:", e));
		}

		this.setState({ isCached: true });
	}

	deleteLocalLyrics(uri) {
		const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
		if (unified?.patchUserTrack) {
			unified.patchUserTrack(uri, { lyrics: null }).catch((e) => console.warn("[Lyrics+] Failed to delete from UnifiedDB:", e));
		} else {
			const localLyrics = JSON.parse(localStorage.getItem(`${APP_NAME}:local-lyrics`)) || {};
			delete localLyrics[uri];
			localStorage.setItem(`${APP_NAME}:local-lyrics`, JSON.stringify(localLyrics));
		}

		if (typeof DBManager !== "undefined") {
			DBManager.delete(uri).catch((e) => console.warn("[Lyrics+] Failed to delete from DBManager:", e));
		}

		if (CACHE[uri]) {
			delete CACHE[uri];
		}

		this.setState({ isCached: false });
	}

	lyricsSaved(uri) {
		if (!uri) return false;
		const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
		const rec = unified?.getUserTrackSync?.(uri);
		if (rec?.lyrics && (rec.lyrics.synced || rec.lyrics.unsynced || rec.lyrics.karaoke || rec.lyrics.genius)) {
			return true;
		}
		try {
			const localLyrics = JSON.parse(localStorage.getItem(`${APP_NAME}:local-lyrics`)) || {};
			if (localLyrics[uri]) return true;
		} catch (_) {}
		return false;
	}

	_getActiveEditorModes(lyricsList) {
		const lang = this.provideLanguageCode(lyricsList);
		const friendly = lang && new Intl.DisplayNames(["en"], { type: "language" }).of(lang.split("-")[0])?.toLowerCase();
		const modeKey = friendly || "gemini";
		const mode1 = CONFIG.visual[`translation-mode:${modeKey}`] || ConfigUtils.getPersisted(`lyrics-plus:visual:translation-mode:${modeKey}`) || "none";
		const mode2 = CONFIG.visual[`translation-mode-2:${modeKey}`] || ConfigUtils.getPersisted(`lyrics-plus:visual:translation-mode-2:${modeKey}`) || "none";
		const getModeName = (m) => {
			if (!m || m === "none") return "";
			if (window.LyricsPlus?.getDisplayModeOptionLabel) {
				return window.LyricsPlus.getDisplayModeOptionLabel(m, friendly);
			}
			return m;
		};
		return {
			mode1,
			mode2,
			mode1Label: getModeName(mode1),
			mode2Label: getModeName(mode2),
			targetLang: CONFIG.visual["translate:target-language"] || "vi",
		};
	}

	async handleInlineLineSave({
		trackUri,
		rawIndex,
		origText,
		prevOrigText,
		mode1,
		mode1Text,
		prevMode1Text,
		mode2,
		mode2Text,
		prevMode2Text,
		targetLang,
	}) {
		if (!trackUri || typeof rawIndex !== "number" || rawIndex < 0) return;
		const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
		const meta = this.currentTrackInfo ? { title: this.currentTrackInfo.title, artist: this.currentTrackInfo.artist } : null;
		const baseList = this.state.synced || this.state.unsynced || this.state.currentLyrics || [];
		const lineCount = baseList.length;

		let updatedSynced = this.state.synced ? [...this.state.synced] : null;
		let updatedUnsynced = this.state.unsynced ? [...this.state.unsynced] : null;
		let updatedKaraoke = this.state.karaoke ? [...this.state.karaoke] : null;
		let lyricsChanged = origText !== prevOrigText;

		if (lyricsChanged) {
			const prevSyncLine = updatedSynced?.[rawIndex] || updatedKaraoke?.[rawIndex] || baseList[rawIndex] || null;
			const nextStartTime = updatedSynced?.[rawIndex + 1]?.startTime ?? updatedKaraoke?.[rawIndex + 1]?.startTime;
			const realigned = Utils.realignEditedLine(prevSyncLine, origText, prevSyncLine?.startTime, nextStartTime);
			if (updatedSynced?.[rawIndex]) {
				updatedSynced[rawIndex] = realigned;
			}
			if (updatedKaraoke?.[rawIndex]) {
				updatedKaraoke[rawIndex] = {
					...updatedKaraoke[rawIndex],
					...realigned,
					text: realigned.words || updatedKaraoke[rawIndex].text,
					originalText: realigned.originalText,
				};
			}
			if (updatedUnsynced?.[rawIndex]) {
				updatedUnsynced[rawIndex] = { ...updatedUnsynced[rawIndex], text: realigned.text, originalText: realigned.originalText };
			}
			const nextLyricsData = {
				synced: updatedSynced,
				unsynced: updatedUnsynced,
				karaoke: updatedKaraoke,
				genius: this.state.genius,
				provider: this.state.provider || "Custom",
				copyright: this.state.copyright || "",
				language: this.state.language || Utils.detectLanguage(updatedSynced || updatedUnsynced),
				_manualSelected: true,
				updatedAt: Date.now(),
			};
			if (unified?.patchUserTrack) {
				await unified.patchUserTrack(trackUri, { lyrics: nextLyricsData, ...(meta ? { meta } : {}) });
			}
			if (typeof DBManager !== "undefined") {
				DBManager.set(trackUri, nextLyricsData).catch(() => {});
			}
			CACHE[trackUri] = { ...CACHE[trackUri], ...nextLyricsData };
		}

		this._dmResults = this._dmResults || {};
		this._dmResults[trackUri] = this._dmResults[trackUri] || {};

		const patchModeSlot = async (mode, newText, oldText) => {
			if (!mode || mode === "none" || newText === oldText) return;
			if (unified?.setModeLineOverride) {
				await unified.setModeLineOverride(trackUri, mode, targetLang, rawIndex, newText, lineCount, meta);
			}
			const currentArr = this._dmResults[trackUri][mode]
				? [...this._dmResults[trackUri][mode]]
				: baseList.map((l) => ({ ...l, originalText: l.text }));
			const targetItem = currentArr[rawIndex] || baseList[rawIndex] || {};
			currentArr[rawIndex] = {
				...targetItem,
				originalText: origText || targetItem.originalText || baseList[rawIndex]?.text || "",
				text: newText,
				_userEdited: true,
			};
			this._dmResults[trackUri][mode] = currentArr;
		};

		await patchModeSlot(mode1, mode1Text, prevMode1Text);
		if (mode2 && mode2 !== mode1) {
			await patchModeSlot(mode2, mode2Text, prevMode2Text);
		}

		const nextBase = updatedSynced || updatedUnsynced || this.state.currentLyrics || [];
		const activeMode1 = mode1 && mode1 !== "none" ? this._dmResults[trackUri][mode1] : null;
		const activeMode2 = mode2 && mode2 !== "none" && mode2 !== mode1 ? this._dmResults[trackUri][mode2] : null;
		const nextCurrentLyrics = TranslationUtils.optimizeTranslations(nextBase, activeMode1, activeMode2, false);

		this.setState({
			...(lyricsChanged ? { synced: updatedSynced, unsynced: updatedUnsynced, karaoke: updatedKaraoke, isCached: true } : {}),
			currentLyrics: Array.isArray(nextCurrentLyrics) ? nextCurrentLyrics : nextBase,
		});
		Spicetify.showNotification(`✓ ${getText("notifications.editSaved", {}, "Đã lưu chỉnh sửa vĩnh viễn")}`, false, 2000);
	}

	async handleRevertLineOverrides({ trackUri, rawIndex, mode1, mode2, targetLang }) {
		if (!trackUri || typeof rawIndex !== "number") return;
		const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
		if (mode1 && mode1 !== "none") {
			await unified?.removeModeLineOverride?.(trackUri, mode1, targetLang, rawIndex);
			if (this._dmResults?.[trackUri]) delete this._dmResults[trackUri][mode1];
		}
		if (mode2 && mode2 !== "none" && mode2 !== mode1) {
			await unified?.removeModeLineOverride?.(trackUri, mode2, targetLang, rawIndex);
			if (this._dmResults?.[trackUri]) delete this._dmResults[trackUri][mode2];
		}
		this.lastProcessedUri = null;
		this.forceUpdate();
		Spicetify.showNotification(`✓ ${getText("notifications.lineReverted", {}, "Đã khôi phục dòng gốc")}`, false, 2000);
	}

	openLyricsEditor(focusIndex = null) {
		const EditorModal = (typeof LyricsEditorModal !== "undefined" && LyricsEditorModal) || window.LyricsPlus?.LyricsEditorModal;
		if (!EditorModal?.open || !this.currentTrackUri) return;

		const trackUri = this.currentTrackUri;
		const baseLyrics = this.state.synced || this.state.karaoke || this.state.unsynced || this.state.currentLyrics || [];
		const { mode1, mode2, mode1Label, mode2Label, targetLang } = this._getActiveEditorModes(baseLyrics);
		const dm = this._dmResults?.[trackUri] || {};
		const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
		const userRec = unified?.getUserTrackSync?.(trackUri);

		EditorModal.open({
			trackUri,
			trackTitle: this.currentTrackInfo?.title || "",
			trackArtist: this.currentTrackInfo?.artist || "",
			provider: this.state.provider || "",
			baseLyrics,
			mode1,
			mode2,
			mode1Label,
			mode2Label,
			mode1List: mode1 && mode1 !== "none" ? dm[mode1] : null,
			mode2List: mode2 && mode2 !== "none" && mode2 !== mode1 ? dm[mode2] : null,
			targetLang,
			hasUserEdits: Boolean(
				userRec?.lyrics ||
				(userRec?.translations && Object.keys(userRec.translations).length > 0) ||
				(userRec?.phonetics && Object.keys(userRec.phonetics).length > 0)
			),
			focusIndex,
			onSave: async ({ payload, initialRows, finalRows }) => {
				const meta = this.currentTrackInfo ? { title: this.currentTrackInfo.title, artist: this.currentTrackInfo.artist } : null;
				const origChanged =
					initialRows.length !== finalRows.length ||
					initialRows.some((r, i) => r.origText !== finalRows[i]?.origText || r.timeStr !== finalRows[i]?.timeStr);
				const m1Changed = Boolean(
					mode1 &&
					mode1 !== "none" &&
					(initialRows.length !== finalRows.length || initialRows.some((r, i) => r.mode1Text !== finalRows[i]?.mode1Text)) &&
					payload.mode1Lines.some((s) => s.trim() !== "")
				);
				const m2Changed = Boolean(
					mode2 &&
					mode2 !== "none" &&
					mode2 !== mode1 &&
					(initialRows.length !== finalRows.length || initialRows.some((r, i) => r.mode2Text !== finalRows[i]?.mode2Text)) &&
					payload.mode2Lines.some((s) => s.trim() !== "")
				);

				const prevExplicitMode = this.state.explicitMode;
				let nextSynced = this.state.synced;
				let nextUnsynced = this.state.unsynced;
				let nextKaraoke = this.state.karaoke || null;
				let nextProvider = this.state.provider;

				if (origChanged) {
					nextSynced = payload.synced;
					nextUnsynced = payload.unsynced;
					nextKaraoke = payload.karaoke ?? null;
					nextProvider = this.state.provider && this.state.provider !== "Custom" ? this.state.provider : "Custom";
					const detectedLang = Utils.detectLanguage(nextSynced || nextUnsynced);
					const nextLyricsData = {
						synced: nextSynced,
						unsynced: nextUnsynced,
						karaoke: nextKaraoke,
						genius: null,
						provider: nextProvider,
						copyright: this.state.copyright || "",
						language: detectedLang,
						_manualSelected: true,
						updatedAt: Date.now(),
					};
					if (unified?.patchUserTrack) {
						await unified.patchUserTrack(trackUri, { lyrics: nextLyricsData, ...(meta ? { meta } : {}) });
					}
					if (typeof DBManager !== "undefined") {
						DBManager.set(trackUri, nextLyricsData).catch(() => {});
					}
					CACHE[trackUri] = { ...CACHE[trackUri], ...nextLyricsData };
				}

				this._dmResults = this._dmResults || {};
				this._dmResults[trackUri] = this._dmResults[trackUri] || {};
				const nextBase = nextSynced || nextUnsynced || [];

				const applyEditedMode = async (m, linesArr) => {
					if (unified?.setModeFullOverrides) {
						await unified.setModeFullOverrides(trackUri, m, targetLang, linesArr, meta);
					}
					this._dmResults[trackUri][m] = nextBase.map((line, i) => ({
						...line,
						originalText: line?.originalText || line?.text || "",
						text: linesArr[i] || line?.text || "",
						_userEdited: true,
					}));
				};

				if (m1Changed) {
					await applyEditedMode(mode1, payload.mode1Lines);
				} else if (origChanged && initialRows.length !== finalRows.length && mode1 && mode1 !== "none") {
					await unified?.clearModeOverrides?.(trackUri, mode1, targetLang);
					delete this._dmResults[trackUri][mode1];
					if (typeof this.resetTranslationCache === "function") {
						await this.resetTranslationCache(trackUri, [mode1]);
					}
				}

				if (m2Changed) {
					await applyEditedMode(mode2, payload.mode2Lines);
				} else if (origChanged && initialRows.length !== finalRows.length && mode2 && mode2 !== "none" && mode2 !== mode1) {
					await unified?.clearModeOverrides?.(trackUri, mode2, targetLang);
					delete this._dmResults[trackUri][mode2];
					if (typeof this.resetTranslationCache === "function") {
						await this.resetTranslationCache(trackUri, [mode2]);
					}
				}

				const finalM1 = mode1 && mode1 !== "none" ? this._dmResults[trackUri][mode1] : null;
				const finalM2 = mode2 && mode2 !== "none" && mode2 !== mode1 ? this._dmResults[trackUri][mode2] : null;
				const combined = TranslationUtils.optimizeTranslations(nextBase, finalM1, finalM2, false);
				const hasKaraoke = Boolean(nextKaraoke?.length || nextSynced?.some((l) => l?.words?.length));
				const nextExplicitMode = (!nextSynced && !hasKaraoke)
					? UNSYNCED
					: prevExplicitMode === SYNCED
						? SYNCED
						: prevExplicitMode === -1
							? -1
							: hasKaraoke
								? KARAOKE
								: SYNCED;
				const nextMode = (!nextSynced && !hasKaraoke)
					? UNSYNCED
					: nextExplicitMode === SYNCED
						? SYNCED
						: hasKaraoke
							? KARAOKE
							: SYNCED;
				this.state.explicitMode = nextExplicitMode;
				this.lastProcessedUri = null;

				this.setState({
					...(origChanged ? { synced: nextSynced, unsynced: nextUnsynced, karaoke: nextKaraoke, provider: nextProvider, isCached: true, mode: nextMode } : { mode: nextMode }),
					currentLyrics: Array.isArray(combined) ? combined : nextBase,
				});
				Spicetify.showNotification(`✓ ${getText("notifications.editSaved", {}, "Đã lưu chỉnh sửa vĩnh viễn")}`, false, 2000);
			},
			onReset: async (uri) => {
				if (unified?.patchUserTrack) {
					await unified.patchUserTrack(uri, { lyrics: null, translations: {}, phonetics: {} });
				}
				if (typeof DBManager !== "undefined") {
					await DBManager.delete(uri).catch(() => {});
				}
				delete CACHE[uri];
				if (this._dmResults) delete this._dmResults[uri];
				if (Spicetify.Player?.data?.item) {
					this.fetchLyrics(Spicetify.Player.data.item, -1, true);
				}
				Spicetify.showNotification(`✓ ${getText("notifications.trackEditsReset", {}, "Đã khôi phục bản gốc")}`, false, 2000);
			},
		});
	}

	processLyricsFromFile(event) {
		if (window.LyricsPlus?.TranslationCoordinator) {
			window.LyricsPlus.TranslationCoordinator.processLyricsFromFile(this, event);
		}
	}
	initMoustrap() {
		if (!this.mousetrap && Spicetify.Mousetrap) {
			this.mousetrap = new Spicetify.Mousetrap();
		}
	}

	componentDidMount() {
		this.onQueueChange = async ({ data: queue }) => {
			this._trackChangeTime = Date.now();
			if (this.state.preTranslateChip) {
				this.setState({ preTranslateChip: null });
			}
			if (window.LyricsPlus?.TranslationCoordinator) {
				window.LyricsPlus.TranslationCoordinator.pretranslatedUri = null;
			}
			this.state.explicitMode = this.state.lockMode;
			this.currentTrackUri = queue.current.uri;
			this.fetchLyrics(queue.current, this.state.explicitMode);
			this.viewPort.scrollTo(0, 0);
		};

		if (Spicetify.Player?.data?.item) {
			this.state.explicitMode = this.state.lockMode;
			this.currentTrackUri = Spicetify.Player.data.item.uri;
			this.fetchLyrics(Spicetify.Player.data.item, this.state.explicitMode);
			this.fetchVideoBackground(this.infoFromTrack(Spicetify.Player.data.item));
		}

		this.updateVisualOnConfigChange();
		Utils.addQueueListener(this.onQueueChange);

		// Auto-check for updates silently on startup
		setTimeout(() => {
			if (window.UpdateService?.checkForUpdates) {
				window.UpdateService.checkForUpdates(true);
			}
		}, 4000);

		// Silently warm AMLL index into memory / IndexedDB after startup
		setTimeout(() => {
			if (CONFIG.providers?.amll?.on && typeof ProviderAMLL !== "undefined") {
				ProviderAMLL.preloadIndex?.();
			}
		}, 1500);

		lyricContainerUpdate = () => {
			this.reRenderLyricsPage = !this.reRenderLyricsPage;
			this.updateVisualOnConfigChange();
			if (Spicetify.Player?.data?.item) {
				this.fetchVideoBackground(this.infoFromTrack(Spicetify.Player.data.item));
			}
			this.forceUpdate();

			if (this.currentMusixmatchLanguage !== CONFIG.visual["musixmatch-translation-language"]) {
				this.currentMusixmatchLanguage = CONFIG.visual["musixmatch-translation-language"];
				this.refreshMusixmatchTranslation();
			}
		};

		refreshMusixmatchTranslation = this.refreshMusixmatchTranslation.bind(this);

		reloadLyrics = () => {
			CACHE = {};
			this.updateVisualOnConfigChange();
			this.forceUpdate();
			this.fetchLyrics(Spicetify.Player.data.item, this.state.explicitMode, true);
		};

		this.viewPort =
			document.querySelector(".main-view-container .os-viewport") ??
			document.querySelector(".main-view-container__scroll-node") ??
			document.querySelector(".Root__main-view .os-viewport") ??
			document.querySelector(".Root__main-view .main-view-container__scroll-node");

		this.configButton = new Spicetify.Menu.Item("Lyrics Plus config", false, openConfig, "lyrics");
		this.configButton.register();

		this.onFontSizeChange = (event) => {
			if (!event.ctrlKey) return;
			const dir = event.deltaY < 0 ? 1 : -1;
			let temp = CONFIG.visual["font-size"] + dir * fontSizeLimit.step;
			if (temp < fontSizeLimit.min) {
				temp = fontSizeLimit.min;
			} else if (temp > fontSizeLimit.max) {
				temp = fontSizeLimit.max;
			}
			CONFIG.visual["font-size"] = temp;
			localStorage.setItem("lyrics-plus:visual:font-size", temp);
			lyricContainerUpdate();
		};

		this.toggleFullscreen = () => {
			const isEnabled = !this.state.isFullscreen;
			if (isEnabled) {
				document.body.append(this.fullscreenContainer);
				document.documentElement.requestFullscreen();
				this.mousetrap.bind("esc", this.toggleFullscreen);
			} else {
				this.fullscreenContainer.remove();
				document.exitFullscreen();
				this.mousetrap.unbind("esc");
			}

			this.setState({
				isFullscreen: isEnabled,
			}, () => {
				requestAnimationFrame(() => this._updateSplitLayoutState());
			});
		};
		this._onLayoutResize = () => {
			this._updateSplitLayoutState();
			clearTimeout(this._layoutTimer1);
			clearTimeout(this._layoutTimer2);
			this._layoutTimer1 = setTimeout(() => this._updateSplitLayoutState(), 100);
			this._layoutTimer2 = setTimeout(() => this._updateSplitLayoutState(), 320);
		};
		if (typeof ResizeObserver === "function") {
			this._layoutResizeObserver = new ResizeObserver(this._onLayoutResize);
			if (this.containerRef?.current) this._layoutResizeObserver.observe(this.containerRef.current);
			const mainView = document.querySelector(".Root__main-view");
			if (mainView) this._layoutResizeObserver.observe(mainView);
			const topContainer = document.querySelector(".Root__top-container");
			if (topContainer) this._layoutResizeObserver.observe(topContainer);
			const rightSidebar = document.querySelector(".Root__right-sidebar");
			if (rightSidebar) this._layoutResizeObserver.observe(rightSidebar);
		}
		if (typeof MutationObserver === "function") {
			this._layoutMutationObserver = new MutationObserver(this._onLayoutResize);
			const topContainer = document.querySelector(".Root__top-container");
			if (topContainer) {
				this._layoutMutationObserver.observe(topContainer, {
					attributes: true,
					attributeFilter: ["style", "class", "data-right-sidebar-hidden"],
				});
			}
			const rightSidebar = document.querySelector(".Root__right-sidebar");
			if (rightSidebar) {
				this._layoutMutationObserver.observe(rightSidebar, {
					attributes: true,
					childList: true,
					subtree: true,
					attributeFilter: ["style", "class", "aria-hidden", "inert"],
				});
			}
		}
		window.addEventListener("resize", this._onLayoutResize);
		requestAnimationFrame(() => this._updateSplitLayoutState());

		this.mousetrap.reset();
		this.mousetrap.bind(CONFIG.visual["fullscreen-key"], this.toggleFullscreen);
		window.addEventListener("fad-request", lyricContainerUpdate);

		this.pretranslateInterval = setInterval(() => {
			const isEnabled = CONFIG.visual["smart-pre-load"] ?? CONFIG.visual["pre-translation"] ?? true;
			if (Spicetify.Player?.data?.is_paused || !isEnabled) return;
			if (Date.now() - (this._trackChangeTime || 0) < 5000) return;
			const duration = Spicetify.Player.getDuration();
			const progress = Spicetify.Player.getProgress();
			if (duration >= 45000 && progress < 10000) return;
			const preTransTime = (Number(CONFIG.visual["smart-pre-load-time"] || CONFIG.visual["pre-translation-time"]) || 30) * 1000;
			if (duration > 0 && duration - progress < preTransTime) {
				if (window.LyricsPlus?.TranslationCoordinator) {
					window.LyricsPlus.TranslationCoordinator.tryPretranslateNext(this);
				}
			}
		}, 3000);
	}

	_isRightSidebarExpanded() {
		if (this.state?.isFullscreen || this.state?.isFADMode) return false;
		const topEl = document.querySelector(".Root__top-container");
		if (topEl?.getAttribute("data-right-sidebar-hidden") === "true") {
			return false;
		}
		const rightEl = document.querySelector(".Root__right-sidebar");
		if (!rightEl || rightEl.children.length === 0) return false;
		if (
			rightEl.querySelector(
				'[inert], .OwsIyGIUSADBO6hvtdEE, .pP41asBpzic1bRlrsDcs[aria-hidden="true"]'
			)
		) {
			return false;
		}
		const widthHolder = rightEl.querySelector('.oXO9_yYs6JyOwkBn8E4a, [style*="width"]');
		if (widthHolder?.style?.width && parseFloat(widthHolder.style.width) <= 80) {
			return false;
		}
		const cs = getComputedStyle(rightEl);
		if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity || "1") < 0.05) {
			return false;
		}
		const rect = rightEl.getBoundingClientRect();
		const vw = window.innerWidth || document.documentElement.clientWidth || 1920;
		const visibleWidth = Math.min(rect.width, Math.max(0, vw - rect.left));
		if (visibleWidth < 160 || rect.height < 160) {
			return false;
		}
		const mainView = document.querySelector(".Root__main-view");
		if (mainView) {
			const mainRect = mainView.getBoundingClientRect();
			if (mainRect.width > 0 && vw - mainRect.right < 160) {
				return false;
			}
		}
		return true;
	}

	_syncFadTransformOrigin() {
		const container = this.containerRef?.current;
		if (!container || !this.state?.isFADMode || typeof getComputedStyle !== "function") return;
		const sampleLine =
			container.querySelector(
				".lyrics-lyricsContainer-SyncedContent > .lyrics-lyricsContainer-LyricsLine:not(.lyrics-line-duet-primary):not(.lyrics-line-duet-opposite):not(.lyrics-line-duet-group):not(.lyrics-lyricsContainer-LyricsLine-paddingLine)"
			) || container.querySelector(".lyrics-lyricsContainer-LyricsLine");
		if (!sampleLine) return;
		const cs = getComputedStyle(sampleLine);
		const rawAlign = String(cs.textAlign || "").toLowerCase();
		let origin = "center center";
		if (rawAlign === "left" || rawAlign === "start" || rawAlign === "-webkit-left") {
			origin = `${cs.paddingLeft || "0px"} center`;
		} else if (rawAlign === "right" || rawAlign === "end" || rawAlign === "-webkit-right") {
			origin = `calc(100% - ${cs.paddingRight || "0px"}) center`;
		}
		if (container.style.getPropertyValue("--lyrics-transform-origin") !== origin) {
			container.style.setProperty("--lyrics-transform-origin", origin);
		}
	}

	_updateSplitLayoutState() {
		const container = this.containerRef?.current;
		const mainView = document.querySelector(".Root__main-view");
		const width = container?.clientWidth || mainView?.clientWidth || window.innerWidth || 0;
		const splitSetting = CONFIG.visual["split-artwork-layout"];
		const eligible = Boolean(
			!this.state.isFADMode &&
				(splitSetting === "always" ||
					(splitSetting !== "off" &&
						splitSetting !== false &&
						!this._isRightSidebarExpanded() &&
						width >= 560))
		);
		if (eligible !== this.state.splitEligible) {
			this.setState({ splitEligible: eligible });
		}
		this._syncFadTransformOrigin();
	}

	componentDidUpdate() {
		if (this.state?.isFADMode) {
			this._syncFadTransformOrigin();
		}
	}

	componentWillUnmount() {
		if (this.pretranslateInterval) {
			clearInterval(this.pretranslateInterval);
		}
		if (this._pretranslateChipTimeout) {
			clearTimeout(this._pretranslateChipTimeout);
		}
		clearTimeout(this._layoutTimer1);
		clearTimeout(this._layoutTimer2);
		this._layoutResizeObserver?.disconnect();
		this._layoutMutationObserver?.disconnect();
		if (this._onLayoutResize) {
			window.removeEventListener("resize", this._onLayoutResize);
		}
		window.lyricContainer = null;
		Utils.removeQueueListener(this.onQueueChange);
		this.configButton.deregister();
		this.mousetrap.reset();
		window.removeEventListener("fad-request", lyricContainerUpdate);
		refreshMusixmatchTranslation = null;
	}

	componentDidCatch(error, info) {
		this.setState({ error: `${error.message}\n${error.stack}` });
	}

	updateVisualOnConfigChange() {
		this.availableModes = CONFIG.modes.filter((_, id) => {
			return Object.values(CONFIG.providers).some((p) => p.on && p.modes.includes(id));
		});

		if (!CONFIG.visual.colorful) {
			this.styleVariables = {
				"--lyrics-color-active": CONFIG.visual["active-color"],
				"--lyrics-color-inactive": CONFIG.visual["inactive-color"],
				"--lyrics-color-background": CONFIG.visual["background-color"],
				"--lyrics-highlight-background": CONFIG.visual["highlight-color"],
				"--lyrics-background-noise": CONFIG.visual.noise ? "var(--background-noise)" : "unset",
			};
		}

		Utils.loadGoogleFont?.(CONFIG.visual["font-family"]);
		Utils.syncUiThemeVariables?.(CONFIG.visual);

		const fadLyricsContainer = this.state.isFADMode ? document.getElementById("fad-lyrics-plus-container") : null;
		const fadInlineAlign = this.state.isFADMode ? String(fadLyricsContainer?.style?.textAlign || "").trim().toLowerCase() : "";
		const effectiveAlignment = ["left", "center", "right"].includes(fadInlineAlign) ? fadInlineAlign : CONFIG.visual.alignment;

		this.styleVariables = {
			...this.styleVariables,
			"--lyrics-align-text": effectiveAlignment,
			"--lyrics-font-size": `${CONFIG.visual["font-size"]}px`,
			"--lyrics-font-family": Utils.computeLyricsFontFamily(CONFIG.visual["font-family"]),
			"--animation-tempo": this.state.tempo,
			...computeLineScaleVars(CONFIG.visual["active-line-scale"], effectiveAlignment),
		};

		this.mousetrap.reset();
		this.mousetrap.bind(CONFIG.visual["fullscreen-key"], this.toggleFullscreen);
		this._updateSplitLayoutState();
	}

	render() {
		if (this.state.error) {
			return react.createElement(
				"div",
				{
					style: {
						display: "flex",
						flexDirection: "column",
						justifyContent: "center",
						alignItems: "center",
						height: "100%",
						width: "100%",
						backgroundColor: "#2b1010",
						color: "#ff6b6b",
						padding: "30px",
						fontFamily: "monospace",
						whiteSpace: "pre-wrap",
						fontSize: "12px",
						overflowY: "auto",
						zIndex: 9999,
						position: "absolute",
						top: 0,
						left: 0,
					},
				},
				react.createElement("h2", { style: { marginBottom: "15px", color: "#ff8b8b" } }, "Lyrics Plus Error Caught:"),
				react.createElement("p", null, this.state.error),
				react.createElement(
					"button",
					{
						style: {
							marginTop: "20px",
							padding: "10px 20px",
							backgroundColor: "#ff6b6b",
							color: "white",
							border: "none",
							borderRadius: "5px",
							cursor: "pointer",
						},
						onClick: () => this.setState({ error: null }),
					},
					"Dismiss"
				)
			);
		}
		const fadLyricsContainer = document.getElementById("fad-lyrics-plus-container");
		this.state.isFADMode = !!fadLyricsContainer;

		const isVideoBgActive = Boolean(CONFIG.visual["video-background"] && window.VideoBackground && this.state.videoBackground?.video_id);
		const coverImageUrl =
			Spicetify.Player?.data?.item?.metadata?.image_xlarge_url ||
			Spicetify.Player?.data?.item?.metadata?.image_large_url ||
			this.currentTrackInfo?.image ||
			Spicetify.Player?.data?.item?.metadata?.image_url ||
			"";
		const isKawarpActive = Boolean(
			CONFIG.visual["kawarp-background"] &&
			!fadLyricsContainer &&
			!isVideoBgActive &&
			coverImageUrl &&
			window.KawarpBackground
		);

		const isTransparentBg = CONFIG.visual["transparent-background"] || isVideoBgActive || isKawarpActive;
		if (this.state.isFADMode) {
			// Text colors will be set by FAD extension
			this.styleVariables = {};
		} else if (isTransparentBg) {
			this.styleVariables = {
				"--lyrics-color-active": "white",
				"--lyrics-color-inactive": isKawarpActive ? "rgba(255, 255, 255, 0.44)" : "rgba(255, 255, 255, 0.4)",
				"--lyrics-color-background": "transparent",
				"--lyrics-highlight-background": "rgba(255, 255, 255, 0.12)",
				"--lyrics-background-noise": CONFIG.visual.noise && isKawarpActive ? "var(--background-noise)" : "none",
			};
		} else if (CONFIG.visual.colorful) {
			this.styleVariables = {
				"--lyrics-color-active": "white",
				"--lyrics-color-inactive": "rgba(255, 255, 255, 0.35)",
				"--lyrics-color-background": this.state.colors.background || "transparent",
				"--lyrics-highlight-background": this.state.colors.inactive,
				"--lyrics-background-noise": CONFIG.visual.noise ? "var(--background-noise)" : "unset",
			};
		} else {
			this.styleVariables = {
				"--lyrics-color-active": CONFIG.visual["active-color"],
				"--lyrics-color-inactive": CONFIG.visual["inactive-color"],
				"--lyrics-color-background": CONFIG.visual["background-color"] || "transparent",
				"--lyrics-highlight-background": CONFIG.visual["highlight-color"],
				"--lyrics-background-noise": CONFIG.visual.noise ? "var(--background-noise)" : "unset",
			};
		}

		const fadInlineAlign = this.state.isFADMode ? String(fadLyricsContainer?.style?.textAlign || "").trim().toLowerCase() : "";
		const effectiveAlignment = ["left", "center", "right"].includes(fadInlineAlign) ? fadInlineAlign : CONFIG.visual.alignment;

		this.styleVariables = {
			...this.styleVariables,
			"--lyrics-align-text": effectiveAlignment,
			"--lyrics-font-size": `${CONFIG.visual["font-size"]}px`,
			"--lyrics-font-family": Utils.computeLyricsFontFamily(CONFIG.visual["font-family"]),
			"--animation-tempo": this.state.tempo,
			...computeLineScaleVars(CONFIG.visual["active-line-scale"], effectiveAlignment),
		};

		let mode = -1;
		if (this.state.explicitMode !== -1) {
			mode = this.state.explicitMode;
		} else if (this.state.lockMode !== -1) {
			mode = this.state.lockMode;
		} else {
			// Auto switch
			if (this.state.karaoke) {
				mode = KARAOKE;
			} else if (this.state.synced) {
				mode = SYNCED;
			} else if (this.state.unsynced) {
				mode = UNSYNCED;
			} else if (this.state.genius) {
				mode = GENIUS;
			}
		}

		let activeItem;
		let showTranslationButton;

		this.lyricsSource(this.state, mode);
		const lang = this.provideLanguageCode(this.state.synced || this.state.unsynced || this.state.currentLyrics);
		const friendlyLanguage = lang && new Intl.DisplayNames(["en"], { type: "language" }).of(lang.split("-")[0])?.toLowerCase();
		const hasMusixmatchLanguages = Array.isArray(this.state.musixmatchAvailableTranslations) && this.state.musixmatchAvailableTranslations.length > 0;
		const hasTranslation = this.state.neteaseTranslation !== null || this.state.musixmatchTranslation !== null || hasMusixmatchLanguages;
		const hasPerformer = !!this.state.currentLyrics?.some((line) => line.performer);
		const showProviderCredit = CONFIG.visual["show-provider-credit"] !== false;

		if (mode !== -1) {
			showTranslationButton = mode === KARAOKE || mode === SYNCED || mode === UNSYNCED;

			if (mode === KARAOKE && this.state.karaoke) {
				activeItem = react.createElement(CONFIG.visual["synced-compact"] ? SyncedLyricsPage : SyncedExpandedLyricsPage, {
					isKara: true,
					trackUri: this.state.uri,
					lyrics: this.state.currentLyrics || this.state.karaoke,
					provider: this.state.provider,
					copyright: this.state.copyright,
					showProviderCredit,
					tempoBpm: this.state.tempoBpm,
					reRenderLyricsPage: this.reRenderLyricsPage,
					onOpenEditor: (idx) => this.openLyricsEditor(idx),
				});
			} else if (mode === SYNCED && this.state.synced) {
				activeItem = react.createElement(CONFIG.visual["synced-compact"] ? SyncedLyricsPage : SyncedExpandedLyricsPage, {
					isKara: Boolean(this.state.karaoke && this.state.explicitMode !== SYNCED),
					trackUri: this.state.uri,
					lyrics: this.state.currentLyrics,
					provider: this.state.provider,
					copyright: this.state.copyright,
					showProviderCredit,
					tempoBpm: this.state.tempoBpm,
					reRenderLyricsPage: this.reRenderLyricsPage,
					onOpenEditor: (idx) => this.openLyricsEditor(idx),
				});
			} else if (mode === UNSYNCED && this.state.unsynced) {
				activeItem = react.createElement(UnsyncedLyricsPage, {
					trackUri: this.state.uri,
					lyrics: this.state.currentLyrics,
					provider: this.state.provider,
					copyright: this.state.copyright,
					showProviderCredit,
					reRenderLyricsPage: this.reRenderLyricsPage,
					onOpenEditor: (idx) => this.openLyricsEditor(idx),
				});
			} else if (mode === GENIUS && this.state.genius) {
				activeItem = react.createElement(GeniusPage, {
					isSplitted: CONFIG.visual["dual-genius"],
					trackUri: this.state.uri,
					lyrics: this.state.genius,
					provider: this.state.provider,
					copyright: this.state.copyright,
					versions: this.state.versions,
					versionIndex: this.state.versionIndex,
					onVersionChange: this.onVersionChange.bind(this),
					lyrics2: this.state.genius2,
					versionIndex2: this.state.versionIndex2,
					onVersionChange2: this.onVersionChange2.bind(this),
					reRenderLyricsPage: this.reRenderLyricsPage,
				});
			}
		}

		const hasLyricsContent = Boolean(activeItem);

		if (!activeItem) {
			activeItem = react.createElement(
				"div",
				{
					className: "lyrics-lyricsContainer-LyricsUnavailablePage",
				},
				react.createElement(
					"span",
					{
						className: "lyrics-lyricsContainer-LyricsUnavailableMessage",
					},
					this.state.isLoading ? LoadingIcon : "(• _ • )"
				)
			);
		}

		this.state.mode = mode;

		const trackUriNow = this.state.uri;
		const translationStatusForTrack =
			this.state.translationStatus &&
			(!this.state.translationStatus.trackUri || this.state.translationStatus.trackUri === trackUriNow)
				? this.state.translationStatus
				: null;
		const translationIndicatorVisible =
			!!(this.state.isTranslating && this.state.translationIndicatorUri === trackUriNow);
		const hasReasoningText = !!(
			(this.state.reasoningStreams?.translation && this.state.reasoningStreams.translation.length > 0) ||
			(this.state.reasoningStreams?.phonetic && this.state.reasoningStreams.phonetic.length > 0)
		);

		const splitSetting = CONFIG.visual["split-artwork-layout"];
		const isSplitLayout = Boolean(
			(splitSetting === "always" || (splitSetting !== "off" && splitSetting !== false && this.state.splitEligible)) &&
			!this.state.isFADMode &&
			!(mode === GENIUS && CONFIG.visual["dual-genius"]) &&
			window.ArtworkPanel
		);
		const isSplitArtworkCentered = Boolean(isSplitLayout && !this.state.isLoading && !hasLyricsContent);

		const out = react.createElement(
			"div",
			{
				className: `lyrics-lyricsContainer-LyricsContainer${CONFIG.visual["fade-blur"] ? " blur-enabled" : ""}${
					fadLyricsContainer ? " fad-enabled" : ""
				}${isVideoBgActive ? " video-bg-active" : ""}${isKawarpActive ? " kawarp-bg-active" : ""}${
					isSplitLayout ? " is-split-layout" : ""
				}${isSplitArtworkCentered ? " is-split-artwork-centered" : ""}`,
				style: this.styleVariables,
				ref: (el) => {
					if (!el) return;
					if (this.containerRef.current !== el) {
						this.containerRef.current = el;
						this._layoutResizeObserver?.observe?.(el);
						requestAnimationFrame(() => this._updateSplitLayoutState());
					}
					el.onmousewheel = this.onFontSizeChange;
				},
			},
			react.createElement("div", {
				className: "lyrics-lyricsContainer-LyricsBackground",
			}),
			window.KawarpBackground &&
				react.createElement(window.KawarpBackground, {
					imageUrl: coverImageUrl,
					active: isKawarpActive,
					blurPasses: Number(CONFIG.visual["kawarp-blur"] ?? 27),
					brightness: Number(CONFIG.visual["kawarp-brightness"] ?? 50) / 100,
					warpIntensity: Number(CONFIG.visual["kawarp-warp-intensity"] ?? 80) / 100,
					animationSpeed: Number(CONFIG.visual["kawarp-animation-speed"] ?? 50) / 100,
					saturation: Number(CONFIG.visual["kawarp-saturation"] ?? 200) / 100,
					scale: Number(CONFIG.visual["kawarp-scale"] ?? 100) / 100,
					contrast: Number(CONFIG.visual["kawarp-contrast"] ?? 200) / 100,
					dithering: CONFIG.visual["kawarp-dithering"] !== false ? 0.0045 : 0,
				}),
			CONFIG.visual["video-background"] &&
				window.VideoBackground &&
				react.createElement(window.VideoBackground, {
					trackUri: trackUriNow,
					brightness: CONFIG.visual["video-background-dim"],
					blurAmount: CONFIG.visual["video-background-blur"],
					scale: CONFIG.visual["video-background-scale"],
					fullscreen: Boolean(
						CONFIG.visual["video-background-fullscreen"] ||
						this.state.isFullscreen ||
						this.state.isFADMode ||
						!!fadLyricsContainer ||
						!!document.fullscreenElement
					),
					videoInfo: this.state.videoBackground,
				}),
			isSplitLayout &&
				react.createElement(window.ArtworkPanel, {
					trackInfo: this.currentTrackInfo,
					isFullscreen: this.state.isFullscreen,
					controlsMode: CONFIG.visual["artwork-controls-mode"] || "auto",
				}),
			react.createElement(window.TranslationStatusOverlay, {
				isVisible: translationIndicatorVisible,
				status: translationStatusForTrack,
				hasReasoningText,
				onReasoningClick: this.toggleReasoning,
				isReasoningOpen: !!this.state.isReasoningVisible,
				preTranslateChip: this.state.preTranslateChip,
				currentUri: trackUriNow,
				preTranslateEnabled: !!(CONFIG.visual["smart-pre-load"] ?? CONFIG.visual["pre-translation"] ?? true),
			}),
			react.createElement(
				"div",
				{
					className: "lyrics-config-button-container",
				},
				showTranslationButton &&
					react.createElement(TranslationMenu, {
						friendlyLanguage,
						hasTranslation: {
							musixmatch: this.state.musixmatchTranslation !== null,
							netease: this.state.neteaseTranslation !== null,
						},
						musixmatchLanguages: this.state.musixmatchAvailableTranslations || [],
						musixmatchSelectedLanguage: this.state.musixmatchTranslationLanguage || CONFIG.visual["musixmatch-translation-language"],
					}),
				react.createElement(AdjustmentsMenu, { mode, hasPerformer }),
				// 2b. Split Artwork toggle button
				!this.state.isFADMode &&
					!(mode === GENIUS && CONFIG.visual["dual-genius"]) &&
					react.createElement(
						Spicetify.ReactComponent.TooltipWrapper,
						{
							label: isSplitLayout
								? getText("tooltips.hideArtwork", {}, "Hide Artwork")
								: getText("tooltips.showArtwork", {}, "Show Artwork"),
						},
						react.createElement(
							"button",
							{
								className: `lyrics-config-button${isSplitLayout ? " is-active" : ""}`,
								"aria-pressed": isSplitLayout,
								"aria-label": isSplitLayout
									? getText("tooltips.hideArtwork", {}, "Hide Artwork")
									: getText("tooltips.showArtwork", {}, "Show Artwork"),
								onClick: () => {
									const container = this.containerRef?.current;
									const mainView = document.querySelector(".Root__main-view");
									const width = container?.clientWidth || mainView?.clientWidth || window.innerWidth || 0;
									const autoWouldShow = !this._isRightSidebarExpanded() && width >= 560;
									const wantShow = !isSplitLayout;
									const nextVal = wantShow === autoWouldShow ? "auto" : (wantShow ? "always" : "off");
									CONFIG.visual["split-artwork-layout"] = nextVal;
									if (typeof ConfigUtils !== "undefined" && ConfigUtils.setPersisted) {
										ConfigUtils.setPersisted(`${APP_NAME}:visual:split-artwork-layout`, nextVal);
										ConfigUtils.setPersisted(`${APP_NAME}:visual:split-layout-mode`, nextVal);
									} else {
										localStorage.setItem(`${APP_NAME}:visual:split-artwork-layout`, nextVal);
										localStorage.setItem(`${APP_NAME}:visual:split-layout-mode`, nextVal);
									}
									lyricContainerUpdate?.();
								},
							},
							react.createElement("svg", {
								width: 16,
								height: 16,
								viewBox: "0 0 16 16",
								fill: "currentColor",
								dangerouslySetInnerHTML: {
									__html: isSplitLayout
										? '<rect x="1.5" y="2.5" width="13" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="3" y="4" width="4.5" height="8" rx="1" fill="currentColor"/><path d="M9.5 5.5h3.2M9.5 8h3.2M9.5 10.5h2.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'
										: '<rect x="1.5" y="2.5" width="13" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M6.2 3v10" stroke="currentColor" stroke-width="1.2"/><path d="M8.5 5.5h4M8.5 8h4M8.5 10.5h2.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
								},
							})
						)
					),
				// 3. Manual Lyrics Search button (All Providers)
				react.createElement(
					Spicetify.ReactComponent.TooltipWrapper,
					{
						label: getText("tooltips.manualSearch", {}, "Manual Lyrics Search"),
					},
					react.createElement(
						"button",
						{
							className: "lyrics-config-button",
							onClick: () => {
								const modalOpener = (typeof ManualSearchModal?.open === "function")
									? ManualSearchModal.open
									: (typeof ProviderNetease?.openManualSearchModal === "function" ? ProviderNetease.openManualSearchModal : null);

								if (modalOpener) {
									modalOpener((selectedLyrics) => {
										if (selectedLyrics) {
											selectedLyrics = this._ensureKaraokeSynced(selectedLyrics);
											// 1. Reset TranslationCoordinator cache so stale translations from previous provider aren't misaligned
											if (typeof this.resetTranslationCache === "function") {
												this.resetTranslationCache(selectedLyrics.uri);
											}
											if (CACHE[selectedLyrics.uri]) {
												const resetKeys = ["romaji", "furigana", "hiragana", "katakana", "hangul", "romaja", "cn", "hk", "tw", "musixmatchTranslation", "musixmatchTranslationLanguage", "neteaseTranslation"];
												for (const k of resetKeys) {
													delete CACHE[selectedLyrics.uri][k];
												}
											}
											CACHE[selectedLyrics.uri] = {
												...CACHE[selectedLyrics.uri],
												...selectedLyrics
											};
											// 2. Persist manual selection permanently in UnifiedDB (user_tracks) + DBManager (lyrics-cache)
											if (selectedLyrics.uri) {
												const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
												const meta = this.currentTrackInfo ? { title: this.currentTrackInfo.title, artist: this.currentTrackInfo.artist } : null;
												if (unified?.patchUserTrack) {
													unified.patchUserTrack(selectedLyrics.uri, {
														lyrics: { ...selectedLyrics, _manualSelected: true, updatedAt: Date.now() },
														...(meta ? { meta } : {}),
													}).catch((e) => console.warn("[Lyrics+] Failed to save manual selection to UnifiedDB:", e));
												}
												if (typeof DBManager !== "undefined") {
													DBManager.set(selectedLyrics.uri, selectedLyrics).catch((e) => console.warn("[Lyrics+] Failed to save manual selection to DBManager:", e));
												}
											}
											let finalMode = -1;
											if (selectedLyrics.karaoke) {
												finalMode = KARAOKE;
											} else if (selectedLyrics.synced) {
												finalMode = SYNCED;
											} else if (selectedLyrics.unsynced) {
												finalMode = UNSYNCED;
											} else if (selectedLyrics.genius) {
												finalMode = GENIUS;
											}
											this.state.explicitMode = selectedLyrics.karaoke ? -1 : finalMode;
											const newCurrentLyrics = selectedLyrics.synced || selectedLyrics.karaoke || selectedLyrics.unsynced || selectedLyrics.genius || null;
											const detectedLanguage = Array.isArray(newCurrentLyrics) ? Utils.detectLanguage(newCurrentLyrics) : null;
											this.setState({
												...emptyState,
												...selectedLyrics,
												currentLyrics: newCurrentLyrics,
												language: detectedLanguage,
												romaji: null,
												furigana: null,
												hiragana: null,
												katakana: null,
												hangul: null,
												romaja: null,
												cn: null,
												hk: null,
												tw: null,
												musixmatchTranslation: null,
												musixmatchTranslationLanguage: null,
												neteaseTranslation: selectedLyrics.neteaseTranslation ?? null,
												mode: finalMode,
												isLoading: false,
												isCached: this.lyricsSaved(selectedLyrics.uri),
											});
										}
									});
								}
							},
						},
						react.createElement("svg", {
							width: 16,
							height: 16,
							viewBox: "0 0 16 16",
							fill: "currentColor",
							dangerouslySetInnerHTML: {
								__html: Spicetify.SVGIcons["search"] || '<path d="M7 2a5 5 0 1 0 0 10A5 5 0 0 0 7 2zM1 7a6 6 0 1 1 10.89 3.476l3.817 3.817a.75.75 0 0 1-1.06 1.06l-3.817-3.817A6 6 0 0 1 1 7z"/>',
							},
						})
					)
				),
				// 4. Video Background Settings Button (▶)
				CONFIG.visual["video-background"] &&
					react.createElement(
						Spicetify.ReactComponent.TooltipWrapper,
						{ label: getText("tooltips.videoSettings", {}, "Video Settings") },
						react.createElement(
							"button",
							{
								className: "lyrics-config-button",
								onClick: () => {
									this.openVideoSettingsModal();
								},
							},
							react.createElement("svg", {
								width: 16,
								height: 16,
								viewBox: "0 0 16 16",
								fill: "currentColor",
								dangerouslySetInnerHTML: {
									__html: '<path d="M14.5 13.5h-13A.5.5 0 011 13V3a.5.5 0 01.5-.5h13a.5.5 0 01.5.5v10a.5.5 0 01-.5.5zM2 12h12V4H2v8z"/><path d="M6 6l4 2-4 2V6z"/>',
								},
							})
						)
					),
				// 5. Cache lyrics button (↓)
				react.createElement(
					Spicetify.ReactComponent.TooltipWrapper,
					{
						label: this.state.isCached ? "Lyrics cached" : "Cache lyrics",
					},
					react.createElement(
						"button",
						{
							className: "lyrics-config-button",
							onClick: () => {
								const { synced, unsynced, karaoke, genius } = this.state;
								if (!synced && !unsynced && !karaoke && !genius) {
									Spicetify.showNotification("No lyrics to cache", true);
									return;
								}

								if (this.state.isCached) {
									this.deleteLocalLyrics(this.currentTrackUri);
									Spicetify.showNotification("Delete lyrics cache");
								} else {
									this.saveLocalLyrics(this.currentTrackUri, { synced, unsynced, karaoke, genius });
									Spicetify.showNotification("Lyrics cached");
								}
							},
						},
						react.createElement("svg", {
							width: 16,
							height: 16,
							viewBox: "0 0 16 16",
							fill: "currentColor",
							dangerouslySetInnerHTML: {
								__html: Spicetify.SVGIcons[this.state.isCached ? "downloaded" : "download"],
							},
						})
					)
				),
				// 6. Load lyrics from file button (+)
				react.createElement(
					Spicetify.ReactComponent.TooltipWrapper,
					{
						label: "Load lyrics from file",
					},
					react.createElement(
						"button",
						{
							className: "lyrics-config-button",
							onClick: () => {
								document.getElementById("lyrics-file-input").click();
							},
						},
						react.createElement("input", {
							type: "file",
							id: "lyrics-file-input",
							accept: ".lrc,.txt",
							onChange: this.processLyricsFromFile.bind(this),
							style: {
								display: "none",
							},
						}),
						react.createElement("svg", {
							width: 16,
							height: 16,
							viewBox: "0 0 16 16",
							fill: "currentColor",
							dangerouslySetInnerHTML: {
								__html: Spicetify.SVGIcons["plus-alt"],
							},
						})
					)
				),
				// 7. Reload translation / phonetics button
				(this.state.synced || this.state.unsynced || this.state.genius) &&
					(() => {
						const modeKey = friendlyLanguage || "gemini";
						const mode1 = CONFIG.visual[`translation-mode:${modeKey}`];
						const mode2 = CONFIG.visual[`translation-mode-2:${modeKey}`];
						const isMode1Active = mode1 && mode1 !== "none";
						const isMode2Active = mode2 && mode2 !== "none";

						const getModeName = (mode) => {
							if (window.LyricsPlus?.getDisplayModeOptionLabel) {
								return window.LyricsPlus.getDisplayModeOptionLabel(mode, friendlyLanguage);
							}
							if (!mode || mode === "none") return "";
							if (mode === "gemini_vi") {
								const targetLang = CONFIG.visual["translate:target-language"] || "vi";
								const Prompts = (window.LyricsPlus && window.LyricsPlus.Prompts) || window.Prompts || {};
								const langObj = Prompts.getLanguage ? Prompts.getLanguage(targetLang) : null;
								const targetLangName = langObj ? (langObj.name || langObj.label) : (targetLang === "vi" ? "Tiếng Việt" : "Vietnamese");
								return `${targetLangName} (AI)`;
							}
							if (mode === "gemini_furigana") return getText("contextMenu.geminiModes.furigana", {}, "Furigana (AI)");
							if (mode === "gemini_romaji") return getText("contextMenu.geminiModes.romaji", {}, "Romaji, Romaja, Pinyin (AI)");
							return mode.charAt(0).toUpperCase() + mode.slice(1);
						};

						const reloadIconHtml =
							Spicetify.SVGIcons["refresh"] ||
							Spicetify.SVGIcons["sync"] ||
							'<path d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z"/><path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z"/>';

						const createButton = (onClick) =>
							react.createElement(
								"button",
								{
									className: "lyrics-config-button",
									onClick,
								},
								react.createElement("svg", {
									width: 16,
									height: 16,
									viewBox: "0 0 16 16",
									fill: "currentColor",
									dangerouslySetInnerHTML: {
										__html: reloadIconHtml,
									},
								})
							);

						if (isMode1Active && isMode2Active && mode1 !== mode2) {
							const name1 = getModeName(mode1);
							const name2 = getModeName(mode2);
							return react.createElement(
								Spicetify.ReactComponent.TooltipWrapper,
								{
									label: getText("tooltips.resetCache", {}, "Làm mới lời dịch / phiên âm"),
								},
								react.createElement(
									"div",
									{
										style: { display: "inline-flex" },
									},
									react.createElement(
										Spicetify.ReactComponent.ContextMenu,
										{
											menu: react.createElement(
												Spicetify.ReactComponent.Menu,
												{},
												react.createElement(
													Spicetify.ReactComponent.MenuItem,
													{
														onClick: () => {
															this.resetTranslationCache(this.currentTrackUri, [mode1]);
														},
													},
													getText("tooltips.reloadMode", { mode: name1 }, `Làm mới ${name1}`)
												),
												react.createElement(
													Spicetify.ReactComponent.MenuItem,
													{
														onClick: () => {
															this.resetTranslationCache(this.currentTrackUri, [mode2]);
														},
													},
													getText("tooltips.reloadMode", { mode: name2 }, `Làm mới ${name2}`)
												),
												react.createElement(
													Spicetify.ReactComponent.MenuItem,
													{
														onClick: () => {
															this.resetTranslationCache(this.currentTrackUri, [mode1, mode2]);
														},
													},
													getText("tooltips.reloadAll", {}, "Làm mới cả hai")
												)
											),
											trigger: "click",
											action: "toggle",
										},
										createButton(undefined)
									)
								)
							);
						}

						const singleMode = isMode1Active ? mode1 : (isMode2Active ? mode2 : null);
						const label = singleMode
							? getText("tooltips.reloadMode", { mode: getModeName(singleMode) }, `Làm mới ${getModeName(singleMode)}`)
							: getText("tooltips.resetCache", {}, "Làm mới lời dịch / phiên âm");

						return react.createElement(
							Spicetify.ReactComponent.TooltipWrapper,
							{
								label,
							},
							createButton(() => {
								this.resetTranslationCache(this.currentTrackUri, singleMode ? [singleMode] : null);
							})
						);
					})(),
				// 7b. Edit Lyrics & Translation Studio button
				(this.state.synced || this.state.unsynced) &&
					react.createElement(
						Spicetify.ReactComponent.TooltipWrapper,
						{ label: getText("tooltips.editLyrics", {}, "Edit Lyrics & Translation") },
						react.createElement(
							"button",
							{
								className: "lyrics-config-button",
								onClick: () => this.openLyricsEditor(null),
							},
							react.createElement("svg", {
								width: 16,
								height: 16,
								viewBox: "0 0 16 16",
								fill: "currentColor",
								dangerouslySetInnerHTML: {
									__html: '<path d="M11.013 1.427a1.75 1.75 0 0 1 2.474 0l1.086 1.086a1.75 1.75 0 0 1 0 2.474l-8.61 8.61c-.21.21-.47.364-.756.445l-3.251.93a.75.75 0 0 1-.927-.928l.929-3.25a1.75 1.75 0 0 1 .445-.758l8.61-8.61zm1.414 1.06a.25.25 0 0 0-.354 0L10.811 3.75l1.439 1.44 1.263-1.263a.25.25 0 0 0 0-.354l-1.086-1.086zM11.189 6.25 9.75 4.81l-6.286 6.287a.25.25 0 0 0-.064.108l-.558 1.953 1.953-.558a.25.25 0 0 0 .108-.064l6.286-6.286z"/>',
								},
							})
						)
					),
				// 8. Open Settings modal button (⚙)
				react.createElement(
					Spicetify.ReactComponent.TooltipWrapper,
					{
						label: getText("tooltips.openSettings", {}, "Open Settings"),
					},
					react.createElement(
						"button",
						{
							className: "lyrics-config-button",
							onClick: () => {
								openConfig();
							},
						},
						react.createElement("svg", {
							width: 16,
							height: 16,
							viewBox: "0 0 16 16",
							fill: "currentColor",
							dangerouslySetInnerHTML: {
								__html:
									Spicetify.SVGIcons["settings"] ||
									Spicetify.SVGIcons["preferences"] ||
									'<path d="M8 4.754a3.246 3.246 0 1 0 0 6.492 3.246 3.246 0 0 0 0-6.492zM5.754 8a2.246 2.246 0 1 1 4.492 0 2.246 2.246 0 0 1-4.492 0z"/><path d="M9.796 1.343c-.527-1.79-3.065-1.79-3.592 0l-.094.319a.873.873 0 0 1-1.255.52l-.292-.16c-1.64-.892-3.433.902-2.54 2.541l.159.292a.873.873 0 0 1-.52 1.255l-.319.094c-1.79.527-1.79 3.065 0 3.592l.319.094a.873.873 0 0 1 .52 1.255l-.16.292c-.892 1.64.901 3.434 2.541 2.54l.292-.159a.873.873 0 0 1 1.255.52l.094.319c.527 1.79 3.065 1.79 3.592 0l.094-.319a.873.873 0 0 1 1.255-.52l.292.16c1.64.893 3.434-.902 2.54-2.541l-.159-.292a.873.873 0 0 1 .52-1.255l.319-.094c1.79-.527 1.79-3.065 0-3.592l-.319-.094a.873.873 0 0 1-.52-1.255l.16-.292c.893-1.64-.902-3.433-2.541-2.54l-.292.159a.873.873 0 0 1-1.255-.52l-.094-.319zm-2.633.283c.246-.835 1.428-.835 1.674 0l.094.319a1.873 1.873 0 0 0 2.693 1.115l.291-.16c.764-.415 1.6.42 1.184 1.185l-.159.292a1.873 1.873 0 0 0 1.116 2.692l.318.094c.835.246.835 1.428 0 1.674l-.319.094a1.873 1.873 0 0 0-1.115 2.693l.16.291c.415.764-.42 1.6-1.185 1.184l-.291-.159a1.873 1.873 0 0 0-2.693 1.116l-.094.318c-.246.835-1.428.835-1.674 0l-.094-.319a1.873 1.873 0 0 0-2.692-1.115l-.292.16c-.764.415-1.6-.42-1.184-1.185l.159-.291A1.873 1.873 0 0 0 1.945 8.93l-.319-.094c-.835-.246-.835-1.428 0-1.674l.319-.094A1.873 1.873 0 0 0 3.06 4.377l-.16-.292c-.415-.764.42-1.6 1.185-1.184l.292.159a1.873 1.873 0 0 0 2.692-1.115l.094-.319z"/>',
								},
							})
						)
					)
			),
			activeItem,
			typeof window.ReasoningWindow === "function" &&
				react.createElement(window.ReasoningWindow, {
					open: !!this.state.isReasoningVisible,
					streams: this.state.reasoningStreams || {},
					activeTab: this.state.reasoningActiveTab,
					onTabChange: (tab) => this.setState({ reasoningActiveTab: tab }),
					isStreaming: !!this.state.isTranslating,
					onClose: this.toggleReasoning,
				})
		);

		if (this.state.isFullscreen) return Spicetify.ReactDOM.createPortal(out, this.fullscreenContainer);
		if (fadLyricsContainer) return Spicetify.ReactDOM.createPortal(out, fadLyricsContainer);
		return out;
	}
}
