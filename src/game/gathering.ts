import { ITEMS, type ItemDef } from '../items'
import type { SaveData } from '../save'
import type { NodeKind } from '../content'
import { WATER_Y } from '../world/terrain'
import { lakeAt, riverAt, townAt, snowK, desertK, swampK, jungleK, eastK, volcanoK, CORE } from '../world/continent'
import type { GatherNode } from './systems'

// 대륙 곳곳의 채집 지점 + 어느 물가에서나 하는 낚시

// ───── 물고기 ─────
type Water = 'sea' | 'lake' | 'river'
type Region = 'snow' | 'desert' | 'swamp' | 'east' | 'any'
interface Fish { dex: string; item: string; name: string; water?: Water[]; region?: Region; night?: boolean; w: number; size: [number, number]; diff: number; star: 1 | 2 | 3 | 4 }
export const FISH: Fish[] = [
  { dex: 'crucian', item: 'fish', name: '붕어', water: ['lake', 'river'], w: 30, size: [12, 30], diff: 0.25, star: 1 },
  { dex: 'trout', item: 'fish', name: '송어', water: ['river'], w: 24, size: [25, 55], diff: 0.38, star: 1 },
  { dex: 'carp', item: 'fish', name: '잉어', water: ['lake'], w: 22, size: [30, 80], diff: 0.4, star: 1 },
  { dex: 'mackerel', item: 'fish', name: '고등어', water: ['sea'], w: 30, size: [25, 45], diff: 0.3, star: 1 },
  { dex: 'bream', item: 'fish', name: '참돔', water: ['sea'], w: 20, size: [30, 70], diff: 0.45, star: 1 },
  { dex: 'rainbow', item: 'fish_rainbow', name: '무지개송어', water: ['river', 'lake'], w: 9, size: [30, 75], diff: 0.55, star: 2 },
  { dex: 'cutlass', item: 'fish_silver', name: '은갈치', water: ['sea'], w: 9, size: [60, 140], diff: 0.55, star: 2 },
  { dex: 'icesalmon', item: 'fish_ice', name: '얼음 연어', region: 'snow', w: 22, size: [40, 95], diff: 0.6, star: 2 },
  { dex: 'oasiscat', item: 'fish_oasis', name: '모래 메기', region: 'desert', w: 22, size: [35, 90], diff: 0.5, star: 2 },
  { dex: 'snakehead', item: 'fish_snake', name: '늪 가물치', region: 'swamp', w: 22, size: [40, 100], diff: 0.62, star: 2 },
  { dex: 'koi', item: 'fish_koi', name: '비단잉어', region: 'east', water: ['lake', 'river'], w: 16, size: [30, 70], diff: 0.5, star: 2 },
  { dex: 'mooncat', item: 'fish_moon', name: '달빛 메기', night: true, water: ['lake', 'river'], w: 7, size: [60, 160], diff: 0.72, star: 3 },
  { dex: 'angler', item: 'fish_angler', name: '심해 아귀', night: true, water: ['sea'], w: 6, size: [50, 130], diff: 0.75, star: 3 },
  { dex: 'tuna', item: 'fish_tuna', name: '황금 참치', water: ['sea'], w: 2.5, size: [120, 280], diff: 0.85, star: 3 },
  { dex: 'dragonkoi', item: 'fish_dragon', name: '용왕 잉어', w: 0.35, size: [180, 320], diff: 0.95, star: 4 },
]
const FISH_ITEMS: ItemDef[] = [
  { id: 'fish_rainbow', name: '무지개송어', type: 'material', rarity: '고급', desc: '비늘이 무지갯빛으로 반짝여요. 요리 재료로 쓰거나 팔아요', price: 35 },
  { id: 'fish_silver', name: '은갈치', type: 'material', rarity: '고급', desc: '칼처럼 길고 은빛인 바닷물고기', price: 40 },
  { id: 'fish_ice', name: '얼음 연어', type: 'material', rarity: '고급', desc: '설원의 찬물에서만 잡혀요', price: 55 },
  { id: 'fish_oasis', name: '모래 메기', type: 'material', rarity: '고급', desc: '사막 오아시스에 사는 수염 긴 메기', price: 50 },
  { id: 'fish_snake', name: '늪 가물치', type: 'material', rarity: '고급', desc: '늪 바닥에 숨어 사는 사나운 물고기', price: 50 },
  { id: 'fish_koi', name: '비단잉어', type: 'material', rarity: '고급', desc: '동쪽 정원 연못의 귀한 잉어', price: 60 },
  { id: 'fish_moon', name: '달빛 메기', type: 'material', rarity: '희귀', desc: '밤에만 올라오는, 은은하게 빛나는 메기', price: 160 },
  { id: 'fish_angler', name: '심해 아귀', type: 'material', rarity: '희귀', desc: '밤바다 깊은 곳에서 등불을 켜고 다녀요', price: 200 },
  { id: 'fish_tuna', name: '황금 참치', type: 'material', rarity: '영웅', desc: '어부들이 평생 한 번 본다는 금빛 참치', price: 450 },
  { id: 'fish_dragon', name: '용왕 잉어', type: 'material', rarity: '전설', desc: '물의 왕이 아끼는 잉어. 비늘 하나하나가 보석 같아요', price: 1500 },
]
for (const it of FISH_ITEMS) ITEMS[it.id] = it

