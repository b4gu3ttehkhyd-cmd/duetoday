import { el, icon } from './dom.js?v=86';
import {
  NAV_SNAP_LAMBDA,
  NAV_WHEEL_SETTLE_DELAY_MS,
  TAB_BAR_WHEEL_OPTIONS,
  computeSliderWheelStepFraction,
  findNearestUnlockedIndex,
  interpolateTabExtent,
  normalizeWheelDelta,
  stepCriticallyDamped,
  stepDirectNavWheelPosition,
  stepNavWheelTarget
} from './wheel-scroll.js?v=4';
import { computeLeadingEdgeVelocityBias } from './motion-part3-math.js?v=2';

let navWheelScrubUntil = 0;

function markNavWheelScrub(windowMs = 260) {
  navWheelScrubUntil = Math.max(navWheelScrubUntil, performance.now() + windowMs);
}

export function isNavWheelScrubbing() {
  return performance.now() < navWheelScrubUntil;
}

/**
 * Liquid Optics Fullscreen WebGL Engine + Persistent Floating Bottom Navigation Dock
 * Implements the exact Liquid Optics optical refraction specification across the entire
 * DueToday Web/PWA workspace (#lg-bg stage + #lg-gl fullscreen WebGL shader + floating .lg-dock):
 * ior=1.72, thickness=24, bevel=0.92, dispersion=0.72, frost=0.08, caustic=1.22, lensZoom=1.32,
 * tint=#111116, tintDensity=0.28, edgeBorder=0.24, cardVeil=0.26, specular=0.36, fresnel=0.42,
 * lightAzimuth=300, lightElevation=38, stiffness=340, damping=26.
 */

const CFG = {
  ior: 2.4,
  thickness: 40,
  bevel: 1.0,
  dispersion: 1.0,
  frost: 0.11,
  caustic: 1.5,
  lensZoom: 1.24,
  tintDark: '#FFFFFF',
  tintLight: '#FFFFFF',
  accentDark: '#FFFFFF',
  accentLight: '#111116',
  tintDensity: 0,
  edgeBorder: 0.24,
  cardVeil: 0.26,
  specular: 0,
  fresnel: 0.02,
  lightAzimuth: 275,
  lightElevation: 10,
  liquidMotion: 0.74,
  stiffness: 340,
  damping: 26,
  dragStretch: 1
};

const VS =
  'attribute vec2 p;uniform vec4 r;varying vec2 v;void main(){v=p;vec2 s=r.xy+p*r.zw;gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,0.,1.);}';

const FS = `precision highp float;
varying vec2 v;
uniform sampler2D bg;
uniform vec4 r;
uniform vec2 sz;
uniform float ior,thk,bev,dsp,frs,cst,zoom,td,spc,fres,lm,lightM,eb,mr,va,tp,radPx,am,opa;
uniform vec3 tint,accent,ld;

float smax(float a,float b,float k){
  float h=max(k-abs(a-b),0.)/max(k,.0005);
  return max(a,b)+h*h*k*.25;
}
float sd(vec2 p,vec2 b,float rd){
  vec2 q=abs(p)-b+rd;
  return min(max(q.x,q.y),0.)+length(max(q,0.))-rd;
}
float sdS(vec2 p,vec2 b,float rd,float k){
  vec2 q=abs(p)-b+rd;
  return min(smax(q.x,q.y,k),0.)+length(max(q,0.))-rd;
}
vec3 samp(vec2 uv,float b){
  vec2 u=clamp(uv,.002,.998);
  if(b<.0005)return texture2D(bg,u).rgb;
  float o=b*.78;
  return texture2D(bg,clamp(uv+vec2(o,o),.002,.998)).rgb*.25
       + texture2D(bg,clamp(uv+vec2(-o,o),.002,.998)).rgb*.25
       + texture2D(bg,clamp(uv+vec2(o,-o),.002,.998)).rgb*.25
       + texture2D(bg,clamp(uv+vec2(-o,-o),.002,.998)).rgb*.25;
}
vec3 sampD(vec2 uv,float b){
  vec2 u=clamp(uv,.002,.998);
  if(b<.0005)return texture2D(bg,u).rgb;
  float o=b*.85;
  return (texture2D(bg,clamp(uv+vec2(0.,o),.002,.998)).rgb
        + texture2D(bg,clamp(uv+vec2(o*.866,-o*.5),.002,.998)).rgb
        + texture2D(bg,clamp(uv+vec2(-o*.866,-o*.5),.002,.998)).rgb)*.3333333;
}
void main(){
  float pxY=max(sz.y,1.);
  float a=sz.x/pxY;
  vec2 p=(v-.5)*vec2(a,1.),h=vec2(a*.5,.5);
  float maxRd=min(.46,a*.46);
  float rd=radPx>=0.?min(maxRd,radPx/pxY):maxRd;
  float isD=(tp>.5&&tp<1.5)?1.:0.;
  float aa=clamp(1.1/pxY,.0018,.009);
  float insBase=isD>.5?mix(.01,.03,clamp(lm*.45,0.,1.)):.01;
  float ins=min(insBase,max(aa*1.25,1.5/pxY));
  vec2 hb=h-ins;
  float d=sd(p,hb,rd);
  float al=(1.-smoothstep(-aa,aa,d))*clamp(opa,0.,1.);
  if(al<=.001)discard;

  float minD=min(sz.x,sz.y);
  float bw=mix(5.,min(26.,minD*.44),bev)/max(sz.y,1.);
  float ed=clamp(-d/max(bw,.02),0.,1.);
  vec2 bu=r.xy+v*r.zw;
  float br=frs*.013,thS=thk/16.;

  if(ed>=.995&&isD<.5){
    vec3 col=samp(bu,br);
    float op=.18*td;
    if(op>.001)col=col*exp(-(1.-tint)*op*2.8)+tint*(op*.22);
    if(va>.001)col=mix(col,lightM>.5?mix(vec3(.96),tint,.14):mix(vec3(.04,.04,.06),tint,.12),va);
    if(am>.001)col=mix(col,accent,am);
    gl_FragColor=vec4(clamp(col,0.,1.)*al,al);
    return;
  }

  float sk=max(rd*1.188,bw*.9),e=.004,d0=sdS(p,hb,rd,sk);
  vec2 g=vec2(sdS(p+vec2(e,0.),hb,rd,sk)-d0,sdS(p+vec2(0.,e),hb,rd,sk)-d0);
  float gl2=length(g);
  g=gl2>.0001?(g/gl2):vec2(0.);
  float sl=pow(1.-ed,1.2)*(1.-smoothstep(.65,1.,ed))*.94;
  vec3 N=normalize(vec3(g*sl,sqrt(max(.08,1.-sl*sl)))),V=vec3(0.,0.,1.);
  bu-=(v-.5)*r.zw*(clamp((zoom-1.)*.24,0.,.16)*(1.-ed*.35));

  vec3 col;
  float dp=dsp*.055,rs=.068*thS;
  if(dp<.001||(ed>.82&&isD<.5)){
    col=samp(bu+refract(-V,N,1./max(1.01,ior)).xy*rs,br);
  }else{
    col.r=sampD(bu+refract(-V,N,1./max(1.01,ior-dp)).xy*rs,br).r;
    col.g=sampD(bu+refract(-V,N,1./max(1.01,ior)).xy*rs,br).g;
    col.b=sampD(bu+refract(-V,N,1./max(1.01,ior+dp)).xy*rs,br).b;
  }

  float op=mix(.18,1.,pow(1.-ed,1.45))*td;
  if(op>.001)col=col*exp(-(1.-tint)*op*2.8)+tint*(op*.22);
  if(va>.001)col=mix(col,lightM>.5?mix(vec3(.96),tint,.14):mix(vec3(.04,.04,.06),tint,.12),va);
  if(am>.001)col=mix(col,accent,am*mix(.86,1.,ed));
  if(lightM>.5)col-=(1.-smoothstep(0.,.24,ed))*.07;

  vec3 L=normalize(ld),H=normalize(L+V);
  float es=max(spc,mr*.55),ef=max(fres,mr),rm=smoothstep(.09,0.,abs(ed-.045));
  col+=pow(max(dot(N,H),0.),64.)*1.05*es+pow(1.-max(dot(N,V),0.),3.)*ef*.52;
  vec3 rimTint=mix(lightM>.5?vec3(.16):vec3(1.),tint,td*.55);
  col+=rimTint*rm*max(eb,mr)*.5;
  col+=mix(vec3(1.),tint,td*.45)*pow(max(dot(N,normalize(vec3(-L.xy,.45))),0.),6.)*(1.-ed)*.28*cst*(isD>.5?1.:.4);

  gl_FragColor=vec4(clamp(col,0.,1.)*al,al);
}`;

const UNIFORM_NAMES = [
  'bg', 'r', 'sz', 'ior', 'thk', 'bev', 'dsp', 'frs', 'cst',
  'zoom', 'td', 'spc', 'fres', 'lm', 'lightM', 'eb', 'mr', 'va',
  'tint', 'accent', 'ld', 'tp', 'radPx', 'am', 'opa'
];

const LIGHT_DIR = (() => {
  const az = (CFG.lightAzimuth * Math.PI) / 180;
  const elRad = (CFG.lightElevation * Math.PI) / 180;
  return [
    Math.cos(az) * Math.cos(elRad),
    Math.sin(az) * Math.cos(elRad),
    Math.max(0.15, Math.sin(elRad))
  ];
})();

function parseHexRgb(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  const n = /^[0-9a-fA-F]{6}$/.test(full) ? parseInt(full, 16) : 0xffffff;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function hexToRgba(hex, alpha) {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
}

const PALETTE = {
  bgDark: '#030305',
  bgLight: '#F2F2F6',
  glowDark: '#DCE0EE',
  glowLight: '#AAAEC0',
  accentDarkRgb: parseHexRgb(CFG.accentDark),
  accentLightRgb: parseHexRgb(CFG.accentLight)
};

function resolveIsLightMode(theme) {
  const attr =
    theme ||
    (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme'));
  if (attr === 'light') return true;
  if (attr === 'dark') return false;
  return false;
}

function isBudgetDevice() {
  return (
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
    (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
  );
}

function createGlContext(canvas) {
  const opts = {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'low-power'
  };
  const gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts);
  if (!gl) return null;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, VS);
  const fs = compile(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) {
    return null;
  }

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    return null;
  }

  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
    gl.STATIC_DRAW
  );
  const pLoc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(pLoc);
  gl.vertexAttribPointer(pLoc, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const U = {};
  UNIFORM_NAMES.forEach((k) => {
    U[k] = gl.getUniformLocation(prog, k);
  });

  return { gl, prog, tex, U };
}

function drawLiquidOpticsStage(ctx, w, h, isLightMode) {
  if (!ctx || w < 2 || h < 2) return;
  ctx.fillStyle = isLightMode ? PALETTE.bgLight : PALETTE.bgDark;
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient optical depth orb driven by custom glass tint / accent (pure cool neutral at default)
  const r1 = Math.min(w, h) * 0.52;
  const g1 = ctx.createRadialGradient(w * 0.38, h * 0.42, 0, w * 0.38, h * 0.42, r1);
  const orbAlpha = isLightMode
    ? 0.12 + CFG.tintDensity * 0.1
    : 0.05 + CFG.tintDensity * 0.12;
  const glowHex = isLightMode ? PALETTE.glowLight : PALETTE.glowDark;
  g1.addColorStop(0, hexToRgba(glowHex, Math.min(0.26, orbAlpha)));
  g1.addColorStop(1, 'transparent');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  // Faint 48px optical refraction grid
  ctx.strokeStyle = isLightMode ? 'rgba(14, 14, 18, 0.05)' : 'rgba(255, 255, 255, 0.032)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = (w % 48) * 0.5; x < w; x += 48) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = (h % 48) * 0.5; y < h; y += 48) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
}

function bindSharedUniforms(gl, U, isLightMode) {
  const tintRgb = parseHexRgb(isLightMode ? CFG.tintLight : CFG.tintDark);
  const accentRgb = isLightMode ? PALETTE.accentLightRgb : PALETTE.accentDarkRgb;
  gl.uniform1i(U.bg, 0);
  gl.uniform1f(U.ior, CFG.ior);
  gl.uniform1f(U.thk, CFG.thickness);
  gl.uniform1f(U.bev, CFG.bevel);
  gl.uniform1f(U.dsp, CFG.dispersion);
  gl.uniform1f(U.frs, CFG.frost);
  gl.uniform1f(U.cst, CFG.caustic);
  gl.uniform1f(U.td, CFG.tintDensity);
  gl.uniform1f(U.spc, CFG.specular);
  gl.uniform1f(U.fres, CFG.fresnel);
  gl.uniform1f(U.lm, CFG.liquidMotion);
  gl.uniform1f(U.lightM, isLightMode ? 1 : 0);
  gl.uniform1f(U.eb, CFG.edgeBorder);
  gl.uniform3f(U.tint, tintRgb[0], tintRgb[1], tintRgb[2]);
  gl.uniform3f(U.accent, accentRgb[0], accentRgb[1], accentRgb[2]);
  gl.uniform3f(U.ld, LIGHT_DIR[0], LIGHT_DIR[1], LIGHT_DIR[2]);
}

/* ============================================================================
 * 1. FULLSCREEN LIQUID OPTICS STAGE ENGINE (#lg-bg + #lg-gl)
 *    Renders real Snell-refracted, Fresnel-rimmed, RGB-dispersed WebGL glass
 *    behind ALL cards, buttons, segmented clusters, chips, toggles, inputs,
 *    desktop rail, and FABs inside #app-root.
 * ============================================================================ */

const GLASS_SURFACE_SELECTOR = [
  '[data-lg-surface]',
  '.card',
  '.card-subtle',
  '.item-card',
  '.grade-card',
  '.detail-grade-card',
  '.detail-comment-card',
  '.feature-card',
  '.platform-card',
  '.workflow-step',
  '.canvas-compare-card',
  '.canvas-safety-grid',
  '.faq-item',
  '.about-card',
  '.trust-banner',
  '.hero-trust-strip',
  '.exam-countdown-chip',
  '.about-disclaimer',
  '.feedback-placeholder-box',
  '.apk-trust-box',
  '.focus-hero-card',
  '.focus-stat-cell',
  '.ai-promo-card',
  '.admin-presence-card',
  '.course-visibility-row',
  '.empty-state',
  '.info-callout',
  '.hero-preview-window',
  '.desktop-rail',
  '.rail-slider-track',
  '.segmented-control',
  '.admin-seg-tabs',
  '.day-strip',
  '.btn-outline',
  '.btn-tonal',
  '.btn-primary',
  '.btn-secondary',
  '.icon-btn',
  '.focus-side-btn',
  '.focus-play-btn',
  '.chip',
  '.ai-model-pill',
  '.ai-prompt-pill',
  '.sync-status-pill',
  '.switch',
  '.input'
].join(',');

