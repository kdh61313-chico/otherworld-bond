// 전직: 1차 전직 (레벨 15, 직업마다 판타지 1 · 무협 1) → 2차 혼합 전직 (레벨 35, 반대 계열의 힘을 섞어요)
import type { JobId } from './data'
import { registerAdvBranches, type Branch, type Mods } from './progress'

export type AdvCore =
  | 'oath' | 'lastStand' | 'fusion' | 'cycle' | 'spiritWolf' | 'focusShot' | 'absorb' | 'judgment' | 'meditate'
  // 2차 혼합 전직의 고유 능력
  | 'qiBlade' | 'dawnGuard' | 'runeArmor' | 'ironGeneral' | 'qiCast' | 'heavenBolt' | 'runeWuxing' | 'starWuxing'
  | 'flyingDagger' | 'windHunter' | 'manaArrow' | 'starArrow' | 'arcaneBlade' | 'redLotus' | 'elemSword' | 'holySword'
  | 'elixir' | 'whiteLotus' | 'holyThunder' | 'heavenCall' | 'qiMonk' | 'ironMonk' | 'runeFist' | 'dragonFist'
  // 기본 스킬 트리와 같은 이름의 핵심 능력 (플레이어가 그대로 알아들어요)
  | 'dodgeCounter' | 'cleaveAll' | 'twin' | 'chain' | 'echo'

export const ADV_CORE_DESC: Record<AdvCore, string> = {
  oath: '받는 피해가 15% 줄고, 받은 피해만큼 궁극기 게이지가 차요',
  lastStand: '쓰러질 피해를 받으면 한 번 체력 1로 버티고 3초간 공격력이 50% 늘어요 (60초마다)',
  fusion: '서로 다른 스킬을 3초 안에 이어 쓰면 대상 자리에 원소 융합 폭발이 터져요',
  cycle: '스킬을 1 → 2 → 3 순서로 쓰면 3번째 스킬 뒤 모든 대기시간이 사라져요',
  spiritWolf: '영혼 늑대가 곁에서 가까운 적을 1.4초마다 물어뜯어요',
  focusShot: '1.5초 동안 공격하지 않으면 다음 기본 공격이 3배 피해로 관통해요',
  absorb: '회피에 성공하면 마력·기가 15 차고 다음 스킬 피해가 50% 늘어요',
  judgment: '체력이 가득 찬 상태에서 회복하면 넘친 만큼 주변 적에게 신성 피해를 줘요',
  meditate: '2초 동안 가만히 있으면 기가 모여 다음 공격이 주변 모든 적을 쳐요',
  qiBlade: '기본 공격 마지막 타에 검기가 앞으로 날아가요',
  dawnGuard: '체력이 절반 아래로 떨어지면 5초간 방어막이 생겨 피해를 60% 막아요 (45초마다)',
  runeArmor: '마법(원거리) 공격 피해를 30% 덜 받아요',
  ironGeneral: '돌진·이동 스킬이 지나간 자리에 마법 충격파가 터져요',
  qiCast: '스킬을 쓸 때 기를 조금 써서 대기시간이 25% 짧아져요',
  heavenBolt: '치명타가 터지면 하늘에서 벼락이 함께 떨어져요',
  runeWuxing: '스킬 피해가 20% 늘고, 스킬마다 룬 문양이 터져 주변을 쳐요',
  starWuxing: '밤에는 모든 피해가 20%, 낮에는 체력 회복이 50% 늘어요',
  flyingDagger: '기본 공격마다 비도 하나가 함께 날아가요',
  windHunter: '구르는 동안 앞쪽 적에게 화살 세 발을 쏴요',
  manaArrow: '기본 공격 화살이 맞은 자리에서 마력 폭발을 일으켜요',
  starArrow: '사거리가 30% 늘고, 멀리 있는 적일수록 피해가 최대 40% 늘어요',
  arcaneBlade: '스킬을 쓰면 다음 기본 공격 세 번이 마력을 둘러 피해가 40% 늘어요',
  redLotus: '기본 공격이 적을 불태워 3초간 피해를 줘요',
  elemSword: '검기 스킬이 불·얼음·번개 중 하나를 둘러 추가 피해를 줘요',
  holySword: '적을 쓰러뜨리면 체력을 8% 회복해요',
  elixir: '회복약 효과가 두 배가 되고 마시면 5초간 공격력이 30% 늘어요',
  whiteLotus: '주변에 결계가 있어 받는 피해가 20% 줄고, 결계 안에서 체력이 천천히 차요',
  holyThunder: '벼락 스킬이 적중하면 체력을 조금 회복해요',
  heavenCall: '궁극기를 쓰면 하늘의 사자가 내려와 10초간 함께 싸워요',
  qiMonk: '기본 공격 속도가 20% 빨라지고, 연타 다섯 번마다 내공 폭발이 터져요',
  ironMonk: '받는 피해가 20% 줄고, 맞을 때마다 기가 차요',
  runeFist: '주먹에 룬이 새겨져 마지막 타가 폭발해요',
  dragonFist: '궁극기와 마지막 타에 용의 기운이 실려 앞으로 용의 형상이 날아가요',
  dodgeCounter: '회피에 성공하면 곧바로 발도 반격을 해요',
  cleaveAll: '기본 공격 마지막 타가 주변 모든 적을 쳐요',
  twin: '투사체 스킬이 한 발 더 나가요',
  chain: '원거리 기본 공격이 가까운 적 하나에게 한 번 더 튀어요',
  echo: '스킬을 쓰면 20% 확률로 대기시간 없이 한 번 더 쓸 수 있어요',
}

