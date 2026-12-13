const OptionsMenuItemIcon = react.createElement(
	"svg",
	{
		width: 16,
		height: 16,
		viewBox: "0 0 16 16",
		fill: "currentColor",
	},
	react.createElement("path", {
		d: "M13.985 2.383L5.127 12.754 1.388 8.375l-.658.77 4.397 5.149 9.618-11.262z",
	})
);

// Optimized OptionsMenuItem with better performance
const OptionsMenuItem = react.memo(({ onSelect, value, isSelected }) => {
	const menuItemProps = useMemo(() => ({
		onClick: onSelect,
		icon: isSelected ? OptionsMenuItemIcon : null,
		trailingIcon: isSelected ? OptionsMenuItemIcon : null,
	}), [onSelect, isSelected]);

	return react.createElement(
		Spicetify.ReactComponent.MenuItem,
		menuItemProps,
		value
	);
});

const OptionsMenu = react.memo(({ options, onSelect, selected, defaultValue, bold = false }) => {
	/**
	 * <Spicetify.ReactComponent.ContextMenu
	 *      menu = { options.map(a => <OptionsMenuItem>) }
	 * >
	 *      <button>
	 *          <span> {select.value} </span>
	 *          <svg> arrow icon </svg>
	 *      </button>
	 * </Spicetify.ReactComponent.ContextMenu>
	 */
	const menuRef = react.useRef(null);
	return react.createElement(
		Spicetify.ReactComponent.ContextMenu,
		{
			menu: react.createElement(
				Spicetify.ReactComponent.Menu,
				{},
				options.map(({ key, value }) =>
					react.createElement(OptionsMenuItem, {
						value,
						onSelect: () => {
							onSelect(key);
							// Close menu on item click
							menuRef.current?.click();
						},
						isSelected: selected?.key === key,
					})
				)
			),
			trigger: "click",
			action: "toggle",
			renderInline: false,
		},
		react.createElement(
			"button",
			{
				className: "optionsMenu-dropBox",
				ref: menuRef,
			},
			react.createElement(
				"span",
				{
					className: bold ? "main-type-mestoBold" : "main-type-mesto",
				},
				selected?.value || defaultValue
			),
			react.createElement(
				"svg",
				{
					height: "16",
					width: "16",
					fill: "currentColor",
					viewBox: "0 0 16 16",
				},
				react.createElement("path", {
					d: "M3 6l5 5.794L13 6z",
				})
			)
		)
	);
});

const ICONS = {
	provider: `<circle cx="8" cy="8" r="2.3"/><path d="M8 1.8v1.7M8 12.5v1.7M1.8 8h1.7M12.5 8h1.7M3.6 3.6l1.2 1.2M11.2 11.2l1.2 1.2M12.4 3.6l-1.2 1.2M4.8 11.2l-1.2 1.2"/>`,
	display: `<rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M2 8h12"/>`,
	mode: `<rect x="2" y="3" width="12" height="3.5" rx="1"/><path d="M2 9.5h8.5M2 12.5h5.5"/>`,
	mode2: `<path d="M2 3.5h8.5M2 6.5h5.5"/><rect x="2" y="9.5" width="12" height="3.5" rx="1"/>`,
	language: `<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2a8.2 8.2 0 0 1 2.2 6A8.2 8.2 0 0 1 8 14a8.2 8.2 0 0 1-2.2-6A8.2 8.2 0 0 1 8 2z"/>`,
	style: `<path d="M8 2l1.3 3.9L13.2 7.2 9.3 8.5 8 12.4 6.7 8.5 2.8 7.2 6.7 5.9Z"/><path d="M12.8 11.5v2.2M11.7 12.6h2.2"/>`,
	pronoun: `<circle cx="8" cy="5.2" r="2.4"/><path d="M3.2 13.5a4.8 4.8 0 0 1 9.6 0"/>`,
};

