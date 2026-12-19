// 대륙: 교역 도시 일대(가운데) 바깥으로 펼쳐진 여러 나라, 도시와 마을, 큰길, 호수, 섬, 산맥
// 끝에서 끝까지 걸으면 한 시간쯤 걸리는 넓이예요 (가로 20km, 세로 11km)
import { fbm, ridged, smooth, clamp01 } from './noise'

export const WORLD = { minX: -10400, maxX: 9600, minZ: -8800, maxZ: 2600 }
/** 처음부터 있던 가운데 땅 (교역 도시, 서쪽 들판, 숨겨진 왕국 등). 이 안은 손으로 다듬은 땅이에요 */
export const CORE = { minX: -420, maxX: 560, minZ: -440, maxZ: 270 }
export const BLEND = 300 // 가운데 땅과 대륙 땅이 섞이는 폭

export function coreDist(x: number, z: number) {
  const dx = Math.max(CORE.minX - x, 0, x - CORE.maxX), dz = Math.max(CORE.minZ - z, 0, z - CORE.maxZ)
  return Math.hypot(dx, dz)
}

// ───── 나라 ─────
export type Biome = 'plains' | 'forest' | 'lake' | 'mountain' | 'snow' | 'desert' | 'swamp' | 'east' | 'isle' | 'waste' | 'march'
export interface Nation { id: string; name: string; short: string; x: number; z: number; w: number; biome: Biome; lv: [number, number]; color: string; desc: string; ruler: string }
export const NATIONS: Nation[] = [
  { id: 'trade', name: '교역 도시 일대', short: '교역 도시', x: 0, z: 0, w: 1, biome: 'plains', lv: [1, 10], color: '#c8a46a', desc: '어느 나라에도 속하지 않은 자유 교역 도시와 그 둘레', ruler: '상인 의회' },
  { id: 'west', name: '아르덴 왕국', short: '서쪽 왕국', x: -2700, z: -450, w: 1.35, biome: 'plains', lv: [4, 16], color: '#b0473c', desc: '기사단과 성채의 나라. 넓은 밀밭과 포도원이 펼쳐진 대륙 서쪽의 큰 왕국', ruler: '아르덴 왕실' },
  { id: 'frontier', name: '바람골 개척령', short: '개척령', x: 400, z: -1600, w: 0.9, biome: 'forest', lv: [8, 16], color: '#6a9a4a', desc: '북쪽 고개 너머 숲을 일구는 개척민들의 작은 자치령', ruler: '개척민 회의' },
  { id: 'lake', name: '미레아 호수 공국', short: '호수 공국', x: -1700, z: -2700, w: 1, biome: 'lake', lv: [12, 22], color: '#3d7db5', desc: '대륙에서 가장 큰 호수를 품은 작은 공국. 물빛성과 어부 마을들', ruler: '미레아 공작가' },
  { id: 'march', name: '로렌 변경백령', short: '변경백령', x: -5200, z: -2600, w: 1, biome: 'march', lv: [22, 32], color: '#4c5c3a', desc: '왕국 서북쪽 끝 검은 숲을 지키는 변경백의 땅', ruler: '로렌 변경백' },
  { id: 'mount', name: '그라니트 자유시', short: '자유시', x: 1900, z: -3600, w: 1, biome: 'mountain', lv: [20, 30], color: '#857a70', desc: '용등 산맥 골짜기에 자리 잡은 광부와 장인들의 자유 도시', ruler: '장인 길드' },
  { id: 'east', name: '천룡 제국', short: '동쪽 제국', x: 4300, z: -900, w: 1.35, biome: 'east', lv: [18, 34], color: '#c99a32', desc: '문파와 관아, 대나무 숲과 붉은 누각의 나라. 대륙 동쪽의 큰 제국', ruler: '천룡 황실' },
  { id: 'swamp', name: '모르바스 늪지 연합', short: '늪지 연합', x: 7300, z: 100, w: 0.95, biome: 'swamp', lv: [26, 36], color: '#5d7a3a', desc: '물 위에 기둥을 박아 사는 늪지 사람들의 연합', ruler: '늪지 원로회' },
  { id: 'desert', name: '사하라드 왕국', short: '사막 왕국', x: -8100, z: -700, w: 1.25, biome: 'desert', lv: [30, 40], color: '#d6a256', desc: '서쪽 장벽 너머 모래 바다 위의 오아시스 왕국', ruler: '사하라드 술탄' },
  { id: 'snow', name: '프로스트홀드 부족연합', short: '북방 설원', x: -900, z: -7000, w: 1.35, biome: 'snow', lv: [36, 46], color: '#a9cbe3', desc: '눈보라 속에 사는 북방 부족들의 연합', ruler: '대족장' },
  { id: 'waste', name: '변이 황무지', short: '변이 황무지', x: 3900, z: -5700, w: 1, biome: 'waste', lv: [42, 50], color: '#80509e', desc: '20년 전 차원문이 열렸던 자리. 보랏빛 결정이 땅을 뚫고 솟은 죽음의 땅', ruler: '없음' },
  { id: 'isles', name: '청파 해상연맹', short: '남쪽 군도', x: 1500, z: 1750, w: 0.9, biome: 'isle', lv: [16, 26], color: '#3aa3a3', desc: '남쪽 바다 섬들을 잇는 뱃사람들의 연맹', ruler: '선장 회의' },
]
const NAT = Object.fromEntries(NATIONS.map((n) => [n.id, n])) as Record<string, Nation>
export const nationById = (id: string) => NAT[id]

