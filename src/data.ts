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
    stats: { hp: 420, mp: 100, atk: 24, def: 12, spd: 7.2 }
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
    stats: { hp: 330, mp: 100, atk: 23, def: 8, spd: 8.2 }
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
    stats: { hp: 380, mp: 100, atk: 23, def: 10, spd: 8.0 }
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
  chapter?: number
}

export const QUESTS: QuestDef[] = [
  // ── 1장 「첫 번째 문」 ──
  { id: 'arrive', chapter: 1, title: '교역 도시에 온 것을 환영해', goal: '광장의 오르반과 이야기하기', kind: 'talk', target: 'orban', marker: [4, 6] },
  { id: 'wolves', chapter: 1, title: '서쪽 들판의 이상한 기운', goal: '남서쪽 늑대 언덕의 사나운 늑대 처치', kind: 'kill', target: 'wolf', count: 6, marker: [-175, 30] },
  { id: 'wolves_report', chapter: 1, title: '낯선 눈빛', goal: '오르반에게 늑대 이야기 전하기', kind: 'talk', target: 'orban', marker: [4, 6] },
  { id: 'watch', chapter: 1, title: '왕국 기사단 초소', goal: '국경 관문을 지나 서쪽 왕국 기사단 초소의 레오나 만나기', kind: 'talk', target: 'leona', marker: [-1301, -26] },
  { id: 'portal', chapter: 1, title: '첫 번째 문', goal: '서쪽 끝 고대 유적 조사하기', kind: 'reach', target: 'portal', marker: [-1415, -75] },
  { id: 'mutants', chapter: 1, title: '문에서 나온 것들', goal: '차원문에서 나온 변이체 처치', kind: 'kill', target: 'mutant', count: 4, marker: [-1415, -75] },
  { id: 'report', chapter: 1, title: '오르반에게 보고', goal: '교역 도시의 오르반에게 돌아가기', kind: 'talk', target: 'orban', marker: [4, 6] },
  { id: 'den', chapter: 1, title: '철갑 짐승의 굴', goal: '남서쪽 끝 바위 굴로 들어가기', kind: 'reach', target: 'den', marker: [-345, 175] },
  { id: 'boss', chapter: 1, title: '철갑 짐승', goal: '굴 깊은 곳의 철갑 짐승 처치', kind: 'kill', target: 'boss', count: 1 },
  { id: 'end', chapter: 1, title: '1장 끝', goal: '오르반에게 돌아가 이야기하기', kind: 'talk', target: 'orban', marker: [4, 6] },
  // ── 2장 「기사의 맹세」 ──
  { id: 'c2_letter', chapter: 2, title: '국경에서 온 편지', goal: '오르반에게 레오나의 소식 듣기', kind: 'talk', target: 'orban', marker: [4, 6] },
  { id: 'c2_hazel', chapter: 2, title: '국경 마을 하젤', goal: '북쪽 국경 마을 하젤에서 레오나 만나기', kind: 'talk', target: 'leona', marker: [-1246, -208] },
  { id: 'c2_skel', chapter: 2, title: '잠들지 못한 병사들', goal: '서쪽 옛 전장 묘지의 해골 처치', kind: 'kill', target: 'skel', count: 8, marker: [-1368, -216] },
  { id: 'c2_back', chapter: 2, title: '부서진 문장', goal: '하젤의 레오나에게 돌아가기', kind: 'talk', target: 'leona', marker: [-1246, -208] },
  { id: 'c2_felix', chapter: 2, title: '학원의 교수', goal: '하젤 우물가의 펠릭스와 이야기하기', kind: 'talk', target: 'felix', marker: [-1257, -204] },
  { id: 'c2_runes', chapter: 2, title: '세 개의 선돌', goal: '들판에 흩어진 선돌 세 개 깨우기', kind: 'event', target: 'rune', count: 3 },
  { id: 'c2_spy', chapter: 2, title: '따라오는 그림자', goal: '설산 기슭의 수상한 그림자 쫓기', kind: 'reach', target: 'spy', marker: [-1332, -258] },
  { id: 'c2_yeti', chapter: 2, title: '설산에서 내려온 것', goal: '설산 기슭의 변이 설인 처치', kind: 'kill', target: 'yeti', count: 3, marker: [-1362, -270] },
  { id: 'c2_tomb', chapter: 2, title: '용의 무덤', goal: '서쪽 끝 용의 무덤으로 가기', kind: 'reach', target: 'tomb', marker: [-1452, -225] },
  { id: 'c2_guard', chapter: 2, title: '무덤의 수호자', goal: '고대 용 유적의 수호자 쓰러뜨리기', kind: 'kill', target: 'guardian', count: 1, marker: [-1460, -225] },
  { id: 'c2_oath', chapter: 2, title: '기사의 맹세', goal: '하젤의 레오나에게 돌아가기', kind: 'talk', target: 'leona', marker: [-1246, -208] },
  // ── 3장 「검은 돛」 ──
  { id: 'c3_rumor', chapter: 3, title: '항구의 소문', goal: '광장의 오르반에게 항구 소문 듣기', kind: 'talk', target: 'orban', marker: [4, 6] },
  { id: 'c3_bram', chapter: 3, title: '항구장 브람', goal: '부두의 항구장 브람 만나기', kind: 'talk', target: 'bram', marker: [9, 55.5] },
  { id: 'c3_crates', chapter: 3, title: '빛나는 상자', goal: '부두에서 보랏빛이 새는 상자 세 개 살펴보기', kind: 'event', target: 'crate', count: 3 },
  { id: 'c3_gordon', chapter: 3, title: '해안의 어부', goal: '서쪽 해안 오두막의 어부 고든 찾아가기', kind: 'talk', target: 'gordon', marker: [-112, 56] },
  { id: 'c3_camp', chapter: 3, title: '밀수꾼 야영지', goal: '해안 야영지의 밀수꾼 처치', kind: 'kill', target: 'smug', count: 6, marker: [-140, 72] },
  { id: 'c3_cove', chapter: 3, title: '검은 돛 은신처', goal: '해안 절벽 아래 은신처 찾아가기', kind: 'reach', target: 'cove', marker: [-180, 104] },
  { id: 'c3_captain', chapter: 3, title: '검은 돛의 선장', goal: '밀수 선장 바르바로사 쓰러뜨리기', kind: 'kill', target: 'captain', count: 1, marker: [-180, 108] },
  { id: 'c3_end', chapter: 3, title: '3장 끝', goal: '항구장 브람에게 돌아가기', kind: 'talk', target: 'bram', marker: [9, 55.5] },
  // ── 4장 「가면 쓴 손님」 ──
  { id: 'c4_orban', chapter: 4, title: '도둑맞은 문돌', goal: '광장의 오르반 찾아가기', kind: 'talk', target: 'orban', marker: [4, 6] },
  { id: 'c4_leona', chapter: 4, title: '습격당한 초소', goal: '서쪽 왕국 기사단 초소의 레오나 만나기', kind: 'talk', target: 'leona', marker: [-1301, -26] },
  { id: 'c4_felix', chapter: 4, title: '마지막 한 조각', goal: '국경 마을 하젤의 펠릭스에게 문돌 조각 보여 주기', kind: 'talk', target: 'felix', marker: [-1257, -204] },
  { id: 'c4_forest', chapter: 4, title: '고요한 숲의 가면들', goal: '북쪽 고요한 숲의 가면 결사원과 가면 망령 처치', kind: 'kill', target: 'mask', count: 8, marker: [10, -190] },
  { id: 'c4_altar', chapter: 4, title: '숲속 제단', goal: '고요한 숲 남서쪽 깊은 곳의 제단 찾기', kind: 'reach', marker: [-10, -224] },
  { id: 'c4_morg', chapter: 4, title: '가면 결사 부단장', goal: '제단을 지키는 부단장 모르그 쓰러뜨리기', kind: 'kill', target: 'morg', marker: [-10, -224] },
  { id: 'c4_trail', chapter: 4, title: '숲길의 발자국', goal: '제단 동쪽으로 이어진 진흙 발자국 따라가기', kind: 'reach', marker: [26, -246] },
  { id: 'c4_fork', chapter: 4, title: '안개 속 갈림길', goal: '푸른 반딧불이가 모인 쪽 길로 숲을 빠져나가기', kind: 'reach', marker: [58, -214] },
  { id: 'c4_note', chapter: 4, title: '쓰러진 나무 밑', goal: '쓰러진 고목 밑에 숨겨진 것 살펴보기', kind: 'reach', marker: [44, -186] },
  { id: 'c4_sylvia', chapter: 4, title: '그림자의 보고', goal: '하젤의 실비아에게 제단에서 찾은 쪽지 보여 주기', kind: 'talk', target: 'sylvia', marker: [-1240, -213] },
  { id: 'c4_ruin', chapter: 4, title: '보름 밤의 문', goal: '서쪽 들판의 고대 유적으로 가기', kind: 'reach', marker: [-1415, -75] },
  { id: 'c4_hold', chapter: 4, title: '문을 지켜라', goal: '펠릭스가 봉인을 버티는 동안 쏟아지는 괴물 처치', kind: 'kill', target: 'ruin', count: 12, marker: [-1415, -75] },
  { id: 'c4_colossus', chapter: 4, title: '문에서 나온 거신', goal: '변이 거신 쓰러뜨리기', kind: 'kill', target: 'colossus', marker: [-1415, -75] },
  { id: 'c4_after', chapter: 4, title: '떨어진 패', goal: '유적에 남은 레오나와 이야기하기', kind: 'talk', target: 'leona', marker: [-1409, -64] },
  { id: 'c4_end', chapter: 4, title: '4장 끝', goal: '교역 도시 광장의 오르반에게 패 보여 주기', kind: 'talk', target: 'orban', marker: [4, 6] },
  // ── 5장 「청하성의 그림자」 ──
  { id: 'c5_road', chapter: 5, title: '동쪽 큰길', goal: '동쪽 큰길을 따라 제국 국경 관문으로 가기', kind: 'reach', marker: [292, -14] },
  { id: 'c5_city', chapter: 5, title: '국경 도시 청하성', goal: '큰길 끝 청하성 광장에 들어가기', kind: 'reach', marker: [430, -24] },
  { id: 'c5_spar', chapter: 5, title: '광장의 대련', goal: '광장에서 연무진과 대련하기', kind: 'kill', target: 'duelist', count: 1, marker: [436, -22] },
  { id: 'c5_baek', chapter: 5, title: '관아의 관리', goal: '청하 관아의 백리환에게 붉은 패 보여 주기', kind: 'talk', target: 'baek', marker: [408, -50] },
  { id: 'c5_bandits', chapter: 5, title: '흑풍채', goal: '동쪽 언덕 흑풍채의 산적 8명 처치', kind: 'kill', target: 'bandit', count: 8, marker: [480, -112] },
  { id: 'c5_chief', chapter: 5, title: '검은 바람의 두목', goal: '흑풍채 두목 흑랑 쓰러뜨리기', kind: 'kill', target: 'banditchief', count: 1, marker: [492, -118] },
  { id: 'c5_tent', chapter: 5, title: '두목의 천막', goal: '흑풍채 두목의 천막 뒤지기', kind: 'reach', marker: [492, -122] },
  { id: 'c5_cheong', chapter: 5, title: '언덕의 정자', goal: '청하성 북서쪽 언덕 정자의 청운자 찾아가기', kind: 'talk', target: 'cheong', marker: [396, -104] },
  { id: 'c5_night', chapter: 5, title: '객잔의 밤', goal: '운래 객잔을 노리는 검은 자객 5명 처치', kind: 'kill', target: 'assassin', count: 5, marker: [456, -6] },
  { id: 'c5_end', chapter: 5, title: '5장 끝', goal: '광장의 연무진과 이야기하기', kind: 'talk', target: 'yeon', marker: [436, -20] },
  // ── 6장 「국경의 불씨」 ──
  { id: 'c6_call', chapter: 6, title: '청운자의 소식', goal: '언덕 정자의 청운자에게 이야기 듣기', kind: 'talk', target: 'cheong', marker: [396, -104] },
  { id: 'c6_fort', chapter: 6, title: '회색바위 요새', goal: '교역 도시 서쪽 완충 지대의 회색바위 요새로 가기', kind: 'reach', marker: [-680, -150] },
  { id: 'c6_rift1', chapter: 6, title: '첫째 문', goal: '요새 동쪽 언덕의 차원문에서 나온 괴물 6마리 처치', kind: 'kill', target: 'rift1', count: 6, marker: [-610, -110] },
  { id: 'c6_quarrel', chapter: 6, title: '붉은 쇠못', goal: '요새의 레오나에게 문 자리에서 주운 쇠못 보여 주기', kind: 'talk', target: 'leona', marker: [-676, -158] },
  { id: 'c6_rift2', chapter: 6, title: '둘째 문', goal: '서쪽 늪가의 차원문에서 나온 괴물 8마리 처치', kind: 'kill', target: 'rift2', count: 8, marker: [-765, -130] },
  { id: 'c6_trail', chapter: 6, title: '진흙 위 발자국', goal: '늪가에서 숲으로 이어진 발자국 따라가기', kind: 'reach', marker: [-738, -206] },
  { id: 'c6_sylvia', chapter: 6, title: '가면과 인장', goal: '요새의 실비아에게 타다 남은 편지 보여 주기', kind: 'talk', target: 'sylvia', marker: [-688, -166] },
  { id: 'c6_rift3', chapter: 6, title: '셋째 문', goal: '북쪽 바위 언덕의 차원문에서 나온 괴물 10마리 처치', kind: 'kill', target: 'rift3', count: 10, marker: [-650, -248] },
  { id: 'c6_siege', chapter: 6, title: '무너지는 요새', goal: '요새로 쏟아지는 괴물 14마리 처치', kind: 'kill', target: 'siege', count: 14, marker: [-680, -160] },
  { id: 'c6_boss', chapter: 6, title: '요새를 삼키는 자', goal: '요새 마당을 뚫고 나온 그롬 쓰러뜨리기', kind: 'kill', target: 'behemoth', marker: [-680, -164] },
  { id: 'c6_end', chapter: 6, title: '6장 끝', goal: '요새 마당의 연무진과 이야기하기', kind: 'talk', target: 'yeon', marker: [-674, -156] },
  // ── 7장 「닫히지 않는 문」 (시즌 1 마지막 장) ──
  { id: 'c7_call', chapter: 7, title: '보랏빛 하늘', goal: '교역 도시의 오르반에게 북쪽 하늘에 대해 묻기', kind: 'talk', target: 'orban', marker: [4, 6] },
  { id: 'c7_camp', chapter: 7, title: '연합 야영지', goal: '교역 도시 북쪽 고원, 태초의 문 남쪽 야영지로 가기', kind: 'reach', marker: [2, -440] },
  { id: 'c7_seal1', chapter: 7, title: '서쪽 봉인', goal: '서쪽 봉인 기둥을 둘러싼 괴물 7마리 처치', kind: 'kill', target: 'seal1', count: 7, marker: [-62, -500] },
  { id: 'c7_seal2', chapter: 7, title: '동쪽 봉인', goal: '동쪽 봉인 기둥을 둘러싼 괴물 8마리 처치', kind: 'kill', target: 'seal2', count: 8, marker: [58, -492] },
  { id: 'c7_mask', chapter: 7, title: '가면의 정체', goal: '야영지의 실비아에게 봉인석 조각 보여 주기', kind: 'talk', target: 'sylvia', marker: [-6, -444] },
  { id: 'c7_seal3', chapter: 7, title: '북쪽 봉인', goal: '북쪽 봉인 기둥의 가면 결사 9명 처치', kind: 'kill', target: 'seal3', count: 9, marker: [4, -592] },
  { id: 'c7_gate', chapter: 7, title: '태초의 문', goal: '유적 한가운데 문 앞으로 가기', kind: 'reach', marker: [0, -506] },
  { id: 'c7_horde', chapter: 7, title: '쏟아지는 것들', goal: '문에서 쏟아지는 괴물 16마리 막아 내기', kind: 'kill', target: 'gate', count: 16, marker: [0, -500] },
  { id: 'c7_boss', chapter: 7, title: '문을 지키는 탐식자', goal: '문 너머에서 기어 나온 탐식자 쓰러뜨리기', kind: 'kill', target: 'devourer', marker: [0, -510] },
  { id: 'c7_end', chapter: 7, title: '시즌 1 끝', goal: '야영지의 레오나와 이야기하기', kind: 'talk', target: 'leona', marker: [-4, -440] },
]

