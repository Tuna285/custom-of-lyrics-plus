// SyncedLyrics.js - Synced Lyrics Pages

// Robust check for note lines - checks text AND originalText to handle translated data
const isReallyNote = (text) => {
    if (!text) return false;
    if (isNoteLine(text)) return true;
    return typeof text === "string" && text.trim() === "♪";
};

// Check if a lyric line object is a note (checks all text fields)
const isNoteLineObject = (line) => {
    if (!line) return false;
    // Check all possible text fields for note content
    const textIsNote = isReallyNote(line.text);
    const originalIsNote = isReallyNote(line.originalText);
    const text2IsNote = !line.text2 || isReallyNote(line.text2);

    // If original is a note, treat the whole line as a note
    // OR if there's no original and text is a note
    if (originalIsNote) return true;
    if (!line.originalText && textIsNote) return true;
    return false;
};

// === Idling indicator timing constants ===
// All providers (Spotify, LRCLIB, Musixmatch synced) only give startTime per line.
// We must estimate when each line actually finishes singing using char count + a per-song tempo.
const DEFAULT_MS_PER_CHAR = 120;
const MIN_LINE_DUR = 2800;
// Grace period: keep "♪" hidden for this long after the estimated line end,
// so it doesn't pop in while a held note is still ringing out.
const IDLE_GRACE_MS = 1500;
// Minimum time the "♪" must remain visible before the next lyric, otherwise skip it.
// Set to 5s to guarantee comfortable, unhurried 3-dot animation without fast flashing.
const IDLE_MIN_VISIBLE_MS = 5000;
// Minimum raw interval between consecutive lines before we'll even consider inserting "♪".
const GAP_THRESHOLD_MIN = 10500;
const GAP_THRESHOLD_MAX = 16000;
// Minimum duration for a mid-song note line; shorter ones drop so the last sung line stays active.
const MID_NOTE_MIN_DURATION_MS = 9000;
// Safety floor ratio: assume singer holds line for at most this fraction of the interval.
const LINE_END_INTERVAL_FLOOR_RATIO = 0.78;
const INTRO_THRESHOLD_MIN = 3000;
const INTRO_THRESHOLD_MAX = 8000;

// Compute the song's own tempo from consecutive line pairs.
// Pairs spaced > 10s apart are treated as pauses and excluded so they don't bias the estimate.
const computeTimingStats = (lyrics) => {
    const fallback = {
        msPerChar: DEFAULT_MS_PER_CHAR,
        avgLineDur: 4000,
        gapThreshold: GAP_THRESHOLD_MIN,
        introThreshold: 5000,
    };
    if (!Array.isArray(lyrics) || lyrics.length < 2) return fallback;

    const charRates = [];
    const consecutiveDurs = [];

    for (let i = 0; i < lyrics.length - 1; i++) {
        const curr = lyrics[i];
        const next = lyrics[i + 1];
        if (!curr?.startTime || !next?.startTime) continue;
        const dur = next.startTime - curr.startTime;
        if (dur <= 0 || dur > 10000) continue;

        const text = curr.originalText || curr.text || "";
        if (typeof text !== "string") continue;
        const len = text.trim().length;
        if (len < 2) continue;

        charRates.push(dur / len);
        consecutiveDurs.push(dur);
    }

    if (charRates.length < 4) return fallback;

    const median = (arr) => {
        const sorted = [...arr].sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
    };

    // Clamp to sane musical range: fastest rap ~50ms/char, slowest ballad ~400ms/char
    const msPerChar = Math.min(400, Math.max(50, median(charRates)));
    const avgLineDur = median(consecutiveDurs);

    // Fast songs flag pauses sooner; slow songs need longer pauses to feel idle.
    const gapThreshold = Math.min(GAP_THRESHOLD_MAX, Math.max(GAP_THRESHOLD_MIN, avgLineDur * 1.8));
    const introThreshold = Math.min(INTRO_THRESHOLD_MAX, Math.max(INTRO_THRESHOLD_MIN, avgLineDur * 1.5));

    return { msPerChar, avgLineDur, gapThreshold, introThreshold };
};

