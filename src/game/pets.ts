// 펫의 모습(도형으로 만든 작은 동물)과 따라다니기, 펫 창
import * as THREE from 'three'
import type { SaveData } from '../save'
import { PETS, PET_MAX, petDef, petBonus, rollPet, STAT_NAME, type PetStat } from '../petdata'

export interface PetHost {
  readonly save: SaveData
  scene: THREE.Scene
  player(): { pos: THREE.Vector3; yaw: number; boat: unknown }
  groundAt(x: number, z: number): number
  count(id: string): number
  take(id: string, n: number): void
  giveGold(n: number): void
  banner(t: string, sub: string): void
  toast(m: string): void
  recalc(): void
  sparkle(p: THREE.Vector3, color: number): void
}

const std = (c: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o })
const S = (r: number, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o }
const C = (r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); return o }
const eyes = (g: THREE.Group, y: number, z: number, dx: number, r = 0.045) => { const m = std(0x111111, { roughness: 0.2 }); for (const s of [-1, 1]) g.add(S(r, m, s * dx, y, z)) }

/** 펫마다 다른 모습. 앞쪽이 +z 예요 */
export function petMesh(id: string): THREE.Group {
  const g = new THREE.Group()
  if (id === 'fox' || id === 'cat') {
    const fox = id === 'fox', fur = std(fox ? 0xd8642a : 0xc8b8a0), white = std(0xf4eee4), dark = std(fox ? 0x2a1a12 : 0x5a4a3a)
    g.add(S(0.26, fur, 0, 0.32, 0, 1, 0.85, 1.35))
    g.add(S(0.2, fur, 0, 0.58, 0.3), S(0.1, white, 0, 0.5, 0.45, 1, 0.8, 1.2))
    g.add(C(0.07, fox ? 0.22 : 0.15, fur, -0.11, 0.78, 0.28), C(0.07, fox ? 0.22 : 0.15, fur, 0.11, 0.78, 0.28))
    g.add(S(0.03, dark, 0, 0.53, 0.53))
    eyes(g, 0.62, 0.46, 0.08)
    for (const [x, z] of [[-0.12, 0.2], [0.12, 0.2], [-0.12, -0.2], [0.12, -0.2]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.2, 6), dark); l.position.set(x, 0.1, z); g.add(l) }
    const tail = fox ? S(0.15, fur, 0, 0.42, -0.42, 0.9, 0.9, 1.9) : C(0.05, 0.45, fur, 0, 0.55, -0.35, -0.7)
    tail.name = 'tail'; g.add(tail)
    if (fox) g.add(S(0.07, white, 0, 0.5, -0.66))
    if (!fox) for (const z of [-0.1, 0.1]) g.add(S(0.1, std(0x7a5a3a), 0.1, 0.42, z, 1, 0.6, 0.8))
  } else if (id === 'turtle') {
    const shell = std(0x4a6a32, { roughness: 0.9 }), skin = std(0x9ab86a), moss = std(0x6aa040)
    g.add(S(0.32, shell, 0, 0.24, 0, 1, 0.6, 1.2), S(0.14, skin, 0, 0.24, 0.42))
    for (let i = 0; i < 5; i++) g.add(S(0.07, moss, Math.cos(i * 1.3) * 0.15, 0.42, Math.sin(i * 1.3) * 0.2, 1, 0.5, 1))
    for (const [x, z] of [[-0.24, 0.24], [0.24, 0.24], [-0.24, -0.24], [0.24, -0.24]]) g.add(S(0.08, skin, x, 0.1, z))
    eyes(g, 0.3, 0.53, 0.06, 0.03)
  } else if (id === 'slime') {
    const jelly = new THREE.MeshPhysicalMaterial({ color: 0x5ad8a0, roughness: 0.15, transmission: 0.3, transparent: true, opacity: 0.85, clearcoat: 1 })
    const b = S(0.34, jelly, 0, 0.3, 0, 1.1, 0.85, 1.1); b.name = 'body'; g.add(b)
    eyes(g, 0.38, 0.3, 0.1, 0.05)
    g.add(S(0.05, std(0xff9ab0), -0.18, 0.3, 0.27, 1, 0.6, 0.4), S(0.05, std(0xff9ab0), 0.18, 0.3, 0.27, 1, 0.6, 0.4))
  } else if (id === 'owl') {
    const f = std(0x8a7a9a), belly = std(0xe8e0d8), gold = std(0xffc84a, { emissive: 0x553300 })
    g.add(S(0.26, f, 0, 0.3, 0, 1, 1.15, 0.95), S(0.17, belly, 0, 0.26, 0.14, 1, 1.1, 0.6))
    for (const s of [-1, 1]) { g.add(S(0.08, gold, s * 0.1, 0.46, 0.2)); g.add(S(0.04, std(0x111111), s * 0.1, 0.46, 0.27)); const w = S(0.16, f, s * 0.26, 0.3, -0.02, 0.4, 1, 0.9); w.name = s < 0 ? 'wingL' : 'wingR'; g.add(w); g.add(C(0.05, 0.14, f, s * 0.14, 0.62, 0.02, 0, -s * 0.3)) }
    g.add(C(0.035, 0.08, std(0xe8a030), 0, 0.38, 0.27, Math.PI / 2))
  } else if (id === 'penguin') {
    const blk = std(0x1e2430), wht = std(0xf4f4f4), org = std(0xff9a2a)
    g.add(S(0.25, blk, 0, 0.36, 0, 1, 1.35, 0.95), S(0.2, wht, 0, 0.32, 0.08, 1, 1.25, 0.8), S(0.17, blk, 0, 0.7, 0))
    eyes(g, 0.74, 0.15, 0.07, 0.03)
    g.add(C(0.04, 0.1, org, 0, 0.68, 0.19, Math.PI / 2), S(0.07, org, -0.1, 0.03, 0.08, 1, 0.4, 1.4), S(0.07, org, 0.1, 0.03, 0.08, 1, 0.4, 1.4))
    for (const s of [-1, 1]) { const w = S(0.07, blk, s * 0.25, 0.4, 0, 0.5, 1.8, 0.9); w.name = s < 0 ? 'wingL' : 'wingR'; g.add(w) }
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 16), std(0xd8302a)); scarf.position.y = 0.56; scarf.rotation.x = Math.PI / 2; g.add(scarf)
  } else if (id === 'wisp') {
    const core = new THREE.MeshBasicMaterial({ color: 0xbfe8ff }), flame = new THREE.MeshBasicMaterial({ color: 0x4a9aff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
    g.add(S(0.16, core, 0, 0.3, 0))
    const f1 = S(0.28, flame, 0, 0.34, 0, 1, 1.4, 1); f1.name = 'flame'; g.add(f1)
    g.add(C(0.16, 0.5, flame, 0, 0.7, -0.05))
    eyes(g, 0.34, 0.14, 0.06, 0.035)
    const l = new THREE.PointLight(0x6ab8ff, 3, 6, 2); l.position.y = 0.3; g.add(l)
  } else {
    const sc = std(0xc83a3a, { roughness: 0.5 }), bel = std(0xf4d28a), horn = std(0xf4eee0), wing = std(0x8a2a2a, { side: THREE.DoubleSide })
    g.add(S(0.24, sc, 0, 0.34, 0, 1, 0.9, 1.3), S(0.16, bel, 0, 0.3, 0.12, 0.9, 0.9, 0.9), S(0.19, sc, 0, 0.62, 0.3), S(0.1, sc, 0, 0.56, 0.46, 1, 0.8, 1.1))
    eyes(g, 0.68, 0.43, 0.09, 0.04)
    g.add(C(0.04, 0.18, horn, -0.08, 0.84, 0.24, -0.4), C(0.04, 0.18, horn, 0.08, 0.84, 0.24, -0.4))
    const tail = C(0.08, 0.5, sc, 0, 0.32, -0.45, -Math.PI / 2); tail.name = 'tail'; g.add(tail)
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.55, 0.25); sh.lineTo(0.45, -0.05); sh.lineTo(0.3, 0.02); sh.lineTo(0.18, -0.12); sh.lineTo(0, 0)
      const w = new THREE.Mesh(new THREE.ShapeGeometry(sh), wing); w.scale.x = s; w.position.set(s * 0.12, 0.5, -0.05); w.rotation.y = s * -0.2; w.name = s < 0 ? 'wingL' : 'wingR'; g.add(w)
    }
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true })
  g.scale.setScalar(1.35)
  return g
}

