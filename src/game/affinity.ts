// 호감도: 주요 인물에게 하루 한 번 선물하고 안부를 물으면 마음을 열어요. ♥ 5단계마다 새 이야기와 보상이 있어요.
import type { SaveData } from '../save'
import { ITEMS } from '../items'
import type { Rarity } from '../data'

interface Friend { name: string; love: string[]; like: string[]; hate?: string[]; chat: string[]; heart: [string, string, string, string, string]; reward: { gold?: number; items?: [string, number][]; weapon?: Rarity } }
export const FRIENDS: Record<string, Friend> = {
  orban: { name: '오르반', love: ['f_moonsoup', 'f_tea'], like: ['moonleaf', 'f_stew', 'meat'], hate: ['mutant_shard'],
    chat: ['오르반: 무릎이 쑤시는 걸 보니 비가 오려나.', '오르반: 요즘 젊은 모험가들은 지도를 안 봐. 자네는 안 그렇지?', '오르반: 광장 분수 소리를 들으면 옛날 생각이 나.'],
    heart: ['오르반: 허허, 이걸 나한테? 고맙네.', '오르반: 자네를 보면 젊을 때 내 동료가 생각나. 그 친구도 고집이 셌지.', '오르반: 사실 난 20년 전에 그 문 앞에 서 본 적이 있다네. 아무에게도 말 안 한 이야기야.', '오르반: 내가 쓰던 나침반일세. 바늘이 가끔 엉뚱한 데를 가리키는데… 그게 꼭 틀린 건 아니더군.', '오르반: 자네는 이제 내 제자이자 친구야. 무슨 일이 있어도 이 늙은이가 편을 들어 주지.'],
    reward: { gold: 3000, items: [['f_dragon', 1]] } },
  leona: { name: '레오나', love: ['whetstone', 'iron_plate'], like: ['ore', 'f_grill', 'wolf_fang'], hate: ['f_tea'],
    chat: ['레오나: 검은 매일 닦아야 해. 녹은 게으름에서 생기니까.', '레오나: 기사단 훈련은 새벽 다섯 시야. 같이 할래?', '레오나: …아버지라면 지금 어떻게 하셨을까.'],
    heart: ['레오나: 숫돌? …흠, 쓸 만하네. 고마워.', '레오나: 너랑 있으면 훈련 상대가 생겨서 좋아. 봐주지 않을 거야.', '레오나: 아버지의 기사단은 문 근처에서 사라졌어. 언젠가 꼭 찾을 거야.', '레오나: 내 예비 검이야. 발크레스트 가문의 문장이 새겨져 있지. 받아.', '레오나: 넌 이제 기사단의 명예 단원이야. 내가 그렇게 정했어.'],
    reward: { weapon: '영웅', items: [['whetstone', 5]] } },
  felix: { name: '펠릭스', love: ['crystal', 'mutant_shard'], like: ['moonleaf', 'tmap', 'f_tea'],
    chat: ['펠릭스: 이 수정의 굴절률을 보게! …아, 관심 없나?', '펠릭스: 학원 도서관에는 아직 아무도 펼쳐 보지 않은 책이 수천 권이야.', '펠릭스: 차원문의 진동수를 재 봤는데, 날마다 조금씩 달라.'],
    heart: ['펠릭스: 오! 표본이군. 고맙네, 고마워.', '펠릭스: 자네는 질문을 잘해. 좋은 연구자의 자질이야.', '펠릭스: 비밀인데, 학원장은 문을 연구하는 걸 반대했어. 그래서 난 밤에만 연구하지.', '펠릭스: 내 연구 노트 사본이야. 변이 조각을 다루는 요령이 적혀 있네.', '펠릭스: 자네 이름을 내 논문 공동 저자로 올렸네. 거절은 안 받아.'],
    reward: { items: [['mutant_shard', 10], ['crystal', 5]], gold: 2000 } },
  sylvia: { name: '실비아', love: ['f_koi', 'fish_koi'], like: ['herb', 'f_cutlass', 'snowflake'], hate: ['meat'],
    chat: ['실비아: 쉿. 저 상인, 어제도 같은 자리에 있었어.', '실비아: 정보는 생선이랑 같아. 신선할 때 팔아야 해.', '실비아: 날 믿지 마. …농담이야. 아마도.'],
    heart: ['실비아: 선물이라니, 의외네. 독은 안 들었겠지?', '실비아: 넌 거짓말을 못 하는 얼굴이야. 그래서 편해.', '실비아: 내 진짜 이름은 실비아가 아니야. 언젠가 말해 줄게.', '실비아: 왕국 지하 통로 지도야. 아무한테도 보여 주지 마.', '실비아: 이제 너한테는 숨길 게 없어. 그게 좀 무섭네.'],
    reward: { items: [['tmap', 3]], gold: 2500 } },
  bram: { name: '항구장 브람', love: ['f_tuna', 'fish_tuna'], like: ['fish_silver', 'f_cutlass', 'fish'],
    chat: ['브람: 오늘 바람이 좋아. 배들이 빨리 들어오겠어.', '브람: 갈매기 울음소리가 다르면 폭풍이 온다는 뜻이야.', '브람: 짐 내리는 일꾼이 모자라. 자네 힘 좀 쓰나?'],
    heart: ['브람: 생선이라! 바다 사람을 아는군.', '브람: 젊을 땐 나도 선원이었지. 남쪽 군도까지 갔었어.', '브람: 바다 밑에 가라앉은 옛 도시가 있다는 소문, 난 믿어.', '브람: 내 옛 배의 키 손잡이야. 행운을 가져다줄 거야.', '브람: 언제든 항구에 오게. 자네 자리는 늘 비워 두지.'],
    reward: { gold: 4000, items: [['pet_egg', 1]] } },
  gordon: { name: '어부 고든', love: ['fish_dragon', 'fish_moon'], like: ['fish', 'fish_rainbow', 'f_grill'],
    chat: ['고든: 물고기는 참을성 있는 사람한테만 와.', '고든: 달 밝은 밤에는 메기가 잘 잡혀.', '고든: 찌가 살짝 흔들릴 때 당기면 안 돼. 푹 잠길 때야.'],
    heart: ['고든: 오, 좋은 놈이군! 어디서 잡았어?', '고든: 자네 낚시 솜씨가 늘었더군. 내가 다 봤지.', '고든: 용왕 잉어를 본 적이 있어. 딱 한 번. 아무도 안 믿더군.', '고든: 할아버지 때부터 쓰던 미끼통이야. 귀한 놈이 잘 물어.', '고든: 이제 자넨 진짜 낚시꾼이야. 내가 보증하지.'],
    reward: { items: [['f_tuna', 2], ['f_moonsoup', 2]], gold: 1500 } },
  yeon: { name: '연무진', love: ['f_spicyfish', 'meat'], like: ['f_stew', 'wolf_fang', 'whetstone'], hate: ['f_tea'],
    chat: ['연무진: 한 판 붙을까? …아니야, 오늘은 참지.', '연무진: 사부님은 늘 말씀하셨어. 주먹보다 마음이 먼저라고.', '연무진: 배고프다. 무공 수련은 배가 든든해야 해.'],
    heart: ['연무진: 고기다! 넌 뭘 좀 아는구나.', '연무진: 너랑 대련하면 재밌어. 다음엔 안 봐준다.', '연무진: 사부님은… 변이 지대에서 길을 잃으셨어. 꼭 다시 뵐 거야.', '연무진: 내가 처음 받은 비급이야. 너라면 쓸 수 있을 거야.', '연무진: 넌 내 의형제야. 이제부터 네 적은 내 적이다!'],
    reward: { weapon: '영웅', items: [['f_spicyfish', 3]] } },
  baek: { name: '백리환', love: ['crystal', 'f_dragon'], like: ['tmap', 'f_koi'], hate: ['wolf_fang', 'meat'],
    chat: ['백리환: 용건만 말하게.', '백리환: 제국은 숫자로 움직이지. 감정은 계산에 넣지 않아.', '백리환: …차는 식기 전에 마시는 게 예의다.'],
    heart: ['백리환: …받아 두지.', '백리환: 자네는 예측하기 어렵군. 흥미로워.', '백리환: 제국 안에도 문을 무기로 쓰려는 자들이 있다. 나는 그쪽이 아니야.', '백리환: 제국 통행패다. 국경에서 귀찮은 일이 줄 거다.', '백리환: 내가 누군가를 믿는 날이 올 줄은 몰랐군.'],
    reward: { gold: 6000, items: [['crystal', 5]] } },
  cheong: { name: '청운자', love: ['moonleaf', 'f_tea'], like: ['herb', 'crystal', 'snowflake'],
    chat: ['청운자: 구름은 머물지 않아. 사람도 그렇지.', '청운자: 허허, 바둑 한 판 두겠나?', '청운자: 문 너머의 바람은 냄새가 달라. 쇠와 비의 냄새.'],
    heart: ['청운자: 달빛잎이로군. 좋은 차가 되겠어.', '청운자: 자네 기운이 맑아졌어. 수련을 게을리하지 않았군.', '청운자: 나는 문이 처음 열렸던 날을 기억하네. 그날 하늘이 두 번 갈라졌지.', '청운자: 내가 쓰던 부적이야. 위험할 때 한 번은 지켜 줄 걸세.', '청운자: 자네와의 인연은 우연이 아니야. 구름이 그렇게 말하네.'],
    reward: { items: [['moonleaf', 10], ['pet_egg_gold', 1]] } },
  harald: { name: '하랄드 아이스베인', love: ['f_salmon', 'fish_ice'], like: ['meat', 'iron_plate', 'snowflake'],
    chat: ['하랄드: 북쪽에선 불을 꺼뜨리는 자가 가장 큰 죄인이지.', '하랄드: 얼음 위를 걸을 땐 발소리를 들어라.', '하랄드: 남쪽 사람들은 추위를 몰라. 너는 좀 다르군.'],
    heart: ['하랄드: 얼음 연어! 고향의 맛이군.', '하랄드: 너는 설원의 전사 같은 눈을 가졌어.', '하랄드: 우리 부족의 노래에는 하늘이 갈라진 날 이야기가 나와.', '하랄드: 내 아버지의 도끼 날을 갈아 만든 칼이다. 받아라.', '하랄드: 너는 이제 아이스베인의 형제다. 설원 어디서든 환영받을 거야.'],
    reward: { weapon: '영웅', items: [['f_salmon', 3]] } },
  soha: { name: '은소하', love: ['tmap', 'f_koi'], like: ['crystal', 'herb', 'f_tea'],
    chat: ['은소하: 기록은 거짓말을 하지 않아요. 사람이 하죠.', '은소하: 조사 보고서가 산더미예요. 도와주실래요?', '은소하: 여기 모래는 바람마다 무늬가 달라요.'],
    heart: ['은소하: 어머, 고마워요. 잘 쓸게요.', '은소하: 당신 이야기는 보고서에 좋게 써 두었어요.', '은소하: 사실 저는 제국 명령보다 진실이 더 궁금해요.', '은소하: 제가 정리한 옛 유적 기록이에요. 보물 위치가 몇 개 있어요.', '은소하: 당신은 제가 믿는 몇 안 되는 사람이에요.'],
    reward: { items: [['tmap', 2], ['pet_egg', 1]], gold: 2000 } },
  nadia: { name: '나디아 사피르', love: ['snowflake', 'f_tuna'], like: ['fish_oasis', 'crystal', 'mutant_shard'],
    chat: ['나디아: 정보 사러 왔어? 오늘은 할인 없어.', '나디아: 사막에선 물보다 비싼 게 딱 하나 있지. 비밀.', '나디아: 눈 구경 한 번 해 보고 싶어. 진짜 하얗대?'],
    heart: ['나디아: 공짜? 너 뭘 원하는 거야? …아무것도? 이상한 사람.', '나디아: 너랑 거래하면 손해 보는 기분이 안 들어.', '나디아: 사막 상단이 숨겨 둔 작은 문 이야기, 들어 볼래?', '나디아: 내 비상금 반이야. 다시 말하지만, 반이야.', '나디아: 너한텐 정보값 안 받을게. 평생.'],
    reward: { gold: 8000 } },
}
export const HEART_AT = [0, 4, 10, 18, 28, 40]
export const heartOf = (pts: number) => { let h = 0; for (let i = 1; i < HEART_AT.length; i++) if (pts >= HEART_AT[i]) h = i; return h }
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }

