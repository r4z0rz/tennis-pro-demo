// Rally replay: draws the app's exported ball track, players, hits and bounces over time.
// Written for this demo; it performs no analysis and shows no video.
(function tabs() {
  const tabs = [document.getElementById("tab-swing"), document.getElementById("tab-rally")];
  const show = (which) => {
    tabs.forEach((t) => {
      const on = t.id === "tab-" + which;
      t.setAttribute("aria-selected", String(on));
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
    if (which !== "swing") document.getElementById("video").pause();
    window.dispatchEvent(new Event("resize"));
    if (location.hash !== "#" + which) history.replaceState(null, "", "#" + which);
  };
  tabs.forEach((t) => t.addEventListener("click", () => show(t.id.slice(4))));
  if (location.hash === "#rally") show("rally");
})();

(async function rally() {
  const data = await (await fetch("demo/rally.result.json")).json();
  const $ = (id) => document.getElementById(id);
  const cam = $("rcam"), top = $("rtop"), tl = $("rtimeline");
  const cctx = cam.getContext("2d"), tctx = top.getContext("2d"), lctx = tl.getContext("2d");
  const fps = data.video.fps, nFrames = data.video.frameCount, duration = nFrames / fps;
  const C = { lime: "#d4ff3a", blue: "#4cc3ff", pink: "#ff5d8f", amber: "#ffc24a", line: "rgba(233,237,242,.55)", muted: "#98a3b0" };
  const ball = new Map(data.ball.map((b) => [b[0], b]));
  const players = {};
  for (const side of ["near", "far"]) players[side] = new Map((data.players[side] || []).map((s) => [s[0], s]));
  const VERDICT = { right: "Right", wrong: "Wrong", extra: "Extra", side: "Wrong player", missed: "Missed" };
  const events = [
    ...data.shots.map((s) => ({ kind: "hit", ...s })),
    ...data.bounces.map((b) => ({ kind: "bounce", ...b })),
    ...data.missed.map((m) => ({ kind: "missed", verdict: "missed", note: m.what, ...m })),
  ].sort((a, b) => a.t - b.t);

  let t = 0, playing = false, rate = 0.5, last = 0;
  const frameAt = (x) => Math.max(0, Math.min(nFrames - 1, Math.floor(x * fps + 1e-3)));
  const fmt = (n, d = 2) => Number(n).toFixed(d);

  function size(c) {
    const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (w && h && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; }
    return { w: c.width, h: c.height, dpr };
  }

  function nearest(map, f, reach) {
    for (let k = 0; k <= reach; k++) {
      if (map.has(f - k)) return map.get(f - k);
      if (map.has(f + k)) return map.get(f + k);
    }
    return null;
  }

  function drawCam(f) {
    const { w, h, dpr } = size(cam);
    cctx.clearRect(0, 0, w, h);
    const P = (p) => [p[0] * w, p[1] * h];
    cctx.strokeStyle = C.line; cctx.lineWidth = 1.5 * dpr;
    for (const [a, b] of data.court.lines) { cctx.beginPath(); cctx.moveTo(...P(a)); cctx.lineTo(...P(b)); cctx.stroke(); }
    cctx.strokeStyle = "rgba(233,237,242,.9)"; cctx.lineWidth = 2.5 * dpr;
    cctx.beginPath(); cctx.moveTo(...P(data.court.net[0])); cctx.lineTo(...P(data.court.net[1])); cctx.stroke();
    // Bounces so far.
    for (const b of data.bounces) {
      if (b.t > t) break;
      const age = t - b.t, [x, y] = P(b.img);
      cctx.fillStyle = age < 0.6 ? C.amber : "rgba(255,194,74,.45)";
      cctx.save(); cctx.translate(x, y); cctx.rotate(Math.PI / 4);
      const s = (age < 0.6 ? 7 : 4.5) * dpr; cctx.fillRect(-s / 2, -s / 2, s, s); cctx.restore();
    }
    // Players' feet.
    for (const side of ["near", "far"]) {
      const s = nearest(players[side], f, 3);
      if (!s) continue;
      const [x, y] = P([s[1], s[2]]);
      cctx.fillStyle = side === "near" ? C.lime : C.blue;
      cctx.beginPath(); cctx.ellipse(x, y, 11 * dpr, 4 * dpr, 0, 0, Math.PI * 2); cctx.fill();
      cctx.font = `600 ${11 * dpr}px system-ui, sans-serif`; cctx.fillText(side === "near" ? "Near player" : "Far player", x + 14 * dpr, y + 4 * dpr);
    }
    // Ball trail and ball.
    cctx.lineCap = "round";
    for (let k = f - 18; k < f; k++) {
      const a = ball.get(k), b = ball.get(k + 1);
      if (!a || !b) continue;
      cctx.strokeStyle = `rgba(255,255,255,${0.1 + 0.8 * (1 - (f - k) / 18)})`; cctx.lineWidth = 2.5 * dpr;
      cctx.beginPath(); cctx.moveTo(...P([a[1], a[2]])); cctx.lineTo(...P([b[1], b[2]])); cctx.stroke();
    }
    const b = ball.get(f);
    if (b) {
      const [x, y] = P([b[1], b[2]]);
      cctx.fillStyle = "#fff"; cctx.beginPath(); cctx.arc(x, y, 4.5 * dpr, 0, Math.PI * 2); cctx.fill();
      cctx.strokeStyle = b[3] ? C.lime : C.muted; cctx.lineWidth = 2 * dpr; cctx.beginPath(); cctx.arc(x, y, 9 * dpr, 0, Math.PI * 2); cctx.stroke();
    } else {
      cctx.fillStyle = C.muted; cctx.font = `${12 * dpr}px system-ui, sans-serif`; cctx.fillText("Ball not tracked in this frame", 10 * dpr, h - 12 * dpr);
    }
    // Hit flash.
    for (const s of data.shots) {
      if (t < s.t || t > s.t + 0.45 || !s.ball) continue;
      const [x, y] = P(s.ball);
      cctx.strokeStyle = s.player === "near" ? C.lime : C.blue; cctx.lineWidth = 3 * dpr;
      cctx.beginPath(); cctx.arc(x, y, (14 + 30 * (t - s.t)) * dpr, 0, Math.PI * 2); cctx.stroke();
    }
  }

  function drawTop(f) {
    const { w, h, dpr } = size(top);
    tctx.clearRect(0, 0, w, h);
    const pad = 10 * dpr, sx = (w - 2 * pad) / 13, sz = (h - 2 * pad) / 30;
    const s = Math.min(sx, sz), ox = w / 2, oz = h / 2 + 11.885 * s;
    const X = (x) => ox + x * s, Z = (z) => oz - z * s;
    tctx.fillStyle = "rgba(76,195,255,.10)"; tctx.fillRect(X(-5.485), Z(23.77), 10.97 * s, 23.77 * s);
    tctx.strokeStyle = C.line; tctx.lineWidth = 1.2 * dpr;
    const seg = (x1, z1, x2, z2) => { tctx.beginPath(); tctx.moveTo(X(x1), Z(z1)); tctx.lineTo(X(x2), Z(z2)); tctx.stroke(); };
    tctx.strokeRect(X(-5.485), Z(23.77), 10.97 * s, 23.77 * s);
    seg(-4.115, 0, -4.115, 23.77); seg(4.115, 0, 4.115, 23.77);
    seg(-4.115, 5.485, 4.115, 5.485); seg(-4.115, 18.285, 4.115, 18.285); seg(0, 5.485, 0, 18.285);
    tctx.strokeStyle = "#fff"; tctx.lineWidth = 2.5 * dpr; seg(-6.4, 11.885, 6.4, 11.885);
    let n = 0;
    for (const b of data.bounces) {
      if (b.t > t) break;
      n++;
      const x = X(b.court[0]), z = Z(b.court[1]);
      tctx.fillStyle = b.call === "in" ? C.amber : C.pink;
      tctx.beginPath(); tctx.arc(x, z, (t - b.t < 0.6 ? 6 : 4) * dpr, 0, Math.PI * 2); tctx.fill();
      tctx.fillStyle = "#e9edf2"; tctx.font = `${10 * dpr}px system-ui, sans-serif`; tctx.fillText(String(n), x + 6 * dpr, z - 4 * dpr);
    }
    for (const side of ["near", "far"]) {
      const p = nearest(players[side], f, 3);
      if (!p || p[3] == null) continue;
      tctx.fillStyle = side === "near" ? C.lime : C.blue;
      tctx.beginPath(); tctx.arc(X(p[3]), Z(p[4]), 5 * dpr, 0, Math.PI * 2); tctx.fill();
    }
  }

  function drawTimeline() {
    const { w, h, dpr } = size(tl);
    lctx.clearRect(0, 0, w, h);
    const X = (x) => (x / duration) * w;
    const rows = { hit: h * 0.32, bounce: h * 0.72 };
    lctx.strokeStyle = "rgba(255,255,255,.08)"; lctx.lineWidth = dpr;
    for (const y of Object.values(rows)) { lctx.beginPath(); lctx.moveTo(0, y); lctx.lineTo(w, y); lctx.stroke(); }
    for (const e of events) {
      const x = X(e.t);
      if (e.kind === "hit") {
        lctx.fillStyle = e.player === "near" ? C.lime : C.blue;
        lctx.beginPath(); lctx.arc(x, rows.hit, 5 * dpr, 0, Math.PI * 2); lctx.fill();
        if (e.verdict !== "right") { lctx.strokeStyle = C.pink; lctx.lineWidth = 1.5 * dpr; lctx.beginPath(); lctx.moveTo(x - 4 * dpr, rows.hit - 10 * dpr); lctx.lineTo(x + 4 * dpr, rows.hit - 14 * dpr); lctx.stroke(); }
      } else if (e.kind === "bounce") {
        lctx.fillStyle = C.amber; lctx.save(); lctx.translate(x, rows.bounce); lctx.rotate(Math.PI / 4);
        lctx.fillRect(-4 * dpr, -4 * dpr, 8 * dpr, 8 * dpr); lctx.restore();
      } else {
        lctx.strokeStyle = C.pink; lctx.lineWidth = 2 * dpr;
        lctx.beginPath(); lctx.arc(x, e.what.startsWith("Bounce") ? rows.bounce : rows.hit, 6 * dpr, 0, Math.PI * 2); lctx.stroke();
      }
    }
    lctx.fillStyle = C.muted; lctx.font = `${10 * dpr}px system-ui, sans-serif`;
    lctx.fillText("Hits", 4 * dpr, rows.hit - 9 * dpr); lctx.fillText("Bounces", 4 * dpr, rows.bounce - 9 * dpr);
    lctx.fillStyle = "#fff"; lctx.fillRect(X(t) - dpr, 0, 2 * dpr, h);
  }

  function render() {
    const f = frameAt(t);
    drawCam(f); drawTop(f); drawTimeline();
    $("rclock").textContent = `${fmt(t)} s · frame ${f + 1}/${nFrames}`;
    tl.setAttribute("aria-valuenow", fmt(t));
    $("rcHits").textContent = data.shots.filter((s) => s.t <= t).length;
    $("rcBounces").textContent = data.bounces.filter((b) => b.t <= t).length;
    let cur = null;
    for (const e of events) if (e.t <= t + 1e-6 && t - e.t < 0.6) cur = e;
    $("rflash").textContent = cur ? label(cur) : "";
    $("revents").querySelectorAll("li").forEach((li) => li.classList.toggle("now", cur && Number(li.dataset.t) === cur.t && li.dataset.k === cur.kind));
  }

  function label(e) {
    if (e.kind === "missed") return `${fmt(e.t)} s · The app missed this: ${e.what.toLowerCase()}`;
    const what = e.kind === "hit" ? `${e.player === "near" ? "Near" : "Far"}-player hit` : `Bounce, called ${e.call}`;
    return `${fmt(e.t)} s · App: ${what} · Checked: ${VERDICT[e.verdict].toLowerCase()}`;
  }

  // Panel.
  const rows = [
    ["Rallies", `${data.rallies} found, ${data.rallies} real`],
    ["Real hits in the rally", "11 (6 near, 5 far)"],
    ["Found, right player", "7 of 11"],
    ["Found, wrong player", "1"],
    ["Missed", "3"],
    ["Picks that weren't hits", "3"],
    ["Bounces", `${data.bounces.length} right, 1 missed`],
    ["Ball frames tracked", `${data.summary.ballFrames} of ${nFrames}`],
    ["In/out calls", data.lineCallsValidated ? "Validated" : "Shown, not validated"],
  ];
  $("rcheck").innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  $("revents").innerHTML = events.map((e) => {
    const title = e.kind === "hit" ? `${e.player === "near" ? "Near" : "Far"}-player hit` : e.kind === "bounce" ? `Bounce · ${e.call}` : `Missed: ${e.what.split(",")[0]}`;
    return `<li data-t="${e.t}" data-k="${e.kind}"><div class="row"><span>${fmt(e.t)} s · ${title}</span><span class="v ${e.verdict}">${VERDICT[e.verdict]}</span></div>` +
      (e.kind === "bounce" ? "" : `<div class="note">${e.kind === "missed" ? (e.what.includes(",") ? e.what.split(", ")[1].replace(/^./, (c) => c.toUpperCase()) + "." : "Not picked by the app.") : e.note}</div>`) + "</li>";
  }).join("");
  $("revents").querySelectorAll("li").forEach((li) => li.addEventListener("click", () => seek(Number(li.dataset.t))));
  $("rsource").textContent = `Source: ${data.source}. ${data.about}`;

  // Controls.
  function seek(x) { pause(); t = Math.max(0, Math.min(duration - 1 / fps, x + 0.5 / fps)); render(); }
  function pause() { playing = false; $("rplay").textContent = "Play"; }
  function tick(now) {
    if (!playing) return;
    t += ((now - last) / 1000) * rate; last = now;
    if (t >= duration - 1 / fps) { t = duration - 1 / fps; render(); pause(); return; }
    render(); requestAnimationFrame(tick);
  }
  $("rplay").addEventListener("click", () => {
    if (playing) return pause();
    if (t >= duration - 2 / fps) t = 0;
    playing = true; $("rplay").textContent = "Pause"; last = performance.now(); requestAnimationFrame(tick);
  });
  const step = (d) => seek(frameAt(t) / fps + d / fps);
  $("rback").addEventListener("click", () => step(-1));
  $("rfwd").addEventListener("click", () => step(1));
  document.querySelectorAll("[data-rrate]").forEach((b) => b.addEventListener("click", () => {
    rate = Number(b.dataset.rrate);
    document.querySelectorAll("[data-rrate]").forEach((o) => o.classList.toggle("on", o === b));
  }));
  const scrub = (e) => { const r = tl.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * duration); };
  let drag = false;
  tl.addEventListener("pointerdown", (e) => { drag = true; tl.setPointerCapture(e.pointerId); scrub(e); });
  tl.addEventListener("pointermove", (e) => drag && scrub(e));
  tl.addEventListener("pointerup", () => (drag = false));
  tl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); }
  });
  window.addEventListener("resize", render);
  seek(3.79);
})();
