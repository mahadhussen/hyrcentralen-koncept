/* Mobilmenyn. Samma länkar som i toppen, bakom en knapp under 940 px. */
(function () {
  'use strict';
  var nav = document.querySelector('header nav'), links = nav && nav.querySelector('.navlinks');
  if (!links) return;
  var b = document.createElement('button');
  b.type = 'button'; b.className = 'menyknapp'; b.textContent = 'Meny';
  b.setAttribute('aria-expanded', 'false'); links.id = 'meny'; b.setAttribute('aria-controls', 'meny');
  function satt(on) { nav.classList.toggle('oppen', on); b.setAttribute('aria-expanded', String(on)); b.textContent = on ? 'Stäng' : 'Meny'; }
  b.addEventListener('click', function () { satt(!nav.classList.contains('oppen')); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('oppen')) { satt(false); b.focus(); } });
  nav.appendChild(b);
})();