// Estimate how long a line actually plays. Prefers provider-supplied endTime when present
// (e.g. Musixmatch karaoke richsync), falls back to char-count × per-song tempo.
const estimateLineDuration = (line, stats) => {
    if (line?.endTime && line?.startTime && Number(line.endTime) > Number(line.startTime)) {
        return Number(line.endTime) - Number(line.startTime);
    }
    const text = line?.originalText || line?.text || "";
    const len = typeof text === "string" ? text.trim().length : 0;
    return Math.max(MIN_LINE_DUR, len * (stats?.msPerChar || DEFAULT_MS_PER_CHAR));
};

// Shared pause-line pipeline used by both compact and expanded synced views.
const buildPaddedLyrics = (lyrics, leadingEmptyCount = 2) => {
    const tagged = lyrics.map((l, idx) => ({ ...l, rawIndex: idx }));
    const raw = [...Array(leadingEmptyCount).fill(emptyLine), ...tagged];
    const processed = [];
    const timingStats = computeTimingStats(lyrics);
    const introTriggerIndex = leadingEmptyCount - 1;

    for (let i = 0; i < raw.length; i++) {
        const currentLine = raw[i];
        const nextLine = raw[i + 1];

        processed.push({ ...currentLine, lineNumber: processed.length });

        // Insert intro indicator after leading empty lines when intro exceeds threshold
        if (i === introTriggerIndex && lyrics.length > 0 && lyrics[0].startTime > timingStats.introThreshold) {
            processed.push({
                text: "♪",
                startTime: 500,
                isIntro: true,
                lineNumber: processed.length,
            });
        }

        if (currentLine && nextLine && currentLine.startTime && nextLine.startTime) {
            const interval = nextLine.startTime - currentLine.startTime;
            const estDur = estimateLineDuration(currentLine, timingStats);
            const silentDuration = interval - estDur;

            if (
                silentDuration >= 4500 &&
                interval >= timingStats.gapThreshold &&
                !isNoteLineObject(currentLine) &&
                !isNoteLineObject(nextLine)
            ) {
                const text = currentLine.originalText || currentLine.text || "";
                const len = typeof text === "string" ? text.trim().length : 0;
                const ratio = len < 10 ? 0.85 : len < 20 ? 0.80 : LINE_END_INTERVAL_FLOOR_RATIO;
                const lineEnd = Number(currentLine.startTime) + Math.min(Math.max(estDur, interval * ratio), estDur * 1.5);
                const insertTime = lineEnd + IDLE_GRACE_MS;

                if (nextLine.startTime - insertTime >= MID_NOTE_MIN_DURATION_MS) {
                    processed.push({
                        text: "♪",
                        startTime: insertTime,
                        lineNumber: processed.length,
                    });
                }
            }
        }
    }

    // Merge consecutive note lines and drop short mid-song notes
    const merged = [];
    for (let i = 0; i < processed.length; i++) {
        const current = processed[i];

        if (isNoteLineObject(current)) {
            let nextRealLine = null;
            for (let j = i + 1; j < processed.length; j++) {
                if (!isNoteLineObject(processed[j])) {
                    nextRealLine = processed[j];
                    break;
                }
            }
            const durationToNext = nextRealLine ? nextRealLine.startTime - current.startTime : 0;
            const minDuration = current.isIntro ? IDLE_MIN_VISIBLE_MS : MID_NOTE_MIN_DURATION_MS;

            if (durationToNext > 0 && durationToNext < minDuration && nextRealLine) {
                continue;
            }

            // Look-back merge: collapse consecutive note lines even across empty spacing artifacts
            let lastNonEmptyIndex = merged.length - 1;
            while (lastNonEmptyIndex >= 0) {
                const item = merged[lastNonEmptyIndex];
                const hasContent = item.text && (typeof item.text !== "string" || item.text.trim() !== "");
                const hasOriginal = item.originalText && (typeof item.originalText !== "string" || item.originalText.trim() !== "");
                if (hasContent || hasOriginal) break;
                lastNonEmptyIndex--;
            }

            if (lastNonEmptyIndex >= 0 && isNoteLineObject(merged[lastNonEmptyIndex])) {
                merged.length = lastNonEmptyIndex + 1;
                continue;
            }
        }
        merged.push(current);
    }

    // Strip trailing note lines and extend the last sung line to cover them
    let lastNoteStartTime = null;
    while (merged.length > 0 && isNoteLineObject(merged[merged.length - 1])) {
        lastNoteStartTime = merged[merged.length - 1].startTime;
        merged.pop();
    }
    if (lastNoteStartTime && merged.length > 0) {
        merged[merged.length - 1].extendedEndTime = lastNoteStartTime;
    }

    return merged;
};

