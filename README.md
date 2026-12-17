# 이계연(異界緣) 체험판

PC와 폰에서 함께 즐기는 3D 액션 RPG **이계연**의 첫 체험판이에요.
1장 「첫 번째 문」을 플레이할 수 있어요.

## 체험판에 들어 있는 것

- **지역**: 교역 도시, 서쪽 들판, 고대 유적(차원문), 철갑 짐승의 굴(던전)
- **직업**: 전사(판타지·근접 탱커), 검객(무협·빠른 근접), 마법사(판타지·원거리)
  - 직업마다 무기 2개(Tab 으로 교체), 스킬 3개, 궁극기 1개
- **전투**: 기본 공격 콤보, 회피(무적 시간), 점프, 경공(2단 점프, 활공), 타격 정지와 화면 흔들림
- **종족 뽑기**: 인간·엘프·드워프·수인·요인·용인·기계인. 다시 뽑기 3번
- **캐릭터**: 기본 모델 4종(머리 색, 옷 색, 키), VRM 모델 불러오기
- **퀘스트**: 오르반의 의뢰 → 늑대 → 차원문과 변이체 → 철갑 짐승(보스, 분노 2단계)
- **온라인**: 서버 없이 기기끼리 직접 연결해서 근처 플레이어 보기, 채팅, 파티 초대
- **화면**: 나침반, 미니맵, 퀘스트, 채팅, 파티 정보(설정에서 하나씩 끄고 켜기)
- **조작**: 키보드·마우스, 게임패드, 터치(가상 조이스틱)

## 설치하고 플레이하기

| 기기 | 방법 |
| --- | --- |
| 웹 브라우저 | `https://<내 GitHub 아이디>.github.io/otherworld-bond/` 열기 |
| 아이폰·아이패드 | 사파리로 위 주소 열기 → 공유 버튼 → **홈 화면에 추가** |
| 안드로이드 | [Actions](../../actions) → 「앱 빌드」 → `otherworld-bond-android` 받기 → 압축 풀고 `.apk` 설치 (알 수 없는 앱 설치 허용 필요) |
| Windows | 같은 곳에서 `otherworld-bond-pc-windows` 받기 → `.exe` 설치 파일 실행 |
| macOS | `otherworld-bond-pc-macos` 받기 → `.dmg` 열기 (처음 열 때 우클릭 → 열기) |

> `v0.1.0` 처럼 `v` 로 시작하는 태그를 올리면 설치 파일이 [Releases](../../releases) 에도 올라가요.

## 조작법

| 동작 | 키보드·마우스 | 게임패드 |
| --- | --- | --- |
| 이동 | WASD / 방향키 | 왼쪽 스틱 |
| 카메라 | 화면 클릭 후 마우스, 휠로 줌 | 오른쪽 스틱 |
| 기본 공격 | 마우스 왼쪽 | X (□) |
| 회피 | Shift / 마우스 오른쪽 | B (○) |
| 점프·경공 | Space (공중에서 한 번 더, 누르고 있으면 활공) | A (✕) |
| 스킬 1·2·3 | 1·2·3 또는 Q·E·R | LB · RB · RT |
| 궁극기 | 4 또는 Z | LT |
| 무기 교체 | Tab | Y (△) |
| 대화·상호작용 | F | 십자키 위 |
| 회복약 | H | 십자키 아래 |
| 채팅 · 파티 | Enter · P | — |
| 메뉴 | Esc | Start |

## 개발하기

```bash
npm install
```

```bash
npm run dev
```

- `npm run build` — 웹 버전 빌드 (`dist/`)
- `npm run typecheck` — 타입 검사
- `npx tauri dev` — PC 앱 창으로 실행 (Rust 필요)
- `node scripts/make-icons.mjs` — 앱 아이콘 다시 만들기

### 폴더 구조

```
src/
  main.ts            시작 흐름 (타이틀 → 캐릭터 만들기 → 종족 뽑기 → 게임)
  data.ts            직업, 종족, 퀘스트, 대사, 적 데이터
  save.ts            저장 (localStorage, VRM 은 IndexedDB)
  engine/            렌더러(툰 셰이딩, 외곽선, 블룸), 입력
  world/             지형, 교역 도시, 들판, 유적, 던전
  char/avatar.ts     캐릭터 모델, 종족 특징, 절차적 애니메이션, VRM
  game/              게임 진행, 플레이어·스킬, 적 AI, 이펙트
  net/net.ts         P2P 온라인 (trystero)
  ui/                HUD, 화면들, 터치 조작
src-tauri/           PC 앱 (Tauri)
.github/workflows/   웹 배포, PC·안드로이드 앱 빌드
```

### 기술

- 3D: [three.js](https://threejs.org) + [@pixiv/three-vrm](https://github.com/pixiv/three-vrm)
- 빌드: Vite + TypeScript, PWA(홈 화면 앱)
- 온라인: [trystero](https://github.com/dmotz/trystero) — 공개 Nostr 릴레이로 서로를 찾은 뒤 WebRTC 로 직접 연결
- PC 앱: [Tauri](https://tauri.app), 안드로이드 앱: [Capacitor](https://capacitorjs.com)

## 비밀 정보에 대해

이 저장소는 공개 저장소예요.
- 게임 코드 안에는 비밀 키를 넣지 않아요. 브라우저에서 돌아가는 코드는 누구나 볼 수 있기 때문이에요.
- 나중에 서명 키 같은 배포용 비밀이 생기면 저장소 **Settings → Secrets and variables → Actions** 에 넣어요.
- 로컬 설정은 `.env` 에 두고(깃에 올라가지 않아요), 예시는 `.env.example` 을 보세요.

## 체험판의 한계

- 몬스터와 퀘스트 진행은 기기마다 따로예요. 다른 플레이어는 보이지만 같은 몬스터를 함께 잡지는 않아요.
- 저장은 그 기기 안에만 돼요.
- 혼자 온라인을 시험할 때는 기기 두 대(또는 일반 창과 시크릿 창)를 쓰세요. 같은 브라우저의 탭끼리는 같은 사람으로 보일 수 있어요.
