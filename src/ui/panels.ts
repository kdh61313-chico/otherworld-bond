import { enhName, enhOf, enhBonus } from '../game/extras'
// 게임 메뉴 안의 판: 가방, 능력치, 스킬 트리, 퀘스트, 상점
import { JOBS, RACES, RARITY_COLOR, QUESTS, XP_TABLE, MAX_LEVEL, type JobId } from '../data'
import { AWK_INFO, AWK_CAP, awkNeed, type AwkKey } from '../content'
import { ITEMS, addItem, removeItem, UNIQUES } from '../items'
import { advBranches, adv1Of, adv2Of, className, ultName, ADV1_LEVEL } from '../classes'
import { STAT_INFO, JOB_TREES, COMMON_TREE, RACE_TREE, nodeById, type StatKey, type Branch, type TreeNode } from '../progress'
import type { SaveData } from '../save'
import type { Player } from '../game/player'
import { esc } from './screens'
import { itemIcon } from './icons'

export interface PanelCtx {
  save: SaveData
  player: Player
  toast(t: string): void
  sideHtml?: () => string
  stock?: string[]
}

const RANK: Record<string, number> = { 일반: 0, 고급: 1, 희귀: 2, 영웅: 3, 전설: 4 }
// 분해: 무기와 방어구를 재료로
const SALV: Record<string, [string, number][]> = { 일반: [['ore', 1]], 고급: [['ore', 2]], 희귀: [['whetstone', 1]], 영웅: [['whetstone', 2], ['mutant_shard', 1]], 전설: [['whetstone', 4], ['mutant_shard', 3]] }
const salvOut = (s: PanelCtx['save'], id: string) => { const it = ITEMS[id], out = new Map<string, number>(SALV[it.rarity] ?? []); const e = it.type === 'weapon' ? enhOf(s, id) : 0; if (e) out.set('whetstone', (out.get('whetstone') ?? 0) + e); return out }
let armedSalv = ''
const isGear = (id: string) => { const t = ITEMS[id]?.type; return t === 'weapon' || t === 'armor' }
const bulkList = (s: PanelCtx['save']) => Object.keys(s.inv).filter((id) => isGear(id) && RANK[ITEMS[id].rarity] <= 1 && !s.equip.includes(id) && !Object.values(s.gear ?? {}).includes(id) && !(ITEMS[id].type === 'weapon' && enhOf(s, id)) && !ITEMS[id].set)
const pct = (v?: number) => (v ? `+${v}%` : '기본')

