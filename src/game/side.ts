import { dailyHook } from './extras'
// 서브 퀘스트: 마을 사람 부탁, 인물 개인 이야기, 의뢰 게시판, 숨은 연쇄 퀘스트
import { boardBonus } from './guilds'
import * as THREE from 'three'
import { QUESTS, type Rarity } from '../data'
import { ITEMS } from '../items'
import { PLACES, RUNE_STONES } from '../world/terrain'
import type { SaveData } from '../save'

const QI = (id: string) => QUESTS.findIndex((q) => q.id === id)
const passed = (s: SaveData, id?: string) => !id || s.quest > QI(id)

type Step =
  | { do: 'talk'; who: string; goal: string; lines: string[] }
  | { do: 'bring'; who: string; goal: string; items: [string, number][]; lines: string[]; wait?: string[] }
  | { do: 'kill'; kinds: string[]; n: number; goal: string }
  | { do: 'reach'; at: [number, number][]; r: number; night?: boolean; goal: string; lines: string[]; item?: [string, number]; spawn?: [string, number] }

export interface SideDef {
  id: string
  type: 'req' | 'story' | 'hidden' | 'trial'
  title: string
  giver: string // NPC id (orban, leona …) 또는 주민 이름
  need?: string // 이 본편 퀘스트를 마친 뒤부터
  talks?: number // 숨은 퀘스트: 이만큼 말을 걸어야 시작해요
  start: string[]
  steps: Step[]
  reward: { gold?: number; xp?: number; items?: [string, number][]; weapon?: Rarity; title?: string; adv?: string }
  /** 시험을 못 받는 까닭 (받을 수 있으면 null) */
  deny?: (s: SaveData) => string | null
}

const v = (p: THREE.Vector2): [number, number] => [p.x, p.y]
const BELL: [number, number] = [-14, -27]
const PIER_END: [number, number] = [58, 92]

