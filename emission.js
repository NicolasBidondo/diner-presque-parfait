// L'émission du 24 : les soirées dans l'ordre, et le classement qui évolue après chacune.
const LONGUEUR_VIDEO = 30; // secondes : une vidéo de la soirée plus courte passe en entier
const virgule = n => n.toFixed(1).replace('.', ',');

// Le son des avis, nettement plus fort : un ampli, et un limiteur pour ne pas saturer.
const Ampli = (() => {
  const FORT = 5; // les apartés devant la tablette, enregistrés de loin
  let ctx;
  // À appeler au toucher d'un bouton : la tablette n'autorise le son qu'à ce moment-là.
  function reveiller() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running') ctx.resume();
    } catch { /* sans ampli, le son reste normal */ }
  }
  function regler(video, niveau) {
    if (!video.ampli && ctx?.state === 'running') {
      try {
        const source = ctx.createMediaElementSource(video);
        const gain = ctx.createGain(), limiteur = ctx.createDynamicsCompressor();
        source.connect(gain); gain.connect(limiteur); limiteur.connect(ctx.destination);
        video.ampli = { gain, limiteur };
      } catch { /* déjà branchée ou refusé : son normal */ }
    }
    if (!video.ampli) { video.volume = Math.min(1, niveau); return; }
    video.volume = 1;
    const { gain, limiteur } = video.ampli, fort = niveau > 1;
    gain.gain.value = niveau;
    limiteur.threshold.value = fort ? -20 : 0;
    limiteur.ratio.value = fort ? 12 : 1;
    limiteur.knee.value = fort ? 6 : 0;
    limiteur.attack.value = 0.003;
    limiteur.release.value = 0.25;
  }
  return { FORT, reveiller, regler };
})();

async function emission() {
  const cles = new Set(await Stockage.cles());
  const disponibles = DATES.map((_, s) => s).filter(s => prisesDe(cles, s).length || [...cles].some(c => c.startsWith(`${s}-`)));
  const prets = {};
  for (const s of disponibles) prets[s] = !!(await Montage.enCours(s, cles));
  const aPreparer = disponibles.filter(s => !prets[s]);
  // les réactions du père Noël aux notes qui détonnent, enregistrées à part (sans refaire le montage)
  const sansPiques = [];
  if (config.voix) for (const s of disponibles) if (!(await Piques.pretes(s)) || !(await Transitions.pretes(s, cles))) sansPiques.push(s);
  ecran.innerHTML = `<div class="page">
    <div class="entete"><button data-aller="#/">← Retour</button><h2>L’émission</h2></div>
    <p class="doux">${disponibles.length ? 'Attention : les notes se découvrent pendant la vidéo. À garder pour le 24.' : 'Rien à diffuser pour l’instant : rien n’a encore été filmé.'}</p>
    <div class="entete">
      <button id="preparer" ${aPreparer.length || sansPiques.length ? '' : 'disabled'}>✨ Préparer le montage (internet)</button>
      <button class="principal" id="tout" ${disponibles.length ? '' : 'disabled'}>▶ Lancer toute l’émission</button>
    </div>
    <p id="avance"></p>
    <div class="grille">${disponibles.map(s => `<button class="carte ${prets[s] ? 'finie' : ''}" data-revoir="${s}"><span class="date">${DATES[s]}</span><span class="equipe">${html(cuisine(s))}</span><span class="nom">${html(prenoms(s))}</span><span class="etat">${prets[s] ? '✓ Montage prêt' : 'Pas encore montée (sans voix off)'}</span></button>`).join('')}</div>
  </div>`;
  const lancer = (soirs, entiere) => (Ampli.reveiller(), true) && confirm('Les notes seront visibles à l’écran. Lancer la vidéo ?') && diffuser(soirs, cles, entiere);
  document.getElementById('tout').onclick = () => lancer(disponibles, true);
  ecran.querySelectorAll('[data-revoir]').forEach(bouton => bouton.onclick = () => lancer([Number(bouton.dataset.revoir)], false));

  const bouton = document.getElementById('preparer'), avance = document.getElementById('avance');
  bouton.onclick = async () => {
    const empeche = await Direct.empechement();
    if (empeche) return void (avance.textContent = `Pas possible : ${empeche}.`);
    bouton.disabled = true;
    const veille = await resterAllume();
    let sourdes = 0;
    try {
      for (const [rang, s] of aPreparer.entries()) {
        sourdes += await Montage.preparer(s, cles, etape => { avance.textContent = `Soirée ${rang + 1} sur ${aPreparer.length} : ${etape}… Restez sur cet écran.`; });
      }
      for (const s of sansPiques) {
        avance.textContent = `${DATES[s]} : le père Noël réagit aux notes et prépare ses liaisons… Restez sur cet écran.`;
        await Piques.preparer(s);
        await Transitions.preparer(s, cles);
      }
      if (!avance.isConnected) return;
      await emission();
      message(sourdes ? `Montage prêt, mais ${sourdes} vidéo(s) n’ont pas pu être écoutées.` : 'Montage prêt !');
    } catch (e) {
      avance.textContent = `Le montage s’est arrêté : ${e.message}. Touchez de nouveau pour reprendre.`;
      bouton.disabled = false;
    } finally { veille?.release(); }
  };
}