/** 그 자리가 어느 나라인지 (국경은 노이즈로 구불구불해요) */
export function nationAt(x: number, z: number): Nation {
  if (coreDist(x, z) < 140) return NAT.trade
  const wx = x + (fbm(x * 0.00035 + 3.1, z * 0.00035) - 0.5) * 2200
  const wz = z + (fbm(x * 0.00035 - 7.3, z * 0.00035 + 1.7) - 0.5) * 2200
  let best = NAT.trade, bd = Infinity
  for (const n of NATIONS) {
    if (n.id === 'trade') continue
    const d = Math.hypot(wx - n.x, wz - n.z) / n.w
    if (d < bd) { bd = d; best = n }
  }
  return best
}

// ───── 도시와 마을 ─────
export type TownKind = 'capital' | 'town' | 'village' | 'camp' | 'port' | 'sect' | 'fort' | 'inn' | 'hut'
export type TownStyle = 'west' | 'frontier' | 'lake' | 'march' | 'mountain' | 'east' | 'swamp' | 'desert' | 'snow' | 'isle' | 'waste'
export interface CTown { id: string; name: string; x: number; z: number; r: number; kind: TownKind; style: TownStyle; nation: string; desc: string; y: number; port?: boolean; isle?: boolean }
const T = (id: string, name: string, x: number, z: number, r: number, kind: TownKind, style: TownStyle, nation: string, desc: string, o: { port?: boolean; isle?: boolean } = {}): CTown => ({ id, name, x, z, r, kind, style, nation, desc, y: 0, ...o })
export const CTOWNS: CTown[] = [
  // 서쪽 왕국
  T('lumina', '왕도 루미나', -3300, -650, 150, 'capital', 'west', 'west', '아르덴 왕국의 수도. 흰 성벽과 왕성, 기사단 본부가 있어요'),
  T('rosevale', '들장미 마을', -950, -70, 34, 'village', 'west', 'west', '서쪽 큰길 첫 마을. 울타리마다 들장미가 피어요'),
  T('silverford', '은빛여울', -1750, -270, 48, 'town', 'west', 'west', '여울가 장터 마을. 서쪽 큰길의 쉼터'),
  T('greyfont', '성채 마을 그레이폰트', -2450, -1150, 46, 'town', 'west', 'west', '회색 돌 성채를 둘러싼 북쪽 길목 마을'),
  T('berin', '포도원 마을 베린', -2650, 180, 36, 'village', 'west', 'west', '남쪽 언덕 포도원 마을. 왕도의 포도주가 여기서 나요'),
  T('solen', '항구 마을 솔렌', -4300, 0, 50, 'port', 'west', 'west', '서쪽 왕국의 항구. 남쪽 군도로 가는 배가 떠요', { port: true }),
  T('irongate', '아이언게이트 요새', -5650, -420, 44, 'fort', 'west', 'west', '사막으로 넘어가는 서쪽 장벽 고개를 지키는 요새'),
  // 개척령
  T('windvale', '개척 마을 바람골', 430, -1550, 46, 'town', 'frontier', 'frontier', '북쪽 고개를 넘으면 나오는 개척민들의 통나무 마을'),
  T('lumber', '벌목 야영지', -250, -1950, 28, 'camp', 'frontier', 'frontier', '숲을 베어 내는 벌목꾼들의 야영지'),
  T('northpass', '북쪽 고개 초소', 60, -820, 26, 'fort', 'frontier', 'frontier', '교역 도시 북쪽 산맥을 넘는 고갯길의 초소'),
  // 호수 공국
  T('mirea', '물빛성 미레아', -1550, -2200, 120, 'capital', 'lake', 'lake', '미레아 공국의 수도. 큰 호수 남쪽 기슭의 하얀 성'),
  T('reedvil', '갈대 마을', -2400, -2950, 34, 'village', 'lake', 'lake', '호수 서쪽 갈대밭 마을'),
  T('linvil', '어부 마을 린', -1020, -3000, 34, 'village', 'lake', 'lake', '호수 동쪽 기슭의 어부 마을'),
  // 변경백령
  T('loren', '로렌 성', -5200, -2600, 110, 'capital', 'march', 'march', '검은 숲 가장자리를 지키는 변경백의 성'),
  T('blackwood', '검은숲 마을', -4400, -3250, 34, 'village', 'march', 'march', '해가 잘 들지 않는 깊은 숲속 마을'),
  T('hunters', '사냥꾼 야영지', -4650, -1500, 26, 'camp', 'march', 'march', '변경백령 사냥꾼들이 모이는 야영지'),
  // 자유시
  T('granit', '자유시 그라니트', 1900, -3600, 120, 'capital', 'mountain', 'mount', '용등 산맥 골짜기의 돌 도시. 대장장이와 광부의 도시'),
  T('deeprock', '광산 마을 딥로크', 2600, -3050, 36, 'village', 'mountain', 'mount', '산허리 갱도 입구에 붙은 광산 마을'),
  T('restpass', '고개 쉼터', 1150, -2650, 26, 'inn', 'mountain', 'mount', '산길 나그네가 쉬어 가는 작은 쉼터'),
  // 동쪽 제국
  T('tiangyeong', '황도 천경', 4300, -900, 170, 'capital', 'east', 'east', '천룡 제국의 수도. 붉은 궁궐과 거대한 누각의 도시'),
  T('bamboo', '죽림촌', 1500, -260, 36, 'village', 'east', 'east', '대나무 숲속의 조용한 마을'),
  T('relay', '역참 마을 마두', 2800, -560, 44, 'town', 'east', 'east', '제국 큰길의 역참. 파발마가 쉬어 가요'),
  T('sect', '운무산 문파', 5600, -2250, 60, 'sect', 'east', 'east', '구름 낀 산기슭의 무림 문파. 무공을 닦는 사람들이 모여요'),
  T('haeun', '항구 도시 해운', 5200, 0, 70, 'port', 'east', 'east', '제국의 남쪽 항구. 군도로 가는 배가 떠요', { port: true }),
  T('murim', '무림 객잔', 3500, -1600, 22, 'inn', 'east', 'east', '강호의 소문이 모이는 객잔'),
  // 늪지 연합
  T('morvas', '모르바스', 7300, 150, 100, 'capital', 'swamp', 'swamp', '늪 위에 기둥을 박아 지은 수상 도시'),
  T('mossvil', '이끼 마을', 6350, -520, 34, 'village', 'swamp', 'swamp', '이끼 낀 나무다리로 이어진 마을'),
  T('witch', '마녀의 오두막', 8200, -350, 16, 'hut', 'swamp', 'swamp', '늪 깊은 곳의 외딴 오두막'),
  // 사막 왕국
  T('sahrad', '사하라드', -8100, -700, 150, 'capital', 'desert', 'desert', '모래 바다 한가운데 오아시스 위의 왕도'),
  T('caravan', '모래바람 교역소', -6750, -200, 40, 'town', 'desert', 'desert', '장벽을 넘은 대상들이 처음 쉬는 교역소'),
  T('oasisvil', '오아시스 마을', -9050, -1750, 34, 'village', 'desert', 'desert', '야자수 그늘의 작은 오아시스 마을'),
  // 북방 설원
  T('skald', '빙하요새 스칼드', -900, -7000, 120, 'capital', 'snow', 'snow', '얼음 절벽 아래 통나무 성채. 부족연합의 대회당이 있어요'),
  T('wolfpaw', '늑대발 마을', -1800, -6200, 36, 'village', 'snow', 'snow', '설원 남쪽 끝의 사냥꾼 마을'),
  T('frostcamp', '서리 야영지', 250, -6050, 26, 'camp', 'snow', 'snow', '눈보라를 피하는 순록 유목민의 야영지'),
  // 남쪽 군도
  T('coralport', '산호항', 1600, 1560, 90, 'capital', 'isle', 'isles', '청파 해상연맹의 수도. 큰 섬 북쪽 항구', { port: true, isle: true }),
  T('pearl', '진주섬 마을', -1300, 1760, 40, 'village', 'isle', 'isles', '진주를 캐는 해녀들의 섬 마을', { port: true, isle: true }),
  T('turtle', '거북섬', 4300, 1500, 34, 'village', 'isle', 'isles', '거북 모양 섬의 작은 어촌', { port: true, isle: true }),
  // 변이 황무지
  T('bastion', '최후의 보루', 3200, -4700, 50, 'fort', 'waste', 'waste', '황무지 끝을 지키는 성채. 변이체 사냥꾼들이 모여요'),
]
export const townById = (id: string) => CTOWNS.find((t) => t.id === id)