const SettingRowDescription = ({ icon, text }) => {
	return react.createElement(
		"div",
		{ className: "setting-row-with-icon" },
		react.createElement("svg", {
			width: 16,
			height: 16,
			viewBox: "0 0 16 16",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: 1.4,
			strokeLinecap: "round",
			strokeLinejoin: "round",
			className: "lp-setting-icon",
			"aria-hidden": "true",
			dangerouslySetInnerHTML: { __html: icon },
		}),
		react.createElement("span", null, text)
	);
};


// Helper: open a compact options modal using existing settings styles
function openOptionsModal(title, items, onChange, eventType = null) {
	if (typeof Utils !== "undefined" && Utils.syncUiThemeVariables) {
		Utils.syncUiThemeVariables(CONFIG.visual);
	}
	const container = react.createElement(
		"div",
		{
			id: `${APP_NAME}-config-container`,
			className: "lp-config-shell lp-config-shell--compact",
		},
		react.createElement(OptionList, Object.assign({ items, onChange }, eventType ? { type: eventType } : {}))
	);

	Spicetify.PopupModal.display({ title, content: container, isLarge: true });
}

// Debounce handle for adjustments modal
let adjustmentsDebounceTimeout = null;

// Define static options outside component to avoid recreation
const getStaticOptions = () => {
	const targetLang = CONFIG.visual["translate:target-language"] || "vi";
	const Prompts = (window.LyricsPlus && window.LyricsPlus.Prompts) || window.Prompts || {};
	const langObj = Prompts.getLanguage ? Prompts.getLanguage(targetLang) : null;
	const targetLangName = langObj ? langObj.name : "Vietnamese";

	return {
		translationDisplay: {
			replace: getText("contextMenu.translationDisplay.replace", {}, "Replace original"),
			below: getText("contextMenu.translationDisplay.below", {}, "Below original"),
		},
		language: {
			off: getText("contextMenu.language.off", {}, "Off"),
			"zh-hans": getText("contextMenu.language.zhHans", {}, "Chinese (Simplified)"),
			"zh-hant": getText("contextMenu.language.zhHant", {}, "Chinese (Traditional)"),
			ja: getText("contextMenu.language.ja", {}, "Japanese"),
			ko: getText("contextMenu.language.ko", {}, "Korean"),
		},
		modeBase: {
			none: getText("contextMenu.modeBase.none", {}, "None"),
		},
		geminiModes: {
			gemini_vi: `${targetLangName} (AI)`,
			gemini_romaji: getText("contextMenu.geminiModes.romaji", {}, "Romaji, Romaja, Pinyin (AI)"),
			gemini_furigana: getText("contextMenu.geminiModes.furigana", {}, "Furigana (AI)"),
		},
		languageModes: {
			japanese: {
				furigana: "Furigana",
				romaji: "Romaji",
				hiragana: "Hiragana",
				katakana: "Katakana",
			},
			korean: {
				romaja: "Romaja",
			},
			chinese: {
				cn: "Simplified Chinese",
				hk: "Traditional Chinese (Hong Kong)",
				tw: "Traditional Chinese (Taiwan)",
				pinyin: "Pinyin",
			}
		}
	};
};

const getDisplayModeOptionLabel = (mode, friendlyLanguage) => {
	if (!mode || mode === "none") return "";
	const STATIC_OPTIONS = getStaticOptions();
	if (STATIC_OPTIONS.geminiModes[mode]) {
		return STATIC_OPTIONS.geminiModes[mode];
	}
	if (friendlyLanguage && STATIC_OPTIONS.languageModes[friendlyLanguage]?.[mode]) {
		return `${STATIC_OPTIONS.languageModes[friendlyLanguage][mode]} (Local)`;
	}
	return mode.charAt(0).toUpperCase() + mode.slice(1);
};

if (window.LyricsPlus) {
	window.LyricsPlus.getDisplayModeOptionLabel = getDisplayModeOptionLabel;
}

