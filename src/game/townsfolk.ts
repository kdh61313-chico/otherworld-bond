import * as THREE from 'three'
import { disposeSkeletons } from '../engine/dispose'
import { FOLK, TOWNS, TOWN_LINES, ROLE_TALK } from './realms'
import type { RaceId } from '../data'
import { Avatar, HAIR_COLORS, SKIN_TONES, OUTFIT_COLORS, type Anim } from '../char/avatar'
import type { Look } from '../save'
import type { World } from '../world/world'
import { PLACES, WALL_R } from '../world/terrain'
import { cityNav, SPOTS, PIERS, PIER_END, DECK_Y } from '../world/city'
import type { CTown } from '../world/continent'
import type { FolkSpec } from '../world/stream'
import { NATION_LINES, MASTER_IDLE } from './nationlines'
import { PERF } from '../engine/perf'

// 마을 사람들. 교역 도시 거리를 따라 자유롭게 오가고, 말을 걸면 진행에 맞는 소문을 들려줘요
const LINES_CH1 = [
  '요즘 서쪽 들판 늑대들 눈빛이 이상해요. 밤에는 성문 밖에 안 나가요.',
  '동쪽 제국 상단이 이번 달엔 안 왔어요. 국경이 시끄럽다나 봐요.',
  '오르반 영감? 젊을 땐 대륙에서 제일가는 모험가였대요. 지금은 광장에서 꾸벅꾸벅 졸지만요.',
  '광장 샘물은 마시면 몸이 가벼워진대요. 믿거나 말거나.',
  '서쪽 끝 유적엔 가지 마세요. 옛날부터 거긴 공기가 무거워요.',
  '서문 시장엔 없는 게 없어요. 동쪽 비단부터 북쪽 모피까지!',
  '여관 푸른 닻의 생선 스튜는 꼭 먹어 봐요. 항구에서 막 잡은 걸로 끓여요.',
  '서문 밖으로 한참 가면 왕국 국경 관문이 나와요. 거기부터는 서쪽 왕국 땅이죠.',
  '이 도시는 어느 나라 것도 아니에요. 그래서 다들 여기서 장사를 하죠.',
  '북문 밖 고요한 숲엔 사슴이 많대요. 길들이면 타고 다닐 수도 있다던데.',
]
const LINES_CH2 = [
  '북쪽 하젤 마을 사람들이 피난을 고민한대요. 묘지에서 해골이 걸어 나온다나.',
  '은빛 매 문장 말이에요? 발크레스트 기사단... 20년 전에 통째로 사라졌죠.',
  '학원 교수가 하젤에 와 있대요. 돌덩이만 보면 눈이 반짝이는 사람이라던데.',
  '용의 무덤에 진짜 용 뼈가 있다니까요! 우리 할아버지가 봤대요.',
  '요즘 왕국 정보부 사람들이 교역 도시에도 돌아다녀요. 조심해요.',
]
const LINES_CH3 = [
  '밤마다 검은 돛 단 배가 항구 밖을 지나간대요. 불도 안 켜고요.',
  '창고 일꾼 둘이 사흘째 안 보여요. 다들 쉬쉬하는데... 무서워요.',
  '부두에 보랏빛 나는 상자가 있다는 소문 들었어요? 만지면 손이 저린대요.',
  '항구장 브람 아저씨 요즘 잠을 못 잔대요. 배가 자꾸 사라진다고.',
]
const LINES_CH4 = [
  '기사단 초소가 털렸다면서요? 회색 가면을 쓴 놈들이래요. 소름 끼쳐.',
  '북문 밖 고요한 숲에서 밤마다 보랏빛이 깜빡인대요. 나무꾼들이 숲에 안 들어가요.',
  '오늘이 보름이래요. 우리 할머니가 보름엔 유적 쪽으로 가지 말랬는데...',
  '동쪽 제국 상단 배가 요즘 항구에 안 들어와요. 뭔가 낌새가 이상해요.',
  '모험가 길드 게시판 봤어요? 날마다 의뢰가 새로 붙어요. 돈벌이로 그만이죠.',
]
const ROLE_LINES: Record<string, string[]> = {
  stable: ['말은 사람보다 먼저 날씨를 알아요. 오늘은 맑겠네요.', '오르반 영감이 말 한 마리를 맡겨 뒀어요. 1장을 마치면 받아 갈 수 있대요.', '말 등에 오르면 G로 내리면 돼요. 가끔 잊어버리는 사람이 있더라고요.', '이 녀석이 갈색이, 저 녀석이 바람이에요. 바람이는 사과를 좋아해요.'],
  vendor: ['구경만 해도 돼요! 서쪽 사과, 동쪽 비단, 남쪽 바다 생선까지 다 있어요.', '오늘 들어온 물건이에요. 이 가격은 오늘뿐이에요!', '동쪽 길이 막혀서 향신료 값이 두 배가 됐어요.', '모험가 양반, 회복약은 광장 상인에게 가 보세요. 우린 먹을 거 팔아요.', '서문 시장에 없는 건 바다 밑 진주랑 용의 비늘뿐이라고요!'],
  guard: ['성문은 해 지면 반만 열어요. 늦게 다니지 마세요.', '수상한 사람 보면 경비대에 알려 줘요.', '요즘 서쪽 왕국 기사들이 자주 오가요. 무슨 일이 있긴 한가 봐요.'],
  knight: ['여기부터는 서쪽 왕국 땅이다. 소란 피우지 말도록.', '레오나 경은 기사단 초소에 계신다. 큰길을 따라 서쪽으로 가라.', '교역 도시 사람이군. 통행은 자유지만 무기는 함부로 꺼내지 마라.'],
  sailor: ['바다는 거짓말을 안 해요. 사람이 하지.', '동쪽 항로가 막혀서 다들 남쪽으로 돌아가요.', '저 등대 불은 백 년 동안 한 번도 안 꺼졌대요.'],
  fisher: ['오늘은 고등어가 잘 올라와요. 하나 사 갈래요?', '서쪽 해안엔 동굴이 많아요. 옛날엔 해적 소굴이었죠.'],
  smith: ['칼날은 두드릴수록 단단해져요. 사람도 마찬가지고.', '좋은 광석 있으면 가져와요. 값은 잘 쳐 줄게.'],
  inn: ['어서 와요, 푸른 닻이에요! 오늘 스튜는 대구로 끓였어요.', '2층 방은 바다가 보여요. 하룻밤 어때요?'],
  priest: ['빛이 당신 길을 비추기를.', '요즘 기도하러 오는 사람이 부쩍 늘었어요. 다들 불안한가 봐요.'],
  worker: ['어이쿠, 비켜 줘요! 짐 지나갑니다!', '이 상자들 오늘 안에 다 실어야 해요. 허리가 끊어지겠네.'],
  kid: ['모험가예요? 칼 한 번만 만져 봐도 돼요?', '나중에 크면 나도 오르반 할아버지처럼 모험가 될 거예요!'],
  bard: ['♪ 두 나라 사이 작은 도시에, 바람과 사람이 쉬어 가네~', '노래 한 곡 들려줄까요? 동전 한 닢이면 충분해요.'],
}
const LINES_HAZEL = [
  '레오나 님이 오신 뒤로 밤에 잠을 좀 자요.',
  '설산 쪽에서 내려오는 바람이 차가워졌어요. 설인이 내려왔다는 소문도 있고요.',
  '묘지에 묻힌 건 20년 전 전쟁 때 병사들이에요. 다들 이 마을 사람 가족이었죠.',
  '선돌은 옛날부터 그 자리에 서 있었어요. 아이들이 올라가서 놀곤 했는데.',
]

