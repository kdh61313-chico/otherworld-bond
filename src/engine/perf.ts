// 성능 단계: 감자 모드는 폰과 낮은 사양 컴퓨터용으로 아주 가볍게 그려요
export type Quality = 'potato' | 'low' | 'high'
export const PERF = {
  potato: false,
  /** 이 거리보다 멀고 가만히 있는 몬스터는 잠재워요 */
  sleepR: 160,
  /** 풀·덤불 양 (1 = 보통) */
  grass: 1,
  /** 높음 품질의 고급 재질·화면 효과 */
  hq: false,
  /** 렌더 해상도 배율 */
  scale: 1,
}
/** 감자면 기존 '낮음' 경로를 쓰고 덜어 낼 것만 PERF로 따로 줄여요 */
export function applyQuality(q: Quality): 'low' | 'high' {
  if (q === 'potato') Object.assign(PERF, { potato: true, sleepR: 80, grass: 0.35, scale: 0.7 })
  return q === 'high' ? 'high' : 'low'
}
