// 메뉴 콘텐츠 데이터: 방어구, 업적과 칭호, 도감, 생활(채집·제작·요리), 탈것, 가구
import { repTiers } from './game/rep'
import { petBonus } from './petdata'
import { ITEMS, type ItemDef } from './items'
import type { SaveData } from './save'
import { QUESTS, type Rarity } from './data'

// ───── 방어구와 장신구 ─────
export type GearSlot = 'head' | 'body' | 'trinket'
export const GEAR_SLOT_NAME: Record<GearSlot, string> = { head: '투구', body: '갑옷', trinket: '장신구' }
const GEAR: [string, GearSlot, string, Rarity, Partial<ItemDef>][] = [
  ['g_leather_cap', 'head', '가죽 모자', '일반', { hp: 3, def: 3 }],
  ['g_iron_helm', 'head', '쇠 투구', '고급', { hp: 5, def: 8 }],
  ['g_knight_helm', 'head', '기사단 투구', '희귀', { hp: 8, def: 12 }],
  ['g_wolf_hood', 'head', '늑대 가죽 두건', '희귀', { crit: 4, spd: 4, def: 5 }],
  ['g_padded', 'body', '누빈 옷', '일반', { hp: 4, def: 4 }],
  ['g_chain', 'body', '사슬 갑옷', '고급', { hp: 8, def: 10 }],
  ['g_plate', 'body', '철갑 비늘 갑옷', '영웅', { hp: 14, def: 18 }],
  ['g_robe', 'body', '술사의 도포', '희귀', { hp: 6, def: 6, atk: 6 }],
  ['g_fang_neck', 'trinket', '송곳니 목걸이', '일반', { atk: 3 }],
  ['g_shard_ring', 'trinket', '변이 조각 반지', '희귀', { atk: 6, crit: 3 }],
  ['g_jade', 'trinket', '옥 노리개', '고급', { hp: 5, spd: 3 }],
]
// ───── 방어구 세트: 같은 세트를 2개, 3개 끼면 보너스 ─────
type SetBonus = { atk?: number; hp?: number; def?: number; crit?: number; spd?: number; regen?: number }
export const GEAR_SETS: Record<string, { name: string; where: string; pieces: [string, GearSlot, string, Rarity, Partial<ItemDef>][]; b2: SetBonus; b3: SetBonus }> = {
  frost: { name: '서리 파수꾼', where: '북방 설원의 정예 몬스터, 희귀 몬스터', b2: { def: 10 }, b3: { hp: 12, regen: 25 },
    pieces: [['s_frost_head', 'head', '서리 파수꾼의 투구', '희귀', { hp: 6, def: 10 }], ['s_frost_body', 'body', '서리 파수꾼의 털갑옷', '희귀', { hp: 10, def: 12 }], ['s_frost_trk', 'trinket', '서리 파수꾼의 뿔피리', '희귀', { hp: 6, def: 4 }]] },
  wind: { name: '사막 바람', where: '사막 왕국의 정예 몬스터, 희귀 몬스터', b2: { spd: 6 }, b3: { crit: 6, atk: 4 },
    pieces: [['s_wind_head', 'head', '사막 바람의 터번', '희귀', { crit: 3, spd: 3, def: 4 }], ['s_wind_body', 'body', '사막 바람의 겉옷', '희귀', { hp: 6, def: 6, spd: 3 }], ['s_wind_trk', 'trinket', '사막 바람의 모래시계', '희귀', { atk: 4, crit: 3 }]] },
  abyss: { name: '심연 추적자', where: '심연의 균열 5층마다의 우두머리', b2: { atk: 6 }, b3: { atk: 8, crit: 4 },
    pieces: [['s_abyss_head', 'head', '심연 추적자의 가면', '영웅', { atk: 4, crit: 3, def: 6 }], ['s_abyss_body', 'body', '심연 추적자의 망토', '영웅', { hp: 10, def: 10, atk: 4 }], ['s_abyss_trk', 'trinket', '심연 추적자의 눈', '영웅', { atk: 7, crit: 3 }]] },
  dragon: { name: '용비늘', where: '희귀 몬스터(드물게), 심연의 균열 15층 이상 우두머리', b2: { hp: 8, atk: 5 }, b3: { atk: 10, hp: 10, def: 10 },
    pieces: [['s_dragon_head', 'head', '용비늘 투구', '전설', { hp: 10, def: 14, crit: 2 }], ['s_dragon_body', 'body', '용비늘 갑옷', '전설', { hp: 16, def: 20 }], ['s_dragon_trk', 'trinket', '용의 심장석', '전설', { atk: 9, crit: 4 }]] },
}
export const setPieces = (id: string) => GEAR_SETS[id].pieces.map((p) => p[0])
export const randomSetPiece = (id: string) => { const p = setPieces(id); return p[Math.floor(Math.random() * p.length)] }
/** 지금 낀 세트와 개수 */
export function wornSets(s: SaveData) {
  const n: Record<string, number> = {}
  for (const id of Object.values(s.gear ?? {})) { const st = id ? ITEMS[id]?.set : undefined; if (st) n[st] = (n[st] ?? 0) + 1 }
  return n
}
const GEAR_PRICE: Record<Rarity, number> = { 일반: 30, 고급: 140, 희귀: 360, 영웅: 800, 전설: 1600 }
for (const [id, slot, name, rarity, st] of GEAR) {
  ITEMS[id] = { id, name, type: 'armor', gear: slot, rarity, desc: `${GEAR_SLOT_NAME[slot]}`, price: GEAR_PRICE[rarity], ...st }
}
for (const [sid, set] of Object.entries(GEAR_SETS)) for (const [id, slot, name, rarity, st] of set.pieces) {
  ITEMS[id] = { id, name, type: 'armor', gear: slot, rarity, set: sid, desc: `${GEAR_SLOT_NAME[slot]} · 「${set.name}」 세트`, price: GEAR_PRICE[rarity], ...st }
}