export interface AffHost {
  readonly save: SaveData
  talk(lines: string[], done?: () => void): void
  choose(title: string, note: string, rows: { label: string; sub?: string; run: () => void }[]): void
  count(id: string): number
  take(id: string, n: number): void
  give(id: string, n: number): void
  giveGold(n: number): void
  giveWeapon(r: Rarity): void
  banner(t: string, sub: string): void
  toast(m: string): void
  heart(id: string): void
  persist(): void
}

export class Affinity {
  constructor(private h: AffHost) {}
  private rec(id: string) { const s = this.h.save; s.aff ??= {}; return (s.aff[id] ??= { pts: 0 }) }
  pts(id: string) { return this.h.save.aff?.[id]?.pts ?? 0 }
  has(id: string) { return !!FRIENDS[id] }

  /** 퀘스트로 부르는 게 아니면, 말을 걸었을 때 대화·안부·선물 중에 골라요 */
  menu(id: string, talk: () => void) {
    const f = FRIENDS[id], r = this.rec(id), today = dayKey(), hv = heartOf(r.pts)
    const hearts = '♥'.repeat(hv) + '♡'.repeat(5 - hv)
    const rows: { label: string; sub?: string; run: () => void }[] = [{ label: '이야기하기', run: talk }]
    if (r.chat !== today) rows.push({ label: '안부 묻기', sub: '하루 한 번 · 호감도 +1', run: () => this.chat(id) })
    if (r.gift !== today) rows.push({ label: '선물하기', sub: '하루 한 번 · 좋아하는 것을 주면 호감도가 많이 올라요', run: () => this.giftMenu(id) })
    if (rows.length === 1) return talk()
    this.h.choose(`${f.name}  ${hearts}`, `호감도 ${r.pts}${hv < 5 ? ` / 다음 ♥까지 ${HEART_AT[hv + 1] - r.pts}` : ' · 최고'}`, rows)
  }

