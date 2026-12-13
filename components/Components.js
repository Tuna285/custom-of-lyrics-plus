// Components.js - Shared UI Components

// Helper: note/placeholder-only line (e.g., ♪, …)
const isNoteLine = (text) => {
    const t = String(text || "").trim();
    if (!t) return false; // Empty lines are NOT note lines
    return /^[\s♪♩♫♬·•・。.、…~\-]+$/.test(t);
};

// Optimized CreditFooter with better memoization
const CreditFooter = react.memo(({ provider, copyright, showProvider = true }) => {
    const credit = useMemo(() => {
        if (!showProvider || provider === "local" || !provider) return "";
        const providerNorm = String(provider).trim().toLowerCase();
        const header = getText("ui.providedBy", { provider });
        const credits = [header];
        if (copyright) {
            const seen = new Set([providerNorm, header.trim().toLowerCase(), `${providerNorm}.net`]);
            for (const rawPart of String(copyright).split("\n")) {
                const part = rawPart.trim();
                if (!part) continue;
                const norm = part.toLowerCase();
                if (seen.has(norm)) continue;
                if (providerNorm === "netease" && norm.includes("netease cloud music")) continue;
                seen.add(norm);
                credits.push(part);
            }
        }
        return credits.join(" • ");
    }, [provider, copyright, showProvider, CONFIG.visual["ui-language"]]);

    if (!credit) return null;

    return react.createElement(
        "p",
        {
            className: "lyrics-lyricsContainer-Provider main-type-mesto",
            dir: "auto",
            title: credit,
        },
        credit
    );
});

const IDLE_SHRINK_MS = 520;
const IDLE_DOT_STAGGER_MS = 110;

const toMatchableDotTransform = (csTransform) => {
    if (!csTransform || csTransform === "none") return "scale(1) translateY(0px)";
    const m = csTransform.match(/^matrix\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\s*\)$/);
    if (m) {
        const sx = Number.parseFloat(m[1]);
        const sy = Number.parseFloat(m[4]);
        const ty = Number.parseFloat(m[6]);
        if (Number.isFinite(sx) && Number.isFinite(sy) && Number.isFinite(ty)) {
            const s = (Math.abs(sx) + Math.abs(sy)) / 2;
            const safeScale = s > 0 ? s : 1;
            return `scale(${safeScale.toFixed(4)}) translateY(${ty.toFixed(2)}px)`;
        }
    }
    if (/scale\(/.test(csTransform) && /translateY\(/.test(csTransform)) {
        return csTransform;
    }
    return "scale(1) translateY(0px)";
};

// Renders the 3-dot break indicator with discrete stage progression (0..3), seamless direct wave-to-vanish exit, pause sync, and seekKey reset
const IdlingIndicator = react.memo(react.forwardRef(({
    isActive = false,
    stage = 0,
    delay = 0,
    blurIndex = 0,
    isPadding = false,
    isExiting = false,
    isExited = false,
    isPaused = false,
    seekKey = 0,
}, ref) => {
    const className = `lyrics-idling-indicator lyrics-lyricsContainer-LyricsLine${isActive ? " lyrics-lyricsContainer-LyricsLine-active" : ""}${isPadding ? " lyrics-lyricsContainer-LyricsLine-paddingLine" : ""}${isExiting ? " lyrics-idling-indicator-exiting" : ""}${isExited ? " lyrics-idling-indicator-exited" : ""}${isPaused ? " is-paused" : ""}`;
    const style = {
        "--blur-index": blurIndex,
        "--indicator-delay": `${delay}ms`,
    };

    const circleRefs = useRef([null, null, null]);
    const exitAnimsRef = useRef([]);
    const exitTimersRef = useRef([]);
    const isPausedRef = useRef(isPaused);
    isPausedRef.current = isPaused;

    const cancelExitAnimations = useCallback(() => {
        const timers = exitTimersRef.current;
        if (timers.length) {
            for (let i = 0; i < timers.length; i++) {
                clearTimeout(timers[i]);
            }
            exitTimersRef.current = [];
        }
        const anims = exitAnimsRef.current;
        if (!anims.length) return;
        for (let i = 0; i < anims.length; i++) {
            try {
                anims[i].cancel();
            } catch (_) {}
        }
        exitAnimsRef.current = [];
    }, []);

    react.useLayoutEffect(() => {
        cancelExitAnimations();
        if (!isExiting || isExited) return;

        let active = true;
        const circles = circleRefs.current;

        const startDotExit = (el) => {
            if (!active || !el || typeof el.animate !== "function") return;
            const cs = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
            const parsedOpacity = cs ? parseFloat(cs.opacity) : NaN;
            // Convert computed matrix() into matching scale() translateY() function list so Chromium never falls back
            // to singular-matrix discrete jumping when shrinking to scale(0)
            const liveTransform = toMatchableDotTransform(cs?.transform);
            const liveOpacity = Number.isFinite(parsedOpacity) ? parsedOpacity : 1;

            const motionAnim = el.animate(
                [
                    {
                        offset: 0,
                        transform: liveTransform,
                        easing: "cubic-bezier(0.45, 0, 0.55, 1)",
                    },
                    {
                        offset: 1,
                        transform: "scale(0) translateY(0px)",
                    },
                ],
                { duration: IDLE_SHRINK_MS, fill: "forwards" }
            );
            const opacityAnim = el.animate(
                [
                    {
                        offset: 0,
                        opacity: liveOpacity,
                        easing: "cubic-bezier(0.5, 0, 0.75, 1)",
                    },
                    {
                        offset: 1,
                        opacity: 0,
                    },
                ],
                { duration: IDLE_SHRINK_MS, fill: "forwards" }
            );
            if (isPausedRef.current) {
                motionAnim.pause?.();
                opacityAnim.pause?.();
            }
            exitAnimsRef.current.push(motionAnim, opacityAnim);
        };

        for (let i = 0; i < circles.length; i++) {
            const el = circles[i];
            if (!el) continue;
            const delayMs = i * IDLE_DOT_STAGGER_MS;
            if (delayMs === 0) {
                startDotExit(el);
            } else {
                exitTimersRef.current.push(setTimeout(() => startDotExit(el), delayMs));
            }
        }

        return () => {
            active = false;
            cancelExitAnimations();
        };
    }, [isExiting, isExited, seekKey, cancelExitAnimations]);

    useEffect(() => {
        const anims = exitAnimsRef.current;
        for (let i = 0; i < anims.length; i++) {
            const anim = anims[i];
            try {
                if (isPaused) anim.pause?.();
                else anim.play?.();
            } catch (_) {}
        }
    }, [isPaused]);

    return react.createElement(
        "div",
        { className, style, ref },
        react.createElement(
            "div",
            { className: "lyrics-idling-indicator__dots", key: seekKey },
            react.createElement("div", {
                className: `lyrics-idling-indicator__circle${stage >= 1 ? " active" : ""}`,
                ref: (el) => {
                    circleRefs.current[0] = el;
                },
            }),
            react.createElement("div", {
                className: `lyrics-idling-indicator__circle${stage >= 2 ? " active" : ""}`,
                ref: (el) => {
                    circleRefs.current[1] = el;
                },
            }),
            react.createElement("div", {
                className: `lyrics-idling-indicator__circle${stage >= 3 ? " active" : ""}`,
                ref: (el) => {
                    circleRefs.current[2] = el;
                },
            })
        )
    );
}));

const emptyLine = {
    startTime: 0,
    endTime: 0,
    text: [],
};

const getSyncedPlaybackPosition = () => {
    const progress = typeof Spicetify !== "undefined" ? Spicetify.Player?.getProgress?.() || 0 : 0;
    const visual = typeof CONFIG !== "undefined" ? CONFIG.visual || {} : {};
    return progress + (visual["global-delay"] || 0) + (visual.delay || 0);
};

const useTrackPosition = (callback, enabled = true) => {
    const callbackRef = useRef();
    const rafIdRef = useRef();
    callbackRef.current = callback;

    useEffect(() => {
        if (!enabled) return;

        let lastTime = 0;
        const updatePosition = (currentTime) => {
            // Allow every 60Hz/90Hz/120Hz vsync frame (8ms gate avoids 15.x ms < 16ms frame-skips)
            if (currentTime - lastTime >= 8) {
                callbackRef.current();
                lastTime = currentTime;
            }
            rafIdRef.current = requestAnimationFrame(updatePosition);
        };

        rafIdRef.current = requestAnimationFrame(updatePosition);

        return () => {
            if (rafIdRef.current) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }
        };
    }, [enabled]);
};

const decodeBasicHtmlEntities = (str) => {
    if (!str || !str.includes("&")) return str || "";
    return str
        .replace(/&apos;|&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&gt;/g, ">")
        .replace(/&lt;/g, "<")
        .replace(/&amp;/g, "&");
};

const stripTagsPlain = (str) => decodeBasicHtmlEntities(String(str || "").replace(/<[^>]+>/g, ""));

const parseRubyDisplaySegments = (htmlText) => {
    const segments = [];
    const rubyRegex = /<ruby\b[^>]*>[\s\S]*?<\/ruby>/gi;
    let lastIndex = 0;
    let match;

    while ((match = rubyRegex.exec(htmlText)) !== null) {
        if (match.index > lastIndex) {
            const plainChunk = stripTagsPlain(htmlText.slice(lastIndex, match.index));
            if (plainChunk) {
                segments.push({ isRuby: false, baseText: plainChunk, html: plainChunk });
            }
        }

        const rawRuby = match[0];
        const baseText = stripTagsPlain(
            rawRuby
                .replace(/<rt\b[^>]*>[\s\S]*?<\/rt>/gi, "")
                .replace(/<rp\b[^>]*>[\s\S]*?<\/rp>/gi, "")
        );
        const sanitizedHtml = typeof Utils !== "undefined" && Utils?.rubyTextToHTML ? Utils.rubyTextToHTML(rawRuby) : rawRuby;
        if (baseText) {
            segments.push({ isRuby: true, baseText, html: sanitizedHtml });
        }
        lastIndex = rubyRegex.lastIndex;
    }

    if (lastIndex < htmlText.length) {
        const tailPlain = stripTagsPlain(htmlText.slice(lastIndex));
        if (tailPlain) {
            segments.push({ isRuby: false, baseText: tailPlain, html: tailPlain });
        }
    }

    return segments;
};

