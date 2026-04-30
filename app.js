const ARTIST = "Gustavo Cerati";
const CERATI_DEEZER_ARTIST_ID = 1374;
const DEEZER_SEARCH_URL =
  'https://api.deezer.com/search/track?q=artist:"Gustavo%20Cerati"&limit=100&output=jsonp';

const els = {
  audio: document.querySelector("#audio"),
  audioB: document.querySelector("#audioB"),
  album: document.querySelector("#album"),
  circularTimeline: document.querySelector("#circularTimeline"),
  cover: document.querySelector("#cover"),
  currentTime: document.querySelector("#currentTime"),
  disc: document.querySelector("#disc"),
  copyLyric: document.querySelector("#copyLyric"),
  deezerLink: document.querySelector("#deezerLink"),
  duration: document.querySelector("#duration"),
  lyricLine: document.querySelector("#lyricLine"),
  next: document.querySelector("#next"),
  play: document.querySelector("#play"),
  playIcon: document.querySelector("#playIcon"),
  prev: document.querySelector("#prev"),
  progress: document.querySelector("#progress"),
  rainDrops: document.querySelector("#rainDrops"),
  rainSplashes: document.querySelector("#rainSplashes"),
  ambientMessageTitle: document.querySelector("#ambientMessageTitle"),
  ambientMessageSubtitle: document.querySelector("#ambientMessageSubtitle"),
  rainToggle: document.querySelector("#rainToggle"),
  rainToggleText: document.querySelector("#rainToggleText"),
  waterToggle: document.querySelector("#waterToggle"),
  waterToggleText: document.querySelector("#waterToggleText"),
  windToggle: document.querySelector("#windToggle"),
  windToggleText: document.querySelector("#windToggleText"),
  fireToggle: document.querySelector("#fireToggle"),
  fireToggleText: document.querySelector("#fireToggleText"),
  shootingStarLayer: document.querySelector("#shootingStarLayer"),
  statusDot: document.querySelector("#statusDot"),
  statusText: document.querySelector("#statusText"),
  timelineProgress: document.querySelector("#timelineProgress"),
  title: document.querySelector("#title"),
  visualizer: document.querySelector("#visualizer"),
  visualPanel: document.querySelector(".visual-panel"),
};

let tracks = [];
let currentTrack = null;
let trackHistory = [];
let trackHistoryIndex = -1;
let shouldKeepPlaying = false;
let ambientMode = null;
let ambientContext = null;
let ambientGain = null;
let ambientNodes = [];
let visualRaf = null;

const playPath = '<path d="m8 5 11 7-11 7V5Z"></path>';
const pausePath = '<path d="M7 5h4v14H7z"></path><path d="M13 5h4v14h-4z"></path>';
const timelineLength = 320.44;

const ambientConfigs = {
  rain: {
    bodyClass: "rain-mode",
    label: "Noche / Lluvia",
    activeLabel: "Volver al reproductor",
    status: "Modo lluvia activo",
    title: "Cerati se fue a dormir.",
    subtitle: "Te desea buenas noches",
  },
  water: {
    bodyClass: "water-mode",
    label: "Modo Agua / Mar",
    activeLabel: "Volver al reproductor",
    status: "Modo agua activo",
    title: "Agua en movimiento.",
    subtitle: "Cerati queda flotando de fondo",
  },
  wind: {
    bodyClass: "wind-mode",
    label: "Modo Viento",
    activeLabel: "Volver al reproductor",
    status: "Modo viento activo",
    title: "Viento y llamadores.",
    subtitle: "La cancion respira detras",
  },
  fire: {
    bodyClass: "fire-mode",
    label: "Fuego",
    activeLabel: "Volver al reproductor",
    status: "Modo fuego activo",
    title: "Madera encendida.",
    subtitle: "El reproductor arde suave de fondo",
  },
};

const moods = {
  introspectivo: {
    color: "#2fd6b5",
    color2: "#7dd3fc",
    words: ["bocanada", "puente", "medium", "vivo", "raiz", "lago", "universo", "magia"],
  },
  energetico: {
    color: "#ef476f",
    color2: "#00e5ff",
    words: ["crimen", "deja vu", "fuerza", "pulsar", "magia", "numeral", "artefacto"],
  },
  melancolico: {
    color: "#ffd166",
    color2: "#ef476f",
    words: ["adios", "cactus", "lago", "perdonar", "amor", "karaoke", "te para tres"],
  },
};

