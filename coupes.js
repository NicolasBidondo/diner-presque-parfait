// Où couper une vidéo sans couper la parole : seulement dans un silence entre deux phrases.
const Coupes = (() => {
  const PAUSE = 0.6; // secondes de silence qui séparent deux phrases
  const MIN = 3, VISE = 10, ABSOLU = 18;

  // Tout ce qui s'entend : les mots (et les rires), sinon les passages entiers.
  const sons = fiche => [...(fiche.mots?.length ? fiche.mots : fiche.segments || []), ...(fiche.eclats || [])]
    .filter(x => x.f > x.d).sort((a, b) => a.d - b.d);

  // Les blocs de parole : les sons proches les uns des autres sont recollés.
  function phrases(fiche) {
    const blocs = [];
    for (const son of sons(fiche)) {
      const dernier = blocs.at(-1);
      if (dernier && son.d - dernier.f < PAUSE) dernier.f = Math.max(dernier.f, son.f);
      else blocs.push({ d: son.d, f: son.f });
    }
    return blocs;
  }

  // Un extrait qui contient [de, a] et finit toujours sur un silence.
  function couper(fiche, de, a, max = VISE, absolu = Math.max(ABSOLU, max)) {
    const blocs = phrases(fiche);
    const plancher = fiche.debut || 0;
    if (!blocs.length) return { debut: de, fin: Math.min(Math.max(a, de + MIN), de + max) };
    let i = blocs.findIndex(b => b.f > de + 0.05);
    if (i < 0) i = blocs.length - 1;
    // début de la phrase en cours, sauf si elle a commencé bien avant : alors au mot demandé
    let debut = blocs[i].d;
    if (de - debut > 2) debut = (sons(fiche).find(s => s.d >= de - 0.1) || blocs[i]).d;
    let k = i;
    while (k < blocs.length - 1 && (blocs[k].f < a - 0.2 || blocs[k].f - debut < MIN)) k++;
    let fin = blocs[k].f;
    // trop long : on enlève le début, la chute reste
    while (i < k && fin - debut > max && fin - blocs[i + 1].d >= MIN) debut = blocs[++i].d;
    if (fin - debut > absolu) { // un monologue sans respirer : on repart d'entre deux mots
      debut = sons(fiche).find(s => s.d >= fin - absolu)?.d ?? fin - absolu;
    }
    const suivant = sons(fiche).find(s => s.d >= fin)?.d ?? Infinity;
    const avant = sons(fiche).filter(s => s.f <= debut).at(-1)?.f ?? 0;
    return { debut: Math.max(plancher, avant, debut - 0.2), fin: fin + Math.min(0.4, (suivant - fin) * 0.8) }; // jamais sur le mot suivant
  }

  // Trop long au total : on raccourcit les plus longs, toujours à un silence.
  function tenir(extraits, fiches, budget) {
    const duree = e => e.fin - e.debut;
    const bloques = new Set();
    while (extraits.reduce((t, e) => t + duree(e), 0) > budget) {
      const e = extraits.filter(x => !bloques.has(x)).sort((x, y) => duree(y) - duree(x))[0];
      if (!e) break;
      const debut = phrases(fiches[e.cle]).map(b => b.d).find(d => d > e.debut + 0.6 && d < e.fin - MIN);
      if (debut) e.debut = debut - 0.15; else bloques.add(e);
    }
  }

  // Les rires et les cris : un son nettement plus fort que la parole, là où aucun mot n'est reconnu.
  function eclats(niveaux, pas, mots) {
    const parles = niveaux.filter((_, i) => mots.some(m => m.d < (i + 1) * pas && m.f > i * pas));
    const tries = [...(parles.length ? parles : niveaux)].sort((a, b) => a - b);
    const seuil = Math.max(0.04, (tries[Math.floor(tries.length / 2)] || 0) * 1.4);
    const trouves = [];
    niveaux.forEach((n, i) => {
      const d = i * pas, f = d + pas;
      if (n < seuil || mots.some(m => m.d < f - 0.05 && m.f > d + 0.05)) return;
      const dernier = trouves.at(-1);
      if (dernier && d - dernier.f < 0.35) dernier.f = f;
      else trouves.push({ d, f });
    });
    return trouves.filter(x => x.f - x.d >= 0.55);
  }

  // Un avis en entier : du premier au dernier mot de la réponse, sans rien couper.
  function reponseEntiere(fiche) {
    const debut = fiche.debut || 0;
    const parle = sons(fiche).filter(s => s.f > debut + 0.1);
    if (!parle.length) return { debut, fin: Infinity }; // pas écoutée : toute la réponse
    return { debut: Math.max(debut, parle[0].d - 0.4), fin: parle.at(-1).f + 1 };
  }

  // Un extrait déjà choisi, élargi pour ne jamais commencer ni finir au milieu d'une phrase.
  function elargir(fiche, debut, fin) {
    const passages = (fiche.segments || []).filter(s => s.f > s.d);
    let d = debut, f = fin;
    for (const s of passages) {
      if (s.d < d && s.f > d + 0.05) d = Math.max(debut - 8, s.d - 0.15);
      if (s.d < f - 0.05 && s.f > f) f = Math.min(fin + 8, s.f + 0.4);
    }
    return { debut: Math.max(0, d), fin: f };
  }

  return { couper, tenir, phrases, eclats, reponseEntiere, elargir };
})();
if (typeof module !== 'undefined') module.exports = Coupes;