// ───── 호수와 섬 ─────
export interface Lake { id: string; name: string; x: number; z: number; r: number; y: number }
export const LAKES: Lake[] = [
  { id: 'mirea', name: '미레아 호', x: -1750, z: -2900, r: 470, y: 0 },
  { id: 'mirror', name: '거울호', x: -3650, z: -1550, r: 170, y: 0 },
  { id: 'frost', name: '서리호', x: -400, z: -6300, r: 240, y: 0 },
  { id: 'jade', name: '비취호', x: 5150, z: -1750, r: 200, y: 0 },
  { id: 'summit', name: '산정호', x: 2350, z: -4000, r: 120, y: 0 },
  { id: 'oasis', name: '사하라드 오아시스', x: -7780, z: -1000, r: 75, y: 0 },
]
export interface Isle { x: number; z: number; r: number; h: number }
export const ISLES: Isle[] = [
  { x: 1600, z: 1820, r: 360, h: 26 },
  { x: -1300, z: 1930, r: 230, h: 18 },
  { x: 4300, z: 1650, r: 200, h: 16 },
  { x: 2700, z: 2200, r: 110, h: 10 },
  { x: -3100, z: 1500, r: 140, h: 12 },
  { x: 6400, z: 1800, r: 160, h: 14 },
]

