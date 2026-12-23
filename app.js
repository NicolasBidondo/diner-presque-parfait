const CUISINENT = 5; // les équipes qui passent aux fourneaux, une par soir
const DATES = ['Samedi 19 décembre', 'Dimanche 20 décembre', 'Lundi 21 décembre', 'Mardi 22 décembre', 'Mercredi 23 décembre'];
const CONFIG_DEPART = {
  // Les 5 premières cuisinent ; les petits (la 6e) notent seulement.
  equipes: [...[1, 2, 3, 4, 5].map(n => `Équipe ${n}`), 'Les petits'],
  membres: ['Capi · Sandrine · Élodie', 'Xan · Maïka · Iban', 'Christelle · Lorea · Dominique', 'Elena · Yohan B · Annie', 'Katixa · Yohan · Nicolas', 'Leila · Mathis · Lou · Kenzia'],
  voix: true,
  direct: false, // le père Noël réagit en direct (demande internet et deux clés)
  duree: 20, // secondes de réponse par question
  anecdotes: ['', '', '', '', ''], // petite phrase lue par la voix off, soir par soir
  menus: [{}, {}, {}, {}, {}], // le menu écrit à la main, qui prime sur ce que l'IA a entendu
  ordre: [0, 1, 2, 3, 4], // équipe aux fourneaux, soir par soir
  format: 2, // trois notes secrètes et la caméra de la soirée
  questions: [
    { titre: 'La cuisine', texte: 'Alors, ces plats : l’entrée, le plat, le dessert ?', note: true },
    { titre: 'La table', texte: 'La table et la décoration : qu’en pensez-vous ?', note: true },
    { titre: 'L’animation', texte: 'Et l’animation de la soirée ?', note: true },
    { titre: 'Le petit secret', texte: 'Entre nous : qu’est-ce que vous n’avez pas osé dire à table ?', note: false },
  ],
};

let config;
let nettoyage = () => {}; // coupe caméra et lecture quand on change d'écran
const ecran = document.getElementById('ecran');
const html = texte => String(texte).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const aller = adresse => { location.hash = adresse; };
const cuisine = soir => config.equipes[config.ordre[soir]];
const prenoms = soir => config.membres[config.ordre[soir]];
const jurys = soir => config.equipes.map((_, i) => i).filter(i => i !== config.ordre[soir]);
// Les réglages gardés sur la tablette, mis au format du moment.
function adapter(gardes) {
  const reglages = { ...structuredClone(CONFIG_DEPART), ...gardes };
  if (gardes && gardes.format !== 2) Object.assign(reglages, { format: 2, questions: structuredClone(CONFIG_DEPART.questions) });
  // Une équipe ajoutée depuis (les petits) rejoint les réglages déjà gardés.
  for (const champ of ['equipes', 'membres']) {
    if (reglages[champ].length < CONFIG_DEPART[champ].length) reglages[champ] = [...reglages[champ], ...CONFIG_DEPART[champ].slice(reglages[champ].length)];
  }
  return reglages;
}
const nbReponses = (cles, soir, jury) => config.questions.filter((_, q) => cles.has(`${soir}-${jury}-${q}`)).length;

function message(texte) {
  document.querySelector('.message')?.remove();
  const m = Object.assign(document.createElement('div'), { className: 'message', textContent: texte });
  document.body.append(m);
  setTimeout(() => m.remove(), 5000);
}

async function resterAllume() {
  try { return await navigator.wakeLock.request('screen'); } catch { return null; }
}

