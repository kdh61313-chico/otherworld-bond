// 전직 스승: 전직마다 대륙 어딘가에 스승이 한 명씩 있어요.
//  1차 전직(레벨 15): 판타지 스승은 서쪽 나라들에, 무협 스승은 동쪽 제국과 문파에 있어요.
//  2차 혼합 전직(레벨 35): 반대 계열의 힘을 섞는 스승들은 사막·설원·늪·군도·산맥 같은 먼 나라에 있어요.
//  스승을 찾아가 말을 걸면 시험을 내 줘요: 그 땅의 몬스터 사냥 → 시험터에서 대련 → 스승에게 돌아가기.
import { ADV1, ADV2, ADV1_LEVEL, ADV2_LEVEL } from '../classes'
import { CTOWNS } from '../world/continent'
import { JOBS } from '../data'
import type { EnemyKind } from '../data'
import type { SaveData } from '../save'
import type { SideDef } from './side'

export interface Master { adv: string; name: string; title: string; town: string; body: 'm' | 'f'; outfit: string; style?: 'peasant' | 'ranger'; hunt: EnemyKind[]; foe: EnemyKind; intro: string; done: string }
const M = (adv: string, name: string, title: string, town: string, body: 'm' | 'f', outfit: string, hunt: EnemyKind[], foe: EnemyKind, intro: string, done: string): Master => ({ adv, name, title, town, body, outfit, hunt, foe, intro, done })

