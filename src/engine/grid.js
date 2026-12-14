// Tensor-product grid: a uniform bench of cols x rows square cells of side h,
// surrounded by `pad` geometrically stretched cells per side (the room).
// Physical axes: x right, y UP. Bench spans [0, cols*h] x [0, rows*h].
// A lives on nodes (index i + nx*j); materials live on cells (index i + ncx*j).

export const MU0 = 4e-7 * Math.PI;
export const NU0 = 1 / MU0;

export function makeGrid({ cols, rows, h, pad = 16, ratio = 1.3 }) {
  const ncx = cols + 2 * pad, ncy = rows + 2 * pad;
  if (ncx % 16 || ncy % 16) throw new Error('cols+2*pad and rows+2*pad must be multiples of 16');
  const nx = ncx + 1, ny = ncy + 1;
  const widths = (n, inner) => {
    const d = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const k = i < pad ? pad - i : i >= pad + inner ? i - (pad + inner) + 1 : 0;
      d[i] = h * Math.pow(ratio, k);
    }
    return d;
  };
  const coords = (d) => {
    const x = new Float64Array(d.length + 1);
    let left = 0;
    for (let i = 0; i < pad; i++) left += d[i];
    x[0] = -left;
    for (let i = 0; i < d.length; i++) x[i + 1] = x[i] + d[i];
    for (let i = 0; i <= d.length - 2 * pad; i++) x[pad + i] = i * h; // exact on the bench
    return x;
  };
  const dx = widths(ncx, cols), dy = widths(ncy, rows);
  return {
    cols, rows, h, pad, ncx, ncy, nx, ny, n: nx * ny, dx, dy,
    xs: coords(dx), ys: coords(dy),
    // bench cell (bi, bj) -> global cell index / its lower-left node index
    cell(bi, bj) { return (bi + pad) + ncx * (bj + pad); },
    node(bi, bj) { return (bi + pad) + nx * (bj + pad); },
  };
}