export interface Adv1 { id: string; job: JobId; name: string; line: '판타지' | '무협'; desc: string; ult: string; color: number; branches: Branch[] }
export interface Adv2 { id: string; from: string; name: string; desc: string; core: AdvCore; mods: Mods; ult: string; color: number; branch: Branch }

type B = [string, string, [string, string, Mods][], string, AdvCore]
function branches(pre: string, list: B[]): Branch[] {
  return list.map(([name, desc, nodes, coreName, core], bi) => {
    const id = `${pre}${bi}`
    const all = [...nodes.map(([n, d, m]) => ({ n, d, m })), { n: coreName, d: ADV_CORE_DESC[core], m: { advCore: core } as Mods }]
    return { id, name, desc, nodes: all.map((x, i) => ({ id: `${id}.${i}`, name: x.n, desc: x.d, mods: x.m, req: i ? `${id}.${i - 1}` : undefined })) }
  })
}
// 짧게 쓰는 노드 효과
const A = (n: number) => ['공격력 +' + n + '%', { atk: n }] as const
const H = (n: number) => ['최대 체력 +' + n + '%', { hp: n }] as const
const D = (n: number) => ['방어력 +' + n + '%', { def: n }] as const
const C = (n: number) => ['치명타 +' + n + '%', { crit: n }] as const
const S = (n: number) => ['공격 속도 +' + n + '%', { aspd: n }] as const
const K = (n: number) => ['스킬 피해 +' + n + '%', { skillDmg: n }] as const
const R = (n: number) => ['스킬 대기시간 -' + n + '%', { cdr: n }] as const
const U = (n: number) => ['궁극기 게이지 +' + n + '%', { ultGain: n }] as const
const P = (n: number) => ['마력·기 +' + n + '%', { mp: n }] as const
const G = (n: number) => ['회복 +' + n + '%', { regen: n }] as const
const M = (n: number) => ['이동 속도 +' + n + '%', { move: n }] as const
const V = (n: number) => ['회피 대기시간 -' + n + '%', { dodgeCd: n }] as const
const T = (n: number) => ['치유 +' + n + '%', { heal: n }] as const
const nd = (name: string, e: readonly [string, Mods]): [string, string, Mods] => [name, e[0], e[1]]

