// 맵 곳곳의 작은 마을과 숨겨진 왕국: 주민, 소문, 상점, 서브 퀘스트, 비밀 입구
import * as THREE from 'three'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import { getSync } from '../engine/assets'
import { ITEMS, type ItemDef } from '../items'
import { PLACES, REALM_GATE, ISLE, coastZ } from '../world/terrain'
import type { World } from '../world/world'
import type { RealmId } from '../world/realms'
import type { SaveData } from '../save'
import type { SideDef } from './side'
import type { RaceId } from '../data'
import { setMapRealms } from '../ui/mapart'
import type { Anim } from '../char/avatar'

// ───── 마을과 왕국 (주민이 거니는 범위) ─────
export interface TownDef { id: string; name: string; x: number; z: number; r: number; realm?: RealmId; yOff?: number }
export const TOWNS: TownDef[] = [
  { id: 'orsol', name: '밀밭 마을 오르솔', x: PLACES.orsol.x, z: PLACES.orsol.y, r: 10 },
  { id: 'windmere', name: '바람언덕 마을', x: PLACES.windmere.x, z: PLACES.windmere.y, r: 9 },
  { id: 'gull', name: '갈매기 포구', x: PLACES.gull.x - 2, z: PLACES.gull.y - 4, r: 8 },
  { id: 'frost', name: '산골 마을 서리재', x: PLACES.frost.x, z: PLACES.frost.y, r: 8 },
  { id: 'elf', name: '실바레아', x: PLACES.elf.x, z: PLACES.elf.y + 8, r: 26, realm: 'elf' },
  { id: 'dwarf', name: '카락 둠바르', x: PLACES.dwarf.x, z: PLACES.dwarf.y + 10, r: 18, realm: 'dwarf' },
  { id: 'beast', name: '아르간', x: PLACES.beast.x, z: PLACES.beast.y + 6, r: 16, realm: 'beast' },
  { id: 'cheongha', name: '청하성', x: PLACES.cheongha.x, z: PLACES.cheongha.y, r: 34 },
  { id: 'mer', name: '코랄리스', x: PLACES.mer.x, z: PLACES.mer.y + 2, r: 6, realm: 'mer' },
]