export const SIDE: SideDef[] = [
  // ───── 마을 사람 부탁 ─────
  {
    id: 's_bron', type: 'req', title: '쇠가 모자라', giver: '대장장이 브론', need: 'arrive',
    start: ['브론: 어이, 모험가. 요즘 주문이 밀려서 쇠가 모자라. 철광석 다섯 개만 구해다 줄 수 있나?', '브론: 들판이나 언덕의 바위에서 캘 수 있어. 값은 칼로 쳐 주지.'],
    steps: [{ do: 'bring', who: '대장장이 브론', goal: '대장장이 브론에게 철광석 5개 가져다주기', items: [['ore', 5]], lines: ['브론: 오, 좋은 쇳돌이군! 약속대로 하나 벼려 놨어. 손에 맞을 거야.'], wait: ['브론: 철광석 다섯 개야. 서문 밖 바위 근처를 잘 살펴봐.'] }],
    reward: { gold: 60, xp: 150, weapon: '희귀' },
  },
  {
    id: 's_rosa', type: 'req', title: '오늘의 스튜', giver: '여관 주인 로사', need: 'arrive',
    start: ['로사: 어머, 마침 잘 왔어요! 오늘 손님이 몰려서 스튜 재료가 똑 떨어졌지 뭐예요.', '로사: 짐승 고기 네 덩이랑 들풀 세 줌만 구해다 줄래요? 수고비는 넉넉히 드릴게요.'],
    steps: [{ do: 'bring', who: '여관 주인 로사', goal: '여관 주인 로사에게 짐승 고기 4개, 들풀 3개 가져다주기', items: [['meat', 4], ['herb', 3]], lines: ['로사: 세상에, 벌써요? 고마워요! 이건 수고비, 그리고 갓 끓인 스튜예요. 따뜻할 때 드세요.'] }],
    reward: { gold: 140, xp: 200, items: [['f_stew', 3]] },
  },
  {
    id: 's_hans', type: 'req', title: '배고픈 갈매기', giver: '어부 한스', need: 'arrive',
    start: ['한스: 허, 오늘은 한 마리도 안 무는구먼. 갈매기 녀석들이 다 채 가서 말이야.', '한스: 물가에서 은빛 붕어 세 마리만 낚아다 주게. 식구들 저녁거리라네.'],
    steps: [{ do: 'bring', who: '어부 한스', goal: '어부 한스에게 은빛 붕어 3마리 가져다주기', items: [['fish', 3]], lines: ['한스: 오, 실한 놈들이군! 고맙네. 이건 내가 아끼던 숫돌이야. 칼 갈 때 쓰게.'] }],
    reward: { gold: 60, xp: 180, items: [['whetstone', 2]] },
  },
  {
    id: 's_marco', type: 'req', title: '떨어진 짐', giver: '짐꾼 마르코', need: 'arrive',
    start: ['마르코: 아이고, 큰일 났어요! 서문 밖 큰길로 짐을 나르다가 수레에서 상자 하나를 떨어뜨렸어요.', '마르코: 늑대가 무서워서 못 가겠어요... 서문에서 서쪽으로 조금만 가면 길가 수풀 어딘가에 있을 거예요.'],
    steps: [
      { do: 'reach', at: [[-128, -7]], r: 6, goal: '서문 밖 큰길가 수풀에서 떨어진 상자 찾기', lines: ['(길가 수풀에 나무 상자가 처박혀 있다. 다행히 깨지진 않았다.)'], item: ['lost_crate', 1] },
      { do: 'bring', who: '짐꾼 마르코', goal: '짐꾼 마르코에게 상자 돌려주기', items: [['lost_crate', 1]], lines: ['마르코: 찾았어요?! 휴, 이거 잃어버렸으면 품삯 다 날아갈 뻔했어요. 정말 고마워요!'] },
    ],
    reward: { gold: 120, xp: 250 },
  },
  {
    id: 's_ida', type: 'req', title: '잠들지 못한 자들', giver: '사제 이다', need: 'c2_hazel',
    start: ['이다: 북쪽 옛 전장 묘지 이야기를 들었어요. 쉬지 못하고 일어난 영혼들이 있다고요.', '이다: 그들을 다시 잠들게 해 주세요. 여덟만 쓰러뜨려도 남은 이들이 조금은 조용해질 거예요.'],
    steps: [
      { do: 'kill', kinds: ['skeleton', 'skknight'], n: 8, goal: '옛 전장 묘지의 해골 8기 잠재우기' },
      { do: 'talk', who: '사제 이다', goal: '신전 앞의 사제 이다에게 돌아가기', lines: ['이다: 묘지가 고요해졌다는 소식이 들려요. 그들을 대신해 고마움을 전할게요. 신전의 축복이 함께하길.'] },
    ],
    reward: { gold: 320, xp: 900, items: [['g_jade', 1]] },
  },
  {
    id: 's_teo', type: 'req', title: '노래의 재료', giver: '음유시인 테오', need: 'end',
    start: ['테오: 아아, 영감이 떠나 버렸어! 새 노래를 지어야 하는데 본 게 없어서 쓸 게 없다네.', '테오: 대신 보고 와 주겠나? 국경 마을 하젤의 풍차, 그리고 등대가 가장 잘 보이는 동쪽 잔교 끝. 두 곳을 보고 이야기해 주게.'],
    steps: [
      { do: 'reach', at: [v(PLACES.border)], r: 18, goal: '국경 마을 하젤 둘러보기', lines: ['(풍차 날개가 느리게 돈다. 마을 사람들의 웃음소리가 바람에 실려 온다. 테오에게 들려줄 만하다.)'] },
      { do: 'reach', at: [PIER_END], r: 6, goal: '항구 동쪽 잔교 끝에서 등대 바라보기', lines: ['(등대 불빛이 바다를 가른다. 파도 소리가 잔교 기둥에 부딪혀 노래처럼 울린다.)'] },
      { do: 'talk', who: '음유시인 테오', goal: '광장의 음유시인 테오에게 이야기해 주기', lines: ['테오: 풍차와 등대라... 좋아, 좋아! 「바람의 날개와 바다의 눈」 어떤가? 자네 이름도 노래에 넣어 주지!'] },
    ],
    reward: { gold: 200, xp: 600, title: 'a_s_teo' },
  },
  {
    id: 's_mina', type: 'req', title: '양을 노리는 늑대', giver: '양치기 미나', need: 'c2_hazel',
    start: ['미나: 밤마다 늑대가 울타리 근처를 어슬렁거려요. 벌써 양 두 마리를... 흑.', '미나: 늑대 여덟 마리만 쫓아내 주세요. 서쪽 들판 늑대 언덕에서 내려온대요.'],
    steps: [
      { do: 'kill', kinds: ['wolf'], n: 8, goal: '늑대 8마리 쫓아내기' },
      { do: 'talk', who: '양치기 미나', goal: '하젤의 양치기 미나에게 돌아가기', lines: ['미나: 정말요? 이제 양들이 편히 잘 수 있겠어요. 이거, 제가 누빈 옷이에요. 금화도 같이 드릴게요!'] },
    ],
    reward: { gold: 180, xp: 500, items: [['g_padded', 1]] },
  },
  {
    id: 's_vera', type: 'req', title: '무릎에 좋은 약초', giver: '할머니 베라', need: 'c2_hazel',
    start: ['베라: 아이고, 젊은이. 이 할미 무릎이 요즘 말을 안 듣는구먼.', '베라: 들풀 다섯 줌하고 숲 그늘에서 자라는 달빛잎 하나만 구해 주겠수? 고아서 바르면 금방 낫는다우.'],
    steps: [{ do: 'bring', who: '할머니 베라', goal: '하젤의 할머니 베라에게 들풀 5개, 달빛잎 1개 가져다주기', items: [['herb', 5], ['moonleaf', 1]], lines: ['베라: 고맙수, 고마워. 남은 잎으로 차를 끓였으니 가져가구려. 밤길 다닐 땐 이게 최고야.'] }],
    reward: { gold: 100, xp: 400, items: [['f_tea', 2]] },
  },
  {
    id: 's_fin', type: 'req', title: '핀의 보물', giver: '소년 핀', need: 'c2_hazel',
    start: ['핀: 쉿! 비밀인데요... 모험가님한테만 말해 줄게요. 저 보물 지도 있어요!', '핀: 늑대 언덕 꼭대기 큰 바위 밑에 보물이 묻혀 있대요. 할아버지가 그랬어요. 저 대신 가 봐 주세요!'],
    steps: [
      { do: 'reach', at: [v(PLACES.wolves)], r: 9, goal: '늑대 언덕 꼭대기 큰 바위 밑 살펴보기', lines: ['(바위 밑을 파 보니 낡은 깡통이 나온다. 안에는 구슬 몇 개와 송곳니 목걸이가 들어 있다.)'], item: ['fin_box', 1] },
      { do: 'bring', who: '소년 핀', goal: '하젤의 소년 핀에게 깡통 가져다주기', items: [['fin_box', 1]], lines: ['핀: 와아! 진짜 있었어요?! 구슬은 제가 가질게요. 목걸이는 모험가님 거예요. 찾은 사람이 임자니까!'] },
    ],
    reward: { xp: 300, items: [['g_fang_neck', 1]] },
  },
  // ───── 인물 개인 이야기 ─────
  {
    id: 's_leona', type: 'story', title: '아버지의 기사단', giver: 'leona', need: 'c2_oath',
    start: ['레오나: ...잠깐 시간 있나. 개인적인 부탁이다.', '레오나: 내 아버지는 20년 전 사라진 발크레스트 기사단의 단장이었다. 옛 전장 묘지의 해골 기사들... 그중 몇은 우리 기사단의 갑옷을 입고 있어.', '레오나: 묘지 가장 깊은 곳에 기사단의 무덤이 있다고 들었다. 거기서 아버지의 흔적을 찾아 줄 수 있겠나.'],
    steps: [
      { do: 'reach', at: [v(PLACES.grave)], r: 10, goal: '옛 전장 묘지 깊은 곳에서 기사단의 흔적 찾기', lines: ['(무너진 비석 사이에 은빛 매 문장이 새겨진 녹슨 방패가 반쯤 묻혀 있다.)', '(방패 안쪽에 긁어 쓴 글씨: 「문은 닫혔다. 우리는 돌아가지 않는다. — G. 발크레스트」)'], item: ['knight_shield', 1] },
      { do: 'kill', kinds: ['skknight'], n: 4, goal: '은빛 매 갑옷을 입은 해골 기사 4기 잠재우기' },
      { do: 'bring', who: 'leona', goal: '기사단 초소의 레오나에게 방패 전하기', items: [['knight_shield', 1]], lines: ['레오나: 이건... 아버지의 방패다. 「우리는 돌아가지 않는다」... 무슨 뜻이지?', '레오나: 아버지는 문 너머로 갔다는 건가. 스스로?', '레오나: ...고맙다. 이 빚은 반드시 갚겠다. 이 투구는 기사단의 예비품이다. 네가 쓰는 게 낫겠지.'] },
    ],
    reward: { gold: 400, xp: 1500, items: [['g_knight_helm', 1]], title: 'a_s_leona' },
  },
  {
    id: 's_felix', type: 'story', title: '학자의 고집', giver: 'felix', need: 'c2_runes',
    start: ['펠릭스: 아, 마침 잘 왔어요! 학원에 보낼 연구 보고서가 있는데, 표본이 모자라요.', '펠릭스: 변이 조각 여섯 개, 그리고 유적 근처 바위에서 드물게 나오는 보랏빛 수정 하나. 부탁해요. 학자는 원래 남을 부려 먹는 법이에요.'],
    steps: [
      { do: 'bring', who: 'felix', goal: '하젤의 펠릭스에게 변이 조각 6개, 보랏빛 수정 1개 가져다주기', items: [['mutant_shard', 6], ['crystal', 1]], lines: ['펠릭스: 완벽해요! 음, 이 수정의 결은... 선돌의 룬과 같은 방향이군요.', '펠릭스: 하나만 더요. 이 수정을 들고 아무 선돌에나 손을 대 봐요. 무슨 일이 일어나는지 알려 주세요.'] },
      { do: 'reach', at: RUNE_STONES.map(v), r: 4, goal: '하젤 둘레의 선돌 중 하나에 수정 대 보기', lines: ['(수정을 선돌에 대자 룬이 희미하게 노래한다. 수정 속에 작은 문 모양의 빛이 떠오른다.)'] },
      { do: 'talk', who: 'felix', goal: '펠릭스에게 본 것 알려 주기', lines: ['펠릭스: 문 모양의 빛이라고요?! 그건... 선돌이 문의 열쇠 구멍 노릇을 했다는 증거예요. 이걸로 논문 세 편은 쓰겠어요!', '펠릭스: 보답으로 학원 술사들이 입는 도포를 드릴게요. 제 건 아니고요, 예비품이에요.'] },
    ],
    reward: { gold: 300, xp: 1200, items: [['g_robe', 1]], title: 'a_s_felix' },
  },
  {
    id: 's_sylvia', type: 'story', title: '지워진 이름', giver: 'sylvia', need: 'c3_end',
    start: ['실비아: 부탁 하나 해도 돼? 정보부엔 비밀로.', '실비아: 검은 돛 잔당 중에 내 옛 동료를 판 놈들이 있어. 해안 야영지에 아직 남아 있대. 여섯만 처리해 줘.', '실비아: 그리고 은신처 안쪽 절벽 아래... 동료가 마지막으로 남긴 게 있을 거야.'],
    steps: [
      { do: 'kill', kinds: ['smuggler', 'corsair'], n: 6, goal: '밀수꾼 야영지의 검은 돛 잔당 6명 처치' },
      { do: 'reach', at: [v(PLACES.cove)], r: 9, goal: '검은 돛 은신처 안쪽 살펴보기', lines: ['(절벽 틈에 작은 은반지가 끼어 있다. 안쪽에 이름이 새겨져 있던 흔적이 있지만, 칼로 긁혀 지워졌다.)'], item: ['sylvia_ring', 1] },
      { do: 'bring', who: 'sylvia', goal: '하젤의 실비아에게 은반지 전하기', items: [['sylvia_ring', 1]], lines: ['실비아: ...이름까지 지웠구나. 정보부에서 사라지면 이름도 함께 사라지거든.', '실비아: 난 기억해. 그걸로 충분해. 고마워. 이건 내가 쓰던 거야. 네가 더 잘 쓸 것 같아.'] },
    ],
    reward: { gold: 350, xp: 1400, weapon: '영웅', title: 'a_s_sylvia' },
  },
  {
    id: 's_bram', type: 'story', title: '등대지기의 부탁', giver: 'bram', need: 'c3_bram',
    start: ['브람: 자네, 등대 얘기 들었나? 백 년 동안 꺼진 적이 없다지. 그런데 요즘 밤마다 불빛이 흔들려.', '브람: 등대지기 영감이 기름 받침을 고쳐야 한다는데 쇳돌이 모자라. 철광석 여섯 개만 구해 주게.'],
    steps: [
      { do: 'bring', who: 'bram', goal: '항구장 브람에게 철광석 6개 가져다주기', items: [['ore', 6]], lines: ['브람: 고맙네! 오늘 안에 수리가 끝날 거야. 밤이 되면 동쪽 잔교 끝에서 등대를 한번 봐 주게.'] },
      { do: 'reach', at: [PIER_END], r: 6, night: true, goal: '밤에 항구 동쪽 잔교 끝에서 등대 불빛 확인하기', lines: ['(밤바다 너머 등대가 다시 힘차게 빛난다. 불빛이 잔교 끝까지 닿아 발밑을 금빛으로 물들인다.)'] },
      { do: 'talk', who: 'bram', goal: '항구장 브람에게 알려 주기', lines: ['브람: 봤나? 그래, 그게 우리 항구의 심장이지. 자네 덕분이네. 이건 항구에서 주는 감사패... 아니, 갑옷이야. 감사패는 배를 못 지키거든!'] },
    ],
    reward: { gold: 500, xp: 1300, items: [['g_chain', 1]], title: 'a_s_bram' },
  },
  {
    id: 's_gordon', type: 'story', title: '바다가 삼킨 그물', giver: 'gordon', need: 'c3_gordon',
    start: ['고든: 해적 놈들이 내 그물을 찢어 놓고 갔어. 사십 년 쓴 그물인데.', '고든: 검은 돛 해적 넷만 혼내 주게. 그리고 붕어 세 마리. 그물 없이 저녁을 굶을 순 없잖나.'],
    steps: [
      { do: 'kill', kinds: ['corsair'], n: 4, goal: '검은 돛 해적 4명 혼내 주기' },
      { do: 'bring', who: 'gordon', goal: '어부 고든에게 은빛 붕어 3마리 가져다주기', items: [['fish', 3]], lines: ['고든: 하하, 이제야 속이 시원하군! 그물은 새로 짜면 돼. 자네 같은 친구가 있으니 바다가 덜 무섭구먼.'] },
    ],
    reward: { gold: 300, xp: 1000, items: [['f_grill', 2]], title: 'a_s_gordon' },
  },
  {
    id: 's_orban', type: 'story', title: '길잡이의 옛길', giver: 'orban', need: 'c4_end',
    start: ['오르반: 동쪽으로 떠나기 전에, 이 늙은이 부탁 하나 들어주겠나.', '오르반: 20년 전, 내가 처음 길잡이 일을 배울 때 다닌 길이 있네. 늑대 언덕, 바위 굴 입구, 그리고 용의 무덤. 차례로 걸어 보게.'],
    steps: [
      { do: 'reach', at: [v(PLACES.wolves)], r: 10, goal: '늑대 언덕에 오르기', lines: ['(언덕 위에서 교역 도시의 성벽이 한눈에 보인다. 오르반이 처음 이 도시를 본 자리일지도 모른다.)'] },
      { do: 'reach', at: [v(PLACES.den)], r: 10, goal: '바위 굴 입구 찾아가기', lines: ['(굴 입구 바위에 오래된 칼자국이 있다. 누군가 길을 표시해 둔 것 같다.)'] },
      { do: 'reach', at: [v(PLACES.dragon)], r: 14, goal: '용의 무덤 찾아가기', lines: ['(용의 무덤 앞에서 바람이 멎는다. 돌 위에 작게 새겨진 이름 셋이 보인다. 하나는 「오르반」이다.)'] },
      { do: 'talk', who: 'orban', goal: '광장의 오르반에게 돌아가기', lines: ['오르반: 이름을 봤나. ...셋이서 다녔지. 나와, 발크레스트, 그리고 한 사람 더.', '오르반: 그 한 사람 이야기는 동쪽에서 하세. 이제 자네도 길잡이야. 이 지도를 가져가게.'] },
    ],
    reward: { gold: 800, xp: 2500, items: [['old_map', 1]], title: 'a_s_orban' },
  },
  // ───── 숨은 연쇄 퀘스트 (표시도 힌트도 없어요) ─────
  {
    id: 'h_bell', type: 'hidden', title: '잊힌 종', giver: '사제 이다', need: 'arrive', talks: 5,
    start: ['이다: ...자주 오시네요. 그럼 이 이야기를 해 드려도 되겠어요.', '이다: 신전 종탑의 종은 백 년 동안 한 번도 울린 적이 없어요. 종추가 없거든요.', '이다: 옛 사제들은 이렇게 적었대요. 「종은 밤에만 대답한다」. 무슨 뜻인지는 아무도 몰라요.'],
    steps: [
      { do: 'reach', at: [BELL], r: 6, night: true, goal: '「종은 밤에만 대답한다」', lines: ['(밤의 종탑 아래. 바람이 불자 빈 종이 낮게 웅웅거린다. 종 안쪽에 긁힌 글씨가 달빛에 드러난다.)', '(「나의 소리는 바다가 처음 삼킨 배에 두고 왔다」)'] },
      { do: 'reach', at: [v(PLACES.wreck)], r: 6, goal: '「바다가 처음 삼킨 배」', lines: ['(세상 서쪽 끝 해변. 반쯤 묻힌 배의 갑판 아래에 녹슨 쇠뭉치가 끼어 있다. 종추다.)'], item: ['bell_clapper', 1] },
      { do: 'bring', who: '대장장이 브론', goal: '녹슨 종추를 되살릴 수 있는 사람 찾기', items: [['bell_clapper', 1], ['ore', 3]], lines: ['브론: 이건... 종추잖아? 백 년은 묵었겠는데. 좋아, 쇳돌 셋이면 새것처럼 살려 주지.', '(브론이 녹을 벗겨 내자 은빛이 드러난다. 「밤에 걸어 보게. 종은 밤에만 대답한다며?」)'], wait: ['브론: 뭔가 들고 왔나 본데... 쇳돌도 좀 있어야 해. 철광석 셋이면 충분하겠어.'] },
      { do: 'reach', at: [BELL], r: 6, night: true, goal: '「종은 밤에만 대답한다」', lines: ['(종추를 걸자, 백 년 만에 종이 운다. 낮고 맑은 소리가 도시 전체로 퍼진다.)', '(소리가 잦아들 무렵, 종 안쪽에서 작은 노리개 하나가 떨어진다. 새벽빛을 머금은 듯 반짝인다.)'] },
    ],
    reward: { xp: 2000, items: [['g_dawnbell', 1]], title: 'a_h_bell' },
  },
]

