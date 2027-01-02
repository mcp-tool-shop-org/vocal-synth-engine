  // FS-009: authenticated fetch helpers + FCD-001: waveform rendering.
// Both modules are local to apps/cockpit/src/ and ship through the Vite bundle.
import { authFetch, audioBlobUrl, wsAuthProtocols, hasToken, getToken, setToken, clearToken, setOn401 } from './auth.js';
import { decodeAudioFromUrl, drawStaticWaveform, drawComparisonWaveforms, LiveScope } from './waveform.js';

  const DAEMON_URL = '';

  function escapeHtml(value: unknown): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Per-source blob URL cache for <audio> playback under auth.  When AUTH_TOKEN
  // is set the daemon's `requireAuth` middleware rejects <audio> requests
  // because the element cannot send Authorization headers.  We fetch the WAV
  // via authFetch (which CAN send headers) and hand <audio> a blob: URL
  // instead.  Cache by source URL so flipping back and forth between Play A
  // and Play B doesn't re-fetch every click.  Entries are evicted when the
  // user pins/renames/deletes or when the cockpit reloads.
  const audioBlobCache = new Map<string, string>();

  /**
   * Point an <audio> element at the given absolute URL, picking the cheapest
   * playback method given the auth state.  Returns a Promise that resolves
   * once .src is set (the caller can then call .play()).
   */
  async function setAudioSource(audio: HTMLAudioElement, url: string): Promise<void> {
    if (!hasToken()) {
      // No token = unauthenticated daemon = direct URL works.
      audio.src = url;
      return;
    }
    const cached = audioBlobCache.get(url);
    if (cached) { audio.src = cached; return; }
    const blob = await audioBlobUrl(url);
    if (blob) {
      audioBlobCache.set(url, blob);
      audio.src = blob;
    } else {
      // Fall back to direct URL even though it'll likely 401 — at least the
      // <audio> element surfaces "media error" instead of silently doing
      // nothing.  The on401 handler has already opened the API-Key panel.
      audio.src = url;
    }
  }

  // --- State ---
  interface CockpitNote {
    id: string;
    startSec: number;
    durationSec: number;
    midi: number;
    velocity: number;
    timbre?: string;
    portamentoSec?: number;
    breathiness?: number;
    vibrato?: { rateHz: number; depthCents: number; onsetSec: number };
  }
  interface CockpitScore {
    bpm: number;
    notes: CockpitNote[];
    lyrics?: { text: string; language?: string };
    [key: string]: unknown;
  }
  let score: CockpitScore = {
    bpm: 120,
    notes: [
      { id: "n1", startSec: 0.0, durationSec: 0.5, midi: 60, velocity: 0.8, timbre: "AH" },
      { id: "n2", startSec: 0.5, durationSec: 0.5, midi: 64, velocity: 0.8 },
      { id: "n3", startSec: 1.0, durationSec: 1.0, midi: 67, velocity: 0.8, vibrato: { rateHz: 5.5, depthCents: 50, onsetSec: 0.2 } }
    ]
  };
  let selectedNoteId: string | null = null;
  let currentWavUrl: string | null = null;
  let currentDaemonCommit = '';
  let serverPresets: any[] = [];
  let phonemeEvents: any[] = []; // PhonemeEvent[] from server

  // --- DOM Elements ---
  const statusBadge = document.getElementById('health-status')!;
  const scoreInput = document.getElementById('score-input') as HTMLTextAreaElement;
  
  // Transport
  const btnRenderPlay = document.getElementById('btn-render-play') as HTMLButtonElement;
  const btnRender = document.getElementById('btn-render') as HTMLButtonElement;
  const btnSaveRender = document.getElementById('btn-save-render') as HTMLButtonElement;
  const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
  const btnStop = document.getElementById('btn-stop') as HTMLButtonElement;
  const btnDownload = document.getElementById('btn-download') as HTMLButtonElement;
  const toggleLoop = document.getElementById('toggle-loop') as HTMLInputElement;
  const audioPlayer = document.getElementById('audio-player') as HTMLAudioElement;
  const statusStrip = document.getElementById('status-strip')!;
  
  // Config
  const inpPreset = document.getElementById('inp-preset') as HTMLSelectElement;
  const inpPolyphony = document.getElementById('inp-polyphony') as HTMLInputElement;
  const inpDeterminism = document.getElementById('inp-determinism') as HTMLSelectElement;
  const inpSeed = document.getElementById('inp-seed') as HTMLInputElement;
  const inpBpm = document.getElementById('inp-bpm') as HTMLInputElement;
  const inpDefaultTimbre = document.getElementById('inp-default-timbre') as HTMLSelectElement;

  // Piano Roll
  const prContainer = document.getElementById('pr-container')!;
  const prContent = document.getElementById('pr-content')!;

  // Lyrics & Phonemes
  const inpLyrics = document.getElementById('inp-lyrics') as HTMLInputElement;
  const btnPhonemize = document.getElementById('btn-phonemize') as HTMLButtonElement;
  const togglePhonemes = document.getElementById('toggle-phonemes') as HTMLInputElement;
  const phonemeLane = document.getElementById('phoneme-lane')!;
  
  // Inspector
  const noteInspector = document.getElementById('note-inspector')!;
  const inspTimbre = document.getElementById('insp-timbre') as HTMLSelectElement;
  const inspVel = document.getElementById('insp-vel') as HTMLInputElement;
  const inspPorta = document.getElementById('insp-porta') as HTMLInputElement;
  const inspBreath = document.getElementById('insp-breath') as HTMLInputElement;
  const inspVibToggle = document.getElementById('insp-vib-toggle') as HTMLInputElement;
  const inspVibRate = document.getElementById('insp-vib-rate') as HTMLInputElement;
  const inspVibDepth = document.getElementById('insp-vib-depth') as HTMLInputElement;
  const inspVibOnset = document.getElementById('insp-vib-onset') as HTMLInputElement;

  // Telemetry & Provenance
  const tileClicks = document.getElementById('tile-clicks')!;
  const tileRtf = document.getElementById('tile-rtf')!;
  const tilePeak = document.getElementById('tile-peak')!;
  const tileVoices = document.getElementById('tile-voices')!;
  const tileDuration = document.getElementById('tile-duration')!;
  const tileDurationSub = document.getElementById('tile-duration-sub')!;
  const telemetryOutput = document.getElementById('telemetry-output')!;
  const provCommit = document.getElementById('prov-commit')!;
  const provScore = document.getElementById('prov-score')!;
  const provWav = document.getElementById('prov-wav')!;
  const provConfig = document.getElementById('prov-config')!;
  const provenanceOutput = document.getElementById('provenance-output')!;

  // Banner
  const banner = document.getElementById('commit-mismatch-banner')!;
  const bannerText = document.getElementById('commit-mismatch-text')!;
  const btnBannerLoad = document.getElementById('btn-banner-load')!;
  const btnBannerRender = document.getElementById('btn-banner-render')!;
  const btnBannerDismiss = document.getElementById('btn-banner-dismiss')!;
  let pendingScoreToLoad: any = null;

  // Stage D polish — empty-state, budget snapshot, structured error envelope,
  // and SSE render-progress wiring.  See apps/cockpit/index.html for markup.
  const bankEmpty = document.getElementById('bank-empty')!;
  const bankBudget = document.getElementById('bank-budget')!;
  const bankBudgetUsed = document.getElementById('bank-budget-used')!;
  const bankBudgetFill = document.getElementById('bank-budget-fill')!;
  const renderProgress = document.getElementById('render-progress')!;
  const renderProgressBar = document.getElementById('render-progress-bar')!;
  const renderProgressLabel = document.getElementById('render-progress-label')!;
  const errorDisplay = document.getElementById('error-display')!;
  const errorDisplayCode = document.getElementById('error-display-code')!;
  const errorDisplayMessage = document.getElementById('error-display-message')!;
  const errorDisplayHint = document.getElementById('error-display-hint')!;
  const errorDisplayDismiss = document.getElementById('error-display-dismiss')!;
  let activeRenderEventSource: EventSource | null = null;

  // FS-009: API-key panel wiring.
  const btnAuthSettings = document.getElementById('btn-auth-settings') as HTMLButtonElement;
  const authStatusLabel = document.getElementById('auth-status-label')!;
  const authPanel = document.getElementById('auth-panel')!;
  const authTokenInput = document.getElementById('auth-token-input') as HTMLInputElement;
  const btnAuthSave = document.getElementById('btn-auth-save') as HTMLButtonElement;
  const btnAuthClear = document.getElementById('btn-auth-clear') as HTMLButtonElement;
  const btnAuthClose = document.getElementById('btn-auth-close') as HTMLButtonElement;
  const authPanelExplain = document.getElementById('auth-panel-explain')!;

  function refreshAuthBadge() {
    if (hasToken()) {
      authStatusLabel.textContent = 'logged in';
      btnAuthSettings.classList.add('has-token');
      btnAuthSettings.title = 'API key set — click to change';
    } else {
      authStatusLabel.textContent = 'No key';
      btnAuthSettings.classList.remove('has-token');
      btnAuthSettings.title = 'Set API key (required when daemon AUTH_TOKEN is configured)';
    }
  }

  function openAuthPanel(reason?: '401' | 'manual') {
    authPanel.style.display = 'block';
    authTokenInput.value = getToken();
    setTimeout(() => authTokenInput.focus(), 0);
    if (reason === '401') {
      authPanelExplain.innerHTML =
        '<strong style="color:var(--error);">Unauthorized.</strong> ' +
        "The daemon requires a bearer token but the cockpit didn't have one (or it was wrong). " +
        'Paste the AUTH_TOKEN value from the server\'s environment below and click Save.';
    } else {
      authPanelExplain.innerHTML =
        "The daemon may require a bearer token (when AUTH_TOKEN is set server-side). " +
        "The key is stored in your browser's localStorage and sent as " +
        '<code>Authorization: Bearer …</code> on every API call.';
    }
  }

  btnAuthSettings.addEventListener('click', () => {
    if (authPanel.style.display === 'block') authPanel.style.display = 'none';
    else openAuthPanel('manual');
  });
  btnAuthClose.addEventListener('click', () => { authPanel.style.display = 'none'; });
  btnAuthSave.addEventListener('click', () => {
    setToken(authTokenInput.value);
    refreshAuthBadge();
    audioBlobCache.clear(); // stale cache for the old token
    authPanel.style.display = 'none';
    showToast(hasToken() ? 'API key saved' : 'API key cleared');
    // Retry the things most likely to have failed under the old token.
    checkHealth();
    loadBank();
    loadPresets();
  });
  btnAuthClear.addEventListener('click', () => {
    clearToken();
    authTokenInput.value = '';
    refreshAuthBadge();
    audioBlobCache.clear();
    showToast('API key cleared');
  });
  // Open the panel automatically when ANY authFetch sees a 401.
  setOn401((url) => {
    console.warn(`[auth] 401 from ${url} — opening API-key panel`);
    openAuthPanel('401');
  });
  refreshAuthBadge();

  // FCD-001: render-waveform DOM + draw helper.
  const waveformRow = document.getElementById('waveform-row')!;
  const renderWaveformCanvas = document.getElementById('render-waveform') as HTMLCanvasElement;
  const waveformMeta = document.getElementById('waveform-meta')!;
  let lastRenderBuffer: AudioBuffer | null = null;

  async function drawRenderWaveform(url: string, durationSec?: number): Promise<void> {
    waveformRow.style.display = 'block';
    waveformMeta.textContent = 'Decoding…';
    // Match canvas backing to its rendered CSS width so peak buckets stay sharp.
    const rect = renderWaveformCanvas.getBoundingClientRect();
    renderWaveformCanvas.width = Math.max(200, Math.floor(rect.width));
    renderWaveformCanvas.height = 80;
    const buf = await decodeAudioFromUrl(url, authFetch);
    if (!buf) {
      waveformMeta.textContent = 'Waveform unavailable';
      const g = renderWaveformCanvas.getContext('2d');
      if (g) g.clearRect(0, 0, renderWaveformCanvas.width, renderWaveformCanvas.height);
      return;
    }
    lastRenderBuffer = buf;
    drawStaticWaveform(renderWaveformCanvas, buf, { color: '#4a90e2', axisColor: '#333' });
    const sr = buf.sampleRate;
    const d = durationSec ?? buf.duration;
    waveformMeta.textContent = `${buf.numberOfChannels}ch · ${sr}Hz · ${d.toFixed(2)}s · ${buf.length.toLocaleString()} samples`;
  }

  // FCD-001: LiveScope tied to the live worklet output (set up on connect).
  const liveScopeRow = document.getElementById('live-scope-row')!;
  const liveScopeCanvas = document.getElementById('live-scope') as HTMLCanvasElement;
  let liveScope: LiveScope | null = null;

  errorDisplayDismiss.addEventListener('click', () => {
    errorDisplay.style.display = 'none';
  });

  /**
   * Render the structured error envelope { code, message, hint, requestId }
   * inline below the transport — replaces the old alert() which lost the hint.
   */
  function showStructuredError(err: { code?: string; message?: string; hint?: string }) {
    errorDisplayCode.textContent = err.code || 'ERROR';
    errorDisplayMessage.textContent = err.message || 'Unknown error';
    if (err.hint) {
      errorDisplayHint.textContent = err.hint;
      errorDisplayHint.style.display = 'block';
    } else {
      errorDisplayHint.style.display = 'none';
    }
    errorDisplay.style.display = 'block';
  }

  function clearStructuredError() {
    errorDisplay.style.display = 'none';
  }

  /** Format bytes as MB with one decimal — for the budget display. */
  function fmtMB(bytes: number): string {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  /**
   * Render the SSE-driven progress bar.  fraction is 0..1, label is the
   * machine-readable phase ("Queued", "Rendering 42%", "Done"). Pass
   * `indeterminate=true` for the queued / unknown-position state.
   */
  function setRenderProgress(opts: { fraction?: number; label?: string; show?: boolean; indeterminate?: boolean }) {
    if (opts.show === false) {
      renderProgress.style.display = 'none';
      renderProgress.classList.remove('indeterminate');
      renderProgressBar.style.width = '0%';
      renderProgress.setAttribute('aria-valuenow', '0');
      return;
    }
    renderProgress.style.display = 'block';
    if (opts.indeterminate) {
      renderProgress.classList.add('indeterminate');
      renderProgressBar.style.width = '30%';
    } else {
      renderProgress.classList.remove('indeterminate');
      const pct = Math.max(0, Math.min(1, opts.fraction ?? 0)) * 100;
      renderProgressBar.style.width = `${pct.toFixed(1)}%`;
      renderProgress.setAttribute('aria-valuenow', String(Math.round(pct)));
    }
    if (opts.label) renderProgressLabel.textContent = opts.label;
  }

  /**
   * Subscribe to /api/render/events?jobId=… and translate the stream into
   * the visual progress bar.  Returns the EventSource so callers can close
   * it; we also auto-close on done/failed/cancelled per the server contract.
   */
  function subscribeRenderProgress(jobId: string): EventSource | null {
    // Tear down any prior subscription so we never leak SSE handles.
    if (activeRenderEventSource) {
      activeRenderEventSource.close();
      activeRenderEventSource = null;
    }
    // FS-009: native EventSource cannot send custom headers, so when the
    // server requires AUTH_TOKEN the SSE stream is unreachable from a stock
    // browser.  Skip the progress stream in that case — the HTTP render call
    // still returns the final result; only the live progress bar is missing.
    if (hasToken()) {
      setRenderProgress({ show: true, indeterminate: true, label: 'Rendering…' });
      return null;
    }
    const url = `${DAEMON_URL}/api/render/events?jobId=${encodeURIComponent(jobId)}`;
    const es = new EventSource(url);
    activeRenderEventSource = es;
    setRenderProgress({ show: true, indeterminate: true, label: 'Queued…' });

    es.addEventListener('queued', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        const pos = data.position ?? 0;
        setRenderProgress({ show: true, indeterminate: true, label: pos > 0 ? `Queued (#${pos + 1})` : 'Queued…' });
      } catch {}
    });
    es.addEventListener('started', () => {
      setRenderProgress({ show: true, indeterminate: true, label: 'Rendering…' });
    });
    es.addEventListener('progress', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        const f = data.progress?.fraction ?? 0;
        setRenderProgress({ show: true, fraction: f, label: `Rendering ${Math.round(f * 100)}%` });
      } catch {}
    });
    const finish = (label: string) => {
      setRenderProgress({ show: true, fraction: 1, label });
      setTimeout(() => setRenderProgress({ show: false }), 800);
      es.close();
      if (activeRenderEventSource === es) activeRenderEventSource = null;
    };
    es.addEventListener('done', () => finish('Done'));
    es.addEventListener('failed', () => finish('Failed'));
    es.addEventListener('cancelled', () => finish('Cancelled'));
    es.onerror = () => {
      // SSE connection lost mid-render.  Hide quietly — the HTTP response
      // path will surface the real error (or the result) when it arrives.
      es.close();
      if (activeRenderEventSource === es) activeRenderEventSource = null;
      setRenderProgress({ show: false });
    };
    return es;
  }

  btnBannerDismiss.addEventListener('click', () => banner.style.display = 'none');
  btnBannerLoad.addEventListener('click', () => {
    if (pendingScoreToLoad) {
      score = pendingScoreToLoad;
      updateUI();
      showToast('Score loaded');
      pendingScoreToLoad = null;
    }
    banner.style.display = 'none';
  });
  btnBannerRender.addEventListener('click', async () => {
    if (pendingScoreToLoad) {
      score = pendingScoreToLoad;
      updateUI();
      pendingScoreToLoad = null;
      await doRender();
    }
    banner.style.display = 'none';
  });

  // Bank
  const bankList = document.getElementById('bank-list')!;
  const toastContainer = document.getElementById('toast-container')!;
  const btnCompare = document.getElementById('btn-compare') as HTMLButtonElement;
  const compareModal = document.getElementById('compare-modal')!;
  const btnCloseCompare = document.getElementById('btn-close-compare')!;
  const compareGrid = document.getElementById('compare-grid')!;
  let selectedForCompare: string[] = [];

  let compareTriggerEl: HTMLElement | null = null;

  function closeCompareModal() {
    compareModal.style.display = 'none';
    if (compareTriggerEl) {
      compareTriggerEl.focus();
      compareTriggerEl = null;
    }
  }

  btnCloseCompare.addEventListener('click', closeCompareModal);
  compareModal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeCompareModal();
      return;
    }
    if (e.key === 'Tab') {
      const focusables = Array.from(
        compareModal.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  // --- Toasts ---
  function showToast(msg: string) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  // --- Piano Roll Logic ---
  let timeScale = 100; // px per sec
  const pitchScale = 24; // px per semitone (>= 24px WCAG 2.2 SC 2.5.8 target size)
  const minMidi = 36; // C2
  const maxMidi = 84; // C6
  const numKeys = maxMidi - minMidi + 1;

  function updateUI() {
    renderPianoRoll();
    renderPhonemes();
    updateInspector();
    syncLyricsToScore();
    scoreInput.value = JSON.stringify(score, null, 2);
  }

  /** Sync lyrics input field from score state */
  function syncLyricsToScore() {
    if (score.lyrics?.text && !inpLyrics.value) {
      inpLyrics.value = score.lyrics.text;
    }
  }

  function renderPianoRoll() {
    prContent.innerHTML = '';

    let maxSec = 10;
    score.notes.forEach(n => {
      if (n.startSec + n.durationSec > maxSec) maxSec = n.startSec + n.durationSec;
    });
    const totalWidth = (maxSec + 2) * timeScale;
    prContent.style.width = `${totalWidth}px`;
    prContent.style.height = `${numKeys * pitchScale}px`;

    // Sync phoneme lane width to piano roll content
    phonemeLane.style.width = `${totalWidth}px`;

    for (let i = 0; i <= numKeys; i++) {
      const midi = maxMidi - i;
      if (midi % 12 === 0) {
        const line = document.createElement('div');
        line.className = 'pr-grid-line-h c-note';
        line.style.top = `${i * pitchScale}px`;
        prContent.appendChild(line);
      }
    }

    score.notes.forEach(note => {
      const el = document.createElement('div');
      const isSelected = note.id === selectedNoteId;
      el.className = `pr-note ${isSelected ? 'selected' : ''}`;
      el.style.left = `${note.startSec * timeScale}px`;
      el.style.width = `${Math.max(24, note.durationSec * timeScale)}px`;
      el.style.top = `${(maxMidi - note.midi) * pitchScale}px`;
      el.style.height = `${pitchScale}px`;
      el.dataset.id = note.id;
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-pressed', String(isSelected));
      el.setAttribute(
        'aria-label',
        `Note ${midiNoteName(note.midi)}, start ${note.startSec.toFixed(1)}s, duration ${note.durationSec.toFixed(1)}s. Arrow keys move, Shift+Arrow resizes, Delete removes.`,
      );
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectedNoteId = note.id;
          updateUI();
          (prContent.querySelector(`.pr-note[data-id="${note.id}"]`) as HTMLElement | null)?.focus();
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          selectedNoteId = note.id;
          const delta = e.key === 'ArrowRight' ? 0.1 : -0.1;
          if (e.shiftKey) {
            note.durationSec = Math.max(0.1, Math.round((note.durationSec + delta) * 10) / 10);
          } else {
            note.startSec = Math.max(0, Math.round((note.startSec + delta) * 10) / 10);
          }
          updateUI();
          (prContent.querySelector(`.pr-note[data-id="${note.id}"]`) as HTMLElement | null)?.focus();
          return;
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          selectedNoteId = note.id;
          const step = e.key === 'ArrowUp' ? 1 : -1;
          note.midi = Math.max(minMidi, Math.min(maxMidi, note.midi + step));
          updateUI();
          (prContent.querySelector(`.pr-note[data-id="${note.id}"]`) as HTMLElement | null)?.focus();
          return;
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          score.notes = score.notes.filter(n => n.id !== note.id);
          selectedNoteId = null;
          updateUI();
        }
      });

      const handle = document.createElement('div');
      handle.className = 'pr-resize-handle';
      handle.setAttribute('aria-hidden', 'true');
      el.appendChild(handle);

      prContent.appendChild(el);
    });
  }

  // --- Phoneme Overlay ---
  function renderPhonemes() {
    phonemeLane.innerHTML = '';
    if (!togglePhonemes.checked || phonemeEvents.length === 0) return;

    for (const ev of phonemeEvents) {
      const el = document.createElement('div');
      el.className = `ph-block ${ev.kind}`;
      el.style.left = `${ev.tSec * timeScale}px`;
      el.style.width = `${Math.max(2, ev.durSec * timeScale)}px`;
      el.textContent = ev.phoneme;
      if (ev.timbreHint) el.title = `${ev.phoneme} [${ev.kind}] timbre=${ev.timbreHint}`;
      else if (ev.strength !== undefined) el.title = `${ev.phoneme} [${ev.kind}] str=${ev.strength}`;
      else el.title = `${ev.phoneme} [${ev.kind}]`;
      phonemeLane.appendChild(el);
    }
  }

  /** Call server to phonemize lyrics text against current notes */
  async function doPhonemize() {
    const text = inpLyrics.value.trim();
    if (!text) {
      phonemeEvents = [];
      delete (score as any).lyrics;
      renderPhonemes();
      return;
    }

    btnPhonemize.disabled = true;
    btnPhonemize.textContent = '...';

    try {
      const res = await authFetch(`${DAEMON_URL}/api/phonemize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, notes: score.notes }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Phonemize failed');
      }

      const data = await res.json();
      phonemeEvents = data.events || [];
      (score as any).lyrics = { text };

      if (data.warnings?.length) {
        for (const w of data.warnings) showToast(w);
      }

      renderPhonemes();
      scoreInput.value = JSON.stringify(score, null, 2);
    } catch (e: any) {
      showToast(`Phonemize error: ${e.message}`);
    } finally {
      btnPhonemize.disabled = false;
      btnPhonemize.textContent = 'Generate Phonemes';
    }
  }

  btnPhonemize.addEventListener('click', doPhonemize);
  togglePhonemes.addEventListener('change', renderPhonemes);
  inpLyrics.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doPhonemize();
  });

  // Scroll-sync: phoneme lane scrolls with piano roll
  prContainer.addEventListener('scroll', () => {
    phonemeLane.style.transform = `translateX(-${prContainer.scrollLeft}px)`;
  });

  let dragState: any = null;

  prContent.addEventListener('mousedown', (e) => {
    const target = e.target as HTMLElement;
    const noteEl = target.closest('.pr-note') as HTMLElement;
    
    if (noteEl) {
      const id = noteEl.dataset.id!;
      selectedNoteId = id;
      const note = score.notes.find(n => n.id === id)!;
      
      if (target.classList.contains('pr-resize-handle')) {
        dragState = { type: 'resize', note, startX: e.clientX, startDur: note.durationSec };
      } else {
        dragState = { type: 'move', note, startX: e.clientX, startY: e.clientY, startSec: note.startSec, startMidi: note.midi };
      }
      e.stopPropagation();
    } else {
      const rect = prContent.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      const startSec = Math.max(0, Math.round((x / timeScale) * 10) / 10);
      const midi = Math.max(minMidi, Math.min(maxMidi, maxMidi - Math.floor(y / pitchScale)));
      
      const newNote = {
        id: 'n' + Date.now(),
        startSec,
        durationSec: 0.5,
        midi,
        velocity: 0.8
      };
      score.notes.push(newNote);
      selectedNoteId = newNote.id;
    }
    updateUI();
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragState) return;
    
    if (dragState.type === 'move') {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      
      let newSec = dragState.startSec + (dx / timeScale);
      newSec = Math.max(0, Math.round(newSec * 10) / 10);
      
      let newMidi = dragState.startMidi - Math.round(dy / pitchScale);
      newMidi = Math.max(minMidi, Math.min(maxMidi, newMidi));
      
      dragState.note.startSec = newSec;
      dragState.note.midi = newMidi;
      renderPianoRoll();
    } else if (dragState.type === 'resize') {
      const dx = e.clientX - dragState.startX;
      let newDur = dragState.startDur + (dx / timeScale);
      newDur = Math.max(0.1, Math.round(newDur * 10) / 10);
      dragState.note.durationSec = newDur;
      renderPianoRoll();
    }
  });

  window.addEventListener('mouseup', () => {
    if (dragState) {
      dragState = null;
      updateUI();
    }
  });

  window.addEventListener('keydown', (e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNoteId) {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      score.notes = score.notes.filter(n => n.id !== selectedNoteId);
      selectedNoteId = null;
      updateUI();
    }
  });

  prContainer.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const zoom = e.deltaY > 0 ? 0.9 : 1.1;
      timeScale = Math.max(20, Math.min(300, timeScale * zoom));
      renderPianoRoll();
    }
  }, { passive: false });

  // --- Inspector Logic ---
  function updateInspector() {
    const note = score.notes.find(n => n.id === selectedNoteId);
    if (!note) {
      noteInspector.style.display = 'none';
      return;
    }
    noteInspector.style.display = 'block';
    
    inspTimbre.value = note.timbre || '';
    inspVel.value = (note.velocity ?? 0.8).toString();
    inspPorta.value = (note.portamentoSec ?? 0).toString();
    inspBreath.value = (note.breathiness ?? 0).toString();
    
    if (note.vibrato) {
      inspVibToggle.checked = true;
      inspVibRate.value = (note.vibrato.rateHz ?? 5.5).toString();
      inspVibDepth.value = (note.vibrato.depthCents ?? 50).toString();
      inspVibOnset.value = (note.vibrato.onsetSec ?? 0.2).toString();
    } else {
      inspVibToggle.checked = false;
    }
  }

  function applyInspectorChanges() {
    if (!selectedNoteId) return;
    const note = score.notes.find(n => n.id === selectedNoteId);
    if (!note) return;

    if (inspTimbre.value) note.timbre = inspTimbre.value;
    else delete note.timbre;
    
    note.velocity = parseFloat(inspVel.value);
    
    const porta = parseFloat(inspPorta.value);
    if (porta > 0) note.portamentoSec = porta;
    else delete note.portamentoSec;

    const breath = parseFloat(inspBreath.value);
    if (breath > 0) note.breathiness = breath;
    else delete note.breathiness;

    if (inspVibToggle.checked) {
      note.vibrato = {
        rateHz: parseFloat(inspVibRate.value),
        depthCents: parseFloat(inspVibDepth.value),
        onsetSec: parseFloat(inspVibOnset.value)
      };
    } else {
      delete note.vibrato;
    }
    
    updateUI();
  }

  [inspTimbre, inspVel, inspPorta, inspBreath, inspVibToggle, inspVibRate, inspVibDepth, inspVibOnset].forEach(el => {
    el.addEventListener('input', applyInspectorChanges);
  });

  scoreInput.addEventListener('input', () => {
    try {
      score = JSON.parse(scoreInput.value);
      updateUI();
    } catch (e) {}
  });

  // --- Render Bank Logic ---
  async function loadBank() {
    try {
      const res = await authFetch(`${DAEMON_URL}/api/renders`);
      const data = await res.json();
      const renders = data.renders || [];

      // SB-002 humanization — surface the budget snapshot if the server
      // returned one (recent server builds always do).  Tint the fill bar
      // amber > 70% and red > 90%.
      if (data.budget && typeof data.budget.usedBytes === 'number') {
        const used = data.budget.usedBytes;
        const total = data.budget.storeBudgetBytes ?? 0;
        const frac = data.budget.utilizationFraction ?? 0;
        bankBudgetUsed.textContent = total > 0
          ? `${fmtMB(used)} / ${fmtMB(total)}`
          : fmtMB(used);
        bankBudgetFill.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
        bankBudgetFill.classList.toggle('warn', frac >= 0.7 && frac < 0.9);
        bankBudgetFill.classList.toggle('error', frac >= 0.9);
        bankBudget.style.display = 'block';
      } else {
        bankBudget.style.display = 'none';
      }

      // Empty-state. The server always synthesizes a "last" placeholder when
      // a render exists in the buffer, so "no real renders" is anything where
      // the list is empty OR contains only the unwritten placeholder.
      const realRenders = renders.filter(
        (r: any) => r.id !== 'last' || (r.durationSec ?? 0) > 0,
      );
      if (realRenders.length === 0) {
        bankEmpty.style.display = 'flex';
      } else {
        bankEmpty.style.display = 'none';
      }

      bankList.innerHTML = '';
      renders.forEach((r: any) => {
        const el = document.createElement('div');
        el.className = 'bank-item';
        if (r.id === 'last') el.style.borderLeft = '3px solid var(--accent)';
        
        const dur = r.durationSec?.toFixed(2) || '0.00';
        const commit = escapeHtml(r.commit?.substring(0,7) || 'unknown');
        const safeId = escapeHtml(r.id);
        const safeName = escapeHtml(r.name);
        const pinIcon = r.pinned ? '⭐' : '☆';
        const isChecked = selectedForCompare.includes(r.id) ? 'checked' : '';
        
        const nameInput = r.id === 'last' 
          ? `<span class="bank-item-name" style="display:inline-block; padding:2px 0;">${safeName}</span>`
          : `<input type="text" class="bank-item-name" value="${safeName}" data-id="${safeId}" aria-label="Rename render ${safeName}">`;

        const pinBtn = r.id === 'last' ? '' : `<button type="button" class="btn-bank-pin" data-id="${safeId}" data-pinned="${r.pinned ? 'true' : 'false'}" aria-label="${r.pinned ? 'Unpin' : 'Pin'} render ${safeName}" aria-pressed="${r.pinned ? 'true' : 'false'}" style="background:none;border:none;cursor:pointer;padding:0 0.5rem 0 0;min-width:24px;min-height:24px;">${pinIcon}</button>`;
        const delBtn = r.id === 'last' ? '' : `<button type="button" class="btn-bank-del" data-id="${safeId}" aria-label="Delete render ${safeName}">🗑</button>`;

        el.innerHTML = `
          <div class="bank-item-header">
            <input type="checkbox" class="bank-item-compare" data-id="${safeId}" ${isChecked} aria-label="Select render ${safeName} for compare" style="margin-right: 0.5rem;">
            ${pinBtn}
            ${nameInput}
          </div>
          <div class="bank-item-meta">
            <span>⏱ ${dur}s</span>
            <span class="hash">${commit}</span>
          </div>
          <div class="bank-item-actions">
            <button type="button" class="btn-bank-play" data-id="${safeId}" aria-label="Play render ${safeName}">▶ Play</button>
            <button type="button" class="btn-bank-load" data-id="${safeId}" data-commit="${commit}" aria-label="Load score from ${safeName}">Load Score</button>
            ${delBtn}
          </div>
        `;
        bankList.appendChild(el);
      });

      // Bind events
      document.querySelectorAll('.bank-item-compare').forEach(cb => {
        cb.addEventListener('change', (e) => {
          const target = e.target as HTMLInputElement;
          const id = target.dataset.id!;
          if (target.checked) {
            if (selectedForCompare.length >= 2) {
              target.checked = false;
              showToast('Max 2 renders for compare');
              return;
            }
            selectedForCompare.push(id);
          } else {
            selectedForCompare = selectedForCompare.filter(x => x !== id);
          }
          btnCompare.textContent = `Compare (${selectedForCompare.length}/2)`;
          btnCompare.disabled = selectedForCompare.length !== 2;
        });
      });

      document.querySelectorAll('.btn-bank-pin').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const target = e.currentTarget as HTMLElement;
          const id = target.dataset.id;
          const pinned = target.dataset.pinned !== 'true';
          await authFetch(`${DAEMON_URL}/api/renders/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pinned })
          });
          loadBank();
        });
      });

      document.querySelectorAll('input.bank-item-name').forEach(inp => {
        inp.addEventListener('change', async (e) => {
          const target = e.target as HTMLInputElement;
          await authFetch(`${DAEMON_URL}/api/renders/${target.dataset.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: target.value })
          });
          showToast('Renamed render');
        });
      });

      document.querySelectorAll('.btn-bank-play').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const id = (e.target as HTMLElement).dataset.id;
          await setAudioSource(audioPlayer, `${DAEMON_URL}/api/renders/${id}/audio.wav`);
          audioPlayer.play();
        });
      });

      document.querySelectorAll('.btn-bank-load').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const target = e.target as HTMLElement;
          const id = target.dataset.id;
          const commit = target.dataset.commit;
          
          const res = await authFetch(`${DAEMON_URL}/api/renders/${id}/score`);
          if (res.ok) {
            const loadedScore = await res.json();
            if (commit && currentDaemonCommit && commit !== currentDaemonCommit.substring(0,7)) {
              bannerText.textContent = `This render was created on commit ${commit}; you are on commit ${currentDaemonCommit.substring(0,7)}.`;
              banner.style.display = 'flex';
              pendingScoreToLoad = loadedScore;
            } else {
              score = loadedScore;
              updateUI();
              showToast('Score loaded');
            }
          }
        });
      });

      document.querySelectorAll('.btn-bank-del').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const id = (e.target as HTMLElement).dataset.id;
          await authFetch(`${DAEMON_URL}/api/renders/${id}`, { method: 'DELETE' });
          selectedForCompare = selectedForCompare.filter(x => x !== id);
          btnCompare.textContent = `Compare (${selectedForCompare.length}/2)`;
          btnCompare.disabled = selectedForCompare.length !== 2;
          loadBank();
        });
      });

    } catch (e) {
      console.error('Failed to load bank', e);
    }
  }

  btnCompare.addEventListener('click', async () => {
    if (selectedForCompare.length !== 2) return;
    
    try {
      const [res1, res2] = await Promise.all([
        authFetch(`${DAEMON_URL}/api/renders/${selectedForCompare[0]}/meta`),
        authFetch(`${DAEMON_URL}/api/renders/${selectedForCompare[1]}/meta`)
      ]);
      
      const m1 = await res1.json();
      const m2 = await res2.json();
      
      // We need telemetry from the meta. Wait, is telemetry saved in meta?
      // Let's fetch telemetry.json
      const [t1Res, t2Res] = await Promise.all([
        authFetch(`${DAEMON_URL}/api/renders/${selectedForCompare[0]}/telemetry`),
        authFetch(`${DAEMON_URL}/api/renders/${selectedForCompare[1]}/telemetry`)
      ]);
      
      const t1 = t1Res.ok ? await t1Res.json() : {};
      const t2 = t2Res.ok ? await t2Res.json() : {};

      compareGrid.innerHTML = `
        <div class="compare-col">
          <h3>${escapeHtml(m1.name)}</h3>
          <div class="compare-stat"><span>Duration</span> <span>${m1.durationSec?.toFixed(2)}s</span></div>
          <div class="compare-stat"><span>Peak dBFS</span> <span>${t1.peakDbfs !== undefined ? t1.peakDbfs.toFixed(1) : '--'} dB</span></div>
          <div class="compare-stat"><span>Max Δ (Clicks)</span> <span>${t1.maxAbsDelta?.toFixed(4) || '--'}</span></div>
          <div class="compare-stat"><span>Max Voices</span> <span>${t1.voicesMax || '--'}</span></div>
          <div class="compare-stat"><span>Commit</span> <span class="hash">${escapeHtml(m1.commit)}</span></div>
          <button class="btn-bank-play" data-id="${escapeHtml(m1.id)}" style="margin-top: 1rem;">▶ Play A</button>
        </div>
        <div class="compare-col">
          <h3>${escapeHtml(m2.name)}</h3>
          <div class="compare-stat"><span>Duration</span> <span>${m2.durationSec?.toFixed(2)}s</span></div>
          <div class="compare-stat"><span>Peak dBFS</span> <span>${t2.peakDbfs !== undefined ? t2.peakDbfs.toFixed(1) : '--'} dB</span></div>
          <div class="compare-stat"><span>Max Δ (Clicks)</span> <span>${t2.maxAbsDelta?.toFixed(4) || '--'}</span></div>
          <div class="compare-stat"><span>Max Voices</span> <span>${t2.voicesMax || '--'}</span></div>
          <div class="compare-stat"><span>Commit</span> <span class="hash">${escapeHtml(m2.commit)}</span></div>
          <button class="btn-bank-play" data-id="${escapeHtml(m2.id)}" style="margin-top: 1rem;">▶ Play B</button>
        </div>
        <div style="grid-column: 1 / -1;">
          <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.25rem;">Waveform — A (blue) above, B (amber) below</div>
          <canvas class="compare-waveform" id="compare-waveform" width="800" height="120"></canvas>
        </div>
      `;

      compareGrid.querySelectorAll('.btn-bank-play').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const id = (e.target as HTMLElement).dataset.id;
          await setAudioSource(audioPlayer, `${DAEMON_URL}/api/renders/${id}/audio.wav`);
          audioPlayer.play();
        });
      });

      compareTriggerEl = document.activeElement as HTMLElement | null;
      compareModal.style.display = 'flex';
      (btnCloseCompare as HTMLElement).focus();

      // FCD-001: stacked A/B waveforms — fire after modal is visible so the
      // canvas has measured layout.
      const cwc = document.getElementById('compare-waveform') as HTMLCanvasElement | null;
      if (cwc) {
        const rect = cwc.getBoundingClientRect();
        cwc.width = Math.max(400, Math.floor(rect.width));
        cwc.height = 120;
        const [bufA, bufB] = await Promise.all([
          decodeAudioFromUrl(`${DAEMON_URL}/api/renders/${m1.id}/audio.wav`, authFetch),
          decodeAudioFromUrl(`${DAEMON_URL}/api/renders/${m2.id}/audio.wav`, authFetch),
        ]);
        if (bufA && bufB) {
          drawComparisonWaveforms(cwc, bufA, bufB);
        }
      }
    } catch (e) {
      console.error('Compare failed', e);
      showToast('Failed to load compare data');
    }
  });

  // --- Daemon Communication ---
  async function checkHealth() {
    try {
      // Health endpoint is intentionally open (S-018) — no token needed.
      // We still use authFetch so a stored token is sent if present, which
      // means the daemon log shows the same caller on health + render.
      const res = await authFetch(`${DAEMON_URL}/api/health`);
      if (res.ok) {
        const data = await res.json();
        // S-018: /api/health is now minimal (version + uptime); commit is no
        // longer exposed to unauthenticated callers.  Render whichever fields
        // are present rather than crashing on undefined.substring().
        currentDaemonCommit = typeof data.commit === 'string' ? data.commit : '';
        const versionLabel = data.engineVersion ?? data.version ?? 'dev';
        const commitFragment = currentDaemonCommit
          ? ` | ${currentDaemonCommit.substring(0, 7)}`
          : '';
        statusBadge.textContent = `Daemon OK (v${versionLabel}${commitFragment})`;
        statusBadge.className = 'status-badge ok';
      } else throw new Error();
    } catch (e) {
      statusBadge.textContent = 'Daemon Offline';
      statusBadge.className = 'status-badge error';
    }
  }
  checkHealth();
  setInterval(checkHealth, 5000);

  async function doRender() {
    btnRender.disabled = true;
    btnRenderPlay.disabled = true;
    statusStrip.textContent = 'Rendering...';
    clearStructuredError();

    score.bpm = parseInt(inpBpm.value, 10);

    const config = {
      presetId: inpPreset.value,
      maxPolyphony: parseInt(inpPolyphony.value, 10),
      deterministic: inpDeterminism.value,
      rngSeed: parseInt(inpSeed.value, 10),
      defaultTimbre: inpDefaultTimbre.value
    };

    const res = await authFetch(`${DAEMON_URL}/api/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ score, config })
    });

    // SB-001 humanization — subscribe to the SSE progress stream as soon as
    // we know the jobId.  Server emits the X-Render-Job-Id header before
    // the body is buffered, so we can light up the progress bar within ms.
    const jobId = res.headers.get('X-Render-Job-Id');
    if (jobId && res.ok) {
      subscribeRenderProgress(jobId);
    }

    if (!res.ok) {
      let err: { code?: string; message?: string; hint?: string; error?: string; available?: string[]; presetId?: string } = {};
      try { err = await res.json(); } catch {}

      // Server-side error envelope: { ok:false, code, message, hint, requestId }
      // Show inline (with hint) instead of alert() — that's the Stage D fix.
      if (err.code === 'PRESET_NOT_FOUND') {
        showStructuredError({
          code: 'PRESET_NOT_FOUND',
          message: `Preset '${err.presetId}' not found on server.`,
          hint: err.hint || `Available: ${err.available?.join(', ') || '(none)'}`,
        });
        throw new Error(`Preset '${err.presetId}' not found on server.`);
      }
      if (err.code === 'ASSET_NOT_FOUND') {
        showStructuredError({
          code: 'ASSET_NOT_FOUND',
          message: err.message || 'Preset asset missing on server.',
          hint: err.hint || 'Verify all preset files are present on the daemon.',
        });
        throw new Error(err.message || 'Asset not found');
      }
      showStructuredError({
        code: err.code,
        message: err.message || err.error || `Render failed (HTTP ${res.status})`,
        hint: err.hint,
      });
      throw new Error(err.message || err.error || 'Render failed');
    }
    
    const data = await res.json();
    
    // Telemetry
    const maxDelta = data.telemetry.maxAbsDelta || 0;
    tileClicks.querySelector('.value')!.textContent = maxDelta.toFixed(4);
    tileClicks.className = `tile ${maxDelta > 0.25 ? 'error' : (maxDelta > 0.15 ? 'warn' : 'ok')}`;
    
    const rtf = data.telemetry.rtf || 0;
    tileRtf.querySelector('.value')!.textContent = rtf > 0 ? rtf.toFixed(3) : '--';
    
    const peakDbfs = data.telemetry.peakDbfs ?? -Infinity;
    tilePeak.querySelector('.value')!.textContent = peakDbfs === -Infinity ? '-∞' : `${peakDbfs.toFixed(1)} dB`;
    tilePeak.className = `tile ${peakDbfs > -0.1 ? 'error' : (peakDbfs > -3 ? 'warn' : 'ok')}`;

    const voicesMax = data.telemetry.voicesMax || 0;
    tileVoices.querySelector('.value')!.textContent = voicesMax.toString();
    tileVoices.className = `tile ${voicesMax > config.maxPolyphony ? 'error' : (voicesMax === config.maxPolyphony ? 'warn' : 'ok')}`;

    const dur = data.telemetry.durationSec || 0;
    const notesEndSec = data.telemetry.notesEndSec || 0;
    const tail = data.telemetry.tailSec || 0;
    tileDuration.querySelector('.value')!.textContent = `${dur.toFixed(2)}s`;
    tileDurationSub.textContent = `(notes ${notesEndSec.toFixed(2)}s + tail ${tail.toFixed(2)}s)`;
    
    telemetryOutput.textContent = JSON.stringify(data.telemetry, null, 2);
    
    // Provenance
    provCommit.textContent = data.provenance.commit.substring(0, 7);
    provScore.textContent = data.provenance.scoreHash.substring(0, 8);
    provWav.textContent = data.provenance.wavHash.substring(0, 8);
    const c = data.provenance.config;
    provConfig.textContent = `SR: ${c.sampleRateHz} | Block: ${c.blockSize} | Poly: ${c.maxPolyphony} | Mode: ${c.deterministic}`;
    provenanceOutput.textContent = JSON.stringify(data.provenance, null, 2);
    
    // Audio
    if (currentWavUrl && currentWavUrl.startsWith('blob:')) URL.revokeObjectURL(currentWavUrl);

    // Add a cache-buster to the URL so the browser fetches the new last render.
    // Under auth we route the WAV through authFetch → blob URL so <audio> can
    // play it (the element cannot send Authorization headers itself).
    const renderUrl = `${DAEMON_URL}${data.audioUrl}?t=${Date.now()}`;
    if (hasToken()) {
      const blob = await audioBlobUrl(renderUrl);
      currentWavUrl = blob ?? renderUrl;
    } else {
      currentWavUrl = renderUrl;
    }
    audioPlayer.src = currentWavUrl;

    // FCD-001: also decode the buffer for the waveform display.
    drawRenderWaveform(renderUrl, data.telemetry?.durationSec);
    
    btnPlay.disabled = false;
    btnDownload.disabled = false;
    
    const renderTimeMs = data.telemetry.renderTimeMs || 0;
    statusStrip.textContent = `Rendered in ${renderTimeMs.toFixed(1)}ms | RTF: ${rtf.toFixed(3)}`;

    showToast(`Rendered ${dur.toFixed(2)}s`);
    loadBank(); // Refresh bank to show the updated "Last Render"
  }

  async function doSaveRender() {
    btnSaveRender.disabled = true;
    statusStrip.textContent = 'Saving render...';
    
    const name = prompt("Enter a name for this render:");
    if (name === null) {
      btnSaveRender.disabled = false;
      statusStrip.textContent = 'Ready';
      return;
    }

    const res = await authFetch(`${DAEMON_URL}/api/renders/promote-last`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Save failed');
    }
    
    const data = await res.json();
    showToast(`Saved as ${data.meta.name}`);
    loadBank(); // Refresh bank
  }

  btnRender.addEventListener('click', async () => {
    try { await doRender(); }
    // doRender() already surfaced the structured error envelope inline; we
    // just need to land the status strip and re-enable the buttons.
    catch (e: any) { statusStrip.textContent = `Error: ${e.message}`; }
    finally { btnRender.disabled = false; btnRenderPlay.disabled = false; }
  });

  btnRenderPlay.addEventListener('click', async () => {
    try {
      await doRender();
      audioPlayer.play();
    }
    catch (e: any) { statusStrip.textContent = `Error: ${e.message}`; }
    finally { btnRender.disabled = false; btnRenderPlay.disabled = false; }
  });

  btnSaveRender.addEventListener('click', async () => {
    try { await doSaveRender(); } 
    catch (e: any) { alert(e.message); statusStrip.textContent = `Error: ${e.message}`; }
    finally { btnSaveRender.disabled = false; }
  });

  // Audio events
  audioPlayer.addEventListener('ended', () => {
    if (toggleLoop.checked) { audioPlayer.currentTime = 0; audioPlayer.play(); } 
    else { btnPlay.disabled = false; btnStop.disabled = true; statusStrip.textContent = 'Ready'; }
  });
  audioPlayer.addEventListener('play', () => { btnPlay.disabled = true; btnStop.disabled = false; statusStrip.textContent = 'Playing...'; });
  audioPlayer.addEventListener('pause', () => { btnPlay.disabled = false; btnStop.disabled = true; if (audioPlayer.currentTime > 0 && audioPlayer.currentTime < audioPlayer.duration) statusStrip.textContent = 'Paused'; });

  btnPlay.addEventListener('click', () => { if (currentWavUrl) audioPlayer.play(); });
  btnStop.addEventListener('click', () => { audioPlayer.pause(); audioPlayer.currentTime = 0; statusStrip.textContent = 'Stopped'; });
  btnDownload.addEventListener('click', () => {
    if (currentWavUrl) {
      const a = document.createElement('a');
      // currentWavUrl is already a blob: URL under auth, or a direct /api URL
      // when open — either way works with the anchor download attribute.
      a.href = currentWavUrl;
      a.download = `render-${Date.now()}.wav`;
      a.click();
    }
  });

  // --- Preset Loading ---
  async function loadPresets() {
    try {
      const res = await authFetch(`${DAEMON_URL}/api/presets`);
      if (!res.ok) throw new Error('Failed to fetch presets');
      const data = await res.json();
      serverPresets = data.presets || [];

      const noVoicesBanner = document.getElementById('no-voices-banner');
      inpPreset.innerHTML = '';
      if (serverPresets.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '(no voices on server)';
        inpPreset.appendChild(opt);
        if (noVoicesBanner) noVoicesBanner.style.display = '';
      } else {
        if (noVoicesBanner) noVoicesBanner.style.display = 'none';
        serverPresets.forEach((p: any) => {
          const opt = document.createElement('option');
          opt.value = p.id;
          opt.textContent = p.name || p.id;
          inpPreset.appendChild(opt);
        });
        // Update timbre dropdown from first preset
        updateTimbreDropdown(serverPresets[0]);
      }
    } catch (e) {
      console.error('Failed to load presets', e);
    }
  }

  function updateTimbreDropdown(preset: any) {
    if (!preset?.timbres) return;
    // Update default timbre dropdown
    inpDefaultTimbre.innerHTML = '';
    preset.timbres.forEach((t: string) => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      inpDefaultTimbre.appendChild(opt);
    });
    // Update inspector timbre dropdown
    inspTimbre.innerHTML = '<option value="">(Default)</option>';
    preset.timbres.forEach((t: string) => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      inspTimbre.appendChild(opt);
    });
  }

  inpPreset.addEventListener('change', () => {
    const preset = serverPresets.find((p: any) => p.id === inpPreset.value);
    if (preset) {
      updateTimbreDropdown(preset);
      // Set timbre to voice's default
      if (preset.defaultTimbre && preset.timbres?.includes(preset.defaultTimbre)) {
        inpDefaultTimbre.value = preset.defaultTimbre;
      }
    }
  });

  // ============================================================
  // ── TAB SWITCHING ─────────────────────────────────────────
  // ============================================================

  const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  function activateTab(btn: HTMLButtonElement, moveFocus = false) {
    const tabId = btn.dataset.tab!;
    tabButtons.forEach((b) => {
      const selected = b === btn;
      b.classList.toggle('active', selected);
      b.setAttribute('aria-selected', String(selected));
      b.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
    document.getElementById(`tab-${tabId}`)!.classList.add('active');
    if (moveFocus) btn.focus();
  }

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => activateTab(btn));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabButtons.length) % tabButtons.length;
        activateTab(tabButtons[nextIdx]!, true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        activateTab(tabButtons[0]!, true);
      } else if (e.key === 'End') {
        e.preventDefault();
        activateTab(tabButtons[tabButtons.length - 1]!, true);
      }
    });
  });

  const liveKbdShortcuts = document.getElementById('live-kbd-shortcuts') as HTMLInputElement | null;

  // ============================================================
  // ── LIVE MODE ──────────────────────────────────────────────
  // ============================================================

  const btnLiveToggle = document.getElementById('btn-live-toggle') as HTMLButtonElement;
  const liveStatus = document.getElementById('live-status')!;
  const liveKeyboard = document.getElementById('live-keyboard')!;
  const liveTelemetry = document.getElementById('live-telemetry')!;
  const liveVoicesEl = document.getElementById('live-voices')!;
  const livePeakEl = document.getElementById('live-peak')!;
  const liveRtfEl = document.getElementById('live-rtf')!;
  const liveUnderrunsEl = document.getElementById('live-underruns')!;
  const liveClickDeltaEl = document.getElementById('live-click-delta')!;
  const liveJitterEl = document.getElementById('live-jitter')!;
  const liveAlerts = document.getElementById('live-alerts')!;
  const alertClipping = document.getElementById('alert-clipping')!;
  const alertClickRisk = document.getElementById('alert-click-risk')!;
  const alertBufferStarved = document.getElementById('alert-buffer-starved')!;

  // Live controls
  const livePresetSelect = document.getElementById('live-preset') as HTMLSelectElement;
  const liveTimbreSelect = document.getElementById('live-timbre') as HTMLSelectElement;
  const livePolyphonyInput = document.getElementById('live-polyphony') as HTMLInputElement;
  const liveVelocityInput = document.getElementById('live-velocity') as HTMLInputElement;
  const liveVelocityVal = document.getElementById('live-velocity-val')!;
  const liveBreathinessInput = document.getElementById('live-breathiness') as HTMLInputElement;
  const liveBreathinessVal = document.getElementById('live-breathiness-val')!;
  const liveVibratoInput = document.getElementById('live-vibrato') as HTMLInputElement;
  const liveVibratoVal = document.getElementById('live-vibrato-val')!;
  const livePortamentoInput = document.getElementById('live-portamento') as HTMLInputElement;
  const livePortamentoVal = document.getElementById('live-portamento-val')!;
  const liveLatencySelect = document.getElementById('live-latency') as HTMLSelectElement;
  const liveLimiterCheck = document.getElementById('live-limiter') as HTMLInputElement;

  // Action buttons
  const btnPanic = document.getElementById('btn-panic') as HTMLButtonElement;
  const btnRecord = document.getElementById('btn-record') as HTMLButtonElement;
  const btnHold = document.getElementById('btn-hold') as HTMLButtonElement;

  let liveWs: WebSocket | null = null;
  let liveAudioCtx: AudioContext | null = null;
  let liveWorkletNode: AudioWorkletNode | null = null;
  let liveConnected = false;
  let liveUnderrunCount = 0;
  let liveLastSeq = -1;
  let liveDroppedFrames = 0;
  let liveBlockSize = 512; // updated from hello_ack
  let liveLastFrameTime = 0; // for WS jitter calc
  let liveJitterSamples: number[] = []; // recent inter-arrival deltas
  let activeKeys = new Set<string>(); // noteIds currently held
  let holdActive = false;
  let heldNoteOffs: string[] = []; // queued note_off noteIds while Hold is active
  let isRecording = false;

  // MIDI input
  const midiInputSelect = document.getElementById('midi-input') as HTMLSelectElement;
  const midiStatus = document.getElementById('midi-status')!;
  const midiChannelInput = document.getElementById('midi-channel') as HTMLInputElement;
  let midiAccess: any = null; // WebMidi.MIDIAccess
  let activeMidiInput: any = null; // WebMidi.MIDIInput
  let midiFlashTimeout: number | null = null;

  // Metronome
  const metroToggle = document.getElementById('metro-toggle') as HTMLInputElement;
  const metroBpm = document.getElementById('metro-bpm') as HTMLInputElement;
  const metroBeats = document.getElementById('metro-beats') as HTMLSelectElement;
  const metroQuantize = document.getElementById('metro-quantize') as HTMLInputElement;
  const metroGrid = document.getElementById('metro-grid') as HTMLSelectElement;
  let metronomeOn = false;
  let metronomeTimerId: number | null = null;
  let metronomeNextBeatTime = 0;
  let metronomeCurrentBeat = 0;

  // XY Pad
  const xyPad = document.getElementById('xy-pad') as HTMLCanvasElement;
  const xyReadout = document.getElementById('xy-readout')!;
  let xyDragging = false;
  let xyTimbreNames: string[] = [];
  let xyX = 0; // 0..1
  let xyY = 0; // 0..1
  let xyLastSendTime = 0;

  // Latency
  const latencyBar = document.getElementById('latency-bar')!;
  const btnTapTest = document.getElementById('btn-tap-test') as HTMLButtonElement;
  const latRtt = document.getElementById('lat-rtt')!;
  const latAudio = document.getElementById('lat-audio')!;
  const latTotal = document.getElementById('lat-total')!;
  let pingRtts: number[] = [];
  let pingPending = 0;

  // ── Latency target ─────────────────────────────────────────

  function getLatencyTargetSamples(): number {
    // Target fill samples at 48kHz for the selected latency preset
    switch (liveLatencySelect.value) {
      case 'low': return 2880;       // ~60ms
      case 'balanced': return 4800;  // ~100ms
      case 'safe': return 7200;      // ~150ms
      default: return 4800;
    }
  }

  function getLatencyTargetMs(): number {
    switch (liveLatencySelect.value) {
      case 'low': return 60;
      case 'balanced': return 100;
      case 'safe': return 150;
      default: return 100;
    }
  }

  liveLatencySelect.addEventListener('change', () => {
    if (liveWorkletNode) {
      liveWorkletNode.port.postMessage({
        type: 'setTargetBuffer',
        samples: getLatencyTargetSamples(),
      });
    }
  });

  liveLimiterCheck.addEventListener('change', () => {
    if (liveWs && liveWs.readyState === WebSocket.OPEN) {
      liveWs.send(JSON.stringify({
        type: 'param_update',
        limiter: liveLimiterCheck.checked,
      }));
    }
  });

  // ── Slider value displays ──────────────────────────────────

  liveVelocityInput.addEventListener('input', () => {
    liveVelocityVal.textContent = parseFloat(liveVelocityInput.value).toFixed(2);
  });
  liveBreathinessInput.addEventListener('input', () => {
    liveBreathinessVal.textContent = parseFloat(liveBreathinessInput.value).toFixed(2);
  });
  liveVibratoInput.addEventListener('input', () => {
    liveVibratoVal.textContent = `${liveVibratoInput.value} ct`;
  });
  livePortamentoInput.addEventListener('input', () => {
    livePortamentoVal.textContent = `${livePortamentoInput.value} ms`;
  });

  // ── Live preset/timbre sync ────────────────────────────────

  const voiceInfo = document.getElementById('voice-info')!;

  function populateLivePresets() {
    livePresetSelect.innerHTML = '';
    if (serverPresets.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '(none)';
      livePresetSelect.appendChild(opt);
      voiceInfo.textContent = '';
      return;
    }
    serverPresets.forEach((p: any) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name || p.id;
      livePresetSelect.appendChild(opt);
    });
    updateLiveTimbreDropdown(serverPresets[0]);
    updateVoiceInfo(serverPresets[0]);
  }

  function updateVoiceInfo(preset: any) {
    if (!preset) { voiceInfo.textContent = ''; return; }
    let html = escapeHtml(preset.description || '');
    if (preset.tags && preset.tags.length > 0) {
      html += '<span class="voice-tags">';
      for (const tag of preset.tags) {
        html += `<span class="voice-tag">${escapeHtml(tag)}</span>`;
      }
      html += '</span>';
    }
    voiceInfo.innerHTML = html;
  }

  function updateLiveTimbreDropdown(preset: any) {
    if (!preset?.timbres) return;
    liveTimbreSelect.innerHTML = '';
    preset.timbres.forEach((t: string) => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      liveTimbreSelect.appendChild(opt);
    });
  }

  livePresetSelect.addEventListener('change', () => {
    const preset = serverPresets.find((p: any) => p.id === livePresetSelect.value);
    if (preset) {
      updateLiveTimbreDropdown(preset);
      updateVoiceInfo(preset);
      // Set timbre to voice's default if current timbre not available
      const timbres: string[] = preset.timbres || [];
      if (timbres.length > 0 && !timbres.includes(liveTimbreSelect.value)) {
        liveTimbreSelect.value = preset.defaultTimbre || timbres[0];
      }
    }
    sendParamUpdate();
  });
  liveTimbreSelect.addEventListener('change', sendParamUpdate);
  livePolyphonyInput.addEventListener('change', sendParamUpdate);

  function sendParamUpdate() {
    if (!liveWs || !liveConnected) return;
    liveWs.send(JSON.stringify({
      type: 'param_update',
      presetId: livePresetSelect.value || undefined,
      defaultTimbre: liveTimbreSelect.value || undefined,
      maxPolyphony: parseInt(livePolyphonyInput.value, 10),
    }));
  }

  // ── DAW Keyboard mapping (Z/X row = C4-B4, Q/W row = C5-B5) ──

  // Bottom row: Z S X D C V G B H N J M  (C4 through B4, chromatic)
  // Top row:    Q 2 W 3 E R 5 T 6 Y 7 U  (C5 through B5, chromatic)
  const KEY_MAP: Record<string, number> = {
    // Lower octave (C4=60 to B4=71)
    'z': 60, 's': 61, 'x': 62, 'd': 63, 'c': 64, 'v': 65,
    'g': 66, 'b': 67, 'h': 68, 'n': 69, 'j': 70, 'm': 71,
    // Upper octave (C5=72 to B5=83)
    'q': 72, '2': 73, 'w': 74, '3': 75, 'e': 76, 'r': 77,
    '5': 78, 't': 79, '6': 80, 'y': 81, '7': 82, 'u': 83,
  };

  // Note names for display
  const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  function midiNoteName(midi: number) {
    return NOTE_NAMES[midi % 12] + Math.floor(midi / 12 - 1);
  }
  function isBlackKey(midi: number) {
    return [1,3,6,8,10].includes(midi % 12);
  }

  // Render keyboard using semantic <button> controls for keyboard & screen-reader operability
  function renderLiveKeyboard() {
    liveKeyboard.innerHTML = '';
    const keyEntries = Object.entries(KEY_MAP).sort((a,b) => a[1] - b[1]);

    for (const [key, midi] of keyEntries) {
      const el = document.createElement('button');
      el.type = 'button';
      const black = isBlackKey(midi);
      const noteLabel = midiNoteName(midi);
      el.className = `key ${black ? 'black' : 'white'}`;
      el.dataset.midi = String(midi);
      el.dataset.key = key;
      el.setAttribute('aria-label', `${noteLabel} (key ${key.toUpperCase()})`);
      el.setAttribute('aria-pressed', 'false');
      el.innerHTML = `<span>${noteLabel}<br><small>${key.toUpperCase()}</small></span>`;

      // Mouse events
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        triggerNoteOn(key, midi);
      });
      el.addEventListener('mouseup', () => triggerNoteOff(key));
      el.addEventListener('mouseleave', () => {
        if (activeKeys.has(`key-${key}`)) triggerNoteOff(key);
      });
      el.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          triggerNoteOn(key, midi);
        }
      });
      el.addEventListener('keyup', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerNoteOff(key);
        }
      });
      el.addEventListener('blur', () => {
        if (activeKeys.has(`key-${key}`)) triggerNoteOff(key);
      });

      liveKeyboard.appendChild(el);
    }
  }
  renderLiveKeyboard();

  function triggerNoteOn(key: string, midi: number, velocityOverride?: number) {
    const noteId = `key-${key}`;
    if (activeKeys.has(noteId)) return;
    activeKeys.add(noteId);

    const el = liveKeyboard.querySelector(`[data-key="${key}"]`);
    if (el) {
      el.classList.add('active');
      el.setAttribute('aria-pressed', 'true');
    }

    const sendNote = () => {
      if (liveWs && liveConnected) {
        liveWs.send(JSON.stringify({
          type: 'note_on',
          noteId,
          midi,
          velocity: velocityOverride ?? parseFloat(liveVelocityInput.value),
          breathiness: parseFloat(liveBreathinessInput.value) || undefined,
          vibrato: parseInt(liveVibratoInput.value, 10) > 0
            ? { depthCents: parseInt(liveVibratoInput.value, 10), rateHz: 5.5, onsetSec: 0.15 }
            : undefined,
          portamentoMs: parseInt(livePortamentoInput.value, 10) || undefined,
          timbre: liveTimbreSelect.value || undefined,
        }));
      }
    };

    // Quantize if metronome quantization is active
    if (metronomeOn && metroQuantize.checked && liveAudioCtx) {
      const bpm = parseInt(metroBpm.value, 10) || 120;
      const gridDiv = parseInt(metroGrid.value, 10) || 4;
      const gridSec = 60 / bpm / (gridDiv / 4);
      const now = liveAudioCtx.currentTime;
      const gridPos = now / gridSec;
      const nextGrid = Math.ceil(gridPos) * gridSec;
      const delayMs = (nextGrid - now) * 1000;
      if (delayMs > gridSec * 500) {
        // Close enough to current grid — send immediately
        sendNote();
      } else {
        setTimeout(sendNote, delayMs);
      }
    } else {
      sendNote();
    }
  }

  function triggerNoteOff(key: string) {
    const noteId = `key-${key}`;
    if (!activeKeys.has(noteId)) return;

    if (holdActive) {
      heldNoteOffs.push(noteId);
      return;
    }

    activeKeys.delete(noteId);
    const el = liveKeyboard.querySelector(`[data-key="${key}"]`);
    if (el) {
      el.classList.remove('active');
      el.setAttribute('aria-pressed', 'false');
    }

    if (liveWs && liveConnected) {
      liveWs.send(JSON.stringify({ type: 'note_off', noteId }));
    }
  }

  function flushHeldNotes() {
    for (const noteId of heldNoteOffs) {
      activeKeys.delete(noteId);
      const key = noteId.replace('key-', '');
      const el = liveKeyboard.querySelector(`[data-key="${key}"]`);
      if (el) {
        el.classList.remove('active');
        el.setAttribute('aria-pressed', 'false');
      }
      if (liveWs && liveConnected) {
        liveWs.send(JSON.stringify({ type: 'note_off', noteId }));
      }
    }
    heldNoteOffs = [];
  }

  // Keyboard events (only when not in inputs)
  function isLiveTabActive() {
    return document.getElementById('tab-live')?.classList.contains('active') ?? false;
  }

  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA' || document.activeElement?.tagName === 'SELECT') return;
    if (e.repeat) return;
    if (!isLiveTabActive()) return;
    if (liveKbdShortcuts && !liveKbdShortcuts.checked) return;

    const midi = KEY_MAP[e.key.toLowerCase()];
    if (midi !== undefined && liveConnected) {
      e.preventDefault();
      triggerNoteOn(e.key.toLowerCase(), midi);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (!isLiveTabActive()) return;
    const key = e.key.toLowerCase();
    if (KEY_MAP[key] !== undefined) {
      triggerNoteOff(key);
    }
  });

  // ── Action buttons ─────────────────────────────────────────

  btnPanic.addEventListener('click', () => {
    if (!liveWs || !liveConnected) return;
    liveWs.send(JSON.stringify({ type: 'transport', command: 'panic' }));
    for (const noteId of activeKeys) {
      const key = noteId.replace('key-', '');
      const el = liveKeyboard.querySelector(`[data-key="${key}"]`);
      if (el) {
        el.classList.remove('active');
        el.setAttribute('aria-pressed', 'false');
      }
    }
    activeKeys.clear();
    heldNoteOffs = [];
    showToast('Panic sent — all notes off');
  });

  btnRecord.addEventListener('click', () => {
    if (!liveWs || !liveConnected) return;
    isRecording = !isRecording;
    if (isRecording) {
      liveWs.send(JSON.stringify({ type: 'record_start' }));
      btnRecord.textContent = 'Stop Rec';
      btnRecord.style.background = 'var(--error)';
      btnRecord.style.color = '#fff';
    } else {
      const name = prompt('Name this take (or leave blank for auto-name):');
      liveWs.send(JSON.stringify({
        type: 'record_stop',
        name: name?.trim() || undefined,
      }));
      btnRecord.textContent = 'Record';
      btnRecord.style.background = '';
      btnRecord.style.color = '';
    }
  });

  btnHold.addEventListener('click', () => {
    holdActive = !holdActive;
    if (holdActive) {
      btnHold.classList.add('held');
      btnHold.textContent = 'Hold ON';
    } else {
      btnHold.classList.remove('held');
      btnHold.textContent = 'Hold';
      flushHeldNotes();
    }
  });

  // ── MIDI Input ───────────────────────────────────────────────

  function populateMidiInputs() {
    if (!midiAccess) return;
    const prev = midiInputSelect.value;
    midiInputSelect.innerHTML = '<option value="">None</option>';
    for (const [id, input] of midiAccess.inputs) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = (input as any).name || id;
      midiInputSelect.appendChild(opt);
    }
    if (prev) midiInputSelect.value = prev;
  }

  function handleMidiMessage(e: any) {
    const data = e.data as Uint8Array;
    if (!data || data.length < 3) return;

    const status = data[0] & 0xF0;
    const channel = data[0] & 0x0F;
    const filterCh = parseInt(midiChannelInput.value, 10);
    if (filterCh > 0 && channel !== filterCh) return;

    const midi = data[1];
    const vel = data[2];

    if (status === 0x90 && vel > 0) {
      // Note On
      triggerNoteOn(`midi-${midi}`, midi, vel / 127);
      flashMidiBadge();
    } else if (status === 0x80 || (status === 0x90 && vel === 0)) {
      // Note Off
      triggerNoteOff(`midi-${midi}`);
    }
  }

  function flashMidiBadge() {
    midiStatus.className = 'midi-badge flash';
    if (midiFlashTimeout) clearTimeout(midiFlashTimeout);
    midiFlashTimeout = window.setTimeout(() => {
      midiStatus.className = activeMidiInput ? 'midi-badge on' : 'midi-badge off';
    }, 100);
  }

  midiInputSelect.addEventListener('change', () => {
    if (activeMidiInput) {
      activeMidiInput.onmidimessage = null;
      activeMidiInput = null;
    }
    const id = midiInputSelect.value;
    if (id && midiAccess) {
      activeMidiInput = midiAccess.inputs.get(id);
      if (activeMidiInput) {
        activeMidiInput.onmidimessage = handleMidiMessage;
        midiStatus.textContent = 'MIDI OK';
        midiStatus.className = 'midi-badge on';
      }
    } else {
      midiStatus.textContent = 'No MIDI';
      midiStatus.className = 'midi-badge off';
    }
  });

  // Init MIDI (independent of WS connection)
  if ((navigator as any).requestMIDIAccess) {
    (navigator as any).requestMIDIAccess().then((access: any) => {
      midiAccess = access;
      populateMidiInputs();
      access.onstatechange = () => populateMidiInputs();
    }).catch(() => {
      console.warn('[midi] Web MIDI not available');
    });
  }

  // ── Metronome ──────────────────────────────────────────────

  function scheduleMetronomeClick(time: number, isDownbeat: boolean) {
    if (!liveAudioCtx) return;
    const osc = liveAudioCtx.createOscillator();
    const gain = liveAudioCtx.createGain();
    osc.connect(gain).connect(liveAudioCtx.destination);
    osc.frequency.value = isDownbeat ? 1000 : 800;
    gain.gain.setValueAtTime(0.3, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  function startMetronome() {
    if (!liveAudioCtx) return;
    metronomeCurrentBeat = 0;
    metronomeNextBeatTime = liveAudioCtx.currentTime + 0.05; // small initial delay
    metronomeScheduler();
  }

  function metronomeScheduler() {
    if (!metronomeOn || !liveAudioCtx) return;
    const bpm = parseInt(metroBpm.value, 10) || 120;
    const beatCount = parseInt(metroBeats.value, 10) || 4;
    const beatDuration = 60 / bpm;
    const lookahead = 0.1; // 100ms

    while (metronomeNextBeatTime < liveAudioCtx.currentTime + lookahead) {
      const isDownbeat = metronomeCurrentBeat % beatCount === 0;
      scheduleMetronomeClick(metronomeNextBeatTime, isDownbeat);
      metronomeNextBeatTime += beatDuration;
      metronomeCurrentBeat++;
    }

    metronomeTimerId = window.setTimeout(metronomeScheduler, 25);
  }

  function stopMetronome() {
    if (metronomeTimerId !== null) {
      clearTimeout(metronomeTimerId);
      metronomeTimerId = null;
    }
  }

  metroToggle.addEventListener('change', () => {
    metronomeOn = metroToggle.checked;
    if (metronomeOn && liveAudioCtx) {
      startMetronome();
    } else {
      stopMetronome();
    }
  });

  metroQuantize.addEventListener('change', () => {
    metroGrid.disabled = !metroQuantize.checked;
  });

  // ── XY Pad (Timbre Morph + Breathiness) ────────────────────

  function computeTimbreWeights(x: number): Record<string, number> {
    const names = xyTimbreNames;
    const n = names.length;
    const weights: Record<string, number> = {};
    if (n === 0) return weights;
    if (n === 1) { weights[names[0]] = 1; return weights; }

    // Map X across [0, n-1] range, blend two adjacent timbres
    const pos = x * (n - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(lo + 1, n - 1);
    const frac = pos - lo;

    for (let i = 0; i < n; i++) {
      if (i === lo && i === hi) weights[names[i]] = 1;
      else if (i === lo) weights[names[i]] = 1 - frac;
      else if (i === hi) weights[names[i]] = frac;
      else weights[names[i]] = 0;
    }
    return weights;
  }

  function drawXyPad() {
    const ctx = xyPad.getContext('2d')!;
    const w = xyPad.width;
    const h = xyPad.height;
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, w, h);

    // Grid lines at timbre boundaries
    const n = xyTimbreNames.length;
    if (n > 1) {
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 1;
      for (let i = 1; i < n; i++) {
        const x = (i / (n - 1)) * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    }

    // Timbre labels along bottom
    ctx.fillStyle = '#555';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? w / 2 : (i / (n - 1)) * w;
      ctx.fillText(xyTimbreNames[i], x, h - 4);
    }

    // Breathiness label
    ctx.fillStyle = '#444';
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('breath', 4, 12);

    // Crosshair
    const cx = xyX * w;
    const cy = (1 - xyY) * h; // Y inverted (0=bottom)
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke();

    // Dot
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fillStyle = 'var(--accent)';
    ctx.fillStyle = '#e8a838';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function setXyNormalized(nx: number, ny: number) {
    xyX = Math.max(0, Math.min(1, nx));
    xyY = Math.max(0, Math.min(1, ny));

    // Update breathiness slider to match
    liveBreathinessInput.value = xyY.toFixed(2);
    liveBreathinessVal.textContent = xyY.toFixed(2);

    // Compute weights and update readout
    const weights = computeTimbreWeights(xyX);
    const readoutParts: string[] = [];
    for (const [name, w] of Object.entries(weights)) {
      if (w > 0.01) readoutParts.push(`${name}: ${w.toFixed(2)}`);
    }
    xyReadout.textContent = readoutParts.join(' | ') || `X=${xyX.toFixed(2)} Y=${xyY.toFixed(2)}`;

    drawXyPad();

    // Send to server (throttle to 30 Hz)
    const now = performance.now();
    if (now - xyLastSendTime > 33 && liveWs && liveConnected) {
      xyLastSendTime = now;
      liveWs.send(JSON.stringify({ type: 'timbre_morph', weights }));
    }
  }

  function updateXyPad(clientX: number, clientY: number) {
    const rect = xyPad.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = 1 - (clientY - rect.top) / rect.height; // invert
    setXyNormalized(nx, ny);
  }

  xyPad.addEventListener('pointerdown', (e) => {
    xyDragging = true;
    xyPad.setPointerCapture(e.pointerId);
    updateXyPad(e.clientX, e.clientY);
  });
  xyPad.addEventListener('pointermove', (e) => {
    if (!xyDragging) return;
    updateXyPad(e.clientX, e.clientY);
  });
  xyPad.addEventListener('pointerup', () => { xyDragging = false; });
  xyPad.addEventListener('pointerleave', () => { xyDragging = false; });
  xyPad.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 0.1 : 0.05;
    if (e.key === 'ArrowRight') { e.preventDefault(); setXyNormalized(xyX + step, xyY); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setXyNormalized(xyX - step, xyY); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setXyNormalized(xyX, xyY + step); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setXyNormalized(xyX, xyY - step); }
    else if (e.key === 'Home') { e.preventDefault(); setXyNormalized(0.5, 0); }
  });

  // Initial draw
  drawXyPad();

  // ── Latency Calibration ────────────────────────────────────

  function sendPingBurst(count: number) {
    pingRtts = [];
    pingPending = count;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        if (liveWs && liveConnected) {
          liveWs.send(JSON.stringify({
            type: 'ping',
            clientTimestamp: performance.now(),
          }));
        }
      }, i * 200);
    }
  }

  function handlePong(msg: any) {
    const rtt = performance.now() - msg.clientTimestamp;
    pingRtts.push(rtt);
    pingPending--;

    if (pingPending <= 0) {
      const avgRtt = pingRtts.reduce((a, b) => a + b, 0) / pingRtts.length;
      latRtt.textContent = avgRtt.toFixed(1);

      // Audio pipeline latency: device + OS buffer + server block + ring buffer target
      let audioMs = 0;
      if (liveAudioCtx) {
        audioMs = (
          (liveAudioCtx.baseLatency || 0) +
          (liveAudioCtx.outputLatency || 0)
        ) * 1000
        + (liveBlockSize / 48000) * 1000  // server render block
        + getLatencyTargetMs();            // ring buffer fill target
      }
      latAudio.textContent = audioMs.toFixed(1);

      // Total = one-way network + ~1ms server render + audio pipeline
      const total = (avgRtt / 2) + 1 + audioMs;
      latTotal.textContent = total.toFixed(1);
    }
  }

  btnTapTest.addEventListener('click', () => {
    if (!liveWs || !liveConnected) return;
    sendPingBurst(5);
  });

  // ── Live connection ────────────────────────────────────────

  async function connectLive() {
    if (liveWs) disconnectLive();

    liveStatus.textContent = 'Connecting...';
    liveStatus.className = 'live-badge connecting';

    // Init AudioContext + AudioWorklet
    liveAudioCtx = new AudioContext({ sampleRate: 48000 });
    try {
      await liveAudioCtx.audioWorklet.addModule('/pcm-worklet.js');
    } catch (err) {
      console.error('Failed to load AudioWorklet:', err);
      showToast('Failed to load audio worklet');
      liveStatus.textContent = 'Error';
      liveStatus.className = 'live-badge off';
      return;
    }

    liveWorkletNode = new AudioWorkletNode(liveAudioCtx, 'pcm-worklet-processor');
    liveWorkletNode.connect(liveAudioCtx.destination);

    // FCD-001: live scope taps the worklet node — same signal as destination.
    // Resize canvas to match its CSS box so the scope stays sharp.
    {
      const rect = liveScopeCanvas.getBoundingClientRect();
      liveScopeCanvas.width = Math.max(200, Math.floor(rect.width));
      liveScopeCanvas.height = 80;
    }
    liveScopeRow.style.display = 'block';
    liveScope = new LiveScope(liveScopeCanvas, liveAudioCtx, { color: '#4a90e2' });
    liveScope.attach(liveWorkletNode);
    liveScope.start();

    liveWorkletNode.port.onmessage = (e) => {
      if (e.data.type === 'underrun') {
        liveUnderrunCount = e.data.count;
        liveUnderrunsEl.textContent = String(liveUnderrunCount);
        // Flash underruns tile red briefly
        const tile = document.getElementById('lt-underruns');
        if (tile) {
          tile.style.borderColor = '#f44';
          setTimeout(() => { tile.style.borderColor = ''; }, 300);
        }
      }
    };

    // WebSocket — pass bearer credentials via Sec-WebSocket-Protocol
    // (`vse.v1`, `vse.bearer.<base64url>`) so tokens never appear in URL query strings.
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    liveWs = new WebSocket(`${proto}//${location.host}/ws`, wsAuthProtocols());
    liveWs.binaryType = 'arraybuffer';

    liveWs.addEventListener('open', () => {
      liveWs!.send(JSON.stringify({ type: 'hello', protocolVersion: 1 }));
    });

    liveWs.addEventListener('message', (e) => {
      if (e.data instanceof ArrayBuffer) {
        // Binary = framed audio (16-byte header + PCM payload)
        const HEADER = 16;
        if (e.data.byteLength <= HEADER) return; // malformed

        const view = new DataView(e.data);
        const seq = view.getUint32(0, true);
        // channels (offset 4), sampleRate (offset 8), blockSize (offset 12)
        // available if needed; session params already in hello_ack

        // Gap detection
        if (liveLastSeq >= 0 && seq !== liveLastSeq + 1) {
          const gap = seq - liveLastSeq - 1;
          liveDroppedFrames += gap;
          console.warn(`[live] Dropped ${gap} frame(s) (seq ${liveLastSeq} → ${seq})`);
        }
        liveLastSeq = seq;

        // WS jitter: track inter-arrival time variance
        const now = performance.now();
        if (liveLastFrameTime > 0) {
          const delta = now - liveLastFrameTime;
          liveJitterSamples.push(delta);
          if (liveJitterSamples.length > 100) liveJitterSamples.shift();
        }
        liveLastFrameTime = now;

        // Extract PCM payload after header
        const pcm = new Float32Array(e.data, HEADER);
        if (liveWorkletNode) {
          liveWorkletNode.port.postMessage(pcm, [pcm.buffer]);
        }
        return;
      }

      // Text = JSON message
      try {
        const msg = JSON.parse(e.data);
        handleLiveMessage(msg);
      } catch (err) {
        console.error('[live] Bad message:', err);
      }
    });

    liveWs.addEventListener('close', () => {
      liveConnected = false;
      liveStatus.textContent = 'Disconnected';
      liveStatus.className = 'live-badge off';
      liveTelemetry.style.display = 'none';
      liveAlerts.style.display = 'none';
      btnLiveToggle.textContent = 'Connect Live';
      setLiveButtonsEnabled(false);
    });

    liveWs.addEventListener('error', () => {
      showToast('Live connection error');
    });
  }

  function disconnectLive() {
    for (const noteId of activeKeys) {
      const key = noteId.replace('key-', '');
      const el = liveKeyboard.querySelector(`[data-key="${key}"]`);
      if (el) {
        el.classList.remove('active');
        el.setAttribute('aria-pressed', 'false');
      }
    }
    activeKeys.clear();
    heldNoteOffs = [];
    holdActive = false;
    btnHold.classList.remove('held');
    btnHold.textContent = 'Hold';
    isRecording = false;
    btnRecord.textContent = 'Record';
    btnRecord.style.background = '';
    btnRecord.style.color = '';

    // Stop metronome
    stopMetronome();
    metronomeOn = false;
    metroToggle.checked = false;

    if (liveScope) { liveScope.stop(); liveScope = null; }
    liveScopeRow.style.display = 'none';
    if (liveWs) { liveWs.close(); liveWs = null; }
    if (liveWorkletNode) { liveWorkletNode.disconnect(); liveWorkletNode = null; }
    if (liveAudioCtx) { liveAudioCtx.close(); liveAudioCtx = null; }
    liveConnected = false;
    liveUnderrunCount = 0;
    liveLastSeq = -1;
    liveDroppedFrames = 0;
    liveLastFrameTime = 0;
    liveJitterSamples = [];
    liveStatus.textContent = 'Disconnected';
    liveStatus.className = 'live-badge off';
    liveTelemetry.style.display = 'none';
    liveAlerts.style.display = 'none';
    latencyBar.style.display = 'none';
    btnLiveToggle.textContent = 'Connect Live';
    setLiveButtonsEnabled(false);
  }

  function setLiveButtonsEnabled(on: boolean) {
    btnPanic.disabled = !on;
    btnRecord.disabled = !on;
    btnHold.disabled = !on;
  }

  function handleLiveMessage(msg: any) {
    switch (msg.type) {
      case 'hello_ack':
        liveConnected = true;
        liveBlockSize = msg.blockSize || 512;
        liveStatus.textContent = `Live (${msg.presetId})`;
        liveStatus.className = 'live-badge on';
        liveTelemetry.style.display = 'grid';
        latencyBar.style.display = 'flex';
        btnLiveToggle.textContent = 'Disconnect';
        setLiveButtonsEnabled(true);
        // Store timbres for XY pad
        xyTimbreNames = msg.timbres || [];
        drawXyPad();
        // Set ring buffer target from latency selector
        if (liveWorkletNode) {
          liveWorkletNode.port.postMessage({
            type: 'setTargetBuffer',
            samples: getLatencyTargetSamples(),
          });
        }
        // Auto-measure latency
        sendPingBurst(3);
        showToast(`Live connected: ${msg.timbres.join(', ')} @ ${msg.sampleRateHz}Hz, block=${liveBlockSize}`);
        break;

      case 'telemetry': {
        const peakDb = msg.peakDbfs;
        const peak = peakDb === -Infinity || peakDb === null
          ? '--' : `${peakDb.toFixed(1)}`;
        const clickDelta = msg.clickDeltaMaxRecent ?? 0;

        liveVoicesEl.textContent = `${msg.voicesActive}/${msg.voicesMax}`;
        livePeakEl.textContent = peak;
        liveRtfEl.textContent = msg.rtf?.toFixed(3) || '--';
        liveClickDeltaEl.textContent = clickDelta > 0 ? clickDelta.toFixed(4) : '--';

        // WS jitter: stddev of recent inter-arrival times
        if (liveJitterSamples.length > 2) {
          const mean = liveJitterSamples.reduce((a, b) => a + b, 0) / liveJitterSamples.length;
          const variance = liveJitterSamples.reduce((s, v) => s + (v - mean) ** 2, 0) / liveJitterSamples.length;
          liveJitterEl.textContent = `${Math.sqrt(variance).toFixed(1)}ms`;
        }

        // ── Alert badges ──
        liveAlerts.style.display = 'flex';

        // CLIPPING: peak > -0.1 dBFS
        const isClipping = typeof peakDb === 'number' && peakDb > -0.1;
        alertClipping.style.display = isClipping ? '' : 'none';

        // CLICK RISK: clickDelta > 0.3 (sample-to-sample jump threshold)
        const isClickRisk = clickDelta > 0.3;
        alertClickRisk.style.display = isClickRisk ? '' : 'none';

        // BUFFER STARVED: any underruns since connect
        alertBufferStarved.style.display = liveUnderrunCount > 0 ? '' : 'none';

        break;
      }

      case 'error':
        console.error('[live] Server error:', msg.code, msg.message);
        showToast(`Live error: ${msg.message}`);
        break;

      case 'note_ack':
        if (msg.stolen) {
          showToast(`Voice stolen for ${msg.noteId}`);
        }
        break;

      case 'record_status':
        if (!msg.recording && isRecording) {
          // Server auto-stopped recording (e.g. hit 60s cap)
          isRecording = false;
          btnRecord.textContent = 'Record';
          btnRecord.style.background = '';
          btnRecord.style.color = '';
        }
        break;

      case 'record_saved':
        showToast(`Saved: ${msg.name} (${msg.durationSec.toFixed(1)}s)`);
        loadBank(); // refresh render bank
        break;

      case 'pong':
        handlePong(msg);
        break;
    }
  }

  btnLiveToggle.addEventListener('click', () => {
    if (liveConnected || liveWs) {
      disconnectLive();
    } else {
      connectLive();
    }
  });

  // Init
  updateUI();
  loadPresets().then(() => populateLivePresets());
  loadBank();
