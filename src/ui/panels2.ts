import { fishDexHtml, FISH } from '../game/gathering'
import { dailyHook } from '../game/extras'
// 메뉴 판 (2): 장비, 업적·칭호, 도감, 일지, 친구·길드·우편, 생활, 탈것
import { RARITY_COLOR, QUESTS, DIALOG, CHAPTERS } from '../data'
import { itemIcon } from './icons'
import { ITEMS, addItem, removeItem, itemCount } from '../items'
import { CONTENT_HOOKS, GEAR_SLOT_NAME, GEAR_SETS, wornSets, setPieces, ACHIEVEMENTS, CODEX_ENEMIES, RESEARCH_AT, RESEARCH_BONUS, researchLv, CODEX_PEOPLE, ZONES, RECIPES, LIFE_NAMES, lifeLevel, MOUNTS, FURNITURE, type GearSlot, type LifeKey } from '../content'
import { esc } from './screens'
import type { PanelCtx } from './panels'
import type { SaveData } from '../save'
import { CTOWNS, NATIONS, LANDMARKS, nationAt } from '../world/continent'
import { CAVES } from '../world/caves'
import { EGGS } from '../game/secrets'

export interface SocialHooks {
  nearby(): { id: string; name: string }[]
  online(name: string): boolean
  sendMail(to: string, text: string): boolean
  guildInvite(id: string): void
  partyInvite(id: string): void
}
export interface ExtraCtx extends PanelCtx { reward?(gold: number, items: [string, number][]): void; social?: SocialHooks; goHome(): void; summon(id: string): void; photo(): void; mounted(): boolean }

const stat = (k: string, v?: number) => (v ? `<span class="tag">${k} +${v}%</span>` : '')
const statsOf = (id: string) => { const it = ITEMS[id]; return it ? stat('공격력', it.atk) + stat('방어력', it.def) + stat('체력', it.hp) + stat('치명타', it.crit) + stat('공속', it.spd) : '' }

// ───── 장비 ─────
export function gearHtml(c: ExtraCtx) {
  const s = c.save
  const slot = (label: string, id: string | undefined, act: string) => {
    const it = id ? ITEMS[id] : undefined
    return `<div class="gslot" ${it ? `style="--rc:${RARITY_COLOR[it.rarity]}"` : ''}>${it ? itemIcon(it.id, 'sm') : ''}<small>${label}</small><b>${it ? esc(it.name) : '비어 있음'}</b><div>${it ? statsOf(it.id) : ''}</div>${it && act ? `<button class="btn sm" data-act="unequip" data-v="${act}">벗기</button>` : ''}</div>`
  }
  const own = Object.keys(s.inv).filter((id) => ITEMS[id]?.type === 'armor')
  return `<div class="gearpage">
    <div class="doll">
      ${slot('무기 칸 1', s.equip[0], '')}${slot('무기 칸 2', s.equip[1], '')}
      ${(['head', 'body', 'trinket'] as GearSlot[]).map((g) => slot(GEAR_SLOT_NAME[g], s.gear?.[g], g)).join('')}
    </div>
    <h4>방어구 세트 <small class="note">같은 세트를 2개, 3개 끼면 보너스가 붙어요</small></h4>
    ${Object.entries(GEAR_SETS).map(([sid, st]) => { const n = wornSets(s)[sid] ?? 0, have = setPieces(sid).filter((id) => s.inv[id] || Object.values(s.gear ?? {}).includes(id)).length
      const bt = (b: Record<string, number | undefined>) => Object.entries(b).map(([k, v]) => `${({ atk: '공격력', hp: '체력', def: '방어력', crit: '치명타', spd: '공격 속도', regen: '회복 속도' } as Record<string, string>)[k]} +${v}${k === 'crit' ? '%p' : '%'}`).join(', ')
      return `<div class="setrow ${n ? 'on' : ''}"><b>${esc(st.name)}</b> <small class="note">낀 것 ${n}/3 · 모은 것 ${have}/3 · 얻는 곳: ${esc(st.where)}</small><br><small class="${n >= 2 ? 'son' : 'note'}">2세트: ${bt(st.b2)}</small> · <small class="${n >= 3 ? 'son' : 'note'}">3세트: ${bt(st.b3)}</small></div>` }).join('')}
    <h4>가진 방어구와 장신구</h4>
    ${own.map((id) => { const it = ITEMS[id]; const on = Object.values(s.gear ?? {}).includes(id); return `<div class="srow"><span class="inm" style="color:${RARITY_COLOR[it.rarity]}">${itemIcon(id, 'sm')}${esc(it.name)} <small class="note">${GEAR_SLOT_NAME[it.gear!]}</small></span><span>${statsOf(id)}</span>${on ? '<small class="note">착용 중</small>' : `<button class="btn sm" data-act="wear" data-v="${id}">착용</button> <button class="btn sm" data-act="salvage" data-v="${id}">분해</button>`}</div>` }).join('') || '<p class="note">아직 없어요. 몬스터가 떨어뜨리거나, 생활 → 제작으로 만들 수 있어요.</p>'}
    <p class="note">무기는 가방에서 칸 1·2에 넣어요.</p></div>`
}