const findActiveLineIndex = (lines, pos, minIndex = 0) => {
    for (let i = lines.length - 1; i >= minIndex; i--) {
        const line = lines[i];
        if (line && pos >= (line.startTime || 0)) {
            return i;
        }
    }
    return 0;
};

const isRenderableNoteTexts = (mainText, subText, subText2) => {
    return isReallyNote(mainText) && (!subText || isReallyNote(subText)) && (!subText2 || isReallyNote(subText2));
};

const isRenderableNoteLine = (line) => {
    if (!line || typeof Utils === "undefined") return false;
    const { mainText, subText, subText2 } = Utils.getDisplayTexts(line.text, line.originalText, line.text2);
    return isRenderableNoteTexts(mainText, subText, subText2);
};

const getIdlingTiming = (startTime, nextLineStartTime, pos) => {
    const currentStartTime = Number(startTime) || 0;
    const nextStartTime = Number.isFinite(Number(nextLineStartTime)) && Number(nextLineStartTime) > 0
        ? Number(nextLineStartTime)
        : currentStartTime + IDLE_MIN_VISIBLE_MS;

    const rawDuration = nextStartTime - currentStartTime;
    if (rawDuration < IDLE_MIN_VISIBLE_MS) {
        return null;
    }

    const duration = Math.max(rawDuration, IDLE_MIN_VISIBLE_MS);
    const progress = Math.min(Math.max((pos - currentStartTime) / duration, 0), 1);
    // Discretize into 4 stages so React.memo skips 60fps intermediate frame updates
    const stage = progress >= 0.66 ? 3 : progress >= 0.33 ? 2 : progress >= 0.05 ? 1 : 0;

    return {
        delay: duration / 3,
        stage,
        isExiting: pos >= nextStartTime,
    };
};

const evaluateSyncState = (lines, pos, minActiveIndex = 0) => {
    const activeLineIndex = findActiveLineIndex(lines, pos, minActiveIndex);
    const activeLine = lines[activeLineIndex];
    let idleStage = 0;
    let isIdleExiting = false;

    if (isRenderableNoteLine(activeLine)) {
        const nextLine = lines[activeLineIndex + 1];
        const idle = getIdlingTiming(activeLine.startTime, nextLine?.startTime, pos);
        if (idle) {
            idleStage = idle.stage;
            isIdleExiting = idle.isExiting;
        }
    }

    return { activeLineIndex, idleStage, isIdleExiting };
};

