// La voix off du père Noël : des répliques enregistrées à l'avance.
const Voix = (() => {
  const REPLIQUES = {
    // Avant chaque question, pendant le passage filmé
    'L’accueil': ['Ho ho ho ! Commençons par le commencement. Vous a-t-on ouvert la porte, ou avez-vous dû passer par la cheminée, comme moi ?', 'Ho ho ! Le sourire à l’entrée, mes enfants : sincère, ou juste pour rester sur ma liste des gentils ?'],
    'L’ambiance': ['Parlons ambiance. Magie de Noël, ou salle d’attente chez le dentiste des rennes ?', 'La déco, maintenant. Trois guirlandes et une prière, ou mieux que chez moi au pôle Nord ?'],
    'L’entrée': ['Voici venu le temps de l’entrée. Mise en bouche, ou mise en garde ?', 'Ho ho, l’entrée ! Celle qui décide si l’on reste, ou si l’on file manger les carottes des rennes.'],
    'Le plat': ['Le plat de résistance. Avez-vous résisté, mes petits ?', 'Passons aux choses sérieuses : le plat. Et le père Noël s’y connaît, regardez mon ventre.'],
    'Le dessert': ['Le dessert ! La dernière chance de se faire pardonner tout le reste.', 'Et le dessert ? Un cadeau du ciel, ou un morceau de charbon ?'],
    'Le mot de la fin': ['C’est le moment de balancer. Avec amour, évidemment : je vous écoute, et je note tout.', 'Un dernier mot ? Rappelez-vous que ces gens dorment dans le même chalet que vous.'],

    // Pendant l'émission
    ouverture: ['Ho ho ho ! Bonsoir les enfants, petits et très grands ! Ici le père Noël. J’ai tout vu, tout entendu, et bienvenue au Dîner Presque Parfait !'],
    soiree: [
      'Le premier soir, aux fourneaux : {noms}. La famille a eu peur. La famille avait peut-être raison.',
      'Deuxième soir : {noms}. Trois talents, et une seule casserole propre.',
      'Troisième soir : {noms}. Des ambitions de grand chef, et le matériel d’un chalet de location.',
      'Quatrième soir : {noms}. Mes lutins me signalent que personne n’a lu la recette jusqu’au bout.',
      'Dernière brigade à entrer dans l’arène : {noms}. Aucune pression. Enfin si, énormément. J’ai mon carnet.',
    ],
    note_basse: ['Ho là là. Même mes rennes ont détourné le regard.', 'Quelle sévérité ! Voilà quelqu’un qui aura du charbon sous le sapin.', 'C’est noté. Et ce ne sera jamais pardonné.', 'Je propose qu’on évite de les asseoir côte à côte au réveillon.'],
    note_moyenne: ['La note diplomatique. Celle qui permet de garder ses cadeaux.', 'Ni gentil, ni méchant. Un courage remarquable.', 'Poli. Très poli. Suspicieusement poli.', 'Traduction : on a connu mieux, mais on a connu la cantine des lutins.'],
    note_haute: ['Ho ho ! Quelle générosité ! Des chocolats auraient-ils circulé sous la table ?', 'Rien que ça ! Je veux la même chose dans ma hotte.', 'Une note pareille, ça sent la corruption et le vin chaud.', 'Attention, à ce niveau-là, on vous redemande de cuisiner à Pâques.'],
    classement: ['L’heure est grave, mes enfants. Posez les fourchettes, éloignez les couteaux : voici le classement.'],
    devoile: ['Quelqu’un va faire la vaisselle avec beaucoup d’amertume.', 'Une place honorable, diront ceux qui ne l’ont pas eue.', 'Ça se resserre, et les regards aussi.', 'Si près du but. C’est presque pire.'],
    essai: ['Ho ho ho ! Ici le père Noël, et ce soir je ne ferai aucun cadeau.'],
    noms: ['{noms} !'],
    gagnant: ['Ho ho ho ! Victoire pour {noms} ! La modestie n’est plus du tout à l’ordre du jour. Joyeux Noël à tous !'],
  };

  const compteurs = {};
  function replique(genre, noms = '', rang) {
    const liste = REPLIQUES[genre];
    if (!liste) return '';
    const n = rang ?? compteurs[genre] ?? 0;
    compteurs[genre] = n + 1;
    return liste[n % liste.length].replace('{noms}', noms);
  }

  // Table "phrase → enregistrement", produite par outils/generer-voix.js
  let table = null;
  const charger = () => table || (table = fetch('voix.json').then(r => r.json()).catch(() => { table = null; return {}; }));
  const lecteur = typeof Audio === 'undefined' ? null : new Audio();
  let finir = null, tour = 0;

  function taire() {
    tour++;
    lecteur.pause();
    finir?.();
  }

  async function jouer(source, moi) {
    const blob = source instanceof Blob ? source : await (await fetch(source)).blob();
    if (moi !== tour) return;
    const adresse = URL.createObjectURL(blob);
    await new Promise(fin => {
      const secours = setTimeout(() => finir?.(), 25000);
      finir = () => { finir = null; clearTimeout(secours); fin(); };
      lecteur.onended = lecteur.onerror = () => finir?.();
      lecteur.src = adresse;
      lecteur.play().catch(() => finir?.());
    });
    URL.revokeObjectURL(adresse);
  }

  // Dit une phrase (ou plusieurs à la suite). Une phrase sans enregistrement reste muette.
  // Un son (réaction en direct) se joue tel quel.
  async function dire(phrases) {
    taire();
    const moi = tour;
    if (config.voix === false) return;
    const connues = await charger();
    for (const phrase of [].concat(phrases)) {
      const source = phrase instanceof Blob ? phrase : connues[phrase];
      if (moi !== tour || !source) continue;
      await jouer(source, moi).catch(() => {});
    }
  }

  const connait = async phrase => !!(await charger())[phrase];

  return { REPLIQUES, dire, taire, replique, connait };
})();
if (typeof module !== 'undefined') module.exports = Voix;