const KARAOKE_LATIN_TAIL_RE = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}0-9'\u2019-]$/u;
const KARAOKE_LATIN_HEAD_RE = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}0-9'\u2019]/u;
const KARAOKE_CLOSING_PUNCT_RE = /^[.,!?;:\u2026'"\u2019\u201D)\]\u300D\u300F\uFF09\u3001\u3002]+$/;
const KARAOKE_OPENING_PUNCT_RE = /^[(\[{\u2018\u201C\u300C\u300E\uFF08\u3010"']+$/;

const normalizeKaraokeCompare = (s) =>
    String(s || "")
        .normalize("NFKC")
        .replace(/[\u2018\u2019\u2032\uFF07]/g, "'")
        .replace(/[\u201C\u201D\uFF02]/g, '"')
        .replace(/\s+/g, "")
        .toLowerCase();

const stripKaraokePunct = (s) => normalizeKaraokeCompare(s).replace(/[^\p{L}\p{N}]/gu, "");

const splitMultiWordTokens = (tokens) => {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        const word = token.word || "";
        const pieces = word.match(/^\s*\S+\s*|\S+\s*/g);
        if (!pieces || pieces.length <= 1) {
            out.push(token);
            continue;
        }
        const totalStart = token.wordStart;
        const totalEnd = token.wordEnd;
        const totalDur = Math.max(0, totalEnd - totalStart);
        const weights = pieces.map((p) => Math.max(1, Array.from(p.trim()).length));
        const totalWeight = weights.reduce((sum, w) => sum + w, 0) || pieces.length;
        let accWeight = 0;
        let cursor = totalStart;
        for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
            accWeight += weights[pIdx];
            const isLast = pIdx === pieces.length - 1;
            const segEnd = isLast ? totalEnd : Math.round(totalStart + (totalDur * accWeight) / totalWeight);
            const clampedEnd = Math.max(cursor, Math.min(totalEnd, segEnd));
            out.push({
                ...token,
                word: pieces[pIdx],
                wordStart: cursor,
                wordEnd: clampedEnd,
                duration: Math.max(0, clampedEnd - cursor),
                isEstimated: true,
            });
            cursor = clampedEnd;
        }
    }
    return out;
};

const subdivideSimultaneousTokens = (tokens) => {
    if (tokens.length <= 1) return tokens;
    const out = tokens.map((t) => ({ ...t }));
    let i = 0;
    while (i < out.length) {
        if (!/\S/.test(out[i].word || "")) {
            i++;
            continue;
        }
        let j = i + 1;
        while (
            j < out.length &&
            out[j].wordStart === out[i].wordStart &&
            out[j].wordEnd === out[i].wordEnd
        ) {
            j++;
        }
        if (j - i > 1 && out[i].wordEnd > out[i].wordStart) {
            const runStart = out[i].wordStart;
            const runEnd = out[i].wordEnd;
            const runDur = runEnd - runStart;
            const weights = [];
            let totalWeight = 0;
            for (let k = i; k < j; k++) {
                const w = /\S/.test(out[k].word || "") ? countVisibleGlyphs(out[k].word) : 0;
                weights.push(w);
                totalWeight += w;
            }
            if (totalWeight > 0) {
                let acc = 0;
                let cursor = runStart;
                for (let k = i; k < j; k++) {
                    acc += weights[k - i];
                    const isLast = k === j - 1;
                    const segEnd = isLast ? runEnd : Math.round(runStart + (runDur * acc) / totalWeight);
                    const clampedEnd = Math.max(cursor, Math.min(runEnd, segEnd));
                    out[k].wordStart = cursor;
                    out[k].wordEnd = clampedEnd;
                    out[k].duration = Math.max(0, clampedEnd - cursor);
                    out[k].isEstimated = true;
                    cursor = clampedEnd;
                }
            }
        }
        i = j;
    }
    return out;
};

const attachNextGroupTiming = (tokens) => {
    if (!Array.isArray(tokens) || tokens.length === 0) return tokens;
    let needsUpdate = false;
    for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (
            tok &&
            /\S/.test(tok.word || "") &&
            (!Object.prototype.hasOwnProperty.call(tok, "nextGroupStart") ||
                !Object.prototype.hasOwnProperty.call(tok, "prevWordEnd"))
        ) {
            needsUpdate = true;
            break;
        }
    }
    if (!needsUpdate) return tokens;

    const prevEnds = new Array(tokens.length).fill(null);
    let lastWordEnd = null;
    for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (!tok || !/\S/.test(tok.word || "")) continue;
        prevEnds[i] = lastWordEnd;
        if (Number.isFinite(tok.wordEnd)) lastWordEnd = tok.wordEnd;
    }

    let activeGroup = null;
    let nextDistinct = null;
    let nextStart = null;
    const out = new Array(tokens.length);

    for (let i = tokens.length - 1; i >= 0; i--) {
        const tok = tokens[i];
        if (!tok || !/\S/.test(tok.word || "")) {
            out[i] = tok;
            continue;
        }
        const gStart = Number.isFinite(tok.groupStart) ? tok.groupStart : tok.wordStart;
        const gEnd = Number.isFinite(tok.groupEnd) ? tok.groupEnd : tok.wordEnd;
        if (!activeGroup || gStart !== activeGroup.start || gEnd !== activeGroup.end) {
            nextDistinct = activeGroup;
            activeGroup = { start: gStart, end: gEnd };
        }
        const prevWordEnd = prevEnds[i];
        const nextWordStart = nextStart;
        if (Number.isFinite(tok.wordStart)) nextStart = tok.wordStart;
        out[i] = nextDistinct
            ? {
                  ...tok,
                  groupStart: gStart,
                  groupEnd: gEnd,
                  nextGroupStart: nextDistinct.start,
                  nextGroupEnd: nextDistinct.end,
                  prevWordEnd,
                  nextWordStart,
              }
            : {
                  ...tok,
                  groupStart: gStart,
                  groupEnd: gEnd,
                  nextGroupStart: null,
                  nextGroupEnd: null,
                  prevWordEnd,
                  nextWordStart,
              };
    }
    return out;
};

const annotateWordGroups = (tokens) => {
    if (!Array.isArray(tokens) || tokens.length === 0) return tokens;
    const out = tokens.map((t) => ({ ...t, groupStart: t.wordStart, groupEnd: t.wordEnd }));
    let i = 0;
    while (i < out.length) {
        let j = i;
        while (j + 1 < out.length) {
            const currText = out[j].word || "";
            const nextText = out[j + 1].word || "";
            if (!currText || !nextText || /\s$/.test(currText) || /^\s/.test(nextText)) break;
            const sameLatinWord = KARAOKE_LATIN_TAIL_RE.test(currText) && KARAOKE_LATIN_HEAD_RE.test(nextText);
            const trailingPunct = KARAOKE_CLOSING_PUNCT_RE.test(nextText.trim());
            if (!sameLatinWord && !trailingPunct) break;
            j++;
        }
        if (j > i) {
            let groupStart = out[i].wordStart;
            let groupEnd = out[i].wordEnd;
            for (let k = i + 1; k <= j; k++) {
                if (out[k].wordStart < groupStart) groupStart = out[k].wordStart;
                if (out[k].wordEnd > groupEnd) groupEnd = out[k].wordEnd;
            }
            for (let k = i; k <= j; k++) {
                out[k].groupStart = groupStart;
                out[k].groupEnd = groupEnd;
            }
        }
        i = j + 1;
    }
    return attachNextGroupTiming(out);
};

const foldWhitespaceTokens = (tokens) => {
    if (!Array.isArray(tokens) || tokens.length === 0) return tokens;

    const out = [];
    let leadingWs = "";
    const MAX_LEGATO_SPACE_MS = 550;

    for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (!tok) continue;
        const text = String(tok.word ?? "");
        if (/\S/.test(text)) {
            const copy = { ...tok };
            if (leadingWs) {
                copy.word = leadingWs + text;
                leadingWs = "";
            }
            out.push(copy);
            continue;
        }

        if (out.length === 0) {
            leadingWs += text;
            continue;
        }

        const prev = out[out.length - 1];
        prev.word += text;

        let nextVisStart = null;
        for (let j = i + 1; j < tokens.length; j++) {
            if (tokens[j] && /\S/.test(String(tokens[j].word ?? ""))) {
                if (Number.isFinite(tokens[j].wordStart)) nextVisStart = tokens[j].wordStart;
                break;
            }
        }

        const rawWsEnd = Math.max(prev.wordEnd, Number.isFinite(tok.wordEnd) ? tok.wordEnd : prev.wordEnd);
        const boundedEnd = Number.isFinite(nextVisStart) ? Math.min(rawWsEnd, nextVisStart) : rawWsEnd;
        const baseEnd = Number.isFinite(prev._baseWordEnd) ? prev._baseWordEnd : prev.wordEnd;
        if (!Number.isFinite(prev._baseWordEnd)) prev._baseWordEnd = baseEnd;

        const gapFromBase = Math.max(0, boundedEnd - baseEnd);
        if (gapFromBase > 0) {
            const extendMs =
                gapFromBase <= MAX_LEGATO_SPACE_MS
                    ? gapFromBase
                    : Math.min(MAX_LEGATO_SPACE_MS, Math.round(gapFromBase * 0.45));
            const nextEnd = Math.max(prev.wordEnd, baseEnd + extendMs);
            if (nextEnd > prev.wordEnd) {
                prev.wordEnd = nextEnd;
                prev.duration = Math.max(0, prev.wordEnd - prev.wordStart);
            }
        }
    }

    for (let i = 0; i < out.length; i++) {
        if (Object.prototype.hasOwnProperty.call(out[i], "_baseWordEnd")) {
            delete out[i]._baseWordEnd;
        }
    }
    if (leadingWs && out.length > 0) {
        out[0].word = leadingWs + out[0].word;
    }
    return out;
};

const normalizeKaraokeWords = (rawWords, textProp, lineStartTime = 0, lineEndTime) => {
    const source =
        Array.isArray(rawWords) && rawWords.length > 0
            ? rawWords
            : Array.isArray(textProp) && textProp.length > 0
              ? textProp
              : null;

    if (!source) {
        const plain = typeof textProp === "string" ? textProp : "";
        if (!plain) return [];
        const start = Number.isFinite(Number(lineStartTime)) ? Number(lineStartTime) : 0;
        const end = Number.isFinite(Number(lineEndTime)) ? Math.max(start, Number(lineEndTime)) : start + 400;
        return [{
            word: plain,
            wordStart: start,
            wordEnd: end,
            duration: Math.max(0, end - start),
            isHtml: false,
            isLineFallback: true,
        }];
    }

    let cursor = Number.isFinite(Number(lineStartTime)) ? Number(lineStartTime) : 0;
    const mapped = source.map((item, index) => {
        const entry = typeof item === "string" ? { word: item } : item || {};
        const wordText = typeof entry.word === "string" ? entry.word : String(entry.word ?? "");
        const wordStart = Number.isFinite(Number(entry.startTime)) ? Number(entry.startTime) : cursor;
        const nextWordStart = Number.isFinite(Number(source[index + 1]?.startTime)) ? Number(source[index + 1].startTime) : null;

        let wordEnd;
        if (Number.isFinite(Number(entry.endTime))) {
            wordEnd = Math.max(wordStart, Number(entry.endTime));
        } else if (Number.isFinite(Number(entry.time))) {
            wordEnd = wordStart + Math.max(0, Number(entry.time));
        } else if (nextWordStart !== null) {
            wordEnd = Math.max(wordStart, nextWordStart);
        } else if (index === source.length - 1 && Number.isFinite(Number(lineEndTime))) {
            wordEnd = Math.max(wordStart, Number(lineEndTime));
        } else {
            wordEnd = wordStart + 350;
        }

        cursor = Math.max(cursor, wordEnd);
        return {
            word: wordText,
            wordStart,
            wordEnd,
            duration: Math.max(0, wordEnd - wordStart),
            isHtml: false,
        };
    });

    if (mapped.length === 1 && /\S\s+\S/.test((mapped[0].word || "").trim())) {
        return [{ ...mapped[0], isLineFallback: true }];
    }

    return subdivideSimultaneousTokens(splitMultiWordTokens(foldWhitespaceTokens(mapped)));
};