export interface FolkDef {
  town: string; name: string; role?: string; body: 'm' | 'f'; race?: RaceId; skin?: string; outfit?: string; style?: 'peasant' | 'ranger'; hat?: number; kid?: boolean
  still?: { x: number; z: number; yaw: number; anim?: Anim }
}
const P = PLACES
const st = (x: number, z: number, yaw = 0, anim: Anim = 'idle') => ({ x, z, yaw, anim })
const MER_SKIN = ['#a8d8d0', '#9cc8e0', '#b8e0d8']
export const FOLK: FolkDef[] = [
  // 오르솔
  { town: 'orsol', name: '촌장 고드윈', role: 'elder', body: 'm', outfit: '#6a5a3a', still: st(P.orsol.x + 3, P.orsol.y + 2, 2.4) },
  { town: 'orsol', name: '농부 메리', body: 'f', outfit: '#c8a050', still: st(P.orsol.x - 30, P.orsol.y - 2, 1.2, 'interact') },
  { town: 'orsol', name: '사냥꾼 브루노', role: 'hunter', body: 'm', style: 'ranger', outfit: '#4a5a3a', still: st(P.orsol.x + 9, P.orsol.y - 8, -2.2, 'fold') },
  { town: 'orsol', name: '방앗간 소녀 틸리', body: 'f', kid: true },
  { town: 'orsol', name: '농부 오웬', body: 'm' }, { town: 'orsol', name: '농부 데이지', body: 'f' }, { town: 'orsol', name: '목동 레온', body: 'm' },
  // 바람언덕
  { town: 'windmere', name: '풍차지기 하랄', body: 'm', outfit: '#8a6a4a', still: st(P.windmere.x - 16, P.windmere.y - 6, 1.9, 'look') },
  { town: 'windmere', name: '할머니 모라', role: 'seer', body: 'f', outfit: '#5a4a6a', still: st(P.windmere.x + 4, P.windmere.y + 4, 3, 'sit') },
  { town: 'windmere', name: '제빵사 페니', role: 'shop_bread', body: 'f', outfit: '#e8d8b8', still: st(P.windmere.x - 6, P.windmere.y + 9, 3.1, 'counter') },
  { town: 'windmere', name: '양봉가 질', body: 'm' }, { town: 'windmere', name: '소년 켄', body: 'm', kid: true }, { town: 'windmere', name: '처녀 리나', body: 'f' },
  // 갈매기 포구
  { town: 'gull', name: '늙은 어부 사일러스', role: 'oldfisher', body: 'm', outfit: '#3a5a6a', hat: 2, still: st(P.gull.x + 2, coastZ(P.gull.x) + 4, Math.PI, 'sit') },
  { town: 'gull', name: '생선 장수 마고', role: 'shop_fish', body: 'f', outfit: '#6a8a9a', still: st(P.gull.x - 6, P.gull.y + 2, Math.PI, 'counter') },
  { town: 'gull', name: '조선공 뎁', body: 'm', still: st(P.gull.x + 9, P.gull.y - 1, -1, 'interact') },
  { town: 'gull', name: '어부 아내 노라', body: 'f' }, { town: 'gull', name: '꼬마 피트', body: 'm', kid: true },
  // 서리재
  { town: 'frost', name: '술 취한 드워프 그림손', role: 'drunk', body: 'm', race: 'dwarf', outfit: '#7a4a2a', still: st(P.frost.x + 2, P.frost.y + 2.4, -2.6, 'sit') },
  { town: 'frost', name: '산지기 우르스', body: 'm', style: 'ranger', outfit: '#3a4a3a', still: st(P.frost.x - 5, P.frost.y + 12, 0, 'fold') },
  { town: 'frost', name: '약초꾼 엘사', body: 'f', outfit: '#5a7a5a' }, { town: 'frost', name: '광부 토비', body: 'm' }, { town: 'frost', name: '여관집 딸 루', body: 'f' },
  // 실바레아 (엘프)
  { town: 'elf', name: '여왕 엘라리엔', role: 'queen', body: 'f', race: 'elf', outfit: '#e8f0ff', still: st(P.elf.x, P.elf.y + 3, 0) },
  { town: 'elf', name: '잎새 상인 필리스', role: 'shop_elf', body: 'f', race: 'elf', outfit: '#6aa87a', still: st(P.elf.x + 12, P.elf.y + 20, -1.2, 'counter') },
  { town: 'elf', name: '활 장인 아에론', role: 'bowyer', body: 'm', race: 'elf', style: 'ranger', outfit: '#4a7a5a', still: st(P.elf.x - 14, P.elf.y + 18, 1.1, 'interact') },
  { town: 'elf', name: '정원사 미르엘', body: 'f', race: 'elf', outfit: '#b8d8a8', still: st(P.elf.x + 7, P.elf.y + 13, -0.5, 'interact') },
  ...['림', '세렌', '나엘', '이실', '타리엘', '오린'].map((n, i) => ({ town: 'elf', name: `엘프 ${n}`, body: (i % 2 ? 'f' : 'm') as 'm' | 'f', race: 'elf' as RaceId })),
  // 카락 둠바르 (드워프)
  { town: 'dwarf', name: '산왕 브롬가르', role: 'king', body: 'm', race: 'dwarf', outfit: '#8a2a2a', still: st(P.dwarf.x, P.dwarf.y - 12, 0) },
  { town: 'dwarf', name: '대장장이 도린다', role: 'shop_dwarf', body: 'f', race: 'dwarf', outfit: '#5a3a2a', still: st(P.dwarf.x - 20, P.dwarf.y + 6.6, 0, 'interact') },
  { town: 'dwarf', name: '광부 대장 발크', role: 'miner', body: 'm', race: 'dwarf', outfit: '#6a6a50', still: st(P.dwarf.x - 26, P.dwarf.y - 6, 1.3, 'fold') },
  { town: 'dwarf', name: '맥주집 주인 헤닝', body: 'm', race: 'dwarf', outfit: '#8a6a3a', still: st(P.dwarf.x + 20, P.dwarf.y + 15, -1.4, 'counter') },
  ...['보르', '그레타', '둘린', '카르나', '토그', '힐다'].map((n, i) => ({ town: 'dwarf', name: `드워프 ${n}`, body: (i % 3 === 1 || i === 5 ? 'f' : 'm') as 'm' | 'f', race: 'dwarf' as RaceId })),
  // 아르간 (수인)
  { town: 'beast', name: '족장 그르나', role: 'chief', body: 'f', race: 'beast', outfit: '#8a3a2a', still: st(P.beast.x, P.beast.y - 11, 0, 'fold') },
  { town: 'beast', name: '무두장이 투칸', role: 'shop_beast', body: 'm', race: 'beast', outfit: '#6a4a2a', still: st(P.beast.x + 14, P.beast.y + 2, -1.6, 'counter') },
  { town: 'beast', name: '사냥꾼 카이라', role: 'tracker', body: 'f', race: 'beast', style: 'ranger', outfit: '#4a5a3a', still: st(P.beast.x - 12, P.beast.y + 12, 1.4, 'look') },
  { town: 'beast', name: '주술사 오마', body: 'm', race: 'beast', outfit: '#3a2a4a', still: st(P.beast.x + 4, P.beast.y + 6, 3.4, 'sit') },
  ...['루크', '세나', '바르', '키키', '모로'].map((n, i) => ({ town: 'beast', name: `수인 ${n}`, body: (i % 2 ? 'f' : 'm') as 'm' | 'f', race: 'beast' as RaceId, kid: i === 3 })),
  // 청하성 (동쪽 제국)
  { town: 'cheongha', name: '수문장 왕패', role: 'eguard', body: 'm', style: 'ranger', outfit: '#8a2a22', still: st(P.egate.x + 4, P.egate.y + 5, -Math.PI / 2, 'fold') },
  { town: 'cheongha', name: '수문장 조운', role: 'eguard', body: 'm', style: 'ranger', outfit: '#8a2a22', still: st(P.egate.x + 4, P.egate.y - 5, -Math.PI / 2) },
  { town: 'cheongha', name: '객잔 주인 소매', role: 'shop_east', body: 'f', outfit: '#c84a3a', still: st(P.cheongha.x + 24, P.cheongha.y + 15.5, Math.PI, 'counter') },
  { town: 'cheongha', name: '약재상 허노인', role: 'shop_herb', body: 'm', outfit: '#5a6a3a', still: st(P.cheongha.x - 30, P.cheongha.y - 9, 0, 'counter') },
  { town: 'cheongha', name: '설서인 장삼', role: 'storyteller', body: 'm', outfit: '#3a3a5a', still: st(P.cheongha.x - 6, P.cheongha.y + 10, 2.6, 'talk') },
  { town: 'cheongha', name: '관병 이순', body: 'm', style: 'ranger', outfit: '#8a2a22', still: st(P.cheongha.x - 28, P.cheongha.y - 21, 0) },
  { town: 'cheongha', name: '관병 마충', body: 'm', style: 'ranger', outfit: '#8a2a22', still: st(P.cheongha.x - 20, P.cheongha.y - 21, 0, 'fold') },
  ...['방물장수 진씨', '떡장수 오씨', '나그네 유생', '젊은 무사 한검', '여협 설화', '꼬마 동동', '비단 상인 왕씨', '아낙 춘향', '스님 혜공', '서생 문수', '꼬마 연이', '노점상 탁씨'].map((n, i) => ({ town: 'cheongha', name: n, body: ([1, 4, 7, 10].includes(i) || i === 3 ? (i === 3 ? 'm' : 'f') : 'm') as 'm' | 'f', kid: n.startsWith('꼬마'), outfit: ['#4a6a8a', '#8a5a3a', '#e8dcc0', '#2a3a4a', '#d8d8e8', '#c8a040', '#8a3a5a', '#e8a0a0', '#c8a868', '#5a5a7a', '#f0c0c8', '#7a6a4a'][i] })),
  // 코랄리스 (인어)
  { town: 'mer', name: '바다 여왕 마리넬', role: 'merqueen', body: 'f', skin: MER_SKIN[0], outfit: '#5ad8d0', still: st(P.mer.x, P.mer.y + 4, Math.PI) },
  { town: 'mer', name: '진주 상인 코랄', role: 'shop_mer', body: 'm', skin: MER_SKIN[1], outfit: '#ff9a8a', still: st(P.mer.x + 10.6, P.mer.y + 12.6, -2.4, 'counter') },
  { town: 'mer', name: '노래꾼 시레나', role: 'singer', body: 'f', skin: MER_SKIN[2], outfit: '#b08aff', still: st(P.mer.x - 10.6, P.mer.y + 12.6, 2.4, 'cheer') },
  { town: 'mer', name: '파수꾼 트리톤', body: 'm', skin: MER_SKIN[0], outfit: '#2a6a8a', style: 'ranger', still: st(P.mer.x + 3, P.mer.y - 5, Math.PI, 'fold') },
  ...['아쿠아', '펄', '마린'].map((n, i) => ({ town: 'mer', name: `인어 ${n}`, body: (i % 2 ? 'm' : 'f') as 'm' | 'f', skin: MER_SKIN[i] })),
]