export const ADV1: Adv1[] = [
  { id: 'paladin', job: 'warrior', name: '성기사', line: '판타지', desc: '방패와 신성력으로 버티며 동료를 지키는 기사', ult: '심판의 빛', color: 0xffe9a0, branches: branches('pal', [
    ['수호', '단단히 버티는 길', [nd('방패벽', D(10)), nd('굳건함', H(8)), nd('철벽', D(10)), nd('축복받은 몸', H(8))], '서약', 'oath'],
    ['신성', '빛으로 태우는 길', [nd('빛의 검', K(10)), nd('성스러운 분노', A(6)), nd('정화', K(10)), nd('광휘', C(5))], '심판', 'judgment'],
    ['돌격', '앞장서 부수는 길', [nd('돌진 훈련', M(6)), nd('충격', A(6)), nd('기세', S(6)), nd('선봉', A(6))], '불굴의 기사', 'lastStand'],
    ['서약', '맹세로 강해지는 길', [nd('맹세', U(20)), nd('기도', G(20)), nd('순례', R(8)), nd('헌신', P(12))], '가호', 'oath'],
  ]) },
  { id: 'ironblood', job: 'warrior', name: '철혈무사', line: '무협', desc: '중갑을 두르고 돌격하며 피를 끓이는 무사', ult: '철혈만리', color: 0xd04a3a, branches: branches('irn', [
    ['철벽', '꺾이지 않는 몸', [nd('철갑', D(12)), nd('금강', H(10)), nd('호체', D(8)), nd('강골', H(8))], '불사신', 'lastStand'],
    ['돌파', '적진을 가르는 돌격', [nd('돌진', M(6)), nd('파진', A(8)), nd('질주', V(15)), nd('충차', A(6))], '피의 돌격', 'lastStand'],
    ['혈기', '피가 끓을수록 강해지는 길', [nd('혈맥', A(6)), nd('투혼', S(8)), nd('광기', C(5)), nd('혈전', A(6))], '혈기', 'lastStand'],
    ['군진', '진을 짜고 버티는 길', [nd('진형', D(8)), nd('호령', U(20)), nd('군율', R(8)), nd('장수의 기백', H(8))], '군신', 'oath'],
  ]) },
  { id: 'elementalist', job: 'mage', name: '원소술사', line: '판타지', desc: '불·얼음·번개를 자유롭게 다루는 마법사', ult: '원소 폭풍', color: 0xff8a4a, branches: branches('elm', [
    ['화염', '태우는 길', [nd('불씨', K(10)), nd('화상', A(6)), nd('폭염', C(5)), nd('잿더미', K(10))], '화염 융합', 'fusion'],
    ['빙결', '묶는 길', [nd('서리', D(10)), nd('얼음 갑옷', H(8)), nd('혹한', R(8)), nd('영구 동토', P(12))], '빙결 융합', 'fusion'],
    ['뇌전', '꿰뚫는 길', [nd('정전기', S(8)), nd('감전', C(5)), nd('낙뢰', U(25)), nd('번개 걸음', M(6))], '뇌전 융합', 'fusion'],
    ['원소 융합', '섞어 터뜨리는 길', [nd('공명', K(12)), nd('조율', R(10)), nd('증폭', A(6)), nd('흐름', G(20))], '원소 융합', 'fusion'],
  ]) },
  { id: 'wuxingmage', job: 'mage', name: '오행술사', line: '무협', desc: '목화토금수 오행의 상생과 상극을 쓰는 술사', ult: '오행대진', color: 0x7fe0a0, branches: branches('wxg', [
    ['상생', '서로 살리는 흐름', [nd('목생화', K(10)), nd('화생토', H(8)), nd('토생금', D(10)), nd('금생수', P(12))], '상생의 고리', 'cycle'],
    ['상극', '서로 누르는 힘', [nd('수극화', A(6)), nd('화극금', C(5)), nd('금극목', K(10)), nd('목극토', A(6))], '상극의 칼날', 'fusion'],
    ['순환', '끊임없이 도는 길', [nd('운기', R(8)), nd('주천', G(25)), nd('회전', R(8)), nd('윤회', U(25))], '순환', 'cycle'],
    ['진기', '참된 기를 모으는 길', [nd('단전', P(15)), nd('축기', K(10)), nd('응기', D(8)), nd('발기', A(6))], '진기 폭발', 'meditate'],
  ]) },
  { id: 'ranger', job: 'archer', name: '레인저', line: '판타지', desc: '덫과 야수 동료와 함께 숲을 누비는 사냥꾼', ult: '야수의 질주', color: 0x9ad07a, branches: branches('rng', [
    ['덫', '길목을 지키는 길', [nd('올가미', R(10)), nd('가시 덫', K(10)), nd('위장', V(15)), nd('함정 장인', R(8))], '덫의 왕', 'focusShot'],
    ['야수 동료', '늑대와 함께', [nd('부름', H(8)), nd('유대', A(6)), nd('무리', S(6)), nd('사냥 본능', C(5))], '영혼 늑대', 'spiritWolf'],
    ['속사', '쉴 새 없이', [nd('빠른 시위', S(8)), nd('연사', S(6)), nd('바람결', M(6)), nd('화살비', U(20))], '폭풍 화살', 'spiritWolf'],
    ['생존', '숲에서 살아남기', [nd('야영', G(25)), nd('짐승 가죽', D(10)), nd('끈기', H(10)), nd('약초학', T(20))], '숲의 수호자', 'spiritWolf'],
  ]) },
  { id: 'divinebow', job: 'archer', name: '신궁', line: '무협', desc: '기를 담은 화살 한 발로 산을 꿰뚫는 궁수', ult: '파천일시', color: 0x9fe8ff, branches: branches('dbw', [
    ['일격', '한 발에 모든 것을', [nd('정조준', C(6)), nd('만궁', A(8)), nd('급소', C(5)), nd('관통', K(12))], '일격필살', 'focusShot'],
    ['기탄', '기를 화살에 담아', [nd('응기', P(12)), nd('기전', K(10)), nd('폭기', A(6)), nd('기류', R(8))], '기탄', 'focusShot'],
    ['연사', '빠르게 퍼붓기', [nd('쾌사', S(8)), nd('연환시', S(6)), nd('바람 읽기', A(6)), nd('비시', U(20))], '천시연환', 'focusShot'],
    ['은신', '보이지 않는 궁수', [nd('은형', V(20)), nd('경공', M(6)), nd('잠행', C(5)), nd('그림자', D(8))], '무영시', 'absorb'],
  ]) },
  { id: 'spellblade', job: 'swordsman', name: '마검사', line: '판타지', desc: '칼날에 마력을 둘러 베는 검사', ult: '마력 해방', color: 0xb08aff, branches: branches('spb', [
    ['마력 부여', '칼에 마력을', [nd('룬 새기기', K(10)), nd('마력 칼날', A(6)), nd('충전', P(12)), nd('과충전', K(10))], '마력 칼날', 'absorb'],
    ['검무', '춤추듯 베기', [nd('스텝', M(6)), nd('회전 베기', S(8)), nd('연무', S(6)), nd('잔상', V(15))], '검무', 'absorb'],
    ['결계 베기', '마법을 가르는 칼', [nd('마법 감각', D(10)), nd('결계 파괴', C(5)), nd('반마', H(8)), nd('마력 차단', D(8))], '흡수', 'absorb'],
    ['흡수', '빼앗아 쓰는 길', [nd('흡마', G(20)), nd('역류', U(20)), nd('되받기', A(6)), nd('반사', R(8))], '마력 흡수', 'absorb'],
  ]) },
  { id: 'swordsaint', job: 'swordsman', name: '검성', line: '무협', desc: '검기로 넓은 범위를 베는 검의 성인', ult: '만검귀종', color: 0x9fd8ff, branches: branches('sst', [
    ['검기', '기를 칼에 실어', [nd('검기 발현', K(10)), nd('검풍', A(6)), nd('검강', K(10)), nd('검세', C(5))], '검기 폭풍', 'absorb'],
    ['발도', '한순간의 칼', [nd('발검', A(6)), nd('일섬', C(6)), nd('무념', A(6)), nd('찰나', V(20))], '발도', 'absorb'],
    ['검막', '칼로 막는 길', [nd('검막', D(10)), nd('호신강기', H(10)), nd('철벽검', D(8)), nd('회류', G(20))], '검막 반격', 'absorb'],
    ['만검', '수많은 칼', [nd('비검', K(10)), nd('어검', R(8)), nd('검우', U(25)), nd('검진', S(6))], '만검', 'absorb'],
  ]) },
  { id: 'priest', job: 'taoist', name: '사제', line: '판타지', desc: '치유와 신성력으로 동료를 살리는 성직자', ult: '대천사의 날개', color: 0xfff0b0, branches: branches('prs', [
    ['치유', '살리는 손', [nd('치유의 손', T(20)), nd('회복', G(20)), nd('정화', T(15)), nd('은총', H(8))], '징벌의 빛', 'judgment'],
    ['축복', '힘을 나누는 길', [nd('축복', A(6)), nd('가호', D(10)), nd('신앙', P(12)), nd('찬가', R(8))], '축복의 반향', 'judgment'],
    ['징벌', '악을 벌하는 길', [nd('성화', K(10)), nd('파사', C(5)), nd('천벌', K(10)), nd('응징', A(6))], '징벌', 'judgment'],
    ['부활', '다시 일어서는 길', [nd('소생', H(10)), nd('부활의 기도', U(25)), nd('희망', G(25)), nd('기적', D(8))], '불사조의 기도', 'lastStand'],
  ]) },
  { id: 'trueman', job: 'taoist', name: '진인', line: '무협', desc: '뇌법과 결계와 부적을 다루는 도문의 진인', ult: '구천뇌정', color: 0xc8d8ff, branches: branches('jin', [
    ['뇌법', '벼락을 부르는 법', [nd('인뢰', K(10)), nd('장심뢰', A(6)), nd('오뢰', C(5)), nd('뇌정', K(12))], '뇌법 순환', 'cycle'],
    ['결계', '막고 가두는 법', [nd('호신결계', D(10)), nd('금광주', H(8)), nd('팔괘진', D(8)), nd('철벽진', H(8))], '결계', 'oath'],
    ['부적', '종이 한 장의 힘', [nd('주사', K(10)), nd('부록', R(10)), nd('연부', S(6)), nd('만부', U(20))], '부적 소나기', 'cycle'],
    ['단약', '몸을 다스리는 법', [nd('연단', T(20)), nd('복기', G(25)), nd('환골', H(10)), nd('탈태', P(15))], '선단', 'meditate'],
  ]) },
  { id: 'holymonk', job: 'monk', name: '몽크', line: '판타지', desc: '신성력을 주먹에 담아 싸우는 수도승', ult: '천상의 주먹', color: 0xffd890, branches: branches('hmk', [
    ['연타', '쉬지 않는 주먹', [nd('빠른 주먹', S(8)), nd('연격', S(6)), nd('리듬', A(6)), nd('폭풍 주먹', C(5))], '천 번의 주먹', 'meditate'],
    ['명상', '고요 속의 힘', [nd('호흡', P(12)), nd('집중', R(8)), nd('평정', G(25)), nd('깨달음', U(25))], '명상', 'meditate'],
    ['신성권', '빛나는 주먹', [nd('성권', K(10)), nd('광휘', A(6)), nd('파사권', K(10)), nd('천벌권', C(5))], '심판의 주먹', 'judgment'],
    ['내성', '꺾이지 않는 몸', [nd('단련', H(10)), nd('인내', D(10)), nd('강철 의지', D(8)), nd('수행', H(8))], '불굴', 'lastStand'],
  ]) },
  { id: 'fistking', job: 'monk', name: '권왕', line: '무협', desc: '한 주먹으로 산을 부수는 권법의 왕', ult: '백보신권', color: 0xffa060, branches: branches('fsk', [
    ['일권', '한 방의 미학', [nd('붕권', A(8)), nd('발경', K(10)), nd('파산', C(5)), nd('일권필살', A(6))], '일권', 'meditate'],
    ['연환', '이어지는 권', [nd('연환권', S(8)), nd('선풍각', S(6)), nd('연격', A(6)), nd('폭권', K(10))], '연환', 'meditate'],
    ['반격', '받아치기', [nd('보법', V(20)), nd('흘리기', D(10)), nd('역습', A(6)), nd('후발', C(5))], '받아치기', 'absorb'],
    ['패기', '기세로 누르기', [nd('위압', U(25)), nd('호기', H(8)), nd('패왕', A(6)), nd('투지', R(8))], '패기', 'lastStand'],
  ]) },
]

