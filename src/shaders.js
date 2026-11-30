'use strict';
// GLSL sources. The world pass renders a small G-buffer (2x2 texels per text cell);
// the composite pass turns every cell into one coloured glyph.

const MAT_GLSL = Object.entries(MAT).map(([k, v]) => `const int M_${k} = ${v};`).join('\n');

const GLSL_NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s/.9375; }
`;

const WORLD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec3 aCol;
layout(location=3) in vec3 aMat;
uniform mat4 uVP;
uniform mat4 uModel;
uniform float uTime;
uniform float uWind;
out vec3 vPos; out vec3 vNor; out vec3 vCol; flat out int vMat; out float vAux; out float vAux2;
${MAT_GLSL}
void main(){
  vec3 p = (uModel * vec4(aPos, 1.0)).xyz;
  int m = int(aMat.x + 0.5);
  float aux = aMat.y;
  // plants and cloth sway with the wind; aux is the sway weight for these materials
  if (m == M_LEAF || m == M_BARK || m == M_CLOTH || m == M_GHOST || m == M_PAPER) {
    float w = aux * uWind;
    p.x += w * (sin(uTime * 1.3 + p.z * 0.4 + p.x * 0.2) * 0.10 + sin(uTime * 2.9 + p.x * 1.7) * 0.03);
    p.z += w * sin(uTime * 1.1 + p.x * 0.3) * 0.05;
    p.y += (m == M_GHOST) ? sin(uTime * 1.6 + p.y * 2.0) * 0.03 * aux : 0.0;
  }
  vPos = p;
  vNor = normalize(mat3(uModel) * aNor);
  vCol = aCol; vMat = m; vAux = aux; vAux2 = aMat.z;
  gl_Position = uVP * vec4(p, 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
flat in int vMat;
${MAT_GLSL}
void main(){ if (vMat == M_WATER || vMat == M_GHOST || vMat == M_CLOUD) discard; }`;

const LIGHT_UNIFORMS = `
uniform vec3 uCamPos, uCamFwd; uniform float uNear, uFar;
uniform float uTime;
uniform mat4 uShadowVP; uniform highp sampler2DShadow uShadow; uniform float uShadowTexel;
uniform vec3 uMoonDir, uMoonCol, uSkyCol, uGroundCol;
uniform vec4 uLPos[12]; uniform vec4 uLCol[12];
uniform vec3 uFogCol; uniform vec4 uFog;      // x: height-fog base y, y: height density, z: dist start, w: dist end
uniform float uFogAmt, uExposure, uDistFogAmt;
uniform vec3 uTarget;
uniform vec3 uWaterCol; uniform float uWaterY;
uniform vec3 uDirtCol;
uniform vec3 uFlowerA, uFlowerB; uniform float uFlowerDensity;
uniform vec3 uRimCol;
`;