const phraseFragments = [
  "Una constelacion electrica queda girando.",
  "La noche pulsa con brillo dorado.",
  "Todo vibra un poco mas lento.",
  "El sonido encuentra su propio camino.",
  "Hay luz en la distancia.",
  "La cancion abre una puerta secreta.",
  "El aire queda encendido.",
  "Una chispa cruza el silencio.",
];

function setLoading(isLoading) {
  [els.prev, els.play, els.next, els.progress, els.circularTimeline].forEach((control) => {
    control.disabled = isLoading;
  });
}

function setStatus(message, kind = "loading") {
  els.statusText.textContent = message;
  els.statusDot.className = `status-dot ${kind === "ready" ? "ready" : ""} ${
    kind === "error" ? "error" : ""
  }`;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${secs}`;
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getTrackMood(track) {
  const text = normalizeText(`${track.title} ${track.album}`);
  const match = Object.entries(moods).find(([, mood]) =>
    mood.words.some((word) => text.includes(normalizeText(word))),
  );
  return match?.[0] || (track.id % 3 === 0 ? "melancolico" : track.id % 2 === 0 ? "energetico" : "introspectivo");
}

function applyMood(track) {
  const mood = moods[track?.mood] || moods.introspectivo;
  document.documentElement.style.setProperty("--mood", mood.color);
  document.documentElement.style.setProperty("--mood-2", mood.color2);
}

function isCeratiPreview(track) {
  return (
    track?.artist?.id === CERATI_DEEZER_ARTIST_ID &&
    normalizeText(track.artist?.name) === normalizeText(ARTIST) &&
    Boolean(track.title) &&
    Boolean(track.link) &&
    Boolean(track.preview) &&
    Boolean(track.album?.cover_medium)
  );
}

function normalizeTrack(track) {
  const normalized = {
    id: track.id,
    title: track.title,
    album: track.album?.title || "Preview de Deezer",
    cover: track.album?.cover_big || track.album?.cover_medium,
    link: track.link,
    preview: track.preview,
  };
  return { ...normalized, mood: getTrackMood(normalized) };
}

function chooseRandomTrack() {
  if (tracks.length === 0) return null;
  if (tracks.length === 1) return tracks[0];

  let selected = currentTrack;
  while (selected?.id === currentTrack?.id) {
    selected = tracks[Math.floor(Math.random() * tracks.length)];
  }
  return selected;
}

function rememberTrack(track) {
  if (!track || trackHistory[trackHistoryIndex]?.id === track.id) return;
  trackHistory = trackHistory.slice(0, trackHistoryIndex + 1);
  trackHistory.push(track);
  trackHistoryIndex = trackHistory.length - 1;
}

function getPreviousTrack() {
  if (trackHistoryIndex <= 0) return null;
  trackHistoryIndex -= 1;
  return trackHistory[trackHistoryIndex];
}

function getNextTrack() {
  if (trackHistoryIndex < trackHistory.length - 1) {
    trackHistoryIndex += 1;
    return trackHistory[trackHistoryIndex];
  }
  return chooseRandomTrack();
}

function updateMediaSession(track) {
  if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined" || !track) return;

  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: ARTIST,
    album: track.album,
    artwork: [{ src: track.cover, sizes: "512x512", type: "image/jpeg" }],
  });
}

function configureAudio(track) {
  els.audio.src = track.preview;
  els.audio.loop = false;
  els.audio.volume = ambientMode ? 0.14 : 1;
  els.audio.playbackRate = 1;
  els.audio.load();
}

function getPreviewDuration() {
  return Math.min(els.audio.duration || 30, 30);
}

function updateTimeline(current, duration) {
  const safeDuration = duration || 30;
  const ratio = Math.min(current / safeDuration, 1);
  els.progress.value = current || 0;
  els.progress.max = safeDuration;
  els.timelineProgress.style.strokeDashoffset = `${timelineLength * (1 - ratio)}`;
  els.currentTime.textContent = formatTime(current);
  els.duration.textContent = formatTime(safeDuration);
}

function setLocalPhrase(track) {
  const text = normalizeText(`${track.title} ${track.album}`);
  let fragment = phraseFragments[track.id % phraseFragments.length];

  if (text.includes("crimen")) fragment = "Un misterio queda suspendido.";
  if (text.includes("lago")) fragment = "El lago refleja otra version del cielo.";
  if (text.includes("amor")) fragment = "El amor cambia de color.";
  if (text.includes("magia")) fragment = "La magia vuelve por la puerta lateral.";
  if (text.includes("fuerza")) fragment = "La energia empuja la cancion.";

  els.lyricLine.textContent = fragment;
}

async function loadTrack(track, keepPlaybackState = shouldKeepPlaying) {
  if (!track) return;

  currentTrack = track;
  applyMood(track);
  updateMediaSession(track);
  setLocalPhrase(track);

  els.title.textContent = track.title;
  els.album.textContent = track.album;
  els.cover.src = track.cover;
  els.deezerLink.href = track.link;
  els.progress.value = 0;
  els.currentTime.textContent = "0:00";
  updateTimeline(0, 30);
  configureAudio(track);

  setStatus(ambientMode ? "Modo ambiente: Cerati suena lejano" : "Preview lista", "ready");

  if (keepPlaybackState) {
    await playCurrent();
  }
}

async function playCurrent() {
  try {
    await els.audio.play();
    shouldKeepPlaying = true;
    startVisualLoop();
    els.visualizer.classList.add("is-playing");
    els.play.setAttribute("aria-label", "Pausar");
    els.play.title = "Pausar";
    els.playIcon.innerHTML = pausePath;
    setStatus(ambientMode ? "Ambiente al frente, Cerati de fondo" : "Reproduciendo preview", "ready");
  } catch (error) {
    shouldKeepPlaying = false;
    els.visualizer.classList.remove("is-playing");
    els.play.setAttribute("aria-label", "Reproducir");
    els.play.title = "Reproducir";
    els.playIcon.innerHTML = playPath;
    setStatus("Toca reproducir para iniciar el audio", "ready");
  }
}

function pauseCurrent() {
  els.audio.pause();
  shouldKeepPlaying = false;
  els.visualizer.classList.remove("is-playing");
  els.play.setAttribute("aria-label", "Reproducir");
  els.play.title = "Reproducir";
  els.playIcon.innerHTML = playPath;
  setStatus("Pausado", "ready");
}

async function previousNavigate() {
  const previousTrack = getPreviousTrack();
  if (!previousTrack) {
    setStatus("No hay un tema anterior en el historial", "ready");
    return;
  }
  await loadTrack(previousTrack, shouldKeepPlaying);
}

async function nextNavigate() {
  const nextTrack = getNextTrack();
  rememberTrack(nextTrack);
  await loadTrack(nextTrack, shouldKeepPlaying);
}

async function navigateWithEffects(source, direction) {
  flashDiscGold();
  burstGoldSparks(source);
  launchShootingStar();

  if (direction === "previous") {
    await previousNavigate();
  } else {
    await nextNavigate();
  }
}

function burstGoldSparks(source) {
  const rect = source.getBoundingClientRect();
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;

  Array.from({ length: 14 }).forEach((_, index) => {
    const spark = document.createElement("span");
    const angle = (Math.PI * 2 * index) / 14 + Math.random() * 0.45;
    const distance = 34 + Math.random() * 44;

    spark.className = "gold-spark";
    spark.style.left = `${originX}px`;
    spark.style.top = `${originY}px`;
    spark.style.setProperty("--spark-x", `${Math.cos(angle) * distance}px`);
    spark.style.setProperty("--spark-y", `${Math.sin(angle) * distance}px`);
    document.body.appendChild(spark);
    spark.addEventListener("animationend", () => spark.remove(), { once: true });
  });
}

function flashDiscGold() {
  els.disc.classList.remove("disc-gold-flash");
  void els.disc.offsetWidth;
  els.disc.classList.add("disc-gold-flash");
}

function launchShootingStar() {
  const star = document.createElement("span");
  star.className = "shooting-star";
  star.style.top = `${18 + Math.random() * 38}%`;
  star.style.left = "0";
  els.shootingStarLayer.appendChild(star);
  star.addEventListener("animationend", () => star.remove(), { once: true });
}

function emitVisualParticles(amount = 6) {
  const rect = els.disc.getBoundingClientRect();
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;

  Array.from({ length: amount }).forEach((_, index) => {
    const particle = document.createElement("span");
    const angle = (Math.PI * 2 * index) / amount + Math.random() * 0.4;
    const distance = 46 + Math.random() * 82;
    particle.className = "visual-particle";
    particle.style.left = `${originX}px`;
    particle.style.top = `${originY}px`;
    particle.style.setProperty("--particle-x", `${Math.cos(angle) * distance}px`);
    particle.style.setProperty("--particle-y", `${Math.sin(angle) * distance}px`);
    document.body.appendChild(particle);
    particle.addEventListener("animationend", () => particle.remove(), { once: true });
  });
}

function createRainDrops() {
  const drops = document.createDocumentFragment();
  const splashes = document.createDocumentFragment();

  Array.from({ length: 125 }).forEach(() => {
    const drop = document.createElement("span");
    drop.className = "rain-drop";
    drop.style.left = `${Math.random() * 100}%`;
    drop.style.setProperty("--drop-length", `${26 + Math.random() * 34}px`);
    drop.style.setProperty("--drop-speed", `${0.72 + Math.random() * 0.7}s`);
    drop.style.setProperty("--drop-delay", `${Math.random() * -2.8}s`);
    drop.style.setProperty("--drop-opacity", `${0.18 + Math.random() * 0.44}`);
    drop.style.setProperty("--drop-drift", `${-2 + Math.random() * 4}vw`);
    drops.appendChild(drop);
  });

  Array.from({ length: 34 }).forEach(() => {
    const splash = document.createElement("span");
    splash.className = "rain-splash";
    splash.style.setProperty("--ground-height", "14vh");
    splash.style.setProperty("--splash-left", `${Math.random() * 100}%`);
    splash.style.setProperty("--splash-width", `${14 + Math.random() * 34}px`);
    splash.style.setProperty("--splash-speed", `${0.85 + Math.random() * 0.85}s`);
    splash.style.setProperty("--splash-delay", `${Math.random() * -2.4}s`);
    splashes.appendChild(splash);
  });

  els.rainDrops.appendChild(drops);
  els.rainSplashes.appendChild(splashes);
}

function createNoiseSource(context, seconds = 2, intensity = 0.5) {
  const bufferSize = context.sampleRate * seconds;
  const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * intensity;
  }

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

function startAmbientSound(mode) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  stopAmbientSound();
  ambientContext = ambientContext || new AudioContext();
  if (ambientContext.state === "suspended") ambientContext.resume();

  ambientGain = ambientContext.createGain();
  ambientGain.gain.value = 0.35;
  ambientGain.connect(ambientContext.destination);

  const noise = createNoiseSource(ambientContext, mode === "water" ? 3 : 2, 0.55);
  const filter = ambientContext.createBiquadFilter();
  filter.type = mode === "fire" ? "highpass" : "lowpass";
  filter.frequency.value = mode === "rain" ? 1400 : mode === "wind" ? 520 : mode === "fire" ? 900 : 650;
  noise.connect(filter);
  filter.connect(ambientGain);
  noise.start();
  ambientNodes = [noise, filter, ambientGain];
}

function stopAmbientSound() {
  const nodes = ambientNodes;
  ambientNodes = [];
  ambientGain = null;

  nodes.forEach((node) => {
    try {
      if (typeof node.stop === "function") node.stop();
      if (typeof node.disconnect === "function") node.disconnect();
    } catch (error) {
      // Ambient nodes may already be stopped.
    }
  });
}

function setAmbientButtons(mode) {
  const buttons = {
    rain: [els.rainToggle, els.rainToggleText],
    water: [els.waterToggle, els.waterToggleText],
    wind: [els.windToggle, els.windToggleText],
    fire: [els.fireToggle, els.fireToggleText],
  };

  Object.entries(buttons).forEach(([buttonMode, [button, label]]) => {
    const isActive = mode === buttonMode;
    button.setAttribute("aria-pressed", String(isActive));
    label.textContent = isActive ? ambientConfigs[buttonMode].activeLabel : ambientConfigs[buttonMode].label;
  });
}

function clearAmbientBodyClasses() {
  Object.values(ambientConfigs).forEach((config) => {
    document.body.classList.remove(config.bodyClass);
  });
}

async function enterAmbientMode(mode) {
  const config = ambientConfigs[mode];
  if (!config) return;

  ambientMode = mode;
  shouldKeepPlaying = true;
  clearAmbientBodyClasses();
  document.body.classList.add(config.bodyClass);
  setAmbientButtons(mode);
  els.ambientMessageTitle.textContent = config.title;
  els.ambientMessageSubtitle.textContent = config.subtitle;
  els.audio.volume = 0.14;
  startAmbientSound(mode);
  flashDiscGold();
  setStatus(config.status, "ready");

  if (currentTrack) await playCurrent();
}

function exitAmbientMode() {
  ambientMode = null;
  clearAmbientBodyClasses();
  setAmbientButtons(null);
  els.audio.volume = 1;
  stopAmbientSound();
  flashDiscGold();
  setStatus("Reproductor de canciones activo", "ready");
}

async function toggleAmbientMode(mode, source) {
  burstGoldSparks(source);
  if (ambientMode === mode) {
    exitAmbientMode();
  } else {
    await enterAmbientMode(mode);
  }
}

function startVisualLoop() {
  if (visualRaf) return;
  let lastParticleAt = 0;

  function frame(now) {
    const isPlaying = !els.audio.paused && !els.audio.ended;
    const pulse = isPlaying ? Math.sin(now / 180) * 0.5 + 0.5 : 0;
    const bass = isPlaying ? 0.12 + pulse * 0.22 : 0;
    const mid = isPlaying ? 0.1 + pulse * 0.18 : 0;
    const treble = isPlaying ? 0.08 + pulse * 0.14 : 0;
    const energy = isPlaying ? 0.14 + pulse * 0.24 : 0;

    els.visualizer.style.transform = `scale(${1 + energy * 0.035})`;
    els.title.style.opacity = `${0.88 + energy * 0.12}`;
    document.body.style.setProperty("--electric-bass", bass.toFixed(3));
    document.body.style.setProperty("--electric-mid", mid.toFixed(3));
    document.body.style.setProperty("--electric-treble", treble.toFixed(3));
    document.body.style.setProperty("--electric-energy", energy.toFixed(3));

    if (isPlaying && now - lastParticleAt > 1800) {
      lastParticleAt = now;
      els.visualPanel.classList.remove("audio-peak");
      void els.visualPanel.offsetWidth;
      els.visualPanel.classList.add("audio-peak");
      emitVisualParticles(6);
    }

    visualRaf = requestAnimationFrame(frame);
  }

  visualRaf = requestAnimationFrame(frame);
}

function loadDeezerJsonp(url) {
  return new Promise((resolve, reject) => {
    const callbackName = `deezerCallback_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const script = document.createElement("script");
    const requestUrl = new URL(url, window.location.href);
    requestUrl.searchParams.delete("callback");
    requestUrl.searchParams.set("output", "jsonp");
    requestUrl.searchParams.set("callback", callbackName);
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error("Deezer tardo demasiado en responder."));
    }, 9000);

    window[callbackName] = (payload) => {
      resolve(payload);
      cleanup();
    };

    function cleanup() {
      window.clearTimeout(timeout);
      script.remove();
      delete window[callbackName];
    }

    script.onerror = () => {
      cleanup();
      reject(new Error("No se pudo conectar con Deezer."));
    };

    script.src = requestUrl.toString();
    document.body.appendChild(script);
  });
}

