/* おばけ屋敷の戦い：描画・入力・演出・音 */
(function () {
  "use strict";
  var R = window.Rules;
  var W = 1200,
    H = 800,
    BX = 90,
    BY = 62,
    CS = 170;
  var TAU = 6.2832;
  var cv = document.getElementById("cv"),
    ctx = cv.getContext("2d");
  var fog = document.createElement("canvas"),
    fctx = fog.getContext("2d");
  var board = document.createElement("canvas"),
    bctx = board.getContext("2d");
  var elHint = document.getElementById("hint"),
    bEnd = document.getElementById("bEnd"),
    bReset = document.getElementById("bReset");
  var scale = 1,
    offX = 0,
    offY = 0,
    dpr = 1;
  var BOT = /bot/.test(location.search),
    SPEED = BOT ? 3 : 1;
  var IDS = ["knight", "mage", "shield"];

  var G = null,
    mode = "setup",
    placed = {},
    sel = null,
    opts = null,
    busy = false,
    enemyTurnNow = false;
  var HV = {},
    EVW = {},
    tweens = [],
    parts = [],
    nums = [],
    slashes = [];
  var banner = null,
    cut = null,
    bad = null,
    shake = 0,
    flashW = 0,
    darkA = 0,
    bolt = 0,
    autoStart = 0;

  /* ---------- 音 ---------- */
  var ac = null;
  function audio() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {}
    }
    if (ac && ac.state === "suspended") ac.resume();
  }
  function beep(f, d, type, vol, slide, delay) {
    if (!ac) return;
    var o = ac.createOscillator(),
      g = ac.createGain(),
      t = ac.currentTime + (delay || 0);
    o.type = type || "sine";
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + d + 0.02);
  }
  function noise(d, vol, delay) {
    if (!ac) return;
    var n = Math.floor(ac.sampleRate * d),
      b = ac.createBuffer(1, n, ac.sampleRate),
      a = b.getChannelData(0);
    for (var i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = ac.createBufferSource(),
      g = ac.createGain();
    s.buffer = b;
    g.gain.value = vol || 0.15;
    s.connect(g);
    g.connect(ac.destination);
    s.start(ac.currentTime + (delay || 0));
  }
  var S = {
    pick: function () {
      beep(660, 0.08, "triangle", 0.1);
    },
    place: function () {
      beep(440, 0.1, "triangle", 0.12);
      beep(660, 0.1, "triangle", 0.08, 0, 0.06);
    },
    bad: function () {
      beep(150, 0.18, "square", 0.08);
    },
    cut: function () {
      beep(300, 0.5, "sawtooth", 0.08, 1200);
    },
    knight: function () {
      noise(0.18, 0.3);
      beep(1400, 0.2, "sawtooth", 0.12, 200);
    },
    mage: function () {
      noise(0.5, 0.25);
      beep(200, 0.5, "sawtooth", 0.12, 80);
      beep(900, 0.3, "square", 0.05, 300);
    },
    shield: function () {
      noise(0.12, 0.3);
      beep(120, 0.25, "square", 0.16, 60);
    },
    die: function () {
      beep(700, 0.35, "sine", 0.12, 120);
    },
    ehit: function () {
      noise(0.15, 0.22);
      beep(180, 0.25, "sawtooth", 0.12, 70);
    },
    guard: function () {
      beep(900, 0.12, "square", 0.1);
      beep(1300, 0.15, "square", 0.08, 0, 0.08);
    },
    down: function () {
      beep(400, 0.6, "triangle", 0.14, 80);
    },
    wave: function () {
      [523, 659, 784].forEach(function (f, i) {
        beep(f, 0.2, "triangle", 0.12, 0, i * 0.11);
      });
    },
    boss: function () {
      noise(0.9, 0.35);
      beep(70, 1.4, "sawtooth", 0.2, 40);
      noise(0.6, 0.3, 0.7);
      beep(55, 1.2, "sawtooth", 0.18, 35, 0.7);
    },
    win: function () {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) {
        beep(f, 0.3, "triangle", 0.13, 0, i * 0.14);
      });
    },
    lose: function () {
      [392, 330, 262, 196].forEach(function (f, i) {
        beep(f, 0.4, "triangle", 0.13, 0, i * 0.22);
      });
    },
  };

  /* ---------- 小道具 ---------- */
  function cx(c) {
    return BX + c * CS + CS / 2;
  }
  function cy(r) {
    return BY + r * CS + CS / 2;
  }
  function sleep(ms) {
    return new Promise(function (ok) {
      setTimeout(ok, ms / SPEED);
    });
  }
  function tween(o, to, ms) {
    var from = {},
      k;
    for (k in to) from[k] = o[k];
    tweens.push({
      o: o,
      from: from,
      to: to,
      t0: performance.now(),
      dur: ms / SPEED,
    });
    return sleep(ms);
  }
  function hint(t) {
    if (elHint.textContent !== t) elHint.textContent = t;
  }
  function say(text, sub, ms) {
    banner = {
      text: text,
      sub: sub || "",
      t0: performance.now(),
      dur: ms ? ms / SPEED : Infinity,
    };
  }
  function burst(x, y, cols, n, sp, grav) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU,
        s = (0.3 + Math.random() * 0.7) * sp;
      parts.push({
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 1,
        k: 0.9 + Math.random() * 0.8,
        g: grav || 0,
        col: cols[Math.floor(Math.random() * cols.length)],
        sz: 5 + Math.random() * 9,
      });
    }
  }
  function num(x, y, text, col) {
    nums.push({ x: x, y: y, text: text, col: col, t0: performance.now() });
  }

  /* ---------- 画面の大きさ ---------- */
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = window.innerWidth,
      h = window.innerHeight;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    scale = Math.min(w / W, h / H);
    offX = (w - W * scale) / 2;
    offY = (h - H * scale) / 2;
    fog.width = W;
    fog.height = H;
  }
  window.addEventListener("resize", resize);

  /* ---------- 盤（1回だけ描く） ---------- */
  var seed = 3;
  function rnd() {
    seed = (seed * 16807) % 2147483647;
    return (seed % 1000) / 1000;
  }
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function drawBoard() {
    board.width = W;
    board.height = H;
    var c, r, i;
    var g = bctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1b1230");
    g.addColorStop(1, "#0d0818");
    bctx.fillStyle = g;
    bctx.fillRect(0, 0, W, H);
    bctx.fillStyle = "#3b2a1a";
    rr(bctx, BX - 12, BY - 12, CS * 6 + 24, CS * 4 + 24, 14);
    bctx.fill();
    for (c = 0; c < 6; c++)
      for (r = 0; r < 4; r++) {
        var x = BX + c * CS,
          y = BY + r * CS,
          d = (c + r) % 2;
        bctx.fillStyle = d ? "#5d4a6e" : "#6b5780";
        bctx.fillRect(x, y, CS, CS);
        for (i = 0; i < 4; i++) {
          var v = Math.floor(rnd() * 16) - 8;
          bctx.fillStyle =
            "rgba(" +
            (v > 0 ? "255,255,255," : "0,0,0,") +
            Math.abs(v) / 90 +
            ")";
          bctx.fillRect(x, y + (i * CS) / 4, CS, CS / 4 - 2);
        }
        bctx.strokeStyle = "rgba(20,10,30,.7)";
        bctx.lineWidth = 4;
        bctx.strokeRect(x + 2, y + 2, CS - 4, CS - 4);
        bctx.fillStyle = "rgba(255,255,255,.08)";
        bctx.fillRect(x + 6, y + 6, CS - 12, 4);
      }
    R.PILLARS.forEach(function (p) {
      var x = cx(p[0]),
        y = cy(p[1]);
      bctx.fillStyle = "rgba(0,0,0,.4)";
      bctx.beginPath();
      bctx.ellipse(x + 8, y + 12, 66, 60, 0, 0, TAU);
      bctx.fill();
      bctx.fillStyle = "#4a4d63";
      rr(bctx, x - 68, y - 68, 136, 136, 18);
      bctx.fill();
      var gg = bctx.createRadialGradient(x - 18, y - 18, 8, x, y, 60);
      gg.addColorStop(0, "#c9cbe0");
      gg.addColorStop(1, "#6d7090");
      bctx.fillStyle = gg;
      bctx.beginPath();
      bctx.arc(x, y, 54, 0, TAU);
      bctx.fill();
      bctx.strokeStyle = "rgba(0,0,0,.25)";
      bctx.lineWidth = 3;
      for (i = 0; i < 8; i++) {
        bctx.beginPath();
        bctx.moveTo(
          x + Math.cos((i * TAU) / 8) * 20,
          y + Math.sin((i * TAU) / 8) * 20,
        );
        bctx.lineTo(
          x + Math.cos((i * TAU) / 8) * 52,
          y + Math.sin((i * TAU) / 8) * 52,
        );
        bctx.stroke();
      }
    });
  }

  /* ---------- 進行 ---------- */
  function resetAll() {
    G = null;
    mode = "setup";
    placed = {};
    sel = null;
    opts = null;
    busy = false;
    enemyTurnNow = false;
    HV = {};
    EVW = {};
    tweens = [];
    parts = [];
    nums = [];
    slashes = [];
    banner = null;
    cut = null;
    bad = null;
    darkA = 0;
    autoStart = 0;
    bEnd.textContent = "はじめる";
    bEnd.disabled = true;
    refreshHint();
  }
  function addEnemyView(e, fromX, fromY) {
    var v = {
      type: e.type,
      x: fromX == null ? cx(e.c) : fromX,
      y: fromY == null ? cy(e.r) : fromY,
      hp: e.hp,
      a: 0,
      flash: 0,
      ox: 0,
      oy: 0,
      ph: Math.random() * 6,
    };
    EVW[e.uid] = v;
    tween(v, { a: 1, x: cx(e.c), y: cy(e.r) }, 400);
  }
  function startGame() {
    var ids = IDS.filter(function (id) {
      return placed[id];
    });
    if (!ids.length) return;
    G = R.newGame(ids);
    mode = "play";
    sel = null;
    opts = null;
    autoStart = 0;
    HV = {};
    G.heroes.forEach(function (h) {
      HV[h.id] = { c: h.c, r: h.r, hp: h.hp, down: false, flash: 0 };
    });
    G.spawned.forEach(function (e) {
      addEnemyView(e);
    });
    bEnd.textContent = "ばんを おわる";
    bEnd.disabled = false;
    S.wave();
    say("1かいめ！", "おばけを ぜんぶ たおせ", 1500);
    refreshHint();
  }
  function refreshHint() {
    if (mode === "setup") {
      var n = Object.keys(placed).length;
      hint(
        n === 0
          ? "いろの マスに コマを おけ"
          : n < 3
            ? "のこりも おけ。 すくなくても「はじめる」で はじまる"
            : "いくぞ！",
      );
      return;
    }
    if (mode === "over") return;
    if (enemyTurnNow) {
      hint("おばけの ばん");
      return;
    }
    if (busy) return;
    if (sel) hint("みどり＝うごく　あか＝こうげき");
    else hint("きみの ばん。 コマを もて");
  }
  function select(id) {
    sel = id;
    opts = R.options(G, id);
    S.pick();
    refreshHint();
  }
  function legal(cell) {
    if (!opts) return false;
    var i;
    for (i = 0; i < opts.moves.length; i++)
      if (opts.moves[i][0] === cell.c && opts.moves[i][1] === cell.r)
        return true;
    var e = R.enemyAt(G, cell.c, cell.r);
    return !!(e && opts.attacks.indexOf(e.uid) >= 0);
  }
  function badAt(cell, msg) {
    bad = { c: cell.c, r: cell.r, t0: performance.now() };
    S.bad();
    hint(msg || "そこには おけない");
  }
  function commit(cell) {
    var id = sel;
    sel = null;
    opts = null;
    var ev = R.act(G, id, cell.c, cell.r);
    if (ev) run(ev);
    else refreshHint();
  }
  function run(ev) {
    busy = true;
    return play(ev)
      .then(function () {
        if (G && G.phase === "enemy") {
          enemyTurnNow = true;
          refreshHint();
          return sleep(450).then(function () {
            return play(R.enemyTurn(G));
          });
        }
      })
      .then(function () {
        busy = false;
        enemyTurnNow = false;
        refreshHint();
      });
  }
  function endTurn() {
    if (mode !== "play" || busy || G.phase !== "player") return;
    sel = null;
    opts = null;
    R.endTurn(G);
    run([]);
  }

  var CUT_TEXT = {
    knight: "けんしの いちげき！",
    mage: "まほうつかいの ほのお！",
    shield: "たての たいあたり！",
  };
  function impact(heroId, x, y, col) {
    shake = heroId === "knight" ? 22 : 16;
    flashW = 0.55;
    S[heroId]();
    if (heroId === "knight") {
      for (var i = 0; i < 3; i++)
        slashes.push({
          x: x,
          y: y,
          ang: -0.9 + i * 0.5 + Math.random() * 0.2,
          t0: performance.now() + i * 60,
        });
      burst(x, y, ["#fff", "#ffe9a0", col], 30, 520, 0);
    } else if (heroId === "mage") {
      burst(x, y, ["#ffb03a", "#ff6a2a", "#ffe36a", "#fff"], 90, 460, -260);
      slashes.push({
        x: x,
        y: y,
        ring: 1,
        col: "#ffb03a",
        t0: performance.now(),
      });
    } else {
      burst(x, y, ["#fff", "#b9ffd0", col], 36, 420, 300);
      slashes.push({
        x: x,
        y: y,
        ring: 1,
        col: "#b9ffd0",
        t0: performance.now(),
      });
    }
  }
  function playOne(ev) {
    var v, hv, d;
    switch (ev.t) {
      case "move":
        hv = HV[ev.hero];
        hv.c = ev.to[0];
        hv.r = ev.to[1];
        hv.flash = 1;
        S.place();
        return sleep(180);
      case "attack":
        d = R.HEROES[ev.hero];
        v = EVW[ev.uid];
        S.cut();
        cut = { hero: ev.hero, t0: performance.now(), dur: 900 / SPEED };
        return sleep(620).then(function () {
          impact(ev.hero, v.x, v.y, d.color);
          v.flash = 1;
          v.hp = ev.hp;
          num(v.x, v.y - 50, "-" + ev.dmg, "#fff");
          hv = HV[ev.hero];
          hv.c = ev.to[0];
          hv.r = ev.to[1];
          return sleep(420);
        });
      case "die":
        v = EVW[ev.uid];
        S.die();
        burst(v.x, v.y, ["#fff", "#cbb7ff", "#8f7ad6"], 40, 300, -120);
        return tween(v, { a: 0, oy: -40 }, 380).then(function () {
          delete EVW[ev.uid];
        });
      case "knock":
        v = EVW[ev.uid];
        return tween(v, { x: cx(ev.to[0]), y: cy(ev.to[1]) }, 220);
      case "waveClear":
        ev.hp.forEach(function (h) {
          HV[h.id].hp = h.hp;
          HV[h.id].flash = 1;
        });
        S.wave();
        say("おばけを たおした！", "みんなの ハートが 1つ もどった", 1500);
        return sleep(1500);
      case "wave":
        if (ev.boss) {
          S.boss();
          say("ボスが あらわれた！", "へやが くらく なった", 2600);
          tween(
            {
              set v(x) {
                darkA = x;
              },
              get v() {
                return darkA;
              },
            },
            { v: 1 },
            900,
          );
          [300, 700, 1100].forEach(function (ms) {
            setTimeout(function () {
              bolt = 1;
              shake = 14;
            }, ms / SPEED);
          });
          return sleep(1300).then(function () {
            ev.spawned.forEach(function (e) {
              addEnemyView(e, cx(e.c), cy(e.r) - 120);
            });
            return sleep(1300);
          });
        }
        S.wave();
        say(ev.n + 1 + "かいめ！", "まだ くるぞ", 1300);
        ev.spawned.forEach(function (e) {
          addEnemyView(e);
        });
        return sleep(1300);
      case "emove":
        v = EVW[ev.uid];
        return tween(v, { x: cx(ev.to[0]), y: cy(ev.to[1]) }, 300);
      case "eattack":
        v = EVW[ev.uid];
        hv = HV[ev.aimed];
        var tx = cx(hv.c),
          ty = cy(hv.r),
          th = HV[ev.hero];
        return tween(v, { ox: (tx - v.x) * 0.55, oy: (ty - v.y) * 0.55 }, 150)
          .then(function () {
            shake = 12;
            S.ehit();
            th.hp = ev.hp;
            th.flash = 1;
            burst(cx(th.c), cy(th.r), ["#ff4d6a", "#fff"], 22, 340, 200);
            num(cx(th.c), cy(th.r) - 60, "-" + ev.dmg, "#ff6a80");
            if (ev.guard) {
              S.guard();
              num(cx(th.c), cy(th.r) - 100, "たてが かばった！", "#b9ffd0");
            }
            return tween(v, { ox: 0, oy: 0 }, 200);
          })
          .then(function () {
            return sleep(260);
          });
      case "down":
        HV[ev.hero].down = true;
        S.down();
        num(cx(HV[ev.hero].c), cy(HV[ev.hero].r), "たおれた！", "#fff");
        hint(R.HEROES[ev.hero].name + "が たおれた！ コマを おろせ");
        return sleep(1100);
      case "summon":
        v = EVW[ev.by];
        addEnemyView(ev, v ? v.x : null, v ? v.y : null);
        num(cx(ev.c), cy(ev.r) - 60, "こうもりを よんだ！", "#cbb7ff");
        return sleep(550);
      case "win":
        mode = "over";
        S.win();
        tween(
          {
            set v(x) {
              darkA = x;
            },
            get v() {
              return darkA;
            },
          },
          { v: 0 },
          800,
        );
        say("クリア！", "やしきの おばけを ぜんぶ たおした", 0);
        hint("もういちど あそぶなら「さいしょから」");
        return sleep(300);
      case "lose":
        mode = "over";
        S.lose();
        say("まけた…", "「さいしょから」で もういちど", 0);
        hint("「さいしょから」を おせ");
        return sleep(300);
    }
    return Promise.resolve();
  }
  function play(evs) {
    return evs.reduce(function (p, ev) {
      return p.then(function () {
        return playOne(ev);
      });
    }, Promise.resolve());
  }

  /* ---------- 入力 ---------- */
  function toWorld(t) {
    return { x: (t.clientX - offX) / scale, y: (t.clientY - offY) / scale };
  }
  function cellAt(p) {
    var c = Math.floor((p.x - BX) / CS),
      r = Math.floor((p.y - BY) / CS);
    return c >= 0 && c < 6 && r >= 0 && r < 4 ? { c: c, r: r } : null;
  }
  var tinfo = {};
  function trySetup(cell) {
    for (var i = 0; i < IDS.length; i++) {
      var st = R.HEROES[IDS[i]].start;
      if (st[0] === cell.c && st[1] === cell.r && !placed[IDS[i]]) {
        placed[IDS[i]] = performance.now();
        S.place();
        burst(
          cx(cell.c),
          cy(cell.r),
          [R.HEROES[IDS[i]].color, "#fff"],
          26,
          300,
          0,
        );
        bEnd.disabled = false;
        if (Object.keys(placed).length === 3)
          autoStart = performance.now() + 900 / SPEED;
        refreshHint();
        return;
      }
    }
  }
  function onDown(id, p) {
    audio();
    var cell = cellAt(p);
    tinfo[id] = { last: p, hero: null };
    if (!cell) return;
    if (mode === "setup") {
      trySetup(cell);
      return;
    }
    if (mode !== "play" || busy || G.phase !== "player") return;
    var h = R.heroAt(G, cell.c, cell.r);
    if (sel) {
      var sh = R.getHero(G, sel);
      if (sh.c === cell.c && sh.r === cell.r) {
        tinfo[id].hero = sel;
        return;
      }
      if (legal(cell)) {
        commit(cell);
        return;
      }
      if (h && !h.acted) {
        select(h.id);
        tinfo[id].hero = h.id;
        return;
      }
      badAt(cell);
      return;
    }
    if (h) {
      if (h.acted) badAt(cell, "その コマは もう うごいた");
      else {
        select(h.id);
        tinfo[id].hero = h.id;
      }
    }
  }
  function onMove(id, p) {
    if (tinfo[id]) tinfo[id].last = p;
  }
  function onUp(id) {
    var ti = tinfo[id];
    delete tinfo[id];
    if (!ti || !ti.hero || ti.hero !== sel || busy || mode !== "play") return;
    var cell = cellAt(ti.last),
      sh = R.getHero(G, sel);
    if (!cell || (sh.c === cell.c && sh.r === cell.r)) return;
    if (legal(cell)) commit(cell);
    else badAt(cell); /* すべらせて動かした */
  }
  function each(e, f) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) f(e.changedTouches[i]);
  }
  cv.addEventListener(
    "touchstart",
    function (e) {
      each(e, function (t) {
        onDown(t.identifier, toWorld(t));
      });
    },
    { passive: false },
  );
  cv.addEventListener(
    "touchmove",
    function (e) {
      each(e, function (t) {
        onMove(t.identifier, toWorld(t));
      });
    },
    { passive: false },
  );
  cv.addEventListener(
    "touchend",
    function (e) {
      each(e, function (t) {
        onUp(t.identifier);
      });
    },
    { passive: false },
  );
  cv.addEventListener(
    "touchcancel",
    function (e) {
      each(e, function (t) {
        delete tinfo[t.identifier];
      });
    },
    { passive: false },
  );
  var mdown = false;
  cv.addEventListener("mousedown", function (e) {
    mdown = true;
    onDown("m", toWorld(e));
  });
  window.addEventListener("mousemove", function (e) {
    if (mdown) onMove("m", toWorld(e));
  });
  window.addEventListener("mouseup", function () {
    if (mdown) {
      mdown = false;
      onUp("m");
    }
  });
  document.addEventListener("gesturestart", function (e) {
    e.preventDefault();
  });
  document.addEventListener("contextmenu", function (e) {
    e.preventDefault();
  });
  bEnd.addEventListener("click", function () {
    audio();
    if (mode === "setup") startGame();
    else endTurn();
  });
  bReset.addEventListener("click", function () {
    audio();
    resetAll();
  });

  /* ---------- 絵 ---------- */
  function heart(c, x, y, s, on) {
    c.beginPath();
    c.moveTo(x, y + s * 0.9);
    c.bezierCurveTo(
      x - s * 1.4,
      y - s * 0.1,
      x - s * 0.7,
      y - s * 1.1,
      x,
      y - s * 0.35,
    );
    c.bezierCurveTo(
      x + s * 0.7,
      y - s * 1.1,
      x + s * 1.4,
      y - s * 0.1,
      x,
      y + s * 0.9,
    );
    c.closePath();
    c.fillStyle = on ? "#ff4d6a" : "rgba(0,0,0,.45)";
    c.fill();
    c.strokeStyle = on ? "#fff" : "rgba(255,255,255,.35)";
    c.lineWidth = 2;
    c.stroke();
  }
  function emblem(id, x, y, s, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (id === "knight") {
      ctx.beginPath();
      ctx.moveTo(-22, 26);
      ctx.lineTo(22, -26);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-26, 4);
      ctx.lineTo(-4, 26);
      ctx.stroke();
    } else if (id === "mage") {
      ctx.beginPath();
      for (var i = 0; i < 10; i++) {
        var a = -1.5708 + (i * TAU) / 10,
          r = i % 2 ? 13 : 30;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(-24, -26);
      ctx.lineTo(24, -26);
      ctx.lineTo(24, 2);
      ctx.quadraticCurveTo(22, 24, 0, 32);
      ctx.quadraticCurveTo(-22, 24, -24, 2);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawSetup(now) {
    IDS.forEach(function (id) {
      var d = R.HEROES[id],
        x = cx(d.start[0]),
        y = cy(d.start[1]),
        p = 0.5 + 0.5 * Math.sin(now / 260);
      ctx.fillStyle = d.color;
      ctx.globalAlpha = placed[id] ? 0.3 : 0.22 + 0.25 * p;
      rr(ctx, x - CS / 2 + 6, y - CS / 2 + 6, CS - 12, CS - 12, 16);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 7;
      rr(ctx, x - CS / 2 + 6, y - CS / 2 + 6, CS - 12, CS - 12, 16);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff";
      ctx.font = "bold 24px " + FONT;
      if (placed[id]) {
        ctx.fillText("OK！", x, y + 62);
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(x, y - 6, 58, 0, TAU);
        ctx.stroke();
      } else {
        emblem(id, x, y - 22, 1, d.color);
        ctx.fillText(d.name, x, y + 34);
        ctx.font = "bold 18px " + FONT;
        ctx.fillText("ここに おけ", x, y + 62);
      }
    });
  }
  function drawHighlights(now) {
    if (bad) {
      var bt = (now - bad.t0) / 500;
      if (bt > 1) bad = null;
      else {
        ctx.fillStyle = "rgba(255,40,60," + 0.55 * (1 - bt) + ")";
        rr(ctx, BX + bad.c * CS + 4, BY + bad.r * CS + 4, CS - 8, CS - 8, 14);
        ctx.fill();
      }
    }
    if (!sel || !opts) return;
    var p = 0.5 + 0.5 * Math.sin(now / 170);
    opts.moves.forEach(function (m) {
      var x = BX + m[0] * CS,
        y = BY + m[1] * CS;
      ctx.fillStyle = "rgba(90,240,130," + (0.2 + 0.14 * p) + ")";
      rr(ctx, x + 8, y + 8, CS - 16, CS - 16, 14);
      ctx.fill();
      ctx.strokeStyle = "rgba(150,255,180,.95)";
      ctx.lineWidth = 5;
      rr(ctx, x + 8, y + 8, CS - 16, CS - 16, 14);
      ctx.stroke();
    });
    opts.attacks.forEach(function (u) {
      var e = null;
      G.enemies.forEach(function (q) {
        if (q.uid === u) e = q;
      });
      if (!e) return;
      var x = BX + e.c * CS,
        y = BY + e.r * CS,
        k = 6 + 6 * p;
      ctx.fillStyle = "rgba(255,60,60," + (0.16 + 0.12 * p) + ")";
      rr(ctx, x + 6, y + 6, CS - 12, CS - 12, 14);
      ctx.fill();
      ctx.strokeStyle = "#ff5a5a";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      [
        [0, 0, 1, 1],
        [1, 0, -1, 1],
        [0, 1, 1, -1],
        [1, 1, -1, -1],
      ].forEach(function (q) {
        var px = x + q[0] * CS + q[2] * k,
          py = y + q[1] * CS + q[3] * k;
        ctx.beginPath();
        ctx.moveTo(px + q[2] * 40, py);
        ctx.lineTo(px, py);
        ctx.lineTo(px, py + q[3] * 40);
        ctx.stroke();
      });
    });
  }
  function drawHero(id, now) {
    var hv = HV[id],
      d = R.HEROES[id],
      h = R.getHero(G, id),
      x = cx(hv.c),
      y = cy(hv.r),
      p = 0.5 + 0.5 * Math.sin(now / 150),
      i;
    hv.flash = Math.max(0, hv.flash - 0.04);
    if (hv.down) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = "#888";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(x - 46, y - 46);
      ctx.lineTo(x + 46, y + 46);
      ctx.moveTo(x + 46, y - 46);
      ctx.lineTo(x - 46, y + 46);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }
    var acted = h.acted && G.phase === "player" && !busy,
      isSel = sel === id,
      col = acted ? "#8a8a99" : d.color;
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.2 + hv.flash * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, 72, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = hv.flash > 0.5 ? "#fff" : col;
    ctx.lineWidth = isSel ? 11 : 7;
    ctx.beginPath();
    ctx.arc(x, y, 72 + (isSel ? 5 * p : 0), 0, TAU);
    ctx.stroke();
    if (isSel) {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 12]);
      ctx.lineDashOffset = -now / 30;
      ctx.beginPath();
      ctx.arc(x, y, 82, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 0.45;
    emblem(id, x, y, 1.1, col);
    ctx.globalAlpha = 1;
    for (i = 0; i < d.hp; i++)
      heart(
        ctx,
        x - (d.hp - 1) * 11 + i * 22,
        BY + hv.r * CS + 17,
        8,
        i < hv.hp,
      );
    ctx.fillStyle = "#fff";
    ctx.font = "bold 17px " + FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(d.name + (acted ? " ✓" : ""), x, BY + hv.r * CS + CS - 14);
  }
  function ghostShape(w, h, wob) {
    ctx.beginPath();
    ctx.moveTo(-w, h * 0.55);
    ctx.lineTo(-w, -h * 0.1);
    ctx.bezierCurveTo(-w, -h * 1.05, w, -h * 1.05, w, -h * 0.1);
    ctx.lineTo(w, h * 0.55);
    for (var i = 0; i < 4; i++) {
      var x0 = w - (i * w) / 2;
      ctx.quadraticCurveTo(
        x0 - w / 4,
        h * 0.55 + (i % 2 ? -1 : 1) * 14 + wob,
        x0 - w / 2,
        h * 0.55,
      );
    }
    ctx.closePath();
  }
  function drawEnemy(v, now, eyesOnly) {
    var bob = Math.sin(now / 420 + v.ph) * 6,
      x = v.x + v.ox,
      y = v.y + v.oy + bob,
      wob = Math.sin(now / 200 + v.ph) * 5,
      d = R.ENEMIES[v.type],
      i;
    v.flash = Math.max(0, v.flash - 0.05);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = Math.max(0, Math.min(1, v.a));
    if (eyesOnly) {
      if (v.type === "boss") {
        ctx.fillStyle = "#ff2a3a";
        ctx.shadowColor = "#ff2a3a";
        ctx.shadowBlur = 24;
        ctx.beginPath();
        ctx.ellipse(-24, -20, 12, 8, 0.3, 0, TAU);
        ctx.ellipse(24, -20, 12, 8, -0.3, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.beginPath();
    ctx.ellipse(0, 62 - bob, v.type === "boss" ? 62 : 40, 10, 0, 0, TAU);
    ctx.fill();
    if (v.type === "ghost") {
      ctx.fillStyle = v.flash > 0.4 ? "#ff8f8f" : "#f1f0ff";
      ghostShape(42, 50, wob);
      ctx.fill();
      ctx.strokeStyle = "#8f8ac2";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = "#1b1230";
      ctx.beginPath();
      ctx.ellipse(-15, -10, 7, 11, 0, 0, TAU);
      ctx.ellipse(15, -10, 7, 11, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 12, 9, 7, 0, 0, TAU);
      ctx.fill();
    } else if (v.type === "bat") {
      var f = Math.sin(now / 80 + v.ph) * 16;
      ctx.fillStyle = v.flash > 0.4 ? "#ff8f8f" : "#7a3fb8";
      [-1, 1].forEach(function (s) {
        ctx.beginPath();
        ctx.moveTo(s * 14, -4);
        ctx.lineTo(s * 66, -26 + f);
        ctx.lineTo(s * 54, 4 + f * 0.4);
        ctx.lineTo(s * 42, -4 + f * 0.3);
        ctx.lineTo(s * 30, 12);
        ctx.closePath();
        ctx.fill();
      });
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-18, -16);
      ctx.lineTo(-12, -36);
      ctx.lineTo(-4, -20);
      ctx.moveTo(18, -16);
      ctx.lineTo(12, -36);
      ctx.lineTo(4, -20);
      ctx.fill();
      ctx.fillStyle = "#ffe36a";
      ctx.beginPath();
      ctx.arc(-9, -3, 5, 0, TAU);
      ctx.arc(9, -3, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.moveTo(-6, 10);
      ctx.lineTo(-3, 18);
      ctx.lineTo(0, 10);
      ctx.lineTo(3, 18);
      ctx.lineTo(6, 10);
      ctx.fill();
    } else {
      var au = ctx.createRadialGradient(0, 0, 20, 0, 0, 110);
      au.addColorStop(0, "rgba(170,80,255,.55)");
      au.addColorStop(1, "rgba(170,80,255,0)");
      ctx.fillStyle = au;
      ctx.beginPath();
      ctx.arc(0, 0, 110 + wob, 0, TAU);
      ctx.fill();
      ctx.fillStyle = v.flash > 0.4 ? "#ff8f8f" : "#cbb7ff";
      ghostShape(64, 72, wob);
      ctx.fill();
      ctx.strokeStyle = "#5a3aa8";
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = "#ffd23f";
      ctx.beginPath();
      ctx.moveTo(-34, -62);
      ctx.lineTo(-40, -98);
      ctx.lineTo(-18, -78);
      ctx.lineTo(0, -104);
      ctx.lineTo(18, -78);
      ctx.lineTo(40, -98);
      ctx.lineTo(34, -62);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ff2a3a";
      ctx.beginPath();
      ctx.ellipse(-24, -20, 12, 8, 0.3, 0, TAU);
      ctx.ellipse(24, -20, 12, 8, -0.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#2a1050";
      ctx.beginPath();
      ctx.moveTo(-30, 14);
      ctx.quadraticCurveTo(0, 46, 30, 14);
      ctx.quadraticCurveTo(0, 24, -30, 14);
      ctx.fill();
    }
    var top = v.type === "boss" ? -118 : -66,
      n = d.hp,
      w = v.type === "boss" ? 11 : 16;
    for (i = 0; i < n; i++) {
      ctx.fillStyle = i < v.hp ? "#ff4d6a" : "rgba(0,0,0,.5)";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc((-(n - 1) * w) / 2 + i * w, top, w * 0.36, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawTop(now) {
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    if (mode === "setup" || !G) {
      ctx.fillStyle = "#ffd23f";
      ctx.font = "bold 30px " + FONT;
      ctx.fillText("おばけやしきの たたかい", 24, 28);
      return;
    }
    G.heroes.forEach(function (h, i) {
      var d = R.HEROES[h.id],
        hv = HV[h.id],
        x = 20 + i * 232,
        j;
      ctx.fillStyle = "rgba(0,0,0,.45)";
      rr(ctx, x, 6, 222, 44, 14);
      ctx.fill();
      ctx.strokeStyle = hv.down ? "#666" : d.color;
      ctx.lineWidth = 3;
      rr(ctx, x, 6, 222, 44, 14);
      ctx.stroke();
      ctx.fillStyle = hv.down ? "#888" : "#fff";
      ctx.font = "bold 18px " + FONT;
      ctx.fillText(d.name, x + 12, 29);
      for (j = 0; j < d.hp; j++) heart(ctx, x + 138 + j * 21, 28, 8, j < hv.hp);
    });
    ctx.fillStyle = "#ffd23f";
    ctx.font = "bold 24px " + FONT;
    ctx.fillText(G.wave === 2 ? "ボス" : G.wave + 1 + "/3", 730, 29);
  }
  function hole(x, y, r) {
    var g = fctx.createRadialGradient(x, y, r * 0.3, x, y, r);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    fctx.fillStyle = g;
    fctx.beginPath();
    fctx.arc(x, y, r, 0, TAU);
    fctx.fill();
  }
  function drawDark(now) {
    if (darkA <= 0.01) return;
    fctx.globalCompositeOperation = "source-over";
    fctx.clearRect(0, 0, W, H);
    fctx.fillStyle = "rgba(3,2,12," + 0.93 * darkA * (1 - bolt * 0.8) + ")";
    fctx.fillRect(0, BY - 12, W, H);
    fctx.globalCompositeOperation = "destination-out";
    for (var id in HV)
      if (!HV[id].down)
        hole(cx(HV[id].c), cy(HV[id].r), 270 + 8 * Math.sin(now / 140));
    fctx.globalCompositeOperation = "source-over";
    ctx.drawImage(fog, 0, 0);
    for (var u in EVW) drawEnemy(EVW[u], now, true);
  }
  function drawCut(now) {
    if (!cut) return;
    var t = (now - cut.t0) / cut.dur;
    if (t >= 1) {
      cut = null;
      return;
    }
    var d = R.HEROES[cut.hero],
      inn = Math.min(1, t / 0.18),
      out = t > 0.8 ? (t - 0.8) / 0.2 : 0,
      e = 1 - Math.pow(1 - inn, 3),
      i;
    ctx.fillStyle = "rgba(0,0,0," + 0.62 * (1 - out) + ")";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.globalAlpha = 1 - out;
    ctx.translate(-W * (1 - e) + W * out * 0.4, 0);
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.moveTo(-60, 300);
    ctx.lineTo(W + 60, 220);
    ctx.lineTo(W + 60, 500);
    ctx.lineTo(-60, 580);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.beginPath();
    ctx.moveTo(-60, 300);
    ctx.lineTo(W + 60, 220);
    ctx.lineTo(W + 60, 232);
    ctx.lineTo(-60, 312);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-60, 568);
    ctx.lineTo(W + 60, 488);
    ctx.lineTo(W + 60, 500);
    ctx.lineTo(-60, 580);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.5)";
    ctx.lineWidth = 4;
    for (i = 0; i < 14; i++) {
      var ly = 250 + i * 22,
        lx = ((now * 2.4 + i * 211) % (W + 400)) - 200;
      ctx.beginPath();
      ctx.moveTo(lx, ly - lx * 0.066 + 60);
      ctx.lineTo(lx + 160, ly - (lx + 160) * 0.066 + 60);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(210, 420);
    ctx.rotate(-0.066);
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, TAU);
    ctx.fill();
    emblem(cut.hero, 0, 0, 2.6, "#fff");
    ctx.restore();
    ctx.save();
    ctx.translate(690, 388);
    ctx.rotate(-0.066);
    ctx.font = "900 " + (cut.hero === "mage" ? 58 : 66) + "px " + FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 14;
    ctx.strokeStyle = "#1b1230";
    ctx.lineJoin = "round";
    ctx.strokeText(CUT_TEXT[cut.hero], 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillText(CUT_TEXT[cut.hero], 0, 0);
    ctx.restore();
    ctx.restore();
  }
  function drawFx(now, dt) {
    var i;
    for (i = slashes.length - 1; i >= 0; i--) {
      var s = slashes[i],
        t = (now - s.t0) / (320 / SPEED);
      if (t < 0) continue;
      if (t > 1) {
        slashes.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.ring) {
        ctx.strokeStyle = s.col;
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = 16 * (1 - t) + 2;
        ctx.beginPath();
        ctx.arc(0, 0, 30 + 200 * t, 0, TAU);
        ctx.stroke();
      } else {
        ctx.rotate(s.ang);
        var L = 190,
          a = Math.min(1, t * 3),
          b = Math.max(0, t * 3 - 1.4);
        ctx.strokeStyle = "#fff";
        ctx.shadowColor = "#ffe9a0";
        ctx.shadowBlur = 20;
        ctx.lineCap = "round";
        ctx.lineWidth = 12 * (1 - t) + 3;
        ctx.globalAlpha = 1 - t * 0.6;
        ctx.beginPath();
        ctx.moveTo(-L + 2 * L * Math.min(1, b), 0);
        ctx.lineTo(-L + 2 * L * a, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.vx *= 0.97;
      p.life -= dt * p.k;
      if (p.life <= 0) {
        parts.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, p.life * 1.4);
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.sz * (0.4 + p.life * 0.6), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (i = nums.length - 1; i >= 0; i--) {
      var n = nums[i],
        nt = (now - n.t0) / (1100 / SPEED);
      if (nt > 1) {
        nums.splice(i, 1);
        continue;
      }
      var big = n.text.length <= 3,
        sc = big ? 1 + 0.8 * Math.max(0, 1 - nt * 5) : 1;
      ctx.font = "900 " + Math.round((big ? 60 : 26) * sc) + "px " + FONT;
      ctx.globalAlpha = nt > 0.7 ? (1 - nt) / 0.3 : 1;
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#1b1230";
      ctx.lineJoin = "round";
      ctx.strokeText(n.text, n.x, n.y - nt * 60);
      ctx.fillStyle = n.col;
      ctx.fillText(n.text, n.x, n.y - nt * 60);
    }
    ctx.globalAlpha = 1;
  }
  function drawBanner(now) {
    if (!banner) return;
    var t = now - banner.t0,
      a = Math.min(1, t / 200);
    if (t > banner.dur) {
      banner = null;
      return;
    }
    if (banner.dur - t < 250) a = (banner.dur - t) / 250;
    var pop = 1 + 0.25 * Math.max(0, 1 - t / 260);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = "rgba(10,5,25,.72)";
    ctx.fillRect(0, 300, W, 210);
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(0, 300, W, 6);
    ctx.fillRect(0, 504, W, 6);
    ctx.translate(W / 2, 385);
    ctx.scale(pop, pop);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 84px " + FONT;
    ctx.lineJoin = "round";
    ctx.lineWidth = 16;
    ctx.strokeStyle = "#1b1230";
    ctx.strokeText(banner.text, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillText(banner.text, 0, 0);
    ctx.font = "bold 30px " + FONT;
    ctx.fillStyle = "#ffe9a0";
    ctx.fillText(banner.sub, 0, 78);
    ctx.restore();
  }
  var FONT =
    '"Hiragino Maru Gothic ProN","Zen Maru Gothic","Yu Gothic UI",sans-serif';

  var last = 0;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    var i, id;
    for (i = tweens.length - 1; i >= 0; i--) {
      var tw = tweens[i],
        t = Math.min(1, (now - tw.t0) / tw.dur),
        e = 1 - Math.pow(1 - t, 2);
      for (var k in tw.to) tw.o[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
      if (t >= 1) tweens.splice(i, 1);
    }
    if (mode === "setup" && autoStart && now > autoStart) startGame();
    if (mode === "over" && G && G.phase === "won" && Math.random() < 0.5)
      burst(
        Math.random() * W,
        60 + Math.random() * 200,
        ["#ff5a4d", "#4da3ff", "#ffd23f", "#5fdc7a", "#fff"],
        4,
        260,
        420,
      );
    shake *= 0.86;
    flashW *= 0.86;
    bolt *= 0.8;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0d0818";
    ctx.fillRect(0, 0, cv.width, cv.height);
    var sx = (Math.random() - 0.5) * shake,
      sy = (Math.random() - 0.5) * shake;
    ctx.setTransform(
      scale * dpr,
      0,
      0,
      scale * dpr,
      (offX + sx * scale) * dpr,
      (offY + sy * scale) * dpr,
    );
    ctx.drawImage(board, 0, 0);
    if (mode === "setup") drawSetup(now);
    else {
      for (id in HV) drawHero(id, now);
      for (var u in EVW) drawEnemy(EVW[u], now, false);
      drawDark(now);
      drawHighlights(now);
    }
    if (bolt > 0.05) {
      ctx.fillStyle = "rgba(220,210,255," + bolt * 0.7 + ")";
      ctx.fillRect(0, 0, W, H);
    }
    drawFx(now, dt);
    if (flashW > 0.02) {
      ctx.fillStyle = "rgba(255,255,255," + flashW + ")";
      ctx.fillRect(0, 0, W, H);
    }
    drawCut(now);
    drawBanner(now);
    drawTop(now);
    requestAnimationFrame(frame);
  }

  /* ---------- 自動プレイ（確認用 ?bot=1） ---------- */
  function botTick() {
    if (mode === "setup") {
      IDS.forEach(function (id) {
        if (!placed[id])
          trySetup({ c: R.HEROES[id].start[0], r: R.HEROES[id].start[1] });
      });
      return;
    }
    if (mode !== "play" || busy || G.phase !== "player") return;
    var done = false;
    G.heroes.forEach(function (h) {
      if (done || h.down || h.acted) return;
      var o = R.options(G, h.id);
      if (o.attacks.length) {
        var best = null;
        G.enemies.forEach(function (e) {
          if (o.attacks.indexOf(e.uid) >= 0 && (!best || e.hp < best.hp))
            best = e;
        });
        sel = h.id;
        opts = o;
        commit({ c: best.c, r: best.r });
        done = true;
      }
    });
    if (!done) endTurn();
  }

  window.addEventListener("error", function (e) {
    hint("エラー: " + e.message);
    document.title = "ERR " + e.message;
  });
  window.addEventListener("unhandledrejection", function (e) {
    hint("エラー: " + ((e.reason && e.reason.message) || e.reason));
    document.title = "ERR " + ((e.reason && e.reason.message) || e.reason);
  });
  drawBoard();
  resize();
  resetAll();
  if (BOT) setInterval(botTick, 250);
  requestAnimationFrame(frame);
  window.__cut = function (id) { cut = { hero: id, t0: performance.now(), dur: 900 }; };
  window.__state = function () {
    return { mode: mode, phase: G && G.phase, wave: G && G.wave, busy: busy };
  };
})();