  private add(id: string, n: number) {
    const r = this.rec(id), before = heartOf(r.pts)
    r.pts = Math.min(HEART_AT[5] + 20, r.pts + n)
    const after = heartOf(r.pts)
    this.h.heart(id)
    if (after > before) {
      const f = FRIENDS[id]
      const lines = [f.heart[after - 1]]
      this.h.talk(lines, () => {
        this.h.banner(`${f.name} ${'♥'.repeat(after)}`, after === 5 ? '마음을 완전히 열었어요' : '새 이야기를 들려줬어요')
        if (after === 3 || after === 5) this.reward(id, after)
      })
    }
    this.h.persist()
    return after > before
  }

  private reward(id: string, lv: number) {
    const rw = FRIENDS[id].reward, h = this.h
    if (lv === 3) { h.giveGold(Math.round((rw.gold ?? 1000) / 3)); return }
    if (rw.gold) h.giveGold(rw.gold)
    for (const [it, n] of rw.items ?? []) h.give(it, n)
    if (rw.weapon) h.giveWeapon(rw.weapon)
  }

  private chat(id: string) {
    const f = FRIENDS[id], r = this.rec(id)
    r.chat = dayKey()
    const line = f.chat[Math.floor(Math.random() * f.chat.length)]
    this.h.talk([line], () => this.add(id, 1))
  }