const moyenne = liste => (liste.length ? liste.reduce((a, b) => a + b, 0) / liste.length : null);

// Les liaisons du père Noël : il annonce chaque critère et passe la parole à chaque équipe.
const Transitions = (() => {
  const AVIS = [
    n => `Et maintenant, l’avis de ${n}.`,
    n => `Voyons ce qu’en pensent ${n}.`,
    n => `Au tour de ${n}. Je vous écoute !`,
    n => `${n}, à vous la parole.`,
  ];
  const CRITERES = {
    'La cuisine': 'Passons aux choses sérieuses : la cuisine !',
    'La table': 'Et la table, alors ? Voyons un peu cette décoration.',
    'L’animation': 'Place à l’animation de la soirée !',
  };
  const avis = (s, r) => {
    const n = Direct.sansPiege(config.membres[r.j]);
    return r.q === Montage.SECRET ? `Et pour finir, un petit secret de ${n}…` : AVIS[(s + r.j + r.q) % AVIS.length](n);
  };
  const critere = titre => CRITERES[titre] || `Passons à ${titre.toLowerCase()} !`;
  // Le commentaire du classement, selon la place que l'équipe du soir vient de prendre.
  const RANGS = ['', 'première', 'deuxième', 'troisième', 'quatrième', 'cinquième'];
  function classement(s, avant, globale, criteres = []) {
    const pique = strateges(s, avant, globale, criteres);
    return placeDuSoir(s, avant, globale, !pique) + pique; // les stratèges remplacent le rappel de la lanterne rouge
  }
  // La dernière soirée : la lanterne rouge a-t-elle sabordé les notes pour s'en sortir ?
  function strateges(s, avant, globale, criteres) {
    const liste = ordonner(avant).filter(x => x.score !== null);
    if (s !== DATES.length - 1 || liste.length < 2) return '';
    const lanterne = liste.filter(x => rangDe(liste, x) === rangDe(liste, liste.at(-1)));
    const equipes = new Set(lanterne.map(x => config.ordre[x.s]));
    const donnees = criteres.flatMap(c => c.notes);
    const leurs = moyenne(donnees.filter(n => equipes.has(n.j)).map(n => n.note));
    const autres = moyenne(donnees.filter(n => !equipes.has(n.j)).map(n => n.note));
    if (leurs === null || autres === null || autres - leurs < 1.5) return '';
    const apres = ordonner({ ...avant, [s]: globale }).filter(x => x.score !== null);
    const toujours = lanterne.every(x => rangDe(apres, apres.find(y => y.s === x.s)) === rangDe(apres, apres.at(-1)));
    const noms = lanterne.map(x => Direct.sansPiege(x.nom)).join(', et ');
    return toujours
      ? ` Et ${noms}, les grands stratèges : des notes riquiqui pour ne pas finir derniers… raté ! Échauffez vos cordes vocales… et vos jambes !`
      : ` Et ${noms} : des notes riquiqui pour sauver leur peau… et ça a marché ! Petits malins, le père Noël a tout noté.`;
  }
  // Tout au long de l'émission, le père Noël chambre la lanterne rouge avec le gage du réveillon.
  const CHAMBRAGES = [
    d => ` Et pendant ce temps, ${d}… toujours à la dernière place ! Commencez à chercher une chanson, on ne sait jamais.`,
    d => ` Et ${d}, toujours lanterne rouge… À votre place, je commencerais à répéter une petite chorégraphie !`,
    d => ` Pendant ce temps, ${d} sont toujours derniers. Un, deux, trois, quatre… on s’échauffe pour le réveillon ?`,
    d => ` Quant à ${d}… toujours en bas du classement. Le micro du réveillon vous attend !`,
  ];
  function placeDuSoir(s, avant, globale, avecRappel) {
    const n = Direct.sansPiege(prenoms(s));
    const precedents = Object.values(avant).filter(x => x !== null && x !== undefined);
    const apres = ordonner({ ...avant, [s]: globale }).filter(x => x.score !== null);
    const rang = rangDe(apres, apres.find(x => x.s === s));
    const exAequo = apres.filter(x => x.s !== s && x.score.toFixed(1) === globale.toFixed(1)).length > 0;
    const derniers = apres.filter(x => rangDe(apres, x) === rangDe(apres, apres.at(-1)));
    const rappel = !avecRappel || derniers.some(x => x.s === s) ? '' : CHAMBRAGES[s % CHAMBRAGES.length](derniers.map(x => Direct.sansPiege(x.nom)).join(', et '));
    if (!precedents.length) return `Premier classement : ${n} ouvrent le bal avec ${virgule(globale)} sur 10. Facile d’être premiers quand on est tout seuls !`;
    if (rang === 1 && exAequo) return `Égalité en tête ! ${n} rejoignent les leaders. Ça va chauffer au chalet !${rappel}`;
    if (rang === 1) return `Ho ho ho ! ${n} prennent la tête du classement ! Les anciens leaders peuvent ranger leur couronne.${rappel}`;
    if (rang === apres.length) return `Aïe aïe aïe… ${n} se retrouvent bons derniers. Pour l’instant, c’est vous qui chantez et dansez au réveillon… Révisez vos paroles !`;
    if (rang === 2) return `${n} montent sur le podium, à la deuxième place. Si près de la couronne !${rappel}`;
    return `${n} se glissent à la ${RANGS[rang] || `${rang}e`} place. Ni gloire, ni gage… pour l’instant !${rappel}`;
  }

  // Avant la dernière soirée : la lanterne rouge a encore une chance.
  function derniereChance(s, avant) {
    const liste = ordonner(avant).filter(x => x.score !== null);
    if (s !== DATES.length - 1 || liste.length < 2) return '';
    const derniers = liste.filter(x => rangDe(liste, x) === rangDe(liste, liste.at(-1))).map(x => Direct.sansPiege(x.nom)).join(', et ');
    return `Dernière soirée ! ${derniers}, vous êtes la lanterne rouge… mais il vous reste encore une chance d’échapper à la chanson et à la chorégraphie du réveillon. Tout se joue ce soir, avec ${Direct.sansPiege(prenoms(s))} aux fourneaux !`;
  }
  // Le gage : l'équipe dernière chante, avec chorégraphie, au réveillon.
  const GAGE = 'une chanson, avec chorégraphie, ce soir au réveillon';
  function gage(derniers) {
    const noms = derniers.map(x => Direct.sansPiege(x.nom)).join(', et ');
    return derniers.length === 1
      ? `Annonce officielle du père Noël. Bons derniers : ${noms} ! Votre gage : ${GAGE} ! Échauffez vos voix et vos jambes… Joyeux Noël à tous !`
      : `Annonce officielle du père Noël : égalité tout en bas ! ${noms}, vous chanterez ensemble : ${GAGE} ! Joyeux Noël à tous !`;
  }
  let table = null;
  const lire = async () => table || (table = (await Stockage.lireTransitions()) || {});
  async function textes(s, cles) {
    const t = new Set(config.questions.filter(q => q.note).map(q => critere(q.titre)));
    for (const r of (await Montage.matiere(s, cles)).reponses) t.add(avis(s, r));
    const avant = {};
    for (let k = 0; k < s; k++) avant[k] = (await notesDe(k)).globale;
    const { globale, criteres } = await notesDe(s);
    if (globale !== null) t.add(classement(s, avant, globale, criteres));
    if (derniereChance(s, avant)) t.add(derniereChance(s, avant));
    // l'annonce finale du gage, d'après toutes les soirées notées
    const tous = {};
    for (let k = 0; k < DATES.length; k++) tous[k] = (await notesDe(k)).globale;
    const final = ordonner(tous).filter(x => x.score !== null);
    if (final.length > 1) t.add(gage(final.filter(x => rangDe(final, x) === rangDe(final, final.at(-1)))));
    return [...t];
  }
  const pretes = async (s, cles) => { const deja = await lire(); return (await textes(s, cles)).every(t => deja[t]); };
  // Les voix enregistrées d'avance (internet), gardées pour toutes les soirées.
  async function preparer(s, cles) {
    const deja = await lire(), cle = await Direct.lireCles();
    for (const t of await textes(s, cles)) {
      if (deja[t]) continue;
      deja[t] = await Direct.parler(t, cle);
      await Stockage.ecrireTransitions(deja);
    }
  }
  return { avis, critere, classement, derniereChance, gage, lire, pretes, preparer };
})();

