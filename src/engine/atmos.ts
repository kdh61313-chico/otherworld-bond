// 날씨·빛의 공용 상태: 바람에 흔들리는 풀잎, 물결, 밤에 켜지는 창문과 가로등
import * as THREE from 'three'

export const atmos = { time: { value: 0 }, night: { value: 0 }, wind: { value: 1 } }

/** 가로등 머리 (모든 가로등이 같이 써요) */
export const LAMP_MAT = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb44a, emissiveIntensity: 0.9 })
export const LAMPS: THREE.Vector3[] = []
const glass: THREE.MeshStandardMaterial[] = []

export function setNightGlow(n: number) {
  atmos.night.value = n
  LAMP_MAT.emissiveIntensity = 0.35 + n * 4.2
  for (const m of glass) m.emissiveIntensity = n * 2.4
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
  }
  m.needsUpdate = true
}

/** 바다: 반짝이는 물결, 비스듬히 보면 하늘빛으로 (프레넬) */
export function watery(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = atmos.time
    sh.uniforms.uNight = atmos.night
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform float uNight; varying vec3 vWPos;\n${NOISE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 p = vWPos.xz;
          float e = 0.35;
          float h0 = a_n2(p * 0.45 + vec2(uTime * 0.35, uTime * 0.2)) + 0.5 * a_n2(p * 1.3 - vec2(uTime * 0.5, -uTime * 0.3));
          float hx = a_n2((p + vec2(e, 0.0)) * 0.45 + vec2(uTime * 0.35, uTime * 0.2)) + 0.5 * a_n2((p + vec2(e, 0.0)) * 1.3 - vec2(uTime * 0.5, -uTime * 0.3));
          float hz = a_n2((p + vec2(0.0, e)) * 0.45 + vec2(uTime * 0.35, uTime * 0.2)) + 0.5 * a_n2((p + vec2(0.0, e)) * 1.3 - vec2(uTime * 0.5, -uTime * 0.3));
          vec3 wn = normalize(vec3(-(hx - h0) * 1.6, 1.0, -(hz - h0) * 1.6));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 vdir = normalize(cameraPosition - vWPos);
          float fres = pow(1.0 - max(dot(vdir, vec3(0.0, 1.0, 0.0)), 0.0), 4.0);
          vec3 skyC = mix(vec3(0.62, 0.8, 0.95), vec3(0.08, 0.12, 0.24), uNight);
          outgoingLight = mix(outgoingLight, skyC, fres * 0.55);
        }
        #include <opaque_fragment>`)
  }
  m.needsUpdate = true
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
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNorm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNorm = normalize(mat3(modelMatrix) * objectNormal);')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos; varying vec3 vWNorm;\n${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 p = vWPos.xz;
          float big = a_n2(p * 0.018) * 0.6 + a_n2(p * 0.07) * 0.4;
          float tiny = a_n2(p * 1.7);
          diffuseColor.rgb *= 0.84 + big * 0.3 + (tiny - 0.5) * 0.08;
          // 따뜻한 풀빛과 서늘한 풀빛이 섞여요
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.02, 0.86), smoothstep(0.55, 0.8, a_n2(p * 0.03 + 7.0)));
          float slope = 1.0 - clamp(vWNorm.y, 0.0, 1.0);
          vec3 rockC = vec3(0.52, 0.5, 0.46) * (0.85 + tiny * 0.3);
          diffuseColor.rgb = mix(diffuseColor.rgb, rockC, smoothstep(0.32, 0.55, slope));
        }`)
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
