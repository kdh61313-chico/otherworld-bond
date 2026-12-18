// 성장: 능력치 분배와 스킬 트리
import type { JobId } from './data'

export type StatKey = 'str' | 'vit' | 'agi' | 'spi'
export const STAT_INFO: Record<StatKey, { name: string; desc: string }> = {
  str: { name: '힘', desc: '공격력 +2%' },
  vit: { name: '체력', desc: '최대 체력 +3%, 방어력 +1%' },
  agi: { name: '민첩', desc: '공격 속도 +1%, 치명타 +0.5%' },
  spi: { name: '정신', desc: '마력·기 +3%, 회복 속도 +3%' },
}
export const STAT_PER_LEVEL = 3
export const SKILL_PER_LEVEL = 1

// 노드 효과 (모두 더해서 씀)
export interface Mods {
  atk?: number; hp?: number; def?: number; crit?: number; aspd?: number; mp?: number; regen?: number
  cdr?: number; move?: number; dodgeCd?: number; ultGain?: number; skillDmg?: number; heal?: number
  // 핵심 노드: 플레이 방식이 바뀐다
  advCore?: string // 전직 핵심 능력 (classes.ts)
  core?: 'dodgeCounter' | 'lifesteal' | 'echo' | 'execute' | 'cleaveAll' | 'chain' | 'bloodRage' | 'twin' | 'overload'
}
export interface TreeNode { id: string; name: string; desc: string; mods: Mods; req?: string }
export interface Branch { id: string; name: string; desc: string; nodes: TreeNode[] }

const N = (id: string, name: string, desc: string, mods: Mods, req?: string): TreeNode => ({ id, name, desc, mods, req })

// 가지 하나 = 노드 5개 (앞 노드를 찍어야 다음이 열린다)
function branch(id: string, name: string, desc: string, nodes: [string, string, Mods][]): Branch {
  return { id, name, desc, nodes: nodes.map(([n, d, m], i) => N(`${id}.${i}`, n, d, m, i ? `${id}.${i - 1}` : undefined)) }
}

const CORE_DESC: Record<NonNullable<Mods['core']>, string> = {
  dodgeCounter: '회피에 성공하면 곧바로 자동 반격해요',
  lifesteal: '주는 피해의 6%만큼 체력을 회복해요',
  echo: '스킬을 쓰면 20% 확률로 대기시간 없이 한 번 더 쓸 수 있어요',
  execute: '체력이 30% 아래인 적에게 피해가 60% 늘어요',
  cleaveAll: '기본 공격 마지막 타가 주변 모든 적을 쳐요',
  chain: '원거리 기본 공격이 가까운 적 하나에게 한 번 더 튀어요',
  bloodRage: '체력이 절반 아래면 공격력과 공격 속도가 25% 늘어요',
  twin: '투사체 스킬이 한 발 더 나가요',
  overload: '궁극기 게이지가 두 배로 차고, 궁극기 뒤 5초간 대기시간이 사라져요',
}
const core = (name: string, c: NonNullable<Mods['core']>): [string, string, Mods] => [name, CORE_DESC[c], { core: c }]