// 마을별 소문 (힌트는 아주 희미하게만 섞어요)
export const TOWN_LINES: Record<string, string[]> = {
  orsol: [
    '올해 밀은 풍년이에요. 방앗간이 쉴 틈이 없어요.',
    '북쪽 산길 따라 올라가면 서리재가 나와요. 거기 술주정뱅이 드워프 하나가 살죠.',
    '교역 도시까지 짐수레로 반나절이면 가요. 요즘은 가면 쓴 놈들 때문에 다들 조심하지만.',
    '들쥐가 밀을 갉아 먹어서 큰일이에요. 고양이라도 키워야 하나.',
  ],
  windmere: [
    '바람이 세서 풍차가 잘 돌아요. 대신 빨래가 자꾸 날아가요.',
    '북쪽 깊은 숲엔 들어가지 마요. 안개가 걷히질 않아요. 길 잃은 사람이 몇이나 된다고.',
    '이 언덕 꿀은 대륙에서 제일 달아요. 꽃이 많거든요.',
    '동쪽 큰길 너머가 제국 땅이에요. 국경 관문은 아직 닫혀 있대요.',
  ],
  gull: [
    '여기 포구는 작아도 생선은 교역 도시보다 싱싱해요.',
    '동쪽 끝 바다 바위섬들 사이엔 배를 대지 마요. 암초가 많아요.',
    '갈매기들이 유난히 시끄러운 날엔 폭풍이 와요.',
    '우리 할아버지는 바다에서 노래를 들었대요. 다들 술 취한 소리라고 했지만.',
  ],
  frost: [
    '서리재는 산 바로 아래라 여름에도 서늘해요.',
    '저 위 골짜기 끝에 커다란 돌문이 있어요. 아무리 밀어도 꿈쩍도 안 해요.',
    '그림손 영감은 낮이나 밤이나 술이에요. 그래도 손재주는 기가 막혀요.',
    '산에서 내려온 늑대 무리가 요즘 마을 근처를 어슬렁거려요.',
  ],
  cheongha: [
    '서쪽 사람이 다 오네. 관문이 열렸다는 소문이 사실이었군.',
    '요즘 흑풍채 놈들 때문에 동쪽 길로는 장사를 못 해요.',
    '관아의 백리환 나리는... 쉿, 여기선 그 이름 크게 부르지 마요.',
    '황도까지는 말을 타고 보름 길이에요. 그 사이 무림 문파가 셋이나 있죠.',
    '밤에 지붕 위를 달리는 그림자를 봤다는 사람이 있어요. 귀신이 아니라 사람이래요.',
    '청풍문 연무진? 저 광장에서 매일 칼 휘두르는 청년이죠. 실력은 진짜예요.',
  ],
  elf: [
    '바깥 사람을 본 건 백 년 만이에요. 신기하네요.',
    '안개는 우리를 지키는 숨결이에요. 예를 아는 자에게만 길을 열죠.',
    '왕의 나무는 이 숲보다 오래됐어요. 첫 번째 문이 열리기 전부터 여기 있었대요.',
    '달빛 샘에 손을 담그면 마음이 고요해져요.',
  ],
  dwarf: [
    '산의 이름을 아는 자만 문을 열 수 있지. 자네는 누구한테 들었나? ...그림손이군. 그 술꾼.',
    '용암 수로 근처에서 뛰지 마라. 수염 탄다.',
    '우리 망치 소리가 산을 울리면 바깥 사람들은 천둥이라고 하더군.',
    '20년 전 문이 열렸을 때 우리도 봤다. 산 아래가 온통 보랏빛이었지.',
  ],
  beast: [
    '흰 늑대가 너를 데려왔구나. 그럼 손님이다.',
    '우리는 사냥한 만큼만 먹는다. 바깥 사람들은 그걸 잘 모르더군.',
    '협곡 바람이 노래하는 밤엔 조상들이 내려온다고 해.',
    '족장 그르나는 맨손으로 곰을 넘어뜨렸지. 정말이야.',
  ],
  mer: [
    '진주가 길을 열었군요. 바다가 당신을 허락했어요.',
    '물 위에서는 다리로 걷는 게 아직 어색해요. 헤엄이 훨씬 편한데.',
    '석호의 노래가 그치면 큰 폭풍이 온대요.',
    '저 바깥 바다 깊은 곳에도 문이 하나 잠들어 있어요. 아무도 가까이 가지 않죠.',
  ],
}
// 역할별 고정 대사 (말을 걸면 이것부터)
export const ROLE_TALK: Record<string, string[]> = {
  drunk: [
    '그림손: 끄윽... 뭐야, 젊은 친구. 술 한 잔 사 줄 건가?',
    '그림손: 내가 말이야... 산 아래 왕국에서 쫓겨났지. 술 때문에. 끄윽.',
    '그림손: 산의 문은... 힘으로는 안 열려. 이름을 불러야 해. 산의 이름을... 끅.',
    '그림손: 카락... 카락 뭐였더라... 둠... 둠바르! 그래, 둠바르! 문 앞에서 크게 외치면... 끄윽... 비밀이야, 비밀.',
  ],
  seer: [
    '모라: 오냐, 앉으렴. 늙은이 이야기 좀 들어 주겠니.',
    '모라: 북쪽 숲 안개는 사람을 가려 받는단다. 칼을 든 손보다 숙인 고개를 좋아하지.',
    '모라: 달이 떠야 안개가 귀를 연다고 우리 할머니가 그랬어. 낮엔 아무리 빌어도 소용없대.',
  ],
  hunter: [
    '브루노: 북서쪽 붉은 협곡 앞에 바위 무더기가 있어. 밤이면 거기 하얀 늑대가 앉아 있지.',
    '브루노: 활을 겨누면 사라져. 근데 이상하게 옆에 조용히 앉아 있으면 꼬리를 흔든다니까.',
  ],
  storyteller: [
    '장삼: 자, 오늘의 이야기는 20년 전 「문 앞의 세 영웅」이오!',
    '장삼: 서쪽의 은빛 기사, 동쪽의 검성, 그리고 이름 없는 길잡이... 셋이 문 앞에서 칼을 맞대었으니!',
    '장삼: 문이 닫히던 날, 검성은 사라지고 기사는 쓰러지고 길잡이만 살아 돌아왔다 하오. ...다음 이야기는 엽전 한 닢 더!',
  ],
  eguard: ['수문장: 관문은 열렸지만 아무나 들이진 않소. 청운 도장님 손님이라니 지나가시오.'],
  oldfisher: [
    '사일러스: 바다에서 오래 살다 보면 별걸 다 보지.',
    '사일러스: 바다 위 작은 섬 말이야. 밤에 거기 조개가 빛나. 그 안의 진주를 쥔 사람만 바다 노래를 따라갈 수 있대.',
    '사일러스: 노래는 동쪽 바위섬들 쪽에서 들려. 진주가 있으면 바닷가에서 길이 떠오른다지. 흐흐, 늙은이 헛소리야.',
  ],
}