// ───── 의뢰 게시판 (날마다 바뀌어요) ─────
interface BoardDef { id: string; title: string; need: string; kinds?: string[]; item?: string; n: number; gold: number; xp: number; desc: string }
const BOARD: BoardDef[] = [
  { id: 'b_wolf', title: '늑대 퇴치', need: 'arrive', kinds: ['wolf'], n: 10, gold: 80, xp: 300, desc: '서쪽 들판의 늑대 10마리' },
  { id: 'b_herb', title: '약초 납품', need: 'arrive', item: 'herb', n: 8, gold: 90, xp: 250, desc: '들풀 8개 납품' },
  { id: 'b_ore', title: '광석 납품', need: 'arrive', item: 'ore', n: 8, gold: 110, xp: 280, desc: '철광석 8개 납품' },
  { id: 'b_fish', title: '생선 납품', need: 'arrive', item: 'fish', n: 5, gold: 100, xp: 260, desc: '은빛 붕어 5마리 납품' },
  { id: 'b_meat', title: '고기 납품', need: 'wolves', item: 'meat', n: 6, gold: 90, xp: 240, desc: '짐승 고기 6개 납품' },
  { id: 'b_mutant', title: '유적의 변이체', need: 'portal', kinds: ['mutant'], n: 8, gold: 140, xp: 500, desc: '고대 유적의 변이체 8마리' },
  { id: 'b_shard', title: '변이 조각 회수', need: 'portal', item: 'mutant_shard', n: 6, gold: 200, xp: 600, desc: '변이 조각 6개 납품' },
  { id: 'b_skel', title: '묘지 정화', need: 'c2_hazel', kinds: ['skeleton', 'skknight'], n: 10, gold: 260, xp: 1100, desc: '옛 전장 묘지의 해골 10기' },
  { id: 'b_yeti', title: '설인 사냥', need: 'c2_runes', kinds: ['yeti'], n: 4, gold: 300, xp: 1200, desc: '설산 기슭의 변이 설인 4마리' },
  { id: 'b_pirate', title: '해안 소탕', need: 'c3_gordon', kinds: ['smuggler', 'corsair'], n: 8, gold: 420, xp: 1800, desc: '해안의 밀수꾼과 해적 8명' },
  { id: 'b_mask', title: '숲의 가면', need: 'c4_felix', kinds: ['cultist', 'wraith'], n: 8, gold: 520, xp: 2300, desc: '고요한 숲의 가면 결사 8' },
]
const dayKey = () => new Date().toDateString()
function hash(str: string) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0 }

