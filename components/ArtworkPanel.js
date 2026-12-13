// components/ArtworkPanel.js
// Left-column Artwork, Track Info & Interactive Playback Controls for Split Layout

(() => {
    const react = Spicetify.React;
    const { useState, useEffect, useRef, useCallback } = react;
    const useIsomorphicLayoutEffect = react.useLayoutEffect || useEffect;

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

    const ICON_PREV = '<rect x="4.5" y="5.5" width="2.3" height="13" rx="1.15"/><path d="M8.1 12.92a1.08 1.08 0 0 1 0-1.84l9.3-5.66a1.08 1.08 0 0 1 1.64.92v11.32a1.08 1.08 0 0 1-1.64.92l-9.3-5.66z"/>';
    const ICON_NEXT = '<rect x="17.2" y="5.5" width="2.3" height="13" rx="1.15"/><path d="M15.9 12.92a1.08 1.08 0 0 0 0-1.84l-9.3-5.66A1.08 1.08 0 0 0 4.96 6.34v11.32a1.08 1.08 0 0 0 1.64.92l9.3-5.66z"/>';
    const ICON_PLAY = '<path d="M8.3 5.45c0-.9 1-1.46 1.77-.97l9.78 6.55a1.15 1.15 0 0 1 0 1.94l-9.78 6.55c-.77.49-1.77-.07-1.77-.97V5.45z"/>';
    const ICON_PAUSE = '<rect x="6.75" y="5.2" width="3.7" height="13.6" rx="1.65"/><rect x="13.55" y="5.2" width="3.7" height="13.6" rx="1.65"/>';
    const ICON_NOTE = '<path d="M10 2v9.5a2.75 2.75 0 1 1-1.5-2.45V4.2L5 5.1v7.4A2.75 2.75 0 1 1 3.5 10V3.5l6.5-1.5z"/>';
    const ICON_HEART_PATH = '<path d="M12 20.65c-.32 0-.64-.1-.91-.3C6.12 16.52 3 13.08 3 8.92 3 5.88 5.38 3.5 8.4 3.5c1.54 0 2.95.72 3.6 1.84.65-1.12 2.06-1.84 3.6-1.84 3.02 0 5.4 2.38 5.4 5.42 0 4.16-3.12 7.6-8.09 11.43-.27.2-.59.3-.91.3Z"/>';
    const ICON_SHUFFLE = '<path d="M3.5 7h3.2c1.4 0 2.5.68 3.45 1.82l3.7 4.36c.95 1.14 2.05 1.82 3.45 1.82h2.7"/><path d="M17.5 12.2 20.4 15l-2.9 2.8"/><path d="M3.5 17h3.2c1.4 0 2.5-.68 3.45-1.82l.85-1"/><path d="M13 9.82l.85-1C14.8 7.68 15.9 7 17.3 7H20"/><path d="M17.5 4.2 20.4 7l-2.9 2.8"/>';
    const ICON_REPEAT = '<path d="M17.2 3.4 20 6.2 17.2 9"/><path d="M4.2 11.4V9.7a3.5 3.5 0 0 1 3.5-3.5H19.6"/><path d="M6.8 20.6 4 17.8 6.8 15"/><path d="M19.8 12.6v1.7a3.5 3.5 0 0 1-3.5 3.5H4.4"/>';
    const ICON_REPEAT_ONE = '<path d="M17.2 3.4 20 6.2 17.2 9"/><path d="M4.2 11.4V9.7a3.5 3.5 0 0 1 3.5-3.5H19.6"/><path d="M6.8 20.6 4 17.8 6.8 15"/><path d="M19.8 12.6v1.7a3.5 3.5 0 0 1-3.5 3.5H4.4"/><path d="M11.1 10.3l1.15-.75v4.9"/>';
    const SPEAKER_BODY = '<path fill="currentColor" stroke="none" d="M11.35 5.1c.5-.38 1.2-.03 1.2.6v12.6c0 .63-.7.98-1.2.6l-4.5-3.6H4.1A1.6 1.6 0 0 1 2.5 13.7v-3.4a1.6 1.6 0 0 1 1.6-1.6h2.75l4.5-3.6z"/>';
    const ICON_VOL_MUTE = `${SPEAKER_BODY}<path d="M16.2 9.4l4.8 5.2M21 9.4l-4.8 5.2"/>`;
    const ICON_VOL_LOW = `${SPEAKER_BODY}<path d="M15.7 9.25a4.2 4.2 0 0 1 0 5.5"/>`;
    const ICON_VOL_HIGH = `${SPEAKER_BODY}<path d="M15.6 9.15a4.2 4.2 0 0 1 0 5.7"/><path d="M18.6 6.45a8 8 0 0 1 0 11.1"/>`;

    const computeBarRatio = (barEl, clientX) => {
        const rect = barEl?.getBoundingClientRect?.();
        if (!rect || rect.width <= 0) return 0;
        return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    };

    const toSpotifyRoute = (rawUri) => {
        if (!rawUri || typeof rawUri !== "string") return "";
        const uri = rawUri.trim();
        if (!uri || /^spotify:local:/i.test(uri)) return "";
        try {
            const parsed = Spicetify.URI?.fromString?.(uri);
            if (parsed?.toURLPath) {
                const path = parsed.toURLPath(true);
                if (path) return path;
            }
        } catch (_) {}
        const match = uri.match(/^spotify:(track|album|artist|episode|show|playlist|user):([A-Za-z0-9]+)$/i);
        return match ? `/${match[1].toLowerCase()}/${match[2]}` : "";
    };

    const navigateToUri = (rawUri, event) => {
        if (event) {
            event.preventDefault?.();
            event.stopPropagation?.();
        }
        const path = toSpotifyRoute(rawUri);
        if (!path) return;
        if (typeof Spicetify.Platform?.History?.push === "function") {
            Spicetify.Platform.History.push(path);
        }
    };

    const extractArtistsList = (meta, item, trackInfo) => {
        const trackMatchesItem =
            !trackInfo ||
            ((!trackInfo.uri || !item?.uri || trackInfo.uri === item.uri) &&
                (!trackInfo.title || !item?.name || trackInfo.title === item.name));

        const metaArtists = [];
        if (trackMatchesItem) {
            const artistKeys = Object.keys(meta || {})
                .filter((k) => /^artist_name(?::\d+)?$/.test(k))
                .sort((a, b) => {
                    const ia = a.includes(":") ? Number(a.split(":")[1]) : 0;
                    const ib = b.includes(":") ? Number(b.split(":")[1]) : 0;
                    return ia - ib;
                });
            for (const key of artistKeys) {
                const name = String(meta[key] || "").trim();
                if (!name) continue;
                const suffix = key.includes(":") ? `:${key.split(":")[1]}` : "";
                const uri = String(meta[`artist_uri${suffix}`] || "").trim();
                metaArtists.push({ name, uri });
            }
        }

        const itemArtists =
            trackMatchesItem && Array.isArray(item?.artists)
                ? item.artists
                      .map((a) => ({
                          name: String(a?.name || "").trim(),
                          uri: String(a?.uri || "").trim(),
                      }))
                      .filter((a) => a.name)
                : [];

        let combined = [];
        if (itemArtists.length > 0) {
            combined = itemArtists.map((a, idx) => ({
                name: a.name,
                uri: a.uri || metaArtists[idx]?.uri || "",
            }));
        } else if (metaArtists.length > 0) {
            combined = metaArtists;
        } else if (Array.isArray(trackInfo?.artists) && trackInfo.artists.length > 0) {
            combined = trackInfo.artists
                .map((a) =>
                    typeof a === "string"
                        ? { name: a.trim(), uri: "" }
                        : { name: String(a?.name || "").trim(), uri: String(a?.uri || "").trim() }
                )
                .filter((a) => a.name);
        } else {
            const fallback = String(trackInfo?.artist || (trackMatchesItem ? meta?.artist_name : "") || "").trim();
            if (fallback) {
                combined = [{ name: fallback, uri: trackMatchesItem ? String(meta?.artist_uri || "").trim() : "" }];
            }
        }

        const seen = new Set();
        return combined.filter((a) => {
            const key = `${a.name.toLowerCase()}|${a.uri.toLowerCase()}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    };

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
        const rawYear = trackInfo?.year || meta.year || meta.release_date || meta.album_release_date || "";
        const yearMatch = String(rawYear).match(/\b(19|20)\d{2}\b/);
        const artists = extractArtistsList(meta, item, trackInfo);
        const artistText = artists.map((a) => a.name).join(", ");
        return {
            title: trackInfo?.title || item?.name || meta.title || "",
            artist: artistText || trackInfo?.artist || meta.artist_name || "",
            artists,
            album: trackInfo?.album || item?.album?.name || meta.album_title || "",
            year: yearMatch ? yearMatch[0] : "",
            trackUri: trackInfo?.uri || item?.uri || meta.uri || "",
            albumUri: item?.album?.uri || meta.album_uri || "",
            isExplicit: Boolean(trackInfo?.isExplicit || meta.is_explicit === "true" || meta.is_explicit === true),
            coverUrl: normalizeArtworkUrl(rawImage),
            duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
        };
    };

    const readVolumeState = () => {
        const rawVol = typeof Spicetify.Player?.getVolume === "function" ? Number(Spicetify.Player.getVolume()) : 1;
        const volume = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 1;
        const isMuted = Boolean(typeof Spicetify.Player?.getMute === "function" && Spicetify.Player.getMute());
        return { volume, isMuted };
    };

    const getVolumeTier = ({ volume, isMuted }) => (isMuted || volume <= 0.005 ? 0 : volume < 0.5 ? 1 : 2);

    const readPlayerFlags = () => ({
        isPaused: Boolean(Spicetify.Player?.data?.is_paused ?? Spicetify.Player?.data?.isPaused),
        isLiked: Boolean(typeof Spicetify.Player?.getHeart === "function" && Spicetify.Player.getHeart()),
        isShuffle: Boolean(typeof Spicetify.Player?.getShuffle === "function" && Spicetify.Player.getShuffle()),
        repeatMode: typeof Spicetify.Player?.getRepeat === "function" ? Number(Spicetify.Player.getRepeat()) || 0 : 0,
    });

    const ArtworkPanel = react.memo(({ trackInfo, isFullscreen = false, controlsMode = "auto" }) => {
        const [playerFlags, setPlayerFlags] = useState(readPlayerFlags);
        const [volTier, setVolTier] = useState(() => getVolumeTier(readVolumeState()));
        const [isHoveringInner, setIsHoveringInner] = useState(false);
        const [isFocusedInner, setIsFocusedInner] = useState(false);
        const [isDraggingControl, setIsDraggingControl] = useState(false);
        const [, forceTick] = useState(0);

        const panelRef = useRef(null);
        const innerRef = useRef(null);
        const controlsRef = useRef(null);
        const albumRef = useRef(null);
        const prevAlbumLeftRef = useRef(null);
        const prevMinimalRef = useRef(null);
        const albumAnimRef = useRef(null);

        const barRef = useRef(null);
        const fillRef = useRef(null);
        const thumbRef = useRef(null);
        const elapsedRef = useRef(null);
        const draggingRef = useRef(false);
        const dragRatioRef = useRef(0);
        const lastSecRef = useRef(-1);

        const volBarRef = useRef(null);
        const volFillRef = useRef(null);
        const volThumbRef = useRef(null);
        const volDraggingRef = useRef(false);
        const volDragRatioRef = useRef(1);
        const volLastShownRef = useRef(-1);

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

        const paintVolume = useCallback((volume, isMuted) => {
            const effective = isMuted ? 0 : Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1));
            if (Math.abs(effective - volLastShownRef.current) > 0.002) {
                volLastShownRef.current = effective;
                const pctStr = `${(effective * 100).toFixed(2)}%`;
                if (volFillRef.current) volFillRef.current.style.width = pctStr;
                if (volThumbRef.current) volThumbRef.current.style.left = pctStr;
            }
            const nextTier = getVolumeTier({ volume: effective, isMuted });
            setVolTier((prev) => (prev === nextTier ? prev : nextTier));
        }, []);

        useEffect(() => {
            const syncVolumeFromPlayer = () => {
                if (volDraggingRef.current) return;
                const st = readVolumeState();
                paintVolume(st.volume, st.isMuted);
            };
            syncVolumeFromPlayer();

            const playbackEvents = Spicetify.Platform?.PlaybackAPI?._events;
            let attachedVolEvent = false;
            try {
                if (typeof playbackEvents?.addListener === "function") {
                    playbackEvents.addListener("volume", syncVolumeFromPlayer);
                    attachedVolEvent = true;
                }
            } catch (_) {}

            const timer = setInterval(() => {
                if (!document.hidden) syncVolumeFromPlayer();
            }, 450);

            return () => {
                clearInterval(timer);
                if (attachedVolEvent) {
                    try { playbackEvents.removeListener?.("volume", syncVolumeFromPlayer); } catch (_) {}
                }
            };
        }, [paintVolume]);

        const isMinimalActive =
            controlsMode === "hide" ||
            (controlsMode === "auto" && !isHoveringInner && !isFocusedInner && !isDraggingControl);

        useEffect(() => {
            if (controlsMode !== "auto") {
                setIsHoveringInner(false);
                setIsFocusedInner(false);
            }
        }, [controlsMode]);

        useEffect(() => {
            const panelEl = panelRef.current;
            const innerEl = innerRef.current;
            const controlsEl = controlsRef.current;
            if (!panelEl || !innerEl || !controlsEl) return;

            const updateMinimalShift = () => {
                const ctrlH = controlsEl.offsetHeight || 0;
                const gapRaw = typeof getComputedStyle === "function"
                    ? (getComputedStyle(innerEl).rowGap || getComputedStyle(innerEl).gap || "18")
                    : "18";
                const gap = Number.parseFloat(gapRaw) || 18;
                const shift = ctrlH > 0 ? (ctrlH + gap) / 2 : 0;
                panelEl.style?.setProperty?.("--lp-minimal-shift", `${shift.toFixed(1)}px`);
                if (albumRef.current && typeof albumRef.current.getBoundingClientRect === "function") {
                    prevAlbumLeftRef.current = albumRef.current.getBoundingClientRect().left;
                }
            };

            updateMinimalShift();
            let ro = null;
            if (typeof ResizeObserver === "function") {
                ro = new ResizeObserver(updateMinimalShift);
                ro.observe(innerEl);
                ro.observe(controlsEl);
            }
            return () => {
                ro?.disconnect?.();
            };
        }, [controlsMode, isFullscreen, info.title, info.artist]);

        useIsomorphicLayoutEffect(() => {
            const albumEl = albumRef.current;
            if (!albumEl || typeof albumEl.getBoundingClientRect !== "function") {
                prevMinimalRef.current = isMinimalActive;
                return;
            }
            const nextLeft = albumEl.getBoundingClientRect().left;
            const prevLeft = prevAlbumLeftRef.current;
            const minimalChanged = prevMinimalRef.current !== null && prevMinimalRef.current !== isMinimalActive;
            prevMinimalRef.current = isMinimalActive;
            prevAlbumLeftRef.current = nextLeft;

            if (minimalChanged && typeof prevLeft === "number" && typeof albumEl.animate === "function") {
                const dx = prevLeft - nextLeft;
                if (Math.abs(dx) > 1.5) {
                    try { albumAnimRef.current?.cancel(); } catch (_) {}
                    albumAnimRef.current = albumEl.animate(
                        [
                            { transform: `translate3d(${dx.toFixed(1)}px, 0, 0)` },
                            { transform: "translate3d(0, 0, 0)" },
                        ],
                        { duration: 480, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
                    );
                }
            }
        }, [isMinimalActive, info.album, info.year]);

        const syncInteractingClass = useCallback(() => {
            const active = Boolean(draggingRef.current || volDraggingRef.current);
            panelRef.current?.classList?.toggle?.("is-interacting", active);
            setIsDraggingControl(active);
        }, []);

        const handlePointerDown = (e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            e.preventDefault();
            e.stopPropagation();
            draggingRef.current = true;
            barRef.current?.classList?.add("is-dragging");
            syncInteractingClass();
            try { barRef.current?.setPointerCapture?.(e.pointerId); } catch (_) {}
            const ratio = computeBarRatio(barRef.current, e.clientX);
            dragRatioRef.current = ratio;
            paintProgress(ratio * durationRef.current);
        };

        const handlePointerMove = (e) => {
            if (!draggingRef.current) return;
            const ratio = computeBarRatio(barRef.current, e.clientX);
            dragRatioRef.current = ratio;
            paintProgress(ratio * durationRef.current);
        };

        const handlePointerUp = (e) => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            barRef.current?.classList?.remove("is-dragging");
            syncInteractingClass();
            try { barRef.current?.releasePointerCapture?.(e.pointerId); } catch (_) {}
            const targetMs = Math.round(dragRatioRef.current * durationRef.current);
            if (durationRef.current > 0 && typeof Spicetify.Player?.seek === "function") {
                Spicetify.Player.seek(targetMs);
            }
        };

        const commitVolumeRatio = useCallback((ratio) => {
            const clamped = Math.max(0, Math.min(1, ratio));
            volDragRatioRef.current = clamped;
            if (clamped > 0 && Spicetify.Player?.getMute?.()) {
                Spicetify.Player?.setMute?.(false);
            }
            Spicetify.Player?.setVolume?.(clamped);
            paintVolume(clamped, clamped <= 0.005);
        }, [paintVolume]);

        const handleVolPointerDown = (e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            e.preventDefault();
            e.stopPropagation();
            volDraggingRef.current = true;
            volBarRef.current?.classList?.add("is-dragging");
            syncInteractingClass();
            try { volBarRef.current?.setPointerCapture?.(e.pointerId); } catch (_) {}
            commitVolumeRatio(computeBarRatio(volBarRef.current, e.clientX));
        };

        const handleVolPointerMove = (e) => {
            if (!volDraggingRef.current) return;
            commitVolumeRatio(computeBarRatio(volBarRef.current, e.clientX));
        };

        const handleVolPointerUp = (e) => {
            if (!volDraggingRef.current) return;
            volDraggingRef.current = false;
            volBarRef.current?.classList?.remove("is-dragging");
            syncInteractingClass();
            try { volBarRef.current?.releasePointerCapture?.(e.pointerId); } catch (_) {}
            commitVolumeRatio(volDragRatioRef.current);
        };

        const handleVolWheel = (e) => {
            e.stopPropagation();
            const st = readVolumeState();
            const base = st.isMuted ? 0 : st.volume;
            const delta = e.deltaY < 0 ? 0.05 : -0.05;
            commitVolumeRatio(base + delta);
        };

        const handleToggleMute = () => {
            const before = readVolumeState();
            Spicetify.Player?.toggleMute?.();
            paintVolume(before.volume, !before.isMuted);
            if (typeof setTimeout === "function") {
                setTimeout(() => {
                    const st = readVolumeState();
                    paintVolume(st.volume, st.isMuted);
                }, 60);
            }
        };

        const handleStepVolumeUp = () => {
            const st = readVolumeState();
            const base = st.isMuted ? 0 : st.volume;
            commitVolumeRatio(base + 0.1);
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

        const makeLinkProps = (uri, extraClass, titleText) => ({
            className: `lp-artwork-link ${extraClass}`,
            role: "link",
            tabIndex: 0,
            title: titleText,
            onClick: (e) => navigateToUri(uri, e),
            onKeyDown: (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    navigateToUri(uri, e);
                }
            },
        });

        const titleTargetUri = toSpotifyRoute(info.trackUri) ? info.trackUri : info.albumUri;
        const canLinkTitle = Boolean(toSpotifyRoute(titleTargetUri) && info.title);
        const canLinkAlbum = Boolean(toSpotifyRoute(info.albumUri) && subAlbumText);

        const renderArtistNodes = () => {
            const nodes = [];
            info.artists.forEach((art, idx) => {
                if (idx > 0) nodes.push(", ");
                const key = `art-${idx}-${art.uri || art.name}`;
                if (toSpotifyRoute(art.uri)) {
                    nodes.push(react.createElement("span", { key, ...makeLinkProps(art.uri, "lp-artwork-link--artist", art.name) }, art.name));
                } else {
                    nodes.push(react.createElement("span", { key }, art.name));
                }
            });
            return nodes;
        };

        const controlsModeClass = controlsMode === "hide" ? " is-controls-hidden" : controlsMode === "auto" ? " is-controls-auto" : "";
        const minimalClass = isMinimalActive ? " is-controls-minimal" : "";
        const isControlsLockedHidden = controlsMode === "hide";

        const handleInnerPointerEnter = () => {
            if (controlsMode !== "auto") return;
            if (albumRef.current && typeof albumRef.current.getBoundingClientRect === "function") {
                prevAlbumLeftRef.current = albumRef.current.getBoundingClientRect().left;
            }
            setIsHoveringInner(true);
        };

        const handleInnerPointerLeave = () => {
            if (controlsMode !== "auto") return;
            if (albumRef.current && typeof albumRef.current.getBoundingClientRect === "function") {
                prevAlbumLeftRef.current = albumRef.current.getBoundingClientRect().left;
            }
            setIsHoveringInner(false);
        };

        const handleInnerFocus = () => {
            if (controlsMode !== "auto") return;
            setIsFocusedInner(true);
        };

        const handleInnerBlur = (e) => {
            if (controlsMode !== "auto") return;
            if (innerRef.current && e?.relatedTarget && innerRef.current.contains(e.relatedTarget)) return;
            setIsFocusedInner(false);
        };

        return react.createElement(
            "aside",
            {
                ref: panelRef,
                className: `lp-artwork-panel${isFullscreen ? " is-fullscreen" : ""}${controlsModeClass}${minimalClass}`,
                "aria-label": "Now Playing",
            },
            react.createElement(
                "div",
                {
                    ref: innerRef,
                    className: "lp-artwork-inner",
                    onMouseEnter: handleInnerPointerEnter,
                    onMouseLeave: handleInnerPointerLeave,
                    onFocus: handleInnerFocus,
                    onBlur: handleInnerBlur,
                },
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
                            react.createElement(
                                "h1",
                                { className: "lp-artwork-title", title: info.title },
                                canLinkTitle
                                    ? react.createElement("span", makeLinkProps(titleTargetUri, "lp-artwork-link--title", info.title), info.title)
                                    : info.title || "—"
                            ),
                            info.isExplicit && react.createElement("span", { className: "lp-artwork-explicit", title: "Explicit" }, "E")
                        ),
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: `lp-artwork-heart-btn${playerFlags.isLiked ? " is-liked" : ""}`,
                                "aria-label": playerFlags.isLiked ? "Remove from Liked Songs" : "Save to Liked Songs",
                                "aria-hidden": isControlsLockedHidden ? "true" : undefined,
                                tabIndex: isControlsLockedHidden ? -1 : undefined,
                                onClick: handleToggleHeart,
                            },
                            react.createElement("svg", {
                                width: 23,
                                height: 23,
                                viewBox: "0 0 24 24",
                                fill: playerFlags.isLiked ? "currentColor" : "none",
                                stroke: "currentColor",
                                strokeWidth: 2.25,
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
                            info.artists.length > 0 &&
                                react.createElement("p", { className: "lp-artwork-artist", title: info.artist }, ...renderArtistNodes()),
                            subAlbumText &&
                                react.createElement(
                                    "p",
                                    { ref: albumRef, className: "lp-artwork-album", title: subAlbumText },
                                    canLinkAlbum
                                        ? react.createElement("span", makeLinkProps(info.albumUri, "lp-artwork-link--album", subAlbumText), subAlbumText)
                                        : subAlbumText
                                )
                        )
                ),
                react.createElement(
                    "div",
                    {
                        ref: controlsRef,
                        className: "lp-artwork-controls",
                        "aria-hidden": isControlsLockedHidden ? "true" : undefined,
                    },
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
                                width: 22,
                                height: 22,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                stroke: "currentColor",
                                strokeWidth: 2.3,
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
                                width: 28,
                                height: 28,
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
                                width: 28,
                                height: 28,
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
                                width: 28,
                                height: 28,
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
                                width: 22,
                                height: 22,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                stroke: "currentColor",
                                strokeWidth: 2.3,
                                strokeLinecap: "round",
                                strokeLinejoin: "round",
                                dangerouslySetInnerHTML: { __html: playerFlags.repeatMode === 2 ? ICON_REPEAT_ONE : ICON_REPEAT },
                            })
                        )
                    ),
                    react.createElement(
                        "div",
                        { className: "lp-artwork-volume-row" },
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: `lp-artwork-vol-btn${volTier === 0 ? " is-muted" : ""}`,
                                "aria-label": volTier === 0 ? "Unmute" : "Mute",
                                onClick: handleToggleMute,
                            },
                            react.createElement("svg", {
                                width: 19,
                                height: 19,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                stroke: "currentColor",
                                strokeWidth: 2.25,
                                strokeLinecap: "round",
                                strokeLinejoin: "round",
                                dangerouslySetInnerHTML: {
                                    __html: volTier === 0 ? ICON_VOL_MUTE : ICON_VOL_LOW,
                                },
                            })
                        ),
                        react.createElement(
                            "div",
                            {
                                ref: volBarRef,
                                className: "lp-artwork-vol-bar",
                                role: "slider",
                                "aria-label": "Volume",
                                onPointerDown: handleVolPointerDown,
                                onPointerMove: handleVolPointerMove,
                                onPointerUp: handleVolPointerUp,
                                onPointerCancel: handleVolPointerUp,
                                onWheel: handleVolWheel,
                            },
                            react.createElement(
                                "div",
                                { className: "lp-artwork-vol-track" },
                                react.createElement("div", { ref: volFillRef, className: "lp-artwork-vol-fill" }),
                                react.createElement("div", { ref: volThumbRef, className: "lp-artwork-vol-thumb" })
                            )
                        ),
                        react.createElement(
                            "button",
                            {
                                type: "button",
                                className: "lp-artwork-vol-btn lp-artwork-vol-btn--max",
                                "aria-label": "Increase volume",
                                onClick: handleStepVolumeUp,
                            },
                            react.createElement("svg", {
                                width: 19,
                                height: 19,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                stroke: "currentColor",
                                strokeWidth: 2.25,
                                strokeLinecap: "round",
                                strokeLinejoin: "round",
                                dangerouslySetInnerHTML: { __html: ICON_VOL_HIGH },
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