const GIVEN_M = ['한스', '브론', '토르', '오스카', '하멜', '칼', '에릭', '루카', '오토', '마르코', '벤', '이반', '피터', '울프', '다닐', '요한', '세르', '노아', '테오', '빅토르']
const GIVEN_F = ['마르타', '엘라', '리사', '미나', '안나', '소피', '헬가', '로사', '니나', '클라라', '에바', '릴리', '마야', '베라', '이다', '루시']
const JOBS = ['짐꾼', '빵집', '여행자', '꽃 파는', '상인', '선원', '하녀', '학자', '순례자', '양치기', '사냥꾼', '재봉사', '마부', '견습생', '약초상', '음유시인']

interface Walker {
  avatar: Avatar; pos: THREE.Vector3; label: HTMLDivElement
  town: string; name: string; role: string; seed: number; realm?: string
  // 걷는 사람: 길찾기 경로
  route: THREE.Vector3[]; wait: number; speed: number; stuckT: number; last: THREE.Vector3
  // 서 있는 사람
  still?: { yaw: number; anim: Anim }
  talkT?: number
  home?: { x: number; z: number; r: number; nation: string }
}

export class Townsfolk {
  walkers: Walker[] = []
  private rnd = 11
  private rand = () => ((this.rnd = (this.rnd * 16807) % 2147483647) / 2147483647)
  private nav = cityNav()

