/* おばけ屋敷の戦い：ルールだけ（画面なし） */
(function (root) {
  "use strict";
  var COLS = 6,
    ROWS = 4;
  var HEROES = {
    knight: {
      name: "けんし",
      hp: 3,
      move: 2,
      reach: 2,
      atk: 3,
      color: "#ff5a4d",
      start: [0, 0],
    },
    mage: {
      name: "まほうつかい",
      hp: 2,
      move: 1,
      reach: 3,
      atk: 2,
      color: "#4da3ff",
      start: [0, 1],
    },
    shield: {
      name: "たて",
      hp: 4,
      move: 2,
      reach: 2,
      atk: 1,
      color: "#5fdc7a",
      start: [0, 2],
    },
  };
  var ENEMIES = {
    ghost: { name: "おばけ", hp: 2, move: 1, dmg: 1 },
    bat: { name: "こうもり", hp: 1, move: 2, dmg: 1 },
    boss: { name: "大おばけ", hp: 8, move: 1, dmg: 2 },
  };
  var PILLARS = [
    [3, 2],
    [2, 0],
  ];
  var WAVES = [
    ["ghost", "ghost", "ghost"],
    ["ghost", "ghost", "bat", "bat"],
    ["boss", "bat"],
  ];
  var DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  function dist(a, b) {
    return Math.abs(a.c - b.c) + Math.abs(a.r - b.r);
  }
  function inside(c, r) {
    return c >= 0 && c < COLS && r >= 0 && r < ROWS;
  }
  function isPillar(c, r) {
    for (var i = 0; i < PILLARS.length; i++)
      if (PILLARS[i][0] === c && PILLARS[i][1] === r) return true;
    return false;
  }
  function heroAt(s, c, r) {
    for (var i = 0; i < s.heroes.length; i++) {
      var h = s.heroes[i];
      if (!h.down && h.c === c && h.r === r) return h;
    }
    return null;
  }
  function enemyAt(s, c, r) {
    for (var i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      if (e.c === c && e.r === r) return e;
    }
    return null;
  }
  function isFree(s, c, r) {
    return (
      inside(c, r) && !isPillar(c, r) && !heroAt(s, c, r) && !enemyAt(s, c, r)
    );
  }
  function getHero(s, id) {
    for (var i = 0; i < s.heroes.length; i++)
      if (s.heroes[i].id === id) return s.heroes[i];
    return null;
  }
  function living(s) {
    return s.heroes.filter(function (h) {
      return !h.down;
    });
  }

  function spawnWave(s) {
    var types = WAVES[s.wave],
      cells = [],
      c,
      r;
    for (c = 0; c < COLS; c++)
      for (r = 0; r < ROWS; r++) {
        if (!isFree(s, c, r)) continue;
        var near = 99;
        living(s).forEach(function (h) {
          near = Math.min(near, dist(h, { c: c, r: r }));
        });
        cells.push({ c: c, r: r, near: near, k: s.rng() });
      }
    /* 味方から遠いマス・右がわを優先 */
    cells.sort(function (a, b) {
      return b.near + b.c * 0.5 + b.k - (a.near + a.c * 0.5 + a.k);
    });
    var out = [];
    for (var i = 0; i < types.length && i < cells.length; i++) {
      var e = {
        uid: s.nextUid++,
        type: types[i],
        c: cells[i].c,
        r: cells[i].r,
        hp: ENEMIES[types[i]].hp,
      };
      s.enemies.push(e);
      out.push({ uid: e.uid, type: e.type, c: e.c, r: e.r, hp: e.hp });
    }
    return out;
  }

  function newGame(heroIds, rng) {
    var s = {
      heroes: [],
      enemies: [],
      wave: 0,
      phase: "player",
      bossTurns: 0,
      nextUid: 1,
      rng: rng || Math.random,
    };
    (heroIds && heroIds.length
      ? heroIds
      : ["knight", "mage", "shield"]
    ).forEach(function (id) {
      var d = HEROES[id];
      s.heroes.push({
        id: id,
        c: d.start[0],
        r: d.start[1],
        hp: d.hp,
        maxHp: d.hp,
        acted: false,
        down: false,
      });
    });
    s.spawned = spawnWave(s);
    return s;
  }

  function options(s, heroId) {
    var h = getHero(s, heroId),
      out = { moves: [], attacks: [] };
    if (!h || h.down || h.acted || s.phase !== "player") return out;
    var d = HEROES[heroId],
      c,
      r;
    for (c = 0; c < COLS; c++)
      for (r = 0; r < ROWS; r++) {
        var k = dist(h, { c: c, r: r });
        if (k >= 1 && k <= d.move && isFree(s, c, r)) out.moves.push([c, r]);
      }
    s.enemies.forEach(function (e) {
      if (dist(h, e) <= d.reach) out.attacks.push(e.uid);
    });
    return out;
  }

  function afterPlayerAction(s, ev) {
    if (!s.enemies.length) {
      if (s.wave >= WAVES.length - 1) {
        s.phase = "won";
        ev.push({ t: "win" });
        return;
      }
      living(s).forEach(function (h) {
        h.hp = Math.min(h.maxHp, h.hp + 1);
        h.acted = false;
      });
      ev.push({
        t: "waveClear",
        hp: s.heroes.map(function (h) {
          return { id: h.id, hp: h.hp };
        }),
      });
      s.wave++;
      var sp = spawnWave(s);
      ev.push({
        t: "wave",
        n: s.wave,
        boss: s.wave === WAVES.length - 1,
        spawned: sp,
      });
      s.phase = "player";
      return;
    }
    if (
      living(s).every(function (h) {
        return h.acted;
      })
    )
      s.phase = "enemy";
  }

  function act(s, heroId, c, r) {
    var h = getHero(s, heroId);
    if (!h || h.down || h.acted || s.phase !== "player" || !inside(c, r))
      return null;
    var d = HEROES[heroId],
      k = dist(h, { c: c, r: r }),
      ev = [],
      from = { c: h.c, r: h.r };
    var e = enemyAt(s, c, r);
    if (e) {
      if (k > d.reach) return null;
      e.hp -= d.atk;
      ev.push({
        t: "attack",
        hero: heroId,
        uid: e.uid,
        dmg: d.atk,
        hp: Math.max(0, e.hp),
        from: [from.c, from.r],
        to: [c, r],
      });
      if (e.hp <= 0) {
        s.enemies.splice(s.enemies.indexOf(e), 1);
        ev.push({ t: "die", uid: e.uid });
      } else {
        /* 弾く：空いた隣のうち、コマの元いたマスから一番遠いところ。無ければ元いたマス */
        var best = null,
          bd = -1;
        h.c = -9;
        h.r = -9;
        DIRS.forEach(function (dd) {
          var nc = c + dd[0],
            nr = r + dd[1];
          if (!isFree(s, nc, nr) || (nc === from.c && nr === from.r)) return;
          var q = dist(from, { c: nc, r: nr });
          if (q > bd) {
            bd = q;
            best = [nc, nr];
          }
        });
        if (!best) best = [from.c, from.r];
        e.c = best[0];
        e.r = best[1];
        ev.push({ t: "knock", uid: e.uid, to: best });
      }
      h.c = c;
      h.r = r;
    } else {
      if (k < 1 || k > d.move || !isFree(s, c, r)) return null;
      h.c = c;
      h.r = r;
      ev.push({ t: "move", hero: heroId, to: [c, r] });
    }
    h.acted = true;
    afterPlayerAction(s, ev);
    return ev;
  }

  function endTurn(s) {
    if (s.phase === "player") s.phase = "enemy";
  }

  /* 味方のとなりの空きマスへの最短の一歩。道が無ければ null */
  function stepToward(s, e) {
    var seen = {},
      q = [{ c: e.c, r: e.r, first: null }],
      hs = living(s);
    seen[e.c + "," + e.r] = 1;
    while (q.length) {
      var n = q.shift();
      for (var i = 0; i < hs.length; i++)
        if (dist(n, hs[i]) === 1) return n.first;
      for (var j = 0; j < DIRS.length; j++) {
        var nc = n.c + DIRS[j][0],
          nr = n.r + DIRS[j][1],
          key = nc + "," + nr;
        if (seen[key] || !isFree(s, nc, nr)) continue;
        seen[key] = 1;
        q.push({ c: nc, r: nr, first: n.first || [nc, nr] });
      }
    }
    return null;
  }

  function enemyTurn(s) {
    var ev = [];
    if (s.phase !== "enemy") return ev;
    s.enemies.slice().forEach(function (e) {
      var d = ENEMIES[e.type],
        hs = living(s);
      if (!hs.length) return;
      var adj = hs.filter(function (h) {
        return dist(h, e) === 1;
      });
      if (adj.length) {
        adj.sort(function (a, b) {
          return a.hp - b.hp;
        });
        var aimed = adj[0],
          target = aimed,
          guard = false,
          sh = getHero(s, "shield");
        if (aimed.id !== "shield" && sh && !sh.down && dist(sh, aimed) === 1) {
          target = sh;
          guard = true;
        }
        target.hp = Math.max(0, target.hp - d.dmg);
        ev.push({
          t: "eattack",
          uid: e.uid,
          aimed: aimed.id,
          hero: target.id,
          dmg: d.dmg,
          hp: target.hp,
          guard: guard,
        });
        if (target.hp <= 0) {
          target.down = true;
          ev.push({ t: "down", hero: target.id });
        }
      } else {
        for (var i = 0; i < d.move; i++) {
          var st = stepToward(s, e);
          if (!st) break;
          e.c = st[0];
          e.r = st[1];
          ev.push({ t: "emove", uid: e.uid, to: st });
          if (
            living(s).some(function (h) {
              return dist(h, e) === 1;
            })
          )
            break;
        }
      }
      if (e.type === "boss") {
        s.bossTurns++;
        if (s.bossTurns % 2 === 0 && s.enemies.length < 4) {
          for (var j = 0; j < DIRS.length; j++) {
            var nc = e.c + DIRS[j][0],
              nr = e.r + DIRS[j][1];
            if (isFree(s, nc, nr)) {
              var b = {
                uid: s.nextUid++,
                type: "bat",
                c: nc,
                r: nr,
                hp: ENEMIES.bat.hp,
              };
              s.enemies.push(b);
              ev.push({
                t: "summon",
                uid: b.uid,
                type: "bat",
                c: nc,
                r: nr,
                hp: b.hp,
                by: e.uid,
              });
              break;
            }
          }
        }
      }
    });
    if (!living(s).length) {
      s.phase = "lost";
      ev.push({ t: "lose" });
    } else {
      s.phase = "player";
      s.heroes.forEach(function (h) {
        h.acted = false;
      });
    }
    return ev;
  }

  var api = {
    COLS: COLS,
    ROWS: ROWS,
    HEROES: HEROES,
    ENEMIES: ENEMIES,
    PILLARS: PILLARS,
    WAVES: WAVES,
    newGame: newGame,
    options: options,
    act: act,
    endTurn: endTurn,
    enemyTurn: enemyTurn,
    isPillar: isPillar,
    heroAt: heroAt,
    enemyAt: enemyAt,
    getHero: getHero,
    dist: dist,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Rules = api;
})(typeof window !== "undefined" ? window : this);