export const JOB_TREES: Record<JobId, Branch[]> = {
  warrior: [
    branch('w_guard', '수호', '버티고 지키는 길', [['단련된 몸', '최대 체력 +8%', { hp: 8 }], ['강철 피부', '방어력 +10%', { def: 10 }], ['굳센 의지', '체력 회복 +20%', { regen: 20 }], ['방패 숙련', '방어력 +10%, 체력 +5%', { def: 10, hp: 5 }], core('불굴', 'bloodRage')]),
    branch('w_break', '파쇄', '한 방에 부수는 길', [['무게 실은 일격', '공격력 +6%', { atk: 6 }], ['갑옷 깨기', '치명타 +4%', { crit: 4 }], ['대지의 힘', '스킬 피해 +12%', { skillDmg: 12 }], ['처형자', '공격력 +6%', { atk: 6 }], core('마무리 일격', 'execute')]),
    branch('w_war', '투지', '싸울수록 강해지는 길', [['전투 함성', '궁극기 게이지 +20%', { ultGain: 20 }], ['돌격 본능', '이동 속도 +5%', { move: 5 }], ['피의 맛', '공격 속도 +6%', { aspd: 6 }], ['노련함', '스킬 대기시간 -8%', { cdr: 8 }], core('피에 굶주림', 'lifesteal')]),
  ],
  mage: [
    branch('m_fire', '화염', '태우고 터뜨리는 길', [['불씨', '스킬 피해 +10%', { skillDmg: 10 }], ['열기', '공격력 +6%', { atk: 6 }], ['폭염', '치명타 +5%', { crit: 5 }], ['잿더미', '스킬 피해 +10%', { skillDmg: 10 }], core('겹불꽃', 'twin')]),
    branch('m_frost', '서리', '묶고 버티는 길', [['차가운 피부', '방어력 +12%', { def: 12 }], ['얼음 장벽', '최대 체력 +8%', { hp: 8 }], ['냉정', '마력 +12%', { mp: 12 }], ['혹한', '스킬 대기시간 -8%', { cdr: 8 }], core('메아리 주문', 'echo')]),
    branch('m_storm', '번개', '빠르게 퍼붓는 길', [['정전기', '공격 속도 +8%', { aspd: 8 }], ['감전', '치명타 +4%', { crit: 4 }], ['폭풍의 눈', '마력 회복 +25%', { regen: 25 }], ['낙뢰', '궁극기 게이지 +25%', { ultGain: 25 }], core('연쇄 번개', 'chain')]),
  ],
  archer: [
    branch('a_eye', '매의 눈', '멀리서 정확히', [['조준', '치명타 +5%', { crit: 5 }], ['바람 읽기', '공격력 +6%', { atk: 6 }], ['급소', '치명타 +5%', { crit: 5 }], ['저격수', '스킬 피해 +12%', { skillDmg: 12 }], core('숨통 끊기', 'execute')]),
    branch('a_wind', '질풍', '쏘고 빠지는 길', [['가벼운 발', '이동 속도 +6%', { move: 6 }], ['빠른 시위', '공격 속도 +8%', { aspd: 8 }], ['회피 본능', '회피 대기시간 -20%', { dodgeCd: 20 }], ['연사', '공격 속도 +6%', { aspd: 6 }], core('겹화살', 'twin')]),
    branch('a_hunt', '사냥', '덫과 생존', [['사냥꾼의 몸', '최대 체력 +8%', { hp: 8 }], ['덫 장인', '스킬 대기시간 -10%', { cdr: 10 }], ['야영', '체력 회복 +25%', { regen: 25 }], ['짐승 가죽', '방어력 +10%', { def: 10 }], core('튕기는 화살', 'chain')]),
  ],
  swordsman: [
    branch('s_blade', '검성', '한 칼의 길', [['발검', '공격력 +6%', { atk: 6 }], ['일섬', '치명타 +5%', { crit: 5 }], ['검심', '스킬 피해 +12%', { skillDmg: 12 }], ['무념', '치명타 +5%', { crit: 5 }], core('반격의 칼', 'dodgeCounter')]),
    branch('s_wind', '유수', '흐르듯 베는 길', [['보법', '이동 속도 +6%', { move: 6 }], ['쾌검', '공격 속도 +8%', { aspd: 8 }], ['잔영', '회피 대기시간 -20%', { dodgeCd: 20 }], ['연환', '공격 속도 +6%', { aspd: 6 }], core('회선참', 'cleaveAll')]),
    branch('s_qi', '검기', '기를 다루는 길', [['단전', '기 +12%', { mp: 12 }], ['운기', '기 회복 +25%', { regen: 25 }], ['검강', '스킬 대기시간 -8%', { cdr: 8 }], ['만류', '궁극기 게이지 +25%', { ultGain: 25 }], core('검의 메아리', 'echo')]),
  ],
  taoist: [
    branch('t_fire', '화부', '부적으로 태우는 길', [['주사', '스킬 피해 +10%', { skillDmg: 10 }], ['화기', '공격력 +6%', { atk: 6 }], ['폭부', '치명타 +5%', { crit: 5 }], ['열화', '스킬 피해 +10%', { skillDmg: 10 }], core('겹부적', 'twin')]),
    branch('t_life', '양생', '살리고 버티는 길', [['청심', '치유 +20%', { heal: 20 }], ['호신', '방어력 +10%', { def: 10 }], ['장생', '최대 체력 +10%', { hp: 10 }], ['회춘', '체력 회복 +25%', { regen: 25 }], core('흡기', 'lifesteal')]),
    branch('t_heaven', '천기', '하늘을 부르는 길', [['관상', '기 +12%', { mp: 12 }], ['운행', '스킬 대기시간 -8%', { cdr: 8 }], ['뇌인', '궁극기 게이지 +25%', { ultGain: 25 }], ['천문', '스킬 대기시간 -8%', { cdr: 8 }], core('천기누설', 'overload')]),
  ],
  monk: [
    branch('k_iron', '철신', '맞고도 버티는 길', [['철포삼', '방어력 +12%', { def: 12 }], ['금종조', '최대 체력 +8%', { hp: 8 }], ['내공', '체력 회복 +20%', { regen: 20 }], ['반탄', '방어력 +8%', { def: 8 }], core('피를 끓이다', 'bloodRage')]),
    branch('k_fist', '연환', '쉬지 않고 치는 길', [['쾌권', '공격 속도 +8%', { aspd: 8 }], ['붕권', '공격력 +6%', { atk: 6 }], ['연격', '공격 속도 +6%', { aspd: 6 }], ['급소', '치명타 +5%', { crit: 5 }], core('선풍각', 'cleaveAll')]),
    branch('k_qi', '기공', '기를 터뜨리는 길', [['호흡', '기 +12%', { mp: 12 }], ['발경', '스킬 피해 +12%', { skillDmg: 12 }], ['보법', '회피 대기시간 -20%', { dodgeCd: 20 }], ['백보', '궁극기 게이지 +25%', { ultGain: 25 }], core('후발제인', 'dodgeCounter')]),
  ],
}