let stageController = null;

function classifySurface(node) {
  const cl = node.classList;
  const ds = node.dataset || {};

  // Explicit data-lg-* attributes win first
  if (ds.lgSurface !== undefined) {
    const cs = window.getComputedStyle(node);
    const rad = parseFloat(cs.borderTopLeftRadius);
    return {
      tp: Number(ds.lgSurface || 0),
      zoom: Number(ds.lgZoom || 1),
      mr: Number(ds.lgRim || 0.2),
      va: Number(ds.lgVeil !== undefined ? ds.lgVeil : 0.85) * CFG.cardVeil,
      am: Number(ds.lgAccent || 0),
      radPx: Number.isFinite(rad) ? rad : 24
    };
  }

  const cs = window.getComputedStyle(node);
  const parsedRad = parseFloat(cs.borderTopLeftRadius);
  const radPx = Number.isFinite(parsedRad) ? parsedRad : 24;

  // Pure white optical glass CTAs (matching the crisp white Export pill in screenshot)
  if (
    cl.contains('btn-primary') ||
    cl.contains('focus-play-btn')
  ) {
    return { tp: 1, zoom: 1.1, mr: 0.36, va: 0.12, am: 0.9, radPx: 999 };
  }
  if (cl.contains('btn-secondary')) {
    return { tp: 1, zoom: 1.08, mr: 0.32, va: 0.24, am: 0.14, radPx: 999 };
  }
  if (cl.contains('switch')) {
    return { tp: 0, zoom: 1.0, mr: 0.42, va: 0.24, am: cl.contains('on') ? 0.22 : 0.0, radPx: 999 };
  }
  if (cl.contains('btn-tonal') || (cl.contains('chip') && cl.contains('selected')) || cl.contains('is-selected')) {
    return { tp: 0, zoom: 1.04, mr: 0.32, va: 0.24, am: 0.2, radPx: 999 };
  }
  if (cl.contains('ai-promo-card')) {
    return { tp: 0, zoom: 1.0, mr: 0.24, va: 0.9 * CFG.cardVeil, am: 0.06, radPx };
  }
  if (
    cl.contains('btn-outline') ||
    cl.contains('icon-btn') ||
    cl.contains('focus-side-btn') ||
    cl.contains('chip') ||
    cl.contains('ai-model-pill') ||
    cl.contains('ai-prompt-pill') ||
    cl.contains('sync-status-pill')
  ) {
    return { tp: 1, zoom: 1.08, mr: 0.4, va: 0.42 * CFG.cardVeil, am: 0.0, radPx: 999 };
  }
  if (
    cl.contains('segmented-control') ||
    cl.contains('admin-seg-tabs') ||
    cl.contains('day-strip') ||
    cl.contains('rail-slider-track')
  ) {
    return { tp: 0, zoom: 1.0, mr: 0.24, va: 0.85 * CFG.cardVeil, am: 0.0, radPx };
  }
  if (cl.contains('desktop-rail')) {
    return { tp: 0, zoom: 1.0, mr: 0.14, va: 1.35 * CFG.cardVeil, am: 0.0, radPx: 0 };
  }
  if (cl.contains('input')) {
    return { tp: 0, zoom: 1.0, mr: 0.22, va: 1.15 * CFG.cardVeil, am: 0.0, radPx };
  }
  if (cl.contains('detail-grade-card')) {
    const tinted = cl.contains('is-graded') || cl.contains('is-error') || cl.contains('is-late');
    return { tp: 0, zoom: 1.0, mr: 0.24, va: 0.9 * CFG.cardVeil, am: tinted ? 0.08 : 0.0, radPx };
  }
  if (
    cl.contains('card-subtle') ||
    cl.contains('detail-comment-card') ||
    cl.contains('focus-stat-cell') ||
    cl.contains('info-callout') ||
    cl.contains('exam-countdown-chip') ||
    cl.contains('about-disclaimer') ||
    cl.contains('feedback-placeholder-box') ||
    cl.contains('apk-trust-box')
  ) {
    return { tp: 0, zoom: 1.0, mr: 0.2, va: 0.8 * CFG.cardVeil, am: 0.0, radPx };
  }

  // Standard Liquid Glass cards (.card, .item-card, .grade-card, .feature-card, .platform-card, etc.)
  return { tp: 0, zoom: 1.0, mr: 0.2, va: 1.0 * CFG.cardVeil, am: 0.0, radPx };
}

function createLiquidGlassStageController() {
  const bgCanvas = document.getElementById('lg-bg');
  const glCanvas = document.getElementById('lg-gl');
  const appRoot = document.getElementById('app-root');
  if (!bgCanvas || !glCanvas) {
    document.body.classList.add('no-webgl');
    return { notifyLayout() {}, wake() {}, setTheme() {}, forceRepaint() {} };
  }

  const budget = isBudgetDevice();
  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reduceTransparency =
    window.matchMedia && window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
  const bgCtx = bgCanvas.getContext('2d', { alpha: false });
  const glBundle = !reduceMotion && !reduceTransparency ? createGlContext(glCanvas) : null;

  let gl = glBundle ? glBundle.gl : null;
  let prog = glBundle ? glBundle.prog : null;
  let tex = glBundle ? glBundle.tex : null;
  let U = glBundle ? glBundle.U : {};

  if (!gl) {
    document.body.classList.add('no-webgl');
  } else {
    document.body.classList.remove('no-webgl');
    glCanvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      gl = null;
      document.body.classList.add('no-webgl');
    });
  }

  let isLightMode = resolveIsLightMode();
  let bgDirty = true;
  let surfacesDirty = true;
  let uniformsDirty = true;
  let clipStyleEpoch = 1;
  const clipStyleCache = new WeakMap();
  let cachedSurfaces = [];
  let cachedClipEls = [];
  const metaCache = new WeakMap();
  let texW = 0;
  let texH = 0;
  let raf = 0;
  let activeUntil = 0;
  let scrollingUntil = 0;

  function refreshSurfaceList() {
    surfacesDirty = false;
    if (!appRoot) {
      cachedSurfaces = [];
      cachedClipEls = [];
      return;
    }
    const found = appRoot.querySelectorAll(GLASS_SURFACE_SELECTOR);
    const list = [];
    const uniqueClipEls = new Set();

    const inspectClipEl = (el) => {
      const cachedClip = clipStyleCache.get(el);
      if (cachedClip && cachedClip.epoch === clipStyleEpoch) {
        if (cachedClip.info) uniqueClipEls.add(el);
        return cachedClip.info;
      }
      const cs = window.getComputedStyle(el);
      const ox = cs.overflowX;
      const oy = cs.overflowY;
      const clipX = ox === 'hidden' || ox === 'auto' || ox === 'scroll' || ox === 'clip';
      const clipY = oy === 'hidden' || oy === 'auto' || oy === 'scroll' || oy === 'clip';
      const info = clipX || clipY ? { el, clipX, clipY } : null;
      clipStyleCache.set(el, { epoch: clipStyleEpoch, info });
      if (info) uniqueClipEls.add(el);
      return info;
    };

    for (let i = 0; i < found.length; i++) {
      const node = found[i];
      if (
        node.closest('.mobile-bottom-nav-wrap') ||
        node.closest('.gemini-overlay') ||
        node.closest('.note-detail-overlay') ||
        node.closest('.pulse-card') ||
        node.closest('.hero-card')
      ) {
        continue;
      }
      if (node.classList.contains('pulse-card') || node.classList.contains('hero-card')) {
        continue;
      }

      const clipAncestors = [];
      const animAncestors = [];
      let p = node.parentElement;
      while (p && p !== document.body && p !== document.documentElement) {
        const info = inspectClipEl(p);
        if (info) clipAncestors.push(info);
        if (
          p.classList.contains('note-detail-overlay') ||
          p.classList.contains('detail-anim-stagger') ||
          p.classList.contains('anim-stagger') ||
          p.classList.contains('scroll-reveal') ||
          p.classList.contains('gemini-overlay')
        ) {
          animAncestors.push(p);
        }
        p = p.parentElement;
      }

      const clsKey = node.className || '';
      let cached = metaCache.get(node);
      if (!cached || cached.clsKey !== clsKey) {
        cached = { clsKey, meta: classifySurface(node) };
        metaCache.set(node, cached);
      }

      list.push({
        node,
        isSegThumb: node.classList.contains('lg-seg-thumb'),
        trackSelfOpacity:
          node.classList.contains('detail-anim-stagger') ||
          node.classList.contains('anim-stagger') ||
          node.classList.contains('scroll-reveal'),
        clipAncestors,
        animAncestors,
        meta: cached.meta
      });
    }
    cachedSurfaces = list;
    cachedClipEls = Array.from(uniqueClipEls);
  }

  let cachedStageRect = null;
  let stageRectDirty = true;

  function measureStageRect(force = false) {
    if (!force && !stageRectDirty && cachedStageRect) {
      return cachedStageRect;
    }
    const r = glCanvas.getBoundingClientRect();
    const docEl = document.documentElement;
    const width = r.width >= 2 ? r.width : (docEl?.clientWidth || window.innerWidth || 1);
    const height = r.height >= 2 ? r.height : (docEl?.clientHeight || window.innerHeight || 1);
    const left = r.width >= 2 ? r.left : 0;
    const top = r.height >= 2 ? r.top : 0;
    cachedStageRect = {
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height
    };
    stageRectDirty = false;
    return cachedStageRect;
  }

  function resizeAndDrawBg(stageRect = measureStageRect()) {
    const vw = stageRect.width;
    const vh = stageRect.height;
    const bgDpr = Math.min(window.devicePixelRatio || 1, budget ? 1.25 : 1.5);
    const glDpr = Math.min(window.devicePixelRatio || 1, budget ? 1.25 : 1.75);

    const bw = Math.max(16, Math.floor(vw * bgDpr));
    const bh = Math.max(16, Math.floor(vh * bgDpr));
    if (bgCanvas.width !== bw || bgCanvas.height !== bh) {
      bgCanvas.width = bw;
      bgCanvas.height = bh;
      bgDirty = true;
    }

    if (bgDirty && bgCtx) {
      bgCtx.setTransform(bgDpr, 0, 0, bgDpr, 0, 0);
      drawLiquidOpticsStage(bgCtx, vw, vh, isLightMode);
    }

    if (gl) {
      const gw = Math.max(16, Math.floor(vw * glDpr));
      const gh = Math.max(16, Math.floor(vh * glDpr));
      if (glCanvas.width !== gw || glCanvas.height !== gh) {
        glCanvas.width = gw;
        glCanvas.height = gh;
        bgDirty = true;
      }
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);

      if (bgDirty) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        if (texW !== bgCanvas.width || texH !== bgCanvas.height) {
          texW = bgCanvas.width;
          texH = bgCanvas.height;
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas);
        } else {
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas);
        }
      }
    }

    bgDirty = false;
  }

  function renderFrame(now = performance.now()) {
    const stageRect = measureStageRect();
    const vw = stageRect.width;
    const vh = stageRect.height;
    const sL = stageRect.left;
    const sT = stageRect.top;
    const sR = stageRect.right;
    const sB = stageRect.bottom;

    resizeAndDrawBg(stageRect);
    if (!gl || !prog) return;

    if (surfacesDirty) {
      refreshSurfaceList();
    }

    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (uniformsDirty) {
      bindSharedUniforms(gl, U, isLightMode);
      uniformsDirty = false;
    }

    const scaleX = glCanvas.width / vw;
    const scaleY = glCanvas.height / vh;
    const clipRects = new Map();
    for (let c = 0; c < cachedClipEls.length; c++) {
      const el = cachedClipEls[c];
      if (el.isConnected) {
        clipRects.set(el, el.getBoundingClientRect());
      }
    }
    const isAnimatingNow = now < activeUntil;
    const isScrollingNow = now < scrollingUntil;
    const readOpacityEnabled = isAnimatingNow && !isScrollingNow;
    const opaByEl = readOpacityEnabled || isScrollingNow ? new Map() : null;
    const readOpacity = (el) => {
      if (opaByEl && opaByEl.has(el)) return opaByEl.get(el);
      const raw = parseFloat(window.getComputedStyle(el).opacity);
      const val = Number.isFinite(raw) ? raw : 1;
      if (opaByEl) opaByEl.set(el, val);
      return val;
    };

    gl.enable(gl.SCISSOR_TEST);

    for (let i = 0; i < cachedSurfaces.length; i++) {
      const entry = cachedSurfaces[i];
      const node = entry.node;
      if (!node.isConnected) continue;
      if (entry.isSegThumb && node.parentElement?.classList.contains('is-inactive')) {
        continue;
      }
      const r = node.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;

      let clipL = sL;
      let clipT = sT;
      let clipR = sR;
      let clipB = sB;
      const ancestors = entry.clipAncestors;
      for (let a = 0; a < ancestors.length; a++) {
        const info = ancestors[a];
        const rect = clipRects.get(info.el);
        if (!rect) continue;
        if (info.clipX) {
          if (rect.left > clipL) clipL = rect.left;
          if (rect.right < clipR) clipR = rect.right;
        }
        if (info.clipY) {
          if (rect.top > clipT) clipT = rect.top;
          if (rect.bottom < clipB) clipB = rect.bottom;
        }
      }

      const visL = Math.max(r.left, clipL);
      const visR = Math.min(r.right, clipR);
      const visT = Math.max(r.top, clipT);
      const visB = Math.min(r.bottom, clipB);
      if (visR - visL < 1 || visB - visT < 1) {
        continue;
      }

      const scX = Math.max(0, Math.floor((clipL - sL) * scaleX));
      const scY = Math.max(0, Math.floor((sB - clipB) * scaleY));
      const scR = Math.min(glCanvas.width, Math.ceil((clipR - sL) * scaleX));
      const scTop = Math.min(glCanvas.height, Math.ceil((sB - clipT) * scaleY));
      const scW = scR - scX;
      const scH = scTop - scY;
      if (scW <= 0 || scH <= 0) {
        continue;
      }

      let surfOpa = 1;
      if (entry.trackSelfOpacity && node.classList.contains('sr-pending')) {
        continue;
      }
      let hasSrAnimating = entry.trackSelfOpacity && node.classList.contains('sr-animating');
      if (entry.animAncestors.length > 0) {
        let ancestorPending = false;
        for (let a = 0; a < entry.animAncestors.length; a++) {
          const anc = entry.animAncestors[a];
          if (!anc.isConnected) continue;
          if (anc.classList.contains('sr-pending')) {
            ancestorPending = true;
            break;
          }
          if (anc.classList.contains('sr-animating')) {
            hasSrAnimating = true;
          }
        }
        if (ancestorPending) continue;
      }
      if ((readOpacityEnabled || hasSrAnimating) && (entry.trackSelfOpacity || entry.animAncestors.length > 0)) {
        if (entry.trackSelfOpacity) {
          surfOpa *= readOpacity(node);
        }
        for (let a = 0; a < entry.animAncestors.length; a++) {
          const anc = entry.animAncestors[a];
          if (anc.isConnected) {
            surfOpa *= readOpacity(anc);
          }
          if (surfOpa <= 0.01) break;
        }
      }
      if (surfOpa <= 0.01) {
        continue;
      }

      const meta = entry.meta;
      gl.scissor(scX, scY, scW, scH);
      gl.uniform4f(
        U.r,
        (r.left - sL) / vw,
        (r.top - sT) / vh,
        r.width / vw,
        r.height / vh
      );
      gl.uniform2f(U.sz, r.width, r.height);
      gl.uniform1f(U.tp, meta.tp);
      gl.uniform1f(U.zoom, meta.zoom);
      gl.uniform1f(U.mr, meta.mr);
      gl.uniform1f(U.va, meta.va);
      gl.uniform1f(U.radPx, meta.radPx);
      gl.uniform1f(U.am, meta.am);
      gl.uniform1f(U.opa, surfOpa);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    gl.disable(gl.SCISSOR_TEST);
  }

  function isPageVisible() {
    return typeof document === 'undefined' || document.visibilityState !== 'hidden';
  }

  function wake(durationMs = 0) {
    if (durationMs > 0) {
      activeUntil = Math.max(activeUntil, performance.now() + durationMs);
    }
    if (raf || !isPageVisible()) return;
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    raf = 0;
    if (!isPageVisible()) return;
    renderFrame(now);
    if (now < activeUntil) {
      raf = requestAnimationFrame(tick);
    }
  }

  function syncThemeFromDom(explicitTheme) {
    const nextLight = resolveIsLightMode(explicitTheme);
    if (nextLight !== isLightMode) {
      isLightMode = nextLight;
      bgDirty = true;
      uniformsDirty = true;
    }
    wake(160);
  }

  const modalRootEl = document.getElementById('modal-root');
  function isEventInsideModal(ev) {
    const target = ev?.target;
    if (!target || typeof target !== 'object') return false;
    if (modalRootEl && target instanceof Node && modalRootEl.contains(target)) {
      return true;
    }
    if (typeof target.closest === 'function' && target.closest('#modal-root, .modal-backdrop, .modal-sheet')) {
      return true;
    }
    return false;
  }

  // Capture-phase scroll listener catches scrolling inside .workspace-main and window
  // while ignoring modal dialogs and horizontal chip strips for smooth 60fps scrolling.
  const isHorizontalStripScroll = (ev) => {
    const t = ev?.target;
    return Boolean(
      t &&
      t !== document &&
      t !== window &&
      typeof t.matches === 'function' &&
      t.matches('.chip-scroll, .grade-strip, .day-strip, .theme-preset-strip, .focus-preset-row, .dt-sort-bar')
    );
  };
  let stageScrollRaf = 0;
  window.addEventListener('scroll', (ev) => {
    if (isEventInsideModal(ev) || isHorizontalStripScroll(ev)) return;
    scrollingUntil = performance.now() + 150;
    if (stageScrollRaf) return;
    stageScrollRaf = requestAnimationFrame(() => {
      stageScrollRaf = 0;
      wake(64);
    });
  }, { capture: true, passive: true });
  window.addEventListener('resize', () => {
    stageRectDirty = true;
    bgDirty = true;
    uniformsDirty = true;
    clipStyleEpoch += 1;
    surfacesDirty = true;
    wake(180);
  });
  window.addEventListener('pointerdown', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(120);
  }, { passive: true });
  window.addEventListener('pointerup', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(180);
  }, { passive: true });
  window.addEventListener('transitionend', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(48);
  }, { capture: true, passive: true });
  window.addEventListener('animationend', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(48);
  }, { capture: true, passive: true });

  if (typeof ResizeObserver !== 'undefined') {
    const stageRo = new ResizeObserver(() => {
      stageRectDirty = true;
      bgDirty = true;
      uniformsDirty = true;
      clipStyleEpoch += 1;
      surfacesDirty = true;
      wake(160);
    });
    stageRo.observe(glCanvas);
    if (document.documentElement) {
      stageRo.observe(document.documentElement);
    }
    if (appRoot) {
      stageRo.observe(appRoot);
    }
  }

  if (appRoot && typeof MutationObserver !== 'undefined') {
    let stageMoRaf = 0;
    let pendingSliderScan = false;
    const nodeHasSlider = (node) => {
      if (!node || node.nodeType !== 1) return false;
      if (node.hasAttribute && node.hasAttribute('data-lg-slider-id')) return true;
      if (node.childElementCount > 0 && typeof node.querySelector === 'function') {
        return Boolean(node.querySelector('[data-lg-slider-id]'));
      }
      return false;
    };
    new MutationObserver((mutations) => {
      let hasChildList = false;
      let relevantClassChange = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'childList') {
          if (m.addedNodes && m.addedNodes.length) {
            hasChildList = true;
            for (let j = 0; j < m.addedNodes.length; j++) {
              if (nodeHasSlider(m.addedNodes[j])) {
                pendingSliderScan = true;
                break;
              }
            }
          } else if (m.removedNodes && m.removedNodes.length) {
            hasChildList = true;
          }
        } else if (m.type === 'attributes') {
          const target = m.target;
          // Ignore high-frequency scroll/reveal/spotlight/rubber-band/drag/overflow class flips
          if (
            target &&
            target.classList &&
            (target.classList.contains('is-spotlight-active') ||
              target.classList.contains('is-rb-pulling') ||
              target.classList.contains('is-rb-rebounding') ||
              target.classList.contains('is-dragging') ||
              target.classList.contains('is-animating') ||
              target.classList.contains('is-moving') ||
              target.classList.contains('sr-pending') ||
              target.classList.contains('sr-animating') ||
              target.classList.contains('sr-inner-pending') ||
              target.classList.contains('sr-inner-animating') ||
              target.classList.contains('is-magnetic-active') ||
              target.classList.contains('is-drag-target') ||
              target.classList.contains('is-drag-muted') ||
              target.classList.contains('is-beam-offscreen') ||
              target.classList.contains('has-overflow-left') ||
              target.classList.contains('has-overflow-right') ||
              target.classList.contains('dt-is-scrolling'))
          ) {
            continue;
          }
          relevantClassChange = true;
        }
      }
      if (!hasChildList && !relevantClassChange) return;
      if (stageMoRaf) return;
      stageMoRaf = requestAnimationFrame(() => {
        stageMoRaf = 0;
        if (pendingSliderScan) {
          pendingSliderScan = false;
          enhanceLiquidGlassSliders(appRoot);
        }
        surfacesDirty = true;
        wake(hasChildList ? 220 : 100);
      });
    }).observe(appRoot, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'hidden']
    });
  }

  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => syncThemeFromDom()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (isPageVisible()) {
        surfacesDirty = true;
        wake(140);
      }
    });
  }
  if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.ready?.then === 'function') {
    document.fonts.ready.then(() => {
      surfacesDirty = true;
      clipStyleEpoch += 1;
      wake(140);
    }).catch(() => {});
  }

  // Initial draw + enhance any already-rendered sliders
  enhanceLiquidGlassSliders(appRoot);
  syncThemeFromDom();

  return {
    notifyLayout() {
      enhanceLiquidGlassSliders(appRoot);
      surfacesDirty = true;
      wake(920);
    },
    wake(durationMs = 180) {
      wake(durationMs);
    },
    setTheme(theme) {
      syncThemeFromDom(theme);
    },
    forceRepaint() {
      bgDirty = true;
      surfacesDirty = true;
      wake(920);
    }
  };
}

