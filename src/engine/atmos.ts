// 날씨·빛의 공용 상태: 바람에 흔들리는 풀잎, 물결, 밤에 켜지는 창문과 가로등
import * as THREE from 'three'
import { onForget } from './dispose'
import { PERF } from './perf'

export const atmos = {
  time: { value: 0 }, night: { value: 0 }, wind: { value: 1 },
  sunDir: { value: new THREE.Vector3(0.45, 0.8, 0.3).normalize() }, sunCol: { value: new THREE.Color(0xfff1d6) },
  /** 가까운 물 높이 (바다면 바다, 호수 옆이면 호수) */
  waterY: { value: -0.55 },
  seaY: { value: -0.55 },
  refl: { value: null as THREE.Texture | null }, reflMat: { value: new THREE.Matrix4() }, reflOn: { value: 0 },
}
export const WATER_MATS: THREE.Material[] = []

/** 가로등 머리 (모든 가로등이 같이 써요) */
export const LAMP_MAT = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb44a, emissiveIntensity: 0.9 })
export const LAMPS: THREE.Vector3[] = []
const glass: THREE.MeshStandardMaterial[] = []

export function setNightGlow(n: number) {
  atmos.night.value = n
  LAMP_MAT.emissiveIntensity = 0.35 + n * 4.2
  for (const m of glass) m.emissiveIntensity = n * 2.4
  for (const m of SIGNS) m.emissiveIntensity = n * 1.7
}

/** 간판 글씨: 밤이면 은은하게 빛나서 불빛이 번져요 */
const SIGNS: THREE.MeshStandardMaterial[] = []
onForget((x) => { for (const L of [SIGNS, WATER_MATS] as unknown[][]) { const i = L.indexOf(x); if (i >= 0) L.splice(i, 1) } })
export function glowSign(m: THREE.MeshStandardMaterial) {
  if (!PERF.hq) return
  m.emissive = new THREE.Color(0xffd9a0); m.emissiveMap = m.map; m.emissiveIntensity = atmos.night.value * 1.7
  SIGNS.push(m)
}

export function tickAtmos(dt: number) { atmos.time.value += dt }

/** 유리창: 밤이면 따뜻한 불빛이 새어 나와요 */
export function glowGlass(m: THREE.MeshStandardMaterial) {
  m.transparent = false; m.opacity = 1
  m.color.set(0x4e5f70); m.roughness = 0.12; m.metalness = 0.35
  m.emissive = new THREE.Color(0xffb562)
  m.emissiveIntensity = atmos.night.value * 2.4
  glass.push(m)
}

// 공용 GLSL: 부드러운 잡음
const NOISE = `
float a_h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float a_n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(a_h21(i), a_h21(i+vec2(1,0)), f.x), mix(a_h21(i+vec2(0,1)), a_h21(i+vec2(1,1)), f.x), f.y); }
float a_fbm(vec2 p){ return a_n2(p) * 0.55 + a_n2(p * 2.07 + 5.3) * 0.28 + a_n2(p * 4.31 + 1.7) * 0.17; }
// 삼면 투영 잡음: 바위처럼 모든 방향 면에 고르게 무늬를 입혀요
float a_tri(vec3 p, vec3 w){ return a_fbm(p.yz) * w.x + a_fbm(p.xz) * w.y + a_fbm(p.xy) * w.z; }
// 물결 빛무늬: 두 겹의 흐르는 무늬가 겹치는 곳이 밝아요
float a_caus(vec2 p, float t){
  float c1 = a_n2(p * 0.85 + vec2(t * 0.42, t * 0.31)) + a_n2(p * 1.9 - vec2(t * 0.25, -t * 0.4)) * 0.5;
  float c2 = a_n2(p * 0.85 * 1.21 + vec2(-t * 0.33, t * 0.27) + 9.0) + a_n2(p * 2.3 + vec2(t * 0.3, t * 0.2) + 3.0) * 0.5;
  return pow(clamp(1.0 - abs(c1 - c2) * 2.2, 0.0, 1.0), 6.0);
}
`