// ───── 가방 ─────
let selItem = ''
export function bagHtml(c: PanelCtx) {
  const s = c.save
  const ids = Object.keys(s.inv).filter((id) => ITEMS[id])
  const weapons = ids.filter((id) => ITEMS[id].type === 'weapon').sort((a, b) => RANK[ITEMS[b].rarity] - RANK[ITEMS[a].rarity])
  const mats = ids.filter((id) => ITEMS[id].type === 'material')
  if (!selItem || !s.inv[selItem]) selItem = s.equip[s.weapon]
  const cell = (id: string) => {
    const it = ITEMS[id]
    const eq = s.equip.includes(id)
    const mine = it.type !== 'weapon' || it.job === s.job
    return `<button class="slot ${id === selItem ? 'sel' : ''} ${mine ? '' : 'dim'}" data-act="pick" data-v="${id}" style="--rc:${RARITY_COLOR[it.rarity]}">
      ${itemIcon(id)}
      <span class="nm">${esc(it.type === 'weapon' ? enhName(s, it.id) : it.name)}</span>${(s.inv[id] ?? 0) > 1 ? `<b class="ct">${s.inv[id]}</b>` : ''}${eq ? '<i class="eq">착용</i>' : ''}</button>`
  }
  const it = ITEMS[selItem]
  let detail = '<p class="note">아이템을 고르면 자세히 보여요.</p>'
  if (it) {
    const cur = it.type === 'weapon' ? ITEMS[s.equip[s.weapon]] : undefined
    const cmp = (k: 'atk' | 'spd' | 'crit' | 'hp', label: string) => {
      const a = it[k] ?? 0, b = cur?.[k] ?? 0
      const d = a - b
      return `<tr><td>${label}</td><td>${pct(a)}</td><td class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${cur && cur !== it && d ? (d > 0 ? '▲' : '▼') + Math.abs(d) : ''}</td></tr>`
    }
    const job = it.job ? JOBS[it.job] : undefined
    detail = `<div class="dhead">${itemIcon(it.id, 'big')}<h3 style="color:${RARITY_COLOR[it.rarity]}">${esc(it.type === 'weapon' ? enhName(s, it.id) : it.name)}</h3>${it.type === 'weapon' && enhOf(s, it.id) ? `<p class="note">강화 +${enhOf(s, it.id)}: 공격력 +${enhBonus(enhOf(s, it.id)).atk}%${enhBonus(enhOf(s, it.id)).crit ? ` · 치명타 +${enhBonus(enhOf(s, it.id)).crit.toFixed(1)}%p` : ''}</p>` : ''}</div>
      <p class="note">${it.rarity} · ${it.type === 'weapon' ? `${job?.name} ${job?.weapons[it.slot!].name}` : it.type === 'material' ? '재료' : '소모품'}</p>
      <p>${esc(it.desc)}</p>
      ${it.uniq ? `<p class="uniq">✦ 고유 효과 「${UNIQUES[it.uniq].name}」 — ${UNIQUES[it.uniq].desc}</p>` : ''}
      ${it.type === 'weapon' ? `<table class="cmp">${cmp('atk', '공격력')}${cmp('spd', '공격 속도')}${cmp('crit', '치명타')}${cmp('hp', '체력')}</table>
        ${it.job !== s.job ? '<p class="note">다른 직업의 무기예요. 상인에게 팔 수 있어요.</p>'
          : `<div class="row">${[0, 1].map((k) => s.equip[k] === it.id ? `<span class="note">무기 칸 ${k + 1}에 들고 있어요 </span>` : `<button class="btn ${k === s.weapon ? 'primary' : ''}" data-act="equip" data-v="${k}:${it.id}">칸 ${k + 1}에 착용</button>`).join(' ')}</div>
          <p class="note">무기 칸 두 개에 넣은 무기는 싸우는 중에 Tab(패드 Y)으로 바꿔 들 수 있어요. 교체 대기시간 3초.</p>`}` : ''}
      ${!s.equip.includes(it.id) && it.price ? `<button class="btn" data-act="sell" data-v="${it.id}">팔기 (${Math.round(it.price / 2)} 금화)</button><small class="note"> 상인 근처에서만</small>` : ''}
      ${isGear(it.id) && !s.equip.includes(it.id) && !Object.values(s.gear ?? {}).includes(it.id) ? `<button class="btn" data-act="salvage" data-v="${it.id}">분해</button><small class="note"> → ${[...salvOut(s, it.id)].map(([k, n]) => `${ITEMS[k]?.name} ${n}`).join(', ')} · 어디서나</small>` : ''}`
  }
  return `<div class="bag">
    <div class="bag-l">
      <div class="gold">금화 <b>${s.gold}</b> · 회복약 <b>${s.potions}</b>개 ${bulkList(s).length ? `<button class="btn sm" data-act="salvall">일반·고급 장비 ${bulkList(s).reduce((n, id) => n + (s.inv[id] ?? 0), 0)}개 모두 분해</button>` : ''}</div>
      <h4>무기 칸</h4><div class="wslots">${[0, 1].map((k) => { const e = ITEMS[s.equip[k]]; return `<div class="wslot ${k === s.weapon ? 'on' : ''}" ${e ? `style="--rc:${RARITY_COLOR[e.rarity]}"` : ''}>${e ? itemIcon(e.id, 'sm') : ''}<small>칸 ${k + 1}${k === s.weapon ? ' · 손에 듦' : ''}</small><b>${e ? esc(e.name) : '비어 있음'}</b>${e ? `<small class="note">${JOBS[e.job!].weapons[e.slot!].name} · 공격력 ${pct(e.atk)} · 공속 ${pct(e.spd)}</small>` : ''}</div>` }).join('')}</div>
      <h4>무기</h4><div class="grid">${weapons.map(cell).join('') || '<p class="note">없음</p>'}</div>
      <h4>재료</h4><div class="grid">${mats.map(cell).join('') || '<p class="note">아직 모은 재료가 없어요.</p>'}</div>
    </div>
    <div class="bag-r">${detail}</div></div>`
}