const alignSegmentsToTimedTokens = (tokens, segments, useCoreOnly) => {
    const weightOf = (s) => (useCoreOnly ? stripKaraokePunct(s).length : normalizeKaraokeCompare(s).length);
    const units = [];
    for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg.isRuby) {
            units.push({ isRuby: true, baseText: seg.baseText, html: seg.html });
        } else {
            const chars = Array.from(seg.baseText || "");
            for (let c = 0; c < chars.length; c++) {
                units.push({ isRuby: false, baseText: chars[c], html: chars[c] });
            }
        }
    }

    const out = [];
    let tIdx = 0;
    let sIdx = 0;
    let tWeight = 0;
    let sWeight = 0;
    let pendingPrefix = [];

    while (tIdx < tokens.length && sIdx < units.length) {
        const tokW = weightOf(tokens[tIdx].word);
        if (tokW === 0) {
            tIdx++;
            continue;
        }
        const unitW = weightOf(units[sIdx].baseText);
        if (unitW === 0) {
            pendingPrefix.push(units[sIdx++]);
            continue;
        }

        const groupTokStart = tIdx;
        const groupUnits = pendingPrefix.splice(0);
        groupUnits.push(units[sIdx]);
        let tEnd = tWeight + tokW;
        let sEnd = sWeight + unitW;

        while (tEnd !== sEnd) {
            if (tEnd < sEnd) {
                tIdx++;
                if (tIdx >= tokens.length) break;
                tEnd += weightOf(tokens[tIdx].word);
            } else {
                sIdx++;
                if (sIdx >= units.length) break;
                groupUnits.push(units[sIdx]);
                sEnd += weightOf(units[sIdx].baseText);
            }
        }

        const groupTokEnd = Math.min(tIdx, tokens.length - 1);
        let nextUnitIdx = Math.min(sIdx + 1, units.length);
        // Pull trailing whitespace/closing punctuation into the completed token, stopping before opening brackets.
        let sawSpace = false;
        while (nextUnitIdx < units.length && weightOf(units[nextUnitIdx].baseText) === 0) {
            const ch = units[nextUnitIdx].baseText;
            if (sawSpace && KARAOKE_OPENING_PUNCT_RE.test(ch)) break;
            if (/\s/.test(ch)) sawSpace = true;
            groupUnits.push(units[nextUnitIdx++]);
        }

        const groupHasRuby = groupUnits.some((u) => u.isRuby);
        const wordText = groupUnits.map((u) => u.baseText).join("");
        const wordStart = tokens[groupTokStart].wordStart;
        const wordEnd = tokens[groupTokEnd].wordEnd;
        const allEstimated = tokens.slice(groupTokStart, groupTokEnd + 1).every((t) => t.isEstimated);
        out.push({
            word: wordText,
            ...(groupHasRuby ? { html: groupUnits.map((u) => (u.isRuby ? u.html : escapeHtmlPlain(u.baseText))).join(""), isHtml: true } : { isHtml: false }),
            wordStart,
            wordEnd,
            duration: Math.max(0, wordEnd - wordStart),
            ...(allEstimated ? { isEstimated: true } : {}),
        });

        tWeight = tEnd;
        sWeight = sEnd;
        tIdx = groupTokEnd + 1;
        sIdx = nextUnitIdx;
    }

    if ((pendingPrefix.length > 0 || sIdx < units.length) && out.length > 0) {
        const tailUnits = [...pendingPrefix, ...units.slice(sIdx)];
        const prev = out[out.length - 1];
        const prevWordBefore = prev.word;
        const tailText = tailUnits.map((u) => u.baseText).join("");
        const hasTailRuby = tailUnits.some((u) => u.isRuby);
        prev.word = prevWordBefore + tailText;
        if (prev.isHtml || hasTailRuby) {
            const prevHtml = prev.isHtml ? prev.html : escapeHtmlPlain(prevWordBefore);
            prev.html = prevHtml + tailUnits.map((u) => (u.isRuby ? u.html : escapeHtmlPlain(u.baseText))).join("");
            prev.isHtml = true;
        }
    }

    while (tIdx < tokens.length) {
        if (weightOf(tokens[tIdx].word) > 0) {
            out.push(tokens[tIdx]);
        }
        tIdx++;
    }

    return out;
};

const escapeHtmlPlain = (str) =>
    String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

