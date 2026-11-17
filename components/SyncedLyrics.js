// SyncedLyrics.js - Synced Lyrics Pages

// Robust check for note lines - checks text AND originalText to handle translated data
const isReallyNote = (text) => {
    if (!text) return false;
    if (isNoteLine(text)) return true;
    return typeof text === "string" && text.trim() === "♪";
};

// Check if a lyric line object is a note (checks all text fields)
const isNoteLineObject = (line) => {
    if (!line || line.bgVocal?.text) return false;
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
const IDLE_EXIT_LEAD_MS = 1200;
const IDLE_SEEK_THRESHOLD_MS = 1000;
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
    if (!line || line.bgVocal?.text || typeof Utils === "undefined") return false;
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
    const activeDuration = Math.max(duration - IDLE_EXIT_LEAD_MS, 1);
    const activeProgress = Math.min(Math.max((pos - currentStartTime) / activeDuration, 0), 1);
    // Time dot 3's glow peak (85% of idlingPulse) to land right at activeDuration so exit begins immediately after peak
    const stage = activeProgress >= 0.65 ? 3 : activeProgress >= 0.35 ? 2 : activeProgress >= 0.05 ? 1 : 0;

    return {
        delay: activeDuration * 0.4,
        stage,
        isExiting: pos >= nextStartTime - IDLE_EXIT_LEAD_MS,
    };
};

const KARAOKE_SCROLL_LEAD_MS = 100;

const getKaraokeLineEndTime = (line) => {
    const words = Array.isArray(line?.words) && line.words.length > 0 ? line.words : null;
    if (!words) return null;
    for (let i = words.length - 1; i >= 0; i--) {
        if (Number.isFinite(words[i]?.endTime)) {
            return words[i].endTime;
        }
    }
    return Number.isFinite(line?.endTime) ? line.endTime : null;
};

const getNextTimedLineStart = (lines, index) => {
    if (!Array.isArray(lines)) return undefined;
    for (let i = index + 1; i < lines.length; i++) {
        const candidate = lines[i];
        if (isEmptySpacerLine(candidate)) continue;
        if (Number.isFinite(candidate?.startTime)) {
            return candidate.startTime;
        }
        return undefined;
    }
    return undefined;
};

const evaluateSyncState = (lines, pos, minActiveIndex = 0) => {
    let activeLineIndex = findActiveLineIndex(lines, pos, minActiveIndex);
    let activeLine = lines[activeLineIndex];

    // Hold the finished karaoke line cleanly at center; only start scrolling a brief lead before the next sung line starts
    const lineEnd = getKaraokeLineEndTime(activeLine);
    const nextLine = lines[activeLineIndex + 1];
    if (
        Number.isFinite(lineEnd) &&
        pos >= lineEnd &&
        nextLine &&
        !isEmptySpacerLine(nextLine) &&
        !isRenderableNoteLine(nextLine) &&
        Number.isFinite(nextLine.startTime) &&
        nextLine.startTime > lineEnd
    ) {
        const switchAt = Math.max(lineEnd, nextLine.startTime - KARAOKE_SCROLL_LEAD_MS);
        if (pos >= switchAt) {
            activeLineIndex += 1;
            activeLine = nextLine;
        }
    }

    let idleStage = 0;
    let isIdleExiting = false;

    if (isRenderableNoteLine(activeLine)) {
        const afterLine = lines[activeLineIndex + 1];
        const idle = getIdlingTiming(activeLine.startTime, afterLine?.startTime, pos);
        if (idle) {
            idleStage = idle.stage;
            isIdleExiting = idle.isExiting;
        }
    }

    return { activeLineIndex, idleStage, isIdleExiting };
};

const resolveNextIdleSeekEpoch = (prevState, nextState, isNoteLine, posJumpMs = 0) => {
    const prevEpoch = prevState?.idleSeekEpoch || 0;
    if (!isNoteLine) return prevEpoch;
    if (posJumpMs >= IDLE_SEEK_THRESHOLD_MS) {
        return prevEpoch + 1;
    }
    if (
        prevState &&
        (nextState.activeLineIndex < prevState.activeLineIndex ||
            (nextState.activeLineIndex === prevState.activeLineIndex &&
                (nextState.idleStage < prevState.idleStage || (prevState.isIdleExiting && !nextState.isIdleExiting))))
    ) {
        return prevEpoch + 1;
    }
    return prevEpoch;
};