async function accueil() {
  const cles = new Set(await Stockage.cles());
  const cartes = DATES.map((date, s) => {
    const faits = jurys(s).filter(j => nbReponses(cles, s, j) === config.questions.length).length;
    const total = jurys(s).length;
    const prises = prisesDe(cles, s).length;
    return `<button class="carte ${faits === total ? 'finie' : ''}" data-aller="#/soir/${s}">
      <span class="date">${date}</span>
      <span class="equipe">${html(cuisine(s))}</span>
      <span class="nom">${html(prenoms(s))}</span>
      <span class="etat">${faits === total ? `✓ Les ${total} équipes ont voté` : `${faits} équipe(s) sur ${total} ont voté`} · ${prises} prise(s)</span>
    </button>`;
  }).join('');
  ecran.innerHTML = `<div class="page">
    <div class="entete">
      <div class="titre"><h1>Le Dîner Presque Parfait</h1><p class="ruban">Spécial Noël en famille</p></div>
      <button class="pousse" data-aller="#/reglages">⚙ Réglages</button>
    </div>
    <div class="grille">${cartes}
      <button class="carte" data-aller="#/emission">
        <span class="date">Jeudi 24 décembre</span>
        <span class="nom">🎬 L’émission</span>
        <span class="etat">Les épisodes, les notes et le classement</span>
      </button>
    </div>
  </div>`;
}

// Une photo du menu, redressée et allégée : assez nette pour être lue, assez légère pour la tablette.
async function reduirePhoto(fichier) {
  let image;
  try { image = await createImageBitmap(fichier, { imageOrientation: 'from-image' }); } catch {
    image = await new Promise((ok, ko) => Object.assign(new Image(), { onload() { ok(this); }, onerror: () => ko(new Error('Cette image ne s’ouvre pas.')), src: URL.createObjectURL(fichier) }));
  }
  const largeur = image.width || image.naturalWidth, hauteur = image.height || image.naturalHeight;
  const echelle = Math.min(1, 2000 / Math.max(largeur, hauteur));
  const toile = Object.assign(document.createElement('canvas'), { width: Math.round(largeur * echelle), height: Math.round(hauteur * echelle) });
  toile.getContext('2d').drawImage(image, 0, 0, toile.width, toile.height);
  return new Promise(ok => toile.toBlob(ok, 'image/jpeg', 0.88));
}

// Le père Noël lit la carte (internet et les deux clés) ; les plats lus remplissent les cases vides.
async function faireLireMenu(s) {
  const carte = await Stockage.lireCarte(s);
  if (!carte) return;
  const empeche = await Direct.empechement();
  if (empeche) return message(`Photos gardées. Le père Noël les lira plus tard : ${empeche}.`);
  message('Le père Noël met ses lunettes et lit le menu…');
  try {
    Object.assign(carte, await Montage.lireCarte(s, carte.images));
    await Stockage.ecrireCarte(s, carte);
    const saisi = { ...config.menus[s] };
    ['entree', 'plat', 'dessert'].forEach((nom, k) => { if (!saisi[nom] && carte.plats[k]) saisi[nom] = carte.plats[k]; });
    config.menus[s] = saisi;
    await Stockage.ecrireReglages(config);
    if (location.hash === `#/soir/${s}`) await soiree(s);
    message('Menu lu par le père Noël !');
  } catch (e) { message(`La lecture du menu a échoué : ${e.message}`); }
}