// ───── 생활 재료, 음식, 물약 ─────
const ADD = (it: ItemDef) => { ITEMS[it.id] = it }
ADD({ id: 'herb', name: '들풀', type: 'material', rarity: '일반', desc: '길가에서 캔 약초. 물약의 재료예요', price: 3 })
ADD({ id: 'pet_egg', name: '짐승 알', type: 'material', rarity: '희귀', desc: '따뜻한 알. 메뉴 → 펫에서 부화하면 펫이 깨어나요', price: 50 })
ADD({ id: 'pet_egg_gold', name: '빛나는 알', type: 'material', rarity: '영웅', desc: '금빛으로 빛나는 알. 희귀한 펫이 잘 나와요', price: 300 })
ADD({ id: 'snowflake', name: '눈꽃 결정', type: 'material', rarity: '희귀', desc: '겨울 축제 동안 몬스터가 떨어뜨리는 녹지 않는 눈송이. 공원의 눈꽃 요정 루미에게 가져가면 선물로 바꿔 줘요', price: 5 })
ADD({ id: 'moonleaf', name: '달빛잎', type: 'material', rarity: '고급', desc: '숲 그늘에서만 자라는 약초', price: 12 })
ADD({ id: 'ore', name: '철광석', type: 'material', rarity: '일반', desc: '바위에서 캔 쇳돌', price: 5 })
ADD({ id: 'crystal', name: '보랏빛 수정', type: 'material', rarity: '희귀', desc: '유적 근처 바위에서 드물게 나와요', price: 40 })
ADD({ id: 'meat', name: '짐승 고기', type: 'material', rarity: '일반', desc: '늑대에게서 얻은 고기', price: 4 })
ADD({ id: 'fish', name: '은빛 붕어', type: 'material', rarity: '일반', desc: '물가에서 낚은 물고기', price: 6 })
ADD({ id: 'f_stew', name: '들판 고기 스튜', type: 'food', rarity: '일반', desc: '10분 동안 최대 체력 +8%', price: 20, buff: { hp: 8 } })
ADD({ id: 'f_grill', name: '붕어 구이', type: 'food', rarity: '고급', desc: '10분 동안 공격력 +6%', price: 30, buff: { atk: 6 } })
ADD({ id: 'f_tea', name: '달빛잎 차', type: 'food', rarity: '고급', desc: '10분 동안 회복 속도 +30%, 마력·기 +10%', price: 30, buff: { regen: 30, mp: 10 } })
ADD({ id: 'whetstone', name: '숫돌', type: 'material', rarity: '고급', desc: '무기를 갈아 강화할 때 써요', price: 30 })

ADD({ id: 'f_cutlass', name: '은갈치 조림', type: 'food', rarity: '고급', desc: '10분 동안 공격력 +8%, 최대 체력 +6%', price: 60, buff: { atk: 8, hp: 6 } })
ADD({ id: 'f_salmon', name: '얼음 연어 스테이크', type: 'food', rarity: '고급', desc: '10분 동안 최대 체력 +15%', price: 80, buff: { hp: 15 } })
ADD({ id: 'f_spicyfish', name: '사막 매운탕', type: 'food', rarity: '고급', desc: '10분 동안 공격력 +10%', price: 80, buff: { atk: 10 } })
ADD({ id: 'f_snakesoup', name: '가물치 보양탕', type: 'food', rarity: '고급', desc: '10분 동안 최대 체력 +12%, 회복 속도 +30%', price: 80, buff: { hp: 12, regen: 30 } })
ADD({ id: 'f_koi', name: '비단잉어 찜', type: 'food', rarity: '고급', desc: '10분 동안 회복 속도 +50%, 마력·기 +15%', price: 90, buff: { regen: 50, mp: 15 } })
ADD({ id: 'f_moonsoup', name: '달빛 메기탕', type: 'food', rarity: '희귀', desc: '10분 동안 최대 체력 +12%, 공격력 +8%, 회복 속도 +30%', price: 220, buff: { hp: 12, atk: 8, regen: 30 } })
ADD({ id: 'f_angler', name: '아귀 등불찜', type: 'food', rarity: '희귀', desc: '10분 동안 공격력 +12%, 최대 체력 +6%', price: 260, buff: { atk: 12, hp: 6 } })
ADD({ id: 'f_tuna', name: '황금 참치 뱃살', type: 'food', rarity: '영웅', desc: '10분 동안 공격력 +15%, 최대 체력 +15%, 회복 속도 +40%', price: 600, buff: { atk: 15, hp: 15, regen: 40 } })
ADD({ id: 'f_dragon', name: '용왕 수라상', type: 'food', rarity: '전설', desc: '10분 동안 공격력 +22%, 최대 체력 +22%, 회복 속도 +60%, 마력·기 +25%', price: 2000, buff: { atk: 22, hp: 22, regen: 60, mp: 25 } })

export interface Recipe { id: string; out: string; n?: number; need: [string, number][]; kind: 'craft' | 'cook'; lv: number }
export const RECIPES: Recipe[] = [
  { id: 'r_potion', out: 'potion', n: 2, need: [['herb', 3]], kind: 'craft', lv: 1 },
  { id: 'r_whet', out: 'whetstone', need: [['ore', 3]], kind: 'craft', lv: 1 },
  { id: 'r_fangneck', out: 'g_fang_neck', need: [['wolf_fang', 5], ['herb', 2]], kind: 'craft', lv: 1 },
  { id: 'r_cap', out: 'g_leather_cap', need: [['wolf_fang', 3], ['meat', 2]], kind: 'craft', lv: 1 },
  { id: 'r_chain', out: 'g_chain', need: [['ore', 10], ['whetstone', 1]], kind: 'craft', lv: 3 },
  { id: 'r_moonegg', out: 'pet_egg_gold', n: 1, need: [['moon_shard', 6]], kind: 'craft', lv: 1 },
  { id: 'r_moonwhet', out: 'whetstone', n: 4, need: [['moon_shard', 1], ['ore', 2]], kind: 'craft', lv: 1 },
  { id: 'r_shardring', out: 'g_shard_ring', need: [['mutant_shard', 4], ['crystal', 1], ['ore', 3]], kind: 'craft', lv: 4 },
  { id: 'r_plate', out: 'g_plate', need: [['iron_plate', 2], ['ore', 12], ['whetstone', 2]], kind: 'craft', lv: 6 },
  { id: 'r_stew', out: 'f_stew', need: [['meat', 2], ['herb', 1]], kind: 'cook', lv: 1 },
  { id: 'r_grill', out: 'f_grill', need: [['fish', 2]], kind: 'cook', lv: 2 },
  { id: 'r_tea', out: 'f_tea', need: [['moonleaf', 2]], kind: 'cook', lv: 3 },
  { id: 'r_cutlass', out: 'f_cutlass', need: [['fish_silver', 1], ['fish', 1]], kind: 'cook', lv: 3 },
  { id: 'r_salmon', out: 'f_salmon', need: [['fish_ice', 2]], kind: 'cook', lv: 4 },
  { id: 'r_spicyfish', out: 'f_spicyfish', need: [['fish_oasis', 2]], kind: 'cook', lv: 4 },
  { id: 'r_snakesoup', out: 'f_snakesoup', need: [['fish_snake', 1], ['herb', 2]], kind: 'cook', lv: 4 },
  { id: 'r_koi', out: 'f_koi', need: [['fish_koi', 1], ['moonleaf', 1]], kind: 'cook', lv: 4 },
  { id: 'r_moonsoup', out: 'f_moonsoup', need: [['fish_moon', 1], ['herb', 2]], kind: 'cook', lv: 5 },
  { id: 'r_angler', out: 'f_angler', need: [['fish_angler', 1], ['herb', 2]], kind: 'cook', lv: 5 },
  { id: 'r_tuna', out: 'f_tuna', need: [['fish_tuna', 1]], kind: 'cook', lv: 6 },
  { id: 'r_dragon', out: 'f_dragon', need: [['fish_dragon', 1], ['moonleaf', 3]], kind: 'cook', lv: 7 },
]