export function initLiquidGlassStage() {
  if (!stageController) {
    stageController = createLiquidGlassStageController();
  }
  return stageController;
}

export function notifyLiquidGlassLayout(theme) {
  if (!stageController) {
    stageController = createLiquidGlassStageController();
  }
  if (theme) {
    stageController.setTheme(theme);
  }
  stageController.notifyLayout();
}

export function wakeLiquidGlassStage(durationMs = 560) {
  if (stageController && typeof stageController.wake === 'function') {
    stageController.wake(durationMs);
  }
}

export function setLiquidGlassPalette({
  bgHex,
  accentHex,
  tintHex,
  tintDensity = 0,
  isLight = false
} = {}) {
  const safeDensity = Math.max(0, Math.min(1, Number(tintDensity) || 0));
  CFG.tintDensity = safeDensity;
  if (accentHex) {
    if (isLight) {
      CFG.accentLight = accentHex;
      PALETTE.accentLightRgb = parseHexRgb(accentHex);
    } else {
      CFG.accentDark = accentHex;
      PALETTE.accentDarkRgb = parseHexRgb(accentHex);
    }
  }
  if (tintHex) {
    if (isLight) {
      CFG.tintLight = tintHex;
    } else {
      CFG.tintDark = tintHex;
    }
  }
  if (bgHex) {
    if (isLight) {
      PALETTE.bgLight = bgHex;
    } else {
      PALETTE.bgDark = bgHex;
    }
  }
  const glowSource =
    safeDensity > 0.01 && tintHex
      ? tintHex
      : accentHex && accentHex.toUpperCase() !== '#FFFFFF' && accentHex.toUpperCase() !== '#111116'
        ? accentHex
        : isLight
          ? '#AAAEC0'
          : '#DCE0EE';
  if (isLight) {
    PALETTE.glowLight = glowSource;
  } else {
    PALETTE.glowDark = glowSource;
  }

  if (stageController) {
    if (typeof stageController.setTheme === 'function') {
      stageController.setTheme(isLight ? 'light' : 'dark');
    }
    if (typeof stageController.forceRepaint === 'function') {
      stageController.forceRepaint();
    }
  }
  if (singleton && typeof singleton.forceRepaint === 'function') {
    singleton.forceRepaint(isLight);
  }
}

/* ============================================================================
 * 2. FLOATING LIQUID GLASS BOTTOM NAVIGATION DOCK (.mobile-bottom-nav-wrap)
 *    Dedicated high-z WebGL layer (z-index: 32) so the floating capsule and
 *    sliding 1.32x magnifying lens bubble glide seamlessly ABOVE scrolled cards.
 * ============================================================================ */

let singleton = null;