export const MASTERS: Master[] = [
  // ───── 1차 · 판타지 (서쪽 나라들) ─────
  M('paladin', '기사단장 알데릭', '성기사의 스승', 'lumina', 'm', '#d8d0b0', ['bandit', 'wolf'], 'skknight', '방패는 너를 위한 것이 아니다. 뒤에 선 사람을 위한 것이지.', '이제 너는 빛의 서약을 지는 기사다. 쓰러지지 마라.'),
  M('elementalist', '마도사 셀레네', '원소술사의 스승', 'mirea', 'f', '#3a5a9a', ['smuggler', 'wolf'], 'cultist', '불, 물, 바람, 땅. 넷은 다투지만, 다루는 자의 마음이 고요하면 서로를 키워요.', '네 원소가 너를 따르기 시작했어요. 호수가 그걸 기억할 거예요.'),
  M('ranger', '사냥꾼 로완', '레인저의 스승', 'blackwood', 'm', '#3a5a2a', ['wolf', 'wraith'], 'assassin', '검은숲에선 먼저 보는 쪽이 살아남아. 숨소리부터 죽여 봐.', '좋아. 이제 숲이 너를 적으로 보지 않을 거야.'),
  M('spellblade', '마검사 이졸데', '마검사의 스승', 'greyfont', 'f', '#5a3a6a', ['bandit', 'cultist'], 'duelist', '칼끝에 주문을 싣는 건 쉬워요. 어려운 건 둘 중 하나를 놓지 않는 거죠.', '칼과 마법이 한 몸이 됐네요. 이제 그 이름을 써도 좋아요.'),
  M('priest', '대사제 베로니카', '사제의 스승', 'silverford', 'f', '#f2ede0', ['skeleton', 'wolf'], 'wraith', '치유는 힘이 아니라 약속이에요. 끝까지 곁에 있겠다는.', '빛이 당신 손을 통해 흐르는 게 보여요. 축복해요, 사제여.'),
  M('holymonk', '수도원장 베네딕트', '몽크의 스승', 'loren', 'm', '#8a6a4a', ['wolf', 'skeleton'], 'yeti', '주먹을 쥐기 전에 마음부터 쥐어라. 흔들리는 주먹은 아무것도 지키지 못한다.', '몸과 기도가 하나가 됐구나. 수도원의 문은 언제나 열려 있다.'),
  // ───── 1차 · 무협 (동쪽 제국과 문파) ─────
  M('ironblood', '철혈대장 곽산', '철혈무사의 스승', 'tiangyeong', 'm', '#5a2a2a', ['bandit', 'duelist'], 'banditchief', '피가 쇠처럼 식어야 비로소 칼이 뜨거워진다.', '철혈의 길에 들어섰다. 등을 보이지 마라.'),
  M('wuxingmage', '운무진인 현청', '오행술사의 스승', 'sect', 'm', '#3a6a7a', ['assassin', 'bandit'], 'duelist', '목화토금수, 서로 낳고 서로 이긴다. 네 안의 다섯을 먼저 보거라.', '오행이 네 손에서 돌기 시작했구나. 하산해도 좋다.'),
  M('divinebow', '궁선 하운', '신궁의 스승', 'bamboo', 'f', '#4a7a4a', ['wolf', 'bandit'], 'assassin', '활은 손으로 쏘는 게 아니에요. 숨을 내쉬는 그 사이에 쏘는 거죠.', '그 화살, 바람도 비켜 가겠네요. 신궁이라 불러도 부끄럽지 않아요.'),
  M('swordsaint', '검선 무명', '검성의 스승', 'sect', 'm', '#e8e0d0', ['duelist', 'assassin'], 'duelist', '검을 휘두르지 마라. 검이 가고 싶은 곳을 따라가라.', '네 검에 이제 길이 보이는구나. 검성의 이름을 짊어져라.'),
  M('trueman', '진인 청운자', '진인의 스승', 'tiangyeong', 'm', '#c8c0a0', ['assassin', 'bandit'], 'cultist', '하늘의 뜻을 빌리려면, 먼저 내 뜻을 비워야 하네.', '부적이 네 말을 듣는구먼. 진인이라 부르겠네.'),
  M('fistking', '권왕 맹호', '권왕의 스승', 'murim', 'm', '#7a3a1a', ['bandit', 'duelist'], 'banditchief', '주먹 하나로 천하를 논하려면, 먼저 맞는 법부터 배워라!', '하하! 그 주먹이면 객잔 기둥도 무너지겠군. 권왕의 길을 가라!'),
  // ───── 2차 · 혼합 (먼 나라들) ─────
  M('qiknight', '사막 검기사 자히르', '검기사의 스승', 'sahrad', 'm', '#d8b060', ['skeleton', 'assassin'], 'skknight', '모래바람 속에선 검기가 보인다. 기사의 칼에 동쪽의 기를 실어 봐라.', '모래가 네 검기에 갈라졌다. 검기사여, 해가 지기 전에 가라.'),
  M('dawnknight', '여명의 수호자 잉그리드', '여명기사의 스승', 'skald', 'f', '#a8c8e0', ['yeti', 'wolf'], 'yeti', '북방의 밤은 길어요. 여명이 올 때까지 버티는 자가 기사예요.', '당신이 서 있는 한 이 요새에 밤은 오지 않을 거예요.'),
  M('runewarrior', '룬장인 토르발', '룬무사의 스승', 'granit', 'm', '#6a5a4a', ['skeleton', 'yeti'], 'skknight', '갑옷에 룬을 새기면 마법이 미끄러진다. 몸에 새기면? 그건 네가 버텨야지.', '룬이 네 피에 녹았다. 망치 소리처럼 단단한 무사로군.'),
  M('irongeneral', '흑철장군 바르크', '흑철장군의 스승', 'bastion', 'm', '#2a2a30', ['mutant', 'wraith'], 'colossus', '최후의 보루를 지키는 건 칼이 아니라 버티는 다리다.', '변이체 앞에서 물러서지 않았군. 흑철의 갑주를 입을 자격이 있다.'),
  M('qimage', '기공술사 아마라', '기공술사의 스승', 'oasisvil', 'f', '#3aa0a0', ['skeleton', 'assassin'], 'cultist', '오아시스의 물처럼, 기를 끊지 말고 흘려요. 주문과 주문 사이에 숨을 섞는 거예요.', '마법이 끊기지 않고 흐르네요. 이제 당신은 기공술사예요.'),
  M('thundersage', '천뢰사 뇌혼', '천뢰사의 스승', 'haeun', 'm', '#3a3a7a', ['corsair', 'smuggler'], 'captain', '번개는 한 번만 친다. 그 한 번을 위해 백 번을 참아라.', '하늘이 네 부름에 대답했다. 천뢰사여.'),
  M('runewuxing', '룬오행사 메이린', '룬오행사의 스승', 'deeprock', 'f', '#8a5a3a', ['skeleton', 'yeti'], 'guardian', '드워프의 룬과 오행이 만나면, 광맥처럼 힘이 갈라져 흘러요.', '돌도 당신 주문에 울렸어요. 룬오행사, 축하해요.'),
  M('starmage', '성좌술사 노아', '성좌술사의 스승', 'pearl', 'm', '#2a3a6a', ['corsair', 'smuggler'], 'captain', '바다 위 별은 길잡이야. 별자리에 오행을 얹으면 하늘이 지도가 되지.', '별이 네 편이 됐어. 어느 바다에서도 길을 잃지 않을 거야.'),
  M('daggerranger', '비도사 카스', '비도레인저의 스승', 'caravan', 'm', '#7a5a3a', ['assassin', 'skeleton'], 'assassin', '화살이 떨어지면? 비도를 던져. 비도가 떨어지면? 덫을 깔아 둬.', '손이 눈보다 빠르군. 비도레인저라 불러 주지.'),
  M('windhunter', '바람사냥꾼 시그리드', '바람사냥꾼의 스승', 'wolfpaw', 'f', '#5a6a7a', ['wolf', 'yeti'], 'yeti', '눈 위를 달리며 쏘는 거예요. 발자국을 남기면 진 거예요.', '바람이 당신 등을 밀어 주네요. 늑대들도 인정했어요.'),
  M('manabow', '마탄궁수 엘로이즈', '마탄신궁의 스승', 'solen', 'f', '#5a3a8a', ['corsair', 'smuggler'], 'captain', '화살촉에 마력을 담아요. 신궁의 집중에 마법의 폭발을 더하는 거죠.', '그 화살, 바다 건너 등대까지 닿겠어요. 마탄신궁이에요.'),
  M('starbow', '별사수 루아', '별사수의 스승', 'turtle', 'f', '#d8c870', ['corsair', 'smuggler'], 'corsair', '밤바다에 별빛을 쏘아 봐요. 빛은 어둠보다 멀리 가요.', '당신 화살이 유성처럼 빛났어요. 별사수가 됐네요.'),
  M('arcaneswords', '마도검객 류휘', '마도검객의 스승', 'relay', 'm', '#4a3a7a', ['bandit', 'assassin'], 'duelist', '서쪽의 마법에 동쪽의 검기를 얹는다. 쉬운 길은 아니다.', '마법과 검기가 함께 춤추는군. 마도검객이다.'),
  M('redlotus', '홍련검주 화연', '홍련검주의 스승', 'morvas', 'f', '#c03a2a', ['wraith', 'mutant'], 'wraith', '늪의 안개 속에서 피는 붉은 연꽃처럼, 빠르고 뜨겁게.', '당신 칼끝에서 연꽃이 피었어요. 홍련검주예요.'),
  M('elemsaint', '마도검성 아르테온', '마도검성의 스승', 'irongate', 'm', '#3a5a8a', ['bandit', 'skknight'], 'skknight', '검성의 경지에 원소를 두르면, 한 번 베어 넷을 가른다.', '네 검이 원소를 부르는구나. 마도검성이라 하겠다.'),
  M('holysaint', '성화검주 세라핀', '성화검주의 스승', 'berin', 'f', '#f2e0a0', ['skeleton', 'wraith'], 'wraith', '검에 기도를 담아요. 베는 게 아니라 정화하는 거예요.', '빛나는 검이 어둠을 갈랐어요. 성화검주, 축복해요.'),
  M('elixirpriest', '단약사제 소향', '단약사제의 스승', 'witch', 'f', '#6a8a3a', ['wraith', 'mutant'], 'wraith', '마녀의 약초와 동쪽의 단약. 섞으면 독이 되기도, 약이 되기도 해요.', '당신이 빚은 단약은 진짜예요. 단약사제가 됐어요.'),
  M('whitelotus', '백련수호자 하나', '백련수호자의 스승', 'coralport', 'f', '#f8f8f8', ['corsair', 'smuggler'], 'corsair', '파도를 막는 결계는 단단하기보다 부드러워야 해요.', '당신 결계 안에선 폭풍도 잠잠해요. 백련수호자예요.'),
  M('holytrueman', '성진인 라파엘', '성진인의 스승', 'linvil', 'm', '#e0d8b0', ['smuggler', 'wolf'], 'cultist', '진인의 뇌법에 신성의 빛을 실으면, 번개가 기도가 된다네.', '네 번개가 빛났다. 성진인이여, 가거라.'),
  M('heavencaller', '천계술사 유하', '천계술사의 스승', 'frostcamp', 'f', '#c8d8e8', ['yeti', 'wolf'], 'yeti', '하늘을 부르려면 가장 높은 곳에 서야 해요. 눈보라 속이든 어디든.', '하늘이 당신 목소리에 내려왔어요. 천계술사예요.'),
  M('qimonk', '내공수도사 펠릭스', '내공몽크의 스승', 'windvale', 'm', '#8a7a4a', ['wolf', 'bandit'], 'banditchief', '수도원의 기도에 동쪽의 내공을 섞으면, 주먹이 멈추질 않아.', '숨 한 번에 열 번을 쳤군. 내공몽크다.'),
  M('ironmonk', '철권수도자 그림', '철권수도자의 스승', 'restpass', 'm', '#5a5a5a', ['yeti', 'skeleton'], 'yeti', '고개를 넘는 바람을 맨몸으로 맞아 봐. 그게 첫 수련이다.', '바위에 부딪혀도 끄떡없구나. 철권수도자로다.'),
  M('runefist', '룬권왕 하겐', '룬권왕의 스승', 'lumber', 'm', '#6a4a2a', ['wolf', 'bandit'], 'banditchief', '권왕의 주먹에 룬을 새긴다. 한 방에 나무도, 바위도.', '룬이 네 주먹에서 빛난다. 룬권왕이다!'),
  M('dragonfist', '용권사 진룡', '용권사의 스승', 'mossvil', 'm', '#3a7a5a', ['wraith', 'mutant'], 'wraith', '늪 깊은 곳에 잠든 용의 숨결을 주먹에 빌려라.', '네 주먹에서 용이 울었다. 용권사여!'),
]
export const masterByName = (n: string) => MASTERS.find((m) => m.name === n)
export const masterOf = (adv: string) => MASTERS.find((m) => m.adv === adv)
export const mastersIn = (town: string) => MASTERS.filter((m) => m.town === town)
export const townOf = (id: string) => CTOWNS.find((t) => t.id === id)