/** 풀·잎·꽃: 바람에 흔들려요 (높이가 높은 꼭짓점일수록 많이) */
export function windy(m: THREE.Material, amount = 1) {
  if (m.userData.windy) return
  m.userData.windy = true
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r)
    sh.uniforms.uTime = atmos.time
    sh.uniforms.uWind = atmos.wind
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform float uWind;\n${NOISE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec4 wp0 = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp0 = instanceMatrix * wp0;
          #endif
          wp0 = modelMatrix * wp0;
          float k = clamp(position.y * ${(0.9 * amount).toFixed(2)}, 0.0, 1.6);
          float gust = a_n2(wp0.xz * 0.05 + uTime * 0.25);
          float s = sin(uTime * 1.9 + wp0.x * 0.35 + wp0.z * 0.27) * 0.6 + sin(uTime * 3.1 + wp0.z * 0.6) * 0.25;
          vec2 off = vec2(0.85, 0.45) * (s * 0.09 + gust * 0.16) * k * uWind;
          transformed.xz += off;
        }`)
    if (PERF.hq) {
      sh.uniforms.uSunDir = atmos.sunDir; sh.uniforms.uSunCol = atmos.sunCol; sh.uniforms.uNight = atmos.night
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uNight;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          {
            // 잎 속으로 비쳐 드는 햇빛: 해를 등진 잎이 연둣빛으로 밝아져요
            vec3 sv = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
            float back = pow(max(dot(-geometryViewDir, sv), 0.0), 3.0);
            float thru = max(-dot(geometryNormal, sv), 0.0) * 0.35;
            totalEmissiveRadiance += diffuseColor.rgb * vec3(1.05, 1.1, 0.7) * uSunCol * (back * 0.75 + thru) * (1.0 - uNight) * 0.35;
          }`)
    }
  }
  m.needsUpdate = true
}

/** 바다: 반짝이는 물결, 비스듬히 보면 하늘빛으로 (프레넬) */
export function watery(m: THREE.MeshStandardMaterial) {
  const hq = PERF.hq
  if (hq) { m.defines = { ...(m.defines ?? {}), NO_RIM: '' }; WATER_MATS.push(m) }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = atmos.time
    sh.uniforms.uNight = atmos.night
    Object.assign(sh.uniforms, { tRefl: atmos.refl, uReflMat: atmos.reflMat, uReflOn: atmos.reflOn, uWaterY: atmos.waterY })
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform float uNight; varying vec3 vWPos;\nuniform sampler2D tRefl; uniform mat4 uReflMat; uniform float uReflOn; uniform float uWaterY;\n${NOISE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 gWN = vec3(0.0, 1.0, 0.0);
        {
          vec2 p = vWPos.xz;
          float e = 0.35;
          float h0 = a_n2(p * 0.45 + vec2(uTime * 0.35, uTime * 0.2)) + 0.5 * a_n2(p * 1.3 - vec2(uTime * 0.5, -uTime * 0.3));
          float hx = a_n2((p + vec2(e, 0.0)) * 0.45 + vec2(uTime * 0.35, uTime * 0.2)) + 0.5 * a_n2((p + vec2(e, 0.0)) * 1.3 - vec2(uTime * 0.5, -uTime * 0.3));
          float hz = a_n2((p + vec2(0.0, e)) * 0.45 + vec2(uTime * 0.35, uTime * 0.2)) + 0.5 * a_n2((p + vec2(0.0, e)) * 1.3 - vec2(uTime * 0.5, -uTime * 0.3));
          gWN = normalize(vec3(-(hx - h0) * 1.6, 1.0, -(hz - h0) * 1.6));
          normal = normalize((viewMatrix * vec4(gWN, 0.0)).xyz);
        }`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 vdir = normalize(cameraPosition - vWPos);
          float fres = pow(1.0 - max(dot(vdir, vec3(0.0, 1.0, 0.0)), 0.0), 4.0);
          vec3 skyC = mix(vec3(0.62, 0.8, 0.95), vec3(0.08, 0.12, 0.24), uNight);
          ${hq ? `
          // 물 위에 비친 풍경: 물결 따라 살짝 일그러져요
          float onP = uReflOn * (1.0 - smoothstep(0.25, 1.0, abs(vWPos.y - uWaterY)));
          vec4 rc = uReflMat * vec4(vWPos + vec3(gWN.x, 0.0, gWN.z) * 0.9, 1.0);
          vec3 refl = texture2DProj(tRefl, rc).rgb;
          vec3 envC = mix(skyC, refl, onP);
          float fr = mix(fres * 0.55, 0.22 + fres * 0.7, onP);
          outgoingLight = mix(outgoingLight, envC, fr);` : 'outgoingLight = mix(outgoingLight, skyC, fres * 0.55);'}
        }
        #include <opaque_fragment>`)
  }
  m.needsUpdate = true
}

