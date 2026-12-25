// 겨울 축제: 12월 15일 ~ 1월 7일 동안 교역 도시 공원에 큰 트리가 서고, 몬스터가 눈꽃 결정을 떨어뜨려요.
import * as THREE from 'three'
import type { SaveData } from '../save'
import type { Rarity } from '../data'

export const FEST_TREE = { x: 55, z: -45 }
export const FEST_NPC = { x: 50.6, z: -40.8 }

/** 오늘이 축제 기간인지 (12/15 ~ 1/7) */
export function festivalOn(d = new Date()) {
  const m = d.getMonth() + 1, day = d.getDate()
  return (m === 12 && day >= 15) || (m === 1 && day <= 7)
}
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }

export interface FestHost {
  readonly save: SaveData
  scene: THREE.Scene
  groundAt(x: number, z: number): number
  give(id: string, n: number): void
  giveGold(n: number): void
  giveWeapon(r: Rarity): void
  count(id: string): number
  take(id: string, n: number): void
  toast(m: string): void
  banner(t: string, sub: string): void
  talk(lines: string[], done?: () => void): void
  choose(title: string, note: string, rows: { label: string; sub?: string; run: () => void }[]): void
  persist(): void
}

const EXCHANGE: { need: number; label: string; sub: string; run: (h: FestHost) => void }[] = [
  { need: 10, label: '회복약 5개', sub: '눈꽃 결정 10개', run: (h) => h.give('potion', 5) },
  { need: 25, label: '숫돌 5개 + 변이 조각 3개', sub: '눈꽃 결정 25개', run: (h) => { h.give('whetstone', 5); h.give('mutant_shard', 3) } },
  { need: 40, label: '용왕 수라상 재료 (달빛잎 3개 + 금화 1500)', sub: '눈꽃 결정 40개', run: (h) => { h.give('moonleaf', 3); h.giveGold(1500) } },
  { need: 30, label: '빛나는 알 (희귀 펫이 잘 나와요)', sub: '눈꽃 결정 30개', run: (h) => h.give('pet_egg_gold', 1) },
  { need: 60, label: '영웅 무기 상자', sub: '눈꽃 결정 60개', run: (h) => h.giveWeapon('영웅') },
  { need: 150, label: '전설 무기 상자', sub: '눈꽃 결정 150개', run: (h) => h.giveWeapon('전설') },
]

export class Festival {
  readonly on: boolean
  private group: THREE.Group | null = null
  private bulbs: THREE.MeshBasicMaterial[] = []
  private star: THREE.Mesh | null = null
  private flakes: THREE.Points | null = null
  private fpos: Float32Array | null = null
  private t = 0

  constructor(private h: FestHost, force = false) {
    this.on = force || festivalOn()
    if (this.on) this.build()
  }

