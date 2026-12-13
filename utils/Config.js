// Config.js - Configuration and Settings

const APP_NAME = "lyrics-plus";

const ConfigUtils = {
    get(name, defaultVal = true) {
        try {
            const value = localStorage.getItem(name);
            return value !== null ? value === "true" : defaultVal;
        } catch (error) {
            console.warn(`Failed to read config '${name}':`, error);
            return defaultVal;
        }
    },

    getPersisted(key) {
        try {
            const value = Spicetify?.LocalStorage?.get(key);
            if (typeof value === "string") return value;
        } catch (error) {
            console.warn(`Failed to read from Spicetify LocalStorage '${key}':`, error);
        }

        try {
            return localStorage.getItem(key);
        } catch (error) {
            console.warn(`Failed to read from localStorage '${key}':`, error);
        }

        return null;
    },

    setPersisted(key, value) {
        const stringValue = String(value);
        let success = false;

        // Try Spicetify LocalStorage first
        try {
            Spicetify?.LocalStorage?.set(key, stringValue);
            success = true;
        } catch (error) {
            console.warn(`Failed to write to Spicetify LocalStorage '${key}':`, error);
        }

        // Fallback to regular localStorage
        try {
            localStorage.setItem(key, stringValue);
            success = true;
        } catch (error) {
            console.warn(`Failed to write to localStorage '${key}':`, error);
        }

        if (!success) {
            console.error(`Failed to persist data for key '${key}'`);
        }
    }
};

const TrackSettings = {
    _cache: null,
    _STORAGE_KEY: "lyrics-plus:track-pronouns",

    _getAll() {
        if (this._cache) return this._cache;
        try {
            const raw = localStorage.getItem(this._STORAGE_KEY);
            this._cache = raw ? JSON.parse(raw) : {};
        } catch (_) {
            this._cache = {};
        }
        return this._cache;
    },

    getPronoun(uri) {
        if (!uri) return "default";
        const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
        if (unified?.getTrackPronounSync) {
            return unified.getTrackPronounSync(uri);
        }
        const all = this._getAll();
        return all[uri] || "default";
    },

    setPronoun(uri, pronounKey) {
        if (!uri) return;
        const unified = (typeof UnifiedDB !== "undefined" && UnifiedDB) || window.LyricsPlus?.UnifiedDB;
        if (unified?.setTrackPronoun) {
            unified.setTrackPronoun(uri, pronounKey).catch((e) => {
                console.warn("[Lyrics+] Failed to save track pronoun to UnifiedDB:", e);
            });
            return;
        }
        const all = this._getAll();
        if (!pronounKey || pronounKey === "default") {
            delete all[uri];
        } else {
            all[uri] = pronounKey;
        }
        try {
            localStorage.setItem(this._STORAGE_KEY, JSON.stringify(all));
        } catch (e) {
            console.warn("[Lyrics+] Failed to save track pronoun:", e);
        }
    }
};

window.TrackSettings = TrackSettings;
if (window.LyricsPlus) {
    window.LyricsPlus.TrackSettings = TrackSettings;
}

// Clean up legacy or broken query-param CORS proxy templates so Spicetify uses its native default (https://cors-proxy.spicetify.app/{url})
try {
    const curProxy = localStorage.getItem("spicetify:corsProxyTemplate");
    if (curProxy && (curProxy.includes("corsproxy.io") || curProxy.includes("spicetify-yt-proxy.spicetifylyricplus.workers.dev"))) {
        localStorage.removeItem("spicetify:corsProxyTemplate");
    }
} catch (_) {}

// Debug Logger - only logs when debug-mode is enabled
const DebugLogger = {
    log(...args) {
        if (CONFIG?.visual?.["debug-mode"]) {
            console.log("[Lyrics+:DEBUG]", ...args);
        }
    },
    warn(...args) {
        if (CONFIG?.visual?.["debug-mode"]) {
            console.warn("[Lyrics+:DEBUG]", ...args);
        }
    },
    group(label) {
        if (CONFIG?.visual?.["debug-mode"]) {
            console.group(`[Lyrics+:DEBUG] ${label}`);
        }
    },
    groupEnd() {
        if (CONFIG?.visual?.["debug-mode"]) {
            console.groupEnd();
        }
    },
    table(data) {
        if (CONFIG?.visual?.["debug-mode"]) {
            console.table(data);
        }
    }
};

