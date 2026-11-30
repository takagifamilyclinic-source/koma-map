/* node hikari-test.js ：ひかりの へや の面がちゃんと解けるか */
var R = require("./hikari-rules.js"),
  assert = require("assert"),
  n = 0;
function t(name, f) {
  f();
  n++;
  console.log("ok " + name);
}
t("鏡の向き", function () {
  var g = R.parse({ rows: [">....*", "......", "......", "......"], n: 1 });
  assert.strictEqual(R.trace(g, []).count, 1);
  var up = R.trace(g, [{ c: 2, r: 0, k: "/" }]);
  assert.strictEqual(up.count, 0);
  assert.strictEqual(up.segs[up.segs.length - 1].end, "out");
  var down = R.trace(g, [{ c: 2, r: 0, k: "N" }]);
  assert.deepStrictEqual(down.segs[down.segs.length - 1].b, [2, 4]);
});
t("かべで止まる", function () {
  var g = R.parse({ rows: [">.#..*", "......", "......", "......"], n: 1 });
  var tr = R.trace(g, []);
  assert.strictEqual(tr.count, 0);
  assert.strictEqual(tr.segs[tr.segs.length - 1].end, "wall");
});
t("プリズムは3つに分ける", function () {
  var g = R.parse({ rows: ["..*...", ">.T..*", "..*...", "......"], n: 0 });
  assert.strictEqual(R.trace(g, []).count, 3);
});
t("鏡のあいだを回り続けても止まる", function () {
  var g = R.parse({ rows: [">./...", "......", "......", "......"], n: 3 });
  R.trace(g, [
    { c: 1, r: 0, k: "N" },
    { c: 1, r: 1, k: "/" },
    { c: 2, r: 1, k: "N" },
  ]);
});
R.LEVELS.forEach(function (lv, i) {
  t("面" + (i + 1) + "：決めた数でだけ解ける・答えが正しい", function () {
    var g = R.parse(lv);
    assert.ok(g.src, "出口がある");
    assert.strictEqual(lv.rows.length, 4);
    lv.rows.forEach(function (row) {
      assert.strictEqual(row.length, 6);
    });
    for (var k = 0; k < lv.n; k++)
      assert.strictEqual(R.solutions(g, k).length, 0, k + "枚で解けてしまう");
    assert.ok(R.solutions(g, lv.n).length >= 1);
    assert.strictEqual(lv.sol.length, lv.n);
    assert.ok(
      R.solved(
        g,
        lv.sol.map(function (m) {
          assert.ok(R.canPlace(g, m[0], m[1]));
          return { c: m[0], r: m[1], k: m[2] };
        }),
      ),
    );
  });
});
console.log(n + " 件すべて通過");