export const CHAPTERS: Record<number, string> = { 1: '1장 「첫 번째 문」', 2: '2장 「기사의 맹세」', 3: '3장 「검은 돛」', 4: '4장 「가면 쓴 손님」', 5: '5장 「청하성의 그림자」', 6: '6장 「국경의 불씨」', 7: '7장 「닫히지 않는 문」' }

export const DIALOG: Record<string, string[]> = {
  arrive: [
    '오르반: 자네가 이번에 새로 온 모험가로군. 마차 여행은 견딜 만했나?',
    '오르반: 나는 오르반. 이 교역 도시에서 모험가들 길잡이 노릇을 하고 있지.',
    '오르반: 요즘 남서쪽 늑대 언덕 짐승들이 이상하게 사나워졌어. 서쪽 문으로 나가 큰길을 따라가다 갈림길에서 남쪽으로 꺾으면 돼.',
    '오르반: 몇 마리 잡아 보고, 뭐가 이상한지 돌아와서 얘기해 주게. (늑대 6마리 처치)'
  ],
  wolves_done: ['(쓰러진 늑대의 눈동자에 보랏빛이 어려 있다. 그냥 굶주린 짐승이 아니다.)', '(오르반에게 돌아가 알려야겠다.)'],
  wolves_report: [
    '오르반: 보랏빛 눈이라... 흠.',
    '오르반: 서쪽 왕국 기사단이 국경 관문 너머에 초소를 세웠다더군. 유적 쪽을 살핀다고 하던데.',
    '오르반: 서문으로 나가 큰길을 따라가면 왕국 국경 관문이 나와. 그 너머 큰길 가에 기사단 천막이 보일 거야.',
    '오르반: 기사 레오나를 찾아가 보게. 고지식하긴 해도 믿을 만한 사람이야.'
  ],
  watch: [
    '레오나: 국경을 넘어 여기까지 왔나. 서쪽 왕국 기사단의 레오나다. 교역 도시의 모험가라고?',
    '레오나: ...보랏빛 눈의 늑대. 우리도 같은 걸 봤다. 전부 서쪽 끝 고대 유적 쪽에서 왔어.',
    '레오나: 기사단은 명령 없이 유적에 들어갈 수 없다. 하지만 모험가는 다르지.',
    '레오나: 큰길을 따라 서쪽 끝까지 가면 유적이 있다. 무슨 일이 생기면 꼭 알려 줘.'
  ],
  portal: [
    '(오래된 유적 한가운데 공기가 일그러진다.)',
    '(빛이 갈라지며 문이 열리고, 그 너머에서 무언가가 기어 나온다!)'
  ],
  mutants_done: ['(변이체들이 쓰러지자 문은 숨을 고르듯 잠잠해졌다. 하지만 닫히지는 않았다.)'],
  report: [
    '오르반: 유적에서 문이 열렸다고? ...그리고 그 안에서 괴물이 나왔단 말이지.',
    '오르반: ...20년 전에도 비슷한 걸 본 적이 있네. 아니, 지금은 그 얘기보다 급한 게 있어.',
    '오르반: 남서쪽 끝 바위 굴에 철갑을 두른 짐승이 자리를 잡았다는군. 문이 열린 뒤로 더 난폭해졌다던데, 처리해 줄 수 있겠나?'
  ],
  end: [
    '오르반: 철갑 짐승을 쓰러뜨렸다고? 하하, 역시 내 눈이 틀리지 않았군.',
    '오르반: 하지만 문은 이것 하나로 끝이 아닐 거야. 대륙 곳곳에서 비슷한 소문이 들려오고 있어.',
    '— 1장 「첫 번째 문」 끝 —'
  ],
  // ── 2장 ──
  c2_letter: [
    '오르반: 아, 마침 잘 왔네. 국경 마을 하젤에서 편지가 왔어. 레오나가 보낸 거야.',
    '오르반: "북쪽 국경 너머 옛 전장 묘지에서 죽은 자들이 일어나고 있다. 기사단 대부분은 유적 쪽에 묶여 있으니 손이 모자란다."',
    '오르반: ...편지 끝에 자네 이름이 적혀 있더군. 그 고지식한 기사가 사람을 부르다니, 꽤 믿는 모양이야.',
    '오르반: 서쪽 초소에서 북쪽으로 난 길을 따라가면 하젤이 나와. 말을 타면 금방이지.'
  ],
  c2_hazel: [
    '레오나: 와 줬구나. ...고맙다는 말은 일이 끝나고 하지.',
    '레오나: 열흘 전부터 서쪽 옛 전장 묘지에서 해골들이 일어나 돌아다니고 있다. 마을 사람 둘이 다쳤어.',
    '레오나: 그 묘지는 20년 전 전쟁 때 쓰러진 병사들이 묻힌 곳이다. 그리고... 그 너머가 용의 무덤이지.',
    '레오나: 묘지를 정리해 줘. 나는 마을을 지켜야 한다. (해골 8마리 처치)'
  ],
  c2_skel_done: [
    '(마지막 해골이 무너지며 녹슨 방패를 떨어뜨렸다.)',
    '(방패에는 반쯤 지워진 문장이 새겨져 있다. 은빛 매 한 마리... 레오나에게 보여 줘야겠다.)'
  ],
  c2_back: [
    '레오나: 묘지는 조용해졌나? ...그 방패는?',
    '레오나: ......',
    '레오나: 은빛 매. 발크레스트 가문의 문장이다. 우리 아버지가 이끌던 기사단의 것이야.',
    '레오나: 아버지의 기사단은 20년 전 이 근처에서 사라졌다. 시신도 찾지 못했지. 그런데 그 문장이 해골의 손에 있다니.',
    '레오나: ...학원에서 온 교수가 우물가에 있다. 펠릭스라고, 이 일대의 옛 유적을 조사하러 왔다더군. 그에게 물어보자.'
  ],
  c2_felix: [
    '펠릭스: 오, 오! 손님이군요. 펠릭스 아더윈입니다. 마법 학원에서 차원문을 연구하고 있지요.',
    '펠릭스: 해골이 일어난 이유요? 간단합니다. 용의 무덤의 봉인이 약해졌어요. 첫 번째 문이 열린 날부터 말이죠.',
    '펠릭스: 무덤의 봉인은 들판에 선 세 개의 선돌과 이어져 있어요. 선돌이 잠들어 있으면 봉인 안쪽을 볼 수 없죠.',
    '펠릭스: 선돌 세 개를 깨워 주세요. 손을 대면 반응할 겁니다. 아, 위치요? 그건 직접 찾아보셔야죠. 학자는 원래 불친절하답니다.'
  ],
  c2_rune: ['(선돌에 손을 대자 새겨진 룬이 금빛으로 깨어난다.)'],
  c2_runes_done: [
    '(세 번째 선돌이 깨어나자, 세 줄기 빛이 서쪽 끝 용의 무덤을 향해 뻗어 나간다.)',
    '(...그때, 북쪽 설산 기슭에서 누군가 이쪽을 지켜보다 사라졌다.)'
  ],
  c2_spy: [
    '???: 눈치가 빠르네. 하젤에서부터 계속 따라왔는데.',
    '실비아: 실비아 녹턴. 왕국 정보부 소속이야. 레오나 발크레스트를 감시하라는 명령을 받았지.',
    '실비아: 발크레스트 가문은 20년 전 사라진 기사단 때문에 왕궁에서 늘 의심받아 왔거든. ...나도 그 이유까지는 몰라.',
    '실비아: 그건 그렇고, 이야기는 나중에. 설산에서 내려온 놈들이 이쪽으로 오고 있어.'
  ],
  c2_yeti_done: [
    '실비아: 설인까지 변이됐다니. 문의 기운이 국경 너머까지 번진 거야.',
    '실비아: 선돌이 길을 열었으니 이제 무덤으로 가 봐. 나는 레오나한테 가서... 솔직하게 말할 생각이야. 감시 명령 같은 건 이제 지겨워.'
  ],
  c2_tomb: [
    '(거대한 용의 뼈 사이로 바람이 운다. 세 줄기 빛이 제단 위에서 하나로 모인다.)',
    '(봉인이 풀리자 제단 아래에서 돌과 금빛 룬으로 이루어진 거인이 날개를 펼친다!)'
  ],
  c2_guard_done: [
    '(수호자가 무너지며 제단 아래 숨겨진 방이 드러난다.)',
    '(벽에는 은빛 매 문장과 함께 한 줄이 새겨져 있다. "문은 닫혔다. 우리는 문 너머에서 맹세를 지킨다.")',
    '(레오나에게 이것을 전해야 한다.)'
  ],
  c2_oath: [
    '레오나: ...문 너머에서 맹세를 지킨다. 아버지의 글씨다. 틀림없어.',
    '레오나: 20년 전, 기사단은 사라진 게 아니었어. 문을 닫으려고 스스로 건너간 거야.',
    '실비아: 왕궁이 그걸 몰랐을 리 없지. 알면서 숨긴 거야. 그러니 발크레스트를 감시했던 거고.',
    '펠릭스: 흥미롭군요. 정말 흥미로워요. 그렇다면 문 너머에 아직 누군가 살아 있을지도 모릅니다.',
    '레오나: 나는 맹세한다. 기사 레오나 발크레스트는, 문 너머로 간 이들을 반드시 찾아낸다.',
    '레오나: ...그리고 너. 함께 가 줄 거지? 아니, 대답은 됐다. 표정에 다 쓰여 있어.',
    '— 2장 「기사의 맹세」 끝 —'
  ],
  // ── 3장 ──
  c3_rumor: [
    '오르반: 왔나. 하젤 일은 들었네. 레오나는 기사단 초소로 돌아가 왕궁에 올릴 보고서를 쓰고 있다더군.',
    '오르반: 그런데 이번엔 우리 도시 일이야. 요즘 밤마다 항구 밖에 검은 돛을 단 배가 지나간다는구먼.',
    '오르반: 창고에서 짐이 사라지고, 일꾼 둘이 행방불명이고... 항구장 브람이 골머리를 앓고 있어.',
    '오르반: 남쪽 부두로 가서 브람을 만나 보게. 큰 덩치에 목소리 큰 친구야. 바로 알아볼 걸세.'
  ],
  c3_bram: [
    '브람: 오르반 영감이 보냈다고? 잘 왔네! 난 이 항구를 맡은 브람이야.',
    '브람: 요 며칠 부두에 주인 없는 상자가 자꾸 나타나. 장부에도 없는 짐인데 밤이면 보랏빛이 새어 나온다니까.',
    '브람: 내 일꾼들은 무서워서 손도 못 대. 자네가 좀 열어 봐 주겠나? 부두 길을 따라 셋이 있을 거야.'
  ],
  c3_crate: ['(상자 틈새로 보랏빛이 스며 나온다. 안에는 짚에 싸인 돌 조각들이...)', '(유적의 차원문에서 떨어져 나온 문돌 조각이다! 누군가 몰래 실어 나르고 있다.)'],
  c3_crates_done: [
    '(세 번째 상자 바닥에 검은 돛 문양이 그려진 꼬리표가 붙어 있다.)',
    '브람: 이게 다 유적의 문돌이라고? ...그걸 누가, 왜 바다로 빼돌린단 말인가.',
    '브람: 검은 돛 문양이라... 서쪽 해안 어부 고든이 그 배를 봤다고 했었지. 해안길을 따라 서쪽 오두막으로 가 보게.'
  ],
  c3_gordon: [
    '고든: 브람이 보냈어? 휴, 이제야 믿어 주는 사람이 있군.',
    '고든: 검은 돛 배는 밤마다 저 남서쪽 절벽 아래 후미진 곳에 닻을 내려. 해적들이 쓰던 옛 은신처야.',
    '고든: 그런데 요즘엔 그 앞 해안에 밀수꾼들이 천막을 치고 진을 쳤어. 내 그물도 다 찢어 놨다고!',
    '고든: 야영지부터 정리하지 않으면 은신처 근처엔 가지도 못해. 조심하게, 칼 다루는 솜씨가 보통이 아니야.'
  ],
  c3_camp_done: ['(마지막 밀수꾼이 쓰러지며 지도 한 장을 떨어뜨렸다. 절벽 아래 은신처로 가는 길이 그려져 있다.)'],
  c3_cove: [
    '(절벽 사이로 검은 돛을 단 배가 보인다. 갑판 위에서 거구의 사내가 돌아본다.)',
    '바르바로사: 허, 꼬마 모험가가 여기까지? 내 부하들을 꽤 귀찮게 했다지.',
    '바르바로사: 이 돌멩이들이 뭔지 알기나 하나? 가면 쓴 손님께선 금보다 비싸게 사 주시거든.',
    '바르바로사: 아쉽지만 비밀을 본 녀석은 바다에 묻는 게 내 규칙이라서 말이야!'
  ],
  c3_captain_done: [
    '바르바로사: 크윽... 가면 쓴 손님은... 우리 따위로는 상대가 안 돼...',
    '바르바로사: 그자는 문돌을 모으고 있어. 대륙 곳곳의 문을... 전부 열겠다고...',
    '(선장은 그 말을 남기고 쓰러졌다. 선실에는 문돌 조각이 가득한 궤짝이 남아 있다.)'
  ],
  c3_end: [
    '브람: 해냈군! 은신처에서 찾은 문돌은 전부 기사단에 넘겼네. 레오나라는 기사가 직접 받아 갔어.',
    '브람: 그런데 그 가면 쓴 손님 말이야... 선장의 장부엔 동쪽 제국 상단 인장이 찍혀 있더군.',
    '브람: 제국이 문돌을 노린다면 이건 도시 하나의 일이 아닐세. 오르반 영감도 얼굴이 하얗게 질렸어.',
    '브람: 자네 덕에 항구가 살았네. 이건 우리 항구의 감사 표시야. 사양하지 말게!',
    '— 3장 「검은 돛」 끝 —'
  ],
  // ── 4장 ──
  c4_orban: [
    '오르반: 왔군. 좋지 않은 소식이야. 어젯밤 기사단 초소가 습격당했네.',
    '오르반: 브람이 넘긴 문돌 궤짝을... 회색 가면을 쓴 놈들이 통째로 가져갔다더군.',
    '오르반: 가면 쓴 손님. 바르바로사가 말한 그자의 무리일 거야. 레오나가 자네를 찾고 있네. 어서 가 보게.',
  ],
  c4_leona: [
    '레오나: 왔구나. ...부끄럽지만 우리가 당했다. 보초 셋이 다쳤고, 궤짝은 사라졌어.',
    '레오나: 놈들은 소리 없이 왔다가 안개처럼 사라졌다. 얼굴엔 하나같이 회색 가면을 쓰고 있었고.',
    '레오나: 그래도 하나는 남겼지. 도망치던 놈이 떨어뜨린 문돌 조각이다. 아직 보랏빛이 살아 있어.',
    '레오나: 하젤의 펠릭스 교수라면 이 조각에서 뭔가 읽어 낼 수 있을 거야. 이걸 가져가 줘.',
  ],
  c4_felix: [
    '펠릭스: 오, 문돌! 그것도 막 깎아 낸 거군요. 잠깐만요... 이건... 아, 이런.',
    '펠릭스: 이 돌들은 서로를 불러요. 많이 모일수록 더 크게 울리죠. 그리고 이 울림은 단 한 곳을 향해요.',
    '펠릭스: 1장에서 당신이 봤던 고대 유적의 문. 그 문은 반쯤만 열려 있어요. 문돌을 충분히 모아 박아 넣으면... 활짝 열 수 있어요.',
    '펠릭스: 조각의 울림은 지금 북쪽을 가리켜요. 고요한 숲. 실비아가 먼저 숲으로 정찰을 나갔어요.',
    '펠릭스: 놈들이 숲에서 무언가를 준비하고 있다면, 먼저 그 숲의 가면들부터 치워야 할 거예요.',
  ],
  c4_forest_done: [
    '(쓰러진 결사원의 가면이 땅에 떨어지자, 그 안에서 보랏빛 연기가 새어 나와 흩어진다.)',
    '(가면 망령들이 날아오던 쪽, 숲의 남서쪽 깊은 곳에서 희미한 보랏빛이 깜빡인다.)',
  ],
  c4_altar: [
    '(나무 사이로 둥근 돌바닥이 나타난다. 선돌 여섯 개가 가면을 쓴 검은 비석을 둘러싸고 있다.)',
    '(비석의 가면 눈구멍에서 보랏빛이 번진다. 그 앞에 서 있던 거구의 사내가 천천히 돌아선다.)',
    '모르그: 손님의 제단에 발을 들이다니. 운이 나쁘군, 모험가.',
    '모르그: 문돌은 이미 떠났다. 보름 밤, 첫 번째 문 앞에서 손님께서 길을 여실 거다. 너는 그걸 보지 못하겠지만.',
  ],
  c4_morg_done: [
    '모르그: 크흑... 소용없다... 문은... 열린다...',
    '(모르그의 품에서 접힌 쪽지가 떨어진다. 낯선 글씨에 동쪽 제국의 붉은 인장이 찍혀 있다.)',
    '(쪽지에는 짧은 글뿐이다. 「보름 밤. 첫 번째 문. 서쪽 왕국이 눈치채기 전에.」)',
  ],
  c4_trail: [
    '(제단 둘레 진흙에 발자국이 찍혀 있다. 모르그의 것보다 작고 가볍다. 누군가 싸움을 지켜보다 동쪽으로 빠져나갔다.)',
    '(발자국은 이끼 낀 바위 사이로 이어지다 안개 속에서 두 갈래로 갈라진다.)',
  ],
  c4_fork: [
    '(오른쪽 길엔 반딧불이 한 마리 없다. 왼쪽 길로 들어서자 푸른 반딧불이가 길을 따라 하나둘 떠오른다.)',
    '(안개가 옅어지며 숲 가장자리가 보인다. 쓰러진 고목 아래 무언가 반짝인다.)',
  ],
  c4_note: [
    '(쓰러진 고목 밑 구멍에 기름 먹인 천 꾸러미가 숨겨져 있다.)',
    '(안에는 은화 몇 닢, 그리고 반쯤 탄 편지. 「…천룡위께 올림. 서쪽의 문돌은 모두 모았사옵니다. 보름 밤, 유적에서…」)',
    '(편지 끝에 그려진 문양이 모르그의 쪽지와 같다. 실비아에게 둘 다 보여 줘야겠다.)',
  ],
  c4_sylvia: [
    '실비아: 숲에서 살아 돌아왔네. 제단에 숨은 편지까지 찾아냈다고? ...둘 다 보여 줘.',
    '실비아: 이 인장... 제국 상단이 아니야. 제국 황궁 밀정이 쓰는 인장이야. 정보부 서고에서 딱 한 번 본 적 있어.',
    '실비아: 보름 밤이면 바로 오늘 밤이야. 레오나는 이미 기사들을 이끌고 유적으로 출발했어. 펠릭스도 봉인 도구를 챙겨서 따라갔고.',
    '실비아: 나도 먼저 간다. 유적에서 보자. ...늦지 마.',
  ],
  c4_ruin: [
    '(유적은 이미 보랏빛으로 들끓고 있다. 문 둘레에 문돌들이 박혀 하나씩 빛을 낸다.)',
    '가면 쓴 손님: 아아, 서쪽의 기사, 학원의 교수, 정보부의 그림자... 그리고 교역 도시의 모험가. 손님이 이렇게 많을 줄이야.',
    '레오나: 거기서 멈춰라! 서쪽 왕국 기사 레오나 발크레스트의 이름으로 명한다!',
    '가면 쓴 손님: 이름은 무겁지. 하지만 문은 이름을 묻지 않아. ...자, 열려라.',
    '(마지막 문돌이 박히는 순간, 문이 비명을 지르듯 활짝 열리고 괴물들이 쏟아져 나온다.)',
    '펠릭스: 봉인을 다시 걸게요! 시간이 필요해요, 제 쪽으로 오는 놈들을 막아 줘요!',
  ],
  c4_hold_done: [
    '펠릭스: 거의 다... 아니, 잠깐만요! 문 안쪽에서 뭔가 큰 게 올라와요!',
    '가면 쓴 손님: 첫 번째 손님을 소개하지. 문 너머에서 아주 오래 기다렸거든.',
    '(땅이 울리고, 문 안에서 보랏빛 결정을 등에 짊어진 거대한 변이체가 기어 나온다.)',
  ],
  c4_colossus_done: [
    '(거신이 무너지며 내뿜은 빛에 문돌들이 하나둘 금이 가 부서진다. 펠릭스의 봉인이 문을 다시 반쯤 닫는다.)',
    '가면 쓴 손님: ...흥미롭군. 오늘은 여기까지 하지.',
    '실비아: 놓치지 않아!',
    '(실비아의 단검이 가면 쓴 손님의 소매를 스친다. 손님은 안개처럼 흩어졌지만, 땅에 무언가가 떨어져 있다.)',
  ],
  c4_after: [
    '레오나: 다들 무사한가. ...펠릭스, 문은?',
    '펠릭스: 반쯤 닫았어요. 문돌이 다 깨져서 당분간은 아무도 못 열어요. 당분간은요.',
    '실비아: 놈이 떨어뜨린 거야. 붉은 옻칠을 한 패. 동쪽 제국 문양이 새겨져 있어.',
    '레오나: 결국 동쪽인가. 기사단은 국경을 지켜야 한다. 나는 왕궁에 보고하러 가야 해.',
    '레오나: 이 패는... 네가 가져가. 오르반 어르신이라면 무언가 알고 계실 거야. 우리 중 동쪽을 아는 사람은 그분뿐이니까.',
  ],
  c4_end: [
    '오르반: ...이 패를 어디서 났나. 아니, 대답하지 않아도 알겠군.',
    '오르반: 이건 동쪽 제국 천룡위의 패야. 20년 전 전쟁 때, 문 앞에서 똑같은 패를 단 자들을 본 적이 있네.',
    '오르반: 그때도 누군가 문을 열려 했지. 그리고 그 대가로... 아니, 그 얘긴 아직 이르군.',
    '오르반: 서쪽의 일은 끝났네. 자네가 끝냈어. 하지만 가면의 주인은 동쪽에 있어.',
    '오르반: 동쪽 성문 밖으로 큰길이 이어지네. 무협의 땅, 제국의 땅이지. 준비가 되면... 함께 가 보세.',
    '— 4장 「가면 쓴 손님」 끝 · 서쪽 이야기 끝 —'
  ],
  c5_road: [
    '(국경 관문의 붉은 문이 굳게 닫혀 있다. 성벽 위에서 창을 든 병사들이 내려다본다.)',
    '제국 수문장: 멈춰라! 서쪽에서 온 자는 관문을 지날 수 없다. 천룡위의 명이다.',
    '???: 허허, 그 명은 사흘 전에 거둬졌다네. 공문을 못 받았나?',
    '(삿갓을 쓴 늙은 도사가 나귀 등에서 내려선다. 소매에서 누런 공문을 꺼내 흔든다.)',
    '청운자: 빈도는 청운자라 하네. 이 젊은이는 빈도의 손님이야. ...문을 열어 주게.',
    '제국 수문장: ...청운 도장님이시라면. 문을 열어라!',
    '청운자: (작게) 공문은 가짜일세. 쉿. 청하성에서 다시 보세. 관아의 백리환을 조심하게.',
  ],
  c5_city: [
    '(붉은 기둥과 검은 기와가 끝없이 이어진다. 홍등 아래로 무사와 상인과 아이들이 오간다.)',
    '???: 거기, 서쪽 옷차림! 서쪽 모험가가 거신을 쓰러뜨렸다는 소문이 여기까지 왔어.',
    '연무진: 나는 청풍문 제자 연무진. 소문이 진짜인지 칼로 확인해 보고 싶은데... 받아 주겠어?',
    '연무진: 걱정 마. 대련이야. 피는 안 봐. ...아마도.',
  ],
  c5_spar_done: [
    '연무진: 크윽... 졌다! 하하, 소문 그대로군.',
    '연무진: 좋아, 이제 친구다. 그런데 그 허리춤의 붉은 패... 천룡위 패잖아. 그걸 어디서?',
    '연무진: ...가면 쓴 자가 떨어뜨렸다고? 그럼 관아에 가 봐. 청하 관아의 백리환 나리가 국경의 일을 맡고 있어.',
  ],
  c5_baek: [
    '백리환: 서쪽 모험가라. ...앉게. 그 패를 보여 주겠나.',
    '백리환: 흠. 천룡위의 패가 맞군. 하지만 이건 석 달 전 흑풍채 산적들에게 빼앗긴 호송 행렬의 것이네.',
    '백리환: 산적이 패를 팔았고, 누군가 그걸 샀겠지. 흑풍채를 치면 산 자가 누군지 알 수 있을 걸세.',
    '백리환: 관병은 국경을 지키느라 움직일 수 없어. 자네가 해 주게. 보상은 넉넉히 하지.',
    '(백리환의 미소는 끝까지 눈까지 닿지 않는다.)',
  ],
  c5_chief_wake: ['흑랑: 관아 개가 또 왔군! 흑풍채의 칼맛을 보여 주마!'],
  c5_chief_done: [
    '흑랑: 크헉... 이, 이럴 리가... 나리가... 약속을...',
    '(흑랑이 쓰러진다. 두목의 천막 안쪽에 쇠 상자가 보인다.)',
  ],
  c5_tent: [
    '(쇠 상자 안에 비단에 싼 문서 한 장. 붉은 인장이 두 개 찍혀 있다.)',
    '(하나는 천룡위의 용 인장. 다른 하나는... 청하 관아의 인장이다.)',
    '(「패는 서쪽 손님에게 넘길 것. 값은 관아가 치른다.」)',
    '(관아가 산적에게 패를 넘기게 시켰다? 청운자가 말한 "백리환을 조심하라"는 이 뜻이었을까.)',
  ],
  c5_cheong: [
    '청운자: 왔는가. 차 한 잔 하게. ...그 문서, 빈도도 짐작은 했네.',
    '청운자: 20년 전 첫 번째 문이 열렸을 때, 천룡위는 둘로 갈라졌지. 문을 닫으려는 자들과, 문 너머를 탐내는 자들.',
    '청운자: 가면 쓴 손님은 뒤쪽이야. 그리고 백리환은... 그 둘 사이에서 줄을 타는 자지.',
    '청운자: 오늘 밤, 누군가 그 문서를 되찾으러 올 걸세. 자네가 묵는 운래 객잔으로.',
    '청운자: 연무진 그 녀석을 데려가게. 청풍문 검이 밤에는 더 빛나니까.',
  ],
  c5_night_start: [
    '(객잔 지붕 위로 검은 그림자들이 미끄러진다. 홍등이 하나씩 꺼진다.)',
    '연무진: 왔다! 등 뒤는 내가 맡지!',
  ],
  c5_night_done: [
    '(마지막 자객이 쓰러지며 얼굴의 검은 천이 벗겨진다. 목덜미에 관아 포졸의 낙인이 있다.)',
    '연무진: ...관아 사람이야. 백리환이 보낸 거라고?',
  ],
  c5_end: [
    '연무진: 백리환은 오늘 새벽 청하성을 떠났대. "황도에 보고하러" 간다면서.',
    '연무진: 우리 청풍문 사부님도 석 달 전에 황도로 불려 간 뒤로 소식이 끊겼어. 우연이 아닌 것 같아.',
    '연무진: 같이 가자. 황도로 가는 길엔 무림 문파들이 버티고 있지만... 너랑이라면 뚫을 수 있을 것 같아.',
    '청운자: (멀리서) 서두르지 말게, 젊은이들. 문은 도망가지 않아. 다만 사람이 도망갈 뿐이지.',
    '— 5장 「청하성의 그림자」 끝 —',
  ],
  c6_call: [
    '청운자: 오, 둘 다 왔군. 황도로 떠나기 전에 들려줄 소식이 있네.',
    '청운자: 교역 도시 서쪽, 두 나라 사이 완충 지대에서 차원문이 잇따라 열리고 있다는군. 하룻밤 새 셋이나.',
    '연무진: 완충 지대면... 왕국도 제국도 군대를 들일 수 없는 땅이잖아요.',
    '청운자: 그래서 문제지. 서쪽 기사단도, 제국 천룡위도 "조사"를 핑계로 군사를 보냈다네. 두 군대가 한 요새에서 마주치게 생겼어.',
    '청운자: 회색바위 요새. 옛 전쟁이 끝나고 두 나라가 함께 지키기로 한 곳이지. 지금 그곳은 마른 짚단이야. 불씨 하나면 들판 전체가 타오를 걸세.',
    '연무진: 황도는 잠깐 미루자. 거기서 전쟁이 나면 사부님을 찾을 길도 막혀.',
    '청운자: 교역 도시를 지나 서쪽 큰길로 한참 가다가, 붉은 깃발과 파란 깃발이 함께 걸린 요새를 찾게.',
  ],
  c6_fort: [
    '(요새 마당 한가운데, 파란 망토의 왕국 기사들과 붉은 갑옷의 천룡위가 칼자루에 손을 얹은 채 마주 서 있다.)',
    '레오나: ...연무진? 제국 무인이 여기 왜 있지? 그리고 당신까지.',
    '연무진: 그건 내가 할 말이야, 기사단장. 완충 지대에 기사단을 끌고 온 건 왕국이 먼저잖아.',
    '레오나: 문이 열렸어. 백성을 지키는 게 기사의 일이다.',
    '연무진: 우리도 마찬가지야. 저 문에서 나온 것들이 제국 마을을 덮쳤다고.',
    '(두 사람이 동시에 당신을 돌아본다.)',
    '레오나: ...좋아. 서로를 못 믿겠으면 당신이 증인이 돼. 요새 동쪽 언덕의 첫째 문부터 막자.',
  ],
  c6_rift1_done: [
    '(문 둘레의 괴물이 모두 쓰러지자, 일렁이던 차원문이 쪼그라들며 닫힌다.)',
    '(문이 있던 자리에 무언가 박혀 있다. 붉은 용 문양이 새겨진 쇠못... 제국 천룡위의 표식이다.)',
    '(레오나에게 보여 줘야겠다.)',
  ],
  c6_quarrel: [
    '레오나: 천룡위의 쇠못? 그럼 문을 일부러 연 게 제국이라는 거야?',
    '연무진: 말도 안 돼! 누가 우리 문양을 갖다 놨겠지!',
    '레오나: 증거가 바로 여기 있는데?',
    '연무진: 유적에서 왕국 기사단 패가 나왔을 때도 그렇게 말할 거야? 그때도 왕국이 문을 열었다고?',
    '(레오나의 손이 칼자루를 꽉 쥔다. 마당의 병사들이 웅성거리며 서로를 노려본다.)',
    '실비아: (그림자 속에서 걸어 나오며) 그만들 하시죠. 진짜 싸워야 할 상대는 따로 있으니까.',
    '실비아: 쇠못도, 기사단 패도... 누군가 일부러 흘린 거예요. 두 나라가 서로를 의심하도록.',
    '실비아: 서쪽 늪가에 둘째 문이 있어요. 저는 여기서 그 "누군가"의 꼬리를 쫓을게요.',
  ],
  c6_rift2_done: [
    '(둘째 문이 닫혔다. 이번엔 문 자리에 파란 깃털 장식이 떨어져 있다. 왕국 기사단 투구의 것이다.)',
    '(그런데 진흙 위에, 군화도 기사 장화도 아닌 가벼운 발자국이 숲 쪽으로 급히 이어져 있다.)',
  ],
  c6_trail: [
    '(발자국이 끝난 빈터에 꺼진 모닥불과 찢어진 천막이 남아 있다. 누군가 서둘러 떠났다.)',
    '(천막 안, 반쯤 탄 편지가 있다.)',
    '「...두 나라의 요새 둘레에 문을 셋 열 것. 첫 문에는 제국의 쇠못을, 둘째 문에는 왕국의 깃털을. 셋째 문이 열리면 요새는 안에서부터 무너지리라.」',
    '(편지 끝에는 가면 문양이 그려져 있고, 귀퉁이에는 익숙한 인장이 찍혀 있다. 청하 관아의 인장... 백리환?)',
  ],
  c6_sylvia: [
    '실비아: 가면 결사... 그리고 백리환의 인장. 역시 그랬군요.',
    '실비아: 백리환은 제국 관리지만, 제가 쫓던 "서쪽 손님"과 몇 달째 편지를 주고받았어요. 지금은 청하성에서도 황도에서도 행방이 묘연하고요.',
    '실비아: 이 편지면 레오나와 연무진을 진정시킬 수 있어요. 하지만 셋째 문이 먼저예요. 요새 북쪽 바위 언덕. 그게 열리면 요새가 무너진대요.',
    '실비아: 서두르세요. ...저는 백리환을 쫓을게요. 오랜만에 재미있는 상대네요.',
  ],
  c6_rift3_done: [
    '(셋째 문을 지키던 괴물이 쓰러지는 순간, 발밑의 땅이 크게 울린다.)',
    '(문이 닫히지 않는다! 오히려 보랏빛 금이 땅을 타고 요새 쪽으로 번져 간다.)',
    '연무진: (멀리서 외치는 소리) 요새로! 문 셋이 땅속에서 이어졌어. 요새 한가운데가 열리고 있어!',
  ],
  c6_siege_done: [
    '레오나: 기사단, 천룡위와 함께 성문을 막아라! 지금은 누가 어느 나라 사람인지 따질 때가 아니야!',
    '연무진: 처음으로 마음이 맞네, 기사단장!',
    '(그 순간 요새 마당 바닥이 갈라지며, 거대한 무언가가 결정을 비늘처럼 두른 채 기어오른다.)',
  ],
  c6_boss_done: [
    '(거대 변이체 그롬이 무너지며 보랏빛 결정이 사방으로 흩어진다. 마당의 균열이 천천히 닫힌다.)',
    '레오나: ...천룡위가 내 등을 맡아 줄 줄은 몰랐어.',
    '연무진: 기사단이 우리 앞에 방패를 내밀 줄도 몰랐지.',
  ],
  c6_end: [
    '연무진: 실비아가 남긴 편지 봤어. 가면 결사, 그리고 백리환. 우리가 칼을 겨눴으면 딱 그자들이 바라는 대로 됐겠지.',
    '레오나: 왕국엔 내가 직접 보고하겠어. 쇠못 얘기는 빼고.',
    '연무진: 제국에도 깃털 얘기는 안 할게. ...대신 하나만 약속해. 다음에 문이 열리면, 칼을 뽑기 전에 서로를 먼저 부르기로.',
    '레오나: (작게 웃으며) 기사의 맹세로.',
    '(그때, 멀리 대륙 한가운데 하늘이 잠깐 보랏빛으로 물든다. 교역 도시 북쪽, 아주 오래된 유적이 잠든 쪽이다.)',
    '청운자: (바람에 실려 온 목소리) 불씨는 껐네. 하지만 아궁이는 아직 저 한가운데 남아 있지.',
    '— 6장 「국경의 불씨」 끝 —',
  ],
  c7_call: [
    '오르반: (북쪽 하늘을 올려다보며) 자네도 봤나. 어젯밤 고원 위가 보랏빛으로 물들었지.',
    '오르반: 저 너머엔 「태초의 문」이 있네. 이 대륙의 모든 차원문이 거기서 갈라져 나왔다는 이야기가 있지. 20년 전에 닫힌 줄로만 알았는데.',
    '오르반: ...사실 그때 그 문을 닫은 사람들 틈에 나도 있었네. 다들 쉬쉬하고 살았지만.',
    '오르반: 레오나와 연무진이 벌써 두 나라 병사를 이끌고 고원 남쪽에 진을 쳤다더군. 이번엔 나도 가겠네. 늙은 다리라도 길은 기억하니까.',
  ],
  c7_camp: [
    '레오나: 왔구나. 문 둘레 봉인 기둥 셋 중 둘이 벌써 꺼져 가. 누군가 일부러 깨뜨리고 있어.',
    '연무진: 기둥마다 괴물이 들끓어. 서쪽부터 치우자. 기사단은 길을 막고, 천룡위는 옆을 받친다.',
    '오르반: 기둥에 손을 대면 아직 남은 힘이 느껴질 걸세. 괴물만 걷어 내면 다시 빛이 들어올 게야.',
  ],
  c7_seal1_done: [
    '(서쪽 기둥의 룬에 푸른빛이 다시 들어온다. 하늘로 가느다란 빛기둥이 솟는다.)',
    '오르반: 좋아, 하나는 버텼네. 동쪽으로!',
  ],
  c7_seal2_done: [
    '(동쪽 기둥이 되살아난다. 그런데 기둥 밑동에서 깨진 돌조각 하나가 떨어진다. 회색 가면의 문양이 새겨져 있다.)',
    '연무진: 이건... 가면 결사의 표식이야. 실비아라면 뭔가 알 거야. 야영지에 있어.',
  ],
  c7_mask: [
    '실비아: (돌조각을 뒤집어 보더니 표정이 굳는다) 이 문양, 백리환 관아에서도 봤어. 제국 쪽 공문서 봉인에.',
    '실비아: 가면 결사는 한 나라 편이 아니야. 왕국 귀족에도, 제국 관리에도 손이 닿아 있어. 두 나라가 싸우든 말든, 이들이 원하는 건 하나 — 이 문을 완전히 여는 거야.',
    '실비아: 북쪽 기둥에 결사원들이 모여 있대. 거기가 마지막이야. 조심해, 가면 쓴 손님이 직접 왔을지도 몰라.',
  ],
  c7_seal3_done: [
    '(북쪽 기둥에도 빛이 돌아온다. 세 줄기 빛기둥이 문 위에서 하나로 모인다.)',
    '오르반: 됐어... 이제 문 앞에서 마지막 봉인만 다시 걸면 되네. 같이 가세.',
  ],
  c7_gate: [
    '(문 앞, 무너진 돌바닥 한가운데에 회색 가면을 쓴 이가 서 있다.)',
    '가면 쓴 손님: 늦었네, 모험가. 기둥 셋은 다시 켰지만... 그 빛이 어디로 모이는지는 생각해 봤나?',
    '가면 쓴 손님: 봉인의 힘은 곧 문의 힘이지. 고마워. 덕분에 마지막 열쇠가 채워졌어.',
    '오르반: 이 녀석...! 20년 전에도 네가 있었지. 그때 그 목소리...!',
    '가면 쓴 손님: 기억해 주다니 영광이군, 오르반. 이번엔 막을 사람이 모자라 보이는데.',
    '(가면 쓴 손님이 손을 들자 세 빛기둥이 문 속으로 빨려 들고, 문이 천둥 같은 소리를 내며 열린다.)',
  ],
  c7_horde_done: [
    '레오나: 앞줄은 버텼어! 그런데 문이... 더 커지고 있어!',
    '연무진: 뭔가 온다. 땅이 울려!',
    '(문 너머에서 거대한 그림자가 몸을 비틀며 기어 나온다. 수많은 눈이 한꺼번에 당신을 향한다.)',
  ],
  c7_boss_done: [
    '(탐식자가 비명을 지르며 문 쪽으로 무너진다. 그런데 쓰러지면서 마지막 촉수 하나가 당신의 발목을 휘감는다.)',
    '오르반: 안 돼!',
    '(오르반이 몸을 날려 촉수를 베어 내고, 당신을 밖으로 밀쳐 낸다. 그 대신 오르반이 문 쪽으로 끌려간다.)',
    '오르반: 자네는... 이쪽에 남게. 길은 내가 먼저 봐 두지.',
    '(오르반의 모습이 보랏빛 너머로 사라진다. 그 순간 문 너머로 낯선 풍경이 비친다 — 하늘을 찌르는 탑들, 밤하늘을 가르는 분홍빛과 푸른빛의 선들.)',
    '(그리고 문이 굉음과 함께 닫힌다. 빛기둥도, 가면 쓴 손님도 사라지고 없다.)',
  ],
  c7_end: [
    '레오나: ...오르반은 끌려간 거야. 죽은 게 아니야. 문 너머에서 빛나던 그 도시, 너도 봤지?',
    '연무진: 사부님이 사라졌던 날에도 하늘이 저런 색이었어. 어쩌면 그 너머에... 다들 있는 걸지도 몰라.',
    '실비아: 가면 쓴 손님도 사라졌어. 하지만 결사는 남아 있어. 두 나라 안에서, 다음 기회를 기다리면서.',
    '레오나: 그럼 우린 문을 여는 법을 찾아야겠지. 이번엔 우리 손으로, 우리가 정한 때에.',
    '연무진: 동서남북 어딘가에 변이 결정이 잠들어 있다고 청운자가 그랬어. 넷을 모으면 문을 다룰 수 있다고.',
    '레오나: 기사의 맹세로. ...같이 가 줄 거지?',
    '— 7장 「닫히지 않는 문」 끝 · 시즌 1 「이계연」 끝 —',
  ],
  orban_gone: ['(오르반이 늘 앉아 있던 자리에는 낡은 지팡이와 식은 찻잔만 남아 있다.)'],
  yeon_idle: ['연무진: 칼은 매일 닦아야 녹이 안 슬어. 마음도 마찬가지고. ...사부님 말씀이야.'],
  baek_idle: ['백리환: 바쁘네. 용건이 있으면 짧게 하게.'],
  cheong_idle: ['청운자: 차가 식기 전에 마시게. 세상일은 찻잔 속 찻잎처럼 가라앉기 마련이지.'],
  masked_idle: ['가면 쓴 손님: ...(가면 너머의 눈이 당신을 지그시 바라볼 뿐, 아무 말도 하지 않는다.)'],
  bram_idle: ['브람: 항구는 이제 조용하네. 그래도 밤바다는 늘 조심하게.'],
  gordon_idle: ['고든: 그물은 새로 짰어. 다음엔 고기 잡는 법이라도 알려 줄까?'],
  felix_idle: ['펠릭스: 선돌, 봉인, 차원문... 전부 하나로 이어져 있어요. 연구할 게 산더미군요!'],
  sylvia_idle: ['실비아: 정보부엔 보고하지 않을 거야. 이번만큼은 네 편이 되어 줄게.'],
  orban_idle: ['오르반: 무리하지 말게. 다치면 광장의 샘에서 쉬어 가도 돼.'],
  leona_idle: ['레오나: 기사는 맹세를 저버리지 않는다. ...너도 몸조심해.'],
  merchant: ['상인: 어서 오세요! 처음 오신 모험가께는 회복약을 공짜로 드려요. (회복약 3개를 받았다)']
}

