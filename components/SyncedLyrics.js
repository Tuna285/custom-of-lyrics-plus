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

const clampNumber = (value, min, max) => Math.min(max, Math.max(min, value));

const normalizeLineWindowCount = (value, fallback) => {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : fallback;
};

const isLineOutsideWindow = (animationIndex, linesBefore, linesAfter) =>
    (animationIndex < 0 && -animationIndex > linesBefore) || animationIndex > linesAfter;

const isEmptySpacerLine = (line) => {
    if (!line || line.isIntro) return false;
    if (line.rawIndex !== undefined) return false;
    if (Array.isArray(line.text)) return line.text.length === 0;
    return !line.text;
};

const computeCenteredScrollTop = (containerHeight, elementTop, elementHeight, positionPercent = 50) => {
    const viewport = Number.isFinite(containerHeight) ? Math.max(0, containerHeight) : 0;
    const top = Number.isFinite(elementTop) ? elementTop : 0;
    const height = Number.isFinite(elementHeight) ? Math.max(0, elementHeight) : 0;
    const numericPos = Number(positionPercent);
    const ratio = clampNumber(Number.isFinite(numericPos) ? numericPos : 50, 0, 100) / 100;
    return Math.max(0, Math.round(top + height / 2 - viewport * ratio));
};

const AUTO_SNAP_DELAY_MS = 2500;

/**
 * Keeps the active synced lyric aligned inside a scrollable container while allowing
 * free manual wheel/touch/scrollbar scrolling with a delayed smooth snap-back.
 */
