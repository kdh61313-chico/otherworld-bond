// 게임 데이터: 직업, 종족, 퀘스트, 적
export type JobId = 'warrior' | 'mage' | 'archer' | 'swordsman' | 'taoist' | 'monk'
export type Resource = '마력' | '기'

export interface SkillDef {
  id: string
  name: string
  cost: number
  cooldown: number
  desc: string
}

export type WeaponKind = 'heavy' | 'shield' | 'staff' | 'book' | 'bow' | 'crossbow' | 'light' | 'dual' | 'talisman' | 'whisk' | 'fist' | 'pole'
export const RANGED_KINDS: WeaponKind[] = ['staff', 'book', 'bow', 'crossbow', 'talisman', 'whisk']

export interface WeaponDef {
  name: string
  kind: WeaponKind
  range: number
  speed: number // 기본 공격 간격(초)
  power: number
}

export interface JobDef {
  id: JobId
  name: string
  line: '판타지' | '무협'
  role: string
  resource: Resource
  color: number
  weapons: [WeaponDef, WeaponDef]
  skills: [SkillDef, SkillDef, SkillDef]
  ultimate: SkillDef
  stats: { hp: number; mp: number; atk: number; def: number; spd: number }
}

export const JOBS: Record<JobId, JobDef> = {
  warrior: {
    id: 'warrior',
    name: '전사',
    line: '판타지',
    role: '근접 탱커',
    resource: '마력',
    color: 0xd9534f,
    weapons: [
      { name: '대검', kind: 'heavy', range: 3.2, speed: 0.75, power: 1.35 },
      { name: '한손검과 방패', kind: 'shield', range: 2.6, speed: 0.5, power: 1.0 }
    ],
    skills: [
      { id: 'charge', name: '돌진 베기', cost: 15, cooldown: 5, desc: '앞으로 돌진하며 벤다' },
      { id: 'guard', name: '방패 막기', cost: 10, cooldown: 8, desc: '3초 동안 받는 피해 70% 감소' },
      { id: 'cleave', name: '대지 가르기', cost: 25, cooldown: 9, desc: '앞쪽 넓은 범위를 내려친다' }
    ],
    ultimate: { id: 'roar', name: '불굴의 함성', cost: 0, cooldown: 0, desc: '주변 적에게 큰 피해, 8초간 피해 감소' },
    stats: { hp: 420, mp: 100, atk: 22, def: 12, spd: 7.2 }
  },
  archer: {
    id: 'archer',
    name: '궁수',
    line: '판타지',
    role: '원거리 물리',
    resource: '마력',
    color: 0x6aa84f,
    weapons: [
      { name: '활', kind: 'bow', range: 24, speed: 0.55, power: 1.0 },
      { name: '석궁', kind: 'crossbow', range: 19, speed: 0.85, power: 1.55 }
    ],
    skills: [
      { id: 'rapid', name: '연속 사격', cost: 14, cooldown: 3, desc: '화살 세 발을 빠르게 쏜다' },
      { id: 'trap', name: '덫 설치', cost: 16, cooldown: 9, desc: '발밑에 덫을 놓아 밟은 적을 묶고 다치게 한다' },
      { id: 'pierce', name: '관통 화살', cost: 24, cooldown: 7, desc: '힘을 모아 일직선의 적을 모두 꿰뚫는다' }
    ],
    ultimate: { id: 'arrowrain', name: '화살비', cost: 0, cooldown: 0, desc: '넓은 범위에 화살을 비처럼 쏟는다' },
    stats: { hp: 300, mp: 110, atk: 27, def: 7, spd: 7.8 }
  },
  swordsman: {
    id: 'swordsman',
    name: '검객',
    line: '무협',
    role: '빠른 근접',
    resource: '기',
    color: 0x4a90d9,
    weapons: [
      { name: '장검', kind: 'light', range: 2.9, speed: 0.42, power: 1.05 },
      { name: '쌍검', kind: 'dual', range: 2.4, speed: 0.26, power: 0.66 }
    ],
    skills: [
      { id: 'iaido', name: '발도술', cost: 15, cooldown: 4, desc: '순식간에 앞으로 베고 지나간다' },
      { id: 'wave', name: '검기 날리기', cost: 15, cooldown: 3, desc: '멀리 날아가는 검기' },
      { id: 'afterimage', name: '잔상 베기', cost: 30, cooldown: 10, desc: '주변을 여러 번 베는 연속기' }
    ],
    ultimate: { id: 'swords', name: '만검귀종', cost: 0, cooldown: 0, desc: '하늘에서 검의 비가 쏟아진다' },
    stats: { hp: 330, mp: 100, atk: 26, def: 8, spd: 8.2 }
  },
  mage: {
    id: 'mage',
    name: '마법사',
    line: '판타지',
    role: '원거리',
    resource: '마력',
    color: 0x9b59b6,
    weapons: [
      { name: '지팡이', kind: 'staff', range: 18, speed: 0.6, power: 1.0 },
      { name: '마도서', kind: 'book', range: 14, speed: 0.38, power: 0.65 }
    ],
    skills: [
      { id: 'fireball', name: '화염구', cost: 15, cooldown: 2.5, desc: '부딪히면 폭발하는 불덩이' },
      { id: 'icespear', name: '얼음 창', cost: 18, cooldown: 5, desc: '꿰뚫으며 적을 느리게 한다' },
      { id: 'chain', name: '번개 사슬', cost: 25, cooldown: 7, desc: '주변 적에게 튀는 번개' }
    ],
    ultimate: { id: 'meteor', name: '운석 낙하', cost: 0, cooldown: 0, desc: '넓은 범위에 운석을 떨어뜨린다' },
    stats: { hp: 280, mp: 140, atk: 30, def: 6, spd: 7.6 }
  },
  taoist: {
    id: 'taoist',
    name: '도사',
    line: '무협',
    role: '원거리 지원',
    resource: '기',
    color: 0xe0b040,
    weapons: [
      { name: '부채와 부적', kind: 'talisman', range: 17, speed: 0.5, power: 0.95 },
      { name: '불진', kind: 'whisk', range: 13, speed: 0.4, power: 0.75 }
    ],
    skills: [
      { id: 'firetalisman', name: '화염 부적', cost: 15, cooldown: 3, desc: '부적 세 장을 던져 터뜨린다' },
      { id: 'healcircle', name: '치유진', cost: 25, cooldown: 12, desc: '바닥에 진을 그려 그 안에서 체력을 회복한다' },
      { id: 'barrier', name: '보호 결계', cost: 20, cooldown: 10, desc: '결계를 둘러 피해를 줄이고 적을 밀어낸다' }
    ],
    ultimate: { id: 'thunder', name: '천뢰', cost: 0, cooldown: 0, desc: '하늘의 벼락을 불러 주변 적을 친다' },
    stats: { hp: 300, mp: 120, atk: 25, def: 8, spd: 7.6 }
  },
  monk: {
    id: 'monk',
    name: '권사',
    line: '무협',
    role: '근접 연타',
    resource: '기',
    color: 0xd9822b,
    weapons: [
      { name: '권갑', kind: 'fist', range: 2.3, speed: 0.3, power: 0.72 },
      { name: '곤', kind: 'pole', range: 3.4, speed: 0.55, power: 1.12 }
    ],
    skills: [
      { id: 'combo', name: '연환권', cost: 15, cooldown: 4, desc: '앞으로 나아가며 다섯 번 몰아친다' },
      { id: 'counter', name: '반격 자세', cost: 12, cooldown: 7, desc: '잠시 자세를 잡고, 그 사이 맞으면 막고 크게 되받아친다' },
      { id: 'stomp', name: '진각', cost: 22, cooldown: 9, desc: '땅을 굴러 주변 적을 기절시킨다' }
    ],
    ultimate: { id: 'hundredfist', name: '백보신권', cost: 0, cooldown: 0, desc: '거대한 권기를 앞으로 내지른다' },
    stats: { hp: 380, mp: 100, atk: 24, def: 10, spd: 8.0 }
  }
}