// ───── 능력치 ─────
export function statsHtml(c: PanelCtx) {
  const s = c.save, p = c.player
  const race = RACES.find((r) => r.id === s.race)!
  const st = s.stats!
  const pts = s.statPts ?? 0
  const next = XP_TABLE[s.level] ?? XP_TABLE[XP_TABLE.length - 1]
  const row = (k: StatKey) => `<div class="stat"><span class="sn">${STAT_INFO[k].name}</span><b>${st[k]}</b>
    <small class="note">${STAT_INFO[k].desc}</small>
    <button class="pm" data-act="stat" data-v="${k}" ${pts ? '' : 'disabled'}>+</button></div>`
  return `<div class="statpage">
    <div class="who"><h3>${esc(s.name)}</h3>
      <p>${esc(className(p.job.name, s.adv1, s.adv2))} <small class="note">(${p.job.name} · ${p.job.line} · ${p.job.role})</small> · ${race.name} <small class="note">[${race.rarity}]</small></p>
      <p class="note">${race.ability}</p>
      <p>레벨 <b>${s.level}</b> · 경험치 ${s.xp} / ${next}</p></div>
    <h4>능력치 분배 <span class="pts">${pts ? `남은 점수 ${pts}` : ''}</span></h4>
    ${(['str', 'vit', 'agi', 'spi'] as StatKey[]).map(row).join('')}
    <div class="row"><button class="btn" data-act="statreset">능력치 다시 나누기</button><small class="note"> 마을에서는 무료예요</small></div>
    ${s.level >= MAX_LEVEL ? (() => { const a = s.awk ?? { lv: 0, xp: 0, pts: 0, a: { atk: 0, hp: 0, crit: 0, def: 0 } }; return `<h4>각성 <span class="pts">${a.pts ? `남은 각성 점수 ${a.pts}` : ''}</span> <small class="note">최고 레벨 뒤 얻는 경험치로 각성 단계가 올라요 · ${a.lv}단계 · 다음까지 ${a.xp} / ${awkNeed(a.lv)}</small></h4>
    ${(Object.keys(AWK_INFO) as AwkKey[]).map((k) => `<div class="stat"><span class="sn">${AWK_INFO[k].name}</span><b>${a.a[k]}</b><small class="note">${AWK_INFO[k].desc} +${+(a.a[k] * AWK_INFO[k].per).toFixed(1)}${AWK_INFO[k].unit} (한 점에 +${AWK_INFO[k].per}${AWK_INFO[k].unit}, 최대 ${AWK_CAP}점)</small><button class="pm" data-act="awk" data-v="${k}" ${a.pts && a.a[k] < AWK_CAP ? '' : 'disabled'}>+</button></div>`).join('')}` })() : ''}
    <h4>최종 능력</h4>
    <table class="kv">
      <tr><td>체력</td><td>${Math.ceil(p.hp)} / ${p.maxHp}</td><td>${p.job.resource}</td><td>${Math.floor(p.mp)} / ${p.maxMp}</td></tr>
      <tr><td>공격력</td><td>${Math.round(p.atk)}</td><td>방어력</td><td>${Math.round(p.def)}</td></tr>
      <tr><td>치명타</td><td>${(p.critRate * 100).toFixed(1)}%</td><td>공격 속도</td><td>${Math.round(p.atkSpeed * 100)}%</td></tr>
      <tr><td>이동 속도</td><td>${p.spd.toFixed(1)}</td><td>스킬 대기시간</td><td>-${Math.min(40, p.mods.cdr)}%</td></tr>
    </table>
    <h4>스킬</h4>
    <p>${p.job.skills.map((k) => `<b>${k.name}</b> <small class="note">— ${k.desc}</small>`).join('<br>')}<br><b>${esc(ultName(p.job.ultimate.name, s.adv1, s.adv2))}</b> <small class="note">(궁극기) — ${p.job.ultimate.desc}</small></p>
  </div>`
}

// ───── 스킬 트리 ─────
let selNode = ''
const canLearn = (s: SaveData, n: TreeNode) => !(s.learned!.includes(n.id)) && (!n.req || s.learned!.includes(n.req)) && (s.skillPts ?? 0) > 0

