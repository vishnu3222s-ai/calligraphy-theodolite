(() => {
  const canvas = document.querySelector("#survey-canvas");
  const context = canvas.getContext("2d");
  const bearingReadout = document.querySelector("#bearing-readout");
  const azimuthReadout = document.querySelector("#azimuth-readout");
  const sightTool = document.querySelector("#sight-tool");
  const inkTool = document.querySelector("#ink-tool");
  const clearButton = document.querySelector("#clear-button");
  const leftButton = document.querySelector("#move-left");
  const rightButton = document.querySelector("#move-right");
  const jumpButton = document.querySelector("#jump-button");
  const regionReadout = document.querySelector("#region-readout");
  const alignmentReadout = document.querySelector("#alignment-readout");
  const viaductStatus = document.querySelector("#viaduct-status");
  const mapLocationLabel = document.querySelector("#map-location-label");
  const mapTitle = document.querySelector("#map-title");
  const alignmentProgress = document.querySelector("#alignment-progress");
  const alignmentProgressFill = document.querySelector("#alignment-progress-fill");
  const comboCountReadout = document.querySelector("#combo-count");
  const inkMarksReadout = document.querySelector("#ink-marks");
  const comboMessage = document.querySelector("#combo-message");
  const mapTimer = document.querySelector("#map-timer");
  const timerReadout = document.querySelector("#timer-readout");
  const timerBonusReadout = document.querySelector("#timer-bonus");
  const timeUpOverlay = document.querySelector("#time-up-overlay");
  const restartButton = document.querySelector("#overlay-restart-run");
  const levelActionButton = document.querySelector("#overlay-level-action");
  const hudRestartButton = document.querySelector("#hud-restart-run");
  const outcomeEyebrow = timeUpOverlay.querySelector(".time-up-overlay__eyebrow");
  const outcomeTitle = document.querySelector("#survey-outcome-title");
  const outcomeCopy = document.querySelector("#survey-outcome-copy");
  const currentLevelReadout = document.querySelector("#current-level-readout");
  const playerProgressValue = document.querySelector("#player-progress-value");
  const playerProgressTrack = document.querySelector("#player-progress-track");
  const playerProgressFill = document.querySelector("#player-progress-fill");
  const audioToggle = document.querySelector("#audio-toggle");
  const inkTide = document.querySelector("#ink-tide");
  const inkTideStatus = document.querySelector("#ink-tide-status");
  const inkTideFill = document.querySelector("#ink-tide-fill");
  const tutorialStepReadout = document.querySelector("#tutorial-step");
  const tutorialTitle = document.querySelector("#tutorial-title");
  const tutorialCopy = document.querySelector("#tutorial-copy");
  const alignmentOpportunitiesReadout = document.querySelector("#alignment-opportunities");
  const tutorialProgress = document.querySelector("#tutorial-progress");
  const tutorialProgressTrack = document.querySelector(".tutorial-card__track");
  const advancedLaneChoice = document.querySelector("#advanced-lanes");
  const upperLaneButton = document.querySelector("#lane-upper");
  const lowerLaneButton = document.querySelector("#lane-lower");
  const advancedLevelButton = document.querySelector("#advanced-level-button");
  const tutorialLevelButton = document.querySelector("#tutorial-level-button");

  if (!context) {
    throw new Error("The survey canvas could not be initialized.");
  }

  function updateInkSpill(delta) {
    if (!state.viaductBuilt || state.timeExpired || state.inkTier === 0) return;
    const spill = state.inkSpill;
    const phase = inkSpillPhases[spill.phase];
    spill.phaseTime += delta;
    if (spill.phaseTime >= phase.duration) {
      spill.phaseTime -= phase.duration;
      spill.phase = {
        idle: "warning",
        warning: "spreading",
        spreading: "drying",
        drying: "idle",
      }[spill.phase];
      spill.lastSecond = -1;
    }

    const progress = Math.min(1, spill.phaseTime / inkSpillPhases[spill.phase].duration);
    const activeRadius = inkSpillRadiusForTier();
    if (spill.phase === "warning") {
      spill.radius = 0.012 + progress * 0.008;
    } else if (spill.phase === "spreading") {
      spill.radius = 0.02 + progress * (activeRadius - 0.02);
    } else if (spill.phase === "drying") {
      spill.radius = activeRadius * (1 - progress);
    } else {
      spill.radius = 0;
    }

    const currentPhase = inkSpillPhases[spill.phase];
    const secondsLeft = Math.ceil(currentPhase.duration - spill.phaseTime);
    if (spill.lastSecond !== secondsLeft) {
      spill.lastSecond = secondsLeft;
      inkTideStatus.textContent = `INK TIDE · ${currentPhase.label} · ${String(secondsLeft).padStart(2, "0")}s`;
      inkTide.dataset.phase = spill.phase;
    }
    inkTideFill.style.width = `${Math.round(spill.radius / activeRadius * 100)}%`;
  }

  function inkSpillBlocksPath() {
    return state.inkSpill.radius >= 0.023
      && (state.inkSpill.phase === "spreading" || state.inkSpill.phase === "drying");
  }

  const initialTimeSeconds = 60;
  const advancedTimeSeconds = 45;
  const advancedAlignmentMissLimit = 3;
  const alignmentMissThreshold = 0.25;
  const maxTimeSeconds = 90;
  const advancedBridgeGaps = [
    { start: 0.38, end: 0.445 },
    { start: 0.555, end: 0.62 },
  ];
  const advancedStepPlatforms = [
    { start: 0.402, end: 0.426, heightOffset: -0.04 },
    { start: 0.574, end: 0.598, heightOffset: 0.035 },
  ];

  const state = {
    width: 0,
    height: 0,
    pointer: { x: 0.72, y: 0.43 },
    isDrawing: false,
    tool: "sight",
    strokes: [],
    currentStroke: null,
    level: "tutorial",
    bearing: 218 + 40 / 60,
    alignment: { x: 0, y: 0 },
    alignmentHold: 0,
    viaductBuilt: false,
    tutorialStep: 0,
    inkTier: 0,
    selectedLane: "upper",
    advancedPuzzleIndex: 0,
    advancedPairIndex: 0,
    advancedComplete: false,
    alignmentMisses: 0,
    movingObstacle: { phase: 0 },
    bridgeActivation: null,
    landingFeedback: null,
    soundEnabled: false,
    inkSpill: { phase: "idle", phaseTime: 0, radius: 0, lastSecond: -1 },
    comboCount: 0,
    inkMarks: 0,
    timeRemaining: initialTimeSeconds,
    timerStarted: false,
    timeExpired: false,
    outcome: null,
    lastDisplayedSecond: initialTimeSeconds,
    keys: new Set(),
    mouseWalking: false,
    mouseWalkDirection: null,
    mouseWalkTargetX: null,
    player: {
      x: 0.15,
      y: 0,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      jumpBuffer: 0,
      coyoteTime: 0,
      walkTime: 0,
      checkpointX: 0.15,
      lastPlatform: "west",
      crossingOrigin: null,
    },
  };

  let audioContext = null;
  let audioMasterGain = null;
  let musicTimeout = null;
  let musicNoteIndex = 0;

  function getAudioContext() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return null;
    if (!audioContext) {
      audioContext = new AudioContextConstructor();
      audioMasterGain = audioContext.createGain();
      audioMasterGain.gain.value = 0;
      audioMasterGain.connect(audioContext.destination);
    }
    return audioContext;
  }

  function syncAudioToggle() {
    audioToggle.textContent = state.soundEnabled ? "SOUND ON" : "SOUND OFF";
    audioToggle.setAttribute("aria-pressed", String(state.soundEnabled));
    audioToggle.setAttribute(
      "aria-label",
      state.soundEnabled ? "Disable background music and sound effects" : "Enable background music and sound effects",
    );
  }

  function playTone(startFrequency, endFrequency, duration, waveform, volume, delay = 0) {
    if (!state.soundEnabled || !audioContext || audioContext.state !== "running") return;
    const startTime = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(startFrequency, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration);
    envelope.gain.setValueAtTime(0.0001, startTime);
    envelope.gain.exponentialRampToValueAtTime(volume, startTime + 0.035);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(envelope);
    envelope.connect(audioMasterGain);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.02);
  }

  function scheduleBackgroundMusic() {
    if (!state.soundEnabled || !audioContext || audioContext.state !== "running") return;
    const notes = [196, 293.66, 246.94, 392, 220, 329.63, 261.63, 349.23];
    const note = notes[musicNoteIndex % notes.length];
    musicNoteIndex += 1;
    playTone(note, note * 0.995, 1.35, "sine", 0.045);
    playTone(note * 2, note * 2, 0.82, "triangle", 0.012, 0.12);
    musicTimeout = window.setTimeout(scheduleBackgroundMusic, 1350);
  }

  function playGameSound(name) {
    if (name === "bridge") {
      playTone(220, 440, 0.42, "triangle", 0.075);
      playTone(440, 880, 0.64, "sine", 0.045, 0.15);
    } else if (name === "jump") {
      playTone(210, 390, 0.16, "triangle", 0.035);
    } else if (name === "land") {
      playTone(115, 58, 0.19, "sine", 0.075);
      playTone(260, 145, 0.1, "triangle", 0.025);
    } else if (name === "impact") {
      playTone(145, 52, 0.32, "sawtooth", 0.055);
    } else if (name === "combo") {
      playTone(392, 523.25, 0.22, "sine", 0.045);
      playTone(523.25, 783.99, 0.3, "sine", 0.035, 0.12);
    }
  }

  function updateVisualEffects(delta) {
    if (state.bridgeActivation) {
      state.bridgeActivation.age += delta;
      if (state.bridgeActivation.age >= 1.05) state.bridgeActivation = null;
    }
    if (state.landingFeedback) {
      state.landingFeedback.age += delta;
      if (state.landingFeedback.age >= 0.48) state.landingFeedback = null;
    }
  }

  function bridgeRevealProgress() {
    return state.bridgeActivation
      ? Math.min(1, state.bridgeActivation.age / 1.05)
      : 1;
  }

  const paper = "#e8dfcc";
  const ink = "#493a30";
  const rust = "#9c573e";
  const leftGround = [[0, 0.6], [0.11, 0.57], [0.2, 0.61], [0.31, 0.55], [0.4, 0.58]];
  const rightGround = [[0.59, 0.57], [0.67, 0.61], [0.77, 0.55], [0.88, 0.6], [1, 0.56]];
  const viaductStart = { x: 0.4, y: 0.58 };
  const farStation = { x: 0.59, y: 0.57 };
  const advancedLeftGround = [[0, 0.6], [0.11, 0.57], [0.2, 0.61], [0.28, 0.58]];
  const advancedRightGround = [[0.72, 0.58], [0.82, 0.61], [0.91, 0.56], [1, 0.59]];
  const advancedStart = { x: 0.28, y: 0.58 };
  const advancedEnd = { x: 0.72, y: 0.58 };
  const advancedRelayX = 0.5;
  const advancedLanes = {
    upper: { label: "UPPER", relayY: 0.43 },
    lower: { label: "LOWER", relayY: 0.71 },
  };
  const alignmentHoldDuration = 1.1;
  const horizontalSpeedPerCanvasWidth = 0.25;
  const airSpeedPerCanvasWidth = 0.3;
  const jumpImpulsePerCanvasHeight = 500 / 440;
  const gravityPerCanvasHeight = 1050 / 440;
  const jumpBufferDuration = 0.12;
  const coyoteTimeDuration = 0.12;
  const inkSpillCenter = 0.5;
  const inkSpillPhases = {
    idle: { duration: 6, label: "CALM · NEXT SPILL" },
    warning: { duration: 2.5, label: "INK GATHERING" },
    spreading: { duration: 5, label: "SPREADING · LEAP OR WAIT" },
    drying: { duration: 4, label: "DRYING · PATH CLEARING" },
  };
  const maxInkSpillRadius = 0.072;
  const tutorialLessons = [
    {
      title: "Align the first station",
      copy: "Aim at the red station. This first lock is forgiving; use the canvas or fine controls.",
    },
    {
      title: "Cross the calm bridge",
      copy: "Walk or jump to the eastern ridge. The first crossing has no ink hazard.",
    },
    {
      title: "Sight back across",
      copy: "From the eastern ridge, align the western station to build a return bridge.",
    },
    {
      title: "Meet a small ink tide",
      copy: "Cross back over the narrow spill. Jump it, or wait for the ink to dry.",
    },
    {
      title: "Align for the final bridge",
      copy: "On the western ridge, aim at the eastern station again. The next tide spreads farther.",
    },
    {
      title: "Cross the wider spill",
      copy: "Leap across the growing ink and land on the eastern ridge to finish training.",
    },
  ];

  function inkSpillRadiusForTier() {
    if (state.level === "advanced") return 0.045;
    return state.inkTier >= 2 ? maxInkSpillRadius : state.inkTier === 1 ? 0.045 : 0;
  }

  function getBridgeStart() {
    return state.level === "advanced" ? advancedStart : viaductStart;
  }

  function getBridgeEnd() {
    return state.level === "advanced" ? advancedEnd : farStation;
  }

  function getBridgePoints() {
    if (state.level === "advanced") {
      return [
        advancedStart,
        { x: advancedRelayX, y: advancedLanes[state.selectedLane].relayY },
        advancedEnd,
      ];
    }
    return [viaductStart, farStation];
  }

  function getGroundSegments() {
    return state.level === "advanced"
      ? [advancedLeftGround, advancedRightGround]
      : [leftGround, rightGround];
  }

  function getAdvancedTargets() {
    const points = getBridgePoints();
    return [
      { ...points[0], label: "WEST ANCHOR" },
      { ...points[1], label: `${advancedLanes[state.selectedLane].label} RELAY` },
      { ...points[2], label: "EAST ANCHOR" },
    ];
  }

  function getAdvancedSightTargets() {
    const offset = 10 / Math.max(1, state.width);
    return getAdvancedTargets().flatMap((target, anchorIndex) => [
      {
        x: target.x - offset,
        y: target.y,
        label: `${target.label} · POINT A`,
        marker: `${anchorIndex + 1}A`,
      },
      {
        x: target.x + offset,
        y: target.y,
        label: `${target.label} · POINT B`,
        marker: `${anchorIndex + 1}B`,
      },
    ]);
  }

  function getTargetStation() {
    if (state.level === "advanced") {
      const targetIndex = state.advancedPuzzleIndex * 2 + state.advancedPairIndex;
      return getAdvancedSightTargets()[Math.min(targetIndex, 5)];
    }
    return state.player.lastPlatform === "west" ? farStation : viaductStart;
  }

  function updateTutorialDisplay() {
    if (state.level === "advanced") {
      const locksCompleted = state.advancedPuzzleIndex * 2 + state.advancedPairIndex;
      const progress = state.advancedComplete
        ? 100
        : state.viaductBuilt
          ? 80
          : Math.round(locksCompleted / 6 * 70);
      advancedLaneChoice.hidden = state.viaductBuilt
        || state.advancedComplete
        || state.advancedPuzzleIndex > 0
        || state.advancedPairIndex > 0;
      upperLaneButton.setAttribute("aria-pressed", String(state.selectedLane === "upper"));
      lowerLaneButton.setAttribute("aria-pressed", String(state.selectedLane === "lower"));
      advancedLevelButton.textContent = "Restart advanced survey";
      tutorialLevelButton.hidden = false;
      if (state.advancedComplete) {
        tutorialStepReadout.textContent = "ADVANCED SURVEY COMPLETE";
        tutorialTitle.textContent = "A route well measured";
        tutorialCopy.textContent = "The split bridge remains open. Clean crossings build your combo; the ink tide keeps moving.";
      } else if (state.viaductBuilt) {
        tutorialStepReadout.textContent = "ALIGNMENT SOLVED · 6 / 6";
        tutorialTitle.textContent = `${advancedLanes[state.selectedLane].label.toLowerCase()} lane is live`;
        tutorialCopy.textContent = "Leap the broken spans and moving ink seals, then cross the central spill on your selected lane.";
      } else {
        const target = getTargetStation();
        const pointLetter = state.advancedPairIndex === 0 ? "A" : "B";
        tutorialStepReadout.textContent = `ANCHOR ${state.advancedPuzzleIndex + 1} / 3 · POINT ${pointLetter}`;
        tutorialTitle.textContent = `Align the ${target.label.toLowerCase()}`;
        tutorialCopy.textContent = state.advancedPuzzleIndex === 0 && state.advancedPairIndex === 0
          ? "Choose a lane and lock six sights in 45 seconds. Each needs 1 second; breaking a charged hold spends one of three misses."
          : state.advancedPairIndex === 1
            ? "Point A is locked. Aim at point B and hold steady; earlier locks stay set."
            : "Both sights at the previous anchor are locked. Pair points A and B here to continue.";
      }
      tutorialProgressTrack.setAttribute("aria-valuenow", String(progress));
      tutorialProgress.style.width = `${progress}%`;
      updateAlignmentOpportunities();
      return;
    }

    advancedLaneChoice.hidden = true;
    advancedLevelButton.textContent = "Launch advanced survey";
    tutorialLevelButton.hidden = true;
    updateAlignmentOpportunities();
    const completed = state.tutorialStep >= tutorialLessons.length;
    const progress = completed ? 100 : Math.round(state.tutorialStep / tutorialLessons.length * 100);
    if (completed) {
      tutorialStepReadout.textContent = "TRAINING COMPLETE";
      tutorialTitle.textContent = "The field is yours";
      tutorialCopy.textContent = "Full ink tides remain. Keep crossing cleanly to build your combo.";
    } else {
      const lesson = tutorialLessons[state.tutorialStep];
      tutorialStepReadout.textContent = `LESSON ${String(state.tutorialStep + 1).padStart(2, "0")} / 06`;
      tutorialTitle.textContent = lesson.title;
      tutorialCopy.textContent = lesson.copy;
    }
    tutorialProgressTrack.setAttribute("aria-valuenow", String(progress));
    tutorialProgress.style.width = `${progress}%`;
  }

  function updateAlignmentOpportunities() {
    const active = state.level === "advanced" && !state.viaductBuilt && !state.timeExpired;
    alignmentOpportunitiesReadout.hidden = !active;
    if (active) {
      const remaining = advancedAlignmentMissLimit - state.alignmentMisses;
      alignmentOpportunitiesReadout.textContent = `MISSED HOLDS · ${remaining} LEFT`;
      alignmentOpportunitiesReadout.setAttribute("aria-label", `${remaining} alignment misses remaining`);
    }
  }

  function beginInkSpillLesson() {
    if (state.inkTier === 0) {
      state.inkSpill = { phase: "idle", phaseTime: 0, radius: 0, lastSecond: -1 };
      inkTide.hidden = true;
      return;
    }
    const radius = 0.02 + 0.6 / inkSpillPhases.spreading.duration * (inkSpillRadiusForTier() - 0.02);
    state.inkSpill = { phase: "spreading", phaseTime: 0.6, radius, lastSecond: -1 };
    inkTide.hidden = false;
  }
  function seededNoise(seed) {
    let value = seed;
    return () => {
      value = (value * 16807) % 2147483647;
      return (value - 1) / 2147483646;
    };
  }

  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const previousHeight = state.height;
    state.width = bounds.width;
    state.height = bounds.height;
    if (previousHeight > 0 && !state.player.grounded) {
      state.player.vy *= state.height / previousHeight;
    }
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawScene();
  }

  function line(points, color, width, alpha) {
    if (points.length < 2) return;
    context.beginPath();
    context.moveTo(points[0].x * state.width, points[0].y * state.height);
    for (let index = 1; index < points.length; index += 1) {
      context.lineTo(points[index].x * state.width, points[index].y * state.height);
    }
    context.strokeStyle = color;
    context.globalAlpha = alpha;
    context.lineWidth = width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.stroke();
    context.globalAlpha = 1;
  }

  function drawMountain(points, fill, stroke) {
    context.beginPath();
    context.moveTo(0, state.height);
    context.lineTo(points[0][0] * state.width, points[0][1] * state.height);
    points.forEach(([x, y]) => context.lineTo(x * state.width, y * state.height));
    context.lineTo(state.width, state.height);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    context.beginPath();
    context.moveTo(points[0][0] * state.width, points[0][1] * state.height);
    points.forEach(([x, y]) => context.lineTo(x * state.width, y * state.height));
    context.strokeStyle = stroke;
    context.lineWidth = 1;
    context.stroke();
  }

  function drawFloatingScroll(x, y, scale, rotation, sealColor) {
    const scrollWidth = state.width * 0.15 * scale;
    const scrollHeight = state.height * 0.052 * scale;
    const xPosition = x * state.width;
    const yPosition = y * state.height;

    context.save();
    context.translate(xPosition, yPosition);
    context.rotate(rotation);
    context.shadowColor = "rgba(54, 41, 28, .26)";
    context.shadowBlur = 12 * scale;
    context.shadowOffsetX = 2 * scale;
    context.shadowOffsetY = 6 * scale;

    const parchment = context.createLinearGradient(0, -scrollHeight / 2, 0, scrollHeight / 2);
    parchment.addColorStop(0, "#f7eedc");
    parchment.addColorStop(0.5, "#e7d8ba");
    parchment.addColorStop(1, "#d0bb96");
    context.fillStyle = parchment;
    context.strokeStyle = "rgba(81, 61, 40, .52)";
    context.lineWidth = 0.7;
    context.beginPath();
    context.roundRect(-scrollWidth / 2, -scrollHeight / 2, scrollWidth, scrollHeight, scrollHeight * 0.12);
    context.fill();
    context.stroke();

    context.shadowColor = "transparent";
    context.strokeStyle = "rgba(80, 57, 37, .34)";
    context.lineWidth = 0.5;
    for (let index = 0; index < 3; index += 1) {
      const lineY = (index - 1) * scrollHeight * 0.2;
      context.beginPath();
      context.moveTo(-scrollWidth * 0.34, lineY);
      context.bezierCurveTo(-scrollWidth * 0.13, lineY - scrollHeight * 0.1, scrollWidth * 0.02, lineY + scrollHeight * 0.1, scrollWidth * 0.31, lineY - scrollHeight * 0.015);
      context.stroke();
    }

    context.fillStyle = "#b59a72";
    context.strokeStyle = "rgba(79, 58, 38, .68)";
    context.lineWidth = 0.8;
    [-scrollWidth / 2, scrollWidth / 2].forEach((end) => {
      context.beginPath();
      context.ellipse(end, 0, scrollHeight * 0.22, scrollHeight * 0.55, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.beginPath();
      context.ellipse(end, 0, scrollHeight * 0.1, scrollHeight * 0.34, 0, 0, Math.PI * 2);
      context.stroke();
    });

    context.fillStyle = sealColor;
    context.globalAlpha = 0.86;
    context.beginPath();
    context.arc(scrollWidth * 0.22, scrollHeight * 0.17, scrollHeight * 0.17, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.restore();
  }

  function getMovingObstacles() {
    if (state.level !== "advanced" || !state.viaductBuilt) return [];
    return [
      { center: 0.447, phaseOffset: 0, amplitude: 0.012 },
      { center: 0.705, phaseOffset: Math.PI / 2, amplitude: 0.01 },
    ].map(({ center, phaseOffset, amplitude }) => {
      const x = center + Math.sin(state.movingObstacle.phase + phaseOffset) * amplitude;
      const scale = characterSize().scale / 1.15;
      const routeHeight = bridgeHeightAt(x, getBridgePoints());
      return routeHeight === null ? null : {
        x,
        y: routeHeight - 0.025,
        radiusX: 8 * scale / state.width,
        radiusY: 6 * scale / state.height,
      };
    }).filter(Boolean);
  }

  function updateMovingObstacle(delta) {
    if (state.level !== "advanced" || !state.viaductBuilt || state.timeExpired) return;
    state.movingObstacle.phase = (state.movingObstacle.phase + delta * 1.6) % (Math.PI * 2);
  }

  function drawMovingObstacles() {
    getMovingObstacles().forEach((obstacle) => {
      const x = obstacle.x * state.width;
      const y = obstacle.y * state.height;
      const scale = characterSize().scale / 1.15;
      context.save();
      context.strokeStyle = "rgba(156, 87, 62, .68)";
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(x - 15 * scale, y + 6 * scale);
      context.lineTo(x - 9 * scale, y);
      context.moveTo(x + 9 * scale, y);
      context.lineTo(x + 15 * scale, y + 6 * scale);
      context.stroke();
      context.fillStyle = "#302925";
      context.strokeStyle = "#9c573e";
      context.beginPath();
      context.ellipse(x, y, 7 * scale, 5 * scale, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.fillStyle = "#d5b87e";
      context.beginPath();
      context.arc(x, y, 1.3 * scale, 0, Math.PI * 2);
      context.fill();
      context.restore();
    });
  }

  function drawInkSpill() {
    const spill = state.inkSpill;
    if (!state.viaductBuilt || spill.radius <= 0) return;

    const x = inkSpillCenter * state.width;
    const y = terrainHeightAt(inkSpillCenter) * state.height - 1;
    const radiusX = spill.radius * state.width;
    const radiusY = 5 + Math.min(7, spill.radius * 100);
    const wobble = Math.sin(spill.phaseTime * 4) * 1.4;

    context.save();
    context.fillStyle = "rgba(35, 29, 27, .88)";
    context.strokeStyle = "rgba(26, 24, 23, .62)";
    context.lineWidth = 1;
    context.shadowColor = "rgba(28, 24, 22, .35)";
    context.shadowBlur = 5;
    context.beginPath();
    context.moveTo(x - radiusX, y + wobble);
    context.bezierCurveTo(
      x - radiusX * 0.82, y - radiusY * 1.25,
      x - radiusX * 0.42, y - radiusY * 0.72,
      x - radiusX * 0.18, y - radiusY,
    );
    context.bezierCurveTo(
      x + radiusX * 0.28, y - radiusY * 1.18,
      x + radiusX * 0.82, y - radiusY * 0.58,
      x + radiusX, y + wobble * 0.4,
    );
    context.bezierCurveTo(
      x + radiusX * 0.75, y + radiusY * 0.82,
      x + radiusX * 0.22, y + radiusY * 0.58,
      x, y + radiusY * 0.68,
    );
    context.bezierCurveTo(
      x - radiusX * 0.36, y + radiusY,
      x - radiusX * 0.8, y + radiusY * 0.55,
      x - radiusX, y + wobble,
    );
    context.closePath();
    context.fill();
    context.stroke();
    context.shadowBlur = 0;
    [
      [-0.72, -0.75, 1.7],
      [-0.43, 0.68, 1.1],
      [0.56, -0.62, 1.4],
      [0.82, 0.42, 1],
    ].forEach(([offsetX, offsetY, size]) => {
      context.beginPath();
      context.arc(x + radiusX * offsetX, y + radiusY * offsetY, size, 0, Math.PI * 2);
      context.fill();
    });
    context.restore();
  }

  function drawCalligraphicOrnaments() {
    const { width, height } = state;
    context.save();
    context.strokeStyle = "rgba(82, 57, 40, .38)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(width * 0.045, height * 0.19);
    context.bezierCurveTo(width * 0.14, height * 0.1, width * 0.09, height * 0.34, width * 0.19, height * 0.25);
    context.bezierCurveTo(width * 0.24, height * 0.2, width * 0.17, height * 0.14, width * 0.14, height * 0.22);
    context.bezierCurveTo(width * 0.11, height * 0.3, width * 0.23, height * 0.34, width * 0.27, height * 0.24);
    context.stroke();

    context.globalAlpha = 0.68;
    context.lineWidth = 0.65;
    context.beginPath();
    context.moveTo(width * 0.045, height * 0.19);
    context.bezierCurveTo(width * 0.12, height * 0.09, width * 0.15, height * 0.15, width * 0.2, height * 0.16);
    context.bezierCurveTo(width * 0.24, height * 0.17, width * 0.28, height * 0.11, width * 0.27, height * 0.08);
    context.stroke();

    context.fillStyle = rust;
    context.beginPath();
    context.ellipse(width * 0.045, height * 0.19, 2, 3.5, -0.5, 0, Math.PI * 2);
    context.fill();
    context.font = "italic 13px Georgia, serif";
    context.fillStyle = "rgba(69, 51, 37, .72)";
    context.fillText("Valle profunda", width * 0.045, height * 0.39);
    context.font = "7px 'DM Mono', monospace";
    context.fillStyle = "rgba(69, 51, 37, .54)";
    context.fillText("CARTA · XVII", width * 0.047, height * 0.425);
    context.restore();
  }

  function drawChasm() {
    if (state.level === "advanced") {
      drawAdvancedChasm();
      return;
    }

    const { width, height } = state;
    const leftRim = [
      [0, 0.6], [0.11, 0.57], [0.2, 0.61], [0.31, 0.55],
      [0.4, 0.58], [0.46, 0.66], [0.43, 0.74], [0.48, 0.82],
      [0.44, 0.91], [0.49, 1], [0, 1],
    ];
    const rightRim = [
      [1, 0.56], [0.88, 0.6], [0.77, 0.55], [0.67, 0.61],
      [0.59, 0.57], [0.54, 0.66], [0.58, 0.76], [0.53, 0.84],
      [0.58, 0.92], [0.54, 1], [1, 1],
    ];
    drawMountain(leftRim, "#95836b", "rgba(60, 48, 37, .7)");
    drawMountain(rightRim, "#8c7a62", "rgba(60, 48, 37, .7)");

    const abyss = context.createLinearGradient(0, height * 0.58, 0, height);
    abyss.addColorStop(0, "#5c5144");
    abyss.addColorStop(0.34, "#36332f");
    abyss.addColorStop(1, "#242a2a");
    context.beginPath();
    context.moveTo(width * 0.46, height * 0.65);
    context.lineTo(width * 0.54, height * 0.65);
    context.lineTo(width * 0.59, height * 0.78);
    context.lineTo(width * 0.54, height * 0.86);
    context.lineTo(width * 0.58, height);
    context.lineTo(width * 0.49, height);
    context.lineTo(width * 0.44, height * 0.9);
    context.lineTo(width * 0.48, height * 0.81);
    context.lineTo(width * 0.43, height * 0.73);
    context.closePath();
    context.fillStyle = abyss;
    context.fill();

    context.save();
    context.globalAlpha = 0.52;
    context.strokeStyle = "#d1b98e";
    context.lineWidth = 1.1;
    context.beginPath();
    context.moveTo(width * 0.505, height * 0.64);
    context.bezierCurveTo(width * 0.47, height * 0.72, width * 0.56, height * 0.76, width * 0.51, height * 0.84);
    context.bezierCurveTo(width * 0.48, height * 0.89, width * 0.55, height * 0.93, width * 0.53, height);
    context.stroke();

    context.strokeStyle = "rgba(229, 210, 175, .38)";
    context.lineWidth = 0.65;
    [
      [[0.08, 0.67], [0.2, 0.71], [0.32, 0.67], [0.435, 0.75]],
      [[0.05, 0.75], [0.18, 0.79], [0.31, 0.75], [0.45, 0.83]],
      [[0.92, 0.67], [0.8, 0.7], [0.68, 0.67], [0.56, 0.75]],
      [[0.94, 0.76], [0.82, 0.79], [0.7, 0.75], [0.55, 0.84]],
    ].forEach((contour) => {
      context.beginPath();
      context.moveTo(contour[0][0] * width, contour[0][1] * height);
      context.bezierCurveTo(
        contour[1][0] * width, contour[1][1] * height,
        contour[2][0] * width, contour[2][1] * height,
        contour[3][0] * width, contour[3][1] * height,
      );
      context.stroke();
    });
    context.restore();

    context.strokeStyle = "rgba(243, 224, 185, .54)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(width * 0.455, height * 0.65);
    context.lineTo(width * 0.46, height * 0.69);
    context.moveTo(width * 0.545, height * 0.65);
    context.lineTo(width * 0.54, height * 0.69);
    context.stroke();
  }

  function drawAdvancedChasm() {
    const { width, height } = state;
    const drawBank = (points, fill, stroke) => {
      context.beginPath();
      context.moveTo(points[0][0] * width, height);
      points.forEach(([x, y]) => context.lineTo(x * width, y * height));
      context.lineTo(points[points.length - 1][0] * width, height);
      context.closePath();
      context.fillStyle = fill;
      context.fill();
      context.beginPath();
      context.moveTo(points[0][0] * width, points[0][1] * height);
      points.forEach(([x, y]) => context.lineTo(x * width, y * height));
      context.strokeStyle = stroke;
      context.lineWidth = 1;
      context.stroke();
    };

    drawBank(
      [[0, 0.6], [0.1, 0.57], [0.2, 0.61], [0.28, 0.58], [0.32, 0.68], [0.29, 0.82], [0.35, 1]],
      "#95836b", "rgba(60, 48, 37, .72)",
    );
    drawBank(
      [[0.65, 1], [0.71, 0.82], [0.68, 0.7], [0.72, 0.58], [0.82, 0.61], [0.91, 0.56], [1, 0.59]],
      "#8c7a62", "rgba(60, 48, 37, .72)",
    );

    const abyss = context.createLinearGradient(0, height * 0.57, 0, height);
    abyss.addColorStop(0, "#5c5144");
    abyss.addColorStop(0.35, "#36332f");
    abyss.addColorStop(1, "#242a2a");
    context.fillStyle = abyss;
    context.beginPath();
    context.moveTo(width * 0.28, height * 0.58);
    context.lineTo(width * 0.72, height * 0.58);
    context.lineTo(width * 0.68, height * 0.74);
    context.lineTo(width * 0.72, height * 0.87);
    context.lineTo(width * 0.65, height);
    context.lineTo(width * 0.35, height);
    context.lineTo(width * 0.3, height * 0.83);
    context.lineTo(width * 0.33, height * 0.7);
    context.closePath();
    context.fill();

    context.save();
    context.strokeStyle = "rgba(229, 210, 175, .38)";
    context.lineWidth = 0.7;
    [
      [[0.29, 0.67], [0.4, 0.71], [0.44, 0.78], [0.5, 0.8]],
      [[0.71, 0.67], [0.6, 0.71], [0.56, 0.78], [0.5, 0.8]],
      [[0.32, 0.78], [0.42, 0.82], [0.46, 0.88], [0.5, 0.9]],
      [[0.68, 0.78], [0.58, 0.82], [0.54, 0.88], [0.5, 0.9]],
    ].forEach((contour) => {
      context.beginPath();
      context.moveTo(contour[0][0] * width, contour[0][1] * height);
      context.bezierCurveTo(
        contour[1][0] * width, contour[1][1] * height,
        contour[2][0] * width, contour[2][1] * height,
        contour[3][0] * width, contour[3][1] * height,
      );
      context.stroke();
    });
    context.restore();
  }

  function drawAlignmentTargets() {
    if (state.level === "advanced") {
      const activeTargetIndex = state.advancedPuzzleIndex * 2 + state.advancedPairIndex;
      getAdvancedSightTargets().forEach((target, index) => {
        const x = target.x * state.width;
        const y = target.y * state.height;
        const color = state.viaductBuilt || index < activeTargetIndex
          ? "#d9bf83"
          : index === activeTargetIndex ? rust : "#8c7a62";
        context.save();
        context.strokeStyle = color;
        context.fillStyle = color;
        context.globalAlpha = 0.9;
        context.lineWidth = 0.9;
        context.beginPath();
        context.arc(x, y, index === activeTargetIndex && !state.viaductBuilt ? 7 : 4, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.moveTo(x - 7, y);
        context.lineTo(x - 2, y);
        context.moveTo(x + 2, y);
        context.lineTo(x + 7, y);
        context.moveTo(x, y - 7);
        context.lineTo(x, y - 2);
        context.moveTo(x, y + 2);
        context.lineTo(x, y + 7);
        context.stroke();
        context.beginPath();
        context.arc(x, y, 1.5, 0, Math.PI * 2);
        context.fill();
        context.font = "6px 'DM Mono', monospace";
        context.fillText(target.marker, x + 6, y - 6);
        context.restore();
      });
      return;
    }

    const target = getTargetStation();
    const stations = [
      { ...viaductStart, color: state.viaductBuilt ? "#d9bf83" : target === viaductStart ? rust : "#b69a69" },
      { ...farStation, color: state.viaductBuilt ? "#d9bf83" : target === farStation ? rust : "#b69a69" },
    ];
    stations.forEach((station) => {
      const x = station.x * state.width;
      const y = station.y * state.height;
      context.save();
      context.strokeStyle = station.color;
      context.fillStyle = station.color;
      context.globalAlpha = state.viaductBuilt ? 0.9 : 0.75;
      context.lineWidth = 0.8;
      context.beginPath();
      context.arc(x, y, 5, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(x - 8, y);
      context.lineTo(x - 3, y);
      context.moveTo(x + 3, y);
      context.lineTo(x + 8, y);
      context.moveTo(x, y - 8);
      context.lineTo(x, y - 3);
      context.moveTo(x, y + 3);
      context.lineTo(x, y + 8);
      context.stroke();
      context.beginPath();
      context.arc(x, y, 1.4, 0, Math.PI * 2);
      context.fill();
      context.restore();
    });

    if (!state.viaductBuilt) {
      context.save();
      context.fillStyle = "rgba(66, 54, 41, .78)";
      context.font = "7px 'DM Mono', monospace";
      const stationLabel = target === farStation ? "EAST STATION" : "WEST STATION";
      context.fillText(stationLabel, state.width * (target.x + 0.02), state.height * (target.y - 0.035));
      context.restore();
    }
  }

  function drawAdvancedLaneBlueprints() {
    ["upper", "lower"].forEach((lane) => {
      const points = [
        advancedStart,
        { x: advancedRelayX, y: advancedLanes[lane].relayY },
        advancedEnd,
      ];
      context.save();
      context.globalAlpha = state.selectedLane === lane ? 0.62 : 0.24;
      context.strokeStyle = state.selectedLane === lane ? rust : "#6f6453";
      context.lineWidth = state.selectedLane === lane ? 2 : 1;
      context.setLineDash([4, 5]);
      context.beginPath();
      context.moveTo(points[0].x * state.width, points[0].y * state.height);
      points.slice(1).forEach((point) => context.lineTo(point.x * state.width, point.y * state.height));
      context.stroke();
      context.restore();
    });
  }

  function traceAdvancedLaserPath(points) {
    context.beginPath();
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1];
      const to = points[index];
      let cursor = from.x;
      context.moveTo(from.x * state.width, from.y * state.height);
      advancedBridgeGaps.forEach((gap) => {
        if (gap.end <= from.x || gap.start >= to.x) return;
        const gapStart = Math.max(gap.start, from.x);
        const gapEnd = Math.min(gap.end, to.x);
        if (gapStart > cursor) {
          const height = bridgeHeightAt(gapStart, [from, to]);
          context.lineTo(gapStart * state.width, height * state.height);
        }
        cursor = Math.max(cursor, gapEnd);
        const height = bridgeHeightAt(cursor, [from, to]);
        context.moveTo(cursor * state.width, height * state.height);
      });
      if (cursor < to.x) context.lineTo(to.x * state.width, to.y * state.height);
    }
  }

  function drawAdvancedSteppingPlatforms() {
    getAdvancedSteppingPlatforms().forEach((platform) => {
      const x = platform.start * state.width;
      const y = platform.y * state.height;
      const width = (platform.end - platform.start) * state.width;
      context.save();
      context.fillStyle = "#d3c09d";
      context.strokeStyle = "rgba(91, 67, 43, .85)";
      context.lineWidth = 1;
      context.beginPath();
      context.roundRect(x, y - 2, width, 8, 2);
      context.fill();
      context.stroke();
      context.strokeStyle = "rgba(255, 242, 211, .75)";
      context.lineWidth = 0.8;
      context.beginPath();
      context.moveTo(x + 3, y);
      context.lineTo(x + width - 3, y);
      context.stroke();
      context.restore();
    });
  }

  function drawLandingFeedback() {
    if (!state.landingFeedback) return;
    const progress = Math.min(1, state.landingFeedback.age / 0.48);
    const x = state.landingFeedback.x * state.width;
    const floor = surfaceHeightUnderPlayer(state.landingFeedback.x, 0);
    if (floor === null) return;
    const y = floor * state.height;
    context.save();
    context.globalAlpha = (1 - progress) * 0.7;
    context.strokeStyle = "#5b3928";
    context.lineWidth = 1.2 - progress * 0.6;
    context.beginPath();
    context.ellipse(x, y, 4 + progress * 22, 1.5 + progress * 4, 0, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = "#714632";
    for (let speck = 0; speck < 5; speck += 1) {
      const angle = speck * Math.PI * 0.4;
      const distance = 4 + progress * 13;
      context.beginPath();
      context.arc(
        x + Math.cos(angle) * distance,
        y - Math.abs(Math.sin(angle)) * distance * 0.34,
        Math.max(0.35, 1.2 - progress),
        0,
        Math.PI * 2,
      );
      context.fill();
    }
    context.restore();
  }

  function drawViaduct() {
    if (!state.viaductBuilt) return;
    const reveal = bridgeRevealProgress();
    if (state.level === "advanced") {
      const activePoints = getBridgePoints();
      const inactiveLane = state.selectedLane === "upper" ? "lower" : "upper";
      const alternatePoints = [
        advancedStart,
        { x: advancedRelayX, y: advancedLanes[inactiveLane].relayY },
        advancedEnd,
      ];
      context.save();
      context.globalAlpha = 0.25;
      context.strokeStyle = "#6f6453";
      context.lineWidth = 1.5;
      context.setLineDash([4, 5]);
      context.beginPath();
      context.moveTo(alternatePoints[0].x * state.width, alternatePoints[0].y * state.height);
      alternatePoints.slice(1).forEach((point) => context.lineTo(point.x * state.width, point.y * state.height));
      context.stroke();
      context.setLineDash([]);

      const revealX = (advancedStart.x + (advancedEnd.x - advancedStart.x) * reveal) * state.width;
      context.save();
      context.beginPath();
      context.rect(0, 0, revealX, state.height);
      context.clip();
      context.lineCap = "round";
      context.shadowColor = "rgba(241, 197, 112, .95)";
      context.shadowBlur = 12;
      context.strokeStyle = "rgba(231, 183, 99, .78)";
      context.lineWidth = 6;
      traceAdvancedLaserPath(activePoints);
      context.stroke();
      context.shadowBlur = 0;
      context.strokeStyle = "#f4d893";
      context.lineWidth = 2.2;
      traceAdvancedLaserPath(activePoints);
      context.stroke();
      context.strokeStyle = "rgba(105, 75, 43, .82)";
      context.lineWidth = 1;
      const relay = activePoints[1];
      if (relay.x * state.width <= revealX) {
        context.beginPath();
        context.moveTo(relay.x * state.width, relay.y * state.height - 5);
        context.lineTo(relay.x * state.width, relay.y * state.height + 5);
        context.stroke();
      }
      context.restore();
      context.restore();
      drawAdvancedSteppingPlatforms();
      return;
    }

    const startX = state.width * viaductStart.x;
    const endX = state.width * farStation.x;
    const startY = state.height * viaductStart.y;
    const endY = state.height * farStation.y;
    const revealEndX = startX + (endX - startX) * reveal;
    const revealEndY = startY + (endY - startY) * reveal;

    context.save();
    context.lineCap = "round";
    context.shadowColor = "rgba(241, 197, 112, .95)";
    context.shadowBlur = 12;
    context.strokeStyle = "rgba(231, 183, 99, .78)";
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(startX, startY);
    context.lineTo(revealEndX, revealEndY);
    context.stroke();

    context.shadowBlur = 0;
    context.strokeStyle = "#f4d893";
    context.lineWidth = 2.2;
    context.beginPath();
    context.moveTo(startX, startY);
    context.lineTo(revealEndX, revealEndY);
    context.stroke();

    context.strokeStyle = "rgba(255, 246, 216, .92)";
    context.lineWidth = 0.8;
    context.beginPath();
    context.moveTo(startX, startY - 2);
    context.lineTo(revealEndX, revealEndY - 2);
    context.stroke();

    context.strokeStyle = "rgba(105, 75, 43, .82)";
    context.lineWidth = 0.8;
    for (let index = 1; index < 6; index += 1) {
      const progress = index / 6;
      if (progress > reveal) continue;
      const x = startX + (endX - startX) * progress;
      const y = startY + (endY - startY) * progress;
      context.beginPath();
      context.moveTo(x, y - 2.5);
      context.lineTo(x, y + 2.5);
      context.stroke();
    }

    context.fillStyle = "#fff1c8";
    context.beginPath();
    context.arc(startX, startY, 2.6, 0, Math.PI * 2);
    context.fill();
    if (reveal >= 1) {
      context.beginPath();
      context.arc(endX, endY, 2.6, 0, Math.PI * 2);
      context.fill();
    } else {
      context.shadowColor = "rgba(255, 230, 173, .9)";
      context.shadowBlur = 10;
      context.beginPath();
      context.arc(revealEndX, revealEndY, 2.3, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawPaperTexture() {
    const { width, height } = state;
    const random = seededNoise(120);
    for (let index = 0; index < 700; index += 1) {
      const x = random() * width;
      const y = random() * height;
      const length = 1 + random() * 5;
      context.strokeStyle = `rgba(74, 59, 39, ${random() * 0.1})`;
      context.lineWidth = 0.45;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + length, y + length * 0.25);
      context.stroke();
    }
  }

  function characterSize() {
    const scale = Math.max(0.6, Math.min(1.15, state.width / 560));
    return { width: 22 * scale, height: 37 * scale, scale };
  }

  function bridgeHeightAt(x, points) {
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1];
      const to = points[index];
      if (x >= from.x && x <= to.x) {
        const progress = (x - from.x) / (to.x - from.x);
        return from.y + (to.y - from.y) * progress;
      }
    }
    return null;
  }

  function getAdvancedSteppingPlatforms() {
    const points = getBridgePoints();
    return advancedStepPlatforms.map((platform) => {
      const center = (platform.start + platform.end) / 2;
      const routeHeight = bridgeHeightAt(center, points);
      return { ...platform, y: (routeHeight === null ? 0.5 : routeHeight) + platform.heightOffset };
    });
  }

  function terrainHeightAt(x) {
    const bridgeStart = getBridgeStart();
    const bridgeEnd = getBridgeEnd();
    const bridgePoints = getBridgePoints();
    if (state.viaductBuilt && x >= bridgeStart.x && x <= bridgeEnd.x) {
      if (state.level === "advanced") {
        const platform = getAdvancedSteppingPlatforms().find((step) => x >= step.start && x <= step.end);
        if (platform) return platform.y;
        if (advancedBridgeGaps.some((gap) => x > gap.start && x < gap.end)) return null;
      }
      const bridgeHeight = bridgeHeightAt(x, bridgePoints);
      if (bridgeHeight !== null) return bridgeHeight;
    }
    const [westGround, eastGround] = getGroundSegments();
    const points = x <= bridgeStart.x ? westGround : x >= bridgeEnd.x ? eastGround : null;
    if (!points) return null;
    for (let index = 1; index < points.length; index += 1) {
      const [x2, y2] = points[index];
      const [x1, y1] = points[index - 1];
      if (x >= x1 && x <= x2) {
        const progress = (x - x1) / (x2 - x1);
        return y1 + (y2 - y1) * progress;
      }
    }
    return points[points.length - 1][1];
  }

  function surfaceHeightUnderPlayer(x, halfWidth) {
    const left = Math.max(0, x - halfWidth);
    const right = Math.min(1, x + halfWidth);
    const samples = [left, x, right];
    const groundSegments = getGroundSegments();
    [...groundSegments[0], ...groundSegments[1]].forEach(([pointX]) => {
      if (pointX >= left && pointX <= right) samples.push(pointX);
    });
    getBridgePoints().forEach(({ x: pointX }) => {
      if (pointX >= left && pointX <= right) samples.push(pointX);
    });
    if (state.level === "advanced" && state.viaductBuilt) {
      [...advancedBridgeGaps.flatMap(({ start, end }) => [start, end]),
        ...getAdvancedSteppingPlatforms().flatMap(({ start, end }) => [start, end])]
        .forEach((pointX) => {
          if (pointX >= left && pointX <= right) samples.push(pointX);
        });
    }

    let highestSurface = null;
    samples.forEach((sampleX) => {
      const surface = terrainHeightAt(sampleX);
      if (surface !== null && (highestSurface === null || surface < highestSurface)) {
        highestSurface = surface;
      }
    });
    return highestSurface;
  }

  function inkSpillEllipse() {
    if (!inkSpillBlocksPath()) return null;
    return {
      x: inkSpillCenter,
      y: terrainHeightAt(inkSpillCenter) - 1 / state.height,
      radiusX: state.inkSpill.radius,
      radiusY: (5 + Math.min(7, state.inkSpill.radius * 100)) / state.height,
    };
  }

  function playerOverlapsInkSpill(x, y, halfWidth, height, spill) {
    if (!spill) return false;
    const footDepth = Math.max(2 / state.height, height * 0.12);
    const nearestX = Math.max(x - halfWidth, Math.min(spill.x, x + halfWidth));
    const nearestY = Math.max(y + height - footDepth, Math.min(spill.y, y + height));
    const offsetX = (nearestX - spill.x) / spill.radiusX;
    const offsetY = (nearestY - spill.y) / spill.radiusY;
    return offsetX * offsetX + offsetY * offsetY <= 1;
  }

  function playerOverlapsMovingObstacle(x, y, halfWidth, height, obstacle) {
    const nearestX = Math.max(x - halfWidth, Math.min(obstacle.x, x + halfWidth));
    const nearestY = Math.max(y, Math.min(obstacle.y, y + height));
    const offsetX = (nearestX - obstacle.x) / obstacle.radiusX;
    const offsetY = (nearestY - obstacle.y) / obstacle.radiusY;
    return offsetX * offsetX + offsetY * offsetY <= 1;
  }

  function updateRegionReadout(x) {
    if (state.level === "advanced") {
      const start = getBridgeStart().x;
      const end = getBridgeEnd().x;
      const region = x < start
        ? "WESTERN BANK"
        : x < end
          ? state.viaductBuilt ? `${advancedLanes[state.selectedLane].label} LANE` : "THE WIDE CHASM"
          : "EASTERN BANK";
      if (regionReadout.textContent !== region) regionReadout.textContent = region;
      return;
    }

    const region = x < 0.24
      ? "WESTERN RIDGE"
      : x < 0.4
        ? "CHASM EDGE"
        : x < 0.59
          ? state.viaductBuilt ? "THE VIADUCT" : "THE CHASM"
          : "EASTERN RIDGE";
    if (regionReadout.textContent !== region) regionReadout.textContent = region;
  }

  function getCurrentRouteProgress() {
    const start = getBridgeStart().x;
    const end = getBridgeEnd().x;
    const position = Math.max(0, Math.min(1, (state.player.x - start) / (end - start)));
    if (state.player.crossingOrigin === "east") return 1 - position;
    if (state.player.crossingOrigin === "west") return position;
    return 0;
  }

  function getPlayerProgress() {
    if (state.level === "advanced") {
      if (state.advancedComplete) return 100;
      if (state.viaductBuilt) return Math.round(50 + getCurrentRouteProgress() * 50);
      const locksCompleted = state.advancedPuzzleIndex * 2 + state.advancedPairIndex;
      return Math.round(locksCompleted / 6 * 50);
    }

    if (state.tutorialStep >= tutorialLessons.length) return 100;
    if (state.viaductBuilt) {
      return Math.round((state.tutorialStep + getCurrentRouteProgress()) / tutorialLessons.length * 100);
    }
    return Math.round(state.tutorialStep / tutorialLessons.length * 100);
  }

  function updateHUDProgress() {
    const progress = getPlayerProgress();
    playerProgressValue.textContent = `${progress}%`;
    playerProgressTrack.setAttribute("aria-valuenow", String(progress));
    playerProgressFill.style.width = `${progress}%`;
  }

  function returnPlayerToCheckpoint(normalizedHeight, reason) {
    const player = state.player;
    const halfWidth = characterSize().width / state.width / 2;
    player.x = Math.max(halfWidth, Math.min(1 - halfWidth, player.checkpointX));
    const checkpointFloor = terrainHeightAt(player.x);
    player.y = checkpointFloor - normalizedHeight;
    player.vx = 0;
    player.vy = 0;
    player.grounded = true;
    player.jumpBuffer = 0;
    player.coyoteTime = 0;
    player.crossingOrigin = null;
    player.lastPlatform = player.x < getBridgeStart().x ? "west" : "east";
    state.landingFeedback = { x: player.x, age: 0 };
    playGameSound("impact");
    state.keys.clear();

    if (reason === "ink") {
      state.comboCount = 0;
      updateComboDisplay("Caught by the ink spill · streak broken; ink kept.");
    } else if (reason === "obstacle") {
      state.comboCount = 0;
      updateComboDisplay("Struck by the moving ink seal · streak broken; ink kept.");
    } else if (state.comboCount > 0) {
      state.comboCount = 0;
      updateComboDisplay("Streak broken by a fall · ink marks kept.");
    }
    updateRegionReadout(player.x);
  }

  function jump() {
    const player = state.player;
    if (state.timeExpired) return;
    startTimer();
    player.jumpBuffer = jumpBufferDuration;
  }

  function updateComboDisplay(message) {
    comboCountReadout.textContent = `×${state.comboCount}`;
    inkMarksReadout.textContent = `${state.inkMarks.toLocaleString()} INK`;
    comboMessage.textContent = message;
  }

  function completePlatformCrossing(destination) {
    state.comboCount += 1;
    playGameSound("combo");
    const earnedMarks = state.comboCount * 10;
    state.inkMarks += earnedMarks;
    const timeBonus = addCrossingTimeBonus();
    const timeBonusText = timeBonus > 0 ? `+${timeBonus}s` : "time bank full";
    updateComboDisplay(`Clean crossing · +${earnedMarks} ink · ${timeBonusText}.`);
    state.player.lastPlatform = destination;
    state.player.crossingOrigin = null;

    if (state.level === "advanced" && !state.advancedComplete) {
      state.advancedComplete = true;
      updateTutorialDisplay();
      endSurvey("win");
    } else if (state.tutorialStep === 1 || state.tutorialStep === 3) {
      state.tutorialStep += 1;
      state.inkTier = state.tutorialStep === 2 ? 1 : 2;
      state.viaductBuilt = false;
      state.bridgeActivation = null;
      state.alignmentHold = 0;
      state.inkSpill = { phase: "idle", phaseTime: 0, radius: 0, lastSecond: -1 };
      inkTide.hidden = true;
      alignmentProgress.setAttribute("aria-valuenow", "0");
      alignmentProgressFill.style.width = "0";
      updateTutorialDisplay();
    } else if (state.tutorialStep === 5) {
      state.tutorialStep = tutorialLessons.length;
      updateTutorialDisplay();
      endSurvey("win");
    }
  }

  function updatePlayer(delta) {
    if (state.timeExpired) return;
    const player = state.player;
    const size = characterSize();
    const normalizedWidth = size.width / state.width;
    const halfWidth = normalizedWidth / 2;
    const normalizedHeight = size.height / state.height;
    if (state.mouseWalking && state.mouseWalkTargetX !== null) {
      const walkDistance = state.mouseWalkTargetX - player.x;
      state.mouseWalkDirection = Math.abs(walkDistance) <= normalizedWidth
        ? null
        : walkDistance < 0 ? "left" : "right";
    }
    player.jumpBuffer = Math.max(0, player.jumpBuffer - delta);
    player.coyoteTime = player.grounded
      ? coyoteTimeDuration
      : Math.max(0, player.coyoteTime - delta);
    if (player.jumpBuffer > 0 && (player.grounded || player.coyoteTime > 0)) {
      player.vy = -jumpImpulsePerCanvasHeight * state.height;
      player.grounded = false;
      player.jumpBuffer = 0;
      player.coyoteTime = 0;
      playGameSound("jump");
    }
    const movingLeft = state.keys.has("left") || state.mouseWalkDirection === "left";
    const movingRight = state.keys.has("right") || state.mouseWalkDirection === "right";
    const direction = Number(movingRight) - Number(movingLeft);
    const horizontalSpeed = player.grounded
      ? horizontalSpeedPerCanvasWidth
      : airSpeedPerCanvasWidth;
    player.vx = direction * state.width * horizontalSpeed;
    if (direction) player.facing = direction;

    let wasGrounded = player.grounded;
    if (wasGrounded) {
      const currentFloor = surfaceHeightUnderPlayer(player.x, halfWidth);
      if (currentFloor !== null) {
        player.y = currentFloor - normalizedHeight;
      } else {
        wasGrounded = false;
        player.grounded = false;
      }
    }

    const previousX = player.x;
    const previousY = player.y;
    const minX = halfWidth;
    const maxX = 1 - halfWidth;
    const requestedX = player.x + player.vx * delta / state.width;
    let nextX = Math.max(minX, Math.min(maxX, requestedX));
    if (nextX !== requestedX) {
      player.vx = 0;
      if (direction > 0) state.keys.delete("right");
      if (direction < 0) state.keys.delete("left");
    }
    let support = surfaceHeightUnderPlayer(nextX, halfWidth);
    let nextY = player.y;
    let nextVelocityY = player.vy;
    const spill = inkSpillEllipse();

    if (wasGrounded && support === null) {
      wasGrounded = false;
      player.grounded = false;
    }

    if (wasGrounded && state.level === "advanced" && state.viaductBuilt && support !== null) {
      const currentSupport = surfaceHeightUnderPlayer(player.x, halfWidth);
      if (currentSupport !== null && support < currentSupport - 0.02) {
        wasGrounded = false;
        player.grounded = false;
      }
    }

    if (wasGrounded && support !== null) {
      nextY = support - normalizedHeight;
      if (playerOverlapsInkSpill(nextX, nextY, halfWidth, normalizedHeight, spill)) {
        const retreatLeft = previousX < inkSpillCenter
          || (previousX === inkSpillCenter && direction >= 0);
        const clearance = spill.radiusX + halfWidth + 0.002;
        nextX = Math.max(minX, Math.min(maxX, inkSpillCenter + (retreatLeft ? -clearance : clearance)));
        support = surfaceHeightUnderPlayer(nextX, halfWidth);
        if (support !== null) nextY = support - normalizedHeight;
        player.vx = 0;
        if (direction > 0) state.keys.delete("right");
        if (direction < 0) state.keys.delete("left");
      }
      if (support !== null) {
        player.grounded = true;
        nextVelocityY = 0;
      }
    }

    if (!wasGrounded) {
      nextVelocityY += gravityPerCanvasHeight * state.height * delta;
      nextY = player.y + nextVelocityY * delta / state.height;
      if (nextY < 0) {
        nextY = 0;
        nextVelocityY = Math.max(0, nextVelocityY);
      }

      support = surfaceHeightUnderPlayer(nextX, halfWidth);
      const previousBottom = previousY + normalizedHeight;
      const nextBottom = nextY + normalizedHeight;
      if (nextVelocityY >= 0 && support !== null
        && previousBottom <= support + 0.002 && nextBottom >= support) {
        nextY = support - normalizedHeight;
        if (playerOverlapsInkSpill(nextX, nextY, halfWidth, normalizedHeight, spill)) {
          returnPlayerToCheckpoint(normalizedHeight, "ink");
          return;
        }
        nextVelocityY = 0;
        player.grounded = true;
        state.landingFeedback = { x: nextX, age: 0 };
        playGameSound("land");
      } else {
        player.grounded = false;
      }
    }

    player.x = nextX;
    player.y = nextY;
    player.vy = nextVelocityY;
    const movingObstacles = getMovingObstacles();
    if (movingObstacles.some((obstacle) =>
      playerOverlapsMovingObstacle(player.x, player.y, halfWidth, normalizedHeight, obstacle))) {
      returnPlayerToCheckpoint(normalizedHeight, "obstacle");
      return;
    }
    if (player.y >= 1) {
      returnPlayerToCheckpoint(normalizedHeight, "fall");
      return;
    }

    if (player.grounded) {
      player.vy = 0;
    } else {
      player.vx = direction * state.width * airSpeedPerCanvasWidth;
    }

    if (player.grounded && player.vx !== 0) player.walkTime += delta;
    const bridgeStart = getBridgeStart().x;
    const bridgeEnd = getBridgeEnd().x;
    if (player.grounded && player.x <= bridgeStart) {
      player.checkpointX = Math.min(player.x, Math.max(0.02, bridgeStart - 0.035));
    } else if (player.grounded && player.x >= bridgeEnd) {
      player.checkpointX = Math.max(player.x, Math.min(0.98, bridgeEnd + 0.035));
    }
    if (state.viaductBuilt && player.x > bridgeStart && player.x < bridgeEnd && player.crossingOrigin === null) {
      player.crossingOrigin = player.lastPlatform;
    }
    if (player.grounded) {
      const destination = player.x <= bridgeStart ? "west" : player.x >= bridgeEnd ? "east" : null;
      if (destination) {
        if (state.viaductBuilt && player.crossingOrigin && player.crossingOrigin !== destination) {
          completePlatformCrossing(destination);
        } else {
          player.lastPlatform = destination;
          player.crossingOrigin = null;
        }
      }
    }
    updateRegionReadout(player.x);
  }

  function drawCharacter() {
    const player = state.player;
    const { width, height, scale } = characterSize();
    const x = player.x * state.width;
    const feetY = (player.y + height / state.height) * state.height;
    const stride = player.grounded ? Math.sin(player.walkTime * 13) * 2.2 * scale : 0;
    const bob = player.grounded && player.vx !== 0 ? Math.abs(Math.sin(player.walkTime * 13)) * scale : 0;

    context.save();
    context.translate(x, feetY - bob);
    context.scale(player.facing * scale, scale);

    context.fillStyle = "rgba(45, 37, 29, .22)";
    context.beginPath();
    context.ellipse(0, 1, width * 0.78, 3.2, 0, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = "#493a30";
    context.lineWidth = 2;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(-2, -9);
    context.lineTo(-3 + stride, -3);
    context.moveTo(2, -9);
    context.lineTo(3 - stride, -3);
    context.stroke();
    context.fillStyle = "#392f27";
    context.beginPath();
    context.ellipse(-3 + stride, -2.5, 3.2, 1.5, -0.12, 0, Math.PI * 2);
    context.ellipse(3 - stride, -2.5, 3.2, 1.5, 0.12, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "#876748";
    context.strokeStyle = "#493a30";
    context.lineWidth = 0.8;
    context.beginPath();
    context.moveTo(-4.5, -26);
    context.quadraticCurveTo(-7, -21, -5, -15);
    context.lineTo(-8, -6);
    context.quadraticCurveTo(0, -3, 8, -7);
    context.lineTo(5, -17);
    context.quadraticCurveTo(7, -22, 3, -26);
    context.closePath();
    context.fill();
    context.stroke();

    context.fillStyle = "#a58b63";
    context.beginPath();
    context.moveTo(-5, -24);
    context.quadraticCurveTo(-9, -18, -11, -13 + stride * 0.2);
    context.lineTo(-7, -14);
    context.lineTo(-2, -22);
    context.closePath();
    context.fill();

    context.fillStyle = rust;
    context.fillRect(-4.5, -25, 8.5, 2.4);
    context.fillStyle = "#d5b987";
    context.fillRect(-1.3, -24.8, 2.2, 2.1);

    context.fillStyle = "#c69e75";
    context.beginPath();
    context.arc(0, -29, 4.3, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#493a30";
    context.lineWidth = 0.7;
    context.stroke();

    context.fillStyle = "#584536";
    context.beginPath();
    context.ellipse(-0.2, -32, 6.1, 1.7, -0.08, Math.PI, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(-4.6, -32.1);
    context.quadraticCurveTo(-3.2, -37, 1.7, -35.2);
    context.quadraticCurveTo(4.3, -34.5, 4.5, -32);
    context.closePath();
    context.fill();

    context.fillStyle = "#493a30";
    context.beginPath();
    context.arc(1.8, -29.2, 0.55, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "#d4bd91";
    context.beginPath();
    context.roundRect(4.2, -18, 5, 8, 1.2);
    context.fill();
    context.strokeStyle = "#71563d";
    context.lineWidth = 0.7;
    context.stroke();
    context.restore();
  }

  function drawScene() {
    const { width, height } = state;
    if (!width || !height) return;

    context.clearRect(0, 0, width, height);
    context.fillStyle = paper;
    context.fillRect(0, 0, width, height);

    const wash = context.createLinearGradient(0, 0, 0, height);
    wash.addColorStop(0, "rgba(248, 242, 228, .42)");
    wash.addColorStop(0.7, "rgba(217, 204, 179, .06)");
    wash.addColorStop(1, "rgba(130, 106, 77, .08)");
    context.fillStyle = wash;
    context.fillRect(0, 0, width, height);

    const sun = context.createRadialGradient(width * 0.73, height * 0.3, 2, width * 0.73, height * 0.3, height * 0.31);
    sun.addColorStop(0, "rgba(193, 145, 91, .21)");
    sun.addColorStop(1, "rgba(193, 145, 91, 0)");
    context.fillStyle = sun;
    context.fillRect(0, 0, width, height);

    drawMountain(
      [[0, .62], [.08, .55], [.17, .59], [.28, .39], [.36, .51], [.48, .34], [.58, .48], [.7, .31], [.81, .5], [.91, .37], [1, .47]],
      "#c7b89e", "rgba(83, 68, 51, .46)",
    );
    drawMountain(
      [[0, .69], [.1, .62], [.2, .66], [.34, .54], [.45, .65], [.57, .51], [.68, .62], [.8, .52], [.91, .62], [1, .55]],
      "#b8a78d", "rgba(83, 68, 51, .48)",
    );

    const random = seededNoise(42);
    for (let index = 0; index < 175; index += 1) {
      const x = random() * width;
      const y = height * (0.63 + random() * 0.34);
      const length = 2 + random() * 8;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + length * 0.38, y - length);
      context.strokeStyle = "rgba(64, 53, 40, .25)";
      context.lineWidth = random() > 0.8 ? 1 : 0.6;
      context.stroke();
    }

    drawChasm();
    if (state.level === "advanced" && !state.viaductBuilt) drawAdvancedLaneBlueprints();
    drawAlignmentTargets();
    drawCalligraphicOrnaments();
    drawFloatingScroll(0.77, 0.24, 1, -0.11, rust);
    drawFloatingScroll(0.32, 0.44, 0.72, 0.16, "#7b6146");
    drawPaperTexture();
    drawViaduct();
    drawInkSpill();
    drawMovingObstacles();

    state.strokes.forEach((stroke) => line(stroke, ink, 2.2, 0.78));
    if (state.currentStroke) line(state.currentStroke, ink, 2.2, 0.78);
    drawLandingFeedback();
    drawCharacter();
    drawSighting();
  }

  function drawSighting() {
    const aim = getAimPosition();
    const x = aim.x * state.width;
    const y = aim.y * state.height;
    const radius = 14;
    context.save();
    context.globalAlpha = state.tool === "sight" ? 0.88 : 0.42;
    context.strokeStyle = ink;
    context.fillStyle = rust;
    context.lineWidth = 0.85;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([1, 3]);
    context.beginPath();
    context.arc(x, y, radius + 4, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);

    for (let tick = 0; tick < 8; tick += 1) {
      const angle = tick * Math.PI / 4;
      const innerRadius = tick % 2 === 0 ? radius + 5 : radius + 6;
      const outerRadius = radius + (tick % 2 === 0 ? 9 : 8);
      context.strokeStyle = tick % 2 === 0 ? rust : ink;
      context.beginPath();
      context.moveTo(x + Math.cos(angle) * innerRadius, y + Math.sin(angle) * innerRadius);
      context.lineTo(x + Math.cos(angle) * outerRadius, y + Math.sin(angle) * outerRadius);
      context.stroke();
    }

    context.strokeStyle = rust;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x - radius - 9, y);
    context.lineTo(x - radius - 3, y);
    context.moveTo(x + radius + 3, y);
    context.lineTo(x + radius + 9, y);
    context.moveTo(x, y - radius - 9);
    context.lineTo(x, y - radius - 3);
    context.moveTo(x, y + radius + 3);
    context.lineTo(x, y + radius + 9);
    context.stroke();

    context.strokeStyle = ink;
    context.lineWidth = 0.75;
    context.beginPath();
    context.arc(x, y, 4, 0, Math.PI * 2);
    context.moveTo(x - 2, y);
    context.lineTo(x + 2, y);
    context.moveTo(x, y - 2);
    context.lineTo(x, y + 2);
    context.stroke();
    context.beginPath();
    context.arc(x, y, 1.25, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function startGameLoop(timestamp) {
    if (!startGameLoop.previousTime) startGameLoop.previousTime = timestamp;
    const elapsed = Math.max(0, (timestamp - startGameLoop.previousTime) / 1000);
    const delta = Math.min(elapsed, 0.04);
    startGameLoop.previousTime = timestamp;
    updateTimer(elapsed);
    updateMovingObstacle(delta);
    updateVisualEffects(delta);
    updatePlayer(delta);
    updateAlignmentChallenge(delta);
    updateHUDProgress();
    updateInkSpill(delta);
    drawScene();
    window.requestAnimationFrame(startGameLoop);
  }

  function startTimer() {
    if (!state.timerStarted && !state.timeExpired) state.timerStarted = true;
  }

  function endSurvey(reason) {
    state.timeExpired = true;
    state.timerStarted = false;
    state.outcome = reason === "win" ? "win" : "loss";
    state.keys.clear();
    state.mouseWalking = false;
    state.mouseWalkDirection = null;
    state.mouseWalkTargetX = null;
    state.player.vx = 0;
    state.player.vy = 0;
    state.currentStroke = null;
    state.isDrawing = false;
    timerBonusReadout.hidden = true;
    timeUpOverlay.classList.toggle("is-win", state.outcome === "win");
    levelActionButton.hidden = state.outcome !== "win";

    if (state.outcome === "win") {
      outcomeEyebrow.textContent = state.level === "advanced"
        ? "THE SPLIT CHASM · SURVEY COMPLETE"
        : "THE WESTERN REACH · TRAINING COMPLETE";
      outcomeTitle.textContent = state.level === "advanced"
        ? "A difficult crossing, beautifully measured."
        : "The field is yours.";
      outcomeCopy.textContent = state.level === "advanced"
        ? "You solved the paired sights and crossed the split chasm. Your survey is complete."
        : "You aligned the sights, crossed the ink tides, and completed your first survey.";
      restartButton.textContent = "Play this level again";
      levelActionButton.textContent = state.level === "advanced" ? "Return to tutorial" : "Play advanced level";
      viaductStatus.textContent = "Survey complete · the field is yours.";
    } else if (reason === "alignment") {
      mapTimer.classList.add("is-expired");
      outcomeEyebrow.textContent = "ALIGNMENT OPPORTUNITIES SPENT";
      outcomeTitle.textContent = "Three sight holds were lost.";
      outcomeCopy.textContent = "Reset the advanced survey and take another careful bearing.";
      restartButton.textContent = "Retry advanced survey";
      viaductStatus.textContent = "Three failed holds ended this survey.";
    } else {
      timerReadout.textContent = "00:00";
      mapTimer.classList.add("is-expired");
      outcomeEyebrow.textContent = "THE FIELD WINDOW HAS CLOSED";
      outcomeTitle.textContent = "Time to gather your instruments.";
      outcomeCopy.textContent = "The field window has closed. Start again and keep your bearing steady.";
      restartButton.textContent = "Try this level again";
      viaductStatus.textContent = "Survey window closed.";
    }

    mapTimer.classList.remove("is-urgent");
    timeUpOverlay.hidden = false;
    restartButton.focus();
    updateAlignmentOpportunities();
  }

  function updateTimer(delta) {
    if (!state.timerStarted || state.timeExpired) return;
    state.timeRemaining = Math.max(0, state.timeRemaining - delta);
    const displayedSecond = Math.ceil(state.timeRemaining);
    if (displayedSecond !== state.lastDisplayedSecond) {
      state.lastDisplayedSecond = displayedSecond;
      renderTimer(displayedSecond);
    }

    mapTimer.classList.toggle("is-urgent", state.timeRemaining <= 15);
    if (state.timeRemaining > 0) return;

    endSurvey("time");
  }

  function renderTimer(displayedSecond) {
    const minutes = Math.floor(displayedSecond / 60);
    const seconds = displayedSecond % 60;
    timerReadout.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    mapTimer.classList.toggle("is-urgent", state.timeRemaining <= 15);
  }

  function addCrossingTimeBonus() {
    const bonus = Math.min(state.comboCount * 3, maxTimeSeconds - state.timeRemaining);
    state.timeRemaining += bonus;
    state.lastDisplayedSecond = Math.ceil(state.timeRemaining);
    renderTimer(state.lastDisplayedSecond);
    const displayBonus = Math.round(bonus * 10) / 10;
    timerBonusReadout.textContent = bonus > 0
      ? `+${Number.isInteger(displayBonus) ? displayBonus : displayBonus.toFixed(1)} SEC`
      : "TIME BANK FULL";
    timerBonusReadout.hidden = false;
    return displayBonus;
  }

  function getAimPosition() {
    return {
      x: Math.max(0.02, Math.min(0.98, state.pointer.x + state.alignment.x / state.width)),
      y: Math.max(0.02, Math.min(0.98, state.pointer.y + state.alignment.y / state.height)),
    };
  }

  function updateAlignmentReadout() {
    const horizontal = state.alignment.x / (state.width / 2) * 180 / Math.PI;
    const vertical = -state.alignment.y / (state.height / 2) * 180 / Math.PI;
    const format = (value) => `${value >= 0 ? "+" : ""}${value.toFixed(2)}°`;
    alignmentReadout.textContent = `H ${format(horizontal)} · V ${format(vertical)}`;
  }

  function updateBearing() {
    const aim = getAimPosition();
    const horizontal = aim.x - 0.5;
    const vertical = 0.5 - aim.y;
    state.bearing = (Math.atan2(horizontal, vertical) * 180 / Math.PI + 360) % 360;
    const degrees = Math.floor(state.bearing);
    const minutes = Math.round((state.bearing - degrees) * 60);
    const adjustedDegrees = minutes === 60 ? (degrees + 1) % 360 : degrees;
    const adjustedMinutes = minutes === 60 ? 0 : minutes;
    const formatted = `${String(adjustedDegrees).padStart(3, "0")}° ${String(adjustedMinutes).padStart(2, "0")}′`;
    bearingReadout.textContent = formatted;
    azimuthReadout.innerHTML = `${String(adjustedDegrees).padStart(3, "0")}<span>°</span><small>${String(adjustedMinutes).padStart(2, "0")}′</small>`;
    updateAlignmentReadout();
  }

  function updateAlignmentChallenge(delta) {
    if (state.viaductBuilt || state.timeExpired) return;

    const target = getTargetStation();
    const targetBearing = (Math.atan2(target.x - 0.5, 0.5 - target.y) * 180 / Math.PI + 360) % 360;
    const angularDifference = Math.abs(((state.bearing - targetBearing + 540) % 360) - 180);
    const tutorialActive = state.level === "tutorial" && state.tutorialStep < tutorialLessons.length;
    const bearingTolerance = state.level === "advanced" ? 0.5 : tutorialActive ? 2.5 : 0.65;
    const bearingAligned = angularDifference <= bearingTolerance;
    const aim = getAimPosition();
    const elevationError = Math.abs(aim.y - target.y) * state.height;
    const elevationAligned = elevationError <= (state.level === "advanced" ? 2 : tutorialActive ? 14 : 3);
    const holdDuration = state.level === "advanced" ? 1 : tutorialActive ? 0.65 : alignmentHoldDuration;

    if (bearingAligned && elevationAligned) {
      state.alignmentHold = Math.min(holdDuration, state.alignmentHold + delta);
    } else {
      if (state.level === "advanced" && state.alignmentHold >= alignmentMissThreshold) {
        state.alignmentMisses += 1;
        updateAlignmentOpportunities();
        if (state.alignmentMisses >= advancedAlignmentMissLimit) {
          endSurvey("alignment");
          return;
        }
      }
      state.alignmentHold = 0;
    }

    if (state.alignmentHold >= holdDuration) {
      if (state.level === "advanced" && state.advancedPuzzleIndex < 2) {
        if (state.advancedPairIndex === 0) {
          state.advancedPairIndex = 1;
        } else {
          state.advancedPuzzleIndex += 1;
          state.advancedPairIndex = 0;
        }
        state.alignmentHold = 0;
        const nextTarget = getTargetStation();
        viaductStatus.textContent = `Target locked · sight the ${nextTarget.label.toLowerCase()}.`;
        alignmentProgress.setAttribute("aria-valuenow", "0");
        alignmentProgressFill.style.width = "0";
        updateTutorialDisplay();
        return;
      }

      if (state.level === "advanced" && state.advancedPairIndex === 0) {
        state.advancedPairIndex = 1;
        state.alignmentHold = 0;
        const nextTarget = getTargetStation();
        viaductStatus.textContent = `Target locked · sight the ${nextTarget.label.toLowerCase()}.`;
        alignmentProgress.setAttribute("aria-valuenow", "0");
        alignmentProgressFill.style.width = "0";
        updateTutorialDisplay();
        return;
      }

      state.viaductBuilt = true;
      state.bridgeActivation = { age: 0 };
      playGameSound("bridge");
      if (state.level === "advanced") {
        state.advancedPuzzleIndex = 3;
        state.advancedPairIndex = 0;
        state.inkTier = 2;
        viaductStatus.textContent = "All six paired sights locked · the split bridge is stable.";
      } else {
        viaductStatus.textContent = `Alignment held · the ${target === farStation ? "east" : "west"} bridge is stable.`;
      }
      beginInkSpillLesson();
      if (tutorialActive && (state.tutorialStep === 0 || state.tutorialStep === 2 || state.tutorialStep === 4)) {
        state.tutorialStep += 1;
      }
      updateTutorialDisplay();
    } else if (bearingAligned && elevationAligned) {
      viaductStatus.textContent = "Hold steady · stabilizing the viaduct.";
    } else if (bearingAligned) {
      const targetName = state.level === "advanced"
        ? target.label.toLowerCase()
        : `${target === farStation ? "east" : "west"} station`;
      viaductStatus.textContent = `Bearing locked · level the sight at the ${targetName}.`;
    } else {
      const degrees = Math.floor(targetBearing);
      const minutes = Math.round((targetBearing - degrees) * 60);
      const nextDegrees = minutes === 60 ? (degrees + 1) % 360 : degrees;
      const nextMinutes = minutes === 60 ? 0 : minutes;
      const targetName = state.level === "advanced"
        ? target.label.toLowerCase()
        : `${target === farStation ? "east" : "west"} station`;
      viaductStatus.textContent = `Aim at ${targetName} · ${String(nextDegrees).padStart(3, "0")}° ${String(nextMinutes).padStart(2, "0")}′.`;
    }

    const progress = Math.round(state.alignmentHold / holdDuration * 100);
    alignmentProgress.setAttribute("aria-valuenow", String(progress));
    alignmentProgressFill.style.width = `${progress}%`;
  }

  function pointerPosition(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    };
  }

  function setTool(tool) {
    state.tool = tool;
    sightTool.classList.toggle("is-active", tool === "sight");
    inkTool.classList.toggle("is-active", tool === "ink");
    sightTool.setAttribute("aria-pressed", String(tool === "sight"));
    inkTool.setAttribute("aria-pressed", String(tool === "ink"));
    canvas.style.cursor = tool === "ink" ? "url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2224%22 height=%2224%22 viewBox=%220 0 24 24%22%3E%3Cpath d=%22m4 20 4-1 12-12-3-3L5 16z%22 fill=%22none%22 stroke=%22%23493a30%22 stroke-width=%222%22/%3E%3C/svg%3E') 3 20, crosshair" : "crosshair";
    drawScene();
  }

  function bindMovementButton(button, direction) {
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      if (state.timeExpired) return;
      startTimer();
      state.keys.add(direction);
      button.setPointerCapture(event.pointerId);
    });
    const release = () => state.keys.delete(direction);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  }

  function selectAdvancedLane(lane) {
    if (state.level !== "advanced"
      || state.viaductBuilt
      || state.advancedPuzzleIndex > 0
      || state.advancedPairIndex > 0
      || state.timeExpired) return;
    state.selectedLane = lane;
    updateTutorialDisplay();
    updateAlignmentChallenge(0);
    drawScene();
  }

  function restartRun(level = state.level) {
    const surveyTime = level === "advanced" ? advancedTimeSeconds : initialTimeSeconds;
    state.level = level;
    state.timeRemaining = surveyTime;
    state.timerStarted = false;
    state.timeExpired = false;
    state.outcome = null;
    state.lastDisplayedSecond = surveyTime;
    state.keys.clear();
    state.mouseWalking = false;
    state.mouseWalkDirection = null;
    state.mouseWalkTargetX = null;
    state.pointer = { x: 0.72, y: 0.43 };
    state.strokes = [];
    state.currentStroke = null;
    state.isDrawing = false;
    state.alignment = { x: 0, y: 0 };
    state.alignmentHold = 0;
    state.viaductBuilt = false;
    state.bridgeActivation = null;
    state.landingFeedback = null;
    state.tutorialStep = 0;
    state.inkTier = 0;
    state.selectedLane = "upper";
    state.advancedPuzzleIndex = 0;
    state.advancedPairIndex = 0;
    state.advancedComplete = false;
    state.alignmentMisses = 0;
    state.movingObstacle.phase = 0;
    state.inkSpill = { phase: "idle", phaseTime: 0, radius: 0, lastSecond: -1 };
    inkTide.hidden = true;
    inkTideStatus.textContent = "";
    inkTideFill.style.width = "0";
    state.comboCount = 0;
    state.inkMarks = 0;
    state.player.x = level === "advanced" ? 0.12 : 0.15;
    state.player.y = terrainHeightAt(state.player.x) - characterSize().height / state.height;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.facing = 1;
    state.player.grounded = true;
    state.player.jumpBuffer = 0;
    state.player.coyoteTime = 0;
    state.player.walkTime = 0;
    state.player.checkpointX = state.player.x;
    state.player.lastPlatform = "west";
    state.player.crossingOrigin = null;
    timerBonusReadout.textContent = "";
    timerBonusReadout.hidden = true;
    mapTimer.classList.remove("is-urgent", "is-expired");
    renderTimer(surveyTime);
    outcomeEyebrow.textContent = "THE FIELD WINDOW HAS CLOSED";
    outcomeTitle.textContent = "Time to gather your instruments.";
    outcomeCopy.textContent = "The field window has closed. Your next survey is ready when you are.";
    restartButton.textContent = "Begin a new survey";
    levelActionButton.hidden = true;
    timeUpOverlay.classList.remove("is-win");
    timeUpOverlay.hidden = true;
    alignmentProgress.setAttribute("aria-valuenow", "0");
    alignmentProgressFill.style.width = "0";
    updateRegionReadout(state.player.x);
    currentLevelReadout.textContent = level === "advanced" ? "ADVANCED SURVEY" : "TUTORIAL";
    mapLocationLabel.textContent = level === "advanced" ? "THE SPLIT CHASM" : "THE WESTERN REACH";
    mapTitle.textContent = level === "advanced" ? "Narrow window, broken viaduct" : "A study in elevation";
    updateComboDisplay("Cross both ridges cleanly to build a streak.");
    updateTutorialDisplay();
    updateBearing();
    updateAlignmentChallenge(0);
    updateHUDProgress();
    setTool("sight");
    drawScene();
  }

  function nudgeAlignment(x, y) {
    if (state.timeExpired) return;
    startTimer();
    state.alignment.x = Math.max(-12, Math.min(12, state.alignment.x + x));
    state.alignment.y = Math.max(-12, Math.min(12, state.alignment.y + y));
    updateBearing();
    drawScene();
  }

  document.querySelector("#align-up").addEventListener("click", () => nudgeAlignment(0, -1));
  document.querySelector("#align-down").addEventListener("click", () => nudgeAlignment(0, 1));
  document.querySelector("#align-left").addEventListener("click", () => nudgeAlignment(-1, 0));
  document.querySelector("#align-right").addEventListener("click", () => nudgeAlignment(1, 0));
  document.querySelector("#align-reset").addEventListener("click", () => {
    if (state.timeExpired) return;
    startTimer();
    state.alignment.x = 0;
    state.alignment.y = 0;
    updateBearing();
    drawScene();
  });
  if (!(window.AudioContext || window.webkitAudioContext)) {
    audioToggle.disabled = true;
    audioToggle.textContent = "AUDIO N/A";
    audioToggle.setAttribute("aria-label", "Audio is unavailable in this browser");
  }
  audioToggle.addEventListener("click", async () => {
    if (state.soundEnabled) {
      state.soundEnabled = false;
      if (musicTimeout !== null) window.clearTimeout(musicTimeout);
      musicTimeout = null;
      audioMasterGain.gain.setTargetAtTime(0, audioContext.currentTime, 0.04);
      syncAudioToggle();
      return;
    }

    audioToggle.disabled = true;
    try {
      const context = getAudioContext();
      if (!context) {
        throw new Error("Web Audio is unavailable in this browser.");
      }
      await context.resume();
      if (context.state !== "running") {
        throw new Error("The browser did not start the audio context.");
      }
      state.soundEnabled = true;
      audioMasterGain.gain.setTargetAtTime(0.42, context.currentTime, 0.08);
      musicNoteIndex = 0;
      syncAudioToggle();
      scheduleBackgroundMusic();
    } catch (error) {
      state.soundEnabled = false;
      audioToggle.textContent = "AUDIO ERROR";
      audioToggle.setAttribute("aria-pressed", "false");
      audioToggle.setAttribute("aria-label", "Audio could not be started. Activate to retry.");
      console.error("Could not start survey audio.", error);
    } finally {
      audioToggle.disabled = false;
    }
  });
  restartButton.addEventListener("click", () => restartRun());
  levelActionButton.addEventListener("click", () => {
    restartRun(state.level === "advanced" ? "tutorial" : "advanced");
  });
  hudRestartButton.addEventListener("click", () => restartRun());
  advancedLevelButton.addEventListener("click", () => restartRun("advanced"));
  tutorialLevelButton.addEventListener("click", () => restartRun("tutorial"));
  upperLaneButton.addEventListener("click", () => selectAdvancedLane("upper"));
  lowerLaneButton.addEventListener("click", () => selectAdvancedLane("lower"));

  window.addEventListener("keydown", (event) => {
    if (event.code === "KeyR") {
      event.preventDefault();
      restartRun();
      return;
    }
    if (state.timeExpired) {
      return;
    }
    const movementKeys = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
    };
    const direction = movementKeys[event.code];
    if (direction) {
      event.preventDefault();
      startTimer();
      state.keys.add(direction);
    } else if (["Space", "ArrowUp", "KeyW"].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) jump();
    }
  });

  window.addEventListener("keyup", (event) => {
    if (event.code === "ArrowLeft" || event.code === "KeyA") state.keys.delete("left");
    if (event.code === "ArrowRight" || event.code === "KeyD") state.keys.delete("right");
  });
  window.addEventListener("blur", () => {
    state.keys.clear();
    state.mouseWalking = false;
    state.mouseWalkDirection = null;
  });
  bindMovementButton(leftButton, "left");
  bindMovementButton(rightButton, "right");
  jumpButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    jump();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (state.timeExpired) return;
    if (state.mouseWalking) {
      const position = pointerPosition(event);
      state.mouseWalkTargetX = position.x;
      drawScene();
      return;
    }
    startTimer();
    state.pointer = pointerPosition(event);
    updateBearing();
    if (state.isDrawing && state.currentStroke) state.currentStroke.push(state.pointer);
    drawScene();
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (state.timeExpired) return;
    if (event.button === 2) {
      event.preventDefault();
      jump();
      return;
    }
    if (event.button === 0 && event.pointerType === "mouse" && event.shiftKey) {
      event.preventDefault();
      startTimer();
      state.mouseWalking = true;
      canvas.setPointerCapture(event.pointerId);
      state.mouseWalkTargetX = pointerPosition(event).x;
      return;
    }
    startTimer();
    state.pointer = pointerPosition(event);
    if (state.tool === "ink") {
      state.isDrawing = true;
      state.currentStroke = [state.pointer];
      canvas.setPointerCapture(event.pointerId);
    }
    drawScene();
  });

  canvas.addEventListener("pointerup", () => {
    state.mouseWalking = false;
    state.mouseWalkDirection = null;
    state.mouseWalkTargetX = null;
    if (!state.isDrawing || !state.currentStroke) return;
    if (state.currentStroke.length > 1) state.strokes.push(state.currentStroke);
    state.currentStroke = null;
    state.isDrawing = false;
    drawScene();
  });

  canvas.addEventListener("pointercancel", () => {
    state.mouseWalking = false;
    state.mouseWalkDirection = null;
    state.mouseWalkTargetX = null;
    state.currentStroke = null;
    state.isDrawing = false;
    drawScene();
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  sightTool.addEventListener("click", () => setTool("sight"));
  inkTool.addEventListener("click", () => setTool("ink"));
  clearButton.addEventListener("click", () => {
    state.strokes = [];
    state.currentStroke = null;
    drawScene();
  });
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  const initialFloor = terrainHeightAt(state.player.x);
  state.player.y = initialFloor - characterSize().height / state.height;
  drawScene();
  updateBearing();
  updateTutorialDisplay();
  updateHUDProgress();
  window.requestAnimationFrame(startGameLoop);
})();