const LIGHT_FUNCS = `
float shadowAt(vec3 P, vec3 N){
  vec4 sp = uShadowVP * vec4(P + N * 0.06, 1.0);
  vec3 sc = sp.xyz / sp.w * 0.5 + 0.5;
  if (sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1.) return 1.0;
  float s = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1) - .5, float(i >> 1) - .5) * 1.5 * uShadowTexel;
    s += texture(uShadow, vec3(sc.xy + o, sc.z - 0.0012));
  }
  return s * 0.25;
}
// returns lit colour; fogLight accumulates light scattered by fog
vec3 shade(vec3 P, vec3 N, vec3 alb, float wrap, float spec, float rim, inout vec3 fogLight){
  vec3 Vd = -uCamFwd;
  float sh = shadowAt(P, N);
  float ndl = clamp((dot(N, uMoonDir) + wrap) / (1. + wrap), 0., 1.);
  vec3 hemi = mix(uGroundCol, uSkyCol, N.y * 0.5 + 0.5);
  vec3 c = alb * (uMoonCol * ndl * sh + hemi);
  // moon specular (water glints, wet stone)
  c += uMoonCol * spec * pow(max(dot(reflect(-uMoonDir, N), Vd), 0.), 60.) * sh * 3.0;
  for (int i = 0; i < 12; i++) {
    float r = uLPos[i].w; if (r <= 0.) continue;
    vec3 d = uLPos[i].xyz - P; float dist = length(d); vec3 l = d / max(dist, 1e-4);
    float att = pow(clamp(1. - dist / r, 0., 1.), 2.) / (1. + dist * dist * 0.25);
    float nl = clamp((dot(N, l) + wrap) / (1. + wrap), 0., 1.);
    c += alb * uLCol[i].rgb * nl * att * 2.2;
    c += uLCol[i].rgb * spec * pow(max(dot(reflect(-l, N), Vd), 0.), 30.) * att * 2.5;
    fogLight += uLCol[i].rgb * pow(clamp(1. - dist / r, 0., 1.), 3.);
  }
  // cool rim from behind gives silhouettes depth
  float fr = pow(1. - clamp(dot(N, Vd), 0., 1.), 3.);
  c += uRimCol * fr * rim * (0.4 + 0.6 * sh);
  return c;
}
vec3 applyFog(vec3 c, vec3 P, vec3 fogLight, out float fogAmt){
  float n = fbm(P.xz * 0.16 + vec2(uTime * 0.05, -uTime * 0.035));
  float hf = clamp(exp(-(P.y - uFog.x) * uFog.y) * smoothstep(0.3, 0.8, n) * 1.3, 0., 1.) * uFogAmt;
  float vd = dot(P - uTarget, uCamFwd);
  float df = smoothstep(uFog.z, uFog.w, vd) * uDistFogAmt;
  float f = clamp(1. - (1. - hf) * (1. - df), 0., 0.94);
  fogAmt = f;
  return mix(c, uFogCol * (0.7 + 0.6 * n) + fogLight * 0.12, f);
}
vec3 tonemap(vec3 c){ c = 1. - exp(-c * uExposure); return pow(c, vec3(1. / 2.2)); }
vec2 encDepth(float vd){ float t = clamp((vd - uNear) / (uFar - uNear), 0., 1.) * 255.; return vec2(floor(t) / 255., fract(t)); }
`;