export type RaceId = 'human' | 'elf' | 'dwarf' | 'beast' | 'yokai' | 'dragon' | 'machina'
export type Rarity = '일반' | '고급' | '희귀' | '영웅' | '전설'

export interface RaceDef {
  id: RaceId
  name: string
  rarity: Rarity
  chance: number
  ability: string
  bonus: { hp?: number; atk?: number; def?: number; spd?: number; mp?: number }
}

export const RACES: RaceDef[] = [
  { id: 'human', name: '인간', rarity: '일반', chance: 40, ability: '적응: 모든 능력치가 조금씩 높아요', bonus: { hp: 0.04, atk: 0.04, def: 0.04, spd: 0.02, mp: 0.04 } },
  { id: 'elf', name: '엘프', rarity: '고급', chance: 15, ability: '자연: 활공이 길고 원거리 피해가 높아요', bonus: { atk: 0.08, spd: 0.05 } },
  { id: 'dwarf', name: '드워프', rarity: '고급', chance: 15, ability: '단조: 방어력과 체력이 높아요', bonus: { hp: 0.12, def: 0.2 } },
  { id: 'beast', name: '수인', rarity: '고급', chance: 15, ability: '야성: 빠르고 공격 속도가 높아요', bonus: { spd: 0.12, atk: 0.06 } },
  { id: 'yokai', name: '요인', rarity: '희귀', chance: 9, ability: '요술: 회피하면 잠시 분신이 남아요', bonus: { mp: 0.2, atk: 0.1 } },
  { id: 'dragon', name: '용인', rarity: '영웅', chance: 5, ability: '용혈: 모든 피해가 크게 늘어요', bonus: { hp: 0.15, atk: 0.18, def: 0.1 } },
  { id: 'machina', name: '기계인', rarity: '전설', chance: 1, ability: '개조: 궁극기 게이지가 두 배로 빨리 차요', bonus: { hp: 0.15, atk: 0.2, def: 0.15, mp: 0.15 } }
]

