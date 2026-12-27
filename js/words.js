/*
 * Random Team - team names: a random adjective + a random noun, in the operator's language.
 *
 * Rules to keep when editing the lists:
 *  - fit for any age, also once combined (e.g. no "Magic" together with "Mushrooms");
 *  - every noun is plural and MASCULINE in French, so the adjectives need no agreement logic;
 *  - every French adjective is masculine plural and goes after the noun.
 * The links carry the finished name as text: editing the lists never breaks links already handed out.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TeamWords = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // [English, French]
  var nouns = [
    ['Pandas', 'Pandas'], ['Penguins', 'Pingouins'], ['Koalas', 'Koalas'], ['Dolphins', 'Dauphins'],
    ['Foxes', 'Renards'], ['Hedgehogs', 'Hérissons'], ['Squirrels', 'Écureuils'], ['Owls', 'Hiboux'],
    ['Flamingos', 'Flamants'], ['Toucans', 'Toucans'], ['Llamas', 'Lamas'], ['Kangaroos', 'Kangourous'],
    ['Hamsters', 'Hamsters'], ['Octopuses', 'Poulpes'], ['Crocodiles', 'Crocodiles'], ['Chameleons', 'Caméléons'],
    ['Narwhals', 'Narvals'], ['Walruses', 'Morses'], ['Seahorses', 'Hippocampes'], ['Butterflies', 'Papillons'],
    ['Rabbits', 'Lapins'], ['Tigers', 'Tigres'], ['Wolves', 'Loups'], ['Parrots', 'Perroquets'],
    ['Lynxes', 'Lynx'], ['Dinosaurs', 'Dinosaures'], ['Dragons', 'Dragons'], ['Phoenixes', 'Phénix'],
    ['Yetis', 'Yétis'], ['Robots', 'Robots'], ['Ninjas', 'Ninjas'], ['Pirates', 'Pirates'],
    ['Astronauts', 'Astronautes'], ['Detectives', 'Détectives'], ['Pixies', 'Lutins'], ['Cupcakes', 'Cupcakes'],
    ['Pancakes', 'Pancakes'], ['Donuts', 'Donuts'], ['Muffins', 'Muffins'], ['Cookies', 'Cookies'],
    ['Croissants', 'Croissants'], ['Pineapples', 'Ananas'], ['Broccolis', 'Brocolis'], ['Cactuses', 'Cactus'],
    ['Volcanoes', 'Volcans'], ['Satellites', 'Satellites'], ['Asteroids', 'Astéroïdes'], ['Boomerangs', 'Boomerangs'],
    ['Trombones', 'Trombones'], ['Ukuleles', 'Ukulélés']
  ];

  var adjectives = [
    ['Cosmic', 'cosmiques'], ['Galactic', 'galactiques'], ['Stellar', 'stellaires'], ['Electric', 'électriques'],
    ['Magnetic', 'magnétiques'], ['Turbo', 'turbo'], ['Supersonic', 'supersoniques'], ['Speedy', 'rapides'],
    ['Whirling', 'tourbillonnants'], ['Flying', 'volants'], ['Bouncy', 'bondissants'], ['Acrobatic', 'acrobatiques'],
    ['Nimble', 'agiles'], ['Fearless', 'intrépides'], ['Brave', 'courageux'], ['Daring', 'audacieux'],
    ['Heroic', 'héroïques'], ['Adventurous', 'aventureux'], ['Clever', 'futés'], ['Curious', 'curieux'],
    ['Mysterious', 'mystérieux'], ['Secret', 'secrets'], ['Dreamy', 'rêveurs'], ['Playful', 'espiègles'],
    ['Cheerful', 'joyeux'], ['Giggling', 'hilares'], ['Zany', 'loufoques'], ['Zen', 'zen'],
    ['Legendary', 'légendaires'], ['Invincible', 'invincibles'], ['Unstoppable', 'inarrêtables'], ['Mighty', 'puissants'],
    ['Majestic', 'majestueux'], ['Royal', 'royaux'], ['Golden', 'dorés'], ['Incredible', 'incroyables'],
    ['Fantastic', 'fantastiques'], ['Spectacular', 'spectaculaires'], ['Splendid', 'splendides'], ['Dancing', 'dansants'],
    ['Singing', 'chantants'], ['Musical', 'musicaux'], ['Jazzy', 'jazzy'], ['Funky', 'funky'],
    ['Groovy', 'groovy'], ['Sparkling', 'étincelants'], ['Radiant', 'rayonnants'], ['Fluffy', 'duveteux'],
    ['Tropical', 'tropicaux'], ['Polar', 'polaires']
  ];

  function format(adjective, noun, lang) {
    return lang === 'fr' ? 'Les ' + noun[1] + ' ' + adjective[1] : 'The ' + adjective[0] + ' ' + noun[0];
  }

  /**
   * `count` different team names. No adjective or noun is used twice, as long as the lists are long enough
   * (beyond that, only the combinations are unique).
   * @param {function(Array): Array} shuffle  in-place random shuffle (RandomTeam.shuffle)
   */
  function teamNames(count, lang, shuffle) {
    var n = shuffle(nouns.slice());
    var a = shuffle(adjectives.slice());
    var out = [];
    for (var i = 0; i < count; i++) {
      out.push(format(a[(i + Math.floor(i / n.length)) % a.length], n[i % n.length], lang));
    }
    return out;
  }

  return { nouns: nouns, adjectives: adjectives, format: format, teamNames: teamNames };
});