/** 바위: 울퉁불퉁한 면, 반짝이는 결정, 틈새 그늘 (높음 품질) */
export function stony(m: THREE.MeshStandardMaterial, moss = true) {
  if (!PERF.hq || m.userData.stony) return
  m.userData.stony = true
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSPos; varying vec3 vSNorm;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
          #endif
          vSPos = (modelMatrix * wp).xyz; vSNorm = normalize(mat3(modelMatrix) * wn); }`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSPos; varying vec3 vSNorm;\n${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 sW = pow(abs(vSNorm), vec3(4.0)); sW /= (sW.x + sW.y + sW.z);
        float sH = a_tri(vSPos * 1.1, sW) * 0.65 + a_tri(vSPos * 3.7 + 2.0, sW) * 0.35;
        float sDist = length(cameraPosition - vSPos);
        diffuseColor.rgb *= mix(0.6, 1.08, smoothstep(0.2, 0.62, sH));
        diffuseColor.rgb *= 0.92 + a_tri(vSPos * 0.35, sW) * 0.16;
        ${moss ? "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.42, 0.2), smoothstep(0.55, 0.85, vSNorm.y) * smoothstep(0.45, 0.7, a_tri(vSPos * 0.8 + 7.0, sW)) * 0.55);" : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float k = smoothstep(70.0, 10.0, sDist);
          if (k > 0.01) {
            float e = 0.08, h0 = a_tri(vSPos * 1.1, sW);
            vec3 gr = vec3(a_tri((vSPos + vec3(e, 0, 0)) * 1.1, sW) - h0, a_tri((vSPos + vec3(0, e, 0)) * 1.1, sW) - h0, a_tri((vSPos + vec3(0, 0, e)) * 1.1, sW) - h0) / e;
            gr -= vSNorm * dot(gr, vSNorm);
            normal = normalize(normal - (viewMatrix * vec4(gr, 0.0)).xyz * 0.32 * k);
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(0.97, 0.38, smoothstep(0.78, 0.92, a_tri(vSPos * 7.0, sW))) * (0.85 + sH * 0.25), 0.25, 1.0);`)
  }
  m.needsUpdate = true
}

let rimDone = false
/** 가장자리 빛 테두리: 물체 윤곽이 은은하게 빛나서 배경에서 또렷하게 떠올라요 */
export function installRim() {
  if (rimDone) return
  rimDone = true
  THREE.ShaderChunk.lights_fragment_end += `
#ifndef NO_RIM
{
  float rimF = pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 3.0) * smoothstep(70.0, 6.0, length(vViewPosition));
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.94, 0.86) * rimF * 0.18;
}
#endif
`
}

/** 가로등 불빛: 밤에 가장 가까운 가로등 몇 개에만 실제 빛을 켜요 (가벼워요) */
export class LampLights {
  private lights: THREE.PointLight[] = []
  private t = 0
  constructor(scene: THREE.Scene, n: number) {
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffb45a, 0, 14, 1.6)
      l.castShadow = false
      scene.add(l)
      this.lights.push(l)
    }
  }
  update(dt: number, p: THREE.Vector3) {
    if ((this.t += dt) < 0.4) return
    this.t = 0
    const n = atmos.night.value
    if (n < 0.15 || !LAMPS.length) { for (const l of this.lights) l.intensity = 0; return }
    const near = [...LAMPS].sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p)).slice(0, this.lights.length)
    this.lights.forEach((l, i) => {
      const at = near[i]
      if (!at || at.distanceTo(p) > 60) { l.intensity = 0; return }
      l.position.copy(at)
      l.intensity = 9 * n
    })
  }
}

