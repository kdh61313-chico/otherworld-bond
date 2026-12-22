// 모험가 길드(가입·등급)와 상인 길드(교역 의뢰)
import type { SaveData } from '../save'
import { CTOWNS, NATIONS } from '../world/continent'

export interface GuildHost {
  save: SaveData
  toast(m: string): void
  giveGold(n: number): void
  gainXp(n: number): void
  talk(lines: string[], done?: () => void): void
  setDialogOpen(v: boolean): void
  persist(): void
}

// 의뢰 게시판을 끝낸 횟수로 등급이 올라요
export const ADV_RANKS = [
  { id: 'F', need: 0, name: '견습', gold: 0 },
  { id: 'E', need: 3, name: '초보', gold: 300 },
  { id: 'D', need: 8, name: '숙련', gold: 600 },
  { id: 'C', need: 15, name: '정예', gold: 1200 },
  { id: 'B', need: 25, name: '베테랑', gold: 2400 },
  { id: 'A', need: 40, name: '영웅', gold: 4800 },
  { id: 'S', need: 60, name: '전설', gold: 10000 },
] as const

/** 게시판 보상에 붙는 길드 등급 덤 (등급마다 10%) */
export function boardBonus(s: SaveData) {
  if (!s.advGuild) return 1
  return 1 + (s.advGuild.rank ?? 0) * 0.1
}

// 상인 길드 교역품
const GOODS = [
  { id: 'silk', name: '비단 꾸러미', cost: 120 },
  { id: 'spice', name: '향신료 상자', cost: 180 },
  { id: 'glass', name: '유리 공예품', cost: 260 },
  { id: 'wine', name: '포도주 통', cost: 340 },
]

export class Guilds {
  constructor(private g: GuildHost) {}
  private get s() { return this.g.save }

  // ───── 모험가 길드 접수원 ─────
  talkReceptionist(name: string) {
    const s = this.s
    if (!s.advGuild) {
      return this.choose(`${name} · 모험가 길드`, '모험가 길드에 가입하면 게시판 의뢰 보상이 등급마다 10%씩 늘어나요. 의뢰를 끝낼수록 등급이 F에서 S까지 올라요.', [
        { label: '가입하기 (무료)', run: () => {
          s.advGuild = { rank: 0, since: Date.now() }
          this.g.talk([`${name}: 환영해요! 오늘부터 당신은 이계연 모험가 길드의 F등급 모험가예요.`, `${name}: 게시판 의뢰를 끝내고 저한테 오시면 등급을 올려 드릴게요. 등급이 오르면 승급 보상도 있어요.`])
          this.g.persist()
        } },
      ])
    }
    const cur = s.advGuild.rank ?? 0
    const n = s.boardN ?? 0
    const next = ADV_RANKS[cur + 1]
    if (next && n >= next.need) {
      s.advGuild.rank = cur + 1
      this.g.giveGold(next.gold)
      this.g.gainXp(next.gold * 2)
      this.g.toast(`모험가 등급이 ${next.id}(${next.name})로 올랐어요!`)
      this.g.persist()
      return this.g.talk([`${name}: 축하해요! ${next.id}등급, ${next.name} 모험가로 승급했어요.`, `${name}: 승급 보상으로 금화 ${next.gold}을 드릴게요. 게시판 의뢰 보상도 더 늘어나요.`])
    }
    const r = ADV_RANKS[cur]
    this.g.talk([
      `${name}: ${r.id}등급 ${r.name} 모험가님, 오늘도 무사하시네요. 지금까지 의뢰 ${n}건을 끝내셨어요.`,
      next ? `${name}: ${next.id}등급까지 의뢰 ${next.need - n}건이 더 필요해요. 게시판은 길드 문 옆에 있어요.` : `${name}: 이제 더 오를 등급이 없네요. 당신이 바로 길드의 전설이에요.`,
    ])
  }