// 2차 혼합 전직 (1차 전직마다 2개)
const MIX: [string, string, string, string, AdvCore, Mods, string, number][] = [
  // id, from, name, desc, core, mods, ult, color
  ['qiknight', 'paladin', '검기사', '검기를 날리는 기사', 'qiBlade', { atk: 10, mp: 10 }, '여명검기', 0xbfe8ff],
  ['dawnknight', 'paladin', '여명기사', '신성력과 내공으로 아군을 지키는 수호자', 'dawnGuard', { hp: 12, def: 10 }, '여명의 맹세', 0xffe0a0],
  ['runewarrior', 'ironblood', '룬무사', '룬을 새긴 갑옷으로 마법을 막는 무사', 'runeArmor', { def: 12, hp: 8 }, '룬 철벽', 0xa0b8ff],
  ['irongeneral', 'ironblood', '흑철장군', '마법 갑주를 두른 돌격형 장군', 'ironGeneral', { atk: 10, move: 6 }, '흑철돌격', 0x8a6aff],
  ['qimage', 'elementalist', '기공술사', '기를 섞어 더 연속으로 쓰는 원소 마법사', 'qiCast', { cdr: 10, mp: 10 }, '기공 원소탄', 0x9affd0],
  ['thundersage', 'elementalist', '천뢰사', '번개와 뇌법을 합친 한 방의 술사', 'heavenBolt', { crit: 8, skillDmg: 10 }, '천뢰멸', 0xc8d8ff],
  ['runewuxing', 'wuxingmage', '룬오행사', '룬으로 오행 술법을 강화하는 술사', 'runeWuxing', { skillDmg: 12 }, '룬오행진', 0xd8b0ff],
  ['starmage', 'wuxingmage', '성좌술사', '별자리 마법과 오행을 조화시킨 술사', 'starWuxing', { mp: 12, regen: 20 }, '성좌 낙하', 0xa0c8ff],
  ['daggerranger', 'ranger', '비도레인저', '던지는 비도와 덫을 쓰는 사냥꾼', 'flyingDagger', { aspd: 10, crit: 5 }, '비도폭우', 0xd0d8e0],
  ['windhunter', 'ranger', '바람사냥꾼', '경공으로 뛰며 쏘는 사냥꾼', 'windHunter', { move: 10, dodgeCd: 20 }, '질풍난사', 0x9affc0],
  ['manabow', 'divinebow', '마탄신궁', '마력을 담은 화살을 쏘는 신궁', 'manaArrow', { skillDmg: 10, atk: 6 }, '마탄 일시', 0xc89bff],
  ['starbow', 'divinebow', '별사수', '빛의 화살로 멀리서 쏘는 사수', 'starArrow', { crit: 6, atk: 6 }, '유성 화살', 0xfff0b0],
  ['arcaneswords', 'spellblade', '마도검객', '마법과 검기를 함께 쓰는 검객', 'arcaneBlade', { atk: 8, mp: 10 }, '마도 검기', 0xb08aff],
  ['redlotus', 'spellblade', '홍련검주', '불꽃을 두른 쾌검의 주인', 'redLotus', { aspd: 10, atk: 6 }, '홍련만개', 0xff6a3a],
  ['elemsaint', 'swordsaint', '마도검성', '원소를 두른 검기를 쓰는 검성', 'elemSword', { skillDmg: 12, atk: 4 }, '원소 만검', 0xffa0ff],
  ['holysaint', 'swordsaint', '성화검주', '신성한 빛의 검을 쓰는 검의 주인', 'holySword', { hp: 10, atk: 6 }, '성화검', 0xfff0a0],
  ['elixirpriest', 'priest', '단약사제', '단약과 치유 마법을 함께 쓰는 사제', 'elixir', { heal: 20, regen: 20 }, '선단 축복', 0x9affc0],
  ['whitelotus', 'priest', '백련수호자', '결계와 치유로 버티는 보호자', 'whiteLotus', { def: 10, hp: 10 }, '백련 결계', 0xf0f8ff],
  ['holytrueman', 'trueman', '성진인', '신성력을 담은 뇌법을 쓰는 진인', 'holyThunder', { skillDmg: 10, heal: 15 }, '성뢰', 0xfff0c0],
  ['heavencaller', 'trueman', '천계술사', '하늘의 힘을 부르는 소환형 술사', 'heavenCall', { ultGain: 30, mp: 10 }, '천계 강림', 0xd8e8ff],
  ['qimonk', 'holymonk', '내공몽크', '내공을 더한 연타의 수도승', 'qiMonk', { aspd: 10, atk: 4 }, '내공 연권', 0x9fe8c8],
  ['ironmonk', 'holymonk', '철권수도자', '몸을 단련한 방어형 격투가', 'ironMonk', { def: 12, hp: 10 }, '금강불괴', 0xd0c0a0],
  ['runefist', 'fistking', '룬권왕', '룬을 새긴 주먹의 왕', 'runeFist', { atk: 8, skillDmg: 6 }, '룬 폭권', 0xa0b8ff],
  ['dragonfist', 'fistking', '용권사', '용의 힘을 빌린 주먹', 'dragonFist', { atk: 10, crit: 4 }, '승룡권', 0xffc060],
]