// 채집 지점 (월드에 반짝이는 표시로 놓여요)
export type NodeKind = 'herb' | 'ore' | 'fish'
export const NODE_DROPS: Record<NodeKind, { item: string; rare?: string; rareP: number; label: string }> = {
  herb: { item: 'herb', rare: 'moonleaf', rareP: 0.2, label: '약초 캐기' },
  ore: { item: 'ore', rare: 'crystal', rareP: 0.08, label: '광석 캐기' },
  fish: { item: 'fish', rareP: 0, label: '낚시하기' },
}

// 생활 숙련도: 경험치 → 단계
export const LIFE_NAMES = { gather: '채집', craft: '제작', cook: '요리' } as const
export type LifeKey = keyof typeof LIFE_NAMES
export const lifeLevel = (xp: number) => 1 + Math.floor(Math.sqrt(xp / 20))

// ───── 탈것 ─────
export interface MountDef { id: string; name: string; desc: string; speed: number; file: string; how: string }
export const MOUNTS: MountDef[] = [
  { id: 'horse', name: '갈색 말', desc: '교역 도시 마구간의 튼튼한 말', speed: 1.75, file: 'horse.fbx', how: '1장을 마치면 오르반이 줘요' },
  { id: 'stag', name: '들판 사슴', desc: '서쪽 들판의 날랜 사슴. 길들이면 따라와요', speed: 1.9, file: 'deer.glb', how: '들판에서 사슴 길들이기 (업적 「들판의 친구」)' },
]

// ───── 하우징 가구 ─────
export interface Furniture { id: string; name: string; asset: string; price: number; scale?: number }
export const FURNITURE: Furniture[] = [
  { id: 'crate', name: '나무 상자', asset: 'Prop_Crate', price: 10 },
  { id: 'wagon', name: '손수레', asset: 'Prop_Wagon', price: 60, scale: 0.7 },
  { id: 'bush', name: '꽃 화분', asset: 'Bush_Common_Flowers', price: 15 },
  { id: 'tree', name: '작은 나무', asset: 'CommonTree_1', price: 40, scale: 0.5 },
  { id: 'rock', name: '정원석', asset: 'Rock_Medium_1', price: 25, scale: 0.6 },
  { id: 'mush', name: '버섯 장식', asset: 'Mushroom_RedCap', price: 12 },
  { id: 'fern', name: '고사리', asset: 'Fern_1', price: 8 },
  { id: 'pine', name: '소나무', asset: 'Pine_1', price: 50, scale: 0.5 },
]