// ───── 업적 · 칭호 ─────
export function achHtml(c: ExtraCtx) {
  const s = c.save
  const got = new Set(s.ach)
  return `<div class="achpage"><p>지금 칭호: <b>${esc(ACHIEVEMENTS.find((a) => a.id === s.title)?.title ?? '없음')}</b> ${s.title ? '<button class="btn sm" data-act="title" data-v="">떼기</button>' : ''}</p>
    ${ACHIEVEMENTS.map((a) => {
      const done = got.has(a.id)
      if (a.secret && !done) return `<div class="ach un"><div class="am">?</div><div class="ab"><b>???</b><small class="note">숨겨진 업적</small></div></div>`
      const pr = a.progress?.(s)
      const bonus = a.titleBonus ? Object.entries(a.titleBonus).map(([k, v]) => `${({ atk: '공격력', hp: '체력', def: '방어력', crit: '치명타' } as Record<string, string>)[k]} +${v}%`).join(', ') : ''
      return `<div class="ach ${done ? 'done' : ''}"><div class="am">${done ? '✦' : '◇'}</div><div class="ab"><b>${a.name}</b><small class="note">${a.desc}</small>
        ${pr && !done ? `<div class="pbar"><i style="width:${Math.min(100, (pr[0] / pr[1]) * 100)}%"></i><span>${Math.min(pr[0], pr[1])} / ${pr[1]}</span></div>` : ''}
        ${a.title ? `<small>칭호 「${a.title}」${bonus ? ` · ${bonus}` : ''}</small>` : ''}</div>
        ${done && a.title ? (s.title === a.id ? '<small class="note">달고 있음</small>' : `<button class="btn sm" data-act="title" data-v="${a.id}">칭호 달기</button>`) : ''}</div>`
    }).join('')}</div>`
}