/** 시험터: 스승이 사는 마을에서 조금 떨어진 곳 */
export function trialSpot(m: Master): [number, number] {
  const t = townOf(m.town)!
  let h = 0
  for (const c of m.adv) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const a = (h % 628) / 100
  return [t.x + Math.cos(a) * (t.r + 90), t.z + Math.sin(a) * (t.r + 90)]
}

const KOR: Partial<Record<EnemyKind, string>> = { wolf: '늑대', bandit: '산적', skeleton: '해골', skknight: '해골 기사', yeti: '설인', wraith: '망령', mutant: '변이체', cultist: '사교도', assassin: '자객', duelist: '검객', smuggler: '밀수꾼', corsair: '해적', captain: '해적 선장', colossus: '결정 거신', guardian: '고대 수호자', banditchief: '산적 두목', fox: '여우', bison: '들소', skrogue: '해골 도적', skmage: '해골 주술사', skullghost: '해골령', snowyeti: '서리 아귀', sporeking: '버섯 군주', fiend: '악귀', golem: '골렘', drake: '비룡', orcbrute: '먹깨비', squid: '박쥐마', spikeblob: '독액', toadman: '두꺼비 전사', bat: '날벌레', mushbrute: '포자 먹보', phantom: '원혼' }
const kname = (k: EnemyKind) => KOR[k] ?? k