  private giftMenu(id: string) {
    const f = FRIENDS[id], h = this.h, s = h.save
    const ids = Object.keys(s.inv).filter((k) => (s.inv[k] ?? 0) > 0 && ITEMS[k] && ['material', 'food'].includes(ITEMS[k].type) && !k.startsWith('pet_egg'))
    if (!ids.length) return h.toast('줄 만한 물건이 없어요. 재료나 음식을 가지고 와요')
    // 좋아하는 것을 먼저 보여 줘요 (아직 모르는 건 ? 로)
    const known = s.affKnown?.[id] ?? []
    const rank = (k: string) => (f.love.includes(k) && known.includes(k) ? 0 : f.like.includes(k) && known.includes(k) ? 1 : 2)
    ids.sort((a, b) => rank(a) - rank(b))
    h.choose(`${f.name}에게 선물`, '무엇을 줄까요? 한 번 반응을 본 물건은 ♥ 표시가 남아요', ids.slice(0, 12).map((k) => ({
      label: `${ITEMS[k].name}${known.includes(k) ? (f.love.includes(k) ? '  ♥♥ 아주 좋아해요' : f.like.includes(k) ? '  ♥ 좋아해요' : f.hate?.includes(k) ? '  ✕ 싫어해요' : '') : ''}`,
      sub: `가진 것 ${s.inv[k]}개`,
      run: () => this.gift(id, k),
    })))
  }