// ───── 왕국 특산품 ─────
const G = (id: string, gear: 'head' | 'body' | 'trinket', name: string, rarity: ItemDef['rarity'], price: number, st: Partial<ItemDef>, desc: string) => { ITEMS[id] = { id, name, type: 'armor', gear, rarity, desc, price, ...st } }
G('g_elf_circlet', 'head', '은잎 머리띠', '희귀', 420, { hp: 5, crit: 5, spd: 3 }, '투구 · 엘프 장인이 은실로 엮은 머리띠')
G('g_elf_cloak', 'body', '안개 망토', '영웅', 900, { hp: 8, def: 8, spd: 8 }, '갑옷 · 입으면 발걸음이 가벼워져요')
G('g_dwarf_helm', 'head', '룬 새긴 투구', '영웅', 880, { hp: 12, def: 16 }, '투구 · 드워프 룬이 새겨진 무거운 투구')
G('g_dwarf_mail', 'body', '산철 갑옷', '영웅', 1100, { hp: 16, def: 22 }, '갑옷 · 산 속 깊은 곳 쇠로 두드린 갑옷')
G('g_beast_mantle', 'body', '대곰 가죽 외투', '희귀', 520, { hp: 10, atk: 5, def: 6 }, '갑옷 · 족장이 쓰러뜨린 곰의 가죽')
G('g_beast_fang', 'trinket', '흰 늑대 송곳니', '영웅', 760, { atk: 8, crit: 5 }, '장신구 · 흰 늑대가 남긴 송곳니')
G('g_mer_pearl', 'trinket', '바다 노래 진주', '영웅', 820, { hp: 8, crit: 4, spd: 4 }, '장신구 · 귀에 대면 파도 소리가 들려요')
G('g_mer_crown', 'head', '산호 관', '희귀', 460, { hp: 6, def: 6, crit: 3 }, '투구 · 붉은 산호로 엮은 관')
const M = (it: ItemDef) => { ITEMS[it.id] = it }
G('g_east_robe', 'body', '청하 무사복', '희귀', 640, { hp: 8, def: 10, spd: 4 }, '갑옷 · 동쪽 무사들이 입는 가벼운 옷')
G('g_jade_pin', 'trinket', '청옥 비녀', '영웅', 900, { crit: 6, atk: 4 }, '장신구 · 맑은 청옥을 깎은 비녀')
M({ id: 'f_dumpling', name: '고기 만두', type: 'food', rarity: '고급', desc: '10분 동안 공격력 +6%', price: 30, buff: { atk: 6 } })
M({ id: 'f_ginseng', name: '산삼 달인 물', type: 'food', rarity: '희귀', desc: '10분 동안 최대 체력 +12%, 회복 속도 +30%', price: 80, buff: { hp: 12, regen: 30 } })
M({ id: 'tide_pearl', name: '물숨 진주', type: 'material', rarity: '전설', desc: '바다 위 작은 섬의 빛나는 조개에서 나온 진주. 쥐고 있으면 바다 노래가 들려요', price: 0 })
M({ id: 'elf_dew', name: '달빛 이슬', type: 'material', rarity: '희귀', desc: '실바레아 달빛 샘가의 꽃잎에 맺힌 이슬', price: 40 })
M({ id: 'mithril', name: '산철 덩이', type: 'material', rarity: '희귀', desc: '드워프만 다룰 줄 아는 가볍고 단단한 쇠', price: 60 })
M({ id: 'hide', name: '질긴 가죽', type: 'material', rarity: '고급', desc: '협곡 짐승의 가죽. 무두질하면 갑옷이 돼요', price: 18 })
M({ id: 'coral', name: '붉은 산호 조각', type: 'material', rarity: '고급', desc: '석호 바닥에서 주운 산호', price: 20 })
M({ id: 'f_honey', name: '바람언덕 꿀빵', type: 'food', rarity: '고급', desc: '10분 동안 공격력 +3%, 회복 속도 +20%', price: 26, buff: { atk: 3, regen: 20 } })
M({ id: 'f_fishsoup', name: '포구 생선탕', type: 'food', rarity: '고급', desc: '10분 동안 최대 체력 +10%', price: 28, buff: { hp: 10 } })
M({ id: 'ale_mug', name: '드워프 흑맥주', type: 'material', rarity: '고급', desc: '향이 진한 흑맥주. 마시라고 있는 건 아니에요... 아마도', price: 15 })
M({ id: 'lost_ring', name: '모라의 결혼반지', type: 'material', rarity: '고급', desc: '풍차 아래 풀숲에서 찾은 낡은 반지', price: 0 })
M({ id: 'red_kite', name: '빨간 연', type: 'material', rarity: '일반', desc: '꼬리에 「동동」이라 쓰인 연', price: 0 })
M({ id: 'beast_totem', name: '조상의 토템 조각', type: 'material', rarity: '희귀', desc: '협곡 어딘가에 흩어져 있던 나무 조각', price: 0 })

// 상인별 물건
export const SHOPS: Record<string, string[]> = {
  smith: ['whetstone', 'ore', 'iron_plate', 'potion'],
  shop_bread: ['f_honey', 'f_stew', 'potion'],
  shop_fish: ['f_fishsoup', 'f_grill', 'potion'],
  shop_elf: ['g_elf_circlet', 'g_elf_cloak', 'elf_dew', 'f_tea', 'potion'],
  shop_dwarf: ['g_dwarf_helm', 'g_dwarf_mail', 'mithril', 'whetstone', 'potion'],
  shop_beast: ['g_beast_mantle', 'hide', 'f_stew', 'potion'],
  shop_east: ['f_dumpling', 'f_tea', 'g_east_robe', 'potion'],
  shop_herb: ['f_ginseng', 'potion', 'herb'],
  shop_mer: ['g_mer_crown', 'coral', 'f_fishsoup', 'potion'],
}

