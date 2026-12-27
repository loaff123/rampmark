// Uniform positions on the closed text span, including both ends.
export function baseline(input, label, count, score) {
  let min = Infinity
  for (let i = 0; i < count; i++) {
    const den = count - 1,
      x = label.start * den + (label.end - label.start) * i
    const j = input.stops.findIndex(([p], k) => k > 0 && p * den >= x)
    const [l, a] = input.stops[j - 1],
      [r, b] = input.stops[j]
    const rgb = [1, 3, 5].map((k) =>
      Math.round(
        (parseInt(a.slice(k, k + 2), 16) * (r * den - x) +
          parseInt(b.slice(k, k + 2), 16) * (x - l * den)) /
          ((r - l) * den),
      ),
    )
    min = Math.min(min, score(rgb, label.ink, input.tolerance).ratio)
  }
  return min
}
