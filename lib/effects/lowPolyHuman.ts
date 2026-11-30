import { delaunay } from './delaunay'
import type { EffectFrame, Landmark, VisualEffect } from './types'

/**
 * EFFECT 02 — LOW RESOLUTION HUMAN
 *
 * Builds a ~64-vertex head from MediaPipe face landmarks (decimated and
 * Delaunay-triangulated once), adds an extruded hair/skull ring plus a
 * primitive neck and shoulder rig, then renders it in WebGL2 at 320×240 with
 * a tiny nearest-filtered photographic texture, flat per-triangle lighting,
 * vertex snapping and 15-bit dithered colour — a PS2-era character viewer.
 */

const RW = 320
const RH = 240
const FACE_TEX = 88
const BODY_TEX_W = 96
const BODY_TEX_H = 72

const OVAL = [10, 297, 284, 389, 454, 361, 397, 379, 400, 152, 176, 150, 172, 132, 234, 162, 54, 67]
const INNER = [
  70, 105, 107, 336, 334, 300,
  33, 159, 133, 145, 362, 386, 263, 374,
  168, 6, 197, 4, 1, 98, 327, 2,
  61, 0, 291, 17, 13, 14,
  50, 280, 205, 425, 118, 347, 116, 345,
  151, 9, 108, 337,
  199, 175, 214, 434, 230, 450,
]
const FACE_POINTS = [...OVAL, ...INNER]

const MESH_VS = `#version 300 es
in vec3 aPos;
in vec2 aUv;
uniform vec2 uRes;
uniform vec2 uSnap;
uniform float uDepthScale;
out vec2 vUv;
out vec3 vPos;
void main() {
  vec2 ndc = vec2(aPos.x / uRes.x * 2.0 - 1.0, 1.0 - aPos.y / uRes.y * 2.0);
  ndc = floor(ndc * uSnap + 0.5) / uSnap;
  vUv = aUv;
  vPos = vec3(aPos.x, -aPos.y, -aPos.z * uDepthScale);
  gl_Position = vec4(ndc, clamp(aPos.z / uRes.x, -0.95, 0.95), 1.0);
}`

const MESH_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vPos;
uniform sampler2D uTex;
uniform vec2 uTexSize;
uniform vec3 uLight;
uniform float uAmbient;
uniform float uUnlit;
out vec4 outColor;
float bayer(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return float(m[i]) / 16.0;
}
void main() {
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  if (n.z < 0.0) n = -n;
  vec3 L = normalize(uLight);
  float diff = max(dot(n, L), 0.0);
  vec2 uv = (floor(clamp(vUv, 0.0, 0.999) * uTexSize) + 0.5) / uTexSize;
  vec3 tex = texture(uTex, uv).rgb;
  tex = mix(vec3(dot(tex, vec3(0.299, 0.587, 0.114))), tex, 1.12);
  tex = (tex - 0.5) * 1.08 + 0.5;
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 10.0) * 0.1;
  vec3 lit = tex * (uAmbient + diff * (1.0 - uAmbient) * 1.3) + spec * vec3(1.0, 0.97, 0.9);
  lit = mix(lit, tex * 0.85, uUnlit);
  lit = mix(lit, lit * vec3(0.92, 0.96, 1.08), 0.35);
  float d = (bayer(gl_FragCoord.xy) - 0.5) / 31.0;
  lit = floor(clamp(lit + d, 0.0, 1.0) * 31.0 + 0.5) / 31.0;
  outColor = vec4(lit, 1.0);
}`

const BG_VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.999, 1.0);
}`