const getTargetLanguageOptions = () => {
	const Prompts = (window.LyricsPlus && window.LyricsPlus.Prompts) || window.Prompts || {};
	const langs = Prompts.languages || {};
	const options = {};
	for (const code of Object.keys(langs)) {
		options[code] = langs[code].label || langs[code].name || code;
	}
	return Object.keys(options).length > 0 ? options : {
		vi: "Tiếng Việt (Vietnamese)",
		en: "English",
		ja: "日本語 (Japanese)",
		ko: "한국어 (Korean)",
		zh: "中文 (Chinese)",
		uk: "Українська (Ukrainian)",
		es: "Español (Spanish)",
		id: "Bahasa Indonesia (Indonesian)",
		th: "ภาษาไทย (Thai)"
	};
};

// Dynamic options for Gemini, using localized strings
const getGeminiStyleOptions = () => ({
	"smart_adaptive": getText("contextMenu.styles.smart_adaptive", {}, "Smart Adaptive (Recommended)"),
	"poetic_standard": getText("contextMenu.styles.poetic_standard", {}, "Poetic & Romantic"),
	"youth_story": getText("contextMenu.styles.youth_story", {}, "Youthful & Narrative (Anime/Indie)"),
	"street_bold": getText("contextMenu.styles.street_bold", {}, "Bold & Street (Rap/Rock)"),
	"vintage_classic": getText("contextMenu.styles.vintage_classic", {}, "Vintage & Classic (Classic songs)"),
	"literal_study": getText("contextMenu.styles.literal_study", {}, "Literal (Language learning)")
});

const getGeminiPronounOptions = () => ({
	"default": getText("contextMenu.pronouns.default", {}, "Auto (Based on content)"),
	"anh_em": getText("contextMenu.pronouns.anh_em", {}, "Anh - Em"),
	"em_anh": getText("contextMenu.pronouns.em_anh", {}, "Em - Anh"),
	"to_cau": getText("contextMenu.pronouns.to_cau", {}, "Tớ - Cậu"),
	"minh_ban": getText("contextMenu.pronouns.minh_ban", {}, "Tôi - Cậu"),
	"toi_ban": getText("contextMenu.pronouns.toi_ban", {}, "Tôi - Bạn"),
	"toi_em": getText("contextMenu.pronouns.toi_em", {}, "Tôi - Em"),
	"ta_nguoi": getText("contextMenu.pronouns.ta_nguoi", {}, "Ta - Người"),
	"tao_may": getText("contextMenu.pronouns.tao_may", {}, "Tao - Mày")
});