async function loadDeezerCatalog() {
  const results = [];
  let nextUrl = DEEZER_SEARCH_URL;

  for (let page = 0; page < 4 && nextUrl; page += 1) {
    const response = await loadDeezerJsonp(nextUrl);
    results.push(...(response.data || []));
    nextUrl = response.next || "";
  }

  return results;
}

async function init() {
  setLoading(true);

  try {
    const catalog = await loadDeezerCatalog();
    tracks = [
      ...new Map(
        catalog.filter(isCeratiPreview).map((track) => {
          const normalized = normalizeTrack(track);
          return [normalized.id, normalized];
        }),
      ).values(),
    ];

    if (tracks.length === 0) {
      throw new Error("No se encontraron previews validas de Gustavo Cerati.");
    }

    await loadTrack(tracks[Math.floor(Math.random() * tracks.length)], false);
    rememberTrack(currentTrack);
    setStatus(`${tracks.length} previews validas encontradas`, "ready");
  } catch (error) {
    els.title.textContent = "No se pudo cargar Deezer";
    els.album.textContent = error.message;
    els.lyricLine.textContent = "Revisa tu conexion e intenta de nuevo.";
    setStatus("Error de conexion o datos insuficientes", "error");
  } finally {
    setLoading(false);
  }
}

function attachAudioEvents() {
  els.audio.addEventListener("timeupdate", () => {
    const currentTime = els.audio.currentTime || 0;
    const duration = getPreviewDuration();
    updateTimeline(currentTime, duration);
  });

  els.audio.addEventListener("loadedmetadata", () => {
    updateTimeline(0, getPreviewDuration());
  });

  els.audio.addEventListener("play", () => {
    els.visualizer.classList.add("is-playing");
    els.playIcon.innerHTML = pausePath;
  });

  els.audio.addEventListener("pause", () => {
    if (shouldKeepPlaying) return;
    els.visualizer.classList.remove("is-playing");
    els.playIcon.innerHTML = playPath;
  });

  els.audio.addEventListener("ended", async () => {
    shouldKeepPlaying = true;
    await nextNavigate();
  });

  els.audio.addEventListener("error", () => {
    shouldKeepPlaying = false;
    els.visualizer.classList.remove("is-playing");
    els.playIcon.innerHTML = playPath;
    setStatus("Este preview no esta disponible, prueba siguiente", "error");
  });
}

