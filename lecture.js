// Lit les cartes de notes montrées à la caméra.
// Chaque carte porte un carré noir contenant un motif 4x4 propre à sa note.
const Lecture = (() => {
  const CODES = [56342, 30984, 10472, 6904, 3016, 60583, 42315, 15135, 39511, 48850]; // notes 1 à 10

  // gris : Uint8 (largeur × hauteur). Rend les notes visibles, sans doublon.
  function lire(gris, l, h) {
    const sombre = seuiller(gris, l, h);
    const vu = new Uint8Array(l * h);
    const pile = new Int32Array(l * h);
    const trouvees = new Set();
    for (let depart = 0; depart < l * h; depart++) {
      if (!sombre[depart] || vu[depart]) continue;
      // rassemble la tache sombre
      let n = 0, lu = 0, sx = 0, sy = 0;
      pile[n++] = depart;
      vu[depart] = 1;
      while (lu < n) {
        const p = pile[lu++], x = p % l, y = (p / l) | 0;
        sx += x; sy += y;
        if (x > 0 && sombre[p - 1] && !vu[p - 1]) { vu[p - 1] = 1; pile[n++] = p - 1; }
        if (x < l - 1 && sombre[p + 1] && !vu[p + 1]) { vu[p + 1] = 1; pile[n++] = p + 1; }
        if (y > 0 && sombre[p - l] && !vu[p - l]) { vu[p - l] = 1; pile[n++] = p - l; }
        if (y < h - 1 && sombre[p + l] && !vu[p + l]) { vu[p + l] = 1; pile[n++] = p + l; }
      }
      if (n < 250) continue;
      const coins = trouverCoins(pile, n, l, sx / n, sy / n);
      if (!coins) continue;
      const note = decoder(gris, l, h, coins);
      if (note) trouvees.add(note);
    }
    return [...trouvees];
  }

  // Noir = nettement plus sombre que son voisinage (supporte un éclairage inégal).
  function seuiller(gris, l, h) {
    const somme = new Float64Array((l + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let ligne = 0;
      for (let x = 0; x < l; x++) {
        ligne += gris[y * l + x];
        somme[(y + 1) * (l + 1) + x + 1] = somme[y * (l + 1) + x + 1] + ligne;
      }
    }
    const r = Math.round(l / 12);
    const sortie = new Uint8Array(l * h);
    for (let y = 0; y < h; y++) {
      const haut = Math.max(0, y - r), bas = Math.min(h, y + r + 1);
      for (let x = 0; x < l; x++) {
        const g = Math.max(0, x - r), d = Math.min(l, x + r + 1);
        const total = somme[bas * (l + 1) + d] - somme[haut * (l + 1) + d] - somme[bas * (l + 1) + g] + somme[haut * (l + 1) + g];
        sortie[y * l + x] = gris[y * l + x] * (bas - haut) * (d - g) < total * 0.82 ? 1 : 0;
      }
    }
    return sortie;
  }

  function trouverCoins(pile, n, l, cx, cy) {
    const plusLoin = mesure => {
      let meilleur = -Infinity, point = null;
      for (let i = 0; i < n; i++) {
        const x = pile[i] % l, y = (pile[i] / l) | 0;
        const v = mesure(x, y);
        if (v > meilleur) { meilleur = v; point = [x, y]; }
      }
      return point;
    };
    const a = plusLoin((x, y) => (x - cx) ** 2 + (y - cy) ** 2);
    const c = plusLoin((x, y) => (x - a[0]) ** 2 + (y - a[1]) ** 2);
    const cote = (x, y) => (c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0]);
    const b = plusLoin(cote);
    const d = plusLoin((x, y) => -cote(x, y));
    const coins = [a, b, c, d].sort((p, q) => Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(q[1] - cy, q[0] - cx));
    const cotes = coins.map((p, i) => Math.hypot(p[0] - coins[(i + 1) % 4][0], p[1] - coins[(i + 1) % 4][1]));
    if (Math.min(...cotes) < 24 || Math.max(...cotes) > 2.2 * Math.min(...cotes)) return null;
    return coins;
  }

  // Du carré unité vers le quadrilatère vu par la caméra (corrige l'inclinaison).
  function projection([p0, p1, p2, p3]) {
    const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], sx = p0[0] - p1[0] + p2[0] - p3[0];
    const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], sy = p0[1] - p1[1] + p2[1] - p3[1];
    const den = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
    return (u, v) => {
      const w = g * u + k * v + 1;
      return [((p1[0] - p0[0] + g * p1[0]) * u + (p3[0] - p0[0] + k * p3[0]) * v + p0[0]) / w,
              ((p1[1] - p0[1] + g * p1[1]) * u + (p3[1] - p0[1] + k * p3[1]) * v + p0[1]) / w];
    };
  }

  function decoder(gris, l, h, coins) {
    const vers = projection(coins);
    const valeur = (u, v) => {
      const [x, y] = vers(u, v);
      const xi = Math.round(x), yi = Math.round(y);
      return xi >= 0 && yi >= 0 && xi < l && yi < h ? gris[yi * l + xi] : 255;
    };
    const cases = [];
    for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
      let s = 0;
      for (const [du, dv] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) s += valeur((i + du) / 6, (j + dv) / 6);
      cases.push(s / 5);
    }
    const min = Math.min(...cases), max = Math.max(...cases);
    if (max - min < 45) return null;
    const seuil = (min + max) / 2;
    for (let k = 0; k < 36; k++) {
      const i = k % 6, j = (k / 6) | 0;
      if ((i === 0 || j === 0 || i === 5 || j === 5) && cases[k] > seuil) return null; // le cadre doit être noir
    }
    const motif = (x, y) => (cases[(y + 1) * 6 + x + 1] < seuil ? 1 : 0);
    // essaie les 4 rotations, avec ou sans miroir ; tolère une case mal lue
    for (const miroir of [false, true]) {
      for (let tour = 0; tour < 4; tour++) {
        let code = 0;
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          let [a, b] = [miroir ? 3 - x : x, y];
          for (let t = 0; t < tour; t++) [a, b] = [b, 3 - a];
          code |= motif(a, b) << (y * 4 + x);
        }
        for (let n = 0; n < 10; n++) {
          let ecart = code ^ CODES[n];
          if ((ecart & (ecart - 1)) === 0) return n + 1;
        }
      }
    }
    return null;
  }

  // Analyse l'image courante d'une vidéo.
  let toile;
  function lireVideo(video) {
    if (!video.videoWidth) return [];
    toile ||= document.createElement('canvas');
    const l = Math.min(1280, video.videoWidth), h = Math.round(video.videoHeight * l / video.videoWidth);
    toile.width = l; toile.height = h;
    const ctx = toile.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, l, h);
    const { data } = ctx.getImageData(0, 0, l, h);
    const gris = new Uint8Array(l * h);
    for (let i = 0; i < gris.length; i++) gris[i] = (data[4 * i] * 3 + data[4 * i + 1] * 6 + data[4 * i + 2]) / 10;
    return lire(gris, l, h);
  }

  return { CODES, lire, lireVideo };
})();
if (typeof module !== 'undefined') module.exports = Lecture;