// ───── 업적과 칭호 ─────
/** 다른 모듈이 나중에 채워 넣는 계산 (서로 불러오는 순환을 피하려고) */
export const CONTENT_HOOKS = { codexPct: (_s: SaveData) => 0 }
export interface Achievement { id: string; name: string; desc: string; secret?: boolean; title?: string; titleBonus?: Partial<Record<'atk' | 'hp' | 'def' | 'crit', number>>; check(s: SaveData): boolean; progress?(s: SaveData): [number, number] }
const fishN = (s: SaveData) => Object.values(s.fishDex ?? {}).reduce((a, f) => a + f.n, 0)
const enhMax = (s: SaveData) => Math.max(0, ...Object.values(s.enh ?? {}))
const kills = (s: SaveData, k?: string) => (k ? s.kills?.[k] ?? 0 : Object.values(s.kills ?? {}).reduce((a, b) => a + b, 0))
const qDone = (s: SaveData, id: string) => s.quest > QUESTS.findIndex((q) => q.id === id)
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'a_first', name: '첫걸음', desc: '첫 몬스터를 쓰러뜨려요', title: '풋내기 모험가', check: (s) => kills(s) >= 1, progress: (s) => [kills(s), 1] },
  { id: 'a_wolf50', name: '늑대 사냥꾼', desc: '늑대 50마리 처치', title: '늑대 사냥꾼', titleBonus: { atk: 2 }, check: (s) => kills(s, 'wolf') >= 50, progress: (s) => [kills(s, 'wolf'), 50] },
  { id: 'a_mutant30', name: '문지기', desc: '변이체 30마리 처치', title: '문지기', titleBonus: { def: 3 }, check: (s) => kills(s, 'mutant') >= 30, progress: (s) => [kills(s, 'mutant'), 30] },
  { id: 'a_guard', name: '봉인을 연 자', desc: '고대 용 유적의 수호자 처치', title: '용의 무덤을 연 자', titleBonus: { atk: 4, def: 3 }, check: (s) => kills(s, 'guardian') >= 1 },
  { id: 'a_skel40', name: '묘지기', desc: '해골 40마리 처치', title: '묘지기', titleBonus: { def: 4 }, check: (s) => kills(s, 'skeleton') + kills(s, 'skknight') >= 40, progress: (s) => [kills(s, 'skeleton') + kills(s, 'skknight'), 40] },
  { id: 'a_boss', name: '철갑을 부순 자', desc: '철갑 짐승 처치', title: '철갑 파괴자', titleBonus: { atk: 3, crit: 1 }, check: (s) => kills(s, 'boss') >= 1 },
  { id: 'a_captain', name: '검은 돛을 꺾은 자', desc: '검은 돛 선장 바르바로사 처치', title: '항구의 수호자', titleBonus: { atk: 5, crit: 1 }, check: (s) => kills(s, 'captain') >= 1 },
  { id: 'a_pirate40', name: '해적 사냥꾼', desc: '밀수꾼과 해적 40명 처치', title: '해적 사냥꾼', titleBonus: { def: 4 }, check: (s) => kills(s, 'smuggler') + kills(s, 'corsair') >= 40, progress: (s) => [kills(s, 'smuggler') + kills(s, 'corsair'), 40] },
  { id: 'a_ch3', name: '검은 돛', desc: '3장을 마쳐요', title: '항구의 은인', titleBonus: { hp: 4 }, check: (s) => qDone(s, 'c3_end') },
  { id: 'a_ch1', name: '첫 번째 문', desc: '1장을 마쳐요', title: '문을 본 자', titleBonus: { hp: 3 }, check: (s) => qDone(s, 'end') },
  { id: 'a_lv10', name: '성장', desc: '레벨 10 달성', title: '숙련된 모험가', titleBonus: { hp: 2, atk: 2 }, check: (s) => s.level >= 10, progress: (s) => [s.level, 10] },
  { id: 'a_rich', name: '부자', desc: '금화 1,000개 모으기', title: '거상', check: (s) => s.gold >= 1000, progress: (s) => [s.gold, 1000] },
  { id: 'a_gather', name: '들판의 손', desc: '채집 50번', title: '약초꾼', check: (s) => (s.life?.count ?? 0) >= 50, progress: (s) => [s.life?.count ?? 0, 50] },
  { id: 'a_cook', name: '요리사', desc: '요리 10번', title: '들판의 요리사', titleBonus: { hp: 2 }, check: (s) => (s.life?.cooked ?? 0) >= 10, progress: (s) => [s.life?.cooked ?? 0, 10] },
  { id: 'a_explore', name: '발길 닿는 곳', desc: '지역 7곳 가 보기', title: '방랑자', check: (s) => (s.zones?.length ?? 0) >= 7, progress: (s) => [s.zones?.length ?? 0, 7] },
  { id: 'a_tame', name: '들판의 친구', desc: '사슴 길들이기', title: '사슴 친구', check: (s) => !!s.mounts?.includes('stag') },
  { id: 'a_home', name: '내 집 마련', desc: '집에 가구 5개 놓기', title: '집주인', check: (s) => (s.house?.length ?? 0) >= 5, progress: (s) => [s.house?.length ?? 0, 5] },
  { id: 'a_friend', name: '동료', desc: '친구 1명 추가', title: '좋은 이웃', check: (s) => (s.friends?.length ?? 0) >= 1 },
  // ── 4장 ──
  { id: 'a_ch4', name: '가면 쓴 손님', desc: '4장을 마쳐요', title: '서쪽의 영웅', titleBonus: { hp: 5, atk: 3 }, check: (s) => qDone(s, 'c4_end') },
  { id: 'a_colossus', name: '거신을 쓰러뜨린 자', desc: '변이 거신 처치', title: '거신 사냥꾼', titleBonus: { atk: 6, crit: 2 }, check: (s) => kills(s, 'colossus') >= 1 },
  { id: 'a_mask40', name: '가면 사냥꾼', desc: '가면 결사원과 가면 망령 40 처치', title: '가면 벗기는 자', titleBonus: { def: 5 }, check: (s) => kills(s, 'cultist') + kills(s, 'wraith') >= 40, progress: (s) => [kills(s, 'cultist') + kills(s, 'wraith'), 40] },
  // ── 서브 퀘스트 ──
  { id: 'a_side5', name: '이웃의 부탁', desc: '서브 퀘스트 5개 완료', title: '친절한 모험가', titleBonus: { hp: 2 }, check: (s) => (s.sideDone?.length ?? 0) >= 5, progress: (s) => [s.sideDone?.length ?? 0, 5] },
  { id: 'a_board10', name: '믿음직한 일꾼', desc: '게시판 의뢰 10번 완료', title: '길드의 일꾼', titleBonus: { def: 2 }, check: (s) => (s.boardN ?? 0) >= 10, progress: (s) => [s.boardN ?? 0, 10] },
  { id: 'a_s_teo', name: '노래 속 주인공', desc: '서브 퀘스트 「노래의 재료」 완료', title: '노래 속 주인공', check: (s) => !!s.sideDone?.includes('s_teo') },
  { id: 'a_s_leona', name: '은빛 매', desc: '레오나의 이야기 「아버지의 기사단」 완료', title: '은빛 매의 벗', titleBonus: { def: 4, hp: 2 }, check: (s) => !!s.sideDone?.includes('s_leona') },
  { id: 'a_s_felix', name: '학원의 조수', desc: '펠릭스의 이야기 「학자의 고집」 완료', title: '학원의 조수', titleBonus: { atk: 3 }, check: (s) => !!s.sideDone?.includes('s_felix') },
  { id: 'a_s_sylvia', name: '그림자의 친구', desc: '실비아의 이야기 「지워진 이름」 완료', title: '그림자의 친구', titleBonus: { crit: 3 }, check: (s) => !!s.sideDone?.includes('s_sylvia') },
  { id: 'a_s_bram', name: '등대의 벗', desc: '브람의 이야기 「등대지기의 부탁」 완료', title: '등대의 벗', titleBonus: { hp: 4 }, check: (s) => !!s.sideDone?.includes('s_bram') },
  { id: 'a_s_gordon', name: '바다의 친구', desc: '고든의 이야기 「바다가 삼킨 그물」 완료', title: '바다의 친구', titleBonus: { def: 3 }, check: (s) => !!s.sideDone?.includes('s_gordon') },
  { id: 'a_s_orban', name: '길잡이의 제자', desc: '오르반의 이야기 「길잡이의 옛길」 완료', title: '길잡이의 제자', titleBonus: { hp: 3, atk: 3 }, check: (s) => !!s.sideDone?.includes('s_orban') },
  // ── 숨겨진 것들 (찾기 전에는 ??? 로 보여요) ──
  { id: 'a_h_bell', name: '잊힌 종', desc: '백 년 동안 울지 않던 종을 울렸어요', secret: true, title: '종지기', titleBonus: { hp: 4, crit: 2 }, check: (s) => !!s.sideDone?.includes('h_bell') },
  { id: 'a_e_isle', name: '수평선 너머', desc: '바다 위 작은 섬에 닿았어요', secret: true, title: '수평선을 본 자', check: (s) => !!s.eggs?.includes('e_isle') },
  { id: 'a_e_moon', name: '자정의 연못', desc: '연못에 뜬 두 번째 달을 봤어요', secret: true, title: '달빛 손님', check: (s) => !!s.eggs?.includes('e_moon') },
  { id: 'a_e_bow', name: '옛 용에게 올리는 절', desc: '용의 무덤 앞에서 절을 올렸어요', secret: true, title: '용의 벗', check: (s) => !!s.eggs?.includes('e_bow') },
  { id: 'a_e_edge', name: '세상의 끝', desc: '대륙 북서쪽 끝에 닿았어요', secret: true, title: '끝을 본 자', check: (s) => !!s.eggs?.includes('e_edge') },
  { id: 'a_e_regular', name: '단골의 단골', desc: '상인이 당신 이름을 외웠어요', secret: true, title: '광장의 단골', check: (s) => !!s.eggs?.includes('e_regular') },
  { id: 'a_e_owl', name: '밤을 지새운 길잡이', desc: '새벽에 조는 오르반을 만났어요', secret: true, title: '올빼미', check: (s) => !!s.eggs?.includes('e_owl') },
  { id: 'a_e_sunset', name: '노을의 끝자락', desc: '잔교 끝에 앉아 노을을 봤어요', secret: true, title: '노을 구경꾼', check: (s) => !!s.eggs?.includes('e_sunset') },
  { id: 'a_e_echo', name: '메아리', desc: '산이 대답했어요', secret: true, title: '산의 목소리', check: (s) => !!s.eggs?.includes('e_echo') },
  { id: 'a_realm_elf', name: '안개 너머', desc: '숨겨진 엘프 왕국 실바레아를 찾았어요', secret: true, title: '안개를 걷은 자', check: (s) => !!s.flags?.realm_elf },
  { id: 'a_realm_dwarf', name: '산의 이름', desc: '숨겨진 드워프 왕국 카락 둠바르를 찾았어요', secret: true, title: '산문을 연 자', check: (s) => !!s.flags?.realm_dwarf },
  { id: 'a_realm_beast', name: '흰 늑대의 손님', desc: '숨겨진 수인 부족국 아르간을 찾았어요', secret: true, title: '흰 늑대의 벗', check: (s) => !!s.flags?.realm_beast },
  { id: 'a_realm_mer', name: '바다의 노래', desc: '숨겨진 인어 왕국 코랄리스를 찾았어요', secret: true, title: '노래를 따라간 자', check: (s) => !!s.flags?.realm_mer },
  { id: 'a_realm_all', name: '네 왕국의 손님', desc: '숨겨진 왕국 네 곳을 모두 찾았어요', secret: true, title: '네 왕국의 손님', titleBonus: { atk: 4, hp: 4, def: 4 }, check: (s) => ['elf', 'dwarf', 'beast', 'mer'].every((k) => s.flags?.['realm_' + k]) },
  { id: 'a_realm_elf_friend', name: '숲의 손님', desc: '서브 퀘스트 「안개의 활」 완료', title: '실바레아의 벗', titleBonus: { crit: 2 }, check: (s) => !!s.sideDone?.includes('s_elf_bow') },
  { id: 'a_realm_dwarf_friend', name: '산의 손님', desc: '서브 퀘스트 「술꾼의 귀향」 완료', title: '카락 둠바르의 벗', titleBonus: { def: 3 }, check: (s) => !!s.sideDone?.includes('s_dwarf_grim') },
  { id: 'a_realm_beast_friend', name: '아르간의 사냥꾼', desc: '서브 퀘스트 「족장의 사냥」 완료', title: '아르간의 사냥꾼', titleBonus: { atk: 2 }, check: (s) => !!s.sideDone?.includes('s_beast_hunt') },
  { id: 'a_realm_mer_friend', name: '석호의 노래', desc: '서브 퀘스트 「그친 노래」 완료', title: '코랄리스의 벗', titleBonus: { hp: 3 }, check: (s) => !!s.sideDone?.includes('s_mer_song') },
  { id: 'a_ch_story', name: '이야기 속 손님', desc: '서브 퀘스트 「설서인의 새 이야기」 완료', title: '서쪽에서 온 손님', titleBonus: { atk: 2, crit: 2 }, check: (s) => !!s.sideDone?.includes('s_ch_story') },
  { id: 'a_c5', name: '청하성의 그림자', desc: '5장을 끝냈어요', title: '청하성의 손님', check: (s) => s.quest > QUESTS.findIndex((q) => q.id === 'c5_end') },
  { id: 'a_villages', name: '방랑자', desc: '오르솔, 바람언덕, 갈매기 포구, 서리재를 모두 둘러봤어요', title: '방랑자', check: (s) => ['밀밭 마을 오르솔', '바람언덕 마을', '갈매기 포구', '산골 마을 서리재'].every((z) => s.zones?.includes(z)) },
  { id: 'a_fish10', name: '물가의 사람', desc: '물고기 10마리를 낚아요', title: '낚시꾼', check: (s) => fishN(s) >= 10, progress: (s) => [fishN(s), 10] },
  { id: 'a_fish100', name: '강태공', desc: '물고기 100마리를 낚아요', title: '강태공', titleBonus: { hp: 3 }, check: (s) => fishN(s) >= 100, progress: (s) => [fishN(s), 100] },
  { id: 'a_fishdex', name: '어류학자', desc: '물고기 10종을 도감에 올려요', title: '어류학자', titleBonus: { hp: 2, def: 2 }, check: (s) => Object.keys(s.fishDex ?? {}).length >= 10, progress: (s) => [Object.keys(s.fishDex ?? {}).length, 10] },
  { id: 'a_dragonkoi', name: '물의 왕의 보물', desc: '전설의 물고기를 낚았어요', secret: true, title: '용왕을 낚은 자', titleBonus: { atk: 3, hp: 3 }, check: (s) => !!s.fishDex?.dragonkoi },
  { id: 'a_depth5', name: '균열 아래로', desc: '심연의 균열 5층까지 내려가요', title: '균열 탐사자', check: (s) => (s.depthBest ?? 0) >= 5, progress: (s) => [s.depthBest ?? 0, 5] },
  { id: 'a_depth10', name: '빛이 닿지 않는 곳', desc: '심연의 균열 10층까지 내려가요', title: '심연을 걷는 자', titleBonus: { atk: 3 }, check: (s) => (s.depthBest ?? 0) >= 10, progress: (s) => [s.depthBest ?? 0, 10] },
  { id: 'a_depth20', name: '끝없는 아래', desc: '심연의 균열 20층까지 내려가요', title: '심연의 주인', titleBonus: { atk: 5, def: 4 }, check: (s) => (s.depthBest ?? 0) >= 20, progress: (s) => [s.depthBest ?? 0, 20] },
  { id: 'a_enh7', name: '단련된 칼날', desc: '무기를 +7까지 강화해요', title: '대장장이의 단골', titleBonus: { crit: 1 }, check: (s) => enhMax(s) >= 7, progress: (s) => [enhMax(s), 7] },
  { id: 'a_enh10', name: '전설의 담금질', desc: '무기를 +10까지 강화해요', title: '불꽃을 다루는 자', titleBonus: { atk: 4, crit: 2 }, check: (s) => enhMax(s) >= 10, progress: (s) => [enhMax(s), 10] },
  { id: 'a_aff1', name: '마음을 연 사이', desc: '한 사람과 호감도 ♥5가 돼요', title: '믿음직한 벗', titleBonus: { hp: 2 }, check: (s) => Object.values(s.aff ?? {}).some((r) => r.pts >= 40) },
  { id: 'a_aff6', name: '모두의 친구', desc: '여섯 사람과 호감도 ♥5가 돼요', title: '대륙의 친구', titleBonus: { atk: 3, hp: 3, def: 2 }, check: (s) => Object.values(s.aff ?? {}).filter((r) => r.pts >= 40).length >= 6, progress: (s) => [Object.values(s.aff ?? {}).filter((r) => r.pts >= 40).length, 6] },
  { id: 'a_rep_hero', name: '나라의 영웅', desc: '한 나라에서 「나라의 영웅」 평판을 얻어요', title: '나라의 영웅', titleBonus: { atk: 3 }, check: (s) => repTiers(s).some((t) => t >= 4) },
  { id: 'a_rep_five', name: '대륙의 이웃', desc: '다섯 나라에서 「친근한 이웃」 평판 이상을 얻어요', title: '대륙의 이웃', titleBonus: { hp: 4 }, check: (s) => repTiers(s).filter((t) => t >= 2).length >= 5, progress: (s) => [Math.min(5, repTiers(s).filter((t) => t >= 2).length), 5] },
  { id: 'a_wander', name: '길 위의 단골', desc: '떠돌이 상인 마르코를 다섯 번 찾아가요', title: '길 위의 단골', titleBonus: { def: 3 }, check: (s) => (s.wander?.found ?? 0) >= 5, progress: (s) => [Math.min(5, s.wander?.found ?? 0), 5] },
  { id: 'a_streak50', name: '끊이지 않는 사냥', desc: '연속 사냥 50 달성', title: '쉬지 않는 칼날', titleBonus: { atk: 3, crit: 1 }, check: (s) => (s.bestStreak ?? 0) >= 50, progress: (s) => [s.bestStreak ?? 0, 50] },
  { id: 'a_moon', name: '그믐달 사냥꾼', desc: '밤에만 나오는 그믐달의 사냥감 5마리 처치', title: '그믐달 사냥꾼', titleBonus: { atk: 2, crit: 2 }, check: (s) => (s.moonKills ?? 0) >= 5, progress: (s) => [s.moonKills ?? 0, 5] },
  { id: 'a_night300', name: '밤을 걷는 자', desc: '밤에 몬스터 300마리 처치', title: '밤을 걷는 자', titleBonus: { hp: 2, def: 2 }, check: (s) => (s.nightKills ?? 0) >= 300, progress: (s) => [s.nightKills ?? 0, 300] },
  { id: 'a_codex', name: '대륙의 기록자', desc: '도감 완성도 60%를 넘겨요', title: '대륙의 기록자', titleBonus: { hp: 3, def: 2 }, check: (s) => CONTENT_HOOKS.codexPct(s) >= 60 },
  { id: 'a_cards', name: '여섯 번의 예감', desc: '카드 놀이에서 여섯 번 연속으로 맞혀요', title: '예감의 노름꾼', titleBonus: { crit: 2 }, check: (s) => (s.cards?.best ?? 0) >= 6 },
  { id: 'a_race', name: '바람을 가르는 자', desc: '들판 경주에서 금메달을 따요', title: '바람을 가르는 자', titleBonus: { crit: 1, atk: 1 }, check: (s) => (s.racing?.medal ?? 0) >= 3 },
  { id: 'a_pet1', name: '첫 동료', desc: '알에서 펫을 깨워요', title: '짐승의 친구', check: (s) => Object.keys(s.pets?.own ?? {}).length >= 1 },
  { id: 'a_petall', name: '펫 수집가', desc: '펫 8종을 모두 만나요', title: '모든 짐승의 친구', titleBonus: { atk: 3, hp: 3 }, check: (s) => Object.keys(s.pets?.own ?? {}).length >= 8, progress: (s) => [Object.keys(s.pets?.own ?? {}).length, 8] },
  { id: 'a_dragonpet', name: '용의 보호자', desc: '아기 용을 깨웠어요', secret: true, title: '용을 기르는 자', titleBonus: { atk: 2, crit: 1 }, check: (s) => !!s.pets?.own.dragon },
  { id: 'a_winter', name: '겨울 축제', desc: '겨울 축제에서 눈꽃 결정을 100개 교환했어요', title: '눈꽃의 친구', titleBonus: { hp: 3, def: 2 }, check: (s) => !!s.fest?.title },
  { id: 'a_streak7', name: '꾸준한 발걸음', desc: '7일 연속으로 들어와요', title: '성실한 모험가', titleBonus: { hp: 2 }, check: (s) => (s.daily?.streak ?? 0) >= 7, progress: (s) => [s.daily?.streak ?? 0, 7] },
  { id: 'a_e_all', name: '비밀을 캐는 자', desc: '숨겨진 비밀을 모두 찾았어요. 몸에 별빛이 맴돌아요', secret: true, title: '비밀을 캐는 자', titleBonus: { atk: 5, hp: 5, crit: 3 }, check: (s) => (s.eggs?.length ?? 0) >= 8 },
]