// ───── 도감 ─────
// ───── 도감 완성도: 모은 만큼 보상 ─────
export const CODEX_STEPS: { pct: number; gold: number; items: [string, number][]; text: string }[] = [
  { pct: 10, gold: 800, items: [['potion', 5]], text: '금화 800, 회복약 5개' },
  { pct: 25, gold: 2000, items: [['whetstone', 3], ['tmap', 1]], text: '금화 2000, 숫돌 3개, 보물 지도 1장' },
  { pct: 40, gold: 4000, items: [['mutant_shard', 5], ['whetstone', 4]], text: '금화 4000, 변이 조각 5개, 숫돌 4개' },
  { pct: 60, gold: 7000, items: [['pet_egg_gold', 1], ['tmap', 2]], text: '금화 7000, 빛나는 알, 보물 지도 2장' },
  { pct: 80, gold: 12000, items: [['mutant_shard', 12], ['whetstone', 8]], text: '금화 12000, 변이 조각 12개, 숫돌 8개' },
  { pct: 100, gold: 30000, items: [['pet_egg_gold', 2], ['mutant_shard', 25]], text: '금화 30000, 빛나는 알 2개, 변이 조각 25개' },
]
/** 도감에 실리는 모든 지역: 옛 지역 목록 + 대륙의 나라·마을·명소·동굴 (지역 이름 표시와 똑같은 이름으로) */
let ZALL: string[] | null = null
export function allZones() {
  if (ZALL) return ZALL
  const set = new Set<string>(ZONES)
  for (const n of NATIONS) set.add(n.name)
  for (const t of CTOWNS) set.add(`${nationAt(t.x, t.z).short} · ${t.name}`)
  for (const l of LANDMARKS) set.add(l.name)
  for (const c of CAVES) set.add(c.name)
  return (ZALL = [...set])
}
export function codexProgress(s: SaveData) {
  const k = s.kills ?? {}, dex = s.fishDex ?? {}, zones = new Set(s.zones)
  const parts = {
    '몬스터': [CODEX_ENEMIES.filter((e) => k[e.kind]).length, CODEX_ENEMIES.length],
    '물고기': [FISH.filter((f) => dex[f.dex]).length, FISH.length],
    '인물': [CODEX_PEOPLE.filter((p) => s.flags?.['met_' + p.id]).length, CODEX_PEOPLE.length],
    '비밀': [EGGS.filter((e) => s.eggs?.includes(e.id)).length, EGGS.length],
    '지역': [allZones().filter((z) => zones.has(z)).length, allZones().length],
  } as Record<string, [number, number]>
  let got = 0, all = 0
  for (const [g, n] of Object.values(parts)) { got += g; all += n }
  return { parts, got, all, pct: all ? Math.floor((got / all) * 1000) / 10 : 0 }
}
CONTENT_HOOKS.codexPct = (s) => codexProgress(s).pct
function codexHead(s: SaveData) {
  const p = codexProgress(s), claimed = s.codexClaim ?? []
  return `<div class="cxhead"><div class="cxbar"><i style="width:${Math.min(100, p.pct)}%"></i><b>도감 완성도 ${p.pct}% <small>(${p.got} / ${p.all})</small></b></div>
    <p class="note">${Object.entries(p.parts).map(([n, [g, a]]) => `${n} ${g}/${a}`).join(' · ')}</p>
    <div class="cxsteps">${CODEX_STEPS.map((st) => {
      const done = claimed.includes(st.pct), ok = p.pct >= st.pct
      return `<div class="cxs ${done ? 'done' : ok ? 'ok' : ''}"><b>${st.pct}%</b><small>${st.text}</small>${done ? '<span>받음</span>' : ok ? `<button class="btn sm" data-act="codexClaim" data-v="${st.pct}">받기</button>` : ''}</div>`
    }).join('')}</div></div>`
}

export function codexHtml(c: ExtraCtx) {
  const s = c.save
  const k = s.kills ?? {}
  const zones = new Set(s.zones)
  return `<div class="codex">${codexHead(s)}
    <h4>몬스터 <small class="note">같은 몬스터를 10·50·200마리 쓰러뜨리면 연구가 올라 그 몬스터에게 주는 피해가 3·6·10% 늘어요</small></h4>${CODEX_ENEMIES.map((e) => k[e.kind] ? `<div class="cx"><b>${e.name}</b> <small class="note">처치 ${k[e.kind]} · 연구 <span class="rs">${'★'.repeat(researchLv(k[e.kind]))}${'☆'.repeat(3 - researchLv(k[e.kind]))}</span>${researchLv(k[e.kind]) ? ` 피해 +${RESEARCH_BONUS[researchLv(k[e.kind])]}%` : ''}${researchLv(k[e.kind]) < 3 ? ` · 다음 ${RESEARCH_AT[researchLv(k[e.kind])]}마리` : ''}</small><p class="note">${e.desc}<br>사는 곳: ${e.where}</p></div>` : `<div class="cx un"><b>???</b><p class="note">아직 만나지 못했어요. 사는 곳: ${e.where}</p></div>`).join('')}
    ${fishDexHtml(s)}
    <h4>인물</h4>${CODEX_PEOPLE.map((p) => s.flags?.['met_' + p.id] ? `<div class="cx"><b>${p.name}</b><p class="note">${p.desc}</p></div>` : `<div class="cx un"><b>???</b></div>`).join('')}
    <h4>비밀 <small class="note">${(s.eggs ?? []).length} / ${EGGS.length}</small></h4>${EGGS.filter((e) => s.eggs?.includes(e.id)).map((e) => `<div class="cx"><b>✦ ${e.name}</b><p class="note">${e.desc}</p></div>`).join('')}${EGGS.length > (s.eggs?.length ?? 0) ? `<div class="cx un"><b>??? × ${EGGS.length - (s.eggs?.length ?? 0)}</b><p class="note">아직 아무도 모르는 곳이 있어요.</p></div>` : ''}
    <h4>지역 <small class="note">${allZones().filter((z) => zones.has(z)).length} / ${allZones().length}</small></h4><div class="zl">${allZones().map((z) => `<span class="${zones.has(z) ? 'on' : ''}">${zones.has(z) ? z : '???'}</span>`).join('')}</div>
  </div>`
}

