// 패치 노트와 업데이트마다 주는 선물 코드
export interface Patch { ver: string; date: string; title: string; notes: string[]; code?: string }

export const PATCHES: Patch[] = [
  {
    ver: '0.7', date: '2026-12', title: '고치고 또 고치기', code: 'NEWDAWN07',
    notes: [
      '퀘스트가 저절로 여러 개씩 넘어가던 문제 해결',
      '마을 사람들 걷는 동작이 굳어 보이던 문제 해결, 말 걸면 멈춰서 쳐다봐요',
      '가장 가까운 사람·게시판에 말을 걸도록 고침 (게시판이 안 열리던 문제)',
      '공격 동작이 뛰거나 연타할 때 끊기던 문제 해결, 스킬이 엉뚱한 몬스터 쪽으로 끌려가지 않게',
      '몬스터가 마을 안으로 들어오지 못해요',
      '지도: J로 열기, 끌어서 움직이기, 안 가 본 곳은 검은 안개',
      'M은 메뉴, C·I·K·P 단축키 삭제',
      '메뉴: 고른 화면만 보이고, 글씨를 크게',
      '채팅창에 새 지역·업적 알림이 쌓이지 않아요',
      '설정 맨 아래에 코드 입력, 패치 노트 메뉴',
      '1차 전직(Lv.15) 12종과 2차 혼합 전직(Lv.35) 24종: 교관 가렌에게 말을 걸어요',
      'VRM 모델 기준 (25MB, 7만 면, 텍스처 1024) 넘으면 알려 주고 큰 텍스처는 줄여요',
      '직업끼리 공격력 균형 맞춤',
      '천막과 모닥불을 제대로 된 모양으로, 기사단 지휘 천막',
      '레오나가 기사단장다운 갑옷과 문장 망토를 입어요 (꾸미기에 「기사 망토」 추가)',
      '집마다 벽 색·지붕 색·문과 창 모양이 달라요, 창 너머로 실내가 보여요',
      '대장간과 제단이 공중에 뜨던 문제 해결, 시장 노점마다 파는 물건이 달라요',
      '서문 시장 간판에 기둥, 시장 상인 10명, 마구간 사람과 말',
      '국경 성벽 옆이 뚫려 있던 문제 해결',
      '변이체·설인·늑대·해골이 무서워졌어요: 빛나는 눈, 맥박치는 핏줄, 몸을 뚫고 나온 결정 가시',
      '용인 꼬리를 마디 꼬리로, 목도리를 두 번 감은 뜨개 목도리로',
      '성문 밖 돌길이 흙길로 자연스럽게 이어져요',
    ],
  },
  { ver: '0.6', date: '2026-12', title: '청하성의 그림자', notes: ['5장(동쪽 제국) 추가', '맵 곳곳의 작은 마을 4곳과 숨겨진 왕국 4곳', '4장 컷신·보스·숨 돌릴 퀘스트', '화면 효과와 스킬 이펙트 새로'] },
  { ver: '0.5', date: '2026-12', title: '가면 쓴 손님', notes: ['4장 추가', '서브 퀘스트 · 의뢰 게시판 · 이스터에그', '감정 표현, 낮과 밤'] },
  { ver: '0.4', date: '2026-11', title: '검은 돛', notes: ['3장 추가', '교역 도시를 크게 다시 짓기, 주민 39명', 'RPG 양피지 지도, 수묵화 타이틀'] },
  { ver: '0.3', date: '2026-11', title: '기사의 맹세', notes: ['2장 추가', '원형 메뉴, 능력치·스킬 트리·가방', '무기 슬롯 2칸'] },
  { ver: '0.2', date: '2026-11', title: '본편 시작', notes: ['직업 6개', '캐릭터 꾸미기, 근접 음성 채팅'] },
]

// 코드마다 한 번만 받을 수 있어요
export const GIFT_CODES: Record<string, { gold: number; items: [string, number][]; text: string }> = {
  NEWDAWN07: { gold: 1500, items: [['potion', 10], ['iron_plate', 5]], text: '0.7 업데이트 선물: 금화 1500, 회복약 10개, 철갑 비늘 5개' },
}

// 관리자 코드는 그대로 적지 않고 지문(해시)만 둬요
const ADMIN_HASH = '53d45ccaa9f99cc9221ff28678602b4418be7efc25d4f9439f80613082d4edcb'
export async function isAdminCode(code: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code.trim()))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('') === ADMIN_HASH
}

export function patchHtml() {
  return PATCHES.map((p) => `<div class="patch"><h3>${p.ver} · ${p.title} <small class="note">${p.date}</small></h3><ul>${p.notes.map((n) => `<li>${n}</li>`).join('')}</ul>${p.code ? `<p class="gift">선물 코드: <b>${p.code}</b> <small class="note">(설정 맨 아래에 입력)</small></p>` : ''}</div>`).join('')
}