export type EnemyKind = 'wolf' | 'mutant' | 'boss' | 'skeleton' | 'skknight' | 'yeti' | 'guardian' | 'smuggler' | 'corsair' | 'captain' | 'cultist' | 'wraith' | 'morg' | 'colossus' | 'duelist' | 'bandit' | 'banditchief' | 'assassin'
  | 'drake' | 'fiend' | 'skullghost' | 'skmage' | 'skrogue' | 'sporeking' | 'golem' | 'fox' | 'bison' | 'snowyeti'
  | 'orcbrute' | 'squid' | 'spikeblob' | 'toadman' | 'bat' | 'mushbrute' | 'phantom' | 'behemoth'
  | 'darkknight' | 'greatknight' | 'berserker' | 'crossbowman' | 'raider' | 'warlock' | 'devourer' | 'tendril'
export const BOSS_KINDS: EnemyKind[] = ['boss', 'guardian', 'captain', 'morg', 'colossus', 'banditchief', 'behemoth', 'devourer']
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
  boss: { kind: 'boss', name: '철갑 짐승', hp: 3200, atk: 38, speed: 5, range: 4.5, xp: 500, scale: 3.2 },
  // ── 2장 ──
  skeleton: { kind: 'skeleton', name: '무덤 해골', hp: 460, atk: 40, speed: 4.2, range: 2.4, xp: 120, scale: 1 },
  skknight: { kind: 'skknight', name: '해골 기사', hp: 800, atk: 52, speed: 4.4, range: 2.9, xp: 210, scale: 1.15 },
  yeti: { kind: 'yeti', name: '변이 설인', hp: 1100, atk: 60, speed: 5.2, range: 3.2, xp: 280, scale: 1.5 },
  guardian: { kind: 'guardian', name: '고대 용 유적의 수호자', hp: 6500, atk: 72, speed: 5.5, range: 5, xp: 1600, scale: 3 },
  // ── 3장 ──
  smuggler: { kind: 'smuggler', name: '검은 돛 밀수꾼', hp: 1300, atk: 70, speed: 5, range: 2.6, xp: 340, scale: 1 },
  corsair: { kind: 'corsair', name: '검은 돛 해적', hp: 1100, atk: 76, speed: 5.6, range: 2.6, xp: 360, scale: 1 },
  captain: { kind: 'captain', name: '검은 돛 선장 바르바로사', hp: 11000, atk: 90, speed: 5.2, range: 3.4, xp: 3000, scale: 1.6 },
  // ── 4장 ──
  cultist: { kind: 'cultist', name: '회색 가면 결사원', hp: 1600, atk: 84, speed: 5.1, range: 2.6, xp: 430, scale: 1 },
  wraith: { kind: 'wraith', name: '가면 망령', hp: 1300, atk: 88, speed: 5.6, range: 3, xp: 440, scale: 1.1 },
  morg: { kind: 'morg', name: '가면 결사 부단장 모르그', hp: 13000, atk: 100, speed: 5.4, range: 3.4, xp: 3800, scale: 1.45 },
  colossus: { kind: 'colossus', name: '변이 거신', hp: 22000, atk: 112, speed: 4.6, range: 6.5, xp: 6500, scale: 3 },
  behemoth: { kind: 'behemoth', name: '요새를 삼키는 자 그롬', hp: 46000, atk: 150, speed: 5.2, range: 6, xp: 12000, scale: 2.8 },
  // ── 5장 ──
  duelist: { kind: 'duelist', name: '청풍문 연무진 (대련)', hp: 5200, atk: 55, speed: 6.2, range: 2.6, xp: 900, scale: 1 },
  bandit: { kind: 'bandit', name: '흑풍채 산적', hp: 2100, atk: 96, speed: 5.4, range: 2.6, xp: 560, scale: 1 },
  banditchief: { kind: 'banditchief', name: '흑풍채 두목 흑랑', hp: 17000, atk: 116, speed: 5.4, range: 3.4, xp: 5200, scale: 1.5 },
  assassin: { kind: 'assassin', name: '검은 자객', hp: 1900, atk: 108, speed: 6.6, range: 2.4, xp: 600, scale: 1 },
  // ── 대륙 곳곳의 야생 몬스터 ──
  fox: { kind: 'fox', name: '붉은 여우', hp: 90, atk: 11, speed: 7, range: 1.9, xp: 22, scale: 0.9 },
  bison: { kind: 'bison', name: '광야 들소', hp: 300, atk: 24, speed: 5.8, range: 2.8, xp: 70, scale: 1.3 },
  skrogue: { kind: 'skrogue', name: '해골 도적', hp: 520, atk: 46, speed: 5.8, range: 2.3, xp: 140, scale: 1 },
  skmage: { kind: 'skmage', name: '해골 주술사', hp: 480, atk: 52, speed: 4, range: 3.2, xp: 150, scale: 1 },
  skullghost: { kind: 'skullghost', name: '늪지 해골령', hp: 950, atk: 70, speed: 5.6, range: 2.8, xp: 320, scale: 1.1 },
  snowyeti: { kind: 'snowyeti', name: '서리 아귀', hp: 1250, atk: 66, speed: 5, range: 3, xp: 300, scale: 1.4 },
  sporeking: { kind: 'sporeking', name: '독버섯 군주', hp: 1750, atk: 78, speed: 4.6, range: 3, xp: 450, scale: 1.2 },
  fiend: { kind: 'fiend', name: '황무지 악귀', hp: 1450, atk: 84, speed: 5.6, range: 2.8, xp: 410, scale: 1.15 },
  golem: { kind: 'golem', name: '바위 골렘', hp: 2300, atk: 88, speed: 4, range: 3.4, xp: 520, scale: 1.5 },
  drake: { kind: 'drake', name: '산맥 비룡', hp: 1600, atk: 90, speed: 6.2, range: 3.2, xp: 460, scale: 1.3 },
  orcbrute: { kind: 'orcbrute', name: '들판 먹깨비', hp: 900, atk: 60, speed: 5.2, range: 2.6, xp: 230, scale: 1.2 },
  squid: { kind: 'squid', name: '그늘 박쥐마', hp: 700, atk: 50, speed: 5, range: 2.8, xp: 190, scale: 1.1 },
  spikeblob: { kind: 'spikeblob', name: '가시 독액', hp: 380, atk: 34, speed: 4.4, range: 2.2, xp: 95, scale: 1 },
  toadman: { kind: 'toadman', name: '늪 두꺼비 전사', hp: 820, atk: 58, speed: 5, range: 2.6, xp: 210, scale: 1.1 },
  bat: { kind: 'bat', name: '독침 날벌레', hp: 420, atk: 40, speed: 7, range: 2.2, xp: 110, scale: 0.9 },
  mushbrute: { kind: 'mushbrute', name: '포자 먹보', hp: 1100, atk: 64, speed: 4.2, range: 2.8, xp: 260, scale: 1.25 },
  phantom: { kind: 'phantom', name: '떠도는 원혼', hp: 760, atk: 62, speed: 5.8, range: 2.6, xp: 220, scale: 1.05 },
  // ── RPG 사람형 적 ──
  darkknight: { kind: 'darkknight', name: '타락한 기사', hp: 1500, atk: 74, speed: 4.6, range: 2.8, xp: 380, scale: 1.08 },
  greatknight: { kind: 'greatknight', name: '흑철 대검사', hp: 2600, atk: 96, speed: 4.4, range: 3.4, xp: 620, scale: 1.2 },
  berserker: { kind: 'berserker', name: '북방 광전사', hp: 1300, atk: 82, speed: 5.8, range: 3, xp: 360, scale: 1.12 },
  crossbowman: { kind: 'crossbowman', name: '산적 석궁수', hp: 640, atk: 48, speed: 5, range: 15, xp: 170, scale: 1 },
  raider: { kind: 'raider', name: '오크 약탈자', hp: 980, atk: 62, speed: 5.4, range: 2.6, xp: 240, scale: 1.18 },
  warlock: { kind: 'warlock', name: '어둠 사교 술사', hp: 820, atk: 66, speed: 4.4, range: 14, xp: 260, scale: 1.02 },
  // ── 7장 ──
  devourer: { kind: 'devourer', name: '문을 지키는 탐식자', hp: 72000, atk: 170, speed: 3.4, range: 9, xp: 20000, scale: 3.4 },
  tendril: { kind: 'tendril', name: '탐식자의 촉수', hp: 2400, atk: 90, speed: 0, range: 5.5, xp: 300, scale: 1.8 },
}
/** 변종·정예 이름에 쓰는 짧은 이름 */
export const ENEMY_SHORT: Partial<Record<EnemyKind, string>> = {
  wolf: '늑대', fox: '여우', bison: '들소', mutant: '변이체', skeleton: '해골', skrogue: '해골 도적', skmage: '해골 주술사', skknight: '해골 기사',
  yeti: '설인', snowyeti: '서리 아귀', skullghost: '해골령', sporeking: '버섯 군주', fiend: '악귀', golem: '골렘', drake: '비룡',
  smuggler: '밀수꾼', corsair: '해적', cultist: '가면 결사원', wraith: '망령', bandit: '산적', assassin: '자객', colossus: '거신',
  orcbrute: '먹깨비', squid: '박쥐마', spikeblob: '가시 독액', toadman: '두꺼비 전사', bat: '날벌레', mushbrute: '포자 먹보', phantom: '원혼',
  darkknight: '타락 기사', greatknight: '대검사', berserker: '광전사', crossbowman: '석궁수', raider: '약탈자', warlock: '사교 술사',
}
/** 이름표에 보이는 기본 레벨 (필드 몬스터는 지역 레벨을 따라요) */
export const ENEMY_LV: Record<EnemyKind, number> = {
  wolf: 3, fox: 2, mutant: 5, bison: 4, boss: 8, skeleton: 11, skrogue: 11, skmage: 12, skknight: 13, yeti: 14, guardian: 15,
  smuggler: 16, corsair: 17, captain: 19, skullghost: 17, snowyeti: 16, cultist: 20, wraith: 21, morg: 23, colossus: 24, behemoth: 30,
  sporeking: 20, fiend: 22, golem: 23, drake: 24, duelist: 25, bandit: 25, banditchief: 27, assassin: 26,
  orcbrute: 12, squid: 10, spikeblob: 6, toadman: 12, bat: 7, mushbrute: 14, phantom: 15,
  darkknight: 18, greatknight: 24, berserker: 16, crossbowman: 9, raider: 11, warlock: 15, devourer: 36, tendril: 34,
}

// 레벨별 누적 경험치 (1장은 Lv 6~8, 2장은 Lv 12~14, 3장은 Lv 17~19, 4장은 Lv 21~23, 5장은 Lv 25~27 정도에서 끝나요)
export const XP_TABLE = [0, 60, 150, 280, 450, 680, 960, 1300, 1700, 2200, 2800, 3500, 4300, 5200, 6200, 7400, 8800, 10400, 12200, 14200, 16500, 19000, 21800, 24900, 28300, 32000, 36000, 40500, 45500, 51000]
export const MAX_LEVEL = 30
export const JOB_ORDER: JobId[] = ['warrior', 'mage', 'archer', 'swordsman', 'taoist', 'monk']