// ───── 도감 ─────
// 사냥 연구: 같은 몬스터를 많이 쓰러뜨릴수록 그 몬스터에게 주는 피해가 늘어요
export const RESEARCH_AT = [10, 50, 200]
export const RESEARCH_BONUS = [0, 3, 6, 10]
export const researchLv = (n: number) => RESEARCH_AT.filter((t) => n >= t).length
export const CODEX_ENEMIES: { kind: string; name: string; desc: string; where: string }[] = [
  { kind: 'wolf', name: '사나운 늑대', desc: '서쪽 들판의 늑대. 요즘 눈에 보랏빛이 어려 있어요.', where: '늑대 언덕, 서쪽 들판' },
  { kind: 'mutant', name: '변이체', desc: '차원문에서 기어 나온 존재. 몸 곳곳에 수정이 돋아 있어요.', where: '고대 유적' },
  { kind: 'boss', name: '철갑 짐승', desc: '바위 굴에 자리 잡은 거대한 짐승. 문이 열린 뒤로 더 난폭해졌어요.', where: '바위 굴' },
  { kind: 'skeleton', name: '무덤 해골', desc: '20년 전 전쟁에서 쓰러진 병사들. 무덤의 봉인이 약해지며 일어났어요.', where: '옛 전장 묘지' },
  { kind: 'skknight', name: '해골 기사', desc: '갑옷을 입은 채 일어난 옛 기사. 칼을 휘둘러 주변을 쓸어요.', where: '옛 전장 묘지' },
  { kind: 'yeti', name: '변이 설인', desc: '국경 너머 설산에서 내려온 설인. 문의 기운에 물들었어요.', where: '설산 기슭' },
  { kind: 'guardian', name: '고대 용 유적의 수호자', desc: '돌과 금빛 룬으로 이루어진 날개 달린 거인. 용의 무덤 봉인을 지켜요.', where: '용의 무덤' },
  { kind: 'smuggler', name: '검은 돛 밀수꾼', desc: '유적의 문돌을 몰래 빼돌리는 무리. 찌르기가 날카로워요.', where: '밀수꾼 야영지' },
  { kind: 'corsair', name: '검은 돛 해적', desc: '빠른 칼놀림으로 몰아치는 여자 해적. 돌며 베기를 조심하세요.', where: '밀수꾼 야영지, 검은 돛 은신처' },
  { kind: 'captain', name: '검은 돛 선장 바르바로사', desc: '가면 쓴 손님에게 문돌을 팔아넘기던 거구의 선장. 바닷속 촉수를 부려요.', where: '검은 돛 은신처' },
  { kind: 'cultist', name: '회색 가면 결사원', desc: '얼굴을 회색 가면으로 가린 결사의 일원. 가끔 발밑에 저주를 내려요.', where: '고요한 숲, 고대 유적' },
  { kind: 'wraith', name: '가면 망령', desc: '가면에 깃든 원념이 떠다니는 것. 갑자기 돌진해 와요.', where: '고요한 숲, 고대 유적' },
  { kind: 'morg', name: '가면 결사 부단장 모르그', desc: '숲속 제단을 지키던 거구. 가면 문양을 불러내 터뜨려요.', where: '고요한 숲 · 가면의 제단' },
  { kind: 'colossus', name: '변이 거신', desc: '활짝 열린 문에서 기어 나온 거대한 변이체. 등에 보랏빛 결정을 짊어졌어요.', where: '고대 유적' },
  { kind: 'duelist', name: '연무진 (대련)', desc: '청풍문의 젊은 고수. 빠르고 가벼운 검을 써요. 진 건 인정하지만 다음엔 이긴대요.', where: '청하성 광장' },
  { kind: 'bandit', name: '흑풍채 산적', desc: '동쪽 언덕을 주름잡는 산적. 관병도 쉽게 건드리지 못해요.', where: '흑풍채' },
  { kind: 'banditchief', name: '흑풍채 두목 흑랑', desc: '검은 바람이라 불리는 산적 두목. 누군가와 은밀한 거래를 했어요.', where: '흑풍채' },
  { kind: 'assassin', name: '검은 자객', desc: '밤에만 움직이는 자객. 목덜미에 낯익은 낙인이 있어요.', where: '청하성' },
  { kind: 'behemoth', name: '요새를 삼키는 자 그롬', desc: '동쪽 국경 요새 마당을 뚫고 나온 거대한 괴수. 돌벽도 한 입에 부숴요.', where: '동쪽 국경 요새 (6장)' },
  { kind: 'fox', name: '붉은 여우', desc: '들판과 숲을 빠르게 누비는 여우. 혼자일 땐 겁이 많지만 무리를 지으면 사나워요.', where: '들판, 숲, 동쪽 땅' },
  { kind: 'bison', name: '광야 들소', desc: '사바나와 들판을 떼 지어 다니는 들소. 건드리면 무리째 들이받아요.', where: '사바나, 들판, 호숫가' },
  { kind: 'skrogue', name: '해골 도적', desc: '죽어서도 칼을 놓지 못한 도적. 사막 유적과 들판 무덤가를 서성여요.', where: '사막, 들판 무덤가' },
  { kind: 'skmage', name: '해골 주술사', desc: '오래된 주문을 웅얼거리는 해골. 멀리서 저주를 날려요.', where: '사막, 늪지, 무덤' },
  { kind: 'skullghost', name: '늪지 해골령', desc: '늪 안개 속에 떠 있는 해골 혼령. 가까이 가면 차가운 기운이 스며요.', where: '늪지, 버섯숲' },
  { kind: 'snowyeti', name: '서리 아귀', desc: '눈보라 속에 숨어 있다 덮치는 흰 짐승. 입김만으로 땅을 얼려요.', where: '북쪽 설원, 높은 산' },
  { kind: 'sporeking', name: '독버섯 군주', desc: '버섯숲을 다스리는 커다란 버섯. 걸을 때마다 독 포자가 흩날려요.', where: '버섯숲, 정글, 늪지' },
  { kind: 'fiend', name: '황무지 악귀', desc: '변이된 땅에서 태어난 악귀. 붉게 갈라진 피부에서 열기가 올라와요.', where: '황무지, 화산 지대' },
  { kind: 'golem', name: '바위 골렘', desc: '산과 고원의 바위가 일어선 존재. 느리지만 한 방이 무거워요.', where: '바위 고원, 산맥, 화산' },
  { kind: 'drake', name: '산맥 비룡', desc: '높은 봉우리에 둥지를 튼 작은 용. 하늘에서 불을 뿜으며 내려와요.', where: '산맥, 바위 고원, 설원' },
  { kind: 'orcbrute', name: '들판 먹깨비', desc: '덩치 큰 먹깨비. 무엇이든 먹어 치우고 대상 짐을 노려요.', where: '사바나, 들판' },
  { kind: 'squid', name: '그늘 박쥐마', desc: '동굴 그늘에 매달려 사는 날개 달린 괴물. 보랏빛 촉수로 휘감아요.', where: '동굴, 황무지' },
  { kind: 'spikeblob', name: '가시 독액', desc: '가시가 돋은 끈적한 덩어리. 터지면 독이 튀어요.', where: '버섯숲, 이끼 동굴, 정글' },
  { kind: 'toadman', name: '늪 두꺼비 전사', desc: '늪에 사는 두꺼비 전사. 긴 혀와 창으로 사냥해요.', where: '늪지, 정글' },
  { kind: 'bat', name: '독침 날벌레', desc: '윙윙대며 몰려드는 커다란 벌레. 독침에 찔리면 따끔해요.', where: '정글, 늪지, 동굴' },
  { kind: 'mushbrute', name: '포자 먹보', desc: '버섯을 잔뜩 먹고 커진 먹보. 숨 쉴 때마다 포자가 나와요.', where: '버섯숲, 숲, 정글' },
  { kind: 'phantom', name: '떠도는 원혼', desc: '이승을 떠나지 못한 원혼. 국경 전장터와 늪에 많아요.', where: '국경 지대, 늪지, 버섯숲' },
  { kind: 'darkknight', name: '타락한 기사', desc: '맹세를 버린 기사. 검은 갑옷 틈으로 붉은 빛이 새어 나와요.', where: '국경 지대, 황무지, 화산' },
  { kind: 'greatknight', name: '흑철 대검사', desc: '자기 키만 한 검을 휘두르는 검사. 한 번 휘두르면 주위가 휩쓸려요.', where: '국경 지대, 바위 고원, 산맥' },
  { kind: 'berserker', name: '북방 광전사', desc: '추위에도 웃통을 벗고 싸우는 북쪽 전사. 다칠수록 더 사나워져요.', where: '북쪽 설원, 바위 고원' },
  { kind: 'crossbowman', name: '산적 석궁수', desc: '산적 무리의 뒤에서 석궁을 쏘는 사수. 가까이 붙으면 약해요.', where: '들판, 숲, 사바나 곳곳' },
  { kind: 'raider', name: '오크 약탈자', desc: '마을과 대상을 터는 약탈자 무리. 떼로 몰려다녀요.', where: '들판, 사막, 정글, 사바나' },
  { kind: 'warlock', name: '어둠 사교 술사', desc: '차원문을 숭배하는 사교의 술사. 그림자 마법을 써요.', where: '버섯숲, 늪지, 화산, 황무지' },
  { kind: 'devourer', name: '문을 지키는 탐식자', desc: '차원문 너머에서 기어 나온 거대한 입. 문을 지키며 모든 것을 삼켜요.', where: '차원문 (7장)' },
  { kind: 'frostgiant', name: '얼어붙은 거인 이미르', desc: '북쪽 얼음 속에서 깨어난 거인. 숨결 한 번에 눈보라가 일어요.', where: '북쪽 설원 (8장)' },
  { kind: 'sandwyrm', name: '모래 군주 사르칸', desc: '사막 모래 밑을 헤엄치는 거대한 벌레. 모래 폭풍을 몰고 와요.', where: '남쪽 사막 (9장)' },
  { kind: 'tendril', name: '탐식자의 촉수', desc: '탐식자가 땅 밑으로 뻗은 촉수. 움직이지는 않지만 휘두르는 힘이 엄청나요.', where: '차원문 (7장)' },
]
export const CODEX_PEOPLE: { id: string; name: string; desc: string }[] = [
  { id: 'orban', name: '오르반', desc: '교역 도시의 길잡이. 은퇴한 모험가로, 20년 전의 일을 무언가 알고 있어요.' },
  { id: 'leona', name: '레오나 발크레스트', desc: '서쪽 왕국 기사단의 기사. 고지식하지만 맹세를 저버리지 않아요.' },
  { id: 'merchant', name: '광장 상인', desc: '처음 온 모험가에게 회복약을 나눠 주는 넉살 좋은 상인.' },
  { id: 'felix', name: '펠릭스 아더윈', desc: '마법 학원의 교수. 차원문과 옛 봉인을 연구해요. 학자는 원래 불친절하다고 우겨요.' },
  { id: 'bram', name: '항구장 브람', desc: '교역 도시 항구를 맡은 덩치 큰 사내. 목소리만큼 마음도 커요.' },
  { id: 'gordon', name: '어부 고든', desc: '서쪽 해안 오두막에 사는 늙은 어부. 바다 일이라면 모르는 게 없어요.' },
  { id: 'masked', name: '가면 쓴 손님', desc: '문돌을 모아 첫 번째 문을 억지로 연 자. 동쪽 제국 천룡위의 패를 지니고 있었어요.' },
  { id: 'sylvia', name: '실비아 녹턴', desc: '왕국 정보부의 첩보원. 레오나를 감시하라는 명령을 받았지만, 지금은 일행의 편이에요.' },
  { id: 'yeon', name: '연무진', desc: '청풍문의 젊은 검객. 승부를 좋아하지만 지면 깨끗이 인정해요. 사라진 사부를 찾고 있어요.' },
  { id: 'baek', name: '백리환', desc: '청하 관아의 관리. 미소가 눈까지 닿지 않는 사람이에요.' },
  { id: 'cheong', name: '청운자', desc: '나귀를 타고 떠도는 늙은 도사. 20년 전 문에 대해 뭔가 알고 있어요.' },
  { id: 'harald', name: '하랄드 아이스베인', desc: '북쪽 스칼드 부족의 족장. 말수는 적지만 한번 인정한 사람은 끝까지 믿어요.' },
  { id: 'soha', name: '은소하', desc: '동쪽 제국에서 보낸 조사관. 차원의 균열을 쫓아 대륙 끝까지 다녀요.' },
  { id: 'nadia', name: '나디아 사피르', desc: '남쪽 사막 교역소의 정보상. 무엇이든 알지만 값은 꼭 받아요.' },
  { id: 'mentor', name: '교관 가렌', desc: '교역 도시의 교관. 새로 온 모험가에게 싸우는 법을 가르쳐요.' },
  { id: 'depth', name: '균열 감시자 세라', desc: '교역 도시에서 심연의 균열을 지켜보는 감시자. 기억의 전당도 맡고 있어요.' },
  { id: 'wander', name: '떠돌이 상인 마르코', desc: '세 시간마다 다른 마을 어귀로 옮겨 다니는 상인. 귀한 물건을 팔아요.' },
  { id: 'cards', name: '노름꾼 루크', desc: '여관 「푸른 닻」 앞에서 카드 놀이를 여는 노름꾼. 운보다 감을 믿어요.' },
  { id: 'race', name: '경주 관리인 타냐', desc: '탈것 경주를 맡은 관리인. 빠른 것이라면 무엇이든 좋아해요.' },
  { id: 'arena', name: '투기장 관리인 볼크', desc: '투기장을 지키는 덩치 큰 관리인. 강한 상대를 보면 눈이 반짝여요.' },
]
export const ZONES = ['교역 도시', '교역 도시 · 중앙 광장', '교역 도시 · 서문 시장', '교역 도시 · 창고 거리', '교역 도시 · 항구', '교역 도시 · 물빛 공원', '서쪽 들판', '고요한 숲', '남쪽 해안', '어부 오두막', '밀수꾼 야영지', '검은 돛 은신처', '왕국 국경 관문', '서쪽 왕국', '기사단 초소', '늑대 언덕', '고대 유적', '바위 굴 입구', '철갑 짐승의 굴', '북쪽 구릉', '국경 마을 하젤', '옛 전장 묘지', '설산 기슭', '용의 무덤', '고요한 숲 · 가면의 제단', '동쪽 큰길', '동쪽 구릉', '동쪽 해안', '동쪽 제국 · 국경', '밀밭 마을 오르솔', '바람언덕 마을', '갈매기 포구', '산골 마을 서리재', '안개 숲', '북쪽 산맥', '산문 골짜기', '붉은 협곡 어귀', '동쪽 바위섬', '실바레아', '카락 둠바르', '아르간', '코랄리스', '동쪽 제국 관문', '청하성', '청하성 · 향로 광장', '청하성 · 관아', '청하성 · 오층탑', '청하성 · 운래 객잔', '흑풍채', '청운 정자']

