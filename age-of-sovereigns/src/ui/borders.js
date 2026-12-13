// Province borders as smooth lines: every boundary between two provinces (and between land and sea)
// is traced along the raster cell edges once per world, chained into polylines and rounded off by
// corner cutting, so borders stay crisp and free of stair-steps at any zoom. Pure presentation.

// Returns Map key -> { a, b, path: Path2D|null, pts: [[x,y],...][] } where a < b, b = -1 for the coast.
export function buildBorders(geo) {
  const { w, h, cells } = geo;
  const segs = new Map(); // pair key -> array of [x1,y1,x2,y2]
  const key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  const add = (a, b, x1, y1, x2, y2) => {
    if (a === b) return;
    const k = b < 0 ? `${a},-1` : a < 0 ? `${b},-1` : key(a, b);
    let s = segs.get(k); if (!s) segs.set(k, s = []);
    s.push(x1, y1, x2, y2);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = cells[y * w + x];
    if (x < w - 1) { const q = cells[y * w + x + 1]; if (p !== q && (p >= 0 || q >= 0) && !(p < 0 && q < 0)) add(p, q, x + 1, y, x + 1, y + 1); }
    if (y < h - 1) { const q = cells[(y + 1) * w + x]; if (p !== q && (p >= 0 || q >= 0)) add(p, q, x, y + 1, x + 1, y + 1); }
  }
  const out = new Map();
  for (const [k, s] of segs) {
    // chain unit segments into polylines
    const adj = new Map(), n = s.length / 4, used = new Uint8Array(n);
    const pk = (x, y) => y * (w + 1) + x;
    for (let i = 0; i < n; i++) for (const e of [0, 2]) {
      const id = pk(s[i * 4 + e], s[i * 4 + e + 1]);
      let l = adj.get(id); if (!l) adj.set(id, l = []); l.push(i);
    }
    const lines = [];
    const walk = (i, fromEnd) => {
      const pts = [];
      let cur = i, ex = fromEnd ? 2 : 0;
      pts.push([s[cur * 4 + ex], s[cur * 4 + ex + 1]]);
      for (;;) {
        used[cur] = 1;
        const ox = s[cur * 4 + (2 - ex)], oy = s[cur * 4 + (2 - ex) + 1];
        pts.push([ox, oy]);
        const nxt = (adj.get(pk(ox, oy)) || []).find(j => !used[j]);
        if (nxt == null) break;
        cur = nxt; ex = s[nxt * 4] === ox && s[nxt * 4 + 1] === oy ? 0 : 2;
      }
      return pts;
    };
    // start at loose ends first, then close the remaining loops
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      const end0 = (adj.get(pk(s[i * 4], s[i * 4 + 1])) || []).length === 1, end1 = (adj.get(pk(s[i * 4 + 2], s[i * 4 + 3])) || []).length === 1;
      if (end0 || end1) lines.push(walk(i, !end0));
    }
    for (let i = 0; i < n; i++) if (!used[i]) lines.push(walk(i, false));
    const smooth = lines.map(l => chaikin(simplify(destair(l)), 2));
    const [a, b] = k.split(',').map(Number);
    out.set(k, { a, b, lines: smooth, path: null });
  }
  return out;
}

// MAP-HD: cut every stair-step through the middle of its unit edges, so a run of steps becomes a
// straight diagonal before the rounding (else it keeps a ripple one cell wide); the ends stay put,
// where the line meets the other borders at a junction
function destair(pts) {
  if (pts.length < 3) return pts;
  const closed = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
  const mid = [];
  for (let i = 0; i < pts.length - 1; i++) mid.push([(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]);
  if (closed) { mid.push(mid[0]); return mid; }
  return [pts[0], ...mid, pts[pts.length - 1]];
}

// drop the middle points of straight runs, keep the corners
function simplify(pts) {
  if (pts.length < 3) return pts;
  const o = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = o[o.length - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1];
    if (Math.abs((bx - ax) * (cy - by) - (by - ay) * (cx - bx)) > 1e-9) o.push(pts[i]);
  }
  o.push(pts[pts.length - 1]);
  return o;
}

function chaikin(pts, iter) {
  const closed = pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
  let p = pts;
  for (let k = 0; k < iter; k++) {
    if (p.length < 3) return p;
    const o = closed ? [] : [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1];
      o.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    if (closed) o.push(o[0]); else o.push(p[p.length - 1]);
    p = o;
  }
  return p;
}

export function borderPath(e) {
  if (e.path) return e.path;
  const P = new Path2D();
  for (const l of e.lines) { P.moveTo(l[0][0], l[0][1]); for (let i = 1; i < l.length; i++) P.lineTo(l[i][0], l[i][1]); }
  e.path = P;
  return P;
}
