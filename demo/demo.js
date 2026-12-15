// Replays precomputed swing analysis over the clip. Written for this demo; it performs no analysis.
(async function () {
  const data = await (await fetch("demo/practice.result.json")).json();
  const $ = (id) => document.getElementById(id);
  const video = $("video"), overlay = $("overlay"), tl = $("timeline");
  const octx = overlay.getContext("2d"), tctx = tl.getContext("2d");
  const fps = data.video.fps, frames = data.frames, duration = frames.length / fps;
  const J = Object.fromEntries(data.joints.map((n, i) => [n, i]));
  const PHASES = ["turn", "drop", "contact", "extend", "finish"];
  const PHASE_NAMES = { turn: "Turn", drop: "Drop", contact: "Contact", extend: "Extend", finish: "Finish" };
  const graded = new Set(PHASES.filter((p) => !data.result.unmeasured.includes(PHASE_NAMES[p])));
  let selected = data.result.bestSwing - 1;

  // Racket-head speed in the picture, in frame heights per second (relative, 2D).
  const speed = frames.map((f, i) => {
    const a = frames[i - 1] && frames[i - 1].r, b = f.r;
    if (!a || !b) return 0;
    const dx = (b.tip[0] - a.tip[0]) * data.video.width, dy = (b.tip[1] - a.tip[1]) * data.video.height;
    return Math.hypot(dx, dy) * fps / data.video.height;
  });
  const smooth = speed.map((_, i) => {
    let s = 0, n = 0;
    for (let k = -2; k <= 2; k++) if (speed[i + k] !== undefined) { s += speed[i + k]; n++; }
    return s / n;
  });
  const vmax = Math.max(...smooth) || 1;

  const frameAt = (t) => Math.max(0, Math.min(frames.length - 1, Math.floor(t * fps + 1e-3)));
  const fmt = (n, d = 0) => Number(n).toFixed(d);

  function phaseAt(t) {
    for (const w of data.swingList) {
      if (t < w.start || t > w.end) continue;
      let cur = null;
      for (const p of PHASES) if (t >= w.phases[p] - 0.5 / fps) cur = p;
      return { swing: w, phase: cur };
    }
    return null;
  }

  function sizeCanvas(c) {
    const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return { w, h, dpr };
  }

  function drawOverlay() {
    const { w, h, dpr } = sizeCanvas(overlay);
    octx.clearRect(0, 0, w, h);
    const i = frameAt(video.currentTime), f = frames[i];
    const P = (p) => [p[0] * w, p[1] * h];
    const lw = 2.5 * dpr;
    if ($("showTrail").checked) {
      octx.lineCap = "round";
      for (let k = Math.max(1, i - 14); k <= i; k++) {
        const a = frames[k - 1].r, b = frames[k].r;
        if (!a || !b) continue;
        const [x1, y1] = P(a.tip), [x2, y2] = P(b.tip);
        octx.strokeStyle = `rgba(212,255,58,${0.15 + 0.85 * (1 - (i - k) / 14)})`;
        octx.lineWidth = lw * 1.4;
        octx.beginPath(); octx.moveTo(x1, y1); octx.lineTo(x2, y2); octx.stroke();
      }
    }
    if ($("showBody").checked && f.p) {
      octx.strokeStyle = "rgba(76,195,255,.95)"; octx.lineWidth = lw; octx.lineCap = "round";
      for (const [a, b] of data.bones) {
        const pa = f.p[J[a]], pb = f.p[J[b]];
        if (!pa || !pb) continue;
        const [x1, y1] = P(pa), [x2, y2] = P(pb);
        octx.beginPath(); octx.moveTo(x1, y1); octx.lineTo(x2, y2); octx.stroke();
      }
      octx.fillStyle = "#fff";
      for (const p of f.p) {
        if (!p) continue;
        const [x, y] = P(p);
        octx.beginPath(); octx.arc(x, y, 3 * dpr, 0, Math.PI * 2); octx.fill();
      }
    }
    if ($("showRacket").checked && f.r) {
      const [wx, wy] = P(f.r.wrist), [hx, hy] = P(f.r.hoop), [tx, ty] = P(f.r.tip);
      octx.strokeStyle = "#ffc24a"; octx.lineWidth = lw * 1.2;
      octx.beginPath(); octx.moveTo(wx, wy); octx.lineTo(tx, ty); octx.stroke();
      const len = Math.hypot(tx - wx, ty - wy);
      octx.beginPath(); octx.ellipse(hx, hy, len * 0.28, len * 0.2, Math.atan2(ty - wy, tx - wx), 0, Math.PI * 2); octx.stroke();
    }
    const here = phaseAt(video.currentTime);
    $("phase").textContent = here && here.phase ? `Swing ${here.swing.n} · ${PHASE_NAMES[here.phase]}` : "";
    $("clock").textContent = `${fmt(video.currentTime, 2)} s · frame ${i + 1}/${frames.length}`;
    tl.setAttribute("aria-valuenow", fmt(video.currentTime, 2));
    if (here && here.swing.n - 1 !== selected) { selected = here.swing.n - 1; renderPhases(); markJump(); }
    else highlightPhase(here);
    drawTimeline();
  }

  function drawTimeline() {
    const { w, h, dpr } = sizeCanvas(tl);
    tctx.clearRect(0, 0, w, h);
    const X = (t) => (t / duration) * w;
    for (const s of data.swingList) {
      tctx.fillStyle = s.n - 1 === selected ? "rgba(76,195,255,.38)" : "rgba(76,195,255,.18)";
      tctx.fillRect(X(s.start), 0, X(s.end) - X(s.start), h);
      tctx.fillStyle = "#ff5d8f";
      tctx.fillRect(X(s.phases.contact) - dpr, 0, 3 * dpr, h);
      tctx.fillStyle = "#e9edf2"; tctx.font = `${11 * dpr}px system-ui, sans-serif`;
      const label = `Swing ${s.n}`, lw = tctx.measureText(label).width;
      tctx.fillText(label, Math.min(X(s.start) + 5 * dpr, w - lw - 4 * dpr), 14 * dpr);
    }
    tctx.strokeStyle = "#d4ff3a"; tctx.lineWidth = 1.5 * dpr; tctx.beginPath();
    smooth.forEach((v, i) => {
      const x = X(i / fps), y = h - 4 * dpr - (v / vmax) * (h - 24 * dpr);
      i ? tctx.lineTo(x, y) : tctx.moveTo(x, y);
    });
    tctx.stroke();
    const x = X(video.currentTime);
    tctx.fillStyle = "#fff"; tctx.fillRect(x - dpr, 0, 2 * dpr, h);
  }

  function renderPhases() {
    const s = data.swingList[selected];
    $("phases").innerHTML = PHASES.map((p) =>
      `<li data-p="${p}"><span>${PHASE_NAMES[p]}${graded.has(p) ? "" : "<em>timed, not graded</em>"}</span><span>${fmt(s.phases[p], 2)} s</span></li>`).join("");
    $("phases").querySelectorAll("li").forEach((li) => li.addEventListener("click", () => seek(s.phases[li.dataset.p])));
  }
  function highlightPhase(here) {
    $("phases").querySelectorAll("li").forEach((li) => li.classList.toggle("now", !!(here && here.phase === li.dataset.p)));
  }
  function markJump() {
    $("jumps").querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === selected));
  }

  function seek(t) {
    video.pause();
    video.currentTime = Math.max(0, Math.min(duration - 1 / fps, t + 0.5 / fps));
  }

  // Side panel, straight from the export.
  const r = data.result, q = data.quality;
  $("score").textContent = fmt(r.score10, 1);
  $("stroke").textContent = r.stroke[0].toUpperCase() + r.stroke.slice(1);
  $("swings").textContent = `${r.swings} swings · best is swing ${r.bestSwing}`;
  const rows = (pairs) => pairs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  $("stats").innerHTML = rows([
    ["Contact in front of the body", `${r.contactCm} cm`],
    ["Elbow spacing at contact", `${r.elbowSpacingCm} cm`],
    ["Deepest knee bend", `${r.minKneeDeg}°`],
    ["Hip and shoulder turn", `${r.hipShoulderTurnDeg}°`],
    ["Swing path", `+${r.swingPathDeg}° upward`],
    ["Stance", r.stance],
    ["Turn to contact", `${r.tempoMs.prep + r.tempoMs.accel} ms`],
    ["Contact to finish", `${r.tempoMs.follow} ms`],
    ["Consistency over 3 swings", `${r.consistencyPct}%`],
  ]);
  $("quality").innerHTML = rows([
    ["Frames with the body tracked", `${fmt(q.poseFramesPct)}%`],
    ["Frames with the racket tracked", `${fmt(q.racketFramesPct)}%`],
    ["Frames with a ball", `${q.ballFrames} (none in the clip)`],
    ["Arm-angle flips (target 0)", `${q.angleFlips}`],
    ["Server time for 20 s of video", `${fmt(q.serverSec, 1)} s`],
  ]);
  $("missing").textContent = `Ball speed, spin and bounces, because there is no ball in this clip. ${r.unmeasured.join(", ")} are timed but not graded from this front-on angle.`;
  $("jumps").innerHTML = data.swingList.map((s) => `<button type="button">Swing ${s.n} contact · ${fmt(s.phases.contact, 2)} s</button>`).join("");
  $("jumps").querySelectorAll("button").forEach((b, k) => b.addEventListener("click", () => { selected = k; renderPhases(); markJump(); seek(data.swingList[k].phases.contact); }));
  renderPhases(); markJump();

  // Controls.
  $("play").addEventListener("click", () => (video.paused ? video.play() : video.pause()));
  video.addEventListener("play", () => ($("play").textContent = "Pause"));
  video.addEventListener("pause", () => ($("play").textContent = "Play"));
  const step = (d) => seek(frameAt(video.currentTime) / fps + d / fps);
  $("back").addEventListener("click", () => step(-1));
  $("fwd").addEventListener("click", () => step(1));
  document.querySelectorAll(".speed button").forEach((b) => b.addEventListener("click", () => {
    video.playbackRate = Number(b.dataset.rate);
    document.querySelectorAll(".speed button").forEach((o) => o.classList.toggle("on", o === b));
  }));
  ["showBody", "showRacket", "showTrail"].forEach((id) => $(id).addEventListener("change", drawOverlay));
  const scrub = (e) => { const b = tl.getBoundingClientRect(); seek(((e.clientX - b.left) / b.width) * duration); };
  let dragging = false;
  tl.addEventListener("pointerdown", (e) => { dragging = true; tl.setPointerCapture(e.pointerId); scrub(e); });
  tl.addEventListener("pointermove", (e) => dragging && scrub(e));
  tl.addEventListener("pointerup", () => (dragging = false));
  tl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); }
  });

  // Keep the drawing on the frame the video is showing.
  if ("requestVideoFrameCallback" in HTMLVideoElement.prototype) {
    const onFrame = () => { drawOverlay(); video.requestVideoFrameCallback(onFrame); };
    video.requestVideoFrameCallback(onFrame);
  } else {
    const loop = () => { drawOverlay(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  video.addEventListener("seeked", drawOverlay);
  const start = () => seek(data.swingList[selected].phases.contact);
  if (video.readyState >= 2) start(); else video.addEventListener("loadeddata", start, { once: true });
  window.addEventListener("resize", drawOverlay);
  drawOverlay();
})();
