/* ひかりの へや：ルールだけ（画面なし） */
(function (root) {
  "use strict";
  var COLS = 6,
    ROWS = 4;
  var DIR = { ">": [1, 0], "<": [-1, 0], "^": [0, -1], v: [0, 1] };
  /* 記号  . 空き  # かべ  * ほうせき  / と N ははじめからある鏡（N は ＼ の向き）
     T プリズム（3つに分ける）  > < ^ v ひかりの出口
     n = 使える鏡の数   sol = 答えの1つ [列, 行, 向き] */
  var LEVELS = [
    {
      rows: ["..#v..", ".*....", "#.....", "......"],
      n: 1,
      sol: [[3, 1, "/"]],
    },
    {
      rows: ["..*..#", "..*...", ".#....", ">....."],
      n: 1,
      sol: [[2, 3, "/"]],
    },
    {
      rows: ["...#..", ".**...", "..#...", ">...#."],
      n: 2,
      sol: [
        [3, 1, "N"],
        [3, 3, "/"],
      ],
    },
    {
      rows: ["......", "*#*...", ">./...", "#....."],
      n: 2,
      sol: [
        [0, 0, "/"],
        [2, 0, "N"],
      ],
    },
    {
      rows: ["*.#v..", "#..*..", "..*/..", "......"],
      n: 2,
      sol: [
        [1, 0, "N"],
        [1, 2, "N"],
      ],
    },
    {
      rows: ["....##", "#..*..", ".*....", "*..^.."],
      n: 3,
      sol: [
        [1, 0, "/"],
        [3, 0, "N"],
        [1, 3, "/"],
      ],
    },
    {
      rows: ["*.#...", "..#.**", "...T.<", "......"],
      n: 2,
      sol: [
        [3, 1, "/"],
        [0, 2, "N"],
      ],
    },
    {
      rows: ["....**", "../..*", "...T.<", "#.*..#"],
      n: 3,
      sol: [
        [3, 0, "/"],
        [2, 2, "N"],
        [3, 3, "/"],
      ],
    },
  ];

  function parse(lv) {
    var g = { cells: [], src: null, gems: [], n: lv.n, sol: lv.sol || [] };
    for (var r = 0; r < ROWS; r++)
      for (var c = 0; c < COLS; c++) {
        var ch = lv.rows[r].charAt(c);
        g.cells[r * COLS + c] = ch;
        if (DIR[ch]) g.src = { c: c, r: r, d: DIR[ch] };
        if (ch === "*") g.gems.push([c, r]);
      }
    return g;
  }
  function cell(g, c, r) {
    return g.cells[r * COLS + c];
  }
  function canPlace(g, c, r) {
    return c >= 0 && c < COLS && r >= 0 && r < ROWS && cell(g, c, r) === ".";
  }
  function bounce(kind, d) {
    return kind === "/" ? [-d[1], -d[0]] : [d[1], d[0]];
  }
  /* mirrors: [{c, r, k: "/" か "N"}]
     返り値 segs: [{a:[c,r], b:[c,r], end: "out"|"wall"|undefined}], lit: {"c,r":1}, count */
  function trace(g, mirrors) {
    var segs = [],
      lit = {},
      seen = {},
      count = 0,
      stack = [{ c: g.src.c, r: g.src.r, d: g.src.d }];
    while (stack.length) {
      var b = stack.pop(),
        c = b.c,
        r = b.r,
        d = b.d;
      for (;;) {
        var nc = c + d[0],
          nr = r + d[1];
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) {
          segs.push({ a: [c, r], b: [nc, nr], end: "out" });
          break;
        }
        var ch = cell(g, nc, nr);
        if (ch === "#" || DIR[ch]) {
          segs.push({ a: [c, r], b: [nc, nr], end: "wall" });
          break;
        }
        var key = nc + "," + nr + "," + d[0] + "," + d[1];
        if (seen[key]) break;
        seen[key] = 1;
        segs.push({ a: [c, r], b: [nc, nr] });
        c = nc;
        r = nr;
        if (ch === "*" && !lit[c + "," + r]) {
          lit[c + "," + r] = 1;
          count++;
        }
        var kind = ch === "/" || ch === "N" ? ch : null;
        if (!kind)
          for (var i = 0; i < mirrors.length; i++)
            if (mirrors[i].c === c && mirrors[i].r === r) kind = mirrors[i].k;
        if (kind) d = bounce(kind, d);
        else if (ch === "T") {
          stack.push({ c: c, r: r, d: [-d[1], -d[0]] });
          stack.push({ c: c, r: r, d: [d[1], d[0]] });
        }
      }
    }
    return { segs: segs, lit: lit, count: count };
  }
  function solved(g, mirrors) {
    return trace(g, mirrors).count === g.gems.length;
  }
  /* k 枚ちょうどで解ける置き方をすべて数える（確認用） */
  function solutions(g, k) {
    var free = [],
      out = [],
      c,
      r;
    for (r = 0; r < ROWS; r++)
      for (c = 0; c < COLS; c++) if (canPlace(g, c, r)) free.push([c, r]);
    function rec(start, ms) {
      if (ms.length === k) {
        if (solved(g, ms))
          out.push(
            ms.map(function (m) {
              return [m.c, m.r, m.k];
            }),
          );
        return;
      }
      for (var i = start; i < free.length; i++)
        ["/", "N"].forEach(function (kk) {
          rec(i + 1, ms.concat([{ c: free[i][0], r: free[i][1], k: kk }]));
        });
    }
    rec(0, []);
    return out;
  }

  var api = {
    COLS: COLS,
    ROWS: ROWS,
    DIR: DIR,
    LEVELS: LEVELS,
    parse: parse,
    cell: cell,
    canPlace: canPlace,
    trace: trace,
    solved: solved,
    solutions: solutions,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Hikari = api;
})(typeof window !== "undefined" ? window : this);
