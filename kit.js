/* コマあそび 共通の部品（画面・音・演出・入力） */
(function (root) {
  "use strict";
  var W = 1200,
    H = 800,
    TAU = 6.2832;
  var FONT =
    '"Hiragino Maru Gothic ProN","Zen Maru Gothic","Yu Gothic UI",sans-serif';

  function init(V, bg) {
    var cv = document.getElementById("cv"),
      ctx = cv.getContext("2d"),
      elHint = document.getElementById("hint");
    var K = {
      W: W,
      H: H,
      TAU: TAU,
      FONT: FONT,
      cv: cv,
      ctx: ctx,
      shake: 0,
      speed: 1,
    };
    var scale = 1,
      offX = 0,
      offY = 0,
      dpr = 1,
      parts = [],
      nums = [],
      banner = null,
      flashes = [],
      ac = null;

    /* 古い版が残っていたら読み直す */
    if (location.protocol.indexOf("http") === 0)
      fetch("version.txt?" + Date.now(), { cache: "no-store" })
        .then(function (r) {
          return r.text();
        })
        .then(function (t) {
          t = t.trim();
          if (t && t !== V && !/[?&]r=/.test(location.search))
            location.replace(location.pathname + "?r=" + t);
        })
        .catch(function () {});

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var w = window.innerWidth,
        h = window.innerHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      scale = Math.min(w / W, h / H);
      offX = (w - W * scale) / 2;
      offY = (h - H * scale) / 2;
    }
    window.addEventListener("resize", resize);
    resize();

    /* ---------- 音 ---------- */
    K.audio = function () {
      if (!ac) {
        try {
          ac = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {}
      }
      if (ac && ac.state === "suspended") ac.resume();
    };
    K.beep = function (f, d, type, vol, slide, delay) {
      if (!ac || K.mute) return;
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
    };
    K.noise = function (d, vol) {
      if (!ac || K.mute) return;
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
      s.start();
    };
    K.tune = function (list, d, type, vol, gap) {
      list.forEach(function (f, i) {
        K.beep(f, d, type, vol, 0, i * gap);
      });
    };

    /* ---------- 演出 ---------- */
    K.hint = function (t) {
      if (elHint && elHint.textContent !== t) elHint.textContent = t;
    };
    K.say = function (text, sub, ms) {
      banner = {
        text: text,
        sub: sub || "",
        t0: performance.now(),
        dur: ms ? ms / K.speed : Infinity,
      };
    };
    K.unsay = function () {
      banner = null;
    };
    K.burst = function (x, y, cols, n, sp, grav) {
      if (K.mute) return;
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
    };
    K.num = function (x, y, text, col) {
      if (K.mute) return;
      nums.push({ x: x, y: y, text: text, col: col, t0: performance.now() });
    };
    K.flash = function (rgb, a) {
      flashes.push({ rgb: rgb, a: a });
    };
    K.clearFx = function () {
      parts = [];
      nums = [];
      flashes = [];
      banner = null;
      K.shake = 0;
    };
    K.rr = function (c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    };
    K.text = function (t, x, y, size, col, line, weight) {
      ctx.font = (weight || "900") + " " + size + "px " + FONT;
      ctx.lineJoin = "round";
      if (line) {
        ctx.lineWidth = line;
        ctx.strokeStyle = "#1b1230";
        ctx.strokeText(t, x, y);
      }
      ctx.fillStyle = col;
      ctx.fillText(t, x, y);
    };

    /* 1こまの最初に呼ぶ：ぬりつぶして座標を合わせる */
    K.begin = function () {
      K.shake *= 0.86;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = bg || "#0d0818";
      ctx.fillRect(0, 0, cv.width, cv.height);
      var sx = (Math.random() - 0.5) * K.shake,
        sy = (Math.random() - 0.5) * K.shake;
      ctx.setTransform(
        scale * dpr,
        0,
        0,
        scale * dpr,
        (offX + sx * scale) * dpr,
        (offY + sy * scale) * dpr,
      );
    };
    /* 1こまの最後に呼ぶ：火花・数字・光・帯 */
    K.end = function (now, dt) {
      var i;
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
          nt = (now - n.t0) / (1000 / K.speed);
        if (nt > 1) {
          nums.splice(i, 1);
          continue;
        }
        var sc = 1 + 0.7 * Math.max(0, 1 - nt * 5);
        ctx.globalAlpha = nt > 0.7 ? (1 - nt) / 0.3 : 1;
        K.text(n.text, n.x, n.y - nt * 60, Math.round(46 * sc), n.col, 9);
      }
      ctx.globalAlpha = 1;
      for (i = flashes.length - 1; i >= 0; i--) {
        var f = flashes[i];
        f.a *= 0.87;
        if (f.a < 0.02) {
          flashes.splice(i, 1);
          continue;
        }
        ctx.fillStyle = "rgba(" + f.rgb + "," + f.a + ")";
        ctx.fillRect(0, 0, W, H);
      }
      if (banner) {
        var t = now - banner.t0,
          a = Math.min(1, t / 160);
        if (t > banner.dur) banner = null;
        else {
          if (banner.dur - t < 220) a = (banner.dur - t) / 220;
          var pop = 1 + 0.25 * Math.max(0, 1 - t / 240);
          ctx.save();
          ctx.globalAlpha = a;
          ctx.fillStyle = "rgba(10,5,25,.72)";
          ctx.fillRect(0, 300, W, 210);
          ctx.fillStyle = "#ffd23f";
          ctx.fillRect(0, 300, W, 6);
          ctx.fillRect(0, 504, W, 6);
          ctx.translate(W / 2, 385);
          ctx.scale(pop, pop);
          K.text(banner.text, 0, 0, 84, "#fff", 16);
          K.text(banner.sub, 0, 78, 30, "#ffe9a0", 0, "bold");
          ctx.restore();
        }
      }
    };

    /* ---------- 入力（指・コマ・マウス） ---------- */
    K.input = function (h) {
      function toWorld(t) {
        return { x: (t.clientX - offX) / scale, y: (t.clientY - offY) / scale };
      }
      function each(e, f) {
        e.preventDefault();
        for (var i = 0; i < e.changedTouches.length; i++)
          f(e.changedTouches[i]);
      }
      var opt = { passive: false };
      cv.addEventListener(
        "touchstart",
        function (e) {
          K.audio();
          each(e, function (t) {
            h.down(t.identifier, toWorld(t));
          });
        },
        opt,
      );
      cv.addEventListener(
        "touchmove",
        function (e) {
          each(e, function (t) {
            h.move(t.identifier, toWorld(t));
          });
        },
        opt,
      );
      function end(e) {
        each(e, function (t) {
          h.up(t.identifier);
        });
      }
      cv.addEventListener("touchend", end, opt);
      cv.addEventListener("touchcancel", end, opt);
      var md = false;
      cv.addEventListener("mousedown", function (e) {
        md = true;
        K.audio();
        h.down("m", toWorld(e));
      });
      window.addEventListener("mousemove", function (e) {
        if (md) h.move("m", toWorld(e));
      });
      window.addEventListener("mouseup", function () {
        if (md) {
          md = false;
          h.up("m");
        }
      });
      document.addEventListener("gesturestart", function (e) {
        e.preventDefault();
      });
      document.addEventListener("contextmenu", function (e) {
        e.preventDefault();
      });
    };

    window.addEventListener("error", function (e) {
      K.hint("エラー: " + e.message);
      document.title = "ERR " + e.message;
    });
    return K;
  }
  root.Kit = { init: init };
})(window);
