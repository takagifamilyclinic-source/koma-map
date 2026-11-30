/* ペンキ ぬりあい：コマが通ったところに色がつく。広くぬった方の勝ち */
(function () {
  "use strict";
  var K = window.Kit.init("10", "#1b1230"),
    ctx = K.ctx,
    W = K.W,
    H = K.H,
    TAU = K.TAU;
  var TOP = 60,
    G = 10,
    GW = W / G,
    GH = (H - TOP) / G,
    ROUND = 40,
    CPU_SPEED = 240;
  var DEF = [
    {
      name: "あか",
      col: "#ff4d5e",
      light: "#ff8f9a",
      rgb: "255,77,94",
      sx: 260,
    },
    {
      name: "あお",
      col: "#2f9bff",
      light: "#86c6ff",
      rgb: "47,155,255",
      sx: 940,
    },
  ];
  var SY = 430;
  var BOT = /bot/.test(location.search);
  var pc = document.createElement("canvas"),
    pctx = pc.getContext("2d");
  pc.width = W;
  pc.height = H;
  var grid = new Uint8Array(GW * GH);
  var bSolo = document.getElementById("bSolo");

  var mode,
    P,
    touch,
    time,
    countT,
    items,
    itemT,
    tallyT,
    result,
    lastSec,
    rollT,
    agents;
  /* アイテム：なまえ と 出やすさ */
  var KINDS = [
    ["bucket", "バケツ", 14],
    ["big", "でか", 10],
    ["bolt", "いなずま", 10],
    ["fire", "はなび", 10],
    ["rain", "あめ", 9],
    ["spin", "ぐるぐる", 9],
    ["robo", "ロボ", 9],
    ["ice", "こおり", 8],
    ["small", "ちび", 7],
    ["eraser", "けしゴム", 7],
    ["clock", "とけい", 5],
    ["swap", "いれかえ", 4],
  ];
  function pickKind() {
    var sum = 0,
      i;
    for (i = 0; i < KINDS.length; i++) sum += KINDS[i][2];
    var r = Math.random() * sum;
    for (i = 0; i < KINDS.length; i++) {
      r -= KINDS[i][2];
      if (r < 0) return KINDS[i];
    }
    return KINDS[0];
  }

  function reset() {
    mode = "setup";
    touch = {};
    time = ROUND;
    countT = 0;
    items = [];
    agents = [];
    itemT = 2.5;
    tallyT = 0;
    result = null;
    lastSec = -1;
    rollT = 0;
    P = DEF.map(function (d, i) {
      return {
        i: i,
        d: d,
        x: d.sx,
        y: SY,
        placed: false,
        active: false,
        cpu: false,
        big: 0,
        small: 0,
        frozen: 0,
        tx: d.sx,
        ty: SY,
        think: 0,
      };
    });
    for (var k = 0; k < grid.length; k++) grid[k] = 0;
    pctx.clearRect(0, 0, W, H);
    K.clearFx();
    bSolo.disabled = true;
    K.hint("じぶんの いろの まるに コマを おけ");
  }
  function startCount() {
    mode = "count";
    countT = 3.6;
    lastSec = -1;
    bSolo.disabled = true;
    K.hint("コマを うごかすと いろが つく。ひろく ぬれ！");
  }

  /* ---------- ぬる ---------- */
  function stamp(pl, x, y, r) {
    pctx.fillStyle = pl.d.col;
    pctx.beginPath();
    pctx.arc(x, y, r, 0, TAU);
    pctx.fill();
    if (Math.random() < 0.3) {
      pctx.fillStyle = pl.d.light;
      pctx.globalAlpha = 0.35;
      pctx.beginPath();
      pctx.arc(
        x + (Math.random() - 0.5) * r,
        y + (Math.random() - 0.5) * r,
        r * (0.15 + Math.random() * 0.2),
        0,
        TAU,
      );
      pctx.fill();
      pctx.globalAlpha = 1;
    }
    var c0 = Math.max(0, Math.floor((x - r) / G)),
      c1 = Math.min(GW - 1, Math.floor((x + r) / G)),
      r0 = Math.max(0, Math.floor((y - TOP - r) / G)),
      r1 = Math.min(GH - 1, Math.floor((y - TOP + r) / G)),
      c,
      rr,
      v = pl.i + 1,
      r2 = r * r;
    for (rr = r0; rr <= r1; rr++)
      for (c = c0; c <= c1; c++) {
        var dx = c * G + G / 2 - x,
          dy = rr * G + G / 2 + TOP - y;
        if (dx * dx + dy * dy <= r2) grid[rr * GW + c] = v;
      }
  }
  function rad(pl) {
    return pl.small > 0 ? 24 : pl.big > 0 ? 84 : 48;
  }
  function line(pl, x1, y1) {
    var d = Math.hypot(x1 - pl.x, y1 - pl.y),
      n = Math.max(1, Math.ceil(d / 14)),
      r = rad(pl);
    if (pl.frozen <= 0)
      for (var i = 1; i <= n; i++)
        stamp(
          pl,
          pl.x + ((x1 - pl.x) * i) / n,
          pl.y + ((y1 - pl.y) * i) / n,
          r,
        );
    pl.x = x1;
    pl.y = y1;
  }
  /* けしゴム：まるの中を まっしろに もどす */
  function wipe(x, y, r) {
    pctx.save();
    pctx.globalCompositeOperation = "destination-out";
    pctx.beginPath();
    pctx.arc(x, y, r, 0, TAU);
    pctx.fill();
    pctx.restore();
    for (var rr = 0; rr < GH; rr++)
      for (var c = 0; c < GW; c++) {
        var dx = c * G + G / 2 - x,
          dy = rr * G + G / 2 + TOP - y;
        if (dx * dx + dy * dy <= r * r) grid[rr * GW + c] = 0;
      }
  }
  /* いれかえ：あかと あおを ぜんぶ ぎゃくに する */
  function swapAll() {
    var k,
      img = pctx.getImageData(0, 0, W, H),
      d = img.data;
    for (k = 0; k < grid.length; k++)
      if (grid[k]) grid[k] = grid[k] === 1 ? 2 : 1;
    for (k = 0; k < d.length; k += 4) {
      if (!d[k + 3]) continue;
      if (d[k] > d[k + 2]) {
        d[k] = 47;
        d[k + 1] = 155;
        d[k + 2] = 255;
      } else {
        d[k] = 255;
        d[k + 1] = 77;
        d[k + 2] = 94;
      }
    }
    pctx.putImageData(img, 0, 0);
  }
  function useItem(pl, it) {
    var other = P[1 - pl.i],
      x = it.x,
      y = it.y,
      i,
      a,
      cols = [pl.d.col, pl.d.light, "#fff"];
    function shout(t) {
      K.num(x, y - 60, t, pl.d.col);
    }
    if (it.type === "bucket") splat(pl, x, y);
    else if (it.type === "big") {
      pl.big = 6;
      pl.small = 0;
      shout("でかローラー！");
      K.tune([523, 784, 1047], 0.14, "square", 0.09, 0.07);
      K.burst(x, y, cols, 30, 360, 0);
    } else if (it.type === "bolt") {
      for (i = 0; i <= W; i += 30) stamp(pl, i, y, 44);
      for (i = TOP; i <= H; i += 30) stamp(pl, x, i, 44);
      K.flash("255,255,220", 0.6);
      K.shake = 24;
      K.noise(0.4, 0.35);
      K.beep(1600, 0.35, "sawtooth", 0.12, 90);
      shout("ぴかーっ！");
      for (i = 0; i < 8; i++)
        K.burst(Math.random() * W, y, ["#ffe14d", "#fff"], 8, 300, 0);
    } else if (it.type === "fire") {
      for (i = 0; i < 10; i++) {
        a = (i * TAU) / 10 + Math.random() * 0.3;
        agents.push({
          k: "shot",
          pl: pl,
          x: x,
          y: y,
          vx: Math.cos(a) * 760,
          vy: Math.sin(a) * 760,
          life: 0.55 + Math.random() * 0.35,
        });
      }
      K.shake = 14;
      K.noise(0.25, 0.3);
      K.tune([400, 800, 1200], 0.2, "square", 0.09, 0.05);
      shout("どーん！");
    } else if (it.type === "rain") {
      for (i = 0; i < 16; i++)
        agents.push({
          k: "drop",
          pl: pl,
          x: 60 + Math.random() * (W - 120),
          y: TOP + 60 + Math.random() * (H - TOP - 120),
          life: 0.3 + i * 0.16,
        });
      shout("ペンキの あめ！");
      K.tune([900, 700, 500], 0.2, "sine", 0.1, 0.1);
    } else if (it.type === "spin") {
      agents.push({
        k: "spin",
        pl: pl,
        cx: x,
        cy: y,
        x: x,
        y: y,
        t: 0,
        life: 2.4,
      });
      shout("ぐるぐる！");
      K.beep(300, 1.2, "sawtooth", 0.08, 1200);
    } else if (it.type === "robo") {
      agents.push({
        k: "robo",
        pl: pl,
        x: x,
        y: y,
        a: Math.random() * TAU,
        life: 7,
      });
      shout("おてつだいロボ！");
      K.tune([660, 880, 660, 990], 0.1, "square", 0.08, 0.08);
      K.burst(x, y, cols, 24, 300, 0);
    } else if (it.type === "ice") {
      other.frozen = 3.5;
      K.num(other.x, other.y - 90, "カチーン！", "#8fe3ff");
      K.burst(other.x, other.y, ["#8fe3ff", "#fff"], 40, 380, 0);
      K.flash("160,230,255", 0.35);
      K.tune([1800, 1500, 1900], 0.12, "sine", 0.1, 0.06);
      shout("こおれ！");
    } else if (it.type === "small") {
      other.small = 6;
      other.big = 0;
      K.num(other.x, other.y - 90, "ちびに なった！", "#c9a0ff");
      K.burst(other.x, other.y, ["#c9a0ff", "#fff"], 30, 320, 0);
      K.beep(900, 0.4, "square", 0.09, 200);
      shout("ちびに なれ！");
    } else if (it.type === "eraser") {
      wipe(x, y, 240);
      K.shake = 16;
      K.flash("255,255,255", 0.45);
      K.burst(x, y, ["#fff", "#f3ead6"], 60, 560, 0);
      K.noise(0.3, 0.25);
      shout("まっしろ！");
    } else if (it.type === "clock") {
      time += 5;
      shout("＋5びょう！");
      K.tune([784, 1047, 1319], 0.16, "triangle", 0.11, 0.08);
      K.burst(x, y, ["#ffd23f", "#fff"], 30, 340, 0);
    } else if (it.type === "swap") {
      swapAll();
      K.flash("255,255,255", 0.8);
      K.shake = 30;
      K.say("いれかえ！", "あかと あおが ぎゃくに なった", 1000);
      K.tune([1319, 1047, 784, 1047, 1319], 0.12, "square", 0.1, 0.07);
    }
  }
  /* じぶんで うごいて ぬるもの（ロボ・はなび・あめ・ぐるぐる） */
  function updateAgents(dt) {
    for (var i = agents.length - 1; i >= 0; i--) {
      var a = agents[i],
        j;
      a.life -= dt;
      if (a.k === "shot") {
        for (j = 0; j < 3; j++) {
          a.x += (a.vx * dt) / 3;
          a.y += (a.vy * dt) / 3;
          stamp(a.pl, a.x, a.y, 30);
        }
        if (a.life <= 0) {
          stamp(a.pl, a.x, a.y, 66);
          K.burst(a.x, a.y, [a.pl.d.col, "#fff"], 16, 320, 300);
        }
      } else if (a.k === "drop") {
        if (a.life <= 0) {
          stamp(a.pl, a.x, a.y, 58 + Math.random() * 30);
          K.burst(a.x, a.y, [a.pl.d.col, a.pl.d.light], 12, 260, 300);
          K.beep(500 + Math.random() * 500, 0.08, "sine", 0.06);
        }
      } else if (a.k === "spin") {
        for (j = 0; j < 5; j++) {
          a.t += dt / 5;
          a.x = clampX(a.cx + Math.cos(a.t * 9) * a.t * 115);
          a.y = clampY(a.cy + Math.sin(a.t * 9) * a.t * 115);
          stamp(a.pl, a.x, a.y, 36);
        }
      } else {
        a.a += (Math.random() - 0.5) * 6 * dt;
        var nx = a.x + Math.cos(a.a) * 270 * dt,
          ny = a.y + Math.sin(a.a) * 270 * dt;
        if (nx < 40 || nx > W - 40 || ny < TOP + 40 || ny > H - 40) {
          a.a = Math.atan2(H / 2 + TOP / 2 - a.y, W / 2 - a.x);
          nx = a.x;
          ny = a.y;
        }
        a.x = nx;
        a.y = ny;
        stamp(a.pl, a.x, a.y, 36);
      }
      if (a.life <= 0) agents.splice(i, 1);
    }
  }
  function splat(pl, x, y) {
    stamp(pl, x, y, 170);
    for (var i = 0; i < 12; i++) {
      var a = Math.random() * TAU,
        d = 150 + Math.random() * 120;
      stamp(
        pl,
        x + Math.cos(a) * d,
        y + Math.sin(a) * d,
        28 + Math.random() * 34,
      );
    }
    K.shake = 22;
    K.flash(pl.d.rgb, 0.35);
    K.burst(x, y, [pl.d.col, pl.d.light, "#fff"], 60, 620, 500);
    K.num(x, y - 60, "ばしゃーん！", pl.d.col);
    K.noise(0.35, 0.3);
    K.beep(300, 0.3, "sawtooth", 0.12, 80);
  }
  function clampX(x) {
    return Math.max(20, Math.min(W - 20, x));
  }
  function clampY(y) {
    return Math.max(TOP + 20, Math.min(H - 20, y));
  }
  function count() {
    var a = 0,
      b = 0;
    for (var k = 0; k < grid.length; k++) {
      if (grid[k] === 1) a++;
      else if (grid[k] === 2) b++;
    }
    return [(a / grid.length) * 100, (b / grid.length) * 100];
  }

  /* ---------- コンピュータ ---------- */
  function cpuMove(pl, dt) {
    pl.think -= dt;
    if (pl.think <= 0 || Math.hypot(pl.tx - pl.x, pl.ty - pl.y) < 20) {
      pl.think = 0.8;
      var best = 1e9,
        i,
        me = pl.i + 1;
      for (i = 0; i < 30; i++) {
        var x = 40 + Math.random() * (W - 80),
          y = TOP + 40 + Math.random() * (H - TOP - 80),
          v = grid[Math.floor((y - TOP) / G) * GW + Math.floor(x / G)],
          s = Math.hypot(x - pl.x, y - pl.y) + (v === me ? 2000 : v ? -120 : 0);
        if (s < best) {
          best = s;
          pl.tx = x;
          pl.ty = y;
        }
      }
      if (items.length && Math.random() < 0.6) {
        pl.tx = items[0].x;
        pl.ty = items[0].y;
      }
    }
    var d = Math.hypot(pl.tx - pl.x, pl.ty - pl.y) || 1,
      m = Math.min(d, CPU_SPEED * dt);
    line(
      pl,
      clampX(pl.x + ((pl.tx - pl.x) / d) * m),
      clampY(pl.y + ((pl.ty - pl.y) / d) * m),
    );
  }

  /* ---------- 進行 ---------- */
  function update(dt) {
    var i, pl;
    if (mode === "setup") {
      var n = P.filter(function (p) {
        return p.placed;
      }).length;
      bSolo.disabled = n !== 1;
      if (n === 2) startCount();
      return;
    }
    if (mode === "count") {
      countT -= dt;
      var s = Math.ceil(countT - 0.6);
      if (s !== lastSec) {
        lastSec = s;
        if (s > 0) K.beep(520, 0.15, "square", 0.1);
      }
      if (countT <= 0.6 && lastSec !== -9) {
        lastSec = -9;
        K.beep(1040, 0.5, "square", 0.12);
        mode = "play";
        K.say("スタート！", "うごかして ぬれ！", 700);
        time = ROUND;
        P.forEach(function (p) {
          stamp(p, p.x, p.y, 70);
        });
      }
      return;
    }
    if (mode === "tally") {
      tallyT += dt;
      rollT -= dt;
      if (rollT <= 0 && tallyT < 2.8) {
        rollT = 0.09;
        K.beep(200 + tallyT * 220, 0.07, "square", 0.07);
      }
      if (tallyT >= 2.8) {
        mode = "over";
        var a = Math.round(result[0]),
          b = Math.round(result[1]),
          w = a === b ? null : P[a > b ? 0 : 1];
        K.tune(
          [523, 659, 784, 1047, 784, 1047, 1319],
          0.3,
          "triangle",
          0.13,
          0.14,
        );
        K.flash(w ? w.d.rgb : "255,255,255", 0.5);
        K.shake = 18;
        K.say(
          w ? w.d.name + "の かち！" : "ひきわけ！",
          "あか " + a + "%　あお " + b + "%",
          0,
        );
        result.win = w;
        K.hint("もういちど あそぶなら「さいしょから」");
      }
      return;
    }
    if (mode === "over") {
      if (Math.random() < 0.5)
        K.burst(
          Math.random() * W,
          80 + Math.random() * 160,
          result.win
            ? [result.win.d.col, result.win.d.light, "#fff"]
            : ["#ff4d5e", "#2f9bff", "#fff"],
          4,
          260,
          420,
        );
      return;
    }
    /* あそび中 */
    time -= dt;
    var sec = Math.ceil(time);
    if (sec !== lastSec) {
      lastSec = sec;
      if (sec === 10) K.say("あと 10びょう！", "いそげ！", 900);
      if (sec <= 10 && sec > 0)
        K.beep(sec <= 3 ? 880 : 620, 0.1, "square", 0.09);
    }
    for (i = 0; i < 2; i++) {
      pl = P[i];
      pl.big = Math.max(0, pl.big - dt);
      pl.small = Math.max(0, pl.small - dt);
      pl.frozen = Math.max(0, pl.frozen - dt);
      if (pl.cpu && pl.frozen <= 0) cpuMove(pl, dt);
    }
    updateAgents(dt);
    itemT -= dt;
    if (itemT <= 0 && items.length < 3) {
      itemT = 3;
      var kind = pickKind();
      items.push({
        type: kind[0],
        name: kind[1],
        x: 120 + Math.random() * (W - 240),
        y: TOP + 100 + Math.random() * (H - TOP - 200),
        life: 9,
        ph: Math.random() * 6,
      });
      K.beep(1200, 0.12, "sine", 0.08);
    }
    for (i = items.length - 1; i >= 0; i--) {
      var it = items[i],
        got = null;
      it.life -= dt;
      P.forEach(function (p) {
        if (!got && Math.hypot(p.x - it.x, p.y - it.y) < 78) got = p;
      });
      if (got) {
        items.splice(i, 1);
        useItem(got, it);
      } else if (it.life <= 0) items.splice(i, 1);
    }
    if (time <= 0) {
      mode = "tally";
      agents = [];
      tallyT = 0;
      result = count();
      items = [];
      K.beep(1400, 0.7, "square", 0.12, 900);
      K.hint("どっちが ひろい？");
    }
  }

  /* ---------- 入力 ---------- */
  function down(id, p) {
    var pl = null,
      bd = 1e9;
    if (p.y < TOP) return;
    if (mode === "setup") {
      P.forEach(function (q) {
        var d = Math.hypot(p.x - q.d.sx, p.y - SY);
        if (!q.placed && d < 150 && d < bd) {
          bd = d;
          pl = q;
        }
      });
      if (!pl) return;
      pl.placed = true;
      K.beep(440, 0.1, "triangle", 0.12);
      K.beep(660, 0.1, "triangle", 0.08, 0, 0.06);
      K.burst(p.x, p.y, [pl.d.col, "#fff"], 24, 300, 0);
      if (
        P.filter(function (q) {
          return q.placed;
        }).length === 1
      )
        K.hint("ふたりめも おけ。ひとりなら「ひとりで」を おせ");
    } else if (mode === "count" || mode === "play") {
      P.forEach(function (q) {
        var d = Math.hypot(p.x - q.x, p.y - q.y);
        if (!q.cpu && !q.active && d < bd) {
          bd = d;
          pl = q;
        }
      });
      if (!pl) return;
    } else return;
    pl.active = true;
    pl.x = clampX(p.x);
    pl.y = clampY(p.y);
    touch[id] = pl;
    if (mode === "play" && pl.frozen <= 0) stamp(pl, pl.x, pl.y, rad(pl));
  }
  function move(id, p) {
    var pl = touch[id];
    if (!pl) return;
    var x = clampX(p.x),
      y = clampY(p.y);
    if (mode === "play") line(pl, x, y);
    else if (mode === "count") {
      pl.x = x;
      pl.y = y;
    }
  }
  function up(id) {
    if (touch[id]) touch[id].active = false;
    delete touch[id];
  }
  K.input({ down: down, move: move, up: up });
  document.getElementById("bMenu").addEventListener("click", function () {
    location.href = "./";
  });
  document.getElementById("bReset").addEventListener("click", function () {
    K.audio();
    reset();
  });
  bSolo.addEventListener("click", function () {
    K.audio();
    if (mode !== "setup") return;
    P.forEach(function (q) {
      if (!q.placed) {
        q.placed = true;
        q.cpu = true;
      }
    });
    startCount();
  });

  /* ---------- 絵 ---------- */
  function drawPlayer(pl, now) {
    var p = 0.5 + 0.5 * Math.sin(now / 150 + pl.i * 2),
      r = rad(pl);
    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.fillStyle = "rgba(0,0,0,.18)";
    ctx.beginPath();
    ctx.arc(4, 8, r + 8, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 12;
    ctx.strokeStyle = "#fff";
    ctx.beginPath();
    ctx.arc(0, 0, r + 8 + (pl.active ? 3 * p : 0), 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#1b1230";
    ctx.beginPath();
    ctx.arc(0, 0, r + 15 + (pl.active ? 3 * p : 0), 0, TAU);
    ctx.stroke();
    ctx.fillStyle = pl.d.light;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    K.text(pl.cpu ? "コンピュータ" : pl.d.name, 0, -r - 40, 26, "#fff", 7);
    if (pl.big > 0) {
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, r + 26, -1.5708, -1.5708 + (TAU * pl.big) / 6);
      ctx.stroke();
    }
    if (pl.small > 0) {
      ctx.strokeStyle = "#c9a0ff";
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, 0, r + 26, -1.5708, -1.5708 + (TAU * pl.small) / 6);
      ctx.stroke();
    }
    if (pl.frozen > 0) {
      ctx.fillStyle = "rgba(170,230,255,.75)";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (var i = 0; i < 12; i++) {
        var a = (i * TAU) / 12,
          q = r + (i % 2 ? 22 : 44);
        ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      K.text("こおった！", 0, 0, 28, "#fff", 7);
    }
    ctx.restore();
  }
  function drawAgent(a, now) {
    if (a.k === "drop") return;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.strokeStyle = "#1b1230";
    ctx.lineWidth = 5;
    if (a.k === "robo") {
      ctx.rotate(Math.sin(now / 90) * 0.15);
      ctx.fillStyle = "#dfe4f2";
      K.rr(ctx, -28, -24, 56, 50, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = a.pl.d.col;
      ctx.beginPath();
      ctx.arc(-11, -2, 7, 0, TAU);
      ctx.arc(11, -2, 7, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(0, -40);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -44, 6, 0, TAU);
      ctx.fill();
      ctx.stroke();
      if (a.life < 2 && Math.floor(now / 130) % 2) {
        ctx.fillStyle = "rgba(255,255,255,.6)";
        K.rr(ctx, -28, -24, 56, 50, 12);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(0, 0, a.k === "spin" ? 22 : 16, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = a.pl.d.col;
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawItem(it, now) {
    var b = Math.sin(now / 260 + it.ph) * 7,
      blink = it.life < 2.5 && Math.floor(now / 140) % 2;
    ctx.save();
    ctx.translate(it.x, it.y + b);
    ctx.globalAlpha = blink ? 0.4 : 1;
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#1b1230";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, TAU);
    ctx.fill();
    ctx.stroke();
    if (it.type === "bucket") {
      ctx.fillStyle = "#8a8fa6";
      ctx.beginPath();
      ctx.moveTo(-26, -14);
      ctx.lineTo(26, -14);
      ctx.lineTo(19, 30);
      ctx.lineTo(-19, 30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "hsl(" + ((now / 8) % 360) + ",90%,60%)";
      ctx.beginPath();
      ctx.ellipse(0, -14, 26, 9, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -16, 25, 3.3, 6.1);
      ctx.stroke();
    } else if (it.type !== "big") icon(it.type, now);
    else {
      ctx.fillStyle = "#ffd23f";
      ctx.rotate(now / 600);
      ctx.beginPath();
      for (var i = 0; i < 10; i++) {
        var a = (i * TAU) / 10,
          r = i % 2 ? 16 : 36;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = blink ? 0.4 : 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    K.text(it.name, it.x, it.y + b + 74, 26, "#fff", 8);
    ctx.globalAlpha = 1;
  }
  /* アイテムの絵（まるの中 ±36 に描く） */
  function icon(type, now) {
    var i, a;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#1b1230";
    if (type === "bolt") {
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      ctx.moveTo(8, -38);
      ctx.lineTo(-20, 4);
      ctx.lineTo(-2, 4);
      ctx.lineTo(-10, 38);
      ctx.lineTo(22, -8);
      ctx.lineTo(4, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (type === "fire") {
      for (i = 0; i < 8; i++) {
        a = (i * TAU) / 8 + now / 900;
        ctx.strokeStyle = ["#ff4d5e", "#ffd23f", "#2f9bff", "#5fdc7a"][i % 4];
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
        ctx.lineTo(Math.cos(a) * 36, Math.sin(a) * 36);
        ctx.stroke();
      }
    } else if (type === "rain") {
      ctx.fillStyle = "#b9c4e8";
      ctx.beginPath();
      ctx.arc(-14, -12, 15, 0, TAU);
      ctx.arc(6, -18, 18, 0, TAU);
      ctx.arc(20, -8, 12, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 7;
      ["#ff4d5e", "#2f9bff", "#ffd23f"].forEach(function (c, k) {
        var y = 10 + ((now / 30 + k * 9) % 22);
        ctx.strokeStyle = c;
        ctx.beginPath();
        ctx.moveTo(-18 + k * 18, y);
        ctx.lineTo(-18 + k * 18, y + 8);
        ctx.stroke();
      });
    } else if (type === "spin") {
      ctx.strokeStyle = "#8a4dff";
      ctx.lineWidth = 7;
      ctx.rotate(now / 250);
      ctx.beginPath();
      for (i = 0; i < 40; i++) {
        a = i * 0.32;
        ctx.lineTo(Math.cos(a) * i * 0.9, Math.sin(a) * i * 0.9);
      }
      ctx.stroke();
    } else if (type === "robo") {
      ctx.fillStyle = "#dfe4f2";
      K.rr(ctx, -26, -18, 52, 44, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1b1230";
      ctx.beginPath();
      ctx.arc(-10, 2, 6, 0, TAU);
      ctx.arc(10, 2, 6, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(0, -32);
      ctx.stroke();
      ctx.fillStyle = "#ff4d5e";
      ctx.beginPath();
      ctx.arc(0, -35, 6, 0, TAU);
      ctx.fill();
    } else if (type === "ice") {
      ctx.strokeStyle = "#4dc3ff";
      ctx.lineWidth = 7;
      for (i = 0; i < 3; i++) {
        a = (i * TAU) / 6 + now / 1500;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
        ctx.lineTo(-Math.cos(a) * 34, -Math.sin(a) * 34);
        ctx.stroke();
      }
    } else if (type === "small") {
      ctx.setLineDash([8, 9]);
      ctx.strokeStyle = "#8a4dff";
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#8a4dff";
      ctx.beginPath();
      ctx.arc(0, 0, 11 + 3 * Math.sin(now / 160), 0, TAU);
      ctx.fill();
    } else if (type === "eraser") {
      ctx.rotate(-0.5);
      ctx.fillStyle = "#ff9fb5";
      K.rr(ctx, -32, -16, 64, 32, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.fillRect(-4, -14, 32, 28);
      K.rr(ctx, -32, -16, 64, 32, 8);
      ctx.stroke();
    } else if (type === "clock") {
      ctx.fillStyle = "#fff6c8";
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -20);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(now / 400) * 14, Math.sin(now / 400) * 14);
      ctx.stroke();
    } else if (type === "swap") {
      ctx.rotate(now / 500);
      ctx.lineWidth = 10;
      ctx.strokeStyle = "#ff4d5e";
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0.3, 2.8);
      ctx.stroke();
      ctx.strokeStyle = "#2f9bff";
      ctx.beginPath();
      ctx.arc(0, 0, 26, 3.44, 5.94);
      ctx.stroke();
    }
  }
  function drawSetup(now) {
    var p = 0.5 + 0.5 * Math.sin(now / 220);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    K.text("ペンキ ぬりあい", W / 2, 190, 76, "#fff", 16);
    K.text(
      "40びょうで ひろく ぬった ほうの かち",
      W / 2,
      262,
      30,
      "#3b2412",
      0,
      "bold",
    );
    P.forEach(function (pl) {
      ctx.save();
      ctx.translate(pl.d.sx, SY);
      ctx.fillStyle =
        "rgba(" + pl.d.rgb + "," + (pl.placed ? 0.9 : 0.25 + 0.15 * p) + ")";
      ctx.beginPath();
      ctx.arc(0, 0, 120, 0, TAU);
      ctx.fill();
      ctx.setLineDash(pl.placed ? [] : [22, 16]);
      ctx.lineDashOffset = -now / 40;
      ctx.strokeStyle = pl.d.col;
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.setLineDash([]);
      K.text(
        pl.placed ? "オーケー！" : pl.d.name + "は ここ",
        0,
        170,
        36,
        pl.d.col,
        9,
      );
      ctx.restore();
    });
  }
  function drawTally() {
    var f = Math.min(1, tallyT / 2.6),
      e = 1 - Math.pow(1 - f, 3),
      bx = 150,
      bw = 900,
      by = 625,
      bh = 70,
      a = result[0] * e,
      b = result[1] * e;
    ctx.fillStyle = "rgba(10,5,25,.6)";
    ctx.fillRect(0, TOP, W, H - TOP);
    ctx.fillStyle = "#e9e2d2";
    K.rr(ctx, bx - 8, by - 8, bw + 16, bh + 16, 22);
    ctx.fill();
    ctx.fillStyle = DEF[0].col;
    ctx.fillRect(bx, by, (bw * a) / 100, bh);
    ctx.fillStyle = DEF[1].col;
    ctx.fillRect(bx + bw - (bw * b) / 100, by, (bw * b) / 100, bh);
    ctx.strokeStyle = "#1b1230";
    ctx.lineWidth = 6;
    K.rr(ctx, bx - 8, by - 8, bw + 16, bh + 16, 22);
    ctx.stroke();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    K.text("あか " + Math.round(a) + "%", bx, by - 48, 46, DEF[0].col, 12);
    ctx.textAlign = "right";
    K.text("あお " + Math.round(b) + "%", bx + bw, by - 48, 46, DEF[1].col, 12);
  }
  function drawTop() {
    ctx.fillStyle = "#1b1230";
    ctx.fillRect(0, 0, W, TOP);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(0, TOP - 4, W, 4);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    K.text("ペンキ ぬりあい", 24, 29, 28, "#ffd23f", 0, "bold");
    if (mode === "play" || mode === "count") {
      var s = Math.max(0, Math.ceil(time));
      K.text("のこり", 290, 29, 24, "#cfd6ff", 0, "bold");
      K.text(s + "びょう", 376, 29, 34, s <= 10 ? "#ff6a80" : "#fff", 0);
    }
  }

  var last = 0;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000 || 0),
      x;
    last = now;
    update(dt);
    K.begin();
    ctx.fillStyle = "#f3ead6";
    ctx.fillRect(0, TOP, W, H - TOP);
    ctx.drawImage(pc, 0, 0);
    ctx.strokeStyle = "rgba(60,40,20,.09)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (x = 100; x < W; x += 100) {
      ctx.moveTo(x, TOP);
      ctx.lineTo(x, H);
    }
    for (x = TOP + 100; x < H; x += 100) {
      ctx.moveTo(0, x);
      ctx.lineTo(W, x);
    }
    ctx.stroke();
    if (mode === "setup") drawSetup(now);
    items.forEach(function (it) {
      drawItem(it, now);
    });
    agents.forEach(function (a) {
      drawAgent(a, now);
    });
    if (mode !== "setup" || true)
      P.forEach(function (pl) {
        if (pl.placed && mode !== "tally" && mode !== "over")
          drawPlayer(pl, now);
      });
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (mode === "count") {
      var s = Math.ceil(countT - 0.6);
      K.text(
        s > 0 ? String(s) : "スタート！",
        W / 2,
        400,
        s > 0 ? 260 : 150,
        "#fff",
        26,
      );
    } else if (mode === "play" && time <= 5) {
      ctx.globalAlpha = 0.35;
      K.text(
        String(Math.max(1, Math.ceil(time))),
        W / 2,
        430,
        420,
        "#1b1230",
        0,
      );
      ctx.globalAlpha = 1;
    }
    if (mode === "tally" || mode === "over") drawTally();
    drawTop();
    K.end(now, dt);
    requestAnimationFrame(frame);
  }

  /* 確認用 */
  window.__state = function () {
    return {
      mode: mode,
      time: Math.round(time),
      pct: count().map(Math.round),
      items: items.length,
      placed: P.map(function (p) {
        return p.placed;
      }),
    };
  };
  window.__item = function (type) {
    var k = KINDS.filter(function (q) {
      return q[0] === type;
    })[0];
    useItem(P[0], { type: k[0], name: k[1], x: P[0].x, y: P[0].y });
    return k[1];
  };
  window.__sim = function (games) {
    var out = [];
    K.mute = true;
    for (var g = 0; g < games; g++) {
      reset();
      P.forEach(function (p) {
        p.placed = true;
        p.cpu = true;
      });
      startCount();
      for (var st = 0; st < 30 * 60 && mode !== "over"; st++) update(1 / 30);
      out.push(
        mode +
          " あか" +
          Math.round(result[0]) +
          " あお" +
          Math.round(result[1]),
      );
    }
    K.mute = false;
    reset();
    return out;
  };

  reset();
  if (BOT) {
    P.forEach(function (p) {
      p.placed = true;
      p.cpu = true;
    });
    startCount();
  }
  requestAnimationFrame(frame);
})();
