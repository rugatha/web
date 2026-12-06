import { animateDice, createDie } from '../../shared/dice-animation.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function moveAside(grid, discardedIndex) {
  const tiles = [...grid.children];
  const previousIndex = tiles.findIndex(die => die.classList.contains('dice-tile--discarded'));
  if (previousIndex === discardedIndex) return;

  const before = reducedMotion.matches ? null : tiles.map(die => die.getBoundingClientRect());
  tiles.forEach((die, index) => {
    die.getAnimations().forEach(animation => animation.cancel());
    die.classList.toggle('dice-tile--discarded', index === discardedIndex);
  });
  if (!before) return;

  const after = tiles.map(die => die.getBoundingClientRect());
  tiles.forEach((die, index) => {
    const x = before[index].left - after[index].left;
    const y = before[index].top - after[index].top;
    if (x || y) die.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }],
      { duration: 240, easing: 'ease-out' });
  });
}

export function createDiceTray(tray) {
  const grid = tray.firstElementChild;
  const dice = new Map();
  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) dice.get(entry.target)?.setVisible(entry.isIntersecting);
  }, { root: tray });
  let cancel = () => {};

  function show(groups, settled) {
    cancel();
    visibility.disconnect();
    dice.forEach(die => die.dispose());
    dice.clear();
    tray.hidden = !groups.length;
    const tiles = document.createDocumentFragment();

    function addDie(tile, kind, value) {
      const canvas = document.createElement('canvas');
      const die = createDie(canvas, kind, { rounded: true, startFaceForward: true });
      if (die) {
        if (value !== undefined) die.aim(value, dice.size);
        dice.set(canvas, die);
        visibility.observe(canvas);
      }
      tile.append(canvas);
    }

    for (const { sides, rolls } of groups) {
      for (const roll of rolls) {
        const tile = document.createElement('figure');
        tile.className = 'dice-tile';
        if (sides === 100) {
          tile.classList.add('dice-tile--pair');
          const percentile = roll % 100;
          addDie(tile, 'tens', Math.floor(percentile / 10) * 10);
          addDie(tile, 'ones', percentile % 10);
        } else {
          addDie(tile, sides, roll);
        }
        const label = document.createElement('figcaption');
        label.textContent = `d${sides}`;
        tile.append(label);
        tiles.append(tile);
      }
    }

    grid.replaceChildren(tiles);
    tray.scrollTop = 0;
    if (settled) cancel = animateDice([...dice.values()], settled);
    else dice.forEach(die => die.frame(Infinity));
  }

  return { show, setDiscarded: index => moveAside(grid, index) };
}