const useDiscreteSyncedState = (lines, minActiveIndex = 0, enabled = true) => {
    const [syncState, setSyncState] = useState(() =>
        enabled
            ? evaluateSyncState(lines, getSyncedPlaybackPosition(), minActiveIndex)
            : { activeLineIndex: 0, idleStage: 0, isIdleExiting: false }
    );
    const stateRef = useRef(syncState);
    const lastPosRef = useRef(null);
    stateRef.current = syncState;

    const syncFromPosition = useCallback((force = false) => {
        if (!enabled) {
            const prev = stateRef.current;
            if (prev.activeLineIndex !== 0 || prev.idleStage !== 0 || prev.isIdleExiting) {
                const reset = { activeLineIndex: 0, idleStage: 0, isIdleExiting: false };
                stateRef.current = reset;
                setSyncState(reset);
            }
            return;
        }

        const nextPos = getSyncedPlaybackPosition();
        const isPaused = typeof Spicetify !== "undefined" ? Spicetify.Player?.data?.is_paused : false;
        if (!force && isPaused && nextPos === lastPosRef.current) {
            return;
        }
        lastPosRef.current = nextPos;

        const next = evaluateSyncState(lines, nextPos, minActiveIndex);
        const prev = stateRef.current;
        if (
            next.activeLineIndex !== prev.activeLineIndex ||
            next.idleStage !== prev.idleStage ||
            next.isIdleExiting !== prev.isIdleExiting
        ) {
            stateRef.current = next;
            setSyncState(next);
        }
    }, [lines, minActiveIndex, enabled]);

    useEffect(() => {
        syncFromPosition(true);
    }, [syncFromPosition]);

    useTrackPosition(() => {
        syncFromPosition(false);
    }, enabled);

    return syncState;
};

const renderIdlingIndicator = ({ startTime, nextLineStartTime, isActive, idleStage = 0, isIdleExiting = false, animationIndex, isPadding, key, ref }) => {
    const timing = getIdlingTiming(startTime, nextLineStartTime, Number(startTime) || 0);
    if (!timing) {
        return null;
    }

    const stage = isActive ? idleStage : animationIndex < 0 ? 3 : 0;
    const isExiting = animationIndex < 0 || (isActive && isIdleExiting);

    return react.createElement(IdlingIndicator, {
        isActive,
        stage,
        delay: timing.delay,
        positionIndex: animationIndex,
        animationIndex: (animationIndex < 0 ? 0 : animationIndex) + 1,
        blurIndex: Math.abs(animationIndex),
        isPadding,
        isExiting,
        key,
        ref,
    });
};

const renderLineContextPopover = (menuState, setMenuState, lyrics, trackUri, onOpenEditor) => {
    const PopoverComp = (typeof LyricsContextMenu !== "undefined" && LyricsContextMenu?.Popover) || window.LyricsPlus?.LyricsContextMenu?.Popover;
    if (!PopoverComp || !menuState) return null;
    return react.createElement(PopoverComp, {
        menuState,
        lyrics,
        trackUri,
        onClose: () => setMenuState(null),
        onOpenEditor,
    });
};

const createLineContextHandler = (setMenuState, lyrics, rawIndex, subText) => {
    if (typeof rawIndex !== "number" || rawIndex < 0) return undefined;
    return (event) => {
        event.preventDefault();
        event.stopPropagation();
        setMenuState({
            x: event.clientX,
            y: event.clientY,
            rawIndex,
            line: lyrics?.[rawIndex],
            lineTransText: subText ? Utils.extractPlainText(subText) : "",
        });
    };
};

