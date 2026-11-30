/* ひかりの へや：画面・入力・演出 */
(function () {
  "use strict";
  var R = window.Hikari,
    K = window.Kit.init("10", "#070b1c"),
    ctx = K.ctx,
    W = K.W,
    H = K.H,
    TAU = K.TAU;
  var BX = 90,
    BY = 62,
    CS = 170;
  var MCOL = ["#ff5a4d", "#4da3ff", "#5fdc7a"],
    GCOL = ["#5ff0ff", "#ff7ad9", "#ffe14d", "#8dff7a"];
  var bg = document.createElement("canvas"),
    bctx = bg.getContext("2d");
  bg.width = W;
  bg.height = H;

  var lv = 0,
    g,
    mirrors,
    sel,
    touch,
    tr,
    mode,
    solvedAt,
    nextAt,
    bad,
    ghost,
    prevCount,
    used;

  function cx(c) {
    return BX + c * CS + CS / 2;
  }
  function cy(r) {
    return BY + r * CS + CS / 2;
  }
  function cellOf(p) {
    var c = Math.floor((p.x - BX) / CS),
      r = Math.floor((p.y - BY) / CS);
    if (c < 0 || c >= R.COLS || r < 0 || r >= R.ROWS) return null;
    return { c: c, r: r };
  }
  function mirrorAt(c, r) {
    for (var i = 0; i < mirrors.length; i++)
      if (mirrors[i].c === c && mirrors[i].r === r) return mirrors[i];
    return null;
  }
  function retrace() {
    tr = R.trace(g, mirrors);
    if (tr.count > prevCount)
      K.beep(660 + tr.count * 180, 0.25, "triangle", 0.12, 0, 0);
    prevCount = tr.count;
    if (tr.count === g.gems.length) {
      if (!solvedAt) solvedAt = performance.now();
    } else solvedAt = 0;
  }

  /* ---------- 面の絵（面が変わるときだけ描く） ---------- */
  function drawBg() {
    var c, r, x, y, i;
    bctx.fillStyle = "#070b1c";
    bctx.fillRect(0, 0, W, H);
    bctx.fillStyle = "#2b3566";
    K.rr(bctx, BX - 12, BY - 12, CS * 6 + 24, CS * 4 + 24, 18);
    bctx.fill();
    for (r = 0; r < R.ROWS; r++)
      for (c = 0; c < R.COLS; c++) {
        x = BX + c * CS;
        y = BY + r * CS;
        bctx.fillStyle = (c + r) % 2 ? "#141c3d" : "#182248";
        bctx.fillRect(x + 2, y + 2, CS - 4, CS - 4);
        if (R.cell(g, c, r) === "#") {
          bctx.fillStyle = "#59618a";
          K.rr(bctx, x + 8, y + 8, CS - 16, CS - 16, 14);
          bctx.fill();
          bctx.fillStyle = "#6f78a6";
          K.rr(bctx, x + 8, y + 8, CS - 16, 26, 14);
          bctx.fill();
          bctx.strokeStyle = "#3a4169";
          bctx.lineWidth = 5;
          bctx.beginPath();
          for (i = 1; i < 3; i++) {
            bctx.moveTo(x + 12, y + 8 + (i * (CS - 16)) / 3);
            bctx.lineTo(x + CS - 12, y + 8 + (i * (CS - 16)) / 3);
          }
          bctx.moveTo(x + CS / 2, y + 10);
          bctx.lineTo(x + CS / 2, y + 8 + (CS - 16) / 3);
          bctx.moveTo(x + CS / 3, y + 8 + (CS - 16) / 3);
          bctx.lineTo(x + CS / 3, y + 8 + ((CS - 16) * 2) / 3);
          bctx.moveTo(x + (CS * 2) / 3, y + 8 + ((CS - 16) * 2) / 3);
          bctx.lineTo(x + (CS * 2) / 3, y + CS - 10);
          bctx.stroke();
        }
      }
  }

  /* ---------- 進行 ---------- */
  function load(i) {
    lv = i;
    g = R.parse(R.LEVELS[lv]);
    mirrors = [];
    sel = null;
    touch = {};
    mode = "play";
    solvedAt = 0;
    nextAt = 0;
    bad = null;
    ghost = null;
    prevCount = 99;
    used = false;
    drawBg();
    retrace();
    prevCount = tr.count;
    K.say(
      lv + 1 + "ばんめの へや",
      "かがみ " + g.n + "こで ほうせき " + g.gems.length + "こを ひからせろ",
      1700,
    );
    setHint();
  }
  function setHint() {
    if (mode === "end") K.hint("もういちど あそぶなら「やりなおし」");
    else if (!mirrors.length)
      K.hint(
        lv === 0
          ? "あいた マスに コマを おけ。かがみに なる"
          : "コマを いちど どけて、あいた マスに おきなおせ",
      );
    else if (lv === 6 && !used)
      K.hint("さんかくの プリズムは ひかりを 3つに わける");
    else K.hint("むきを かえる：かがみの うえの まるを ゆびで おす");
  }
  function clear() {
    mode = "clear";
    nextAt = performance.now() + 2300;
    K.tune([523, 659, 784, 1047, 1319], 0.25, "triangle", 0.12, 0.09);
    K.flash("255,255,255", 0.55);
    K.shake = 14;
    g.gems.forEach(function (m, i) {
      K.burst(cx(m[0]), cy(m[1]), [GCOL[i % 4], "#fff"], 46, 420, 0);
    });
    K.say(
      lv === R.LEVELS.length - 1 ? "ぜんぶ クリア！" : "クリア！",
      lv === R.LEVELS.length - 1
        ? "8つの へやを ぜんぶ といた"
        : "つぎの へやへ",
      lv === R.LEVELS.length - 1 ? 0 : 2100,
    );
  }

  /* ---------- 入力 ---------- */
  function btnPos(m) {
    return { x: cx(m.c), y: BY + m.r * CS + 6 };
  }
  function flip(m) {
    m.k = m.k === "/" ? "N" : "/";
    m.spin = performance.now();
    K.beep(500, 0.08, "square", 0.08, 800);
    used = true;
    retrace();
    setHint();
  }
  function down(id, p) {
    if (mode !== "play") return;
    var i, m;
    for (i = 0; i < mirrors.length; i++) {
      var b = btnPos(mirrors[i]);
      if (Math.hypot(p.x - b.x, p.y - b.y) < 40) {
        flip(mirrors[i]);
        return;
      }
    }
    var cl = cellOf(p);
    if (!cl) return;
    m = mirrorAt(cl.c, cl.r);
    if (m) {
      sel = m;
      touch[id] = m;
      m.pop = performance.now();
      return;
    }
    if (!R.canPlace(g, cl.c, cl.r)) {
      bad = { c: cl.c, r: cl.r, t0: performance.now() };
      K.beep(160, 0.2, "sawtooth", 0.1, 110);
      return;
    }
    if (mirrors.length < g.n) {
      m = { id: mirrors.length, c: cl.c, r: cl.r, k: "/" };
      mirrors.push(m);
    } else {
      m = sel || mirrors[mirrors.length - 1];
      m.c = cl.c;
      m.r = cl.r;
    }
    m.pop = performance.now();
    sel = m;
    touch[id] = m;
    K.beep(440, 0.1, "triangle", 0.12);
    K.beep(660, 0.1, "triangle", 0.08, 0, 0.06);
    K.burst(cx(m.c), cy(m.r), [MCOL[m.id], "#fff"], 16, 260, 0);
    retrace();
    setHint();
  }
  function move(id, p) {
    var m = touch[id];
    if (!m || mode !== "play") return;
    var cl = cellOf(p);
    if (!cl || (cl.c === m.c && cl.r === m.r)) return;
    if (!R.canPlace(g, cl.c, cl.r) || mirrorAt(cl.c, cl.r)) return;
    m.c = cl.c;
    m.r = cl.r;
    K.beep(520, 0.05, "triangle", 0.07);
    retrace();
  }
  function up(id) {
    delete touch[id];
  }
  K.input({ down: down, move: move, up: up });
  document.getElementById("bMenu").addEventListener("click", function () {
    location.href = "./";
  });
  document.getElementById("bRedo").addEventListener("click", function () {
    K.audio();
    K.clearFx();
    load(mode === "end" ? 0 : lv);
  });
  document.getElementById("bHint").addEventListener("click", function () {
    K.audio();
    if (mode !== "play") return;
    var s = null;
    g.sol.forEach(function (q) {
      var m = mirrorAt(q[0], q[1]);
      if (!s && !(m && m.k === q[2])) s = q;
    });
    if (s) {
      ghost = { c: s[0], r: s[1], k: s[2], t0: performance.now() };
      K.beep(880, 0.15, "sine", 0.1);
    }
  });

  /* ---------- 絵 ---------- */
  function mirrorLine(x, y, k, len) {
    ctx.beginPath();
    if (k === "/") {
      ctx.moveTo(x - len, y + len);
      ctx.lineTo(x + len, y - len);
    } else {
      ctx.moveTo(x - len, y - len);
      ctx.lineTo(x + len, y + len);
    }
    ctx.stroke();
  }
  function drawMirror(x, y, k, col, len) {
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0b1026";
    ctx.lineWidth = 22;
    mirrorLine(x, y, k, len);
    ctx.strokeStyle = col;
    ctx.lineWidth = 15;
    mirrorLine(x, y, k, len);
    ctx.strokeStyle = "rgba(255,255,255,.85)";
    ctx.lineWidth = 5;
    mirrorLine(x, y, k, len - 4);
  }
  function drawGem(x, y, col, lit, now, i) {
    var p = 0.5 + 0.5 * Math.sin(now / 260 + i * 2),
      s = lit ? 44 + 4 * p : 38,
      j;
    ctx.save();
    ctx.translate(x, y);
    if (lit) {
      var gr = ctx.createRadialGradient(0, 0, 10, 0, 0, 120);
      gr.addColorStop(0, "rgba(255,255,255,.55)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, 120, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.rotate(now / 900 + i);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.55;
      for (j = 0; j < 8; j++) {
        ctx.rotate(TAU / 8);
        ctx.beginPath();
        ctx.moveTo(-7, -50);
        ctx.lineTo(0, -82 - 10 * p);
        ctx.lineTo(7, -50);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.82, -s * 0.2);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.82, -s * 0.2);
    ctx.closePath();
    ctx.fillStyle = lit ? col : "#3a3f66";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = lit ? "#fff" : "#7d84b3";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.82, -s * 0.2);
    ctx.lineTo(s * 0.82, -s * 0.2);
    ctx.moveTo(0, -s);
    ctx.lineTo(-s * 0.3, -s * 0.2);
    ctx.lineTo(0, s);
    ctx.lineTo(s * 0.3, -s * 0.2);
    ctx.closePath();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = lit ? "rgba(255,255,255,.8)" : "rgba(160,168,210,.5)";
    ctx.stroke();
    ctx.restore();
  }
  function drawSource(now) {
    var s = g.src,
      x = cx(s.c),
      y = cy(s.r),
      p = 0.5 + 0.5 * Math.sin(now / 200);
    ctx.save();
    ctx.translate(x, y);
    var gr = ctx.createRadialGradient(0, 0, 10, 0, 0, 110);
    gr.addColorStop(0, "rgba(255,230,120," + (0.5 + 0.2 * p) + ")");
    gr.addColorStop(1, "rgba(255,230,120,0)");
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, 0, 110, 0, TAU);
    ctx.fill();
    ctx.rotate(Math.atan2(s.d[1], s.d[0]));
    ctx.fillStyle = "#6b4a1e";
    K.rr(ctx, -58, -44, 80, 88, 16);
    ctx.fill();
    ctx.fillStyle = "#d9a441";
    K.rr(ctx, -50, -36, 64, 72, 12);
    ctx.fill();
    ctx.fillStyle = "#6b4a1e";
    ctx.beginPath();
    ctx.moveTo(18, -30);
    ctx.lineTo(62, -44);
    ctx.lineTo(62, 44);
    ctx.lineTo(18, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff6c8";
    ctx.beginPath();
    ctx.arc(-18, 0, 20 + 3 * p, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  function drawPrism(x, y, now) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.lineTo(52, 40);
    ctx.lineTo(-52, 40);
    ctx.closePath();
    var gr = ctx.createLinearGradient(-52, 0, 52, 0);
    gr.addColorStop(0, "rgba(255,120,160,.75)");
    gr.addColorStop(0.5, "rgba(255,255,255,.85)");
    gr.addColorStop(1, "rgba(120,200,255,.75)");
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.lineJoin = "round";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "hsl(" + ((now / 12) % 360) + ",90%,75%)";
    ctx.stroke();
    ctx.restore();
  }
  function segEnds(s) {
    var x0 = cx(s.a[0]),
      y0 = cy(s.a[1]),
      x1 = cx(s.b[0]),
      y1 = cy(s.b[1]);
    if (s.end) {
      var f = s.end === "wall" ? 0.46 : 0.56;
      x1 = x0 + (x1 - x0) * f;
      y1 = y0 + (y1 - y0) * f;
    }
    return [x0, y0, x1, y1];
  }
  function drawBeam(now) {
    var done = tr.count === g.gems.length,
      hue = (now / 6) % 360,
      i,
      e;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    [
      [30, done ? "hsla(" + hue + ",100%,60%,.22)" : "rgba(255,200,60,.16)"],
      [14, done ? "hsla(" + hue + ",100%,70%,.5)" : "rgba(255,225,120,.42)"],
      [5, "rgba(255,255,255,.95)"],
    ].forEach(function (st) {
      ctx.lineWidth = st[0];
      ctx.strokeStyle = st[1];
      ctx.beginPath();
      for (i = 0; i < tr.segs.length; i++) {
        e = segEnds(tr.segs[i]);
        ctx.moveTo(e[0], e[1]);
        ctx.lineTo(e[2], e[3]);
      }
      ctx.stroke();
    });
    ctx.fillStyle = "#fff";
    for (i = 0; i < tr.segs.length; i++) {
      e = segEnds(tr.segs[i]);
      var f = (now / 380 + i * 0.37) % 1;
      ctx.beginPath();
      ctx.arc(e[0] + (e[2] - e[0]) * f, e[1] + (e[3] - e[1]) * f, 7, 0, TAU);
      ctx.fill();
      if (tr.segs[i].end === "wall" && Math.random() < 0.25)
        K.burst(e[2], e[3], ["#ffd23f", "#fff"], 1, 160, 0);
    }
    ctx.restore();
  }
  function drawPlayerMirror(m, now) {
    var x = cx(m.c),
      y = cy(m.r),
      col = MCOL[m.id],
      held = false,
      id,
      p = 0.5 + 0.5 * Math.sin(now / 160 + m.id);
    for (id in touch) if (touch[id] === m) held = true;
    var pop = m.pop ? Math.max(0, 1 - (now - m.pop) / 260) : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = col;
    ctx.lineWidth = held || m === sel ? 8 : 5;
    ctx.beginPath();
    ctx.arc(0, 0, 72 + pop * 16 + (held ? 3 * p : 0), 0, TAU);
    ctx.stroke();
    var spin = m.spin ? Math.max(0, 1 - (now - m.spin) / 200) : 0;
    ctx.rotate((m.k === "/" ? 1 : -1) * spin * 1.57);
    drawMirror(0, 0, m.k, "#ffd23f", 80);
    ctx.restore();
    /* むきを かえる まる */
    var b = btnPos(m);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = col;
    ctx.stroke();
    ctx.rotate(spin * 3.14);
    ctx.strokeStyle = "#1b1230";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0.6, 5.2);
    ctx.stroke();
    ctx.fillStyle = "#1b1230";
    ctx.beginPath();
    ctx.moveTo(13, -14);
    ctx.lineTo(4, -4);
    ctx.lineTo(16, -1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function drawTop() {
    var i;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    K.text("ひかりの へや", 24, 31, 28, "#ffd23f", 0, "bold");
    K.text(lv + 1 + "/" + R.LEVELS.length, 232, 31, 28, "#fff", 0, "bold");
    K.text("かがみ", 330, 31, 24, "#cfd6ff", 0, "bold");
    for (i = 0; i < g.n; i++) {
      ctx.beginPath();
      ctx.arc(436 + i * 40, 31, 14, 0, TAU);
      ctx.fillStyle = i < mirrors.length ? MCOL[i] : "rgba(255,255,255,.18)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
    }
    K.text("ほうせき", 570, 31, 24, "#cfd6ff", 0, "bold");
    K.text(tr.count + "/" + g.gems.length, 680, 31, 28, "#fff", 0, "bold");
  }

  var last = 0;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000 || 0),
      c,
      r,
      i;
    last = now;
    if (mode === "play" && solvedAt && now - solvedAt > 650) clear();
    if (mode === "clear" && now > nextAt) {
      if (lv < R.LEVELS.length - 1) load(lv + 1);
      else {
        mode = "end";
        setHint();
      }
    }
    if (mode === "end" && Math.random() < 0.5)
      K.burst(
        Math.random() * W,
        80 + Math.random() * 200,
        GCOL.concat(["#fff"]),
        4,
        260,
        420,
      );
    K.begin();
    ctx.drawImage(bg, 0, 0);
    if (bad) {
      var bt = (now - bad.t0) / 450;
      if (bt > 1) bad = null;
      else {
        ctx.fillStyle = "rgba(255,60,80," + 0.55 * (1 - bt) + ")";
        ctx.fillRect(BX + bad.c * CS + 2, BY + bad.r * CS + 2, CS - 4, CS - 4);
      }
    }
    for (r = 0; r < R.ROWS; r++)
      for (c = 0; c < R.COLS; c++) {
        var ch = R.cell(g, c, r);
        if (ch === "/" || ch === "N")
          drawMirror(cx(c), cy(r), ch, "#b9c4e8", 64);
        else if (ch === "T") drawPrism(cx(c), cy(r), now);
      }
    g.gems.forEach(function (m, k) {
      drawGem(
        cx(m[0]),
        cy(m[1]),
        GCOL[k % 4],
        !!tr.lit[m[0] + "," + m[1]],
        now,
        k,
      );
    });
    drawSource(now);
    mirrors.forEach(function (m) {
      drawPlayerMirror(m, now);
    });
    drawBeam(now);
    if (ghost) {
      var gt = (now - ghost.t0) / 4000;
      if (gt > 1 || mode !== "play") ghost = null;
      else {
        ctx.globalAlpha = 0.45 + 0.4 * Math.sin(now / 110);
        drawMirror(cx(ghost.c), cy(ghost.r), ghost.k, "#fff", 80);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        K.text("ここ！", cx(ghost.c), cy(ghost.r), 34, "#fff", 8);
        ctx.globalAlpha = 1;
      }
    }
    drawTop();
    K.end(now, dt);
    requestAnimationFrame(frame);
  }

  /* 確認用 */
  window.__state = function () {
    return {
      lv: lv + 1,
      mode: mode,
      lit: tr.count,
      gems: g.gems.length,
      mirrors: mirrors.map(function (m) {
        return [m.c, m.r, m.k];
      }),
    };
  };
  window.__tap = function (c, r) {
    down("t", { x: cx(c), y: cy(r) });
    up("t");
  };
  window.__flip = function (i) {
    var b = btnPos(mirrors[i]);
    down("t", b);
    up("t");
  };
  window.__solve = function () {
    g.sol.forEach(function (q) {
      window.__tap(q[0], q[1]);
      var m = mirrorAt(q[0], q[1]);
      if (m && m.k !== q[2]) window.__flip(mirrors.indexOf(m));
    });
    return window.__state();
  };

  var q = /[?&]lv=(\d+)/.exec(location.search);
  load(q ? Math.max(0, Math.min(R.LEVELS.length - 1, q[1] - 1)) : 0);
  requestAnimationFrame(frame);
})();
