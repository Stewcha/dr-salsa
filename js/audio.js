// Sound manager. All file paths come from SALSA_CONFIG.sounds / SALSA_CONFIG.music.
// If a file is missing or fails to load, a tiny built-in synth beep is used instead,
// so the game never breaks because of audio.
(function () {
  "use strict";
  const CFG = window.SALSA_CONFIG;
  const VOL = Object.assign({ sfx: 0.4, music: 0.2 }, CFG.volume);

  let muted = localStorage.getItem("salsa_muted") === "1";
  const savedMusicVol = parseFloat(localStorage.getItem("salsa_music_vol"));
  let musicVol = isNaN(savedMusicVol) ? VOL.music : savedMusicVol;
  const savedSfxVol = parseFloat(localStorage.getItem("salsa_sfx_vol"));
  if (!isNaN(savedSfxVol)) VOL.sfx = savedSfxVol; // sound-effects slider (saved between visits)
  let audioCtx = null;
  let unlocked = false;          // browsers block audio until the first click/key press
  let pendingMusic = null;       // music requested before unlock

  // Fallback beeps: [frequency Hz, seconds] played one after another.
  const SYNTH = {
    click: [[1200, 0.03]], select: [[880, 0.04]], start: [[523, 0.06], [784, 0.1]],
    pause: [[660, 0.06]], unpause: [[880, 0.06]],
    move: [[440, 0.03]], rotate: [[660, 0.04]], land: [[180, 0.06]], hardDrop: [[120, 0.08]],
    clear: [[523, 0.07], [784, 0.09]], virusClear: [[660, 0.05], [990, 0.07]],
    combo: [[523, 0.06], [659, 0.06], [784, 0.06], [1046, 0.12]],
    speedUp: [[660, 0.05], [880, 0.08]], danger: [[988, 0.1], [698, 0.1], [988, 0.1]],
    levelClear: [[523, 0.12], [659, 0.12], [784, 0.12], [1046, 0.3]],
    gameOver: [[392, 0.2], [330, 0.2], [262, 0.4]],
  };

  function beep(name) {
    const notes = SYNTH[name];
    if (!notes) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      let t = audioCtx.currentTime;
      for (const [freq, dur] of notes) {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "square"; o.frequency.value = freq;
        g.gain.setValueAtTime(0.06 * VOL.sfx, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g).connect(audioCtx.destination);
        o.start(t); o.stop(t + dur); t += dur;
      }
    } catch (e) { /* no audio available */ }
  }

  // ---- sound effects ----
  const sfx = {};      // name -> HTMLAudioElement (template)
  const broken = {};   // name -> true if the file failed to load
  for (const [name, src] of Object.entries(CFG.sounds || {})) {
    if (!src) continue;
    const a = new Audio();
    a.preload = "auto";
    a.addEventListener("error", () => (broken[name] = true));
    a.src = src;
    sfx[name] = a;
    if (window.SalsaLoader) {
      window.SalsaLoader.track(new Promise((res) => {
        a.addEventListener("canplaythrough", res, { once: true });
        a.addEventListener("error", res, { once: true });
      }), 3000);
    }
  }

  function play(name) {
    if (muted || !unlocked) return;
    const tpl = sfx[name];
    if (!tpl || broken[name]) return beep(name);
    const a = tpl.cloneNode();
    a.volume = VOL.sfx;
    a.play().catch(() => beep(name));
  }

  // ---- music ----
  const tracks = {};   // name -> HTMLAudioElement
  let current = null;  // name of the track that should be playing
  function track(name) {
    const src = (CFG.music || {})[name];
    if (!src) return null;
    if (!tracks[name]) {
      const a = new Audio(src);
      a.loop = true;
      a.volume = musicVol;
      tracks[name] = a;
    }
    return tracks[name];
  }

  function setMusicVolume(v) {
    musicVol = Math.max(0, Math.min(1, v));
    localStorage.setItem("salsa_music_vol", musicVol);
    for (const a of Object.values(tracks)) a.volume = musicVol;
  }

  function setSfxVolume(v) {
    VOL.sfx = Math.max(0, Math.min(1, v));
    localStorage.setItem("salsa_sfx_vol", VOL.sfx);
  }

  function playMusic(name, restart = true) {
    if (current && current !== name) stopMusic();
    current = name;
    if (!unlocked) { pendingMusic = name; return; }
    if (muted || !name) return;
    const a = track(name);
    if (!a) return;
    if (restart && a.paused) a.currentTime = 0;
    a.play().catch(() => {});
  }
  function pauseMusic() { if (current && tracks[current]) tracks[current].pause(); }
  function resumeMusic() { if (current) playMusic(current, false); }
  function stopMusic() {
    for (const a of Object.values(tracks)) { a.pause(); a.currentTime = 0; }
    current = null;
  }

  function setMuted(m) {
    muted = m;
    localStorage.setItem("salsa_muted", m ? "1" : "0");
    if (m) pauseMusic(); else resumeMusic();
  }

  // Unlock audio on the first user gesture (browser autoplay rules).
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    if (pendingMusic) { const p = pendingMusic; pendingMusic = null; playMusic(p); }
  }
  window.addEventListener("pointerdown", unlock, { capture: true });
  window.addEventListener("keydown", unlock, { capture: true });

  window.SalsaAudio = {
    play, playMusic, pauseMusic, resumeMusic, stopMusic, setMuted, setMusicVolume, setSfxVolume,
    get muted() { return muted; },
    get musicVolume() { return musicVol; },
    get sfxVolume() { return VOL.sfx; },
    // for debugging: which music is playing right now
    get nowPlaying() { const a = current && tracks[current]; return a && !a.paused ? current : null; },
  };
})();