const alignPhoneticPiecesToTokens = (tokens, propJoined, tokensJoined) => {
    if (!tokens || tokens.length < 2) return null;
    if (!/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(tokensJoined)) return null;
    if (
        /[ăâđêôơưĂÂĐÊÔƠƯ]/.test(propJoined) ||
        /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(propJoined) ||
        !/^[a-zA-Z0-9\s.,!?'"()\-–—~:;āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüĀÁǍÀĒÉĚÈĪÍǏÌŌÓǑÒŪÚǓÙÜ]+$/.test(propJoined)
    ) {
        return null;
    }
    const nonWsTokens = tokens.filter((t) => /\S/.test(t?.word || ""));
    const rawPieces = splitFallbackPlainPieces(propJoined);
    const nonWsPieces = rawPieces.filter((p) => /\S/.test(p?.word || ""));
    if (nonWsTokens.length < 2 || nonWsTokens.length !== nonWsPieces.length) return null;

    return annotateWordGroups(
        nonWsPieces.map((piece, idx) => {
            const src = nonWsTokens[idx];
            return {
                word: piece.word,
                isHtml: false,
                isEstimated: true,
                isFallbackWord: true,
                wordStart: src.wordStart,
                wordEnd: src.wordEnd,
                duration: Math.max(0, src.wordEnd - src.wordStart),
            };
        })
    );
};

const resolveKaraokeDisplayTokens = (tokens, textProp, lineStartTime = 0, lineEndTime) => {
    if (!Array.isArray(tokens) || tokens.length === 0) {
        return typeof textProp === "string" && textProp
            ? normalizeKaraokeWords(null, textProp, lineStartTime, lineEndTime)
            : [];
    }

    if (typeof textProp !== "string" || !textProp.trim()) {
        if (tokens.length === 1 && tokens[0]?.isLineFallback) return tokens;
        return annotateWordGroups(tokens);
    }

    const hasRuby = /<ruby\b/i.test(textProp);
    const segments = hasRuby
        ? parseRubyDisplaySegments(textProp)
        : [{ isRuby: false, baseText: stripTagsPlain(textProp), html: textProp }];

    if (tokens.length === 1 && tokens[0]?.isLineFallback) {
        const firstStart = tokens[0].wordStart;
        const lastEnd = tokens[0].wordEnd;
        const duration = Math.max(0, lastEnd - firstStart);
        if (hasRuby) {
            const sanitized = typeof Utils !== "undefined" && Utils?.rubyTextToHTML ? Utils.rubyTextToHTML(textProp) : textProp;
            return [{ word: stripTagsPlain(textProp), html: sanitized, isHtml: true, isLineFallback: true, wordStart: firstStart, wordEnd: lastEnd, duration }];
        }
        return [{ word: stripTagsPlain(textProp), isHtml: false, isLineFallback: true, wordStart: firstStart, wordEnd: lastEnd, duration }];
    }

    const propJoined = segments.map((s) => s.baseText).join("");
    const tokensJoined = tokens.map((t) => t.word).join("");
    const propNorm = normalizeKaraokeCompare(propJoined);
    const tokensNorm = normalizeKaraokeCompare(tokensJoined);
    const propCore = stripKaraokePunct(propJoined);
    const tokensCore = stripKaraokePunct(tokensJoined);

    const exactNonWsMatch = propNorm === tokensNorm;
    const coreMatch = propCore.length > 0 && propCore === tokensCore;

    // Respect replaced translation & sub-line phonetic/translation text instead of overwriting with source words.
    if (!exactNonWsMatch && !coreMatch) {
        if (propCore.length === 0 && tokensCore.length === 0 && !hasRuby) {
            return annotateWordGroups(tokens);
        }
        if (!hasRuby) {
            const alignedPhonetic = alignPhoneticPiecesToTokens(tokens, propJoined, tokensJoined);
            if (alignedPhonetic) return alignedPhonetic;
        }
        const firstStart = tokens[0].wordStart;
        const lastEnd = Math.max(
            tokens[tokens.length - 1].wordEnd,
            Number.isFinite(Number(lineEndTime)) ? Number(lineEndTime) : 0
        );
        const duration = Math.max(0, lastEnd - firstStart);
        if (hasRuby) {
            const sanitized = typeof Utils !== "undefined" && Utils?.rubyTextToHTML ? Utils.rubyTextToHTML(textProp) : textProp;
            return [{ word: propNorm, html: sanitized, isHtml: true, isLineFallback: true, wordStart: firstStart, wordEnd: lastEnd, duration }];
        }
        return [{ word: stripTagsPlain(textProp), isHtml: false, isLineFallback: true, wordStart: firstStart, wordEnd: lastEnd, duration }];
    }

    if (!hasRuby && exactNonWsMatch) {
        return annotateWordGroups(tokens);
    }

    return annotateWordGroups(alignSegmentsToTimedTokens(tokens, segments, !exactNonWsMatch));
};

const KARAOKE_LINE_RELEASE_MS = 340;
const KARAOKE_EASE_MIN_MS = 300;
const KARAOKE_EASE_FULL_MS = 520;
const KARAOKE_BRIDGE_MAX_GAP_MS = 90;
const KARAOKE_PEAK_LIFT_EM = -0.10;
const KARAOKE_DEFAULT_BPM = 96;
const KARAOKE_FULL_PEAK_MIN_MS = 420;
const KARAOKE_RELEASE_MIN_MS = 520;
const KARAOKE_RELEASE_MAX_MS = 880;
const KARAOKE_BOTTOM_RATIO = 0.28;
const KARAOKE_FALL_SPLIT = 0.54;

const clampKaraokeBpm = (tempoBpm) => {
    const bpm = Number(tempoBpm);
    const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : KARAOKE_DEFAULT_BPM;
    return Math.max(60, Math.min(155, safeBpm));
};

const getKaraokeTempoScale = (tempoBpm) => Math.max(0.76, Math.min(1.65, 108 / clampKaraokeBpm(tempoBpm)));

const countVisibleGlyphs = (str) => Array.from(String(str || "").replace(/\s+/g, "")).length || 1;

const extendKaraokeFinalWord = (tokens, lineEndTime, nextLineStartTime) => {
    if (!Array.isArray(tokens) || tokens.length === 0) return tokens;
    if (tokens.length === 1 && tokens[0].isLineFallback) return tokens;

    const lastIdx = tokens.length - 1;
    const last = tokens[lastIdx];
    const rawEnd = last.wordEnd;
    if (!Number.isFinite(rawEnd)) return tokens;

    const nextStart = Number.isFinite(Number(nextLineStartTime)) ? Number(nextLineStartTime) : null;
    const declaredEnd = Number.isFinite(Number(lineEndTime)) ? Number(lineEndTime) : null;
    let extendedEnd = rawEnd;

    if (nextStart !== null && nextStart > rawEnd) {
        const gap = nextStart - rawEnd;
        const maxAllowedEnd = Math.max(rawEnd, nextStart - (gap >= 450 ? 280 : 90));
        const declaredCap = declaredEnd !== null && declaredEnd > rawEnd
            ? Math.min(declaredEnd, Math.max(rawEnd, nextStart - 90))
            : rawEnd;
        const rawDur = Math.max(0, rawEnd - last.wordStart);
        const sustainAdd = rawDur < 900
            ? (gap <= 1000 ? Math.min(gap * 0.72, 700) : Math.min(gap * 0.42, 700))
            : Math.min(gap * 0.25, 240);
        extendedEnd = Math.min(maxAllowedEnd, Math.max(rawEnd, declaredCap, Math.round(rawEnd + sustainAdd)));
    } else if (nextStart === null && declaredEnd !== null && declaredEnd > rawEnd) {
        extendedEnd = Math.min(declaredEnd, rawEnd + 700);
    }

    if (extendedEnd <= rawEnd) return tokens;

    const targetGroupStart = Number.isFinite(last.groupStart) ? last.groupStart : last.wordStart;
    const targetGroupEnd = Number.isFinite(last.groupEnd) ? last.groupEnd : rawEnd;
    const hasGroupStart = Number.isFinite(last.groupStart);
    const hasGroupEnd = Number.isFinite(last.groupEnd);

    return tokens.map((tok, idx) => {
        const isLast = idx === lastIdx;
        const inLastGroup = isLast || (hasGroupStart && tok.groupStart === targetGroupStart && tok.groupEnd === targetGroupEnd);
        const pointsToLastGroup = tok.nextGroupStart === targetGroupStart && tok.nextGroupEnd === targetGroupEnd;
        if (!isLast && !inLastGroup && !pointsToLastGroup) return tok;

        const nextTok = { ...tok };
        if (isLast) {
            nextTok.wordEnd = extendedEnd;
            nextTok.duration = Math.max(0, extendedEnd - tok.wordStart);
        }
        if (inLastGroup && (isLast || hasGroupEnd)) {
            nextTok.groupEnd = extendedEnd;
        }
        if (pointsToLastGroup) {
            nextTok.nextGroupEnd = extendedEnd;
        }
        return nextTok;
    });
};

const computeLineRelease = (pos, tokens, nextLineStartTime) => {
    if (!Array.isArray(tokens) || tokens.length === 0) {
        return { lineRelease: 0, lineAlpha: "1.000" };
    }
    const effectiveLineEnd = tokens[tokens.length - 1].wordEnd;
    const nextStart = Number.isFinite(Number(nextLineStartTime)) ? Number(nextLineStartTime) : null;
    const gapAfterLine = nextStart !== null ? nextStart - effectiveLineEnd : 0;
    if (!Number.isFinite(effectiveLineEnd) || gapAfterLine <= 140 || pos <= effectiveLineEnd) {
        return { lineRelease: 0, lineAlpha: "1.000" };
    }
    const t = Math.min(1, Math.max(0, (pos - effectiveLineEnd) / KARAOKE_LINE_RELEASE_MS));
    const lineRelease = 0.5 * (1 - Math.cos(Math.PI * t));
    return {
        lineRelease,
        lineAlpha: (1 - 0.42 * lineRelease).toFixed(3),
    };
};

const computeWordState = (
    pos,
    wordStart,
    wordEnd,
    glyphCount = 1,
    _lineRelease = 0,
    groupStart = wordStart,
    groupEnd = wordEnd,
    liftScale = 1,
    tempoBpm = KARAOKE_DEFAULT_BPM,
    prevWordEnd = null
) => {
    const dur = wordEnd - wordStart;
    let progress;
    if (pos < wordStart) {
        progress = 0;
    } else if (dur <= 0 || pos >= wordEnd) {
        progress = 1;
    } else {
        const rawProgress = (pos - wordStart) / dur;
        // Blend smoothly from constant-velocity linear on fast words (<=220ms) into a gentle
        // C1 ease-out tail on sustained words (>=400ms), avoiding fast-sprint -> stop stutters.
        if (dur > KARAOKE_EASE_MIN_MS) {
            const minLinearFraction = glyphCount >= 18 ? 0.78 : 0.56;
            const durWeight = Math.min(1, Math.max(0, (dur - 160) / 620));
            const k = Math.max(minLinearFraction, 0.74 - 0.18 * durWeight);
            const easedProgress =
                rawProgress <= k
                    ? (2 * rawProgress) / (1 + k)
                    : 1 - ((1 - rawProgress) * (1 - rawProgress)) / (1 - k * k);
            const blendT = Math.min(1, Math.max(0, (dur - KARAOKE_EASE_MIN_MS) / (KARAOKE_EASE_FULL_MS - KARAOKE_EASE_MIN_MS)));
            const easeBlend = blendT * blendT * (3 - 2 * blendT);
            progress = rawProgress + easeBlend * (easedProgress - rawProgress);
        } else {
            progress = rawProgress;
        }
    }

    // Keep transition feather around ~1-1.5 glyphs so long phrases stay crisp and legible
    const fadePct = Math.min(34, Math.max(6, Math.round(92 / Math.max(2, glyphCount))));
    const seamGap = Number.isFinite(prevWordEnd) ? wordStart - prevWordEnd : Infinity;
    const hasPrevBridge = dur > 30 && seamGap <= KARAOKE_BRIDGE_MAX_GAP_MS && seamGap >= -40;

    let maskStart;
    let maskEnd;
    if (pos < wordStart) {
        if (hasPrevBridge) {
            const clampedGap = Math.max(0, seamGap);
            const bridgeLeadMs = Math.min(115, Math.max(24, dur * (fadePct / 100) + clampedGap * 0.45));
            const leadStart = wordStart - bridgeLeadMs;
            if (pos > leadStart) {
                const leadRatio = Math.max(0, Math.min(1, (pos - leadStart) / bridgeLeadMs));
                maskStart = -(1 - leadRatio) * fadePct;
                maskEnd = leadRatio * fadePct;
            } else {
                maskStart = 0;
                maskEnd = 0;
            }
        } else {
            maskStart = 0;
            maskEnd = 0;
        }
    } else if (dur <= 0 || pos >= wordEnd) {
        maskStart = 100;
        maskEnd = 100;
    } else if (hasPrevBridge) {
        maskStart = progress * 100;
        maskEnd = maskStart + fadePct;
    } else {
        maskEnd = progress * (100 + fadePct);
        maskStart = maskEnd - fadePct;
    }

    const gStart = Number.isFinite(groupStart) ? groupStart : wordStart;
    const gEnd = Number.isFinite(groupEnd) ? groupEnd : wordEnd;
    const gDur = Math.max(0, gEnd - gStart);
    const gElapsed = pos - gStart;
    const isStarted = pos >= wordStart;
    const isCurrent = pos >= wordStart && pos < wordEnd;
    const isSung = pos >= wordEnd;

    let rawLift = 0;
    if (gElapsed >= 0 && gDur > 30) {
        const clampedBpm = clampKaraokeBpm(tempoBpm);
        const tempoScale = getKaraokeTempoScale(clampedBpm);
        // Attenuate vertical amplitude gently on upbeat/rapid tracks & fast lines (~55-70%)
        // so fast consecutive syllables remain calm and legible while slow lines keep full 100% lift.
        const bpmExcess = Math.max(0, Math.min(1, (clampedBpm - 104) / 48));
        const paceLiftScale = 1 - 0.34 * bpmExcess;
        const durRatio = Math.min(1, gDur / KARAOKE_FULL_PEAK_MIN_MS);
        const durLiftScale = 0.62 + 0.38 * Math.pow(durRatio, 0.85);
        const peakLift = KARAOKE_PEAK_LIFT_EM * paceLiftScale * durLiftScale;

        if (gElapsed < gDur) {
            const u = gElapsed / gDur;
            // Climb smoothly across the word's entire active duration up to peak (zero motionless plateau)
            rawLift = peakLift * (1 - Math.pow(1 - u, 2.05));
        } else {
            const tAfter = gElapsed - gDur;
            const tScale = Math.max(0.80, Math.min(1.18, tempoScale));
            const releaseMs = Math.max(
                KARAOKE_RELEASE_MIN_MS,
                Math.min(KARAOKE_RELEASE_MAX_MS, Math.round((600 + Math.min(240, gDur * 0.16)) * tScale))
            );
            if (tAfter < releaseMs) {
                const s = tAfter / releaseMs;
                if (s <= KARAOKE_FALL_SPLIT) {
                    const a = s / KARAOKE_FALL_SPLIT;
                    const drop = 0.5 * (1 - Math.cos(Math.PI * Math.pow(a, 1.15)));
                    rawLift = peakLift * (1 - (1 + KARAOKE_BOTTOM_RATIO) * drop);
                } else {
                    const b = (s - KARAOKE_FALL_SPLIT) / (1 - KARAOKE_FALL_SPLIT);
                    const rebound = 0.5 * (1 - Math.cos(Math.PI * Math.pow(b, 0.92)));
                    rawLift = peakLift * (-KARAOKE_BOTTOM_RATIO * (1 - rebound));
                }
            }
        }
    }

    const liftNum = rawLift * liftScale;

    return {
        progressPct: `${(progress * 100).toFixed(2)}%`,
        maskStartPct: `${(pos < wordStart && maskStart < 0 ? maskStart : Math.max(0, maskStart)).toFixed(2)}%`,
        maskEndPct: `${Math.max(0, maskEnd).toFixed(2)}%`,
        liftEm: `${(Math.abs(liftNum) < 1e-6 ? 0 : liftNum).toFixed(4)}em`,
        scale: "1.0000",
        glowAlpha: "0.000",
        isStarted,
        isCurrent,
        isSung,
    };
};

const getTokenLiftScale = (token, glyphCount, isSubLine = false) => {
    if (isSubLine) {
        let scale = 0.35;
        if (glyphCount > 7) {
            const lenAtten = Math.max(0.75, 1 - (glyphCount - 7) * 0.03);
            scale *= lenAtten;
        }
        return scale;
    }
    if (token.isFallbackWord) return 0.72;
    let scale = token.isEstimated ? 0.82 : 1;
    if (glyphCount > 7) {
        const lenAtten = Math.max(0.75, 1 - (glyphCount - 7) * 0.03);
        scale = Math.min(scale, lenAtten);
    }
    return scale;
};

const getKaraokeTokenAppearance = (token, pos, lineRelease = 0, tempoBpm = KARAOKE_DEFAULT_BPM, isSubLine = false) => {
    const hasVisibleChar = /\S/.test(token.word || "");
    const glyphCount = hasVisibleChar ? countVisibleGlyphs(token.word) : 1;
    const groupStart = Number.isFinite(token.groupStart) ? token.groupStart : token.wordStart;
    const groupEnd = Number.isFinite(token.groupEnd) ? token.groupEnd : token.wordEnd;
    const liftScale = getTokenLiftScale(token, glyphCount, isSubLine);
    const state = computeWordState(
        pos,
        token.wordStart,
        token.wordEnd,
        glyphCount,
        lineRelease,
        groupStart,
        groupEnd,
        liftScale,
        tempoBpm,
        token.prevWordEnd ?? null
    );
    const isActiveCurrent = hasVisibleChar && state.isCurrent;
    const isActiveSung = hasVisibleChar && state.isSung;
    const className = [
        "lyrics-lyricsContainer-Karaoke-Word",
        state.isStarted ? "lyrics-lyricsContainer-Karaoke-WordActive" : "",
        isActiveCurrent ? "is-current" : "",
        isActiveSung ? "is-sung" : "",
        token.isHtml ? "lyrics-karaoke-has-ruby" : "",
        token.isEstimated ? "is-estimated" : "",
        token.isFallbackWord ? "is-fallback-token" : "",
    ]
        .filter(Boolean)
        .join(" ");

    return {
        state: hasVisibleChar ? state : { ...state, liftEm: "0.0000em" },
        hasVisibleChar,
        isActiveCurrent,
        isActiveSung,
        className,
    };
};

const splitFallbackPlainPieces = (text) => {
    if (!text) return [];
    const wordMatches = text.match(/^\s*\S+\s*|\S+\s*|\s+$/g);
    if (!wordMatches) return [{ word: text, isHtml: false }];
    if (wordMatches.length === 1 && !/\s/.test(wordMatches[0])) {
        const chars = Array.from(wordMatches[0]);
        if (chars.length <= 6) return [{ word: wordMatches[0], isHtml: false }];
        const chunks = [];
        for (let i = 0; i < chars.length; i += 2) {
            const slice = chars.slice(i, i + 2).join("");
            if (chunks.length > 0 && slice.length === 1 && KARAOKE_CLOSING_PUNCT_RE.test(slice)) {
                chunks[chunks.length - 1].word += slice;
            } else {
                chunks.push({ word: slice, isHtml: false });
            }
        }
        return chunks;
    }
    return wordMatches.map((piece) => ({ word: piece, isHtml: false }));
};

const expandFallbackDisplayTokens = (fallbackToken) => {
    const start = Number.isFinite(Number(fallbackToken?.wordStart)) ? Number(fallbackToken.wordStart) : 0;
    const end = Number.isFinite(Number(fallbackToken?.wordEnd)) ? Math.max(start, Number(fallbackToken.wordEnd)) : start + 400;
    const pieces = [];

    if (fallbackToken?.isHtml && typeof fallbackToken.html === "string" && /<ruby\b/i.test(fallbackToken.html)) {
        const segments = parseRubyDisplaySegments(fallbackToken.html);
        for (let i = 0; i < segments.length; i++) {
            const seg = segments[i];
            if (seg.isRuby) {
                pieces.push({ word: seg.baseText, html: seg.html, isHtml: true });
            } else {
                pieces.push(...splitFallbackPlainPieces(seg.baseText));
            }
        }
    } else {
        pieces.push(...splitFallbackPlainPieces(fallbackToken?.word || ""));
    }

    if (pieces.length === 0) {
        return [{ ...fallbackToken, isFallbackWord: true, isEstimated: true }];
    }

    const totalDur = Math.max(0, end - start);
    const weights = pieces.map((p) => (/\S/.test(p.word) ? countVisibleGlyphs(p.word) : 0));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0) || pieces.length;
    let acc = 0;
    let cursor = start;

    return attachNextGroupTiming(pieces.map((piece, idx) => {
        const w = weights[idx];
        acc += w;
        const isLast = idx === pieces.length - 1;
        const segEnd = w === 0 && !isLast ? cursor : (isLast ? end : Math.round(start + (totalDur * acc) / totalWeight));
        const clampedEnd = Math.max(cursor, Math.min(end, segEnd));
        const outToken = {
            ...piece,
            wordStart: cursor,
            wordEnd: clampedEnd,
            groupStart: cursor,
            groupEnd: clampedEnd,
            duration: Math.max(0, clampedEnd - cursor),
            isEstimated: true,
            isFallbackWord: true,
        };
        cursor = clampedEnd;
        return outToken;
    }));
};

