// 대륙 여행: 이동 석판(가 본 마을끼리 순간이동), 배편(항구끼리), 이름난 곳의 보물 상자, 지역 이름
import * as THREE from 'three'
import { CTOWNS, LANDMARKS, NATIONS, nationAt, townAt, levelAt, coreDist, type CTown } from '../world/continent'
import type { TownBuilt } from '../world/stream'
import type { SaveData } from '../save'
import { inkTransition } from '../ui/screens'
import { heightAt, WATER_Y } from '../world/terrain'

export interface TravelHost {
  save: SaveData
  playerPos(): THREE.Vector3
  teleport(x: number, z: number, yaw?: number): void
  toast(msg: string): void
  talk(lines: string[], done?: () => void): void
  giveGold(n: number): void
  give(id: string, n?: number, from?: string): void
  giveWeapon(r: '희귀' | '영웅' | '전설', slot?: 0 | 1, from?: string): void
  persist(): void
  setDialogOpen(on: boolean): void
  ring(p: THREE.Vector3, c: number): void
}

// 교역 도시의 이동 석판과 잔교 (핵심 지역)
export const CORE_STONE = { id: 'trade', name: '교역 도시', x: -13, z: -12 }
export const CORE_FERRY = { id: 'gull', name: '교역 도시 항구', x: -58, z: 93 }

export class Travel {
  static TOWNS = CTOWNS
  built = new Map<string, TownBuilt['spots']>()
  marks = new Map<string, TownBuilt['spots']>()
  constructor(private g: TravelHost) {
    g.save.waystones ??= ['trade']
  }
  private get s() { return this.g.save }

  onTown(t: CTown, b: TownBuilt) { this.built.set(t.id, b.spots) }
  offTown(t: CTown) { this.built.delete(t.id) }
  onMark(id: string, b: TownBuilt) { this.marks.set(id, b.spots) }
  offMark(id: string) { this.marks.delete(id) }

  /** 가까이 가면 석판이 깨어나요 */
  update() {
    const p = this.g.playerPos()
    for (const [id, sp] of this.built) {
      if (this.s.waystones!.includes(id)) continue
      if (Math.hypot(p.x - sp.waystone.x, p.z - sp.waystone.z) < 9) {
        this.s.waystones!.push(id)
        const t = CTOWNS.find((k) => k.id === id)!
        this.g.ring(sp.waystone, 0x6ac8ff)
        this.g.toast(`이동 석판이 깨어났어요: ${t.name}. 이제 다른 석판에서 여기로 올 수 있어요`)
        this.g.persist()
      }
    }
  }

  interact(p: THREE.Vector3): { d: number; text: string; run: () => void } | null {
    let best: { d: number; text: string; run: () => void } | null = null
    const cand = (d: number, text: string, run: () => void) => { if (!best || d < best.d) best = { d, text, run } }
    const cs = Math.hypot(p.x - CORE_STONE.x, p.z - CORE_STONE.z)
    if (cs < 3.2) cand(cs - 0.5, '이동 석판 (가 본 마을로 이동)', () => this.openStones('trade'))
    for (const [id, sp] of this.built) {
      const d = Math.hypot(p.x - sp.waystone.x, p.z - sp.waystone.z)
      if (d < 3.2) cand(d - 0.5, '이동 석판 (가 본 마을로 이동)', () => this.openStones(id))
      if (sp.ferry) { const f = Math.hypot(p.x - sp.ferry.x, p.z - sp.ferry.z); if (f < 4) cand(f - 0.3, '배편 (다른 항구로 가기)', () => this.openFerry(id)) }
    }
    for (const [id, sp] of this.marks) {
      if (!sp.chest || this.s.flags?.['chest_' + id]) continue
      const d = Math.hypot(p.x - sp.chest.x, p.z - sp.chest.z)
      if (d < 2.6) cand(d, '낡은 보물 상자 열기', () => this.openChest(id))
    }
    return best
  }

  private openChest(id: string) {
    ;(this.s.flags ??= {})['chest_' + id] = true
    const l = LANDMARKS.find((k) => k.id === id)!
    const lv = levelAt(l.x, l.z)
    this.g.giveGold(80 + lv * 25)
    this.g.give('potion', 3, '상자에서:')
    this.g.giveWeapon(lv > 30 ? '전설' : lv > 15 ? '영웅' : '희귀', undefined, '상자에서:')
    this.g.toast(`${l.name}의 보물을 찾았어요!`)
    this.g.persist()
  }

  private stoneList() {
    const out: { id: string; name: string; x: number; z: number; nation: string }[] = [{ ...CORE_STONE, nation: '교역 도시' }]
    for (const id of this.s.waystones!) {
      const t = CTOWNS.find((k) => k.id === id)
      if (t) out.push({ id, name: t.name, x: t.x, z: t.z, nation: NATIONS.find((n) => n.id === t.nation)?.short ?? '' })
    }
    return out
  }

