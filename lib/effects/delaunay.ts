/** Bowyer–Watson Delaunay triangulation for small point sets. */
export function delaunay(points: [number, number][]): [number, number, number][] {
  const n = points.length
  if (n < 3) return []
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of points) {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  const d = Math.max(maxX - minX, maxY - minY) * 20
  const mx = (minX + maxX) / 2
  const my = (minY + maxY) / 2
  const pts: [number, number][] = [...points, [mx - d, my - d], [mx, my + d], [mx + d, my - d]]

  type Tri = { a: number; b: number; c: number; cx: number; cy: number; r2: number }
  const circum = (a: number, b: number, c: number): Tri => {
    const [ax, ay] = pts[a]
    const [bx, by] = pts[b]
    const [cx, cy] = pts[c]
    const dd = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)) || 1e-9
    const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / dd
    const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / dd
    return { a, b, c, cx: ux, cy: uy, r2: (ax - ux) ** 2 + (ay - uy) ** 2 }
  }

  let tris: Tri[] = [circum(n, n + 1, n + 2)]
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i]
    const bad: Tri[] = []
    const good: Tri[] = []
    for (const t of tris) {
      if ((px - t.cx) ** 2 + (py - t.cy) ** 2 < t.r2) bad.push(t)
      else good.push(t)
    }
    const edges = new Map<string, [number, number]>()
    for (const t of bad) {
      for (const [u, v] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]] as [number, number][]) {
        const key = u < v ? `${u}_${v}` : `${v}_${u}`
        if (edges.has(key)) edges.delete(key)
        else edges.set(key, [u, v])
      }
    }
    for (const [u, v] of edges.values()) good.push(circum(u, v, i))
    tris = good
  }
  return tris.filter((t) => t.a < n && t.b < n && t.c < n).map((t) => [t.a, t.b, t.c])
}
