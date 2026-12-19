// 값 노이즈 (외부 라이브러리 없이). 땅 높이, 색, 지도가 모두 같은 노이즈를 써요
export function hash(x: number, y: number) {
  let h = x * 374761393 + y * 668265263
  h = (h ^ (h >>> 13)) * 1274126177
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
export function smooth(t: number) { return t * t * (3 - 2 * t) }
export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t)
export function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y)
  const xf = x - xi, yf = y - yi
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1)
  const u = smooth(xf), v = smooth(yf)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
export function fbm(x: number, y: number) {
  let v = 0, amp = 0.5, f = 1
  for (let i = 0; i < 4; i++) { v += amp * noise(x * f, y * f); f *= 2; amp *= 0.5 }
  return v
}
/** 능선 노이즈: 산등성이처럼 뾰족한 줄이 생겨요 (0 ~ 약 0.9) */
export function ridged(x: number, y: number) {
  let v = 0, amp = 0.55, f = 1
  for (let i = 0; i < 4; i++) { const n = 1 - Math.abs(noise(x * f, y * f) * 2 - 1); v += amp * n * n; f *= 2.03; amp *= 0.5 }
  return v
}
/** 시드 고정 난수 */
export function rng(seed: number) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}
