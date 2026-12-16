// Pure game rules: board, capsules, matching, gravity. No DOM here.
(function (root) {
  "use strict";

  const W = 8;
  const H = 16;
  const OPP = { left: "right", right: "left", up: "down", down: "up" };
  const DIR = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

  // ---- Capsule ------------------------------------------------------------
  // A capsule has two halves, a and b (color indexes). (x, y) is the
  // bottom-left cell; dir 0..3 decides where each half sits.
  function capsuleCells(c) {
    const { x, y, dir, a, b } = c;
    switch (dir) {
      case 0: return [{ x, y, color: a, link: "right" }, { x: x + 1, y, color: b, link: "left" }];
      case 1: return [{ x, y, color: a, link: "up" },    { x, y: y - 1, color: b, link: "down" }];
      case 2: return [{ x, y, color: b, link: "right" }, { x: x + 1, y, color: a, link: "left" }];
      case 3: return [{ x, y, color: b, link: "up" },    { x, y: y - 1, color: a, link: "down" }];
    }
  }

  function randomCapsule(rng, nColors) {
    return {
      x: 3, y: 0, dir: 0,
      a: Math.floor(rng() * nColors),
      b: Math.floor(rng() * nColors),
    };
  }

  // ---- Board --------------------------------------------------------------
  class Board {
    constructor(rng = Math.random, nColors = 3) {
      this.w = W;
      this.h = H;
      this.rng = rng;
      this.nColors = nColors;
      this.reset();
    }

    reset() {
      this.grid = Array.from({ length: H }, () => Array(W).fill(null));
    }

    inside(x, y) { return x >= 0 && x < W && y >= 0 && y < H; }
    get(x, y) { return this.inside(x, y) ? this.grid[y][x] : null; }

    // Cells above the top are treated as free so capsules can rotate there.
    isFree(x, y) {
      if (x < 0 || x >= W || y >= H) return false;
      if (y < 0) return true;
      return this.grid[y][x] === null;
    }

    fits(c) { return capsuleCells(c).every(p => this.isFree(p.x, p.y)); }

    tryMove(c, dx, dy) {
      const n = { ...c, x: c.x + dx, y: c.y + dy };
      return this.fits(n) ? n : null;
    }

    // delta: +1 = counter-clockwise, -1 = clockwise. Kicks left off walls.
    tryRotate(c, delta) {
      const n = { ...c, dir: (c.dir + delta + 4) % 4 };
      if (this.fits(n)) return n;
      const kicked = { ...n, x: n.x - 1 };
      if (this.fits(kicked)) return kicked;
      return null;
    }

    // Returns false if any part landed above the board (top-out).
    lock(c) {
      let ok = true;
      for (const p of capsuleCells(c)) {
        if (p.y < 0) { ok = false; continue; }
        this.grid[p.y][p.x] = { type: "pill", color: p.color, link: p.link };
      }
      // A half that ended up above the board leaves its partner single.
      if (!ok) {
        for (const p of capsuleCells(c)) {
          if (p.y >= 0) this.grid[p.y][p.x].link = null;
        }
      }
      return ok;
    }

    virusCount() {
      let n = 0;
      for (const row of this.grid) for (const c of row) if (c && c.type === "virus") n++;
      return n;
    }

    // Classic-style germ count: 4 per level + 4, capped. They fill the lower rows.
    // count: optional number of mushrooms (from CFG.mushroomsPerGrove); default (level+1)*4.
    fillViruses(level, count) {
      this.reset();
      count = Math.min(count == null ? (level + 1) * 4 : count, 84);
      const topRow = level >= 19 ? 3 : level >= 15 ? 4 : 6; // higher levels fill more
      let placed = 0, guard = 0;
      while (placed < count && guard++ < 10000) {
        const x = Math.floor(this.rng() * W);
        const y = topRow + Math.floor(this.rng() * (H - topRow));
        if (this.grid[y][x]) continue;
        const color = this.pickVirusColor(x, y, placed % this.nColors);
        if (color < 0) continue;
        this.grid[y][x] = { type: "virus", color };
        placed++;
      }
      return placed;
    }

    // Avoid placing a germ that already makes a line of 3 with neighbours 2 away.
    pickVirusColor(x, y, preferred) {
      for (let i = 0; i < this.nColors; i++) {
        const color = (preferred + i) % this.nColors;
        let bad = false;
        for (const [dx, dy] of Object.values(DIR)) {
          const n = this.get(x + dx * 2, y + dy * 2);
          if (n && n.color === color) { bad = true; break; }
        }
        if (!bad) return color;
      }
      return -1;
    }

    // Every cell in a horizontal or vertical run of 4+ of one color.
    findMatches() {
      const hits = new Map();
      const scan = (cells) => {
        let run = [];
        const flush = () => {
          if (run.length >= 4) for (const [x, y] of run) hits.set(y * W + x, { x, y });
          run = [];
        };
        for (const [x, y] of cells) {
          const c = this.grid[y][x];
          if (c && run.length && this.grid[run[0][1]][run[0][0]].color === c.color) run.push([x, y]);
          else { flush(); if (c) run.push([x, y]); }
        }
        flush();
      };
      for (let y = 0; y < H; y++) scan(Array.from({ length: W }, (_, x) => [x, y]));
      for (let x = 0; x < W; x++) scan(Array.from({ length: H }, (_, y) => [x, y]));
      return [...hits.values()];
    }

    // Removes cells; partners of removed pill halves become single halves.
    clear(cells) {
      const gone = new Set(cells.map(p => p.y * W + p.x));
      let viruses = 0;
      for (const { x, y } of cells) {
        const c = this.grid[y][x];
        if (!c) continue;
        if (c.type === "virus") viruses++;
        if (c.link) {
          const [dx, dy] = DIR[c.link];
          const px = x + dx, py = y + dy;
          const partner = this.get(px, py);
          if (partner && partner.link === OPP[c.link] && !gone.has(py * W + px)) partner.link = null;
        }
      }
      for (const { x, y } of cells) this.grid[y][x] = null;
      return { viruses, total: cells.length };
    }

    // Drops every unsupported pill piece by one row. Returns true if anything moved.
    gravityStep() {
      let moved = false;
      const g = this.grid;
      for (let y = H - 2; y >= 0; y--) {
        for (let x = 0; x < W; x++) {
          const c = g[y][x];
          if (!c || c.type !== "pill") continue;
          if (c.link === "right") {
            if (!g[y + 1][x] && !g[y + 1][x + 1]) {
              g[y + 1][x] = c; g[y + 1][x + 1] = g[y][x + 1];
              g[y][x] = null; g[y][x + 1] = null;
              moved = true;
            }
            x++; // right half handled together
          } else if (c.link === "up") {
            if (!g[y + 1][x]) {
              g[y + 1][x] = c; g[y][x] = g[y - 1][x]; g[y - 1][x] = null;
              moved = true;
            }
          } else if (c.link === null) {
            if (!g[y + 1][x]) { g[y + 1][x] = c; g[y][x] = null; moved = true; }
          }
          // "left" and "down" halves are moved with their partner.
        }
      }
      return moved;
    }
  }

  const api = { Board, capsuleCells, randomCapsule, W, H };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SalsaLogic = api;
})(this);