  /** 축제 장식: 큰 트리, 별, 전구, 눈사람, 선물 상자, 트리 주변에만 내리는 눈 */
  private build() {
    const h = this.h, g = new THREE.Group()
    const { x, z } = FEST_TREE, y = h.groundAt(x, z)
    g.position.set(x, y, z)
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 2.2, 10), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 }))
    trunk.position.y = 1.1; g.add(trunk)
    const leaf = new THREE.MeshStandardMaterial({ color: 0x1f5a34, roughness: 0.85 })
    const snowM = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.6 })
    const tiers = [[3.6, 3.4, 1.8], [2.9, 3.0, 4.0], [2.1, 2.7, 6.0], [1.3, 2.3, 7.8]]
    for (const [r, hgt, at] of tiers) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, hgt, 14), leaf); c.position.y = at + hgt / 2; c.castShadow = true; g.add(c)
      // 가지 끝에 쌓인 눈
      const s = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, hgt * 0.32, 14), snowM); s.position.y = at + hgt * 0.84; g.add(s)
    }
    // 꼭대기 별
    this.star = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb830, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.3 }))
    this.star.position.y = 10.6; g.add(this.star)
    // 장식 공과 전구 (나선을 따라)
    const cols = [0xd8302a, 0xffd76a, 0x4aa0ff, 0xf4f0e8, 0x7ad86a, 0xff7ad0]
    const ballG = new THREE.SphereGeometry(0.22, 10, 8), bulbG = new THREE.SphereGeometry(0.09, 6, 5)
    for (let i = 0; i < 56; i++) {
      const k = i / 56, hy = 2.2 + k * 7.6, rr = 3.5 * (1 - k * 0.86) + 0.15, a = i * 2.4
      if (i % 2 === 0) {
        const b = new THREE.Mesh(ballG, new THREE.MeshStandardMaterial({ color: cols[i % cols.length], metalness: 0.6, roughness: 0.25 }))
        b.position.set(Math.cos(a) * rr, hy, Math.sin(a) * rr); g.add(b)
      }
      const m = new THREE.MeshBasicMaterial({ color: cols[(i * 7) % cols.length] })
      this.bulbs.push(m)
      const bl = new THREE.Mesh(bulbG, m); const a2 = a + 1.2; bl.position.set(Math.cos(a2) * (rr + 0.05), hy + 0.3, Math.sin(a2) * (rr + 0.05)); g.add(bl)
    }
    // 선물 상자
    const ribbon = new THREE.MeshStandardMaterial({ color: 0xffd76a, metalness: 0.5, roughness: 0.4 })
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + 0.3, r = 2.6 + (i % 3) * 0.5, s = 0.55 + (i % 3) * 0.2
      const box = new THREE.Group()
      box.add(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshStandardMaterial({ color: cols[(i + 2) % cols.length], roughness: 0.6 })))
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 1.02, s * 0.16), ribbon), r2 = new THREE.Mesh(new THREE.BoxGeometry(s * 0.16, s * 1.02, s * 1.02), ribbon)
      box.add(r1, r2)
      box.position.set(Math.cos(a) * r, s / 2, Math.sin(a) * r); box.rotation.y = a * 1.7; g.add(box)
    }
    // 눈사람
    const sm = new THREE.Group()
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), snowM), b2 = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 12), snowM), b3 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), snowM)
    b1.position.y = 0.7; b2.position.y = 1.7; b3.position.y = 2.45
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.35, 8), new THREE.MeshStandardMaterial({ color: 0xff8a2a })); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.45, 0.42)
    const coal = new THREE.MeshStandardMaterial({ color: 0x1a1a1a })
    for (const sx of [-0.12, 0.12]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), coal); e.position.set(sx, 2.55, 0.32); sm.add(e) }
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.4, 14), coal); hat.position.y = 2.88
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16), coal); brim.position.y = 2.7
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.09, 8, 20), new THREE.MeshStandardMaterial({ color: 0xd8302a })); scarf.rotation.x = Math.PI / 2; scarf.position.y = 2.15
    sm.add(b1, b2, b3, nose, hat, brim, scarf)
    sm.position.set(-5.2, 0, 2.4); sm.rotation.y = 0.6; g.add(sm)
    // 트리 둘레의 눈 깔린 바닥
    const disc = new THREE.Mesh(new THREE.CircleGeometry(5, 40), snowM); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.06; disc.receiveShadow = true; g.add(disc)
    // 따뜻한 불빛
    const lamp = new THREE.PointLight(0xffc878, 18, 22, 1.6); lamp.position.y = 6; g.add(lamp)
    // 트리 주변에만 내리는 눈
    const N = 260; this.fpos = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) { this.fpos[i * 3] = (Math.random() - 0.5) * 30; this.fpos[i * 3 + 1] = Math.random() * 14; this.fpos[i * 3 + 2] = (Math.random() - 0.5) * 30 }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(this.fpos, 3))
    this.flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.85, depthWrite: false }))
    this.flakes.frustumCulled = false; g.add(this.flakes)
    h.scene.add(g)
    this.group = g
  }

  colliders(): { x: number; z: number; r: number }[] {
    return this.on ? [{ x: FEST_TREE.x, z: FEST_TREE.z, r: 3.4 }, { x: FEST_TREE.x - 5.2, z: FEST_TREE.z + 2.4, r: 0.8 }] : []
  }

  update(dt: number) {
    if (!this.group) return
    this.t += dt
    if (this.star) { this.star.rotation.y += dt * 1.2; (this.star.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.3 + Math.sin(this.t * 3) * 0.4 }
    // 전구가 차례로 깜빡여요
    for (let i = 0; i < this.bulbs.length; i++) { const on = Math.sin(this.t * 2.6 + i * 0.9) > -0.2; this.bulbs[i].color.setScalar(0); this.bulbs[i].color.setHex(on ? [0xff4a3a, 0xffd76a, 0x6ab8ff, 0xffffff, 0x8aff7a, 0xff8ad8][(i * 7) % 6] : 0x2a2a2a) }
    if (this.fpos && this.flakes) {
      const p = this.fpos
      for (let i = 0; i < p.length; i += 3) { p[i + 1] -= dt * (0.9 + (i % 7) * 0.08); p[i] += Math.sin(this.t + i) * dt * 0.2; if (p[i + 1] < 0) p[i + 1] = 14 }
      ;(this.flakes.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    }
  }

  /** 몬스터를 쓰러뜨리면 가끔 눈꽃 결정 */
  onKill(rank?: string) {
    if (!this.on) return
    const p = rank === 'rare' ? 1 : rank === 'elite' ? 0.8 : 0.2
    if (Math.random() < p) this.h.give('snowflake', rank === 'rare' ? 8 : rank === 'elite' ? 3 : 1)
  }

  talk() {
    const h = this.h, s = h.save
    s.fest ??= {}
    const have = h.count('snowflake')
    const rows: { label: string; sub?: string; run: () => void }[] = []
    if (s.fest.day !== dayKey()) rows.push({ label: '🎁 오늘의 축제 선물 받기', sub: '하루에 한 번', run: () => this.gift() })
    for (const e of EXCHANGE) rows.push({ label: e.label, sub: `${e.sub} (가진 것 ${have}개)`, run: () => {
      if (h.count('snowflake') < e.need) return h.toast(`눈꽃 결정이 ${e.need - h.count('snowflake')}개 모자라요`)
      h.take('snowflake', e.need); e.run(h); s.fest!.spent = (s.fest!.spent ?? 0) + e.need; h.persist(); h.toast(`교환했어요: ${e.label}`)
    } })
    if (!s.fest.title) rows.push({ label: '축제 칭호 「눈꽃의 친구」', sub: '눈꽃 결정을 모두 합쳐 100개 교환하면 받아요', run: () => {
      if ((s.fest!.spent ?? 0) < 100) return h.toast(`지금까지 ${s.fest!.spent ?? 0}개 교환했어요. 100개를 채우면 받을 수 있어요`)
      s.fest!.title = true; h.persist(); h.banner('「눈꽃의 친구」', '업적 창에서 칭호를 달 수 있어요')
    } })
    h.choose('겨울 축제', '몬스터를 쓰러뜨리면 가끔 눈꽃 결정이 나와요. 1월 7일까지 열려요.', rows)
  }

  private gift() {
    const h = this.h, s = h.save
    s.fest!.day = dayKey(); s.fest!.days = (s.fest!.days ?? 0) + 1
    const gold = 500 + Math.floor(Math.random() * 6) * 100
    h.giveGold(gold); h.give('snowflake', 5); h.give('potion', 3)
    const bonus = Math.random()
    if (bonus < 0.15) h.giveWeapon('영웅')
    else if (bonus < 0.5) h.give('whetstone', 3)
    else h.give('moonleaf', 2)
    h.persist()
    h.talk([`루미: 메리 크리스마스! 오늘의 선물이에요. 금화 ${gold}, 눈꽃 결정 5개, 회복약 3개${bonus < 0.15 ? ', 그리고 영웅 무기!' : bonus < 0.5 ? ', 숫돌 3개' : ', 달빛잎 2개'}.`, '루미: 내일 또 오면 다른 선물을 줄게요.'])
  }
}
