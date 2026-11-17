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

    const ICON_PREV = '<path d="M6.5 4.2a1 1 0 0 1 1 1v5.1l9.4-5.43a1 1 0 0 1 1.5.87v12.52a1 1 0 0 1-1.5.87L7.5 13.7v5.1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5.2a1 1 0 0 1 1-1h1.5z"/>';
    const ICON_NEXT = '<path d="M17.5 4.2a1 1 0 0 0-1 1v5.1L7.1 4.87a1 1 0 0 0-1.5.87v12.52a1 1 0 0 0 1.5.87L16.5 13.7v5.1a1 1 0 0 0 1 1H19a1 1 0 0 0 1-1V5.2a1 1 0 0 0-1-1h-1.5z"/>';
    const ICON_PLAY = '<path d="M7.4 4.7a1 1 0 0 1 1.5-.86l10.6 6.12a1 1 0 0 1 0 1.73l-10.6 6.12a1 1 0 0 1-1.5-.87V4.7z"/>';
    const ICON_PAUSE = '<rect x="6" y="4.5" width="4.2" height="15" rx="1.4"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"/>';
    const ICON_NOTE = '<path d="M10 2v9.5a2.75 2.75 0 1 1-1.5-2.45V4.2L5 5.1v7.4A2.75 2.75 0 1 1 3.5 10V3.5l6.5-1.5z"/>';
    const ICON_HEART_PATH = '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>';
    const ICON_SHUFFLE = '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>';
    const ICON_REPEAT = '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>';
    const ICON_REPEAT_ONE = '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/>';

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
        const rawYear = trackInfo?.year || meta.year || (meta.release_date ? String(meta.release_date).slice(0, 4) : "");
        return {
            title: trackInfo?.title || item?.name || meta.title || "",
            artist: trackInfo?.artist || meta.artist_name || "",
            album: trackInfo?.album || meta.album_title || "",
            year: rawYear || "",
            isExplicit: Boolean(trackInfo?.isExplicit || meta.is_explicit === "true" || meta.is_explicit === true),
            coverUrl: normalizeArtworkUrl(rawImage),
            duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
        };
    };

    const readPlayerFlags = () => ({
        isPaused: Boolean(Spicetify.Player?.data?.is_paused ?? Spicetify.Player?.data?.isPaused),
        isLiked: Boolean(typeof Spicetify.Player?.getHeart === "function" && Spicetify.Player.getHeart()),
        isShuffle: Boolean(typeof Spicetify.Player?.getShuffle === "function" && Spicetify.Player.getShuffle()),
        repeatMode: typeof Spicetify.Player?.getRepeat === "function" ? Number(Spicetify.Player.getRepeat()) || 0 : 0,
    });

    const ArtworkPanel = react.memo(({ trackInfo, isFullscreen = false }) => {
        const [playerFlags, setPlayerFlags] = useState(readPlayerFlags);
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

        const syncFlags = useCallback(() => {
            const next = readPlayerFlags();
            setPlayerFlags((prev) =>
                prev.isPaused === next.isPaused &&
                prev.isLiked === next.isLiked &&
                prev.isShuffle === next.isShuffle &&
                prev.repeatMode === next.repeatMode
                    ? prev
                    : next
            );
        }, []);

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
            syncFlags();

            const onPlayPause = () => {
                syncFlags();
                if (!draggingRef.current) paintProgress(readLiveProgress());
            };
            const onSongChange = () => {
                lastSecRef.current = -1;
                syncFlags();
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
                if (!document.hidden && !draggingRef.current && !playerFlags.isPaused) {
                    paintProgress(readLiveProgress());
                }
                rafId = !playerFlags.isPaused ? requestAnimationFrame(step) : null;
            };
            if (!playerFlags.isPaused) rafId = requestAnimationFrame(step);

            return () => {
                if (rafId !== null) cancelAnimationFrame(rafId);
                Spicetify.Player?.removeEventListener?.("onplaypause", onPlayPause);
                Spicetify.Player?.removeEventListener?.("songchange", onSongChange);
                Spicetify.Player?.removeEventListener?.("onprogress", onProgress);
            };
        }, [playerFlags.isPaused, paintProgress, syncFlags, info.coverUrl, info.title]);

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

        const handleToggleHeart = () => {
            Spicetify.Player?.toggleHeart?.();
            setPlayerFlags((prev) => ({ ...prev, isLiked: !prev.isLiked }));
            setTimeout(syncFlags, 220);
        };

        const handleToggleShuffle = () => {
            Spicetify.Player?.toggleShuffle?.();
            setPlayerFlags((prev) => ({ ...prev, isShuffle: !prev.isShuffle }));
            setTimeout(syncFlags, 150);
        };

        const handleToggleRepeat = () => {
            Spicetify.Player?.toggleRepeat?.();
            setPlayerFlags((prev) => ({ ...prev, repeatMode: (prev.repeatMode + 1) % 3 }));
            setTimeout(syncFlags, 150);
        };

        const subAlbumText = (() => {
            const parts = [];
            if (info.album && info.album !== info.title) parts.push(info.album);
            if (info.year) parts.push(info.year);
            return parts.join(" • ");
        })();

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
                    { className: `lp-artwork-cover-stage${playerFlags.isPaused ? " is-paused" : ""}` },
                    info.coverUrl &&
                        react.createElement("img", {
                            className: "lp-artwork-cover-glow",
                            src: info.coverUrl,
                            alt: "",
                            "aria-hidden": "true",
                            draggable: false,
                        }),
                    react.createElement(
                        "div",
                        { className: `lp-artwork-cover-frame${playerFlags.isPaused ? " is-paused" : ""}` },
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
                    )
                ),
                react.createElement(
                    "div",
                    { className: "lp-artwork-meta" },
                    react.createElement(
                        "div",
                        { className: "lp-artwork-title-row" },
                        react.createElement(
                            "div",
                            { className: "lp-artwork-title-group" },
                            react.createElement("h1", { className: "lp-artwork-title", title: info.title }, info.title || "—"),
                            info.isExplicit && react.createElement("span", { className: "lp-artwork-explicit", title: "Explicit" }, "E")
                        ),
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: `lp-artwork-heart-btn${playerFlags.isLiked ? " is-liked" : ""}`,
                                "aria-label": playerFlags.isLiked ? "Remove from Liked Songs" : "Save to Liked Songs",
                                onClick: handleToggleHeart,
                            },
                            react.createElement("svg", {
                                width: 22,
                                height: 22,
                                viewBox: "0 0 24 24",
                                fill: playerFlags.isLiked ? "currentColor" : "none",
                                stroke: "currentColor",
                                strokeWidth: 2,
                                strokeLinecap: "round",
                                strokeLinejoin: "round",
                                dangerouslySetInnerHTML: { __html: ICON_HEART_PATH },
                            })
                        )
                    ),
                    (info.artist || subAlbumText) &&
                        react.createElement(
                            "div",
                            { className: "lp-artwork-sub-row" },
                            info.artist && react.createElement("p", { className: "lp-artwork-artist", title: info.artist }, info.artist),
                            subAlbumText && react.createElement("p", { className: "lp-artwork-album", title: subAlbumText }, subAlbumText)
                        )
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
                                className: `lp-artwork-btn lp-artwork-btn--sub${playerFlags.isShuffle ? " is-active" : ""}`,
                                "aria-label": "Shuffle",
                                onClick: handleToggleShuffle,
                            },
                            react.createElement("svg", {
                                width: 20,
                                height: 20,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                stroke: "currentColor",
                                strokeWidth: 2,
                                strokeLinecap: "round",
                                strokeLinejoin: "round",
                                dangerouslySetInnerHTML: { __html: ICON_SHUFFLE },
                            })
                        ),
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: "lp-artwork-btn lp-artwork-btn--prev",
                                "aria-label": "Previous track",
                                onClick: () => Spicetify.Player?.back?.(),
                            },
                            react.createElement("svg", {
                                width: 26,
                                height: 26,
                                viewBox: "0 0 24 24",
                                fill: "currentColor",
                                dangerouslySetInnerHTML: { __html: ICON_PREV },
                            })
                        ),
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: "lp-artwork-btn lp-artwork-btn--play",
                                "aria-label": playerFlags.isPaused ? "Play" : "Pause",
                                onClick: () => Spicetify.Player?.togglePlay?.(),
                            },
                            react.createElement("svg", {
                                width: 34,
                                height: 34,
                                viewBox: "0 0 24 24",
                                fill: "currentColor",
                                dangerouslySetInnerHTML: { __html: playerFlags.isPaused ? ICON_PLAY : ICON_PAUSE },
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
                                width: 26,
                                height: 26,
                                viewBox: "0 0 24 24",
                                fill: "currentColor",
                                dangerouslySetInnerHTML: { __html: ICON_NEXT },
                            })
                        ),
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: `lp-artwork-btn lp-artwork-btn--sub${playerFlags.repeatMode > 0 ? " is-active" : ""}`,
                                "aria-label": "Repeat",
                                onClick: handleToggleRepeat,
                            },
                            react.createElement("svg", {
                                width: 20,
                                height: 20,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                stroke: "currentColor",
                                strokeWidth: 2,
                                strokeLinecap: "round",
                                strokeLinejoin: "round",
                                dangerouslySetInnerHTML: { __html: playerFlags.repeatMode === 2 ? ICON_REPEAT_ONE : ICON_REPEAT },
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
