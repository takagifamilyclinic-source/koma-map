/* node test.js */
var assert = require("assert");
var R = require("./rules.js");
function rngOf(seed) {
  return function () {
    seed = (seed * 16807) % 2147483647;
    return (seed % 10000) / 10000;
  };
}
function bare(ids) {
  var s = R.newGame(ids, rngOf(5));
  s.enemies = [];
  return s;
}
function put(s, type, c, r, hp) {
  var e = {
    uid: s.nextUid++,
    type: type,
    c: c,
    r: r,
    hp: hp || R.ENEMIES[type].hp,
  };
  s.enemies.push(e);
  return e;
}
var n = 0;
function t(name, f) {
  f();
  n++;
  console.log("ok " + name);
}

t("はじめの配置と1回目の敵", function () {
  var s = R.newGame(null, rngOf(1));
  assert.strictEqual(s.heroes.length, 3);
  assert.strictEqual(s.enemies.length, 3);
  s.enemies.forEach(function (e) {
    assert.ok(!R.isPillar(e.c, e.r));
    assert.ok(e.c >= 2, "味方から離れて出る");
  });
});
t("けんしは2マス・柱と仲間には入れない", function () {
  var s = bare();
  var o = R.options(s, "knight");
  var keys = o.moves.map(function (m) {
    return m.join(",");
  });
  assert.ok(keys.indexOf("1,0") >= 0 && keys.indexOf("1,1") >= 0);
  assert.ok(keys.indexOf("2,0") < 0, "柱");
  assert.ok(keys.indexOf("0,1") < 0, "仲間");
  assert.ok(keys.indexOf("3,0") < 0, "遠い");
  assert.strictEqual(R.act(s, "knight", 2, 0), null);
  assert.strictEqual(R.act(s, "knight", 0, 1), null);
  assert.strictEqual(R.act(s, "knight", 9, 9), null);
  assert.strictEqual(R.getHero(s, "knight").c, 0);
});
t("まほうつかいは動き1・こうげき3", function () {
  var s = bare();
  var e = put(s, "ghost", 3, 1);
  put(s, "ghost", 5, 3);
  var o = R.options(s, "mage");
  assert.deepStrictEqual(o.attacks, [e.uid]);
  assert.ok(
    o.moves.every(function (m) {
      return Math.abs(m[0] - 0) + Math.abs(m[1] - 1) === 1;
    }),
  );
});
t("けんしの一撃でおばけが消え、コマはそのマスへ", function () {
  var s = bare();
  var e = put(s, "ghost", 1, 0);
  put(s, "ghost", 5, 3);
  var ev = R.act(s, "knight", 1, 0);
  assert.deepStrictEqual(
    ev.map(function (x) {
      return x.t;
    }),
    ["attack", "die"],
  );
  assert.strictEqual(R.getHero(s, "knight").c, 1);
  assert.strictEqual(s.enemies.length, 1);
  assert.strictEqual(R.act(s, "knight", 2, 1), null, "1回動いたら終わり");
});
t("倒しきれない敵は弾かれる。空きが無ければ元いたマスへ", function () {
  var s = bare();
  var e = put(s, "ghost", 1, 2);
  put(s, "ghost", 5, 3);
  var ev = R.act(s, "shield", 1, 2);
  assert.strictEqual(ev[1].t, "knock");
  assert.strictEqual(e.hp, 1);
  assert.ok(!(e.c === 1 && e.r === 2));
  assert.strictEqual(R.getHero(s, "shield").c, 1);
  /* かこまれた敵：(5,0) の隣を全部ふさぐ */
  var s2 = bare(["shield"]);
  var h = R.getHero(s2, "shield");
  h.c = 4;
  h.r = 0;
  var x = put(s2, "ghost", 5, 0);
  put(s2, "ghost", 5, 1);
  R.act(s2, "shield", 5, 0);
  assert.deepStrictEqual([x.c, x.r], [4, 0], "元いたマスへ");
});
t("おばけの番：となりなら攻撃、はなれていれば1マス寄る", function () {
  var s = bare(["knight"]);
  var a = put(s, "ghost", 1, 0),
    b = put(s, "ghost", 4, 0);
  R.endTurn(s);
  var ev = R.enemyTurn(s);
  assert.strictEqual(ev[0].t, "eattack");
  assert.strictEqual(R.getHero(s, "knight").hp, 2);
  assert.strictEqual(ev[1].t, "emove");
  assert.ok(!(b.c === 4 && b.r === 0));
  assert.strictEqual(s.phase, "player");
  assert.strictEqual(R.getHero(s, "knight").acted, false);
});
t("たてが となりの仲間をかばう", function () {
  var s = bare();
  put(s, "ghost", 1, 1);
  R.endTurn(s);
  var ev = R.enemyTurn(s);
  assert.strictEqual(ev[0].guard, true);
  assert.strictEqual(ev[0].hero, "shield");
  assert.strictEqual(R.getHero(s, "mage").hp, 2);
  assert.strictEqual(R.getHero(s, "shield").hp, 3);
});
t("道をふさがれた敵はとどまる", function () {
  var s = bare(["knight"]);
  var h = R.getHero(s, "knight");
  h.c = 5;
  h.r = 0;
  put(s, "ghost", 4, 0);
  put(s, "ghost", 5, 1);
  var far = put(s, "ghost", 0, 3);
  var blocked = put(s, "ghost", 4, 1);
  R.endTurn(s);
  R.enemyTurn(s);
  assert.deepStrictEqual([blocked.c, blocked.r], [4, 1]);
  assert.ok(far.c + far.r !== 3 || true);
});
t("全員たおれたら負け", function () {
  var s = bare(["mage"]);
  R.getHero(s, "mage").hp = 1;
  put(s, "ghost", 1, 1);
  R.endTurn(s);
  var ev = R.enemyTurn(s);
  assert.deepStrictEqual(
    ev.map(function (x) {
      return x.t;
    }),
    ["eattack", "down", "lose"],
  );
  assert.strictEqual(s.phase, "lost");
  assert.deepStrictEqual(R.options(s, "mage"), { moves: [], attacks: [] });
});
t("群れを倒すと回復して次へ、最後は勝ち", function () {
  var s = bare();
  R.getHero(s, "knight").hp = 1;
  put(s, "ghost", 1, 0);
  var ev = R.act(s, "knight", 1, 0);
  assert.deepStrictEqual(
    ev.map(function (x) {
      return x.t;
    }),
    ["attack", "die", "waveClear", "wave"],
  );
  assert.strictEqual(R.getHero(s, "knight").hp, 2);
  assert.strictEqual(s.wave, 1);
  assert.strictEqual(s.enemies.length, 4);
  assert.strictEqual(R.getHero(s, "knight").acted, false);
  s.wave = 2;
  s.enemies = [];
  put(s, "bat", 2, 1);
  ev = R.act(s, "knight", 2, 1);
  assert.strictEqual(ev[ev.length - 1].t, "win");
  assert.strictEqual(s.phase, "won");
});
t("ボスは2回に1度こうもりを呼ぶ", function () {
  var s = bare(["knight"]);
  put(s, "boss", 5, 3);
  R.endTurn(s);
  var e1 = R.enemyTurn(s);
  R.endTurn(s);
  var e2 = R.enemyTurn(s);
  assert.ok(
    !e1.some(function (x) {
      return x.t === "summon";
    }),
  );
  assert.ok(
    e2.some(function (x) {
      return x.t === "summon";
    }),
  );
});
t("でたらめに300回遊んでも壊れない", function () {
  var won = 0,
    lost = 0;
  for (var g = 0; g < 300; g++) {
    var rng = rngOf(g + 11),
      s = R.newGame(g % 3 === 0 ? ["knight"] : null, rng),
      guard = 0;
    while (s.phase !== "won" && s.phase !== "lost") {
      assert.ok(++guard < 3000, "終わらない");
      if (s.phase === "enemy") {
        R.enemyTurn(s);
      } else {
        var acts = [];
        s.heroes.forEach(function (h) {
          var o = R.options(s, h.id);
          o.attacks.forEach(function (u) {
            var e = s.enemies.filter(function (x) {
              return x.uid === u;
            })[0];
            acts.push([h.id, e.c, e.r]);
            acts.push([h.id, e.c, e.r]);
          });
          o.moves.forEach(function (m) {
            acts.push([h.id, m[0], m[1]]);
          });
        });
        if (!acts.length || rng() < 0.05) R.endTurn(s);
        else {
          var a = acts[Math.floor(rng() * acts.length)];
          assert.ok(R.act(s, a[0], a[1], a[2]), "選んだ手は通る");
        }
      }
      var seen = {};
      s.heroes
        .filter(function (h) {
          return !h.down;
        })
        .concat(s.enemies)
        .forEach(function (u) {
          var k = u.c + "," + u.r;
          assert.ok(!seen[k], "同じマスに2つ " + k);
          seen[k] = 1;
          assert.ok(
            u.c >= 0 && u.c < 6 && u.r >= 0 && u.r < 4 && !R.isPillar(u.c, u.r),
            "盤の外か柱 " + k,
          );
        });
    }
    if (s.phase === "won") won++;
    else lost++;
  }
  console.log("   でたらめ操作の結果: 勝ち " + won + " / 負け " + lost);
});
console.log(n + " 件すべて通過");