async function soiree(s) {
  const cles = new Set(await Stockage.cles());
  const carte = await Stockage.lireCarte(s);
  const total = config.questions.length;
  const cartes = jurys(s).map(j => {
    const n = nbReponses(cles, s, j);
    const etat = n === total ? '✓ A voté (toucher pour refaire)' : n ? `Reprendre (${n} sur ${total})` : 'Pas encore passée';
    return `<button class="carte ${n === total ? 'finie' : ''}" data-jury="${j}" data-faits="${n}">
      <span class="equipe">${html(config.equipes[j])}</span><span class="nom">${html(config.membres[j])}</span><span class="etat">${etat}</span></button>`;
  }).join('');
  ecran.innerHTML = `<div class="page">
    <div class="entete"><button data-aller="#/">← Retour</button>
      <div><h2>${DATES[s]}</h2><p class="doux">Aux fourneaux : ${html(cuisine(s))} (${html(prenoms(s))})</p></div></div>
    <h3>1. Pendant la soirée : filmez l’histoire</h3>
    <div class="entete"><button class="principal" data-aller="#/camera/${s}">🎥 La caméra de la soirée</button>
      <span class="doux">${prisesDe(cles, s).length} prise(s) · ${new Set(prisesDe(cles, s).map(p => p.moment)).size} moment(s) sur ${SCENES.length}</span></div>
    <div class="entete">
      <label>Une vidéo filmée au téléphone ? Elle va dans<select id="moment">${SCENES.map(m => `<option value="${m.id}">${m.titre}</option>`).join('')}</select></label>
      <button id="importer">📁 Choisir la vidéo</button>
      <input type="file" id="videos" accept="video/*" multiple class="cache">
    </div>
    <div class="entete">
      <button id="photos-menu">🖼 ${carte ? 'Remplacer les photos du menu' : 'Ajouter des photos du menu'}</button>
      <input type="file" id="fichiers-menu" accept="image/*" multiple class="cache">
      ${carte ? `<button id="lire-menu">📖 ${carte.presentation ? 'Faire relire le menu' : 'Faire lire le menu'} au père Noël</button><button id="retirer-menu">Retirer les photos</button>` : ''}
    </div>
    ${carte ? `<div class="vignettes">${carte.images.map((_, k) => `<img data-vignette="${k}" alt="Menu, photo ${k + 1}">`).join('')}</div>
      <p class="doux" id="etat-menu">${carte.presentation ? `🎅 « ${html(carte.presentation)} »` : 'Le père Noël n’a pas encore lu ce menu (il faut internet).'}</p>` : ''}
    <p class="doux">Le menu, pour la carte affichée le 24 (facultatif : sinon l’application écrit ce qu’elle entend dans « Le menu »).</p>
    <div class="grille">${[['entree', 'Entrée'], ['plat', 'Plat'], ['dessert', 'Dessert']].map(([nom, titre]) =>
      `<label>${titre}<input data-menu="${nom}" maxlength="60" value="${html(config.menus[s]?.[nom] || '')}"></label>`).join('')}</div>
    <h3>2. Après le repas : les apartés et les notes secrètes</h3>
    <p>Chaque équipe invitée passe seule devant la tablette, à l’abri des regards.</p>
    <div class="grille">${cartes}</div>
    <label>Le potin de la soirée, qui s’affichera à l’écran le 24 (facultatif)
      <textarea id="anecdote" placeholder="Exemple : le gratin a été sauvé in extremis par les pompiers du salon.">${html(config.anecdotes[s])}</textarea></label>
    <div class="entete"><button id="copie">💾 Copie de secours de la soirée</button></div>
  </div>`;
  ecran.querySelectorAll('[data-jury]').forEach(b => b.onclick = async () => {
    const j = Number(b.dataset.jury);
    if (Number(b.dataset.faits) === total) {
      if (!confirm(`Refaire le passage de ${config.equipes[j]} ? Les anciennes réponses seront effacées.`)) return;
      for (let q = 0; q < total; q++) await Stockage.effacer(`${s}-${j}-${q}`);
    }
    aller(`#/passage/${s}/${j}`);
  });
  document.getElementById('copie').onclick = () => copier(s);
  ecran.querySelectorAll('[data-menu]').forEach(champ => champ.onchange = async () => {
    config.menus[s] = { ...config.menus[s], [champ.dataset.menu]: champ.value.trim() };
    await Stockage.ecrireReglages(config);
    message('Menu noté.');
  });
  const choix = document.getElementById('videos');
  document.getElementById('importer').onclick = () => choix.click();
  choix.onchange = async () => {
    const moment = document.getElementById('moment').value;
    try {
      const n = await ajouterVideos(s, moment, [...choix.files]);
      await soiree(s);
      message(`${n} vidéo(s) ajoutée(s).`);
    } catch (e) { message(e.message); }
  };
  const fichiersMenu = document.getElementById('fichiers-menu');
  document.getElementById('photos-menu').onclick = () => fichiersMenu.click();
  fichiersMenu.onchange = async () => {
    const fichiers = [...fichiersMenu.files].filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name));
    if (!fichiers.length) return;
    try {
      const images = [];
      for (const f of fichiers.slice(0, 4)) images.push(await reduirePhoto(f));
      await Stockage.ecrireCarte(s, { images, plats: ['', '', ''], presentation: '', son: null });
      await soiree(s);
      message(`${images.length} photo(s) du menu ajoutée(s).`);
      await faireLireMenu(s);
    } catch (e) { message(e.message); }
  };
  if (carte) {
    const adresses = carte.images.map(b => URL.createObjectURL(b));
    ecran.querySelectorAll('[data-vignette]').forEach(img => { img.src = adresses[img.dataset.vignette]; });
    nettoyage();
    nettoyage = () => adresses.forEach(a => URL.revokeObjectURL(a));
    document.getElementById('lire-menu').onclick = () => faireLireMenu(s);
    document.getElementById('retirer-menu').onclick = async () => {
      if (!confirm('Retirer les photos du menu de cette soirée ?')) return;
      await Stockage.ecrireCarte(s, null);
      await soiree(s);
    };
  }
  document.getElementById('anecdote').onchange = async e => {
    config.anecdotes[s] = e.target.value.trim();
    await Stockage.ecrireReglages(config);
    message('Potin gardé au chaud pour le 24.');
  };
}

