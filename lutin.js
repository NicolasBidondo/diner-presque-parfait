// Le lutin, fil rouge comique et gaffeur : il surgit pendant les passages et l'émission.
// Il ne parle qu'en bulles : la seule voix reste celle du père Noël.
const Lutin = (() => {
  const auHasard = liste => liste[Math.floor(Math.random() * liste.length)];

  // Chaque humeur a plusieurs gaffes, jouées à tour de rôle pour ne pas se répéter.
  const SITUATIONS = {
    coucou: ['coucou', 'cartes', 'bonnet', 'guirlande'],
    joie: ['gamelle', 'plateau', 'buche', 'tarte', 'assiettes'],
    choc: ['plateau', 'bonnet', 'assiettes', 'cartes', 'buche'],
    malin: ['piment', 'loupe', 'buche', 'guirlande'],
    curieux: ['loupe', 'guirlande', 'coucou', 'piment'],
    dodo: ['dodo'],
    triste: ['fontaine', 'plateau', 'tarte'],
  };
  const tours = {};
  function situation(humeur) {
    const liste = SITUATIONS[humeur];
    if (!liste) return humeur; // une gaffe demandée par son nom
    tours[humeur] ??= Math.floor(Math.random() * liste.length);
    return liste[tours[humeur]++ % liste.length];
  }

  // Fait apparaître le lutin dans un écran. place : gauche, droite, traverse ou coin.
  function montrer(dans, humeur, bulle = '', place = 'gauche', retard = 0) {
    if (!dans) return;
    const signature = `${humeur}|${bulle}|${place}`;
    const deja = dans.querySelector(':scope > .lutin');
    if (deja?.dataset.etat === signature) return;
    deja?.remove();
    const lutin = document.createElement('div');
    lutin.className = `lutin ${place} ${humeur}`;
    lutin.dataset.etat = signature;
    lutin.style.animationDelay = `${retard}s`;
    lutin.innerHTML = `${bulle ? '<p></p>' : ''}<canvas aria-hidden="true"></canvas>`;
    if (bulle) {
      lutin.querySelector('p').textContent = bulle;
      lutin.querySelector('p').style.animationDelay = `${retard + .25}s`;
    }
    dans.append(lutin);
    Lutin3D.jouer(lutin.querySelector('canvas'), place === 'traverse' ? 'course' : situation(humeur), retard);
  }

  // Sa tête et son mot selon une note
  function selonNote(note) {
    if (note === null || note === undefined) return ['malin', auHasard(['Oh la balance !', 'Ça, c’est envoyé.', 'Je répète tout !'])];
    if (note <= 4) return ['triste', auHasard(['Aïe aïe aïe !', 'Je me cache !', 'Snif…'])];
    if (note <= 6) return ['malin', auHasard(['Mouais…', 'Diplomate !', 'Ça se discute.'])];
    if (note <= 8) return ['joie', auHasard(['Pas mal !', 'Miam !', 'On en reprend ?'])];
    return ['choc', auHasard(['WAOUH !', 'Combien ?!', 'C’est louche !'])];
  }

  // Devant les quatre notes d'un critère : il remarque surtout les écarts.
  function selonVerdict(notes) {
    const bas = Math.min(...notes), haut = Math.max(...notes);
    if (haut - bas >= 4) return ['choc', 'Ils ont mangé la même chose ?!'];
    if (bas >= 7) return ['joie', 'Carton plein !'];
    if (haut <= 5) return ['triste', 'Appelez les secours !'];
    return ['malin', auHasard(['Tous d’accord… suspect.', 'Ça sent l’arrangement.'])];
  }

  function confettis(dans) {
    const couleurs = ['#f0bd55', '#b3161d', '#1f7a45', '#fdf3dc', '#8fd0ff'];
    dans.insertAdjacentHTML('beforeend', `<div class="confettis">${Array.from({ length: 90 }, (_, k) =>
      `<i style="left:${Math.random() * 100}%;background:${couleurs[k % 5]};animation-delay:${Math.random() * 2}s;animation-duration:${2.5 + Math.random() * 2}s"></i>`).join('')}</div>`);
  }

  return { montrer, selonNote, selonVerdict, confettis, auHasard };
})();