export function treeHtml(c: PanelCtx) {
  const s = c.save
  const job = s.job as JobId
  const wuxia = JOBS[job].line === '무협'
  const inner = JOB_TREES[job]
  const outer: Branch[] = [...COMMON_TREE, RACE_TREE[s.race] ?? RACE_TREE.human]
  const W = 520, C = W / 2
  const learned = new Set(s.learned)
  type P = { n: TreeNode; x: number; y: number; b: Branch; core: boolean }
  const pts: P[] = []
  // 직업 가지 3개: 중심에서 바깥으로 (판타지는 방사형, 무협은 몸을 따라 흐르는 경락)
  inner.forEach((b, bi) => {
    b.nodes.forEach((n, i) => {
      let x: number, y: number
      if (!wuxia) {
        const a = -Math.PI / 2 + (bi * Math.PI * 2) / 3
        const r = 52 + i * 34
        const sway = Math.sin(i * 1.3) * 0.12
        x = C + Math.cos(a + sway) * r; y = C + Math.sin(a + sway) * r
      } else {
        // 단전(배꼽 아래)에서 출발: 하나는 위로(머리), 둘은 양팔로
        const t = i / 4
        if (bi === 0) { x = C + Math.sin(t * 3) * 10; y = C + 40 - t * 190 }
        else { const sg = bi === 1 ? -1 : 1; x = C + sg * (20 + t * 165); y = C + 10 - Math.sin(t * Math.PI) * 60 + t * 40 }
      }
      pts.push({ n, x, y, b, core: !!n.mods.core })
    })
  })
  // 공용, 종족 가지: 바깥 세 귀퉁이 (왼쪽 아래, 오른쪽 아래, 왼쪽 위)
  const corners: [number, number, number, number][] = [[40, 486, 0, -42], [W - 40, 486, 0, -42], [40, 40, 0, 42]]
  outer.forEach((b, bi) => {
    const [ox, oy, dx, dy] = corners[bi]
    b.nodes.forEach((n, i) => pts.push({ n, x: ox + dx * i, y: oy + dy * i, b, core: false }))
  })
  const at = new Map(pts.map((p) => [p.n.id, p]))
  const col = wuxia ? '#7fe0c8' : '#f1cf7a'
  const links = pts.map((p) => {
    const q = p.n.req ? at.get(p.n.req) : undefined
    const on = learned.has(p.n.id)
    if (!q) {
      if (outer.includes(p.b)) return ''
      return `<line x1="${C}" y1="${wuxia ? C + 40 : C}" x2="${p.x}" y2="${p.y}" class="lk ${on ? 'on' : ''}" />`
    }
    return wuxia
      ? `<path d="M${q.x},${q.y} Q${(q.x + p.x) / 2 + 8},${(q.y + p.y) / 2 - 8} ${p.x},${p.y}" class="lk ${on ? 'on' : ''}" />`
      : `<line x1="${q.x}" y1="${q.y}" x2="${p.x}" y2="${p.y}" class="lk ${on ? 'on' : ''}" />`
  }).join('')
  const nodes = pts.map((p) => {
    const on = learned.has(p.n.id)
    const open = canLearn(s, p.n)
    const r = p.core ? 15 : 10
    return `<g class="nd ${on ? 'on' : ''} ${open ? 'open' : ''} ${p.core ? 'core' : ''} ${selNode === p.n.id ? 'sel' : ''}" data-act="node" data-v="${p.n.id}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
      ${wuxia ? `<circle r="${r}" /><circle r="${r * 0.35}" class="dot" />` : p.core ? `<polygon points="0,-${r} ${r * 0.95},-${r * 0.3} ${r * 0.6},${r * 0.8} -${r * 0.6},${r * 0.8} -${r * 0.95},-${r * 0.3}" />` : `<rect x="-${r * 0.75}" y="-${r * 0.75}" width="${r * 1.5}" height="${r * 1.5}" transform="rotate(45)" />`}
    </g>`
  }).join('')
  // 배경: 판타지 = 마법진, 무협 = 사람 몸 윤곽
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ'
  const bg = wuxia
    ? `<g class="body"><circle cx="${C}" cy="${C - 170}" r="34" /><path d="M${C - 30},${C - 132} Q${C - 120},${C - 120} ${C - 200},${C + 60} M${C + 30},${C - 132} Q${C + 120},${C - 120} ${C + 200},${C + 60} M${C - 30},${C - 132} L${C - 40},${C + 80} L${C - 60},${C + 230} M${C + 30},${C - 132} L${C + 40},${C + 80} L${C + 60},${C + 230}" /><circle cx="${C}" cy="${C + 40}" r="16" class="dantian" /></g>`
    : `<g class="circle"><circle cx="${C}" cy="${C}" r="205" /><circle cx="${C}" cy="${C}" r="190" />${[...runes].map((ch, i) => { const a = (i / runes.length) * Math.PI * 2; return `<text x="${C + Math.cos(a) * 197}" y="${C + Math.sin(a) * 197 + 4}" transform="rotate(${(a * 180) / Math.PI + 90} ${C + Math.cos(a) * 197} ${C + Math.sin(a) * 197})">${ch}</text>` }).join('')}<polygon points="${[0, 1, 2, 3, 4, 5].map((i) => { const a = -Math.PI / 2 + i * Math.PI / 3; return `${C + Math.cos(a) * 120},${C + Math.sin(a) * 120}` }).join(' ')}" /><circle cx="${C}" cy="${C}" r="26" /></g>`
  const labels = inner.map((b, bi) => {
    const last = at.get(b.nodes[b.nodes.length - 1].id)!
    const dy = last.y < C ? -24 : 30
    return `<text class="bl" x="${last.x}" y="${last.y + dy}">${b.name}</text>`
  }).join('') + outer.map((b, bi) => { const f = at.get(b.nodes[b.nodes.length - 1].id)!; return `<text class="bl sm" x="${f.x + (bi === 1 ? -6 : 6)}" y="${f.y + (bi === 2 ? 24 : -16)}" style="text-anchor:${bi === 1 ? 'end' : 'start'}">${b.name}</text>` }).join('')
  const n = selNode ? nodeById(job, s.race, selNode) : null
  const adv = advBranches(s.adv1, s.adv2)
  const br = n ? [...inner, ...outer, ...adv].find((b) => b.nodes.includes(n)) : null
  const detail = n
    ? `<h3>${n.name}${n.mods.core || n.mods.advCore ? ' <small class="core-tag">핵심</small>' : ''}</h3><p class="note">${br?.name} — ${br?.desc}</p><p>${n.desc}</p>
      ${learned.has(n.id) ? '<p class="note">배웠어요.</p>' : canLearn(s, n) ? `<button class="btn primary" data-act="learn" data-v="${n.id}">배우기 (1점)</button>` : n.req && !learned.has(n.req) ? '<p class="note">앞의 노드를 먼저 배워야 해요.</p>' : '<p class="note">스킬 포인트가 모자라요.</p>'}`
    : `<p class="note">노드를 눌러 보세요. 가지 끝의 큰 노드는 플레이 방식을 바꾸는 <b>핵심 노드</b>예요.</p>`
  return `<div class="tree ${wuxia ? 'wx' : 'fa'}" style="--tc:${col}">
    <div class="tleft"><svg viewBox="0 0 ${W} ${W}" class="tsvg">${bg}${links}${nodes}${labels}</svg>
    ${advTreeHtml(s, adv, learned, selNode)}</div>
    <div class="tdet"><div class="pts">스킬 포인트 <b>${s.skillPts ?? 0}</b> <small class="note">(레벨이 오를 때마다 1점)</small></div>${detail}
      <button class="btn" data-act="treereset">스킬 다시 찍기</button><small class="note"> 마을에서는 무료예요</small></div>
  </div>`
}