  // ───── 상인 길드장 ─────
  talkMerchant(name: string) {
    const s = this.s
    const m = (s.merchant ??= { joined: false, n: 0 })
    if (m.cargo) {
      const t = CTOWNS.find((k) => k.id === m.cargo!.dest)
      return this.g.talk([`${name}: 교역품은 ${t?.name ?? '목적지'}에 가져가야 해요. 그 마을 한가운데에서 상인 길드 지부에 넘기면 돼요.`, `${name}: 물건을 잃어버리면 안 돼요. 몬스터한테 쓰러져도 짐은 지켜 드리지만요.`])
    }
    if (!m.joined) {
      return this.choose(`${name} · 상인 길드`, '상인 길드에 들면 교역품을 사서 먼 마을로 날라 이익을 남길 수 있어요. 멀리 갈수록 이익이 커요. 가입비는 금화 200이에요.', [
        { label: '가입하기 (금화 200)', run: () => {
          if (s.gold < 200) return this.g.toast('금화가 모자라요')
          s.gold -= 200; m.joined = true
          this.g.talk([`${name}: 좋아요, 이제 우리 식구예요. 교역품이 필요하면 언제든 말 걸어 주세요.`])
          this.g.persist()
        } },
      ])
    }
    // 교역 의뢰: 갈 수 있는 마을 중 셋을 골라 보여 줘요
    const towns = CTOWNS.filter((t) => (t.kind === 'town' || t.kind === 'capital' || t.kind === 'port') && Math.hypot(t.x, t.z) > 600)
    const day = Math.floor(Date.now() / 86400000)
    const picks = [0, 1, 2].map((i) => towns[(day * 7 + i * 13 + m.n * 3) % towns.length]).filter((t, i, a) => a.indexOf(t) === i)
    const rows = picks.map((t, i) => {
      const gd = GOODS[(day + i) % GOODS.length]
      const dist = Math.hypot(t.x, t.z)
      const pay = Math.round(gd.cost * (1.4 + dist / 2500))
      const nat = NATIONS.find((n) => n.id === t.nation)?.short ?? ''
      return { label: `${gd.name} → ${t.name} (${nat})`, sub: `값 ${gd.cost} · 넘기면 ${pay} · 약 ${Math.round(dist)}m`, run: () => {
        if (s.gold < gd.cost) return this.g.toast('금화가 모자라요')
        s.gold -= gd.cost
        m.cargo = { dest: t.id, pay, name: gd.name }
        this.g.toast(`${gd.name}을(를) 실었어요. ${t.name}으로 가세요`)
        this.g.persist()
      } }
    })
    this.choose(`${name} · 교역 의뢰`, `지금까지 ${m.n}번 교역했어요. 길이 멀수록 값이 많이 남아요. 물건은 한 번에 하나만 나를 수 있어요.`, rows)
  }

  /** 교역품을 실은 채 목적지 마을 한가운데에 오면 넘길 수 있어요 */
  tradeCandidate(x: number, z: number) {
    const c = this.s.merchant?.cargo
    if (!c) return null
    const t = CTOWNS.find((k) => k.id === c.dest)
    if (!t || Math.hypot(x - t.x, z - t.z) > Math.min(40, t.r)) return null
    return { text: `${c.name} 넘기기 (상인 길드 지부)`, run: () => {
      const m = this.s.merchant!
      this.g.giveGold(c.pay)
      m.n++; m.cargo = undefined
      this.g.toast(`교역 성공! 금화 ${c.pay}을 받았어요`)
      this.g.persist()
    } }
  }

  private choose(title: string, note: string, rows: { label: string; sub?: string; run: () => void }[]) {
    this.g.setDialogOpen(true)
    if (document.pointerLockElement) document.exitPointerLock()
    const el = document.createElement('div')
    el.className = 'board-ui panel'
    el.innerHTML = `<h3>${title}</h3><p class="note">${note}</p>
      ${rows.map((r, i) => `<div class="bd"><div><b>${r.label}</b>${r.sub ? `<br><small class="note">${r.sub}</small>` : ''}</div><button class="btn" data-i="${i}">고르기</button></div>`).join('')}
      <div class="row"><button class="btn" data-i="-1">닫기</button></div>`
    const close = () => { el.remove(); removeEventListener('keydown', onKey, true); this.g.setDialogOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape' || e.code === 'KeyF') { e.preventDefault(); e.stopPropagation(); close() } }
    el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null
      if (!t) return
      const i = +t.dataset.i!
      close()
      if (i >= 0) rows[i].run()
    })
    addEventListener('keydown', onKey, true)
    document.body.appendChild(el)
  }
}