els.play.addEventListener("click", () => {
  flashDiscGold();
  burstGoldSparks(els.play);
  if (els.audio.paused) {
    playCurrent();
  } else {
    pauseCurrent();
  }
});

els.next.addEventListener("click", () => navigateWithEffects(els.next, "next"));
els.prev.addEventListener("click", () => navigateWithEffects(els.prev, "previous"));
els.rainToggle.addEventListener("click", () => toggleAmbientMode("rain", els.rainToggle));
els.waterToggle.addEventListener("click", () => toggleAmbientMode("water", els.waterToggle));
els.windToggle.addEventListener("click", () => toggleAmbientMode("wind", els.windToggle));
els.fireToggle.addEventListener("click", () => toggleAmbientMode("fire", els.fireToggle));

els.circularTimeline.addEventListener("click", () => {
  const duration = getPreviewDuration();
  els.audio.currentTime = Math.min(els.audio.currentTime + 5, duration - 0.3);
});

els.progress.addEventListener("input", () => {
  els.audio.currentTime = Number(els.progress.value);
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && shouldKeepPlaying && els.audio.paused) {
    playCurrent();
  }
});

if ("mediaSession" in navigator) {
  [
    ["previoustrack", () => previousNavigate()],
    ["nexttrack", () => nextNavigate()],
    ["play", () => playCurrent()],
    ["pause", () => pauseCurrent()],
  ].forEach(([action, handler]) => {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch (error) {
      // Some browsers expose Media Session partially.
    }
  });
}

els.copyLyric.addEventListener("click", async () => {
  const text = els.lyricLine.textContent.trim();
  flashDiscGold();
  burstGoldSparks(els.copyLyric);

  try {
    await navigator.clipboard.writeText(text);
    setStatus("Frase copiada", "ready");
  } catch (error) {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(els.lyricLine);
    selection.removeAllRanges();
    selection.addRange(range);
    setStatus("Frase seleccionada para copiar", "ready");
  }
});

attachAudioEvents();
createRainDrops();
init();
