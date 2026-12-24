import { el, icon } from './dom.js?v=87';
import {
  computeSliderWheelStepFraction,
  normalizeWheelDelta,
  resolveHorizontalContainerWheelDelta,
  stepCriticallyDamped
} from './wheel-scroll.js?v=4';
import { createWheelInputClassifier } from './rubber-band.js?v=2';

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
  damping: 23.5,
  dragStretch: 1
};

const VS =
  'attribute vec2 p;uniform vec4 r;varying vec2 v;void main(){v=p;vec2 s=r.xy+p*r.zw;gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,0.,1.);}';

const FS = `precision highp float;
varying vec2 v;
uniform sampler2D bg;
uniform vec4 r,fadeX;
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
  vec2 bu=r.xy+v*r.zw;
  if(fadeX.z>0.)al*=smoothstep(fadeX.x,fadeX.x+fadeX.z,bu.x);
  if(fadeX.w>0.)al*=smoothstep(fadeX.y,fadeX.y-fadeX.w,bu.x);
  if(al<=.001)discard;

  float minD=min(sz.x,sz.y);
  float bw=mix(5.,min(26.,minD*.44),bev)/max(sz.y,1.);
  float ed=clamp(-d/max(bw,.02),0.,1.);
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
  'bg', 'r', 'fadeX', 'sz', 'ior', 'thk', 'bev', 'dsp', 'frs', 'cst',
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
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };

  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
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
  '.focus-hero-card',
  '.focus-stat-cell',
  '.ai-promo-card',
  '.admin-presence-card',
  '.course-visibility-row',
  '.empty-state',
  '.info-callout',
  '.hero-preview-window',
  '.feature-lead-preview',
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
  if (cl.contains('card-subtle') || cl.contains('detail-comment-card') || cl.contains('focus-stat-cell') || cl.contains('info-callout')) {
    return { tp: 0, zoom: 1.0, mr: 0.2, va: 0.8 * CFG.cardVeil, am: 0.0, radPx };
  }

  if (cl.contains('feature-lead-preview')) {
    return { tp: 0, zoom: 1.0, mr: 0.24, va: 1.0 * CFG.cardVeil, am: 0.0, radPx };
  }

  // Standard Liquid Glass cards (.card, .item-card, .grade-card, .feature-card, etc.)
  return { tp: 0, zoom: 1.0, mr: 0.2, va: 1.0 * CFG.cardVeil, am: 0.0, radPx };
}

function createLiquidGlassStageController() {
  const bgCanvas = document.getElementById('lg-bg');
  const glCanvas = document.getElementById('lg-gl');
  const appRoot = document.getElementById('app-root');
  if (!bgCanvas || !glCanvas) {
    document.body.classList.add('no-webgl');
    return { notifyLayout() {}, wake() {}, syncNow() {}, setTheme() {}, forceRepaint() {} };
  }

  const budget = isBudgetDevice();
  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bgCtx = bgCanvas.getContext('2d', { alpha: false });
  const glBundle = !reduceMotion ? createGlContext(glCanvas) : null;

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
  let cachedSurfaces = [];
  let cachedClipEls = [];
  const metaCache = new WeakMap();
  let texW = 0;
  let texH = 0;
  let raf = 0;
  let activeUntil = 0;

  function refreshSurfaceList() {
    surfacesDirty = false;
    if (!appRoot) {
      cachedSurfaces = [];
      cachedClipEls = [];
      return;
    }
    const found = appRoot.querySelectorAll(GLASS_SURFACE_SELECTOR);
    const list = [];
    const clipInfoByEl = new Map();
    const uniqueClipEls = new Set();

    const inspectClipEl = (el) => {
      if (clipInfoByEl.has(el)) return clipInfoByEl.get(el);
      const cs = window.getComputedStyle(el);
      const ox = cs.overflowX;
      const oy = cs.overflowY;
      const clipX = ox === 'hidden' || ox === 'auto' || ox === 'scroll' || ox === 'clip';
      const clipY = oy === 'hidden' || oy === 'auto' || oy === 'scroll' || oy === 'clip';
      const info = clipX || clipY ? { el, clipX, clipY } : null;
      clipInfoByEl.set(el, info);
      if (info) uniqueClipEls.add(el);
      return info;
    };

    const hasDetailOverlay = Boolean(appRoot.querySelector('.note-detail-overlay:not(.closing)'));
    const isPhoneOrTabletWorkspace =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(max-width: 1024px)').matches;

    for (let i = 0; i < found.length; i++) {
      const node = found[i];
      if (
        (isPhoneOrTabletWorkspace && node.closest('.workspace-shell')) ||
        node.closest('.mobile-bottom-nav-wrap') ||
        node.closest('.gemini-overlay') ||
        node.closest('.note-detail-overlay.closing') ||
        node.closest('.pulse-card') ||
        node.closest('.hero-card')
      ) {
        continue;
      }
      if (
        hasDetailOverlay &&
        (node.closest('.workspace-main') || node.closest('.fab-extended'))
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
        fadeWrap: node.closest('.chip-scroll-wrap.in-card'),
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

  function measureStageRect() {
    const r = glCanvas.getBoundingClientRect();
    const docEl = document.documentElement;
    const width = r.width >= 2 ? r.width : (docEl?.clientWidth || window.innerWidth || 1);
    const height = r.height >= 2 ? r.height : (docEl?.clientHeight || window.innerHeight || 1);
    const left = r.width >= 2 ? r.left : 0;
    const top = r.height >= 2 ? r.top : 0;
    return {
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height
    };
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
    bindSharedUniforms(gl, U, isLightMode);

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
    const opaByEl = isAnimatingNow ? new Map() : null;
    const readOpacity = (el) => {
      if (opaByEl && opaByEl.has(el)) return opaByEl.get(el);
      const inlineOpa = el.style?.opacity;
      if (inlineOpa !== undefined && inlineOpa !== '') {
        const parsed = parseFloat(inlineOpa);
        if (Number.isFinite(parsed)) {
          if (opaByEl) opaByEl.set(el, parsed);
          return parsed;
        }
      }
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
          if (
            anc.classList.contains('sr-pending') ||
            anc.dataset?.morphVisible === 'false' ||
            anc.style?.visibility === 'hidden'
          ) {
            ancestorPending = true;
            break;
          }
          if (
            anc.classList.contains('sr-animating') ||
            (anc.style?.opacity !== undefined && anc.style.opacity !== '')
          ) {
            hasSrAnimating = true;
          }
        }
        if (ancestorPending) continue;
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

      if ((isAnimatingNow || hasSrAnimating) && (entry.trackSelfOpacity || entry.animAncestors.length > 0)) {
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
      if (entry.fadeWrap && entry.fadeWrap.isConnected) {
        const fwRect = clipRects.get(entry.fadeWrap) || entry.fadeWrap.getBoundingClientRect();
        const fL = entry.fadeWrap.classList.contains('has-overflow-left') ? 28 / vw : 0;
        const fR = entry.fadeWrap.classList.contains('has-overflow-right') ? 48 / vw : 0;
        gl.uniform4f(
          U.fadeX,
          (fwRect.left - sL) / vw,
          (fwRect.right - sL) / vw,
          fL,
          fR
        );
      } else {
        gl.uniform4f(U.fadeX, 0, 1, 0, 0);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    gl.disable(gl.SCISSOR_TEST);
  }

  function wake(durationMs = 0) {
    if (durationMs > 0) {
      activeUntil = Math.max(activeUntil, performance.now() + durationMs);
    }
    if (raf) return;
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    raf = 0;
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

  // Capture-phase scroll listener catches scrolling inside .workspace-main, .chip-scroll, and window
  // while ignoring modal dialogs (which sit above the WebGL layer) for lag-free modal scrolling.
  window.addEventListener('scroll', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(120);
  }, { capture: true, passive: true });
  window.addEventListener('resize', () => {
    bgDirty = true;
    wake(220);
  }, { passive: true });
  window.addEventListener('pointerdown', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(320);
  }, { passive: true });
  window.addEventListener('pointerup', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(500);
  }, { passive: true });
  window.addEventListener('transitionrun', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(500);
  }, { capture: true, passive: true });
  window.addEventListener('transitionstart', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(500);
  }, { capture: true, passive: true });
  window.addEventListener('transitionend', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(80);
  }, { capture: true, passive: true });
  window.addEventListener('animationstart', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(900);
  }, { capture: true, passive: true });
  window.addEventListener('animationend', (ev) => {
    if (isEventInsideModal(ev)) return;
    wake(80);
  }, { capture: true, passive: true });

  if (typeof ResizeObserver !== 'undefined') {
    const stageRo = new ResizeObserver(() => {
      bgDirty = true;
      surfacesDirty = true;
      wake(220);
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
    new MutationObserver((mutations) => {
      let hasChildList = false;
      for (let i = 0; i < mutations.length; i++) {
        if (mutations[i].type === 'childList') {
          hasChildList = true;
          break;
        }
      }
      if (hasChildList) {
        enhanceLiquidGlassSliders(appRoot);
      }
      surfacesDirty = true;
      wake(hasChildList ? 520 : 280);
    }).observe(appRoot, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'hidden']
    });
  }

  if (modalRootEl && typeof MutationObserver !== 'undefined') {
    new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i++) {
        if (mutations[i].type === 'childList') {
          enhanceLiquidGlassSliders(modalRootEl);
          break;
        }
      }
    }).observe(modalRootEl, {
      childList: true,
      subtree: true
    });
  }

  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => syncThemeFromDom()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });
  }

  // Initial draw + enhance any already-rendered sliders
  enhanceLiquidGlassSliders(appRoot);
  if (modalRootEl) {
    enhanceLiquidGlassSliders(modalRootEl);
  }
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
    syncNow() {
      if (!gl || !prog) return;
      const now = performance.now();
      renderFrame(now);
      if (raf && now >= activeUntil) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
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

export function syncLiquidGlassStageNow() {
  if (stageController && typeof stageController.syncNow === 'function') {
    stageController.syncNow();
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

  let dockWheelActive = false;
  let dockWheelSettling = false;
  let dockWheelTargetX = 5;
  let dockWheelSettleAt = 0;
  let dockWheelLastReducedAt = 0;
  let dockWheelReducedAccum = 0;

  let isLightMode = false;
  let scrollPhase = 0;
  let bgDirty = true;
  let texW = 0;
  let texH = 0;
  let raf = 0;
  let lastTs = performance.now();
  let onSelectCb = null;
  let boundScrollEl = null;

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

    const shiftX = Math.sin(scrollPhase * 0.012) * cw * 0.14;
    const g1 = bgCtx.createRadialGradient(
      cw * 0.42 + shiftX,
      ch * 0.5,
      4,
      cw * 0.42 + shiftX,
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
    const offset = ((scrollPhase * 0.22) % step + step) % step;
    for (let lx = offset; lx < cw; lx += step) {
      bgCtx.moveTo(lx, 0);
      bgCtx.lineTo(lx, ch);
    }
    bgCtx.moveTo(0, ch * 0.5);
    bgCtx.lineTo(cw, ch * 0.5);
    bgCtx.stroke();
  }

  function measureTabGeometry(snapIfUninit = false) {
    const dockW = dock.clientWidth;
    if (dockW < 20) return false;

    const btn = tabButtons[activeIdx];
    if (!btn || btn.offsetWidth < 4) return false;

    tx = btn.offsetLeft + 5;
    tw = btn.offsetWidth;

    tabButtons.forEach((t, idx) => {
      if (lensItems[idx]) {
        lensItems[idx].style.width = `${t.offsetWidth}px`;
      }
    });
    lensTrack.style.width = `${baseTrack.scrollWidth}px`;

    if (snapIfUninit && !initializedGeom) {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
      initializedGeom = true;
    }
    return true;
  }

  function applyBubbleDom(dt) {
    const dockH = dock.clientHeight || 64;
    const dockW = dock.clientWidth;
    if (dockW < 20) return false;

    const nowMs = performance.now();
    if (reduceMotion) {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
      dockWheelActive = false;
      dockWheelSettling = false;
    } else if (dockWheelActive && !dragging) {
      const avgStep = getDockAvgStep();
      const prevX = x;
      x = stepCriticallyDamped(x, dockWheelTargetX, dt, 17, avgStep * 4.8);
      vx = Math.max(-avgStep * 4.8, Math.min(avgStep * 4.8, (x - prevX) / Math.max(0.004, dt)));

      const nearest = findDockClosestIndex(x + w * 0.5);
      const nearestBtn = tabButtons[nearest];
      if (nearestBtn && nearestBtn.offsetWidth >= 4) {
        w = stepCriticallyDamped(w, nearestBtn.offsetWidth, dt, 18);
      }
      if (nearest !== activeIdx && tabs[nearest]) {
        activeIdx = nearest;
        tabButtons.forEach((btn, i) => {
          btn.setAttribute('aria-selected', i === activeIdx ? 'true' : 'false');
          btn.classList.toggle('is-active', i === activeIdx);
        });
        if (typeof onSelectCb === 'function') {
          onSelectCb(tabs[nearest].id);
        }
      }

      if (nowMs >= dockWheelSettleAt && Math.abs(dockWheelTargetX - x) < 1.2) {
        dockWheelActive = false;
        dockWheelSettling = true;
        measureTabGeometry(false);
      }
    } else if (dockWheelSettling && !dragging) {
      const avgStep = getDockAvgStep();
      const prevX = x;
      x = stepCriticallyDamped(x, tx, dt, 18, avgStep * 5.4);
      w = stepCriticallyDamped(w, tw, dt, 18);
      vx = Math.max(-avgStep * 5.4, Math.min(avgStep * 5.4, (x - prevX) / Math.max(0.004, dt)));
      vw = 0;
      if (Math.abs(tx - x) < 0.25 && Math.abs(tw - w) < 0.25) {
        x = tx;
        w = tw;
        vx = 0;
        dockWheelSettling = false;
      }
    } else if (dragging) {
      x = stepCriticallyDamped(x, tx, dt, 44);
      w = stepCriticallyDamped(w, tw, dt, 28);
      const bounds = getDockBounds();
      if (bounds) {
        x = Math.max(5, Math.min(dockW - w - 5, x));
      }
    } else {
      const ax = (tx - x) * CFG.stiffness - vx * CFG.damping;
      vx += ax * dt;
      x += vx * dt;
      const aw = (tw - w) * CFG.stiffness - vw * CFG.damping;
      vw += aw * dt;
      w += vw * dt;
    }

    const sg = reduceMotion
      ? 0
      : Math.min(Math.abs(vx) * 0.00038 * CFG.dragStretch, 0.28);
    const sxF = 1 + sg;
    const syF = 1 / Math.sqrt(sxF);
    const cw = Math.min(dockW - 10, w * sxF);
    const bx = Math.max(5, Math.min(dockW - cw - 5, x + (w - cw) * 0.5));
    const ch = (dockH - 10) * syF;
    const dy = (dockH - 10 - ch) * 0.5;

    bubble.style.width = `${cw.toFixed(1)}px`;
    bubble.style.height = `${ch.toFixed(1)}px`;
    bubble.style.transform = `translate3d(${bx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

    const br = bx - 5;
    baseTrack.style.setProperty('--bx0', `${Math.max(0, br - 4).toFixed(1)}px`);
    baseTrack.style.setProperty('--bx1', `${Math.max(0, br + 2).toFixed(1)}px`);
    baseTrack.style.setProperty('--bx2', `${Math.max(0, br + cw - 2).toFixed(1)}px`);
    baseTrack.style.setProperty('--bx3', `${Math.max(0, br + cw + 4).toFixed(1)}px`);

    const z = Math.min(1.18, 1 + (CFG.lensZoom - 1) * 0.44);
    lensTrack.style.transformOrigin = `${(br + cw * 0.5).toFixed(1)}px center`;
    lensTrack.style.transform = `translate3d(${(5 - bx).toFixed(1)}px, 0, 0) scale(${z.toFixed(3)})`;

    return (
      dragging ||
      dockWheelActive ||
      dockWheelSettling ||
      Math.abs(tx - x) > 0.12 ||
      Math.abs(vx) > 0.25 ||
      Math.abs(tw - w) > 0.12
    );
  }

  function renderWebGL() {
    if (!gl || !prog) return;
    const wrapRect = wrapper.getBoundingClientRect();
    if (wrapRect.width < 10 || wrapRect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, budget ? 1.25 : 1.75);
    const targetW = Math.max(1, Math.floor(wrapRect.width * dpr));
    const targetH = Math.max(1, Math.floor(wrapRect.height * dpr));
    if (glCanvas.width !== targetW || glCanvas.height !== targetH) {
      glCanvas.width = targetW;
      glCanvas.height = targetH;
      bgDirty = true;
    }
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);

    if (bgDirty) {
      drawDockBackdrop(wrapRect.width, wrapRect.height);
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
    bindSharedUniforms(gl, U, isLightMode);

    surfaces.forEach((surf) => {
      const r = surf.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const isBub = surf === bubble;
      const rx = (r.left - wrapRect.left) / wrapRect.width;
      const ry = (r.top - wrapRect.top) / wrapRect.height;
      const rw = r.width / wrapRect.width;
      const rh = r.height / wrapRect.height;
      gl.uniform4f(U.r, rx, ry, rw, rh);
      gl.uniform2f(U.sz, r.width, r.height);
      gl.uniform1f(U.tp, isBub ? 1 : 0);
      gl.uniform1f(U.zoom, isBub ? CFG.lensZoom : 1.0);
      gl.uniform1f(U.mr, isBub ? 0.42 : 0.22);
      gl.uniform1f(U.va, (isBub ? 0.14 : 0.85) * CFG.cardVeil);
      gl.uniform1f(U.radPx, -1.0);
      gl.uniform1f(U.am, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    });
  }

  function wake() {
    if (raf || !wrapper.isConnected) return;
    lastTs = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    raf = 0;
    if (!wrapper.isConnected) return;
    const dt = Math.min((now - lastTs) * 0.001, 0.05);
    lastTs = now;
    if (!initializedGeom) {
      measureTabGeometry(true);
    }
    const busy = applyBubbleDom(dt);
    renderWebGL();
    if (busy) {
      raf = requestAnimationFrame(tick);
    }
  }

  function selectByIndex(idx, emit = true) {
    const safeIdx = Math.max(0, Math.min(tabs.length - 1, idx));
    const changed = safeIdx !== activeIdx;
    activeIdx = safeIdx;
    tabButtons.forEach((btn, i) => {
      btn.setAttribute('aria-selected', i === activeIdx ? 'true' : 'false');
      btn.classList.toggle('is-active', i === activeIdx);
    });
    measureTabGeometry(false);
    wake();
    if (emit && changed && typeof onSelectCb === 'function') {
      onSelectCb(tabs[activeIdx].id);
    }
  }

  function getDockBounds() {
    const first = tabButtons[0];
    const last = tabButtons[tabButtons.length - 1];
    if (!first || !last || first.offsetWidth < 4 || last.offsetWidth < 4) return null;
    const minX = first.offsetLeft + 5;
    const maxX = last.offsetLeft + 5;
    return {
      minX,
      maxX,
      avgStep: Math.max(24, (maxX - minX) / Math.max(1, tabButtons.length - 1))
    };
  }

  function getDockAvgStep() {
    return getDockBounds()?.avgStep || 64;
  }

  function findDockClosestIndex(bubbleCenter) {
    let best = activeIdx;
    let bestDist = Infinity;
    tabButtons.forEach((btn, i) => {
      const center = btn.offsetLeft + btn.offsetWidth * 0.5 + 5;
      const dist = Math.abs(bubbleCenter - center);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    return best;
  }

  function cancelDockWheel() {
    dockWheelActive = false;
    dockWheelSettling = false;
    dockWheelReducedAccum = 0;
  }

  const isDockTrackpadWheel = createWheelInputClassifier();

  dock.addEventListener(
    'wheel',
    (e) => {
      if (dragging || e.defaultPrevented || e.ctrlKey) return;
      if (!initializedGeom && !measureTabGeometry(true)) return;
      const bounds = getDockBounds();
      if (!bounds) return;

      const isTrackpad = isDockTrackpadWheel(e);
      const normPx = resolveHorizontalContainerWheelDelta(e, isTrackpad);
      if (!normPx) return;

      const atEnd =
        activeIdx >= tabs.length - 1 &&
        x >= bounds.maxX - 1.2 &&
        (!dockWheelActive || dockWheelTargetX >= bounds.maxX - 0.5);
      const atStart =
        activeIdx <= 0 &&
        x <= bounds.minX + 1.2 &&
        (!dockWheelActive || dockWheelTargetX <= bounds.minX + 0.5);
      if ((normPx > 0 && atEnd) || (normPx < 0 && atStart)) {
        cancelDockWheel();
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const stepFrac = computeSliderWheelStepFraction(normPx, { stepPxRef: 64, maxEventFrac: 0.78 });
      if (!stepFrac) return;

      if (reduceMotion) {
        const now = performance.now();
        if ((dockWheelReducedAccum > 0 && stepFrac < 0) || (dockWheelReducedAccum < 0 && stepFrac > 0)) {
          dockWheelReducedAccum = 0;
        }
        dockWheelReducedAccum += stepFrac;
        if (Math.abs(dockWheelReducedAccum) < 0.38) return;
        if (now - dockWheelLastReducedAt < 180) {
          dockWheelReducedAccum = 0;
          return;
        }
        const dir = dockWheelReducedAccum > 0 ? 1 : -1;
        dockWheelReducedAccum = 0;
        dockWheelLastReducedAt = now;
        selectByIndex(activeIdx + dir, true);
        return;
      }

      if (!dockWheelActive) {
        dockWheelTargetX = x;
      }
      dockWheelSettling = false;
      dockWheelActive = true;
      const maxLead = bounds.avgStep * 0.95;
      const rawNext = dockWheelTargetX + stepFrac * bounds.avgStep;
      const leadClamped = Math.max(x - maxLead, Math.min(x + maxLead, rawNext));
      dockWheelTargetX = Math.max(bounds.minX, Math.min(bounds.maxX, leadClamped));
      dockWheelSettleAt = performance.now() + 120;
      wake();
    },
    { passive: false }
  );

  let dockPointerDown = false;
  let dockSuppressClickUntil = 0;

  dock.addEventListener(
    'click',
    (e) => {
      if (performance.now() < dockSuppressClickUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      cancelDockWheel();
      selectByIndex(idx, true);
    });
  });

  dock.addEventListener('dragstart', (e) => {
    e.preventDefault();
  });

  dock.addEventListener(
    'touchmove',
    (e) => {
      if ((dockPointerDown || dragging) && e.cancelable) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  dock.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!initializedGeom) {
      measureTabGeometry(true);
    }
    cancelDockWheel();
    dockSuppressClickUntil = 0;
    dockPointerDown = true;
    dragging = false;
    pointerMoved = false;
    activePointerId = e.pointerId;
    startClientX = lastClientX = e.clientX;
    const dockRect = dock.getBoundingClientRect();
    const localX = e.clientX - dockRect.left;
    if (localX >= x && localX <= x + w) {
      startBubbleX = x;
    } else {
      startBubbleX = Math.max(5, Math.min(Math.max(5, dock.clientWidth - w - 5), localX - w * 0.5));
    }
    wake();
  });

  const handleDockPointerMove = (e) => {
    if (!dockPointerDown || (activePointerId !== null && e.pointerId !== activePointerId)) return;
    const deltaTotal = e.clientX - startClientX;
    if (!pointerMoved) {
      if (Math.abs(deltaTotal) <= 6) return;
      pointerMoved = true;
      dragging = true;
      x = startBubbleX;
      try {
        dock.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic events
      }
    }
    tx = Math.max(5, Math.min(Math.max(5, dock.clientWidth - w - 5), startBubbleX + deltaTotal));
    vx = (e.clientX - lastClientX) * 45;
    lastClientX = e.clientX;
    if (reduceMotion) {
      x = tx;
    } else {
      x += (tx - x) * 0.82;
    }

    const nearest = findDockClosestIndex(tx + w * 0.5);
    const nearestBtn = tabButtons[nearest];
    if (nearestBtn && nearestBtn.offsetWidth >= 4) {
      tw = nearestBtn.offsetWidth;
    }
    if (nearest !== activeIdx && tabs[nearest]) {
      activeIdx = nearest;
      tabButtons.forEach((btn, i) => {
        btn.setAttribute('aria-selected', i === activeIdx ? 'true' : 'false');
        btn.classList.toggle('is-active', i === activeIdx);
      });
      if (typeof onSelectCb === 'function') {
        onSelectCb(tabs[nearest].id);
      }
    }
    wake();
  };

  const finishPointer = (e) => {
    if (!dockPointerDown) return;
    if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    const wasDrag = pointerMoved;
    const pid = activePointerId;
    dockPointerDown = false;
    dragging = false;
    pointerMoved = false;
    activePointerId = null;

    if (wasDrag) {
      dockSuppressClickUntil = performance.now() + 260;
      try {
        if (pid !== null && typeof dock.releasePointerCapture === 'function') {
          dock.releasePointerCapture(pid);
        }
      } catch {
        // Ignore
      }
      const best = findDockClosestIndex(tx + w * 0.5);
      if (best !== activeIdx) {
        selectByIndex(best, true);
      } else {
        measureTabGeometry(false);
        wake();
      }
    }
  };

  const handleDockPointerCancel = (e) => {
    if (!dockPointerDown) return;
    if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    dockPointerDown = false;
    dragging = false;
    pointerMoved = false;
    activePointerId = null;
    measureTabGeometry(false);
    wake();
  };

  window.addEventListener('pointermove', handleDockPointerMove, { passive: true });
  window.addEventListener('pointerup', finishPointer);
  window.addEventListener('pointercancel', handleDockPointerCancel);

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        cancelDockWheel();
        selectByIndex(idx, true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        cancelDockWheel();
        const next = (idx + 1) % tabs.length;
        tabButtons[next].focus();
        selectByIndex(next, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        cancelDockWheel();
        const prev = (idx - 1 + tabs.length) % tabs.length;
        tabButtons[prev].focus();
        selectByIndex(prev, true);
      }
    });
  });

  let lastObservedDockWidth = dock.clientWidth || 0;
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      bgDirty = true;
      const curDockWidth = dock.clientWidth || 0;
      const dockResized = Math.abs(curDockWidth - lastObservedDockWidth) >= 2;
      lastObservedDockWidth = curDockWidth;
      if (
        measureTabGeometry(false) &&
        dockResized &&
        !dragging &&
        !dockWheelActive &&
        !dockWheelSettling &&
        Math.abs(tx - x) <= 0.5
      ) {
        x = tx;
        w = tw;
      }
      wake();
    }).observe(dock);
  }

  window.addEventListener('resize', () => {
    bgDirty = true;
    measureTabGeometry(false);
    wake();
  });

  const handleScroll = () => {
    if (!boundScrollEl) return;
    scrollPhase = boundScrollEl.scrollTop || 0;
    bgDirty = true;
    wake();
  };

  function bindScrollContainer(scrollEl) {
    if (boundScrollEl === scrollEl) return;
    if (boundScrollEl) {
      boundScrollEl.removeEventListener('scroll', handleScroll);
    }
    boundScrollEl = scrollEl || null;
    if (boundScrollEl) {
      boundScrollEl.addEventListener('scroll', handleScroll, { passive: true });
      scrollPhase = boundScrollEl.scrollTop || 0;
      bgDirty = true;
    }
  }

  function sync({ activeTab, focusRunning, theme, onSelectTab, scrollContainer }) {
    onSelectCb = onSelectTab;

    const nextLight = resolveIsLightMode(theme);
    if (nextLight !== isLightMode) {
      isLightMode = nextLight;
      bgDirty = true;
    }
    wrapper.classList.toggle('is-light', isLightMode);
    wrapper.classList.toggle('is-dark', !isLightMode);

    const bDot = baseDots.get('focus');
    const lDot = lensDots.get('focus');
    if (bDot) bDot.hidden = !focusRunning;
    if (lDot) lDot.hidden = !focusRunning;

    const nextIdx = tabs.findIndex((t) => t.id === activeTab);
    if (nextIdx !== -1) {
      activeIdx = nextIdx;
      tabButtons.forEach((btn, i) => {
        btn.setAttribute('aria-selected', i === activeIdx ? 'true' : 'false');
        btn.classList.toggle('is-active', i === activeIdx);
      });
    }

    bindScrollContainer(scrollContainer);

    requestAnimationFrame(() => {
      if (!wrapper.isConnected) return;
      if (!dragging) {
        measureTabGeometry(!initializedGeom);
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
      if (activeSliderDrag.lastEvent === e) return;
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
  let dragTargetPos = x;
  let dragTargetSize = w;
  let hoverIdx = activeIdx;
  let suppressClickUntil = 0;
  let wheelSettling = false;
  let reducedWheelAccum = 0;
  let reducedWheelLastStepAt = 0;
  const isSliderTrackpadWheel = createWheelInputClassifier();

  function primaryClient(e) {
    return isVertical ? e.clientY : e.clientX;
  }

  function getButtonGeom(idx) {
    const btn = buttons[idx];
    if (!btn) return null;
    const start = isVertical ? btn.offsetTop : btn.offsetLeft;
    const size = isVertical ? btn.offsetHeight : btn.offsetWidth;
    if (size < 4) return null;
    return { start, size };
  }

  function getTrackBounds() {
    const first = getButtonGeom(0);
    const last = getButtonGeom(buttons.length - 1);
    if (!first || !last) return null;
    return {
      minPos: first.start,
      maxPos: last.start + last.size
    };
  }

  let cachedCrossPad = isVertical ? 5 : 4;
  let cachedCrossBase = isVertical ? 180 : 40;

  function syncLensLayout() {
    const bounds = getTrackBounds();
    if (!bounds) return false;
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
    } else {
      cachedCrossPad = firstBtn ? firstBtn.offsetTop : 4;
      cachedCrossBase = Math.max(
        28,
        firstBtn ? firstBtn.offsetHeight : (track.clientHeight || 48) - cachedCrossPad * 2
      );
      lensTrack.style.width = `${innerSpan.toFixed(2)}px`;
      lensTrack.style.height = `${cachedCrossBase.toFixed(2)}px`;
    }
    for (let i = 0; i < buttons.length; i++) {
      const g = getButtonGeom(i);
      if (!g) continue;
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
    return true;
  }

  function findClosestButtonIndex(centerPos) {
    let bestIdx = activeIdx;
    let bestDist = Infinity;
    for (let i = 0; i < buttons.length; i++) {
      const g = getButtonGeom(i);
      if (!g) continue;
      const dist = Math.abs(g.start + g.size * 0.5 - centerPos);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function setHoverHighlight(idx) {
    hoverIdx = idx;
    buttons.forEach((btn, i) => {
      btn.classList.toggle('is-drag-target', dragging && i === idx);
      btn.classList.toggle('is-drag-muted', dragging && i !== idx);
    });
  }

  function saveState(idxOverride) {
    const trackSize = isVertical ? track.clientHeight || 0 : track.clientWidth || 0;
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

  function applyThumbTransform() {
    const bounds = getTrackBounds();
    const speed = dragging ? Math.abs(dragVelocity) : Math.abs(vx);
    const stretchGain = reduceMotion
      ? 0
      : Math.min(speed * 0.00028 * CFG.dragStretch, 0.16);

    const maxSpan = bounds ? Math.max(24, bounds.maxPos - bounds.minPos) : Math.max(24, w);
    const minPos = bounds ? bounds.minPos : 4;
    const maxPos = bounds ? bounds.maxPos : minPos + maxSpan;

    if (isVertical) {
      const padX = cachedCrossPad;
      const baseW = cachedCrossBase;

      const syF = 1 + stretchGain * 0.72;
      const sxF = 1 / Math.sqrt(1 + stretchGain * 0.34);

      const ch = Math.min(maxSpan, Math.max(28, w * syF));
      const by = Math.max(minPos, Math.min(maxPos - ch, x + (w - ch) * 0.5));
      const cw = baseW * sxF;
      const dx = padX + (baseW - cw) * 0.5;

      thumb.style.width = `${cw.toFixed(2)}px`;
      thumb.style.height = `${ch.toFixed(2)}px`;
      thumb.style.transform = `translate3d(${dx.toFixed(2)}px, ${by.toFixed(2)}px, 0)`;

      // Vertical feathered mask coordinates so base rail items never double beneath the lens
      track.style.setProperty('--lg-lens-t0', `${(by - 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-t1', `${(by + 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-b1', `${(by + ch - 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-b0', `${(by + ch + 2).toFixed(2)}px`);

      // Pixel-lock cloned rail labels directly over the real buttons (compensate 1px border & squash)
      const localTop = by - minPos;
      const lensOffsetX = padX - dx - 1;
      const lensOffsetY = -localTop - 1;
      const zoomScale = reduceMotion ? 1 : dragging ? 1.032 : 1.018;
      lensTrack.style.transformOrigin = `22px ${(localTop + ch * 0.5).toFixed(2)}px`;
      lensTrack.style.transform = `translate3d(${lensOffsetX.toFixed(2)}px, ${lensOffsetY.toFixed(2)}px, 0) scale(${zoomScale.toFixed(3)})`;
    } else {
      const padY = cachedCrossPad;
      const baseH = cachedCrossBase;
      const sxF = 1 + stretchGain;
      const syF = 1 / Math.sqrt(sxF);

      const cw = Math.min(maxSpan, Math.max(24, w * sxF));
      const bx = Math.max(minPos, Math.min(maxPos - cw, x + (w - cw) * 0.5));
      const ch = baseH * syF;
      const by = padY + (baseH - ch) * 0.5;

      thumb.style.width = `${cw.toFixed(2)}px`;
      thumb.style.height = `${ch.toFixed(2)}px`;
      thumb.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0)`;

      // Update base-track feathered mask coordinates so base text never doubles beneath the lens
      track.style.setProperty('--lg-lens-l0', `${(bx - 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-l1', `${(bx + 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-r1', `${(bx + cw - 2).toFixed(2)}px`);
      track.style.setProperty('--lg-lens-r0', `${(bx + cw + 2).toFixed(2)}px`);

      // Pixel-lock cloned inner labels directly over the real buttons (compensate 1px border & squash)
      const localLeft = bx - minPos;
      const lensOffsetX = -localLeft - 1;
      const lensOffsetY = padY - by - 1;
      const zoomScale = reduceMotion
        ? 1
        : dragging
          ? Math.min(1.1, 1 + (CFG.lensZoom - 1) * 0.34)
          : Math.min(1.07, 1 + (CFG.lensZoom - 1) * 0.24);
      lensTrack.style.transformOrigin = `${(localLeft + cw * 0.5).toFixed(2)}px ${(baseH * 0.5).toFixed(2)}px`;
      lensTrack.style.transform = `translate3d(${lensOffsetX.toFixed(2)}px, ${lensOffsetY.toFixed(2)}px, 0) scale(${zoomScale.toFixed(3)})`;
    }
  }

  function measureTarget(useMemory = false) {
    const trackSize = isVertical ? track.clientHeight : track.clientWidth;
    if (trackSize < 20) return false;
    const g = getButtonGeom(activeIdx);
    if (!g) return false;

    syncLensLayout();
    tx = g.start;
    tw = g.size;

    if (!initialized) {
      const prev = useMemory ? sliderMemory.get(sliderId) : null;
      if (!reduceMotion && prev && Math.abs(prev.trackSize - trackSize) < 48) {
        x = prev.x;
        w = prev.w;
        vx = prev.vx * 0.65;
        vw = prev.vw * 0.65;
      } else {
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
      }
      initialized = true;
      track.classList.add('has-lens');
      thumb.classList.add('is-ready');
      applyThumbTransform();
      saveState(activeIdx);
    }
    return true;
  }

  function getUnlockedSliderRange() {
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
    return {
      firstIdx,
      lastIdx,
      minPos: firstG.start,
      maxPos: lastG.start,
      avgStep: Math.max(24, (lastG.start - firstG.start) / Math.max(1, lastIdx - firstIdx))
    };
  }

  function clearWheelState() {
    sliderWheelMemory.delete(sliderId);
    wheelSettling = false;
    reducedWheelAccum = 0;
  }

  function tick(now) {
    raf = 0;
    if (!track.isConnected) return;

    const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
    lastTs = now;

    const wheelMem = sliderWheelMemory.get(sliderId);

    if (dragging) {
      if (reduceMotion) {
        x = dragTargetPos;
        w = dragTargetSize;
      } else {
        const bounds = getTrackBounds();
        x = stepCriticallyDamped(x, dragTargetPos, dt, 44);
        w = stepCriticallyDamped(w, dragTargetSize, dt, 28);
        if (bounds) {
          x = Math.max(bounds.minPos, Math.min(bounds.maxPos - w, x));
        }
      }
      dragVelocity *= 0.78;
    } else if (wheelMem && wheelMem.active) {
      if (reduceMotion) {
        clearWheelState();
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
      } else {
        const range = getUnlockedSliderRange();
        const avgStep = range ? range.avgStep : 48;
        const prevX = x;
        const clampedTarget = range
          ? Math.max(range.minPos, Math.min(range.maxPos, wheelMem.targetPos))
          : wheelMem.targetPos;
        wheelMem.targetPos = clampedTarget;

        x = stepCriticallyDamped(x, clampedTarget, dt, 17, avgStep * 4.8);
        vx = Math.max(-avgStep * 4.8, Math.min(avgStep * 4.8, (x - prevX) / dt));
        vw = 0;

        const nearest = findClosestButtonIndex(x + w * 0.5);
        const nearestGeom = getButtonGeom(nearest);
        if (nearestGeom) {
          w = stepCriticallyDamped(w, nearestGeom.size, dt, 18);
        }

        if (nearest !== wheelMem.lastTriggeredIdx) {
          const targetBtn = buttons[nearest];
          const isLocked = Boolean(targetBtn && targetBtn.dataset.locked === '1');
          if (targetBtn && !isLocked) {
            wheelMem.lastTriggeredIdx = nearest;
            activeIdx = nearest;
            tx = nearestGeom ? nearestGeom.start : tx;
            tw = nearestGeom ? nearestGeom.size : tw;
            saveState(nearest);
            targetBtn.click();
          }
        }

        if (now >= wheelMem.settleAt && Math.abs(clampedTarget - x) < 1.2) {
          const snappedIdx = findClosestButtonIndex(x + w * 0.5);
          const snappedBtn = buttons[snappedIdx];
          const isLocked = Boolean(snappedBtn && snappedBtn.dataset.locked === '1');
          const settleIdx = isLocked ? activeIdx : snappedIdx;
          const g = getButtonGeom(settleIdx);
          if (g) {
            tx = g.start;
            tw = g.size;
          }
          sliderWheelMemory.delete(sliderId);
          wheelSettling = true;
          if (settleIdx !== activeIdx && snappedBtn && !isLocked) {
            activeIdx = settleIdx;
            saveState(settleIdx);
            snappedBtn.click();
          }
        }
      }
    } else if (wheelSettling) {
      if (reduceMotion) {
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
        wheelSettling = false;
      } else {
        const range = getUnlockedSliderRange();
        const avgStep = range ? range.avgStep : 48;
        const prevX = x;
        x = stepCriticallyDamped(x, tx, dt, 18, avgStep * 5.4);
        w = stepCriticallyDamped(w, tw, dt, 18);
        vx = Math.max(-avgStep * 5.4, Math.min(avgStep * 5.4, (x - prevX) / dt));
        vw = 0;
        if (Math.abs(tx - x) < 0.25 && Math.abs(tw - w) < 0.25) {
          x = tx;
          w = tw;
          vx = 0;
          wheelSettling = false;
        }
      }
    } else {
      if (reduceMotion) {
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
      } else {
        // Horizontal segmented controls use a crisp near-critically-damped glide (~210ms, no wobble);
        // vertical desktop rail keeps its responsive optical spring.
        const stiffness = isVertical ? CFG.stiffness : 420;
        const damping = isVertical ? CFG.damping : 39;
        const ax = (tx - x) * stiffness - vx * damping;
        vx += ax * dt;
        x += vx * dt;
        const aw = (tw - w) * stiffness - vw * damping;
        vw += aw * dt;
        w += vw * dt;
      }
    }

    applyThumbTransform();
    saveState(dragging ? hoverIdx : activeIdx);

    const activeWheelAfter = sliderWheelMemory.get(sliderId);
    const moving =
      dragging ||
      Boolean(activeWheelAfter && activeWheelAfter.active) ||
      wheelSettling ||
      Math.abs(tx - x) > 0.25 ||
      Math.abs(tw - w) > 0.25 ||
      Math.abs(vx) > 0.8 ||
      Math.abs(vw) > 0.8;

    if (moving) {
      raf = requestAnimationFrame(tick);
    } else {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
      applyThumbTransform();
      saveState(activeIdx);
    }
  }

  function startLoop() {
    if (raf) return;
    lastTs = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function handleSliderWheel(e) {
    if (!track.isConnected || track.dataset.lgDisabled === '1') return false;
    if (e.defaultPrevented || e.ctrlKey) return false;
    if (dragging) {
      if (!isVertical && (Math.abs(e.deltaX) > 0 || Math.abs(e.deltaY) > 0)) {
        e.preventDefault();
        e.stopPropagation();
        return true;
      }
      return false;
    }
    if (!initialized && !measureTarget(false)) return false;

    const range = getUnlockedSliderRange();
    if (!range) return false;

    const isTrackpad = isSliderTrackpadWheel(e);
    const normPx = isVertical
      ? normalizeWheelDelta(e, 'y')
      : resolveHorizontalContainerWheelDelta(e, isTrackpad);
    if (!normPx) return false;

    const existing = sliderWheelMemory.get(sliderId);
    const atEnd =
      activeIdx >= range.lastIdx &&
      x >= range.maxPos - 1.2 &&
      (!existing?.active || existing.targetPos >= range.maxPos - 0.5);
    const atStart =
      activeIdx <= range.firstIdx &&
      x <= range.minPos + 1.2 &&
      (!existing?.active || existing.targetPos <= range.minPos + 0.5);

    if ((normPx > 0 && atEnd) || (normPx < 0 && atStart)) {
      clearWheelState();
      // Keep horizontal sliders from leaking scroll into the vertical page/screen underneath
      if (!isVertical) {
        e.preventDefault();
        e.stopPropagation();
        return true;
      }
      return false;
    }

    e.preventDefault();
    e.stopPropagation();

    const stepFrac = computeSliderWheelStepFraction(normPx, { stepPxRef: 64, maxEventFrac: 0.78 });
    if (!stepFrac) return true;

    if (reduceMotion) {
      const now = performance.now();
      if ((reducedWheelAccum > 0 && stepFrac < 0) || (reducedWheelAccum < 0 && stepFrac > 0)) {
        reducedWheelAccum = 0;
      }
      reducedWheelAccum += stepFrac;
      if (Math.abs(reducedWheelAccum) < 0.38) return true;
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
        buttons[nextIdx].click();
      }
      return true;
    }

    let mem = existing;
    if (!mem || !mem.active) {
      mem = {
        active: true,
        targetPos: x,
        settleAt: 0,
        lastTriggeredIdx: activeIdx
      };
      sliderWheelMemory.set(sliderId, mem);
    }

    wheelSettling = false;
    track.classList.remove('is-inactive');

    // Proportional capped glide with bounded lead so one scroll never jumps to start/end
    const maxLead = range.avgStep * 0.95;
    const rawNext = mem.targetPos + stepFrac * range.avgStep;
    const leadClamped = Math.max(x - maxLead, Math.min(x + maxLead, rawNext));
    mem.targetPos = Math.max(range.minPos, Math.min(range.maxPos, leadClamped));
    mem.settleAt = performance.now() + 120;

    startLoop();
    return true;
  }

  track._lgHandleWheel = handleSliderWheel;
  track.addEventListener('wheel', handleSliderWheel, { passive: false });

  // Capture-phase click filter prevents a drag-release from triggering the wrong segment
  track.addEventListener(
    'click',
    (e) => {
      if (performance.now() < suppressClickUntil && e.isTrusted) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (e.isTrusted) {
        clearWheelState();
      }
    },
    true
  );

  // Sync activeIdx immediately after native button clicks (even without MutationObserver)
  track.addEventListener('click', () => {
    if (dragging) return;
    const nextIdx = resolveActiveIdx();
    if (nextIdx !== activeIdx) {
      activeIdx = nextIdx;
      const g = getButtonGeom(activeIdx);
      if (g) {
        tx = g.start;
        tw = g.size;
        startLoop();
      }
    }
  });

  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (track.dataset.lgDisabled === '1') return;
    if (!initialized && !measureTarget(false)) return;
    clearWheelState();
    suppressClickUntil = 0;

    // Refresh activeIdx from DOM in case a button click updated classes synchronously
    const domIdx = resolveActiveIdx();
    if (domIdx !== activeIdx) {
      activeIdx = domIdx;
      const dg = getButtonGeom(activeIdx);
      if (dg) {
        tx = dg.start;
        tw = dg.size;
      }
    }

    pointerDown = true;
    dragging = false;
    pointerId = e.pointerId;
    startClientX = e.clientX;
    startClientY = e.clientY;
    startClientPos = primaryClient(e);
    lastClientPos = startClientPos;
    dragVelocity = 0;

    // If user starts pressing away from the current thumb, anchor drag around press point
    const trackRect = track.getBoundingClientRect();
    const localPos = isVertical ? e.clientY - trackRect.top : e.clientX - trackRect.left;
    if (localPos >= x && localPos <= x + w) {
      startThumbPos = x;
    } else {
      const bounds = getTrackBounds();
      const targetCenter = localPos - w * 0.5;
      startThumbPos = bounds
        ? Math.max(bounds.minPos, Math.min(bounds.maxPos - w, targetCenter))
        : x;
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
    dragVelocity = dragVelocity * 0.4 + frameDelta * 56 * 0.6;
    if (activeSliderDrag && activeSliderDrag.sliderId === sliderId) {
      activeSliderDrag.lastClientPos = lastClientPos;
      activeSliderDrag.dragVelocity = dragVelocity;
      activeSliderDrag.lastEvent = e;
    }

    const nextPos = Math.max(bounds.minPos, Math.min(bounds.maxPos - w, startThumbPos + deltaPos));
    const nearest = findClosestButtonIndex(nextPos + w * 0.5);
    const nearestGeom = getButtonGeom(nearest);
    dragTargetSize = nearestGeom ? nearestGeom.size : w;
    dragTargetPos = Math.max(bounds.minPos, Math.min(bounds.maxPos - dragTargetSize, nextPos));
    if (reduceMotion) {
      x = dragTargetPos;
      w = dragTargetSize;
    } else {
      // Responsive direct blend on move + smooth rAF follow in tick()
      x += (dragTargetPos - x) * 0.68;
      w += (dragTargetSize - w) * 0.35;
      x = Math.max(bounds.minPos, Math.min(bounds.maxPos - w, x));
    }

    setHoverHighlight(nearest);
    applyThumbTransform();
    saveState(nearest);

    // Switch tab/page/segment immediately during the drag as the pill passes each segment
    if (
      activeSliderDrag &&
      activeSliderDrag.sliderId === sliderId &&
      nearest !== activeSliderDrag.lastTriggeredIdx
    ) {
      const targetBtn = buttons[nearest];
      const isLocked = Boolean(targetBtn && targetBtn.dataset.locked === '1');
      if (targetBtn && !isLocked) {
        activeSliderDrag.lastTriggeredIdx = nearest;
        activeIdx = nearest;
        if (nearestGeom) {
          tx = nearestGeom.start;
          tw = nearestGeom.size;
        }
        saveState(nearest);
        targetBtn.click();
      }
    }

    startLoop();
  }

  track.addEventListener('pointermove', (e) => {
    if (!pointerDown || e.pointerId !== pointerId) return;
    const dx = e.clientX - startClientX;
    const dy = e.clientY - startClientY;

    if (!dragging) {
      const primaryDelta = isVertical ? dy : dx;
      const crossDelta = isVertical ? dx : dy;
      // Allow perpendicular scrolling if gesture is mostly perpendicular
      if (Math.abs(crossDelta) > 10 && Math.abs(crossDelta) > Math.abs(primaryDelta) * 1.2) {
        pointerDown = false;
        pointerId = null;
        return;
      }
      if (Math.abs(primaryDelta) < 5) return;

      const wasInactive = track.classList.contains('is-inactive');
      dragging = true;
      try {
        track.setPointerCapture(pointerId);
      } catch {
        // Ignore synthetic capture failures
      }
      track.classList.remove('is-inactive');
      track.classList.add('is-dragging');
      vx = 0;
      vw = 0;
      x = startThumbPos;
      dragTargetPos = startThumbPos;
      dragTargetSize = w;
      ensureGlobalSliderDragListeners();
      activeSliderDrag = {
        sliderId,
        pointerId,
        startClientPos,
        startThumbPos,
        lastClientPos,
        dragVelocity: 0,
        lastTriggeredIdx: wasInactive ? -1 : activeIdx,
        lastEvent: e,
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
    const pid = pointerId;

    pointerDown = false;
    dragging = false;
    pointerId = null;
    track.classList.remove('is-dragging');

    try {
      if (wasDragging && pid !== null && typeof track.releasePointerCapture === 'function') {
        track.releasePointerCapture(pid);
      }
    } catch {
      // Ignore
    }

    buttons.forEach((btn) => {
      btn.classList.remove('is-drag-target', 'is-drag-muted');
    });

    if (!wasDragging) return;

    // Prevent browser from dispatching a stray trusted click on whichever button pointerup landed on
    suppressClickUntil = performance.now() + 260;

    if (cancelled) {
      const g = getButtonGeom(activeIdx);
      if (g) {
        tx = g.start;
        tw = g.size;
      }
      startLoop();
      return;
    }

    const snappedIdx = findClosestButtonIndex(dragTargetPos + dragTargetSize * 0.5);
    const snappedBtn = buttons[snappedIdx];
    const isLockedTarget = Boolean(snappedBtn && snappedBtn.dataset.locked === '1');
    const settleIdx = isLockedTarget ? activeIdx : snappedIdx;
    const g = getButtonGeom(settleIdx);
    if (g) {
      tx = g.start;
      tw = g.size;
    }
    vx = dragVelocity * 0.32;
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
    if (e.pointerId === pointerId && !dragging) {
      pointerDown = false;
      pointerId = null;
    }
  });
  track.addEventListener('pointercancel', (e) => {
    if (e.pointerId === pointerId && !dragging) {
      pointerDown = false;
      pointerId = null;
    }
  });

  // Keyboard arrow sliding support
  track.addEventListener('keydown', (e) => {
    const nextKey = isVertical ? 'ArrowDown' : 'ArrowRight';
    const prevKey = isVertical ? 'ArrowUp' : 'ArrowLeft';
    if (e.key !== nextKey && e.key !== prevKey && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    e.preventDefault();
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

  // Keep thumb smoothly synced when a slider updates active classes/aria-selected in place
  let attrObserver = null;
  function syncActiveFromDom() {
    if (!track.isConnected || dragging) return;
    const nextIdx = resolveActiveIdx();
    if (nextIdx === activeIdx) return;
    activeIdx = nextIdx;
    if (sliderWheelMemory.get(sliderId)?.active) {
      return;
    }
    syncLensLayout();
    const g = getButtonGeom(activeIdx);
    if (g) {
      tx = g.start;
      tw = g.size;
      if (!initialized) {
        measureTarget(false);
      }
      startLoop();
    }
  }

  if (typeof MutationObserver !== 'undefined') {
    attrObserver = new MutationObserver(() => {
      if (!track.isConnected) {
        attrObserver.disconnect();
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

  // Re-measure cleanly on genuine viewport/layout resizes without killing active spring glides
  let lastObservedTrackSize = isVertical ? track.clientHeight || 0 : track.clientWidth || 0;
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (!track.isConnected) {
        ro.disconnect();
        if (attrObserver) attrObserver.disconnect();
        return;
      }
      if (!dragging && !sliderWheelMemory.get(sliderId)?.active && !wheelSettling) {
        const curTrackSize = isVertical ? track.clientHeight || 0 : track.clientWidth || 0;
        const sizeChanged = Math.abs(curTrackSize - lastObservedTrackSize) >= 2;
        lastObservedTrackSize = curTrackSize;
        syncLensLayout();
        const g = getButtonGeom(activeIdx);
        if (g) {
          tx = g.start;
          tw = g.size;
          if (!initialized) {
            measureTarget(true);
            startLoop();
          } else if (sizeChanged && !raf && Math.abs(tx - x) <= 0.5 && Math.abs(tw - w) <= 0.5) {
            x = tx;
            w = tw;
            applyThumbTransform();
            saveState(activeIdx);
          } else if (Math.abs(tx - x) > 0.5 || Math.abs(tw - w) > 0.5) {
            startLoop();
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
      dragTargetPos = x;
      dragTargetSize = w;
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
    if (sliderWheelMemory.get(sliderId)?.active) {
      syncLensLayout();
      applyThumbTransform();
      startLoop();
      return;
    }
    syncLensLayout();
    const nextIdx = resolveActiveIdx();
    activeIdx = nextIdx;
    const g = getButtonGeom(activeIdx);
    if (g) {
      tx = g.start;
      tw = g.size;
      if (!initialized) {
        measureTarget(true);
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
      dragTargetPos = x;
      dragTargetSize = w;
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