// ───── 퀘스트에만 쓰는 물건 ─────
const QITEM = (id: string, name: string, desc: string) => { ITEMS[id] = { id, name, type: 'material', rarity: '고급', desc: `${desc} (이야기 물건)`, price: 0 } }
QITEM('lost_crate', '마르코의 짐 상자', '짐꾼 마르코가 떨어뜨린 나무 상자')
QITEM('fin_box', '낡은 깡통', '늑대 언덕 바위 밑에서 나온 깡통')
QITEM('knight_shield', '은빛 매 방패', '발크레스트 기사단의 녹슨 방패')
QITEM('sylvia_ring', '이름 지워진 은반지', '실비아의 옛 동료가 남긴 반지')
QITEM('bell_clapper', '녹슨 종추', '서쪽 끝 난파선에서 찾은 쇠뭉치')
QITEM('old_map', '오르반의 옛 지도', '20년 전 길잡이들이 쓰던 지도. 뒷면에 이름 셋이 적혀 있다')
QITEM('c4_note', '제단의 쪽지', '「보름 밤. 첫 번째 문. 서쪽 왕국이 눈치채기 전에.」')
QITEM('c4_token', '붉은 옻칠 패', '가면 쓴 손님이 떨어뜨린 동쪽 제국의 패')
QITEM('c5_order', '관아의 밀서', '「패는 서쪽 손님에게 넘길 것. 값은 관아가 치른다.」 천룡위와 청하 관아의 인장이 찍혀 있다')
QITEM('c6_spike', '천룡위의 쇠못', '첫째 문 자리에 박혀 있던 붉은 용 문양의 쇠못. 너무 눈에 띄는 곳에 있었다')
QITEM('c7_shard', '가면 문양 봉인석', '동쪽 봉인 기둥에서 떨어진 돌조각. 회색 가면의 문양이 새겨져 있다')
QITEM('crystal_north', '북쪽 변이 결정', '서리 거인의 가슴에서 떨어진 차가운 푸른 결정. 손을 대면 국경의 풍경이 비친다')
QITEM('crystal_west', '서쪽 변이 결정', '모래 군주의 머리에 박혀 있던 붉은 결정. 모래 냄새가 난다')
QITEM('nadia_map', '나디아의 바다 지도', '남쪽 바다 밑 유적이 표시된 낡은 지도. 「값은 나중에」라고 적혀 있다')
QITEM('orban_note', '오르반의 조사 수첩', '오르반이 20년 동안 적어 온 수첩. 마지막 장에 「결정 넷, 동서남북」이라고 적혀 있다')
QITEM('c6_letter', '가면의 지령서', '「첫 문에는 제국의 쇠못을, 둘째 문에는 왕국의 깃털을.」 가면 문양과 청하 관아의 인장')
QITEM('c4_letter', '반쯤 탄 편지', '「…천룡위께 올림. 서쪽의 문돌은 모두 모았사옵니다. 보름 밤, 유적에서…」')
ITEMS.g_dawnbell = { id: 'g_dawnbell', name: '새벽 종 노리개', type: 'armor', gear: 'trinket', rarity: '전설', desc: '백 년 만에 울린 종에서 떨어진 노리개', price: 2000, hp: 10, atk: 8, crit: 4 }

