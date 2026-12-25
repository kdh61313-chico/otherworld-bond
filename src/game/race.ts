// 탈것 경주: 교역 도시 북문 밖에서 시작해 들판의 고리 12개를 차례로 지나 돌아와요.
import * as THREE from 'three'
import type { SaveData } from '../save'
import type { Rarity } from '../data'
import { WATER_Y } from '../world/terrain'

export const RACE_NPC = { x: 7, z: -119 }
const START = { x: 0, z: -128 }
const PLAN: [number, number][] = [[22, 165], [50, 190], [72, 215], [55, 265], [28, 290], [0, 275], [-28, 290], [-55, 265], [-72, 215], [-50, 190], [-22, 165]]
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`

export interface RaceHost {
  readonly save: SaveData
  scene: THREE.Scene
  player(): { pos: THREE.Vector3; dead: boolean }
  groundAt(x: number, z: number): number
  riding(): boolean
  toast(m: string): void
  banner(t: string, sub: string): void
  talk(lines: string[], done?: () => void): void
  choose(title: string, note: string, rows: { label: string; sub?: string; run: () => void }[]): void
  giveGold(n: number): void
  give(id: string, n: number): void
  giveWeapon(r: Rarity): void
  burst(p: THREE.Vector3, color: number): void
  persist(): void
}

export class Race {
  private pts: THREE.Vector3[] = []
  private len = 0
  private group: THREE.Group | null = null
  private rings: THREE.Mesh[] = []
  private beam: THREE.Mesh | null = null
  private hud: HTMLDivElement | null = null
  active = false
  private next = 0
  private t = 0
  private count = 0
  private clock = 0

  constructor(private h: RaceHost) {}

  /** 코스: 물이나 너무 가파른 곳이면 도시 쪽으로 당겨요 */
  course() {
    if (this.pts.length) return this.pts
    const h = this.h, out: THREE.Vector3[] = []
    let prevY = h.groundAt(START.x, START.z)
    for (const [deg, r0] of PLAN) {
      // 물이나 가파른 곳이면 둘레를 조금씩 옮겨 봐요 (성벽 가까이로는 오지 않게)
      const at = (dr: number, da: number) => { const r = Math.max(140, r0 + dr), a = ((deg + da) * Math.PI) / 180, x = Math.sin(a) * r, z = -Math.cos(a) * r; return [x, h.groundAt(x, z), z] }
      let [x, y, z] = at(0, 0)
      search: for (const dr of [0, 20, -15, 40, -30, 60]) for (const da of [0, 6, -6, 12, -12]) {
        const c = at(dr, da)
        if (c[1] > WATER_Y + 0.6 && Math.abs(c[1] - prevY) < 22) { [x, y, z] = c; break search }
      }
      const last = out[out.length - 1]
      if (last && Math.hypot(last.x - x, last.z - z) < 40) continue
      out.push(new THREE.Vector3(x, y, z)); prevY = y
    }
    out.push(new THREE.Vector3(START.x, h.groundAt(START.x, START.z), START.z - 4))
    this.pts = out
    let L = Math.hypot(out[0].x - START.x, out[0].z - START.z)
    for (let i = 1; i < out.length; i++) L += Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z)
    this.len = L
    return out
  }
  /** 메달 기준 (초) */
  goals() { this.course(); return { gold: Math.round(this.len / 11.5), silver: Math.round(this.len / 9.8), limit: Math.round(this.len / 5) } }

  talk() {
    const h = this.h, s = h.save, g = this.goals(), best = s.racing?.best
    const medal = s.racing?.medal ?? 0
    h.choose('들판 경주', `고리 ${this.pts.length}개를 차례로 지나 북문 앞으로 돌아와요. 금 ${fmt(g.gold)} · 은 ${fmt(g.silver)} · 제한 ${fmt(g.limit)}${best ? ` · 최고 기록 ${fmt(best)}` : ''}`, [
      { label: '경주 시작', sub: h.riding() ? '탈것을 탄 채로 출발해요' : '먼저 탈것을 불러 타세요 (G)', run: () => this.start() },
      { label: '보상 안내', sub: `처음 동메달 금화 1500 · 처음 은메달 짐승 알 · 처음 금메달 영웅 무기와 칭호${medal ? ` (지금 ${['', '동', '은', '금'][medal]}메달)` : ''}`, run: () => h.talk(['타냐: 하루에 처음 완주하면 금화 400을 더 줘요. 기록을 깨면 이름을 게시판에 걸어 드리죠!']) },
    ])
  }

  start() {
    const h = this.h
    if (!h.riding()) return h.talk(['타냐: 두 발로 뛰려고요? 탈것을 불러서 타고 오세요. (G)'])
    if (this.active) return
    this.course(); this.build()
    this.active = true; this.next = 0; this.t = 0; this.count = 3; this.clock = 0
    h.banner('3', '고리를 차례로 지나가세요')
  }

  private build() {
    this.clear()
    const g = new THREE.Group(), h = this.h
    this.pts.forEach((p, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.32, 10, 40), new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }))
      m.position.set(p.x, p.y + 3.2, p.z)
      const n = this.pts[i + 1] ?? this.pts[i - 1]
      m.lookAt(n.x, p.y + 3.2, n.z); if (!this.pts[i + 1]) m.rotateY(Math.PI)
      g.add(m); this.rings.push(m)
    })
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
    g.add(this.beam)
    h.scene.add(g); this.group = g
    this.hud = document.createElement('div'); this.hud.className = 'race-hud'; document.body.appendChild(this.hud)
    this.mark()
  }
  private mark() {
    this.rings.forEach((r, i) => { const m = r.material as THREE.MeshBasicMaterial; m.opacity = i === this.next ? 0.95 : i === this.next + 1 ? 0.35 : i < this.next ? 0 : 0.12; m.color.setHex(i === this.pts.length - 1 ? 0x8affc8 : 0xffd76a) })
    const p = this.pts[this.next]
    if (p && this.beam) this.beam.position.set(p.x, p.y + 30, p.z)
  }
  private clear() {
    if (this.group) { this.h.scene.remove(this.group); this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } }) }
    this.group = null; this.rings = []; this.beam = null
    this.hud?.remove(); this.hud = null
  }

  /** 지금 가야 할 고리 (나침반 표시용) */
  target() { return this.active ? this.pts[this.next] : null }

  update(dt: number) {
    if (!this.active) return
    const h = this.h, p = h.player()
    this.clock += dt
    for (const r of this.rings) r.rotation.z += dt * 0.6
    if (this.count > 0) {
      const c = Math.ceil(3 - this.clock)
      if (c < this.count) { this.count = c; if (c > 0) h.banner(String(c), '고리를 차례로 지나가세요'); else h.banner('출발!', '') }
      if (this.hud) this.hud.innerHTML = `<b>${Math.max(1, c)}</b>`
      return
    }
    this.t += dt
    const g = this.goals()
    if (this.hud) this.hud.innerHTML = `<b>${fmt(this.t)}</b><span>고리 ${this.next} / ${this.pts.length}</span><small>금 ${fmt(g.gold)} · 은 ${fmt(g.silver)}</small>`
    if (p.dead || !h.riding()) return this.fail(p.dead ? '쓰러져서 경주가 끝났어요' : '탈것에서 내려서 경주가 끝났어요')
    if (this.t > g.limit) return this.fail('제한 시간을 넘겼어요')
    const q = this.pts[this.next]
    if (Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < 6.5 && Math.abs(p.pos.y - q.y) < 8) {
      h.burst(new THREE.Vector3(q.x, q.y + 3.2, q.z), this.next === this.pts.length - 1 ? 0x8affc8 : 0xffd76a)
      this.next++
      if (this.next >= this.pts.length) return this.finish()
      this.mark()
    }
  }

  private fail(msg: string) {
    this.active = false; this.clear()
    this.h.toast(msg)
  }

  /** 시험용: 지금 고리를 지난 것으로 */
  passForTest() { if (this.active && this.count <= 0) { const q = this.pts[this.next]; const p = this.h.player().pos; p.set(q.x, q.y, q.z) } }

  private finish() {
    const h = this.h, s = h.save, g = this.goals(), t = this.t
    this.active = false; this.clear()
    s.racing ??= {}
    const medal = t <= g.gold ? 3 : t <= g.silver ? 2 : 1
    const was = s.racing.medal ?? 0, newBest = !s.racing.best || t < s.racing.best
    if (newBest) s.racing.best = Math.round(t * 100) / 100
    const got: string[] = []
    if (medal > was) {
      for (let m = was + 1; m <= medal; m++) {
        if (m === 1) { h.giveGold(1500); got.push('금화 1500') }
        if (m === 2) { h.give('pet_egg', 1); got.push('짐승 알') }
        if (m === 3) { h.giveWeapon('영웅'); got.push('영웅 무기, 칭호 「바람을 가르는 자」') }
      }
      s.racing.medal = medal
    }
    if (s.racing.day !== dayKey()) { s.racing.day = dayKey(); h.giveGold(400); got.push('오늘의 완주 금화 400') }
    h.persist()
    h.banner(`${['', '동', '은', '금'][medal]}메달 · ${fmt(t)}`, newBest ? '새 최고 기록!' : `최고 기록 ${fmt(s.racing.best!)}`)
    if (got.length) setTimeout(() => h.toast(`경주 보상: ${got.join(', ')}`), 2500)
  }
}