const useDiscreteSyncedState = (lines, minActiveIndex = 0, enabled = true) => {
    const [syncState, setSyncState] = useState(() => {
        if (!enabled) {
            return { activeLineIndex: 0, idleStage: 0, isIdleExiting: false, idleSeekEpoch: 0, seekEpoch: 0 };
        }
        return {
            ...evaluateSyncState(lines, getSyncedPlaybackPosition(), minActiveIndex),
            idleSeekEpoch: 0,
            seekEpoch: 0,
        };
    });
    const stateRef = useRef(syncState);
    const lastPosRef = useRef(null);
    stateRef.current = syncState;

    const syncFromPosition = useCallback((force = false) => {
        if (!enabled) {
            lastPosRef.current = null;
            const prev = stateRef.current;
            if (prev.activeLineIndex !== 0 || prev.idleStage !== 0 || prev.isIdleExiting || prev.idleSeekEpoch !== 0 || prev.seekEpoch !== 0) {
                const reset = { activeLineIndex: 0, idleStage: 0, isIdleExiting: false, idleSeekEpoch: 0, seekEpoch: 0 };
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
        const hadPrevPos = lastPosRef.current !== null;
        const posJumpMs = hadPrevPos ? Math.abs(nextPos - lastPosRef.current) : 0;
        lastPosRef.current = nextPos;

        const nextEval = evaluateSyncState(lines, nextPos, minActiveIndex);
        const prev = stateRef.current;
        const nextEpoch = resolveNextIdleSeekEpoch(
            prev,
            nextEval,
            isRenderableNoteLine(lines[nextEval.activeLineIndex]),
            posJumpMs
        );
        const nextSeekEpoch = hadPrevPos && posJumpMs >= IDLE_SEEK_THRESHOLD_MS ? (prev.seekEpoch || 0) + 1 : (prev.seekEpoch || 0);
        if (
            nextEval.activeLineIndex !== prev.activeLineIndex ||
            nextEval.idleStage !== prev.idleStage ||
            nextEval.isIdleExiting !== prev.isIdleExiting ||
            nextEpoch !== prev.idleSeekEpoch ||
            nextSeekEpoch !== prev.seekEpoch
        ) {
            const nextState = { ...nextEval, idleSeekEpoch: nextEpoch, seekEpoch: nextSeekEpoch };
            stateRef.current = nextState;
            setSyncState(nextState);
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

const renderIdlingIndicator = ({ startTime, nextLineStartTime, isActive, idleStage = 0, isIdleExiting = false, idleSeekEpoch = 0, animationIndex, isPadding, key, ref }) => {
    const timing = getIdlingTiming(startTime, nextLineStartTime, Number(startTime) || 0);
    if (!timing) {
        return null;
    }

    const active = Boolean(isActive);
    const isExited = !active && animationIndex < 0;
    const stage = active ? idleStage : isExited ? 3 : 0;
    const isExiting = active && Boolean(isIdleExiting);

    return react.createElement(IdlingIndicator, {
        isActive: active,
        stage,
        delay: timing.delay,
        blurIndex: Math.abs(animationIndex),
        isPadding,
        isExiting,
        isExited,
        seekKey: active ? idleSeekEpoch : 0,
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

const getElementTopInContainer = (container, el) => {
    if (!el) return 0;
    let top = 0;
    let node = el;
    // Walk offsetParent chain up to container so temporary transform/will-change on SyncedContent
    // never drops SyncedSpacer-top from target.offsetTop.
    while (node && node !== container) {
        if (container && typeof container.contains === "function" && !container.contains(node)) {
            break;
        }
        top += node.offsetTop || 0;
        node = node.offsetParent;
    }
    return top;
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
const SPRING_OMEGA = 8.2;
const SPRING_SETTLE_EPSILON = 0.03;
const SPRING_VELOCITY_EPSILON = 0.5;
const SPRING_MAX_DURATION_SEC = 1.2;

const getBlurTier = (distance) => Math.min(3, Math.abs(distance || 0));

const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const getAnimationTimestampMs = () =>
    typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now();

const setContentTransformY = (contentEl, translateY) => {
    if (!contentEl?.style) return;
    if (Math.abs(translateY) < 0.02) {
        if (contentEl.style.transform) contentEl.style.transform = "";
        if (contentEl.style.willChange) contentEl.style.willChange = "";
        return;
    }
    contentEl.style.willChange = "transform";
    contentEl.style.transform = `translate3d(0, ${translateY.toFixed(3)}px, 0)`;
};

/**
 * Critically damped harmonic oscillator (zeta = 1, 0% overshoot).
 * Keeps consecutive line switches C1-continuous by carrying current offset and velocity forward.
 */
const evaluateCriticallyDampedSpring = (initialOffset, initialVelocity, elapsedSec, omega = SPRING_OMEGA) => {
    const t = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
    const decay = Math.exp(-omega * t);
    const coeff = initialVelocity + omega * initialOffset;
    const offset = (initialOffset + coeff * t) * decay;
    const velocity = (initialVelocity - omega * coeff * t) * decay;
    const settled =
        t >= SPRING_MAX_DURATION_SEC ||
        (Math.abs(offset) <= SPRING_SETTLE_EPSILON && Math.abs(velocity) <= SPRING_VELOCITY_EPSILON);
    return settled
        ? { offset: 0, velocity: 0, settled: true }
        : { offset, velocity, settled: false };
};

const shouldUseSpringScroll = ({ behavior, delta, velocity = 0, viewportHeight, reducedMotion, canAnimate }) => {
    if (behavior !== "smooth" || reducedMotion || !canAnimate) return false;
    const absDelta = Math.abs(delta || 0);
    const maxSmoothJump = Math.max((viewportHeight || 0) * 1.15, 650);
    return (absDelta >= 0.5 || Math.abs(velocity || 0) > SPRING_VELOCITY_EPSILON) && absDelta <= maxSmoothJump;
};

/**
 * Keeps the active synced lyric aligned inside a scrollable container while allowing
 * free manual wheel/touch/scrollbar scrolling with a delayed smooth snap-back,
 * unified critically-damped spring scrolling, and IntersectionObserver offscreen culling.
 */
const useAutoSnapScroller = ({
    containerRef,
    contentRef,
    targetRef,
    activeKey,
    trackKey,
    seekKey = 0,
    lineCount = 0,
    enabled = true,
    snapDelayMs = AUTO_SNAP_DELAY_MS,
    positionPercent = 50,
}) => {
    const userScrollingRef = useRef(false);
    const hasInitialCenteredRef = useRef(false);
    const lastViewportHeightRef = useRef(0);
    const snapTimerRef = useRef(null);
    const prevTrackKeyRef = useRef(trackKey);
    const prevSeekKeyRef = useRef(seekKey);
    const springStateRef = useRef(null);
    const cascadeAnimsRef = useRef([]);

    const cancelCascadeWave = useCallback(() => {
        const anims = cascadeAnimsRef.current;
        if (!anims.length) return;
        for (let i = 0; i < anims.length; i++) {
            try { anims[i].cancel(); } catch (_) {}
        }
        cascadeAnimsRef.current = [];
    }, []);

    const triggerCascadeWave = useCallback((contentEl, targetEl, deltaPx) => {
        if (!contentEl || !targetEl || Math.abs(deltaPx) < 2) return;
        cancelCascadeWave();
        const lines = typeof contentEl.querySelectorAll === "function"
            ? Array.from(contentEl.querySelectorAll(".lyrics-lyricsContainer-LyricsLine"))
            : Array.from(contentEl.children || []);
        const targetIdx = lines.indexOf(targetEl);
        if (targetIdx < 0) return;

        const movingDown = deltaPx >= 0;
        const amp = Math.min(1.0, Math.max(0.45, Math.abs(deltaPx) * 0.012));
        const nudgePx = movingDown ? amp : -amp;
        const startIdx = Math.max(0, targetIdx - 2);
        const endIdx = Math.min(lines.length - 1, targetIdx + 5);
        const created = [];

        for (let i = startIdx; i <= endIdx; i++) {
            const el = lines[i];
            if (!el || typeof el.animate !== "function") continue;
            if (el.classList?.contains("lyrics-line-offscreen") || el.classList?.contains("lyrics-lyricsContainer-LyricsSpacerLine")) {
                continue;
            }
            const waveIndex = movingDown ? Math.max(0, i - Math.max(0, targetIdx - 1)) : Math.max(0, (targetIdx + 1) - i);
            try {
                // Start cleanly from 0px at frame 0 so staggered delays never step-jump mid-scroll
                const anim = el.animate(
                    [
                        { offset: 0, transform: "translate3d(0, 0px, 0)", easing: "cubic-bezier(0.33, 1, 0.68, 1)" },
                        { offset: 0.28, transform: `translate3d(0, ${nudgePx.toFixed(3)}px, 0)`, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
                        { offset: 1, transform: "translate3d(0, 0px, 0)" },
                    ],
                    {
                        duration: 320,
                        delay: Math.min(84, waveIndex * 14),
                        composite: "add",
                        fill: "none",
                    }
                );
                if (anim) {
                    created.push(anim);
                    anim.onfinish = () => {
                        const list = cascadeAnimsRef.current;
                        const pos = list.indexOf(anim);
                        if (pos !== -1) list.splice(pos, 1);
                    };
                }
            } catch (_) {}
        }
        cascadeAnimsRef.current = created;
    }, [cancelCascadeWave]);

    const cancelSpringScroll = useCallback(({ commit = true, resetTransform = true, cancelCascade = true } = {}) => {
        if (cancelCascade) {
            cancelCascadeWave();
        }
        const activeSpring = springStateRef.current;
        const container = containerRef?.current;
        if (activeSpring) {
            if (activeSpring.rafId && typeof cancelAnimationFrame === "function") {
                cancelAnimationFrame(activeSpring.rafId);
            }
            if (commit && container && Number.isFinite(container.scrollTop)) {
                const liveOffset = Number.isFinite(activeSpring.currentOffset)
                    ? activeSpring.currentOffset
                    : activeSpring.initialOffset;
                container.scrollTop = activeSpring.targetTop + liveOffset;
            }
            springStateRef.current = null;
        }
        if (resetTransform) {
            setContentTransformY(contentRef?.current, 0);
        }
    }, [containerRef, contentRef, cancelCascadeWave]);

    const setUserScrollingClass = useCallback((active) => {
        const container = containerRef.current;
        if (container && container.classList) {
            container.classList.toggle("user-scrolling", active);
        }
    }, [containerRef]);

    const applyInstantScrollTop = useCallback((container, top, behavior = "auto") => {
        if (typeof container.scrollTo === "function") {
            container.scrollTo({ top, behavior });
        } else {
            container.scrollTop = top;
        }
    }, []);

    const scrollToTarget = useCallback((behavior = "smooth", { triggerCascade = true } = {}) => {
        if (!enabled) return false;
        const container = containerRef.current;
        const target = targetRef.current;
        if (!container || !target) return false;
        const rawTop = computeCenteredScrollTop(
            container.clientHeight,
            getElementTopInContainer(container, target),
            target.offsetHeight,
            positionPercent
        );
        const scrollHeight = Number(container.scrollHeight);
        const maxScrollTop = Number.isFinite(scrollHeight) && scrollHeight > container.clientHeight
            ? Math.max(0, scrollHeight - container.clientHeight)
            : Infinity;
        const nextTop = Math.min(rawTop, maxScrollTop);

        const nowMs = getAnimationTimestampMs();
        let currentTop = Number.isFinite(container.scrollTop) ? container.scrollTop : 0;
        let currentVelocity = 0;

        if (springStateRef.current) {
            const active = springStateRef.current;
            const elapsedSec = Math.max(0, (nowMs - active.startTimeMs) / 1000);
            const current = evaluateCriticallyDampedSpring(active.initialOffset, active.initialVelocity, elapsedSec);
            currentTop = active.targetTop + current.offset;
            currentVelocity = current.velocity;
            if (behavior === "smooth" && Math.abs(nextTop - active.targetTop) < 0.5) {
                return true;
            }
        }

        const delta = nextTop - currentTop;
        const canAnimate =
            typeof requestAnimationFrame === "function" &&
            Number.isFinite(container.scrollTop);

        if (shouldUseSpringScroll({
            behavior,
            delta,
            velocity: currentVelocity,
            viewportHeight: container.clientHeight,
            // Windows MinAnimate = 0 forces prefers-reduced-motion: reduce in Chromium; keep spring auto-scroll enabled
            reducedMotion: false,
            canAnimate,
        })) {
            cancelSpringScroll({ commit: false, resetTransform: false, cancelCascade: triggerCascade });
            container.scrollTop = nextTop;
            const actualTargetTop = Number.isFinite(container.scrollTop) ? container.scrollTop : nextTop;
            const initialOffset = currentTop - actualTargetTop;
            const content = contentRef?.current;

            if (Math.abs(initialOffset) <= SPRING_SETTLE_EPSILON && Math.abs(currentVelocity) <= SPRING_VELOCITY_EPSILON) {
                setContentTransformY(content, 0);
                return true;
            }

            const state = {
                targetTop: actualTargetTop,
                initialOffset,
                currentOffset: initialOffset,
                initialVelocity: currentVelocity,
                startTimeMs: nowMs,
                rafId: 0,
            };
            springStateRef.current = state;
            setContentTransformY(content, -initialOffset);
            if (triggerCascade) {
                triggerCascadeWave(content, target, -initialOffset);
            }

            const tick = (frameTimeMs) => {
                if (springStateRef.current !== state) return;
                const sampleMs = Number.isFinite(frameTimeMs)
                    ? Math.max(frameTimeMs, state.startTimeMs)
                    : getAnimationTimestampMs();
                const elapsedSec = Math.max(0, (sampleMs - state.startTimeMs) / 1000);
                const next = evaluateCriticallyDampedSpring(state.initialOffset, state.initialVelocity, elapsedSec);
                state.currentOffset = next.offset;
                if (next.settled) {
                    setContentTransformY(contentRef?.current, 0);
                    springStateRef.current = null;
                    return;
                }
                setContentTransformY(contentRef?.current, -next.offset);
                state.rafId = requestAnimationFrame(tick);
            };

            state.rafId = requestAnimationFrame(tick);
            return true;
        }

        cancelSpringScroll({ commit: false });
        applyInstantScrollTop(container, nextTop, canAnimate ? "auto" : behavior);
        return true;
    }, [containerRef, contentRef, targetRef, enabled, positionPercent, cancelSpringScroll, triggerCascadeWave, applyInstantScrollTop]);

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
        cancelSpringScroll();
        userScrollingRef.current = true;
        setUserScrollingClass(true);
        clearSnapTimer();
        snapTimerRef.current = setTimeout(() => {
            snapTimerRef.current = null;
            userScrollingRef.current = false;
            setUserScrollingClass(false);
            scrollToTarget("smooth");
        }, snapDelayMs);
    }, [enabled, snapDelayMs, cancelSpringScroll, clearSnapTimer, setUserScrollingClass, scrollToTarget]);

    useEffect(() => {
        return () => {
            cancelSpringScroll({ commit: false });
            clearSnapTimer();
            userScrollingRef.current = false;
            setUserScrollingClass(false);
        };
    }, [cancelSpringScroll, clearSnapTimer, setUserScrollingClass]);

    react.useLayoutEffect(() => {
        const trackChanged = prevTrackKeyRef.current !== trackKey;
        if (trackChanged) {
            prevTrackKeyRef.current = trackKey;
            prevSeekKeyRef.current = seekKey;
            hasInitialCenteredRef.current = false;
            lastViewportHeightRef.current = 0;
            cancelSpringScroll({ commit: false });
            clearSnapTimer();
            userScrollingRef.current = false;
            setUserScrollingClass(false);
        }
        const seekChanged = !trackChanged && prevSeekKeyRef.current !== seekKey;
        if (seekChanged) {
            prevSeekKeyRef.current = seekKey;
            clearSnapTimer();
            userScrollingRef.current = false;
            setUserScrollingClass(false);
        }
        if (!enabled) {
            cancelSpringScroll({ commit: false });
            clearSnapTimer();
            userScrollingRef.current = false;
            setUserScrollingClass(false);
            return;
        }
        const container = containerRef.current;
        if (container) {
            lastViewportHeightRef.current = container.clientHeight || 0;
            if (container.style) {
                container.style.setProperty("--synced-viewport-height", `${container.clientHeight}px`);
            }
        }
        if (userScrollingRef.current) return;
        const behavior = !hasInitialCenteredRef.current || seekChanged ? "auto" : "smooth";
        if (scrollToTarget(behavior) && container && container.clientHeight > 0) {
            hasInitialCenteredRef.current = true;
        }
    }, [enabled, activeKey, trackKey, seekKey, positionPercent, containerRef, scrollToTarget, cancelSpringScroll, clearSnapTimer, setUserScrollingClass]);

    useEffect(() => {
        if (!enabled) return;
        const container = containerRef.current;
        if (!container || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(() => {
            const nextHeight = container.clientHeight || 0;
            const prevHeight = lastViewportHeightRef.current;
            const viewportChanged = prevHeight > 0 && Math.abs(nextHeight - prevHeight) >= 1;
            lastViewportHeightRef.current = nextHeight;

            if (container.style) {
                container.style.setProperty("--synced-viewport-height", `${nextHeight}px`);
            }
            if (!userScrollingRef.current) {
                const target = targetRef.current;
                const activeSpring = springStateRef.current;
                if (!viewportChanged && hasInitialCenteredRef.current && target && activeSpring) {
                    const rawUpdatedTop = computeCenteredScrollTop(
                        nextHeight,
                        getElementTopInContainer(container, target),
                        target.offsetHeight,
                        positionPercent
                    );
                    const scrollHeight = Number(container.scrollHeight);
                    const maxScrollTop = Number.isFinite(scrollHeight) && scrollHeight > nextHeight
                        ? Math.max(0, scrollHeight - nextHeight)
                        : Infinity;
                    const updatedTop = Math.min(rawUpdatedTop, maxScrollTop);
                    if (Math.abs(updatedTop - activeSpring.targetTop) < 1) {
                        return;
                    }
                    scrollToTarget("smooth", { triggerCascade: false });
                    return;
                }
                scrollToTarget("auto");
            }
        });
        ro.observe(container);
        if (contentRef?.current) {
            ro.observe(contentRef.current);
        }
        return () => ro.disconnect();
    }, [enabled, containerRef, contentRef, targetRef, positionPercent, scrollToTarget]);

    useEffect(() => {
        if (!enabled || typeof IntersectionObserver === "undefined") return;
        const container = containerRef.current;
        const content = contentRef?.current;
        if (!container || !content || typeof content.querySelectorAll !== "function") return;
        const io = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    const target = entry.target;
                    if (target && target.classList) {
                        target.classList.toggle("lyrics-line-offscreen", !entry.isIntersecting);
                    }
                }
            },
            { root: container, rootMargin: "320px 0px" }
        );
        const lines = content.querySelectorAll(".lyrics-lyricsContainer-LyricsLine");
        for (let i = 0; i < lines.length; i++) {
            io.observe(lines[i]);
        }
        return () => {
            io.disconnect();
            for (let i = 0; i < lines.length; i++) {
                lines[i].classList?.remove("lyrics-line-offscreen");
            }
        };
    }, [enabled, trackKey, lineCount, containerRef, contentRef]);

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

const renderLyricsSubLine = (
    content,
    {
        key,
        lineWords,
        renderKaraoke = false,
        startTime,
        endTime,
        nextLineStartTime,
        tempoBpm,
        isActive = false,
        keepSyncAlive = false,
        isBackingSub = false,
        bgPosition = "below",
    } = {}
) => {
    if (!content) return null;
    const trimmed = typeof content === "string" ? content.trim() : "";
    const shouldSync = Boolean(
        renderKaraoke &&
            trimmed &&
            trimmed !== "Fetching translation..." &&
            Array.isArray(lineWords) &&
            lineWords.length > 0
    );
    const baseClass = isBackingSub
        ? `lyrics-lyricsContainer-LyricsLine-bg-sub${bgPosition === "above" ? " lyrics-bg-above" : ""}`
        : "lyrics-lyricsContainer-LyricsLine-sub";
    const props = {
        key,
        className: shouldSync
            ? `${baseClass} lyrics-line-karaoke lyrics-line-sub-karaoke`
            : baseClass,
    };
    if (shouldSync) {
        return react.createElement(
            "p",
            props,
            react.createElement(KaraokeLine, {
                words: lineWords,
                text: content,
                startTime,
                endTime,
                nextLineStartTime,
                tempoBpm,
                isActive,
                keepSyncAlive,
                isSubLine: true,
            })
        );
    }
    if (typeof content === "string") {
        props.dangerouslySetInnerHTML = { __html: Utils.rubyTextToHTML(content) };
        return react.createElement("p", props);
    }
    return react.createElement("p", props, content);
};

const NON_VOCAL_PAREN_RE = /^[\(\（]\s*(?:x\s*\d+|\d+\s*x|×\s*\d+|\d+\s*×|repeat|chorus|verse\s*\d*|bridge|intro|outro|pre-?chorus|post-?chorus|hook|refrain|solo|instrumental|interlude|ad-?lib|(?:feat|ft)\.?\b[^)\）]*)\s*[\)\）]$/i;

const stripHtmlTags = (s) =>
    String(s || "")
        .replace(/<r[pt]\b[^>]*>[\s\S]*?<\/r[pt]>/gi, "")
        .replace(/<[^>]*>/g, "");

const hasVocalChars = (s) => {
    const plain = stripHtmlTags(s).replace(/[\(\（\)\）\s.,!?;:'"…♪♫~–—-]+/g, "");
    return plain.length > 0;
};

const stepIgnoredHtmlDepth = (tagBuf, rpRtDepth) => {
    const m = tagBuf.match(/^<\s*(\/?)\s*(rp|rt)\b[^>]*>$/i);
    if (!m) return rpRtDepth;
    if (m[1]) return Math.max(0, rpRtDepth - 1);
    if (/\/>$/.test(tagBuf)) return rpRtDepth;
    return rpRtDepth + 1;
};

const findMatchingCloseParen = (str, startIdx) => {
    let depth = 0;
    let inTag = false;
    let tagBuf = "";
    let rpRtDepth = 0;
    for (let i = startIdx; i < str.length; i++) {
        const ch = str[i];
        if (inTag) {
            tagBuf += ch;
            if (ch === ">") {
                inTag = false;
                rpRtDepth = stepIgnoredHtmlDepth(tagBuf, rpRtDepth);
                tagBuf = "";
            }
            continue;
        }
        if (ch === "<") {
            inTag = true;
            tagBuf = ch;
            continue;
        }
        if (rpRtDepth > 0) continue;
        if (ch === "(" || ch === "（") depth++;
        else if (ch === ")" || ch === "）") {
            depth--;
            if (depth === 0) return i;
            if (depth < 0) return -1;
        }
    }
    return -1;
};

const collectTopLevelParenGroups = (str) => {
    const groups = [];
    let inTag = false;
    let tagBuf = "";
    let rpRtDepth = 0;
    for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (inTag) {
            tagBuf += ch;
            if (ch === ">") {
                inTag = false;
                rpRtDepth = stepIgnoredHtmlDepth(tagBuf, rpRtDepth);
                tagBuf = "";
            }
            continue;
        }
        if (ch === "<") {
            inTag = true;
            tagBuf = ch;
            continue;
        }
        if (rpRtDepth > 0) continue;
        if (ch === "(" || ch === "（") {
            const closeIdx = findMatchingCloseParen(str, i);
            if (closeIdx !== -1) {
                groups.push({ start: i, end: closeIdx, raw: str.slice(i, closeIdx + 1) });
                i = closeIdx;
            }
        }
    }
    return groups;
};

const isStandaloneBackingText = (rawText) => {
    if (typeof rawText !== "string") return false;
    const str = rawText.trim();
    if (!str || (str[0] !== "(" && str[0] !== "（")) return false;
    const groups = collectTopLevelParenGroups(str);
    if (groups.length === 0) return false;
    let cursor = 0;
    for (const g of groups) {
        if (str.slice(cursor, g.start).trim() !== "") return false;
        if (NON_VOCAL_PAREN_RE.test(g.raw) || !hasVocalChars(g.raw)) return false;
        cursor = g.end + 1;
    }
    return str.slice(cursor).trim() === "";
};

const stripOuterBackingParens = (rawText) => {
    if (typeof rawText !== "string") return rawText;
    const trimmed = rawText.trim();
    if (!trimmed) return "";
    if (isStandaloneBackingText(trimmed)) {
        return collectTopLevelParenGroups(trimmed)
            .map((g) => g.raw.slice(1, -1).trim())
            .filter(Boolean)
            .join(" · ");
    }
    const groups = collectTopLevelParenGroups(trimmed);
    if (groups.length === 1 && groups[0].start === 0 && groups[0].end === trimmed.length - 1) {
        return trimmed.slice(1, -1).trim();
    }
    return trimmed;
};

const stripBackingWordsParens = (words) => {
    if (!Array.isArray(words) || words.length === 0) return words;
    const joined = words.map((w) => String(w?.word ?? "")).join("").trim();
    if (!joined.startsWith("(") && !joined.startsWith("（")) return words;
    if (isStandaloneBackingText(joined)) {
        const groups = collectTopLevelParenGroups(joined);
        if (groups.length > 1) {
            const out = words
                .map((w) => ({ ...w, word: String(w?.word ?? "").replace(/[\(\（\)\）]/g, "") }))
                .filter((w) => w.word.length > 0);
            return out.length > 0 ? out : words;
        }
    }
    const out = words.map((w) => ({ ...w }));
    out[0].word = String(out[0].word || "").replace(/^(\s*)[\(\（]+/, "$1");
    out[out.length - 1].word = String(out[out.length - 1].word || "").replace(/[\)\）]+(\s*)$/, "$1");
    const filtered = out.filter((w) => String(w.word || "").length > 0);
    return filtered.length > 0 ? filtered : words;
};

const joinOutsideSegment = (left, right) => {
    const l = left.replace(/\s+$/, "");
    const r = right.replace(/^\s+/, "");
    if (!l) return r.replace(/^[,，、;；]+\s*/, "");
    if (!r) return l;
    if (/^[,，、;；.!?:：]/.test(r)) return `${l}${r}`;
    return `${l} ${r}`;
};

const extractInlineBackingText = (rawText) => {
    if (typeof rawText !== "string") return null;
    const trimmed = rawText.trim();
    if (!trimmed || isStandaloneBackingText(trimmed)) return null;

    const vocalGroups = collectTopLevelParenGroups(trimmed).filter(
        (g) => !NON_VOCAL_PAREN_RE.test(g.raw) && hasVocalChars(g.raw)
    );
    if (vocalGroups.length === 0) return null;

    let mainText = "";
    let cursor = 0;
    for (const g of vocalGroups) {
        const before = trimmed.slice(cursor, g.start);
        if (mainText || before.trim()) {
            mainText = joinOutsideSegment(mainText, before);
        }
        cursor = g.end + 1;
    }
    const tail = trimmed.slice(cursor);
    mainText = joinOutsideSegment(mainText, tail).replace(/\s{2,}/g, " ").trim();
    if (vocalGroups[vocalGroups.length - 1].end === trimmed.length - 1) {
        mainText = mainText.replace(/[,，、;；]+\s*$/, "").trim();
    }

    if (!hasVocalChars(mainText) || isStandaloneBackingText(mainText)) return null;

    const bgText = vocalGroups
        .map((g) => g.raw.slice(1, -1).trim())
        .filter(Boolean)
        .join(" · ");
    if (!bgText) return null;

    const position = vocalGroups.length === 1 && vocalGroups[0].start === 0 ? "above" : "below";
    return { bgText, mainText, position };
};

const appendMainTokenCleanly = (mainWords, token) => {
    if (!token || !token.word) return;
    if (mainWords.length > 0 && /^[,，、;；.!?:：]+\s*$/.test(token.word)) {
        const prev = mainWords[mainWords.length - 1];
        const trailingWs = (prev.word || "").match(/\s+$/)?.[0] || "";
        const nextSuffix = trailingWs || (/\s$/.test(token.word) ? " " : "");
        prev.word = String(prev.word || "").replace(/\s+$/, "") + token.word.trim() + nextSuffix;
        return;
    }
    if (mainWords.length > 0 && /\s$/.test(mainWords[mainWords.length - 1].word || "") && /^\s+/.test(token.word)) {
        const trimmedStart = token.word.replace(/^\s+/, "");
        if (!trimmedStart) return;
        mainWords.push({ ...token, word: trimmedStart });
        return;
    }
    mainWords.push(token);
};

const trimGroupEdgeSpaces = (groupTokens) => {
    const out = groupTokens.map((t) => ({ ...t }));
    if (out.length > 0) out[0].word = String(out[0].word || "").replace(/^\s+/, "");
    if (out.length > 0) out[out.length - 1].word = String(out[out.length - 1].word || "").replace(/\s+$/, "");
    return out.filter((t) => String(t.word || "").length > 0);
};

const splitWordsByBackingParens = (words) => {
    if (!Array.isArray(words) || words.length < 2) return null;

    const mainWords = [];
    const bgGroups = [];
    let inBg = false;
    let depth = 0;
    let rpRtDepth = 0;
    let curGroupWords = [];
    let curRawFallback = [];
    let justExitedBg = false;

    for (let i = 0; i < words.length; i++) {
        const w = words[i] || {};
        const wStr = String(w.word ?? "");
        let mainBuf = "";
        let bgBuf = "";
        let rawBuf = "";
        let inTag = false;
        let tagBuf = "";

        for (let c = 0; c < wStr.length; c++) {
            const ch = wStr[c];
            if (inTag) {
                tagBuf += ch;
                if (ch === ">") {
                    inTag = false;
                    rpRtDepth = stepIgnoredHtmlDepth(tagBuf, rpRtDepth);
                    tagBuf = "";
                }
                if (inBg) {
                    bgBuf += ch;
                    rawBuf += ch;
                } else {
                    mainBuf += ch;
                }
                continue;
            }
            if (ch === "<") {
                inTag = true;
                tagBuf = ch;
                if (inBg) {
                    bgBuf += ch;
                    rawBuf += ch;
                } else {
                    mainBuf += ch;
                }
                continue;
            }
            if (rpRtDepth > 0) {
                if (inBg) {
                    bgBuf += ch;
                    rawBuf += ch;
                } else {
                    mainBuf += ch;
                }
                continue;
            }
            if (!inBg) {
                if (ch === "(" || ch === "（") {
                    if (mainBuf) {
                        appendMainTokenCleanly(mainWords, { ...w, word: mainBuf });
                        mainBuf = "";
                    }
                    inBg = true;
                    depth = 1;
                    curGroupWords = [];
                    curRawFallback = [];
                    rawBuf = ch;
                    bgBuf = "";
                } else {
                    mainBuf += ch;
                }
            } else {
                rawBuf += ch;
                if (ch === "(" || ch === "（") {
                    depth++;
                    bgBuf += ch;
                } else if (ch === ")" || ch === "）") {
                    depth--;
                    if (depth > 0) {
                        bgBuf += ch;
                    } else {
                        if (bgBuf) curGroupWords.push({ ...w, word: bgBuf });
                        curRawFallback.push({ ...w, word: rawBuf });
                        bgBuf = "";
                        rawBuf = "";
                        const groupRaw = curRawFallback.map((t) => t.word).join("").trim();
                        if (!NON_VOCAL_PAREN_RE.test(groupRaw) && hasVocalChars(groupRaw)) {
                            const cleaned = trimGroupEdgeSpaces(curGroupWords);
                            if (cleaned.length > 0) {
                                bgGroups.push(cleaned);
                                justExitedBg = true;
                            }
                        } else {
                            for (const rf of curRawFallback) appendMainTokenCleanly(mainWords, rf);
                        }
                        inBg = false;
                        curGroupWords = [];
                        curRawFallback = [];
                    }
                } else {
                    bgBuf += ch;
                }
            }
        }

        if (inBg) {
            if (bgBuf) curGroupWords.push({ ...w, word: bgBuf });
            if (rawBuf) curRawFallback.push({ ...w, word: rawBuf });
        } else if (mainBuf) {
            let cleanMainBuf = mainBuf;
            if (justExitedBg && mainWords.length === 0) {
                cleanMainBuf = cleanMainBuf.replace(/^[\s,，、;；]+/, "");
            }
            justExitedBg = false;
            if (cleanMainBuf) appendMainTokenCleanly(mainWords, { ...w, word: cleanMainBuf });
        }
    }

    if (inBg || bgGroups.length === 0 || mainWords.length === 0) {
        return null;
    }

    if (mainWords.length > 1 && /^[,，、;；\s]+$/.test(String(mainWords[0]?.word ?? ""))) {
        mainWords.shift();
    }
    if (mainWords.length === 0) return null;
    mainWords[mainWords.length - 1].word = String(mainWords[mainWords.length - 1].word || "").replace(/\s+$/, "");

    const bgWords = [];
    for (let g = 0; g < bgGroups.length; g++) {
        if (g > 0) {
            const sepTime = bgGroups[g][0]?.startTime ?? bgGroups[g - 1][bgGroups[g - 1].length - 1]?.endTime ?? 0;
            bgWords.push({ word: " · ", startTime: sepTime, endTime: sepTime, time: 0 });
        }
        bgWords.push(...bgGroups[g]);
    }

    return bgWords.length > 0 && mainWords.length > 0 ? { bgWords, mainWords } : null;
};

const isStandaloneBackingLine = (line) => {
    if (!line || line.bgVocal?.text || isEmptySpacerLine(line)) return false;
    let raw = "";
    if (typeof line.originalText === "string" && line.originalText.trim()) {
        raw = line.originalText;
    } else if (typeof line.text === "string") {
        raw = line.text;
    } else if (Array.isArray(line.text)) {
        raw = line.text.map((w) => w?.word || "").join("");
    }
    return isStandaloneBackingText(raw);
};

const isGroupPerformerLabel = (performer, agentType) =>
    agentType === "group" || /^(both|all|all artists|everyone|chorus|ensemble|v1000)$/i.test(String(performer || "").trim());

const computeLineVocalMeta = (lines) => {
    if (!Array.isArray(lines) || lines.length === 0) {
        return { isMultiSinger: false, lineMeta: [] };
    }
    const soloSpeakers = [];
    let hasGroup = false;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line || isEmptySpacerLine(line)) continue;
        if (isGroupPerformerLabel(line.performer, line.agentType)) {
            hasGroup = true;
            continue;
        }
        const key = line.agent || line.performer || "";
        if (key && !soloSpeakers.includes(key)) {
            soloSpeakers.push(key);
        }
    }

    const isMultiSinger = soloSpeakers.length >= 2 || (soloSpeakers.length >= 1 && hasGroup);
    if (!isMultiSinger) {
        return {
            isMultiSinger: false,
            lineMeta: lines.map((line) => ({
                duetClass: "",
                showSpeakerLabel: null,
                isBackground: Boolean(line?.isBackground) || isStandaloneBackingLine(line),
            })),
        };
    }

    const primaryKey = soloSpeakers.includes("v1") ? "v1" : soloSpeakers[0];
    let prevSpeakerKey = null;
    const lineMeta = lines.map((line) => {
        if (!line || isEmptySpacerLine(line)) {
            return { duetClass: "", showSpeakerLabel: null, isBackground: false };
        }
        const isGroup = isGroupPerformerLabel(line.performer, line.agentType);
        const rawKey = isGroup ? "__group__" : (line.agent || line.performer || "");
        if (!rawKey) {
            // Reset speaker badge memory across unlabeled instrumental interludes
            if (isNoteLineObject(line) && !line.bgVocal) prevSpeakerKey = null;
            return {
                duetClass: "",
                showSpeakerLabel: null,
                isBackground: Boolean(line.isBackground) || isStandaloneBackingLine(line),
            };
        }
        let duetClass = "";
        if (isGroup) {
            duetClass = "lyrics-line-duet-group";
        } else if (rawKey === primaryKey) {
            duetClass = "lyrics-line-duet-primary";
        } else {
            duetClass = "lyrics-line-duet-opposite";
        }
        const labelText = typeof line.performer === "string" ? line.performer.trim() : "";
        const showSpeakerLabel = labelText && rawKey !== prevSpeakerKey ? labelText : null;
        prevSpeakerKey = rawKey;
        return {
            duetClass,
            showSpeakerLabel,
            isBackground: Boolean(line.isBackground) || isStandaloneBackingLine(line),
        };
    });

    return { isMultiSinger: true, lineMeta };
};

const renderSpeakerBadge = (label) => {
    if (!label) return null;
    return react.createElement(
        "div",
        { className: "lyrics-line-speaker-wrap" },
        react.createElement("span", { className: "lyrics-line-speaker-badge" }, label)
    );
};

const renderBackingVocal = ({ bgVocal, isActive, keepSyncAlive, isKara, tempoBpm, nextLineStartTime, position = "below" }) => {
    if (!bgVocal || !bgVocal.text) return null;
    const rawBgText = typeof bgVocal.text === "string" ? stripOuterBackingParens(bgVocal.text) : "";
    if (!rawBgText && !Array.isArray(bgVocal.words)) return null;
    const bgWords = Array.isArray(bgVocal.words) && bgVocal.words.length > 0 ? stripBackingWordsParens(bgVocal.words) : null;
    const useBgKaraoke = Boolean(isKara && bgWords);
    const posClass = position === "above" ? " lyrics-bg-above" : "";
    const className = `lyrics-lyricsContainer-LyricsLine-bg${posClass}${useBgKaraoke ? " lyrics-line-karaoke" : ""}`;

    return react.createElement(
        "p",
        {
            key: "bg",
            className,
            ...(!useBgKaraoke && rawBgText
                ? { dangerouslySetInnerHTML: { __html: Utils.rubyTextToHTML(rawBgText) } }
                : {}),
        },
        useBgKaraoke
            ? react.createElement(KaraokeLine, {
                  words: bgWords,
                  text: rawBgText,
                  startTime: bgVocal.startTime,
                  endTime: bgVocal.endTime,
                  nextLineStartTime: nextLineStartTime ?? bgVocal.endTime,
                  tempoBpm,
                  isActive,
                  keepSyncAlive,
              })
            : null
    );
};

const renderLyricsLineContent = ({
    mainText,
    subText,
    subText2,
    lineWords,
    renderKaraoke,
    startTime,
    endTime,
    nextTimedStart,
    tempoBpm,
    isActive,
    keepSyncAlive = false,
    isKara,
    speakerLabel,
    bgVocal,
    isBackground = false,
}) => {
    let displayMainText = mainText;
    let displaySubText = subText;
    let displaySubText2 = subText2;
    let effectiveMainWords = lineWords;
    let resolvedBgVocal = bgVocal || null;
    let bgPosition = resolvedBgVocal?.position || "below";
    let mainStartTime = startTime;

    if (isBackground && !resolvedBgVocal) {
        if (typeof displayMainText === "string") displayMainText = stripOuterBackingParens(displayMainText);
        if (typeof displaySubText === "string" && displaySubText.trim() !== "Fetching translation...") {
            displaySubText = stripOuterBackingParens(displaySubText);
        }
        if (typeof displaySubText2 === "string" && displaySubText2.trim() !== "Fetching translation...") {
            displaySubText2 = stripOuterBackingParens(displaySubText2);
        }
        if (Array.isArray(effectiveMainWords) && effectiveMainWords.length > 0) {
            effectiveMainWords = stripBackingWordsParens(effectiveMainWords);
        }
    }

    const mainSplit = !resolvedBgVocal && !isBackground && typeof mainText === "string" ? extractInlineBackingText(mainText) : null;
    if (mainSplit) {
        bgPosition = mainSplit.position;
        const wordSplit = Array.isArray(lineWords) && lineWords.length > 0
            ? splitWordsByBackingParens(lineWords)
            : null;
        let bgWords = null;
        let bgStart = startTime;
        let bgEnd = endTime;
        if (wordSplit) {
            bgWords = wordSplit.bgWords;
            effectiveMainWords = wordSplit.mainWords;
            bgStart = bgWords[0]?.startTime ?? startTime;
            bgEnd = bgWords[bgWords.length - 1]?.endTime ?? endTime;
            mainStartTime = effectiveMainWords[0]?.startTime ?? startTime;
        }
        displayMainText = mainSplit.mainText;
        resolvedBgVocal = {
            text: mainSplit.bgText,
            startTime: bgStart,
            endTime: bgEnd,
            position: bgPosition,
            ...(bgWords ? { words: bgWords } : {}),
        };
    }

    const splitSubBacking = (val) => {
        if (!resolvedBgVocal || typeof val !== "string") return { bg: null, main: val };
        const trimmed = val.trim();
        if (!trimmed || trimmed === "Fetching translation...") return { bg: null, main: val };
        const split = extractInlineBackingText(val);
        return split ? { bg: split.bgText, main: split.mainText } : { bg: null, main: val };
    };

    const subSplit1 = splitSubBacking(displaySubText);
    const subSplit2 = splitSubBacking(displaySubText2);
    displaySubText = subSplit1.main;
    displaySubText2 = subSplit2.main;

    const bgWords = Array.isArray(resolvedBgVocal?.words) && resolvedBgVocal.words.length > 0 ? resolvedBgVocal.words : null;
    const useBgKaraoke = Boolean(isKara && bgWords);
    const bgNextStart = bgPosition === "above"
        ? (mainStartTime ?? nextTimedStart ?? resolvedBgVocal?.endTime)
        : (nextTimedStart ?? resolvedBgVocal?.endTime);

    const mainElement = react.createElement(
        "p",
        {
            key: "main",
            className: renderKaraoke ? "lyrics-line-karaoke" : undefined,
            // For Furigana/Hiragana HTML strings
            ...(typeof displayMainText === "string" && !renderKaraoke
                ? { dangerouslySetInnerHTML: { __html: Utils.rubyTextToHTML(displayMainText) } }
                : {}),
        },
        !renderKaraoke
            ? (typeof displayMainText === "string" ? null : displayMainText)
            : react.createElement(KaraokeLine, {
                  words: effectiveMainWords,
                  text: displayMainText,
                  startTime: mainStartTime,
                  endTime,
                  nextLineStartTime: nextTimedStart,
                  tempoBpm,
                  isActive,
                  keepSyncAlive,
              })
    );

    const subElement = renderLyricsSubLine(displaySubText, {
        key: "sub",
        lineWords: effectiveMainWords,
        renderKaraoke,
        startTime: mainStartTime,
        endTime,
        nextLineStartTime: nextTimedStart,
        tempoBpm,
        isActive,
        keepSyncAlive,
    });

    const sub2Element = renderLyricsSubLine(displaySubText2, {
        key: "sub2",
        lineWords: effectiveMainWords,
        renderKaraoke,
        startTime: mainStartTime,
        endTime,
        nextLineStartTime: nextTimedStart,
        tempoBpm,
        isActive,
        keepSyncAlive,
    });

    const bgElement = renderBackingVocal({
        bgVocal: resolvedBgVocal,
        isActive,
        keepSyncAlive,
        isKara,
        tempoBpm,
        nextLineStartTime: bgNextStart,
        position: bgPosition,
    });

    const bgSubElement = renderLyricsSubLine(subSplit1.bg, {
        key: "bg-sub",
        lineWords: bgWords,
        renderKaraoke: useBgKaraoke,
        startTime: resolvedBgVocal?.startTime,
        endTime: resolvedBgVocal?.endTime,
        nextLineStartTime: bgNextStart,
        tempoBpm,
        isActive,
        keepSyncAlive,
        isBackingSub: true,
        bgPosition,
    });

    const bgSub2Element = renderLyricsSubLine(subSplit2.bg, {
        key: "bg-sub2",
        lineWords: bgWords,
        renderKaraoke: useBgKaraoke,
        startTime: resolvedBgVocal?.startTime,
        endTime: resolvedBgVocal?.endTime,
        nextLineStartTime: bgNextStart,
        tempoBpm,
        isActive,
        keepSyncAlive,
        isBackingSub: true,
        bgPosition,
    });

    const mainGroup = [mainElement, subElement, sub2Element];
    const backingGroup = [bgElement, bgSubElement, bgSub2Element];

    if (!resolvedBgVocal) {
        return [
            renderSpeakerBadge(speakerLabel),
            mainElement,
            null,
            subElement,
            sub2Element,
        ];
    }

    return [
        renderSpeakerBadge(speakerLabel),
        ...(bgPosition === "above" ? [...backingGroup, ...mainGroup] : [...mainGroup, ...backingGroup]),
    ];
};

const resolveEffectiveTempoBpm = (tempoBpm, lyrics) => {
    const direct = Number(tempoBpm);
    if (Number.isFinite(direct) && direct > 0) return direct;
    if (!Array.isArray(lyrics) || lyrics.length === 0) return null;

    let totalWordMs = 0;
    let wordCount = 0;
    const limit = Math.min(lyrics.length, 40);
    for (let i = 0; i < limit; i++) {
        const rawWords = lyrics[i]?.words;
        if (!Array.isArray(rawWords) || rawWords.length < 2) continue;
        for (let j = 0; j < rawWords.length; j++) {
            const w = rawWords[j];
            if (!w || typeof w.word !== "string" || !/\S/.test(w.word)) continue;
            const dur =
                Number.isFinite(Number(w.endTime)) && Number.isFinite(Number(w.startTime))
                    ? Number(w.endTime) - Number(w.startTime)
                    : Number(w.time);
            if (Number.isFinite(dur) && dur >= 90 && dur <= 1400) {
                totalWordMs += dur;
                wordCount++;
            }
        }
    }
    if (wordCount < 6) return null;
    const avgMs = totalWordMs / wordCount;
    return Math.round(Math.max(65, Math.min(145, 40000 / avgMs)));
};

const SyncedLyricsPage = react.memo(({ lyrics: rawLyrics, provider, copyright, isKara, trackUri, tempoBpm, onOpenEditor, ...props }) => {
    const lyrics = rawLyrics || [];
    const isReallySynced = lyrics.length > 0 && lyrics.some(l => l.startTime !== undefined);
    if (!isReallySynced && lyrics.length > 0) {
        return react.createElement(SyncedExpandedLyricsPage, {
            lyrics,
            provider,
            copyright,
            isKara,
            trackUri,
            tempoBpm,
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
    const effectiveTempoBpm = useMemo(() => resolveEffectiveTempoBpm(tempoBpm, lyrics), [tempoBpm, lyrics]);

    const lyricWithEmptyLines = useMemo(() => buildPaddedLyrics(lyrics, 2), [lyrics]);
    const vocalLayout = useMemo(() => computeLineVocalMeta(lyricWithEmptyLines), [lyricWithEmptyLines]);

    const lyricsId = useMemo(() => lyrics[0]?.text || "no-lyrics", [lyrics]);

    const { activeLineIndex, idleStage, isIdleExiting, idleSeekEpoch, seekEpoch } = useDiscreteSyncedState(lyricWithEmptyLines, 1, true);

    const { scrollHandlers, resetUserScroll } = useAutoSnapScroller({
        containerRef: lyricContainerEle,
        contentRef: lyricContentEle,
        targetRef: activeLineEle,
        activeKey: activeLineIndex,
        trackKey: trackUri || lyricsId,
        seekKey: seekEpoch,
        lineCount: lyricWithEmptyLines.length,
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
                    lyricWithEmptyLines.map(({ text, lineNumber, startTime, endTime, words, originalText, text2, rawIndex, isIntro, bgVocal }, i) => {
                        const isActive = i === activeLineIndex;
                        if (isEmptySpacerLine({ text, rawIndex, isIntro })) {
                            return react.createElement("div", {
                                key: `spacer-${i}`,
                                ref: isActive ? activeLineEle : undefined,
                                className: "lyrics-lyricsContainer-LyricsSpacerLine",
                                "aria-hidden": "true",
                            });
                        }
                        const lineWords = Array.isArray(words) && words.length > 0 ? words : (Array.isArray(text) ? text : null);
                        const renderKaraoke = Boolean(isKara && lineWords);
                        const vMeta = vocalLayout.lineMeta[i] || {};

                        let className = "lyrics-lyricsContainer-LyricsLine";
                        let ref;

                        if (isActive) {
                            className += " lyrics-lyricsContainer-LyricsLine-active";
                            ref = activeLineEle;
                        }
                        if (renderKaraoke) {
                            className += " lyrics-lyricsContainer-LyricsLine-karaoke";
                        }
                        if (vMeta.duetClass) {
                            className += ` ${vMeta.duetClass}`;
                        }
                        if (vMeta.isBackground) {
                            className += " lyrics-line-backing";
                        }

                        const animationIndex = i - activeLineIndex;
                        const isOutsideWindow = isLineOutsideWindow(animationIndex, linesBefore, linesAfter);
                        if (isOutsideWindow) {
                            className += " lyrics-lyricsContainer-LyricsLine-paddingLine";
                        }
                        const { mainText, subText, subText2 } = Utils.getDisplayTexts(text, originalText, text2);

                        // Check if this is a note line - only render IdlingIndicator if ALL texts are notes (and no backing vocal)
                        // This prevents duplicate indicators when display mode shows both original and translation
                        const isNote = !bgVocal && isRenderableNoteTexts(mainText, subText, subText2);

                        if (isNote) {
                            return renderIdlingIndicator({
                                startTime,
                                nextLineStartTime: i < lyricWithEmptyLines.length - 1 ? lyricWithEmptyLines[i + 1]?.startTime : undefined,
                                isActive,
                                idleStage,
                                isIdleExiting,
                                idleSeekEpoch,
                                animationIndex,
                                isPadding: isOutsideWindow,
                                key: lineNumber ?? i,
                                ref,
                            });
                        }

                        const nextTimedStart = getNextTimedLineStart(lyricWithEmptyLines, i);

                        return react.createElement(
                            "div",
                            {
                                className,
                                style: {
                                    cursor: "pointer",
                                    "--blur-index": getBlurTier(animationIndex),
                                },
                                dir: "auto",
                                ref,
                                key: lineNumber ?? i,
                                onClick: () => {
                                    if (startTime) {
                                        const jumpMs = Math.abs(startTime - getSyncedPlaybackPosition());
                                        resetUserScroll(jumpMs >= IDLE_SEEK_THRESHOLD_MS ? null : "smooth");
                                        Spicetify.Player.seek(startTime);
                                    }
                                },
                                onContextMenu: createLineContextHandler(setContextMenuState, lyrics, rawIndex, subText),
                            },
                            ...renderLyricsLineContent({
                                mainText,
                                subText,
                                subText2,
                                lineWords,
                                renderKaraoke,
                                startTime,
                                endTime,
                                nextTimedStart,
                                tempoBpm: effectiveTempoBpm,
                                isActive,
                                keepSyncAlive: animationIndex >= -4 && animationIndex <= 2,
                                isKara,
                                speakerLabel: vMeta.showSpeakerLabel,
                                bgVocal,
                                isBackground: Boolean(vMeta.isBackground),
                            })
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

const SyncedExpandedLyricsPage = react.memo(({ lyrics: rawLyrics, provider, copyright, isKara, trackUri, tempoBpm, onOpenEditor }) => {
    const lyrics = rawLyrics || [];
    const [contextMenuState, setContextMenuState] = useState(null);
    const activeLineRef = useRef(null);
    const pageRef = useRef(null);
    const contentRef = useRef(null);
    const effectiveTempoBpm = useMemo(() => resolveEffectiveTempoBpm(tempoBpm, lyrics), [tempoBpm, lyrics]);

    const padded = useMemo(() => buildPaddedLyrics(lyrics, 1), [lyrics]);
    const vocalLayout = useMemo(() => computeLineVocalMeta(padded), [padded]);

    const lyricsId = useMemo(() => lyrics[0]?.text || "no-lyrics", [lyrics]);

    const isReallySynced = useMemo(() => lyrics.length > 0 && lyrics.some(l => l.startTime !== undefined), [lyrics]);

    const positionPercent = CONFIG.visual["lyric-position"] ?? 50;

    const { activeLineIndex, idleStage, isIdleExiting, idleSeekEpoch, seekEpoch } = useDiscreteSyncedState(padded, 0, isReallySynced);

    const { scrollHandlers, resetUserScroll } = useAutoSnapScroller({
        containerRef: pageRef,
        contentRef,
        targetRef: activeLineRef,
        activeKey: activeLineIndex,
        trackKey: trackUri || lyricsId,
        seekKey: seekEpoch,
        lineCount: padded.length,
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
            padded.map(({ text, startTime, endTime, words, originalText, text2, rawIndex, isIntro, bgVocal }, i) => {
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

                const lineWords = Array.isArray(words) && words.length > 0 ? words : (Array.isArray(text) ? text : null);
                const renderKaraoke = Boolean(isKara && lineWords);
                const vMeta = vocalLayout.lineMeta[i] || {};

                let className = "lyrics-lyricsContainer-LyricsLine";
                if (isActive) {
                    className += " lyrics-lyricsContainer-LyricsLine-active";
                }
                if (renderKaraoke) {
                    className += " lyrics-lyricsContainer-LyricsLine-karaoke";
                }
                if (vMeta.duetClass) {
                    className += ` ${vMeta.duetClass}`;
                }
                if (vMeta.isBackground) {
                    className += " lyrics-line-backing";
                }

                // Check if this is a note line - only render IdlingIndicator if ALL texts are notes (and no backing vocal)
                // This prevents duplicate indicators when display mode shows both original and translation
                const isNote = !bgVocal && isRenderableNoteTexts(mainText, subText, subText2);

                if (isNote) {
                    return renderIdlingIndicator({
                        startTime,
                        nextLineStartTime: i < padded.length - 1 ? padded[i + 1]?.startTime : undefined,
                        isActive: isReallySynced && isActive,
                        idleStage,
                        isIdleExiting,
                        idleSeekEpoch,
                        animationIndex,
                        isPadding: false,
                        key: i,
                        ref,
                    });
                }

                const nextTimedStart = getNextTimedLineStart(padded, i);

                return react.createElement(
                    "div",
                    {
                        className,
                        style: {
                            cursor: isReallySynced && startTime ? "pointer" : "default",
                            "--blur-index": getBlurTier(animationIndex),
                        },
                        dir: "auto",
                        ref,
                        key: i,
                        onClick: () => {
                            if (isReallySynced && startTime) {
                                const jumpMs = Math.abs(startTime - getSyncedPlaybackPosition());
                                resetUserScroll(jumpMs >= IDLE_SEEK_THRESHOLD_MS ? null : "smooth");
                                Spicetify.Player.seek(startTime);
                            }
                        },
                        onContextMenu: createLineContextHandler(setContextMenuState, lyrics, rawIndex, subText),
                    },
                    ...renderLyricsLineContent({
                        mainText,
                        subText,
                        subText2,
                        lineWords,
                        renderKaraoke,
                        startTime,
                        endTime,
                        nextTimedStart,
                        tempoBpm: effectiveTempoBpm,
                        isActive,
                        keepSyncAlive: isReallySynced && animationIndex >= -4 && animationIndex <= 2,
                        isKara,
                        speakerLabel: vMeta.showSpeakerLabel,
                        bgVocal,
                        isBackground: Boolean(vMeta.isBackground),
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
