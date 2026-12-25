// 모험가 길드(가입·등급)와 상인 길드(교역 의뢰)
import type { SaveData } from '../save'
import type { EnemyKind } from '../data'
import { CTOWNS, NATIONS, LANDMARKS, levelAt, townAt, type CTown } from '../world/continent'

export interface GuildHost {
  save: SaveData
  toast(m: string): void
  giveGold(n: number): void
  gainXp(n: number): void
  talk(lines: string[], done?: () => void): void
  setDialogOpen(v: boolean): void
  persist(): void
  /** 현상 수배 몬스터를 깔고, 그 자리를 돌려줘요 */
  spawnBounty(b: Bounty): void
  /** 교역품을 노리는 약탈자 */
  ambush(x: number, z: number): void
  onTrade?(): void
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

// 상인 길드 등급: 교역을 많이 할수록 한 번에 나르는 짐과 이익이 늘어요
export const MERCH_RANKS = [
  { need: 0, name: '행상인', slots: 1, bonus: 0 },
  { need: 4, name: '상인', slots: 1, bonus: 0.1 },
  { need: 10, name: '대상', slots: 2, bonus: 0.2 },
  { need: 20, name: '거상', slots: 2, bonus: 0.3 },
  { need: 35, name: '상단주', slots: 3, bonus: 0.45 },
] as const
export const merchRank = (n: number) => { let i = 0; MERCH_RANKS.forEach((r, k) => { if (n >= r.need) i = k }); return i }

// 나라마다 나는 특산품: 그 나라 마을 지부에서 싸게 사서 먼 나라에 비싸게 팔아요
const SPECIALTY: Record<string, { name: string; cost: number }> = {
  trade: { name: '교역 도시 도자기', cost: 120 }, west: { name: '아르덴 포도주', cost: 160 }, frontier: { name: '개척령 밀가루', cost: 90 },
  lake: { name: '호수 진주', cost: 260 }, march: { name: '검은 숲 모피', cost: 220 }, mount: { name: '그라니트 강철괴', cost: 240 },
  east: { name: '천경 비단', cost: 280 }, swamp: { name: '늪 약초 다발', cost: 200 }, desert: { name: '사막 향신료', cost: 300 },
  snow: { name: '설원 호박 장신구', cost: 320 }, waste: { name: '변이 결정 조각', cost: 380 }, isles: { name: '산호 세공품', cost: 260 },
}

// 모험가 길드 현상 수배: 이름 붙은 강한 몬스터. E등급부터 받을 수 있고, 매주 새로 열려요
export interface Bounty { id: string; name: string; kind: EnemyKind; x: number; z: number; lv: number; gold: number; rank: number; hint: string }
const BOUNTY_DEFS: [string, string, EnemyKind, string, number, string][] = [
  // id, 이름, 종류, 근처 명소, 필요 등급, 소문
  ['b_fang', '외눈박이 회색 송곳니', 'wolf', 'statues', 1, '석상 정원 언덕에서 사냥꾼을 셋이나 물어 죽인 늑대 우두머리'],
  ['b_tusk', '부서진 엄니 그로크', 'orcbrute', 'giant', 1, '거인의 무덤 근처에서 대상을 터는 먹깨비 두목'],
  ['b_hex', '불탄 탑의 주술사 모르데', 'skmage', 'tower', 2, '잊힌 마법탑에서 해골을 부리는 주술사'],
  ['b_root', '천년 뿌리의 원혼', 'phantom', 'elder', 2, '천년 고목 아래를 떠도는 원혼'],
  ['b_sky', '별을 삼킨 비룡', 'drake', 'starshrine', 3, '별의 제단 위를 맴도는 비룡'],
  ['b_wall', '장성의 망령 장군', 'darkknight', 'greatwall', 3, '무너진 장성을 아직도 지키는 망령 장군'],
  ['b_bog', '가라앉은 신전의 두꺼비 왕', 'toadman', 'sunken', 4, '가라앉은 신전에서 순례자를 끌고 가는 두꺼비 왕'],
  ['b_nest', '둥지의 어미 비룡', 'drake', 'nest', 4, '용의 둥지에서 알을 지키는 거대한 어미'],
  ['b_sand', '모래무덤의 해골 왕', 'skknight', 'pyramid', 5, '모래 피라미드 안에서 깨어난 옛 왕'],
  ['b_shard', '결정 폐허의 거신', 'golem', 'crystal1', 5, '결정 폐허를 헤매는 결정 거신'],
]
export const BOUNTIES: Bounty[] = BOUNTY_DEFS.map(([id, name, kind, mark, rank, hint]) => {
  const l = LANDMARKS.find((m) => m.id === mark)!
  const x = l.x + 40, z = l.z + 46
  return { id, name, kind, x, z, lv: levelAt(x, z) + 3, gold: 800 + rank * 900, rank, hint }
})
const week = () => Math.floor(Date.now() / (7 * 86400000))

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
    if (!(next && n >= next.need) && cur >= 1 && !this.bountyMenuSkip) {
      return this.choose(`${name} · 모험가 길드`, `${ADV_RANKS[cur].id}등급 ${ADV_RANKS[cur].name} 모험가 · 의뢰 ${n}건`, [
        { label: '등급 확인', run: () => { this.bountyMenuSkip = true; this.talkReceptionist(name); this.bountyMenuSkip = false } },
        { label: '현상 수배 게시판', sub: s.bounty?.active ? `진행 중: ${BOUNTIES.find((b) => b.id === s.bounty!.active)?.name ?? ''}` : '이름 붙은 강한 몬스터를 잡고 큰 상금을 받아요', run: () => this.bountyBoard(name) },
      ])
    }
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