// UpdateChecker has been moved to services/UpdateService.js

const KARAOKE = 0;
const SYNCED = 1;
const UNSYNCED = 2;
const GENIUS = 3;

const KAWARP_DEFAULTS = {
    "kawarp-blur": 27,
    "kawarp-brightness": 50,
    "kawarp-warp-intensity": 80,
    "kawarp-animation-speed": 50,
    "kawarp-saturation": 200,
    "kawarp-scale": 100,
    "kawarp-contrast": 200,
    "kawarp-dithering": true,
};
window.KAWARP_DEFAULTS = KAWARP_DEFAULTS;

const readNumericConfig = (key, fallback) => {
    const raw = ConfigUtils.getPersisted(`lyrics-plus:visual:${key}`);
    if (raw === null || raw === undefined || raw === "") return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
};

//Configuration & Settings
const CONFIG = {
    visual: {
        "debug-mode": ConfigUtils.getPersisted("lyrics-plus:visual:debug-mode") === "true",
        "ui-language": ConfigUtils.getPersisted("lyrics-plus:visual:ui-language") || "en",
        "playbar-button": ConfigUtils.getPersisted("lyrics-plus:visual:playbar-button") === "true",
        colorful: ConfigUtils.getPersisted("lyrics-plus:visual:colorful") !== "false",
        "gradient-background": ConfigUtils.getPersisted("lyrics-plus:visual:gradient-background") !== "false",
        "transparent-background": ConfigUtils.getPersisted("lyrics-plus:visual:transparent-background") !== "false",
        "background-brightness": ConfigUtils.getPersisted("lyrics-plus:visual:background-brightness") || "80",
        noise: ConfigUtils.getPersisted("lyrics-plus:visual:noise") === "true",
        "background-color": ConfigUtils.getPersisted("lyrics-plus:visual:background-color") || "#000000",
        "active-color": ConfigUtils.getPersisted("lyrics-plus:visual:active-color") || "var(--spice-text)",
        "inactive-color": ConfigUtils.getPersisted("lyrics-plus:visual:inactive-color") || "rgba(var(--spice-rgb-subtext),0.5)",
        "highlight-color": ConfigUtils.getPersisted("lyrics-plus:visual:highlight-color") || "var(--spice-button)",
        "ui-switch-on-color": ConfigUtils.getPersisted("lyrics-plus:visual:ui-switch-on-color") || "",
        "ui-switch-off-color": ConfigUtils.getPersisted("lyrics-plus:visual:ui-switch-off-color") || "",
        "ui-button-bg-color": ConfigUtils.getPersisted("lyrics-plus:visual:ui-button-bg-color") || "",
        "ui-button-text-color": ConfigUtils.getPersisted("lyrics-plus:visual:ui-button-text-color") || "",
        "ui-fab-bg-color": ConfigUtils.getPersisted("lyrics-plus:visual:ui-fab-bg-color") || "",
        "ui-fab-icon-color": ConfigUtils.getPersisted("lyrics-plus:visual:ui-fab-icon-color") || "",
        "ui-accent-color": ConfigUtils.getPersisted("lyrics-plus:visual:ui-accent-color") || "",
        alignment: ConfigUtils.getPersisted("lyrics-plus:visual:alignment") || "center",
        "lines-before": ConfigUtils.getPersisted("lyrics-plus:visual:lines-before") || "0",
        "lines-after": ConfigUtils.getPersisted("lyrics-plus:visual:lines-after") || "2",
        "font-size": ConfigUtils.getPersisted("lyrics-plus:visual:font-size") || "32",
        "active-line-scale": readNumericConfig("active-line-scale", 116),
        "font-family": ConfigUtils.getPersisted("lyrics-plus:visual:font-family") || "",
        "lyric-position": Number(ConfigUtils.getPersisted("lyrics-plus:visual:lyric-position")) || 50,
        "translate:translated-lyrics-source": ConfigUtils.getPersisted("lyrics-plus:visual:translate:translated-lyrics-source") || "geminiVi",
        "translate:target-language": ConfigUtils.getPersisted("lyrics-plus:visual:translate:target-language") || "vi",
        "translate:display-mode": ConfigUtils.getPersisted("lyrics-plus:visual:translate:display-mode") || "replace",
        "translate:detect-language-override": ConfigUtils.getPersisted("lyrics-plus:visual:translate:detect-language-override") || "off",
        "translate:translation-style": ConfigUtils.getPersisted("lyrics-plus:visual:translate:translation-style") || "smart_adaptive",
        "translate:pronoun-mode": "default",
        "translation-mode:japanese": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode:japanese") || "none",
        "translation-mode:korean": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode:korean") || "none",
        "translation-mode:chinese": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode:chinese") || "none",
        "translation-mode:english": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode:english") || "none",
        "translation-mode:gemini": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode:gemini") || "none",
        "translation-mode-2:japanese": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode-2:japanese") || "none",
        "translation-mode-2:korean": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode-2:korean") || "none",
        "translation-mode-2:chinese": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode-2:chinese") || "none",
        "translation-mode-2:english": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode-2:english") || "none",
        "translation-mode-2:gemini": ConfigUtils.getPersisted("lyrics-plus:visual:translation-mode-2:gemini") || "none",
        "gemini-api-key": ConfigUtils.getPersisted("lyrics-plus:visual:gemini-api-key") || "",
        "gemini-api-key-romaji": ConfigUtils.getPersisted("lyrics-plus:visual:gemini-api-key-romaji") || "",
        "gemini-api-keys": ConfigUtils.getPersisted("lyrics-plus:visual:gemini-api-keys") || "[]",
        "gemini:endpoint": ConfigUtils.getPersisted("lyrics-plus:visual:gemini:endpoint") || "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        "gemini:model": (() => {
            const val = ConfigUtils.getPersisted("lyrics-plus:visual:gemini:model");
            if (!val || val === "gemma-4-26b-a4b-it" || val === "gemini-3.1-flash-lite") {
                ConfigUtils.setPersisted("lyrics-plus:visual:gemini:model", "gemini-3.6-flash");
                return "gemini-3.6-flash";
            }
            return val;
        })(),
        "gemini:phonetic-model": (() => {
            const val = ConfigUtils.getPersisted("lyrics-plus:visual:gemini:phonetic-model");
            if (!val || val === "gemini-2.5-flash-lite") {
                ConfigUtils.setPersisted("lyrics-plus:visual:gemini:phonetic-model", "gemini-3.5-flash-lite");
                return "gemini-3.5-flash-lite";
            }
            return val;
        })(),
        "gemini:response-mode": ConfigUtils.getPersisted("lyrics-plus:visual:gemini:response-mode") || "json_schema",
        // Reasoning effort: "off" | "low" | "medium" | "high"
        // Migration from legacy boolean `gemini:disable-thinking`:
        //   true  → "off"       (preserve explicit opt-out)
        //   false → "low"       (implicit default; low is new sweet spot for lyric translation)
        "gemini:reasoning-effort": ConfigUtils.getPersisted("lyrics-plus:visual:gemini:reasoning-effort")
            || (ConfigUtils.getPersisted("lyrics-plus:visual:gemini:disable-thinking") === "true" ? "off" : "low"),
        translate: ConfigUtils.getPersisted("lyrics-plus:visual:translate") === "true",
        "ja-detect-threshold": ConfigUtils.getPersisted("lyrics-plus:visual:ja-detect-threshold") || "40",
        "hans-detect-threshold": ConfigUtils.getPersisted("lyrics-plus:visual:hans-detect-threshold") || "40",
        "musixmatch-translation-language": ConfigUtils.getPersisted("lyrics-plus:visual:musixmatch-translation-language") || "none",
        "fade-blur": ConfigUtils.getPersisted("lyrics-plus:visual:fade-blur") === "true",
        "unsynced-auto-scroll": ConfigUtils.getPersisted("lyrics-plus:visual:unsynced-auto-scroll") !== "false",
        "fullscreen-key": ConfigUtils.getPersisted("lyrics-plus:visual:fullscreen-key") || "f12",
        "synced-compact": ConfigUtils.getPersisted("lyrics-plus:visual:synced-compact") !== "false",
        "split-artwork-layout": (() => {
            const v2 = ConfigUtils.getPersisted("lyrics-plus:visual:split-layout-mode");
            if (v2 === "always" || v2 === "off" || v2 === "auto") return v2;
            const legacy = ConfigUtils.getPersisted("lyrics-plus:visual:split-artwork-layout");
            if (legacy === "off" || legacy === "auto") return legacy;
            return "always";
        })(),
        "artwork-controls-mode": (() => {
            const v = ConfigUtils.getPersisted("lyrics-plus:visual:artwork-controls-mode");
            return (v === "auto" || v === "hide" || v === "show") ? v : "auto";
        })(),
        "dual-genius": ConfigUtils.getPersisted("lyrics-plus:visual:dual-genius") === "true",
        "show-provider-credit": ConfigUtils.getPersisted("lyrics-plus:visual:show-provider-credit") !== "false",
        "smart-pre-load": ConfigUtils.getPersisted("lyrics-plus:visual:smart-pre-load") !== "false",
        "smart-pre-load-time": ConfigUtils.getPersisted("lyrics-plus:visual:smart-pre-load-time") || "30",
        "pre-translation": ConfigUtils.getPersisted("lyrics-plus:visual:smart-pre-load") !== "false",
        "pre-translation-time": ConfigUtils.getPersisted("lyrics-plus:visual:smart-pre-load-time") || "30",
        "global-delay": Number(ConfigUtils.getPersisted("lyrics-plus:visual:global-delay")) || 0,
        delay: 0,
        "kawarp-background": ConfigUtils.getPersisted("lyrics-plus:visual:kawarp-background") !== "false",
        "kawarp-blur": readNumericConfig("kawarp-blur", KAWARP_DEFAULTS["kawarp-blur"]),
        "kawarp-brightness": readNumericConfig("kawarp-brightness", KAWARP_DEFAULTS["kawarp-brightness"]),
        "kawarp-warp-intensity": readNumericConfig("kawarp-warp-intensity", KAWARP_DEFAULTS["kawarp-warp-intensity"]),
        "kawarp-animation-speed": readNumericConfig("kawarp-animation-speed", KAWARP_DEFAULTS["kawarp-animation-speed"]),
        "kawarp-saturation": readNumericConfig("kawarp-saturation", KAWARP_DEFAULTS["kawarp-saturation"]),
        "kawarp-scale": readNumericConfig("kawarp-scale", KAWARP_DEFAULTS["kawarp-scale"]),
        "kawarp-contrast": readNumericConfig("kawarp-contrast", KAWARP_DEFAULTS["kawarp-contrast"]),
        "kawarp-dithering": ConfigUtils.getPersisted("lyrics-plus:visual:kawarp-dithering") !== "false",
        "video-background": ConfigUtils.get("lyrics-plus:visual:video-background", false),
        "video-background-server": localStorage.getItem("lyrics-plus:visual:video-background-server") || "http://localhost:8000",
        "video-background-blur": Number(localStorage.getItem("lyrics-plus:visual:video-background-blur")) || 0,
        "video-background-dim": Number(localStorage.getItem("lyrics-plus:visual:video-background-dim")) || 50,
        "video-host": localStorage.getItem("lyrics-plus:visual:video-host") || "www.youtube.com",
        "video-background-scale": Number(localStorage.getItem("lyrics-plus:visual:video-background-scale")) || 1.0,
        "video-background-fullscreen": ConfigUtils.get("lyrics-plus:visual:video-background-fullscreen", false),
        "mini-lyrics": ConfigUtils.get("lyrics-plus:visual:mini-lyrics", false),
    },
    providers: {
        amll: {
            label: "AMLL TTML",
            on: ConfigUtils.get("lyrics-plus:provider:amll:on"),
            desc: 'Word-synced TTML lyrics from <a href="https://github.com/amll-dev/amll-ttml-db" target="_blank" rel="noopener noreferrer">AMLL-TTML-DB</a>. Excellent word-by-word timing for Japanese, Chinese, and global tracks.',
            modes: [KARAOKE, SYNCED, UNSYNCED],
        },
        lrcred: {
            label: "lrc.red",
            on: ConfigUtils.get("lyrics-plus:provider:lrcred:on"),
            desc: 'Lyrics from <a href="https://lrc.red" target="_blank" rel="noopener noreferrer">lrc.red</a>. Supports word-synced (karaoke), synced, and unsynced lyrics.',
            modes: [KARAOKE, SYNCED, UNSYNCED],
        },
        lrclib: {
            on: ConfigUtils.get("lyrics-plus:provider:lrclib:on"),
            desc: "Lyrics sourced from lrclib.net. Supports word-synced (karaoke), synced, and unsynced lyrics. LRCLIB is a free and open-source lyrics provider.",
            modes: [KARAOKE, SYNCED, UNSYNCED],
        },
        musixmatch: {
            on: ConfigUtils.get("lyrics-plus:provider:musixmatch:on"),
            desc: "Fully compatible with Spotify. Requires a token that can be retrieved from the official Musixmatch app. If you have problems with retrieving lyrics, try refreshing the token by clicking <code>Refresh Token</code> button. You may need to be forced to use your own CORS Proxy to use this provider.",
            token: localStorage.getItem("lyrics-plus:provider:musixmatch:token") || "26092761be5f458c27bdb9f54cb7c2673eae65ce8e3a0937796cb7",
            modes: [KARAOKE, SYNCED, UNSYNCED],
        },
        spotify: {
            on: ConfigUtils.get("lyrics-plus:provider:spotify:on"),
            desc: "Lyrics sourced from official Spotify API.",
            modes: [SYNCED, UNSYNCED],
        },
        local: {
            on: ConfigUtils.get("lyrics-plus:provider:local:on"),
            desc: "Provide lyrics from cache/local files loaded from previous Spotify sessions.",
            modes: [KARAOKE, SYNCED, UNSYNCED],
        },
        netease: {
            on: ConfigUtils.get("lyrics-plus:provider:netease:on"),
            desc: "Lyrics sourced from NetEase Cloud Music (网易云音乐). Excellent coverage for indie JP/KR/CN artists. Optional: paste a session Cookie from music.163.com below for better results.",
            token: localStorage.getItem("lyrics-plus:provider:netease:token") || "",
            modes: [SYNCED, UNSYNCED],
        },
    },
    providersOrder: localStorage.getItem("lyrics-plus:services-order"),
    modes: ["karaoke", "synced", "unsynced", "genius"],
    locked: localStorage.getItem("lyrics-plus:lock-mode") || "-1",
};

