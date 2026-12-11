// La caméra de la soirée : de courtes prises pour raconter l'épisode.
const PRISE_MAX = 30; // secondes
const SCENES = [
  { id: 'menu', titre: 'Le menu', consigne: 'Face à la caméra, les cuisiniers annoncent : « En entrée…, en plat…, et en dessert… ».' },
  { id: 'cuisine', titre: 'En cuisine', consigne: 'Les préparatifs, les ratés, la panique.' },
  { id: 'table', titre: 'La table', consigne: 'La table dressée et la décoration, de près.' },
  { id: 'arrivee', titre: 'L’arrivée', consigne: 'Les invités entrent et découvrent la table.' },
  { id: 'entree', titre: 'L’entrée', consigne: 'L’assiette de près, puis les têtes à la première bouchée.' },
  { id: 'plat', titre: 'Le plat', consigne: 'L’assiette de près, puis les têtes à la première bouchée.' },
  { id: 'dessert', titre: 'Le dessert', consigne: 'Le dessert qui arrive, et les réactions.' },
  { id: 'animation', titre: 'L’animation', consigne: 'Le jeu ou le spectacle préparé par les cuisiniers.' },
];

// Les prises d'une soirée : clé "scene-soir-moment-instant", de la plus ancienne à la plus récente.
const prisesDe = (cles, s) => [...cles].filter(c => c.startsWith(`scene-${s}-`))
  .map(cle => ({ cle, moment: cle.split('-')[2], instant: Number(cle.split('-')[3]) }))
  .sort((a, b) => a.instant - b.instant);

const typeVideo = () => ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm']
  .find(t => MediaRecorder.isTypeSupported(t));

// Une vidéo venue d'un téléphone : on vérifie que la tablette sait la lire avant de la garder.
function dureeVideo(fichier) {
  return new Promise((ok, ko) => {
    const v = document.createElement('video');
    const adresse = URL.createObjectURL(fichier);
    const finir = (action, valeur) => { URL.revokeObjectURL(adresse); action(valeur); };
    v.preload = 'metadata';
    v.onloadedmetadata = () => finir(ok, Number.isFinite(v.duration) ? v.duration : PRISE_MAX);
    v.onerror = () => finir(ko, new Error(`La tablette n’arrive pas à lire « ${fichier.name} ».`));
    v.src = adresse;
  });
}

async function ajouterVideos(s, moment, fichiers) {
  let n = 0;
  for (const fichier of fichiers) {
    const secondes = await dureeVideo(fichier);
    await Stockage.ecrire(`scene-${s}-${moment}-${Date.now() + n}`, { video: fichier.slice(0, fichier.size, fichier.type), secondes });
    n++;
  }
  return n;
}

