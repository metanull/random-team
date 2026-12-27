/* Random Team - participant page (r.html#<code>[.<recipient code>] or r.html#t.<team code>): decodes the URL fragment.
 * The fragment (after #) is never sent to the web server, so the code stays on the phone. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  function state(which) {
    ['ready', 'shown', 'error'].forEach(function (s) { $('state-' + s).hidden = s !== which; });
  }

  /** Set a translated text that follows the language switch. */
  function setText(id, key) {
    $(id).setAttribute('data-i18n', key);
    $(id).textContent = window.I18n.t(key);
  }

  function fail(key) {
    setText('error-msg', key);
    state('error');
  }

  var name = null;       // the drawn name, or the team name
  var mates = null;      // string[] for a team link, null for a pair
  var recipient = null;

  // "Hello <recipient>": lets someone who received the wrong link notice it before revealing.
  function renderHello() {
    $('hello').hidden = !recipient;
    $('hello-title').textContent = recipient ? window.I18n.t('phoneHello', { name: recipient }) : '';
    $('hello-check').textContent = recipient ? window.I18n.t('phoneWrongPerson', { name: recipient }) : '';
  }

  function init() {
    var code = location.hash.replace(/^#/, '');
    name = null;
    mates = null;
    recipient = null;
    clear();
    renderHello();
    if (!code) return fail('phoneNoCode');
    try {
      var isTeam = window.RandomTeam.isTeamLink(code);
      var link = isTeam ? window.RandomTeam.decodeTeamLink(code) : window.RandomTeam.decodeLink(code);
      name = isTeam ? link.team : link.name;
      mates = isTeam ? link.mates : null;
      recipient = link.recipient;
    } catch (e) {
      return fail('phoneInvalid');
    }
    renderHello();
    setText('reveal-btn', mates ? 'phoneShowTeam' : 'phoneShow');
    setText('intro', mates ? 'phoneIntroTeam' : 'phoneIntro');
    $('name').classList.toggle('team-name', !!mates);
    $('mates-box').hidden = !mates;
    state('ready');
  }

  function clear() {
    $('name').textContent = '';
    $('mates').textContent = '';
  }

  $('reveal-btn').addEventListener('click', function () {
    if (!name) return;
    clear();
    $('name').textContent = name;
    (mates || []).forEach(function (mate) {
      var li = document.createElement('li');
      li.textContent = mate;
      $('mates').appendChild(li);
    });
    state('shown');
  });

  $('hide-btn').addEventListener('click', function () {
    clear();
    state('ready');
  });

  window.I18n.init(renderHello);
  window.addEventListener('hashchange', init);
  init();
})();