export interface SideHost {
  save: SaveData
  onSideDone?(): void
  talk(lines: string[], done?: () => void): void
  toast(msg: string): void
  give(id: string, n?: number, from?: string): void
  giveGold(n: number): void
  giveWeapon(r: Rarity, slot?: 0 | 1, from?: string): void
  gainXp(n: number): void
  isNight(): boolean
  playerPos(): THREE.Vector3
  persist(): void
  log(msg: string): void
  setDialogOpen(on: boolean): void
  spawnTrial(kind: string, x: number, z: number, level: number): void
  advance(adv: string): void
}

export class SideQuests {
  private reachT = 0
  constructor(private g: SideHost) {
    const s = g.save
    s.side ??= {}
    s.sideDone ??= []
    s.talkN ??= {}
  }

  private get s() { return this.g.save }
  def(id: string) { return SIDE.find((d) => d.id === id)! }
  active() { return Object.keys(this.s.side!).map((id) => this.def(id)).filter(Boolean) }
  step(d: SideDef) { return d.steps[this.s.side![d.id]?.step ?? 0] }

  private available(d: SideDef) {
    const s = this.s
    if (s.side![d.id] || s.sideDone!.includes(d.id) || !passed(s, d.need)) return false
    if (d.type === 'hidden') return (s.talkN![d.giver] ?? 0) >= (d.talks ?? 5)
    if (d.deny && d.deny(s)) return false
    return true
  }