const WORLD_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec3 vCol; flat in int vMat; in float vAux; in float vAux2;
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oData;
layout(location=2) out vec4 oEmit;
${MAT_GLSL}
${LIGHT_UNIFORMS}
${GLSL_NOISE}
${LIGHT_FUNCS}
float flicker(vec3 P){ return 0.8 + 0.2 * vnoise(vec2(uTime * 9. + P.x * 3., P.z * 3.)) + 0.1 * sin(uTime * 23. + P.y * 7.); }
void main(){
  vec3 P = vPos, N = normalize(vNor);
  int m = vMat; vec3 alb = vCol; vec3 emit = vec3(0); float sway = 0.5;
  float wrap = 0.15, spec = 0., rim = 1.0; float aux = vAux;
  vec3 fogLight = vec3(0);
  if (m == M_GRASS) {
    float n1 = fbm(P.xz * 0.35), n2 = vnoise(P.xz * 2.7);
    float wave = sin(dot(P.xz, vec2(0.55, 0.25)) - uTime * 1.6);
    float gust = fbm(P.xz * 0.12 - vec2(uTime * 0.25, uTime * 0.1));
    sway = clamp(0.5 + 0.55 * wave * gust + (n2 - 0.5) * 0.35, 0., 1.);
    alb = vCol * (0.7 + 0.6 * n1) * (0.85 + 0.35 * smoothstep(0.6, 0.95, sway));
    wrap = 0.5; rim = 0.25;
    float dirt = aux + (n1 - 0.5) * 0.55;
    if (dirt > 0.5) { m = M_DIRT; alb = uDirtCol * (0.7 + 0.6 * n2); wrap = 0.1; sway = n2; }
    else if (P.y < uWaterY + 0.18) { m = M_DIRT; alb = uDirtCol * 0.55; }
    else {
      // world-anchored flower patches
      vec2 fc = floor(P.xz * 5.0);
      float patchN = vnoise(P.xz * 0.25 + 3.1);
      float h = hash12(fc);
      if (h < uFlowerDensity * (smoothstep(0.55, 0.85, patchN) * 0.3 + vAux2 * 3.0) * smoothstep(0.3, 0.6, patchN)) {
        m = M_FLOWER; alb = mix(uFlowerA, uFlowerB, hash12(fc + 7.)); emit = alb * 0.35; sway = hash12(fc + 3.);
      }
    }
  } else if (m == M_WATER) {
    vec2 q = P.xz;
    float r1 = vnoise(q * 1.3 + vec2(uTime * 0.35, uTime * 0.2));
    float r2 = vnoise(q * 3.1 - vec2(uTime * 0.5, -uTime * 0.3));
    N = normalize(vec3((r1 - .5) * 0.9 + (r2 - .5) * 0.5, 1.0, (r2 - .5) * 0.9));
    alb = uWaterCol; spec = 1.0; wrap = 0.; rim = 0.;
    sway = fract(r1 * 2.0 + r2);
  } else if (m == M_LEAF) { wrap = 0.45; rim = 0.8; }
  else if (m == M_CLOUD) { wrap = 0.9; rim = 1.4; sway = vnoise(P.xz * 0.8 + uTime * 0.1); }
  else if (m == M_STONE || m == M_ROOF) { spec = 0.08; }
  else if (m == M_FLOWER) { sway = hash12(floor(P.xz * 14.) + floor(P.y * 14.)); emit = vCol * 0.1; wrap = 0.4; }

  vec3 c;
  bool emissive = (m == M_FIRE || m == M_SPARK || m == M_GLASS || m == M_PAPER || m == M_SHROOM || m == M_RUNE || m == M_GOLD);
  if (emissive) {
    float fl = (m == M_FIRE || m == M_PAPER || m == M_GLASS) ? flicker(P) : 0.85 + 0.15 * sin(uTime * 2. + P.x * 4.);
    emit = vCol * max(aux, 0.5) * fl;
    c = emit + shade(P, N, vCol * 0.2, 0.3, 0., 0., fogLight);
  } else if (m == M_GHOST) {
    float fr = pow(1. - clamp(dot(N, -uCamFwd), 0., 1.), 2.);
    float pulse = 0.85 + 0.15 * sin(uTime * 1.7 + P.y * 3.);
    emit = vCol * (0.35 + 1.1 * fr) * pulse;
    c = emit + shade(P, N, vCol * 0.35, 0.6, 0., 0.5, fogLight);
    sway = fr;
  } else {
    c = shade(P, N, alb, wrap, spec, rim, fogLight) + emit;
  }
  float fogAmt;
  c = applyFog(c, P, fogLight, fogAmt);
  emit *= (1. - fogAmt * 0.6);
  float vd = dot(P - uCamPos, uCamFwd);
  oCol = vec4(tonemap(c), float(m) / 255.);
  oData = vec4(encDepth(vd), sway, fogAmt);
  oEmit = vec4(tonemap(emit), 1.);
}`;

// Particles: sparks, embers, will-o-wisps, petals. Rendered as points into the same G-buffer.
const POINT_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aCol;
layout(location=2) in vec2 aSM; // size in G-buffer texels, material
uniform mat4 uVP; uniform vec3 uCamPos, uCamFwd;
out vec3 vCol; out vec3 vPos; flat out int vMat;
void main(){
  vPos = aPos; vCol = aCol; vMat = int(aSM.y + .5);
  gl_Position = uVP * vec4(aPos, 1.0);
  gl_PointSize = aSM.x;
}`;

const POINT_FS = `#version 300 es
precision highp float;
in vec3 vCol; in vec3 vPos; flat in int vMat;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oData; layout(location=2) out vec4 oEmit;
${MAT_GLSL}
${LIGHT_UNIFORMS}
${GLSL_NOISE}
${LIGHT_FUNCS}
void main(){
  vec3 fl = vec3(0); float fa;
  vec3 c = applyFog(vCol, vPos, fl, fa);
  float vd = dot(vPos - uCamPos, uCamFwd);
  oCol = vec4(tonemap(c), float(vMat) / 255.);
  oData = vec4(encDepth(vd), hash12(gl_FragCoord.xy), 0.);
  oEmit = vec4(tonemap(vCol * (1. - fa * 0.5)), 1.);
}`;

const QUAD_VS = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1,-1), vec2(3,-1), vec2(-1,3));
void main(){ gl_Position = vec4(P[gl_VertexID], 0., 1.); }`;

function compositeFS(tables) {
  return `#version 300 es