CONFIG.visual["video-background-blur"] = Number.parseInt(CONFIG.visual["video-background-blur"]);
CONFIG.visual["video-background-dim"] = Number.parseInt(CONFIG.visual["video-background-dim"]);


try {
    CONFIG.providersOrder = JSON.parse(CONFIG.providersOrder);
    if (!Array.isArray(CONFIG.providersOrder)) throw "";

    // Migration for existing users: Ensure netease is included and turned ON
    if (!CONFIG.providersOrder.includes("netease")) {
        CONFIG.providersOrder.push("netease");
        CONFIG.providers.netease.on = true;
        localStorage.setItem("lyrics-plus:provider:netease:on", "true");
        localStorage.setItem("lyrics-plus:services-order", JSON.stringify(CONFIG.providersOrder));
    }

    // Cloudflare optimization migration: Ensure lrclib is ordered ahead of netease to save proxy requests
    const idxNetease = CONFIG.providersOrder.indexOf("netease");
    const idxLrclib = CONFIG.providersOrder.indexOf("lrclib");
    if (idxNetease !== -1 && idxLrclib !== -1 && idxNetease < idxLrclib) {
        CONFIG.providersOrder.splice(idxNetease, 1);
        const newLrclibIdx = CONFIG.providersOrder.indexOf("lrclib");
        CONFIG.providersOrder.splice(newLrclibIdx + 1, 0, "netease");
        localStorage.setItem("lyrics-plus:services-order", JSON.stringify(CONFIG.providersOrder));
    }

    // Migration for existing users: Ensure lrcred is included ahead of lrclib and turned ON
    if (!CONFIG.providersOrder.includes("lrcred")) {
        const idxLrclib = CONFIG.providersOrder.indexOf("lrclib");
        const idxMxm = CONFIG.providersOrder.indexOf("musixmatch");
        const insertIdx = idxLrclib !== -1 ? idxLrclib : (idxMxm !== -1 ? idxMxm + 1 : CONFIG.providersOrder.length);
        CONFIG.providersOrder.splice(insertIdx, 0, "lrcred");
        CONFIG.providers.lrcred.on = true;
        localStorage.setItem("lyrics-plus:provider:lrcred:on", "true");
        localStorage.setItem("lyrics-plus:services-order", JSON.stringify(CONFIG.providersOrder));
    }
    // Migration for existing users: Ensure amll is included ahead of lrcred and turned ON
    if (!CONFIG.providersOrder.includes("amll")) {
        const idxLrcred = CONFIG.providersOrder.indexOf("lrcred");
        const idxLrclib = CONFIG.providersOrder.indexOf("lrclib");
        const insertIdx = idxLrcred !== -1 ? idxLrcred : (idxLrclib !== -1 ? idxLrclib : CONFIG.providersOrder.length);
        CONFIG.providersOrder.splice(insertIdx, 0, "amll");
        CONFIG.providers.amll.on = true;
        localStorage.setItem("lyrics-plus:provider:amll:on", "true");
        localStorage.setItem("lyrics-plus:services-order", JSON.stringify(CONFIG.providersOrder));
    }

    // Catch any other missing providers
    const missing = Object.keys(CONFIG.providers).filter(p => !CONFIG.providersOrder.includes(p));
    if (missing.length > 0) {
        CONFIG.providersOrder.push(...missing);
        localStorage.setItem("lyrics-plus:services-order", JSON.stringify(CONFIG.providersOrder));
    }
} catch {
    // Default order for new users (lrclib ahead of netease to minimize Cloudflare proxy usage)
    CONFIG.providersOrder = ["spotify", "musixmatch", "amll", "lrcred", "lrclib", "netease", "local"];
    if (localStorage.getItem("lyrics-plus:provider:amll:on") === null) {
        CONFIG.providers.amll.on = true;
        localStorage.setItem("lyrics-plus:provider:amll:on", "true");
    }
    
    // Ensure all providers are turned ON by default for new users
    Object.keys(CONFIG.providers).forEach(p => {
        CONFIG.providers[p].on = true;
        localStorage.setItem(`lyrics-plus:provider:${p}:on`, "true");
    });
    localStorage.setItem("lyrics-plus:services-order", JSON.stringify(CONFIG.providersOrder));
}

CONFIG.locked = Number.parseInt(CONFIG.locked);
CONFIG.visual["lines-before"] = Number.parseInt(CONFIG.visual["lines-before"]);
CONFIG.visual["lines-after"] = Number.parseInt(CONFIG.visual["lines-after"]);
CONFIG.visual["font-size"] = Number.parseInt(CONFIG.visual["font-size"]);
CONFIG.visual["background-brightness"] = Number.parseInt(CONFIG.visual["background-brightness"]);
CONFIG.visual["ja-detect-threshold"] = Number.parseInt(CONFIG.visual["ja-detect-threshold"]);
CONFIG.visual["hans-detect-threshold"] = Number.parseInt(CONFIG.visual["hans-detect-threshold"]);

let CACHE = {};

const emptyState = {
    karaoke: null,
    synced: null,
    unsynced: null,
    genius: null,
    genius2: null,
    currentLyrics: null,
    visualizerGranularity: "medium", // low, medium, high
    preTranslated: false,
    preTranslateChip: null,
};

// Expose to global scope for other modules
window.CONFIG = CONFIG;
window.CACHE = CACHE;
window.emptyState = emptyState;
