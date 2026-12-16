// ============================================================
//  Dr. Salsa — everything you'll want to customize lives here.
//  Missing image/sound files are fine: the game falls back to
//  built-in placeholder drawings and synth beeps.
// ============================================================
window.SALSA_CONFIG = {
  title: "Dr. Salsa",
  subtitle: "Apothecary of the Enchanted Wood",
  // Small credit line in the bottom-right corner of the page.
  credits: "Made with 💚 for Dr. Salsa by Stewcha · Art by Rori · © 2026",
  birthdayMessage: "Merry Christmas, Dr. Salsa! 🎄🍄🌿",

  // Click her portrait any time for a little chat — a sound, a mood, and a random line
  // (her weakness for salty snacks shows up here too, mixed right in).
  // `moods`: one is picked at random on every click AND every hover (names from
  // images.portrait below: shy = index 9 blushing, peaceful = index 12).
  portraitClick: {
    moods: ["shy", "peaceful"],
    holdMs: 1800,
    lines: [
      "Hee, hello!",
      "What? Do I have potion on my face?",
      "Need something?",
      "Oh! Were you watching me work?",
      "Mmm... Potatooo Chiipsuuu...",
      "Did someone say chips? My favorite!",
      "I could really go for some salty Potatooo Chiipsuuu right now.",
      "Shh, don't tell the forest council about my chip stash.",
      "Doctor's orders: don't eat sushi, it's full of parasites.",
      "Salty...mmmmm",
      "Hi, im dr Salsaachaaan",
      "Nnnnnnnniiii...",
      "A star, stick it on my forehead!",
      "Give me staaar!",
      "Im a good girl."
    ],
  },

  // Click the ℞ tag hanging off the jar for a little brag.
  // Easter egg: click the credit line in the corner → the full-body picture on the title
  // screen switches outfit (herbalist ↔ doctor) and she comments on it.
  // Each click shows the NEXT outfit in this list, then wraps around. The first one is what
  // the title screen starts with. src = picture, burst = petal color, mood + lines = her reaction.
  creditsClick: {
    holdMs: 2500,
    outfits: [
      { name: "herbalist", src: "assets/salsa_herbalist_banner.png", burst: "#a8e08a", mood: "happy",
        // no portraitBody here = uses images.portraitBody (the herbalist cape)
        lines: ["Back to the forest!", "Cape on. Herbs ready.", "The mushrooms missed me."] },
      { name: "doctor", src: "assets/salsa_doctor_banner.png", burst: "#ffffff", mood: "surprised",
        portraitBody: { src: "assets/salsa_portrait_body_doctor.png", faceX: 72, faceY: 76, faceScale: 0.98, fadeBottom: 0.08 },
        lines: ["Oh! My hospital coat!", "Dr. Salsa, on duty.", "Clinic day. Who's my first patient?"] },
      { name: "winter", src: "assets/salsa_winter_banner.png", burst: "#bfe3ff", mood: "excited",
        // over = drawn ON TOP of the face (her earmuffs), so every expression wears them
        portraitBody: { src: "assets/salsa_portrait_body_winter.png", over: "assets/salsa_portrait_over_winter.png", faceX: 72, faceY: 76, faceScale: 0.99, fadeBottom: 0.08 },
        lines: ["Brrr! Snow day!", "Earmuffs on. Cold is no excuse to stop working.", "Even mushrooms freeze in this weather."] },
      { name: "red", src: "assets/salsa_red_banner.png", burst: "#ff5a6e", mood: "shy",
        portraitBody: { src: "assets/salsa_portrait_body_red.png", faceX: 72, faceY: 76, faceScale: 0.99, fadeBottom: 0.08 },
        lines: ["Do I look festive?", "Red for Christmas!", "Don't stare, keep sorting pills."] },
    ],
  },

  rxTagClick: {
    mood: "happy",
    holdMs: 1500,
    lines: ["Salsa is smart"],
  },

  // Hover the Score / Best plaques and she reads the number out. {n} = the number.
  // `moods` = the face she makes for each (names from images.portrait).
  scoreHover: {
    moods: { score: "happy", best: "excited", zero: "determined" },
    score: ["Your score: {n}.", "{n} points so far. Keep going.", "We are at {n}. Not bad."],
    zero:  ["No points yet. Let us get to work.", "Zero. The patients are waiting."], // used when the number is 0
    best:  ["Best so far: {n}.", "Our record is {n}. Beat it.", "{n}. That is the number to beat."],
  },

  // When you switch tabs / windows and come back, she notices. Only if you were gone at
  // least `minAwayMs` (so a quick click elsewhere doesn't count). One of `moods` at random.
  welcomeBack: {
    minAwayMs: 3000,
    moods: ["surprised", "pouting"],
    holdMs: 2500,
    lines: [
      "Oh, you came back! I thought you were going to run away from work.",
      "There you are. I was about to report a missing assistant.",
      "Back already? The mushrooms did not wait for you.",
      "Oh! I thought you abandoned your post.",
      "Welcome back. Wash your hands, we have patients.",
      "Leaving in the middle of a shift? Bold.",
    ],
  },

  // Easter egg: click the little ⭐ by the title and a star sticks on her forehead (more
  // clicks = more stars, up to `max`). Click a star on her face and they all burst.
  // foreheadX/Y = where her forehead is in the portrait, in % of its width/height.
  starEgg: {
    max: 20,
    foreheadX: 51.5,
    foreheadY: 33,
    addMood: "excited",
    addLines: [
      "Stiiick it on my foreheeead!",
      "Moreee! Moreee staaars!",
      "I am a good girl, give me staaar!",
      "Yesss, right on my forehead!",
      "One more! Just one moreee!",
      "Staaars for the good doctor!",
      "I earned this one. And the next one.",
      "A gold star? For me?",
      "Another one! I deserve it.",
      "Doctor of the year, clearly.",
      "Right there. Perfect.",
      "Look how shiny I am now.",
      "I am collecting these, you know.",
    ],
    fullLines: ["No more room. My forehead is full of excellence."],
    popMood: "sad",
    popLines: ["Noooooo, my stars!", "NOOOOO! My precious stars!", "My stars... they were so shiny..."],
  },

  // Easter egg: click her full-body picture on the title screen → "🧩 Make it a puzzle!".
  // The picture (whichever outfit is showing) breaks into jigsaw pieces to drag back in place.
  // sizes = the choices in the puzzle's dropdown (cols × rows of pieces; first = default).
  // Her mini face in the puzzle bar uses the mood names from images.portrait.
  puzzle: {
    sizes: [
      { label: "Easy (12)",   cols: 3, rows: 4 },
      { label: "Medium (24)", cols: 4, rows: 6 },
      { label: "Hard (48)",   cols: 6, rows: 8 },
    ],
    background: ["#5f9e6e", "#1f4a2e"], // behind her body inside the picture (center → edge)
    startMood: "excited",
    startLines: ["A puzzle! My favorite!", "Ooh, puzzle time! Don't you dare help me... okay, help me.", "I can solve this with my eyes closed. Almost."],
    snapMood: "happy",
    snapLines: ["Yes, that one goes there!", "Click! Perfect fit.", "Good eye, assistant.", "Exactly where I would put it.", "Mmm, satisfying."],
    halfMood: "determined",
    halfLines: ["Halfway done. Focus!", "Half of me is back. Keep going!"],
    hintMood: "shy",
    hintLines: ["Peeking? Fine, just a little.", "A hint? Puzzle masters don't need hints... but okay."],
    winMood: "lovestruck",
    winLines: ["Puzzle complete! I love puzzles!", "Done! Look how pretty I am!", "Solved! Another case closed."],
    bestLines: ["New record! {time}!"],     // {time} = the solve time
    // Your own picture (📁 My picture / 🔗 Link / drag a file in / Ctrl+V paste).
    customMood: "surprised",
    customLines: ["A new specimen? Let me take a look.", "Hmm, not me this time. Fine, I'll solve it anyway.", "Interesting picture. Let's take it apart."],
    badLinkLines: ["I can't open that link. Save the picture to your PC and use 📁 instead.", "That website won't share its picture. Download it and try 📁."],
    quitMood: "pouting",
    quitLines: ["You're leaving my puzzle unfinished?!", "Hmph. I'll finish it later myself."],
  },

  // Easter egg: click the 🍄 in the title message (birthdayMessage) and she eats it.
  mushroomClick: {
    mood: "surprised", // index 3
    lines: ["Am am am am am! Salsa eats, Salsa grows!"],
  },

  // Easter egg: click the cork on the jar. She is NOT happy about it.
  corkClick: {
    mood: "angry",
    holdMs: 3000,
    lines: [
      "Open that and you are dead!",
      "Don't touch the cork! I'm gonna explodeeee!",
      "Open it and I will EXPLODEEEE!",
      "Hands OFF my specimen jar!",
      "Do you want to release the spores?! Close it!",
    ],
  },

  // Remedy shelf: every mushroom you cure fills the potion of its color. A full potion can
  // be used (click it, or keys 1 2 3) — it COSTS points and cures every mushroom of that
  // color in the jar. {color} in a line = the potion color name.
  remedies: {
    curesToFill: 4,                          // mushrooms of one color to fill its potion
    // Liquid colors in the bottles (top → bottom of the liquid), same order as `colors`.
    // Stronger than the pill colors on purpose. Remove to fall back to the pill colors.
    liquid: [
      { top: "#ff2a4a", bottom: "#b3001b" }, // red
      { top: "#ffd000", bottom: "#e08600" }, // golden yellow
      { top: "#9b4dff", bottom: "#5310c9" }, // purple
    ],
    cost: { low: 1000, med: 2000, hi: 3000 }, // points per use, by speed (Gentle/Hard/Extremely Hard)
    mood: "excited",
    readyLines: ["My {color} remedy is ready!", "{color} formula complete. Use it wisely.", "The {color} potion is brewed!"],
    useLines: ["My special formula! Stand back!", "One dose, total cure.", "Watch and learn. This is real medicine.", "Remedy applied. You are welcome."],
    tooPoorLines: ["That formula is expensive. Earn more points first.", "We can't afford that yet.", "Medicine isn't free, you know."],
    notReadyLines: ["Not ready yet. Cure more {color} mushrooms first.", "That potion is still brewing."],
    noTargetLines: ["No {color} mushrooms left to treat. Save it."],
    // Clicking a potion outside of play (title screen, paused, between groves): she explains
    // the shelf. One explain line + one price line are put together.
    explainMood: "determined",
    explainLines: [
      "My {color} remedy. Cure 4 {color} mushrooms to fill it.",
      "Every mushroom you cure fills the bottle of its color. 4 cures, one full potion.",
      "A full potion cures every mushroom of its color at once.",
    ],
    priceLines: [
      "And they are not cheap. Money first!",
      "Not free, of course. Points first, potion after.",
      "You pay with your score. Medicine is expensive.",
    ],
  },

  // Little lines that rotate on the loading screen while the game loads.
  loadingLines: [
    "Brewing potions…",
    "Grinding herbs…",
    "Waking up the mushrooms…",
    "Polishing Salsa's glasses…",
    "Counting the potion jars…",
    "Hiding the Potatooo Chiipsuuu…",
  ],

  // How long her speech bubble stays visible, at least (ms). Long lines get a bit extra.
  bubbleMinMs: 4000,

  // Her opinion of the Speed dropdown (title screen): shown when you pick a speed,
  // or hover over the Speed dropdown. Keys are the speed ids: low / med / hi.
  speedReaction: {
    low: { mood: "pouting",    holdMs: 2200, lines: ["I don't like Gentle. Make it Hard... no, Extremely Hard!"] },
    med: { mood: "pouting",    holdMs: 2200, lines: ["Not hard enough."] },
    hi:  { mood: "lovestruck", holdMs: 2200, lines: ["Yesuuuu! I accept only Extremely Hard!"] },
  },

  // Shown once, after she clears the very last grove (maxLevel below). Edit freely.
  endingTitle: "The Grove Blooms Eternal! 🎄🌿",
  endingMessage: "You healed every mushroom in the Enchanted Wood. Merry Christmas, Dr. Salsa! ✨",

  // The three germ / capsule colors.
  colors: [
    { name: "rose",      fill: "#e0567a", light: "#ffb3c8", dark: "#8c1f45" },
    { name: "sunflower", fill: "#f4c430", light: "#fff1a6", dark: "#9a6a00" },
    { name: "lavender",  fill: "#8b6cf0", light: "#d2c4ff", dark: "#3b2a8a" },
  ],

  images: {
    // Her face-expression sheet: one drawing, a 4x4 grid of closeup expressions
    // (see assets/README.md for the full picture). `portraitSheet` describes the grid;
    // `portrait` picks which cell (0 = top-left, counting left-to-right then down) each
    // mood uses. Swap the whole look by replacing the one PNG; change which face goes
    // with which moment by editing the numbers below. If the sheet fails to load, or a
    // mood isn't listed, "idle" is used; if that's missing too, an emoji is shown.
    // Uses the full-size original sheet. Each whole cell is shown (face + effects like hearts,
    // sparkles, sweat drops); `scale` = how wide the face is inside the round frame (1 = edge
    // to edge; smaller = more room so side effects aren't cut by the circle); `valign` = where
    // the face sits up/down in the frame (0 = top, 0.5 = middle, 1 = bottom).
    // `fadeBottom` = how much of the bottom softly fades out (0 = hard edge).
    portraitSheet: { src: "assets/original_images/salsa_face_expresions.png", cols: 4, rows: 4, scale: 0.92, valign: 0.6, fadeBottom: 0.22 },
    // Her upper body (cut from the full-body herbalist art), drawn BEHIND each face so the
    // portrait shows shoulders, cape and potion instead of a cut-off head. faceX/faceY/faceScale
    // = where the face cell sits on this picture (measured to line up exactly with her drawn
    // face). Remove this line (or the file) to go back to the face alone.
    portraitBody: { src: "assets/salsa_portrait_body.png", faceX: 72, faceY: 76, faceScale: 0.98, fadeBottom: 0.08 },
    portrait: {
      idle:       0,  // calm smile — default / title screen
      happy:      1,  // laughing — combo, or cured a mushroom
      excited:    2,  // starry-eyed — cleared a grove
      surprised:  3,  // gasp — gravity just sped up
      nervous:   11,  // anxious — jar getting dangerously full
      worried:    4,  // small tears — still dangerously full
      sad:        5,  // crying — game over
      angry:      6,  // frustrated — bumped the wall while holding a direction
      confused:  10,  // questioning — a rotation was blocked
      sleepy:     8,  // dozing off — idle too long on the title screen
      pouting:    7,  // impatient — idle too long mid-game
      shy:        9,  // blushing — hover over her portrait
      content:   12,  // peaceful — paused
      peaceful:  12,  // same face as content — hover/click her portrait (see portraitClick)
      uneasy:    13,  // close call — a piece locked near the very top
      determined:14,  // focused — a hard drop
      lovestruck:15,  // heart eyes — the grand finale
    },
    // Full-body art for the title screen banner only.
    herbalistBanner: "assets/salsa_herbalist_banner.png",
    // One germ image per color (same order as `colors`). Square images (PNG/SVG) work best.
    germs: ["assets/germ_0.svg", "assets/germ_1.svg", "assets/germ_2.svg"],
    background: "assets/bg_forest.svg",
  },

  // ---------------- SOUND EFFECTS ----------------
  // Placeholders live in assets/sounds/ (made by tools/make-placeholder-sounds.js).
  // To replace one: drop your file (mp3/ogg/wav) in assets/sounds/ and change the path here.
  // null = tiny built-in beep. A missing/broken file also falls back to the beep.
  sounds: {
    // menus & buttons
    click:      "assets/sounds/click.wav",      // any button press
    select:     "assets/sounds/select.wav",     // changing level / speed / music on the title screen
    start:      "assets/sounds/start.wav",      // game begins
    pause:      "assets/sounds/pause.wav",
    unpause:    "assets/sounds/unpause.wav",
    // the capsule
    move:       "assets/sounds/move.wav",       // left / right
    rotate:     "assets/sounds/rotate.wav",
    land:       "assets/sounds/land.wav",       // capsule settles
    hardDrop:   "assets/sounds/hardDrop.wav",   // Space instant drop
    // matching
    clear:      "assets/sounds/clear.wav",      // 4 in a row, only capsules
    virusClear: "assets/sounds/virusClear.wav", // 4 in a row that cured a mushroom
    combo:      "assets/sounds/combo.wav",      // chain reaction (2nd, 3rd... clear in a row)
    speedUp:    "assets/sounds/speedUp.wav",    // gravity got faster
    danger:     "assets/sounds/danger.wav",     // jar almost full near the top
    // results (background music stops for these)
    levelClear: "assets/sounds/levelClear.wav", // success jingle
    gameOver:   "assets/sounds/gameOver.wav",   // fail jingle
  },

  // ---------------- MUSIC (looping) ----------------
  // Like the original's music select: two in-game tracks + Off, chosen on the title screen.
  music: {
    title:  "assets/sounds/music_title.wav",
    lively: "assets/sounds/music_lively.wav", // in-game track
    calm:   "assets/sounds/music_calm.wav",   // in-game track
    mystic: "assets/sounds/music_mystic.wav", // in-game track — ethereal, bell-like, minor key
    jig:    "assets/sounds/music_jig.wav",    // in-game track — quick Celtic-style dance
    hollow: "assets/sounds/music_hollow.wav", // in-game track — slow and mysterious
  },
  musicChoices: [            // what appears in the title-screen "Music" dropdown (first = default)
    { id: "calm",   label: "Calm" },
    { id: "lively", label: "Lively" },
    { id: "mystic", label: "Mystic Grove" },
    { id: "jig",    label: "Woodland Jig" },
    { id: "hollow", label: "Apothecary's Hollow" },
    { id: "off",    label: "Off" },
  ],

  volume: { sfx: 0.4, music: 0.2 }, // 0.0 – 1.0

  // Speech-bubble lines, picked at random. Keys match the mood/event that triggers them
  // (see js/game.js say() call sites) — add more lines to any list any time.
  // Story framing: she's a sharp, capable apothecary-doctor — closer to Maomao from
  // "The Apothecary Diaries" than a nature mystic. She diagnoses and cures through skill,
  // observation and knowledge of what cures what, not by "listening to the forest". You (the
  // player) are her assistant, sorting and handing her the right specimens/ingredients for
  // each remedy. Lines talk to the player as that assistant, not a fellow nature-whisperer —
  // confident, a little dry, clinical rather than whimsical.
  quotes: {
    start:     ["Let's see what we're working with today.", "Make sure to listen me.", "Right, let's get to work."],
    clear:     ["Noted.", "Good job.", "That'll go in my notes."],
    cure:      ["Cured, as expected.", "One less ailment to worry about.", "Diagnosis confirmed, treatment applied."],
    combo:     ["Keep them coming.", "Perfectuuuu", "Efficient work.", "My notes are filling up nicely."],
    gameOver:  ["Well, that didn't go as planned.", "Its all Steeeewww fault as always!", "Back to the drawing board.", "Even I misdiagnose sometimes."],
    danger:    ["The specimen jar's almost full!", "We're running out of room!"],
    worried:   ["This is piling up fast.", "I need more jars.", "We're nearly overwhelmed here."],
    levelClear:["Cure complete.", "The grove's healthier already.", "Another successful treatment."],
    confused:  ["Hmm, that's not quite right.", "Let me try again.", "Not the outcome I expected."],
    angry:     ["Ow, watch it!", "Careful, you'll spill my work!", "No further that way."],
    determined:["Quick, before it spoils!", "Steady hands now.", "Precision matters."],
    speedUp:   ["Oh, that sped up fast!", "That one caught me off guard.", "Faster now. Stay sharp.", "The pace is picking up!"],
    nearMiss:  ["Almost missed that one.", "So close! One more of that color.", "Three in a row... just one more!", "Almost a match. Almost."],
    mismatch:  ["Hmm, those colors don't match.", "That doesn't belong there.", "Not quite the right specimen.", "Interesting choice. Let's see where it leads."],
    uneasy:    ["That was close.", "Nearly lost that specimen.", "Too close for comfort."],
    pause:     ["A short break, then back to work.", "Let me set this down a moment.", "Back shortly."],
    shy:       ["Oh! Watching me work?", "Do I have something on my face?", "Caught me mid-thought."],
    sleepy:    ["*yawn*... still there?", "Just resting my eyes a moment.", "Waiting on you."],
    pouting:   ["Still there?", "Take your time, I suppose.", "Tick tock."],
  },

  // Gameplay tuning
  dropIntervalMs: { low: 800, med: 500, hi: 300 }, // starting gravity per speed
  speedUpEvery: 10,      // capsules placed before gravity gets faster
  speedUpStepMs: 15,
  minDropIntervalMs: 90,
  softDropMs: 40,
  pointsPerPill: 10,    // points per pill half cleared (a mushroom is 100); × speed bonus and chain
  // Mushrooms in each grove (grove 1 first). Gentle curve so grove 10 is beatable.
  // Remove this line to go back to the classic 4, 8, 12 … 40.
  mushroomsPerGrove: [4, 6, 8, 11, 14, 17, 20, 23, 26, 30],
  maxLevel: 10, // groves shown as 1..10 (difficulty 0..9 inside); clearing grove 10 shows the ending screen
};