// ───── 마을과 왕국의 서브 퀘스트 ─────
const v = (p: THREE.Vector2): [number, number] => [p.x, p.y]
export const REALM_SIDE: SideDef[] = [
  {
    id: 's_ch_herb', type: 'req', title: '허노인의 약재', giver: '약재상 허노인', need: 'c5_city',
    start: ['허노인: 어허, 서쪽 손님이로군. 마침 잘 왔네. 국경이 막혀 약재가 동났어.', '허노인: 들풀 여섯 줌, 달빛잎 두 장만 구해다 주게. 산삼 달인 물로 갚지.'],
    steps: [{ do: 'bring', who: '약재상 허노인', goal: '청하성의 허노인에게 들풀 6개, 달빛잎 2개 가져다주기', items: [['herb', 6], ['moonleaf', 2]], lines: ['허노인: 좋아, 좋아! 이걸로 마을 아이들 고뿔약을 지을 수 있겠네. 약속한 산삼 물일세.'] }],
    reward: { gold: 220, xp: 1200, items: [['f_ginseng', 3]] },
  },
  {
    id: 's_ch_dong', type: 'req', title: '연못에 빠진 연', giver: '꼬마 동동', need: 'c5_city',
    start: ['동동: 형아(누나)! 내 연이 오층탑 옆 연못에 떨어졌어... 엄마한테 혼난단 말이야.', '동동: 연못가에서 좀 찾아 줘. 빨간 연이야!'],
    steps: [
      { do: 'reach', at: [[P.cheongha.x + 28, P.cheongha.y - 22]], r: 5, goal: '청하성 연못가에서 빨간 연 찾기', lines: ['(연잎 사이에 빨간 연이 걸려 있다. 꼬리에 서툰 글씨로 「동동」이라 써 있다.)'], item: ['red_kite', 1] },
      { do: 'bring', who: '꼬마 동동', goal: '꼬마 동동에게 연 돌려주기', items: [['red_kite', 1]], lines: ['동동: 와아! 고마워! 이거, 내 보물인데... 줄게! (반짝이는 구슬을 건넨다)'] },
    ],
    reward: { gold: 60, xp: 500, items: [['g_jade_pin', 1]] },
  },
  {
    id: 's_ch_story', type: 'story', title: '설서인의 새 이야기', giver: '설서인 장삼', need: 'c5_chief',
    start: ['장삼: 흑풍채를 친 영웅이 바로 당신이오? 이야기 거리로 딱이오!', '장삼: 다만 듣는 이들이 증거를 원하오. 흑풍채 산적 다섯을 더 혼내고, 청운 정자의 도장님 말씀을 한 줄 받아 오시오.'],
    steps: [
      { do: 'kill', kinds: ['bandit'], n: 5, goal: '흑풍채 산적 5명 처치' },
      { do: 'talk', who: 'cheong', goal: '청운 정자의 청운자에게 한마디 듣기', lines: ['청운자: 이야기꾼에게 전하게. "영웅은 이야기 속에만 있다. 사람은 그저 할 일을 할 뿐." ...허허.'] },
      { do: 'talk', who: '설서인 장삼', goal: '청하성 광장의 설서인 장삼에게 돌아가기', lines: ['장삼: 캬, 명문이오! 오늘 밤 이야기는 「서쪽에서 온 손님」이오. 당신 이름, 동쪽 끝까지 퍼질 거요!'] },
    ],
    reward: { gold: 400, xp: 2200, title: 'a_ch_story' },
  },
  {
    id: 's_orsol_rats', type: 'req', title: '밀밭의 불청객', giver: '촌장 고드윈', need: 'arrive',
    start: ['고드윈: 오르솔에 온 걸 환영하네, 모험가. 마침 부탁이 있네.', '고드윈: 밤마다 늑대가 내려와 곳간을 노려. 여섯 마리만 쫓아 주게. 밀 한 톨이 아까운 철이라.'],
    steps: [{ do: 'kill', kinds: ['wolf'], n: 6, goal: '오르솔 근처 늑대 6마리 쫓아내기' }, { do: 'talk', who: '촌장 고드윈', goal: '오르솔의 촌장 고드윈에게 돌아가기', lines: ['고드윈: 허허, 고맙네! 올가을 첫 밀가루로 빵을 구우면 자네 몫도 남겨 두지.'] }],
    reward: { gold: 150, xp: 400, items: [['f_honey', 2]] },
  },
  {
    id: 's_orsol_mill', type: 'req', title: '방앗간 맷돌', giver: '방앗간 소녀 틸리', need: 'arrive',
    start: ['틸리: 언니(오빠)! 방앗간 맷돌 굴대가 부러졌어요. 아빠가 쇠 막대를 새로 달아야 한대요.', '틸리: 철광석 네 개만 구해 주면 대장간에서 만들 수 있대요!'],
    steps: [{ do: 'bring', who: '방앗간 소녀 틸리', goal: '오르솔의 틸리에게 철광석 4개 가져다주기', items: [['ore', 4]], lines: ['틸리: 와, 고마워요! 이걸로 맷돌이 다시 돌아가요. 이건 엄마가 만든 꿀빵이에요!'] }],
    reward: { gold: 80, xp: 260, items: [['f_honey', 3]] },
  },
  {
    id: 's_mora_ring', type: 'req', title: '바람에 날아간 반지', giver: '할머니 모라', need: 'arrive',
    start: ['모라: 아이고, 얘야. 빨래를 널다가 영감이 준 반지를 바람에 날려 버렸지 뭐냐.', '모라: 서쪽 풍차 아래 풀숲 어딘가에 떨어졌을 게야. 눈 밝은 네가 찾아 주련?'],
    steps: [
      { do: 'reach', at: [[P.windmere.x - 20, P.windmere.y - 2]], r: 4, goal: '바람언덕 서쪽 풍차 아래 풀숲 살피기', lines: ['(풀숲 사이에서 작은 금빛이 반짝인다. 닳고 닳은 결혼반지다.)'], item: ['lost_ring', 1] },
      { do: 'bring', who: '할머니 모라', goal: '바람언덕의 할머니 모라에게 반지 돌려주기', items: [['lost_ring', 1]], lines: ['모라: 아아... 이거야, 이거. 고맙구나. 이 할미가 너한테 해 줄 수 있는 건 옛이야기뿐이지만...', '모라: 북쪽 숲 안개 앞에선 칼을 거두렴. 달빛 아래 고개를 숙이면, 혹시 아니?'] },
    ],
    reward: { gold: 120, xp: 380 },
  },
  {
    id: 's_gull_net', type: 'req', title: '찢어진 그물', giver: '생선 장수 마고', need: 'arrive',
    start: ['마고: 어휴, 해적 놈들이 우리 그물을 다 찢어 놨어요. 남쪽 해안에 아직 몇 놈 어슬렁댄대요.', '마고: 밀수꾼이든 해적이든 다섯만 혼내 줘요. 생선탕 한 솥 끓여 놓을게요!'],
    steps: [{ do: 'kill', kinds: ['smuggler', 'corsair'], n: 5, goal: '남쪽 해안의 밀수꾼이나 해적 5명 혼내 주기' }, { do: 'talk', who: '생선 장수 마고', goal: '갈매기 포구의 마고에게 돌아가기', lines: ['마고: 시원하다! 자, 약속한 생선탕이에요. 뜨거우니까 후후 불어 먹어요.'] }],
    reward: { gold: 200, xp: 600, items: [['f_fishsoup', 3]] },
  },
  {
    id: 's_frost_wolf', type: 'req', title: '산에서 내려온 늑대', giver: '산지기 우르스', need: 'c2_hazel',
    start: ['우르스: 산 늑대들이 굶주려서 마을까지 내려와. 설인도 한 놈 섞였다는 소문이야.', '우르스: 늑대 여덟, 설인 하나. 해치워 주면 산지기가 쓰는 두건을 주지.'],
    steps: [{ do: 'kill', kinds: ['wolf'], n: 8, goal: '늑대 8마리 처치' }, { do: 'kill', kinds: ['yeti'], n: 1, goal: '설인 1마리 처치' }, { do: 'talk', who: '산지기 우르스', goal: '서리재의 산지기 우르스에게 돌아가기', lines: ['우르스: 산이 조용해졌군. 고맙다. 이 두건은 늑대 가죽이라 따뜻해.'] }],
    reward: { gold: 260, xp: 900, items: [['g_wolf_hood', 1]] },
  },
  // ── 숨겨진 왕국 ──
  {
    id: 's_elf_dew', type: 'req', title: '시든 달빛 꽃', giver: '정원사 미르엘', need: 'arrive',
    start: ['미르엘: 바깥 손님이군요. 마침 잘 왔어요. 달빛 샘가의 꽃이 시들고 있어요.', '미르엘: 숲 그늘의 달빛잎 세 장과 들풀 다섯 줌이 있으면 다시 살릴 수 있어요.'],
    steps: [{ do: 'bring', who: '정원사 미르엘', goal: '실바레아의 미르엘에게 달빛잎 3개, 들풀 5개 가져다주기', items: [['moonleaf', 3], ['herb', 5]], lines: ['미르엘: 보세요, 꽃잎이 다시 빛나요. 고마워요. 꽃잎에 맺힌 이슬을 나눠 드릴게요.'] }],
    reward: { gold: 180, xp: 700, items: [['elf_dew', 3]] },
  },
  {
    id: 's_elf_bow', type: 'story', title: '안개의 활', giver: '활 장인 아에론', need: 'arrive',
    start: ['아에론: 인간이 여기까지 오다니. 좋아, 실력을 보자.', '아에론: 숲 밖 가면 쓴 자들이 우리 숲을 엿보고 있어. 가면 망령 다섯을 없애고, 그 가면 조각을 가져와. 그럼 인정하지.'],
    steps: [{ do: 'kill', kinds: ['wraith', 'cultist'], n: 5, goal: '가면 결사원이나 가면 망령 5기 처치' }, { do: 'talk', who: '활 장인 아에론', goal: '실바레아의 아에론에게 돌아가기', lines: ['아에론: ...인정하지. 너는 숲의 손님이다. 이 머리띠는 엘프 전사의 증표야.', '아에론: 여왕께서도 너를 보고 싶어 하신다. 왕의 나무 아래로 가 봐.'] }],
    reward: { gold: 300, xp: 1200, items: [['g_elf_circlet', 1]], title: 'a_realm_elf_friend' },
  },
  {
    id: 's_dwarf_ore', type: 'req', title: '산의 심장', giver: '광부 대장 발크', need: 'arrive',
    start: ['발크: 바깥 놈이 여길 다 오고. 그림손 그 술꾼이 또 입을 놀렸군.', '발크: 쓸모 있는 놈인지 보자. 보랏빛 수정 둘, 철광석 열. 산 아래 깊은 갱도를 다시 받쳐야 해.'],
    steps: [{ do: 'bring', who: '광부 대장 발크', goal: '카락 둠바르의 발크에게 보랏빛 수정 2개, 철광석 10개 가져다주기', items: [['crystal', 2], ['ore', 10]], lines: ['발크: 흠, 쓸 만하군. 산철 덩이 몇 개 줄 테니 도린다한테 가 봐. 좋은 걸 만들어 줄 거다.'] }],
    reward: { gold: 260, xp: 900, items: [['mithril', 3]] },
  },
  {
    id: 's_dwarf_grim', type: 'story', title: '술꾼의 귀향', giver: '산왕 브롬가르', need: 'arrive',
    start: ['브롬가르: 그림손이 너에게 산의 이름을 알려 줬다고? ...그 녀석, 아직 살아 있었군.', '브롬가르: 그는 내 동생이다. 20년 전 문이 열린 날, 동료를 구하지 못한 죄책감에 산을 떠났지.', '브롬가르: 이 흑맥주를 전해 다오. "형이 돌아오라 한다"고. 이 말이면 알 거다.'],
    steps: [
      { do: 'talk', who: '술 취한 드워프 그림손', goal: '서리재의 그림손에게 흑맥주와 왕의 말 전하기', lines: ['그림손: ...형님이? 흑맥주... 이건 우리 어머니가 빚던 맛이야.', '그림손: ...끄윽. 아니, 이번엔 술 때문이 아니야. 눈에 먼지가 들어갔어.', '그림손: 고맙네, 젊은 친구. 산에 돌아가겠다고 전해 줘.'] },
      { do: 'talk', who: '산왕 브롬가르', goal: '카락 둠바르의 산왕 브롬가르에게 돌아가기', lines: ['브롬가르: 그가 돌아온다고? ...고맙다, 바깥의 친구여. 이제 너는 산의 손님이다.', '브롬가르: 이 투구를 받아라. 우리 왕가 대장장이가 룬을 새긴 것이다.'] },
    ],
    reward: { gold: 400, xp: 1500, items: [['g_dwarf_helm', 1]], title: 'a_realm_dwarf_friend' },
  },
  {
    id: 's_beast_totem', type: 'req', title: '흩어진 토템', giver: '주술사 오마', need: 'arrive',
    start: ['오마: 폭풍 밤에 조상의 토템이 부서져 날아갔다. 조각 하나가 협곡 북쪽 끝 바위 틈에 박혔어.', '오마: 우리 아이들은 거기까지 못 올라가. 네가 찾아 주겠나?'],
    steps: [
      { do: 'reach', at: [[P.beast.x - 6, P.beast.y - 38]], r: 5, goal: '협곡 북쪽 끝 바위 틈 살피기', lines: ['(바위 틈에 색칠한 나무 조각이 끼어 있다. 늑대 얼굴이 새겨져 있다.)'], item: ['beast_totem', 1] },
      { do: 'bring', who: '주술사 오마', goal: '아르간의 주술사 오마에게 조각 돌려주기', items: [['beast_totem', 1]], lines: ['오마: 조상들이 기뻐하는구나. 받아라, 질긴 가죽이다. 투칸에게 가면 좋은 외투를 지어 줄 거다.'] },
    ],
    reward: { gold: 160, xp: 650, items: [['hide', 4]] },
  },
  {
    id: 's_beast_hunt', type: 'story', title: '족장의 사냥', giver: '족장 그르나', need: 'arrive',
    start: ['그르나: 흰 늑대가 데려온 인간이라. 아르간은 말보다 사냥으로 사람을 본다.', '그르나: 산 위 설인 둘, 그리고 늑대 열. 해 지기 전에 해내면 우리 사냥꾼으로 인정하지.'],
    steps: [{ do: 'kill', kinds: ['yeti'], n: 2, goal: '설인 2마리 사냥' }, { do: 'kill', kinds: ['wolf'], n: 10, goal: '늑대 10마리 사냥' }, { do: 'talk', who: '족장 그르나', goal: '아르간의 족장 그르나에게 돌아가기', lines: ['그르나: 하! 좋은 사냥이다. 이 송곳니를 받아라. 흰 늑대가 너를 고른 이유를 알겠군.'] }],
    reward: { gold: 380, xp: 1500, items: [['g_beast_fang', 1]], title: 'a_realm_beast_friend' },
  },
  {
    id: 's_mer_song', type: 'story', title: '그친 노래', giver: '노래꾼 시레나', need: 'arrive',
    start: ['시레나: 석호의 노래가 약해지고 있어요. 바깥 바다에 검은 돛 무리가 나타난 뒤부터요.', '시레나: 해적 여섯을 쫓아 주세요. 그리고 산호 조각 둘을 가져와 주면, 노래를 다시 이을 수 있어요.'],
    steps: [{ do: 'kill', kinds: ['corsair', 'smuggler'], n: 6, goal: '해적이나 밀수꾼 6명 처치' }, { do: 'bring', who: '노래꾼 시레나', goal: '코랄리스의 시레나에게 붉은 산호 조각 2개 가져다주기', items: [['coral', 2]], lines: ['시레나: 들려요? 석호가 다시 노래해요. 이 진주는 우리 노래가 담긴 거예요. 귀에 대 보세요.'] }],
    reward: { gold: 360, xp: 1400, items: [['g_mer_pearl', 1]], title: 'a_realm_mer_friend' },
  },
]