const SyncedLyricsPage = react.memo(({ lyrics: rawLyrics, provider, copyright, isKara, trackUri, onOpenEditor, ...props }) => {
    const lyrics = rawLyrics || [];
    const isReallySynced = lyrics.length > 0 && lyrics.some(l => l.startTime !== undefined);
    if (!isReallySynced && lyrics.length > 0) {
        return react.createElement(SyncedExpandedLyricsPage, {
            lyrics,
            provider,
            copyright,
            isKara,
            trackUri,
            onOpenEditor,
            ...props
        });
    }

    const [contextMenuState, setContextMenuState] = useState(null);
    const activeLineEle = useRef();
    const lyricContainerEle = useRef();
    const lyricListEle = useRef();
    const handleSyncedWheel = useCallback((event) => {
        // Synced page is transform-driven (not scroll container).
        // Prevent wheel from bubbling to Spotify root and scrolling the main page.
        if (event.ctrlKey) return;
        event.preventDefault();
        event.stopPropagation();
    }, []);

    const lyricWithEmptyLines = useMemo(() => buildPaddedLyrics(lyrics, 2), [lyrics]);

    const lyricsId = useMemo(() => lyrics[0]?.text || "no-lyrics", [lyrics]);

    const { activeLineIndex, idleStage, isIdleExiting } = useDiscreteSyncedState(lyricWithEmptyLines, 1, true);

    const activeLines = useMemo(() => {
        const startIndex = Math.max(activeLineIndex - 1 - CONFIG.visual["lines-before"], 0);
        const linesCount = CONFIG.visual["lines-before"] + CONFIG.visual["lines-after"] + 3;
        return lyricWithEmptyLines.slice(startIndex, startIndex + linesCount);
    }, [activeLineIndex, lyricWithEmptyLines]);

    const syncContainerOffset = useCallback(() => {
        const container = lyricContainerEle.current;
        const list = lyricListEle.current;
        if (!container || !list) return;
        let offset = container.clientHeight / 2;
        if (activeLineEle.current) {
            offset += -(activeLineEle.current.offsetTop + activeLineEle.current.clientHeight / 2);
        }
        list.style.setProperty("--offset", `${offset}px`);
    }, []);

    react.useLayoutEffect(() => {
        syncContainerOffset();
    });

    useEffect(() => {
        const container = lyricContainerEle.current;
        if (!container || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(() => {
            syncContainerOffset();
        });
        ro.observe(container);
        return () => ro.disconnect();
    }, [syncContainerOffset]);

    return react.createElement(
        "div",
        {
            className: "lyrics-lyricsContainer-SyncedLyricsPage",
            ref: lyricContainerEle,
            onWheel: handleSyncedWheel,
        },
        react.createElement(
            "div",
            {
                className: "lyrics-lyricsContainer-SyncedLyrics",
                ref: lyricListEle,
                style: {
                    "--lyric-position": CONFIG.visual["lyric-position"] ?? 50,
                },
                key: trackUri || lyricsId,
            },
            activeLines.map(({ text, lineNumber, startTime, originalText, text2, rawIndex }, i) => {
                let className = "lyrics-lyricsContainer-LyricsLine";
                const activeElementIndex = Math.min(activeLineIndex, CONFIG.visual["lines-before"] + 1);
                let ref;

                if (i === activeElementIndex) {
                    className += " lyrics-lyricsContainer-LyricsLine-active";
                    ref = activeLineEle;
                }

                let animationIndex;
                if (activeLineIndex <= CONFIG.visual["lines-before"]) {
                    animationIndex = i - activeLineIndex;
                } else {
                    animationIndex = i - CONFIG.visual["lines-before"] - 1;
                }

                const paddingLine = (animationIndex < 0 && -animationIndex > CONFIG.visual["lines-before"]) || animationIndex > CONFIG.visual["lines-after"];
                if (paddingLine) {
                    className += " lyrics-lyricsContainer-LyricsLine-paddingLine";
                }
                const isActive = i === activeElementIndex;
                const { mainText, subText, subText2 } = Utils.getDisplayTexts(text, originalText, text2);

                if (isActive) {
                    ref = activeLineEle;
                }

                // Check if this is a note line - only render IdlingIndicator if ALL texts are notes
                // This prevents duplicate indicators when display mode shows both original and translation
                const isNote = isRenderableNoteTexts(mainText, subText, subText2);

                if (isNote) {
                    return renderIdlingIndicator({
                        startTime,
                        nextLineStartTime: i < activeLines.length - 1 ? activeLines[i + 1]?.startTime : undefined,
                        isActive,
                        idleStage,
                        isIdleExiting,
                        animationIndex,
                        isPadding: paddingLine,
                        key: lineNumber,
                        ref,
                    });
                }

                let lineInterval = 4000;
                if (i < activeLines.length - 1 && activeLines[i + 1]?.startTime && startTime) {
                    lineInterval = activeLines[i + 1].startTime - startTime;
                }
                const lineDurationSec = `${Math.min(0.60, Math.max(0.20, (lineInterval * 0.08) / 1000)).toFixed(2)}s`;

                return react.createElement(
                    "div",
                    {
                        className,
                        style: {
                            cursor: "pointer",
                            "--position-index": animationIndex,
                            "--animation-index": (animationIndex < 0 ? 0 : animationIndex) + 1,
                            "--blur-index": Math.abs(animationIndex),
                            "--line-transition-duration": lineDurationSec,
                        },
                        dir: "auto",
                        ref,
                        key: lineNumber,
                        onClick: (event) => {
                            if (startTime) {
                                Spicetify.Player.seek(startTime);
                            }
                        },
                        onContextMenu: createLineContextHandler(setContextMenuState, lyrics, rawIndex, subText),
                    },
                    react.createElement(
                        "p",
                        {
                            // For Furigana/Hiragana HTML strings
                            ...(typeof mainText === "string" && !isKara ? { dangerouslySetInnerHTML: { __html: Utils.rubyTextToHTML(mainText) } } : {}),
                        },
                        !isKara ? (typeof mainText === "string" ? null : mainText) : react.createElement(KaraokeLine, { text: mainText, startTime, isActive: i === activeElementIndex })
                    ),
                    (() => {
                        if (!subText) return null;
                        const props = {
                            className: "lyrics-lyricsContainer-LyricsLine-sub",
                            style: { "--sub-lyric-color": CONFIG.visual["inactive-color"] },
                        };
                        if (typeof subText === "string") {
                            props.dangerouslySetInnerHTML = { __html: Utils.rubyTextToHTML(subText) };
                            return react.createElement("p", props);
                        }
                        return react.createElement("p", props, subText);
                    })(),
                    (() => {
                        if (!subText2) return null;
                        const props2 = {
                            className: "lyrics-lyricsContainer-LyricsLine-sub",
                            style: { "--sub-lyric-color": CONFIG.visual["inactive-color"] },
                        };
                        if (typeof subText2 === "string") {
                            props2.dangerouslySetInnerHTML = { __html: Utils.rubyTextToHTML(subText2) };
                            return react.createElement("p", props2);
                        }
                        return react.createElement("p", props2, subText2);
                    })()
                );
            })
        ),
        react.createElement(CreditFooter, {
            provider,
            copyright,
        }),
        renderLineContextPopover(contextMenuState, setContextMenuState, lyrics, trackUri, onOpenEditor)
    );
});

const SyncedExpandedLyricsPage = react.memo(({ lyrics: rawLyrics, provider, copyright, isKara, trackUri, onOpenEditor }) => {
    const lyrics = rawLyrics || [];
    const [contextMenuState, setContextMenuState] = useState(null);
    const activeLineRef = useRef(null);
    const pageRef = useRef(null);

    const padded = useMemo(() => buildPaddedLyrics(lyrics, 1), [lyrics]);

    const intialScroll = useMemo(() => [false], [lyrics]);

    const lyricsId = useMemo(() => lyrics[0]?.text || "no-lyrics", [lyrics]);

    const isReallySynced = useMemo(() => lyrics.length > 0 && lyrics.some(l => l.startTime !== undefined), [lyrics]);

    const { activeLineIndex, idleStage, isIdleExiting } = useDiscreteSyncedState(padded, 0, isReallySynced);

    useEffect(() => {
        if (isReallySynced && activeLineRef.current && (!intialScroll[0] || isInViewport(activeLineRef.current))) {
            activeLineRef.current.scrollIntoView({
                behavior: "smooth",
                block: "center",
                inline: "nearest",
            });
            intialScroll[0] = true;
        }
    }, [activeLineIndex, isReallySynced, padded]);

    return react.createElement(
        "div",
        {
            className: "lyrics-lyricsContainer-UnsyncedLyricsPage",
            key: trackUri || lyricsId,
            ref: pageRef,
        },
        react.createElement("p", {
            className: "lyrics-lyricsContainer-LyricsUnsyncedPadding",
        }),
        padded.map(({ text, startTime, originalText, text2, rawIndex }, i) => {
            const isActive = !isReallySynced || i === activeLineIndex;
            const { mainText, subText, subText2 } = Utils.getDisplayTexts(text, originalText, text2);

            let ref;
            if (isReallySynced && isActive) {
                ref = activeLineRef;
            }

            let animationIndex;
            if (activeLineIndex <= CONFIG.visual["lines-before"]) {
                animationIndex = i - activeLineIndex;
            } else {
                animationIndex = i - CONFIG.visual["lines-before"] - 1;
            }

            let className = "lyrics-lyricsContainer-LyricsLine";
            if (isActive) {
                className += " lyrics-lyricsContainer-LyricsLine-active";
            }

            const paddingLine = (animationIndex < 0 && -animationIndex > CONFIG.visual["lines-before"]) || animationIndex > CONFIG.visual["lines-after"];
            if (paddingLine) {
                className += " lyrics-lyricsContainer-LyricsLine-paddingLine";
            }

            // Check if this is a note line - only render IdlingIndicator if ALL texts are notes
            // This prevents duplicate indicators when display mode shows both original and translation
            const isNote = isRenderableNoteTexts(mainText, subText, subText2);

            if (isNote) {
                return renderIdlingIndicator({
                    startTime,
                    nextLineStartTime: i < padded.length - 1 ? padded[i + 1]?.startTime : undefined,
                    isActive,
                    idleStage,
                    isIdleExiting,
                    animationIndex,
                    isPadding: paddingLine,
                    key: i,
                    ref,
                });
            }

            let lineInterval = 4000;
            if (i < padded.length - 1 && padded[i + 1]?.startTime && startTime) {
                lineInterval = padded[i + 1].startTime - startTime;
            }
            const lineDurationSec = `${Math.min(0.60, Math.max(0.20, (lineInterval * 0.08) / 1000)).toFixed(2)}s`;

            return react.createElement(
                "div",
                {
                    className,
                    style: {
                        cursor: "pointer",
                        "--position-index": animationIndex,
                        "--animation-index": (animationIndex < 0 ? 0 : animationIndex) + 1,
                        "--blur-index": Math.abs(animationIndex),
                        "--line-transition-duration": lineDurationSec,
                    },
                    dir: "auto",
                    ref,
                    key: i,
                    onClick: (event) => {
                        if (startTime) {
                            Spicetify.Player.seek(startTime);
                        }
                    },
                    onContextMenu: createLineContextHandler(setContextMenuState, lyrics, rawIndex, subText),
                },
                react.createElement(
                    "p",
                    {
                        // For Furigana/Hiragana HTML strings
                        ...(typeof mainText === "string" && !isKara ? { dangerouslySetInnerHTML: { __html: Utils.rubyTextToHTML(mainText) } } : {}),
                    },
                    !isKara ? (typeof mainText === "string" ? null : mainText) : react.createElement(KaraokeLine, { text: mainText, startTime, isActive })
                ),
                subText && react.createElement("p", {
                    className: "lyrics-lyricsContainer-LyricsLine-sub",
                    style: {
                        "--sub-lyric-color": CONFIG.visual["inactive-color"],
                    },
                    dangerouslySetInnerHTML: {
                        __html: Utils.rubyTextToHTML(subText),
                    },
                }),
                subText2 && react.createElement("p", {
                    className: "lyrics-lyricsContainer-LyricsLine-sub",
                    style: {
                        "--sub-lyric-color": CONFIG.visual["inactive-color"],
                    },
                    dangerouslySetInnerHTML: {
                        __html: Utils.rubyTextToHTML(subText2),
                    },
                })
            );
        }),
        react.createElement("p", {
            className: "lyrics-lyricsContainer-LyricsUnsyncedPadding",
        }),
        react.createElement(CreditFooter, {
            provider,
            copyright,
        }),
        react.createElement(SearchBar, null),
        renderLineContextPopover(contextMenuState, setContextMenuState, lyrics, trackUri, onOpenEditor)
    );
});

// Expose to global scope
window.SyncedLyricsPage = SyncedLyricsPage;
window.SyncedExpandedLyricsPage = SyncedExpandedLyricsPage;