export const ADV2: Adv2[] = MIX.map(([id, from, name, desc, core, mods, ult, color]) => ({
  id, from, name, desc, core, mods, ult, color,
  // 고유 능력은 전직하자마자 생겨요. 가지는 그 힘을 키우는 길이에요
  branch: { id: id + '_0', name: `${name}의 길`, desc, nodes: ([['혼합의 깨달음', A(5)], ['두 계열의 힘', P(10)], ['조화', R(8)], ['경지', K(10)], [`${name}의 극의`, ['스킬 피해 +15%, 궁극기 게이지 +30%', { skillDmg: 15, ultGain: 30 }]]] as [string, readonly [string, Mods]][]).map(([n, e], i) => ({ id: `${id}_0.${i}`, name: n, desc: e[0], mods: i === 4 ? { ...e[1], advCore: core } : e[1], req: i ? `${id}_0.${i - 1}` : undefined })) },
}))

export const ADV1_LEVEL = 15
export const ADV2_LEVEL = 35
export const adv1Of = (id?: string) => ADV1.find((a) => a.id === id)
export const adv2Of = (id?: string) => ADV2.find((a) => a.id === id)
export const adv1Options = (job: JobId) => ADV1.filter((a) => a.job === job)
export const adv2Options = (a1: string) => ADV2.filter((a) => a.from === a1)