// ───── 산맥 (선분 둘레로 솟아요) ─────
type Range = [number, number, number, number, number, number] // ax az bx bz 폭 높이
const RANGES: Range[] = [
  [-1300, -600, 1200, -560, 300, 80], // 교역 도시 북쪽 장벽
  [-3600, -4100, -600, -4500, 650, 170], // 용등 산맥 서쪽
  [-600, -4500, 1200, -4300, 600, 190],
  [1000, -4200, 3300, -2600, 560, 160], // 그라니트를 품은 동쪽 줄기
  [-6300, -3200, -6050, 800, 430, 150], // 서쪽 장벽 (사막과 왕국 사이)
  [4300, -2700, 7600, -2300, 600, 170], // 운무산
  [-6300, -3600, -4200, -4100, 500, 110], // 변경백령 북쪽 언덕
  [2600, -6600, 5800, -5200, 500, 120], // 황무지 바위 능선
  [-10400, -8500, 9600, -8500, 900, 320], // 북쪽 끝 설산
  [-4000, -7800, 3500, -7800, 650, 200],
  [9500, -8000, 9500, 2000, 700, 210], // 동쪽 끝
  [-10300, -8000, -10300, 2000, 600, 130], // 서쪽 끝 모래 절벽
]
function segD(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const abx = bx - ax, abz = bz - az
  const t = clamp01(((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz || 1))
  return Math.hypot(x - ax - abx * t, z - az - abz * t)
}
export function mountainAmt(x: number, z: number) {
  let m = 0
  for (const r of RANGES) {
    if (x < Math.min(r[0], r[2]) - r[4] || x > Math.max(r[0], r[2]) + r[4] || z < Math.min(r[1], r[3]) - r[4] || z > Math.max(r[1], r[3]) + r[4]) continue
    const d = segD(x, z, r[0], r[1], r[2], r[3])
    if (d < r[4]) m = Math.max(m, r[5] * smooth(1 - d / r[4]))
  }
  return m
}

// ───── 땅의 성격 (부드럽게 바뀌어요) ─────
export const desertK = (x: number, _z: number) => smooth(clamp01((-6050 - x) / 650))
export const snowK = (_x: number, z: number) => smooth(clamp01((-5300 - z) / 900))
export const swampK = (x: number, z: number) => smooth(clamp01((x - 5900) / 800)) * smooth(clamp01((z + 1400) / 800))
export const wasteK = (x: number, z: number) => smooth(clamp01(1 - Math.hypot(x - 3900, (z + 5700) * 1.2) / 1900))
export const eastK = (x: number, z: number) => smooth(clamp01((x - 800) / 900)) * (1 - swampK(x, z)) * (1 - wasteK(x, z))
export const marchK = (x: number, z: number) => smooth(clamp01(1 - Math.hypot(x + 5100, z + 2800) / 1500))
export const forestK = (x: number, z: number) => clamp01((fbm(x * 0.0016 + 21, z * 0.0016 - 3) - 0.42) * 3.2 + marchK(x, z) * 0.6 + smooth(clamp01(1 - Math.hypot(x - 400, z + 1700) / 1200)) * 0.35)

// ───── 해안선 ─────
export function coastMacro(x: number) {
  return 380 + 0.055 * Math.abs(x) + Math.sin(x * 0.0011) * 160 + (fbm(x * 0.0018 + 2, 7.3) - 0.5) * 300
}

// ───── 큰길 ─────
// 항구 마을은 해안선에 맞춰 자리를 잡아요
for (const t of CTOWNS) if (t.port && !t.isle) t.z = Math.round(coastMacro(t.x) - t.r * 0.75)
const at = (id: string): [number, number] => { const t = townById(id)!; return [t.x, t.z] }
export const ROADS: [number, number][][] = [
  // 서쪽 큰길: 기사단 초소 → 들장미 → 은빛여울 → 왕도 → 아이언게이트 → 장벽 고개 → 교역소 → 사하라드
  [[-215, -30], [-390, -24], [-650, -45], at('rosevale'), [-1300, -150], at('silverford'), [-2250, -400], [-2800, -540], at('lumina'), [-3950, -560], [-4650, -470], at('irongate'), [-6150, -330], at('caravan'), [-7350, -420], at('sahrad')],
  [at('lumina'), [-3600, -200], [-4000, -40], at('solen')],
  [[-2800, -540], [-2700, -150], at('berin')],
  [at('lumina'), [-2950, -900], at('greyfont'), [-2050, -1650], at('mirea')],
  [at('lumina'), [-3900, -1250], at('hunters'), [-5000, -2000], at('loren'), at('blackwood')],
  // 북쪽 고개: 고요한 숲 → 고개 초소 → 바람골
  [[6, -250], [40, -330], [62, -470], at('northpass'), [250, -1150], at('windvale')],
  [at('windvale'), [780, -2100], at('restpass'), [1550, -3150], at('granit')],
  [at('windvale'), at('lumber'), [-900, -2150], at('mirea')],
  // 호수 동쪽 기슭 → 북쪽 설원
  [at('mirea'), [-1000, -2450], at('linvil'), [-1100, -3800], [-1300, -4700], [-1550, -5500], at('wolfpaw'), [-1300, -6650], at('skald')],
  [at('mirea'), [-2250, -2420], at('reedvil')],
  [at('skald'), [-300, -6500], at('frostcamp')],
  // 동쪽 큰길: 청하성 → 죽림촌 → 역참 → 황도 → 늪지
  [[494, -24], [760, -70], [1100, -170], at('bamboo'), [2150, -420], at('relay'), [3500, -760], at('tiangyeong'), [5000, -700], [5750, -480], at('mossvil'), [6900, -200], at('morvas')],
  [at('tiangyeong'), [4750, -300], at('haeun')],
  [at('tiangyeong'), [4950, -1550], at('sect')],
  [at('tiangyeong'), at('murim'), [2950, -2350], at('deeprock'), at('granit')],
  [at('granit'), [2550, -4150], at('bastion'), [3900, -5300]],
  [at('morvas'), [7900, -150], at('witch')],
  [at('sahrad'), [-8600, -1250], at('oasisvil')],
]
// 빠른 거리 계산용 격자
const RG = 200
const roadGrid = new Map<number, number[]>()
const SEGS: number[] = [] // ax az bx bz
{
  for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) {
    const s = SEGS.length / 4
    SEGS.push(r[i][0], r[i][1], r[i + 1][0], r[i + 1][1])
    const x0 = Math.floor((Math.min(r[i][0], r[i + 1][0]) - 40) / RG), x1 = Math.floor((Math.max(r[i][0], r[i + 1][0]) + 40) / RG)
    const z0 = Math.floor((Math.min(r[i][1], r[i + 1][1]) - 40) / RG), z1 = Math.floor((Math.max(r[i][1], r[i + 1][1]) + 40) / RG)
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      // 선분과 먼 칸은 넣지 않아요
      const mx = (cx + 0.5) * RG, mz = (cz + 0.5) * RG
      if (segD(mx, mz, r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]) > RG * 0.75 + 40) continue
      const k = cx * 100003 + cz
      let l = roadGrid.get(k)
      if (!l) roadGrid.set(k, (l = []))
      l.push(s)
    }
  }
}
/** 가장 가까운 큰길까지 거리 (40m 넘으면 Infinity) */
export function roadDist(x: number, z: number) {
  const l = roadGrid.get(Math.floor(x / RG) * 100003 + Math.floor(z / RG))
  if (!l) return Infinity
  let d = Infinity
  for (const s of l) { const v = segD(x, z, SEGS[s * 4], SEGS[s * 4 + 1], SEGS[s * 4 + 2], SEGS[s * 4 + 3]); if (v < d) d = v }
  return d
}
/** 큰길 선분 (지도 그리기용) */
export function roadSegs() { return SEGS }

