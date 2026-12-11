// Le lutin en 3D : dessiné par la tablette elle-même, sans rien à télécharger.
// Un petit moteur (formes, lumière), le personnage articulé, puis ses gaffes.
const Lutin3D = (() => {
  const L = 420, H = 480; // taille de l'image calculée
  const PI = Math.PI, { sin, cos, abs, min, max } = Math;

  // ---------- calculs 3D ----------
  const identite = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  function produit(a, b) {
    const r = new Array(16);
    for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) r[c * 4 + l] = a[l] * b[c * 4] + a[4 + l] * b[c * 4 + 1] + a[8 + l] * b[c * 4 + 2] + a[12 + l] * b[c * 4 + 3];
    return r;
  }
  // place, tourne (X puis Y puis Z) et étire un morceau
  function placer([x, y, z], [rx, ry, rz], [sx, sy, sz]) {
    const a = cos(rx), b = sin(rx), c = cos(ry), d = sin(ry), e = cos(rz), f = sin(rz);
    return [
      c * e * sx, (a * f + b * e * d) * sx, (b * f - a * e * d) * sx, 0,
      -c * f * sy, (a * e - b * f * d) * sy, (b * e + a * f * d) * sy, 0,
      d * sz, -b * c * sz, a * c * sz, 0,
      x, y, z, 1];
  }
  // pour que la lumière reste juste sur les morceaux étirés
  function normales(m) {
    const [a, b, c, , d, e, f, , g, h, i] = m;
    return [e * i - f * h, f * g - d * i, d * h - e * g, c * h - b * i, a * i - c * g, b * g - a * h, b * f - c * e, c * d - a * f, a * e - b * d];
  }

  // ---------- formes ----------
  // une forme tournée autour de l'axe vertical à partir de son profil [rayon, hauteur]
  function tourner(profil, n = 28) {
    const p = [], no = [], idx = [];
    profil.forEach(([r, y], i) => {
      const [r0, y0] = profil[max(0, i - 1)], [r1, y1] = profil[min(profil.length - 1, i + 1)];
      const l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l;
      for (let k = 0; k <= n; k++) {
        const a = k / n * 2 * PI;
        p.push(r * sin(a), y, r * cos(a));
        no.push(nr * sin(a), ny, nr * cos(a));
      }
    });
    for (let i = 0; i < profil.length - 1; i++) for (let k = 0; k < n; k++) {
      const a = i * (n + 1) + k, b = a + n + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return { p, n: no, idx };
  }
  const arc = (r, de, a, pas, dy = 0) => Array.from({ length: pas + 1 }, (_, i) => { const t = de + (a - de) * i / pas; return [r * cos(t), dy + r * sin(t)]; });
  const boule = () => tourner(arc(1, -PI / 2, PI / 2, 18));
  const demiBoule = () => tourner(arc(1, 0, PI / 2, 10));
  // un membre arrondi qui part de son attache et descend (ou monte si longueur négative)
  const membre = (r0, r1, long) => tourner(long > 0
    ? [...arc(r1, -PI / 2, 0, 6, -long), ...arc(r0, 0, PI / 2, 6)]
    : [...arc(r0, -PI / 2, 0, 6), ...arc(r1, 0, PI / 2, 6, -long)], 20);
  const cone = (r, h) => tourner([[0, 0], [r * .92, 0], [r, h * .04], [r * .55, h * .5], [r * .12, h * .94], [0, h]], 20);
  // un fil épais qui suit des points
  function tube(points, r, n = 10) {
    const p = [], no = [], idx = [];
    const moins = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const norme = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
    const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    points.forEach((c, i) => {
      const t = norme(moins(points[min(points.length - 1, i + 1)], points[max(0, i - 1)]));
      const u = norme(croix(t, abs(t[2]) < .9 ? [0, 0, 1] : [0, 1, 0])), v = croix(t, u);
      const rayon = typeof r === 'function' ? r(i / (points.length - 1)) : r;
      for (let k = 0; k <= n; k++) {
        const a = k / n * 2 * PI, d = [0, 1, 2].map(j => u[j] * cos(a) + v[j] * sin(a));
        p.push(...[0, 1, 2].map(j => c[j] + d[j] * rayon));
        no.push(...d);
      }
    });
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < n; k++) {
      const a = i * (n + 1) + k, b = a + n + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    return { p, n: no, idx };
  }
  const courbe = (f, pas = 24) => Array.from({ length: pas + 1 }, (_, i) => f(i / pas));
  const anneau = (R, r) => tube(courbe(t => [R * sin(t * 2 * PI), 0, R * cos(t * 2 * PI)], 36), r);
  // une boîte aux coins ronds
  function boite(e = .3) {
    const f = (v, x) => Math.sign(v) * abs(v) ** x;
    const p = [], n = [], idx = [], N = 20, M = 28;
    for (let i = 0; i <= N; i++) for (let k = 0; k <= M; k++) {
      const a = -PI / 2 + PI * i / N, b = 2 * PI * k / M;
      p.push(f(cos(a), e) * f(sin(b), e), f(sin(a), e), f(cos(a), e) * f(cos(b), e));
      n.push(f(cos(a), 2 - e) * f(sin(b), 2 - e), f(sin(a), 2 - e), f(cos(a), 2 - e) * f(cos(b), 2 - e));
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) {
      const a = i * (M + 1) + k, b = a + M + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return { p, n, idx };
  }

  // ---------- le personnage ----------
  const teinte = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const PEAU = '#f7bd93', VERT = '#1f9150', ROUGE = '#d1232b', OR = '#ffc63d', BRUN = '#5a2e16', CREME = '#fff3dc', NOIR = '#1c1210', BLANC = '#ffffff';

  // un morceau : sa forme, sa couleur, sa place, ses morceaux accrochés
  const m = (forme, couleur, o = {}) => ({ forme, couleur: couleur && teinte(couleur), p: o.p || [0, 0, 0], r: o.r || [0, 0, 0], s: o.s ? (o.s.length ? o.s : [o.s, o.s, o.s]) : [1, 1, 1], brillant: o.brillant ?? .15, lueur: o.lueur || 0, alpha: o.alpha ?? 1, raye: o.raye || 0, e: o.e || [], cache: !!o.cache });
  const groupe = (o, ...e) => m(null, null, { ...o, e });

  const F = {};
  function formes() {
    Object.assign(F, {
      boule: boule(), demi: demiBoule(), boite: boite(), rond: boite(.75),
      cuisse: membre(.095, .08, .42), bras: membre(.085, .07, .24), avantBras: membre(.07, .06, .21),
      torse: tourner([[0, -.04], [.3, -.02], [.37, 0], [.385, .04], [.34, .18], [.29, .34], [.25, .46], [.17, .55], [0, .58]]),
      pointe: cone(.09, .2), oreille: cone(.1, .36), bord: anneau(.34, .062), ceinture: anneau(.325, .036), cercle: anneau(.13, .022),
      sourire: tube(courbe(t => { const x = (t - .5) * .24; return [x, x * x * 5 - .036, -x * x * 1.3]; }), t => .008 + .014 * sin(t * PI)),
      triste: tube(courbe(t => { const x = (t - .5) * .2; return [x, -x * x * 6 + .02, -x * x * 1.3]; }), t => .008 + .014 * sin(t * PI)),
      sourcil: tube(courbe(t => [(t - .5) * .17, sin(t * PI) * .03, 0], 12), t => .014 + .014 * sin(t * PI)),
      guirlande: tube(courbe(t => { const a = t * 7 * PI, r = .43 - .08 * t; return [r * sin(a), .12 + t * .95, r * cos(a)]; }, 120), .014, 6),
      verre: tourner([[0, 0], [.07, 0], [.07, .012], [.014, .025], [.012, .11], [.045, .135], [.078, .19], [.08, .27], [.072, .27]], 20),
      vin: tourner([[0, .135], [.04, .14], [.068, .185], [.07, .215], [0, .215]], 20),
      banane: tube(courbe(t => [(t - .5) * .4, sin(t * PI) * .07, 0], 14), t => .015 + .045 * sin(t * PI)),
    });
    F.bonnets = [0, 1, 2, 3, 4].map(i => membre(.31 - i * .058, .31 - (i + 1) * .058, -.17));
  }

  function personnage() {
    const n = {};
    const oeil = x => {
      const iris = groupe({ p: [0, 0, .075] },
        m(F.boule, '#2f7fb8', { s: [.062, .066, .035], brillant: .9 }),
        m(F.boule, NOIR, { p: [0, 0, .022], s: [.035, .038, .02], brillant: 1 }),
        m(F.boule, BLANC, { p: [.022, .028, .042], s: .016, lueur: 1 }));
      const paupiere = m(F.demi, PEAU, { s: [.128, .132, .105] });
      const oe = groupe({ p: [x, .06, .315] }, m(F.boule, BLANC, { s: [.115, .125, .088], brillant: .6 }), iris, paupiere,
        m(F.demi, PEAU, { r: [PI, 0, 0], p: [0, -.025, -.004], s: [.121, .11, .095] }));
      const cils = m(F.triste, BRUN, { p: [0, -.01, .125], s: [.85, .9, .9], cache: true });
      oe.e.push(cils);
      return { oe, iris, paupiere, cils };
    };
    const g = oeil(-.13), d = oeil(.13);
    n.irisG = g.iris; n.irisD = d.iris; n.paupG = g.paupiere; n.paupD = d.paupiere; n.cilsG = g.cils; n.cilsD = d.cils;
    n.sourcilG = m(F.sourcil, BRUN, { p: [-.14, .23, .365] });
    n.sourcilD = m(F.sourcil, BRUN, { p: [.14, .23, .365] });
    n.bouches = {
      sourire: m(F.sourire, '#7a1f1f', { p: [0, -.19, .365] }),
      triste: m(F.triste, '#7a1f1f', { p: [0, -.19, .365] }),
      rire: groupe({ p: [0, -.18, .34] },
        m(F.demi, '#6b1018', { r: [PI, 0, 0], s: [.15, .14, .06] }),
        m(F.boite, BLANC, { p: [0, -.018, .04], s: [.09, .022, .025] }),
        m(F.boule, '#ff7b85', { p: [0, -.09, .035], s: [.07, .038, .035] })),
      o: groupe({ p: [0, -.2, .35] }, m(F.boule, '#6b1018', { s: [.062, .085, .035] })),
    };
    n.langue = m(F.boule, '#ff6f7c', { p: [.03, -.25, .39], s: [.05, .08, .022], cache: true });
    const oreille = c => groupe({ p: [c * .36, .02, -.02], r: [0, 0, -c * 1.18] },
      m(F.oreille, PEAU, { s: [1, 1, .55] }), m(F.oreille, '#ec9a80', { p: [0, .03, .035], s: [.55, .72, .3] }));
    const boucle = (x, y, z, r) => m(F.boule, '#a4521f', { p: [x, y, z], s: r, brillant: .35 });

    // le bonnet, en tronçons pour qu'il retombe mollement
    n.pans = [];
    let bout = m(F.boule, OR, { p: [0, .2, 0], s: .085, brillant: 1 });
    for (let i = 4; i >= 0; i--) {
      const pan = groupe({ p: [0, i ? .17 : .02, 0] }, m(F.bonnets[i], VERT), bout);
      n.pans[i] = pan; bout = pan;
    }
    n.bonnet = groupe({ p: [0, .26, -.03] }, m(F.bord, ROUGE, { p: [0, .02, 0], brillant: .3 }), n.pans[0]);

    n.creme = groupe({ cache: true }, ...[[0, .02, .4, .17], [-.17, .1, .33, .11], [.19, -.06, .32, .12], [.05, .2, .33, .1], [-.1, -.17, .33, .1], [.12, .12, .37, .07]].map(([x, y, z, r]) => m(F.boule, CREME, { p: [x, y, z], s: [r, r, r * .55], brillant: .4 })));

    n.tete = groupe({ p: [0, .92, 0] },
      m(F.boule, PEAU, { s: [.42, .4, .39] }),
      m(F.boule, '#ff8f80', { p: [-.23, -.08, .285], r: [0, -.65, 0], s: [.09, .065, .03] }),
      m(F.boule, '#ff8f80', { p: [.23, -.08, .285], r: [0, .65, 0], s: [.09, .065, .03] }),
      m(F.boule, '#f09a78', { p: [0, -.055, .41], s: [.088, .08, .085], brillant: .45 }),
      g.oe, d.oe, n.sourcilG, n.sourcilD, ...Object.values(n.bouches), n.langue, oreille(-1), oreille(1),
      boucle(-.34, .16, .08, .09), boucle(.34, .16, .08, .09), boucle(-.33, .08, -.17, .14), boucle(.33, .08, -.17, .14), boucle(0, .06, -.31, .2), boucle(-.08, .3, .27, .075), boucle(.04, .31, .28, .09),
      n.bonnet, n.creme);

    const bras = c => {
      const main = groupe({ p: [0, -.24, 0] }, m(F.boule, PEAU, { s: [.095, .1, .085] }), m(F.boule, PEAU, { p: [-c * .075, .02, .03], s: .042 }));
      const coude = groupe({ p: [0, -.24, 0] }, m(F.avantBras, VERT), m(F.bord, ROUGE, { p: [0, -.19, 0], s: [.22, .5, .22] }), main);
      const epaule = groupe({ p: [c * .24, .44, 0] }, m(F.boule, VERT, { s: .1 }), m(F.bras, VERT), coude);
      return { epaule, coude, main };
    };
    const bg = bras(-1), bd = bras(1);
    Object.assign(n, { epauleG: bg.epaule, coudeG: bg.coude, mainG: bg.main, epauleD: bd.epaule, coudeD: bd.coude, mainD: bd.main });

    const jambe = c => {
      const pied = groupe({ p: [0, -.43, 0] },
        m(F.boule, BRUN, { p: [0, -.02, .07], s: [.12, .09, .18], brillant: .5 }),
        m(F.pointe, BRUN, { p: [0, -.02, .2], r: [.85, 0, 0], s: [.95, 1.05, .95], brillant: .5 }),
        m(F.boule, OR, { p: [0, .12, .37], s: .045, brillant: 1 }),
        m(F.bord, BRUN, { p: [0, .04, 0], s: [.27, .6, .27] }));
      return groupe({ p: [c * .15, .55, 0] }, m(F.cuisse, ROUGE, { raye: 1 }), pied);
    };
    n.jambeG = jambe(-1); n.jambeD = jambe(1);

    const couronne = (y, r, nb, couleur, sens, taille) => Array.from({ length: nb }, (_, i) => {
      const a = i / nb * 2 * PI;
      return m(F.pointe, couleur, { p: [r * sin(a), y, r * cos(a)], r: [sens * cos(a), 0, -sens * sin(a)], s: taille });
    });
    n.buste = groupe({ p: [0, .52, 0] },
      m(F.torse, VERT),
      ...couronne(.03, .34, 12, VERT, 0, [1.15, -.8, .5]).map((x, i) => (x.r = [0, i / 12 * 2 * PI, PI], x.s = [1.1, .85, .45], x)),
      m(F.ceinture, NOIR, { p: [0, .17, 0], brillant: .6 }),
      m(F.boite, OR, { p: [0, .17, .35], s: [.075, .062, .028], brillant: 1 }),
      m(F.boite, NOIR, { p: [0, .17, .372], s: [.038, .03, .012] }),
      m(F.boule, OR, { p: [0, .31, .3], s: .033, brillant: 1 }), m(F.boule, OR, { p: [0, .42, .265], s: .03, brillant: 1 }),
      ...couronne(.55, .17, 9, ROUGE, 2.15, [1.1, 1.05, .6]),
      n.epauleG, n.epauleD, n.tete);

    n.corps = groupe({}, n.jambeG, n.jambeD, n.buste);
    n.pivot = groupe({}, n.corps);
    return n;
  }

  // ---------- les accessoires des gaffes ----------
  function accessoires() {
    const a = {};
    const assiette = () => groupe({}, m(F.rond, BLANC, { s: [.27, .028, .27], brillant: .8 }), m(F.cercle, ROUGE, { p: [0, .028, 0], s: [1.5, .4, 1.5] }));
    a.assiettes = Array.from({ length: 6 }, assiette);
    a.cartes = Array.from({ length: 7 }, (_, i) => groupe({}, m(F.boite, BLANC, { s: [.1, .14, .012], brillant: .4 }), m(F.boule, i % 2 ? ROUGE : VERT, { p: [0, 0, .012], s: [.05, .06, .008] })));
    a.buche = groupe({},
      m(F.rond, '#6b3a1c', { s: [.34, .13, .13], brillant: .3 }), m(F.boule, CREME, { p: [.3, 0, 0], s: [.05, .1, .1] }), m(F.boule, CREME, { p: [-.3, 0, 0], s: [.05, .1, .1] }),
      m(F.boule, CREME, { p: [.04, .11, 0], s: [.22, .045, .1], brillant: .5 }), m(F.boule, VERT, { p: [.02, .17, .02], s: [.08, .02, .045] }), m(F.boule, ROUGE, { p: [.09, .18, .03], s: .033, brillant: .9 }));
    a.tarte = groupe({}, m(F.rond, '#d99a4e', { s: [.25, .055, .25] }), m(F.demi, CREME, { p: [0, .03, 0], s: [.21, .14, .21], brillant: .4 }), m(F.boule, ROUGE, { p: [0, .19, 0], s: .05, brillant: .9 }));
    a.banane = groupe({}, m(F.banane, '#ffd62e', { brillant: .4 }));
    a.plateau = groupe({}, m(F.rond, '#cfd4dd', { s: [.46, .025, .32], brillant: 1 }), m(F.cercle, OR, { p: [0, .02, 0], s: [3.4, .5, 2.4], brillant: 1 }));
    a.verres = Array.from({ length: 5 }, () => groupe({ s: 1.4 }, m(F.vin, '#a3122f', { brillant: .9 }), m(F.verre, '#d9f1ff', { alpha: .45, brillant: 1, lueur: .25 })));
    a.eclats = Array.from({ length: 22 }, () => m(F.pointe, '#e3f6ff', { s: [.35, .5, .12], alpha: .85, brillant: 1, lueur: .3 }));
    a.flaques = Array.from({ length: 4 }, () => m(F.rond, '#a3122f', { alpha: .85, brillant: .9 }));
    a.cuillere = groupe({}, m(F.bras, '#c9cdd6', { s: [.3, .9, .3], brillant: 1 }), m(F.boule, '#c9cdd6', { p: [0, -.24, 0], s: [.06, .075, .03], brillant: 1 }), m(F.boule, '#e0361f', { p: [0, -.24, .02], s: [.045, .055, .028], brillant: .8 }));
    a.loupe = groupe({}, m(F.bras, BRUN, { s: [.45, .8, .45] }), m(F.cercle, OR, { p: [0, .15, 0], r: [PI / 2, 0, 0], s: [1.35, 1.2, 1.35], brillant: 1 }), m(F.boule, '#bfe6ff', { p: [0, .15, 0], s: [.17, .17, .02], alpha: .35, brillant: 1 }));
    a.guirlande = groupe({}, m(F.guirlande, '#14532d'), ...Array.from({ length: 16 }, (_, i) => {
      const t = (i + .5) / 16, an = t * 7 * PI, r = .445 - .08 * t;
      return m(F.boule, [OR, ROUGE, '#4fc3ff', '#ff7bd5'][i % 4], { p: [r * sin(an), .12 + t * .95, r * cos(an)], s: .042, lueur: .55, brillant: 1 });
    }));
    a.etoiles = Array.from({ length: 5 }, () => m(F.boite, OR, { s: .06, lueur: .8 }));
    a.etoiles.forEach(x => (x.forme = F.rond));
    a.larmes = Array.from({ length: 14 }, () => m(F.boule, '#7fd0ff', { s: [.032, .048, .032], brillant: 1, alpha: .9 }));
    a.fumees = Array.from({ length: 10 }, () => m(F.boule, '#e9e9ee', { s: .06, alpha: .75, lueur: .4 }));
    a.bulle = m(F.boule, '#bfe9ff', { s: .1, alpha: .5, brillant: 1 });
    a.ombre = m(F.rond, '#000000', { s: [.52, .004, .36], alpha: .28, lueur: 1 });
    return a;
  }

  // ---------- dessin ----------
  let gl, toile, u, tampons = new Map();
  function demarrer() {
    if (gl !== undefined) return gl;
    toile = document.createElement('canvas');
    toile.width = L; toile.height = H;
    gl = toile.getContext('webgl', { antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) return gl;
    const compiler = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, compiler(gl.VERTEX_SHADER, `
      attribute vec3 pos, nor; uniform mat4 vue, modele; uniform mat3 mn; varying vec3 n, monde, local;
      void main() { vec4 w = modele * vec4(pos, 1.0); monde = w.xyz; local = pos; n = mn * nor; gl_Position = vue * w; }`));
    gl.attachShader(prog, compiler(gl.FRAGMENT_SHADER, `
      precision mediump float; varying vec3 n, monde, local; uniform vec3 couleur, oeil; uniform float brillant, lueur, alpha, raye, rouge;
      void main() {
        vec3 c = couleur;
        if (raye > 0.5 && fract(local.y * 7.5) > 0.5) c = vec3(0.98, 0.95, 0.9);
        c = mix(c, vec3(0.95, 0.12, 0.08), rouge);
        vec3 N = normalize(n), V = normalize(oeil - monde);
        if (dot(N, V) < 0.0) N = -N;
        vec3 soleil = normalize(vec3(-0.55, 0.75, 0.65));
        float enveloppe = clamp((dot(N, soleil) + 0.35) / 1.35, 0.0, 1.0);
        vec3 ciel = mix(vec3(0.34, 0.2, 0.2), vec3(0.5, 0.56, 0.72), N.y * 0.5 + 0.5);
        vec3 col = c * (ciel + vec3(1.02, 0.93, 0.8) * enveloppe * enveloppe * 0.95);
        col += c * vec3(0.5, 0.16, 0.08) * (1.0 - enveloppe) * enveloppe;
        float bord = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col += vec3(0.55, 0.72, 1.0) * bord * max(dot(N, normalize(vec3(0.8, 0.35, -0.2))) + 0.4, 0.0) * 0.6;
        float reflet = pow(max(dot(N, normalize(soleil + V)), 0.0), 8.0 + brillant * 70.0);
        col += vec3(1.0, 0.96, 0.9) * reflet * brillant * 0.75;
        col *= mix(0.72, 1.0, smoothstep(0.0, 0.7, monde.y));
        col = mix(col, c, lueur);
        gl_FragColor = vec4(col * alpha, alpha);
      }`));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    u = {};
    for (const nom of ['vue', 'modele', 'mn', 'couleur', 'oeil', 'brillant', 'lueur', 'alpha', 'raye', 'rouge']) u[nom] = gl.getUniformLocation(prog, nom);
    u.pos = gl.getAttribLocation(prog, 'pos');
    u.nor = gl.getAttribLocation(prog, 'nor');
    gl.enableVertexAttribArray(u.pos);
    gl.enableVertexAttribArray(u.nor);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // la caméra : un peu au-dessus, face au lutin
    const f = 1 / Math.tan(30 * PI / 360), pres = .1, loin = 40, oeil = [0, 1.72, 6.45], cible = [0, 1.26, 0];
    const angle = Math.atan2(oeil[1] - cible[1], oeil[2] - cible[2]);
    const projection = [f * H / L, 0, 0, 0, 0, f, 0, 0, 0, 0, (loin + pres) / (pres - loin), -1, 0, 0, 2 * loin * pres / (pres - loin), 0];
    const recul = placer([0, 0, 0], [angle, 0, 0], [1, 1, 1]);
    gl.uniformMatrix4fv(u.vue, false, produit(projection, produit(recul, placer(oeil.map(x => -x), [0, 0, 0], [1, 1, 1]))));
    gl.uniform3fv(u.oeil, oeil);
    formes();
    return gl;
  }

  function tampon(forme) {
    let t = tampons.get(forme);
    if (t) return t;
    const creer = (type, donnees) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, donnees, gl.STATIC_DRAW); return b; };
    t = { p: creer(gl.ARRAY_BUFFER, new Float32Array(forme.p)), n: creer(gl.ARRAY_BUFFER, new Float32Array(forme.n)), i: creer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(forme.idx)), nb: forme.idx.length };
    tampons.set(forme, t);
    return t;
  }

  function dessiner(noeuds, teintes) {
    gl.viewport(0, 0, L, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const transparents = [];
    const tracer = (n, mat) => {
      const t = tampon(n.forme);
      gl.bindBuffer(gl.ARRAY_BUFFER, t.p); gl.vertexAttribPointer(u.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, t.n); gl.vertexAttribPointer(u.nor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, t.i);
      gl.uniformMatrix4fv(u.modele, false, mat);
      gl.uniformMatrix3fv(u.mn, false, normales(mat));
      gl.uniform3fv(u.couleur, n.couleur);
      gl.uniform1f(u.brillant, n.brillant);
      gl.uniform1f(u.lueur, n.lueur);
      gl.uniform1f(u.alpha, n.alpha);
      gl.uniform1f(u.raye, n.raye);
      gl.uniform1f(u.rouge, n.couleur === teintes.peau ? teintes.rouge * .75 : 0);
      gl.drawElements(gl.TRIANGLES, t.nb, gl.UNSIGNED_SHORT, 0);
    };
    const visiter = (n, parent) => {
      if (n.cache) return;
      const mat = produit(parent, placer(n.p, n.r, n.s));
      if (n.forme) n.alpha < 1 ? transparents.push([n, mat]) : tracer(n, mat);
      n.e.forEach(e => visiter(e, mat));
    };
    gl.disable(gl.BLEND); gl.depthMask(true);
    noeuds.forEach(n => visiter(n, identite()));
    gl.enable(gl.BLEND); gl.depthMask(false);
    transparents.forEach(([n, mat]) => tracer(n, mat));
    gl.depthMask(true);
  }

  // ---------- les poses et les gaffes ----------
  // 0 avant « de », 1 après « a », avec un départ et une arrivée en douceur
  const passe = (t, de, a) => { const x = min(1, max(0, (t - de) / (a - de))); return x * x * (3 - 2 * x); };
  const bond = (t, de, a, h) => (t > de && t < a ? sin((t - de) / (a - de) * PI) * h : 0);
  const mix = (a, b, k) => a + (b - a) * k;

  const poseNeutre = () => ({ x: 0, y: 0, tour: 0, penche: 0, bascule: 0, ecrase: 0, teteX: 0, teteY: 0, teteZ: 0,
    brasG: [.25, 0, .25], brasD: [.25, 0, .25], jambeG: [0, 0], jambeD: [0, 0], ouvert: 1, regard: [0, 0], sourcils: [0, 0], bouche: 'sourire',
    langue: false, rouge: 0, creme: false, bonnetBas: 0, bonnetHaut: 0, bonnetTravers: 0, pli: 0 });
  // bras : [écartement du corps (0 le long, 3 en l'air), vers l'avant, coude]
  const tomber = (p, k) => { p.y -= .36 * k; p.jambeG = [-1.45 * k, -.35 * k]; p.jambeD = [-1.45 * k, .35 * k]; p.bascule -= .12 * k; };

  const GAGS = {
    // il salue, son bonnet lui tombe sur les yeux
    coucou: { duree: 5, jouer(t, p) {
      const k = passe(t, 1.5, 1.8) - passe(t, 3.8, 4.1);
      p.brasD = [2.4 + sin(t * 11) * .25, 0, .5 + sin(t * 11) * .45];
      p.bonnetBas = k; p.bouche = k > .5 ? 'o' : 'rire';
      if (t > 2.1 && t < 3.8) { p.brasG = [1.1 + sin(t * 9) * .5, -1.1, .6]; p.brasD = [1.1 - sin(t * 9) * .5, -1.1, .6]; p.x = sin(t * 5) * .22; p.penche = sin(t * 5 + 1) * .13; }
      if (t > 3.8) p.brasG = [2.6, -.3, 1.6];
    } },
    // il saute de joie, glisse sur une banane et finit sur les fesses
    gamelle: { duree: 5.2, jouer(t, p, a) {
      const glisse = passe(t, 1.9, 2.2), debout = passe(t, 4.4, 4.9), k = glisse - debout;
      p.y = bond(t, .1, .7, .35) + bond(t, .8, 1.4, .45) + bond(t, 1.9, 2.3, .55);
      p.brasG = p.brasD = [t < 1.9 ? 2.5 + sin(t * 14) * .2 : mix(.4, 1.8, k), 0, .3];
      p.bouche = t < 1.9 ? 'rire' : t < 3.2 ? 'o' : 'triste';
      tomber(p, k); p.ecrase = bond(t, 2.2, 2.6, .22);
      a.banane.cache = false; a.banane.p = [mix(.15, 1.4, passe(t, 1.9, 2.5)), .05 + bond(t, 1.9, 2.6, 1.4), .45]; a.banane.r = [0, .4, passe(t, 1.9, 2.8) * 9];
      if (t > 2.4 && t < 4.4) { etoiles(a, t, p.y + 2.35); p.teteZ = sin(t * 4) * .22; p.ouvert = .55; p.regard = [sin(t * 8) * .8, cos(t * 8) * .8]; }
    } },
    // il sursaute si fort que son bonnet s'envole
    bonnet: { duree: 4.4, jouer(t, p) {
      const k = passe(t, .5, .7);
      p.y = bond(t, .55, 1.25, .5); p.bouche = t > .5 && t < 3.2 ? 'o' : 'sourire';
      p.sourcils = [k * .07, 0]; p.ouvert = 1 + .15 * (k - passe(t, 3, 3.3));
      p.brasG = p.brasD = [mix(.25, 2.1, k - passe(t, 2.6, 3)), 0, .4];
      p.bonnetHaut = bond(t, .65, 2.5, .8); p.bonnetTravers = passe(t, 2.4, 2.5) - passe(t, 3.8, 4.1);
      p.regard = [0, t > .9 && t < 2.5 ? 1 : 0]; p.teteX = t > .9 && t < 2.5 ? -.25 : 0;
      if (t > 2.45 && t < 3.8) { p.regard = [1, .6]; p.bouche = 'triste'; }
    } },
    // il goûte la sauce... bien trop pimentée
    piment: { duree: 5.4, jouer(t, p, a) {
      const leve = passe(t, .4, 1.1) - passe(t, 1.7, 2.2), feu = passe(t, 2.2, 2.7) - passe(t, 4.7, 5.2);
      p.brasD = [mix(.5, .45, leve), mix(-.5, -1.25, leve), mix(1.1, 2.15, leve)];
      a.cuillere.cache = feu > .3; a.cuillere.p = [mix(.5, .16, leve), mix(.95, 1.3, leve), mix(.45, .5, leve)]; a.cuillere.r = [0, 0, mix(.2, -1.1, leve)];
      p.bouche = t < 1 ? 'sourire' : t < 1.8 ? 'o' : t < 2.2 ? 'sourire' : 'o';
      if (t > 1.2 && t < 2.2) { p.ouvert = .1; p.teteZ = .12; }
      p.rouge = feu; p.langue = feu > .5; p.ouvert = feu > .3 ? 1.2 : p.ouvert; p.sourcils = [feu * .08, feu * .3];
      if (t > 2.7 && t < 4.7) {
        p.y = abs(sin(t * 11)) * .28; p.x = sin(t * 5.5) * .3; p.brasG = [1.5 + sin(t * 22) * .5, -.9, 1.2]; p.brasD = [1.5 - sin(t * 22) * .5, -.9, 1.2];
        a.fumees.forEach((f, i) => { const k = (t * 1.5 + i / 10) % 1, c = i % 2 ? 1 : -1; f.cache = false; f.p = [p.x + c * (.5 + k * .45), p.y + 1.85 + k * .75, 0]; f.s = [.05 + k * .1, .05 + k * .1, .05 + k * .1]; f.alpha = .8 * (1 - k); });
      }
    } },
    // l'inspecteur à la loupe, trop penché en avant
    loupe: { duree: 5, jouer(t, p, a) {
      const penche = passe(t, .8, 2.3), chute = passe(t, 2.5, 2.85), releve = passe(t, 4, 4.6), k = chute - releve;
      p.brasD = [.7, -1.25, .9]; p.penche = Math.sin(t * 3) * .06 * (1 - chute);
      p.bascule = penche * .3 * (1 - chute) + k * 1.38; p.y = k * .12 + bond(t, 2.5, 2.9, .2);
      p.bouche = t < 2.4 ? 'o' : 'triste'; p.sourcils = [0, -.2]; p.regard = [sin(t * 2.4), -.3];
      a.loupe.cache = false; a.loupe.p = [mix(.3, .9, k), mix(1.25, .15, k), mix(.78, 1, k)]; a.loupe.r = [0, 0, mix(0, -1.4, k)];
      if (t > 2.5) { p.brasG = p.brasD = [mix(.5, 2.4, k), 0, .2]; p.jambeG = [k * .5 + sin(t * 12) * .3 * k, 0]; p.jambeD = [k * .5 - sin(t * 12) * .3 * k, 0]; }
    } },
    // il s'endort debout et manque de s'écrouler
    dodo: { duree: 5.6, jouer(t, p, a) {
      const sursaut = passe(t, 4, 4.15) - passe(t, 4.9, 5.4), glisse = passe(t, 1, 3.9) * (t < 4 ? 1 : 0);
      p.ouvert = sursaut > .2 ? 1.2 : 0; p.bouche = sursaut > .2 ? 'o' : 'sourire';
      p.penche = glisse * .42; p.teteZ = glisse * .3; p.teteX = .16 + sin(t * 2.2) * .07; p.brasG = p.brasD = [.15, 0, .15];
      p.ecrase = sin(t * 2.2) * .03; p.y = bond(t, 4, 4.5, .4);
      if (sursaut > .2) p.brasG = p.brasD = [2.2, 0, .6];
      const r = .07 + (sin(t * 2.2) + 1) * .06;
      a.bulle.cache = t > 3.9; a.bulle.p = [.13 + p.teteZ * -1.1, 1.38 - glisse * .1, .55]; a.bulle.s = [r, r, r];
    } },
    // le gros chagrin, à grandes eaux
    fontaine: { duree: 4, jouer(t, p, a) {
      p.bouche = 'triste'; p.ouvert = .12; p.sourcils = [.02, -.45]; p.teteX = -.1; p.teteZ = sin(t * 7) * .08;
      p.brasG = [.9 + sin(t * 14) * .08, -.9, 2]; p.brasD = [.9 - sin(t * 14) * .08, -.9, 2];
      p.ecrase = abs(sin(t * 7)) * .05;
      a.larmes.forEach((l, i) => { const k = (t * 1.3 + i / 14) % 1, c = i % 2 ? 1 : -1; l.cache = false; l.p = [c * (.16 + k * .85), 1.55 + k * .75 - k * k * 2, .4]; l.r = [0, 0, c * (1 - k * 2.2)]; });
    } },
    // la pile d'assiettes qui penche, qui penche...
    assiettes: { duree: 5.2, jouer(t, p, a) {
      const chute = passe(t, 2.6, 3.5), vac = t < 2.6 ? sin(t * 4.5) * passe(t, 0, 2.6) : 0;
      p.brasG = p.brasD = [.45, mix(-1.05, -.3, chute), mix(.8, 1, chute)];
      p.x = vac * .2; p.penche = -vac * .14; p.bouche = t < 1.2 ? 'sourire' : t < 3.6 ? 'o' : 'triste';
      p.regard = [vac, .5]; p.teteX = -.12 * (1 - chute);
      a.assiettes.forEach((x, i) => {
        const c = i % 2 ? 1 : -1, h = .93 + i * .072, k = passe(t, 2.6 + i * .05, 3.3 + i * .08);
        x.cache = false;
        x.p = [mix(vac * .075 * i, c * (.5 + i * .12), k), mix(h, .05 + (i % 3) * .03, k) + sin(k * PI) * .5, mix(.55, .4 + (i % 3) * .2, k)];
        x.r = [k * c * .1, 0, mix(vac * .05 * i, c * 2 * PI, k)];
      });
      if (t > 3.8) { p.brasG = p.brasD = [1, -.2, 1.7]; p.teteZ = .18; p.regard = [0, 0]; }
    } },
    // empêtré dans la guirlande, il tourne pour s'en sortir et finit étourdi
    guirlande: { duree: 5.4, jouer(t, p, a) {
      const tourne = passe(t, 1.2, 3.4);
      p.brasG = p.brasD = [.12, 0, .1]; p.tour = tourne * 6 * PI; p.y = abs(sin(t * 8)) * .08 * (t < 3.4 ? 1 : 0);
      p.bouche = t < 3.4 ? 'o' : 'sourire';
      a.guirlande.cache = false; a.guirlande.r = [0, p.tour, 0]; a.guirlande.p = [0, p.y, 0];
      if (t > 3.4) { p.penche = sin(t * 3.4) * .3; p.x = sin(t * 3.4) * .25; p.regard = [sin(t * 10), cos(t * 10)]; p.ouvert = .7; p.langue = true; etoiles(a, t, 2.4); a.guirlande.p = [p.x, 0, 0]; a.guirlande.r = [0, p.tour, p.penche]; }
    } },
    // il jongle avec les cartes de notes... et tout s'envole
    cartes: { duree: 5, jouer(t, p, a) {
      const rate = passe(t, 2.4, 2.6);
      p.brasG = [.7 + sin(t * 9) * .25 * (1 - rate), -.9, 1.2]; p.brasD = [.7 - sin(t * 9) * .25 * (1 - rate), -.9, 1.2];
      p.bouche = t < 2.4 ? 'rire' : t < 3.8 ? 'o' : 'sourire'; p.regard = [sin(t * 4.5) * (1 - rate), .8 * (1 - rate)];
      a.cartes.forEach((c, i) => {
        c.cache = false;
        if (t < 2.4) { const an = t * 4.5 + i / 7 * 2 * PI; c.p = [sin(an) * .62, 1.5 + cos(an) * .55 + .3, .5]; c.r = [0, 0, -an]; return; }
        const k = passe(t, 2.4, 3.9 + i * .05), cote = (i - 3) * .38;
        c.p = [mix(sin(10.8 + i / 7 * 2 * PI) * .62, cote, k), mix(1.8 + cos(10.8 + i / 7 * 2 * PI) * .55, i === 3 ? 2.12 : .04, k) + sin(k * PI) * .6, i === 3 ? .45 : .5];
        c.r = [i === 3 ? 0 : -PI / 2 * k, 0, k * (i - 3) * 2.1 + (i === 3 ? .25 : 0)];
      });
      if (t > 3.8) { p.brasG = p.brasD = [.9, -.2, 1.7]; p.teteZ = .2; p.sourcils = [.05, 0]; p.ecrase = bond(t, 3.8, 4.3, -.05); }
    } },
    // la belle tarte à la crème... qui finit sur sa figure
    tarte: { duree: 5.2, jouer(t, p, a) {
      const saute = passe(t, 1.9, 2.2), vole = passe(t, 2, 2.9), colle = t > 2.9;
      p.brasG = p.brasD = [.4, mix(-1.35, -2.4, saute) * (colle ? .2 : 1), .55];
      p.bouche = t < 1.9 ? 'rire' : t < 2.9 ? 'o' : 'sourire'; p.x = t < 1.9 ? sin(t * 3) * .12 : 0; p.y = bond(t, 1.9, 2.4, .3);
      p.teteX = colle ? 0 : -.3 * saute; p.regard = [0, saute * (colle ? 0 : 1)];
      a.tarte.cache = colle;
      a.tarte.p = [p.x * (1 - vole), 1.22 + sin(vole * PI) * 1.35 + vole * .28, .62 - vole * .12]; a.tarte.r = [vole * (2 * PI - 1.55), 0, 0];
      p.creme = colle;
      if (colle) { p.ecrase = bond(t, 2.9, 3.3, .14); p.langue = t > 3.9; p.brasD = t > 3.9 ? [.9, -1.1, 2.1] : [.5, 0, .3]; p.teteZ = t > 3.9 ? sin(t * 6) * .08 : 0; }
    } },
    // la bûche lui échappe des mains, il jongle pour la rattraper
    buche: { duree: 5, jouer(t, p, a) {
      const jongle = t > 1.2 && t < 3.4, h = jongle ? abs(sin((t - 1.2) * 4.3)) : 0, par = passe(t, 3.4, 3.9);
      p.brasG = p.brasD = [.4, -1.3 - h * .5, .6];
      p.x = jongle ? sin((t - 1.2) * 4.3 * .5) * .35 : 0; p.bouche = jongle ? 'o' : t < 1.2 ? 'sourire' : 'triste';
      p.regard = [0, jongle ? 1 : -1 * par]; p.teteX = jongle ? -.22 : .22 * par;
      a.buche.cache = false;
      a.buche.p = [p.x * 1.5, mix(1.18 + h * 1.15, .14, par), mix(.62, .75, par)];
      a.buche.r = [0, 0, jongle ? (t - 1.2) * 4.3 : mix(9.46, 4 * PI, par)];
      if (t > 3.9) { p.brasG = p.brasD = [1.1, 0, .2]; p.sourcils = [.02, -.35]; }
    } },
    // le serveur très chic et son plateau de verres... patatras
    plateau: { duree: 5.6, jouer(t, p, a) {
      const vac = passe(t, 1.2, 2.6) * (1 - passe(t, 2.6, 2.7)), chute = passe(t, 2.6, 3.4), casse = t > 3.3;
      const bouge = sin(t * 10) * vac;
      p.brasD = [mix(1.4, 2.5, chute), mix(0, -.3, chute), mix(1.5, .4, chute)];
      p.brasG = t < 1.2 ? [.7, .1, 1.4] : [1.5 + bouge * .6, 0, .3];
      p.x = bouge * .18; p.penche = -bouge * .16;
      p.bouche = t < 1.2 ? 'sourire' : t < 3.9 ? 'o' : 'triste';
      p.ouvert = t < 1.2 ? .35 : casse && t < 3.9 ? 0 : 1.15;
      p.teteX = t < 1.2 ? -.2 : casse ? .2 : 0; p.regard = t < 1.2 ? [0, 0] : casse ? [.5, -1] : [1, .6];
      if (casse) { p.ecrase = bond(t, 3.3, 3.6, .12); p.y = bond(t, 3.3, 3.7, .18); }
      if (t > 4.1) { p.brasG = p.brasD = [.95, -.15, 1.7]; p.teteZ = .2; p.sourcils = [.04, -.3]; }
      const bord = [p.x + .78, 1.2 + sin(t * 3) * .02, .25], penche = bouge * .35;
      a.plateau.cache = false;
      a.plateau.p = [mix(bord[0], 1.05, chute), mix(bord[1], .05, chute) + sin(chute * PI) * .3, mix(bord[2], .2, chute)];
      a.plateau.r = [0, 0, chute ? chute * 2 * PI : -penche];
      a.verres.forEach((v, i) => {
        const dx = (i - 2) * .15, dz = (i % 2) * .14 - .07, k = passe(t, 2.6 + i * .07, 3.25 + i * .09);
        v.cache = k >= 1;
        v.p = [mix(bord[0] + dx * cos(penche) + bouge * .06, .3 + (i - 2) * .38, k), mix(bord[1] + .03 - dx * sin(penche), .05, k) + sin(k * PI) * (.55 + (i % 3) * .2), mix(bord[2] + dz, .55 + dz, k)];
        v.r = [k * (i - 2) * .6, 0, -penche + k * (i % 2 ? 4.2 : -4.2)];
      });
      a.eclats.forEach((e, i) => {
        const verre = i % 5, quand = 3.25 + verre * .09, k = passe(t, quand, quand + .5);
        e.cache = t < quand;
        const an = i * 2.4, loin = .12 + (i % 4) * .07;
        e.p = [.3 + (verre - 2) * .38 + sin(an) * loin * k, .04 + sin(k * PI) * (.2 + (i % 3) * .12), .55 + cos(an) * loin * k];
        e.r = [k * an + 1.5, an, k * 5 + i];
      });
      a.flaques.forEach((f, i) => {
        const k = passe(t, 3.3 + i * .09, 3.8 + i * .09);
        f.cache = k <= 0; f.p = [.3 + (i - 1.5) * .45, .015, .5 + (i % 2) * .15]; f.s = [.04 + k * .2, .006, .03 + k * .13];
      });
    } },
    // il traverse en courant, les bras chargés, et s'étale
    course: { duree: 3.2, jouer(t, p, a) {
      const chute = passe(t, 1.35, 1.6), releve = passe(t, 2.1, 2.4), k = chute - releve, pas = sin(t * 17) * (1 - k);
      p.tour = .85; p.y = abs(pas) * .14 + bond(t, 1.35, 1.65, .45);
      p.jambeG = [pas * .9, 0]; p.jambeD = [-pas * .9, 0]; p.bascule = mix(.18, 1.35, k);
      p.brasG = p.brasD = [.4, mix(-1.4, -2.7, k), mix(.5, .1, k)];
      p.bouche = k > .3 ? 'o' : 'rire'; p.ouvert = k > .3 ? 1.2 : 1;
      a.assiettes.slice(0, 5).forEach((x, i) => {
        const v = passe(t, 1.35, 2.1 + i * .08), c = i - 2;
        x.cache = false;
        x.p = [mix(.5, .5 + i * .2, v), mix(1.1 + i * .075, .05, v) + sin(v * PI) * (.8 + i * .22), mix(.45, c * .2, v)];
        x.r = [v * c, 0, v * 7];
      });
    } },
  };
  function etoiles(a, t, h) {
    a.etoiles.forEach((e, i) => { const an = t * 3.5 + i / 5 * 2 * PI; e.cache = false; e.p = [sin(an) * .6, h + sin(an * 2) * .06, cos(an) * .45]; e.r = [an, an, PI / 4]; });
  }

  // applique la pose aux articulations
  function poser(n, a, p) {
    n.pivot.p = [p.x, p.y, 0]; n.pivot.r = [0, p.tour, p.penche];
    n.pivot.s = [1 + p.ecrase * .7, 1 - p.ecrase, 1 + p.ecrase * .7];
    n.corps.r = [p.bascule, 0, 0];
    n.tete.r = [p.teteX, p.teteY, p.teteZ];
    for (const [cote, signe, bras] of [['G', -1, p.brasG], ['D', 1, p.brasD]]) {
      n['epaule' + cote].r = [bras[1], 0, signe * bras[0]];
      n['coude' + cote].r = [-bras[2] * .6, 0, signe * bras[2] * .55];
    }
    n.jambeG.r = [p.jambeG[0], 0, p.jambeG[1]]; n.jambeD.r = [p.jambeD[0], 0, p.jambeD[1]];
    for (const paup of [n.paupG, n.paupD]) paup.r = [mix(1.5, -.55, min(1.2, p.ouvert)), 0, 0];
    n.cilsG.cache = n.cilsD.cache = p.ouvert > .2; // yeux fermés : on voit les cils
    for (const iris of [n.irisG, n.irisD]) iris.p = [p.regard[0] * .032, p.regard[1] * .036, .075];
    n.sourcilG.p = [-.14, .23 + p.sourcils[0], .365]; n.sourcilD.p = [.14, .23 + p.sourcils[0], .365];
    n.sourcilG.r = [0, -.2, -p.sourcils[1]]; n.sourcilD.r = [0, .2, p.sourcils[1]];
    for (const [nom, bouche] of Object.entries(n.bouches)) bouche.cache = nom !== p.bouche;
    n.langue.cache = !p.langue; n.creme.cache = !p.creme;
    n.bonnet.p = [p.bonnetTravers * .12, .26 - p.bonnetBas * .2 + p.bonnetHaut, -.03 + p.bonnetBas * .09];
    n.bonnet.r = [p.bonnetBas * .22, p.bonnetHaut * 4, p.bonnetTravers * -.45];
    n.pans.forEach((pan, i) => { pan.r = [i ? -.05 : -.1, 0, i ? -.38 - p.pli : -.06]; });
    a.ombre.p = [p.x, .01, .05];
    const taille = max(.55, 1 - max(0, p.y) * .4);
    a.ombre.s = [.52 * taille, .004, .36 * taille];
  }

  // ---------- un lutin à l'écran ----------
  const actifs = new Set();
  let boucle = null, dernier = 0;

  function image(l, maintenant) {
    const gag = GAGS[l.gag];
    const t = max(0, (maintenant - l.depart) / 1000);
    const a = accessoires.liste || (accessoires.liste = accessoires());
    const n = personnage.liste || (personnage.liste = personnage());
    for (const x of Object.values(a).flat()) x.cache = true;
    a.ombre.cache = false;
    const p = poseNeutre();
    // petite vie permanente : il respire, cligne des yeux, son bonnet se balance
    p.ecrase = sin(t * 3) * .015; p.teteZ = sin(t * 1.7) * .05; p.pli = sin(t * 4) * .06;
    gag.jouer(t % gag.duree, p, a);
    if (p.ouvert > .5 && (t % 2.7) < .13) p.ouvert = 0;
    poser(n, a, p);
    dessiner([n.pivot, ...Object.values(a).flat()], { peau: jouer.peau, rouge: p.rouge });
    l.ctx.clearRect(0, 0, L, H);
    l.ctx.drawImage(toile, 0, 0);
  }

  function tourne(maintenant) {
    boucle = actifs.size ? requestAnimationFrame(tourne) : null;
    if (maintenant - dernier < 32) return; // 30 images par seconde suffisent
    dernier = maintenant;
    for (const l of actifs) {
      if (!l.canevas.isConnected) actifs.delete(l);
      else image(l, maintenant);
    }
  }

  // Dessine le lutin dans un canevas, en train de jouer une de ses gaffes.
  function jouer(canevas, gag, retard = 0) {
    try { if (!demarrer()) return false; } catch (e) { console.warn(e); gl = null; return false; }
    // la peau partage une même couleur, pour pouvoir la faire rougir d'un coup
    if (!jouer.peau) {
      jouer.peau = teinte(PEAU);
      const n = personnage.liste = personnage();
      const unifier = x => { if (x.couleur && String(x.couleur) === String(jouer.peau)) x.couleur = jouer.peau; x.e.forEach(unifier); };
      unifier(n.pivot);
    }
    canevas.width = L; canevas.height = H;
    const l = { canevas, gag: GAGS[gag] ? gag : 'coucou', depart: performance.now() + retard * 1000, ctx: canevas.getContext('2d') };
    actifs.add(l);
    if (!boucle) boucle = requestAnimationFrame(tourne);
    return true;
  }

  // une image précise d'une gaffe (pour vérifier)
  function figer(canevas, gag, t) {
    jouer(canevas, gag);
    const l = [...actifs].at(-1);
    actifs.delete(l);
    image(l, l.depart + t * 1000);
  }

  return { jouer, figer, GAGS: Object.keys(GAGS) };
})();