  /** 머리 위 표시: ! 새 부탁, ? 돌려줄 것이 있어요 */
  mark(who: string): '' | '!' | '?' {
    for (const d of this.active()) {
      const st = this.step(d)
      if ((st.do === 'talk' || st.do === 'bring') && st.who === who && d.type !== 'hidden') return '?'
    }
    for (const d of SIDE) if (d.giver === who && d.type !== 'hidden' && this.available(d)) return '!'
    return ''
  }

  /** 말을 걸었을 때. 서브 퀘스트가 이야기를 가져가면 true */
  talk(who: string): boolean {
    const s = this.s
    for (const d of this.active()) {
      const st = this.step(d)
      if (st.do === 'talk' && st.who === who) { this.g.talk(st.lines, () => this.next(d)); return true }
      if (st.do === 'bring' && st.who === who) {
        if (st.items.every(([id, n]) => (s.inv[id] ?? 0) >= n)) {
          for (const [id, n] of st.items) { s.inv[id] -= n; if (s.inv[id] <= 0) delete s.inv[id] }
          this.g.talk(st.lines, () => this.next(d))
        } else this.g.talk(st.wait ?? [`(${st.goal})`])
        return true
      }
    }
    for (const d of SIDE) {
      if (d.giver !== who) continue
      if (d.deny && !s.side![d.id] && !s.sideDone!.includes(d.id)) { const why = d.deny(s); if (why) { this.g.talk([why]); return true } }
      if (!this.available(d)) continue
      this.g.talk(d.start, () => {
        s.side![d.id] = { step: 0, n: 0 }
        this.g.toast(`${d.type === 'hidden' ? '숨은 이야기' : d.type === 'trial' ? '전직 시험' : '서브 퀘스트'} 「${d.title}」을(를) 받았어요`)
        this.g.log(`서브 퀘스트 「${d.title}」: ${this.step(d).goal}`)
        this.g.persist()
      })
      return true
    }
    s.talkN![who] = (s.talkN![who] ?? 0) + 1
    return false
  }