// 가지마다 다른 핵심 능력 (같은 전직 안에서 겹치지 않게)
const CORE_PICK: Record<string, AdvCore[]> = {
  paladin: ['oath', 'judgment', 'lastStand', 'dawnGuard'],
  ironblood: ['ironMonk', 'ironGeneral', 'lastStand', 'oath'],
  elementalist: ['redLotus', 'runeArmor', 'heavenBolt', 'fusion'],
  wuxingmage: ['cycle', 'fusion', 'qiCast', 'meditate'],
  ranger: ['focusShot', 'spiritWolf', 'flyingDagger', 'windHunter'],
  divinebow: ['focusShot', 'manaArrow', 'chain', 'absorb'],
  spellblade: ['arcaneBlade', 'qiBlade', 'runeArmor', 'absorb'],
  swordsaint: ['qiBlade', 'dodgeCounter', 'dawnGuard', 'twin'],
  priest: ['judgment', 'whiteLotus', 'holyThunder', 'lastStand'],
  trueman: ['heavenBolt', 'oath', 'twin', 'elixir'],
  holymonk: ['qiMonk', 'meditate', 'judgment', 'ironMonk'],
  fistking: ['runeFist', 'cleaveAll', 'dodgeCounter', 'lastStand'],
}
for (const a of ADV1) a.branches.forEach((b, i) => { const c = CORE_PICK[a.id]?.[i]; const last = b.nodes[b.nodes.length - 1]; if (c) { last.mods = { advCore: c }; last.desc = ADV_CORE_DESC[c] } })

registerAdvBranches([...ADV1.flatMap((a) => a.branches), ...ADV2.map((a) => a.branch)])

// 전직한 만큼 열리는 가지
export function advBranches(adv1?: string, adv2?: string): Branch[] {
  const a1 = adv1Of(adv1), a2 = adv2Of(adv2)
  return [...(a1 ? a1.branches : []), ...(a2 ? [a2.branch] : [])]
}
// 지금 직업 이름 (전직하면 바뀌어요)
export function className(jobName: string, adv1?: string, adv2?: string) {
  return adv2Of(adv2)?.name ?? adv1Of(adv1)?.name ?? jobName
}
// 전직하면 궁극기 이름이 바뀌고 위력이 세져요 (1차 ×1.3, 2차 ×1.6)
export function ultName(base: string, adv1?: string, adv2?: string) { return adv2Of(adv2)?.ult ?? adv1Of(adv1)?.ult ?? base }
export function ultPower(adv1?: string, adv2?: string) { return adv2Of(adv2) ? 1.6 : adv1Of(adv1) ? 1.3 : 1 }