const useAutoSnapScroller = ({
    containerRef,
    contentRef,
    targetRef,
    activeKey,
    trackKey,
    enabled = true,
    snapDelayMs = AUTO_SNAP_DELAY_MS,
    positionPercent = 50,
}) => {
    const userScrollingRef = useRef(false);
    const hasInitialCenteredRef = useRef(false);
    const snapTimerRef = useRef(null);
    const prevTrackKeyRef = useRef(trackKey);

    const setUserScrollingClass = useCallback((active) => {
        const container = containerRef.current;
        if (container && container.classList) {
            container.classList.toggle("user-scrolling", active);
        }
    }, [containerRef]);

    const scrollToTarget = useCallback((behavior = "smooth") => {
        if (!enabled) return false;
        const container = containerRef.current;
        const target = targetRef.current;
        if (!container || !target) return false;
        const nextTop = computeCenteredScrollTop(
            container.clientHeight,
            target.offsetTop,
            target.offsetHeight,
            positionPercent
        );
        if (typeof container.scrollTo === "function") {
            container.scrollTo({ top: nextTop, behavior });
        } else {
            container.scrollTop = nextTop;
        }
        return true;
    }, [containerRef, targetRef, enabled, positionPercent]);

    const clearSnapTimer = useCallback(() => {
        if (snapTimerRef.current) {
            clearTimeout(snapTimerRef.current);
            snapTimerRef.current = null;
        }
    }, []);

    const resetUserScroll = useCallback((snapBehavior = "smooth") => {
        clearSnapTimer();
        userScrollingRef.current = false;
        setUserScrollingClass(false);
        if (snapBehavior) {
            scrollToTarget(snapBehavior);
        }
    }, [clearSnapTimer, setUserScrollingClass, scrollToTarget]);

    const pauseForUserScroll = useCallback(() => {
        if (!enabled) return;
        userScrollingRef.current = true;
        setUserScrollingClass(true);
        clearSnapTimer();
        snapTimerRef.current = setTimeout(() => {
            snapTimerRef.current = null;
            userScrollingRef.current = false;
            setUserScrollingClass(false);
            scrollToTarget("smooth");
        }, snapDelayMs);
    }, [enabled, snapDelayMs, clearSnapTimer, setUserScrollingClass, scrollToTarget]);

    useEffect(() => {
        if (prevTrackKeyRef.current !== trackKey) {
            prevTrackKeyRef.current = trackKey;
            hasInitialCenteredRef.current = false;
        }
        clearSnapTimer();
        userScrollingRef.current = false;
        setUserScrollingClass(false);
        return () => {
            clearSnapTimer();
            userScrollingRef.current = false;
            setUserScrollingClass(false);
        };
    }, [trackKey, enabled, clearSnapTimer, setUserScrollingClass]);

    react.useLayoutEffect(() => {
        if (!enabled) return;
        const container = containerRef.current;
        if (container && container.style) {
            container.style.setProperty("--synced-viewport-height", `${container.clientHeight}px`);
        }
        if (userScrollingRef.current) return;
        const behavior = hasInitialCenteredRef.current ? "smooth" : "auto";
        if (scrollToTarget(behavior) && container && container.clientHeight > 0) {
            hasInitialCenteredRef.current = true;
        }
    }, [enabled, activeKey, trackKey, positionPercent, containerRef, scrollToTarget]);

    useEffect(() => {
        if (!enabled) return;
        const container = containerRef.current;
        if (!container || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(() => {
            if (container.style) {
                container.style.setProperty("--synced-viewport-height", `${container.clientHeight}px`);
            }
            if (!userScrollingRef.current) {
                scrollToTarget("auto");
            }
        });
        ro.observe(container);
        if (contentRef?.current) {
            ro.observe(contentRef.current);
        }
        return () => ro.disconnect();
    }, [enabled, containerRef, contentRef, scrollToTarget]);

    const onWheel = useCallback((event) => {
        if (!enabled || event.ctrlKey) return;
        event.stopPropagation();
        pauseForUserScroll();
    }, [enabled, pauseForUserScroll]);

    const onTouchMove = useCallback(() => {
        if (!enabled) return;
        pauseForUserScroll();
    }, [enabled, pauseForUserScroll]);

    const onPointerDown = useCallback((event) => {
        if (!enabled) return;
        if (event.target === containerRef.current || event.button === 1) {
            pauseForUserScroll();
        }
    }, [enabled, containerRef, pauseForUserScroll]);

    return {
        scrollHandlers: { onWheel, onTouchMove, onPointerDown },
        resetUserScroll,
        scrollToTarget,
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
    const lyricContentEle = useRef();
    const positionPercent = CONFIG.visual["lyric-position"] ?? 50;
    const linesBefore = normalizeLineWindowCount(CONFIG.visual["lines-before"], 0);
    const linesAfter = normalizeLineWindowCount(CONFIG.visual["lines-after"], 2);

    const lyricWithEmptyLines = useMemo(() => buildPaddedLyrics(lyrics, 2), [lyrics]);

    const lyricsId = useMemo(() => lyrics[0]?.text || "no-lyrics", [lyrics]);

    const { activeLineIndex, idleStage, isIdleExiting } = useDiscreteSyncedState(lyricWithEmptyLines, 1, true);

    const { scrollHandlers, resetUserScroll } = useAutoSnapScroller({
        containerRef: lyricContainerEle,
        contentRef: lyricContentEle,
        targetRef: activeLineEle,
        activeKey: `${activeLineIndex}:${isIdleExiting ? 1 : 0}`,
        trackKey: trackUri || lyricsId,
        enabled: true,
        positionPercent,
    });

    return react.createElement(
        "div",
        {
            className: "lyrics-lyricsContainer-SyncedLyricsPage",
        },
        react.createElement(
            "div",
            {
                className: "lyrics-lyricsContainer-SyncedLyricsViewport",
            },
            react.createElement(
                "div",
                {
                    className: "lyrics-lyricsContainer-SyncedLyrics",
                    ref: lyricContainerEle,
                    onWheel: scrollHandlers.onWheel,
                    onTouchMove: scrollHandlers.onTouchMove,
                    onPointerDown: scrollHandlers.onPointerDown,
                    style: {
                        "--lyric-position": positionPercent,
                    },
                    key: trackUri || lyricsId,
                },
                react.createElement("div", {
                    className: "lyrics-lyricsContainer-SyncedSpacer lyrics-lyricsContainer-SyncedSpacer-top",
                    "aria-hidden": "true",
                }),
                react.createElement(
                    "div",
                    {
                        className: "lyrics-lyricsContainer-SyncedContent",
                        ref: lyricContentEle,
                    },
                    lyricWithEmptyLines.map(({ text, lineNumber, startTime, originalText, text2, rawIndex, isIntro }, i) => {
                        const isActive = i === activeLineIndex;
                        if (isEmptySpacerLine({ text, rawIndex, isIntro })) {
                            return react.createElement("div", {
                                key: `spacer-${i}`,
                                ref: isActive ? activeLineEle : undefined,
                                className: "lyrics-lyricsContainer-LyricsSpacerLine",
                                "aria-hidden": "true",
                            });
                        }
                        let className = "lyrics-lyricsContainer-LyricsLine";
                        let ref;

                        if (isActive) {
                            className += " lyrics-lyricsContainer-LyricsLine-active";
                            ref = activeLineEle;
                        }

                        const animationIndex = i - activeLineIndex;
                        const isOutsideWindow = isLineOutsideWindow(animationIndex, linesBefore, linesAfter);
                        if (isOutsideWindow) {
                            className += " lyrics-lyricsContainer-LyricsLine-paddingLine";
                        }
                        const { mainText, subText, subText2 } = Utils.getDisplayTexts(text, originalText, text2);

                        // Check if this is a note line - only render IdlingIndicator if ALL texts are notes
                        // This prevents duplicate indicators when display mode shows both original and translation
                        const isNote = isRenderableNoteTexts(mainText, subText, subText2);

                        if (isNote) {
                            return renderIdlingIndicator({
                                startTime,
                                nextLineStartTime: i < lyricWithEmptyLines.length - 1 ? lyricWithEmptyLines[i + 1]?.startTime : undefined,
                                isActive,
                                idleStage,
                                isIdleExiting,
                                animationIndex,
                                isPadding: isOutsideWindow,
                                key: lineNumber ?? i,
                                ref,
                            });
                        }

                        let lineInterval = 4000;
                        if (i < lyricWithEmptyLines.length - 1 && lyricWithEmptyLines[i + 1]?.startTime && startTime) {
                            lineInterval = lyricWithEmptyLines[i + 1].startTime - startTime;
                        }
                        const lineDurationSec = `${Math.min(0.60, Math.max(0.20, (lineInterval * 0.08) / 1000)).toFixed(2)}s`;

                        return react.createElement(
                            "div",
                            {
                                className,
                                style: {
                                    cursor: "pointer",
                                    "--animation-index": (animationIndex < 0 ? 0 : animationIndex) + 1,
                                    "--blur-index": Math.abs(animationIndex),
                                    "--line-transition-duration": lineDurationSec,
                                },
                                dir: "auto",
                                ref,
                                key: lineNumber ?? i,
                                onClick: () => {
                                    if (startTime) {
                                        resetUserScroll("smooth");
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
                            (() => {
                                if (!subText) return null;
                                const subProps = {
                                    className: "lyrics-lyricsContainer-LyricsLine-sub",
                                    style: { "--sub-lyric-color": CONFIG.visual["inactive-color"] },
                                };
                                if (typeof subText === "string") {
                                    subProps.dangerouslySetInnerHTML = { __html: Utils.rubyTextToHTML(subText) };
                                    return react.createElement("p", subProps);
                                }
                                return react.createElement("p", subProps, subText);
                            })(),
                            (() => {
                                if (!subText2) return null;
                                const subProps2 = {
                                    className: "lyrics-lyricsContainer-LyricsLine-sub",
                                    style: { "--sub-lyric-color": CONFIG.visual["inactive-color"] },
                                };
                                if (typeof subText2 === "string") {
                                    subProps2.dangerouslySetInnerHTML = { __html: Utils.rubyTextToHTML(subText2) };
                                    return react.createElement("p", subProps2);
                                }
                                return react.createElement("p", subProps2, subText2);
                            })()
                        );
                    })
                ),
                react.createElement("div", {
                    className: "lyrics-lyricsContainer-SyncedSpacer lyrics-lyricsContainer-SyncedSpacer-bottom",
                    "aria-hidden": "true",
                })
            )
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
    const contentRef = useRef(null);

    const padded = useMemo(() => buildPaddedLyrics(lyrics, 1), [lyrics]);

    const lyricsId = useMemo(() => lyrics[0]?.text || "no-lyrics", [lyrics]);

    const isReallySynced = useMemo(() => lyrics.length > 0 && lyrics.some(l => l.startTime !== undefined), [lyrics]);

    const positionPercent = CONFIG.visual["lyric-position"] ?? 50;

    const { activeLineIndex, idleStage, isIdleExiting } = useDiscreteSyncedState(padded, 0, isReallySynced);

    const { scrollHandlers, resetUserScroll } = useAutoSnapScroller({
        containerRef: pageRef,
        contentRef,
        targetRef: activeLineRef,
        activeKey: `${activeLineIndex}:${isIdleExiting ? 1 : 0}`,
        trackKey: trackUri || lyricsId,
        enabled: isReallySynced,
        positionPercent,
    });

    return react.createElement(
        "div",
        {
            className: `lyrics-lyricsContainer-UnsyncedLyricsPage${isReallySynced ? " is-synced" : ""}`,
            key: trackUri || lyricsId,
            ref: pageRef,
            onWheel: scrollHandlers.onWheel,
            onTouchMove: scrollHandlers.onTouchMove,
            onPointerDown: scrollHandlers.onPointerDown,
            style: isReallySynced ? { "--lyric-position": positionPercent } : undefined,
        },
        isReallySynced
            ? react.createElement("div", {
                  className: "lyrics-lyricsContainer-SyncedSpacer lyrics-lyricsContainer-SyncedSpacer-top",
                  "aria-hidden": "true",
              })
            : react.createElement("p", {
                  className: "lyrics-lyricsContainer-LyricsUnsyncedPadding",
              }),
        react.createElement(
            "div",
            {
                className: "lyrics-lyricsContainer-SyncedContent",
                ref: contentRef,
            },
            padded.map(({ text, startTime, originalText, text2, rawIndex, isIntro }, i) => {
                const isActive = !isReallySynced || i === activeLineIndex;
                if (isEmptySpacerLine({ text, rawIndex, isIntro })) {
                    return react.createElement("div", {
                        key: `spacer-${i}`,
                        ref: isReallySynced && isActive ? activeLineRef : undefined,
                        className: "lyrics-lyricsContainer-LyricsSpacerLine",
                        "aria-hidden": "true",
                    });
                }

                const { mainText, subText, subText2 } = Utils.getDisplayTexts(text, originalText, text2);

                let ref;
                if (isReallySynced && isActive) {
                    ref = activeLineRef;
                }

                const animationIndex = i - activeLineIndex;

                let className = "lyrics-lyricsContainer-LyricsLine";
                if (isActive) {
                    className += " lyrics-lyricsContainer-LyricsLine-active";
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
                        isPadding: false,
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
                            cursor: isReallySynced && startTime ? "pointer" : "default",
                            "--animation-index": (animationIndex < 0 ? 0 : animationIndex) + 1,
                            "--blur-index": Math.abs(animationIndex),
                            "--line-transition-duration": lineDurationSec,
                        },
                        dir: "auto",
                        ref,
                        key: i,
                        onClick: () => {
                            if (isReallySynced && startTime) {
                                resetUserScroll("smooth");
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
            })
        ),
        isReallySynced
            ? react.createElement("div", {
                  className: "lyrics-lyricsContainer-SyncedSpacer lyrics-lyricsContainer-SyncedSpacer-bottom",
                  "aria-hidden": "true",
              })
            : react.createElement("p", {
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