export const RARITY_COLOR: Record<Rarity, string> = {
  일반: '#c9d1d9',
  고급: '#5cc66a',
  희귀: '#4aa3ff',
  영웅: '#b26bff',
  전설: '#ffb340'
}

export function rollRace(): RaceDef {
  let r = Math.random() * 100
  for (const race of RACES) {
    if (r < race.chance) return race
    r -= race.chance
  }
  return RACES[0]
}

export interface QuestDef {
  id: string
  title: string
  goal: string
  kind: 'talk' | 'kill' | 'reach' | 'event'
  target?: string
  count?: number
  marker?: [number, number]
}

export const QUESTS: QuestDef[] = [
  { id: 'arrive', title: '교역 도시에 온 것을 환영해', goal: '광장의 오르반과 이야기하기', kind: 'talk', target: 'orban', marker: [4, 6] },
  { id: 'wolves', title: '서쪽 들판의 이상한 기운', goal: '서쪽 들판의 사나운 늑대 처치', kind: 'kill', target: 'wolf', count: 4, marker: [-95, 10] },
  { id: 'portal', title: '첫 번째 문', goal: '들판 끝의 고대 유적 조사하기', kind: 'reach', target: 'portal', marker: [-150, 40] },
  { id: 'mutants', title: '문에서 나온 것들', goal: '차원문에서 나온 변이체 처치', kind: 'kill', target: 'mutant', count: 3, marker: [-150, 40] },
  { id: 'report', title: '오르반에게 보고', goal: '교역 도시의 오르반에게 돌아가기', kind: 'talk', target: 'orban', marker: [4, 6] },
  { id: 'den', title: '철갑 짐승의 굴', goal: '북서쪽 동굴로 들어가기', kind: 'reach', target: 'den', marker: [-170, -95] },
  { id: 'boss', title: '철갑 짐승', goal: '굴 깊은 곳의 철갑 짐승 처치', kind: 'kill', target: 'boss', count: 1 },
  { id: 'end', title: '1장 끝', goal: '오르반에게 돌아가 이야기하기', kind: 'talk', target: 'orban', marker: [4, 6] }
]