export function waterAt(x: number, z: number, ground: number): { kind: Water; y: number } | null {
  const l = lakeAt(x, z, 0.97)
  if (l && ground < l.y - 0.3) return { kind: 'lake', y: l.y }
  const rv = riverAt(x, z, 0)
  if (rv && rv.d < rv.w / 2 && ground < rv.y - 0.3) return { kind: 'river', y: rv.y }
  if (ground < WATER_Y - 0.3) return { kind: 'sea', y: WATER_Y }
  return null
}
function regionAt(x: number, z: number): Region {
  if (snowK(x, z) > 0.5) return 'snow'
  if (desertK(x, z) > 0.5) return 'desert'
  if (swampK(x, z) > 0.5 || jungleK(x, z) > 0.5) return 'swamp'
  if (eastK(x, z) > 0.5) return 'east'
  return 'any'
}
function pickFish(water: Water, region: Region, night: boolean, luck: number) {
  const ok = FISH.filter((f) => (!f.water || f.water.includes(water)) && (!f.region || f.region === region) && (!f.night || night))
  const tot = ok.reduce((a, f) => a + f.w * (f.star >= 3 ? 1 + luck : 1), 0)
  let r = Math.random() * tot
  for (const f of ok) { r -= f.w * (f.star >= 3 ? 1 + luck : 1); if (r <= 0) return f }
  return ok[0]
}

export interface GatherHost {
  readonly save: SaveData
  time(): number
  playerPos(): { x: number; z: number; y: number }
  groundAt(x: number, z: number): number
  isNight(): boolean
  inDungeon(): boolean
  addNode(kind: NodeKind, x: number, z: number, y: number): GatherNode
  removeNode(n: GatherNode): void
  setDialog(on: boolean): void
  give(id: string, n: number): void
  toast(m: string): void
  banner(t: string, sub: string): void
  lifeLv(): number
  onCatch(): void
  play(anim: 'interact' | 'idle'): void
  persist(): void
  bobber(x: number, y: number, z: number): { update(t: number, state: 'wait' | 'bite' | 'reel', pull: number): void; remove(): void }
}