// ───── 일지: 지나온 이야기 다시 읽기 ─────
const JOURNAL: Record<string, string[]> = {
  arrive: DIALOG.arrive, wolves: DIALOG.wolves_done, wolves_report: DIALOG.wolves_report, watch: DIALOG.watch,
  portal: DIALOG.portal, mutants: DIALOG.mutants_done, report: DIALOG.report, end: DIALOG.end,
  c2_letter: DIALOG.c2_letter, c2_hazel: DIALOG.c2_hazel, c2_skel: DIALOG.c2_skel_done, c2_back: DIALOG.c2_back, c2_felix: DIALOG.c2_felix,
  c2_runes: DIALOG.c2_runes_done, c2_spy: DIALOG.c2_spy, c2_yeti: DIALOG.c2_yeti_done, c2_tomb: DIALOG.c2_tomb, c2_guard: DIALOG.c2_guard_done, c2_oath: DIALOG.c2_oath,
  c3_rumor: DIALOG.c3_rumor, c3_bram: DIALOG.c3_bram, c3_crates: DIALOG.c3_crates_done, c3_gordon: DIALOG.c3_gordon, c3_camp: DIALOG.c3_camp_done, c3_cove: DIALOG.c3_cove, c3_captain: DIALOG.c3_captain_done, c3_end: DIALOG.c3_end,
  c4_orban: DIALOG.c4_orban, c4_leona: DIALOG.c4_leona, c4_felix: DIALOG.c4_felix, c4_forest: DIALOG.c4_forest_done, c4_altar: DIALOG.c4_altar, c4_morg: DIALOG.c4_morg_done, c4_sylvia: DIALOG.c4_sylvia,
  c4_ruin: DIALOG.c4_ruin, c4_hold: DIALOG.c4_hold_done, c4_colossus: DIALOG.c4_colossus_done, c4_after: DIALOG.c4_after, c4_end: DIALOG.c4_end,
}
let openEntry = ''
/** 일지 글: 따로 정한 게 없으면 그 퀘스트 이름으로 시작하는 대사들을 모아요 (5장부터도 다시 읽을 수 있게) */
function journalLines(id: string): string[] | undefined {
  if (JOURNAL[id]) return JOURNAL[id]
  const keys = Object.keys(DIALOG).filter((k) => k === id || k.startsWith(id + '_'))
  const out: string[] = []
  for (const k of keys) { const v = DIALOG[k]; if (Array.isArray(v)) out.push(...v) }
  return out.length ? out : undefined
}
export function journalHtml(c: ExtraCtx) {
  const s = c.save
  const done = QUESTS.slice(0, s.quest)
  const byCh = new Map<number, typeof done>()
  for (const q of done) byCh.set(q.chapter ?? 1, [...(byCh.get(q.chapter ?? 1) ?? []), q])
  return `<div class="journal">${[...byCh].map(([ch, qs]) => `<h4>${CHAPTERS[ch] ?? ch + '장'}</h4>${qs.map((q) => `<div class="je"><button class="jt" data-act="journal" data-v="${q.id}">${openEntry === q.id ? '▾' : '▸'} ${esc(q.title)}</button>${openEntry === q.id && journalLines(q.id) ? `<div class="jx">${journalLines(q.id)!.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}</div>`).join('')}`).join('') || '<p class="note">아직 쓴 일지가 없어요.</p>'}</div>`
}

// ───── 친구 · 길드 · 우편 ─────
let mailTo = ''
export function socialHtml(c: ExtraCtx) {
  const s = c.save
  const so = c.social
  const near = so?.nearby() ?? []
  return `<div class="social">
    ${so ? '' : '<p class="note">온라인이 꺼져 있어요. 설정에서 온라인을 켜면 근처 사람과 친구·길드·우편을 주고받을 수 있어요.</p>'}
    <h4>근처 사람</h4>${near.map((p) => `<div class="srow"><span>${esc(p.name)}</span><span>${s.friends!.includes(p.name) ? '<small class="note">친구</small>' : `<button class="btn sm" data-act="friend" data-v="${esc(p.name)}">친구 추가</button>`}</span><span><button class="btn sm" data-act="pinvite" data-v="${p.id}">파티 초대</button>${s.guild ? ` <button class="btn sm" data-act="ginvite" data-v="${p.id}">길드 초대</button>` : ''}</span></div>`).join('') || '<p class="note">근처에 다른 모험가가 없어요.</p>'}
    <h4>친구 <small class="note">${s.friends!.length}명</small></h4>${s.friends!.map((f) => `<div class="srow"><span>${so?.online(f) ? '🟢' : '⚪'} ${esc(f)}</span><span><button class="btn sm" data-act="mailto" data-v="${esc(f)}">편지 쓰기</button></span><span><button class="btn sm" data-act="unfriend" data-v="${esc(f)}">지우기</button></span></div>`).join('') || '<p class="note">아직 친구가 없어요.</p>'}
    <h4>길드</h4>${s.guild ? `<p>「${esc(s.guild)}」 소속 <button class="btn sm" data-act="gleave">길드 나가기</button></p><p class="note">이름 옆에 길드 이름이 보이고, 근처 사람을 길드에 초대할 수 있어요.</p>` : `<div class="row"><input class="tin" data-k="gname" maxlength="12" placeholder="새 길드 이름" /> <button class="btn sm" data-act="gmake">길드 만들기</button></div>`}
    <h4>우편함</h4>
    ${mailTo ? `<div class="mailw"><p>받는 사람: <b>${esc(mailTo)}</b></p><textarea data-k="mailtext" maxlength="300" placeholder="편지 내용"></textarea><div><button class="btn sm primary" data-act="mailsend">보내기</button> <button class="btn sm" data-act="mailto" data-v="">취소</button></div></div>` : ''}
    ${s.mail!.slice().reverse().map((m) => `<div class="mail ${m.read ? '' : 'new'}"><b>${esc(m.from)}</b> <small class="note">${new Date(m.t).toLocaleString('ko-KR')}</small><p>${esc(m.text)}</p></div>`).join('') || '<p class="note">받은 편지가 없어요.</p>'}
    <p class="note">편지는 받는 사람이 같은 세계에 접속해 있을 때 바로 전해져요. 서버가 없어서, 상대가 꺼져 있으면 보낼 수 없어요.</p>
  </div>`
}

// ───── 생활 ─────
export function lifeHtml(c: ExtraCtx) {
  const s = c.save
  const L = s.life!
  const lv = (k: LifeKey) => lifeLevel(L[k])
  const rec = (kind: 'craft' | 'cook') => RECIPES.filter((r) => r.kind === kind).map((r) => {
    const out = ITEMS[r.out]
    const ok = lv(kind) >= r.lv && r.need.every(([id, n]) => itemCount(s, id) >= n)
    return `<div class="srow"><span class="inm" style="color:${RARITY_COLOR[out.rarity]}">${itemIcon(out.id, 'sm')}${esc(out.name)}${r.n ? ` ×${r.n}` : ''} <small class="note">${esc(out.desc)}</small></span>
      <span>${r.need.map(([id, n]) => `<small class="${itemCount(s, id) >= n ? '' : 'lack'}">${ITEMS[id].name} ${itemCount(s, id)}/${n}</small>`).join(' · ')}${lv(kind) < r.lv ? ` <small class="lack">숙련 ${r.lv} 필요</small>` : ''}</span>
      <button class="btn sm" data-act="${kind}" data-v="${r.id}" ${ok ? '' : 'disabled'}>${kind === 'cook' ? '요리' : '만들기'}</button></div>`
  }).join('')
  const food = s.food && s.food.until > Date.now() ? `<p>먹은 음식: <b>${ITEMS[s.food.id].name}</b> <small class="note">${Math.ceil((s.food.until - Date.now()) / 60000)}분 남음</small></p>` : ''
  const foods = Object.keys(s.inv).filter((id) => ITEMS[id]?.type === 'food')
  return `<div class="lifepage">
    <div class="lv3">${(Object.keys(LIFE_NAMES) as LifeKey[]).map((k) => `<div><b>${LIFE_NAMES[k]}</b> 숙련 ${lv(k)}<div class="pbar"><i style="width:${((L[k] - 20 * (lv(k) - 1) ** 2) / (20 * lv(k) ** 2 - 20 * (lv(k) - 1) ** 2)) * 100}%"></i></div></div>`).join('')}</div>
    <p class="note">들판의 반짝이는 약초·광석에 다가가 F(상호작용)로 캐요. 물가에서는 낚시를 할 수 있어요.</p>
    ${food}${foods.length ? `<h4>음식 먹기</h4>${foods.map((id) => `<div class="srow"><span class="inm">${itemIcon(id, 'sm')}${ITEMS[id].name} ×${s.inv[id]}</span><small class="note">${ITEMS[id].desc}</small><button class="btn sm" data-act="eat" data-v="${id}">먹기</button></div>`).join('')}` : ''}
    <h4>제작</h4>${rec('craft')}<h4>요리</h4>${rec('cook')}</div>`
}

// ───── 탈것 · 하우징 ─────
export function mountHtml(c: ExtraCtx) {
  const s = c.save
  return `<div class="mountpage"><h4>탈것 <small class="note">G 키(패드 십자키 왼쪽)로 타고 내려요</small></h4>
    ${MOUNTS.map((m) => { const has = s.mounts!.includes(m.id); return `<div class="srow"><span><b>${m.name}</b> <small class="note">${m.desc} · 속도 ×${m.speed}</small></span><small class="note">${has ? '' : '얻는 법: ' + m.how}</small>${has ? (s.mount === m.id ? '<small class="note">고른 탈것</small>' : `<button class="btn sm" data-act="pickmount" data-v="${m.id}">고르기</button>`) : '<small class="lack">아직 없음</small>'}</div>` }).join('')}
    <h4>내 집 <small class="note">교역 도시 동쪽 골목</small></h4>
    <p class="note">가구를 사서 내 집에 놓을 수 있어요. 집 안에서 B 키로 꾸미기를 열어요.</p>
    <div class="row"><button class="btn" data-act="gohome">집으로 가기</button></div>
    <h4>가구 상점</h4>${FURNITURE.map((f) => `<div class="srow"><span>${f.name}</span><small class="note">가진 것 ${itemCount(s, 'fur_' + f.id)}</small><button class="btn sm" data-act="buyfur" data-v="${f.id}">${f.price} 금화</button></div>`).join('')}
    <h4>사진</h4><div class="row"><button class="btn" data-act="photo">사진 모드 열기</button> <small class="note">P 대신 메뉴에서 열어요 · UI 숨기기, 자유 카메라, 필터, 포즈</small></div>
  </div>`
}

// ───── 동작 ─────
export function extraAct(c: ExtraCtx, a: string, v: string, root: HTMLElement): boolean {
  const s = c.save, p = c.player
  switch (a) {
    case 'wear': {
      const it = ITEMS[v]; if (!it?.gear) return false
      s.gear![it.gear] = v; p.recalc(); c.toast(`${it.name} 착용`); return true
    }
    case 'unequip': delete s.gear![v as GearSlot]; p.recalc(); return true
    case 'title': s.title = v || undefined; p.recalc(); c.toast(v ? `칭호 「${ACHIEVEMENTS.find((x) => x.id === v)?.title}」` : '칭호를 뗐어요'); return true
    case 'journal': openEntry = openEntry === v ? '' : v; return true
    case 'codexClaim': {
      const st = CODEX_STEPS.find((x) => x.pct === Number(v)), cl = (s.codexClaim ??= [])
      if (!st || cl.includes(st.pct) || codexProgress(s).pct < st.pct) return false
      cl.push(st.pct); c.reward?.(st.gold, st.items); c.toast(`도감 ${st.pct}% 보상: ${st.text}`); return true
    }
    case 'friend': if (!s.friends!.includes(v)) s.friends!.push(v); c.toast(`${v}님을 친구로 추가했어요`); return true
    case 'unfriend': s.friends = s.friends!.filter((f) => f !== v); return true
    case 'pinvite': c.social?.partyInvite(v); c.toast('파티 초대를 보냈어요'); return false
    case 'ginvite': c.social?.guildInvite(v); c.toast('길드 초대를 보냈어요'); return false
    case 'gmake': {
      const n = (root.querySelector('[data-k="gname"]') as HTMLInputElement)?.value.trim()
      if (!n) { c.toast('길드 이름을 적어 주세요'); return false }
      if (s.gold < 100) { c.toast('길드를 만들려면 금화 100개가 필요해요'); return false }
      s.gold -= 100; s.guild = n; c.toast(`길드 「${n}」을 만들었어요`); return true
    }
    case 'gleave': s.guild = undefined; return true
    case 'mailto': mailTo = v; return true
    case 'mailsend': {
      const t = (root.querySelector('[data-k="mailtext"]') as HTMLTextAreaElement)?.value.trim()
      if (!t) return false
      if (!c.social?.sendMail(mailTo, t)) { c.toast(`${mailTo}님이 지금 접속해 있지 않아요`); return false }
      c.toast('편지를 보냈어요'); mailTo = ''; return true
    }
    case 'craft': case 'cook': {
      const r = RECIPES.find((x) => x.id === v)
      if (!r || !r.need.every(([id, n]) => itemCount(s, id) >= n) || lifeLevel(s.life![r.kind]) < r.lv) return false
      if (r.out === 'potion' && s.potions + (r.n ?? 1) > 20) { c.toast('회복약은 20개까지 들 수 있어요. 재료가 아까우니 먼저 써 주세요'); return false }
      for (const [id, n] of r.need) removeItem(s, id, n)
      addItem(s, r.out, r.n ?? 1)
      s.life![r.kind] += 6 + r.lv * 3
      if (r.kind === 'cook') s.life!.cooked++
      dailyHook.fn?.('craft')
      c.toast(`${ITEMS[r.out].name}${r.n ? ` ${r.n}개` : ''}을(를) ${r.kind === 'cook' ? '요리했어요' : '만들었어요'}`)
      return true
    }
    case 'eat': {
      if (!itemCount(s, v)) return false
      removeItem(s, v); s.food = { id: v, until: Date.now() + 10 * 60000 }; p.recalc(); c.toast(`${ITEMS[v].name}을(를) 먹었어요`); return true
    }
    case 'pickmount': s.mount = v; return true
    case 'gohome': c.goHome(); return false
    case 'photo': c.photo(); return false
    case 'buyfur': {
      const f = FURNITURE.find((x) => x.id === v)
      if (!f || s.gold < f.price) { c.toast('금화가 모자라요'); return false }
      s.gold -= f.price; addItem(s, 'fur_' + f.id); return true
    }
  }
  return false
}

// 가구도 아이템으로 셀 수 있게 등록
for (const f of FURNITURE) ITEMS['fur_' + f.id] = { id: 'fur_' + f.id, name: f.name, type: 'material', rarity: '일반', desc: '내 집에 놓는 가구', price: Math.round(f.price / 2) }