// ───── 이름난 곳 (탐험 거리) ─────
export interface Landmark { id: string; name: string; x: number; z: number; kind: 'giant' | 'tower' | 'shrine' | 'nest' | 'crystal' | 'pyramid' | 'cave' | 'wreck' | 'statues' | 'wall' | 'temple' | 'elder'; desc: string }
export const LANDMARKS: Landmark[] = [
  { id: 'giant', name: '거인의 무덤', x: -3800, z: -2080, kind: 'giant', desc: '쓰러진 거인의 뼈가 언덕처럼 누운 곳' },
  { id: 'tower', name: '잊힌 마법탑', x: -5750, z: -1850, kind: 'tower', desc: '꼭대기가 무너진 옛 마법사의 탑' },
  { id: 'starshrine', name: '별의 제단', x: 850, z: -3150, kind: 'shrine', desc: '밤하늘을 올려다보던 옛 제단' },
  { id: 'nest', name: '용의 둥지', x: 3400, z: -3450, kind: 'nest', desc: '산꼭대기의 거대한 둥지. 무언가가 아직 산다' },
  { id: 'crystal1', name: '결정 폐허', x: 4300, z: -5300, kind: 'crystal', desc: '보랏빛 결정에 먹힌 옛 도시' },
  { id: 'crystal2', name: '붉은 첨탑', x: 3150, z: -5950, kind: 'crystal', desc: '하늘을 찌르는 붉은 결정 기둥' },
  { id: 'pyramid', name: '모래 피라미드', x: -8900, z: 150, kind: 'pyramid', desc: '모래에 반쯤 묻힌 옛 왕의 무덤' },
  { id: 'icecave', name: '얼음 동굴', x: -250, z: -7300, kind: 'cave', desc: '얼어붙은 폭포 뒤에 숨은 동굴' },
  { id: 'wreck2', name: '해골 난파선', x: -5000, z: 0, kind: 'wreck', desc: '서쪽 바닷가에 얹힌 해적선' },
  { id: 'statues', name: '석상 정원', x: -1400, z: -1250, kind: 'statues', desc: '이름 모를 영웅들의 석상이 늘어선 언덕' },
  { id: 'greatwall', name: '무너진 장성', x: 3000, z: -1900, kind: 'wall', desc: '옛 제국이 쌓다 버린 장성' },
  { id: 'sunken', name: '가라앉은 신전', x: 7600, z: -950, kind: 'temple', desc: '늪 밑으로 반쯤 가라앉은 신전' },
  { id: 'elder', name: '천년 고목', x: -4100, z: -3700, kind: 'elder', desc: '검은 숲 가장 깊은 곳의 거대한 나무' },
]
for (const l of LANDMARKS) if (l.kind === 'wreck') l.z = Math.round(coastMacro(l.x) - 10)

