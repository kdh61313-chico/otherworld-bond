// 땅마다 다른 공기: 눈, 모래바람, 화산재와 불티, 버섯 홀씨, 꽃가루, 정글 비
// 이름은 띄우지 않아요. 플레이어는 하늘에서 떨어지는 것과 안개로 그 땅을 느껴요
import * as THREE from 'three'

export type WeatherKind = 'none' | 'snow' | 'sand' | 'ash' | 'spore' | 'pollen' | 'rain'
const N = 1400, BOX = 70, HGT = 34

interface Look { color: number; size: number; opacity: number; fall: number; drift: number; sway: number; blend: THREE.Blending; count: number; streak?: boolean }
const LOOK: Record<Exclude<WeatherKind, 'none'>, Look> = {
  snow: { color: 0xffffff, size: 0.16, opacity: 0.95, fall: 1.6, drift: 0.8, sway: 0.6, blend: THREE.NormalBlending, count: 1400 },
  sand: { color: 0xe0b878, size: 0.09, opacity: 0.7, fall: 0.2, drift: 9, sway: 0.8, blend: THREE.NormalBlending, count: 1400 },
  ash: { color: 0x8a8480, size: 0.12, opacity: 0.85, fall: 0.7, drift: 0.9, sway: 0.5, blend: THREE.NormalBlending, count: 1100 },
  spore: { color: 0xc8a0ff, size: 0.12, opacity: 0.9, fall: -0.15, drift: 0.25, sway: 0.7, blend: THREE.AdditiveBlending, count: 500 },
  pollen: { color: 0xfff0a0, size: 0.07, opacity: 0.8, fall: 0.05, drift: 0.6, sway: 0.5, blend: THREE.AdditiveBlending, count: 400 },
  rain: { color: 0xb8d0e8, size: 0.06, opacity: 0.55, fall: 22, drift: 1, sway: 0, blend: THREE.NormalBlending, count: 1400, streak: true },
}

export class Weather {
  readonly points: THREE.Points
  private pos = new Float32Array(N * 3)
  private seed = new Float32Array(N)
  private mat: THREE.PointsMaterial
  private embers: THREE.Points
  private epos = new Float32Array(160 * 3)
  kind: WeatherKind = 'none'
  private amt = 0 // 지금 얼마나 짙은지 (바뀔 때 천천히 사라졌다 나타나요)
  private want: WeatherKind = 'none'
  private t = 0

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < N; i++) { this.pos[i * 3] = (Math.random() - 0.5) * BOX; this.pos[i * 3 + 1] = Math.random() * HGT; this.pos[i * 3 + 2] = (Math.random() - 0.5) * BOX; this.seed[i] = Math.random() * 100 }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.mat = new THREE.PointsMaterial({ size: 0.12, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true, fog: true })
    this.points = new THREE.Points(g, this.mat)
    this.points.frustumCulled = false
    this.points.visible = false
    scene.add(this.points)
    // 화산에서 올라오는 불티
    for (let i = 0; i < 160; i++) { this.epos[i * 3] = (Math.random() - 0.5) * BOX; this.epos[i * 3 + 1] = Math.random() * HGT; this.epos[i * 3 + 2] = (Math.random() - 0.5) * BOX }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(this.epos, 3))
    this.embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xff7a2a, size: 0.14, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.embers.frustumCulled = false
    this.embers.visible = false
    scene.add(this.embers)
  }

  set(kind: WeatherKind) { this.want = kind }

  /** 안개를 얼마나 당길지 (1 = 그대로) */
  fogScale() {
    const k = this.amt
    return this.kind === 'sand' ? 1 - k * 0.55 : this.kind === 'ash' ? 1 - k * 0.45 : this.kind === 'rain' ? 1 - k * 0.35 : this.kind === 'snow' ? 1 - k * 0.3 : this.kind === 'spore' ? 1 - k * 0.3 : 1
  }

  update(dt: number, center: THREE.Vector3) {
    this.t += dt
    // 다른 날씨로 바뀌면 지금 것을 걷어낸 다음 새 것을 들여와요
    if (this.want !== this.kind) { this.amt = Math.max(0, this.amt - dt * 0.6); if (this.amt === 0) { this.kind = this.want; this.restyle() } }
    else if (this.kind !== 'none') this.amt = Math.min(1, this.amt + dt * 0.35)
    const on = this.kind !== 'none' && this.amt > 0.01
    this.points.visible = on
    this.embers.visible = on && this.kind === 'ash'
    if (!on) return
    const L = LOOK[this.kind as Exclude<WeatherKind, 'none'>]
    this.mat.opacity = L.opacity * this.amt
    this.points.position.set(Math.floor(center.x), Math.floor(center.y) - 8, Math.floor(center.z))
    const ox = this.points.position.x, oz = this.points.position.z
    const p = this.pos, hb = BOX / 2
    const gust = 0.6 + Math.sin(this.t * 0.4) * 0.4
    for (let i = 0; i < L.count; i++) {
      const s = this.seed[i], j = i * 3
      p[j] += (L.drift * (this.kind === 'sand' ? gust : 0.4) + Math.sin(this.t * L.sway + s) * L.sway) * dt
      p[j + 1] -= L.fall * (0.7 + (s % 1) * 0.6) * dt
      p[j + 2] += (Math.cos(this.t * L.sway * 0.8 + s * 1.7) * L.sway + (this.kind === 'sand' ? L.drift * 0.35 * gust : 0)) * dt
      // 자리를 옮겨도 입자는 땅에 붙어 있는 것처럼 보이게, 상자 안에서 돌려요
      const wx = p[j] + ox, wz = p[j + 2] + oz
      if (wx - center.x > hb) p[j] -= BOX; else if (wx - center.x < -hb) p[j] += BOX
      if (wz - center.z > hb) p[j + 2] -= BOX; else if (wz - center.z < -hb) p[j + 2] += BOX
      if (p[j + 1] < 0) p[j + 1] += HGT; else if (p[j + 1] > HGT) p[j + 1] -= HGT
    }
    ;(this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    if (this.kind === 'ash') {
      const e = this.epos
      ;(this.embers.material as THREE.PointsMaterial).opacity = 0.9 * this.amt
      this.embers.position.copy(this.points.position)
      for (let i = 0; i < 160; i++) {
        const j = i * 3
        e[j + 1] += (1.2 + (i % 5) * 0.3) * dt; e[j] += Math.sin(this.t * 2 + i) * 0.4 * dt
        if (e[j + 1] > HGT) { e[j + 1] = 0; e[j] = (Math.random() - 0.5) * BOX; e[j + 2] = (Math.random() - 0.5) * BOX }
      }
      ;(this.embers.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    }
  }

  private restyle() {
    if (this.kind === 'none') return
    const L = LOOK[this.kind]
    this.mat.color.set(L.color); this.mat.size = L.size; this.mat.blending = L.blend; this.mat.needsUpdate = true
    this.points.geometry.setDrawRange(0, L.count)
  }
}