// 모든 직업이 같이 쓰는 공용 가지
export const COMMON_TREE: Branch[] = [
  branch('c_life', '생존', '오래 살아남기', [['튼튼함', '최대 체력 +5%', { hp: 5 }], ['응급 처치', '치유 +15%', { heal: 15 }], ['끈기', '방어력 +5%', { def: 5 }]]),
  branch('c_move', '이동', '빨리 다니기', [['여행자', '이동 속도 +5%', { move: 5 }], ['날렵함', '회피 대기시간 -15%', { dodgeCd: 15 }], ['바람걸음', '이동 속도 +5%', { move: 5 }]]),
]

// 종족 전용 가지
export const RACE_TREE: Record<string, Branch> = {
  human: branch('r_human', '인간의 적응', '무엇이든 조금씩', [['다재다능', '공격력·체력 +3%', { atk: 3, hp: 3 }], ['배움', '스킬 대기시간 -5%', { cdr: 5 }], ['개척자', '모든 피해 +5%', { atk: 5 }]]),
  elf: branch('r_elf', '숲의 노래', '엘프의 감각', [['예민한 귀', '치명타 +4%', { crit: 4 }], ['바람의 축복', '이동 속도 +6%', { move: 6 }], ['달빛', '마력·기 +10%', { mp: 10 }]]),
  dwarf: branch('r_dwarf', '산의 핏줄', '드워프의 단단함', [['돌 같은 몸', '방어력 +10%', { def: 10 }], ['대장장이', '공격력 +5%', { atk: 5 }], ['고집', '최대 체력 +8%', { hp: 8 }]]),
  beast: branch('r_beast', '야성 해방', '수인의 본능', [['사냥 본능', '공격 속도 +6%', { aspd: 6 }], ['질주', '이동 속도 +6%', { move: 6 }], ['포효', '궁극기 게이지 +20%', { ultGain: 20 }]]),
  yokai: branch('r_yokai', '여우불', '요인의 요술', [['홀림', '회피 대기시간 -20%', { dodgeCd: 20 }], ['요기', '스킬 피해 +10%', { skillDmg: 10 }], ['구미', '치명타 +5%', { crit: 5 }]]),
  dragon: branch('r_dragon', '용의 숨결', '용인의 피', [['비늘', '방어력 +8%', { def: 8 }], ['용혈', '공격력 +8%', { atk: 8 }], ['용의 위엄', '궁극기 게이지 +25%', { ultGain: 25 }]]),
  machina: branch('r_machina', '기관 개조', '기계인의 부품', [['냉각기', '스킬 대기시간 -10%', { cdr: 10 }], ['강화 장갑', '방어력 +10%', { def: 10 }], ['과부하 회로', '공격 속도 +8%', { aspd: 8 }]]),
}

export function allBranches(job: JobId, race: string): Branch[] {
  return [...JOB_TREES[job], ...COMMON_TREE, RACE_TREE[race] ?? RACE_TREE.human]
}

// 전직 가지는 classes.ts가 채워 넣어요 (순환 참조를 피하려고 등록 방식)
const ADV_BRANCHES: Branch[] = []
export function registerAdvBranches(b: Branch[]) { ADV_BRANCHES.push(...b) }
export function nodeById(job: JobId, race: string, id: string) {
  for (const b of allBranches(job, race)) for (const n of b.nodes) if (n.id === id) return n
  for (const b of ADV_BRANCHES) for (const n of b.nodes) if (n.id === id) return n
  return null
}

// 찍은 노드와 능력치를 합친 효과
export function totalMods(job: JobId, race: string, learned: string[], stats: Record<StatKey, number>, extra: Mods[] = []) {
  const m: Required<Omit<Mods, 'core' | 'advCore'>> & { cores: Set<string> } = { atk: 0, hp: 0, def: 0, crit: 0, aspd: 0, mp: 0, regen: 0, cdr: 0, move: 0, dodgeCd: 0, ultGain: 0, skillDmg: 0, heal: 0, cores: new Set() }
  for (const id of learned) {
    const n = nodeById(job, race, id)
    if (!n) continue
    for (const [k, v] of Object.entries(n.mods)) {
      if (k === 'core' || k === 'advCore') m.cores.add(v as string)
      else (m as unknown as Record<string, number>)[k] += v as number
    }
  }
  for (const e of extra) for (const [k, v] of Object.entries(e)) {
    if (k === 'core' || k === 'advCore') m.cores.add(v as string)
    else (m as unknown as Record<string, number>)[k] += v as number
  }
  m.atk += stats.str * 2
  m.hp += stats.vit * 3; m.def += stats.vit
  m.aspd += stats.agi; m.crit += stats.agi * 0.5
  m.mp += stats.spi * 3; m.regen += stats.spi * 3
  return m
}
export type TotalMods = ReturnType<typeof totalMods>