/** 등대 불빛 줄기: 등대 쪽이 진하고 끝으로 갈수록 사라져요. 밤에만 보여요 */
export function beamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uNight: atmos.night },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uNight; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float along = pow(vUv.y, 2.2); float edge = pow(abs(dot(vN, vV)), 1.5);
        float a = along * edge * 0.22 * smoothstep(0.2, 0.8, uNight);
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.7) * a, a); }`,
  })
}

/** 땅: 큰 얼룩 색 변화 + 비탈은 바위빛 + 멀리 갈수록 덜 반복되게 */
export function earthy(m: THREE.Material) {
  const hq = PERF.hq
  if (hq) m.defines = { ...(m.defines ?? {}), NO_RIM: '' }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = atmos.time; sh.uniforms.uNight = atmos.night; sh.uniforms.uWaterY = atmos.waterY; sh.uniforms.uSeaY = atmos.seaY; sh.uniforms.uSunCol = atmos.sunCol
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNorm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNorm = normalize(mat3(modelMatrix) * objectNormal);')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos; varying vec3 vWNorm; uniform float uSeaY; uniform float uTime; uniform float uNight; uniform float uWaterY; uniform vec3 uSunCol;\n${NOISE}
        float g_hb(vec2 p){ return a_fbm(p * 0.55) * 0.55 + a_fbm(p * 2.2) * 0.3 + a_n2(p * 7.0) * 0.15; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float gSlope = 1.0 - clamp(vWNorm.y, 0.0, 1.0);
        float gH0 = 0.5, gWet = 0.0, gDist = length(cameraPosition - vWPos);
        {
          vec2 p = vWPos.xz;
          float big = a_n2(p * 0.018) * 0.6 + a_n2(p * 0.07) * 0.4;
          float tiny = a_n2(p * 1.7);
          diffuseColor.rgb *= 0.84 + big * 0.3 + (tiny - 0.5) * 0.08;
          // 따뜻한 풀빛과 서늘한 풀빛이 섞여요
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.02, 0.86), smoothstep(0.55, 0.8, a_n2(p * 0.03 + 7.0)));
          vec3 rockC = vec3(0.52, 0.5, 0.46) * (0.85 + tiny * 0.3);
          diffuseColor.rgb = mix(diffuseColor.rgb, rockC, smoothstep(0.32, 0.55, gSlope));
          ${hq ? `
          // 결: 한쪽으로 길게 늘어진 줄무늬 (바람·물이 쓸고 간 자국)
          vec2 q = vec2(dot(p, vec2(0.83, 0.56)), dot(p, vec2(-0.56, 0.83)));
          float streak = a_n2(vec2(q.x * 0.35, q.y * 4.5)) * 0.6 + a_n2(vec2(q.x * 1.1, q.y * 13.0)) * 0.4;
          diffuseColor.rgb *= 0.93 + streak * 0.14;
          // 얼룩: 흙이 드러난 자리, 젖은 자리
          float blot = smoothstep(0.66, 0.86, a_fbm(p * 0.21 + 3.1));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.7, 0.58), blot * 0.45 * (1.0 - gSlope));
          float speck = step(0.93, a_h21(floor(p * 9.0)));
          diffuseColor.rgb *= 1.0 - speck * 0.12 * smoothstep(30.0, 6.0, gDist);
          // 물가는 젖어서 어둡고 반들거려요
          gWet = max(smoothstep(0.9, 0.0, vWPos.y - uSeaY) * step(-100.0, uSeaY), smoothstep(uWaterY + 1.0, uWaterY + 0.05, vWPos.y) * step(vWPos.y, uWaterY + 1.0) * step(0.3, uWaterY + 0.55));
          diffuseColor.rgb *= 1.0 - gWet * 0.28;
          // 틈새: 울퉁불퉁한 높낮이의 낮은 곳을 어둡게 (비탈 바위일수록 깊게)
          gH0 = g_hb(p);
          float cav = smoothstep(0.46, 0.18, gH0) * (0.35 + gSlope * 0.9);
          diffuseColor.rgb *= 1.0 - clamp(cav, 0.0, 1.0) * 0.38;` : ''}
        }`)
    if (!hq) return
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float k = (0.55 + smoothstep(0.25, 0.6, gSlope) * 1.6) * smoothstep(90.0, 18.0, gDist);
          if (k > 0.01) {
            vec2 p = vWPos.xz; float e = 0.12;
            float gx = (g_hb(p + vec2(e, 0.0)) - gH0) / e, gz = (g_hb(p + vec2(0.0, e)) - gH0) / e;
            vec3 wn = normalize(vWNorm - vec3(gx, 0.0, gz) * k * 0.35);
            normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (a_n2(vWPos.xz * 0.9) - 0.5) * 0.12 - gWet * 0.6 - smoothstep(0.5, 0.8, gSlope) * 0.18, 0.18, 1.0);`)
      .replace('#include <opaque_fragment>', `
        {
          // 물결 빛무늬: 얕은 물 밑 바닥에 햇빛이 일렁여요
          float d1 = uSeaY - vWPos.y, d2 = uWaterY - vWPos.y;
          float mk = max(smoothstep(0.0, 0.35, d1) * smoothstep(5.0, 0.6, d1), smoothstep(0.0, 0.35, d2) * smoothstep(5.0, 0.6, d2) * step(0.3, uWaterY + 0.55));
          if (mk > 0.0) outgoingLight += diffuseColor.rgb * uSunCol * a_caus(vWPos.xz, uTime) * mk * 1.6 * (1.0 - uNight);
        }
        #include <opaque_fragment>`)
  }
  m.needsUpdate = true
}