  private next(d: SideDef) {
    const s = this.s
    const cur = s.side![d.id]
    cur.step++; cur.n = 0
    if (cur.step >= d.steps.length) {
      delete s.side![d.id]
      s.sideDone!.push(d.id)
      this.g.onSideDone?.()
      const r = d.reward
      this.g.toast(`${d.type === 'hidden' ? '숨은 이야기' : d.type === 'trial' ? '전직 시험' : '서브 퀘스트'} 「${d.title}」 완료!`)
      if (r.gold) this.g.giveGold(r.gold)
      if (r.xp) this.g.gainXp(r.xp)
      for (const [id, n] of r.items ?? []) this.g.give(id, n, '보상:')
      if (r.weapon) this.g.giveWeapon(r.weapon, undefined, '보상:')
      if (r.adv) this.g.advance(r.adv)
    } else this.g.log(`「${d.title}」 다음 목표: ${this.step(d).goal}`)
    this.g.persist()
  }

  onKill(kind: string) {
    for (const d of this.active()) {
      const st = this.step(d)
      if (st.do !== 'kill' || !st.kinds.includes(kind)) continue
      const cur = this.s.side![d.id]
      cur.n++
      if (cur.n >= st.n) this.next(d)
      else if (cur.n % 2 === 0 || cur.n === st.n - 1) this.g.log(`「${d.title}」 ${cur.n} / ${st.n}`)
    }
    // 게시판 의뢰
    const b = this.board()
    for (const id of Object.keys(b.acc)) {
      const bd = BOARD.find((x) => x.id === id)
      if (!bd?.kinds?.includes(kind) || b.acc[id] >= bd.n) continue
      b.acc[id]++
      if (b.acc[id] === bd.n) this.g.toast(`의뢰 「${bd.title}」을(를) 다 했어요. 게시판에서 보상을 받으세요`)
    }
  }