  private bountyMenuSkip = false
  private bountyBoard(name: string) {
    const s = this.s, cur = s.advGuild?.rank ?? 0
    const bs = (s.bounty ??= { done: [], week: week() })
    if (bs.week !== week()) { bs.week = week(); bs.done = [] }
    if (bs.active) {
      const b = BOUNTIES.find((k) => k.id === bs.active)!
      return this.choose(`현상 수배 · ${b.name}`, `${b.hint}. 지도에 붉은 ◆로 표시돼 있어요. (Lv.${b.lv} · 상금 ${b.gold})`, [
        { label: '수배 포기하기', sub: '다시 받을 수 있지만 그동안 쫓던 흔적은 사라져요', run: () => { bs.active = undefined; this.g.persist(); this.g.toast('현상 수배를 포기했어요') } },
      ])
    }
    const open = BOUNTIES.filter((b) => !bs.done.includes(b.id))
    const wk = week()
    const picks = open.filter((_, i) => (i + wk) % 2 === 0).concat(open.filter((_, i) => (i + wk) % 2 === 1)).slice(0, 4)
    if (!picks.length) return this.g.talk([`${name}: 이번 주 수배자는 모두 잡혔어요. 다음 주에 새 수배서가 붙어요.`])
    this.choose(`${name} · 현상 수배`, '수배서는 하나씩만 받을 수 있어요. 상금은 등급이 높을수록 커요. 매주 새로 붙어요.', picks.map((b) => {
      const ok = cur >= b.rank
      return { label: `${b.name}${ok ? '' : ` (${ADV_RANKS[b.rank].id}등급부터)`}`, sub: `${b.hint} · Lv.${b.lv} · 상금 ${b.gold}`, run: () => {
        if (!ok) return this.g.toast(`${ADV_RANKS[b.rank].id}등급 모험가부터 받을 수 있어요`)
        bs.active = b.id
        this.g.spawnBounty(b)
        this.g.talk([`${name}: ${b.name}... 조심하세요. 그 녀석은 보통 몬스터가 아니에요.`, `${name}: 지도에 붉은 ◆로 흔적을 표시해 뒀어요. 쓰러뜨리면 그 자리에서 상금이 들어와요.`])
        this.g.persist()
      } }
    }))
  }
  /** 현상 수배 몬스터를 쓰러뜨렸을 때 */
  onBountyKill(id: string) {
    const bs = this.s.bounty
    if (!bs || bs.active !== id) return
    const b = BOUNTIES.find((k) => k.id === id)!
    bs.active = undefined; bs.done.push(id)
    this.g.giveGold(b.gold); this.g.gainXp(b.gold * 3)
    this.g.toast(`현상 수배 「${b.name}」 처치! 상금 ${b.gold}`)
    this.g.persist()
  }
  activeBounty() { const id = this.s.bounty?.active; return id ? BOUNTIES.find((b) => b.id === id) ?? null : null }