/** 창문 유리판 한 번에 그리기: 낮엔 어두운 유리, 밤엔 몇몇 집에 불이 켜져요 */
export function windowPanes(mats: THREE.Matrix4[]) {
  const m = new THREE.MeshStandardMaterial({ color: 0x3a4652, roughness: 0.15, metalness: 0.4, emissive: 0xffa850 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = atmos.night
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <color_fragment>', '')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance *= vColor * uNight * 2.6;\n#endif')
  }
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, mats.length)
  const c = new THREE.Color()
  let sd = 17
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
  mats.forEach((mm, i) => {
    im.setMatrixAt(i, mm)
    const on = r() < 0.62
    im.setColorAt(i, on ? c.setHSL(0.08 + r() * 0.05, 0.9, 0.45 + r() * 0.2) : c.setRGB(0, 0, 0))
  })
  im.computeBoundingSphere()
  im.frustumCulled = false
  return im
}

/** 집 실내: 안쪽 면만 그린 상자. 벽은 나무 판자, 선반과 액자가 비쳐 보여요 */
let interiorMat: THREE.MeshStandardMaterial | null = null
export function interiors(mats: THREE.Matrix4[]) {
  if (!interiorMat) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128
    const x = c.getContext('2d')!
    x.fillStyle = '#4a3324'; x.fillRect(0, 0, 128, 128)
    for (let k = 0; k < 128; k += 16) { x.fillStyle = k % 32 ? '#553a28' : '#432e20'; x.fillRect(k, 0, 15, 128) }
    x.fillStyle = '#2e2018'; x.fillRect(0, 54, 128, 5); x.fillRect(0, 94, 128, 5) // 선반
    const items = ['#8a5a3a', '#5a6a8a', '#9a8a4a', '#6a3a3a', '#3a6a4a']
    for (let k = 0; k < 18; k++) { x.fillStyle = items[k % 5]; const w = 4 + (k * 7) % 6; x.fillRect((k * 23) % 120, k < 9 ? 54 - 10 - (k % 3) * 2 : 94 - 9 - (k % 2) * 3, w, 10 + (k % 3) * 2) }
    x.fillStyle = '#c8a060'; x.fillRect(40, 12, 34, 26); x.fillStyle = '#6a7a5a'; x.fillRect(43, 15, 28, 20) // 액자
    x.fillStyle = '#2a1c14'; x.fillRect(0, 118, 128, 10)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
    interiorMat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.BackSide, roughness: 0.95, emissive: 0xffa050, emissiveIntensity: 0 })
    interiorMat.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = atmos.night
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = diffuseColor.rgb * vec3(1.0,0.6,0.3) * uNight * 0.5;')
    }
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), interiorMat, mats.length)
  mats.forEach((m, i) => im.setMatrixAt(i, m))
  im.computeBoundingSphere()
  return im
}
