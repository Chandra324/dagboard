/**
 * The least-squares line through a scatter's points, from its smallest x to its largest. The sums
 * are taken about the points' mean, as x is a time in milliseconds: about zero, their squares,
 * near 1e30, would cancel to nothing for points seconds apart.
 */
export function getTrendLine(data: number[][]) {
  const n = data.length;

  let sumX = 0,
    sumY = 0;
  for (let i = 0; i < n; i++) {
    const [x = 0, y = 0] = data[i] || [0, 0];
    sumX += x;
    sumY += y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  // The slope from the sums of the points' deviations from their mean
  let sumDxDy = 0,
    sumDx2 = 0;
  for (let i = 0; i < n; i++) {
    const [x = 0, y = 0] = data[i] || [0, 0];
    sumDxDy += (x - meanX) * (y - meanY);
    sumDx2 += (x - meanX) ** 2;
  }
  const slope = sumDxDy / sumDx2;

  // The smallest and largest x, not with Math.min(...xs), which runs out of stack on a long series
  let minX = Infinity;
  let maxX = -Infinity;
  for (const [x = 0] of data) {
    minX = Math.min(minX, x || 0);
    maxX = Math.max(maxX, x || 0);
  }

  // The line's y at each end, from the mean's
  return [
    [minX, meanY + slope * (minX - meanX)],
    [maxX, meanY + slope * (maxX - meanX)],
  ];
}
