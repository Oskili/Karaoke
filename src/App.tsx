import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, UploadCloud } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import 'sonner/dist/styles.css';
import { DEFAULT_PALETTE, extractPaletteFromImage, ColorPalette } from './audio/colorExtractor';
import { KaraokeAudioEngine } from './audio/KaraokeAudioEngine';
import { MicrophoneEngine, PitchReading, PitchScorer } from './audio/MicrophoneEngine';
import { FluidBackground } from './components/FluidBackground';
import { AccountsView } from './components/AccountsView';
import { LibraryView } from './components/LibraryView';
import { LyricsEditorModal } from './components/LyricsEditorModal';
import { LyricsStage } from './components/LyricsStage';
import { PartyModal } from './components/PartyModal';
import { PitchOverlay } from './components/PitchOverlay';
import { PlayerBar } from './components/PlayerBar';
import { QueueDrawer } from './components/QueueDrawer';
import { ScorecardModal } from './components/ScorecardModal';
import { SearchView } from './components/SearchView';
import { SettingsModal } from './components/SettingsModal';
import { NavTab, Sidebar } from './components/Sidebar';
import { TooltipProvider } from './components/ui/Tooltip';
import {
  ExternalTrack,
  LinkedAccountInfo,
  LyricLine,
  LyricsCandidate,
  LyricsResult,
  PartyState,
  ProgressEvent,
  QueueItem,
  RemoteCommand,
  ScoreSummary,
  SearchResult,
  Track,
  UpdateStatusEvent,
} from './types/karaoke';
import { findActiveLineIndex, parseLyrics } from './utils/lrcParser';

declare global {
  interface Window {
    aurasing: import('../electron/preload').AuraSingAPI;
  }
}