// Une note qui détonne (3 points ou plus d'écart avec la moyenne des autres) : le père Noël s'en mêle.
const Piques = (() => {
  const ECART = 3;
  const GENEREUX = [
    (n, note, m, c) => `${n}, ${note} sur 10 pour ${c} ? Les autres sont autour de ${m}… Vous avez été bizarrement beaucoup trop généreux ! On vous a promis une part de bûche en plus ?`,
    (n, note, m) => `Ho ho ho ! ${n}, ${note} sur 10 ? Bizarrement généreux, tout ça… Les autres sont autour de ${m}. Ça sent l’arrangement entre amis !`,
    (n, note, m) => `Tiens, tiens… ${n} met ${note} quand les autres mettent ${m}. Beaucoup trop généreux ! Le père Noël n’est pas dupe.`,
  ];
  const DUR = [
    (n, note, m, c) => `${n}, ${note} sur 10 pour ${c} ? Les autres sont autour de ${m}… Vous avez été bizarrement trop durs ! Une vieille rancune, peut-être ?`,
    (n, note, m) => `Ho ho ho ! ${n}, seulement ${note} ? Bizarrement sévères, encore une fois… Les autres sont autour de ${m}. Un peu de charbon dans vos souliers ?`,
    (n, note, m) => `Aïe ! ${n} met ${note} quand les autres mettent ${m}. Bien trop durs ! Le père Noël note tout dans son grand livre.`,
  ];
  // Pour chaque critère, la note la plus éloignée des autres, si l'écart est assez grand.
  function trouver(s, criteres) {
    const piques = {};
    for (const c of criteres) {
      if (c.notes.length < 3) continue;
      let pire = null;
      for (const n of c.notes) {
        const autres = moyenne(c.notes.filter(x => x !== n).map(x => x.note));
        const ecart = n.note - autres;
        if (Math.abs(ecart) >= ECART && (!pire || Math.abs(ecart) > Math.abs(pire.ecart))) pire = { ...n, ecart, autres };
      }
      if (!pire) continue;
      const modeles = pire.ecart > 0 ? GENEREUX : DUR;
      const texte = modeles[(s + c.q + pire.j) % modeles.length](Direct.sansPiege(config.membres[pire.j]), pire.note, Math.round(pire.autres), c.titre.toLowerCase());
      piques[c.q] = { j: pire.j, genereux: pire.ecart > 0, texte };
    }
    return piques;
  }
  const signature = piques => Object.values(piques).map(p => p.texte).join('|');
  async function pretes(s) {
    const gardees = await Stockage.lirePiques(s);
    return !!gardees && gardees.signature === signature(trouver(s, (await notesDe(s)).criteres));
  }
  // La voix, enregistrée d'avance (internet) ; sans elle, la pique s'affiche en sous-titre.
  async function preparer(s) {
    const piques = trouver(s, (await notesDe(s)).criteres), cles = await Direct.lireCles();
    for (const p of Object.values(piques)) p.son = await Direct.parler(p.texte, cles);
    await Stockage.ecrirePiques(s, { signature: signature(piques), piques });
  }
  async function pour(s, criteres) {
    const piques = trouver(s, criteres), gardees = await Stockage.lirePiques(s);
    for (const [q, p] of Object.entries(piques)) if (gardees?.piques[q]?.texte === p.texte) p.son = gardees.piques[q].son;
    return piques;
  }
  return { pretes, preparer, pour };
})();