precision highp float;
uniform sampler2D uC, uD, uE, uAtlas;
uniform vec2 uRes, uCell, uGrid, uOff, uAtlasGrid;
uniform vec2 uCamCell;
uniform float uTime, uBgAmt, uFgGain, uGlow, uVignette, uRaw, uRampGamma, uRampScale, uVoidBg, uCloudBg;
uniform vec3 uVoidTop;
uniform float uSat, uRedKeep, uAOK;
vec3 sat(vec3 c, float s){ float red = smoothstep(0.06, 0.25, c.r - max(c.g, c.b)) * uRedKeep; return max(mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, mix(s, 1.5, red)), 0.); }
out vec4 o;
${MAT_GLSL}
${GLSL_NOISE}
${tables}
struct Cell { vec3 col; vec3 front; int mat; float depth; float sway; float fog; };
float dec(vec4 d){ return d.r + d.g / 255.; }
Cell fetchCell(ivec2 ci){
  ivec2 g = ivec2(uGrid);
  ci = clamp(ci, ivec2(0), g - 1);
  ivec2 b = ivec2(ci.x * 2, (g.y - 1 - ci.y) * 2);
  Cell c; c.depth = 9.; c.col = vec3(0);
  for (int i = 0; i < 4; i++) {
    ivec2 t = b + ivec2(i & 1, i >> 1);
    vec4 C = texelFetch(uC, t, 0), D = texelFetch(uD, t, 0);
    c.col += C.rgb;
    float d = dec(D);
    if (d < c.depth) { c.depth = d; c.front = C.rgb; c.mat = int(C.a * 255. + .5); c.sway = D.b; c.fog = D.a; }
  }
  c.col *= 0.25;
  return c;
}
int pick(int set, float t){
  t = clamp(t, 0., 0.999);
  ${Object.keys(GLYPH_SETS).map((k, i) => `if (set == ${i}) return ${k}[int(t * float(${k}_N))];`).join('\n  ')}
  return G_SPACE;
}
${Object.keys(GLYPH_SETS).map((k, i) => `const int S_${k} = ${i};`).join('\n')}