/** 스승마다 시험 퀘스트를 만들어요 */
export function trialQuests(): SideDef[] {
  return MASTERS.map((m) => {
    const a1 = ADV1.find((a) => a.id === m.adv), a2 = ADV2.find((a) => a.id === m.adv)
    const name = (a1 ?? a2)!.name
    const t = townOf(m.town)!
    const spot = trialSpot(m)
    const n = a1 ? 10 : 16
    return {
      id: 't_' + m.adv, type: 'trial', title: `${name}의 시험`, giver: m.name,
      start: [`${m.name}: ${m.intro}`, `${m.name}: 시험은 셋이야. 먼저 ${t.name} 둘레에서 ${m.hunt.map(kname).join('·')}을(를) ${n}마리 잡아 와. 그다음 시험터에서 내가 부른 상대와 겨뤄. 마지막으로 내게 돌아와.`],
      steps: [
        { do: 'kill', kinds: m.hunt, n, goal: `${t.name} 둘레에서 ${m.hunt.map(kname).join('·')} ${n}마리 잡기` },
        { do: 'reach', at: [spot], r: 14, goal: `${t.name} 밖 시험터로 가기 (지도의 ✦ 표시)`, lines: [`(시험터의 돌기둥이 빛나며 ${kname(m.foe)}이(가) 모습을 드러냈다!)`], spawn: [m.foe, a1 ? ADV1_LEVEL + 3 : ADV2_LEVEL + 3] },
        { do: 'kill', kinds: [m.foe], n: 1, goal: `시험터에서 ${kname(m.foe)} 쓰러뜨리기` },
        { do: 'talk', who: m.name, goal: `${m.name}에게 돌아가기`, lines: [`${m.name}: ${m.done}`] },
      ],
      reward: { xp: a1 ? 1500 : 6000, gold: a1 ? 300 : 1200, adv: m.adv },
      deny: (s: SaveData) => {
        if (a1) {
          if (s.adv1) return s.adv1 === m.adv ? `${m.name}: 이미 ${name}이(가) 됐구나. 길을 잘 걷고 있니?` : `${m.name}: 넌 이미 다른 길을 골랐구나. 한 사람이 두 스승을 섬길 순 없어.`
          if (s.job !== a1.job) return `${m.name}: 미안하지만 나는 ${JOBS[a1.job].name}만 가르쳐. 네 직업의 스승을 찾아가 봐. (교역 도시 교관 가렌이 스승들 있는 곳을 알려 줘요)`
          if (s.level < ADV1_LEVEL) return `${m.name}: 아직 이르구나. 레벨 ${ADV1_LEVEL}이 되면 다시 찾아와.`
        } else {
          if (s.adv2) return s.adv2 === m.adv ? `${m.name}: ${name}의 길은 끝이 없어. 계속 걸어가.` : `${m.name}: 넌 이미 혼합의 길을 하나 골랐어.`
          if (s.adv1 !== a2!.from) return `${m.name}: 내 길은 ${ADV1.find((a) => a.id === a2!.from)!.name}만 이어받을 수 있어.`
          if (s.level < ADV2_LEVEL) return `${m.name}: 레벨 ${ADV2_LEVEL}이 되면 다시 와. 그때 반대 계열의 힘을 섞는 법을 알려 줄게.`
        }
        return null
      },
    } as SideDef
  })
}

/** 교관 가렌이 알려 주는 스승 위치 */
export function masterGuide(s: SaveData) {
  const opts = !s.adv1 ? ADV1.filter((a) => a.job === s.job) : !s.adv2 ? ADV2.filter((a) => a.from === s.adv1) : []
  if (!opts.length) return ['가렌: 넌 이미 모든 전직을 마쳤구나. 이제 내가 배울 차례인가?']
  return [
    `가렌: ${!s.adv1 ? `1차 전직은 레벨 ${ADV1_LEVEL}부터야. 판타지 길과 무협 길 중 하나를 골라 그 스승을 찾아가.` : `2차 혼합 전직은 레벨 ${ADV2_LEVEL}부터야. 지금 길에 반대 계열의 힘을 섞어 주는 스승이 두 명 있어.`}`,
    ...opts.map((a) => { const m = masterOf(a.id)!; const t = townOf(m.town)!; return `가렌: ${a.name} → ${t.name}의 ${m.name}. ${t.desc}` }),
    '가렌: 지도(M)에 스승이 있는 마을을 표시해 둘게. 이동 석판을 찾아 두면 돌아오기도 편해.',
  ]
}