const getTokenRangeBounds = (tokens) => {
    let firstStart = Infinity;
    let lastEnd = -Infinity;
    for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (!t) continue;
        const s = Number.isFinite(t.groupStart) ? t.groupStart : t.wordStart;
        const e = Number.isFinite(t.groupEnd) ? t.groupEnd : t.wordEnd;
        if (Number.isFinite(s) && s < firstStart) firstStart = s;
        if (Number.isFinite(e) && e > lastEnd) lastEnd = e;
    }
    return { firstStart, lastEnd };
};

const renderKaraokeWordList = (tokens, pos, lineRelease, lineAlpha, keyPrefix = "", wordRefs = null, tempoBpm = KARAOKE_DEFAULT_BPM, isLineActive = true, isSubLine = false) => {
    const { firstStart, lastEnd } = getTokenRangeBounds(tokens);
    const isSingingOverlap = !isLineActive && Number.isFinite(firstStart) && Number.isFinite(lastEnd) && pos >= firstStart && pos < lastEnd;
    const nodes = [];
    let prevEndedWithSpace = false;

    for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index];
        const rawWord = String(token?.word ?? "");
        if (!/\S/.test(rawWord)) {
            if (wordRefs) wordRefs.current[index] = null;
            if (nodes.length > 0 && !prevEndedWithSpace && rawWord.length > 0) {
                nodes.push(" ");
                prevEndedWithSpace = true;
            }
            continue;
        }

        const hasLeadSpace = /^[ \t\r\n]+/.test(rawWord);
        const hasTrailSpace = /[ \t\r\n]+$/.test(rawWord);
        if (hasLeadSpace && nodes.length > 0 && !prevEndedWithSpace) {
            nodes.push(" ");
        }

        const trimmedWord = rawWord.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
        const trimmedHtml = token.isHtml ? String(token.html || "").replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "") : null;

        const { state, className } = getKaraokeTokenAppearance(token, pos, lineRelease, tempoBpm, isSubLine);
        const finalClassName = isSingingOverlap ? `${className} is-singing-overlap` : className;
        nodes.push(
            react.createElement(
                "span",
                {
                    key: `${keyPrefix}${index}`,
                    ...(wordRefs ? { ref: (el) => { wordRefs.current[index] = el; } } : {}),
                    className: finalClassName,
                    style: {
                        "--word-progress": state.progressPct,
                        "--word-mask-start": state.maskStartPct,
                        "--word-mask-end": state.maskEndPct,
                        "--word-lift": state.liftEm,
                        "--word-scale": state.scale,
                        "--word-glow-alpha": state.glowAlpha,
                        "--karaoke-line-alpha": lineAlpha,
                        "--word-duration": `${token.duration}ms`,
                    },
                    ...(token.isHtml ? { dangerouslySetInnerHTML: { __html: trimmedHtml } } : {}),
                },
                token.isHtml ? null : trimmedWord
            )
        );
        prevEndedWithSpace = false;

        if (hasTrailSpace && index < tokens.length - 1) {
            nodes.push(" ");
            prevEndedWithSpace = true;
        }
    }

    return nodes;
};

const renderKaraokeTokens = ({ tokens, pos, nextLineStartTime, keyPrefix = "", wordRefs = null, fallbackTokens = null, tempoBpm = KARAOKE_DEFAULT_BPM, isLineActive = true, isSubLine = false }) => {
    const readyTokens = tokens.length === 1 && tokens[0]?.isLineFallback ? tokens : attachNextGroupTiming(tokens);
    const { lineRelease, lineAlpha } = isLineActive
        ? computeLineRelease(pos, readyTokens, nextLineStartTime)
        : { lineRelease: 0, lineAlpha: "1.000" };
    if (readyTokens.length === 1 && readyTokens[0]?.isLineFallback) {
        const expanded = fallbackTokens || expandFallbackDisplayTokens(readyTokens[0]);
        return react.createElement(
            "span",
            {
                key: `${keyPrefix}fallback`,
                className: "lyrics-lyricsContainer-Karaoke-LineFallback",
                style: { "--karaoke-line-alpha": lineAlpha },
            },
            renderKaraokeWordList(expanded, pos, lineRelease, lineAlpha, `${keyPrefix}fb-`, wordRefs, tempoBpm, isLineActive, isSubLine)
        );
    }

    return renderKaraokeWordList(readyTokens, pos, lineRelease, lineAlpha, keyPrefix, wordRefs, tempoBpm, isLineActive, isSubLine);
};