// Les notes d'une soirée : par critère, la moyenne des équipes ; la note globale, la moyenne des critères.
async function notesDe(s) {
  const criteres = [];
  for (const [q, question] of config.questions.entries()) {
    if (!question.note) continue;
    const notes = [];
    for (const j of jurys(s)) {
      const r = await Stockage.lire(`${s}-${j}-${q}`);
      if (r && r.note !== null) notes.push({ j, note: r.note });
    }
    criteres.push({ q, titre: question.titre, notes, moyenne: moyenne(notes.map(n => n.note)) });
  }
  return { criteres, globale: moyenne(criteres.filter(c => c.moyenne !== null).map(c => c.moyenne)) };
}

// Les cinq équipes qui cuisinent : les mieux notées d'abord, puis celles qui attendent encore, dans l'ordre des soirées.
function ordonner(scores) {
  return DATES.map((_, s) => ({ s, nom: prenoms(s), score: scores[s] ?? null }))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.s - b.s);
}
const rangDe = (liste, ligne) => liste.findIndex(x => x.score?.toFixed(1) === ligne.score.toFixed(1)) + 1;

async function diffuser(soirs, cles, entiere) {
  const sequences = [];
  const carton = (sur, grand, voix = '', duree = 3500, potin = '', soustitre = '') => sequences.push({ sur, grand, voix, duree, potin, soustitre });
  const dit = phrase => phrase?.son || '';
  const avecLutin = (...apparition) => { sequences.at(-1).lutin = apparition; };
  const scores = {};
  const liaisons = await Transitions.lire();
  const liaison = texte => ({ texte, son: liaisons[texte] || null });
  // Revoir une seule soirée : le classement tient compte des soirées d'avant.
  for (let s = 0; s < soirs[0]; s++) scores[s] = (await notesDe(s)).globale;
  if (entiere) {
    carton('Spécial Noël en famille', 'Le Dîner Presque Parfait', Voix.replique('ouverture'), 4000);
    avecLutin('joie', 'C’est parti !', 'droite');
  }
  for (const s of soirs) { // toujours dans l'ordre des dates
    const matiere = await Montage.matiere(s, cles);
    const montage = (await Montage.enCours(s, cles)) || Montage.automatique(matiere);
    const { criteres, globale } = await notesDe(s);
    const piques = await Piques.pour(s, criteres);
    carton(`${DATES[s]} · ${cuisine(s)} aux fourneaux`, prenoms(s), montage.intro ? dit(montage.intro) : Voix.replique('soiree', prenoms(s), s), 3000, config.anecdotes[s], montage.intro?.texte);
    avecLutin('coucou', Lutin.auHasard(['Qui va trembler ?', 'J’ai tout filmé !', 'Accrochez-vous !']), s % 2 ? 'droite' : 'gauche');
    const chance = Transitions.derniereChance(s, scores);
    if (chance) {
      const dite = liaison(chance);
      carton('Avant la dernière soirée', '🏮 La lanterne rouge', dite.son || '', 4000, '', dite.texte);
      avecLutin('malin', 'Suspense !', 'droite');
    }

    const aparte = (cle, question, avecNote) => {
      const r = matiere.reponses.find(x => x.cle === cle);
      // l'avis en entier, jamais coupé
      if (r) sequences.push({ cle, transition: liaison(Transitions.avis(s, r)), ...Coupes.reponseEntiere(r.fiche), question, note: avecNote ? r.fiche.note : null, jury: config.membres[r.j], titre: config.equipes[r.j] });
    };
    // Avant les évaluations : l'annonce du menu, puis les préparatifs.
    const saisi = config.menus[s] || {};
    const carte = await Stockage.lireCarte(s);
    const plats = ['entree', 'plat', 'dessert'].map((nom, k) => saisi[nom] || carte?.plats[k] || montage.menu?.plats[k] || '');
    // la carte en photo, présentée par le père Noël ; puis, s'il y en a une, l'annonce filmée
    if (carte?.images.length) {
      sequences.push({ photosMenu: carte.images, plats, voix: carte.son || '', soustitre: carte.presentation, duree: Math.max(7000, carte.images.length * 4000) });
    }
    if (montage.menu) sequences.push({ ...montage.menu, carte: plats });
    else if (plats.some(Boolean) && !carte?.images.length) sequences.push({ carteSeule: plats, duree: 6000 });
    const scene = id => {
      const moment = montage.moments[id];
      if (!moment) return;
      const titre = SCENES.find(x => x.id === id).titre, phrase = moment.narration;
      // la voix off raconte sur les images, puis on entend parfois la scène
      if (moment.fond) sequences.push({ fond: moment.fond, titreMoment: titre, voix: dit(phrase), soustitre: phrase?.texte || '', duree: 3500 });
      if (moment.direct) sequences.push({ ...moment.direct, question: titre });
      // raconté mais pas montré : après la voix off, la vidéo elle-même, avec son son
      else if (moment.fond) sequences.push({ cle: moment.fond, debut: 0, fin: Infinity, question: titre });
    };
    scene('cuisine');
    if (montage.prepa) sequences.push({ ...montage.prepa, question: 'En cuisine' });
    for (const bloc of Montage.BLOCS) {
      const critere = criteres.find(c => c.q === bloc.q);
      const filmes = bloc.moments.filter(id => montage.moments[id]);
      const avis = matiere.reponses.filter(r => r.q === bloc.q);
      if (!critere || (!filmes.length && !avis.length)) continue;
      const depart = sequences.length;
      // le père Noël annonce le critère
      const annonce = liaison(Transitions.critere(critere.titre));
      carton(`${DATES[s]}`, critere.titre, annonce.son || '', 2500, '', annonce.texte);
      filmes.forEach(scene);
      avis.forEach(r => aparte(r.cle, critere.titre, true));
      if (sequences[depart]) sequences[depart].traversee = Lutin.auHasard(['joie', 'choc', 'malin']); // le lutin annonce le critère suivant
      if (critere.moyenne !== null) {
        const pique = piques[bloc.q];
        sequences.push({ moyenne: critere.moyenne, critere: critere.titre, notes: critere.notes.map(n => ({ nom: config.membres[n.j], note: n.note, ecart: pique?.j === n.j, image: matiere.reponses.find(r => r.j === n.j && r.q === bloc.q)?.fiche.image })), duree: 4500 });
        // la note qui détonne : le père Noël réagit, sur le même écran
        if (pique) sequences.push({ ...sequences.at(-1), pique, voix: pique.son || '', soustitre: pique.texte, duree: Math.max(5000, pique.texte.length * 70) });
      }
    }
    if (montage.secret) aparte(montage.secret, 'Entre nous', false);
    if (globale === null) continue;
    sequences.push({ bilan: criteres, globale, nom: prenoms(s), date: DATES[s], voix: dit(montage.conclusion), soustitre: montage.conclusion?.texte || '', duree: 10000 }); // le temps de bien lire le bilan
    // l'équipe du soir part du bas, pour qu'on la voie grimper
    const avant = ordonner(scores).sort((a, b) => (a.s === s) - (b.s === s));
    const commentaire = liaison(Transitions.classement(s, scores, globale, criteres));
    scores[s] = globale;
    sequences.push({ avant, apres: ordonner(scores), nouveau: s, voix: commentaire.son || Voix.replique('devoile'), soustitre: commentaire.texte, duree: 7000 });
  }
  // Après la dernière soirée : les champions, puis l'annonce officielle du bon dernier.
  const resultats = ordonner(scores).filter(x => x.score !== null);
  if (entiere && resultats.length) {
    const premiers = resultats.filter(x => rangDe(resultats, x) === 1);
    const derniers = resultats.filter(x => rangDe(resultats, x) === rangDe(resultats, resultats.at(-1)));
    // À égalité : une annonce commune, puis les noms de chacun.
    const annonce = (seul, exAequo, liste) => (liste.length === 1 ? Voix.replique(seul, liste[0].nom)
      : [Voix.replique(exAequo), ...liste.map(x => Voix.replique('noms', x.nom))]);
    sequences.push({ gagnants: premiers, voix: annonce('gagnant', 'gagnants', premiers), duree: 8000 });
    if (derniers[0].score.toFixed(1) !== premiers[0].score.toFixed(1)) {
      const finale = liaison(Transitions.gage(derniers));
      sequences.push({ derniers, voix: finale.son || annonce('dernier', 'derniers', derniers), soustitre: finale.texte });
    }
  }

  ecran.innerHTML = `<div class="scene">
    <video playsinline></video><div class="calque"></div><div class="voile"></div>
    <div class="telecommande">
      <button id="avant">⏮</button><button id="pause">⏯</button><button id="apres">⏭</button>
      <button id="plein">⛶</button><button id="sortir">✕</button>
    </div>
  </div>`;
  const video = ecran.querySelector('video');
  const calque = ecran.querySelector('.calque');
  let photos = [];
  let i = 0, tour = 0, minuteur, adresse, veille = await resterAllume(), enPause = false, attente = null;

  const taire = () => {
    clearTimeout(minuteur);
    Voix.taire();
    video.onended = video.onerror = video.ontimeupdate = video.onloadedmetadata = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.loop = false;
    video.volume = 1;
    ecran.querySelector('.scene')?.classList.remove('avec-menu');
  };
  nettoyage = () => {
    tour++;
    taire();
    veille?.release();
    if (adresse) URL.revokeObjectURL(adresse);
    photos.forEach(a => URL.revokeObjectURL(a));
    if (document.fullscreenElement) document.exitFullscreen();
  };
  // Passe à la suite quand le temps est écoulé ET que la voix off a fini.
  const plusTard = (action, duree, texte = '') => {
    attente = { action, duree, texte };
    clearTimeout(minuteur);
    if (enPause) return;
    const moi = tour, prevu = attente;
    const parole = Voix.dire(texte);
    minuteur = setTimeout(() => parole.then(() => {
      if (moi === tour && attente === prevu && !enPause) action();
    }), duree);
  };

  // Chaque séquence sort du noir en douceur.
  const voile = ecran.querySelector('.voile');
  async function jouer(n) {
    voile.style.transition = 'none';
    voile.style.opacity = 1;
    await jouerSequence(n);
    requestAnimationFrame(() => { voile.style.transition = 'opacity .5s'; voile.style.opacity = 0; });
  }
  async function jouerSequence(n) {
    taire();
    const moi = ++tour;
    i = Math.max(0, Math.min(n, sequences.length - 1));
    attente = null;
    enPause = false;
    const seq = sequences[i];
    // fondu au noir avant la séquence suivante
    const suite = () => {
      if (i >= sequences.length - 1) return;
      voile.style.transition = 'opacity .35s';
      voile.style.opacity = 1;
      setTimeout(() => moi === tour && jouer(i + 1), 350);
    };

    if (seq.traversee) setTimeout(() => moi === tour && Lutin.montrer(calque, seq.traversee, '', 'traverse'), 300);
    const soustitre = seq.soustitre ? `<div class="soustitre">${html(seq.soustitre)}</div>` : '';
    const carteMenu = (plats, caches) => `<div class="carte-menu"><h3>Le Menu</h3>${['Entrée', 'Plat', 'Dessert'].map((titre, k) =>
      `<div class="service ${caches ? 'cache-plat' : ''}"><small>${titre}</small><p>${html(plats[k] || '…')}</p></div>`).join('')}</div>`;

    if (seq.carte) {
      const fiche = await Stockage.lire(seq.cle), blob = fiche.video;
      Object.assign(seq, Coupes.elargir(fiche, seq.debut, seq.fin));
      Ampli.regler(video, 1);
      if (moi !== tour) return;
      if (adresse) URL.revokeObjectURL(adresse);
      adresse = URL.createObjectURL(blob);
      ecran.querySelector('.scene').classList.add('avec-menu');
      calque.innerHTML = `<div class="volet"></div><div class="etiquette">L’annonce du menu</div>${carteMenu(seq.carte, true)}`;
      const services = [...calque.querySelectorAll('.service')];
      // sans les instants exacts, les trois services se partagent la vidéo
      const quand = seq.quand.map((t, k) => t ?? seq.debut + (seq.fin - seq.debut) * [0.3, 0.55, 0.78][k]);
      const remplir = t => services.forEach((x, k) => x.classList.toggle('cache-plat', t < quand[k]));
      let fait = false;
      const fini = () => {
        if (fait) return;
        fait = true;
        video.ontimeupdate = video.onended = null;
        video.pause();
        remplir(Infinity);
        plusTard(suite, 2500); // la carte complète, le temps de la lire
      };
      video.onloadedmetadata = () => { video.currentTime = seq.debut; };
      video.ontimeupdate = () => { remplir(video.currentTime); if (video.currentTime >= seq.fin) fini(); };
      video.onended = video.onerror = fini;
      video.src = adresse;
      video.play().catch(() => {});
    } else if (seq.photosMenu) {
      if (adresse) URL.revokeObjectURL(adresse);
      photos.forEach(a => URL.revokeObjectURL(a));
      photos = seq.photosMenu.map(b => URL.createObjectURL(b));
      calque.innerHTML = `<div class="photos-menu"><p class="etiquette">Le menu</p>${photos.map((a, k) => `<img src="${a}" class="${k ? '' : 'visible'}" alt="">`).join('')}</div>${soustitre}`;
      Lutin.montrer(calque, 'malin', Lutin.auHasard(['Miam… enfin, on verra !', 'Joli menu !', 'Ça promet !']), 'coin', 2);
      // plusieurs photos : elles se succèdent pendant que le père Noël parle
      const vues = [...calque.querySelectorAll('.photos-menu img')];
      vues.forEach((img, k) => k && setTimeout(() => moi === tour && vues.forEach((x, n) => x.classList.toggle('visible', n === k)), k * seq.duree / vues.length));
      plusTard(suite, seq.duree, seq.voix);
    } else if (seq.carteSeule) {
      calque.innerHTML = `<div class="carton">${carteMenu(seq.carteSeule, false)}</div>`;
      plusTard(suite, seq.duree);
    } else if (seq.cle || seq.fond) {
      const fiche = await Stockage.lire(seq.cle || seq.fond), blob = fiche.video;
      if (moi !== tour) return;
      if (adresse) URL.revokeObjectURL(adresse);
      adresse = URL.createObjectURL(blob);
      video.src = adresse;
      if (seq.fond) {
        // images d'ambiance, son baissé, pendant que le père Noël raconte
        calque.innerHTML = `<div class="volet"></div><div class="etiquette">${html(seq.titreMoment)}</div>${soustitre}`;
        Ampli.regler(video, 0.08);
        video.loop = true;
        video.play().catch(() => {});
        plusTard(suite, seq.duree, seq.voix);
        return;
      }
      calque.innerHTML = `<div class="volet"></div><div class="etiquette">${html(seq.question)}</div>
        ${seq.jury ? `<div class="bandeau"><small>${html(seq.titre)}</small>${html(seq.jury)}</div>` : ''}`;
      if (seq.note !== null && seq.note !== undefined) calque.insertAdjacentHTML('beforeend', `<div class="macaron">${seq.note}</div>`);
      // le lutin réagit au milieu de l'extrait
      if (seq.jury) Lutin.montrer(calque, ...Lutin.selonNote(seq.note), 'coin', 1.8);
      const fini = () => { video.ontimeupdate = video.onended = null; video.pause(); suite(); };
      // l'extrait choisi au montage, élargi aux phrases entières ; les avis, en entier et plus forts
      let { debut, fin } = seq.jury ? seq : Coupes.elargir(fiche, seq.debut, seq.fin);
      Ampli.regler(video, seq.jury ? Ampli.FORT : 1);
      video.onloadedmetadata = () => {
        // les vidéos de la soirée : en entier si elles sont courtes, sinon au moins 30 secondes
        if (!seq.jury) {
          const total = video.duration || fiche.secondes || Infinity;
          if (total <= LONGUEUR_VIDEO) { debut = 0; fin = Infinity; } else {
            debut = Math.min(debut, Math.max(0, total - LONGUEUR_VIDEO));
            fin = Math.max(fin, debut + LONGUEUR_VIDEO);
          }
        }
        video.currentTime = debut;
      };
      video.ontimeupdate = () => { if (video.currentTime >= fin) fini(); };
      video.onended = fini;
      video.onerror = () => plusTard(suite, 1000);
      if (seq.transition) {
        // image figée sur l'équipe, le temps que le père Noël lui passe la parole
        calque.insertAdjacentHTML('beforeend', `<div class="soustitre liaison">${html(seq.transition.texte)}</div>`);
        const voix = seq.transition.son ? Voix.dire(seq.transition.son) : Promise.resolve();
        Promise.all([voix, new Promise(ok => setTimeout(ok, 1500))]).then(() => {
          if (moi !== tour || enPause) return;
          calque.querySelector('.liaison')?.remove();
          video.play().catch(() => {});
        });
      } else video.play().catch(() => {});
    } else if (seq.moyenne !== undefined) {
      calque.innerHTML = `<div class="carton"><p class="sur">${html(seq.critere)} : les notes</p>
        <div class="arrets">${seq.notes.map((v, k) => `<figure style="animation-delay:${k * 0.5}s">${v.image ? `<img src="${v.image}" alt="">` : ''}
          <b>${v.note}</b><figcaption>${html(v.nom)}</figcaption></figure>`).join('')}</div>
        <p class="moyenne">Moyenne <b>${virgule(seq.moyenne)}</b>/10</p></div>${soustitre}`;
      if (seq.pique) {
        calque.querySelector('.carton').classList.add('avec-pique');
        calque.querySelectorAll('.arrets figure').forEach((f, k) => f.classList.toggle('ecart', !!seq.notes[k].ecart));
        Lutin.montrer(calque, seq.pique.genereux ? 'malin' : 'choc', seq.pique.genereux ? 'Trop gentils !' : 'Trop sévères !', 'coin', 0.6);
      } else Lutin.montrer(calque, ...Lutin.selonVerdict(seq.notes.map(v => v.note)), 'coin', 2.4);
      plusTard(suite, seq.duree, seq.voix);
    } else if (seq.bilan) {
      calque.innerHTML = `<div class="carton fin-soiree"><p class="sur">${html(seq.date)} · le bilan</p><p class="grand">${html(seq.nom)}</p>
        <div class="verdict">${seq.bilan.map((c, k) => `<div style="animation-delay:${k * 0.4}s">${html(c.titre)}<b>${c.moyenne === null ? '–' : virgule(c.moyenne)}</b></div>`).join('')}</div>
        <p class="moyenne globale">Note globale <b>${virgule(seq.globale)}</b>/10</p></div>${soustitre}`;
      plusTard(suite, seq.duree, seq.voix);
    } else if (seq.apres) {
      montrerClassement(seq);
      // le commentaire arrive une fois que l'équipe a pris sa place
      setTimeout(() => moi === tour && calque.insertAdjacentHTML('beforeend', soustitre), 2200);
      plusTard(suite, seq.duree, seq.voix);
    } else if (seq.gagnants) {
      calque.innerHTML = `<div class="carton"><p class="sur">Le meilleur dîner de la semaine</p>
        ${seq.gagnants.map(x => `<p class="grand">🏆 ${html(x.nom)}</p>`).join('')}
        <p class="moyenne globale"><b>${virgule(seq.gagnants[0].score)}</b>/10</p></div>`;
      Lutin.montrer(calque, 'gamelle', 'CHAMPIONS !', 'coin');
      Lutin.confettis(calque);
      plusTard(suite, seq.duree, seq.voix);
    } else if (seq.derniers) {
      calque.innerHTML = `<div class="carton"><p class="sur">Annonce officielle · bon dernier</p>
        ${seq.derniers.map(x => `<p class="grand">${html(x.nom)}</p>`).join('')}
        <p class="moyenne"><b>${virgule(seq.derniers[0].score)}</b>/10</p>
        <div class="tampon">GAGE !</div><p class="potin">🎤 Une chanson + une chorégraphie, ce soir au réveillon !</p></div>${soustitre}`;
      Lutin.montrer(calque, 'tarte', 'Au gage ! Au gage !', 'coin', 1.5);
      Voix.dire(seq.voix);
    } else {
      calque.innerHTML = `<div class="carton"><p class="sur">${html(seq.sur)}</p><p class="grand">${html(seq.grand)}</p>${seq.potin ? `<p class="potin">${html(seq.potin)}</p>` : ''}</div>${soustitre}`;
      if (seq.lutin) Lutin.montrer(calque, ...seq.lutin);
      plusTard(suite, seq.duree, seq.voix);
    }
  }

  // L'équipe du soir s'allume, puis grimpe à sa place ; les autres lui font de la place.
  function montrerClassement({ avant, apres, nouveau }) {
    calque.innerHTML = `<div class="carton"><p class="sur">Le classement</p><div class="podium">
      ${avant.map((x, k) => `<div class="rang ${x.score === null ? 'attente' : ''}" data-s="${x.s}" style="--rang:${k}">
        <span><i></i> ${html(x.nom)}</span><span class="points"></span></div>`).join('')}</div></div>`;
    const lignes = [...calque.querySelectorAll('.podium .rang')];
    const ecrire = liste => lignes.forEach(l => {
      const x = liste.find(y => y.s === Number(l.dataset.s));
      const rang = x.score === null ? null : rangDe(liste, x);
      l.querySelector('i').textContent = rang === null ? '–' : rang === 1 ? '🏆' : `${rang}.`;
      l.querySelector('.points').textContent = x.score === null ? '…' : `${virgule(x.score)}/10`;
      l.classList.toggle('attente', x.score === null);
      l.classList.toggle('premier', rang === 1);
    });
    ecrire(avant);
    const moi = tour;
    const elue = lignes.find(l => Number(l.dataset.s) === nouveau);
    setTimeout(() => {
      if (moi !== tour) return;
      ecrire(apres);
      elue.classList.add('nouvelle');
    }, 900);
    setTimeout(() => {
      if (moi !== tour) return;
      lignes.forEach(l => l.style.setProperty('--rang', apres.findIndex(y => y.s === Number(l.dataset.s))));
      const place = apres.findIndex(y => y.s === nouveau);
      Lutin.montrer(calque, ...(place === 0 ? ['joie', 'En tête !'] : place >= 3 ? ['triste', 'Aïe, ça fait mal…'] : ['choc', 'Ça grimpe !']), 'coin', 1);
    }, 2000);
  }

  ecran.querySelector('.scene').addEventListener('pointerdown', Ampli.reveiller);
  ecran.querySelector('#avant').onclick = () => jouer(i - 1);
  ecran.querySelector('#apres').onclick = () => jouer(i + 1);
  ecran.querySelector('#pause').onclick = () => {
    enPause = !enPause;
    if (enPause) { clearTimeout(minuteur); Voix.taire(); video.pause(); return; }
    if (sequences[i].cle || sequences[i].fond) video.play();
    if (attente) plusTard(attente.action, attente.duree, attente.texte);
  };
  ecran.querySelector('#plein').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : ecran.querySelector('.scene').requestFullscreen();
  ecran.querySelector('#sortir').onclick = () => { nettoyage(); nettoyage = () => {}; emission(); };
  jouer(0);
}
