// components/ArtworkPanel.js
// Left-column Artwork, Track Info & Interactive Playback Controls for Split Layout

(() => {
    const react = Spicetify.React;
    const { useState, useEffect, useRef, useCallback } = react;

    const normalizeArtworkUrl = (raw) => {
        if (!raw || typeof raw !== "string") return "";
        if (raw.startsWith("spotify:image:")) {
            return `https://i.scdn.co/image/${raw.slice("spotify:image:".length)}`;
        }
        return raw;
    };

    const formatClockMs = (ms) => {
        const safe = Math.max(0, Math.floor(Number(ms) / 1000) || 0);
        const mins = Math.floor(safe / 60);
        const secs = safe % 60;
        return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
    };

    const ICON_PREV = '<path d="M3.3 1a.7.7 0 0 1 .7.7v5.15l9.95-5.744a.7.7 0 0 1 1.05.606v12.575a.7.7 0 0 1-1.05.607L4 9.149V14.3a.7.7 0 0 1-.7.7H1.7a.7.7 0 0 1-.7-.7V1.7a.7.7 0 0 1 .7-.7h1.6z"/>';
    const ICON_NEXT = '<path d="M12.7 1a.7.7 0 0 0-.7.7v5.15L2.05 1.107A.7.7 0 0 0 1 1.712v12.575a.7.7 0 0 0 1.05.607L12 9.149V14.3a.7.7 0 0 0 .7.7h1.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-1.6z"/>';
    const ICON_PLAY = '<path d="M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z"/>';
    const ICON_PAUSE = '<path d="M2.7 1a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7H2.7zm8 0a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-2.6z"/>';
    const ICON_NOTE = '<path d="M10 2v9.5a2.75 2.75 0 1 1-1.5-2.45V4.2L5 5.1v7.4A2.75 2.75 0 1 1 3.5 10V3.5l6.5-1.5z"/>';

    const getSnapshotMeta = (trackInfo) => {
        const item = Spicetify.Player?.data?.item;
        const meta = item?.metadata || {};
        const rawImage = meta.image_xlarge_url || meta.image_large_url || trackInfo?.image || meta.image_url || "";
        const duration =
            Number(trackInfo?.duration) ||
            Number(Spicetify.Player?.getDuration?.()) ||
            Number(item?.duration?.milliseconds) ||
            Number(meta.duration) ||
            0;
        return {
            title: trackInfo?.title || item?.name || meta.title || "",
            artist: trackInfo?.artist || meta.artist_name || "",
            isExplicit: Boolean(trackInfo?.isExplicit || meta.is_explicit === "true" || meta.is_explicit === true),
            coverUrl: normalizeArtworkUrl(rawImage),
            duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
        };
    };

    const ArtworkPanel = react.memo(({ trackInfo, isFullscreen = false }) => {
        const [isPaused, setIsPaused] = useState(() => Boolean(Spicetify.Player?.data?.is_paused ?? Spicetify.Player?.data?.isPaused));
        const [, forceTick] = useState(0);

        const barRef = useRef(null);
        const fillRef = useRef(null);
        const thumbRef = useRef(null);
        const elapsedRef = useRef(null);
        const draggingRef = useRef(false);
        const dragRatioRef = useRef(0);
        const lastSecRef = useRef(-1);

        const info = getSnapshotMeta(trackInfo);
        const durationRef = useRef(info.duration);
        durationRef.current = info.duration;

        const paintProgress = useCallback((posMs) => {
            const total = durationRef.current;
            const ratio = total > 0 ? Math.max(0, Math.min(1, posMs / total)) : 0;
            const pctStr = `${(ratio * 100).toFixed(3)}%`;
            if (fillRef.current) fillRef.current.style.width = pctStr;
            if (thumbRef.current) thumbRef.current.style.left = pctStr;
            if (elapsedRef.current) {
                const sec = Math.floor(Math.max(0, posMs) / 1000);
                if (sec !== lastSecRef.current) {
                    lastSecRef.current = sec;
                    elapsedRef.current.textContent = formatClockMs(posMs);
                }
            }
        }, []);

        useEffect(() => {
            const readLiveProgress = () => {
                const st = Spicetify.Platform?.PlaybackAPI?._state;
                if (st && typeof st.positionAsOfTimestamp === "number" && typeof st.timestamp === "number") {
                    if (st.isPaused) return Math.max(0, st.positionAsOfTimestamp);
                    const speed = typeof st.speed === "number" ? st.speed : 1;
                    return Math.max(0, st.positionAsOfTimestamp + Math.max(0, Date.now() - st.timestamp) * speed);
                }
                return Spicetify.Player?.getProgress?.() || 0;
            };

            paintProgress(readLiveProgress());

            const onPlayPause = () => {
                const paused = Boolean(Spicetify.Player?.data?.is_paused ?? Spicetify.Player?.data?.isPaused);
                setIsPaused(paused);
                if (!draggingRef.current) paintProgress(readLiveProgress());
            };
            const onSongChange = () => {
                lastSecRef.current = -1;
                forceTick((n) => n + 1);
                paintProgress(readLiveProgress());
            };
            const onProgress = () => {
                if (!draggingRef.current) paintProgress(readLiveProgress());
            };

            Spicetify.Player?.addEventListener?.("onplaypause", onPlayPause);
            Spicetify.Player?.addEventListener?.("songchange", onSongChange);
            Spicetify.Player?.addEventListener?.("onprogress", onProgress);

            let rafId = null;
            const step = () => {
                if (!document.hidden && !draggingRef.current && !isPaused) {
                    paintProgress(readLiveProgress());
                }
                rafId = !isPaused ? requestAnimationFrame(step) : null;
            };
            if (!isPaused) rafId = requestAnimationFrame(step);

            return () => {
                if (rafId !== null) cancelAnimationFrame(rafId);
                Spicetify.Player?.removeEventListener?.("onplaypause", onPlayPause);
                Spicetify.Player?.removeEventListener?.("songchange", onSongChange);
                Spicetify.Player?.removeEventListener?.("onprogress", onProgress);
            };
        }, [isPaused, paintProgress, info.coverUrl, info.title]);

        const computeRatioFromClientX = (clientX) => {
            const rect = barRef.current?.getBoundingClientRect?.();
            if (!rect || rect.width <= 0) return 0;
            return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        };

        const handlePointerDown = (e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            e.preventDefault();
            e.stopPropagation();
            draggingRef.current = true;
            barRef.current?.classList?.add("is-dragging");
            try { barRef.current?.setPointerCapture?.(e.pointerId); } catch (_) {}
            const ratio = computeRatioFromClientX(e.clientX);
            dragRatioRef.current = ratio;
            paintProgress(ratio * durationRef.current);
        };

        const handlePointerMove = (e) => {
            if (!draggingRef.current) return;
            const ratio = computeRatioFromClientX(e.clientX);
            dragRatioRef.current = ratio;
            paintProgress(ratio * durationRef.current);
        };

        const handlePointerUp = (e) => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            barRef.current?.classList?.remove("is-dragging");
            try { barRef.current?.releasePointerCapture?.(e.pointerId); } catch (_) {}
            const targetMs = Math.round(dragRatioRef.current * durationRef.current);
            if (durationRef.current > 0 && typeof Spicetify.Player?.seek === "function") {
                Spicetify.Player.seek(targetMs);
            }
        };

        return react.createElement(
            "aside",
            {
                className: `lp-artwork-panel${isFullscreen ? " is-fullscreen" : ""}`,
                "aria-label": "Now Playing",
            },
            react.createElement(
                "div",
                { className: "lp-artwork-inner" },
                react.createElement(
                    "div",
                    { className: `lp-artwork-cover-frame${isPaused ? " is-paused" : ""}` },
                    info.coverUrl
                        ? react.createElement("img", {
                              className: "lp-artwork-cover-img",
                              src: info.coverUrl,
                              alt: info.title || "Album artwork",
                              draggable: false,
                          })
                        : react.createElement(
                              "div",
                              { className: "lp-artwork-cover-placeholder" },
                              react.createElement("svg", {
                                  width: 56,
                                  height: 56,
                                  viewBox: "0 0 16 16",
                                  fill: "currentColor",
                                  dangerouslySetInnerHTML: { __html: ICON_NOTE },
                              })
                          )
                ),
                react.createElement(
                    "div",
                    { className: "lp-artwork-meta" },
                    react.createElement(
                        "div",
                        { className: "lp-artwork-title-row" },
                        react.createElement("h1", { className: "lp-artwork-title", title: info.title }, info.title || "—"),
                        info.isExplicit && react.createElement("span", { className: "lp-artwork-explicit", title: "Explicit" }, "E")
                    ),
                    info.artist && react.createElement("p", { className: "lp-artwork-artist", title: info.artist }, info.artist)
                ),
                react.createElement(
                    "div",
                    { className: "lp-artwork-controls" },
                    react.createElement(
                        "div",
                        {
                            ref: barRef,
                            className: "lp-artwork-progress-bar",
                            role: "slider",
                            "aria-label": "Seek track position",
                            onPointerDown: handlePointerDown,
                            onPointerMove: handlePointerMove,
                            onPointerUp: handlePointerUp,
                            onPointerCancel: handlePointerUp,
                        },
                        react.createElement(
                            "div",
                            { className: "lp-artwork-progress-track" },
                            react.createElement("div", { ref: fillRef, className: "lp-artwork-progress-fill" }),
                            react.createElement("div", { ref: thumbRef, className: "lp-artwork-progress-thumb" })
                        )
                    ),
                    react.createElement(
                        "div",
                        { className: "lp-artwork-time-row" },
                        react.createElement("span", { ref: elapsedRef, className: "lp-artwork-time-elapsed" }, "0:00"),
                        react.createElement("span", { className: "lp-artwork-time-total" }, formatClockMs(info.duration))
                    ),
                    react.createElement(
                        "div",
                        { className: "lp-artwork-transport" },
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: "lp-artwork-btn lp-artwork-btn--prev",
                                "aria-label": "Previous track",
                                onClick: () => Spicetify.Player?.back?.(),
                            },
                            react.createElement("svg", {
                                width: 18,
                                height: 18,
                                viewBox: "0 0 16 16",
                                fill: "currentColor",
                                dangerouslySetInnerHTML: { __html: ICON_PREV },
                            })
                        ),
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: "lp-artwork-btn lp-artwork-btn--play",
                                "aria-label": isPaused ? "Play" : "Pause",
                                onClick: () => Spicetify.Player?.togglePlay?.(),
                            },
                            react.createElement("svg", {
                                width: 20,
                                height: 20,
                                viewBox: "0 0 16 16",
                                fill: "currentColor",
                                dangerouslySetInnerHTML: { __html: isPaused ? ICON_PLAY : ICON_PAUSE },
                            })
                        ),
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: "lp-artwork-btn lp-artwork-btn--next",
                                "aria-label": "Next track",
                                onClick: () => Spicetify.Player?.next?.(),
                            },
                            react.createElement("svg", {
                                width: 18,
                                height: 18,
                                viewBox: "0 0 16 16",
                                fill: "currentColor",
                                dangerouslySetInnerHTML: { __html: ICON_NEXT },
                            })
                        )
                    )
                )
            )
        );
    });

    window.ArtworkPanel = ArtworkPanel;
    if (window.LyricsPlus) {
        window.LyricsPlus.ArtworkPanel = ArtworkPanel;
    }
})();