// ───── 비밀 입구 시스템 ─────
export interface RealmHost {
  save: SaveData
  world: World
  scene: THREE.Scene
  hour(): number
  isNight(): boolean
  emote(): string | null
  playerPos(): THREE.Vector3
  give(id: string, n?: number, from?: string): void
  talk(lines: string[], done?: () => void): void
  banner(t: string, s: string): void
  log(t: string): void
  ring(pos: THREE.Vector3, color: number): void
  shake(a: number): void
  persist(): void
}
const REALM_NAME: Record<RealmId, [string, string]> = {
  elf: ['실바레아', '안개 너머 엘프의 왕국'],
  dwarf: ['카락 둠바르', '산 아래 드워프의 왕국'],
  beast: ['아르간', '붉은 협곡의 수인 부족국'],
  mer: ['코랄리스', '바다 노래의 인어 왕국'],
}
const OPEN_LINES: Record<RealmId, string[]> = {
  elf: ['(달빛 아래 고개를 숙이자, 안개가 숨을 들이쉬듯 갈라진다.)', '(두 그루 흰 나무 사이로 푸른 등불이 줄지어 켜진다. 누군가 노래하듯 속삭인다: "예를 아는 손님이여, 들어오라.")'],
  dwarf: ['(외친 이름이 골짜기를 울린다. 둠... 바르... 바르...)', '(돌문의 룬이 하나씩 푸르게 타오르더니, 산이 신음하듯 문이 양옆으로 갈라진다.)'],
  beast: ['(곁에 앉아 있자 흰 늑대가 고개를 들어 길게 울부짖는다.)', '(협곡 너머에서 수십 개의 울음이 대답하고, 바위 무더기가 안쪽으로 무너져 내린다. 흰 늑대가 꼬리를 흔들며 협곡 안으로 달려간다.)'],
  mer: ['(물숨 진주가 손 안에서 뜨겁게 떨린다. 어디선가 노래가 들린다.)', '(바닷물 아래에서 붉은 산호가 하나씩 솟아올라 바위섬 쪽으로 길을 만든다.)'],
}