const KaraokeActiveLine = react.memo(({ tokens, lineKey, nextLineStartTime, tempoBpm, isLineActive = true, isSubLine = false }) => {
    const wordRefs = useRef([]);
    const lastPosRef = useRef(null);
    const settledBucketRef = useRef(null);
    const isLineFallback = tokens.length === 1 && Boolean(tokens[0]?.isLineFallback);
    const effectiveTokens = useMemo(
        () => (isLineFallback ? expandFallbackDisplayTokens(tokens[0]) : attachNextGroupTiming(tokens)),
        [isLineFallback, tokens]
    );
    const { firstStart, lastEnd } = useMemo(() => getTokenRangeBounds(effectiveTokens), [effectiveTokens]);

    const syncWords = useCallback((pos) => {
        const { lineRelease, lineAlpha } = isLineActive
            ? computeLineRelease(pos, tokens, nextLineStartTime)
            : { lineRelease: 0, lineAlpha: "1.000" };
        const isSingingOverlap = !isLineActive && Number.isFinite(firstStart) && Number.isFinite(lastEnd) && pos >= firstStart && pos < lastEnd;
        wordRefs.current.length = effectiveTokens.length;
        for (let i = 0; i < effectiveTokens.length; i++) {
            const el = wordRefs.current[i];
            const token = effectiveTokens[i];
            if (!el || !token) continue;
            el.style.setProperty("--karaoke-line-alpha", lineAlpha);
            const { state, isActiveCurrent, isActiveSung } = getKaraokeTokenAppearance(token, pos, lineRelease, tempoBpm, isSubLine);
            el.style.setProperty("--word-progress", state.progressPct);
            el.style.setProperty("--word-mask-start", state.maskStartPct);
            el.style.setProperty("--word-mask-end", state.maskEndPct);
            el.style.setProperty("--word-lift", state.liftEm);
            el.style.setProperty("--word-scale", state.scale);
            el.style.setProperty("--word-glow-alpha", state.glowAlpha);
            el.classList.toggle("lyrics-lyricsContainer-Karaoke-WordActive", state.isStarted);
            el.classList.toggle("is-current", isActiveCurrent);
            el.classList.toggle("is-sung", isActiveSung);
            el.classList.toggle("is-singing-overlap", isSingingOverlap);
        }
    }, [tokens, effectiveTokens, nextLineStartTime, tempoBpm, isLineActive, isSubLine, firstStart, lastEnd]);

    react.useLayoutEffect(() => {
        const pos = getSyncedPlaybackPosition();
        lastPosRef.current = pos;
        settledBucketRef.current = null;
        syncWords(pos);
    }, [syncWords, lineKey]);

    useTrackPosition(() => {
        const nextPos = getSyncedPlaybackPosition();
        const isPaused = typeof Spicetify !== "undefined" ? Spicetify.Player?.data?.is_paused : false;
        if (isPaused && nextPos === lastPosRef.current) return;
        lastPosRef.current = nextPos;
        if (!isLineActive && Number.isFinite(firstStart) && Number.isFinite(lastEnd)) {
            const settleEnd = lastEnd + KARAOKE_RELEASE_MAX_MS;
            const bucket = nextPos < firstStart ? "before" : nextPos >= settleEnd ? "past" : null;
            if (bucket && settledBucketRef.current === bucket) return;
            syncWords(nextPos);
            settledBucketRef.current = bucket;
            return;
        }
        settledBucketRef.current = null;
        syncWords(nextPos);
    }, true);

    // Freeze React's VDOM structure per line/tokens so activeLineIndex re-renders never
    // clobber imperative 60fps word CSS vars/classes before useLayoutEffect syncs them.
    return useMemo(
        () =>
            renderKaraokeTokens({
                tokens,
                pos: -Infinity,
                nextLineStartTime,
                keyPrefix: `${lineKey || 0}-`,
                wordRefs,
                fallbackTokens: isLineFallback ? effectiveTokens : null,
                tempoBpm,
                isLineActive: false,
                isSubLine,
            }),
        [tokens, isLineFallback, effectiveTokens, lineKey, nextLineStartTime, tempoBpm, isSubLine]
    );
});

const getLineEffectiveBpm = (tokens, songBpm) => {
    const baseBpm = clampKaraokeBpm(songBpm);
    if (!Array.isArray(tokens) || tokens.length < 2) return baseBpm;
    const durs = [];
    for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (!t || !/\S/.test(t.word || "")) continue;
        const dur = (t.wordEnd ?? 0) - (t.wordStart ?? 0);
        if (dur >= 70 && dur <= 1200) durs.push(dur);
    }
    if (durs.length < 2) return baseBpm;
    durs.sort((a, b) => a - b);
    const medianDur = durs[Math.floor(durs.length / 2)];
    const lineBpm = Math.max(60, Math.min(155, 40000 / medianDur));
    return Math.round(0.65 * lineBpm + 0.35 * baseBpm);
};

const KaraokeLine = react.memo(({ words, text, isActive, keepSyncAlive = false, isSubLine = false, position, startTime, endTime, nextLineStartTime, tempoBpm }) => {
    const { displayTokens, lineTempoBpm } = useMemo(() => {
        const normalized = normalizeKaraokeWords(words, text, startTime, endTime);
        const resolved = resolveKaraokeDisplayTokens(normalized, text, startTime, endTime);
        return {
            displayTokens: extendKaraokeFinalWord(resolved, endTime, nextLineStartTime),
            lineTempoBpm: getLineEffectiveBpm(resolved, tempoBpm),
        };
    }, [words, text, startTime, endTime, nextLineStartTime, tempoBpm]);

    if (!isActive && !keepSyncAlive) {
        if (typeof text === "string") {
            if (/<ruby\b/i.test(text)) {
                const sanitized = typeof Utils !== "undefined" && Utils?.rubyTextToHTML ? Utils.rubyTextToHTML(text) : text;
                return react.createElement("span", { dangerouslySetInnerHTML: { __html: sanitized } });
            }
            return text;
        }
        return displayTokens.map((t) => t.word).join("");
    }

    if (typeof position === "number") {
        return renderKaraokeTokens({
            tokens: displayTokens,
            pos: position,
            nextLineStartTime,
            tempoBpm: lineTempoBpm,
            isLineActive: Boolean(isActive),
            isSubLine,
        });
    }

    return react.createElement(KaraokeActiveLine, {
        tokens: displayTokens,
        lineKey: `${startTime ?? 0}-${displayTokens.length}-${typeof text === "string" ? text.length : 0}`,
        nextLineStartTime,
        tempoBpm: lineTempoBpm,
        isLineActive: Boolean(isActive),
        isSubLine,
    });
});

KaraokeLine.normalizeWords = normalizeKaraokeWords;
KaraokeLine.resolveDisplayTokens = resolveKaraokeDisplayTokens;
KaraokeLine.computeWordState = computeWordState;
KaraokeLine.getTempoScale = getKaraokeTempoScale;

const SearchBar = class SearchBar extends react.Component {
    constructor() {
        super();
        this.state = {
            hidden: true,
            atNode: 0,
            foundNodes: [],
        };
        this.container = null;
    }

    componentDidMount() {
        this.viewPort =
            document.querySelector(".main-view-container .os-viewport") ??
            document.querySelector(".main-view-container__scroll-node");
        const mainView = document.querySelector("#main-view") ?? document.querySelector(".Root__main-view");
        this.mainViewOffsetTop = mainView?.offsetTop ?? 0;
        this.toggleCallback = () => {
            if (!(Spicetify.Platform.History.location.pathname === "/lyrics-plus" && this.container)) return;

            if (this.state.hidden) {
                this.setState({ hidden: false });
                this.container.focus();
            } else {
                this.setState({ hidden: true });
                this.container.blur();
            }
        };
        this.unFocusCallback = () => {
            this.container.blur();
            this.setState({ hidden: true });
        };
        this.loopThroughCallback = (event) => {
            if (!this.state.foundNodes.length) {
                return;
            }

            if (event.key === "Enter") {
                const dir = event.shiftKey ? -1 : 1;
                let atNode = this.state.atNode + dir;
                if (atNode < 0) {
                    atNode = this.state.foundNodes.length - 1;
                }
                atNode %= this.state.foundNodes.length;
                const rects = this.state.foundNodes[atNode].getBoundingClientRect();
                this.viewPort?.scrollBy(0, rects.y - 100);
                this.setState({ atNode });
            }
        };

        Spicetify.Mousetrap().bind("mod+shift+f", this.toggleCallback);
        Spicetify.Mousetrap(this.container).bind("mod+shift+f", this.toggleCallback);
        Spicetify.Mousetrap(this.container).bind("enter", this.loopThroughCallback);
        Spicetify.Mousetrap(this.container).bind("shift+enter", this.loopThroughCallback);
        Spicetify.Mousetrap(this.container).bind("esc", this.unFocusCallback);
    }

    componentWillUnmount() {
        Spicetify.Mousetrap().unbind("mod+shift+f", this.toggleCallback);
        Spicetify.Mousetrap(this.container).unbind("mod+shift+f", this.toggleCallback);
        Spicetify.Mousetrap(this.container).unbind("enter", this.loopThroughCallback);
        Spicetify.Mousetrap(this.container).unbind("shift+enter", this.loopThroughCallback);
        Spicetify.Mousetrap(this.container).unbind("esc", this.unFocusCallback);
    }

    getNodeFromInput(event) {
        const value = event.target.value.toLowerCase();
        if (!value) {
            this.setState({ foundNodes: [] });
            this.viewPort.scrollTo(0, 0);
            return;
        }

        const lyricsPage = document.querySelector(".lyrics-lyricsContainer-UnsyncedLyricsPage");
        const walker = document.createTreeWalker(
            lyricsPage,
            NodeFilter.SHOW_TEXT,
            (node) => {
                if (node.textContent.toLowerCase().includes(value)) {
                    return NodeFilter.FILTER_ACCEPT;
                }
                return NodeFilter.FILTER_REJECT;
            },
            false
        );

        const foundNodes = [];
        while (walker.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(walker.currentNode);
            foundNodes.push(range);
        }

        if (!foundNodes.length) {
            this.viewPort.scrollBy(0, 0);
        } else {
            const rects = foundNodes[0].getBoundingClientRect();
            this.viewPort.scrollBy(0, rects.y - 100);
        }

        this.setState({ foundNodes, atNode: 0 });
    }

    render() {
        let y = 0;
        let height = 0;
        if (this.state.foundNodes.length) {
            const node = this.state.foundNodes[this.state.atNode];
            const rects = node.getBoundingClientRect();
            y = rects.y + this.viewPort.scrollTop - this.mainViewOffsetTop;
            height = rects.height;
        }
        return react.createElement(
            "div",
            {
                className: `lyrics-Searchbar${this.state.hidden ? " hidden" : ""}`,
            },
            react.createElement("input", {
                ref: (c) => {
                    this.container = c;
                },
                onChange: this.getNodeFromInput.bind(this),
            }),
            react.createElement("svg", {
                width: 16,
                height: 16,
                viewBox: "0 0 16 16",
                fill: "currentColor",
                dangerouslySetInnerHTML: {
                    __html: Spicetify.SVGIcons.search,
                },
            }),
            react.createElement(
                "span",
                {
                    hidden: this.state.foundNodes.length === 0,
                },
                `${this.state.atNode + 1}/${this.state.foundNodes.length}`
            ),
            react.createElement("div", {
                className: "lyrics-Searchbar-highlight",
                style: {
                    "--search-highlight-top": `${y}px`,
                    "--search-highlight-height": `${height}px`,
                },
            })
        );
    }
};

function isInViewport(element) {
    const rect = element.getBoundingClientRect();
    return (
        rect.top >= 0 &&
        rect.left >= 0 &&
        rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
        rect.right <= (window.innerWidth || document.documentElement.clientWidth)
    );
}