  constructor(private scene: THREE.Scene, private world: World, private layer: HTMLElement, quality: 'low' | 'high' = 'high') {
    const rand = this.rand
    // 교역 도시를 걷는 사람들
    const n = quality === 'high' ? 34 : PERF.potato ? 9 : 18
    for (let k = 0; k < n; k++) {
      const node = this.nav.nodes[Math.floor(rand() * this.nav.nodes.length)]
      const body = rand() < 0.5 ? 'm' : 'f'
      const job = JOBS[k % JOBS.length]
      const given = body === 'm' ? GIVEN_M[k % GIVEN_M.length] : GIVEN_F[k % GIVEN_F.length]
      const kid = k % 11 === 7
      this.add({ town: 'city', name: kid ? `꼬마 ${given}` : `${job} ${given}`, role: kid ? 'kid' : job === '선원' ? 'sailor' : job === '음유시인' ? 'bard' : '', body, x: node.x, z: node.y, kid })
    }
    // 자리를 지키는 사람들
    const S = (name: string, role: string, x: number, z: number, yaw: number, anim: Anim = 'idle', o: Partial<{ body: 'm' | 'f'; outfit: string; style: 'peasant' | 'ranger'; town: Walker['town']; hat: number }> = {}) =>
      this.add({ town: o.town ?? 'city', name, role, body: o.body ?? 'm', x, z, still: { yaw, anim }, outfit: o.outfit, style: o.style, hat: o.hat })
    const W = WALL_R - 4
    S('경비병 토르', 'guard', -W, 6, -Math.PI / 2, 'idle', { outfit: '#a8302f', style: 'ranger' })
    S('경비병 울프', 'guard', -W, -6, -Math.PI / 2, 'fold', { outfit: '#a8302f', style: 'ranger' })
    S('경비병 다닐', 'guard', W, 6, Math.PI / 2, 'idle', { outfit: '#a8302f', style: 'ranger' })
    S('경비병 헬가', 'guard', W, -6, Math.PI / 2, 'fold', { outfit: '#a8302f', style: 'ranger', body: 'f' })
    S('경비병 세르', 'guard', 6, -W, Math.PI, 'idle', { outfit: '#a8302f', style: 'ranger' })
    S('대장장이 브론', 'smith', SPOTS.forge.x + 1.1, SPOTS.forge.z + 0.2, -Math.PI / 2, 'interact', { outfit: '#5a4030' })
    S('여관 주인 로사', 'inn', SPOTS.innDoor.x - 2.5, SPOTS.innDoor.z - 1.4, Math.PI, 'counter', { body: 'f', outfit: '#3a6a9a' })
    S('사제 이다', 'priest', SPOTS.templeDoor.x + 2.2, SPOTS.templeDoor.z + 0.8, 0, 'idle', { body: 'f', outfit: '#f2ede0' })
    S('길드 접수원 미아', 'guildclerk', 22, -14.4, Math.PI, 'counter', { body: 'f', outfit: '#8a2a2a' })
    S('상인 길드장 올리버', 'merchantguild', -29.7, 53.0, Math.PI, 'fold', { outfit: '#6a4a1a', hat: 7 })
    S('음유시인 테오', 'bard', -9, 11, 2.3, 'cheer', { outfit: '#8a3a8a', hat: 7 })
    // 서문 시장 상인들: 노점마다 주인이 서 있어요
    const VEND = ['과일 장수 니나', '옷감 상인 오렌', '그릇 장수 투베', '향신료 상인 자밀', '생선 장수 고르', '빵집 마르타', '꽃 파는 리엔', '장신구 상인 베니']
    let vi = 0
    for (const z of [11, 25]) for (let x = -64; x <= -46; x += 6) { const ry = z < 18 ? Math.PI : 0; S(VEND[vi % VEND.length], 'vendor', x, z + (z < 18 ? 1.3 : -1.3), ry, vi % 3 ? 'counter' : 'idle', { body: vi % 2 ? 'f' : 'm', outfit: ['#a8402f', '#2f6a9a', '#c79a2c', '#6a3c8a'][vi % 4] }); vi++ }
    S('마부 에단', 'stable', -83, 16.5, Math.PI, 'interact', { outfit: '#6a4a2a', hat: 2 })
    S('마구간지기 루시', 'stable', -88, 18, Math.PI - 0.5, 'idle', { body: 'f', outfit: '#5a6a3a' })
    S('행상 쿠바', 'vendor', -62, 19.4, Math.PI, 'sit', { outfit: '#6a5a2a' })
    S('행상 야라', 'vendor', -48, 19.4, Math.PI, 'sit', { body: 'f', outfit: '#3a6a3a' })
    S('어부 한스', 'fisher', PIERS[1] + 2.2, PIER_END - 8, Math.PI / 2, 'sit', { outfit: '#4a6a7a', hat: 2 })
    S('어부 엘라', 'fisher', PIERS[3] - 1.6, PIER_END - 3, 0, 'look', { body: 'f', outfit: '#6a7a5a' })
    S('짐꾼 마르코', 'worker', -32, 55, -0.4, 'interact', { outfit: '#8a6a4a' })
    S('짐꾼 요한', 'worker', 46, 54.6, 0.3, 'interact', { outfit: '#7a5a3a' })
    S('선원 빅토르', 'sailor', -26, 70, 0.4, 'fold', { outfit: '#2a3a5a', hat: 7 })
    // 서쪽 왕국 국경 관문의 기사 둘
    S('왕국 기사', 'knight', PLACES.bgate.x + 2.5, PLACES.bgate.y + 4.6, Math.PI / 2, 'idle', { town: 'post', outfit: '#c8d8ff', style: 'ranger' })
    S('왕국 기사', 'knight', PLACES.bgate.x + 2.5, PLACES.bgate.y - 4.6, Math.PI / 2, 'fold', { town: 'post', outfit: '#c8d8ff', style: 'ranger', body: 'f' })
    S('왕국 기사', 'knight', PLACES.watch.x + 6, PLACES.watch.y - 6, 1.2, 'idle', { town: 'post', outfit: '#c8d8ff', style: 'ranger' })
    // 하젤 주민 (우물 둘레를 거닐어요)
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7
      this.add({ town: 'hazel', name: ['농부 하멜', '양치기 미나', '소년 핀', '할머니 베라'][k], role: '', body: k % 2 ? 'f' : 'm', x: PLACES.border.x + Math.cos(a) * 9, z: PLACES.border.y + Math.sin(a) * 9, kid: k === 2 })
    }
  }

  /** 맵 곳곳의 마을과 숨겨진 왕국 주민 */
  addRealmFolk(quality: 'low' | 'high') {
    for (const f of FOLK) {
      const t = TOWNS.find((k) => k.id === f.town)!
      if (!f.still && quality === 'low' && this.rand() < (PERF.potato ? 0.75 : 0.4)) continue
      const a = this.rand() * Math.PI * 2, r = this.rand() * t.r
      this.add({
        town: f.town, name: f.name, role: f.role ?? '', body: f.body, kid: f.kid, race: f.race, skin: f.skin, realm: t.realm,
        x: f.still ? f.still.x : t.x + Math.cos(a) * r, z: f.still ? f.still.z : t.z + Math.sin(a) * r,
        still: f.still ? { yaw: f.still.yaw, anim: f.still.anim ?? 'idle' } : undefined, outfit: f.outfit, style: f.style, hat: f.hat,
      })
    }
  }
  /** 아직 열리지 않은 왕국의 주민은 숨겨요 */
  hiddenRealm: (realm: string) => boolean = () => false

  /** 대륙 도시가 지어지면 주민을 불러와요 (멀어지면 치워요) */
  addTown(t: CTown, specs: FolkSpec[]) {
    for (const f of specs) {
      this.add({ town: t.id, name: f.name, role: f.role, body: f.body, x: f.x, z: f.z, kid: f.kid, outfit: f.outfit, style: f.style, hat: f.hat, still: f.wander ? undefined : { yaw: f.yaw ?? 0, anim: (f.anim ?? 'idle') as Anim } })
      this.walkers[this.walkers.length - 1].home = { x: t.x, z: t.z, r: Math.max(10, t.r * 0.6), nation: t.nation }
    }
  }
  removeTown(id: string) {
    this.walkers = this.walkers.filter((w) => { if (w.town !== id) return true; w.avatar.root.removeFromParent(); disposeSkeletons(w.avatar.root); w.label.remove(); return false })
  }

  private add(o: { town: Walker['town']; name: string; role: string; body: 'm' | 'f'; x: number; z: number; kid?: boolean; still?: Walker['still']; outfit?: string; style?: 'peasant' | 'ranger'; hat?: number; race?: RaceId; skin?: string; realm?: string }) {
    const rand = this.rand
    const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]
    const hatRoll = rand()
    const look: Look = {
      model: 0, body: o.body, style: o.style ?? (rand() < 0.6 ? 'peasant' : 'ranger'), hairStyle: Math.floor(rand() * (o.body === 'm' ? 6 : 5)),
      beard: o.body === 'm' && !o.kid && (o.race === 'dwarf' ? rand() < 0.95 : rand() < 0.35), hair: pick(HAIR_COLORS), skin: o.skin ?? pick(SKIN_TONES), outfit: o.outfit ?? pick(OUTFIT_COLORS),
      height: (o.kid ? 0.78 : 0.92 + rand() * 0.14) * (o.race === 'dwarf' ? 0.78 : o.race === 'elf' ? 1.06 : 1),
      acc: { hat: o.hat ?? (hatRoll < 0.12 ? 7 : hatRoll < 0.2 ? 4 : hatRoll < 0.26 ? 6 : 0), belt: rand() < 0.4 },
      colors: { legs: pick(OUTFIT_COLORS), feet: pick(['#3a2a1a', '#5a4030', '#2a2420']) },
    } as Look
    const avatar = new Avatar(look, o.race ?? 'human')
    avatar.root.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = false })
    const pos = new THREE.Vector3(o.x, this.world.groundAt(o.x, o.z), o.z)
    avatar.root.position.copy(pos)
    if (o.still) { avatar.root.rotation.y = o.still.yaw; avatar.play(o.still.anim, true) } else avatar.play('idle')
    this.scene.add(avatar.root)
    const label = document.createElement('div')
    label.className = 'name-tag npc-tag folk'
    label.textContent = o.name
    this.layer.appendChild(label)
    this.walkers.push({
      avatar, pos, label, town: o.town, name: o.name, role: o.role, seed: this.walkers.length * 3, realm: o.realm,
      route: [], wait: rand() * 4, speed: (o.kid ? 1.7 : 1.15) + rand() * 0.35, stuckT: 0, last: pos.clone(), still: o.still,
    })
  }

  /** 머리 위 ! ? 표시 */
  setMarks(fn: (name: string) => string) { for (const w of this.walkers) { const m = fn(w.name); if (w.label.dataset.mark !== m) w.label.dataset.mark = m } }

  /** 가까운 주민 (말 걸기용) */
  near(p: THREE.Vector3, r = 2.6) {
    let best: Walker | null = null, bd = r
    for (const w of this.walkers) { if (!w.avatar.root.visible) continue; const d = w.pos.distanceTo(p); if (d < bd) { bd = d; best = w } }
    return best
  }
  // 말을 걸면 멈춰서 이쪽을 봐요
  face(w: Walker, p: THREE.Vector3) { w.talkT = 6; w.avatar.root.rotation.y = Math.atan2(p.x - w.pos.x, p.z - w.pos.z); if (!w.still) w.avatar.play('idle') }

  line(w: Walker, chapter: number) {
    let pool: string[]
    if (w.town === 'hazel') pool = LINES_HAZEL
    else if (w.home && w.role === 'master') { w.seed++; return `${w.name}: ${MASTER_IDLE[w.seed % MASTER_IDLE.length]}` }
    else if (w.home && !(w.role && (ROLE_TALK[w.role] || ROLE_LINES[w.role]))) pool = NATION_LINES[w.home.nation] ?? LINES_CH1
    else if (w.role && ROLE_TALK[w.role]) { const L = ROLE_TALK[w.role]; const i = Math.min(w.seed, L.length - 1); w.seed++; return L[i] }
    else if (TOWN_LINES[w.town]) pool = TOWN_LINES[w.town]
    else if (w.role && ROLE_LINES[w.role]) pool = ROLE_LINES[w.role]
    else pool = chapter >= 4 ? [...LINES_CH4, ...LINES_CH3.slice(2), ...LINES_CH1.slice(5)] : chapter >= 3 ? [...LINES_CH3, ...LINES_CH1.slice(5)] : chapter >= 2 ? [...LINES_CH2, ...LINES_CH1.slice(4)] : LINES_CH1
    w.seed++
    return `${w.name}: ${pool[w.seed % pool.length]}`
  }

  // 그물 위 가장 가까운 점에서 목적지까지 (너비 우선 탐색)
  private plan(w: Walker) {
    const { nodes, adj } = this.nav
    let start = 0, best = Infinity
    for (let i = 0; i < nodes.length; i++) { const d = Math.hypot(nodes[i].x - w.pos.x, nodes[i].y - w.pos.z); if (d < best) { best = d; start = i } }
    const goal = Math.floor(this.rand() * nodes.length)
    const prev = new Int32Array(nodes.length).fill(-1)
    prev[start] = start
    const q = [start]
    for (let qi = 0; qi < q.length && prev[goal] < 0; qi++) for (const nb of adj[q[qi]]) if (prev[nb] < 0) { prev[nb] = q[qi]; q.push(nb) }
    if (prev[goal] < 0) return
    const path: number[] = []
    for (let c = goal; c !== start; c = prev[c]) path.push(c)
    path.push(start)
    path.reverse()
    // 길 가운데만 걷지 않게 옆으로 조금씩 비켜요
    const side = (this.rand() - 0.5) * 3
    w.route = path.map((i, k) => {
      const a = nodes[i], b2 = nodes[path[Math.min(k + 1, path.length - 1)]], b0 = nodes[path[Math.max(k - 1, 0)]]
      const dx = b2.x - b0.x, dz = b2.y - b0.y, l = Math.hypot(dx, dz) || 1
      const x = a.x + (-dz / l) * side, z = a.y + (dx / l) * side
      return new THREE.Vector3(x, 0, z)
    })
  }

  update(dt: number, player: THREE.Vector3, camera: THREE.Camera) {
    const v = new THREE.Vector3()
    for (const w of this.walkers) {
      const d = w.pos.distanceTo(player)
      const vis = d < 85 && !(w.realm && this.hiddenRealm(w.realm))
      w.avatar.root.visible = vis
      if (!vis) { w.label.style.display = 'none'; if (!w.still && w.town === 'city' && d < 260) this.step(w, dt, false); continue }
      // 플레이어가 가까이 오면 멈춰서 쳐다봐요
      if (w.talkT && w.talkT > 0) w.talkT -= dt
      if (d < 2.6 || (w.talkT ?? 0) > 0) {
        if (!w.still) w.avatar.play('idle')
        const cur = w.avatar.root.rotation.y
        let diff = Math.atan2(player.x - w.pos.x, player.z - w.pos.z) - cur
        diff = Math.atan2(Math.sin(diff), Math.cos(diff))
        w.avatar.root.rotation.y = cur + diff * Math.min(1, dt * 5)
      } else if (w.still) {
        const cur = w.avatar.root.rotation.y
        let diff = w.still.yaw - cur
        diff = Math.atan2(Math.sin(diff), Math.cos(diff))
        w.avatar.root.rotation.y = cur + diff * Math.min(1, dt * 3)
      } else this.step(w, dt, true)
      w.avatar.root.position.copy(w.pos)
      w.avatar.update(d < 40 ? dt : dt) // 멀리 있어도 멈춘 채 미끄러지지 않게
      v.copy(w.pos).setY(w.pos.y + w.avatar.height + 0.3).project(camera)
      const show = v.z < 1 && d < 14
      w.label.style.display = show ? 'block' : 'none'
      if (show) w.label.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`
    }
  }

  private step(w: Walker, dt: number, anim: boolean) {
    if (w.wait > 0) {
      w.wait -= dt
      if (anim) w.avatar.play(w.wait > 2.5 && w.seed % 3 === 0 ? 'talk' : 'idle')
      return
    }
    // 하젤: 우물 둘레의 아무 곳이나
    if (w.town === 'hazel' && !w.route.length) {
      const a = this.rand() * Math.PI * 2, r = 4 + this.rand() * 9
      w.route = [new THREE.Vector3(PLACES.border.x + Math.cos(a) * r, 0, PLACES.border.y + Math.sin(a) * r)]
    }
    if (w.home && !w.route.length) {
      const a = this.rand() * Math.PI * 2, r = this.rand() * w.home.r
      w.route = [new THREE.Vector3(w.home.x + Math.cos(a) * r, 0, w.home.z + Math.sin(a) * r)]
    }
    const tw = w.town !== 'city' && w.town !== 'post' && w.town !== 'hazel' ? TOWNS.find((t) => t.id === w.town) : null
    if (tw && !w.route.length) {
      const a = this.rand() * Math.PI * 2, r = this.rand() * tw.r
      w.route = [new THREE.Vector3(tw.x + Math.cos(a) * r, 0, tw.z + Math.sin(a) * r)]
    }
    if (!w.route.length) { this.plan(w); if (!w.route.length) { w.wait = 2; return } }
    const tgt = w.route[0]
    const dir = tgt.clone().sub(w.pos).setY(0)
    const len = dir.length()
    if (len < 0.5) {
      w.route.shift()
      if (!w.route.length) w.wait = 2 + this.rand() * 7
      return
    }
    dir.divideScalar(len)
    w.pos.addScaledVector(dir, Math.min(len, w.speed * dt))
    this.world.resolve(w.pos, 0.35)
    w.pos.y = this.world.groundAt(w.pos.x, w.pos.z)
    // 막혔으면 다음 점으로 넘어가요
    w.stuckT += dt
    if (w.stuckT > 1.5) {
      if (w.pos.distanceTo(w.last) < 0.5) { w.route.shift(); if (this.rand() < 0.3) w.route = [] }
      w.last.copy(w.pos)
      w.stuckT = 0
    }
    if (!anim) return
    const cur = w.avatar.root.rotation.y
    let diff = Math.atan2(dir.x, dir.z) - cur
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    w.avatar.root.rotation.y = cur + diff * Math.min(1, dt * 6)
    w.avatar.play('walk', false, w.speed / 1.25)
  }

  dispose() { for (const w of this.walkers) { w.avatar.root.removeFromParent(); disposeSkeletons(w.avatar.root); w.label.remove() } }
}

// 잔교 위 앉은 어부가 물에 빠지지 않게 (잔교 높이)
export const FOLK_DECK_Y = DECK_Y