export class RealmSys {
  private t = 0
  private wolf: THREE.Object3D | null = null
  private clam: THREE.Mesh
  constructor(private h: RealmHost) {
    // 이미 연 왕국은 열린 채로
    for (const id of ['elf', 'dwarf', 'beast', 'mer'] as RealmId[]) if (h.save.flags?.['realm_' + id]) h.world.openRealm(id, false)
    this.syncMap()
    // 흰 늑대 (밤에만, 협곡 바위 무더기 앞)
    try {
      const w = SkeletonUtils.clone(getSync('enemies/Wolf.glb').scene)
      const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f8, roughness: 0.7, emissive: 0x9ab8ff, emissiveIntensity: 0.25 })
      w.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = white; m.castShadow = true } })
      const box = new THREE.Box3().setFromObject(w), s = 1.3 / Math.max(0.01, box.max.y - box.min.y)
      w.scale.setScalar(s)
      const g = REALM_GATE.beast
      w.position.set(g.x + 3, h.world.groundAt(g.x + 3, g.y + 5), g.y + 5)
      w.rotation.y = Math.PI * 0.85
      w.visible = false
      h.scene.add(w)
      this.wolf = w
    } catch { this.wolf = null }
    // 바다 위 작은 섬의 빛나는 조개
    this.clam = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf2e8e0, emissive: 0xbfa8ff, emissiveIntensity: 0, roughness: 0.4 }))
    this.clam.scale.y = 0.6
    this.clam.position.set(ISLE.x + 1.6, h.world.groundAt(ISLE.x + 1.6, ISLE.z - 1) + 0.05, ISLE.z - 1)
    h.scene.add(this.clam)
  }

  private syncMap() { setMapRealms((['elf', 'dwarf', 'beast', 'mer'] as RealmId[]).filter((k) => this.h.save.flags?.['realm_' + k])) }

  openAll() { for (const id of ['elf', 'dwarf', 'beast', 'mer'] as RealmId[]) if (!this.h.save.flags?.['realm_' + id]) this.open(id) }
  private open(id: RealmId) {
    const s = this.h.save
    const f = (s.flags ??= {})
    if (f['realm_' + id]) return
    f['realm_' + id] = true
    this.h.talk(OPEN_LINES[id], () => {
      this.h.world.openRealm(id, true)
      this.syncMap()
      this.h.shake(0.5)
      const g = REALM_GATE[id]
      this.h.ring(new THREE.Vector3(g.x, this.h.world.groundAt(g.x, g.y), g.y), id === 'elf' ? 0xbfefff : id === 'dwarf' ? 0x6ab8ff : id === 'mer' ? 0xff9a8a : 0xffc06a)
      const [n, sub] = REALM_NAME[id]
      this.h.banner('✦ 숨겨진 왕국을 찾았어요', `${n} · ${sub}`)
      this.h.log(`숨겨진 왕국 「${n}」으로 가는 길이 열렸어요. (${(['elf', 'dwarf', 'beast', 'mer'] as RealmId[]).filter((k) => s.flags?.['realm_' + k]).length} / 4)`)
      this.h.persist()
    })
  }

  /** 채팅에 산의 이름을 외치면 (드워프) */
  chat(text: string) {
    if (!/둠\s*바르/.test(text) || this.h.save.flags?.realm_dwarf) return
    const p = this.h.playerPos(), g = REALM_GATE.dwarf
    if (Math.hypot(p.x - g.x, p.z - g.y) < 16) setTimeout(() => this.open('dwarf'), 700)
  }

  /** 상호작용 (조개 열기) */
  interact(p: THREE.Vector3): { text: string; run: () => void } | null {
    if (this.clam.visible && Math.hypot(p.x - this.clam.position.x, p.z - this.clam.position.z) < 2.2 && this.h.isNight() && !this.h.save.inv.tide_pearl && !this.h.save.flags?.realm_mer)
      return { text: '빛나는 조개 열어 보기', run: () => this.h.talk(['(조개가 저절로 입을 벌린다. 안에서 바닷물처럼 출렁이는 진주가 나온다.)', '(귀에 대자 아주 먼 곳의 노래가 들린다. 동쪽... 바위섬들 쪽이다.)'], () => { this.h.give('tide_pearl', 1); this.h.persist() }) }
    if (this.wolf?.visible && Math.hypot(p.x - this.wolf.position.x, p.z - this.wolf.position.z) < 4)
      return { text: '하얀 늑대', run: () => this.h.talk(['(하얀 늑대가 가만히 이쪽을 본다. 경계하지도, 달아나지도 않는다.)']) }
    return null
  }

  update(dt: number) {
    this.t += dt
    const night = this.h.isNight()
    const f = this.h.save.flags ?? {}
    if (this.wolf) this.wolf.visible = night && !f.realm_beast
    const cm = this.clam.material as THREE.MeshStandardMaterial
    cm.emissiveIntensity = night && !this.h.save.inv.tide_pearl && !f.realm_mer ? 0.9 + Math.sin(this.t * 2) * 0.4 : 0
    if (this.t < 0.5) return
    this.t = 0
    const p = this.h.playerPos(), em = this.h.emote()
    const near = (id: RealmId, r: number) => { const g = REALM_GATE[id]; return Math.hypot(p.x - g.x, p.z - g.y) < r }
    if (!f.realm_elf && night && em === 'interact' && near('elf', 9)) this.open('elf')
    if (!f.realm_beast && night && em === 'sit' && this.wolf && Math.hypot(p.x - this.wolf.position.x, p.z - this.wolf.position.z) < 6) this.open('beast')
    if (!f.realm_mer && this.h.save.inv.tide_pearl && near('mer', 9)) this.open('mer')
  }
}

