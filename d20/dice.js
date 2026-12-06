import { animateDice, createDie } from '../shared/dice-animation.js';

const button = document.getElementById('roll');
const result = document.getElementById('result');
const die = createDie(document.getElementById('die'), 20);
let rolling = false;

function roll() {
  if (rolling) return;

  const value = Math.floor(Math.random() * 20) + 1;
  die.aim(value);
  rolling = true;
  result.textContent = '擲骰中';
  button.setAttribute('aria-disabled', 'true');

  animateDice([die], () => {
    result.textContent = value;
    button.removeAttribute('aria-disabled');
    rolling = false;
  });
}

if (die) {
  button.disabled = false;
  button.addEventListener('click', roll);
  document.addEventListener('keydown', event => {
    if (event.code === 'Space' && !event.repeat && event.target === document.body) {
      event.preventDefault();
      roll();
    }
  });
}