const TranslationMenu = react.memo(({ friendlyLanguage, hasTranslation }) => {
	const items = useMemo(() => {
		const STATIC_OPTIONS = getStaticOptions();
		const translationDisplayOptions = STATIC_OPTIONS.translationDisplay;
		const targetLang = CONFIG.visual["translate:target-language"] || "vi";
		const Prompts = (window.LyricsPlus && window.LyricsPlus.Prompts) || window.Prompts || {};
		const currentLangModule = Prompts.getLanguage ? Prompts.getLanguage(targetLang) : null;
		const hasPronouns = currentLangModule ? !!currentLangModule.hasPronouns : (targetLang === "vi");

		// Build combined display mode options: AI modes + Local modes (if available for language)
		const combinedOptions = { ...STATIC_OPTIONS.geminiModes };
		if (friendlyLanguage === "japanese") {
			const localModes = STATIC_OPTIONS.languageModes[friendlyLanguage];
			if (localModes) {
				Object.keys(localModes).forEach(key => {
					combinedOptions[key] = `${localModes[key]} (Local)`;
				});
			}
		} else if (friendlyLanguage === "chinese" || friendlyLanguage === "korean") {
			delete combinedOptions.gemini_furigana;
			const localModes = STATIC_OPTIONS.languageModes[friendlyLanguage];
			if (localModes) {
				Object.keys(localModes).forEach(key => {
					combinedOptions[key] = `${localModes[key]} (Local)`;
				});
			}
		} else {
			// For English / Latin / non-CJK languages: Furigana and Romaji are irrelevant
			delete combinedOptions.gemini_furigana;
			delete combinedOptions.gemini_romaji;
		}

		const displayModeKey = friendlyLanguage ? `translation-mode:${friendlyLanguage}` : "translation-mode:gemini";
		const displayModeKey2 = friendlyLanguage ? `translation-mode-2:${friendlyLanguage}` : "translation-mode-2:gemini";

		// Option 2 Layout: Display Mode 1 & 2 -> Display Position -> Target Language -> Style -> Pronouns
		const baseItems = [
			{
				desc: react.createElement(SettingRowDescription, { icon: ICONS.mode, text: getText("contextMenu.displayMode") }),
				key: displayModeKey,
				type: ConfigSelection,
				options: { none: "None", ...combinedOptions },
				renderInline: true,
			},
			{
				desc: react.createElement(SettingRowDescription, { icon: ICONS.mode2, text: getText("contextMenu.displayMode2") }),
				key: displayModeKey2,
				type: ConfigSelection,
				options: { none: "None", ...combinedOptions },
				renderInline: true,
			},
			{
				desc: react.createElement(SettingRowDescription, { icon: ICONS.display, text: getText("contextMenu.display") }),
				key: "translate:display-mode",
				type: ConfigSelection,
				options: translationDisplayOptions,
				renderInline: true,
			},
			{
				desc: react.createElement(SettingRowDescription, { icon: ICONS.language, text: getText("contextMenu.targetLanguage", {}, "Target Language") }),
				key: "translate:target-language",
				type: ConfigSelection,
				options: getTargetLanguageOptions(),
				renderInline: true,
			},
			{
				desc: react.createElement(SettingRowDescription, { icon: ICONS.style, text: getText("contextMenu.style") }),
				key: "translate:translation-style",
				type: ConfigSelection,
				options: getGeminiStyleOptions(),
				renderInline: true,
			},
		];

		// Conditionally add Pronoun Mode only if the selected target language supports pronouns (e.g. Vietnamese)
		if (hasPronouns) {
			baseItems.push({
				desc: react.createElement(SettingRowDescription, { icon: ICONS.pronoun, text: getText("contextMenu.pronoun") }),
				key: "translate:pronoun-mode",
				type: ConfigSelection,
				options: getGeminiPronounOptions(),
				renderInline: true,
			});
		}

		return baseItems;
	}, [friendlyLanguage, CONFIG.visual["translate:target-language"], CONFIG.visual["ui-language"]]);

	// Re-dispatch dynamic items so an open modal can update its OptionList
	useEffect(() => {
		const event = new CustomEvent("lyrics-plus", {
			detail: { type: "translation-menu", items },
		});
		document.dispatchEvent(event);
	}, [items, friendlyLanguage, CONFIG.visual["translate:target-language"], CONFIG.visual["ui-language"]]);

	// Open modal on click instead of ContextMenu to avoid xpui hook errors
	const open = () => {
		openOptionsModal(getText("contextMenu.conversions"), items, (name, value) => {
			// Skip processing for info-only items
			if (name === "language-info") {
				return;
			}

			CONFIG.visual[name] = value;
			if (name === "translate:pronoun-mode") {
				const currentUri = window.lyricContainer?.currentTrackUri || Spicetify.Player?.data?.item?.uri;
				const TrackSettings = window.LyricsPlus?.TrackSettings || window.TrackSettings;
				if (currentUri && TrackSettings) {
					TrackSettings.setPronoun(currentUri, value);
				}
			} else {
				if (typeof ConfigUtils !== "undefined" && ConfigUtils.setPersisted) {
				ConfigUtils.setPersisted(`${APP_NAME}:visual:${name}`, value);
			} else {
				localStorage.setItem(`${APP_NAME}:visual:${name}`, value);
			}
			}

			// Force re-detection of language when language override changes
			if (name === "translate:detect-language-override" && window.lyricContainer) {
				// Clear cached language to force re-detection
				window.lyricContainer.setState({ language: null });
				// Force re-render of lyrics to update language detection
				window.lyricContainer.lastProcessedUri = null;
				window.lyricContainer.lastProcessedMode = null;
				window.lyricContainer.forceUpdate();
			}

			if (name.startsWith("translation-mode")) {
				if (window.lyricContainer) {
					window.lyricContainer.lastProcessedUri = null;
					window.lyricContainer.lastProcessedMode = null;
					window.lyricContainer.forceUpdate();
				}
			}

			// Reload lyrics when target language, translation style or pronoun mode changes
			if (name === "translate:target-language" || name === "translate:translation-style" || name === "translate:pronoun-mode") {
				if (window.lyricContainer) {
					// DON'T clear _dmResults - keep displaying old translation while fetching new
					// Set flags to null so lyricsSource() detects settings change and re-fetches
					window.lyricContainer._lastTargetLang = null;
					window.lyricContainer._lastStyleKey = null;
					window.lyricContainer._lastPronounKey = null;
					window.lyricContainer.lastProcessedUri = null;
					window.lyricContainer.lastProcessedMode = null;
					window.lyricContainer.forceUpdate();
				}
				lyricContainerUpdate?.();
				return;
			}

			lyricContainerUpdate?.();
		}, "translation-menu");
	};

	return react.createElement(
		Spicetify.ReactComponent.TooltipWrapper,
		{ label: getText("tooltips.conversion") },
		react.createElement(
			"button",
			{
				className: "lyrics-config-button",
				onClick: open,
			},
			react.createElement("svg", {
				width: 16,
				height: 16,
				viewBox: "0 0 16 16",
				fill: "currentColor",
				dangerouslySetInnerHTML: {
					__html: '<path d="M4.5 2.5a.5.5 0 0 0 0 1h7a2.5 2.5 0 0 1 2.5 2.5v1.5a.5.5 0 0 0 1 0V6A3.5 3.5 0 0 0 11.5 2.5h-7zm-3 5A.5.5 0 0 0 1 8v1.5A3.5 3.5 0 0 0 4.5 13h7a.5.5 0 0 0 0-1h-7A2.5 2.5 0 0 1 2 9.5V8a.5.5 0 0 0-.5-.5z"/><path d="M2.854 2.146a.5.5 0 0 0-.708.708l2 2a.5.5 0 0 0 .708 0l2-2a.5.5 0 1 0-.708-.708L5 3.793 2.854 2.146zm10.292 11.708a.5.5 0 0 0 .708-.708l-2-2a.5.5 0 0 0-.708 0l-2 2a.5.5 0 0 0 .708.708L11 12.207l2.146 1.647z"/>'
				}
			})
		)
	);
});

