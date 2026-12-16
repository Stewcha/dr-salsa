(function () {
  "use strict";
  const CFG = window.SALSA_CONFIG;
  // Touch screens get the on-screen buttons + phone sizing (style.css "html.touch-ui").
  // Add ?touch to the address to preview that on a computer.
  if ((window.matchMedia && matchMedia("(pointer: coarse)").matches) || /[?&]touch\b/.test(location.search)) {
    document.documentElement.classList.add("touch-ui");
  }
  const { Board, capsuleCells, randomCapsule, W, H } = window.SalsaLogic;

  const CELL = 36;
  const CLEAR_MS = 280;
  const FALL_MS = 90;
  const DAS_DELAY = 150;
  const DAS_REPEAT = 45;

  const $ = (id) => document.getElementById(id);
  const canvas = $("board");
  const ctx = canvas.getContext("2d");
  const nextCanvas = $("next");
  const nctx = nextCanvas.getContext("2d");
  canvas.width = W * CELL;
  canvas.height = H * CELL;

  // ---- Assets (optional, with fallbacks) ---------------------------------
  function loadImage(src) {
    const p = new Promise((res) => {
      if (!src) return res(null);
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = src;
    });
    // Every image counts toward the loading screen (js/loader.js).
    return window.SalsaLoader ? window.SalsaLoader.track(p) : p;
  }
  const germImgs = [];
  Promise.all(CFG.images.germs.map((s, i) => loadImage(s).then((img) => (germImgs[i] = img))));

  // Her face-expression sheet: one image, many moods. Crop each configured cell into its
  // own square (center-cropped, like object-fit:cover) once up front, cached as data URLs
  // so setMood() stays a simple <img src=...> swap.
  const portraitFrames = {};
  let portraitSheetImg = null;  // kept so other outfits can build their frames later
  const outfitFrames = {};      // outfit name → frames (built once, on first use)
  // Builds one square picture per mood: her upper body (CFG.images.portraitBody) with the
  // mood's face cell from the expression sheet laid exactly over her drawn face. The sheet's
  // faces were drawn to match the full-body art, so only the face changes and the shoulders/
  // cape/potion stay. Without a body image it falls back to the face cell alone, scaled into a
  // square (`scale`/`valign`), with a soft fade so its straight bottom edge doesn't show.
  // Builds one data URL per mood into `frames` (default: the live portraitFrames).
  // bodyCfg = { faceX, faceY, faceScale, fadeBottom } for bodyImg; overImg = drawn on top of the face.
  function buildPortraitFrames(sheetImg, bodyImg, bodyCfg = CFG.images.portraitBody, overImg = null, frames = portraitFrames) {
    if (!sheetImg) return;
    const sheet = CFG.images.portraitSheet;
    const { cols, rows } = sheet;
    const cw = sheetImg.naturalWidth / cols, ch = sheetImg.naturalHeight / rows;
    let side, dx, dy, dw, dh, fadeBottom;
    if (bodyImg) {
      const body = bodyCfg || {};
      side = bodyImg.naturalWidth;
      dw = cw * (body.faceScale || 1); dh = ch * (body.faceScale || 1);
      dx = body.faceX; dy = body.faceY;
      fadeBottom = body.fadeBottom != null ? body.fadeBottom : 0.08;
    } else {
      side = Math.max(cw, ch);
      dw = side * (sheet.scale || 0.92); dh = dw * (ch / cw);
      dx = (side - dw) / 2; dy = (side - dh) * (sheet.valign != null ? sheet.valign : 0.6);
      fadeBottom = sheet.fadeBottom != null ? sheet.fadeBottom : 0.22;
    }
    // The face cell, with its bottom edge faded so it blends into the body (or into nothing).
    const face = document.createElement("canvas");
    face.width = Math.ceil(dw); face.height = Math.ceil(dh);
    const fctx = face.getContext("2d");
    const off = document.createElement("canvas");
    off.width = side; off.height = side;
    const octx = off.getContext("2d");
    for (const [mood, idx] of Object.entries(CFG.images.portrait)) {
      const col = idx % cols, row = Math.floor(idx / cols);
      fctx.clearRect(0, 0, face.width, face.height);
      fctx.drawImage(sheetImg, col * cw, row * ch, cw, ch, 0, 0, dw, dh);
      if (fadeBottom > 0) {
        const y0 = dh * (1 - fadeBottom);
        const fade = fctx.createLinearGradient(0, y0, 0, dh);
        fade.addColorStop(0, "rgba(0,0,0,0)");
        fade.addColorStop(1, "rgba(0,0,0,1)");
        fctx.globalCompositeOperation = "destination-out";
        fctx.fillStyle = fade;
        fctx.fillRect(0, y0, dw, dh - y0 + 1);
        fctx.globalCompositeOperation = "source-over";
      }
      octx.clearRect(0, 0, side, side);
      if (bodyImg) octx.drawImage(bodyImg, 0, 0, side, side);
      octx.drawImage(face, dx, dy);
      if (overImg) octx.drawImage(overImg, 0, 0, side, side);
      frames[mood] = off.toDataURL("image/png");
    }
  }
  // The sheet loads async and may finish well after gameplay has already set a mood — once
  // it's ready, refresh whatever mood is current (defaults to "idle") instead of forcing
  // "idle", so a reaction already in progress doesn't get clobbered.
  Promise.all([
    loadImage(CFG.images.portraitSheet && CFG.images.portraitSheet.src),
    loadImage(CFG.images.portraitBody && CFG.images.portraitBody.src),
    // Also wait for the title banner and the forest background (preloaded into the cache).
    loadImage(CFG.images.herbalistBanner),
    loadImage(CFG.images.background),
  ]).then(([img, body]) => {
    portraitSheetImg = img;
    buildPortraitFrames(img, body);
    outfitFrames.herbalist = Object.assign({}, portraitFrames);
    showMoodImage(currentMood); // redraw only — don't restart/cancel the mood's own timer
  });

  // ---- Sound (see js/audio.js; paths in config.js) -----------------------
  const A = window.SalsaAudio;
  const play = (name) => A.play(name);
  const MUSIC_KEY = "salsa_music";
  function gameTrack() {
    const id = $("musicSelect").value;
    return id === "off" ? null : id;
  }
  function toggleMute() {
    A.setMuted(!A.muted);
    $("muteBtn").textContent = A.muted ? "🔇" : "🔊";
  }

  // ---- Portrait & speech bubble ------------------------------------------
  const MOOD_EMOJI = {
    happy: "🥳", sad: "😵", excited: "🤩", surprised: "😮", nervous: "😬", worried: "😟",
    angry: "😠", confused: "❓", sleepy: "😴", pouting: "😤", shy: "😳", content: "😌",
    uneasy: "😅", determined: "😤", lovestruck: "😍",
  };
  let moodTimer = null;
  let currentMood = "idle";
  const moodLog = []; // debug: history of every setMood() call, see salsaDebug.moodLog
  // Importance of each mood. While a mood is being held (its holdMs hasn't run out), a LESS
  // important mood can't replace it — e.g. the "nervous" check when the next pill spawns
  // can't cut off a "happy" match reaction, and "confused"/"determined" chatter can't stomp a
  // celebration. Equal or higher importance replaces as normal. `force` (clicks, pause,
  // game over, title, new level) always wins; "idle" is a reset and always applies too.
  const MOOD_PRIORITY = {
    idle: 0, sleepy: 1, pouting: 1, confused: 1, angry: 1, determined: 2,
    shy: 2, peaceful: 2, surprised: 2, uneasy: 3, nervous: 3, worried: 3,
    happy: 4, excited: 5, lovestruck: 6, content: 9, sad: 9,
  };
  let moodHeldUntil = 0;
  // Just swaps the picture (no timers, no priority) — also used to redraw once the art loads.
  function showMoodImage(mood) {
    const src = portraitFrames[mood] || portraitFrames.idle;
    const img = $("portrait");
    const fallback = $("portraitFallback");
    if (src) { img.src = src; img.hidden = false; fallback.hidden = true; }
    else {
      img.hidden = true; fallback.hidden = false;
      fallback.textContent = MOOD_EMOJI[mood] || "👩‍⚕️";
    }
  }
  // Returns true if the mood was shown, false if a more important one is still holding —
  // callers use that to skip the matching speech line, so words always match the face.
  function setMood(mood, holdMs, force = false) {
    const now = performance.now();
    if (!force && mood !== "idle" && now < moodHeldUntil &&
        (MOOD_PRIORITY[mood] || 0) < (MOOD_PRIORITY[currentMood] || 0)) return false;
    // A mood with no holdMs sticks until something replaces it (pause, game over, title…).
    moodHeldUntil = mood === "idle" ? 0 : holdMs ? now + holdMs : Infinity;
    // A new, different reaction takes over: drop the old line so the bubble never says
    // something that belongs to the previous face (the caller says a fresh line if it has one).
    // Going back to idle keeps the bubble, so lines still get their full reading time.
    if (mood !== "idle" && mood !== currentMood) hideBubble();
    currentMood = mood;
    moodLog.push(mood);
    if (moodLog.length > 50) moodLog.shift();
    showMoodImage(mood);
    clearTimeout(moodTimer);
    if (holdMs) moodTimer = setTimeout(() => setMood("idle"), holdMs);
    return true;
  }
  // Shrink a one-line HUD value (e.g. "EXTREMELY HARD") until it fits its plaque,
  // instead of wrapping and making the plaque taller. Short words keep the normal size.
  function fitText(el) {
    el.style.fontSize = "";
    const box = el.parentElement;
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (box.scrollWidth > box.clientWidth && size > 9) {
      size -= 1;
      el.style.fontSize = size + "px";
    }
  }
  window.addEventListener("resize", () => fitText($("speedName")));
  if (document.fonts) document.fonts.ready.then(() => fitText($("speedName"))); // web font changes widths
  let sayTimer = null;
  let lastLine = null;
  let lastSpokeAt = -Infinity;
  function hideBubble() {
    if (performance.now() - lastSpokeAt < 100) return; // this line belongs to the new reaction
    clearTimeout(sayTimer);
    $("bubble").classList.remove("show");
  }
  function speak(lines, holdMs) {
    if (!lines || !lines.length) return;
    const bubble = $("bubble");
    // Pick a random line, but not the exact one she said last time (if there is a choice).
    let text = lines[Math.floor(Math.random() * lines.length)];
    if (lines.length > 1) while (text === lastLine) text = lines[Math.floor(Math.random() * lines.length)];
    lastLine = text;
    bubble.textContent = text;
    lastSpokeAt = performance.now();
    bubble.classList.add("show");
    clearTimeout(sayTimer);
    // Bubble stays at least CFG.bubbleMinMs, plus extra time for long lines (easier to read).
    const readMs = (CFG.bubbleMinMs || 4000) + Math.max(0, text.length - 30) * 40;
    sayTimer = setTimeout(() => bubble.classList.remove("show"), Math.max(holdMs || 0, readMs));
  }
  function say(kind, holdMs = 2200) {
    speak(CFG.quotes[kind], holdMs);
  }

  // ---- Game state ---------------------------------------------------------
  const board = new Board(Math.random, CFG.colors.length);
  let state = "title"; // title | play | resolve | paused | levelclear | gameover | ending
  let level = 0, speed = "med", score = 0;
  let hiScore = +localStorage.getItem("salsa_hi") || 0;
  let capsule = null, next = null;
  let placed = 0, dropTimer = 0;
  let phase = null, phaseTimer = 0, clearing = [], chain = 0;
  // Remedy shelf (CFG.remedies): cures counted per color; a remedy in progress parks the
  // falling pill in resumeCapsule and gives it back when the jar has settled.
  let remedyFill = [0, 0, 0], remedyClearing = false, resumeCapsule = null;
  let pausedFrom = null;
  let dangerWarned = false;
  let dangerStreak = 0;
  let lastNearMissAt = -Infinity;
  let lastAngrySaidAt = -Infinity;
  let lastConfusedSaidAt = -Infinity;
  let lastShySaidAt = -Infinity;
  let lastDeterminedSaidAt = -Infinity;
  let lastMismatchSaidAt = -Infinity;

  // True if the board has a run of exactly 3 same-color cells (pill or virus) — one
  // short of a match, same adjacency rule as Board.findMatches().
  // "So close": does the pill you JUST placed sit in a line of exactly 3 same colors
  // (one short of a match)? Only the new pill counts — an old 3-in-a-row elsewhere in
  // the jar does not, or she would say "so close" after a misplaced pill.
  function hasNearMiss(placedCells) {
    const colorAt = (x, y) => (x >= 0 && x < W && y >= 0 && y < H && board.grid[y][x] ? board.grid[y][x].color : null);
    for (const { x, y } of placedCells || []) {
      const col = colorAt(x, y);
      if (col === null) continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        let run = 1;
        for (let k = 1; colorAt(x + dx * k, y + dy * k) === col; k++) run++;
        for (let k = 1; colorAt(x - dx * k, y - dy * k) === col; k++) run++;
        if (run === 3) return true;
      }
    }
    return false;
  }

  function dropInterval() {
    const base = CFG.dropIntervalMs[speed];
    const faster = Math.floor(placed / CFG.speedUpEvery) * CFG.speedUpStepMs;
    return Math.max(CFG.minDropIntervalMs, base - faster);
  }
  function speedMult() { return { low: 1, med: 2, hi: 3 }[speed]; }

  function startGame() {
    level = +$("levelSelect").value;
    speed = $("speedSelect").value;
    score = 0;
    remedyFill = CFG.colors.map(() => 0);
    play("start");
    startLevel();
  }

  function startLevel() {
    const perGrove = CFG.mushroomsPerGrove;
    board.fillViruses(level, Array.isArray(perGrove) && perGrove.length
      ? perGrove[Math.min(level, perGrove.length - 1)] : undefined);
    placed = 0;
    resumeCapsule = null; remedyClearing = false;
    next = randomCapsule(Math.random, CFG.colors.length);
    hideOverlays();
    dangerWarned = false;
    A.playMusic(gameTrack());
    say("start");
    setMood("idle");
    spawn();
    updateHud();
  }

  // End of a resolve: normally the next pill spawns; after a remedy, the pill that was
  // falling when you used it comes back (unless something now sits where it was).
  function finishResolve() {
    const c = resumeCapsule;
    resumeCapsule = null;
    if (c && board.fits(c)) { capsule = c; state = "play"; dropTimer = 0; armIdle(); return; }
    spawn();
  }

  function spawn() {
    capsule = next;
    next = randomCapsule(Math.random, CFG.colors.length);
    dropTimer = 0;
    if (!board.fits(capsule)) return gameOver();
    state = "play";
    checkDanger();
    drawNext();
    armIdle();
  }

  // Warn once when the jar fills up near the top; re-arms when it's cleared again.
  // Escalates her reaction the longer it stays dangerously full.
  function checkDanger() {
    let high = false;
    for (let y = 0; y < 4 && !high; y++) for (let x = 2; x < 6; x++) if (board.grid[y][x]) { high = true; break; }
    if (high) {
      dangerStreak++;
      const shown = setMood(dangerStreak > 1 ? "worried" : "nervous", 2500);
      if (!dangerWarned) { play("danger"); say("danger"); } // the first warning always speaks
      else if (dangerStreak === 2 && shown) say("worried");
    } else {
      dangerStreak = 0;
    }
    dangerWarned = high;
  }

  let lastLockedCells = [];
  function lockCapsule(hard = false) {
    const cells = capsuleCells(capsule);
    lastLockedCells = cells;
    const ok = board.lock(capsule);
    capsule = null;
    const before = dropInterval();
    placed++;
    play(hard ? "hardDrop" : "land");
    if (dropInterval() < before) { play("speedUp"); if (setMood("surprised", 2000)) say("speedUp"); }
    if (!ok) return gameOver();
    if (cells.some((c) => c.y <= 1) && setMood("uneasy", 2000)) say("uneasy");
    state = "resolve";
    chain = 0;
    phase = "check";
    phaseTimer = 0;
  }

  // After a capsule lands: clear matches, drop loose pieces, repeat.
  function resolveStep(dt) {
    phaseTimer -= dt;
    if (phaseTimer > 0) return;
    if (phase === "check") {
      const m = board.findMatches();
      if (m.length) {
        clearing = m;
        chain++;
        phase = "clearing";
        phaseTimer = CLEAR_MS;
        const curedVirus = m.some(({ x, y }) => board.grid[y][x] && board.grid[y][x].type === "virus");
        play(chain > 1 ? "combo" : curedVirus ? "virusClear" : "clear");
        burstAt(m);
        if (chain > 1) {
          say("combo");
          // Bigger chains earn a bigger reaction: 2 = happy, 3 = excited, 4+ = lovestruck.
          setMood(chain >= 4 ? "lovestruck" : chain === 3 ? "excited" : "happy", 2500);
          if (chain >= 4) petalShower(4);
        } else {
          // Every single match gets a reaction too — curing a mushroom is extra exciting.
          setMood(curedVirus ? "excited" : "happy", 2500);
          if (curedVirus) say("cure");
          else if (Math.random() < 0.3) say("clear");
        }
      } else if (board.virusCount() === 0) {
        levelClear();
      } else if (chain > 0 || resumeCapsule) {
        // A match/chain (or a remedy) just finished: she already reacted — no "mismatch"/"so close".
        finishResolve();
      } else {
        // So close! The pill you just placed made 3 in a row — one more for a match.
        if (hasNearMiss(lastLockedCells)) {
          // Good placement. The 4s cooldown only stops her repeating herself — it must never
          // fall through to the "mismatch" line below.
          if (time - lastNearMissAt > 4000 && setMood("surprised", 2000)) { lastNearMissAt = time; say("nearMiss"); }
        } else {
          // An ordinary placement that didn't line anything up — still worth a little reaction.
          // Misplaced pills are the most common event, so she only comments sometimes
          // (1 in 3, at most every 8s) — the confused face still shows every time.
          if (setMood("confused", 1500) && time - lastMismatchSaidAt > 8000 && Math.random() < 0.35) {
            lastMismatchSaidAt = time;
            say("mismatch");
          }
        }
        spawn();
      }
    } else if (phase === "clearing") {
      if (!remedyClearing) countCures(clearing);
      const { viruses, total } = board.clear(clearing);
      clearing = [];
      if (remedyClearing) { remedyClearing = false; updateHud(); }
      else if (total) {
        // Mushrooms are worth 100; plain pill halves a small CFG.pointsPerPill (default 10).
        const pills = total - viruses;
        const perPill = CFG.pointsPerPill == null ? 10 : CFG.pointsPerPill;
        score += (viruses * 100 + pills * perPill) * speedMult() * Math.pow(2, chain - 1);
        updateHud();
      }
      phase = "falling";
      phaseTimer = FALL_MS;
    } else if (phase === "falling") {
      if (board.gravityStep()) phaseTimer = FALL_MS;
      else phase = "check";
    }
  }

  function levelClear() {
    A.stopMusic();
    play("levelClear");
    say("levelClear", 3000);
    score += 1000 * speedMult();
    updateHud();
    if (level >= CFG.maxLevel - 1) return showEnding(); // last grove (shown as maxLevel)
    state = "levelclear";
    setMood("excited", 0, true);
    $("clearMsg").textContent = CFG.birthdayMessage;
    $("clearLevel").textContent = `Grove ${level + 1} healed!`;
    petalShower(6);
    showOverlay("levelClearOverlay");
  }

  // The grand finale: she just cleared the last grove.
  function showEnding() {
    state = "ending";
    setMood("lovestruck", 0, true);
    $("endingTitle").textContent = CFG.endingTitle;
    $("endingMsg").textContent = CFG.endingMessage;
    $("endingScore").textContent = score;
    petalShower(20);
    showOverlay("endingOverlay");
  }

  // Petal burst over the jar — `count` groups of petals.
  function petalShower(count) {
    const r = canvas.getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      window.salsaBurst && window.salsaBurst(r.left + Math.random() * r.width, r.top + Math.random() * r.height * 0.6,
        CFG.colors[i % CFG.colors.length].light, 14);
    }
  }

  function gameOver() {
    state = "gameover";
    capsule = null;
    A.stopMusic();
    play("gameOver");
    say("gameOver", 3000);
    setMood("sad", 0, true);
    $("finalScore").textContent = score;
    showOverlay("gameOverOverlay");
  }

  function nextLevel() {
    level = Math.min(level + 1, CFG.maxLevel - 1);
    startLevel();
  }

  function togglePause() {
    if (state === "play" || state === "resolve") {
      pausedFrom = state; state = "paused";
      A.pauseMusic();
      play("pause");
      clearTimeout(idleTimer);
      setMood("content", 0, true);
      say("pause");
      showOverlay("pauseOverlay");
    } else if (state === "paused") {
      state = pausedFrom;
      hideOverlays();
      play("unpause");
      A.resumeMusic();
      setMood("idle");
      armIdle();
    }
  }

  function updateHud() {
    if (score > hiScore) { hiScore = score; localStorage.setItem("salsa_hi", hiScore); }
    $("score").textContent = score;
    $("hiScore").textContent = hiScore;
    $("levelNum").textContent = level + 1; // shown 1..maxLevel, internal difficulty 0..maxLevel-1
    $("speedName").textContent = SPEED_NAMES[speed];
    fitText($("speedName"));
    $("germCount").textContent = board.virusCount();
    if (typeof updateRemedies === "function") updateRemedies();
  }

  // ---- Player actions -----------------------------------------------------
  // `repeat` is true for DAS auto-repeat (held against a wall) vs. a single tap,
  // so bumping the wall only annoys her when you keep holding into it.
  function move(dx, repeat = false) {
    if (state !== "play") return;
    const n = board.tryMove(capsule, dx, 0);
    if (n) { capsule = n; play("move"); }
    else if (repeat) {
      // DAS can call this many times a second while held — a real cooldown, not a dice roll.
      if (setMood("angry", 1500) && time - lastAngrySaidAt > 2000) { lastAngrySaidAt = time; say("angry"); }
    }
  }
  function rotate(delta) {
    if (state !== "play") return;
    const n = board.tryRotate(capsule, delta);
    if (n) { capsule = n; play("rotate"); }
    else {
      if (setMood("confused", 1500) && time - lastConfusedSaidAt > 2000) { lastConfusedSaidAt = time; say("confused"); }
    }
  }
  function stepDown(hard = false) {
    if (state !== "play") return false;
    const n = board.tryMove(capsule, 0, 1);
    if (n) { capsule = n; return true; }
    lockCapsule(hard);
    return false;
  }
  function hardDrop() {
    if (state !== "play") return;
    // Hard drops happen a lot, so she only comments now and then (cooldown), not every time.
    if (setMood("determined", 1200) && time - lastDeterminedSaidAt > 6000) { lastDeterminedSaidAt = time; say("determined"); }
    while (stepDown(true));
  }

  // ---- Idle reactions (title screen dozing off / AFK mid-game) ------------
  let idleTimer = null;
  function armIdle() {
    clearTimeout(idleTimer);
    if (state === "title") idleTimer = setTimeout(() => { if (setMood("sleepy")) say("sleepy", 3500); }, 12000);
    else if (state === "play") idleTimer = setTimeout(() => { if (setMood("pouting", 2500)) say("pouting"); }, 9000);
  }
  function wakeIdle() {
    if ((state === "title" || state === "play") && (currentMood === "sleepy" || currentMood === "pouting")) setMood("idle");
    armIdle();
  }

  // ---- Input (keyboard + touch buttons share the same "held" map) --------
  const held = {};
  const KEYMAP = {
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
    ArrowDown: "down", KeyS: "down",
    ArrowUp: "rotCW", KeyX: "rotCW", KeyW: "rotCW",
    KeyZ: "rotCCW", KeyQ: "rotCCW",
    Space: "drop",
    KeyP: "pause", Escape: "pause",
    KeyM: "mute",
    Enter: "confirm",
    Digit1: "remedy0", Digit2: "remedy1", Digit3: "remedy2",
    Numpad1: "remedy0", Numpad2: "remedy1", Numpad3: "remedy2",
  };

  function press(action) {
    wakeIdle();
    if (held[action]) return;
    held[action] = { t: 0, repeating: false };
    switch (action) {
      case "left": move(-1); break;
      case "right": move(1); break;
      case "down": stepDown(); dropTimer = 0; break;
      case "rotCW": rotate(-1); break;
      case "rotCCW": rotate(1); break;
      case "drop": hardDrop(); break;
      case "pause": togglePause(); break;
      case "mute": toggleMute(); break;
      case "remedy0": case "remedy1": case "remedy2": useRemedy(+action.slice(-1)); break;
      case "confirm":
        if (state === "title") startGame();
        else if (state === "levelclear") nextLevel();
        else if (state === "gameover") showTitle();
        else if (state === "ending") showTitle();
        else if (state === "paused") togglePause();
        break;
    }
  }
  function release(action) { delete held[action]; }

  window.addEventListener("keydown", (e) => {
    if (overlayKey(e)) return;
    const a = KEYMAP[e.code];
    if (!a) return;
    e.preventDefault();
    press(a);
  });
  window.addEventListener("keyup", (e) => {
    const a = KEYMAP[e.code];
    if (a) release(a);
  });
  window.addEventListener("blur", () => { for (const k in held) delete held[k]; });

  // She notices when you leave (other tab / window / minimized) and come back — CFG.welcomeBack.
  let awayAt = null;
  function goneAway() { if (awayAt === null) awayAt = performance.now(); }
  function cameBack() {
    if (awayAt === null || document.hidden) return;
    const away = performance.now() - awayAt;
    awayAt = null;
    const wb = CFG.welcomeBack;
    if (!wb || away < (wb.minAwayMs || 3000)) return;
    const moods = wb.moods && wb.moods.length ? wb.moods : ["surprised"];
    setMood(moods[Math.floor(Math.random() * moods.length)], wb.holdMs || 2500); // normal priority: keeps the pause face
    speak(wb.lines, wb.holdMs || 2500);
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? goneAway() : cameBack()));

  // Phone turned sideways: the "turn your phone upright" screen covers the game (style.css
  // .rotate-hint), so pause instead of letting pills fall unseen.
  if (window.matchMedia) {
    const sideways = matchMedia("(orientation: landscape) and (max-height: 500px)");
    const onRotate = () => {
      if (sideways.matches && document.documentElement.classList.contains("touch-ui") && state === "play") togglePause();
    };
    if (sideways.addEventListener) sideways.addEventListener("change", onRotate);
    else if (sideways.addListener) sideways.addListener(onRotate);
  }
  window.addEventListener("blur", goneAway);
  window.addEventListener("focus", cameBack);

  document.querySelectorAll("[data-action]").forEach((btn) => {
    const a = btn.dataset.action;
    btn.addEventListener("pointerdown", (e) => { e.preventDefault(); btn.setPointerCapture(e.pointerId); press(a); });
    const up = () => release(a);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointercancel", up);
  });

  function handleHeld(dt) {
    for (const a of ["left", "right", "down"]) {
      const h = held[a];
      if (!h) continue;
      h.t += dt;
      if (a === "down") {
        while (h.t >= CFG.softDropMs) { h.t -= CFG.softDropMs; dropTimer = 0; if (!stepDown()) break; }
      } else {
        const limit = h.repeating ? DAS_REPEAT : DAS_DELAY;
        if (h.t >= limit) { h.t -= limit; h.repeating = true; move(a === "left" ? -1 : 1, true); }
      }
    }
  }

  // ---- Overlays -----------------------------------------------------------
  function showOverlay(id) {
    hideOverlays();
    $(id).hidden = false;
  }
  function hideOverlays() {
    document.querySelectorAll(".overlay").forEach((o) => (o.hidden = true));
    // so Space/Enter don't re-click a focused button
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function showTitle() {
    state = "title";
    board.reset();
    capsule = null;
    A.playMusic("title");
    setMood("idle");
    updateHud();
    showOverlay("titleOverlay");
    armIdle();
  }

  $("startBtn").onclick = startGame;
  $("nextBtn").onclick = nextLevel;
  $("retryBtn").onclick = showTitle;
  $("endingBtn").onclick = showTitle;
  $("resumeBtn").onclick = togglePause;
  $("quitBtn").onclick = showTitle;
  $("muteBtn").onclick = toggleMute;
  $("muteBtn").textContent = A.muted ? "🔇" : "🔊";

  // Music choice (like the original's music select). Changing it previews the track.
  for (const c of CFG.musicChoices) {
    const o = document.createElement("option");
    o.value = c.id; o.textContent = c.label;
    $("musicSelect").appendChild(o);
  }
  const savedMusic = localStorage.getItem(MUSIC_KEY);
  if (savedMusic && CFG.musicChoices.some((c) => c.id === savedMusic)) $("musicSelect").value = savedMusic;
  $("musicSelect").addEventListener("change", () => {
    localStorage.setItem(MUSIC_KEY, $("musicSelect").value);
    const track = gameTrack();
    if (track) A.playMusic(track);
    else A.stopMusic();
  });

  // Keep the "Pace" stat in sync with the Speed dropdown, even before a game starts.
  speed = $("speedSelect").value;
  $("speedSelect").addEventListener("change", () => {
    speed = $("speedSelect").value;
    updateHud();
    reactToSpeed();
  });
  // She has opinions about difficulty — see CFG.speedReaction in config.js.
  let lastSpeedSaidAt = -Infinity;
  function reactToSpeed() {
    const r = CFG.speedReaction && CFG.speedReaction[$("speedSelect").value];
    if (!r || state !== "title") return;
    lastSpeedSaidAt = time;
    setMood(r.mood, r.holdMs, true);
    speak(r.lines, r.holdMs);
  }
  // Hover (mouse) or tap/focus (phone, keyboard) — same cooldown, so one tap = one reaction.
  const speedPeek = () => { if (time - lastSpeedSaidAt > 2500) reactToSpeed(); };
  $("speedSelect").addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") speedPeek(); });
  $("speedSelect").addEventListener("focus", speedPeek);

  // Every button clicks; every dropdown change makes a "select" blip.
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b && b.id !== "startBtn" && !b.dataset.action) play("click");
  });
  document.querySelectorAll("select").forEach((sel) => sel.addEventListener("change", () => play("select")));
  $("pauseBtn").onclick = togglePause;
  $("helpBtn").onclick = () => { $("controlsModal").hidden = false; };
  $("closeControls").onclick = () => { $("controlsModal").hidden = true; };
  $("controlsModal").addEventListener("click", (e) => { if (e.target.id === "controlsModal") $("controlsModal").hidden = true; });
  $("tutorialBtn").onclick = () => { $("tutorialModal").hidden = false; };
  $("closeTutorial").onclick = () => { $("tutorialModal").hidden = true; };
  $("tutorialModal").addEventListener("click", (e) => { if (e.target.id === "tutorialModal") $("tutorialModal").hidden = true; });
  $("musicVolume").value = Math.round(A.musicVolume * 100);
  $("musicVolume").addEventListener("input", (e) => A.setMusicVolume(+e.target.value / 100));
  $("sfxVolume").value = Math.round(A.sfxVolume * 100);
  $("sfxVolume").addEventListener("input", (e) => A.setSfxVolume(+e.target.value / 100));
  $("sfxVolume").addEventListener("change", () => play("click")); // let go → hear the new level
  $("gameTitle").textContent = CFG.title;
  $("gameSubtitle").textContent = CFG.subtitle || "";
  $("titleSub").textContent = CFG.subtitle || "";
  if (CFG.images.background) $("bg").style.backgroundImage = `url("${CFG.images.background}")`;
  if (CFG.images.herbalistBanner) {
    const banner = $("titleBanner");
    banner.onerror = () => { banner.hidden = true; };
    banner.src = CFG.images.herbalistBanner;
    banner.hidden = false;
  }
  // Easter egg: click the credit line → the title-screen picture cycles through her outfits
  // (CFG.creditsClick.outfits: herbalist → doctor → winter → red → …).
  const outfits = ((CFG.creditsClick || {}).outfits || []).filter((o) => o && o.src);
  outfits.slice(1).forEach((o) => { // preload, so every swap is instant
    loadImage(o.src);
    if (o.portraitBody) { loadImage(o.portraitBody.src); loadImage(o.portraitBody.over); }
  });
  let outfitIndex = 0;
  // The round portrait wears the same outfit: its body (and optional "over" layer) is swapped
  // under the same 16 expressions. Frames are built once per outfit and cached.
  function setPortraitOutfit(o) {
    const pb = o.portraitBody;
    const apply = (frames) => { Object.assign(portraitFrames, frames); showMoodImage(currentMood); };
    if (outfitFrames[o.name]) return apply(outfitFrames[o.name]);
    if (!portraitSheetImg) return;            // sheet not loaded yet: keep the current look
    if (!pb) return apply(outfitFrames.herbalist || {});
    Promise.all([loadImage(pb.src), loadImage(pb.over)]).then(([body, over]) => {
      if (!body) return;                      // missing picture: keep the current look
      const frames = {};
      buildPortraitFrames(portraitSheetImg, body, pb, over, frames);
      outfitFrames[o.name] = frames;
      if (outfits[outfitIndex] === o) apply(frames); // still the chosen outfit?
    });
  }
  if ($("credits") && outfits.length > 1) {
    $("credits").classList.add("clickable");
    $("credits").addEventListener("click", () => {
      outfitIndex = (outfitIndex + 1) % outfits.length;
      const o = outfits[outfitIndex];
      const banner = $("titleBanner");
      banner.src = o.src;
      banner.hidden = false;
      banner.classList.remove("outfit-swap"); void banner.offsetWidth; banner.classList.add("outfit-swap");
      play("click");
      const r = banner.getBoundingClientRect();
      if (r.width && window.salsaBurst) window.salsaBurst(r.left + r.width / 2, r.top + r.height / 2, o.burst || "#ffffff", 18);
      setPortraitOutfit(o);
      if (o.mood && setMood(o.mood, CFG.creditsClick.holdMs || 2500, true) && o.lines) speak(o.lines, 3000);
    });
  }

  // Click her full portrait for a bigger look.
  $("titleBanner").addEventListener("click", () => {
    $("avatarLightboxImg").src = $("titleBanner").src;
    $("avatarLightbox").hidden = false;
  });
  $("avatarLightbox").addEventListener("click", () => { $("avatarLightbox").hidden = true; });

  // ---- Puzzle easter egg (CFG.puzzle) --------------------------------------
  // Lightbox → "🧩 Make it a puzzle!" → the full-body picture (current outfit) is cut into
  // jigsaw pieces scattered around a frame; drag each one near its spot and it snaps in.
  // Piece positions are kept in "picture units" (the picture is PZ_H units tall), so the
  // layout can be rescaled on window resize without losing progress.
  const PZ = CFG.puzzle;
  const PZ_H = 900;
  let puzzleOpen = false;
  if (!PZ) $("puzzleBtn").hidden = true;
  else {
    const pz = { pieces: [], done: false, started: 0, z: 10, hint: false, lastSnapTalk: 0, faceTimer: null, clock: null };
    const pzLast = {};
    const pick = (lines, key) => {
      if (!lines || !lines.length) return "";
      let t = lines[Math.floor(Math.random() * lines.length)];
      if (lines.length > 1) while (t === pzLast[key]) t = lines[Math.floor(Math.random() * lines.length)];
      return (pzLast[key] = t);
    };
    // Mini Salsa in the puzzle bar (the real portrait is hidden under the puzzle screen).
    function pzTalk(mood, lines, key, holdMs = 2000) {
      const face = portraitFrames[mood] || portraitFrames.idle;
      if (face) $("puzzleFace").src = face;
      setMood(mood, holdMs, true); // keep the real portrait in step
      clearTimeout(pz.faceTimer);
      pz.faceTimer = setTimeout(() => { if (portraitFrames.idle) $("puzzleFace").src = portraitFrames.idle; }, holdMs);
      const text = pick(lines, key);
      if (text) $("puzzleSay").textContent = text;
    }
    const fmtTime = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    const bestKey = (sz) => `${sz.cols}x${sz.rows}`;
    const bests = () => { try { return JSON.parse(localStorage.getItem("salsa_puzzle_best")) || {}; } catch (e) { return {}; } };
    PZ.sizes.forEach((sz, i) => {
      const o = document.createElement("option");
      o.value = i; o.textContent = sz.label;
      $("puzzleSize").appendChild(o);
    });
    $("puzzleSize").value = +localStorage.getItem("salsa_puzzle_size") || 0;

    // One jigsaw edge from (x0,y0) to (x1,y1); bump = +1 tab out, -1 hole in, 0 flat border.
    function edge(ctx, x0, y0, x1, y1, bump, th) {
      const L = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / L, dy = (y1 - y0) / L;
      const nx = dy * bump, ny = -dx * bump; // outward normal × bump
      const P = (u, v) => [x0 + dx * u * L + nx * v * th, y0 + dy * u * L + ny * v * th];
      if (!bump) { ctx.lineTo(x1, y1); return; }
      ctx.lineTo(...P(0.37, 0));
      ctx.bezierCurveTo(...P(0.42, 0), ...P(0.44, 0.25), ...P(0.40, 0.45));
      ctx.bezierCurveTo(...P(0.33, 0.78), ...P(0.40, 1.0), ...P(0.50, 1.0));
      ctx.bezierCurveTo(...P(0.60, 1.0), ...P(0.67, 0.78), ...P(0.60, 0.45));
      ctx.bezierCurveTo(...P(0.56, 0.25), ...P(0.58, 0), ...P(0.63, 0));
      ctx.lineTo(x1, y1);
    }

    // pz.custom = the player's own picture (object URL / link), or null = her title picture.
    function buildPuzzle() {
      const img = new Image();
      img.onload = () => makePieces(img);
      img.src = pz.custom || $("titleBanner").src;
    }
    function useCustomPicture(src, isLink) {
      const img = new Image();
      if (isLink) img.crossOrigin = "anonymous"; // without it the pieces can't be cut (tainted canvas)
      img.onload = () => {
        if (pz.customIsBlob) URL.revokeObjectURL(pz.custom);
        pz.custom = src; pz.customIsBlob = !isLink;
        $("puzzleSalsaBtn").hidden = false;
        $("puzzleUrl").hidden = true;
        makePieces(img);
        pzTalk(PZ.customMood, PZ.customLines, "custom", 2500);
      };
      img.onerror = () => {
        if (!isLink) URL.revokeObjectURL(src);
        pzTalk("confused", PZ.badLinkLines, "bad", 3000);
      };
      img.src = src;
    }
    const useFile = (f) => { if (f && f.type.startsWith("image/")) useCustomPicture(URL.createObjectURL(f), false); };
    function makePieces(img) {
      const stage = $("puzzleStage");
      stage.querySelectorAll(".puzzle-piece").forEach((p) => p.remove());
      const sz = PZ.sizes[+$("puzzleSize").value] || PZ.sizes[0];
      const aspect = img.naturalWidth / img.naturalHeight;
      // Wide picture: turn the grid sideways so pieces stay roughly square.
      const cols = aspect > 1 ? Math.max(sz.cols, sz.rows) : Math.min(sz.cols, sz.rows);
      const rows = sz.cols * sz.rows / cols;
      // Picture units: the long side is about PZ_H (a very wide photo shouldn't get huge).
      const BH = Math.round(aspect > 1 ? PZ_H / aspect * 1.4 : PZ_H), BW = Math.round(BH * aspect);
      // The picture: her body on a soft green glow, so no piece is just empty air.
      const src = document.createElement("canvas");
      src.width = BW; src.height = BH;
      const g = src.getContext("2d");
      const bg = PZ.background || ["#5f9e6e", "#1f4a2e"];
      const grad = g.createRadialGradient(BW / 2, BH * 0.45, 10, BW / 2, BH * 0.45, Math.max(BW, BH) * 0.7);
      grad.addColorStop(0, bg[0]); grad.addColorStop(1, bg[1]);
      g.fillStyle = grad; g.fillRect(0, 0, BW, BH);
      const pad = pz.custom ? 0 : BH * 0.03; // her picture has a see-through background
      g.drawImage(img, pad, pad, BW - pad * 2, BH - pad * 2);
      // Faded copy for the Hint button.
      const ghost = document.createElement("canvas");
      ghost.width = BW; ghost.height = BH;
      const gg = ghost.getContext("2d");
      gg.globalAlpha = 0.3; gg.drawImage(src, 0, 0);
      $("puzzleFrame").style.setProperty("--ghost", `url("${ghost.toDataURL()}")`);

      const w = BW / cols, h = BH / rows, t = Math.min(w, h) * 0.22;
      const rnd = () => (Math.random() < 0.5 ? 1 : -1);
      const hE = [...Array(rows)].map(() => [...Array(cols)].map(rnd)); // edge under (c,r)
      const vE = [...Array(rows)].map(() => [...Array(cols)].map(rnd)); // edge right of (c,r)
      pz.pieces = [];
      pz.BW = BW; pz.BH = BH; pz.w = w; pz.h = h; pz.t = t;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const cv = document.createElement("canvas");
        cv.width = Math.ceil(w + t * 2); cv.height = Math.ceil(h + t * 2);
        cv.className = "puzzle-piece";
        const ctx = cv.getContext("2d", { willReadFrequently: true });
        const top = r === 0 ? 0 : -hE[r - 1][c], right = c === cols - 1 ? 0 : vE[r][c];
        const bottom = r === rows - 1 ? 0 : hE[r][c], left = c === 0 ? 0 : -vE[r][c - 1];
        ctx.beginPath();
        ctx.moveTo(t, t);
        edge(ctx, t, t, t + w, t, top, t);
        edge(ctx, t + w, t, t + w, t + h, right, t);
        edge(ctx, t + w, t + h, t, t + h, bottom, t);
        edge(ctx, t, t + h, t, t, left, t);
        ctx.closePath();
        ctx.save(); ctx.clip();
        ctx.drawImage(src, -(c * w - t), -(r * h - t));
        ctx.restore();
        ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255, 240, 200, 0.55)"; ctx.stroke();
        stage.appendChild(cv);
        const piece = { el: cv, ctx, c, r, x: 0, y: 0, hx: c * w - t, hy: r * h - t, placed: false };
        piece.g = { pieces: [piece], placed: false }; // pieces that stick together move as one group
        pz.pieces.push(piece);
      }
      pz.at = (c, r) => pz.pieces[r * cols + c];
      pz.done = false; pz.started = performance.now();
      $("puzzleFrame").classList.remove("done"); // the Hint button keeps its on/off state
      layoutPuzzle(true);
      updatePuzzleInfo();
    }

    // Fit the frame in the stage; scatter = also throw the pieces around it.
    function layoutPuzzle(scatter) {
      const stage = $("puzzleStage"), SW = stage.clientWidth, SH = stage.clientHeight;
      if (!pz.pieces.length || !SW) return;
      const aspect = pz.BW / pz.BH;
      let H = SH * 0.86, W = H * aspect;
      const maxW = SW * (SW >= 700 ? 0.42 : 0.62); // leave room beside it for the pieces
      if (W > maxW) { W = maxW; H = W / aspect; }
      const s = H / pz.BH, fx = (SW - W) / 2, fy = (SH - H) / 2;
      Object.assign(pz, { s, fx, fy, SW, SH });
      Object.assign($("puzzleFrame").style, { left: fx + "px", top: fy + "px", width: W + "px", height: H + "px" });
      const pw = pz.w + pz.t * 2, ph = pz.h + pz.t * 2;
      const minX = -fx / s, minY = -fy / s, maxX = (SW - fx) / s - pw, maxY = (SH - fy) / s - ph;
      for (const p of pz.pieces) {
        if (p.placed) { p.x = p.hx; p.y = p.hy; }
        else if (scatter) {
          // Prefer a spot outside the frame; on a narrow screen anywhere will do.
          for (let i = 0; i < 40; i++) {
            p.x = minX + Math.random() * (maxX - minX);
            p.y = minY + Math.random() * (maxY - minY);
            const overlap = p.x + pw > 0 && p.x < pz.BW && p.y + ph > 0 && p.y < pz.BH;
            if (!overlap) break;
          }
          p.el.style.zIndex = ++pz.z;
        }
        Object.assign(p.el.style, { width: pw * s + "px", height: ph * s + "px" });
      }
      // Keep every loose group on screen, moving the whole group together.
      for (const g of new Set(pz.pieces.map((p) => p.g))) {
        if (!g.placed) {
          const xs = g.pieces.map((q) => q.x), ys = g.pieces.map((q) => q.y);
          const fit = (lo, hi, min, max) => (lo < min ? min - lo : hi > max ? Math.max(min - lo, max - hi) : 0);
          shiftGroup(g, fit(Math.min(...xs), Math.max(...xs), minX, maxX), fit(Math.min(...ys), Math.max(...ys), minY, maxY));
        }
        g.pieces.forEach(placePieceEl);
      }
    }
    function shiftGroup(g, dx, dy) { for (const q of g.pieces) { q.x += dx; q.y += dy; } }
    function placePieceEl(p) {
      p.el.style.left = pz.fx + p.x * pz.s + "px";
      p.el.style.top = pz.fy + p.y * pz.s + "px";
    }
    function updatePuzzleInfo() {
      const n = pz.pieces.filter((p) => p.placed).length;
      const end = pz.done ? pz.doneAt : performance.now();
      $("puzzleInfo").textContent = `${n} / ${pz.pieces.length} · ⏱ ${fmtTime(end - pz.started)}`;
    }

    // Dragging: find the top piece under the pointer that isn't see-through there; its whole
    // group (pieces already stuck together) comes along.
    let drag = null;
    $("puzzleStage").addEventListener("pointerdown", (e) => {
      if (pz.done) return;
      const sr = $("puzzleStage").getBoundingClientRect();
      const px = e.clientX - sr.left, py = e.clientY - sr.top;
      const hits = pz.pieces.filter((p) => !p.placed).sort((a, b) => b.el.style.zIndex - a.el.style.zIndex);
      for (const p of hits) {
        const lx = (px - pz.fx) / pz.s - p.x, ly = (py - pz.fy) / pz.s - p.y;
        if (lx < 0 || ly < 0 || lx >= p.el.width || ly >= p.el.height) continue;
        if (p.ctx.getImageData(lx | 0, ly | 0, 1, 1).data[3] < 20) continue;
        drag = { p, ox: lx, oy: ly, id: e.pointerId };
        const z = ++pz.z;
        for (const q of p.g.pieces) { q.el.style.zIndex = z; q.el.classList.add("dragging"); }
        $("puzzleStage").setPointerCapture(e.pointerId);
        break;
      }
    });
    $("puzzleStage").addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const sr = $("puzzleStage").getBoundingClientRect();
      const p = drag.p, pw = p.el.width, ph = p.el.height;
      let x = (e.clientX - sr.left - pz.fx) / pz.s - drag.ox;
      let y = (e.clientY - sr.top - pz.fy) / pz.s - drag.oy;
      // Keep at least a bit of the grabbed piece on screen.
      x = Math.min(Math.max(x, -pz.fx / pz.s - pw / 2), (pz.SW - pz.fx) / pz.s - pw / 2);
      y = Math.min(Math.max(y, -pz.fy / pz.s - ph / 2), (pz.SH - pz.fy) / pz.s - ph / 2);
      shiftGroup(p.g, x - p.x, y - p.y);
      p.g.pieces.forEach(placePieceEl);
    });
    // Glue group `g` onto group `into` (g has already been moved into line).
    function mergeGroups(g, into) {
      for (const q of g.pieces) { q.g = into; into.pieces.push(q); }
    }
    function flash(pieces) {
      for (const q of pieces) { q.el.classList.remove("snap"); void q.el.offsetWidth; q.el.classList.add("snap"); }
    }
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      let g = drag.p.g;
      drag = null;
      g.pieces.forEach((q) => q.el.classList.remove("dragging"));
      const thr = Math.min(pz.w, pz.h) * 0.3, total = pz.pieces.length;
      const before = pz.pieces.filter((q) => q.placed).length;
      let joined = false;
      // 1) Stick to any matching neighbor piece that sits next to it the right way — anywhere.
      for (let again = true; again;) {
        again = false;
        for (const q of g.pieces) {
          for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = pz.at(q.c + dc, q.r + dr);
            if (!n || q.c + dc < 0 || q.r + dr < 0 || n.c !== q.c + dc || n.g === g) continue;
            const wantX = n.x - (n.hx - q.hx), wantY = n.y - (n.hy - q.hy); // where q should be
            if (Math.hypot(q.x - wantX, q.y - wantY) > thr) continue;
            shiftGroup(g, wantX - q.x, wantY - q.y);
            const into = n.g;
            mergeGroups(g, into);
            g = into; joined = true; again = true;
            break;
          }
          if (again) break;
        }
      }
      // 2) Into the frame: near its right spot, or every piece joined into one.
      if (!g.placed && (g.pieces.length === total || g.pieces.some((q) => Math.hypot(q.x - q.hx, q.y - q.hy) < thr))) g.placed = true;
      if (g.placed) {
        for (const q of g.pieces) {
          q.x = q.hx; q.y = q.hy; q.placed = true;
          q.el.classList.add("placed"); q.el.style.zIndex = 1;
        }
      } else {
        const z = ++pz.z;
        g.pieces.forEach((q) => { q.el.style.zIndex = z; });
      }
      g.pieces.forEach(placePieceEl);
      const n = pz.pieces.filter((q) => q.placed).length;
      if (!joined && n === before) return;
      flash(g.pieces);
      play("land");
      updatePuzzleInfo();
      if (n === total) return winPuzzle();
      const now = performance.now(), half = Math.ceil(total / 2);
      if (before < half && n >= half) pzTalk(PZ.halfMood, PZ.halfLines, "half", 2500);
      else if (now - pz.lastSnapTalk > 2500 && Math.random() < 0.45) { pz.lastSnapTalk = now; pzTalk(PZ.snapMood, PZ.snapLines, "snap", 1500); }
    };
    $("puzzleStage").addEventListener("pointerup", endDrag);
    $("puzzleStage").addEventListener("pointercancel", endDrag);

    function winPuzzle() {
      pz.done = true; pz.doneAt = performance.now();
      updatePuzzleInfo();
      $("puzzleFrame").classList.add("done");
      play("levelClear");
      const fr = $("puzzleFrame").getBoundingClientRect();
      for (let i = 0; i < 14; i++) {
        window.salsaBurst && window.salsaBurst(fr.left + Math.random() * fr.width, fr.top + Math.random() * fr.height,
          i % 2 ? "#ffd36e" : CFG.colors[i % CFG.colors.length].light, 14);
      }
      const ms = pz.doneAt - pz.started, sz = PZ.sizes[+$("puzzleSize").value] || PZ.sizes[0];
      const b = bests(), key = bestKey(sz), isBest = !b[key] || ms < b[key];
      if (isBest) { b[key] = ms; localStorage.setItem("salsa_puzzle_best", JSON.stringify(b)); }
      const lines = isBest && PZ.bestLines ? PZ.bestLines.map((l) => l.split("{time}").join(fmtTime(ms))) : PZ.winLines;
      pzTalk(PZ.winMood, lines, "win", 5000);
      $("puzzleInfo").textContent += isBest ? " 🏆" : ` (best ${fmtTime(b[key])})`;
    }

    function openPuzzle() {
      $("avatarLightbox").hidden = true;
      $("puzzleScreen").hidden = false;
      puzzleOpen = true;
      $("puzzleSay").textContent = "";
      buildPuzzle();
      pzTalk(PZ.startMood, PZ.startLines, "start", 2500);
      clearInterval(pz.clock);
      pz.clock = setInterval(() => { if (!pz.done) updatePuzzleInfo(); }, 1000);
    }
    function closePuzzle() {
      $("puzzleScreen").hidden = true;
      puzzleOpen = false;
      clearInterval(pz.clock);
      clearTimeout(pz.faceTimer);
      const started = pz.pieces.some((p) => p.placed);
      if (!pz.done && started && setMood(PZ.quitMood, 2500, true)) speak(PZ.quitLines, 3000);
      armIdle();
    }
    pz.close = closePuzzle;
    $("puzzleBtn").addEventListener("click", (e) => { e.stopPropagation(); openPuzzle(); });
    $("puzzleClose").addEventListener("click", closePuzzle);
    $("puzzleShuffle").addEventListener("click", () => { buildPuzzle(); pzTalk(PZ.startMood, PZ.startLines, "start", 2500); });
    $("puzzleSize").addEventListener("change", () => {
      localStorage.setItem("salsa_puzzle_size", $("puzzleSize").value);
      buildPuzzle();
    });
    $("puzzleHint").addEventListener("click", () => {
      pz.hint = !pz.hint;
      $("puzzleHint").classList.toggle("on", pz.hint);
      $("puzzleFrame").classList.toggle("hint", pz.hint);
      if (pz.hint) pzTalk(PZ.hintMood, PZ.hintLines, "hint", 2000);
    });
    window.addEventListener("resize", () => { if (puzzleOpen) layoutPuzzle(false); });
    // Your own picture: 📁 file, 🔗 link, drag & drop a file, or Ctrl+V paste.
    $("puzzleFileBtn").addEventListener("click", () => $("puzzleFile").click());
    $("puzzleFile").addEventListener("change", (e) => { useFile(e.target.files[0]); e.target.value = ""; });
    $("puzzleLinkBtn").addEventListener("click", () => {
      $("puzzleUrl").hidden = !$("puzzleUrl").hidden;
      if (!$("puzzleUrl").hidden) $("puzzleUrl").focus();
    });
    $("puzzleUrl").addEventListener("keydown", (e) => {
      const url = $("puzzleUrl").value.trim();
      if (e.key === "Enter" && url) useCustomPicture(url, !url.startsWith("data:"));
    });
    $("puzzleSalsaBtn").addEventListener("click", () => {
      if (pz.customIsBlob) URL.revokeObjectURL(pz.custom);
      pz.custom = null; $("puzzleSalsaBtn").hidden = true;
      buildPuzzle();
      pzTalk(PZ.startMood, PZ.startLines, "start", 2500);
    });
    const scr = $("puzzleScreen");
    scr.addEventListener("dragover", (e) => { e.preventDefault(); scr.classList.add("dropping"); });
    scr.addEventListener("dragleave", (e) => { if (e.target === scr || !scr.contains(e.relatedTarget)) scr.classList.remove("dropping"); });
    scr.addEventListener("drop", (e) => {
      e.preventDefault(); scr.classList.remove("dropping");
      const f = e.dataTransfer.files[0];
      if (f) return useFile(f);
      const url = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
      if (url) useCustomPicture(url.trim(), true);
    });
    document.addEventListener("paste", (e) => {
      if (!puzzleOpen || e.target === $("puzzleUrl")) return;
      const item = [...e.clipboardData.items].find((i) => i.type.startsWith("image/"));
      if (item) return useFile(item.getAsFile());
      const text = e.clipboardData.getData("text").trim();
      if (/^(https?:|data:image)/.test(text)) useCustomPicture(text, text.startsWith("http"));
    });
    window.salsaPuzzle = pz; // debug
  }
  // Esc closes the puzzle / big picture; other keys don't reach the game behind them.
  function overlayKey(e) {
    if (puzzleOpen) { if (e.code === "Escape") window.salsaPuzzle.close(); return true; }
    if (!$("avatarLightbox").hidden) { if (e.code === "Escape") $("avatarLightbox").hidden = true; return true; }
    return false;
  }
  // Random face for hovering/clicking her portrait — CFG.portraitClick.moods (or old .mood).
  function portraitMood() {
    const pc = CFG.portraitClick || {};
    const list = pc.moods && pc.moods.length ? pc.moods : [pc.mood || "shy"];
    return list[Math.floor(Math.random() * list.length)];
  }
  // A little life in the wreath: hover/tap her portrait for a shy/peaceful reaction.
  // (Mouse only — on a phone a tap is handled by the click listener below instead.)
  document.querySelector(".wreath").addEventListener("pointerenter", (e) => {
    if (state === "gameover" || e.pointerType === "touch") return;
    if (!setMood(portraitMood(), 2000)) return;
    if (time - lastShySaidAt > 2000) { lastShySaidAt = time; say("shy"); }
  });
  // ---- Remedy shelf (CFG.remedies) ----------------------------------------
  const colorName = (i) => { const n = CFG.colors[i].name || ""; return n.charAt(0).toUpperCase() + n.slice(1); };
  const withColor = (lines, i) => (lines || []).map((l) => l.split("{color}").join(colorName(i)));
  function remedyCost() { const R = CFG.remedies; return R ? R.cost[speed] || 0 : 0; }
  function countCures(cells) {
    const R = CFG.remedies;
    if (!R) return;
    for (const { x, y } of cells) {
      const c = board.grid[y][x];
      if (!c || c.type !== "virus") continue;
      const before = remedyFill[c.color];
      remedyFill[c.color] = Math.min(R.curesToFill, before + 1);
      if (before < R.curesToFill && remedyFill[c.color] === R.curesToFill) {
        play("speedUp");
        speak(withColor(R.readyLines, c.color), 3000);
      }
    }
  }
  function useRemedy(i) {
    const R = CFG.remedies;
    if (!R) return;
    if (state !== "play" || !capsule) {
      // Not playing right now (title, pause, between groves): explain instead. Mid-match: ignore.
      if (state === "resolve") return;
      // Every explain+price pairing, so speak()'s "never the same line twice" rule applies.
      const ex = withColor(R.explainLines, i), pr = R.priceLines && R.priceLines.length ? R.priceLines : [""];
      const lines = [];
      for (const e of ex) for (const p of pr) lines.push((e + " " + p).trim());
      if (!lines.length) return;
      setMood(R.explainMood || "determined", 4000, true);
      speak(lines, 4500);
      return;
    }
    if (remedyFill[i] < R.curesToFill) { speak(withColor(R.notReadyLines, i), 2500); return; }
    if (score < remedyCost()) { setMood("pouting", 2000, true); speak(withColor(R.tooPoorLines, i), 2500); return; }
    const targets = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = board.grid[y][x];
      if (c && c.type === "virus" && c.color === i) targets.push({ x, y });
    }
    if (!targets.length) { speak(withColor(R.noTargetLines, i), 2500); return; }
    score -= remedyCost();
    remedyFill[i] = 0;
    play("combo");
    burstAt(targets);
    petalShower(3);
    setMood(R.mood || "excited", 2500, true);
    speak(withColor(R.useLines, i), 3000);
    // Park the falling pill, clear the mushrooms, let loose pieces fall, then resume.
    resumeCapsule = capsule;
    capsule = null;
    state = "resolve";
    chain = 0;
    remedyClearing = true;
    clearing = targets;
    phase = "clearing";
    phaseTimer = CLEAR_MS;
    updateHud();
  }
  // `var` on purpose: updateHud() can run before this line during start-up (then it is still
  // undefined and updateRemedies() just skips), where a const would throw.
  var remedyButtons = CFG.colors.map((col, i) => {
    const liq = (CFG.remedies && CFG.remedies.liquid && CFG.remedies.liquid[i]) || { top: col.light, bottom: col.fill };
    const b = document.createElement("button");
    b.type = "button";
    b.className = "remedy";
    // A little round-bottomed potion flask: cork, neck, round belly; the liquid is a rect
    // clipped to the flask shape, its height set by updateRemedies().
    const id = "remedyClip" + i;
    b.innerHTML = `<svg class="remedy-bottle" viewBox="0 0 30 40" aria-hidden="true">
        <defs>
          <clipPath id="${id}"><rect x="11" y="6" width="8" height="10"/><circle cx="15" cy="27" r="11.5"/></clipPath>
          <clipPath id="${id}l"><rect class="remedy-liquid-clip" x="0" y="40" width="30" height="0"/></clipPath>
          <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${liq.top}"/><stop offset="1" stop-color="${liq.bottom}"/></linearGradient>
        </defs>
        <g clip-path="url(#${id})">
          <rect x="0" y="0" width="30" height="40" fill="rgba(255,255,255,0.55)"/>
          <rect class="remedy-liquid" x="0" y="40" width="30" height="0" fill="url(#${id}g)"/>
          <g clip-path="url(#${id}l)">
            <circle class="remedy-bubble" cx="11" cy="37" r="1.5" style="animation-delay:${-i * 0.5}s"/>
            <circle class="remedy-bubble" cx="17" cy="37" r="1.1" style="animation-delay:${-0.7 - i * 0.5}s"/>
            <circle class="remedy-bubble" cx="14" cy="37" r="0.9" style="animation-delay:${-1.3 - i * 0.5}s"/>
            <circle class="remedy-bubble" cx="20" cy="37" r="1.3" style="animation-delay:${-0.3 - i * 0.5}s"/>
          </g>
        </g>
        <g class="remedy-steam">
          <circle class="steam-a" cx="15" cy="0" r="2" style="animation-delay:${-i * 0.4}s"/>
          <circle class="steam-b" cx="14" cy="0" r="1.7" style="animation-delay:${-0.8 - i * 0.4}s"/>
          <circle class="steam-a" cx="16" cy="0" r="1.5" style="animation-delay:${-1.6 - i * 0.4}s"/>
        </g>
        <path d="M11 6 V15.5 A11.5 11.5 0 1 0 19 15.5 V6" fill="none" stroke="#4a3220" stroke-width="1.6" stroke-linejoin="round"/>
        <rect x="9.5" y="5" width="11" height="2.2" rx="1" fill="#e9dcc0" stroke="#4a3220" stroke-width="1"/>
        <rect x="11.2" y="0.6" width="7.6" height="5" rx="1.6" fill="#b07b4b" stroke="#4a3220" stroke-width="1"/>
        <ellipse cx="10" cy="24" rx="2" ry="4.5" fill="#fff" opacity="0.55" transform="rotate(20 10 24)"/>
      </svg><small></small>`;
    b.style.setProperty("--glow", liq.top);
    b.addEventListener("click", () => useRemedy(i));
    $("remedies").appendChild(b);
    return b;
  });
  function updateRemedies() {
    const R = CFG.remedies;
    if (!R || !remedyButtons) return;
    const cost = remedyCost();
    remedyButtons.forEach((b, i) => {
      const fill = remedyFill[i] || 0, full = fill >= R.curesToFill;
      // Liquid fills the flask from the bottom (y 38.5) up to the neck (y 10) when full.
      const h = (fill / R.curesToFill) * 28.5;
      const liq = b.querySelector(".remedy-liquid");
      for (const r of [liq, b.querySelector(".remedy-liquid-clip")]) { // liquid + the bubbles' clip
        r.setAttribute("y", (38.5 - h).toFixed(1));
        r.setAttribute("height", h.toFixed(1));
      }
      b.querySelector("small").textContent = full ? cost : `${fill}/${R.curesToFill}`;
      b.classList.toggle("full", full);
      b.classList.toggle("poor", full && score < cost);
      b.title = `${colorName(i)} remedy (key ${i + 1}) — ` +
        (full ? `costs ${cost} points, cures every ${colorName(i).toLowerCase()} mushroom` : `cure ${R.curesToFill - fill} more ${colorName(i).toLowerCase()} mushroom(s) to fill`);
    });
  }

  // ---- Easter egg: the cork on the jar (CFG.corkClick) --------------------
  $("cork").addEventListener("click", () => {
    const cc = CFG.corkClick;
    if (!cc) return;
    const cork = $("cork");
    play("danger");
    cork.classList.remove("tug"); void cork.offsetWidth; // restart the wiggle
    cork.classList.add("tug");
    const r = cork.getBoundingClientRect(); // a little puff of escaping spores
    window.salsaBurst && window.salsaBurst(r.left + r.width / 2, r.top, "#b6e388", 8);
    setMood(cc.mood || "angry", cc.holdMs || 3000, true);
    speak(cc.lines, cc.holdMs || 3000);
  });

  // ---- Easter egg: stars on her forehead (CFG.starEgg) --------------------
  function addForeheadStar() {
    const se = CFG.starEgg;
    if (!se) return;
    const box = $("foreheadStars");
    const count = box.querySelectorAll(".forehead-star:not(.pop)").length;
    if (count >= (se.max || 20)) {
      setMood(se.addMood || "excited", 2500, true);
      speak(se.fullLines || se.addLines, 2500);
      return;
    }
    // (no extra sound here: every <button> already plays "click")
    const star = document.createElement("span");
    star.className = "forehead-star";
    star.textContent = "⭐";
    // Scatter them a little around the forehead, a bit wider as more pile on.
    const spread = Math.min(1 + count * 0.08, 1.8);
    star.style.left = (se.foreheadX + (Math.random() - 0.5) * 22 * spread) + "%";
    star.style.top = (se.foreheadY + (Math.random() - 0.5) * 9 * spread) + "%";
    star.style.fontSize = Math.max(10, box.clientWidth * (0.07 + Math.random() * 0.03)) + "px";
    star.style.setProperty("--rot", Math.round((Math.random() - 0.5) * 50) + "deg");
    star.addEventListener("click", (e) => { e.stopPropagation(); popForeheadStars(); });
    box.appendChild(star);
    setMood(se.addMood || "excited", 2500, true);
    speak(se.addLines, 2500);
  }
  function popForeheadStars() {
    const se = CFG.starEgg;
    const stars = [...$("foreheadStars").querySelectorAll(".forehead-star:not(.pop)")];
    if (!stars.length) return;
    play("clear");
    for (const s of stars) {
      const r = s.getBoundingClientRect();
      window.salsaBurst && window.salsaBurst(r.left + r.width / 2, r.top + r.height / 2, "#ffd54a", 10);
      s.classList.add("pop");
      setTimeout(() => s.remove(), 320);
    }
    setMood(se.popMood || "sad", 3500, true);
    speak(se.popLines, 3500);
  }
  $("starEgg").addEventListener("click", addForeheadStar);

  // Hover the Score / Best plaques: she reads the number out (CFG.scoreHover).
  // Also on click/tap, so it works on phones (no hover there). On touch, pointerenter AND
  // click both fire for one tap — the short guard stops her saying two lines at once.
  function hoverNumber(id, kind) {
    let lastAt = -Infinity;
    const plaque = $(id).parentElement;
    plaque.style.cursor = "pointer";
    const handler = () => {
      if (performance.now() - lastAt < 600) return;
      lastAt = performance.now();
      const n = $(id).textContent;
      const sh = CFG.scoreHover || {};
      const which = n === "0" && sh.zero && sh.zero.length ? "zero" : kind;
      const lines = sh[which];
      if (!lines || !lines.length) return;
      // Face too — normal priority, so it won't cover a pause face or a big match reaction.
      const mood = sh.moods && sh.moods[which];
      if (mood) setMood(mood, 2500);
      speak(lines.map((l) => l.split("{n}").join(n)), 2500);
    };
    plaque.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") handler(); });
    plaque.addEventListener("click", handler);
  }
  hoverNumber("score", "score");
  hoverNumber("hiScore", "best");
  // ...and hovering Begin builds a little anticipation.
  $("startBtn").addEventListener("pointerenter", () => { if (state === "title") setMood("excited", 1500); });

  // Click her portrait any time for a little chat — see CFG.portraitClick in config.js.
  document.querySelector(".wreath").addEventListener("click", () => {
    const pc = CFG.portraitClick;
    if (!pc) return;
    play("click");
    setMood(portraitMood(), pc.holdMs, true);
    speak(pc.lines, pc.holdMs);
  });

  // The ℞ tag hangs from the twine around the jar neck: draw its string as a slightly
  // sagging curve from the twine's right end to the tag's hole (its pivot, top-left corner,
  // which stays put while the tag sways). Re-drawn whenever the jar changes size.
  function placeRxString() {
    const svg = $("rxString"), tag = document.querySelector(".rx-tag"), neck = document.querySelector(".bottle-neck");
    if (!svg || !tag || !neck) return;
    if (tag.offsetParent === null) { svg.style.display = "none"; return; }
    svg.style.display = "";
    // offsetLeft/Top ignore CSS transforms, so the sway animation doesn't matter here.
    const x1 = neck.offsetLeft + neck.offsetWidth + 6, y1 = neck.offsetTop + 8; // twine end
    const x2 = tag.offsetLeft + 5, y2 = tag.offsetTop + 4;                       // tag hole
    // Control point above the jar's shoulder: the string runs out level from the twine, then
    // drapes down over the rounded corner to the tag (instead of cutting through the glass).
    const mx = x2 - 4, my = y1 - 2;
    svg.querySelector("path").setAttribute("d", "M" + x1 + " " + y1 + " Q" + mx + " " + my + " " + x2 + " " + y2);
    let knot = svg.querySelector("circle");
    if (!knot) { knot = document.createElementNS("http://www.w3.org/2000/svg", "circle"); knot.setAttribute("r", "3"); svg.appendChild(knot); }
    knot.setAttribute("cx", x1); knot.setAttribute("cy", y1);
  }
  placeRxString();
  window.addEventListener("resize", placeRxString);
  if (window.ResizeObserver) new ResizeObserver(placeRxString).observe(document.querySelector(".bottle"));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeRxString);

  // Click the ℞ tag for a little brag — see CFG.rxTagClick in config.js.
  document.querySelector(".rx-tag").addEventListener("click", () => {
    const rx = CFG.rxTagClick;
    if (!rx) return;
    setMood(rx.mood, rx.holdMs, true);
    speak(rx.lines, rx.holdMs);
  });
  buildWreath();
  $("titleBirthday").textContent = CFG.birthdayMessage;
  if ($("credits")) $("credits").textContent = CFG.credits || "";
  // Easter egg: every 🍄 in the title message is clickable — she "eats" it (CFG.mushroomClick).
  (function makeMushroomsClickable() {
    const mc = CFG.mushroomClick;
    const el = $("titleBirthday");
    if (!mc || !el.textContent.includes("🍄")) return;
    el.textContent = "";
    CFG.birthdayMessage.split("🍄").forEach((part, i) => {
      if (i > 0) {
        const m = document.createElement("span");
        m.className = "eat-mushroom";
        m.textContent = "🍄";
        m.addEventListener("click", () => {
          play("virusClear");
          setMood(mc.mood || "happy", 2500, true);
          speak(mc.lines, 3000);
          m.classList.remove("eaten"); void m.offsetWidth; // restart the animation
          m.classList.add("eaten");
        });
        el.appendChild(m);
      }
      el.appendChild(document.createTextNode(part));
    });
  })();
  document.title = CFG.title;
  for (let i = 0; i < CFG.maxLevel; i++) { // value = difficulty 0..9, text = grove 1..10
    const o = document.createElement("option");
    o.value = i; o.textContent = i + 1;
    $("levelSelect").appendChild(o);
  }

  // ---- Rendering ----------------------------------------------------------
  let time = 0;

  function drawHalf(g, px, py, size, colorIdx, link, alpha = 1) {
    const col = CFG.colors[colorIdx];
    const pad = size * 0.08;
    const x = px + pad, y = py + pad, s = size - pad * 2;
    const r = s / 2;
    // Round the outer side; keep the joined side flat.
    const radii = {
      right: [r, 0, 0, r], left: [0, r, r, 0],
      up: [0, 0, r, r], down: [r, r, 0, 0],
    }[link] || [r, r, r, r];
    let bx = x, by = y, bw = s, bh = s;
    if (link === "right") bw += pad; if (link === "left") { bx -= pad; bw += pad; }
    if (link === "up") { by -= pad; bh += pad; } if (link === "down") bh += pad;
    g.save();
    g.globalAlpha = alpha;
    g.beginPath();
    g.roundRect(bx, by, bw, bh, radii);
    const grad = g.createLinearGradient(bx, by, bx, by + bh);
    grad.addColorStop(0, col.light);
    grad.addColorStop(0.5, col.fill);
    grad.addColorStop(1, col.dark);
    g.fillStyle = grad;
    g.shadowColor = col.fill;   // magical glow
    g.shadowBlur = alpha < 1 ? 0 : 10;
    g.fill();
    g.shadowBlur = 0;
    g.lineWidth = 2;
    g.strokeStyle = col.dark;
    g.stroke();
    // little potion bubbles rising inside
    if (alpha === 1) {
      const t = (time / 1400 + (px * 7 + py * 3) / 97) % 1;
      g.fillStyle = "rgba(255,255,255,0.45)";
      g.beginPath(); g.arc(x + s * 0.62, y + s * (0.85 - t * 0.6), s * 0.07, 0, 7); g.fill();
      g.beginPath(); g.arc(x + s * 0.42, y + s * (0.95 - ((t + 0.5) % 1) * 0.6), s * 0.05, 0, 7); g.fill();
    }
    // shine
    g.beginPath();
    g.ellipse(x + s * 0.35, y + s * 0.3, s * 0.14, s * 0.08, -0.5, 0, Math.PI * 2);
    g.fillStyle = "rgba(255,255,255,0.6)";
    g.fill();
    g.restore();
  }

  function drawGerm(g, px, py, size, colorIdx, seed) {
    const img = germImgs[colorIdx];
    const wob = Math.sin(time / 250 + seed) * 0.06;
    if (img) {
      const s = size * (1.08 + wob);
      g.drawImage(img, px + (size - s) / 2, py + (size - s) / 2, s, s);
      return;
    }
    const col = CFG.colors[colorIdx];
    const cx = px + size / 2, cy = py + size / 2;
    const r = size * (0.33 + wob * 0.5);
    // spiky blob
    g.beginPath();
    const spikes = 8;
    for (let i = 0; i <= spikes * 2; i++) {
      const ang = (i / (spikes * 2)) * Math.PI * 2 + time / 900 + seed;
      const rr = i % 2 ? r : r * 1.28;
      const X = cx + Math.cos(ang) * rr, Y = cy + Math.sin(ang) * rr;
      i ? g.lineTo(X, Y) : g.moveTo(X, Y);
    }
    g.closePath();
    g.fillStyle = col.fill;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = col.dark;
    g.stroke();
    // angry little face
    const eo = r * 0.38;
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(cx - eo, cy - r * 0.15, r * 0.24, 0, 7); g.arc(cx + eo, cy - r * 0.15, r * 0.24, 0, 7); g.fill();
    g.fillStyle = "#111";
    g.beginPath(); g.arc(cx - eo, cy - r * 0.1, r * 0.11, 0, 7); g.arc(cx + eo, cy - r * 0.1, r * 0.11, 0, 7); g.fill();
    g.strokeStyle = "#111"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx - eo - r * 0.25, cy - r * 0.5); g.lineTo(cx - eo + r * 0.2, cy - r * 0.35);
    g.moveTo(cx + eo + r * 0.25, cy - r * 0.5); g.lineTo(cx + eo - r * 0.2, cy - r * 0.35); g.stroke();
    g.beginPath(); g.arc(cx, cy + r * 0.45, r * 0.25, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  }

  function drawBoard() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // grid
    ctx.strokeStyle = "rgba(180,255,190,0.05)";
    ctx.lineWidth = 1;
    for (let x = 1; x < W; x++) { ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, H * CELL); ctx.stroke(); }
    for (let y = 1; y < H; y++) { ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(W * CELL, y * CELL); ctx.stroke(); }

    const clearSet = new Set(clearing.map((p) => p.y * W + p.x));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = board.grid[y][x];
        if (!c) continue;
        const px = x * CELL, py = y * CELL;
        if (clearSet.has(y * W + x)) { drawPop(px, py, c.color); continue; }
        if (c.type === "virus") drawGerm(ctx, px, py, CELL, c.color, x * 1.7 + y * 2.3);
        else drawHalf(ctx, px, py, CELL, c.color, c.link);
      }
    }

    if (capsule && state === "play") {
      // ghost showing where it will land
      let ghost = capsule, n;
      while ((n = board.tryMove(ghost, 0, 1))) ghost = n;
      if (ghost.y !== capsule.y) {
        for (const p of capsuleCells(ghost)) if (p.y >= 0) drawHalf(ctx, p.x * CELL, p.y * CELL, CELL, p.color, p.link, 0.18);
      }
      for (const p of capsuleCells(capsule)) if (p.y >= 0) drawHalf(ctx, p.x * CELL, p.y * CELL, CELL, p.color, p.link);
    }
  }

  const SPEED_NAMES = { low: "GENTLE", med: "HARD", hi: "EXTREMELY HARD" };

  // Petal burst (fx.js) at each cleared cell, in page coordinates.
  function burstAt(cells) {
    if (!window.salsaBurst) return;
    const r = canvas.getBoundingClientRect();
    const sx = r.width / canvas.width, sy = r.height / canvas.height;
    for (const { x, y } of cells) {
      const c = board.grid[y][x];
      if (!c) continue;
      window.salsaBurst(r.left + (x + 0.5) * CELL * sx, r.top + (y + 0.5) * CELL * sy, CFG.colors[c.color].light, c.type === "virus" ? 10 : 5);
    }
  }

  // Leaves and little flowers around the portrait ring.
  function buildWreath() {
    const NS = "http://www.w3.org/2000/svg";
    const g = $("wreathLeaves");
    const flowers = ["#f28bb3", "#ffd36e", "#b89cff", "#f7f0ff"];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const x = 100 + Math.cos(a) * 92, y = 100 + Math.sin(a) * 92;
      const leaf = document.createElementNS(NS, "ellipse");
      leaf.setAttribute("cx", x); leaf.setAttribute("cy", y);
      leaf.setAttribute("rx", 11); leaf.setAttribute("ry", 5);
      leaf.setAttribute("fill", i % 2 ? "#4fa64a" : "#6cc25a");
      leaf.setAttribute("stroke", "#24602e");
      leaf.setAttribute("transform", `rotate(${(a * 180) / Math.PI + (i % 2 ? 50 : -50)} ${x} ${y})`);
      g.appendChild(leaf);
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const x = 100 + Math.cos(a) * 92, y = 100 + Math.sin(a) * 92;
      const fl = document.createElementNS(NS, "g");
      fl.setAttribute("transform", `translate(${x} ${y})`);
      fl.innerHTML = `<circle cx="0" cy="-6" r="5.5"/><circle cx="6" cy="0" r="5.5"/><circle cx="0" cy="6" r="5.5"/><circle cx="-6" cy="0" r="5.5"/><circle r="3.5" fill="#ffe27a"/>`;
      fl.setAttribute("fill", flowers[i % flowers.length]);
      g.appendChild(fl);
    }
  }

  function drawPop(px, py, colorIdx) {
    const k = 1 - Math.max(0, phaseTimer) / CLEAR_MS; // 0 → 1
    const cx = px + CELL / 2, cy = py + CELL / 2;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = CFG.colors[colorIdx].light;
    ctx.lineWidth = 3;
    const r = CELL * (0.2 + k * 0.4);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.moveTo(cx + Math.cos(a) * r * 0.4, cy + Math.sin(a) * r * 0.4);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawNext() {
    nctx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (!next) return;
    const s = 32;
    const ox = (nextCanvas.width - s * 2) / 2, oy = (nextCanvas.height - s) / 2;
    drawHalf(nctx, ox, oy, s, next.a, "right");
    drawHalf(nctx, ox + s, oy, s, next.b, "left");
  }

  // ---- Main loop ----------------------------------------------------------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(100, now - last);
    last = now;
    time = now;

    if (state === "play") {
      handleHeld(dt);
      if (state === "play" && !held.down) {
        dropTimer += dt;
        if (dropTimer >= dropInterval()) { dropTimer = 0; stepDown(); }
      }
    } else if (state === "resolve") {
      resolveStep(dt);
      $("germCount").textContent = board.virusCount();
    }

    drawBoard();
    requestAnimationFrame(frame);
  }

  // Handy for testing from the browser console.
  window.salsaDebug = { board, setCapsule: (c) => (capsule = c), get state() { return state; }, get mood() { return currentMood; }, get moodLog() { return moodLog.slice(); }, portraitFrames, setMood,
    get score() { return score; }, set score(v) { score = v; updateHud(); }, // debug only
    get remedyFill() { return remedyFill.slice(); } };

  showTitle();
  requestAnimationFrame(frame);
  // Everything is registered — the loading screen can go once those loads finish.
  if (window.SalsaLoader) window.SalsaLoader.ready();
})();
