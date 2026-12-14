import { el, icon } from './dom.js?v=84';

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
uniform float ior,thk,bev,dsp,frs,cst,zoom,td,spc,fres,lm,lightM,eb,mr,va,tp,radPx,am;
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
  float a=sz.x/max(sz.y,1.);
  vec2 p=(v-.5)*vec2(a,1.),h=vec2(a*.5,.5);
  float maxRd=min(.46,a*.46);
  float rd=radPx>=0.?min(maxRd,radPx/max(sz.y,1.)):maxRd;
  float isD=(tp>.5&&tp<1.5)?1.:0.;
  float ins=isD>.5?mix(.01,.03,clamp(lm*.45,0.,1.)):.01;
  vec2 hb=h-ins;
  float d=sd(p,hb,rd);
  float al=1.-smoothstep(-.009,.009,d);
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
  'tint', 'accent', 'ld', 'tp', 'radPx', 'am'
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
  '.feature-card',
  '.focus-hero-card',
  '.focus-stat-cell',
  '.ai-promo-card',
  '.admin-presence-card',
  '.course-visibility-row',
  '.empty-state',
  '.info-callout',
  '.hero-preview-window',
  '.desktop-rail',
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
  '.fab-extended',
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
    cl.contains('fab-extended') ||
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
  if (cl.contains('segmented-control') || cl.contains('admin-seg-tabs') || cl.contains('day-strip')) {
    return { tp: 0, zoom: 1.0, mr: 0.24, va: 0.85 * CFG.cardVeil, am: 0.0, radPx };
  }
  if (cl.contains('desktop-rail')) {
    return { tp: 0, zoom: 1.0, mr: 0.14, va: 1.35 * CFG.cardVeil, am: 0.0, radPx: 0 };
  }
  if (cl.contains('input')) {
    return { tp: 0, zoom: 1.0, mr: 0.22, va: 1.15 * CFG.cardVeil, am: 0.0, radPx };
  }
  if (cl.contains('card-subtle') || cl.contains('focus-stat-cell') || cl.contains('info-callout')) {
    return { tp: 0, zoom: 1.0, mr: 0.2, va: 0.8 * CFG.cardVeil, am: 0.0, radPx };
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
    return { notifyLayout() {}, setTheme() {} };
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
  const metaCache = new WeakMap();
  let texW = 0;
  let texH = 0;
  let raf = 0;
  let activeUntil = 0;

  function refreshSurfaceList() {
    surfacesDirty = false;
    if (!appRoot) {
      cachedSurfaces = [];
      return;
    }
    const found = appRoot.querySelectorAll(GLASS_SURFACE_SELECTOR);
    const list = [];
    for (let i = 0; i < found.length; i++) {
      const node = found[i];
      if (
        node.closest('.mobile-bottom-nav-wrap') ||
        node.closest('.gemini-overlay') ||
        node.closest('.pulse-card') ||
        node.closest('.hero-card')
      ) {
        continue;
      }
      if (node.classList.contains('pulse-card') || node.classList.contains('hero-card')) {
        continue;
      }
      list.push(node);
    }
    cachedSurfaces = list;
  }

  function resizeAndDrawBg() {
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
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

  function renderFrame() {
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;

    resizeAndDrawBg();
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
    const clipInfoCache = new Map();

    const getAncestorClipInfo = (el) => {
      if (clipInfoCache.has(el)) return clipInfoCache.get(el);
      const cs = window.getComputedStyle(el);
      const ox = cs.overflowX;
      const oy = cs.overflowY;
      const clipX = ox === 'hidden' || ox === 'auto' || ox === 'scroll' || ox === 'clip';
      const clipY = oy === 'hidden' || oy === 'auto' || oy === 'scroll' || oy === 'clip';
      const info = clipX || clipY ? { clipX, clipY, rect: el.getBoundingClientRect() } : null;
      clipInfoCache.set(el, info);
      return info;
    };

    gl.enable(gl.SCISSOR_TEST);

    for (let i = 0; i < cachedSurfaces.length; i++) {
      const node = cachedSurfaces[i];
      if (!node.isConnected) continue;
      const r = node.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;

      let clipL = 0;
      let clipT = 0;
      let clipR = vw;
      let clipB = vh;
      let p = node.parentElement;
      while (p && p !== document.body && p !== document.documentElement) {
        const info = getAncestorClipInfo(p);
        if (info) {
          if (info.clipX) {
            if (info.rect.left > clipL) clipL = info.rect.left;
            if (info.rect.right < clipR) clipR = info.rect.right;
          }
          if (info.clipY) {
            if (info.rect.top > clipT) clipT = info.rect.top;
            if (info.rect.bottom < clipB) clipB = info.rect.bottom;
          }
        }
        p = p.parentElement;
      }

      const visL = Math.max(r.left, clipL);
      const visR = Math.min(r.right, clipR);
      const visT = Math.max(r.top, clipT);
      const visB = Math.min(r.bottom, clipB);
      if (visR - visL < 1 || visB - visT < 1) {
        continue;
      }

      const scX = Math.max(0, Math.floor(clipL * scaleX));
      const scY = Math.max(0, Math.floor((vh - clipB) * scaleY));
      const scR = Math.min(glCanvas.width, Math.ceil(clipR * scaleX));
      const scTop = Math.min(glCanvas.height, Math.ceil((vh - clipT) * scaleY));
      const scW = scR - scX;
      const scH = scTop - scY;
      if (scW <= 0 || scH <= 0) {
        continue;
      }

      const clsKey = node.className || '';
      let cached = metaCache.get(node);
      if (!cached || cached.clsKey !== clsKey) {
        cached = { clsKey, meta: classifySurface(node) };
        metaCache.set(node, cached);
      }
      const meta = cached.meta;

      gl.scissor(scX, scY, scW, scH);
      gl.uniform4f(U.r, r.left / vw, r.top / vh, r.width / vw, r.height / vh);
      gl.uniform2f(U.sz, r.width, r.height);
      gl.uniform1f(U.tp, meta.tp);
      gl.uniform1f(U.zoom, meta.zoom);
      gl.uniform1f(U.mr, meta.mr);
      gl.uniform1f(U.va, meta.va);
      gl.uniform1f(U.radPx, meta.radPx);
      gl.uniform1f(U.am, meta.am);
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
    renderFrame();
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

  // Capture-phase scroll listener catches scrolling inside .workspace-main and window
  window.addEventListener('scroll', () => wake(120), { capture: true, passive: true });
  window.addEventListener('resize', () => {
    bgDirty = true;
    wake(220);
  });
  window.addEventListener('pointerdown', () => wake(280), { passive: true });
  window.addEventListener('pointerup', () => wake(280), { passive: true });
  window.addEventListener('transitionrun', () => wake(320), { capture: true, passive: true });

  if (appRoot && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => {
      enhanceLiquidGlassSliders(appRoot);
      surfacesDirty = true;
      wake(260);
    }).observe(appRoot, { childList: true, subtree: true });
  }

  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => syncThemeFromDom()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });
  }

  // Initial draw + enhance any already-rendered sliders
  enhanceLiquidGlassSliders(appRoot);
  syncThemeFromDom();

  return {
    notifyLayout() {
      enhanceLiquidGlassSliders(appRoot);
      surfacesDirty = true;
      wake(340);
    },
    wake(durationMs = 160) {
      wake(durationMs);
    },
    setTheme(theme) {
      syncThemeFromDom(theme);
    },
    forceRepaint() {
      bgDirty = true;
      surfacesDirty = true;
      wake(340);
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
    stageController.setTheme(isLight ? 'light' : 'dark');
    stageController.forceRepaint();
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

    if (reduceMotion) {
      x = tx;
      w = tw;
      vx = 0;
      vw = 0;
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

  dock.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragging = true;
    pointerMoved = false;
    activePointerId = e.pointerId;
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
    if (Math.abs(deltaTotal) > 6) {
      pointerMoved = true;
    }
    if (!pointerMoved) return;
    tx = Math.max(5, Math.min(dock.clientWidth - w - 5, startBubbleX + deltaTotal));
    vx = (e.clientX - lastClientX) * 45;
    lastClientX = e.clientX;

    // Live-switch tabs as soon as the sliding glass lens crosses into the next slot
    const bubbleCenter = tx + w * 0.5;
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
    if (best !== activeIdx && tabs[best]) {
      activeIdx = best;
      tabButtons.forEach((btn, i) => {
        btn.setAttribute('aria-selected', i === activeIdx ? 'true' : 'false');
        btn.classList.toggle('is-active', i === activeIdx);
      });
      if (typeof onSelectCb === 'function') {
        onSelectCb(tabs[best].id);
      }
    }

    wake();
  });

  const finishPointer = (e) => {
    if (!dragging) return;
    if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
      return;
    }
    dragging = false;
    activePointerId = null;

    const dockRect = dock.getBoundingClientRect();
    const relX = pointerMoved ? tx + w * 0.5 : e.clientX - dockRect.left;
    let best = activeIdx;
    let bestDist = Infinity;
    tabButtons.forEach((btn, i) => {
      const center = btn.offsetLeft + btn.offsetWidth * 0.5 + 5;
      const dist = Math.abs(relX - center);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    if (!pointerMoved || best !== activeIdx) {
      selectByIndex(best, true);
    } else {
      measureTabGeometry(false);
      wake();
    }
  };

  dock.addEventListener('pointerup', finishPointer);
  dock.addEventListener('pointercancel', () => {
    if (!dragging) return;
    dragging = false;
    activePointerId = null;
    measureTabGeometry(false);
    wake();
  });

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectByIndex(idx, true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = (idx + 1) % tabs.length;
        tabButtons[next].focus();
        selectByIndex(next, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = (idx - 1 + tabs.length) % tabs.length;
        tabButtons[prev].focus();
        selectByIndex(prev, true);
      }
    });
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => {
      bgDirty = true;
      if (measureTabGeometry(false) && !dragging) {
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
  if (!track || track.dataset.lgSliderBound === '1') return;
  const sliderId = track.dataset.lgSliderId;
  if (!sliderId) return;

  const buttons = Array.from(track.querySelectorAll(':scope > button'));
  if (buttons.length < 2) return;

  track.dataset.lgSliderBound = '1';
  track.classList.add('lg-slider-ready');

  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isDayStrip = track.classList.contains('day-strip');

  // Build magnifying lens viewport inside the sliding glass thumb (matching bottom nav dock)
  const lensTrack = document.createElement('div');
  lensTrack.className = 'lg-seg-lens-track';
  const lensItems = buttons.map((btn) => {
    const item = document.createElement('div');
    item.className = isDayStrip ? 'lg-seg-lens-item is-day' : 'lg-seg-lens-item';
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
  thumb.dataset.lgSurface = '1';
  thumb.dataset.lgZoom = String(CFG.lensZoom);
  thumb.dataset.lgRim = '0.46';
  thumb.dataset.lgVeil = '0.12';
  thumb.dataset.lgAccent = '0.08';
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

  let x = 4;
  let w = 60;
  let tx = 4;
  let tw = 60;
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
  let startThumbX = 0;
  let lastClientX = 0;
  let dragVelocity = 0;
  let hoverIdx = activeIdx;
  let suppressClickUntil = 0;

  function getButtonGeom(idx) {
    const btn = buttons[idx];
    if (!btn) return null;
    const left = btn.offsetLeft;
    const width = btn.offsetWidth;
    if (width < 4) return null;
    return { left, width };
  }

  function getTrackBounds() {
    const first = getButtonGeom(0);
    const last = getButtonGeom(buttons.length - 1);
    if (!first || !last) return null;
    return {
      minX: first.left,
      maxX: last.left + last.width
    };
  }

  function syncLensLayout() {
    const bounds = getTrackBounds();
    if (!bounds) return false;
    const innerSpan = Math.max(20, bounds.maxX - bounds.minX);
    lensTrack.style.width = `${innerSpan.toFixed(2)}px`;
    for (let i = 0; i < buttons.length; i++) {
      const g = getButtonGeom(i);
      if (!g) continue;
      buttons[i].style.setProperty('--btn-l', `${g.left.toFixed(2)}px`);
      const li = lensItems[i];
      if (li) {
        li.style.left = `${(g.left - bounds.minX).toFixed(2)}px`;
        li.style.width = `${g.width.toFixed(2)}px`;
      }
    }
    return true;
  }

  function findClosestButtonIndex(centerX) {
    let bestIdx = activeIdx;
    let bestDist = Infinity;
    for (let i = 0; i < buttons.length; i++) {
      const g = getButtonGeom(i);
      if (!g) continue;
      const dist = Math.abs(g.left + g.width * 0.5 - centerX);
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
    const trackW = track.clientWidth || 0;
    if (trackW < 10) return;
    sliderMemory.set(sliderId, {
      x,
      w,
      vx,
      vw,
      idx: idxOverride !== undefined ? idxOverride : activeIdx,
      trackW
    });
  }

  function applyThumbTransform() {
    const bounds = getTrackBounds();
    const trackH = track.clientHeight || 48;
    const baseH = Math.max(28, trackH - 8);
    const speed = dragging ? Math.abs(dragVelocity) : Math.abs(vx);
    const stretchGain = reduceMotion
      ? 0
      : Math.min(speed * 0.00032 * CFG.dragStretch, 0.22);
    const sxF = 1 + stretchGain;
    const syF = 1 / Math.sqrt(sxF);

    const maxSpan = bounds ? Math.max(24, bounds.maxX - bounds.minX) : Math.max(24, w);
    const minX = bounds ? bounds.minX : 4;
    const maxX = bounds ? bounds.maxX : minX + maxSpan;

    const cw = Math.min(maxSpan, Math.max(24, w * sxF));
    const bx = Math.max(minX, Math.min(maxX - cw, x + (w - cw) * 0.5));
    const ch = baseH * syF;
    const dy = (baseH - ch) * 0.5;

    thumb.style.width = `${cw.toFixed(2)}px`;
    thumb.style.height = `${ch.toFixed(2)}px`;
    thumb.style.transform = `translate3d(${bx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;

    // Update base-track feathered mask coordinates so base text never doubles beneath the lens
    track.style.setProperty('--lg-lens-l0', `${(bx - 3).toFixed(2)}px`);
    track.style.setProperty('--lg-lens-l1', `${(bx + 2).toFixed(2)}px`);
    track.style.setProperty('--lg-lens-r1', `${(bx + cw - 2).toFixed(2)}px`);
    track.style.setProperty('--lg-lens-r0', `${(bx + cw + 3).toFixed(2)}px`);

    // Align and magnify cloned inner track around the exact center of the sliding lens bubble
    const localLeft = bx - minX;
    const zoomScale = dragging
      ? Math.min(1.2, 1 + (CFG.lensZoom - 1) * 0.56)
      : Math.min(1.16, 1 + (CFG.lensZoom - 1) * 0.46);
    lensTrack.style.transformOrigin = `${(localLeft + cw * 0.5).toFixed(2)}px center`;
    lensTrack.style.transform = `translate3d(${(-localLeft).toFixed(2)}px, 0, 0) scale(${zoomScale.toFixed(3)})`;

    if (stageController && typeof stageController.wake === 'function') {
      stageController.wake(120);
    }
  }

  function measureTarget(useMemory = false) {
    const trackW = track.clientWidth;
    if (trackW < 20) return false;
    const g = getButtonGeom(activeIdx);
    if (!g) return false;

    syncLensLayout();
    tx = g.left;
    tw = g.width;

    if (!initialized) {
      const prev = useMemory ? sliderMemory.get(sliderId) : null;
      if (!reduceMotion && prev && Math.abs(prev.trackW - trackW) < 48) {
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

  function tick(now) {
    raf = 0;
    if (!track.isConnected) return;

    const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
    lastTs = now;

    if (!dragging) {
      if (reduceMotion) {
        x = tx;
        w = tw;
        vx = 0;
        vw = 0;
      } else {
        const ax = (tx - x) * CFG.stiffness - vx * CFG.damping;
        vx += ax * dt;
        x += vx * dt;
        const aw = (tw - w) * CFG.stiffness - vw * CFG.damping;
        vw += aw * dt;
        w += vw * dt;
      }
    } else {
      dragVelocity *= 0.78;
    }

    applyThumbTransform();
    saveState(dragging ? hoverIdx : activeIdx);

    const moving =
      dragging ||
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

  // Capture-phase click filter prevents a drag-release from triggering the wrong segment
  track.addEventListener(
    'click',
    (e) => {
      if (performance.now() < suppressClickUntil && e.isTrusted) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );

  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (track.dataset.lgDisabled === '1') return;
    if (!initialized && !measureTarget(false)) return;

    pointerDown = true;
    dragging = false;
    pointerId = e.pointerId;
    startClientX = e.clientX;
    startClientY = e.clientY;
    lastClientX = e.clientX;
    dragVelocity = 0;

    // If user starts pressing away from the current thumb, anchor drag around press point
    const trackRect = track.getBoundingClientRect();
    const localX = e.clientX - trackRect.left;
    if (localX >= x && localX <= x + w) {
      startThumbX = x;
    } else {
      const bounds = getTrackBounds();
      const targetCenter = localX - w * 0.5;
      startThumbX = bounds
        ? Math.max(bounds.minX, Math.min(bounds.maxX - w, targetCenter))
        : x;
    }
  });

  function handleLiveDragMove(e) {
    if (!track.isConnected) return;
    const bounds = getTrackBounds();
    if (!bounds) return;

    const dx = e.clientX - startClientX;
    const frameDx = e.clientX - lastClientX;
    lastClientX = e.clientX;
    dragVelocity = frameDx * 56;
    if (activeSliderDrag && activeSliderDrag.sliderId === sliderId) {
      activeSliderDrag.lastClientX = lastClientX;
      activeSliderDrag.dragVelocity = dragVelocity;
    }

    const nextX = Math.max(bounds.minX, Math.min(bounds.maxX - w, startThumbX + dx));
    x = nextX;

    const nearest = findClosestButtonIndex(x + w * 0.5);
    const nearestGeom = getButtonGeom(nearest);
    if (nearestGeom) {
      w += (nearestGeom.width - w) * 0.35;
      x = Math.max(bounds.minX, Math.min(bounds.maxX - w, x));
    }
    setHoverHighlight(nearest);
    applyThumbTransform();
    saveState(nearest);
    startLoop();

    // Live-switch as soon as the glass lens enters another unlocked segment
    if (
      activeSliderDrag &&
      activeSliderDrag.sliderId === sliderId &&
      nearest !== activeSliderDrag.lastTriggeredIdx
    ) {
      const targetBtn = buttons[nearest];
      const isLockedTarget = Boolean(targetBtn && targetBtn.dataset.locked === '1');
      if (targetBtn && !isLockedTarget) {
        activeSliderDrag.lastTriggeredIdx = nearest;
        activeIdx = nearest;
        saveState(nearest);
        targetBtn.click();
      }
    }
  }

  track.addEventListener('pointermove', (e) => {
    if (!pointerDown || e.pointerId !== pointerId) return;
    const dx = e.clientX - startClientX;
    const dy = e.clientY - startClientY;

    if (!dragging) {
      // Allow vertical scrolling if gesture is mostly vertical
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        pointerDown = false;
        pointerId = null;
        return;
      }
      if (Math.abs(dx) < 5) return;

      dragging = true;
      track.classList.add('is-dragging');
      vx = 0;
      vw = 0;
      x = startThumbX;
      ensureGlobalSliderDragListeners();
      activeSliderDrag = {
        sliderId,
        pointerId,
        startClientX,
        startThumbX,
        lastClientX,
        dragVelocity: 0,
        lastTriggeredIdx: activeIdx,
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

    pointerDown = false;
    dragging = false;
    pointerId = null;
    track.classList.remove('is-dragging');

    buttons.forEach((btn) => {
      btn.classList.remove('is-drag-target', 'is-drag-muted');
    });

    if (!wasDragging) return;

    // Prevent browser from dispatching a stray trusted click on whichever button pointerup landed on
    suppressClickUntil = performance.now() + 260;

    if (cancelled) {
      const g = getButtonGeom(activeIdx);
      if (g) {
        tx = g.left;
        tw = g.width;
      }
      startLoop();
      return;
    }

    const snappedIdx = findClosestButtonIndex(x + w * 0.5);
    const snappedBtn = buttons[snappedIdx];
    const isLockedTarget = Boolean(snappedBtn && snappedBtn.dataset.locked === '1');
    const settleIdx = isLockedTarget ? activeIdx : snappedIdx;
    const g = getButtonGeom(settleIdx);
    if (g) {
      tx = g.left;
      tw = g.width;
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
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    e.preventDefault();
    let nextIdx = activeIdx;
    if (e.key === 'ArrowRight') nextIdx = Math.min(buttons.length - 1, activeIdx + 1);
    else if (e.key === 'ArrowLeft') nextIdx = Math.max(0, activeIdx - 1);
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
    syncLensLayout();
    const g = getButtonGeom(activeIdx);
    if (g) {
      tx = g.left;
      tw = g.width;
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

  // Re-measure cleanly on viewport/layout resizes
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (!track.isConnected) {
        ro.disconnect();
        if (attrObserver) attrObserver.disconnect();
        return;
      }
      if (!dragging) {
        syncLensLayout();
        const g = getButtonGeom(activeIdx);
        if (g) {
          tx = g.left;
          tw = g.width;
          if (!initialized) {
            measureTarget(true);
            startLoop();
          } else {
            x = tx;
            w = tw;
            applyThumbTransform();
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
      startClientX = activeSliderDrag.startClientX;
      startThumbX = activeSliderDrag.startThumbX;
      lastClientX = activeSliderDrag.lastClientX;
      dragVelocity = activeSliderDrag.dragVelocity;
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

  if (activeSliderDrag && activeSliderDrag.sliderId === sliderId) {
    // Rebind immediately so fast pointermove events are never dropped during a re-render
    pointerDown = true;
    dragging = true;
    pointerId = activeSliderDrag.pointerId;
    startClientX = activeSliderDrag.startClientX;
    startThumbX = activeSliderDrag.startThumbX;
    lastClientX = activeSliderDrag.lastClientX;
    dragVelocity = activeSliderDrag.dragVelocity;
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