const BG_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
float bayer(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
  return float(m[i]) / 16.0;
}
void main() {
  vec3 top = vec3(0.30, 0.34, 0.40);
  vec3 bottom = vec3(0.08, 0.09, 0.11);
  vec3 c = mix(bottom, top, smoothstep(0.0, 1.0, vUv.y));
  float horizon = 0.3;
  if (vUv.y < horizon) {
    float depth = (horizon - vUv.y) / horizon;
    float z = 1.0 / max(depth, 0.02);
    vec2 g = vec2((vUv.x - 0.5) * z * 2.0, z);
    vec2 f = abs(fract(g * 0.6) - 0.5);
    float line = step(0.46, max(f.x, f.y));
    c = mix(vec3(0.11, 0.12, 0.14), vec3(0.2, 0.22, 0.25), depth * 0.5);
    c += line * 0.07 * depth;
  }
  float d = (bayer(gl_FragCoord.xy) - 0.5) / 31.0;
  c = floor(clamp(c + d, 0.0, 1.0) * 31.0 + 0.5) / 31.0;
  outColor = vec4(c, 1.0);
}`

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const make = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) ?? 'shader compile failed')
    }
    return s
  }
  const p = gl.createProgram()!
  gl.attachShader(p, make(gl.VERTEX_SHADER, vs))
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs))
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p) ?? 'program link failed')
  }
  return p
}

function makeTexture(gl: WebGL2RenderingContext) {
  const t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return t
}

interface GLState {
  gl: WebGL2RenderingContext
  mesh: WebGLProgram
  bg: WebGLProgram
  meshVao: WebGLVertexArrayObject
  meshBuf: WebGLBuffer
  bgVao: WebGLVertexArrayObject
  faceTex: WebGLTexture
  bodyTex: WebGLTexture
  u: Record<string, WebGLUniformLocation | null>
}

export function createLowPolyHuman(): VisualEffect {
  let W = 640
  let H = 480
  let canvas: HTMLCanvasElement | null = null
  let state: GLState | null = null
  let failed = false
  let faceCanvas: HTMLCanvasElement | null = null
  let faceCtx: CanvasRenderingContext2D | null = null
  let bodyCanvas: HTMLCanvasElement | null = null
  let bodyCtx: CanvasRenderingContext2D | null = null
  let smooth: Float32Array | null = null
  let triangles: [number, number, number][] | null = null
  let crop = { x: 0, y: 0, s: 1 }
  let lostFrames = 0
  const verts = new Float32Array(4096 * 5)

  function setupGL() {
    canvas = document.createElement('canvas')
    canvas.width = RW
    canvas.height = RH
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true })
    if (!gl) throw new Error('WebGL2 unavailable')
    const mesh = compile(gl, MESH_VS, MESH_FS)
    const bg = compile(gl, BG_VS, BG_FS)

    const meshVao = gl.createVertexArray()!
    const meshBuf = gl.createBuffer()!
    gl.bindVertexArray(meshVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf)
    gl.bufferData(gl.ARRAY_BUFFER, verts.byteLength, gl.DYNAMIC_DRAW)
    const aPos = gl.getAttribLocation(mesh, 'aPos')
    const aUv = gl.getAttribLocation(mesh, 'aUv')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 20, 0)
    gl.enableVertexAttribArray(aUv)
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 20, 12)

    const bgVao = gl.createVertexArray()!
    gl.bindVertexArray(bgVao)
    const bgBuf = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const aBg = gl.getAttribLocation(bg, 'aPos')
    gl.enableVertexAttribArray(aBg)
    gl.vertexAttribPointer(aBg, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)

    const names = ['uRes', 'uSnap', 'uDepthScale', 'uTex', 'uTexSize', 'uLight', 'uAmbient', 'uUnlit']
    const u: GLState['u'] = {}
    for (const name of names) u[name] = gl.getUniformLocation(mesh, name)

    state = {
      gl,
      mesh,
      bg,
      meshVao,
      meshBuf,
      bgVao,
      faceTex: makeTexture(gl),
      bodyTex: makeTexture(gl),
      u,
    }

    faceCanvas = document.createElement('canvas')
    faceCanvas.width = FACE_TEX
    faceCanvas.height = FACE_TEX
    faceCtx = faceCanvas.getContext('2d')
    bodyCanvas = document.createElement('canvas')
    bodyCanvas.width = BODY_TEX_W
    bodyCanvas.height = BODY_TEX_H
    bodyCtx = bodyCanvas.getContext('2d')
  }

  function init(width: number, height: number) {
    W = width
    H = height
    if (!state && !failed) {
      try {
        setupGL()
      } catch (error) {
        console.warn('[photo-booth] Low Resolution Human: WebGL setup failed', error)
        failed = true
      }
    }
    reset()
  }

  function reset() {
    smooth = null
    triangles = null
    lostFrames = 0
  }

  function updateLandmarks(lms: Landmark[]) {
    if (!smooth) {
      smooth = new Float32Array(lms.length * 3)
      for (let i = 0; i < lms.length; i++) {
        smooth[i * 3] = lms[i].x * W
        smooth[i * 3 + 1] = lms[i].y * H
        smooth[i * 3 + 2] = lms[i].z * W
      }
      return
    }
    const k = 0.45
    for (let i = 0; i < lms.length; i++) {
      smooth[i * 3] += (lms[i].x * W - smooth[i * 3]) * k
      smooth[i * 3 + 1] += (lms[i].y * H - smooth[i * 3 + 1]) * k
      smooth[i * 3 + 2] += (lms[i].z * W - smooth[i * 3 + 2]) * k
    }
  }

  function point(i: number): [number, number, number] {
    const s = smooth!
    return [s[i * 3], s[i * 3 + 1], s[i * 3 + 2]]
  }

  function buildGeometry() {
    const nose = point(1)
    const left = point(234)
    const right = point(454)
    const top = point(10)
    const chin = point(152)
    const faceW = Math.hypot(right[0] - left[0], right[1] - left[1])
    const faceH = Math.hypot(chin[0] - top[0], chin[1] - top[1])
    const cx = (left[0] + right[0]) / 2
    const cy = (top[1] + chin[1]) / 2

    // Slightly off proportions: chunky jaw, elongated chin, broad cheeks.
    const deform = (p: [number, number, number]): [number, number, number] => {
      const dx = p[0] - cx
      const dy = p[1] - cy
      const below = Math.max(0, dy / (faceH * 0.5))
      return [cx + dx * (1.05 + below * 0.05), cy + dy * (1.04 + below * 0.06), p[2] * 1.15]
    }

    const facePts = FACE_POINTS.map((i) => deform(point(i)))

    if (!triangles) {
      triangles = delaunay(facePts.map((p) => [p[0], p[1]]))
    }

    const size = Math.max(faceW, faceH) * 1.9
    const targetX = cx - size / 2
    const targetY = cy - size * 0.56
    const q = 4
    crop.x += (Math.round(targetX / q) * q - crop.x) * 0.35
    crop.y += (Math.round(targetY / q) * q - crop.y) * 0.35
    crop.s += (Math.round(size / q) * q - crop.s) * 0.35
    const fuv = (x: number, y: number): [number, number] => [(x - crop.x) / crop.s, (y - crop.y) / crop.s]

    let o = 0
    const push = (x: number, y: number, z: number, u: number, v: number) => {
      verts[o++] = x
      verts[o++] = y
      verts[o++] = z
      verts[o++] = u
      verts[o++] = v
    }

    // ---- body (neck + shoulders), textured from the full frame ----
    const bodyStart = 0
    const jawL = deform(point(172))
    const jawR = deform(point(397))
    const jawW = Math.abs(jawR[0] - jawL[0])
    const ncx = (jawL[0] + jawR[0]) / 2 + (nose[0] - cx) * -0.25
    const neckTopY = chin[1] - faceH * 0.18
    const neckBotY = chin[1] + faceH * 0.38
    const shoulderY = chin[1] + faceH * 0.58
    const back = faceW * 0.25
    const nTL = [ncx - jawW * 0.34, neckTopY, back]
    const nTR = [ncx + jawW * 0.34, neckTopY, back]
    const nBL = [ncx - jawW * 0.4, neckBotY, back * 0.6]
    const nBR = [ncx + jawW * 0.4, neckBotY, back * 0.6]
    const sL = [ncx - faceW * 1.35, shoulderY + faceH * 0.12, back * 1.4]
    const sR = [ncx + faceW * 1.35, shoulderY + faceH * 0.12, back * 1.4]
    const tL = [ncx - faceW * 0.85, shoulderY - faceH * 0.02, back * 0.4]
    const tR = [ncx + faceW * 0.85, shoulderY - faceH * 0.02, back * 0.4]
    const aL = [ncx - faceW * 1.7, shoulderY + faceH * 0.9, back * 1.6]
    const aR = [ncx + faceW * 1.7, shoulderY + faceH * 0.9, back * 1.6]
    const chest = [ncx, shoulderY + faceH * 0.75, -back * 0.5]
    const bL = [ncx - faceW * 1.8, H + faceH, back * 1.2]
    const bR = [ncx + faceW * 1.8, H + faceH, back * 1.2]
    const bC = [ncx, H + faceH, -back * 0.2]
    const bodyTris = [
      [nTL, nTR, nBR], [nTL, nBR, nBL],
      [nBL, nBR, chest], [nBL, chest, tL], [nBR, tR, chest],
      [tL, nBL, sL], [tR, sR, nBR],
      [tL, chest, aL], [tL, aL, sL], [tR, aR, chest], [tR, sR, aR],
      [aL, chest, bL], [chest, bC, bL], [chest, aR, bR], [chest, bR, bC],
    ]
    for (const tri of bodyTris) {
      for (const p of tri) push(p[0], p[1], p[2], p[0] / W, p[1] / H)
    }
    const bodyCount = (o / 5) - bodyStart

    // ---- face mesh ----
    const faceStart = o / 5
    for (const [a, b, c] of triangles) {
      for (const p of [facePts[a], facePts[b], facePts[c]]) {
        const [u, v] = fuv(p[0], p[1])
        push(p[0], p[1], p[2], u, v)
      }
    }

    // ---- skull / hair ring extruded from the oval ----
    const ring = OVAL.map((_, k) => facePts[k])
    const ext = ring.map((p) => {
      const dx = p[0] - cx
      const dy = p[1] - cy
      const len = Math.hypot(dx, dy) || 1
      const dirY = dy / len
      const f = dirY < 0 ? 1.14 + 0.36 * -dirY : 1.14 - 0.14 * dirY
      const uf = 1 + (f - 1) * 0.72
      return {
        pos: [cx + dx * f, cy + dy * f, p[2] + faceW * 0.32] as [number, number, number],
        uv: fuv(cx + dx * uf, cy + dy * uf),
      }
    })
    for (let k = 0; k < ring.length; k++) {
      const k2 = (k + 1) % ring.length
      const o1 = ring[k]
      const o2 = ring[k2]
      const e1 = ext[k]
      const e2 = ext[k2]
      const u1 = fuv(o1[0], o1[1])
      const u2 = fuv(o2[0], o2[1])
      push(o1[0], o1[1], o1[2], u1[0], u1[1])
      push(o2[0], o2[1], o2[2], u2[0], u2[1])
      push(e1.pos[0], e1.pos[1], e1.pos[2], e1.uv[0], e1.uv[1])
      push(o2[0], o2[1], o2[2], u2[0], u2[1])
      push(e2.pos[0], e2.pos[1], e2.pos[2], e2.uv[0], e2.uv[1])
      push(e1.pos[0], e1.pos[1], e1.pos[2], e1.uv[0], e1.uv[1])
    }
    const faceCount = o / 5 - faceStart

    return { floats: o, bodyStart, bodyCount, faceStart, faceCount }
  }

  function uploadTexture(gl: WebGL2RenderingContext, tex: WebGLTexture, src: HTMLCanvasElement) {
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
  }

  function render2DFallback(frame: EffectFrame, out: CanvasRenderingContext2D) {
    if (!bodyCtx) {
      bodyCanvas = document.createElement('canvas')
      bodyCanvas.width = BODY_TEX_W
      bodyCanvas.height = BODY_TEX_H
      bodyCtx = bodyCanvas.getContext('2d')
    }
    bodyCtx!.drawImage(frame.source, 0, 0, BODY_TEX_W, BODY_TEX_H)
    out.imageSmoothingEnabled = false
    out.drawImage(bodyCanvas!, 0, 0, W, H)
  }

  function render(frame: EffectFrame, out: CanvasRenderingContext2D) {
    if (frame.width !== W || frame.height !== H || (!state && !failed)) init(frame.width, frame.height)
    if (!state) {
      render2DFallback(frame, out)
      return
    }
    const { gl, u } = state

    bodyCtx!.imageSmoothingEnabled = true
    bodyCtx!.drawImage(frame.source, 0, 0, BODY_TEX_W, BODY_TEX_H)
    uploadTexture(gl, state.bodyTex, bodyCanvas!)

    if (frame.face) {
      lostFrames = 0
      updateLandmarks(frame.face.landmarks)
    } else if (++lostFrames > 20) {
      smooth = null
    }

    gl.viewport(0, 0, RW, RH)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)

    gl.useProgram(state.mesh)
    gl.uniform2f(u.uRes, W, H)
    gl.uniform2f(u.uSnap, RW / 3, RH / 3)
    gl.uniform1f(u.uDepthScale, 1.7)
    gl.uniform3f(u.uLight, -0.55, 0.65, 0.75)
    gl.uniform1f(u.uAmbient, 0.42)
    gl.uniform1i(u.uTex, 0)
    gl.activeTexture(gl.TEXTURE0)

    if (!smooth) {
      // No face yet: a crude low-res pass of the whole frame.
      const quad = [
        [0, 0], [W, 0], [W, H], [0, 0], [W, H], [0, H],
      ]
      let o = 0
      for (const [x, y] of quad) {
        verts[o++] = x
        verts[o++] = y
        verts[o++] = 0
        verts[o++] = x / W
        verts[o++] = y / H
      }
      gl.bindVertexArray(state.meshVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, state.meshBuf)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts, 0, o)
      gl.bindTexture(gl.TEXTURE_2D, state.bodyTex)
      gl.uniform2f(u.uTexSize, BODY_TEX_W / 1.5, BODY_TEX_H / 1.5)
      gl.uniform1f(u.uUnlit, 1)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    } else {
      gl.useProgram(state.bg)
      gl.bindVertexArray(state.bgVao)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.useProgram(state.mesh)
      const geo = buildGeometry()

      faceCtx!.imageSmoothingEnabled = true
      faceCtx!.fillStyle = '#000'
      faceCtx!.fillRect(0, 0, FACE_TEX, FACE_TEX)
      faceCtx!.drawImage(frame.source, crop.x, crop.y, crop.s, crop.s, 0, 0, FACE_TEX, FACE_TEX)
      uploadTexture(gl, state.faceTex, faceCanvas!)

      gl.bindVertexArray(state.meshVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, state.meshBuf)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts, 0, geo.floats)
      gl.uniform1f(u.uUnlit, 0)

      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LESS)
      gl.bindTexture(gl.TEXTURE_2D, state.bodyTex)
      gl.uniform2f(u.uTexSize, BODY_TEX_W, BODY_TEX_H)
      gl.drawArrays(gl.TRIANGLES, geo.bodyStart, geo.bodyCount)

      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.bindTexture(gl.TEXTURE_2D, state.faceTex)
      gl.uniform2f(u.uTexSize, FACE_TEX, FACE_TEX)
      gl.drawArrays(gl.TRIANGLES, geo.faceStart, geo.faceCount)
    }
    gl.bindVertexArray(null)

    out.imageSmoothingEnabled = false
    out.drawImage(canvas!, 0, 0, W, H)
  }

  function dispose() {
    if (state) {
      const { gl } = state
      gl.deleteTexture(state.faceTex)
      gl.deleteTexture(state.bodyTex)
      gl.deleteBuffer(state.meshBuf)
      gl.deleteProgram(state.mesh)
      gl.deleteProgram(state.bg)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
    state = null
    canvas = null
  }

  return { init, reset, render, dispose }
}