// ───── 높이 ─────
function baseH(x: number, z: number) {
  return 9 + (fbm(x * 0.00065 + 11.3, z * 0.00065 - 4.1) - 0.45) * 40 + (fbm(x * 0.0024 + 3, z * 0.0024 + 9) - 0.5) * 16
}
function floorH(h: number) { return h < 3 ? 2.2 + 0.8 * Math.exp(h - 3) : h }
/** 길이 지나가는 높이 (산은 뺀 낮은 땅) */
export function roadLevel(x: number, z: number) {
  const sk = swampK(x, z)
  return floorH(baseH(x, z)) * (1 - sk) + 1.7 * sk
}
function rawMacro(x: number, z: number) {
  let h = baseH(x, z)
  const m = mountainAmt(x, z)
  if (m > 0) h += m * (0.3 + 0.7 * ridged(x * 0.0021 + 5.7, z * 0.0021 - 1.3))
  h += (fbm(x * 0.018 + 7, z * 0.018) - 0.5) * 5 + (fbm(x * 0.07, z * 0.07) - 0.5) * 1.1
  const dk = desertK(x, z)
  if (dk > 0) h += dk * (Math.pow(Math.abs(Math.sin((x * 0.55 + z * 0.83) * 0.011 + fbm(x * 0.0015, z * 0.0015) * 9)), 1.5) * 10 - 3)
  const sk = swampK(x, z)
  h = floorH(h)
  if (sk > 0) h = h * (1 - sk) + (1.05 + (fbm(x * 0.022 + 3, z * 0.022) - 0.5) * 2.6) * sk
  return h
}
// 도시 높이와 호수 물높이는 한 번만 정해요
for (const t of CTOWNS) {
  if (t.isle) { t.y = 2.4; continue }
  if (t.port) { t.y = 1.6; continue }
  t.y = roadLevel(t.x, t.z) + Math.min(40, mountainAmt(t.x, t.z) * 0.2)
}
for (const l of LAKES) l.y = roadLevel(l.x, l.z) - 1.2