/** 지금 들어가 있는 마을·왕국 이름 */
export function townZone(p: THREE.Vector3, save: SaveData): { name: string; sub: string } | null {
  const Z: [THREE.Vector2, number, string, string, RealmId?][] = [
    [P.orsol, 34, '밀밭 마을 오르솔', '황금 들녘의 작은 마을'],
    [P.windmere, 34, '바람언덕 마을', '풍차가 도는 언덕'],
    [P.gull, 26, '갈매기 포구', '동쪽 해안의 작은 어촌'],
    [P.frost, 26, '산골 마을 서리재', '북쪽 산맥 아래 마지막 마을'],
    [P.elf, 52, '실바레아', '안개 너머 엘프의 왕국', 'elf'],
    [P.dwarf, 48, '카락 둠바르', '산 아래 드워프의 왕국', 'dwarf'],
    [P.beast, 48, '아르간', '붉은 협곡의 수인 부족국', 'beast'],
    [P.mer, 26, '코랄리스', '바다 노래의 인어 왕국', 'mer'],
  ]
  for (const [c, r, n, s, realm] of Z) if (Math.hypot(p.x - c.x, p.z - c.y) < r) {
    if (realm && !save.flags?.['realm_' + realm]) return realm === 'elf' ? { name: '안개 숲', sub: '걷히지 않는 안개' } : realm === 'mer' ? { name: '동쪽 바위섬', sub: '암초가 많은 바다' } : { name: '북쪽 산맥', sub: '험한 바위산' }
    return { name: n, sub: s }
  }
  const near = (c: THREE.Vector2, r: number) => Math.hypot(p.x - c.x, p.z - c.y) < r
  if (near(REALM_GATE.dwarf, 20)) return { name: '산문 골짜기', sub: '움직이지 않는 거대한 돌문' }
  if (near(REALM_GATE.beast, 22)) return { name: '붉은 협곡 어귀', sub: '무너진 바위 무더기' }
  if (near(P.elf, 100)) return { name: '안개 숲', sub: '북동쪽의 오래된 거목 숲' }
  if (p.z < -300) return { name: '북쪽 산맥', sub: '험한 바위산' }
  return null
}

export const REALM_ZONES = ['밀밭 마을 오르솔', '바람언덕 마을', '갈매기 포구', '산골 마을 서리재', '안개 숲', '북쪽 산맥', '산문 골짜기', '붉은 협곡 어귀', '동쪽 바위섬', '실바레아', '카락 둠바르', '아르간', '코랄리스']
export const REALM_PEOPLE = [
  { id: 'r_grim', name: '그림손', desc: '서리재의 술 취한 드워프. 산 아래 왕국에서 쫓겨났다고 우겨요. 사실은 스스로 떠난 거예요.' },
  { id: 'r_elariel', name: '여왕 엘라리엔', desc: '실바레아의 여왕. 첫 번째 문이 열리기 전의 세상을 기억해요.' },
  { id: 'r_bromgar', name: '산왕 브롬가르', desc: '카락 둠바르의 왕. 무뚝뚝하지만 동생 그림손을 기다려 왔어요.' },
  { id: 'r_grna', name: '족장 그르나', desc: '아르간의 족장. 말보다 사냥으로 사람을 봐요.' },
  { id: 'r_marinel', name: '바다 여왕 마리넬', desc: '코랄리스의 여왕. 바다 깊은 곳에 잠든 문을 지켜요.' },
]
export const realmOpenCount = (s: SaveData) => (['elf', 'dwarf', 'beast', 'mer'] as RealmId[]).filter((k) => s.flags?.['realm_' + k]).length
export { coastZ }
