(() => {
  const canvas = document.querySelector("#survey-canvas");
  const context = canvas.getContext("2d");
  const bearingReadout = document.querySelector("#bearing-readout");
  const azimuthReadout = document.querySelector("#azimuth-readout");
  const sightTool = document.querySelector("#sight-tool");
  const inkTool = document.querySelector("#ink-tool");
  const clearButton = document.querySelector("#clear-button");
  const soundToggle = document.querySelector("#sound-toggle");

  if (!context) {
    throw new Error("The survey canvas could not be initialized.");
  }

  const state = {
    width: 0,
    height: 0,
    pointer: { x: 0.72, y: 0.43 },
    isDrawing: false,
    tool: "sight",
    strokes: [],
    currentStroke: null,
    bearing: 218 + 40 / 60,
  };

  const paper = "#e8dfcc";
  const ink = "#493a30";
  const rust = "#9c573e";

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
    state.width = bounds.width;
    state.height = bounds.height;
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

    context.strokeStyle = "rgba(97, 77, 52, .11)";
    context.lineWidth = 1;
    for (let index = 1; index < 5; index += 1) {
      const y = height * (index / 5);
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }

    drawMountain(
      [[0, .62], [.08, .55], [.17, .59], [.28, .39], [.36, .51], [.48, .34], [.58, .48], [.7, .31], [.81, .5], [.91, .37], [1, .47]],
      "#c7b89e", "rgba(83, 68, 51, .38)",
    );
    drawMountain(
      [[0, .72], [.1, .64], [.2, .69], [.34, .55], [.45, .68], [.57, .51], [.68, .64], [.8, .53], [.91, .64], [1, .56]],
      "#b8a78d", "rgba(83, 68, 51, .42)",
    );
    drawMountain(
      [[0, .84], [.12, .75], [.24, .81], [.38, .68], [.51, .79], [.64, .69], [.77, .78], [.9, .68], [1, .74]],
      "#a6957b", "rgba(72, 59, 45, .42)",
    );

    context.strokeStyle = "rgba(77, 64, 47, .24)";
    context.lineWidth = 1;
    context.setLineDash([2, 5]);
    context.beginPath();
    context.moveTo(0, height * 0.85);
    context.bezierCurveTo(width * 0.22, height * 0.72, width * 0.29, height * 0.96, width * 0.51, height * 0.84);
    context.bezierCurveTo(width * 0.7, height * 0.73, width * 0.82, height * 0.91, width, height * 0.79);
    context.stroke();
    context.setLineDash([]);

    const random = seededNoise(42);
    for (let index = 0; index < 175; index += 1) {
      const x = random() * width;
      const y = height * (0.66 + random() * 0.31);
      const length = 2 + random() * 8;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + length * 0.38, y - length);
      context.strokeStyle = "rgba(64, 53, 40, .25)";
      context.lineWidth = random() > 0.8 ? 1 : 0.6;
      context.stroke();
    }

    state.strokes.forEach((stroke) => line(stroke, ink, 2.2, 0.78));
    if (state.currentStroke) line(state.currentStroke, ink, 2.2, 0.78);
    drawSighting();

    const grain = seededNoise(120);
    for (let index = 0; index < 220; index += 1) {
      context.fillStyle = `rgba(74, 59, 39, ${grain() * 0.08})`;
      context.fillRect(grain() * width, grain() * height, 1, 1);
    }
  }

  function drawSighting() {
    const x = state.pointer.x * state.width;
    const y = state.pointer.y * state.height;
    const radius = 15;
    context.save();
    context.strokeStyle = rust;
    context.fillStyle = rust;
    context.globalAlpha = state.tool === "sight" ? 0.82 : 0.4;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.moveTo(x - radius - 7, y);
    context.lineTo(x - 5, y);
    context.moveTo(x + 5, y);
    context.lineTo(x + radius + 7, y);
    context.moveTo(x, y - radius - 7);
    context.lineTo(x, y - 5);
    context.moveTo(x, y + 5);
    context.lineTo(x, y + radius + 7);
    context.stroke();
    context.beginPath();
    context.arc(x, y, 1.7, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function updateBearing(point) {
    const horizontal = point.x - 0.5;
    const vertical = 0.5 - point.y;
    state.bearing = (Math.atan2(horizontal, vertical) * 180 / Math.PI + 360) % 360;
    const degrees = Math.floor(state.bearing);
    const minutes = Math.round((state.bearing - degrees) * 60);
    const adjustedDegrees = minutes === 60 ? (degrees + 1) % 360 : degrees;
    const adjustedMinutes = minutes === 60 ? 0 : minutes;
    const formatted = `${String(adjustedDegrees).padStart(3, "0")}° ${String(adjustedMinutes).padStart(2, "0")}′`;
    bearingReadout.textContent = formatted;
    azimuthReadout.innerHTML = `${String(adjustedDegrees).padStart(3, "0")}<span>°</span><small>${String(adjustedMinutes).padStart(2, "0")}′</small>`;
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

  canvas.addEventListener("pointermove", (event) => {
    state.pointer = pointerPosition(event);
    updateBearing(state.pointer);
    if (state.isDrawing && state.currentStroke) state.currentStroke.push(state.pointer);
    drawScene();
  });

  canvas.addEventListener("pointerdown", (event) => {
    state.pointer = pointerPosition(event);
    if (state.tool === "ink") {
      state.isDrawing = true;
      state.currentStroke = [state.pointer];
      canvas.setPointerCapture(event.pointerId);
    }
    drawScene();
  });

  canvas.addEventListener("pointerup", () => {
    if (!state.isDrawing || !state.currentStroke) return;
    if (state.currentStroke.length > 1) state.strokes.push(state.currentStroke);
    state.currentStroke = null;
    state.isDrawing = false;
    drawScene();
  });

  canvas.addEventListener("pointercancel", () => {
    state.currentStroke = null;
    state.isDrawing = false;
    drawScene();
  });

  sightTool.addEventListener("click", () => setTool("sight"));
  inkTool.addEventListener("click", () => setTool("ink"));
  clearButton.addEventListener("click", () => {
    state.strokes = [];
    state.currentStroke = null;
    drawScene();
  });
  soundToggle.addEventListener("click", () => {
    soundToggle.setAttribute("aria-pressed", String(soundToggle.getAttribute("aria-pressed") !== "true"));
  });

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  updateBearing(state.pointer);
})();