export const DIALOG: Record<string, string[]> = {
  arrive: [
    '오르반: 자네가 이번에 새로 온 모험가로군. 마차 여행은 견딜 만했나?',
    '오르반: 나는 오르반. 이 교역 도시에서 모험가들 길잡이 노릇을 하고 있지.',
    '오르반: 요즘 서쪽 들판 짐승들이 이상하게 사나워졌어. 우선 거기부터 살펴봐 주겠나?'
  ],
  wolves_done: ['(늑대들의 눈에 낯선 빛이 어려 있었다. 들판 끝 유적 쪽에서 이상한 바람이 분다.)'],
  portal: [
    '(오래된 유적 한가운데 공기가 일그러진다.)',
    '(빛이 갈라지며 문이 열리고, 그 너머에서 무언가가 기어 나온다!)'
  ],
  report: [
    '오르반: 유적에서 문이 열렸다고? ...그리고 그 안에서 괴물이 나왔단 말이지.',
    '오르반: ...20년 전에도 비슷한 걸 본 적이 있네. 아니, 지금은 그 얘기보다 급한 게 있어.',
    '오르반: 북서쪽 동굴에 철갑을 두른 짐승이 자리를 잡았다는군. 문이 열린 뒤로 더 난폭해졌다던데, 처리해 줄 수 있겠나?'
  ],
  end: [
    '오르반: 철갑 짐승을 쓰러뜨렸다고? 하하, 역시 내 눈이 틀리지 않았군.',
    '오르반: 하지만 문은 이것 하나로 끝이 아닐 거야. 대륙 곳곳에서 비슷한 소문이 들려오고 있어.',
    '— 1장 「첫 번째 문」 끝. 다음 장으로 이어져요. —'
  ],
  orban_idle: ['오르반: 무리하지 말게. 다치면 광장의 샘에서 쉬어 가도 돼.'],
  leona: ['레오나: 서쪽 왕국 기사단의 레오나다. 유적 근처는 위험하니 조심해.', '레오나: ...교역 도시의 모험가라. 무슨 일이 생기면 우리에게도 알려 줘.'],
  merchant: ['상인: 어서 오세요! 처음 오신 모험가께는 회복약을 공짜로 드려요. (회복약 3개를 받았다)']
}

export type EnemyKind = 'wolf' | 'mutant' | 'boss'
export interface EnemyDef {
  kind: EnemyKind
  name: string
  hp: number
  atk: number
  speed: number
  range: number
  xp: number
  scale: number
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  wolf: { kind: 'wolf', name: '사나운 늑대', hp: 120, atk: 14, speed: 6.5, range: 2.2, xp: 30, scale: 1 },
  mutant: { kind: 'mutant', name: '변이체', hp: 220, atk: 20, speed: 4.5, range: 2.6, xp: 60, scale: 1.2 },
  boss: { kind: 'boss', name: '철갑 짐승', hp: 3200, atk: 38, speed: 5, range: 4.5, xp: 500, scale: 3.2 }
}

export const XP_TABLE = [0, 60, 150, 280, 450, 680, 960, 1300, 1700, 2200]
export const MAX_LEVEL = 10
export const JOB_ORDER: JobId[] = ['warrior', 'mage', 'archer', 'swordsman', 'taoist', 'monk']
