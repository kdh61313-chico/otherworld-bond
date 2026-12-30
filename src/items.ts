// 아이템: 직업마다 두 가지 무기 종류, 종류마다 모양과 능력치가 다른 무기들
import { JOBS, JOB_ORDER, type JobId, type Rarity } from './data'
import { WEAPON_LOOKS } from './char/weapons'
import type { SaveData } from './save'

export interface ItemDef {
  id: string
  name: string
  type: 'weapon' | 'potion' | 'material' | 'armor' | 'food'
  gear?: 'head' | 'body' | 'trinket'
  def?: number // 방어력 +%
  buff?: { hp?: number; atk?: number; regen?: number; mp?: number }
  rarity: Rarity
  desc: string
  job?: JobId
  slot?: 0 | 1
  look?: number
  atk?: number // 공격력 +%
  spd?: number // 공격 속도 +%
  crit?: number // 치명타 확률 +%p
  hp?: number // 체력 +%
  price?: number
  uniq?: UniqId // 전설 무기의 고유 효과
  set?: string // 방어구 세트
}

// 전설 무기 고유 효과
export type UniqId = 'vamp' | 'chain' | 'execute' | 'gale' | 'burn' | 'giant'
export const UNIQUES: Record<UniqId, { name: string; desc: string }> = {
  vamp: { name: '피의 갈증', desc: '준 피해의 4%만큼 체력을 회복해요' },
  chain: { name: '연쇄 번개', desc: '치명타가 터지면 가까운 다른 적에게 번개가 튀어요 (공격력 60%)' },
  execute: { name: '처단', desc: '체력이 30% 아래인 적에게 피해 +25%' },
  gale: { name: '질풍', desc: '적을 쓰러뜨리면 4초 동안 이동 속도 +25%' },
  burn: { name: '업화', desc: '때릴 때 25% 확률로 적을 3초 동안 불태워요' },
  giant: { name: '거인 사냥', desc: '우두머리·정예·희귀 몬스터에게 피해 +20%' },
}
const UNIQ_ORDER: UniqId[] = ['vamp', 'chain', 'execute', 'gale', 'burn', 'giant']

const TIERS: { rarity: Rarity; atk: number; spd: number; crit: number; hp: number; price: number }[] = [
  { rarity: '일반', atk: 0, spd: 0, crit: 0, hp: 0, price: 20 },
  { rarity: '고급', atk: 8, spd: 0, crit: 2, hp: 0, price: 120 },
  { rarity: '희귀', atk: 14, spd: 4, crit: 4, hp: 4, price: 300 },
  { rarity: '영웅', atk: 22, spd: 6, crit: 6, hp: 6, price: 700 },
  { rarity: '전설', atk: 30, spd: 8, crit: 10, hp: 10, price: 1500 },
  { rarity: '전설', atk: 34, spd: 4, crit: 14, hp: 8, price: 1800 },
]

export const ITEMS: Record<string, ItemDef> = {
  potion: { id: 'potion', name: '회복약', type: 'potion', rarity: '일반', desc: '체력을 40% 회복해요', price: 15 },
  wolf_fang: { id: 'wolf_fang', name: '늑대 송곳니', type: 'material', rarity: '일반', desc: '사나운 늑대의 이빨. 상인이 사 가요', price: 6 },
  moon_shard: { id: 'moon_shard', name: '달빛 조각', type: 'material', rarity: '희귀', desc: '밤에만 나타나는 그믐달의 사냥감이 지닌 서늘한 조각. 공방에서 귀한 것으로 바꿀 수 있어요', price: 120 },
  mutant_shard: { id: 'mutant_shard', name: '변이 조각', type: 'material', rarity: '고급', desc: '보랏빛으로 빛나는 이상한 조각', price: 25 },
  tmap: { id: 'tmap', name: '보물 지도', type: 'material', rarity: '희귀', desc: '낡은 양피지에 X 표시가 있어요. 메뉴 → 일일 과제에서 펼쳐요', price: 60 },
  iron_plate: { id: 'iron_plate', name: '철갑 비늘', type: 'material', rarity: '희귀', desc: '철갑 짐승의 단단한 비늘', price: 80 },
}

for (const job of JOB_ORDER) {
  JOBS[job].weapons.forEach((w, slot) => {
    // 모양이 적은 무기 종류도 전설까지 있게: 모자란 등급은 앞의 모양을 다듬은 상위 무기로 채워요
    const looks = WEAPON_LOOKS[w.kind], n = Math.max(looks.length, TIERS.length)
    for (let i = 0; i < n; i++) {
      const li = i % looks.length, l = looks[li]
      const t = TIERS[Math.min(i, TIERS.length - 1)]
      const id = `${job}.${slot}.${i}`
      const pre = i < looks.length ? '' : t.rarity === '전설' ? '전설의 ' : t.rarity === '영웅' ? '명장의 ' : '정련된 '
      ITEMS[id] = {
        id, name: pre + l.name, type: 'weapon', rarity: t.rarity, job, slot: slot as 0 | 1, look: li,
        atk: t.atk, spd: t.spd, crit: t.crit, hp: t.hp, price: t.price,
        uniq: t.rarity === '전설' ? UNIQ_ORDER[(JOB_ORDER.indexOf(job) * 2 + slot * 3 + i) % UNIQ_ORDER.length] : undefined,
        desc: `${JOBS[job].name}의 ${w.name}${pre ? ' (명장이 다시 벼린 상위 무기)' : ''}`,
      }
    }
  })
}

export const weaponsFor = (job: JobId, slot: 0 | 1, rarity?: Rarity) =>
  Object.values(ITEMS).filter(it => it.type === 'weapon' && it.job === job && it.slot === slot && (!rarity || it.rarity === rarity))

// 옛 저장 파일도 쓸 수 있게 빈 칸을 채운다
export function ensureInventory(s: SaveData) {
  if (!s.inv) s.inv = {}
  if (!s.equip) {
    const wl = s.weaponLook ?? [0, 0]
    s.equip = [`${s.job}.0.${wl[0]}`, `${s.job}.1.${wl[1]}`]
  }
  for (const id of s.equip) if (id && !s.inv[id]) s.inv[id] = 1
  if (!ITEMS[s.equip[s.weapon]]) s.weapon = 0
  if (s.gold === undefined) s.gold = 0
  if (!s.stats) s.stats = { str: 0, vit: 0, agi: 0, spi: 0 }
  if (!s.learned) s.learned = []
  s.kills ??= {}; s.zones ??= []; s.ach ??= []; s.friends ??= []; s.mail ??= []; s.mounts ??= []; s.house ??= []
  s.life ??= { gather: 0, craft: 0, cook: 0, count: 0, cooked: 0 }
  s.gear ??= {}
  // 옛 저장: 지금까지 오른 레벨만큼 점수를 준다
  if (s.statPts === undefined) s.statPts = (s.level - 1) * 3
  if (s.skillPts === undefined) s.skillPts = s.level - 1
}

// 회복약은 save.potions 에 따로 센다
export function addItem(s: SaveData, id: string, n = 1) {
  if (id === 'potion') { s.potions = Math.min(20, s.potions + n); return }
  s.inv[id] = (s.inv[id] ?? 0) + n
}
export function removeItem(s: SaveData, id: string, n = 1) {
  if (id === 'potion') { s.potions = Math.max(0, s.potions - n); return }
  const left = (s.inv[id] ?? 0) - n
  if (left <= 0) delete s.inv[id]; else s.inv[id] = left
}
export const itemCount = (s: SaveData, id: string) => id === 'potion' ? s.potions : (s.inv[id] ?? 0)