function createLiquidGlassNavController(tabs) {
  const budget = isBudgetDevice();
  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const wrapper = el('div', { className: 'mobile-bottom-nav-wrap' });
  const glCanvas = el('canvas', { className: 'lg-nav-gl', 'aria-hidden': 'true' });
  const bgCanvas = document.createElement('canvas');
  const bgCtx = bgCanvas.getContext('2d', { alpha: false });

  const baseTrack = el('div', { className: 'lg-dock-base' });
  const lensTrack = el('div', { className: 'lg-dock-lens-track' });
  const lensViewport = el('div', { className: 'lg-dock-lens' }, lensTrack);
  const bubble = el(
    'div',
    {
      className: 'lg-dock-bubble',
      dataset: { lgSurface: '1', lgZoom: String(CFG.lensZoom) }
    },
    lensViewport
  );

  const tabButtons = [];
  const lensItems = [];
  const baseDots = new Map();
  const lensDots = new Map();

  tabs.forEach((tab, idx) => {
    const baseIconWrap = el('span', { className: 'lg-dock-icon-wrap' }, icon(tab.icon, 19));
    const lensIconWrap = el('span', { className: 'lg-dock-icon-wrap' }, icon(tab.icon, 19));

    if (tab.id === 'focus') {
      const bDot = el('span', { className: 'nav-tab-dot lg-focus-dot', 'aria-label': 'Timer running', hidden: true });
      const lDot = el('span', { className: 'nav-tab-dot lg-focus-dot', 'aria-hidden': 'true', hidden: true });
      baseIconWrap.appendChild(bDot);
      lensIconWrap.appendChild(lDot);
      baseDots.set(tab.id, bDot);
      lensDots.set(tab.id, lDot);
    }

    const btn = el(
      'button',
      {
        type: 'button',
        className: 'lg-dock-tab',
        role: 'tab',
        'aria-selected': 'false',
        dataset: { tabId: tab.id, tabIdx: String(idx) }
      },
      baseIconWrap,
      el('span', { className: 'lg-dock-label' }, tab.label)
    );

    const lensItem = el(
      'div',
      { className: 'lg-dock-lens-item', 'aria-hidden': 'true' },
      lensIconWrap,
      el('span', { className: 'lg-dock-label' }, tab.label)
    );

    tabButtons.push(btn);
    lensItems.push(lensItem);
    baseTrack.appendChild(btn);
    lensTrack.appendChild(lensItem);
  });

  const dock = el(
    'nav',
    {
      className: 'lg-dock',
      role: 'tablist',
      'aria-label': 'Main tabs',
      dataset: { lgSurface: '0' }
    },
    baseTrack,
    bubble
  );

  wrapper.appendChild(glCanvas);
  wrapper.appendChild(dock);

  const surfaces = [dock, bubble];
  const glBundle = !reduceMotion ? createGlContext(glCanvas) : null;
  let gl = glBundle ? glBundle.gl : null;
  let prog = glBundle ? glBundle.prog : null;
  let tex = glBundle ? glBundle.tex : null;
  let U = glBundle ? glBundle.U : {};

  if (!gl) {
    wrapper.classList.add('no-webgl');
  } else {
    glCanvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      gl = null;
      wrapper.classList.add('no-webgl');
    });
  }

  let x = 5;
  let tx = 5;
  let w = 64;
  let tw = 64;
  let vx = 0;
  let vw = 0;
  let activeIdx = 0;
  let initializedGeom = false;

  let dragging = false;
  let pointerMoved = false;
  let startClientX = 0;
  let startBubbleX = 0;
  let lastClientX = 0;
  let activePointerId = null;

  // Single mutually-exclusive motion state prevents competing springs or dual snaps
  let motionMode = 'idle'; // 'idle' | 'drag' | 'wheel' | 'snap'
  let snapTargetIdx = -1;
  let snapCommitPending = false;
  let dockWheelSnapTimer = 0;
  let dockWheelLastReducedAt = 0;
  let dockWheelReducedAccum = 0;
  let dockWheelPreviewIdx = -1;
  let lastRenderedBx = 5;
  let lastRenderedCw = 64;

  let isLightMode = false;
  let scrollPhase = 0;
  let bgDirty = true;
  let dockUniformsDirty = true;
  let texW = 0;
  let texH = 0;
  let raf = 0;
  let lastTs = performance.now();
  let onSelectCb = null;
  let boundScrollEl = null;

  let cachedDockW = 0;
  let cachedDockH = 64;
  let cachedBaseBubbleW = 64;
  let cachedBaseBubbleH = 54;
  let cachedTabGeoms = [];
  let cachedDockBounds = null;
  let cachedWrapRect = null;
  let dockMaskDirty = true;
  let lastDockOriginX = NaN;
  let dockInView = true;

  function drawDockBackdrop(cw, ch) {
    if (!bgCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, budget ? 1.0 : 1.25);
    const bw = Math.max(16, Math.floor(cw * dpr));
    const bh = Math.max(16, Math.floor(ch * dpr));
    if (bgCanvas.width !== bw || bgCanvas.height !== bh) {
      bgCanvas.width = bw;
      bgCanvas.height = bh;
    }
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    bgCtx.fillStyle = isLightMode ? '#F2F2F6' : '#020204';
    bgCtx.fillRect(0, 0, cw, ch);

    const g1 = bgCtx.createRadialGradient(
      cw * 0.44,
      ch * 0.5,
      4,
      cw * 0.44,
      ch * 0.5,
      cw * 0.48
    );
    g1.addColorStop(0, isLightMode ? 'rgba(160, 165, 178, 0.14)' : 'rgba(255, 255, 255, 0.075)');
    g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    bgCtx.fillStyle = g1;
    bgCtx.fillRect(0, 0, cw, ch);

    bgCtx.strokeStyle = isLightMode ? 'rgba(14, 14, 18, 0.06)' : 'rgba(255, 255, 255, 0.045)';
    bgCtx.lineWidth = 1;
    bgCtx.beginPath();
    const step = 48;
    for (let lx = 0; lx < cw; lx += step) {
      bgCtx.moveTo(lx, 0);
      bgCtx.lineTo(lx, ch);
    }
    bgCtx.moveTo(0, ch * 0.5);
    bgCtx.lineTo(cw, ch * 0.5);
    bgCtx.stroke();
  }

  function applyDockSettledMask(bx, cw) {
    const br = bx - 5;
    baseTrack.style.setProperty('--bx0', `${Math.max(0, br - 4).toFixed(1)}px`);
    baseTrack.style.setProperty('--bx1', `${Math.max(0, br + 2).toFixed(1)}px`);
    baseTrack.style.setProperty('--bx2', `${Math.max(0, br + cw - 2).toFixed(1)}px`);
    baseTrack.style.setProperty('--bx3', `${Math.max(0, br + cw + 4).toFixed(1)}px`);
    dockMaskDirty = false;
  }

  function measureTabGeometry(snapIfUninit = false) {
    const dockW = dock.clientWidth;
    const dockH = dock.clientHeight || 64;
    if (dockW < 20) return false;

    const btn = tabButtons[activeIdx];
    if (!btn || btn.offsetWidth < 4) return false;

    const geoms = [];
    for (let i = 0; i < tabButtons.length; i++) {
      const t = tabButtons[i];
      const gw = t.offsetWidth;
      const gl = t.offsetLeft;
      geoms.push({ left: gl + 5, width: gw, center: gl + gw * 0.5 + 5 });
      if (lensItems[i]) {
        lensItems[i].style.width = `${gw}px`;
      }
    }
    cachedTabGeoms = geoms;
    cachedDockW = dockW;
    cachedDockH = dockH;
    cachedWrapRect = wrapper.getBoundingClientRect();

    if (geoms.length >= 2) {
      const minX = geoms[0].left;
      const maxX = geoms[geoms.length - 1].left;
      cachedDockBounds = {
        minX,
        maxX,
        avgStep: Math.max(24, (maxX - minX) / Math.max(1, geoms.length - 1))
      };
    }

    const activeGeom = geoms[activeIdx];
    tx = activeGeom.left;
    tw = activeGeom.width;

    // Set fixed base bubble dimensions only on layout measurement (never per animation frame)
    cachedBaseBubbleW = Math.max(24, activeGeom.width);
    cachedBaseBubbleH = Math.max(24, dockH - 10);
    bubble.style.width = `${cachedBaseBubbleW.toFixed(1)}px`;
    bubble.style.height = `${cachedBaseBubbleH.toFixed(1)}px`;

    lensTrack.style.width = `${baseTrack.scrollWidth}px`;
    dockMaskDirty = true;

    if (snapIfUninit && !initializedGeom) {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
      lastRenderedBx = x;
      lastRenderedCw = w;
      initializedGeom = true;
    }
    return true;
  }

  function applyDockActiveButtonClasses(idx) {
    tabButtons.forEach((b, i) => {
      b.setAttribute('aria-selected', i === idx ? 'true' : 'false');
      b.classList.toggle('is-active', i === idx);
    });
  }

  function applyBubbleDom(dt) {
    const dockW = cachedDockW;
    const dockH = cachedDockH;
    if (dockW < 20) return false;

    let completedSnap = null;
    if (reduceMotion) {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
      if (motionMode === 'snap' && snapCommitPending && snapTargetIdx !== -1) {
        completedSnap = snapTargetIdx;
      }
      cancelDockWheel();
      motionMode = 'idle';
      snapTargetIdx = -1;
      snapCommitPending = false;
    } else if (dragging) {
      // Live pointermove owns x directly (1:1 finger tracking); zero coast when held still
      vx = 0;
      vw = 0;
    } else if (motionMode === 'wheel') {
      // Direct wheel tracking: ZERO momentum/inertia/coast — pill halts immediately where input stops
      vx = 0;
      vw = 0;
    } else if (motionMode === 'snap') {
      const prevX = x;
      x = stepCriticallyDamped(x, tx, dt, NAV_SNAP_LAMBDA);
      w = stepCriticallyDamped(w, tw, dt, NAV_SNAP_LAMBDA);
      // Track damped visual speed for subtle leading-edge stretch only (never fed back into physics!)
      vx = Math.max(-900, Math.min(900, (x - prevX) / Math.max(0.008, dt)));
      vw = 0;

      if (Math.abs(tx - x) <= 0.35 && Math.abs(tw - w) <= 0.35) {
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
        const finalIdx = snapTargetIdx;
        const shouldCommit = snapCommitPending;
        motionMode = 'idle';
        snapTargetIdx = -1;
        snapCommitPending = false;
        dockWheelPreviewIdx = -1;
        if (shouldCommit && finalIdx !== -1) {
          completedSnap = finalIdx;
        }
      }
    } else {
      // Idle: stay strictly locked at target with zero residual velocity
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
    }

    const sg = reduceMotion || motionMode === 'wheel'
      ? 0
      : Math.min(Math.abs(vx) * 0.00024 * CFG.dragStretch, 0.14);
    const biased = computeLeadingEdgeVelocityBias({
      pos: x,
      size: w,
      velocity: vx,
      stretchGain: sg,
      minPos: 5,
      maxPos: dockW - 5,
      reducedMotion: reduceMotion
    });
    const cw = biased.extendedSize;
    const bx = biased.offsetPos;
    const ch = (dockH - 10) * biased.crossScale;
    const dy = (dockH - 10 - ch) * 0.5;
    lastRenderedBx = bx;
    lastRenderedCw = cw;

    // Compositor-only transform (zero per-frame width/height layout writes)
    const sx = cw / Math.max(1, cachedBaseBubbleW);
    const sy = ch / Math.max(1, cachedBaseBubbleH);
    bubble.style.transform = `translate3d(${bx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;

    const busy = dragging || motionMode === 'wheel' || motionMode === 'snap';

    dock.classList.toggle('is-moving', busy);
    if (!busy && dockMaskDirty) {
      applyDockSettledMask(bx, cw);
    }

    const br = bx - 5;
    const z = Math.min(1.20, 1 + (CFG.lensZoom - 1) * 0.48);
    const invSx = z / Math.max(0.25, sx);
    const invSy = z / Math.max(0.25, sy);
    const nextOriginX = br + cw * 0.5;
    if (!(Math.abs(nextOriginX - lastDockOriginX) < 0.5)) {
      lastDockOriginX = nextOriginX;
      lensTrack.style.transformOrigin = `${nextOriginX.toFixed(1)}px center`;
    }
    lensTrack.style.transform = `translate3d(${(5 - bx).toFixed(1)}px, 0, 0) scale3d(${invSx.toFixed(4)}, ${invSy.toFixed(4)}, 1)`;

    if (completedSnap !== null && tabs[completedSnap]) {
      const changed = completedSnap !== activeIdx;
      activeIdx = completedSnap;
      applyDockActiveButtonClasses(activeIdx);
      dockMaskDirty = true;
      if (changed && typeof onSelectCb === 'function') {
        markNavWheelScrub(320);
        onSelectCb(tabs[activeIdx].id);
      }
    }

    return busy;
  }

  function renderWebGL() {
    if (!gl || !prog) return;
    if (!cachedWrapRect || cachedWrapRect.width < 10 || cachedWrapRect.height < 10) {
      cachedWrapRect = wrapper.getBoundingClientRect();
    }
    const wrapW = cachedWrapRect.width;
    const wrapH = cachedWrapRect.height;
    if (wrapW < 10 || wrapH < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, budget ? 1.25 : 1.75);
    const targetW = Math.max(1, Math.floor(wrapW * dpr));
    const targetH = Math.max(1, Math.floor(wrapH * dpr));
    if (glCanvas.width !== targetW || glCanvas.height !== targetH) {
      glCanvas.width = targetW;
      glCanvas.height = targetH;
      bgDirty = true;
    }
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);

    if (bgDirty) {
      drawDockBackdrop(wrapW, wrapH);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (texW !== bgCanvas.width || texH !== bgCanvas.height) {
        texW = bgCanvas.width;
        texH = bgCanvas.height;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas);
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas);
      }
      bgDirty = false;
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (dockUniformsDirty) {
      bindSharedUniforms(gl, U, isLightMode);
      dockUniformsDirty = false;
    }

    // Derive dock & bubble rects purely from cached geometry + live x/w (zero layout reads per frame)
    const dockLeft = Math.max(0, (wrapW - cachedDockW) * 0.5);
    const dockTop = Math.max(0, (wrapH - cachedDockH) * 0.5);
    // Lock WebGL bubble rect to exact rendered DOM bubble position (zero double-edge ghosting)
    const rects = [
      { left: dockLeft, top: dockTop, width: cachedDockW, height: cachedDockH, isBub: false },
      {
        left: dockLeft + lastRenderedBx,
        top: dockTop + 5,
        width: lastRenderedCw,
        height: Math.max(1, cachedDockH - 10),
        isBub: true
      }
    ];
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (r.width < 2 || r.height < 2) continue;
      gl.uniform4f(U.r, r.left / wrapW, r.top / wrapH, r.width / wrapW, r.height / wrapH);
      gl.uniform2f(U.sz, r.width, r.height);
      gl.uniform1f(U.tp, r.isBub ? 1 : 0);
      gl.uniform1f(U.zoom, r.isBub ? CFG.lensZoom : 1.0);
      gl.uniform1f(U.mr, r.isBub ? 0.42 : 0.22);
      gl.uniform1f(U.va, (r.isBub ? 0.14 : 0.85) * CFG.cardVeil);
      gl.uniform1f(U.radPx, -1.0);
      gl.uniform1f(U.am, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  function isDockVisible() {
    return (
      dockInView &&
      wrapper.isConnected &&
      (typeof document === 'undefined' || document.visibilityState !== 'hidden')
    );
  }

  function wake() {
    if (raf || !isDockVisible()) return;
    lastTs = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    raf = 0;
    if (!isDockVisible()) return;
    const dt = Math.min((now - lastTs) * 0.001, 0.05);
    lastTs = now;
    if (!initializedGeom) {
      measureTabGeometry(true);
    }
    const busy = applyBubbleDom(dt);
    renderWebGL();
    if (busy) {
      raf = requestAnimationFrame(tick);
    } else {
      dockMaskDirty = true;
      applyDockSettledMask(lastRenderedBx, lastRenderedCw);
    }
  }

  function cancelDockWheel() {
    if (dockWheelSnapTimer) {
      clearTimeout(dockWheelSnapTimer);
      dockWheelSnapTimer = 0;
    }
    dockWheelReducedAccum = 0;
    dockWheelPreviewIdx = -1;
    if (motionMode === 'wheel' || (motionMode === 'snap' && snapCommitPending)) {
      motionMode = 'idle';
      snapTargetIdx = -1;
      snapCommitPending = false;
      vx = 0;
      vw = 0;
    }
  }

  function beginDockSingleWheelSnap() {
    dockWheelSnapTimer = 0;
    if (dragging || !wrapper.isConnected || motionMode !== 'wheel') return;
    const destIdx = findDockClosestIndex(x + w * 0.5);
    const ag = cachedTabGeoms[destIdx];
    if (!ag) {
      motionMode = 'idle';
      return;
    }
    const changed = destIdx !== activeIdx;
    motionMode = 'snap';
    snapTargetIdx = destIdx;
    snapCommitPending = false;
    tx = ag.left;
    tw = ag.width;
    vx = 0;
    vw = 0;
    dockWheelPreviewIdx = -1;
    dockMaskDirty = true;
    if (changed && tabs[destIdx]) {
      activeIdx = destIdx;
      applyDockActiveButtonClasses(activeIdx);
      wake();
      if (typeof onSelectCb === 'function') {
        markNavWheelScrub(320);
        onSelectCb(tabs[activeIdx].id);
      }
      return;
    }
    wake();
  }

  function selectByIndex(idx, emit = true) {
    cancelDockWheel();
    const safeIdx = Math.max(0, Math.min(tabs.length - 1, idx));
    const changed = safeIdx !== activeIdx;
    activeIdx = safeIdx;
    applyDockActiveButtonClasses(activeIdx);
    const ag = cachedTabGeoms[activeIdx];
    if (ag) {
      tx = ag.left;
      tw = ag.width;
      dockMaskDirty = true;
    } else {
      measureTabGeometry(false);
    }
    // Single target snap — zero momentum carry-over on rapid taps or reversals
    vx = 0;
    vw = 0;
    snapTargetIdx = safeIdx;
    snapCommitPending = false;
    motionMode = Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35 ? 'snap' : 'idle';
    wake();
    if (emit && changed && typeof onSelectCb === 'function') {
      onSelectCb(tabs[activeIdx].id);
    }
  }

  function getDockBounds() {
    if (cachedDockBounds) return cachedDockBounds;
    measureTabGeometry(false);
    return cachedDockBounds;
  }

  function findDockClosestIndex(bubbleCenter) {
    return findNearestUnlockedIndex(cachedTabGeoms, bubbleCenter, null, activeIdx);
  }

  dock.addEventListener(
    'wheel',
    (e) => {
      if (dragging || e.defaultPrevented || e.ctrlKey) return;
      if (!initializedGeom && !measureTabGeometry(true)) return;
      const bounds = getDockBounds();
      if (!bounds) return;

      const normPx = normalizeWheelDelta(e, 'x');
      if (!normPx) return;

      e.preventDefault();
      e.stopPropagation();

      const stepFrac = computeSliderWheelStepFraction(normPx, TAB_BAR_WHEEL_OPTIONS);
      if (!stepFrac) return;

      if (reduceMotion) {
        const now = performance.now();
        if ((dockWheelReducedAccum > 0 && stepFrac < 0) || (dockWheelReducedAccum < 0 && stepFrac > 0)) {
          dockWheelReducedAccum = 0;
          dockWheelLastReducedAt = 0;
        }
        dockWheelReducedAccum += stepFrac;
        if (Math.abs(dockWheelReducedAccum) < 0.45) return;
        if (now - dockWheelLastReducedAt < 180) {
          dockWheelReducedAccum = 0;
          return;
        }
        const dir = dockWheelReducedAccum > 0 ? 1 : -1;
        dockWheelReducedAccum = 0;
        dockWheelLastReducedAt = now;
        markNavWheelScrub(320);
        selectByIndex(activeIdx + dir, true);
        return;
      }

      // Cancel any running snap immediately; move directly from live position with ZERO momentum/coast
      if (dockWheelSnapTimer) {
        clearTimeout(dockWheelSnapTimer);
        dockWheelSnapTimer = 0;
      }
      motionMode = 'wheel';
      snapTargetIdx = -1;
      snapCommitPending = false;
      vx = 0;
      vw = 0;

      const stepped = stepDirectNavWheelPosition({
        currentPos: x,
        stepDelta: stepFrac * bounds.avgStep,
        minPos: bounds.minX,
        maxPos: bounds.maxX
      });
      x = stepped.pos;
      w = interpolateTabExtent(cachedTabGeoms, x + w * 0.5, w);
      tx = x;
      tw = w;

      // Update lightweight preview state without committing or re-rendering mid-scrub
      const nearest = findDockClosestIndex(x + w * 0.5);
      if (nearest !== dockWheelPreviewIdx) {
        dockWheelPreviewIdx = nearest;
      }

      markNavWheelScrub(320);
      applyBubbleDom(0);
      renderWebGL();

      // Pill halts immediately when wheel stops; after brief idle, run ONE single gentle snap
      dockWheelSnapTimer = setTimeout(beginDockSingleWheelSnap, NAV_WHEEL_SETTLE_DELAY_MS);
    },
    { passive: false }
  );

  let dockDragHoverIdx = 0;
  let dockRectOnDown = null;
  let dockHandledTapUntil = 0;

  dock.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dockHandledTapUntil = 0;
    cancelDockWheel();
    if (!initializedGeom) {
      measureTabGeometry(true);
    }
    dragging = true;
    motionMode = 'drag';
    snapTargetIdx = -1;
    snapCommitPending = false;
    vx = 0;
    vw = 0;
    pointerMoved = false;
    activePointerId = e.pointerId;
    dockDragHoverIdx = activeIdx;
    dockRectOnDown = dock.getBoundingClientRect();
    try {
      dock.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    startClientX = lastClientX = e.clientX;
    startBubbleX = x;
    wake();
  });

  dock.addEventListener('pointermove', (e) => {
    if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
    const deltaTotal = e.clientX - startClientX;
    if (Math.abs(deltaTotal) > 5) {
      pointerMoved = true;
    }
    if (!pointerMoved) return;

    // Track finger/cursor 1:1 every frame via compositor-only transform (ZERO layout reads, ZERO mid-drag re-renders)
    const maxBubbleX = Math.max(5, cachedDockW - w - 5);
    const liveX = Math.max(5, Math.min(maxBubbleX, startBubbleX + deltaTotal));
    vx = Math.max(-1800, Math.min(1800, (e.clientX - lastClientX) * 52));
    lastClientX = e.clientX;
    x = liveX;
    tx = liveX;

    const best = findDockClosestIndex(liveX + w * 0.5);
    if (best !== dockDragHoverIdx) {
      dockDragHoverIdx = best;
      tabButtons.forEach((btn, i) => {
        btn.setAttribute('aria-selected', i === best ? 'true' : 'false');
        btn.classList.toggle('is-active', i === best);
      });
    }

    wake();
  });

  const finishPointer = (e, cancelled = false) => {
    if (!dragging) return;
    if (activePointerId !== null && e && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    const releasedPointerId = activePointerId;
    dragging = false;
    activePointerId = null;
    if (releasedPointerId !== null) {
      try {
        dock.releasePointerCapture(releasedPointerId);
      } catch {
        // Ignore if already released
      }
    }

    if (cancelled) {
      const ag = cachedTabGeoms[activeIdx];
      if (ag) {
        tx = ag.left;
        tw = ag.width;
      }
      vx = 0;
      vw = 0;
      snapTargetIdx = activeIdx;
      snapCommitPending = false;
      motionMode = Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35 ? 'snap' : 'idle';
      applyDockActiveButtonClasses(activeIdx);
      dockMaskDirty = true;
      wake();
      return;
    }

    const baseRect = dockRectOnDown || dock.getBoundingClientRect();
    dockRectOnDown = null;
    if (!cachedTabGeoms.length) {
      measureTabGeometry(false);
    }
    // Use startClientX for taps so lostpointercapture events with clientX === 0 cannot snap to tab 0
    const relX = pointerMoved
      ? x + w * 0.5
      : (Number.isFinite(startClientX) ? startClientX - baseRect.left : x + w * 0.5);
    const best = findDockClosestIndex(relX);
    const ag = cachedTabGeoms[best];
    if (ag) {
      tx = ag.left;
      tw = ag.width;
    }
    vx = 0;
    vw = 0;
    snapTargetIdx = best;
    snapCommitPending = false;
    motionMode = Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35 ? 'snap' : 'idle';
    dockMaskDirty = true;
    dockHandledTapUntil = performance.now() + 260;
    const changed = best !== activeIdx;
    activeIdx = best;
    applyDockActiveButtonClasses(activeIdx);
    wake();
    if (changed && typeof onSelectCb === 'function' && tabs[activeIdx]) {
      onSelectCb(tabs[activeIdx].id);
    }
  };

  dock.addEventListener('pointerup', (e) => finishPointer(e, false));
  dock.addEventListener('pointercancel', (e) => finishPointer(e, true));
  dock.addEventListener('lostpointercapture', (e) => {
    if (dragging) {
      finishPointer(e, false);
    }
  });

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', (e) => {
      if (e.isTrusted && e.detail > 0 && performance.now() < dockHandledTapUntil) {
        dockHandledTapUntil = 0;
        return;
      }
      cancelDockWheel();
      selectByIndex(idx, true);
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dockHandledTapUntil = 0;
        cancelDockWheel();
        selectByIndex(idx, true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        dockHandledTapUntil = 0;
        cancelDockWheel();
        const next = (idx + 1) % tabs.length;
        tabButtons[next].focus();
        selectByIndex(next, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        dockHandledTapUntil = 0;
        cancelDockWheel();
        const prev = (idx - 1 + tabs.length) % tabs.length;
        tabButtons[prev].focus();
        selectByIndex(prev, true);
      }
    });
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      bgDirty = true;
      cachedWrapRect = wrapper.getBoundingClientRect();
      if (measureTabGeometry(false) && motionMode === 'idle') {
        x = tx;
        w = tw;
        lastRenderedBx = x;
        lastRenderedCw = w;
      }
      wake();
    }).observe(dock);
  }

  window.addEventListener('resize', () => {
    bgDirty = true;
    cachedWrapRect = wrapper.getBoundingClientRect();
    measureTabGeometry(false);
    wake();
  });

  if (typeof IntersectionObserver !== 'undefined') {
    new IntersectionObserver(
      (entries) => {
        dockInView = entries[0] ? entries[0].isIntersecting : true;
        if (dockInView) {
          bgDirty = true;
          measureTabGeometry(false);
          wake();
        }
      },
      { threshold: 0.01 }
    ).observe(wrapper);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (isDockVisible()) {
        bgDirty = true;
        wake();
      }
    });
  }
  if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.ready?.then === 'function') {
    document.fonts.ready.then(() => {
      if (!wrapper.isConnected) return;
      if (measureTabGeometry(false) && !dragging && motionMode === 'idle') {
        x = tx;
        w = tw;
        lastRenderedBx = x;
        lastRenderedCw = w;
      }
      wake();
    }).catch(() => {});
  }

  const handleScroll = () => {
    // Scroll no longer redraws/uploads the 2D backdrop canvas texture on every scroll frame.
    // The frosted liquid glass dock stays GPU-composited cleanly at 60fps.
  };

  function bindScrollContainer(scrollEl) {
    if (boundScrollEl === scrollEl) return;
    if (boundScrollEl) {
      boundScrollEl.removeEventListener('scroll', handleScroll);
    }
    boundScrollEl = scrollEl || null;
  }

  function sync({ activeTab, focusRunning, theme, onSelectTab, scrollContainer }) {
    onSelectCb = onSelectTab;

    const nextLight = resolveIsLightMode(theme);
    if (nextLight !== isLightMode) {
      isLightMode = nextLight;
      bgDirty = true;
      dockUniformsDirty = true;
    }
    wrapper.classList.toggle('is-light', isLightMode);
    wrapper.classList.toggle('is-dark', !isLightMode);

    const bDot = baseDots.get('focus');
    const lDot = lensDots.get('focus');
    if (bDot) bDot.hidden = !focusRunning;
    if (lDot) lDot.hidden = !focusRunning;

    const wheelOwnsMotion = motionMode === 'wheel' || (motionMode === 'snap' && snapCommitPending);
    if (!dragging && !wheelOwnsMotion) {
      const nextIdx = tabs.findIndex((t) => t.id === activeTab);
      if (nextIdx !== -1 && (nextIdx !== activeIdx || !initializedGeom)) {
        activeIdx = nextIdx;
        applyDockActiveButtonClasses(activeIdx);
        const ag = cachedTabGeoms[activeIdx];
        if (ag) {
          tx = ag.left;
          tw = ag.width;
          vx = 0;
          vw = 0;
          snapTargetIdx = activeIdx;
          snapCommitPending = false;
          if (Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35) {
            motionMode = 'snap';
          }
          dockMaskDirty = true;
        }
      }
    }

    bindScrollContainer(scrollContainer);

    requestAnimationFrame(() => {
      if (!wrapper.isConnected) return;
      const busyWithWheel = motionMode === 'wheel' || (motionMode === 'snap' && snapCommitPending);
      if (!dragging && !busyWithWheel) {
        if (!initializedGeom || cachedDockW < 20) {
          measureTabGeometry(!initializedGeom);
        }
      }
      wake();
    });

    return wrapper;
  }

  function forceRepaint(explicitLight) {
    if (typeof explicitLight === 'boolean') {
      isLightMode = explicitLight;
      wrapper.classList.toggle('is-light', isLightMode);
      wrapper.classList.toggle('is-dark', !isLightMode);
    }
    bgDirty = true;
    dockMaskDirty = true;
    wake();
  }

  return { sync, forceRepaint };
}

export function getLiquidGlassBottomNav({
  tabs,
  activeTab,
  focusRunning,
  theme,
  onSelectTab,
  scrollContainer
}) {
  if (!singleton) {
    singleton = createLiquidGlassNavController(tabs);
  }
  return singleton.sync({
    activeTab,
    focusRunning,
    theme,
    onSelectTab,
    scrollContainer
  });
}

/* ============================================================================
 * 3. DRAGGABLE LIQUID GLASS SEGMENTED SLIDERS
 *    Upgrades Due ("To Do | All | Done"), Classes ("Mon..Sun"), and Focus
 *    ("Focus | Short Break | Long Break") bars into spring-animated,
 *    horizontally draggable optical Liquid Glass pill sliders.
 * ============================================================================ */

const sliderMemory = new Map();
const sliderWheelMemory = new Map();
let activeSliderDrag = null;
let globalSliderListenersBound = false;

function ensureGlobalSliderDragListeners() {
  if (globalSliderListenersBound || typeof window === 'undefined') return;
  globalSliderListenersBound = true;
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!activeSliderDrag || e.pointerId !== activeSliderDrag.pointerId) return;
      if (typeof activeSliderDrag.handleMove === 'function') {
        activeSliderDrag.handleMove(e);
      }
    },
    { passive: true }
  );
  window.addEventListener('pointerup', (e) => {
    if (!activeSliderDrag || e.pointerId !== activeSliderDrag.pointerId) return;
    const endFn = activeSliderDrag.handleEnd;
    if (typeof endFn === 'function') {
      endFn(false);
    } else {
      activeSliderDrag = null;
    }
  });
  window.addEventListener('pointercancel', (e) => {
    if (!activeSliderDrag || e.pointerId !== activeSliderDrag.pointerId) return;
    const endFn = activeSliderDrag.handleEnd;
    if (typeof endFn === 'function') {
      endFn(true);
    } else {
      activeSliderDrag = null;
    }
  });
}

function attachLiquidGlassSlider(track) {
  if (!track) return;
  if (track.dataset.lgSliderBound === '1') {
    if (typeof track._lgSync === 'function') {
      track._lgSync();
    }
    return;
  }
  const sliderId = track.dataset.lgSliderId;
  if (!sliderId) return;

  const buttons = Array.from(track.querySelectorAll(':scope > button'));
  if (buttons.length < 2) return;

  const isVertical = track.dataset.lgSliderAxis === 'y';

  track.dataset.lgSliderBound = '1';
  track.classList.add('lg-slider-ready');
  if (isVertical) {
    track.classList.add('is-vertical');
  }

  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isDayStrip = track.classList.contains('day-strip');

  // Build magnifying lens viewport inside the sliding glass thumb (matching bottom nav dock)
  const lensTrack = document.createElement('div');
  lensTrack.className = 'lg-seg-lens-track';
  const lensItems = buttons.map((btn) => {
    const item = document.createElement('div');
    item.className = isVertical
      ? 'lg-seg-lens-item is-rail'
      : isDayStrip
        ? 'lg-seg-lens-item is-day'
        : 'lg-seg-lens-item';
    item.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < btn.childNodes.length; i++) {
      item.appendChild(btn.childNodes[i].cloneNode(true));
    }
    lensTrack.appendChild(item);
    return item;
  });

  const lensViewport = document.createElement('div');
  lensViewport.className = 'lg-seg-lens';
  lensViewport.appendChild(lensTrack);

  const thumb = document.createElement('div');
  thumb.className = 'lg-seg-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  thumb.appendChild(lensViewport);
  track.appendChild(thumb);

  function resolveActiveIdx() {
    const idx = buttons.findIndex(
      (b) =>
        b.classList.contains('selected') ||
        b.classList.contains('active') ||
        b.classList.contains('is-active') ||
        b.getAttribute('aria-selected') === 'true'
    );
    return idx >= 0 ? idx : 0;
  }

  let activeIdx = resolveActiveIdx();

  // Primary-axis position (x/left or y/top) and extent (width or height)
  let x = 4;
  let w = isVertical ? 44 : 60;
  let tx = 4;
  let tw = isVertical ? 44 : 60;
  let vx = 0;
  let vw = 0;
  let initialized = false;
  let raf = 0;
  let lastTs = performance.now();

  let pointerDown = false;
  let dragging = false;
  let pointerId = null;
  let startClientX = 0;
  let startClientY = 0;
  let startClientPos = 0;
  let startThumbPos = 0;
  let lastClientPos = 0;
  let dragVelocity = 0;
  let hoverIdx = activeIdx;
  let pointerDownBtn = null;
  let suppressClickUntil = 0;
  let pendingHandledTapClickUntil = 0;
  // Single mutually-exclusive motion state prevents dual snaps & competing springs
  let motionMode = 'idle'; // 'idle' | 'drag' | 'wheel' | 'snap'
  let snapTargetIdx = -1;
  let snapCommitPending = false;
  let wheelSnapTimer = 0;
  let wheelTargetPos = 4;
  let wheelSettleAt = 0;
  let wheelMomentumActive = false;
  let wheelMomentumSettling = false;
  let reducedWheelAccum = 0;
  let reducedWheelLastStepAt = 0;

  function primaryClient(e) {
    return isVertical ? e.clientY : e.clientX;
  }

  let cachedCrossPad = isVertical ? 5 : 4;
  let cachedCrossBase = isVertical ? 180 : 40;
  let cachedBtnGeoms = [];
  let cachedBounds = null;
  let cachedUnlockedRange = null;
  let cachedTrackSize = 0;
  let cachedBaseThumbW = isVertical ? 180 : 60;
  let cachedBaseThumbH = isVertical ? 44 : 40;
  let lastLensOrigin = NaN;
  let maskDirty = true;

  function getButtonGeom(idx) {
    if (cachedBtnGeoms[idx]) return cachedBtnGeoms[idx];
    const btn = buttons[idx];
    if (!btn) return null;
    const start = isVertical ? btn.offsetTop : btn.offsetLeft;
    const size = isVertical ? btn.offsetHeight : btn.offsetWidth;
    if (size < 4) return null;
    return { start, size };
  }

  function getTrackBounds() {
    if (cachedBounds) return cachedBounds;
    const first = getButtonGeom(0);
    const last = getButtonGeom(buttons.length - 1);
    if (!first || !last) return null;
    return {
      minPos: first.start,
      maxPos: last.start + last.size
    };
  }

  function applySliderSettledMask(pos, ext) {
    if (isVertical) {
      track.style.setProperty('--lg-lens-t0', `${(pos - 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-t1', `${(pos + 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-b1', `${(pos + ext - 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-b0', `${(pos + ext + 2).toFixed(2)}px`);
    } else {
      track.style.setProperty('--lg-lens-l0', `${(pos - 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-l1', `${(pos + 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-r1', `${(pos + ext - 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-r0', `${(pos + ext + 2).toFixed(2)}px`);
    }
    maskDirty = false;
  }

  function syncLensLayout() {
    const trackSize = isVertical ? track.clientHeight : track.clientWidth;
    if (trackSize < 20) return false;
    const nextGeoms = [];
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      const start = isVertical ? btn.offsetTop : btn.offsetLeft;
      const size = isVertical ? btn.offsetHeight : btn.offsetWidth;
      if (size < 4) return false;
      nextGeoms.push({ start, size });
    }
    cachedBtnGeoms = nextGeoms;
    cachedTrackSize = trackSize;
    cachedBounds = {
      minPos: nextGeoms[0].start,
      maxPos: nextGeoms[nextGeoms.length - 1].start + nextGeoms[nextGeoms.length - 1].size
    };
    const bounds = cachedBounds;
    const innerSpan = Math.max(20, bounds.maxPos - bounds.minPos);
    const firstBtn = buttons[0];
    if (isVertical) {
      cachedCrossPad = firstBtn ? firstBtn.offsetLeft : 5;
      cachedCrossBase = Math.max(
        40,
        firstBtn ? firstBtn.offsetWidth : (track.clientWidth || 200) - cachedCrossPad * 2
      );
      lensTrack.style.height = `${innerSpan.toFixed(2)}px`;
      lensTrack.style.width = `${cachedCrossBase.toFixed(2)}px`;
      cachedBaseThumbW = cachedCrossBase;
      cachedBaseThumbH = Math.max(28, nextGeoms[activeIdx]?.size || nextGeoms[0].size);
    } else {
      cachedCrossPad = firstBtn ? firstBtn.offsetTop : 4;
      cachedCrossBase = Math.max(
        28,
        firstBtn ? firstBtn.offsetHeight : (track.clientHeight || 48) - cachedCrossPad * 2
      );
      lensTrack.style.width = `${innerSpan.toFixed(2)}px`;
      lensTrack.style.height = `${cachedCrossBase.toFixed(2)}px`;
      cachedBaseThumbW = Math.max(24, nextGeoms[activeIdx]?.size || nextGeoms[0].size);
      cachedBaseThumbH = cachedCrossBase;
    }
    // Set thumb base width/height strictly during layout sync, never per animation frame
    thumb.style.width = `${cachedBaseThumbW.toFixed(2)}px`;
    thumb.style.height = `${cachedBaseThumbH.toFixed(2)}px`;
    maskDirty = true;

    for (let i = 0; i < buttons.length; i++) {
      const g = nextGeoms[i];
      const li = lensItems[i];
      if (isVertical) {
        buttons[i].style.setProperty('--btn-t', `${g.start.toFixed(2)}px`);
        if (li) {
          li.style.top = `${(g.start - bounds.minPos).toFixed(2)}px`;
          li.style.height = `${g.size.toFixed(2)}px`;
          li.style.width = `${cachedCrossBase.toFixed(2)}px`;
        }
      } else {
        buttons[i].style.setProperty('--btn-l', `${g.start.toFixed(2)}px`);
        if (li) {
          li.style.left = `${(g.start - bounds.minPos).toFixed(2)}px`;
          li.style.width = `${g.size.toFixed(2)}px`;
          li.style.height = `${cachedCrossBase.toFixed(2)}px`;
        }
      }
    }
    let firstUnlocked = -1;
    let lastUnlocked = -1;
    for (let i = 0; i < buttons.length; i++) {
      if (buttons[i].dataset.locked === '1') continue;
      if (firstUnlocked === -1) firstUnlocked = i;
      lastUnlocked = i;
    }
    if (firstUnlocked !== -1 && lastUnlocked > firstUnlocked) {
      const firstG = nextGeoms[firstUnlocked];
      const lastG = nextGeoms[lastUnlocked];
      cachedUnlockedRange = {
        firstIdx: firstUnlocked,
        lastIdx: lastUnlocked,
        minPos: firstG.start,
        maxPos: lastG.start,
        avgStep: Math.max(24, (lastG.start - firstG.start) / Math.max(1, lastUnlocked - firstUnlocked))
      };
    } else {
      cachedUnlockedRange = null;
    }
    return true;
  }

  function findClosestButtonIndex(centerPos) {
    return findNearestUnlockedIndex(cachedBtnGeoms, centerPos, null, activeIdx);
  }

  function findClosestUnlockedButtonIndex(centerPos) {
    return findNearestUnlockedIndex(
      cachedBtnGeoms,
      centerPos,
      (i) => Boolean(buttons[i] && buttons[i].dataset.locked === '1'),
      activeIdx
    );
  }

  function setHoverHighlight(idx) {
    if (hoverIdx === idx) return;
    hoverIdx = idx;
    buttons.forEach((btn, i) => {
      btn.classList.toggle('is-drag-target', dragging && i === idx);
      btn.classList.toggle('is-drag-muted', dragging && i !== idx);
    });
  }

  function saveState(idxOverride) {
    const trackSize = cachedTrackSize || (isVertical ? track.clientHeight || 0 : track.clientWidth || 0);
    if (trackSize < 10) return;
    sliderMemory.set(sliderId, {
      x,
      w,
      vx,
      vw,
      idx: idxOverride !== undefined ? idxOverride : activeIdx,
      trackSize
    });
  }

  function applyThumbTransform(isSettled = false) {
    const bounds = getTrackBounds();
    const signedVelocity = dragging ? dragVelocity : vx;
    const speed = Math.abs(signedVelocity);
    const stretchGain = reduceMotion
      ? 0
      : Math.min(speed * 0.00026 * CFG.dragStretch, 0.14);

    const maxSpan = bounds ? Math.max(24, bounds.maxPos - bounds.minPos) : Math.max(24, w);
    const minPos = bounds ? bounds.minPos : 4;
    const maxPos = bounds ? bounds.maxPos : minPos + maxSpan;

    if (isVertical) {
      const padX = cachedCrossPad;
      const baseW = cachedCrossBase;

      const biasedY = computeLeadingEdgeVelocityBias({
        pos: x,
        size: Math.max(28, w),
        velocity: signedVelocity,
        stretchGain: stretchGain * 0.72,
        minPos,
        maxPos,
        reducedMotion: reduceMotion
      });

      const ch = biasedY.extendedSize;
      const by = biasedY.offsetPos;
      const cw = baseW * (1 - (1 - biasedY.crossScale) * 0.55);
      const dx = padX + (baseW - cw) * 0.5;

      // Compositor-only transform (zero per-frame width/height layout writes)
      const sx = cw / Math.max(1, cachedBaseThumbW);
      const sy = ch / Math.max(1, cachedBaseThumbH);
      thumb.style.transform = `translate3d(${dx.toFixed(2)}px, ${by.toFixed(2)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;

      if (isSettled && maskDirty) {
        applySliderSettledMask(by, ch);
      }

      const localTop = by - minPos;
      const lensOffsetX = padX - dx - 1;
      const lensOffsetY = -localTop - 1;
      const zoomScale = reduceMotion ? 1 : dragging ? 1.03 : 1.015;
      const invSx = zoomScale / Math.max(0.25, sx);
      const invSy = zoomScale / Math.max(0.25, sy);
      const originY = localTop + ch * 0.5;
      if (!(Math.abs(originY - lastLensOrigin) < 0.5)) {
        lastLensOrigin = originY;
        lensTrack.style.transformOrigin = `22px ${originY.toFixed(2)}px`;
      }
      lensTrack.style.transform = `translate3d(${lensOffsetX.toFixed(2)}px, ${lensOffsetY.toFixed(2)}px, 0) scale3d(${invSx.toFixed(4)}, ${invSy.toFixed(4)}, 1)`;
    } else {
      const padY = cachedCrossPad;
      const baseH = cachedCrossBase;
      const biasedX = computeLeadingEdgeVelocityBias({
        pos: x,
        size: Math.max(24, w),
        velocity: signedVelocity,
        stretchGain,
        minPos,
        maxPos,
        reducedMotion: reduceMotion
      });

      const cw = biasedX.extendedSize;
      const bx = biasedX.offsetPos;
      const ch = baseH * biasedX.crossScale;
      const by = padY + (baseH - ch) * 0.5;

      // Compositor-only transform (zero per-frame width/height layout writes)
      const sx = cw / Math.max(1, cachedBaseThumbW);
      const sy = ch / Math.max(1, cachedBaseThumbH);
      thumb.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0) scale3d(${sx.toFixed(4)}, ${sy.toFixed(4)}, 1)`;

      if (isSettled && maskDirty) {
        applySliderSettledMask(bx, cw);
      }

      const localLeft = bx - minPos;
      const lensOffsetX = -localLeft - 1;
      const lensOffsetY = padY - by - 1;
      const zoomScale = reduceMotion
        ? 1
        : dragging
          ? Math.min(1.09, 1 + (CFG.lensZoom - 1) * 0.3)
          : Math.min(1.06, 1 + (CFG.lensZoom - 1) * 0.22);
      const invSx = zoomScale / Math.max(0.25, sx);
      const invSy = zoomScale / Math.max(0.25, sy);
      const originX = localLeft + cw * 0.5;
      if (!(Math.abs(originX - lastLensOrigin) < 0.5)) {
        lastLensOrigin = originX;
        lensTrack.style.transformOrigin = `${originX.toFixed(2)}px ${(baseH * 0.5).toFixed(2)}px`;
      }
      lensTrack.style.transform = `translate3d(${lensOffsetX.toFixed(2)}px, ${lensOffsetY.toFixed(2)}px, 0) scale3d(${invSx.toFixed(4)}, ${invSy.toFixed(4)}, 1)`;
    }
  }

  function measureTarget(useMemory = false) {
    if (!syncLensLayout()) return false;
    const g = getButtonGeom(activeIdx);
    if (!g) return false;
    const trackSize = cachedTrackSize;
    tx = g.start;
    tw = g.size;

    if (!initialized) {
      const prev = useMemory ? sliderMemory.get(sliderId) : null;
      if (!reduceMotion && prev && Math.abs(prev.trackSize - trackSize) < 48) {
        x = prev.x;
        w = prev.w;
        // Never inherit stale momentum velocity across re-renders
        vx = 0;
        vw = 0;
        motionMode = Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35 ? 'snap' : 'idle';
        snapTargetIdx = activeIdx;
        snapCommitPending = false;
      } else {
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
        motionMode = 'idle';
      }
      initialized = true;
      track.classList.add('has-lens');
      thumb.classList.add('is-ready');
      maskDirty = true;
      applyThumbTransform(Math.abs(tx - x) < 0.25);
      saveState(activeIdx);
    }
    return true;
  }

  function getUnlockedSliderRange() {
    if (cachedUnlockedRange) return cachedUnlockedRange;
    let firstIdx = -1;
    let lastIdx = -1;
    for (let i = 0; i < buttons.length; i++) {
      if (buttons[i].dataset.locked === '1') continue;
      if (firstIdx === -1) firstIdx = i;
      lastIdx = i;
    }
    if (firstIdx === -1 || lastIdx <= firstIdx) return null;
    const firstG = getButtonGeom(firstIdx);
    const lastG = getButtonGeom(lastIdx);
    if (!firstG || !lastG) return null;
    cachedUnlockedRange = {
      firstIdx,
      lastIdx,
      minPos: firstG.start,
      maxPos: lastG.start,
      avgStep: Math.max(24, (lastG.start - firstG.start) / Math.max(1, lastIdx - firstIdx))
    };
    return cachedUnlockedRange;
  }

  function clearWheelState() {
    if (wheelSnapTimer) {
      clearTimeout(wheelSnapTimer);
      wheelSnapTimer = 0;
    }
    wheelMomentumActive = false;
    wheelMomentumSettling = false;
    wheelSettleAt = 0;
    sliderWheelMemory.delete(sliderId);
    reducedWheelAccum = 0;
    if (motionMode === 'wheel' || (motionMode === 'snap' && snapCommitPending)) {
      motionMode = 'idle';
      snapTargetIdx = -1;
      snapCommitPending = false;
      vx = 0;
      vw = 0;
    }
  }

  function beginSingleWheelSnap() {
    wheelSnapTimer = 0;
    sliderWheelMemory.delete(sliderId);
    if (dragging || !track.isConnected || motionMode !== 'wheel') return;
    const destIdx = findClosestUnlockedButtonIndex(x + w * 0.5);
    const g = getButtonGeom(destIdx);
    if (!g) {
      motionMode = 'idle';
      return;
    }
    const targetBtn = buttons[destIdx];
    const isLocked = Boolean(targetBtn && targetBtn.dataset.locked === '1');
    const changed = Boolean(targetBtn && !isLocked && destIdx !== activeIdx);
    motionMode = 'snap';
    snapTargetIdx = destIdx;
    snapCommitPending = false;
    tx = g.start;
    tw = g.size;
    vx = 0;
    vw = 0;
    maskDirty = true;
    track.classList.add('is-animating');
    // Commit tab switch immediately as the single snap starts so pill glide and tab content finish together
    if (changed) {
      activeIdx = destIdx;
      saveState(destIdx);
      if (
        sliderId === 'desktop-rail-nav' ||
        sliderId === 'demo-desktop-rail-nav' ||
        track.classList.contains('desktop-rail-nav')
      ) {
        markNavWheelScrub(320);
      }
      startLoop();
      targetBtn.click();
      return;
    }
    startLoop();
  }

  function tick(now) {
    raf = 0;
    if (!track.isConnected) return;

    const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
    lastTs = now;
    let completedSnapIdx = null;

    if (dragging) {
      dragVelocity = 0;
      vx = 0;
      vw = 0;
    } else if (wheelMomentumActive || wheelMomentumSettling) {
      // Non-tab-bar sliders preserve v144 smooth momentum chasing-target feel
      const mem = sliderWheelMemory.get(sliderId);
      const range = getUnlockedSliderRange();
      const targetPos = wheelMomentumActive ? wheelTargetPos : tx;
      if (reduceMotion) {
        x = targetPos;
        w = tw;
        vx = 0;
        vw = 0;
        wheelMomentumActive = false;
        wheelMomentumSettling = false;
        sliderWheelMemory.delete(sliderId);
      } else {
        const prevX = x;
        const maxSpeed = range ? Math.max(260, range.avgStep * 6.5) : 520;
        x = stepCriticallyDamped(x, targetPos, dt, wheelMomentumActive ? 13 : NAV_SNAP_LAMBDA, maxSpeed);
        w = interpolateTabExtent(cachedBtnGeoms, x + w * 0.5, w);
        vx = Math.max(-720, Math.min(720, (x - prevX) / dt));
        vw = 0;
        if (wheelMomentumActive && mem && now >= wheelSettleAt && Math.abs(targetPos - x) <= 1.5) {
          wheelMomentumActive = false;
          wheelMomentumSettling = true;
          const destIdx = findClosestUnlockedButtonIndex(x + w * 0.5);
          const g = getButtonGeom(destIdx);
          if (g) {
            tx = g.start;
            tw = g.size;
            snapTargetIdx = destIdx;
            snapCommitPending = true;
          }
          sliderWheelMemory.delete(sliderId);
        } else if (wheelMomentumSettling && Math.abs(tx - x) <= 0.35 && Math.abs(tw - w) <= 0.35) {
          x = tx;
          w = tw;
          vx = 0;
          vw = 0;
          wheelMomentumSettling = false;
          const finalIdx = snapTargetIdx;
          const shouldCommit = snapCommitPending;
          snapTargetIdx = -1;
          snapCommitPending = false;
          if (shouldCommit && finalIdx !== -1) {
            completedSnapIdx = finalIdx;
          }
        }
      }
    } else if (motionMode === 'wheel') {
      // Tab bar direct zero-momentum wheel scrub: pill halts immediately where input stops
      vx = 0;
      vw = 0;
    } else if (motionMode === 'snap') {
      if (reduceMotion) {
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
        if (snapCommitPending && snapTargetIdx !== -1) {
          completedSnapIdx = snapTargetIdx;
        }
        motionMode = 'idle';
        snapTargetIdx = -1;
        snapCommitPending = false;
      } else {
        const prevX = x;
        x = stepCriticallyDamped(x, tx, dt, NAV_SNAP_LAMBDA);
        w = stepCriticallyDamped(w, tw, dt, NAV_SNAP_LAMBDA);
        vx = Math.max(-720, Math.min(720, (x - prevX) / dt));
        vw = 0;
        if (Math.abs(tx - x) <= 0.35 && Math.abs(tw - w) <= 0.35) {
          x = tx;
          w = tw;
          vx = 0;
          vw = 0;
          const finalIdx = snapTargetIdx;
          const shouldCommit = snapCommitPending;
          motionMode = 'idle';
          snapTargetIdx = -1;
          snapCommitPending = false;
          if (shouldCommit && finalIdx !== -1) {
            completedSnapIdx = finalIdx;
          }
        }
      }
    } else {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
    }

    const moving = dragging || wheelMomentumActive || wheelMomentumSettling || motionMode === 'wheel' || motionMode === 'snap';
    track.classList.toggle('is-animating', moving);

    if (moving) {
      applyThumbTransform(false);
      raf = requestAnimationFrame(tick);
    } else {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
      maskDirty = true;
      applyThumbTransform(true);
      if (completedSnapIdx !== null) {
        const targetBtn = buttons[completedSnapIdx];
        const isLocked = Boolean(targetBtn && targetBtn.dataset.locked === '1');
        if (targetBtn && !isLocked && completedSnapIdx !== activeIdx) {
          activeIdx = completedSnapIdx;
          saveState(completedSnapIdx);
          if (
            sliderId === 'desktop-rail-nav' ||
            sliderId === 'demo-desktop-rail-nav' ||
            track.classList.contains('desktop-rail-nav')
          ) {
            markNavWheelScrub(320);
          }
          targetBtn.click();
        } else {
          saveState(activeIdx);
        }
      } else {
        saveState(activeIdx);
      }
    }
  }

  function startLoop() {
    if (raf) return;
    lastTs = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function handleSliderWheel(e) {
    if (!track.isConnected || dragging || track.dataset.lgDisabled === '1') return false;
    if (e.defaultPrevented || e.ctrlKey) return false;
    if (!initialized && !measureTarget(false)) return false;

    const range = getUnlockedSliderRange();
    if (!range) return false;

    const normPx = normalizeWheelDelta(e, isVertical ? 'y' : 'x');
    if (!normPx) return false;

    const isPrimaryNavBar =
      sliderId === 'desktop-rail-nav' ||
      sliderId === 'demo-desktop-rail-nav' ||
      track.classList.contains('desktop-rail-nav');

    const atEnd = activeIdx >= range.lastIdx && x >= range.maxPos - 1.2 && motionMode !== 'wheel' && !wheelMomentumActive;
    const atStart = activeIdx <= range.firstIdx && x <= range.minPos + 1.2 && motionMode !== 'wheel' && !wheelMomentumActive;

    // Strictly contain wheel scroll at boundaries of horizontal bars (never chain to page scroll)
    if (!isVertical && ((normPx > 0 && atEnd) || (normPx < 0 && atStart))) {
      e.preventDefault();
      e.stopPropagation();
      return true;
    }

    e.preventDefault();
    e.stopPropagation();

    const stepFrac = isPrimaryNavBar
      ? computeSliderWheelStepFraction(normPx, TAB_BAR_WHEEL_OPTIONS)
      : computeSliderWheelStepFraction(normPx);
    if (!stepFrac) return true;

    if (reduceMotion) {
      const now = performance.now();
      if ((reducedWheelAccum > 0 && stepFrac < 0) || (reducedWheelAccum < 0 && stepFrac > 0)) {
        reducedWheelAccum = 0;
        reducedWheelLastStepAt = 0;
      }
      reducedWheelAccum += stepFrac;
      if (Math.abs(reducedWheelAccum) < 0.45) return true;
      if (now - reducedWheelLastStepAt < 180) {
        reducedWheelAccum = 0;
        return true;
      }
      const dir = reducedWheelAccum > 0 ? 1 : -1;
      reducedWheelAccum = 0;
      reducedWheelLastStepAt = now;

      let nextIdx = activeIdx + dir;
      while (nextIdx >= range.firstIdx && nextIdx <= range.lastIdx && buttons[nextIdx]?.dataset.locked === '1') {
        nextIdx += dir;
      }
      if (nextIdx >= range.firstIdx && nextIdx <= range.lastIdx && nextIdx !== activeIdx) {
        saveState(activeIdx);
        if (isPrimaryNavBar) markNavWheelScrub(320);
        buttons[nextIdx].click();
      }
      return true;
    }

    // Primary tab bar ONLY: faster gain, zero momentum/coast, pill halts immediately where input stops
    if (isPrimaryNavBar) {
      if (wheelSnapTimer) {
        clearTimeout(wheelSnapTimer);
        wheelSnapTimer = 0;
      }
      wheelMomentumActive = false;
      wheelMomentumSettling = false;
      motionMode = 'wheel';
      snapTargetIdx = -1;
      snapCommitPending = false;
      vx = 0;
      vw = 0;
      sliderWheelMemory.set(sliderId, { active: true });
      track.classList.remove('is-inactive');
      track.classList.add('is-animating');

      const stepped = stepDirectNavWheelPosition({
        currentPos: x,
        stepDelta: stepFrac * range.avgStep,
        minPos: range.minPos,
        maxPos: range.maxPos
      });
      x = stepped.pos;
      w = interpolateTabExtent(cachedBtnGeoms, x + w * 0.5, w);
      tx = x;
      tw = w;

      markNavWheelScrub(320);
      applyThumbTransform(false);
      wheelSnapTimer = setTimeout(beginSingleWheelSnap, NAV_WHEEL_SETTLE_DELAY_MS);
      return true;
    }

    // Other bars (Due, Classes day strip, Focus, etc.): keep v144 smooth momentum chasing-target feel
    const prevTarget = wheelMomentumActive ? wheelTargetPos : x;
    const stepped = stepNavWheelTarget({
      currentPos: x,
      targetPos: prevTarget,
      velocity: vx,
      stepDelta: stepFrac * range.avgStep,
      minPos: range.minPos,
      maxPos: range.maxPos,
      maxLead: range.avgStep * 0.72
    });
    wheelMomentumActive = true;
    wheelMomentumSettling = false;
    wheelTargetPos = stepped.targetPos;
    vx = stepped.velocity;
    wheelSettleAt = performance.now() + 140;
    snapTargetIdx = -1;
    snapCommitPending = false;
    sliderWheelMemory.set(sliderId, { active: true, targetPos: wheelTargetPos, settleAt: wheelSettleAt });
    track.classList.remove('is-inactive');
    track.classList.add('is-animating');
    startLoop();
    return true;
  }

  track._lgHandleWheel = handleSliderWheel;
  track.addEventListener('wheel', handleSliderWheel, { passive: false });

  track.addEventListener(
    'click',
    (e) => {
      const isTrustedPointerClick = e.isTrusted && (e.detail === undefined || e.detail > 0);
      if (isTrustedPointerClick && performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (isTrustedPointerClick && pendingHandledTapClickUntil > 0) {
        const withinTapWindow = performance.now() < pendingHandledTapClickUntil;
        pendingHandledTapClickUntil = 0;
        if (withinTapWindow) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }
      if (e.isTrusted) {
        clearWheelState();
      }
    },
    true
  );

  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (track.dataset.lgDisabled === '1') return;
    if (!initialized && !measureTarget(false)) return;
    pendingHandledTapClickUntil = 0;
    clearWheelState();

    pointerDown = true;
    dragging = false;
    pointerId = e.pointerId;
    startClientX = e.clientX;
    startClientY = e.clientY;
    startClientPos = primaryClient(e);
    lastClientPos = startClientPos;
    dragVelocity = 0;

    const hitBtn = e.target instanceof Element ? e.target.closest('button') : null;
    pointerDownBtn = hitBtn && track.contains(hitBtn) ? hitBtn : null;

    const trackRect = track.getBoundingClientRect();
    const localPos = isVertical ? e.clientY - trackRect.top : e.clientX - trackRect.left;
    if (!pointerDownBtn) {
      const isPrimaryNavBar =
        sliderId === 'desktop-rail-nav' ||
        sliderId === 'demo-desktop-rail-nav' ||
        track.classList.contains('desktop-rail-nav');
      const bounds = getTrackBounds();
      if (isPrimaryNavBar && bounds && localPos >= bounds.minPos && localPos <= bounds.maxPos) {
        const nearIdx = findClosestUnlockedButtonIndex(localPos);
        pointerDownBtn = buttons[nearIdx] || null;
      }
    }
    if (localPos >= x && localPos <= x + w) {
      startThumbPos = x;
    } else {
      const bounds = getTrackBounds();
      const targetCenter = localPos - w * 0.5;
      startThumbPos = bounds
        ? Math.max(bounds.minPos, Math.min(bounds.maxPos - w, targetCenter))
        : x;
    }
    try {
      track.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
  });

  function handleLiveDragMove(e) {
    if (!track.isConnected) return;
    const bounds = getTrackBounds();
    if (!bounds) return;

    const curClientPos = primaryClient(e);
    const deltaPos = curClientPos - startClientPos;
    const frameDelta = curClientPos - lastClientPos;
    lastClientPos = curClientPos;
    dragVelocity = Math.max(-1800, Math.min(1800, frameDelta * 56));
    if (activeSliderDrag && activeSliderDrag.sliderId === sliderId) {
      activeSliderDrag.lastClientPos = lastClientPos;
      activeSliderDrag.dragVelocity = dragVelocity;
    }

    // Track finger/cursor 1:1 every frame via compositor-only transform (ZERO mid-drag DOM re-renders / click commits!)
    const nextPos = Math.max(bounds.minPos, Math.min(bounds.maxPos - w, startThumbPos + deltaPos));
    x = nextPos;
    tx = nextPos;

    const nearest = findClosestButtonIndex(x + w * 0.5);
    const nearestGeom = getButtonGeom(nearest);
    if (nearestGeom) {
      w += (nearestGeom.size - w) * 0.35;
      x = Math.max(bounds.minPos, Math.min(bounds.maxPos - w, x));
      tx = x;
    }
    setHoverHighlight(nearest);
    applyThumbTransform(false);
    startLoop();
  }

  track.addEventListener('pointermove', (e) => {
    if (!pointerDown || e.pointerId !== pointerId) return;
    const dx = e.clientX - startClientX;
    const dy = e.clientY - startClientY;

    if (!dragging) {
      const primaryDelta = isVertical ? dy : dx;
      const crossDelta = isVertical ? dx : dy;
      if (Math.abs(crossDelta) > 10 && Math.abs(crossDelta) > Math.abs(primaryDelta) * 1.2) {
        const releasedId = pointerId;
        pointerDown = false;
        pointerId = null;
        if (releasedId !== null) {
          try {
            track.releasePointerCapture(releasedId);
          } catch {
            // Ignore if already released
          }
        }
        return;
      }
      if (Math.abs(primaryDelta) < 5) return;

      const wasInactive = track.classList.contains('is-inactive');
      dragging = true;
      motionMode = 'drag';
      snapTargetIdx = -1;
      snapCommitPending = false;
      track.classList.remove('is-inactive');
      track.classList.add('is-dragging');
      vx = 0;
      vw = 0;
      x = startThumbPos;
      ensureGlobalSliderDragListeners();
      activeSliderDrag = {
        sliderId,
        pointerId,
        startClientPos,
        startThumbPos,
        lastClientPos,
        dragVelocity: 0,
        lastTriggeredIdx: wasInactive ? -1 : activeIdx,
        handleMove: handleLiveDragMove,
        handleEnd: finishDrag
      };
      handleLiveDragMove(e);
    }
  });

  function finishDrag(cancelled) {
    if (activeSliderDrag && activeSliderDrag.sliderId === sliderId) {
      activeSliderDrag = null;
    }
    if (!pointerDown) return;
    const wasDragging = dragging;
    const releasedId = pointerId;

    pointerDown = false;
    dragging = false;
    pointerId = null;
    pointerDownBtn = null;
    if (releasedId !== null) {
      try {
        track.releasePointerCapture(releasedId);
      } catch {
        // Ignore if already released
      }
    }
    track.classList.remove('is-dragging');

    buttons.forEach((btn) => {
      btn.classList.remove('is-drag-target', 'is-drag-muted');
    });

    if (!wasDragging) return;

    suppressClickUntil = performance.now() + 260;

    if (cancelled) {
      const g = getButtonGeom(activeIdx);
      if (g) {
        tx = g.start;
        tw = g.size;
      }
      vx = 0;
      vw = 0;
      snapTargetIdx = activeIdx;
      snapCommitPending = false;
      motionMode = Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35 ? 'snap' : 'idle';
      maskDirty = true;
      startLoop();
      return;
    }

    const snappedIdx = findClosestButtonIndex(x + w * 0.5);
    const snappedBtn = buttons[snappedIdx];
    const isLockedTarget = Boolean(snappedBtn && snappedBtn.dataset.locked === '1');
    const settleIdx = isLockedTarget ? activeIdx : snappedIdx;
    const g = getButtonGeom(settleIdx);
    if (g) {
      tx = g.start;
      tw = g.size;
    }
    // Single critically-damped snap on release — zero bounce overshoot into neighboring tab
    vx = 0;
    vw = 0;
    snapTargetIdx = settleIdx;
    snapCommitPending = false;
    motionMode = Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35 ? 'snap' : 'idle';
    maskDirty = true;
    saveState(settleIdx);

    if (snappedIdx !== activeIdx && snappedBtn) {
      if (!isLockedTarget) {
        activeIdx = snappedIdx;
      }
      snappedBtn.click();
      startLoop();
    } else {
      startLoop();
    }
  }

  track.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointerId) return;
    if (dragging) {
      finishDrag(false);
    } else {
      const releasedId = pointerId;
      const tapBtn = pointerDownBtn;
      pointerDown = false;
      pointerId = null;
      pointerDownBtn = null;
      if (releasedId !== null) {
        try {
          track.releasePointerCapture(releasedId);
        } catch {
          // Ignore if already released
        }
      }
      // Dispatch the button click explicitly because pointer capture retargets native click to track
      clearWheelState();
      if (tapBtn && track.contains(tapBtn) && !tapBtn.disabled && tapBtn.dataset.locked !== '1') {
        const tapIdx = buttons.indexOf(tapBtn);
        pendingHandledTapClickUntil = performance.now() + 260;
        saveState(activeIdx);
        if (tapIdx === activeIdx) {
          const g = getButtonGeom(activeIdx);
          if (g) {
            tx = g.start;
            tw = g.size;
            if (Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35) {
              vx = 0;
              vw = 0;
              snapTargetIdx = activeIdx;
              snapCommitPending = false;
              motionMode = 'snap';
              track.classList.add('is-animating');
              maskDirty = true;
              startLoop();
            }
          }
        }
        tapBtn.click();
      }
    }
  });
  track.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== pointerId) return;
    if (dragging) {
      finishDrag(true);
    } else {
      const releasedId = pointerId;
      pointerDown = false;
      pointerId = null;
      pointerDownBtn = null;
      if (releasedId !== null) {
        try {
          track.releasePointerCapture(releasedId);
        } catch {
          // Ignore if already released
        }
      }
    }
  });
  track.addEventListener('lostpointercapture', (e) => {
    if (dragging && e.pointerId === pointerId) {
      finishDrag(false);
    } else if (e.pointerId === pointerId) {
      pointerDown = false;
      pointerId = null;
      pointerDownBtn = null;
    }
  });

  track.addEventListener('keydown', (e) => {
    const nextKey = isVertical ? 'ArrowDown' : 'ArrowRight';
    const prevKey = isVertical ? 'ArrowUp' : 'ArrowLeft';
    if (e.key !== nextKey && e.key !== prevKey && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    e.preventDefault();
    pendingHandledTapClickUntil = 0;
    clearWheelState();
    let nextIdx = activeIdx;
    if (e.key === nextKey) nextIdx = Math.min(buttons.length - 1, activeIdx + 1);
    else if (e.key === prevKey) nextIdx = Math.max(0, activeIdx - 1);
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = buttons.length - 1;

    if (nextIdx !== activeIdx && buttons[nextIdx]) {
      saveState(activeIdx);
      buttons[nextIdx].focus();
      buttons[nextIdx].click();
    }
  });

  let attrObserver = null;
  function syncActiveFromDom() {
    if (!track.isConnected || dragging) return;
    if (
      wheelMomentumActive ||
      wheelMomentumSettling ||
      motionMode === 'wheel' ||
      (motionMode === 'snap' && snapCommitPending)
    ) {
      return;
    }
    const nextIdx = resolveActiveIdx();
    if (nextIdx === activeIdx) return;
    activeIdx = nextIdx;
    if (!cachedBtnGeoms.length) {
      syncLensLayout();
    }
    const g = getButtonGeom(activeIdx);
    if (g) {
      tx = g.start;
      tw = g.size;
      vx = 0;
      vw = 0;
      snapTargetIdx = activeIdx;
      snapCommitPending = false;
      const shouldSnap = Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35;
      motionMode = shouldSnap ? 'snap' : 'idle';
      if (shouldSnap) {
        track.classList.add('is-animating');
      }
      maskDirty = true;
      if (!initialized) {
        measureTarget(false);
      }
      startLoop();
    }
  }

  if (typeof MutationObserver !== 'undefined') {
    attrObserver = new MutationObserver(() => {
      if (!track.isConnected) {
        requestAnimationFrame(() => {
          if (!track.isConnected && attrObserver) {
            attrObserver.disconnect();
          }
        });
        return;
      }
      syncActiveFromDom();
    });
    for (let i = 0; i < buttons.length; i++) {
      attrObserver.observe(buttons[i], {
        attributes: true,
        attributeFilter: ['class', 'aria-selected']
      });
    }
  }

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (!track.isConnected) {
        requestAnimationFrame(() => {
          if (!track.isConnected) {
            ro.disconnect();
            if (attrObserver) attrObserver.disconnect();
          }
        });
        return;
      }
      if (motionMode === 'idle' && !wheelMomentumActive && !wheelMomentumSettling) {
        syncLensLayout();
        const g = getButtonGeom(activeIdx);
        if (g) {
          tx = g.start;
          tw = g.size;
          if (!initialized) {
            measureTarget(true);
            startLoop();
          } else {
            x = tx;
            w = tw;
            maskDirty = true;
            applyThumbTransform(true);
            saveState(activeIdx);
          }
        }
      }
    });
    ro.observe(track);
  }

  // Initial measurement + resume active live drag seamlessly if DOM was re-rendered mid-drag
  const resumeLiveDragIfActive = () => {
    if (!track.isConnected) return;
    if (activeSliderDrag && activeSliderDrag.sliderId === sliderId) {
      measureTarget(true);
      pointerDown = true;
      dragging = true;
      pointerId = activeSliderDrag.pointerId;
      startClientPos = activeSliderDrag.startClientPos;
      startThumbPos = activeSliderDrag.startThumbPos;
      lastClientPos = activeSliderDrag.lastClientPos;
      dragVelocity = activeSliderDrag.dragVelocity;
      track.classList.remove('is-inactive');
      track.classList.add('is-dragging');
      setHoverHighlight(activeSliderDrag.lastTriggeredIdx);
      activeSliderDrag.handleMove = handleLiveDragMove;
      activeSliderDrag.handleEnd = finishDrag;
      applyThumbTransform();
      startLoop();
      return;
    }
    if (measureTarget(true)) {
      startLoop();
    }
  };

  track._lgSync = () => {
    if (!track.isConnected) return;
    if (dragging) {
      applyThumbTransform();
      return;
    }
    if (
      wheelMomentumActive ||
      wheelMomentumSettling ||
      motionMode === 'wheel' ||
      (motionMode === 'snap' && snapCommitPending)
    ) {
      syncLensLayout();
      applyThumbTransform();
      if (motionMode === 'snap' || wheelMomentumActive || wheelMomentumSettling) startLoop();
      return;
    }
    syncLensLayout();
    const nextIdx = resolveActiveIdx();
    const changed = nextIdx !== activeIdx;
    activeIdx = nextIdx;
    const g = getButtonGeom(activeIdx);
    if (g) {
      tx = g.start;
      tw = g.size;
      if (!initialized) {
        measureTarget(true);
      } else if (changed || Math.abs(tx - x) > 0.35 || Math.abs(tw - w) > 0.35) {
        vx = 0;
        vw = 0;
        snapTargetIdx = activeIdx;
        snapCommitPending = false;
        motionMode = 'snap';
        track.classList.add('is-animating');
      }
      startLoop();
    }
  };

  if (activeSliderDrag && activeSliderDrag.sliderId === sliderId) {
    // Rebind immediately so fast pointermove events are never dropped during a re-render
    pointerDown = true;
    dragging = true;
    pointerId = activeSliderDrag.pointerId;
    startClientPos = activeSliderDrag.startClientPos;
    startThumbPos = activeSliderDrag.startThumbPos;
    lastClientPos = activeSliderDrag.lastClientPos;
    dragVelocity = activeSliderDrag.dragVelocity;
    track.classList.remove('is-inactive');
    track.classList.add('is-dragging');
    activeSliderDrag.handleMove = handleLiveDragMove;
    activeSliderDrag.handleEnd = finishDrag;
    if (measureTarget(true)) {
      setHoverHighlight(activeSliderDrag.lastTriggeredIdx);
      applyThumbTransform();
      startLoop();
    } else {
      requestAnimationFrame(resumeLiveDragIfActive);
    }
  } else if (measureTarget(true)) {
    startLoop();
  } else {
    requestAnimationFrame(resumeLiveDragIfActive);
  }
}

export function enhanceLiquidGlassSliders(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const tracks = root.querySelectorAll('[data-lg-slider-id]');
  for (let i = 0; i < tracks.length; i++) {
    attachLiquidGlassSlider(tracks[i]);
  }
}