  private pick(title: string, note: string, rows: { id: string; label: string; sub: string; cost: number }[], go: (id: string) => void) {
    this.g.setDialogOpen(true)
    if (document.pointerLockElement) document.exitPointerLock()
    const el = document.createElement('div')
    el.className = 'board-ui panel'
    el.innerHTML = `<h3>${title}</h3><p class="note">${note}</p>
      ${rows.map((r) => `<div class="bd"><div><b>${r.label}</b><br><small class="note">${r.sub}</small></div><button class="btn" data-go="${r.id}" ${r.cost > this.s.gold ? 'disabled' : ''}>${r.cost ? `${r.cost}금화` : '무료'}</button></div>`).join('') || '<p class="note">아직 갈 수 있는 곳이 없어요.</p>'}
      <div class="row"><button class="btn" data-go="">닫기</button></div>`
    const close = () => { el.remove(); removeEventListener('keydown', onKey, true); this.g.setDialogOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape' || e.code === 'KeyF') { e.preventDefault(); e.stopPropagation(); close() } }
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-go]') as HTMLElement | null
      if (!b) return
      close()
      if (b.dataset.go) go(b.dataset.go)
    })
    addEventListener('keydown', onKey, true)
    document.body.appendChild(el)
  }

  private cost(x: number, z: number) {
    const p = this.g.playerPos()
    return Math.round(Math.min(400, 5 + Math.hypot(p.x - x, p.z - z) / 60))
  }

  openStones(here: string) {
    const rows = this.stoneList().filter((r) => r.id !== here).map((r) => ({ id: r.id, label: r.name, sub: r.nation, cost: this.cost(r.x, r.z) }))
    this.pick('이동 석판', '가 본 마을의 석판으로 순간이동해요. 멀수록 금화가 더 들어요. 마을에 가까이 가면 그 마을 석판이 깨어나요.', rows, (id) => {
      const r = this.stoneList().find((k) => k.id === id)!
      const c = this.cost(r.x, r.z)
      if (this.s.gold < c) return this.g.toast('금화가 모자라요')
      this.s.gold -= c
      inkTransition(() => {
        if (id === 'trade') this.g.teleport(CORE_STONE.x + 2.5, CORE_STONE.z + 2.5)
        else { const t = CTOWNS.find((k) => k.id === id)!; this.g.teleport(t.x + 3, t.z + 3); this.arrive(id, 'waystone') }
        this.g.persist()
      })
    })
  }

  /** 마을 한가운데(분수·성) 대신 그 마을 석판 옆이나 선착장에 내려요. 마을이 막 지어지는 중이면 잠깐 기다려요 */
  private arrive(id: string, at: 'waystone' | 'ferry', tries = 12) {
    const sp = this.built.get(id)
    const v = sp?.[at]
    if (v) {
      // 석판 바로 옆, 마을 한가운데 쪽으로 한 걸음
      const t = CTOWNS.find((k) => k.id === id)!
      const dx = t.x - v.x, dz = t.z - v.z, d = Math.hypot(dx, dz) || 1
      let off = at === 'ferry' ? 1.5 : 2.6
      // 선착장 끝은 깊은 바다 위일 수 있어요: 마을 쪽으로 걸어 들어가 뭍이 시작되는 곳에 내려요
      if (at === 'ferry') while (off < d && heightAt(v.x + (dx / d) * off, v.z + (dz / d) * off) < WATER_Y + 0.3) off += 2
      this.g.teleport(v.x + (dx / d) * off, v.z + (dz / d) * off)
      return
    }
    if (tries > 0) setTimeout(() => this.arrive(id, at, tries - 1), 250)
  }

  private ports() {
    const out: { id: string; name: string; x: number; z: number }[] = [CORE_FERRY]
    for (const t of CTOWNS) if (t.port) out.push({ id: t.id, name: t.name, x: t.x, z: t.z })
    return out
  }
  openFerry(here: string) {
    const rows = this.ports().filter((r) => r.id !== here).map((r) => ({ id: r.id, label: r.name, sub: r.id === 'gull' ? '교역 도시' : NATIONS.find((n) => n.id === CTOWNS.find((k) => k.id === r.id)!.nation)!.short, cost: Math.round(this.cost(r.x, r.z) * 0.6) + 10 }))
    this.pick('배편', '뱃사공이 다른 항구로 데려다줘요. 섬으로 가려면 배를 타야 해요.', rows, (id) => {
      const r = this.ports().find((k) => k.id === id)!
      const c = Math.round(this.cost(r.x, r.z) * 0.6) + 10
      if (this.s.gold < c) return this.g.toast('금화가 모자라요')
      this.s.gold -= c
      inkTransition(() => {
        if (id === 'gull') this.g.teleport(CORE_FERRY.x, CORE_FERRY.z - 4)
        else { const t = CTOWNS.find((k) => k.id === id)!; this.g.teleport(t.x + 2, t.z + 2); this.arrive(id, 'ferry') }
        this.g.persist()
      })
      this.g.toast('배를 타고 바다를 건넜어요')
    })
  }

  /** 핵심 지역 밖의 지역 이름 */
  zone(p: THREE.Vector3): { name: string; sub: string } | null {
    if (coreDist(p.x, p.z) < 40) return null
    const t = townAt(p.x, p.z, 20)
    const nat = nationAt(p.x, p.z)
    if (t) return { name: `${nat.short} · ${t.name}`, sub: t.desc }
    for (const l of LANDMARKS) if (Math.hypot(p.x - l.x, p.z - l.z) < 60) return { name: l.name, sub: `${nat.name} · 권장 Lv.${levelAt(p.x, p.z)}` }
    return { name: nat.name, sub: `${nat.desc} · 권장 Lv.${nat.lv[0]}~${nat.lv[1]}` }
  }
}