export class Pets {
  private mesh: THREE.Group | null = null
  private cur = ''
  private t = 0
  private vel = new THREE.Vector3()

  constructor(private h: PetHost) {}

  private get s() { return this.h.save }
  private ensure() {
    const id = this.s.pets?.active ?? ''
    if (id === this.cur) return
    if (this.mesh) { this.h.scene.remove(this.mesh); this.mesh.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } }); this.mesh = null }
    this.cur = id
    if (!id) return
    this.mesh = petMesh(id)
    const p = this.h.player().pos
    this.mesh.position.set(p.x - 1, p.y, p.z - 1)
    this.h.scene.add(this.mesh)
  }

  update(dt: number) {
    this.ensure()
    const m = this.mesh
    if (!m) return
    this.t += dt
    const pl = this.h.player(), d = petDef(this.cur)!
    m.visible = !pl.boat
    // 주인공의 왼쪽 뒤를 따라와요
    const tx = pl.pos.x - Math.sin(pl.yaw) * 1.6 + Math.cos(pl.yaw) * 1.1, tz = pl.pos.z - Math.cos(pl.yaw) * 1.6 - Math.sin(pl.yaw) * 1.1
    const dx = tx - m.position.x, dz = tz - m.position.z, dist = Math.hypot(dx, dz)
    if (dist > 14) { m.position.set(tx, pl.pos.y, tz); this.vel.set(0, 0, 0) }
    const want = dist > 0.4 ? Math.min(9, dist * 2.4) : 0
    this.vel.x += ((dist > 0.01 ? (dx / dist) * want : 0) - this.vel.x) * Math.min(1, dt * 6)
    this.vel.z += ((dist > 0.01 ? (dz / dist) * want : 0) - this.vel.z) * Math.min(1, dt * 6)
    m.position.x += this.vel.x * dt; m.position.z += this.vel.z * dt
    const sp = Math.hypot(this.vel.x, this.vel.z)
    const gy = Math.max(this.h.groundAt(m.position.x, m.position.z), pl.pos.y - 3)
    const fly = d.fly ? 1.5 + Math.sin(this.t * 2.2) * 0.15 : 0
    const hop = !d.fly && sp > 0.6 ? Math.abs(Math.sin(this.t * 11)) * 0.12 : 0
    m.position.y += (gy + fly + hop - m.position.y) * Math.min(1, dt * 10)
    const face = sp > 0.3 ? Math.atan2(this.vel.x, this.vel.z) : pl.yaw
    let dy = face - m.rotation.y; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2
    m.rotation.y += dy * Math.min(1, dt * 7)
    // 작은 움직임
    const wl = m.getObjectByName('wingL'), wr = m.getObjectByName('wingR'), tail = m.getObjectByName('tail'), body = m.getObjectByName('body'), fl = m.getObjectByName('flame')
    const flap = Math.sin(this.t * (d.fly ? 14 : 3)) * (d.fly ? 0.6 : 0.15)
    if (wl) wl.rotation.z = flap; if (wr) wr.rotation.z = -flap
    if (tail) tail.rotation.y = Math.sin(this.t * 4) * 0.35
    if (body) { const k = 1 + Math.sin(this.t * 5) * 0.06; body.scale.set(1.1 * k, 0.85 / k, 1.1 * k) }
    if (fl) fl.scale.set(1 + Math.sin(this.t * 9) * 0.1, 1.4 + Math.sin(this.t * 7) * 0.2, 1)
  }

  hatch(egg: string) {
    const h = this.h, s = this.s
    if (h.count(egg) < 1) return h.toast('알이 없어요')
    h.take(egg, 1)
    s.pets ??= { own: {} }
    const p = rollPet(egg), lv = s.pets.own[p.id] ?? 0
    if (lv >= PET_MAX) { h.giveGold(800); h.banner(`${p.name}`, `이미 최고 레벨이라 금화 800으로 바꿨어요`) }
    else {
      s.pets.own[p.id] = lv + 1
      h.banner(lv ? `${p.name} Lv.${lv + 1}` : `「${p.name}」이(가) 깨어났어요!`, lv ? '같은 펫이 나와서 레벨이 올랐어요' : `${p.rarity} 펫 · 펫 창에서 데리고 다닐 수 있어요`)
      if (!s.pets.active) s.pets.active = p.id
    }
    h.sparkle(h.player().pos.clone(), p.rarity === '전설' ? 0xffb830 : p.rarity === '희귀' ? 0x9a6aff : 0x8ad8ff)
    h.recalc()
  }

  act(a: string, v: string) {
    const s = this.s
    if (a === 'pet_use' && s.pets?.own[v]) { s.pets.active = v; this.h.recalc(); this.h.toast(`${petDef(v)!.name}을(를) 데리고 다녀요`) }
    else if (a === 'pet_off' && s.pets) { s.pets.active = undefined; this.h.recalc() }
    else if (a === 'pet_hatch') this.hatch(v)
    else return false
    return true
  }

  html(esc: (s: string) => string) {
    const s = this.s, own = s.pets?.own ?? {}, act = s.pets?.active
    const RC: Record<string, string> = { 일반: '#c8c4b8', 고급: '#6ad86a', 희귀: '#6aa8ff', 전설: '#ffb830' }
    const fmt = (b: Partial<Record<PetStat, number>>) => Object.entries(b).map(([k, v]) => `${STAT_NAME[k as PetStat]} +${v}${k === 'crit' ? '%p' : '%'}`).join(', ')
    const eggs = [['pet_egg', '짐승 알'], ['pet_egg_gold', '빛나는 알']].map(([id, n]) => `<div class="srow"><span><b>${n}</b> <small class="note">${id === 'pet_egg' ? '희귀 몬스터·정예·균열에서 가끔' : '희귀 펫이 잘 나와요'}</small></span><span class="note">${this.h.count(id)}개</span><button class="btn" data-act="pet_hatch" data-v="${id}" ${this.h.count(id) ? '' : 'disabled'}>부화</button></div>`).join('')
    const rows = PETS.map((p) => {
      const lv = own[p.id]
      if (!lv) return `<div class="srow pet-none"><span><b>???</b> <small class="note">아직 만나지 못한 ${p.rarity} 펫</small></span></div>`
      const k = 1 + (lv - 1) * 0.5, b: Partial<Record<PetStat, number>> = {}
      for (const [st, v] of Object.entries(p.bonus) as [PetStat, number][]) b[st] = Math.round(v * k * 10) / 10
      return `<div class="srow"><span><b style="color:${RC[p.rarity]}">${esc(p.name)}</b> Lv.${lv}/${PET_MAX} <small class="note">${esc(p.desc)}</small><br><small>${fmt(b)}</small></span>
        ${act === p.id ? `<button class="btn" data-act="pet_off">넣어두기</button>` : `<button class="btn" data-act="pet_use" data-v="${p.id}">데리고 다니기</button>`}</div>`
    }).join('')
    const cur = petDef(act)
    return `<div class="dailypage petpage"><h4>지금 함께하는 펫</h4><p>${cur ? `<b>${esc(cur.name)}</b> · ${fmt(petBonus(s))}` : '<span class="note">아직 없어요. 알을 부화해 보세요</span>'}</p>
      <h4>알</h4>${eggs}<h4>펫 도감 <small class="note">${Object.keys(own).length} / ${PETS.length} · 같은 펫이 또 나오면 레벨이 올라 보너스가 커져요</small></h4>${rows}</div>`
  }
}
