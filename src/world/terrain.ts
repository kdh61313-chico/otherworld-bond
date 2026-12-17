import * as THREE from 'three'

// 값 노이즈 (외부 라이브러리 없이)
function hash(x: number, y: number) {
  let h = x * 374761393 + y * 668265263
  h = (h ^ (h >>> 13)) * 1274126177
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
function smooth(t: number) { return t * t * (3 - 2 * t) }
function noise(x: number, y: number) {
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

// 지도 위의 주요 장소
export const PLACES = {
  city: new THREE.Vector2(0, 0),
  watch: new THREE.Vector2(-112, -6), // 서쪽 초소 (레오나)
  wolves: new THREE.Vector2(-175, 30), // 늑대 언덕
  portal: new THREE.Vector2(-315, -75), // 고대 유적
  den: new THREE.Vector2(-345, 175), // 바위 굴
  border: new THREE.Vector2(-150, -215), // 국경 마을 (2장)
  dragon: new THREE.Vector2(-360, -225), // 용 유적 (2장)
  grave: new THREE.Vector2(-268, -212), // 옛 전장 묘지 (2장)
  yeti: new THREE.Vector2(-262, -268), // 북쪽 구릉 (2장)
  dungeon: new THREE.Vector2(900, 0)
}
export const CITY_R = 60
// 2장: 들판의 선돌 세 개
export const RUNE_STONES = [new THREE.Vector2(-205, -250), new THREE.Vector2(-232, -176), new THREE.Vector2(-318, -264)]
export const BOUNDS = { minX: -420, maxX: 110, minZ: -290, maxZ: 270 }

// 길(흙길) 경로
const V = (x: number, z: number) => new THREE.Vector2(x, z)
export const PATHS: THREE.Vector2[][] = [
  // 서쪽 큰길: 도시 → 초소 → 갈림길 → 유적
  [V(-55, 0), V(-112, -6), V(-160, -20), V(-215, -30), V(-265, -55), V(-315, -75)],
  // 갈림길에서 남서쪽 늑대 언덕을 지나 바위 굴로
  [V(-160, -20), V(-180, 25), V(-230, 80), V(-290, 130), V(-345, 175)],
  // 초소에서 북쪽 국경 마을로, 다시 서쪽 용 유적으로
  [V(-112, -6), V(-120, -80), V(-140, -150), V(-150, -215), V(-230, -230), V(-300, -222), V(-360, -225)],
  // 동쪽 문 밖 (동쪽 제국으로 가는 길, 아직 막혀 있어요)
  [V(55, 0), V(100, -4)]
]

function distToSeg(p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) {
  const ab = b.clone().sub(a)
  const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()))
  return p.distanceTo(a.clone().add(ab.multiplyScalar(t)))
}
export function pathDist(x: number, z: number) {
  const p = new THREE.Vector2(x, z)
  let d = Infinity
  for (const path of PATHS) for (let i = 0; i < path.length - 1; i++) d = Math.min(d, distToSeg(p, path[i], path[i + 1]))
  return d
}

function flatten(h: number, x: number, z: number, cx: number, cz: number, r: number, level: number) {
  const d = Math.hypot(x - cx, z - cz)
  if (d < r) return level
  if (d < r + 18) return level + (h - level) * smooth((d - r) / 18)
  return h
}

export function heightAt(x: number, z: number): number {
  if (x > 600) return 0 // 던전 안
  let h = (fbm(x * 0.012, z * 0.012) - 0.45) * 26 + (fbm(x * 0.05 + 7, z * 0.05) - 0.5) * 3
  // 바깥쪽 경계로 갈수록 언덕이 높아져요
  const edge = Math.max(
    BOUNDS.minX + 25 - x, x - (BOUNDS.maxX - 10),
    BOUNDS.minZ + 25 - z, z - (BOUNDS.maxZ - 25)
  )
  if (edge > 0) h += edge * 1.2
  h = flatten(h, x, z, 0, 0, CITY_R + 4, 0)
  h = flatten(h, x, z, PLACES.portal.x, PLACES.portal.y, 14, 1.5)
  h = flatten(h, x, z, PLACES.den.x, PLACES.den.y, 10, 2)
  h = flatten(h, x, z, PLACES.watch.x, PLACES.watch.y, 9, 0.5)
  h = flatten(h, x, z, PLACES.border.x, PLACES.border.y, 30, 1)
  h = flatten(h, x, z, PLACES.dragon.x, PLACES.dragon.y, 28, 3)
  h = flatten(h, x, z, PLACES.grave.x, PLACES.grave.y, 16, 1.2)
  const pd = pathDist(x, z)
  if (pd < 6) h = h * (0.55 + 0.45 * smooth(pd / 6))
  return h
}

// 땅에 잔무늬를 넣는 반복 텍스처 (풀밭의 얼룩과 흙 알갱이)
function groundDetail() {
  const n = 256
  const cv = document.createElement('canvas')
  cv.width = cv.height = n
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(n, n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // 이음새 없이 반복되도록 주기 노이즈를 섞어요
    const fx = x / n, fy = y / n
    const tile = (s: number) => {
      const a = noise(fx * s, fy * s), b = noise((fx - 1) * s, fy * s), c = noise(fx * s, (fy - 1) * s), d = noise((fx - 1) * s, (fy - 1) * s)
      return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy
    }
    const v = 0.78 + tile(8) * 0.12 + tile(32) * 0.08 + hash(x, y) * 0.06
    const i = (y * n + x) * 4
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v * 255)
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export function buildTerrain(quality: 'low' | 'high') {
  const w = BOUNDS.maxX - BOUNDS.minX + 20, d = BOUNDS.maxZ - BOUNDS.minZ + 20
  const seg = quality === 'high' ? 380 : 220
  const geo = new THREE.PlaneGeometry(w, d, seg, Math.round(seg * d / w))
  geo.rotateX(-Math.PI / 2)
  geo.translate((BOUNDS.minX + BOUNDS.maxX) / 2, 0, (BOUNDS.minZ + BOUNDS.maxZ) / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const grassA = new THREE.Color(0x6fae4c), grassB = new THREE.Color(0x9cc25a)
  const dirt = new THREE.Color(0xc8a874), stone = new THREE.Color(0xb9b3a6), rock = new THREE.Color(0x8a8578)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    const h = heightAt(x, z)
    pos.setY(i, h)
    c.copy(grassA).lerp(grassB, fbm(x * 0.04, z * 0.04))
    if (h > 16) c.lerp(rock, Math.min(1, (h - 16) / 10))
    const pd = pathDist(x, z)
    if (pd < 3.2) c.lerp(dirt, 1 - pd / 3.2 * 0.6)
    if (Math.hypot(x, z) < CITY_R + 2) c.copy(stone).lerp(dirt, fbm(x * 0.3, z * 0.3) * 0.3)
    colors.set([Math.min(1, c.r * 1.12), Math.min(1, c.g * 1.12), Math.min(1, c.b * 1.12)], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 7, pos.getZ(i) / 7)
  geo.computeVertexNormals()
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: groundDetail() })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  return mesh
}