const VersionSelector = react.memo(({ items, index, callback }) => {
    if (items.length < 2) {
        return null;
    }
    return react.createElement(
        "div",
        {
            className: "lyrics-versionSelector",
        },
        react.createElement(
            "select",
            {
                onChange: (event) => {
                    callback(items, event.target.value);
                },
                value: index,
            },
            items.map((a, i) => {
                return react.createElement("option", { value: i }, a.title);
            })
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
    );
});

const LoadingIcon = react.createElement(
    "svg",
    {
        width: "200px",
        height: "200px",
        viewBox: "0 0 100 100",
        preserveAspectRatio: "xMidYMid",
    },
    react.createElement(
        "circle",
        {
            cx: "50",
            cy: "50",
            r: "0",
            fill: "none",
            stroke: "currentColor",
            "stroke-width": "2",
        },
        react.createElement("animate", {
            attributeName: "r",
            repeatCount: "indefinite",
            dur: "1s",
            values: "0;40",
            keyTimes: "0;1",
            keySplines: "0 0.2 0.8 1",
            calcMode: "spline",
            begin: "0s",
        }),
        react.createElement("animate", {
            attributeName: "opacity",
            repeatCount: "indefinite",
            dur: "1s",
            values: "1;0",
            keyTimes: "0;1",
            keySplines: "0.2 0 0.8 1",
            calcMode: "spline",
            begin: "0s",
        })
    ),
    react.createElement(
        "circle",
        {
            cx: "50",
            cy: "50",
            r: "0",
            fill: "none",
            stroke: "currentColor",
            "stroke-width": "2",
        },
        react.createElement("animate", {
            attributeName: "r",
            repeatCount: "indefinite",
            dur: "1s",
            values: "0;40",
            keyTimes: "0;1",
            keySplines: "0 0.2 0.8 1",
            calcMode: "spline",
            begin: "-0.5s",
        }),
        react.createElement("animate", {
            attributeName: "opacity",
            repeatCount: "indefinite",
            dur: "1s",
            values: "1;0",
            keyTimes: "0;1",
            keySplines: "0.2 0 0.8 1",
            calcMode: "spline",
            begin: "-0.5s",
        })
    )
);

// Translation status indicator - shows translating, in-progress message, success, or error
const TranslatingIndicator = react.memo(({ isVisible, status, text = getText("ui.translating") }) => {
    // Show if translating or has a status to display
    if (!isVisible && !status) return null;

    // Determine display state
    const isSuccess = status?.type === 'success';
    const isError = status?.type === 'error';
    const isProgress = status?.type === 'progress';
    const displayText = status?.text || text;
    const className = `lyrics-translating-indicator${isSuccess ? ' success' : ''}${isError ? ' error' : ''}`;
    const showSpinner = (isVisible && !status) || isProgress;

    return react.createElement(
        "div",
        { className },
        showSpinner && react.createElement(
            "div",
            { className: "lyrics-translating-spinner" },
            react.createElement("div", { className: "lyrics-translating-dot" }),
            react.createElement("div", { className: "lyrics-translating-dot" }),
            react.createElement("div", { className: "lyrics-translating-dot" })
        ),
        // Show crisp SVG check icon for success
        isSuccess && react.createElement("span", { className: "lyrics-translating-icon", "aria-hidden": "true" },
            react.createElement("svg", {
                width: 13, height: 13, viewBox: "0 0 24 24", fill: "none",
                stroke: "currentColor", strokeWidth: 2.75, strokeLinecap: "round", strokeLinejoin: "round"
            }, react.createElement("polyline", { points: "20 6 9 17 4 12" }))
        ),
        // Show crisp SVG X icon for error
        isError && react.createElement("span", { className: "lyrics-translating-icon error", "aria-hidden": "true" },
            react.createElement("svg", {
                width: 13, height: 13, viewBox: "0 0 24 24", fill: "none",
                stroke: "currentColor", strokeWidth: 2.75, strokeLinecap: "round", strokeLinejoin: "round"
            },
                react.createElement("line", { x1: 18, y1: 6, x2: 6, y2: 18 }),
                react.createElement("line", { x1: 6, y1: 6, x2: 18, y2: 18 })
            )
        ),
        react.createElement("span", { className: "lyrics-translating-text" }, displayText)
    );
});

/** Lucide "sparkles" (viewBox 24×24) — universally read as "AI / thinking" */
const REASONING_ICON_PATHS = [
    "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z",
    "M20 3v4",
    "M22 5h-4",
    "M4 17v2",
    "M5 18H3",
];

/**
 * Translating pill + optional reasoning button (same corner row). Reasoning appears after the model returns stripped &lt;thought&gt; / similar blocks.
 */
const TranslatingIndicatorRow = react.memo(
    ({
        isVisible,
        status,
        text = getText("ui.translating"),
    }) => {
        const showPill = isVisible || !!status;
        if (!showPill) return null;

        return react.createElement(
            "div",
            { className: "lyrics-translating-indicator-row" },
            react.createElement(TranslatingIndicator, {
                isVisible,
                status,
                text,
            })
        );
    }
);

/** Small chip: background LLM work for the upcoming track (pre-translate). */
const PreTranslateChip = react.memo(({ chip, currentUri, enabled }) => {
    if (!enabled || !chip?.uri || chip.uri === currentUri) return null;
    const title = (chip.title && String(chip.title).trim()) || chip.uri.split(":").pop() || "—";
    return react.createElement(
        "div",
        {
            className: "lyrics-pretranslate-chip",
            title: getText("tooltips.preTranslateChip"),
        },
        react.createElement("span", { className: "lyrics-pretranslate-chip-pulse" }),
        react.createElement("span", { className: "lyrics-pretranslate-chip-text" }, getText("ui.preTranslateChip", { title }))
    );
});

window.TranslatingIndicator = TranslatingIndicator;
window.TranslatingIndicatorRow = TranslatingIndicatorRow;
window.PreTranslateChip = PreTranslateChip;

/** Combined row: main translating pill + pre-translate chip side-by-side. */
const TranslatingIndicatorRowCombined = react.memo(
    ({
        isVisible,
        status,
        text,
        preTranslateChip,
        currentUri,
        preTranslateEnabled,
        hasReasoningText,
        onReasoningClick,
        isReasoningOpen,
    }) => {
        return react.createElement(
            "div",
            { className: "lyrics-translating-combined-row" },
            react.createElement(TranslatingIndicatorRow, {
                isVisible,
                status,
                text,
                hasReasoningText,
                onReasoningClick,
                isReasoningOpen,
            }),
            react.createElement(PreTranslateChip, {
                chip: preTranslateChip,
                currentUri,
                enabled: preTranslateEnabled,
            })
        );
    }
);

window.TranslatingIndicatorRowCombined = TranslatingIndicatorRowCombined;

/**
 * Track the bounding rect of the active lyrics container so a portal'd overlay can
 * be positioned over the lyrics-plus area (instead of floating in the viewport corner).
 */
const useLyricsContainerRect = () => {
    const [rect, setRect] = useState(null);

    useEffect(() => {
        let raf = 0;
        let stopped = false;
        const update = () => {
            if (stopped) return;
            // Prefer the deepest visible lyrics container (handles fullscreen / fad / normal)
            const candidates = [
                document.querySelector("#lyrics-fullscreen-container .lyrics-lyricsContainer-LyricsContainer"),
                document.querySelector(".lyrics-lyricsContainer-LyricsContainer.fad-enabled"),
                document.querySelector(".lyrics-lyricsContainer-LyricsContainer"),
            ].filter(Boolean);
            const el = candidates.find((e) => {
                const r = e.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
            });
            if (!el) {
                setRect((prev) => (prev ? null : prev));
                return;
            }
            const r = el.getBoundingClientRect();
            setRect((prev) => {
                if (!prev) return r;
                if (
                    Math.abs(prev.top - r.top) < 0.5 &&
                    Math.abs(prev.right - r.right) < 0.5 &&
                    Math.abs(prev.width - r.width) < 0.5 &&
                    Math.abs(prev.height - r.height) < 0.5
                ) return prev;
                return r;
            });
        };
        const tick = () => { update(); raf = requestAnimationFrame(tick); };
        raf = requestAnimationFrame(tick);
        const onResize = () => update();
        window.addEventListener("resize", onResize);
        return () => {
            stopped = true;
            cancelAnimationFrame(raf);
            window.removeEventListener("resize", onResize);
        };
    }, []);

    return rect;
};

/**
 * Portal-rendered indicator stack pinned to the top-right corner of the lyrics container.
 * Solves both the click-being-swallowed issue (escapes lyrics overlay tree) and the
 * "floating outside the lyrics area" issue (position recomputed every frame).
 */
const TranslationStatusOverlay = ({
    isVisible,
    status,
    hasReasoningText,
    onReasoningClick,
    isReasoningOpen,
    preTranslateChip,
    currentUri,
    preTranslateEnabled,
}) => {
    const rect = useLyricsContainerRect();
    if (!rect) return null;
    const reactDOMRef = (typeof Spicetify !== "undefined" && Spicetify.ReactDOM) || window.ReactDOM;
    if (!reactDOMRef || !reactDOMRef.createPortal || typeof document === "undefined") return null;

    const style = {
        position: "fixed",
        top: `${Math.round(rect.top + 20)}px`,
        left: `${Math.round(rect.right - 24)}px`,
        transform: "translateX(-100%)",
        zIndex: 2147483000,
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        gap: "8px",
        pointerEvents: "auto",
        WebkitAppRegion: "no-drag",
        isolation: "isolate",
    };

    const node = react.createElement(
        "div",
        { className: "lyrics-translation-status-stack", style },
        react.createElement(TranslatingIndicatorRowCombined, {
            isVisible,
            status,
            preTranslateChip,
            currentUri,
            preTranslateEnabled,
            hasReasoningText,
            onReasoningClick,
            isReasoningOpen,
        })
    );
    return reactDOMRef.createPortal(node, document.body);
};

window.TranslationStatusOverlay = TranslationStatusOverlay;

/**
 * Draggable reasoning window (modelTest.html-style):
 *  - Header is the drag handle
 *  - Body auto-scrolls to bottom while user is near the bottom (sticky tail)
 *  - Close button collapses
 *  - Initial position: anchored just under the brain icon (top-right of lyrics area)
 */
const REASONING_TAB_LABELS = {
    translation: () => getText("ui.reasoningTabTranslation") || "Translation",
    phonetic: () => getText("ui.reasoningTabPhonetic") || "Phonetic",
};

// Persisted geometry key — survives close, song change, and Spotify restart.
const REASONING_WINDOW_GEOMETRY_KEY = "lyrics-plus:reasoning-window-geometry";

const ReasoningWindow = ({ open, streams: propStreams, activeTab: propActiveTab, onTabChange, isStreaming: propIsStreaming, onClose, anchorRect }) => {
    const reactDOMRef = (typeof Spicetify !== "undefined" && Spicetify.ReactDOM) || window.ReactDOM;

    const [streams, setStreams] = useState(() => {
        return (window.LyricsPlus && window.LyricsPlus.currentReasoning) || propStreams || { translation: "", phonetic: "" };
    });
    const [isStreaming, setIsStreaming] = useState(() => {
        return (window.LyricsPlus && window.LyricsPlus.isReasoningStreaming) || propIsStreaming || false;
    });
    const [activeTab, setActiveTab] = useState(propActiveTab);

    // Listen to custom DOM events for isolated stream updates
    useEffect(() => {
        if (!open) return;

        const handleProgress = (e) => {
            const { taskKey, partial } = e.detail;
            setStreams((prev) => {
                const next = { ...prev, [taskKey]: partial };
                return next;
            });
        };

        const handleStatus = (e) => {
            const { isStreaming: nextStreaming } = e.detail;
            setIsStreaming(nextStreaming);
        };

        const handleClear = () => {
            setStreams({ translation: "", phonetic: "" });
            setIsStreaming(false);
            setActiveTab(null);
        };

        window.addEventListener('lyrics-plus:reasoning-progress', handleProgress);
        window.addEventListener('lyrics-plus:reasoning-status', handleStatus);
        window.addEventListener('lyrics-plus:reasoning-clear', handleClear);

        // Synchronize state with current global values on open
        if (window.LyricsPlus) {
            setStreams(window.LyricsPlus.currentReasoning || { translation: "", phonetic: "" });
            setIsStreaming(!!window.LyricsPlus.isReasoningStreaming);
        }

        return () => {
            window.removeEventListener('lyrics-plus:reasoning-progress', handleProgress);
            window.removeEventListener('lyrics-plus:reasoning-status', handleStatus);
            window.removeEventListener('lyrics-plus:reasoning-clear', handleClear);
        };
    }, [open]);

    // Available tabs based on active streams
    const availableTabs = useMemo(() => {
        const tabs = [];
        if (streams?.translation) tabs.push("translation");
        if (streams?.phonetic) tabs.push("phonetic");
        return tabs;
    }, [streams]);

    // Effective active tab
    const effectiveTab = useMemo(() => {
        if (activeTab && availableTabs.includes(activeTab)) return activeTab;
        return availableTabs[0] || null;
    }, [activeTab, availableTabs]);

    // Auto-focus the first tab that gets content if no tab is active
    useEffect(() => {
        if (availableTabs.length > 0 && !activeTab) {
            setActiveTab(availableTabs[0]);
        }
    }, [availableTabs, activeTab]);

    // Compute a sensible initial geometry based on the anchor container.
    // Used as fallback when no persisted geometry exists in localStorage.
    const initialGeometry = useMemo(() => {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;

        const anchorW = anchorRect?.width || vw;
        const anchorH = anchorRect?.height || vh;
        const w = Math.round(Math.max(300, Math.min(420, anchorW * 0.38)));
        const h = Math.round(Math.max(240, Math.min(380, anchorH * 0.5)));

        let top, left;
        if (anchorRect) {
            top = Math.round(anchorRect.bottom - h - 20);
            left = Math.round(anchorRect.right - w - 20);
        } else {
            top = vh - h - 80;
            left = vw - w - 32;
        }

        // Clamp to viewport (8px safety margin)
        top = Math.max(8, Math.min(vh - h - 8, top));
        left = Math.max(8, Math.min(vw - w - 8, left));

        return { top, left, w, h };
    }, [anchorRect?.bottom, anchorRect?.right, anchorRect?.width, anchorRect?.height]);

    // Load persisted geometry once on mount, clamped to current viewport so a smaller
    // window after restart never leaves the panel hidden off-screen.
    const loadPersistedGeometry = () => {
        try {
            const raw = localStorage.getItem(REASONING_WINDOW_GEOMETRY_KEY);
            if (!raw) return null;
            const saved = JSON.parse(raw);
            if (!saved || typeof saved !== "object") return null;
            const vw = window.innerWidth || 1280;
            const vh = window.innerHeight || 800;
            const w = Math.max(260, Math.min(720, Number(saved.w) || initialGeometry.w));
            const h = Math.max(180, Math.min(640, Number(saved.h) || initialGeometry.h));
            const top = Math.max(8, Math.min(vh - h - 8, Number(saved.top) || initialGeometry.top));
            const left = Math.max(8, Math.min(vw - w - 8, Number(saved.left) || initialGeometry.left));
            return { top, left, w, h };
        } catch (_) {
            return null;
        }
    };

    const [pos, setPos] = useState(() => {
        const persisted = loadPersistedGeometry();
        return persisted
            ? { top: persisted.top, left: persisted.left }
            : { top: initialGeometry.top, left: initialGeometry.left };
    });
    const [size, setSize] = useState(() => {
        const persisted = loadPersistedGeometry();
        return persisted
            ? { w: persisted.w, h: persisted.h }
            : { w: initialGeometry.w, h: initialGeometry.h };
    });
    const dragRef = useRef(null);
    const bodyRef = useRef(null);
    const stickToBottomRef = useRef(true);
    const wasOpenRef = useRef(false);

    // Persist geometry whenever it changes so the window restores to the same spot
    // across closes, song changes, and Spotify restarts.
    useEffect(() => {
        try {
            localStorage.setItem(
                REASONING_WINDOW_GEOMETRY_KEY,
                JSON.stringify({ top: pos.top, left: pos.left, w: size.w, h: size.h })
            );
        } catch (_) { /* ignore quota errors */ }
    }, [pos.top, pos.left, size.w, size.h]);

    // Reset sticky flag each time the window re-opens (geometry is preserved across opens).
    useEffect(() => {
        if (open && !wasOpenRef.current) {
            stickToBottomRef.current = true;
        }
        wasOpenRef.current = open;
    }, [open]);

    // When user switches tabs, snap back to bottom (sticky again)
    useEffect(() => {
        stickToBottomRef.current = true;
    }, [effectiveTab]);

    // Pointer-based drag (works on mouse + touch + Spotify Electron)
    const onHeaderPointerDown = useCallback((e) => {
        if (e.target && e.target.closest && e.target.closest(".reasoning-window-close")) return;
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startY = e.clientY;
        const startTop = pos.top;
        const startLeft = pos.left;
        const onMove = (ev) => {
            const nx = ev.clientX - startX;
            const ny = ev.clientY - startY;
            setPos({
                top: Math.max(8, Math.min((window.innerHeight || 800) - 60, startTop + ny)),
                left: Math.max(8, Math.min((window.innerWidth || 1200) - 80, startLeft + nx)),
            });
        };
        const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
    }, [pos.top, pos.left]);

    // Resize from bottom-right corner
    const onResizePointerDown = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startY = e.clientY;
        const startW = size.w;
        const startH = size.h;
        const onMove = (ev) => {
            const nw = Math.max(260, Math.min(720, startW + (ev.clientX - startX)));
            const nh = Math.max(180, Math.min(640, startH + (ev.clientY - startY)));
            setSize({ w: nw, h: nh });
        };
        const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
    }, [size.w, size.h]);

    // Detect manual scroll to disable auto-stick
    const onBodyScroll = useCallback(() => {
        const el = bodyRef.current;
        if (!el) return;
        const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        stickToBottomRef.current = distFromBottom < 24;
    }, []);

    const currentText = effectiveTab ? (streams[effectiveTab] || "") : "";

    // Auto-scroll to top for insights, or to bottom for live streaming tokens
    useEffect(() => {
        if (!open) return;
        const el = bodyRef.current;
        if (!el) return;
        if (effectiveTab === "insights") {
            el.scrollTop = 0;
        } else if (stickToBottomRef.current) {
            el.scrollTop = el.scrollHeight;
        }
    }, [currentText, open, effectiveTab]);

    if (!open) return null;
    if (!reactDOMRef || !reactDOMRef.createPortal || typeof document === "undefined") return null;

    const text = currentText.trim();
    const placeholder = !text
        ? (isStreaming ? getText("ui.reasoningPending") : getText("ui.reasoningEmpty"))
        : "";

    // Always display tab bar with all 3 tabs
    const showTabs = true;

    const tabBar = showTabs && react.createElement(
        "div",
        { className: "reasoning-window-tabs" },
        ...availableTabs.map((key) => {
            const isActive = key === effectiveTab;
            const labelFn = REASONING_TAB_LABELS[key];
            const label = labelFn ? labelFn() : key;
            return react.createElement(
                "button",
                {
                    key,
                    type: "button",
                    className: `reasoning-window-tab${isActive ? " is-active" : ""}`,
                    onPointerDown: (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!isActive) {
                            setActiveTab(key);
                            onTabChange && onTabChange(key);
                        }
                    },
                    onClick: (e) => { e.preventDefault(); e.stopPropagation(); },
                },
                label
            );
        })
    );

    const renderFormattedMarkdown = (rawText) => {
        if (!rawText) return null;
        const lines = rawText.split("\n");
        return lines.map((line, idx) => {
            let trimmed = line.trim();
            if (!trimmed) return react.createElement("div", { key: idx, style: { height: "6px" } });

            // Handle headers (### or ## or #)
            if (trimmed.startsWith("#")) {
                const cleanHeader = trimmed.replace(/^#+\s*/, "").replace(/\*\*/g, "");
                return react.createElement("h4", {
                    key: idx,
                    style: { margin: "12px 0 6px 0", fontSize: "14px", fontWeight: "600", color: "#fff" }
                }, cleanHeader);
            }

            // Strip leading bullet markers like "- ", "* ", ":*", ":* ", "• "
            let isBullet = false;
            if (/^([-*•]|:\*?)\s*/.test(trimmed)) {
                const match = trimmed.match(/^([-*•]|:\*?)\s*/);
                if (match && match[0]) {
                    trimmed = trimmed.slice(match[0].length);
                    isBullet = true;
                }
            }

            // Parse **bold** syntax inside lines
            const parts = trimmed.split(/(\*\*.*?\*\*)/g);
            const children = parts.map((part, pIdx) => {
                if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
                    return react.createElement("strong", { key: pIdx, style: { color: "var(--text-bright, #fff)", fontWeight: "600" } }, part.slice(2, -2));
                }
                return part;
            });

            return react.createElement("p", {
                key: idx,
                style: {
                    margin: "0 0 6px 0",
                    lineHeight: "1.5",
                    paddingLeft: isBullet ? "12px" : "0"
                }
            }, isBullet ? "• " : "", ...children);
        });
    };

    const node = react.createElement(
        "div",
        {
            ref: dragRef,
            className: "reasoning-window",
            style: {
                top: `${pos.top}px`,
                left: `${pos.left}px`,
                width: `${size.w}px`,
                height: `${size.h}px`,
            },
            onClick: (e) => e.stopPropagation(),
        },
        react.createElement(
            "div",
            {
                className: "reasoning-window-header",
                onPointerDown: onHeaderPointerDown,
            },
            react.createElement(
                "div",
                { className: "reasoning-window-title" },
                react.createElement(
                    "span",
                    { className: `reasoning-window-dot${isStreaming ? " is-live" : ""}`, "aria-hidden": "true" }
                ),
                react.createElement("span", { className: "reasoning-window-title-text" }, getText("ui.reasoningTitle"))
            ),
            react.createElement(
                "button",
                {
                    type: "button",
                    className: "reasoning-window-close",
                    "aria-label": "Close",
                    onPointerDown: (e) => { e.preventDefault(); e.stopPropagation(); onClose && onClose(); },
                    onClick: (e) => { e.preventDefault(); e.stopPropagation(); },
                },
                "×"
            )
        ),
        tabBar,
        react.createElement(
            "div",
            {
                ref: bodyRef,
                className: "reasoning-window-body",
                onScroll: onBodyScroll,
            },
            placeholder
                ? react.createElement("p", { className: "reasoning-window-placeholder" }, placeholder)
                : renderFormattedMarkdown(text)
        ),
        react.createElement("div", {
            className: "reasoning-window-resize",
            onPointerDown: onResizePointerDown,
        })
    );

    return reactDOMRef.createPortal(node, document.body);
};

window.ReasoningWindow = ReasoningWindow;