// 방어구, 음식, 칭호에서 오는 능력치 (모두 +%)
// ───── 각성: 최고 레벨 뒤에 얻는 경험치로 오르는 단계 ─────
export const AWK_INFO = {
  atk: { name: '힘의 각성', per: 1, unit: '%', desc: '공격력' },
  hp: { name: '생명의 각성', per: 1.5, unit: '%', desc: '최대 체력' },
  crit: { name: '예리함의 각성', per: 0.4, unit: '%p', desc: '치명타' },
  def: { name: '철벽의 각성', per: 1.5, unit: '%', desc: '방어력' },
} as const
export type AwkKey = keyof typeof AWK_INFO
export const AWK_CAP = 25
export const awkNeed = (lv: number) => Math.round(30000 * (1 + lv * 0.06))
export function extraMods(s: SaveData) {
  const m = { atk: 0, hp: 0, def: 0, crit: 0, spd: 0, regen: 0, mp: 0 }
  for (const id of Object.values(s.gear ?? {})) {
    const it = id ? ITEMS[id] : undefined
    if (!it) continue
    m.atk += it.atk ?? 0; m.hp += it.hp ?? 0; m.def += it.def ?? 0; m.crit += it.crit ?? 0; m.spd += it.spd ?? 0
  }
  if (s.food && s.food.until > Date.now()) {
    const b = ITEMS[s.food.id]?.buff
    if (b) { m.hp += b.hp ?? 0; m.atk += b.atk ?? 0; m.regen += b.regen ?? 0; m.mp += b.mp ?? 0 }
  }
  const pb = petBonus(s)
  m.atk += pb.atk ?? 0; m.hp += pb.hp ?? 0; m.def += pb.def ?? 0; m.crit += pb.crit ?? 0; m.regen += pb.regen ?? 0; m.mp += pb.mp ?? 0
  for (const [sid, n] of Object.entries(wornSets(s))) {
    const st = GEAR_SETS[sid]
    for (const b of [n >= 2 ? st.b2 : null, n >= 3 ? st.b3 : null]) if (b) { m.atk += b.atk ?? 0; m.hp += b.hp ?? 0; m.def += b.def ?? 0; m.crit += b.crit ?? 0; m.spd += b.spd ?? 0; m.regen += b.regen ?? 0 }
  }
  const aw = s.awk?.a
  if (aw) { m.atk += aw.atk * AWK_INFO.atk.per; m.hp += aw.hp * AWK_INFO.hp.per; m.crit += aw.crit * AWK_INFO.crit.per; m.def += aw.def * AWK_INFO.def.per }
  const t = ACHIEVEMENTS.find((a) => a.id === s.title)?.titleBonus
  if (t) { m.atk += t.atk ?? 0; m.hp += t.hp ?? 0; m.def += t.def ?? 0; m.crit += t.crit ?? 0 }
  return m
}
export const titleName = (s: SaveData) => ACHIEVEMENTS.find((a) => a.id === s.title)?.title ?? ''