async function copier(soir) {
  message('Préparation de la copie…');
  try {
    const n = await Sauvegarde.exporter(config, soir);
    message(`Copie créée (${n} vidéo(s)). Elle est dans les téléchargements.`);
  } catch (e) { message(`La copie a échoué : ${e.message}`); }
}

async function reglages() {
  const verrou = (await Stockage.cles()).length > 0;
  const cles = await Direct.lireCles();
  ecran.innerHTML = `<div class="page">
    <div class="entete"><button data-aller="#/">← Retour</button><h2>Réglages</h2></div>
    <label>Voix off<select id="voix"><option value="oui">Activée</option><option value="non" ${config.voix ? '' : 'selected'}>Coupée</option></select></label>
    <div class="entete"><button id="essai">🔊 Écouter la voix</button></div>
    <label>Temps de réponse par question<select id="duree">${[15, 20, 30].map(n => `<option value="${n}" ${config.duree === n ? 'selected' : ''}>${n} secondes</option>`).join('')}</select></label>
    <div class="entete"><a class="bouton" href="cartes-notes.pdf" download>🖨 Les 10 cartes de notes à imprimer</a></div>
    <h3>🎅 Le père Noël en direct</h3>
    <p class="doux">Après chaque réponse, il lance une pique sur ce que l’équipe vient de dire. Il faut internet et deux clés. Elles restent sur cette tablette.</p>
    <label>Réactions en direct<select id="direct"><option value="non">Coupées</option><option value="oui" ${config.direct ? 'selected' : ''}>Activées</option></select></label>
    <div class="grille">
      <label>Clé ElevenLabs (sa voix)<input type="password" id="cle-parole" autocomplete="off" placeholder="${cles.parole ? '✓ Clé enregistrée' : 'Coller la clé ici'}"></label>
      <label>Clé OpenAI (il écoute et trouve quoi dire)<input type="password" id="cle-texte" autocomplete="off" placeholder="${cles.texte ? '✓ Clé enregistrée' : 'Coller la clé ici'}"></label>
    </div>
    <div class="entete"><button id="essai-direct">🎙 Essayer : parlez 6 secondes</button><button id="oublier">Oublier les clés</button></div>
    <p id="resultat-direct"></p>
    <h3>Les équipes</h3>
    <p class="doux">${html(config.equipes[CUISINENT])} ne cuisinent pas : ils notent chaque soir.</p>
    <div class="grille">${config.equipes.map((nom, i) => `<label>${html(nom)}<input data-membres="${i}" value="${html(config.membres[i])}"></label>`).join('')}</div>
    <h3>Qui cuisine quel soir ?</h3>
    ${verrou ? '<p class="doux">L’ordre est bloqué depuis le premier enregistrement.</p>' : ''}
    <div class="grille">${DATES.map((d, s) => `<label>${d}<select data-soir="${s}" ${verrou ? 'disabled' : ''}>
      ${config.equipes.slice(0, CUISINENT).map((nom, i) => `<option value="${i}" ${config.ordre[s] === i ? 'selected' : ''}>${html(nom)}</option>`).join('')}
    </select></label>`).join('')}</div>
    <h3>Les questions</h3>
    ${config.questions.map((q, i) => `<label>${html(q.titre)} ${q.note ? '(notée sur 10)' : '(sans note)'}<textarea data-question="${i}">${html(q.texte)}</textarea></label>`).join('')}
    <div class="entete"><button id="enregistrer" class="principal">Enregistrer</button></div>
    <h3>Les souvenirs</h3>
    <div class="entete">
      <button id="tout">💾 Copie de secours de tout</button>
      <button id="restaurer">📂 Reprendre une copie de secours</button>
      <input type="file" id="fichier" accept=".zip" class="cache">
    </div>
    <div class="entete"><button id="vider" class="danger">🗑 Effacer les essais (toutes les vidéos et notes)</button></div>
    <p class="doux" id="place"></p>
  </div>`;

  document.getElementById('enregistrer').onclick = async () => {
    const ordre = [...ecran.querySelectorAll('[data-soir]')].map(x => Number(x.value));
    if (new Set(ordre).size !== CUISINENT) return message('Chaque équipe doit cuisiner un seul soir.');
    config.ordre = ordre;
    config.voix = document.getElementById('voix').value === 'oui';
    config.duree = Number(document.getElementById('duree').value);
    ecran.querySelectorAll('[data-membres]').forEach((x, i) => { config.membres[i] = x.value.trim() || config.membres[i]; });
    ecran.querySelectorAll('[data-question]').forEach((x, i) => { config.questions[i].texte = x.value.trim() || config.questions[i].texte; });
    await Stockage.ecrireReglages(config);
    aller('#/');
  };
  document.getElementById('tout').onclick = () => copier(null);
  document.getElementById('vider').onclick = async () => {
    const cles = await Stockage.cles();
    if (!cles.length) return message('Il n’y a rien à effacer.');
    if (!confirm(`Effacer les ${cles.length} vidéos et leurs notes ? C’est définitif.`)) return;
    if (!confirm('Vraiment sûr ? À ne faire qu’après les essais, jamais pendant le séjour.')) return;
    for (const cle of cles) await Stockage.effacer(cle);
    for (let s = 0; s < DATES.length; s++) { await Stockage.ecrireMontage(s, null); await Stockage.ecrireCarte(s, null); await Stockage.ecrirePiques(s, null); }
    config.anecdotes = ['', '', '', '', ''];
    config.menus = [{}, {}, {}, {}, {}];
    await Stockage.ecrireReglages(config);
    await reglages();
    message('Tout est effacé : prêt pour le 19 !');
  };
  // Les clés et l'interrupteur sont gardés dès la saisie, sans passer par « Enregistrer ».
  const champ = id => document.getElementById(id);
  document.getElementById('direct').onchange = async e => {
    config.direct = e.target.value === 'oui';
    await Stockage.ecrireReglages(config);
    message(config.direct ? 'Le père Noël réagira en direct.' : 'Réactions en direct coupées.');
  };
  for (const [id, nom] of [['cle-parole', 'parole'], ['cle-texte', 'texte']]) {
    champ(id).onchange = async () => {
      const valeur = champ(id).value.trim();
      if (!valeur) return;
      await Stockage.ecrireCles({ ...(await Direct.lireCles()), [nom]: valeur });
      champ(id).value = '';
      champ(id).placeholder = '✓ Clé enregistrée';
      message('Clé gardée sur la tablette.');
    };
  }
  champ('oublier').onclick = async () => {
    if (!confirm('Retirer les deux clés de cette tablette ?')) return;
    await Stockage.ecrireCles(null);
    champ('cle-parole').placeholder = champ('cle-texte').placeholder = 'Coller la clé ici';
    message('Clés oubliées.');
  };
  champ('essai-direct').onclick = () => essayerDirect(champ('essai-direct'), champ('resultat-direct'));
  document.getElementById('essai').onclick = () => Voix.dire(Voix.REPLIQUES.essai[0]);
  const fichier = document.getElementById('fichier');
  document.getElementById('restaurer').onclick = () => fichier.click();
  fichier.onchange = async () => {
    if (!fichier.files[0] || !confirm('Reprendre cette copie ? Elle remplace les réponses qu’elle contient.')) return;
    try {
      const resultat = await Sauvegarde.restaurer(fichier.files[0]);
      config = adapter(resultat.config);
      await reglages();
      message(`${resultat.nombre} vidéo(s) reprise(s).`);
    } catch (e) { message(e.message); }
  };
  const estimation = await navigator.storage?.estimate?.();
  const place = document.getElementById('place');
  if (estimation && place) place.textContent = `Place encore disponible pour les vidéos : environ ${((estimation.quota - estimation.usage) / 1e9).toFixed(1)} Go.`;
}

