/**
 * Tube Roadmap prize wheel. Prize-promotion only.
 * Draw uses crypto.getRandomValues and the odds in offers-config.js.
 * Submissions stay off while gift.submitEnabled is false.
 */
(function () {
  "use strict";

  var offers = window.TUBE_ROADMAP_OFFERS || {};
  var gift = offers.gift || {};
  var stage = document.querySelector("[data-gift-stage]");
  if (!stage || !(gift.prizes || []).length) return;

  /* While itchKeysReady is false, exclude the asset-pack slice and
     add its odds back to the "10% off" prize so the draw still sums to 100. */
  function activePrizes() {
    var list = (gift.prizes || []).map(function (p) {
      var copy = {};
      Object.keys(p).forEach(function (k) { copy[k] = p[k]; });
      return copy;
    });
    if (gift.itchKeysReady) return list;
    var extra = 0;
    list = list.filter(function (p) {
      if (p.requiresItchKeys || p.id === "free-hts-asset-pack") {
        extra += Number(p.oddsPercent || 0);
        return false;
      }
      return true;
    });
    list.forEach(function (p) {
      if (p.id === "off-10") p.oddsPercent = Number(p.oddsPercent) + extra;
    });
    return list;
  }
  var prizes = activePrizes();
  if (!prizes.length) return;

  var wheelEl = stage.querySelector("[data-wheel]");
  var svg = stage.querySelector("[data-wheel-svg]");
  var form = document.querySelector("[data-form='gift']");
  var emailInput = document.getElementById("gift-email");
  var consentInput = document.getElementById("gift-consent");
  var spinBtn = stage.querySelector("[data-spin]");
  var soundBtn = stage.querySelector("[data-sound-toggle]");
  var resultEl = stage.querySelector("[data-gift-result]");
  var statusEl = form ? form.querySelector("[data-form-status]") : null;
  var confettiCanvas = stage.querySelector("[data-confetti]");
  var giftBox = stage.querySelector("[data-gift-box]");
  var bulbsHost = stage.querySelector("[data-marquee]");
  var oddsBody = document.querySelector("[data-odds-body]");

  var BULB_COUNT = 20;
  var soundOn = false;
  var audioCtx = null;
  var spinning = false;
  var currentRotation = 0;
  var chaseTimer = null;
  var confettiTimer = null;
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var params = new URLSearchParams(window.location.search);
  var preview = params.get("preview") || "";

  function sumOdds() {
    return prizes.reduce(function (s, p) { return s + Number(p.oddsPercent || 0); }, 0);
  }

  function setStatus(message, isError) {
    if (!statusEl) return;
    statusEl.textContent = message || "";
    statusEl.classList.toggle("is-on", !!message);
    statusEl.classList.toggle("is-error", !!isError);
  }

  /* Unbiased 0..total-1 using rejection sampling. */
  function randomBelow(total) {
    var max = Math.floor(0x100000000 / total) * total;
    var buf = new Uint32Array(1);
    var r;
    do {
      crypto.getRandomValues(buf);
      r = buf[0];
    } while (r >= max);
    return r % total;
  }

  function drawPrize() {
    var force = {
      "gift-jackpot": "free-quick-check",
      "gift-win": "free-title-fix",
      "gift-none": "checklist-5"
    }[preview];
    if (force) {
      for (var i = 0; i < prizes.length; i++) {
        if (prizes[i].id === force) return prizes[i];
      }
    }
    var total = sumOdds();
    if (total !== 100) {
      console.warn("Gift prize odds sum to " + total + ", not 100.");
    }
    var pick = randomBelow(total);
    var acc = 0;
    for (var j = 0; j < prizes.length; j++) {
      acc += Number(prizes[j].oddsPercent);
      if (pick < acc) return prizes[j];
    }
    return prizes[prizes.length - 1];
  }

  function londonMonth(date) {
    var parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit"
    }).formatToParts(date || new Date());
    var y = "", m = "";
    parts.forEach(function (p) {
      if (p.type === "year") y = p.value;
      if (p.type === "month") m = p.value;
    });
    return y + "-" + m;
  }

  function normalizeEmail(value) {
    return String(value || "").trim().toLowerCase();
  }

  function storageKey(email) {
    return "tr-gift-provisional:" + londonMonth() + ":" + normalizeEmail(email);
  }

  function readStored(email) {
    try {
      var raw = localStorage.getItem(storageKey(email));
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeStored(email, prize) {
    try {
      localStorage.setItem(storageKey(email), JSON.stringify({
        email: normalizeEmail(email),
        month: londonMonth(),
        prizeId: prize.id,
        label: prize.label,
        at: new Date().toISOString()
      }));
    } catch (e) {}
  }

  function placeBulbs() {
    if (!bulbsHost) return;
    bulbsHost.innerHTML = "";
    for (var i = 0; i < BULB_COUNT; i++) {
      var b = document.createElement("span");
      b.className = "bulb";
      b.setAttribute("aria-hidden", "true");
      var angle = (i / BULB_COUNT) * Math.PI * 2 - Math.PI / 2;
      var x = 50 + Math.cos(angle) * 48.2;
      var y = 50 + Math.sin(angle) * 48.2;
      b.style.left = x + "%";
      b.style.top = y + "%";
      bulbsHost.appendChild(b);
    }
  }

  var SEG_COLORS = ["#0f172a", "#1e293b", "#c97f1a", "#334155", "#0b1120", "#475569", "#b45309"];

  function polar(cx, cy, r, angleDeg) {
    var a = (angleDeg - 90) * Math.PI / 180;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  }

  function slicePath(cx, cy, r, startDeg, endDeg) {
    var s = polar(cx, cy, r, startDeg);
    var e = polar(cx, cy, r, endDeg);
    var large = endDeg - startDeg > 180 ? 1 : 0;
    return "M " + cx + " " + cy + " L " + s.x + " " + s.y + " A " + r + " " + r + " 0 " + large + " 1 " + e.x + " " + e.y + " Z";
  }

  function renderWheel() {
    if (!svg) return;
    var ns = "http://www.w3.org/2000/svg";
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var cx = 100, cy = 100, r = 100;
    var defs = document.createElementNS(ns, "defs");
    var clip = document.createElementNS(ns, "clipPath");
    clip.setAttribute("id", "wheel-clip");
    var clipCircle = document.createElementNS(ns, "circle");
    clipCircle.setAttribute("cx", String(cx));
    clipCircle.setAttribute("cy", String(cy));
    clipCircle.setAttribute("r", String(r - 0.5));
    clip.appendChild(clipCircle);
    defs.appendChild(clip);
    svg.appendChild(defs);
    var g = document.createElementNS(ns, "g");
    g.setAttribute("clip-path", "url(#wheel-clip)");
    svg.appendChild(g);
    var step = 360 / prizes.length;
    prizes.forEach(function (prize, i) {
      var start = i * step;
      var end = (i + 1) * step;
      var path = document.createElementNS(ns, "path");
      path.setAttribute("d", slicePath(cx, cy, r, start, end));
      path.setAttribute("fill", SEG_COLORS[i % SEG_COLORS.length]);
      path.setAttribute("stroke", "#f8fafc");
      path.setAttribute("stroke-width", "0.8");
      g.appendChild(path);
      var mid = start + step / 2;
      var labelPos = polar(cx, cy, r * 0.62, mid);
      var text = document.createElementNS(ns, "text");
      text.setAttribute("x", labelPos.x.toFixed(2));
      text.setAttribute("y", labelPos.y.toFixed(2));
      text.setAttribute("fill", "#f8fafc");
      text.setAttribute("font-size", "7.2");
      text.setAttribute("font-weight", "700");
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("dominant-baseline", "middle");
      var rot = mid;
      if (rot > 90 && rot < 270) rot += 180;
      text.setAttribute("transform", "rotate(" + rot + " " + labelPos.x.toFixed(2) + " " + labelPos.y.toFixed(2) + ")");
      text.textContent = prize.short;
      g.appendChild(text);
    });
    /* Start with segment 0's centre just off the pointer; a modest initial offset. */
    currentRotation = 0;
    wheelEl.style.transform = "rotate(0deg)";
  }

  function renderOdds() {
    if (!oddsBody) return;
    oddsBody.innerHTML = "";
    var expiry = (gift.prizeExpiryDays || 30) + " days";
    prizes.forEach(function (p) {
      var tr = document.createElement("tr");

      var prizeTd = document.createElement("td");
      prizeTd.className = "gift-odds-prize";
      var name = document.createElement("span");
      name.className = "gift-odds-name";
      name.textContent = p.label;
      var pct = document.createElement("span");
      pct.className = "gift-odds-pct";
      pct.textContent = p.oddsPercent + "%";
      prizeTd.appendChild(name);
      prizeTd.appendChild(document.createTextNode(" "));
      prizeTd.appendChild(pct);
      tr.appendChild(prizeTd);

      var valueTd = document.createElement("td");
      valueTd.setAttribute("data-label", "Value");
      valueTd.textContent = p.value || "—";
      tr.appendChild(valueTd);

      var expTd = document.createElement("td");
      expTd.setAttribute("data-label", "Expiry");
      expTd.textContent = expiry;
      tr.appendChild(expTd);

      oddsBody.appendChild(tr);
    });
  }

  function ensureAudio() {
    if (!soundOn) return null;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function tone(freq, dur, type, gainVal, delay) {
    var ctx = audioCtx;
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || "square";
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gainVal || 0.05, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function playTick() {
    if (!soundOn) return;
    tone(1900, 0.03, "square", 0.04, 0);
  }

  function playChing() {
    if (!soundOn) return;
    tone(980, 0.12, "triangle", 0.07, 0);
    tone(1470, 0.18, "triangle", 0.06, 0.07);
    tone(1960, 0.22, "sine", 0.04, 0.12);
  }

  function playJackpot() {
    if (!soundOn) return;
    tone(523.25, 0.22, "triangle", 0.08, 0);
    tone(659.25, 0.22, "triangle", 0.08, 0.1);
    tone(783.99, 0.28, "triangle", 0.08, 0.2);
    tone(1046.5, 0.45, "sine", 0.07, 0.32);
    tone(1568, 0.5, "sine", 0.04, 0.42);
  }

  function stopChase() {
    if (chaseTimer) {
      clearInterval(chaseTimer);
      chaseTimer = null;
    }
    if (bulbsHost) {
      Array.prototype.forEach.call(bulbsHost.children, function (b) {
        b.classList.remove("is-chase");
      });
    }
  }

  function startChase() {
    stopChase();
    if (reduced || !bulbsHost) return;
    var bulbs = bulbsHost.children;
    if (!bulbs.length) return;
    var i = 0;
    /* Advance about every 90ms around 20 bulbs — a chase, not a strobe.
       Each bulb is lit once per ~1.8s. */
    chaseTimer = setInterval(function () {
      for (var k = 0; k < bulbs.length; k++) bulbs[k].classList.remove("is-chase");
      bulbs[i % bulbs.length].classList.add("is-chase");
      bulbs[(i + 1) % bulbs.length].classList.add("is-chase");
      i += 1;
    }, 90);
  }

  function clearConfetti() {
    if (confettiTimer) {
      cancelAnimationFrame(confettiTimer);
      confettiTimer = null;
    }
    if (confettiCanvas) {
      var c = confettiCanvas.getContext("2d");
      if (c) c.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  function burstConfetti(amount) {
    clearConfetti();
    if (reduced || !confettiCanvas) return;
    var canvas = confettiCanvas;
    var rect = stage.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width));
    canvas.height = Math.max(1, Math.floor(rect.height));
    var ctx = canvas.getContext("2d");
    var colors = ["#e3c36a", "#fff4d4", "#3ee0c8", "#f0d27a", "#ffffff"];
    var bits = [];
    for (var i = 0; i < amount; i++) {
      bits.push({
        x: canvas.width * 0.5 + (Math.random() - 0.5) * canvas.width * 0.4,
        y: canvas.height * 0.28 + Math.random() * 20,
        vx: (Math.random() - 0.5) * 5.5,
        vy: Math.random() * -3.5 - 1.5,
        w: 4 + Math.random() * 5,
        h: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25,
        color: colors[i % colors.length],
        life: 0
      });
    }
    var start = performance.now();
    function frame(now) {
      var t = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      bits.forEach(function (b) {
        b.vy += 0.08;
        b.x += b.vx;
        b.y += b.vy;
        b.rot += b.vr;
        b.life = t;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.globalAlpha = Math.max(0, 1 - t / 2200);
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      });
      if (t < 2200) confettiTimer = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    confettiTimer = requestAnimationFrame(frame);
  }

  function targetRotation(index) {
    var step = 360 / prizes.length;
    /* Segment i starts at i*step from the top and runs clockwise.
       Its centre is at i*step + step/2. Rotate the wheel so that
       centre sits under the top pointer. Always land near the centre
       (no near-miss stop at a boundary). */
    var land = -(index * step + step / 2);
    var turns = 6;
    var prev = currentRotation;
    var base = Math.ceil(prev / 360) * 360;
    var next = base + turns * 360 + land;
    if (next - prev < turns * 360 - 20) next += 360;
    return next;
  }

  function celebrate(prize) {
    stage.classList.remove("is-jackpot", "is-win-lite");
    if (giftBox) giftBox.classList.remove("is-open");
    stopChase();
    if (prize.kind === "grand") {
      stage.classList.add("is-jackpot");
      if (giftBox) giftBox.classList.add("is-open");
      startChase();
      burstConfetti(120);
      playJackpot();
    } else if (prize.kind === "win") {
      stage.classList.add("is-win-lite");
      burstConfetti(40);
      playChing();
    }
  }

  function resultCopy(prize) {
    var hours = gift.confirmWithinHours || 48;
    var confirm = "We'll confirm your prize by email within " + hours + " hours. One entry per email per month; duplicate entries are void.";
    var draft = gift.submitEnabled
      ? ""
      : " This preview does not send or store your entry, so this result is provisional only.";
    if (prize.kind === "grand") {
      return {
        jackpot: true,
        title: "You won",
        body: "You won a " + prize.label + " — the grand prize in this promotion.",
        confirm: confirm + draft,
        calm: false
      };
    }
    if (prize.kind === "win") {
      return {
        jackpot: false,
        title: "You won",
        body: "You won: " + prize.label + ".",
        confirm: confirm + draft,
        calm: false
      };
    }
    return {
      jackpot: false,
      title: "You won",
      body: "You won: " + prize.label + ".",
      confirm: confirm + draft,
      calm: false
    };
  }

  function showResult(prize) {
    var copy = resultCopy(prize);
    resultEl.hidden = false;
    resultEl.classList.toggle("is-jackpot-copy", copy.jackpot);
    resultEl.classList.toggle("is-calm", copy.calm);
    resultEl.innerHTML = "";
    if (copy.jackpot) {
      var j = document.createElement("p");
      j.className = "jackpot-word";
      j.textContent = "JACKPOT";
      resultEl.appendChild(j);
    }
    var h = document.createElement("h3");
    h.textContent = copy.title;
    resultEl.appendChild(h);
    var p = document.createElement("p");
    p.textContent = copy.body;
    resultEl.appendChild(p);
    var c = document.createElement("p");
    c.className = "tiny";
    c.textContent = copy.confirm;
    resultEl.appendChild(c);
    if (resultEl.focus) resultEl.focus({ preventScroll: true });
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
  }

  function canSpin() {
    if (!validEmail(emailInput && emailInput.value)) {
      setStatus("Please enter a valid email address.", true);
      if (emailInput) emailInput.focus();
      return false;
    }
    if (!consentInput || !consentInput.checked) {
      setStatus("Please tick the consent box to enter. It is unticked by default, as required for this kind of email.", true);
      if (consentInput) consentInput.focus();
      return false;
    }
    setStatus("", false);
    return true;
  }

  function alreadyEntered() {
    if (preview.indexOf("gift-") === 0) return null;
    return readStored(emailInput.value);
  }

  function animateTo(prize) {
    var index = prizes.indexOf(prize);
    if (index < 0) index = 0;
    var next = targetRotation(index);
    if (reduced) {
      currentRotation = next;
      wheelEl.style.transition = "none";
      wheelEl.style.transform = "rotate(" + next + "deg)";
      if (resultEl) {
        resultEl.style.opacity = "0";
        resultEl.hidden = false;
        requestAnimationFrame(function () {
          resultEl.style.transition = "opacity 0.45s ease";
          resultEl.style.opacity = "1";
        });
      }
      celebrate(prize);
      showResult(prize);
      setStatus("", false);
      spinning = false;
      if (spinBtn) { spinBtn.disabled = true; spinBtn.textContent = "Entry recorded in this browser"; }
      return;
    }

    var duration = 4500;
    var start = currentRotation;
    var change = next - start;
    var t0 = performance.now();
    var lastEdge = Math.floor(start / (360 / prizes.length));
    wheelEl.style.transition = "none";

    function easeOutCubic(t) {
      return 1 - Math.pow(1 - t, 3);
    }

    function frame(now) {
      var p = Math.min(1, (now - t0) / duration);
      var angle = start + change * easeOutCubic(p);
      wheelEl.style.transform = "rotate(" + angle + "deg)";
      var edge = Math.floor(angle / (360 / prizes.length));
      if (edge !== lastEdge) {
        lastEdge = edge;
        playTick();
      }
      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        currentRotation = next;
        wheelEl.style.transform = "rotate(" + next + "deg)";
        celebrate(prize);
        showResult(prize);
        setStatus("", false);
        spinning = false;
        if (spinBtn) { spinBtn.disabled = true; spinBtn.textContent = "Entry recorded in this browser"; }
      }
    }
    requestAnimationFrame(frame);
  }

  function startSpin() {
    if (spinning) return;
    if (!canSpin()) return;
    var prior = alreadyEntered();
    if (prior) {
      setStatus("This email already has a provisional result stored in this browser for " + prior.month + ". One entry per email per month; duplicate entries are void. We'll confirm prizes by email within " + (gift.confirmWithinHours || 48) + " hours when entries are live.", false);
      return;
    }
    spinning = true;
    spinBtn.disabled = true;
    if (soundOn) ensureAudio();
    var prize = drawPrize();
    writeStored(emailInput.value, prize);
    if (resultEl) {
      resultEl.hidden = true;
      resultEl.innerHTML = "";
    }
    setStatus("Spinning — please wait.", false);
    animateTo(prize);
  }

  if (soundBtn) {
    soundBtn.setAttribute("aria-pressed", "false");
    soundBtn.addEventListener("click", function () {
      soundOn = !soundOn;
      soundBtn.setAttribute("aria-pressed", soundOn ? "true" : "false");
      soundBtn.textContent = soundOn ? "Sound is on" : "Sound is off";
    });
  }

  if (spinBtn) {
    spinBtn.addEventListener("click", startSpin);
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      startSpin();
    });
  }

  placeBulbs();
  renderWheel();
  renderOdds();
  var frame = stage.querySelector(".wheel-frame");
  if (frame) {
    frame.setAttribute("aria-label", "Prize wheel with " + prizes.length + " segments: " + prizes.map(function (p) { return p.short; }).join(", ") + ". Stated odds are in the table beside the wheel.");
  }

  if (resultEl) {
    resultEl.setAttribute("tabindex", "-1");
    resultEl.hidden = true;
  }
})();