const CELL = 46
const hash = (a: number, b: number, k: number) => { let h = (a * 374761393 + b * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

export class Gathering {
  private cells = new Map<string, GatherNode | null>()
  private used = new Map<string, number>() // 캔 자리 → 다시 자라는 시각
  private acc = 0
  fishing = false
  constructor(private h: GatherHost) {}

  // ───── 들판 채집 지점: 플레이어 둘레 칸마다 정해진 자리에 ─────
  update(dt: number) {
    this.acc -= dt
    if (this.acc > 0) return
    this.acc = 0.8
    if (this.h.inDungeon()) return
    const p = this.h.playerPos()
    const ci = Math.floor(p.x / CELL), cj = Math.floor(p.z / CELL), R = 3
    const want = new Set<string>()
    for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
      const key = `${i},${j}`
      want.add(key)
      if (this.cells.has(key)) continue
      this.cells.set(key, this.make(i, j, key))
    }
    for (const [key, n] of this.cells) {
      if (want.has(key)) continue
      if (n) { if (n.ready > this.h.time()) this.used.set(key, n.ready - this.h.time() + Date.now() / 1000); this.h.removeNode(n) }
      this.cells.delete(key)
    }
  }
  private make(i: number, j: number, key: string): GatherNode | null {
    if (hash(i, j, 1) > 0.42) return null
    const x = (i + 0.15 + hash(i, j, 2) * 0.7) * CELL, z = (j + 0.15 + hash(i, j, 3) * 0.7) * CELL
    // 처음 지역(가운데 땅)은 원래 놓아 둔 채집 지점을 써요
    if (x > CORE.minX && x < CORE.maxX && z > CORE.minZ && z < CORE.maxZ) return null
    if (townAt(x, z, 30)) return null
    const y = this.h.groundAt(x, z)
    if (waterAt(x, z, y)) return null
    const sl = Math.abs(this.h.groundAt(x + 2, z) - y) + Math.abs(this.h.groundAt(x, z + 2) - y)
    if (sl > 1.6) return null
    const reg = regionAt(x, z)
    const oreP = volcanoK(x, z) > 0.4 ? 0.85 : reg === 'snow' || reg === 'desert' ? 0.6 : y > 40 ? 0.7 : 0.3
    const n = this.h.addNode(hash(i, j, 4) < oreP ? 'ore' : 'herb', x, z, y)
    n.cell = key
    const back = this.used.get(key)
    if (back && back > Date.now() / 1000) { n.ready = this.h.time() + (back - Date.now() / 1000); n.mesh.visible = false }
    return n
  }

  // ───── 낚시: 발밑이 땅이고 몇 걸음 안에 물이 있으면 ─────
  shore(): { text: string; run: () => void } | null {
    if (this.fishing || this.h.inDungeon()) return null
    const p = this.h.playerPos()
    const g0 = this.h.groundAt(p.x, p.z)
    if (waterAt(p.x, p.z, g0)) return null // 물속(헤엄·배)에서는 안 돼요
    for (const r of [2.5, 4.5, 6.5]) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r
      const w = waterAt(x, z, this.h.groundAt(x, z))
      if (w) { const bx = p.x + Math.cos(a) * (r + 2.5), bz = p.z + Math.sin(a) * (r + 2.5), wb = waterAt(bx, bz, this.h.groundAt(bx, bz)); return { text: '물가에서 낚시하기', run: () => this.cast(w.kind, regionAt(x, z), wb ? bx : x, wb ? bz : z, w.y) } }
    }
    return null
  }

  private cast(water: Water, region: Region, bx: number, bz: number, wy: number) {
    const h = this.h
    const bob = h.bobber(bx, wy, bz)
    const lv = h.lifeLv()
    const fish = pickFish(water, region, h.isNight(), lv * 0.08)
    this.fishing = true
    h.setDialog(true)
    h.play('interact')
    if (document.pointerLockElement) document.exitPointerLock()
    const el = document.createElement('div')
    el.className = 'fishing'
    el.innerHTML = `<div class="fs-box"><div class="fs-title">낚시</div><div class="fs-msg">찌를 던졌어요… 입질을 기다려요</div>
      <div class="fs-game" hidden><div class="fs-bar"><i class="fs-zone"></i><b class="fs-fish">◆</b></div><div class="fs-prog"><i></i></div></div>
      <div class="fs-help">입질이 오면 <b>F · 스페이스 · 클릭(터치)</b> · 낚아챈 뒤에는 꾹 눌러 초록 칸을 올리고, 떼면 내려가요 · Esc 그만두기</div></div>`
    document.body.appendChild(el)
    const msg = el.querySelector('.fs-msg') as HTMLElement, game = el.querySelector('.fs-game') as HTMLElement
    const zoneEl = el.querySelector('.fs-zone') as HTMLElement, fishEl = el.querySelector('.fs-fish') as HTMLElement, prog = el.querySelector('.fs-prog i') as HTMLElement
    let phase: 'wait' | 'bite' | 'reel' = 'wait', hold = false, raf = 0, last = performance.now()
    let t = 1.5 + Math.random() * 3.5 - Math.min(1.2, lv * 0.1)
    const zoneH = Math.min(0.42, 0.26 + lv * 0.012) - fish.diff * 0.06
    let zone = 0.1, zv = 0, fy = 0.5, ft = 0.5, fv = 0, progress = 0.3, retarget = 0
    const end = (ok: boolean, why = '') => {
      bob.remove()
      cancelAnimationFrame(raf); removeEventListener('keydown', kd, true); removeEventListener('keyup', ku, true)
      el.remove(); this.fishing = false; h.setDialog(false); h.play('idle')
      if (!ok) { if (why) h.toast(why); return }
      const size = Math.round(fish.size[0] + (fish.size[1] - fish.size[0]) * Math.pow(Math.random(), 1.6))
      const dex = (h.save.fishDex ??= {})
      const rec = dex[fish.dex] ?? { n: 0, best: 0 }
      const first = rec.n === 0, best = size > rec.best
      rec.n++; if (best) rec.best = size
      dex[fish.dex] = rec
      h.give(fish.item, 1)
      h.save.life!.gather += 4 + fish.star * 4
      h.onCatch()
      const stars = '★'.repeat(fish.star)
      if (fish.star >= 3 || first) h.banner(`${fish.name} ${size}cm`, `${stars}${first ? ' · 도감에 새로 올렸어요' : ''}${best && !first ? ' · 최고 기록!' : ''}`)
      else h.toast(`${fish.name} ${size}cm를 낚았어요${best ? ' (최고 기록!)' : ''}`)
      h.persist()
    }
    const press = () => {
      if (phase === 'wait') return end(false, '너무 일찍 당겨서 물고기가 달아났어요')
      if (phase === 'bite') { phase = 'reel'; msg.textContent = `걸렸어요! ${fish.star >= 3 ? '엄청 힘이 세요!' : '끌어올려요!'}`; game.hidden = false }
      hold = true
    }
    const kd = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); return end(false, '낚싯대를 거뒀어요') }
      if (e.code === 'Space' || e.code === 'KeyF') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) press() }
    }
    const ku = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'KeyF') hold = false }
    addEventListener('keydown', kd, true); addEventListener('keyup', ku, true)
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); press() })
    el.addEventListener('pointerup', () => { hold = false })
    el.addEventListener('pointerleave', () => { hold = false })
    const step = (now: number) => {
      raf = requestAnimationFrame(step)
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      bob.update(now / 1000, phase, phase === 'reel' ? fy : 0)
      if (phase === 'wait') {
        t -= dt
        if (t <= 0) { phase = 'bite'; t = 0.95 - fish.diff * 0.25; msg.textContent = '입질! 지금이에요!'; el.classList.add('bite') }
        return
      }
      if (phase === 'bite') { t -= dt; if (t <= 0) end(false, '놓쳤어요. 물고기가 미끼만 먹고 갔어요'); return }
      el.classList.remove('bite')
      // 물고기: 목표 높이를 자주 바꾸며 흔들려요 (어려울수록 빠르고 자주)
      retarget -= dt
      if (retarget <= 0) { retarget = 0.55 + Math.random() * (1.7 - fish.diff); ft = Math.max(0.04, Math.min(0.96, fy + (Math.random() - 0.5) * (0.5 + fish.diff * 0.9))) }
      fv += (ft - fy) * (2.2 + fish.diff * 8) * dt; fv *= Math.pow(0.06, dt); fy = Math.max(0, Math.min(1, fy + fv * dt * 3))
      // 초록 칸: 누르면 오르고 떼면 내려와요
      zv += ((hold ? 1 : -0.9) - zv) * Math.min(1, dt * 9); zone += zv * dt * 0.9
      if (zone < 0) { zone = 0; zv = 0 } if (zone > 1 - zoneH) { zone = 1 - zoneH; zv = 0 }
      const inside = fy >= zone && fy <= zone + zoneH
      progress += (inside ? 0.36 - fish.diff * 0.1 : -(0.11 + fish.diff * 0.15)) * dt
      zoneEl.style.bottom = `${zone * 100}%`; zoneEl.style.height = `${zoneH * 100}%`
      fishEl.style.bottom = `calc(${fy * 100}% - 9px)`; fishEl.classList.toggle('in', inside)
      prog.style.height = `${Math.max(0, Math.min(1, progress)) * 100}%`
      if (progress >= 1) end(true)
      else if (progress <= 0) end(false, `${fish.star >= 3 ? '큰 놈이' : '물고기가'} 줄을 끊고 달아났어요`)
    }
    raf = requestAnimationFrame(step)
  }
}

export function fishDexHtml(save: SaveData) {
    const dex = save.fishDex ?? {}
    const got = FISH.filter((f) => dex[f.dex]).length
    return `<h4>물고기 <small class="note">${got} / ${FISH.length}종 · 강·호수·바다, 지역, 밤낮에 따라 잡히는 물고기가 달라요</small></h4>
      ${FISH.map((f) => dex[f.dex] ? `<div class="cx"><b>${f.name}</b> <small class="note">${'★'.repeat(f.star)} · ${dex[f.dex].n}마리 · 최고 ${dex[f.dex].best}cm</small><p class="note">${f.night ? '밤에만 · ' : ''}${f.region && f.region !== 'any' ? { snow: '설원', desert: '사막', swamp: '늪·밀림', east: '동쪽', any: '' }[f.region] + ' · ' : ''}${f.water ? f.water.map((w) => ({ sea: '바다', lake: '호수', river: '강' })[w]).join('·') : '어디서나 아주 드물게'}</p></div>` : `<div class="cx un"><b>???</b></div>`).join('')}`
}