export function App() {
  const audioRef = useRef<KaraokeAudioEngine | null>(null);
  const micRef = useRef<MicrophoneEngine | null>(null);
  const scorerRef = useRef(new PitchScorer());

  if (!audioRef.current) audioRef.current = new KaraokeAudioEngine();
  if (!micRef.current) micRef.current = new MicrophoneEngine();

  const [activeTab, setActiveTab] = useState<NavTab>('stage');
  const [library, setLibrary] = useState<Track[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [partyState, setPartyState] = useState<PartyState | null>(null);

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | undefined>(undefined);
  const [palette, setPalette] = useState<ColorPalette>(DEFAULT_PALETTE);
  const [bassEnergy, setBassEnergy] = useState(0);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [vocalGuide, setVocalGuide] = useState(0.25);
  const [pitchSemitones, setPitchSemitones] = useState(0);
  const [tempo, setTempo] = useState(1.0);

  // Lyrics state
  const [lyricLines, setLyricLines] = useState<LyricLine[]>([]);
  const [isSyncedLyrics, setIsSyncedLyrics] = useState(true);
  const [lyricCandidates, setLyricCandidates] = useState<LyricsCandidate[]>([]);
  const [rawLyricsText, setRawLyricsText] = useState('');
  const [lyricOffsetSec, setLyricOffsetSec] = useState(0);
  const [lyricFontScale, setLyricFontScale] = useState(1.0);
  const prefetchedIdsRef = useRef(new Set<string>());

  // Microphone & Pitch scoring
  const [micActive, setMicActive] = useState(false);
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState('');
  const [micVolume, setMicVolume] = useState(0.85);
  const [reverbAmount, setReverbAmount] = useState(0.28);
  const [echoAmount, setEchoAmount] = useState(0.14);
  const [micMonitor, setMicMonitor] = useState(false);
  const [showPitchOverlay, setShowPitchOverlay] = useState(true);

  const [micPitch, setMicPitch] = useState<PitchReading | null>(null);
  const [refPitch, setRefPitch] = useState<PitchReading | null>(null);
  const [scoreStats, setScoreStats] = useState({
    score: 0,
    combo: 0,
    multiplier: 1,
    feedback: '',
  });
  const [scoreSummary, setScoreSummary] = useState<ScoreSummary | null>(null);
  const [scoreModalOpen, setScoreModalOpen] = useState(false);

  // Visual toggles & UI state
  const [showVideoBackground, setShowVideoBackground] = useState(false);
  const [showVisualizer, setShowVisualizer] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [idleDimmed, setIdleDimmed] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [loadingStatus, setLoadingStatus] = useState<string | null>(null);
  const [aiProgress, setAiProgress] = useState<ProgressEvent | null>(null);

  const [queueOpen, setQueueOpen] = useState(false);
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [lyricsModalOpen, setLyricsModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [accountsStatus, setAccountsStatus] = useState<{
    spotify: LinkedAccountInfo;
    youtube: LinkedAccountInfo;
  } | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusEvent>({ status: 'idle' });
  const [ytDlpProgress, setYtDlpProgress] = useState<ProgressEvent | null>(null);

  const showToast = useCallback((msg: string) => {
    toast(msg);
  }, []);

  const refreshLibrary = useCallback(async () => {
    const list = await window.aurasing.listLibrary();
    setLibrary(list);
  }, []);

  // Load initial settings, library, party state & mic devices
  useEffect(() => {
    refreshLibrary();
    window.aurasing.getSettings().then((s) => {
      setVocalGuide(s.vocalGuideDefault);
      setMicVolume(s.micVolume);
      setReverbAmount(s.reverbAmount);
      setEchoAmount(s.echoAmount);
      setShowPitchOverlay(s.showPitchOverlay);
      setShowVideoBackground(s.showVideoBackground);
      setShowVisualizer(s.showVisualizer);
      if (typeof s.lyricFontScale === 'number') setLyricFontScale(s.lyricFontScale);
      audioRef.current?.setVocalGuide(s.vocalGuideDefault);
      micRef.current?.setVolume(s.micVolume);
      micRef.current?.setReverb(s.reverbAmount);
      micRef.current?.setEcho(s.echoAmount);
    });
    window.aurasing.getPartyState().then(setPartyState);
    window.aurasing.getAccountsStatus().then(setAccountsStatus);
    micRef.current?.listInputDevices().then((devs) => {
      setMicDevices(devs);
      if (devs[0]) setSelectedMicId(devs[0].deviceId);
    });
  }, [refreshLibrary]);

  // Effective lyric timestamp & 60fps-synced active line index
  const effectiveTime = currentTime + lyricOffsetSec;
  const [activeLineIndex, setActiveLineIndex] = useState(-1);
  const lyricLinesRef = useRef(lyricLines);
  const lyricOffsetRef = useRef(lyricOffsetSec);
  const activeLineIndexRef = useRef(activeLineIndex);
  lyricLinesRef.current = lyricLines;
  lyricOffsetRef.current = lyricOffsetSec;
  activeLineIndexRef.current = activeLineIndex;

  useEffect(() => {
    const t = audioRef.current?.getPreciseTime() ?? currentTime;
    const nextIdx = findActiveLineIndex(lyricLines, t + lyricOffsetSec);
    if (nextIdx !== activeLineIndexRef.current) {
      activeLineIndexRef.current = nextIdx;
      setActiveLineIndex(nextIdx);
    }
  }, [lyricLines, lyricOffsetSec, currentTime]);

  const getPreciseTime = useCallback(() => audioRef.current?.getPreciseTime() ?? 0, []);

  // Sync playback state to PartyServer (for phone remote)
  useEffect(() => {
    window.aurasing.updatePartyPlayback({
      currentTrack: currentTrack
        ? {
            id: currentTrack.id,
            title: currentTrack.title,
            artist: currentTrack.artist,
            thumbnail: currentTrack.thumbnail,
            duration: duration || currentTrack.duration,
            hasStems: Boolean(currentTrack.stems?.instrumentalPath),
          }
        : null,
      currentTime,
      playing,
      vocalGuide,
      pitchSemitones,
      tempo,
      activeLineIndex,
      lyricsLines: lyricLines.map((l) => ({ time: l.time, text: l.text })),
    });
  }, [
    currentTrack,
    duration,
    playing,
    vocalGuide,
    pitchSemitones,
    tempo,
    activeLineIndex,
    lyricLines,
  ]);

  const applyLyricsText = useCallback(
    (synced: string | null, plain: string | null, trackDur: number) => {
      const parsed = parseLyrics(synced, plain, trackDur);
      setLyricLines(parsed.lines);
      setIsSyncedLyrics(parsed.isSynced);
      setRawLyricsText(synced || plain || '');
    },
    []
  );

  const loadAndStartTrack = useCallback(
    async (
      track: Track,
      urls: {
        mediaUrl: string;
        instrumentalUrl?: string;
        vocalsUrl?: string;
        videoUrl?: string;
      },
      preloadedLyricsPromise?: Promise<LyricsResult>
    ) => {
      setScoreModalOpen(false);
      scorerRef.current.reset();
      setScoreStats({ score: 0, combo: 0, multiplier: 1, feedback: '' });

      setCurrentTrack(track);
      setVideoUrl(urls.videoUrl);
      setLyricOffsetSec(track.lyricOffsetSec || 0);
      setActiveTab('stage');

      extractPaletteFromImage(track.thumbnail).then(setPalette);

      await audioRef.current!.load({
        mediaUrl: urls.mediaUrl,
        instrumentalUrl: urls.instrumentalUrl,
        vocalsUrl: urls.vocalsUrl,
      });

      await audioRef.current!.play();
      refreshLibrary();

      // Load lyrics (custom or automatic from LRCLIB, in parallel if prestarted)
      if (track.customLyrics) {
        const isLrc = /\[\d{1,2}:\d{2}/.test(track.customLyrics);
        applyLyricsText(
          isLrc ? track.customLyrics : null,
          isLrc ? null : track.customLyrics,
          track.duration
        );
      } else {
        setLyricLines([]);
        const res = await (preloadedLyricsPromise ??
          window.aurasing.fetchLyrics(track.title, track.artist, track.duration));
        setLyricCandidates(res.candidates);
        if (res.bestMatch) {
          applyLyricsText(res.bestMatch.syncedLyrics, res.bestMatch.plainLyrics, track.duration);
        } else {
          setRawLyricsText('');
        }
      }
    },
    [applyLyricsText, refreshLibrary]
  );

  const playSearchResult = useCallback(
    async (item: SearchResult) => {
      try {
        setActiveTab('stage');
        setLoadingStatus(`Conectando "${item.title}"...`);
        const lyricsPromise = window.aurasing.fetchLyrics(
          item.title,
          item.artist,
          item.duration
        );
        const res = await window.aurasing.downloadTrack({
          id: item.id,
          title: item.title,
          artist: item.artist,
          duration: item.duration,
          thumbnail: item.thumbnail,
        });
        setLoadingStatus(null);
        await loadAndStartTrack(res.track, res, lyricsPromise);
      } catch (err) {
        setLoadingStatus(null);
        showToast((err as Error).message || 'Error al cargar la canción');
      }
    },
    [loadAndStartTrack, showToast]
  );

  const playLibraryTrack = useCallback(
    async (track: Track) => {
      try {
        setActiveTab('stage');
        setLoadingStatus(`Cargando "${track.title}"...`);
        const urls = await window.aurasing.getMediaUrls(track);
        setLoadingStatus(null);
        await loadAndStartTrack(track, urls);
      } catch (err) {
        setLoadingStatus(null);
        showToast((err as Error).message || 'No se pudo abrir la canción');
      }
    },
    [loadAndStartTrack, showToast]
  );

  const playExternalTrack = useCallback(
    async (extTrack: ExternalTrack, preferKaraoke = false) => {
      try {
        setActiveTab('stage');
        setLoadingStatus(`Buscando y conectando "${extTrack.title}"...`);
        const lyricsPromise = window.aurasing.fetchLyrics(
          extTrack.title,
          extTrack.artist,
          extTrack.duration
        );
        const res = await window.aurasing.resolveAndDownloadExternalTrack(
          extTrack,
          preferKaraoke
        );
        setLoadingStatus(null);
        await loadAndStartTrack(res.track, res, lyricsPromise);
      } catch (err) {
        setLoadingStatus(null);
        showToast((err as Error).message || 'Error al cargar la canción');
      }
    },
    [loadAndStartTrack, showToast]
  );

  // Silent background prefetch for next song in Party Queue
  useEffect(() => {
    const nextItem = queue[0];
    if (!currentTrack || !nextItem || nextItem.source !== 'youtube') return;
    if (prefetchedIdsRef.current.has(nextItem.trackId)) return;
    prefetchedIdsRef.current.add(nextItem.trackId);
    window.aurasing.prefetchTrack(nextItem.trackId);
  }, [currentTrack, queue]);

  const addExternalTracksToQueue = useCallback(
    (extTracks: ExternalTrack[], preferKaraoke = false) => {
      if (extTracks.length === 0) return;
      const items: QueueItem[] = extTracks.map((t, idx) => ({
        queueId: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        trackId: t.youtubeId || t.id,
        source: t.provider === 'spotify' ? 'spotify' : 'youtube',
        title: t.title,
        artist: t.artist,
        duration: t.duration,
        thumbnail: t.thumbnail,
        url: t.externalUrl,
        singerName: 'Anfitrión',
        addedAt: Date.now(),
        preferKaraoke,
      }));
      const next = [...queue, ...items];
      setQueue(next);
      window.aurasing.setPartyQueue(next);
      showToast(
        extTracks.length === 1
          ? `"${extTracks[0].title}" añadida a la cola`
          : `${extTracks.length} canciones añadidas a la cola`
      );
    },
    [queue, showToast]
  );

  const playQueueItem = useCallback(
    async (item: QueueItem) => {
      const nextQueue = queue.filter((q) => q.queueId !== item.queueId);
      setQueue(nextQueue);
      window.aurasing.setPartyQueue(nextQueue);

      if (item.source === 'local') {
        const found = library.find((t) => t.id === item.trackId);
        if (found) {
          await playLibraryTrack(found);
          return;
        }
      }
      if (item.source === 'spotify') {
        await playExternalTrack(
          {
            id: item.trackId,
            provider: 'spotify',
            title: item.title,
            artist: item.artist,
            duration: item.duration,
            thumbnail: item.thumbnail,
            externalUrl: item.url,
          },
          Boolean(item.preferKaraoke)
        );
        return;
      }
      await playSearchResult({
        id: item.trackId,
        title: item.title,
        artist: item.artist,
        channel: item.artist,
        duration: item.duration,
        thumbnail: item.thumbnail,
        url: item.url || `https://www.youtube.com/watch?v=${item.trackId}`,
        isKaraokeQuery: Boolean(item.preferKaraoke),
      });
    },
    [library, playExternalTrack, playLibraryTrack, playSearchResult, queue]
  );

  const handleNext = useCallback(() => {
    if (queue.length > 0) {
      playQueueItem(queue[0]);
    } else {
      audioRef.current?.seek(0);
    }
  }, [playQueueItem, queue]);

  // Wire audio engine callbacks
  useEffect(() => {
    const engine = audioRef.current!;
    engine.setCallbacks({
      onTimeUpdate: (t, d) => {
        setCurrentTime(t);
        setDuration(d);
      },
      onPlayState: (p) => setPlaying(p),
      onEnded: () => {
        if (micActive) {
          setScoreSummary(scorerRef.current.getSummary());
          setScoreModalOpen(true);
          engine.playApplause();
        } else if (queue.length > 0) {
          playQueueItem(queue[0]);
        }
      },
    });
  }, [micActive, playQueueItem, queue]);

  // Animation loop for 60fps lyric line sync, bass pulse & live vocal pitch detection
  useEffect(() => {
    let raf = 0;
    let lastBassSync = 0;
    let lastPitchSync = 0;
    const loop = (now: number) => {
      const engine = audioRef.current;
      if (playing && engine) {
        const preciseTime = engine.getPreciseTime();
        const effTime = preciseTime + lyricOffsetRef.current;
        const nextIdx = findActiveLineIndex(lyricLinesRef.current, effTime);
        if (nextIdx !== activeLineIndexRef.current) {
          activeLineIndexRef.current = nextIdx;
          setActiveLineIndex(nextIdx);
        }

        if (now - lastBassSync > 32) {
          lastBassSync = now;
          setBassEnergy(engine.getBassEnergy());
        }

        if (micActive && micRef.current && now - lastPitchSync > 50) {
          lastPitchSync = now;
          const mPitch = micRef.current.readPitch();
          const rPitch = micRef.current.readReferencePitch(engine.getVocalRefAnalyser());
          const curIdx = activeLineIndexRef.current;
          const curLine = curIdx >= 0 ? lyricLinesRef.current[curIdx] : undefined;
          const isLyricNow = Boolean(curLine && effTime <= curLine.endTime + 0.4);

          const stats = scorerRef.current.step(mPitch, rPitch, isLyricNow);
          setMicPitch(mPitch);
          setRefPitch(rPitch);
          setScoreStats({
            score: stats.score,
            combo: stats.combo,
            multiplier: stats.multiplier,
            feedback: stats.feedback,
          });
        }
      } else {
        setBassEnergy(0);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, micActive]);

  // IPC listeners (progress, party state, remote commands)
  useEffect(() => {
    const unsubDl = window.aurasing.onDownloadProgress((evt) => {
      setLoadingStatus(`${evt.stage} (${evt.pct}%)`);
    });
    const unsubAi = window.aurasing.onAiProgress((evt) => {
      setAiProgress(evt);
      if (evt.pct >= 100) {
        setTimeout(() => setAiProgress(null), 2200);
      }
    });
    const unsubParty = window.aurasing.onPartyState((s) => setPartyState(s));
    const unsubQueue = window.aurasing.onPartyQueueUpdated((q) => setQueue(q));
    const unsubAcc = window.aurasing.onAccountUpdated((status) => {
      setAccountsStatus(status);
      showToast('¡Cuenta vinculada correctamente!');
    });
    const unsubUpd = window.aurasing.onUpdateStatus((evt) => setUpdateStatus(evt));
    const unsubYtDlp = window.aurasing.onYtDlpUpdateProgress((evt) => {
      setYtDlpProgress(evt);
      if (evt.pct >= 100) {
        setTimeout(() => setYtDlpProgress(null), 2000);
      }
    });
    const unsubCmd = window.aurasing.onRemoteCommand(async (cmd: RemoteCommand) => {
      const engine = audioRef.current!;
      switch (cmd.action) {
        case 'play':
          await engine.play();
          break;
        case 'pause':
          engine.pause();
          break;
        case 'toggle':
          await engine.togglePlay();
          break;
        case 'next':
          handleNext();
          break;
        case 'vocalGuide':
          if (typeof cmd.value === 'number') {
            setVocalGuide(cmd.value);
            engine.setVocalGuide(cmd.value);
          }
          break;
        case 'pitch':
          if (typeof cmd.value === 'number') {
            setPitchSemitones(cmd.value);
            engine.setPitchSemitones(cmd.value);
          }
          break;
        case 'tempo':
          if (typeof cmd.value === 'number') {
            setTempo(cmd.value);
            engine.setTempo(cmd.value);
          }
          break;
        case 'cheer':
          engine.playApplause();
          showToast('👏 ¡Los invitados enviaron aplausos!');
          break;
      }
    });

    return () => {
      unsubDl();
      unsubAi();
      unsubParty();
      unsubQueue();
      unsubAcc();
      unsubUpd();
      unsubYtDlp();
      unsubCmd();
    };
  }, [handleNext, showToast]);

  // Fullscreen auto-dim dock when idle
  useEffect(() => {
    if (!isFullscreen) {
      setIdleDimmed(false);
      return;
    }
    let timer = setTimeout(() => setIdleDimmed(true), 3500);
    const onMove = () => {
      setIdleDimmed(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdleDimmed(true), 3500);
    };
    window.addEventListener('mousemove', onMove);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', onMove);
    };
  }, [isFullscreen]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        audioRef.current?.togglePlay();
      } else if (e.code === 'F11') {
        e.preventDefault();
        window.aurasing.toggleFullscreen().then(setIsFullscreen);
      } else if (e.code === 'ArrowRight') {
        audioRef.current?.seek(audioRef.current.getCurrentTime() + 5);
      } else if (e.code === 'ArrowLeft') {
        audioRef.current?.seek(audioRef.current.getCurrentTime() - 5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenLocalFile = async () => {
    const res = await window.aurasing.openLocalFileDialog();
    if (!res) return;
    await loadAndStartTrack(res.track, {
      mediaUrl: res.mediaUrl,
      instrumentalUrl: res.instrumentalUrl,
      vocalsUrl: res.vocalsUrl,
      videoUrl: res.isVideo ? res.mediaUrl : undefined,
    });
    if (res.isVideo) setShowVideoBackground(true);
  };

  const handleDropFiles = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const res = await window.aurasing.registerDroppedFile(file);
    if (res?.isLrc) {
      if (currentTrack) {
        await window.aurasing.updateTrack(currentTrack.id, { customLyrics: res.content });
        applyLyricsText(res.content, null, currentTrack.duration);
        showToast('Letra .lrc aplicada a la canción actual');
      }
      return;
    }
    if (res?.track) {
      await loadAndStartTrack(res.track, {
        mediaUrl: res.mediaUrl,
        instrumentalUrl: res.instrumentalUrl,
        vocalsUrl: res.vocalsUrl,
        videoUrl: res.isVideo ? res.mediaUrl : undefined,
      });
      if (res.isVideo) setShowVideoBackground(true);
    }
  };

  const handleRunAiSeparation = async () => {
    if (!currentTrack) return;
    try {
      showToast('Iniciando separación vocal con IA en segundo plano...');
      const res = await window.aurasing.separateVocals(currentTrack.id, currentTrack.audioPath);
      const updated = { ...currentTrack, stems: res.stems };
      setCurrentTrack(updated);
      await audioRef.current!.upgradeToStems(res.instrumentalUrl, res.vocalsUrl);
      refreshLibrary();
      showToast('¡Modo Estudio IA activado! Desliza Voz Guía para controlar la voz.');
    } catch (err) {
      setAiProgress(null);
      showToast((err as Error).message || 'Error en separación IA');
    }
  };

  const handleToggleMic = async () => {
    await audioRef.current!.ensureInitialized();
    const ctx = audioRef.current!.getAudioContext()!;
    if (micActive) {
      micRef.current!.stop();
      setMicActive(false);
      setMicPitch(null);
    } else {
      try {
        await micRef.current!.start(ctx, selectedMicId || undefined);
        setMicActive(true);
        const devs = await micRef.current!.listInputDevices();
        setMicDevices(devs);
      } catch {
        showToast('No se pudo acceder al micrófono. Verifica permisos en Windows.');
      }
    }
  };

  const handleToggleVideoBg = async () => {
    const next = !showVideoBackground;
    setShowVideoBackground(next);
    window.aurasing.updateSettings({ showVideoBackground: next });
    if (next && currentTrack && currentTrack.source !== 'local' && !videoUrl) {
      try {
        showToast('Cargando video de fondo en streaming...');
        const res = await window.aurasing.downloadVideo(currentTrack.id);
        setVideoUrl(res.videoUrl);
        setLoadingStatus(null);
      } catch {
        setLoadingStatus(null);
        showToast('No se pudo cargar el video de fondo');
      }
    }
  };

  const handleAddSearchToQueue = (item: SearchResult) => {
    const qItem: QueueItem = {
      queueId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      trackId: item.id,
      source: 'youtube',
      title: item.title,
      artist: item.artist,
      duration: item.duration,
      thumbnail: item.thumbnail,
      url: item.url,
      singerName: 'Anfitrión',
      addedAt: Date.now(),
    };
    const next = [...queue, qItem];
    setQueue(next);
    window.aurasing.setPartyQueue(next);
    showToast(`"${item.title}" añadida a la cola`);
  };

  const handleAddTrackToQueue = (track: Track) => {
    const qItem: QueueItem = {
      queueId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      trackId: track.id,
      source: track.source,
      title: track.title,
      artist: track.artist,
      duration: track.duration,
      thumbnail: track.thumbnail,
      singerName: 'Anfitrión',
      addedAt: Date.now(),
    };
    const next = [...queue, qItem];
    setQueue(next);
    window.aurasing.setPartyQueue(next);
    showToast(`"${track.title}" añadida a la cola`);
  };

  const albumAccent = currentTrack ? palette[0] : '#ffffff';

  return (
    <TooltipProvider delayDuration={250}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDropFiles}
        style={{ '--album-accent': albumAccent } as React.CSSProperties}
        className="relative flex h-screen w-screen flex-col overflow-hidden text-white"
      >
        <FluidBackground
          palette={palette}
          bassEnergy={bassEnergy}
          videoUrl={videoUrl}
          showVideoBackground={showVideoBackground}
          currentTime={currentTime}
          playing={playing}
          tempo={tempo}
          hasTrack={Boolean(currentTrack)}
        />

        {/* Frameless Window Titlebar Drag Strip */}
        <div className="app-drag flex h-9 shrink-0 items-center justify-between border-b border-white/[0.05] px-5">
          <div className="flex min-w-0 items-center gap-2 text-[11px] font-medium tracking-wider text-white/45">
            <span className="font-semibold uppercase tracking-[0.22em] text-white/65">
              AuraSing
            </span>
            {currentTrack && (
              <>
                <span className="text-white/25">/</span>
                <span className="truncate tracking-normal text-white/55">
                  {currentTrack.title} · {currentTrack.artist}
                </span>
              </>
            )}
          </div>
          <div className="w-32" />
        </div>

        {/* Main Content Area */}
        <div className="flex flex-1 overflow-hidden">
          {!isFullscreen && (
            <Sidebar
              activeTab={activeTab}
              queueCount={queue.length}
              connectedGuests={partyState?.connectedClients ?? 0}
              spotifyConnected={Boolean(accountsStatus?.spotify.connected)}
              youtubeConnected={Boolean(accountsStatus?.youtube.connected)}
              onSelectTab={setActiveTab}
              onOpenLocalFile={handleOpenLocalFile}
              onToggleQueue={() => setQueueOpen((v) => !v)}
              onOpenPartyModal={() => setPartyModalOpen(true)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          <main className="relative flex flex-1 flex-col overflow-hidden">
            <AnimatePresence mode="wait">
              {activeTab === 'stage' && (
                <motion.div
                  key="stage"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="flex h-full flex-col overflow-hidden"
                >
                  <PitchOverlay
                    visible={showPitchOverlay && Boolean(currentTrack)}
                    micActive={micActive}
                    micPitch={micPitch}
                    refPitch={refPitch}
                    score={scoreStats.score}
                    combo={scoreStats.combo}
                    multiplier={scoreStats.multiplier}
                    feedback={scoreStats.feedback}
                    accentColor={albumAccent}
                  />
                  <div className="flex-1 overflow-hidden">
                    <LyricsStage
                      track={currentTrack}
                      lines={lyricLines}
                      isSynced={isSyncedLyrics}
                      activeIndex={activeLineIndex}
                      effectiveTime={effectiveTime}
                      offsetSec={lyricOffsetSec}
                      fontScale={lyricFontScale}
                      playing={playing}
                      getPreciseTime={getPreciseTime}
                      loadingStatus={loadingStatus}
                      onSeek={(t) => audioRef.current?.seek(t)}
                      onAdjustOffset={(delta) => {
                        const next = Number((lyricOffsetSec + delta).toFixed(1));
                        setLyricOffsetSec(next);
                        if (currentTrack) {
                          window.aurasing.updateTrack(currentTrack.id, { lyricOffsetSec: next });
                        }
                      }}
                      onAdjustFontScale={(delta) => {
                        const next = Math.max(
                          0.75,
                          Math.min(1.35, Number((lyricFontScale + delta).toFixed(2)))
                        );
                        setLyricFontScale(next);
                        window.aurasing.updateSettings({ lyricFontScale: next });
                      }}
                      onOpenLyricsModal={() => setLyricsModalOpen(true)}
                      onOpenSearch={() => setActiveTab('search')}
                      onOpenLocalFile={handleOpenLocalFile}
                      onOpenPartyModal={() => setPartyModalOpen(true)}
                    />
                  </div>
                </motion.div>
              )}

              {activeTab === 'search' && (
                <motion.div
                  key="search"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="flex h-full flex-col overflow-hidden"
                >
                  <SearchView
                    onPlayResult={playSearchResult}
                    onAddToQueue={handleAddSearchToQueue}
                  />
                </motion.div>
              )}

              {activeTab === 'accounts' && (
                <motion.div
                  key="accounts"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="flex h-full flex-col overflow-hidden"
                >
                  <AccountsView
                    accounts={accountsStatus}
                    onAccountsChanged={setAccountsStatus}
                    onPlayTrack={playExternalTrack}
                    onAddTracksToQueue={addExternalTracksToQueue}
                    onToast={showToast}
                  />
                </motion.div>
              )}

              {activeTab === 'library' && (
                <motion.div
                  key="library"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="flex h-full flex-col overflow-hidden"
                >
                  <LibraryView
                    tracks={library}
                    onPlayTrack={playLibraryTrack}
                    onAddTrackToQueue={handleAddTrackToQueue}
                    onToggleFavorite={async (t) => {
                      await window.aurasing.updateTrack(t.id, { favorite: !t.favorite });
                      refreshLibrary();
                    }}
                    onDeleteTrack={async (t) => {
                      await window.aurasing.deleteTrack(t.id);
                      refreshLibrary();
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>

        {/* Edge-to-Edge Bottom Transport */}
        <PlayerBar
          track={currentTrack}
          playing={playing}
          currentTime={currentTime}
          duration={duration}
          vocalGuide={vocalGuide}
          pitchSemitones={pitchSemitones}
          tempo={tempo}
          micActive={micActive}
          micDevices={micDevices}
          selectedMicId={selectedMicId}
          micVolume={micVolume}
          reverbAmount={reverbAmount}
          echoAmount={echoAmount}
          micMonitor={micMonitor}
          showPitchOverlay={showPitchOverlay}
          showVideoBackground={showVideoBackground}
          showVisualizer={showVisualizer}
          isFullscreen={isFullscreen}
          aiProgress={aiProgress}
          queueCount={queue.length}
          analyser={audioRef.current?.getMusicAnalyser() ?? null}
          idleDimmed={idleDimmed}
          accentColor={albumAccent}
          onTogglePlay={() => audioRef.current?.togglePlay()}
          onPrev={() => audioRef.current?.seek(0)}
          onNext={handleNext}
          onSeek={(sec) => audioRef.current?.seek(sec)}
          onVocalGuideChange={(v) => {
            setVocalGuide(v);
            audioRef.current?.setVocalGuide(v);
          }}
          onPitchChange={(s) => {
            setPitchSemitones(s);
            audioRef.current?.setPitchSemitones(s);
          }}
          onTempoChange={(t) => {
            setTempo(t);
            audioRef.current?.setTempo(t);
          }}
          onToggleMic={handleToggleMic}
          onSelectMic={async (id) => {
            setSelectedMicId(id);
            if (micActive) {
              await micRef.current?.start(audioRef.current!.getAudioContext()!, id);
            }
          }}
          onMicVolumeChange={(v) => {
            setMicVolume(v);
            micRef.current?.setVolume(v);
          }}
          onReverbChange={(v) => {
            setReverbAmount(v);
            micRef.current?.setReverb(v);
          }}
          onEchoChange={(v) => {
            setEchoAmount(v);
            micRef.current?.setEcho(v);
          }}
          onToggleMicMonitor={() => {
            const next = !micMonitor;
            setMicMonitor(next);
            micRef.current?.setMonitorEnabled(next);
          }}
          onTogglePitchOverlay={() => setShowPitchOverlay((v) => !v)}
          onToggleVideoBg={handleToggleVideoBg}
          onToggleVisualizer={() => setShowVisualizer((v) => !v)}
          onToggleFullscreen={() => window.aurasing.toggleFullscreen().then(setIsFullscreen)}
          onRunAiSeparation={handleRunAiSeparation}
          onToggleQueue={() => setQueueOpen((v) => !v)}
          onOpenPartyModal={() => setPartyModalOpen(true)}
        />

        {/* Drawers & Modals */}
        <QueueDrawer
          open={queueOpen}
          queue={queue}
          onClose={() => setQueueOpen(false)}
          onPlayNow={playQueueItem}
          onRemove={(id: string) => {
            const next = queue.filter((q) => q.queueId !== id);
            setQueue(next);
            window.aurasing.setPartyQueue(next);
          }}
          onMove={(index: number, direction: -1 | 1) => {
            const target = index + direction;
            if (target < 0 || target >= queue.length) return;
            const next = [...queue];
            const [moved] = next.splice(index, 1);
            next.splice(target, 0, moved);
            setQueue(next);
            window.aurasing.setPartyQueue(next);
          }}
        />

        <PartyModal
          open={partyModalOpen}
          partyState={partyState}
          onClose={() => setPartyModalOpen(false)}
        />

        <SettingsModal
          open={settingsOpen}
          updateStatus={updateStatus}
          ytDlpProgress={ytDlpProgress}
          onClose={() => setSettingsOpen(false)}
          onToast={showToast}
        />

        <LyricsEditorModal
          open={lyricsModalOpen}
          track={currentTrack}
          candidates={lyricCandidates}
          offsetSec={lyricOffsetSec}
          rawLyricsText={rawLyricsText}
          onClose={() => setLyricsModalOpen(false)}
          onOffsetChange={(next) => {
            setLyricOffsetSec(next);
            if (currentTrack) {
              window.aurasing.updateTrack(currentTrack.id, { lyricOffsetSec: next });
            }
          }}
          onSelectCandidate={async (cand) => {
            const text = cand.syncedLyrics || cand.plainLyrics || '';
            applyLyricsText(
              cand.syncedLyrics,
              cand.plainLyrics,
              currentTrack?.duration || cand.duration
            );
            if (currentTrack) {
              await window.aurasing.updateTrack(currentTrack.id, { customLyrics: text });
            }
          }}
          onSaveCustomLyrics={async (text, nextOffset) => {
            const isLrc = /\[\d{1,2}:\d{2}/.test(text);
            setLyricOffsetSec(nextOffset);
            applyLyricsText(isLrc ? text : null, isLrc ? null : text, currentTrack?.duration || 0);
            if (currentTrack) {
              await window.aurasing.updateTrack(currentTrack.id, {
                customLyrics: text,
                lyricOffsetSec: nextOffset,
              });
            }
          }}
        />

        <ScorecardModal
          open={scoreModalOpen}
          track={currentTrack}
          summary={scoreSummary}
          nextInQueue={queue[0] ?? null}
          onReplay={async () => {
            setScoreModalOpen(false);
            scorerRef.current.reset();
            audioRef.current?.seek(0);
            await audioRef.current?.play();
          }}
          onPlayNext={() => {
            setScoreModalOpen(false);
            if (queue[0]) playQueueItem(queue[0]);
          }}
          onClose={() => setScoreModalOpen(false)}
        />

        {/* AI Background Progress Pill */}
        {aiProgress && aiProgress.pct < 100 && (
          <div className="fixed right-5 top-12 z-40 w-60 rounded-xl border border-white/[0.1] bg-[#0b0b0e]/95 px-4 py-2.5 text-xs shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between gap-2 font-semibold text-white">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 animate-pulse text-white/80" />
                Separación IA
              </span>
              <span className="font-mono text-[11px]">{aiProgress.pct}%</span>
            </div>
            <div className="mt-1 truncate text-[11px] text-white/50">
              {aiProgress.message || 'Procesando pistas...'}
            </div>
            <div className="mt-2 h-[2px] overflow-hidden bg-white/10">
              <div
                className="h-full bg-white transition-all"
                style={{ width: `${aiProgress.pct}%` }}
              />
            </div>
          </div>
        )}

        <Toaster
          position="top-center"
          theme="dark"
          toastOptions={{
            className:
              '!bg-[#111114]/95 !border !border-white/10 !text-white !text-xs !font-medium !shadow-2xl !backdrop-blur-xl !rounded-full !px-4 !py-2',
          }}
        />

        {/* Global Drag & Drop Overlay */}
        {dragOver && (
          <div className="fixed inset-0 z-50 flex flex-col items-center justify-center border-2 border-dashed border-white/30 bg-black/80 backdrop-blur-md">
            <UploadCloud className="h-12 w-12 text-white/80" />
            <p className="mt-3 font-serif text-3xl italic text-white">
              Suelta aquí tu canción (MP3, WAV, MP4) o letra (.lrc)
            </p>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}

export default App;