async function camera(s) {
  ecran.innerHTML = `<div class="plateau tournage">
    <video autoplay muted playsinline></video>
    <div class="haut"><button id="quitter">✕</button><div class="question"></div><div class="chrono cache"></div></div>
    <div class="rec cache">● ON FILME</div>
    <div class="bas">
      <p class="aide"></p>
      <div class="moments">${SCENES.map(m => `<button data-moment="${m.id}">${m.titre}<small></small></button>`).join('')}</div>
      <div class="actions">
        <button id="drole" class="cache">😂 C’était drôle !</button>
        <button id="stop" class="principal cache">■ Terminer</button>
        <button id="retourner">🔄 Retourner la caméra</button>
        <button id="annuler" class="cache">↩ Effacer la dernière prise</button>
      </div>
    </div>
  </div>`;
  const $ = sel => ecran.querySelector(sel);
  const voir = (sel, oui) => $(sel).classList.toggle('cache', !oui);
  let flux, enregistreur, veille, minuteur, parti = false, face = 'environment', derniere = null;

  const couper = () => flux?.getTracks().forEach(t => t.stop());
  nettoyage = () => {
    parti = true;
    clearInterval(minuteur);
    if (enregistreur?.state === 'recording') enregistreur.stop(); // la prise en cours est gardée
    else couper();
    veille?.release();
  };
  $('#quitter').onclick = () => aller(`#/soir/${s}`);

  async function ouvrir() {
    couper();
    try {
      flux = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      $('.aide').textContent = 'Impossible d’ouvrir la caméra. Autorisez la caméra et le micro, puis revenez sur cet écran.';
      return;
    }
    if (parti) return couper();
    $('video').srcObject = flux;
    $('.tournage').classList.toggle('selfie', face === 'user');
  }

  async function compter() {
    const prises = prisesDe(await Stockage.cles(), s);
    ecran.querySelectorAll('[data-moment]').forEach(b => {
      const n = prises.filter(p => p.moment === b.dataset.moment).length;
      b.classList.toggle('faite', n > 0);
      b.querySelector('small').textContent = n ? `✓ ${n} prise${n > 1 ? 's' : ''}` : 'à filmer';
    });
  }

  function attente() {
    $('.question').innerHTML = `<small>${DATES[s]} · ${html(cuisine(s))}</small><b>Que se passe-t-il ?</b>`;
    $('.aide').textContent = `Touchez un moment : la caméra tourne ${PRISE_MAX} secondes au plus.`;
  }

  function filmer(moment) {
    if (!flux) return;
    const morceaux = [], marques = [];
    const depart = performance.now();
    enregistreur = new MediaRecorder(flux, { mimeType: typeVideo(), videoBitsPerSecond: 2_500_000 });
    $('#drole').onclick = () => {
      marques.push((performance.now() - depart) / 1000);
      message('Noté : ce moment sera dans le montage.');
    };
    enregistreur.ondataavailable = e => e.data.size && morceaux.push(e.data);
    enregistreur.onstop = async () => {
      clearInterval(minuteur);
      const cle = `scene-${s}-${moment.id}-${Date.now()}`;
      const prise = { video: new Blob(morceaux, { type: enregistreur.mimeType }), secondes: (performance.now() - depart) / 1000, ...(marques.length && { marques }) };
      if (parti) couper();
      try { await Stockage.ecrire(cle, prise); } catch { return alert('La vidéo n’a pas pu être enregistrée. La tablette est peut-être pleine.'); }
      if (parti) return;
      derniere = cle;
      voir('.rec', false); voir('.chrono', false); voir('#stop', false); voir('#drole', false);
      voir('.moments', true); voir('#retourner', true); voir('#annuler', true);
      attente();
      Lutin.montrer($('.plateau'), 'joie', 'Dans la boîte !');
      await compter();
    };
    enregistreur.start(1000);
    $('.lutin')?.remove();
    voir('.moments', false); voir('#retourner', false); voir('#annuler', false);
    voir('.rec', true); voir('.chrono', true); voir('#stop', true); voir('#drole', true);
    $('.question').innerHTML = `<small>Ça tourne</small><b>${moment.titre}</b>`;
    $('.aide').textContent = moment.consigne;
    let reste = PRISE_MAX;
    $('.chrono').textContent = reste;
    minuteur = setInterval(() => {
      $('.chrono').textContent = --reste;
      if (reste <= 0 && enregistreur.state === 'recording') enregistreur.stop();
    }, 1000);
  }

  ecran.querySelectorAll('[data-moment]').forEach(b => b.onclick = () => filmer(SCENES.find(m => m.id === b.dataset.moment)));
  $('#stop').onclick = () => enregistreur.state === 'recording' && enregistreur.stop();
  $('#retourner').onclick = () => { face = face === 'user' ? 'environment' : 'user'; ouvrir(); };
  $('#annuler').onclick = async () => {
    if (!derniere || !confirm('Effacer la dernière prise ?')) return;
    await Stockage.effacer(derniere);
    derniere = null;
    voir('#annuler', false);
    await compter();
  };

  attente();
  await compter();
  await ouvrir();
  veille = await resterAllume();
}