// 전직하면 열리는 가지 (한 줄에 노드 5개, 마지막이 전직 핵심 능력)
function advTreeHtml(s: SaveData, adv: Branch[], learned: Set<string>, sel: string | null) {
  const a1 = adv1Of(s.adv1), a2 = adv2Of(s.adv2)
  if (!a1) return `<div class="advtree"><h4>전직 가지</h4><p class="note">레벨 ${ADV1_LEVEL}이 되면 교역 도시 모험가 길드 앞의 교관 가렌에게 1차 전직을 할 수 있어요. 전직하면 가지 네 개가 여기에 열려요.</p></div>`
  return `<div class="advtree" style="--ac:#${(a2 ?? a1).color.toString(16).padStart(6, '0')}"><h4>${esc(className('', s.adv1, s.adv2))} 가지 <small class="note">${a2 ? '1차 · 2차 혼합' : '1차 전직'}</small></h4>
    ${adv.map((b) => `<div class="arow"><span class="an">${esc(b.name)}</span>${b.nodes.map((nd, i) => `<button class="anode ${learned.has(nd.id) ? 'on' : ''} ${canLearn(s, nd) ? 'open' : ''} ${i === b.nodes.length - 1 ? 'core' : ''} ${sel === nd.id ? 'sel' : ''}" data-act="node" data-v="${nd.id}" title="${esc(nd.name)}">${i === b.nodes.length - 1 ? '◆' : '◇'}</button>`).join('<i></i>')}</div>`).join('')}
  </div>`
}