// Un essai complet (micro, écoute, réplique, voix), avec le temps qu'il a pris.
async function essayerDirect(bouton, resultat) {
  const empeche = await Direct.empechement();
  if (empeche) return void (resultat.textContent = `Pas possible : ${empeche}.`);
  bouton.disabled = true;
  let flux;
  try {
    flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const stop = Direct.enregistrer(flux);
    for (let reste = 6; reste > 0; reste--) {
      resultat.textContent = `Parlez du repas… ${reste}`;
      await new Promise(ok => setTimeout(ok, 1000));
    }
    const audio = await stop();
    flux.getTracks().forEach(t => t.stop());
    resultat.textContent = '🎅 Le père Noël réfléchit…';
    const r = await Direct.reagir({ audio, question: 'Et le dessert, verdict ?', jury: config.membres[0], cuisiniers: config.membres[1], potin: '' });
    if (!resultat.isConnected) return;
    resultat.innerHTML = `J’ai entendu : « ${html(r.entendu || 'rien')} »<br><b>${html(r.texte)}</b><br>Prêt en ${virgule(r.secondes)} secondes.`;
    if (r.son) await Voix.dire(r.son);
  } catch (e) {
    resultat.textContent = `Raté : ${e.name === 'NotAllowedError' ? 'autorisez le micro' : e.message}.`;
  } finally {
    flux?.getTracks().forEach(t => t.stop());
    bouton.disabled = false;
  }
}

async function afficher() {
  nettoyage();
  nettoyage = () => {};
  const [, page, a, b] = location.hash.split('/');
  window.scrollTo(0, 0);
  if (page === 'soir') return soiree(Number(a));
  if (page === 'camera') return camera(Number(a));
  if (page === 'passage') return passage(Number(a), Number(b));
  if (page === 'reglages') return reglages();
  if (page === 'emission') return emission();
  return accueil();
}

document.addEventListener('click', e => {
  const cible = e.target.closest('[data-aller]');
  if (cible) aller(cible.dataset.aller);
});

window.addEventListener('load', async () => {
  config = adapter(await Stockage.lireReglages());
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  window.addEventListener('hashchange', afficher);
  afficher();
});