float glyph(int g, vec2 lf){
  int cols = int(uAtlasGrid.x);
  vec2 slot = vec2(float(g % cols), float(g / cols));
  lf = clamp(lf, vec2(0.5) / uCell, 1. - vec2(0.5) / uCell);
  return texture(uAtlas, (slot + lf) / uAtlasGrid).r;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = p - uRes * 0.5 + uOff;
  vec2 c = q / uCell + uGrid * 0.5;
  ivec2 ci = ivec2(floor(c)); vec2 lf = fract(c);
  Cell C = fetchCell(ci);
  vec3 col = mix(C.col, C.front, 0.6);
  col = sat(col, uSat);
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  float L = pow(clamp(lum, 0., 1.), uRampGamma) * uRampScale;
  vec2 wc = vec2(ci) + uCamCell;
  float h = hash12(wc), h2 = hash12(wc + 31.7);
  int m = C.mat;
  float t = lum;
  int g = G_SPACE;
  float bgK = uBgAmt, fgK = uFgGain;

  if (m == M_GRASS) {
    float dens = smoothstep(0.03, 0.3, lum);
    if (h2 > dens + 0.12) g = pick(S_GRASS, h * 0.35);
    else {
      float s = (C.sway - 0.5) * 2.0 + (h - 0.5) * 0.7;
      if (s < -0.85) g = LEAN[1];
      else if (s > 0.85) g = LEAN[0];
      else g = pick(S_GRASS, 0.25 + L * 1.0 + (h - .5) * 0.4);
    }
  } else if (m == M_FLOWER) {
    g = FLOWERS[int(C.sway * float(FLOWERS_N - 1) + .5)];
    fgK *= 1.25;
  } else if (m == M_DIRT) {
    g = pick(S_DIRT, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_WATER) {
    float w = sin(wc.x * 0.55 + uTime * 1.2 + sin(wc.y * 1.1 + uTime * 0.7) * 1.5);
    if (lum > 0.42) g = GLINT[int(h * 2.99)];
    else if (h2 < 0.25 + 0.2 * w) g = pick(S_WATER, 0.2 + L * 1.05 + w * 0.2);
    else g = pick(S_WATER, L * 1.05 + 0.15 + w * 0.3);
  } else if (m == M_LILY) {
    g = LILY[int(h * 3.99)];
  } else if (m == M_BARK || m == M_WOOD) {
    g = pick(S_BARK, L * 1.05 + (h - .5) * 0.12);
  } else if (m == M_LEAF || m == M_MOSS) {
    g = pick(S_LEAF, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_STONE || m == M_ROOF) {
    g = pick(S_STONE, L * 1.05 + (h - .5) * 0.1);
  } else if (m == M_FIRE) {
    g = pick(S_FIRE, L * 1.05 + (h - .5) * 0.08); fgK *= 1.2;
  } else if (m == M_SPARK) {
    g = SPARK[int(clamp(L * 3.0, 0., 2.99))]; fgK *= 1.4;
  } else if (m == M_CLOTH || m == M_SKIN) {
    g = pick(S_CLOTH, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_FUR) {
    g = pick(S_FUR, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_METAL || m == M_GOLD) {
    g = pick(S_METAL, L * 1.05 + (h - .5) * 0.08);
  } else if (m == M_GLASS || m == M_PAPER) {
    g = pick(S_PAPER, 0.2 + L * 0.8 + (h - .5) * 0.1);
  } else if (m == M_SHROOM) {
    g = pick(S_SHROOM, L * 1.05);
  } else if (m == M_RUNE) {
    g = RUNES[int(h * float(RUNES_N) * 0.999)]; fgK *= 1.3;
  } else if (m == M_GHOST) {
    g = pick(S_GHOST, 0.15 + L * 1.05 + (h - .5) * 0.08);
    fgK *= 1.25; bgK *= 0.6;
  } else if (m == M_CLOUD) {
    g = pick(S_CLOUD, 0.1 + (C.sway - .3) * 0.7 + (1. - smoothstep(0.2, 0.8, lum)) * 0.4 + (h - .5) * 0.1);
    bgK = uCloudBg; fgK = 1.15;
  } else if (m == M_VOID) {
    float sky = pow(clamp(1. - p.y / uRes.y, 0., 1.), 1.6);
    col = mix(col, uVoidTop, sky);
    g = pick(S_MIST, L * 0.9 + (h - .5) * 0.08); bgK = uVoidBg; fgK *= 0.8;
  } else {
    g = pick(S_GEN, L * 1.05);
  }
  // fog dissolves glyphs into soft mist characters
  if (C.fog > 0.55 && m != M_SPARK && m != M_FIRE && m != M_FLOWER && h2 < (C.fog - 0.55) * 2.4)
    g = pick(S_MIST, L * 1.05 + (h - .5) * 0.08);

  // occlusion halo: darken cells sitting just behind a nearer neighbour
  float ao = 0.;
  for (int k = 0; k < 4; k++) {
    ivec2 o2 = ivec2(k == 0 ? 1 : k == 1 ? -1 : 0, k == 2 ? 1 : k == 3 ? -1 : 0);
    Cell N = fetchCell(ci + o2);
    ao = max(ao, smoothstep(0.004, 0.03, C.depth - N.depth));
  }
  float shadeK = 1. - uAOK * ao;

  if (uRaw > 0.5) { o = vec4(col, 1.); return; }
  float a = glyph(g, lf);
  vec3 fg = col * fgK * (1.0 + 0.8 * (1. - smoothstep(0., 0.4, lum)));
  vec2 suv = vec2(c.x, uGrid.y - c.y) / uGrid;
  vec3 sm = texture(uC, suv).rgb;
  sm = sat(sm, uSat);
  vec3 bg = mix(col, sm, 0.7) * bgK;
  vec3 outc = mix(bg, fg, a) * shadeK;

  // bloom from emissive buffer
  vec2 uv = (vec2(c.x, uGrid.y - c.y)) / uGrid;
  vec3 glow = textureLod(uE, uv, 2.0).rgb * 0.18 + textureLod(uE, uv, 3.5).rgb * 0.22 + textureLod(uE, uv, 5.0).rgb * 0.3;
  outc += sat(glow, uSat) * uGlow * (1. - 0.5 * a);

  vec2 vq = p / uRes - 0.5;
  outc *= 1. - uVignette * smoothstep(0.25, 0.85, length(vq * vec2(1.0, 1.15)));
  o = vec4(outc, 1.);
}`;
}