  gift(id: string, item: string) {
    const f = FRIENDS[id], h = this.h, s = h.save
    if (h.count(item) < 1) return
    h.take(item, 1)
    this.rec(id).gift = dayKey()
    ;((s.affKnown ??= {})[id] ??= []).includes(item) || s.affKnown[id].push(item)
    const love = f.love.includes(item), like = f.like.includes(item), hate = f.hate?.includes(item)
    const n = love ? 5 : like ? 3 : hate ? 0 : 1
    const say = love ? `${f.name}: 이걸 어떻게 알았어? 정말 좋아하는 거야!` : like ? `${f.name}: 오, 좋은데. 고마워.` : hate ? `${f.name}: …이건 좀. 마음만 받을게.` : `${f.name}: 고마워. 잘 쓸게.`
    h.talk([say], () => { if (!this.add(id, n) && n) h.toast(`${f.name} 호감도 +${n}`) })
  }

  /** 호감도 창 */
  html(esc: (s: string) => string) {
    const s = this.h.save
    const rows = Object.entries(FRIENDS).filter(([id]) => s.flags?.['met_' + id]).map(([id, f]) => {
      const p = this.pts(id), hv = heartOf(p), r = s.aff?.[id], today = dayKey()
      const known = (s.affKnown?.[id] ?? []).filter((k) => f.love.includes(k) || f.like.includes(k)).map((k) => ITEMS[k]?.name).filter(Boolean)
      return `<div class="srow"><span><b>${esc(f.name)}</b> <span class="hearts">${'♥'.repeat(hv)}${'♡'.repeat(5 - hv)}</span><br><small class="note">좋아하는 것: ${known.length ? esc(known.join(', ')) : '아직 몰라요'}</small></span>
        <span class="note">${r?.chat === today ? '안부 ✔' : '안부 ·'} ${r?.gift === today ? '선물 ✔' : '선물 ·'}</span></div>`
    })
    return `<div class="dailypage affpage"><h4>호감도 <small class="note">주요 인물에게 말을 걸어 하루 한 번 안부를 묻고 선물해요. ♥3과 ♥5에 선물을 받아요</small></h4>
      ${rows.length ? rows.join('') : '<p class="note">아직 만난 사람이 없어요</p>'}</div>`
  }
}