// ───── 퀘스트 ─────
export function questHtml(c: PanelCtx) {
  const s = c.save
  const done = QUESTS.slice(0, s.quest)
  const cur = QUESTS[s.quest]
  return `<div class="qpage">
    ${cur ? `<h3>${esc(cur.title)}</h3><p>${esc(cur.goal)}${cur.count ? ` (${s.questCount}/${cur.count})` : ''}</p>` : '<p>지금 받은 퀘스트를 모두 마쳤어요.</p>'}
    ${c.sideHtml?.() ?? ''}
    <h4>지난 이야기</h4>
    <ol class="done">${done.map((q) => `<li>${esc(q.title)}</li>`).join('') || '<li class="note">아직 없어요</li>'}</ol>
  </div>`
}

// ───── 동작 ─────
export function panelAct(c: PanelCtx, a: string, v: string, inTown: boolean, nearMerchant: boolean): boolean {
  const s = c.save, p = c.player
  switch (a) {
    case 'pick': selItem = v; return true
    case 'equip': {
      const [k, id] = [Number(v.split(':')[0]) as 0 | 1, v.split(':')[1]]
      const it = ITEMS[id]
      if (!it || it.job !== s.job) return false
      const o = k === 0 ? 1 : 0
      if (s.equip[o] === id) s.equip[o] = s.equip[k] // 다른 칸에 있던 거면 맞바꾸기
      s.equip[k] = id
      if (!ITEMS[s.equip[0]]) { s.equip[0] = s.equip[1]; s.equip[1] = '' }
      p.refreshWeapon()
      c.toast(`${it.name}을(를) 무기 칸 ${k + 1}에 넣었어요`)
      return true
    }
    case 'salvage': {
      const it = ITEMS[v]
      if (!it || !isGear(v) || !s.inv[v] || s.equip.includes(v) || Object.values(s.gear ?? {}).includes(v)) return false
      if (RANK[it.rarity] >= 3 && armedSalv !== v) { armedSalv = v; c.toast(`${it.rarity} 장비예요. 한 번 더 누르면 분해해요`); return false }
      armedSalv = ''
      const out = salvOut(s, v)
      removeItem(s, v); if (s.enh?.[v] && !s.inv[v]) delete s.enh[v]
      for (const [k, n] of out) addItem(s, k, n)
      c.toast(`「${it.name}」 분해: ${[...out].map(([k, n]) => `${ITEMS[k]?.name} ${n}`).join(', ')}`)
      return true
    }
    case 'salvall': {
      const tot = new Map<string, number>(); let cnt = 0
      for (const id of bulkList(s)) {
        const n = s.inv[id] ?? 0
        for (let i = 0; i < n; i++) { for (const [k, q] of salvOut(s, id)) tot.set(k, (tot.get(k) ?? 0) + q); cnt++ }
        removeItem(s, id, n)
      }
      for (const [k, n] of tot) addItem(s, k, n)
      if (cnt) c.toast(`장비 ${cnt}개 분해: ${[...tot].map(([k, n]) => `${ITEMS[k]?.name} ${n}`).join(', ')}`)
      return cnt > 0
    }
    case 'sell': {
      const it = ITEMS[v]
      if (!it || !nearMerchant) { c.toast('상인 근처에서만 팔 수 있어요'); return false }
      const worn = s.equip.filter((e) => e === v).length + Object.values(s.gear ?? {}).filter((g) => g === v).length
      if ((s.inv[v] ?? 0) <= worn) { c.toast('끼고 있는 장비는 팔 수 없어요. 먼저 벗어 주세요'); return false }
      removeItem(s, v); s.gold += Math.round((it.price ?? 0) / 2)
      return true
    }
    case 'stat':
      if ((s.statPts ?? 0) <= 0) return false
      s.stats![v as StatKey]++; s.statPts!--; p.recalc(); return true
    case 'awk': {
      const a = s.awk, k = v as AwkKey
      if (!a || a.pts <= 0 || !(k in AWK_INFO) || a.a[k] >= AWK_CAP) return false
      a.a[k]++; a.pts--; p.recalc(); return true
    }
    case 'statreset': {
      if (!inTown) { c.toast('능력치는 마을에서만 다시 나눌 수 있어요'); return false }
      const st = s.stats!
      s.statPts = (s.statPts ?? 0) + st.str + st.vit + st.agi + st.spi
      s.stats = { str: 0, vit: 0, agi: 0, spi: 0 }; p.recalc(); return true
    }
    case 'node': selNode = v; return true
    case 'learn': {
      const n = nodeById(s.job as JobId, s.race, v)
      if (!n || !canLearn(s, n)) return false
      s.learned!.push(v); s.skillPts!--; p.recalc()
      if (n.mods.core || n.mods.advCore) c.toast(`핵심 노드 「${n.name}」을 깨우쳤어요!`)
      return true
    }
    case 'treereset':
      if (!inTown) { c.toast('스킬은 마을에서만 다시 찍을 수 있어요'); return false }
      s.skillPts = (s.skillPts ?? 0) + s.learned!.length; s.learned = []; p.recalc(); return true
    case 'buy': {
      const it = ITEMS[v]
      if (!it?.price || s.gold < it.price) { c.toast('금화가 모자라요'); return false }
      if (v === 'potion' && s.potions >= 20) { c.toast('회복약은 20개까지 들 수 있어요'); return false }
      s.gold -= it.price; addItem(s, v); return true
    }
  }
  return false
}