const AdjustmentsMenu = react.memo(({ mode }) => {
	const items = [
		// General Display
		{ desc: getText("contextMenu.fontSize"), key: "font-size", type: ConfigAdjust, min: fontSizeLimit.min, max: fontSizeLimit.max, step: fontSizeLimit.step },
		{ desc: getText("contextMenu.lyricPos"), key: "lyric-position", type: ConfigRange, min: 0, max: 100, step: 5 },
		{
			desc: getText("settings.splitArtworkLayout.label", {}, "Split Layout (Artwork Left – Lyrics Right)"),
			key: "split-artwork-layout",
			type: ConfigSelection,
			options: {
				auto: getText("settings.splitArtworkLayout.options.auto", {}, "Auto (when Right Sidebar is closed)"),
				always: getText("settings.splitArtworkLayout.options.always", {}, "Always On"),
				off: getText("settings.splitArtworkLayout.options.off", {}, "Off (Single Column)"),
			},
		},
		{
			desc: getText("settings.artworkControlsMode.label", {}, "Artwork Controls & Bars"),
			key: "artwork-controls-mode",
			type: ConfigSelection,
			options: {
				show: getText("settings.artworkControlsMode.options.show", {}, "Always Show"),
				auto: getText("settings.artworkControlsMode.options.auto", {}, "Auto-hide (Hover to reveal)"),
				hide: getText("settings.artworkControlsMode.options.hide", {}, "Minimal (Artwork & Info only)"),
			},
		},
		{ desc: getText("settings.kawarpBackground.label", {}, "Kawarp Animated Background"), key: "kawarp-background", type: ConfigSlider },
		{ desc: getText("settings.showProviderCredit.label", {}, "Show Provider Attribution"), key: "show-provider-credit", type: ConfigSlider },

		// Playback & Features
		{ desc: getText("contextMenu.trackDelay"), key: "delay", type: ConfigAdjust, min: Number.NEGATIVE_INFINITY, max: Number.POSITIVE_INFINITY, step: 250, when: () => mode === SYNCED || mode === KARAOKE },
		{ desc: getText("contextMenu.preTrans"), key: "pre-translation", type: ConfigSlider },

		// Mode Specific
		{ desc: getText("contextMenu.uAutoScroll"), key: "unsynced-auto-scroll", type: ConfigSlider, when: () => mode === UNSYNCED },
	];

	const onChange = (name, value) => {
		clearTimeout(adjustmentsDebounceTimeout);
		adjustmentsDebounceTimeout = setTimeout(() => {
			CONFIG.visual[name] = value;
			try {
				Spicetify.Config.visual = Spicetify.Config.visual || {};
				Spicetify.Config.visual[name] = value;
			} catch { }
			if (typeof ConfigUtils !== "undefined" && ConfigUtils.setPersisted) {
				ConfigUtils.setPersisted(`${APP_NAME}:visual:${name}`, value);
				if (name === "split-artwork-layout") {
					ConfigUtils.setPersisted(`${APP_NAME}:visual:split-layout-mode`, value);
				}
			} else {
				localStorage.setItem(`${APP_NAME}:visual:${name}`, value);
				if (name === "split-artwork-layout") {
					localStorage.setItem(`${APP_NAME}:visual:split-layout-mode`, value);
				}
			}
			// Persist per-track delay in UnifiedDB (user_tracks)
			if (name === "delay") {
				const uri = Spicetify?.Player?.data?.item?.uri;
				if (uri) {
					const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
					if (unified?.setTrackDelay) {
						unified.setTrackDelay(uri, value).catch(() => {});
					} else {
						try { localStorage.setItem(`lyrics-delay:${uri}`, String(value)); } catch { }
					}
				}
			}
			if ((name.startsWith("translation-mode:") || name.startsWith("translation-mode-2:")) && window.lyricContainer) {
				window.lyricContainer.lastProcessedUri = null;
				window.lyricContainer.lastProcessedMode = null;
				window.lyricContainer.forceUpdate();
			}
			// Ensure live UI update for font-size/compact/etc.
			lyricContainerUpdate?.();
		}, 200);
	};

	const open = () => openOptionsModal(getText("contextMenu.adjustments"), items, onChange);

	return react.createElement(
		Spicetify.ReactComponent.TooltipWrapper,
		{ label: getText("tooltips.adjustments") },
		react.createElement(
			"button",
			{
				className: "lyrics-config-button",
				onClick: open,
			},
			react.createElement("svg", {
				width: 16,
				height: 16,
				viewBox: "0 0 16 16",
				fill: "currentColor",
				dangerouslySetInnerHTML: {
					__html: '<path d="M6 3.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM1.5 3.5a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 0 1H2a.5.5 0 0 1-.5-.5zM6 3h8.5a.5.5 0 0 1 0 1H6A.5.5 0 0 1 6 3zm5 4.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM1.5 7.5a.5.5 0 0 1 .5-.5h6a.5.5 0 0 1 0 1H2a.5.5 0 0 1-.5-.5zm9.5-.5h3.5a.5.5 0 0 1 0 1H11a.5.5 0 0 1 0-1zm-7 4.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM1.5 11.5a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 0 1H2a.5.5 0 0 1-.5-.5zm4.5-.5h8.5a.5.5 0 0 1 0 1H6a.5.5 0 0 1 0-1z"/>'
				}
			})
		)
	);
});