/** 호수 테두리를 구불구불하게: 1보다 작으면 물속 */
export function lakeN(l: Lake, x: number, z: number) {
  return Math.hypot(x - l.x, z - l.z) / (l.r * (0.82 + 0.36 * fbm(x * 0.003 + l.x * 0.01, z * 0.003)))
}
export function lakeAt(x: number, z: number, k = 1) {
  for (const l of LAKES) { if (Math.abs(x - l.x) > l.r * 1.3 || Math.abs(z - l.z) > l.r * 1.3) continue; if (lakeN(l, x, z) < k) return l }
  return null
}
export function isleN(i: Isle, x: number, z: number) {
  return Math.hypot(x - i.x, z - i.z) / (i.r * (0.75 + 0.5 * fbm(x * 0.004 + i.x * 0.01, z * 0.004)))
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
function flattenTo(h: number, x: number, z: number, cx: number, cz: number, r: number, y: number, band = 60) {
  const d = Math.hypot(x - cx, z - cz)
  if (d < r) return y
  if (d < r + band) return lerp(y, h, smooth((d - r) / band))
  return h
}

/** 대륙 땅 높이 (가운데 땅 바깥) */
export function macroHeight(x: number, z: number, coastZ: number): number {
  let h = rawMacro(x, z)
  // 큰길: 산을 깎아 고갯길을 내요
  const rd = roadDist(x, z)
  if (rd < 22) h = lerp(roadLevel(x, z), h, smooth(clamp01((rd - 3.5) / 18)))
  // 도시와 마을
  for (const t of CTOWNS) {
    if (t.isle || Math.abs(x - t.x) > t.r + 70 || Math.abs(z - t.z) > t.r + 70) continue
    h = flattenTo(h, x, z, t.x, t.z, t.r, t.y, 70)
  }
  for (const l of LANDMARKS) if (Math.abs(x - l.x) < 70 && Math.abs(z - l.z) < 70 && l.kind !== 'wreck' && l.kind !== 'nest') h = flattenTo(h, x, z, l.x, l.z, 24, roadLevel(l.x, l.z) + 1, 40)
  // 호수
  for (const l of LAKES) {
    if (Math.abs(x - l.x) > l.r * 1.6 || Math.abs(z - l.z) > l.r * 1.6) continue
    const n = lakeN(l, x, z)
    if (n < 1) h = Math.min(h, l.y - 0.8 - 7 * smooth(clamp01((1 - n) * 3)))
    else if (n < 1.3) h = lerp(l.y + 0.4, Math.max(h, l.y + 0.4), smooth((n - 1) / 0.3))
  }
  // 바다: 모래사장으로 낮아지다가 물속으로
  const sd = z - coastZ
  if (sd > -70) {
    h = lerp(h, 0.6, smooth(clamp01((sd + 70) / 70)))
    if (sd > 0) h = 0.6 - Math.min(16, sd * 0.05 + sd * sd * 0.0004)
  }
  // 섬
  if (z > 1000) for (const i of ISLES) {
    if (Math.abs(x - i.x) > i.r * 1.4 || Math.abs(z - i.z) > i.r * 1.4) continue
    const n = isleN(i, x, z)
    if (n < 1) {
      const k = 1 - n
      const ih = 0.6 + Math.pow(k, 0.8) * i.h * (0.6 + 0.8 * fbm(x * 0.01, z * 0.01)) - (k < 0.08 ? (0.08 - k) * 20 : 0)
      h = Math.max(h, ih)
    }
  }
  for (const t of CTOWNS) {
    if (!t.isle || Math.abs(x - t.x) > t.r + 50 || Math.abs(z - t.z) > t.r + 50) continue
    if (h > 0.2) h = flattenTo(h, x, z, t.x, t.z, t.r, t.y, 50)
  }
  return h
}

/** 지도·미니맵에 보일 곳 (도시와 마을) 중 (x,z)에 있는 것 */
export function townAt(x: number, z: number, pad = 0) {
  for (const t of CTOWNS) if (Math.abs(x - t.x) < t.r + pad && Math.abs(z - t.z) < t.r + pad && Math.hypot(x - t.x, z - t.z) < t.r + pad) return t
  return null
}
/** 이 자리 몬스터 수준 */
export function levelAt(x: number, z: number) {
  const n = nationAt(x, z)
  const d = Math.min(1, coreDist(x, z) / 2500)
  return Math.round(lerp(n.lv[0], n.lv[1], 0.35 + 0.65 * d * (0.6 + 0.4 * fbm(x * 0.001, z * 0.001))))
}