// ───── 상점 ─────
export function shopHtml(c: PanelCtx) {
  const s = c.save
  // 끼고 있는 무기·방어구는 그 수만큼 남겨 둬요 (마지막 하나를 팔면 낀 채로 사라져요)
  const worn = (id: string) => s.equip.filter((e) => e === id).length + Object.values(s.gear ?? {}).filter((g) => g === id).length
  const sell = Object.keys(s.inv).filter((id) => ITEMS[id] && (s.inv[id] ?? 0) > worn(id) && (ITEMS[id].type === 'material' || ITEMS[id].job !== s.job))
  const stock = (c.stock ?? ['potion', `${s.job}.1.0`, `${s.job}.0.1`, `${s.job}.1.1`]).filter((id) => ITEMS[id])
  return `<div class="shop"><div class="gold">금화 <b>${s.gold}</b> · 회복약 <b>${s.potions}</b>/20</div>
    <h4>사기</h4>${stock.map((id) => { const it = ITEMS[id]; return `<div class="srow"><span class="inm" style="color:${RARITY_COLOR[it.rarity]}">${itemIcon(id, 'sm')}${esc(it.name)}</span><small class="note">${esc(it.desc)}${it.atk ? ` · 공격력 +${it.atk}%` : ''}${it.def ? ` · 방어 +${it.def}%` : ''}${it.hp ? ` · 체력 +${it.hp}%` : ''}</small><button class="btn" data-act="buy" data-v="${id}">${it.price} 금화</button></div>` }).join('')}
    <h4>팔기</h4>${sell.map((id) => { const it = ITEMS[id]; return `<div class="srow"><span class="inm" style="color:${RARITY_COLOR[it.rarity]}">${itemIcon(id, 'sm')}${esc(it.name)}</span><small class="note">${s.inv[id]}개</small><button class="btn" data-act="sell" data-v="${id}">${Math.round((it.price ?? 0) / 2)} 금화</button></div>` }).join('') || '<p class="note">팔 만한 물건이 없어요. (지금 들고 있는 무기와 자기 직업 무기는 여기 안 나와요)</p>'}
  </div>`
}