  // ───── 교역품 ─────
  get cargos() {
    const m = this.s.merchant
    if (!m) return []
    if (m.cargo) { (m.cargos ??= []).push(m.cargo); m.cargo = undefined }
    return (m.cargos ??= [])
  }
  /** 가장 가까운 교역 목적지 (지도 표시) */
  cargoDest(x: number, z: number) {
    let best: CTown | null = null, bd = Infinity
    for (const c of this.cargos) { const t = CTOWNS.find((k) => k.id === c.dest); if (t) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; best = t } } }
    return best
  }
  private ambushT = 60
  /** 짐을 싣고 들판을 지나면 가끔 약탈자가 노려요 */
  tick(dt: number, x: number, z: number, safe: boolean) {
    if (!this.cargos.length || safe) return
    this.ambushT -= dt
    if (this.ambushT > 0) return
    this.ambushT = 70 + Math.random() * 60
    if (Math.random() < 0.35) { this.g.ambush(x, z); this.g.toast('교역품을 노리는 약탈자들이 나타났어요!') }
  }
  /** 쓰러지면 짐 하나를 잃어요 */
  onDeath() {
    const c = this.cargos
    if (!c.length) return
    const lost = c.splice((Math.random() * c.length) | 0, 1)[0]
    this.g.toast(`쓰러지는 바람에 ${lost.name}을(를) 잃어버렸어요`)
    this.g.persist()
  }
  private buyCargo(name: string, cost: number, dest: CTown, pay: number) {
    const s = this.s, m = s.merchant!
    const slots = MERCH_RANKS[merchRank(m.n)].slots
    if (this.cargos.length >= slots) return this.g.toast(`짐은 한 번에 ${slots}개까지 나를 수 있어요 (등급이 오르면 늘어요)`)
    if (s.gold < cost) return this.g.toast('금화가 모자라요')
    s.gold -= cost
    this.cargos.push({ dest: dest.id, pay, name })
    this.g.toast(`${name}을(를) 실었어요. ${dest.name}(으)로 가세요`)
    this.g.persist()
  }
  private payFor(cost: number, dist: number) {
    const bonus = MERCH_RANKS[merchRank(this.s.merchant?.n ?? 0)].bonus
    return Math.round(cost * (1.4 + dist / 2500) * (1 + bonus))
  }

  // ───── 상인 길드장 ─────
  talkMerchant(name: string) {
    const s = this.s
    const m = (s.merchant ??= { joined: false, n: 0 })
    const rk = merchRank(m.n), R = MERCH_RANKS[rk]
    if (m.joined && this.cargos.length >= R.slots) {
      const t = this.cargoDest(0, 0)
      return this.g.talk([`${name}: 짐이 가득 찼어요. 먼저 ${t?.name ?? '목적지'}에 가져가세요. 마을 한가운데의 상인 길드 지부에 넘기면 돼요.`, `${name}: 들판에선 짐을 노리는 약탈자를 조심하고요. 쓰러지면 짐을 하나 잃어요.`])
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
      const pay = this.payFor(gd.cost, dist)
      const nat = NATIONS.find((n) => n.id === t.nation)?.short ?? ''
      return { label: `${gd.name} → ${t.name} (${nat})`, sub: `값 ${gd.cost} · 넘기면 ${pay} · 약 ${Math.round(dist)}m`, run: () => {
        this.buyCargo(gd.name, gd.cost, t, pay)
      } }
    })
    const nx = MERCH_RANKS[rk + 1]
    this.choose(`${name} · 교역 의뢰`, `${R.name} · 교역 ${m.n}번 · 짐 ${this.cargos.length}/${R.slots} · 이익 +${Math.round(R.bonus * 100)}%${nx ? ` · ${nx.name}까지 ${nx.need - m.n}번` : ''}. 어느 마을이든 한가운데의 지부에서 그 나라 특산품도 살 수 있어요.`, rows)
  }

  /** 교역품을 실은 채 목적지 마을 한가운데에 오면 넘길 수 있어요 */
  tradeCandidate(x: number, z: number) {
    const m = this.s.merchant
    if (!m?.joined) return null
    const t = townAt(x, z)
    if (!t || t.kind === 'hut' || t.kind === 'camp' || Math.hypot(x - t.x, z - t.z) > Math.min(40, t.r)) return null
    const mine = this.cargos.filter((c) => c.dest === t.id)
    if (mine.length) return { text: `${mine.map((c) => c.name).join(', ')} 넘기기 (상인 길드 지부)`, run: () => {
      let sum = 0
      for (const c of mine) { sum += c.pay; this.cargos.splice(this.cargos.indexOf(c), 1); m.n++ }
      this.g.onTrade?.()
      this.g.giveGold(sum)
      this.g.toast(`교역 성공! 금화 ${sum}을 받았어요`)
      const rk = merchRank(m.n), before = merchRank(m.n - mine.length)
      if (rk > before) this.g.toast(`상인 등급이 「${MERCH_RANKS[rk].name}」(으)로 올랐어요! 짐 ${MERCH_RANKS[rk].slots}개 · 이익 +${Math.round(MERCH_RANKS[rk].bonus * 100)}%`)
      this.g.persist()
    } }
    return { text: `상인 길드 지부 (${t.name})`, run: () => this.branch(t) }
  }
  /** 마을 지부: 그 나라 특산품을 사서 먼 마을로 날라요 */
  private branch(t: CTown) {
    const sp = SPECIALTY[t.nation] ?? SPECIALTY.trade
    const far = CTOWNS.filter((k) => (k.kind === 'town' || k.kind === 'capital' || k.kind === 'port') && k.nation !== t.nation && Math.hypot(k.x - t.x, k.z - t.z) > 700)
    const day = Math.floor(Date.now() / 86400000)
    const picks = [0, 1, 2].map((i) => far[(day * 5 + i * 11 + t.x | 0) % Math.max(1, far.length)]).filter((k, i, a) => k && a.indexOf(k) === i)
    const R = MERCH_RANKS[merchRank(this.s.merchant!.n)]
    this.choose(`${t.name} · 상인 길드 지부`, `이 고장 특산품: ${sp.name}. 다른 나라로 멀리 가져갈수록 값이 올라요. 짐 ${this.cargos.length}/${R.slots}`, picks.map((k) => {
      const dist = Math.hypot(k.x - t.x, k.z - t.z), pay = this.payFor(sp.cost, dist)
      const nat = NATIONS.find((n) => n.id === k.nation)?.short ?? ''
      return { label: `${sp.name} → ${k.name} (${nat})`, sub: `값 ${sp.cost} · 넘기면 ${pay} · 약 ${Math.round(dist)}m`, run: () => this.buyCargo(sp.name, sp.cost, k, pay) }
    }))
  }


  choose(title: string, note: string, rows: { label: string; sub?: string; run: () => void }[]) {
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
