/*
 * Navigation graph + route finding for the building data.
 * No 3D code in here, so the same logic can be reused later
 * (live tracking, a Unity version, a server, tests).
 */
window.NavGraph = (function () {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function push(queue, item) {
    let i = queue.length;
    queue.push(item);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (queue[parent].distance <= item.distance) break;
      queue[i] = queue[parent];
      i = parent;
    }
    queue[i] = item;
  }

  function pop(queue) {
    if (!queue.length) return null;
    const first = queue[0], last = queue.pop();
    if (queue.length) {
      let i = 0;
      while (true) {
        const left = i * 2 + 1, right = left + 1;
        if (left >= queue.length) break;
        const child = right < queue.length && queue[right].distance < queue[left].distance ? right : left;
        if (queue[child].distance >= last.distance) break;
        queue[i] = queue[child];
        i = child;
      }
      queue[i] = last;
    }
    return first;
  }

  function projectOnSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy || 1e-9;
    let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2;
    t = Math.max(0, Math.min(1, t));
    return { x: a[0] + t * dx, y: a[1] + t * dy, t };
  }

  function build(B) {
    const nodes = new Map();   // id -> {id, floor, fi, x, y, kind, ref}
    const adj = new Map();     // id -> [{to, w, kind}]
    const places = [];         // searchable destinations / start points

    const addNode = (n) => { nodes.set(n.id, n); adj.set(n.id, []); return n; };
    const link = (a, b, distance, kind, zone = null) => {
      if (!adj.has(a) || !adj.has(b)) throw new Error(`Cannot connect missing graph node: ${a} -> ${b}`);
      if (!Number.isFinite(distance) || distance < 0) throw new RangeError(`Invalid route distance for ${a} -> ${b}: ${distance}`);
      adj.get(a).push({ to: b, distance, kind, zone });
      adj.get(b).push({ to: a, distance, kind, zone });
    };

    // corridors: B.corridors for a single building, or F.corridors per floor (campus: blocks + walkways).
    // A corridor is [[x,y],[x,y]] or {a:[x,y], b:[x,y], zone} - zone = block id or 'walkway'.
    const segsOf = (F) => (F.corridors || B.corridors).map((s) => (Array.isArray(s) ? { a: s[0], b: s[1] } : s));
    const servesFloor = (c, code) => !c.floors || c.floors.indexOf(code) >= 0;

    B.floors.forEach((F, fi) => {
      // things on this floor that must connect to a corridor
      const attach = [];
      const SEGS = segsOf(F);
      // a corridor tagged with a building but lying wholly outside that building's outline (ends and middle) is an
      // outdoor link between buildings, e.g. AB-I to the Admin block: treat it as a walkway, so routes may use it
      if (B.outdoorScene && F.code === 'G') {
        SEGS.forEach((s, i) => {
          const bk = s.zone && (B.blocks || []).find((b) => b.id === s.zone);
          if (!bk || !bk.outline || bk.outline.length < 3) return;
          const mid = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
          if (![s.a, s.b, mid].some((p) => insidePoly(p, bk.outline))) SEGS[i] = Object.assign({}, s, { zone: 'walkway' });
        });
      }
      F.rooms.forEach((rm) => {
        const [rx, ry, rw, rh] = rm.rect;
        const centre = addNode({ id: `${rm.id}`, floor: F.code, fi, x: rx + rw / 2, y: ry + rh / 2, kind: 'room', ref: rm });
        const door = addNode({ id: `${rm.id}#door`, floor: F.code, fi, x: rm.door[0], y: rm.door[1], kind: 'door', ref: rm });
        // an open-air place inside a building's footprint (a courtyard, like the statue in AB-I) is reached
        // through the buildings around it, so routes to and from it may use their corridors
        if (!rm.block && B.outdoorScene) {
          const host = (B.blocks || []).find((b) => b.outline && b.outline.length > 2 && insidePoly(rm.door, b.outline));
          if (host) {
            const near = (B.blocks || []).filter((b) => b.outline && b.outline.length > 2 && outlineDistance(rm.door, b.outline) <= 20).map((b) => b.id);
            centre.block = door.block = host.id;
            centre.blocks = door.blocks = [host.id, ...near.filter((id) => id !== host.id)];
          }
        }
        link(centre.id, door.id, dist(centre, door), 'inside', rm.block);
        attach.push(door);
        if (rm.door2) {   // a room with two entrances
          const second = addNode({ id: `${rm.id}#door2`, floor: F.code, fi, x: rm.door2[0], y: rm.door2[1], kind: 'door', ref: rm });
          link(centre.id, second.id, dist(centre, second), 'inside', rm.block);
          attach.push(second);
        }
        places.push({ id: rm.id, floor: F.code, fi, name: rm.name, no: rm.no || '', type: rm.type, verify: !!rm.verify, landmark: !!rm.landmark, dept: rm.dept || null, names: rm.names || null, block: rm.block || null, alt: rm.alt || '', target: rm.target || null });
      });
      B.connectors.filter((c) => servesFloor(c, F.code)).forEach((c) => {
        const n = addNode({ id: `${c.id}@${F.code}`, floor: F.code, fi, x: c.door[0], y: c.door[1], kind: c.kind, ref: c });
        if (!(c.kind === 'entry' && c.outside === F.code)) attach.push(n);   // the outdoor end of a level entrance is not inside any corridor
        places.push({ id: n.id, floor: F.code, fi, name: c.name, no: '', type: c.kind, landmark: true, verify: !!c.verify, block: c.block || null });
      });

      // split each corridor at the projections of everything attached to it
      const cuts = SEGS.map((seg) => [{ x: seg.a[0], y: seg.a[1], t: 0 }, { x: seg.b[0], y: seg.b[1], t: 1 }]);
      const attachTo = []; // [nodeId, corridorIndex, point]
      const maxSnapDistance = B.outdoorScene && F.code === 'G' ? 3 : Infinity;
      const blockIdSet = new Set((B.blocks || []).map((b) => b.id));
      const outdoorZone = (z) => !z || z === 'walkway' || z === 'outer';
      attach.forEach((n) => {
        const own = (n.ref && n.ref.block) || n.block;
        // an open-air place (no building) must join a path, never a building's own corridor: routes may not
        // pass through a building that is not their start or end, so it would be cut off (the statue was)
        const allowed = (seg) => own || !blockIdSet.has(seg.zone);
        let best = null;
        SEGS.forEach((seg, ci) => {
          if (!allowed(seg)) return;
          const p = projectOnSeg([n.x, n.y], seg.a, seg.b);
          const d = Math.hypot(p.x - n.x, p.y - n.y);
          if (!best || d < best.d) best = { d, ci, p };
        });
        // a room whose mapped door sits a little further from the corridor still opens onto its own building's
        // corridor (or the path right outside it), rather than being left unreachable
        if (B.outdoorScene && own && best && best.d > maxSnapDistance) {
          let near = null;
          SEGS.forEach((seg, ci) => {
            if (seg.zone !== own && !outdoorZone(seg.zone)) return;
            const p = projectOnSeg([n.x, n.y], seg.a, seg.b);
            const d = Math.hypot(p.x - n.x, p.y - n.y);
            if (d <= 12 && (!near || d < near.d)) near = { d, ci, p };
          });
          if (near) best = near;
        }
        if (!best || best.d > Math.max(maxSnapDistance, own && B.outdoorScene ? 12 : 0)) return;
        cuts[best.ci].push(best.p);
        attachTo.push([n.id, best.ci, best.p]);
      });
      // corridor junctions: endpoints of one corridor lying on another
      // (segments bucketed on a 20 m grid so big campus networks stay fast)
      const CELL = 20, grid = new Map(), ck = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      SEGS.forEach((sg, j) => {
        const x0 = Math.floor(Math.min(sg.a[0], sg.b[0]) / CELL), x1 = Math.floor(Math.max(sg.a[0], sg.b[0]) / CELL), y0 = Math.floor(Math.min(sg.a[1], sg.b[1]) / CELL), y1 = Math.floor(Math.max(sg.a[1], sg.b[1]) / CELL);
        for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) { const k = `${gx},${gy}`; (grid.get(k) || grid.set(k, []).get(k)).push(j); }
      });
      SEGS.forEach((s1, i) => {
        [s1.a, s1.b].forEach((pt) => {
          (grid.get(ck(pt[0], pt[1])) || []).forEach((j) => {
            if (i === j) return;
            const s2 = SEGS[j], p = projectOnSeg(pt, s2.a, s2.b);
            if (Math.hypot(p.x - pt[0], p.y - pt[1]) < 0.05) cuts[j].push(p);
          });
        });
      });

      // create corridor nodes (merged by position) and chain them
      const key = (p) => `${F.code}:${p.x.toFixed(2)},${p.y.toFixed(2)}`;
      const cnode = (p, zone) => nodes.get(key(p)) || addNode({ id: key(p), floor: F.code, fi, x: +p.x.toFixed(2), y: +p.y.toFixed(2), kind: 'corridor', zone: zone === 'outer' ? 'walkway' : (zone || null) });
      cuts.forEach((list, ci) => {
        list.sort((a, b) => a.t - b.t);
        for (let i = 1; i < list.length; i++) {
          const a = cnode(list[i - 1], SEGS[ci].zone), b = cnode(list[i], SEGS[ci].zone);
          if (a.id !== b.id) link(a.id, b.id, dist(a, b), 'walk', SEGS[ci].zone);
        }
      });
      attachTo.forEach(([id, ci, p]) => {
        const c = cnode(p, SEGS[ci].zone), n = nodes.get(id);
        if (c.id !== id) link(id, c.id, dist(n, c), 'walk', SEGS[ci].zone);
      });
    });

    // Vertical changes use distance weights; lift waiting time is handled only in the time estimate.
    B.connectors.forEach((c) => {
      const shaft = (F) => {
        if (c.kind !== 'lift') return `${c.id}@${F.code}`;
        const id = `${c.id}~${F.code}`;
        if (!nodes.has(id)) {
          const fi = B.floors.indexOf(F);
          addNode({ id, floor: F.code, fi, x: c.door[0], y: c.door[1], kind: 'lift', ref: c, car: true });
          link(`${c.id}@${F.code}`, id, 0, 'lift', c.block);
        }
        return id;
      };
      const served = B.floors.filter((F) => servesFloor(c, F.code));
      for (let i = 1; i < served.length; i++) {
        link(shaft(served[i - 1]), shaft(served[i]), c.distancePerFloor ?? c.costPerFloor, c.kind, c.block);
      }
    });

    // Level passages between two blocks whose floors are numbered differently (6th floor here = 4th floor there).
    (B.bridges || []).forEach((bridge) => {
      const ids = bridge.ends.map((end) => {
        const key = `${end.floor}:${end.at[0].toFixed(2)},${end.at[1].toFixed(2)}`, id = `${bridge.id}@${end.floor}`;
        addNode({ id, floor: end.floor, fi: B.floors.findIndex((F) => F.code === end.floor), x: end.at[0], y: end.at[1], kind: 'bridge', ref: { id, name: bridge.name, kind: 'bridge', block: end.block } });
        if (nodes.has(key)) link(key, id, 0, 'walk', end.block);
        return id;
      });
      link(ids[0], ids[1], dist(nodes.get(ids[0]), nodes.get(ids[1])), 'bridge', null);
    });

    const graph = { nodes, adj, places, blockIds: new Set((B.blocks || []).map((block) => block.id)), approaches: [] };
    if (B.outdoorScene && B.approach) { addApproaches(graph, B, B.approach); bridgeGaps(graph, B, B.approach); }
    return graph;
  }

  /*
   * Places off the mapped paths.
   * OpenStreetMap maps the campus roads and footpaths, but not the last few metres from a path to each building
   * entrance or open-air place. Those places would otherwise be unreachable. Each one is joined to the nearest
   * point of the main mapped network by a straight "approach" edge, but only when that line is short
   * (B.approach.maxDistance) and crosses no building. Approach edges are kept separate (kind 'approach'), cost
   * more than mapped paths so routes use the map wherever it exists, and are announced in the directions as
   * "not on the map", so nothing is presented as a mapped path when it is not.
   */
  function componentsOf(g) {
    const comp = new Map(); let count = 0;
    g.nodes.forEach((n, id) => {
      if (comp.has(id)) return;
      const stack = [id]; comp.set(id, count);
      while (stack.length) {
        const u = stack.pop();
        g.adj.get(u).forEach((e) => { if (!comp.has(e.to)) { comp.set(e.to, count); stack.push(e.to); } });
      }
      count++;
    });
    return comp;
  }
  function outlineDistance(pt, poly) {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const p = projectOnSeg(pt, poly[i], poly[(i + 1) % poly.length]);
      best = Math.min(best, Math.hypot(p.x - pt[0], p.y - pt[1]));
    }
    return best;
  }
  function insidePoly(pt, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function addApproaches(g, B, opts) {
    const maxDistance = Number.isFinite(opts.maxDistance) ? opts.maxDistance : 45;
    const penalty = Number.isFinite(opts.costFactor) ? opts.costFactor : 1;   // 1 = a straight stretch costs its own length, so routes are the shortest walk
    const ground = B.floors.find((F) => F.code === 'G');
    if (!ground) return;
    const fi = B.floors.indexOf(ground);
    const obstacles = (B.blocks || []).filter((b) => b.outline && b.outline.length > 2).map((b) => ({ id: b.id, poly: b.outline }));
    // the straight line may not pass through any building; its own building only for the first few metres
    // (an entrance point lies on or just inside its own outline)
    const clear = (from, to, ownBlock, ownReach = 6) => {
      const L = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(2, Math.ceil(L / 0.5));
      for (let k = 1; k < n; k++) {
        const t = k / n, p = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
        const fromDoor = Math.hypot(p[0] - from[0], p[1] - from[1]);
        if (fromDoor < 1.0) continue;
        if (obstacles.some((o) => !(o.id === ownBlock && fromDoor < ownReach) && insidePoly(p, o.poly))) return false;
      }
      return true;
    };
    // open-air places (a field, a court) may be further from a path than a building door
    const reachOf = (n) => (n.ref && /^(outdoor|gate)$/.test(n.ref.type || '') ? Math.max(maxDistance, opts.maxOpenDistance || 90) : maxDistance);
    let comp = componentsOf(g);
    // the main network: the component holding the most mapped outdoor path nodes
    const walkCount = new Map();
    g.nodes.forEach((n, id) => { if (n.floor === 'G' && n.kind === 'corridor' && n.zone === 'walkway') walkCount.set(comp.get(id), (walkCount.get(comp.get(id)) || 0) + 1); });
    let main = null, mainCount = 0;
    walkCount.forEach((c, k) => { if (c > mainCount) { main = k; mainCount = c; } });
    if (main === null) return;
    // mapped path segments of the main network (each undirected edge once)
    const segs = [];
    g.adj.forEach((list, a) => {
      const na = g.nodes.get(a);
      if (na.floor !== 'G' || na.kind !== 'corridor' || na.zone !== 'walkway' || comp.get(a) !== main) return;
      list.forEach((e) => {
        const nb = g.nodes.get(e.to);
        if (a < e.to && e.kind === 'walk' && nb.kind === 'corridor' && nb.zone === 'walkway') segs.push({ a, b: e.to, kind: e.kind, zone: e.zone });
      });
    });
    const nearest = (pt, reach, ownBlock, ownReach) => {
      let best = null;
      segs.forEach((s, k) => {
        const A = g.nodes.get(s.a), Bn = g.nodes.get(s.b), p = projectOnSeg(pt, [A.x, A.y], [Bn.x, Bn.y]);
        const d = Math.hypot(p.x - pt[0], p.y - pt[1]);
        if (d <= reach && (!best || d < best.d) && clear(pt, [p.x, p.y], ownBlock, ownReach)) best = { d, k, p };
      });
      return best;
    };
    const unlink = (a, b) => { g.adj.set(a, g.adj.get(a).filter((e) => e.to !== b)); g.adj.set(b, g.adj.get(b).filter((e) => e.to !== a)); };
    const linkNodes = (a, b, distance, kind, zone, cost) => {
      const e1 = { to: b, distance, kind, zone }, e2 = { to: a, distance, kind, zone };
      if (Number.isFinite(cost)) { e1.cost = cost; e2.cost = cost; }
      g.adj.get(a).push(e1); g.adj.get(b).push(e2);
    };
    const pointOn = (hit) => {
      const s = segs[hit.k], A = g.nodes.get(s.a), Bn = g.nodes.get(s.b);
      if (hit.p.t < 1e-3 || Math.hypot(hit.p.x - A.x, hit.p.y - A.y) < 0.05) return s.a;
      if (hit.p.t > 1 - 1e-3 || Math.hypot(hit.p.x - Bn.x, hit.p.y - Bn.y) < 0.05) return s.b;
      const id = `G:${hit.p.x.toFixed(2)},${hit.p.y.toFixed(2)}`;
      if (!g.nodes.has(id)) {
        g.nodes.set(id, { id, floor: 'G', fi, x: +hit.p.x.toFixed(2), y: +hit.p.y.toFixed(2), kind: 'corridor', zone: 'walkway' });
        g.adj.set(id, []);
      }
      unlink(s.a, s.b);
      linkNodes(s.a, id, dist(A, g.nodes.get(id)), s.kind, s.zone);
      linkNodes(id, s.b, dist(g.nodes.get(id), Bn), s.kind, s.zone);
      segs.splice(hit.k, 1, { a: s.a, b: id, kind: s.kind, zone: s.zone }, { a: id, b: s.b, kind: s.kind, zone: s.zone });
      return id;
    };
    // sources: entrances and open-air places (door nodes of landmarks), then dead ends of stray mapped paths
    const sources = new Map();
    g.nodes.forEach((n, id) => {
      if (n.floor !== 'G' || comp.get(id) === main) return;
      const c = comp.get(id);
      const isPlaceDoor = (n.kind === 'door' && n.ref && n.ref.landmark) || (n.kind === 'entry' && n.ref && n.ref.outside === 'G');
      const isDeadEnd = n.kind === 'corridor' && n.zone === 'walkway' && g.adj.get(id).length === 1;
      if (!isPlaceDoor && !isDeadEnd) return;
      if (!sources.has(c)) sources.set(c, { doors: [], ends: [] });
      sources.get(c)[isPlaceDoor ? 'doors' : 'ends'].push(n);
    });
    sources.forEach(({ doors, ends }) => {
      let linked = 0;
      const join = (n) => {
        const hit = nearest([n.x, n.y], reachOf(n), n.ref && n.ref.block, n.kind === 'entry' ? 14 : 6);   // a level entrance sits on the (traced, slightly generous) outline
        if (!hit) return false;
        const target = pointOn(hit), t = g.nodes.get(target), d = dist(n, t);
        linkNodes(n.id, target, d, 'approach', null, d * penalty);
        g.approaches.push({ from: n.id, to: target, distance: d, place: n.ref ? n.ref.name : null });
        return true;
      };
      doors.forEach((n) => { if (join(n)) linked++; });
      if (!linked) ends.some((n) => join(n));
    });

    // Open-air places that are connected, but only the long way round: Student Parking sits on a road that joins
    // the campus paths only outside the Main Gate, so every route from inside campus went out of the gate, along the
    // public road and back in. When a nearby path (within reach, crossing no building) is much further away along
    // the network than in a straight line, add the same kind of short "not on the map" approach to it.
    const networkFrom = (start) => {
      const D = new Map([[start, 0]]), pq = [];
      push(pq, { distance: 0, id: start });
      while (pq.length) {
        const { distance: d, id: u } = pop(pq);
        if (d > D.get(u)) continue;
        for (const e of g.adj.get(u)) {
          const nd = d + (Number.isFinite(e.cost) ? e.cost : e.distance);
          if (nd < (D.get(e.to) ?? Infinity)) { D.set(e.to, nd); push(pq, { distance: nd, id: e.to }); }
        }
      }
      return D;
    };
    g.nodes.forEach((n, id) => {
      if (n.floor !== 'G' || n.kind !== 'door' || !n.ref || n.ref.block || n.blocks || n.ref.type !== 'outdoor') return;
      const reach = reachOf(n), taken = [];
      // up to three links, each to a different stretch of path, so the route can leave the place on the shortest side
      for (let round = 0; round < 3; round++) {
        const D = networkFrom(id);
        let best = null;
        segs.forEach((s, k) => {
          const A = g.nodes.get(s.a), Bn = g.nodes.get(s.b), p = projectOnSeg([n.x, n.y], [A.x, A.y], [Bn.x, Bn.y]);
          const d = Math.hypot(p.x - n.x, p.y - n.y);
          if (d < 3 || d > reach) return;
          if (taken.some((q) => Math.hypot(q[0] - p.x, q[1] - p.y) < 15)) return;
          const around = Math.min(D.get(s.a) ?? Infinity, D.get(s.b) ?? Infinity);
          if (around < 2 * d + 30) return;               // the network already gets there sensibly (a link must save at least half the way)
          if ((!best || d < best.d) && clear([n.x, n.y], [p.x, p.y], null)) best = { d, k, p };
        });
        if (!best) break;
        taken.push([best.p.x, best.p.y]);
        const target = pointOn(best), t = g.nodes.get(target), d = dist(n, t);
        linkNodes(id, target, d, 'approach', null, d * penalty);
        g.approaches.push({ from: id, to: target, distance: d, place: n.ref.name, shortcut: true });
      }
    });
  }

  /*
   * Gaps in the mapped paths.
   * Two mapped paths often stop a few metres short of each other (a missing piece in the map), and the only way
   * from one to the other is then a long way round. Where two path points are close, nothing stands between them
   * and the mapped network is clearly longer than the gap (a V-shaped pair of paths that meet only at the far tip, say), they are joined by a short straight link (kind 'approach',
   * so the directions still say that this stretch is not on the map). Routes can then take the shortest way.
   */
  function bridgeGaps(g, B, opts) {
    const maxGap = Number.isFinite(opts.maxGap) ? opts.maxGap : 15;
    const obstacles = (B.blocks || []).filter((b) => b.outline && b.outline.length > 2).map((b) => b.outline);
    const open = (a, b) => {
      const L = dist(a, b), n = Math.max(2, Math.ceil(L / 0.5));
      for (let k = 1; k < n; k++) {
        const t = k / n, p = [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
        if (obstacles.some((poly) => insidePoly(p, poly))) return false;
      }
      return true;
    };
    const isPath = (n) => n.floor === 'G' && n.kind === 'corridor' && n.zone === 'walkway';
    const walkway = [], segs = [];
    g.nodes.forEach((n, id) => {
      if (!isPath(n)) return;
      walkway.push(n);
      g.adj.get(id).forEach((e) => { const nb = g.nodes.get(e.to); if (id < e.to && e.kind === 'walk' && isPath(nb)) segs.push({ a: id, b: e.to, zone: e.zone }); });
    });
    const along = (start) => {   // metres along the mapped outdoor network, never through a building
      const D = new Map([[start, 0]]), pq = [];
      push(pq, { distance: 0, id: start });
      while (pq.length) {
        const { distance: d, id: u } = pop(pq);
        if (d > D.get(u)) continue;
        for (const e of g.adj.get(u)) {
          if (e.zone && g.blockIds && g.blockIds.has(e.zone)) continue;
          const nd = d + e.distance;
          if (nd < (D.get(e.to) ?? Infinity)) { D.set(e.to, nd); push(pq, { distance: nd, id: e.to }); }
        }
      }
      return D;
    };
    const link = (a, b, d) => {
      g.adj.get(a).push({ to: b, distance: d, kind: 'approach', zone: null });
      g.adj.get(b).push({ to: a, distance: d, kind: 'approach', zone: null });
      g.gapLinks.push({ from: a, to: b, distance: d });
    };
    // the node to link to: an end of the segment, or a new node where the segment is split
    const pointOn = (hit) => {
      const s = segs[hit.k], A = g.nodes.get(s.a), Bn = g.nodes.get(s.b);
      if (hit.p.t < 1e-3 || Math.hypot(hit.p.x - A.x, hit.p.y - A.y) < 0.05) return s.a;
      if (hit.p.t > 1 - 1e-3 || Math.hypot(hit.p.x - Bn.x, hit.p.y - Bn.y) < 0.05) return s.b;
      const id = `G:${hit.p.x.toFixed(2)},${hit.p.y.toFixed(2)}`;
      if (!g.nodes.has(id)) {
        g.nodes.set(id, { id, floor: 'G', fi: A.fi, x: +hit.p.x.toFixed(2), y: +hit.p.y.toFixed(2), kind: 'corridor', zone: 'walkway' });
        g.adj.set(id, []);
      }
      const N = g.nodes.get(id), keep = (x, y) => g.adj.get(x).filter((e) => e.to !== y);
      g.adj.set(s.a, keep(s.a, s.b)); g.adj.set(s.b, keep(s.b, s.a));
      [[s.a, id, dist(A, N)], [id, s.b, dist(N, Bn)]].forEach(([x, y, d]) => {
        g.adj.get(x).push({ to: y, distance: d, kind: 'walk', zone: s.zone });
        g.adj.get(y).push({ to: x, distance: d, kind: 'walk', zone: s.zone });
      });
      segs.splice(hit.k, 1, { a: s.a, b: id, zone: s.zone }, { a: id, b: s.b, zone: s.zone });
      return id;
    };
    g.gapLinks = [];
    walkway.forEach((a) => {
      const reachable = (min) => segs.map((s, k) => {
        if (s.a === a.id || s.b === a.id) return null;
        const A = g.nodes.get(s.a), Bn = g.nodes.get(s.b), p = projectOnSeg([a.x, a.y], [A.x, A.y], [Bn.x, Bn.y]);
        const d = Math.hypot(p.x - a.x, p.y - a.y);
        return d <= maxGap && d >= min ? { k, p, d } : null;
      }).filter(Boolean).sort((x, y) => x.d - y.d);
      let near = reachable(0.05);
      while (near.length) {
        const D = along(a.id);
        const hit = near.find((h) => {
          const s = segs[h.k], A = g.nodes.get(s.a), Bn = g.nodes.get(s.b);
          const around = Math.min((D.get(s.a) ?? Infinity) + dist(A, h.p), (D.get(s.b) ?? Infinity) + dist(Bn, h.p));
          return around > h.d * 2 + 15 && open(a, h.p);   // the map does not already get there sensibly
        });
        if (!hit) break;
        const target = pointOn(hit);
        if (target === a.id) break;
        link(a.id, target, dist(a, g.nodes.get(target)));
        near = reachable(0.05);
        if (g.gapLinks.length > 400) break;
      }
    });
  }

  // Dijkstra with options: {avoidStairs, avoidLifts}
  function route(g, from, to, opts = {}) {
    if (!g.nodes.has(from) || !g.nodes.has(to)) return null;
    const destination = g.nodes.get(to);
    let target = destination.kind === 'room' && g.nodes.has(`${to}#door`) ? `${to}#door` : to;
    const otherDoor = destination.kind === 'room' && g.nodes.has(`${to}#door2`) ? `${to}#door2` : null;
    const D = new Map([[from, 0]]), prev = new Map(), prevEdge = new Map();
    const endpointBlocks = new Set([from, target].flatMap((id) => {
      const n = g.nodes.get(id);
      const block = (n.zone && n.zone !== 'walkway' ? n.zone : null) || (n.ref && n.ref.block) || n.block;
      return [block, ...(n.blocks || [])];
    }).filter((block) => block && g.blockIds && g.blockIds.has(block)));
    const pq = [];
    push(pq, { distance: 0, id: from });
    while (pq.length) {
      const current = pop(pq), { distance: d, id: u } = current;
      if (d > D.get(u)) continue;
      if (u === otherDoor) target = otherDoor;   // the second door turned out to be nearer
      if (u === target) break;
      for (const e of g.adj.get(u)) {
        if (opts.avoidStairs && e.kind === 'stairs') continue;
        if (opts.avoidLifts && e.kind === 'lift') continue;
        if (e.zone && g.blockIds && g.blockIds.has(e.zone) && !endpointBlocks.has(e.zone)) continue;
        const nd = d + (Number.isFinite(e.cost) ? e.cost : e.distance);
        if (nd < (D.get(e.to) ?? Infinity)) {
          D.set(e.to, nd);
          prev.set(e.to, u);
          prevEdge.set(e.to, { from: u, to: e.to, distance: e.distance, kind: e.kind, zone: e.zone });
          push(pq, { distance: nd, id: e.to });
        }
      }
    }
    if (!D.has(target)) return null;
    const pathIds = [target], edges = [];
    for (let c = target; c !== from;) {
      const edge = prevEdge.get(c);
      if (!edge || edge.to !== c) throw new Error(`Broken predecessor chain while reconstructing route to ${target}`);
      edges.unshift(edge);
      c = prev.get(c);
      pathIds.unshift(c);
    }
    // distance = metres walked (sum of the edges); cost = what Dijkstra minimised (approach edges cost extra)
    const distance = edges.reduce((metres, edge) => metres + edge.distance, 0);
    return { path: pathIds.map((id) => g.nodes.get(id)), edges, distance, cost: D.get(target) };
  }

  function projectPath(path, position, opts = {}) {
    let best = null, distance = 0;
    const expected = Number.isFinite(opts.distance) ? opts.distance : null;
    const maxOffset = Number.isFinite(opts.maxOffset) ? opts.maxOffset : 5;
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i], b = path[i + 1];
      if (a.floor !== b.floor) continue;
      const length = dist(a, b);
      if (length < 0.01) continue;
      const start = distance;
      distance += length;
      if (Number.isInteger(opts.segmentIndex) && opts.segmentIndex !== i) {
        continue;
      }
      if (a.floor !== position.floor) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((position.x - a.x) * dx + (position.y - a.y) * dy) / (length * length)));
      const x = a.x + dx * t, y = a.y + dy * t, offset = Math.hypot(position.x - x, position.y - y);
      const progress = start + length * t;
      const score = offset + (expected === null ? 0 : Math.min(100, Math.abs(progress - expected)) * 0.01);
      if (!best || score < best.score) best = { index: i, t, x, y, offset, progress, score };
    }
    return best && best.offset <= maxOffset ? best : null;
  }

  function remainingPath(path, cursor) {
    if (!cursor || !Number.isInteger(cursor.index) || cursor.index < 0 || cursor.index + 1 >= path.length) return path;
    const t = Math.max(0, Math.min(1, cursor.t));
    if (t <= 1e-6) return path.slice(cursor.index);
    if (t >= 1 - 1e-6) return path.slice(cursor.index + 1);
    const a = path[cursor.index], b = path[cursor.index + 1];
    return [{ ...a, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, ...path.slice(cursor.index + 1)];
  }

  function previousPath(path, cursor) {
    if (!cursor || !Number.isInteger(cursor.index) || cursor.index < 0 || cursor.index + 1 >= path.length) return path;
    const t = Math.max(0, Math.min(1, cursor.t));
    if (t <= 1e-6) return path.slice(0, cursor.index + 1).reverse();
    const a = path[cursor.index], b = path[cursor.index + 1];
    const current = { ...a, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    return [current, ...path.slice(0, cursor.index + 1).reverse()];
  }

  // Turn a path into human directions.
  function directions(g, res, B) {
    const P = res.path, steps = [];
    if (P.length < 2) return steps;
    const fidx = (c) => B.floors.findIndex((f) => f.code === c);
    const floorName = (c, bid) => { const bk = bid && (B.blocks || []).find((x) => x.id === bid); const n = bk && bk.floorNames && bk.floorNames[c]; return n ? 'the ' + n.toLowerCase() : (B.floorSpoken && B.floorSpoken[c]) || (c === 'G' ? 'the ground floor' : `floor ${c}`); };
    const dirOf = (a, b) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
    const len = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
    const compass = (h) => Math.abs(h.x) > Math.abs(h.y) ? (h.x > 0 ? 'east' : 'west') : (h.y > 0 ? 'north' : 'south');
    const hint = B.hints || { west: 'towards the lobby', east: 'towards the far east end', north: 'towards the staff rooms', south: 'towards the main corridor' };
    const turn = (h1, h2) => {
      const ang = Math.atan2(h1.x * h2.y - h1.y * h2.x, h1.x * h2.x + h1.y * h2.y) * 180 / Math.PI;
      if (Math.abs(ang) < 25) return 'straight';
      if (Math.abs(ang) > 155) return 'back';
      return ang > 0 ? 'left' : 'right'; // y points north, so +angle = counter-clockwise = left
    };
    const m = (x) => `${Math.max(1, Math.round(x))} m`;

    const first = P[0], last = P[P.length - 1];
    const startRoom = first.kind === 'room' && !first.ref.landmark;
    const endRoom = last.kind === 'room';
    const s = first.kind === 'room' ? 1 : 0;
    const e = endRoom ? P.length - 2 : P.length - 1;
    // rooms called by their number read as "Room 3702"; labs keep their name with the number after it
    const rn = (r) => !r ? '' : /^\d[0-9UM]\d{2}$/.test(r.name) ? `Room ${r.name}` : r.no && /^\d[0-9UM]\d{2}$/.test(r.no) ? `${r.name} (${r.no})` : r.name;
    const startName = first.ref ? rn(first.ref) : 'your position';
    const blockName = (id) => { const b = (B.blocks || []).find((x) => x.id === id); return b ? b.short : ''; };
    const theB = (id) => { const n = blockName(id); return /^(AB-|St |Canteen|Workshops|Bethania|Substation)/.test(n) ? n : `the ${n}`; };
    const inBlock = first.ref && first.ref.block ? ` in ${theB(first.ref.block)}` : '';
    const startBk = first.ref && first.ref.block && (B.blocks || []).find((x) => x.id === first.ref.block);
    const outdoorStart = B.outdoorScene && first.ref && ((!first.ref.block && /gate|outdoor/.test(first.ref.type || '')) || (first.ref.landmark && startBk && !startBk.indoor));
    steps.push({ icon: 'start', text: outdoorStart ? `Start at ${startName}.` : `Start at ${startName}${inBlock}, ${floorName(first.floor, first.ref && first.ref.block)}.`, floor: first.floor, at: P[0] });

    // split into same-floor legs with vertical moves in between
    const legs = [[P[s]]], moves = [];
    for (let k = s + 1; k <= e; k++) {
      if (P[k].floor !== P[k - 1].floor) {
        const conn = P[k - 1].ref; let j = k;
        while (j + 1 <= e && P[j + 1].floor !== P[j].floor) j++;
        moves.push({ conn, from: P[k - 1].floor, to: P[j].floor });
        legs.push([P[j]]); k = j; continue;
      }
      legs[legs.length - 1].push(P[k]);
    }

    legs.forEach((raw, li) => {
      const isFirst = li === 0, isLast = li === legs.length - 1;
      // drop duplicate and collinear points
      const pts = [];
      raw.forEach((p) => { if (!pts.length || len(pts[pts.length - 1], p) > 0.05) pts.push(p); });
      for (let i = pts.length - 2; i >= 1; i--) {
        if (turn(dirOf(pts[i - 1], pts[i]), dirOf(pts[i], pts[i + 1])) === 'straight') pts.splice(i, 1);
      }
      // fold tiny jogs (< 1.2 m) into the next segment
      for (let i = 1; i < pts.length - 1;) {
        if (len(pts[i - 1], pts[i]) < 1.2 && !(i === 1 && isFirst && startRoom)) pts.splice(i, 1); else i++;
      }
      for (let i = pts.length - 2; i >= 1; i--) {
        if (turn(dirOf(pts[i - 1], pts[i]), dirOf(pts[i], pts[i + 1])) === 'straight') pts.splice(i, 1);
      }
      const floor = raw[0].floor;
      const stopAt = isLast && endRoom ? pts.length - 2 : pts.length - 1; // last segment = into the room
      let i = 0, heading = null;

      if (pts.length < 2) { /* nothing to walk on this floor */ }
      else if (isFirst && startRoom) {
        heading = dirOf(pts[0], pts[1]); // stepping out through the door
        i = 1;
        if (stopAt <= 0) { /* door to door */ }
        else if (i < stopAt) {
          const t = turn(heading, dirOf(pts[1], pts[2]));
          const w = len(pts[1], pts[2]);
          const into = t === 'left' || t === 'right' ? `turn ${t}` : 'go straight on';
          steps.push({ icon: t === 'straight' ? 'walk' : t, text: `Leave ${rn(first.ref)}, ${into} into the corridor and walk about ${m(w)}.`, floor, at: pts[0] });
          heading = dirOf(pts[1], pts[2]); i = 2;
        } else {
          steps.push({ icon: 'walk', text: `Leave ${rn(first.ref)} into the corridor.`, floor, at: pts[0] });
        }
      } else if (stopAt >= 1) {
        heading = dirOf(pts[0], pts[1]);
        const c = compass(heading);
        const lead = isFirst ? 'Head' : (moves[li - 1].conn.kind === 'entry' ? 'Once inside, head' : `Come out of the ${moves[li - 1].conn.kind === 'lift' ? 'lift' : 'stairs'} and head`);
        if (isFirst && !isLast && stopAt === 1) {
          const cn = moves[li].conn;
          steps.push({ icon: 'walk', text: `Walk to ${cn.kind === 'lift' ? cn.name : 'the ' + cn.name} (about ${m(len(pts[0], pts[1]))}).`, floor, at: pts[0] });
        } else {
          steps.push({ icon: 'walk', text: `${lead} ${c} (${hint[c]}) for about ${m(len(pts[0], pts[1]))}.`, floor, at: pts[0] });
        }
        i = 1;
      }

      for (; heading && i < stopAt; i++) {
        const h = dirOf(pts[i], pts[i + 1]), t = turn(heading, h);
        const w = len(pts[i], pts[i + 1]);
        const lead = t === 'back' ? 'Turn around' : t === 'straight' ? 'Carry on' : `Turn ${t}`;
        steps.push({ icon: t === 'straight' ? 'walk' : t, text: `${lead} and walk about ${m(w)}.`, floor, at: pts[i] });
        heading = h;
      }

      if (isLast && endRoom && !heading && pts.length >= 2) {
        const h = dirOf(pts[pts.length - 2], pts[pts.length - 1]), c = compass(h);
        const lead = isFirst ? 'Head' : (moves[li - 1].conn.kind === 'entry' ? 'Once inside, head' : `Come out of the ${moves[li - 1].conn.kind === 'lift' ? 'lift' : 'stairs'} and head`);
        steps.push({ icon: 'walk', text: `${lead} ${c} (${hint[c]}) for about ${m(len(pts[pts.length - 2], pts[pts.length - 1]))}.`, floor, at: pts[pts.length - 2] });
      }
      if (isLast && endRoom) {
        let side = 'ahead';
        if (heading && pts.length >= 2) {
          const t = turn(heading, dirOf(pts[pts.length - 2], pts[pts.length - 1]));
          side = t === 'left' ? 'on your left' : t === 'right' ? 'on your right' : t === 'back' ? 'behind you' : 'ahead';
        }
        steps.push({ icon: 'end', text: `${rn(last.ref)} is ${side}.`, floor, at: pts[pts.length - 1] });
      } else if (isLast) {
        steps.push({ icon: 'end', text: `You have arrived at ${last.ref ? rn(last.ref) : 'your destination'}.`, floor, at: pts[pts.length - 1] });
      } else {
        const mv = moves[li];
        const across = legs[li + 1][0];
        if (mv.conn.kind === 'bridge') {
          steps.push({ icon: 'walk', text: `Go straight across the passage into ${theB(across.ref.block)}. You are now on ${floorName(mv.to, across.ref.block)} there, with no stairs to climb.`, floor: mv.to, at: across, vertical: true, toFloor: mv.to });
          return;
        }
        const up = fidx(mv.to) > fidx(mv.from) ? 'up' : 'down';
        const what = mv.conn.kind === 'lift' ? mv.conn.name : `the ${mv.conn.name}`;
        if (mv.conn.kind === 'entry') {
          // a level door: the ground outside is at the height of that floor, so there is nothing to climb
          steps.push({ icon: 'walk', text: `Go in through the ${mv.conn.name} onto ${floorName(mv.to, mv.conn.block)} (level entrance, no steps).`, floor: mv.to, at: pts[pts.length - 1], vertical: true, toFloor: mv.to });
        } else {
          steps.push({ icon: mv.conn.kind, text: `Take ${what} ${up} to ${floorName(mv.to, mv.conn.block)}.`, floor: mv.to, at: pts[pts.length - 1], vertical: true, toFloor: mv.to });
        }
      }
    });
    // campus: say when the route leaves a block onto the covered walkway, and which block it enters
    if (B.blocks) {
      const trans = []; let prevZone = null;
      P.forEach((n, k) => {
        const z = n.kind === 'corridor' ? n.zone : null;
        if (!z) return;
        if (prevZone && z !== prevZone && (z === 'walkway' || prevZone === 'walkway')) trans.push({ k, from: prevZone, to: z });
        prevZone = z;
      });
      // attach each change to the walking step it happens in: "... walk about 51 m (out of the Admin Block, along the covered walkway)."
      const extra = new Map();
      trans.forEach((t) => {
        let si = 0;
        steps.forEach((st, i) => { if (!st.vertical && st.icon !== 'end' && P.indexOf(st.at) >= 0 && P.indexOf(st.at) <= t.k - 1) si = i; });
        const list = extra.get(si) || [];
        list.push(t.to === 'walkway' ? `out of ${theB(t.from)}, ${B.walkwayPhrase || 'along the covered walkway'}` : `into ${theB(t.to)}`);
        extra.set(si, list);
      });
      extra.forEach((list, si) => {
        const st = steps[si];
        if (si === 0) steps.splice(1, 0, { icon: 'walk', text: `Go ${list.join(', ')}.`, floor: st.floor, at: st.at });
        else st.text = st.text.replace(/\.$/, ` (${list.join(', ')}).`);
      });
      const end = steps[steps.length - 1];
      if (end && last.ref && last.ref.block && end.icon === 'end') end.text = end.text.replace(/\.$/, ` (${blockName(last.ref.block)}, ${floorName(last.floor, last.ref.block)}).`);
    }
    // stretches that are not on the map (approach edges): say so plainly, with a direction and distance,
    // at the point of the route where they happen
    (res.edges || []).forEach((edge) => {
      if (edge.kind !== 'approach') return;
      const ia = P.findIndex((n) => n.id === edge.from), ib = P.findIndex((n) => n.id === edge.to);
      if (ia < 0 || ib < 0) return;
      const a = P[Math.min(ia, ib)], b = P[Math.max(ia, ib)], k = Math.min(ia, ib);   // in walking order
      const ang = Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI;                   // 0 = map north
      const c8 = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][((Math.round(ang / 45) % 8) + 8) % 8];
      const named = (n) => (n.kind === 'door' || n.kind === 'entry') && n.ref && n.ref.name ? (n.kind === 'entry' ? `the ${n.ref.name}` : (rn(n.ref) || n.ref.name)) : null;
      const text = named(b)
        ? `Leave the mapped path and walk about ${m(edge.distance)} ${c8} to ${named(b)}. (This stretch is not on the map.)`
        : named(a)
          ? `From ${named(a)}, walk about ${m(edge.distance)} ${c8} to the mapped campus path. (This stretch is not on the map.)`
          : `Walk about ${m(edge.distance)} ${c8} to the next mapped path. (This stretch is not on the map.)`;
      // after the last direction that starts at or before this point
      let at = 0;
      steps.forEach((st, i) => { const j = P.indexOf(st.at); if (j >= 0 && j <= k && st.icon !== 'end') at = i; });
      steps.splice(Math.min(at + 1, steps.length - 1), 0, { icon: 'walk', text, floor: a.floor, at: a, unmapped: true });
    });
    return steps;
  }

  function totalWalk(res) {
    return res.edges.reduce((metres, edge) => metres + edge.distance, 0);
  }

  // Metres actually walked along a floor: the same figure the live walking card counts. totalWalk() also
  // includes the vertical cost of a lift ride or a staircase (3 m or 14 m a floor), which is not walking.
  function levelWalk(res) {
    const P = res.path, E = res.edges || [];
    let metres = 0;
    for (let i = 0; i < E.length; i++) if (P[i].floor === P[i + 1].floor) metres += E[i].distance;
    return metres;
  }

  function unmappedWalk(res) {
    return (res.edges || []).reduce((metres, edge) => metres + (edge.kind === 'approach' ? edge.distance : 0), 0);
  }

  return { build, route, projectPath, remainingPath, previousPath, directions, totalWalk, levelWalk, unmappedWalk, componentsOf };
})();