  /** 도착 확인 (0.4초마다) */
  update(dt: number, busy: boolean) {
    this.reachT += dt
    if (this.reachT < 0.4 || busy) return
    this.reachT = 0
    const p = this.g.playerPos()
    for (const d of this.active()) {
      const st = this.step(d)
      if (st.do !== 'reach' || (st.night && !this.g.isNight())) continue
      if (!st.at.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < st.r)) continue
      this.g.talk(st.lines, () => { if (st.item) this.g.give(st.item[0], st.item[1]); if (st.spawn) { const [x, z] = st.at[0]; this.g.spawnTrial(st.spawn[0], x + 6, z + 6, st.spawn[1]) } this.next(d) })
      return
    }
  }

  // ───── 퀘스트 창에 보여 줄 내용 ─────
  listHtml(esc: (s: string) => string) {
    const s = this.s
    const tag = { req: '부탁', story: '이야기', hidden: '숨은 이야기', trial: '전직 시험' }
    const act = this.active().map((d) => {
      const st = this.step(d)
      const prog = st.do === 'kill' ? ` (${s.side![d.id].n}/${st.n})` : ''
      return `<li><b>${esc(d.title)}</b> <small class="note">${tag[d.type]}</small><br><span class="note">${esc(st.goal)}${prog}</span></li>`
    }).join('')
    const b = this.board()
    const bl = Object.keys(b.acc).map((id) => { const bd = BOARD.find((x) => x.id === id)!; return `<li><b>${esc(bd.title)}</b> <small class="note">의뢰</small><br><span class="note">${esc(bd.desc)}${bd.kinds ? ` (${Math.min(b.acc[id], bd.n)}/${bd.n})` : ''}</span></li>` }).join('')
    const shown = SIDE.filter((d) => d.type !== 'hidden' && d.type !== 'trial')
    const doneN = s.sideDone!.filter((id) => { const t = this.def(id)?.type; return t !== 'hidden' && t !== 'trial' }).length
    return `<h4>서브 퀘스트 <small class="note">${doneN} / ${shown.length} 완료</small></h4>
      <ul class="side">${act + bl || '<li class="note">받은 서브 퀘스트가 없어요. 머리 위에 ! 가 뜬 사람에게 말을 걸어 보세요. 모험가 길드 앞 게시판에도 의뢰가 붙어요.</li>'}</ul>`
  }

  // ───── 의뢰 게시판 ─────
  board() {
    const s = this.s
    const day = dayKey()
    if (!s.board || s.board.day !== day) s.board = { day, acc: {}, done: [] }
    return s.board
  }
  todays() {
    const s = this.s
    const ok = BOARD.filter((b) => passed(s, b.need))
    const seed = hash(dayKey() + s.name)
    const pool = [...ok]
    const out: BoardDef[] = []
    for (let i = 0; i < 3 && pool.length; i++) out.push(pool.splice((seed >>> (i * 5)) % pool.length, 1)[0])
    return out
  }
  private boardGold(b: BoardDef) { return Math.round(b.gold * (1 + this.s.level / 25) * boardBonus(this.s)) }

  openBoard() {
    this.g.setDialogOpen(true)
    if (document.pointerLockElement) document.exitPointerLock()
    const el = document.createElement('div')
    el.className = 'board-ui panel'
    const render = () => {
      const b = this.board()
      el.innerHTML = `<h3>모험가 길드 의뢰 게시판</h3><p class="note">의뢰는 날마다 새로 붙어요. 오늘 끝낸 의뢰는 내일 다시 할 수 있어요.</p>
        ${this.todays().map((bd) => {
          const acc = bd.id in b.acc, done = b.done.includes(bd.id)
          const have = bd.item ? this.s.inv[bd.item] ?? 0 : b.acc[bd.id] ?? 0
          const ready = acc && have >= bd.n
          const btn = done ? '<span class="note">오늘 완료</span>' : !acc ? `<button class="btn sm" data-b="take" data-v="${bd.id}">받기</button>` : ready ? `<button class="btn sm gold" data-b="done" data-v="${bd.id}">보상 받기</button>` : '<span class="note">진행 중</span>'
          return `<div class="bd ${done ? 'off' : ''}"><div><b>${bd.title}</b><br><span class="note">${bd.desc}${acc && !done ? ` · ${Math.min(have, bd.n)}/${bd.n}` : ''}</span><br><small>보상 금화 ${this.boardGold(bd)} · 경험치 ${bd.xp}</small></div>${btn}</div>`
        }).join('')}
        <div class="row"><button class="btn" data-b="close">닫기</button></div>`
    }
    const close = () => { el.remove(); removeEventListener('keydown', onKey, true); this.g.setDialogOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'KeyF') { e.preventDefault(); e.stopPropagation(); close() } }
    el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-b]') as HTMLElement | null
      if (!t) return
      const b = this.board(), id = t.dataset.v ?? ''
      const bd = BOARD.find((x) => x.id === id)
      if (t.dataset.b === 'close') return close()
      if (t.dataset.b === 'take' && bd) { b.acc[id] = 0; this.g.toast(`의뢰 「${bd.title}」을(를) 받았어요`) }
      if (t.dataset.b === 'done' && bd) {
        if (bd.item) { this.s.inv[bd.item] -= bd.n; if (this.s.inv[bd.item] <= 0) delete this.s.inv[bd.item] }
        delete b.acc[id]; b.done.push(id)
        this.s.boardN = (this.s.boardN ?? 0) + 1
        dailyHook.fn?.('board')
        this.g.giveGold(this.boardGold(bd)); this.g.gainXp(bd.xp)
        this.g.toast(`의뢰 「${bd.title}」 완료!`)
      }
      this.g.persist()
      render()
    })
    addEventListener('keydown', onKey, true)
    render()
    document.body.appendChild(el)
  }
}

