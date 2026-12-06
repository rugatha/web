import { createDiceTray } from './dice-tray.js';

const abilities = [
  ['STR', '力量', 'Strength'],
  ['DEX', '敏捷', 'Dexterity'],
  ['CON', '體魄', 'Constitution'],
  ['INT', '智力', 'Intelligence'],
  ['WIS', '感知', 'Wisdom'],
  ['CHA', '魅力', 'Charisma']
];

const copy = {
  zh: {
    abilities: '六項基本能力',
    assignmentHelp: '六組都擲完後，將每組數值分配給一項能力。能力加值可先選，調整值會依加值後的能力值自動更新。',
    base: '擲骰數值',
    bonus: '能力加值',
    score: '能力值',
    modifier: '調整值',
    rolls: '六組擲骰結果',
    rollHelp: '每按一次擲一組 4d6，捨棄一顆最低的骰子，其餘三顆相加。',
    rollHelpHighest: '每按一次擲一組 4d6，捨棄一顆最高的骰子，其餘三顆相加。',
    dropHighest: '改移除最高數值',
    roll: n => `擲第 ${n} 組`,
    rolling: '擲骰中…',
    choose: '選擇一組',
    group: n => `第 ${n} 組`,
    progress: (count, total) => `已擲出 ${count}／${total} 組`,
    assigned: (count, total) => `已分配 ${count}／${total} 組`,
    kept: '保留',
    discarded: '捨棄'
  },
  en: {
    abilities: 'Ability Scores',
    assignmentHelp: 'Roll all six sets, then assign one set to each ability. You can select bonuses anytime. Modifiers update from the ability scores with bonuses applied.',
    base: 'Rolled score',
    bonus: 'Ability bonus',
    score: 'Ability score',
    modifier: 'Modifier',
    rolls: 'Six Roll Results',
    rollHelp: 'Roll one set of 4d6 per click. Set aside one lowest die and add the other three.',
    rollHelpHighest: 'Roll one set of 4d6 per click. Set aside one highest die and add the other three.',
    dropHighest: 'Drop the highest die',
    roll: n => `Roll set ${n}`,
    rolling: 'Rolling…',
    choose: 'Select set',
    group: n => `Set ${n}`,
    progress: (count, total) => `${count} of ${total} sets rolled`,
    assigned: (count, total) => `${count} of ${total} sets assigned`,
    kept: 'Kept',
    discarded: 'Dropped'
  }
};

const count = abilities.length;
const signed = value => value >= 0 ? `+${value}` : `−${Math.abs(value)}`;
const bonusOptions = Array.from({ length: 11 }, (_, i) => i - 5).map(value =>
  `<option value="${value}"${value === 0 ? ' selected' : ''}>${signed(value)}</option>`).join('');

export function createCharacterRoller(rollDie) {
  const panel = document.getElementById('creation-panel');
  const rollButton = document.getElementById('creation-roll');
  const dropHighest = document.getElementById('creation-drop-highest');
  const rollHelp = document.getElementById('creation-roll-help');
  const abilityHeading = panel.querySelector('.creation-ability-heading');
  const status = panel.querySelector('.creation-status');
  const results = panel.querySelector('.creation-rolls');
  const grid = panel.querySelector('.creation-abilities');
  const tray = createDiceTray(panel.querySelector('.creation-tray'));

  let text = copy.zh;
  const rounds = [];
  let rolling = false;

  grid.innerHTML = abilities.map(([code]) => {
    const id = `creation-${code.toLowerCase()}`;
    return `<section class="creation-ability" aria-labelledby="${id}-name">
      <h3 id="${id}-name"><span data-ability-name></span> <small>${code}</small></h3>
      <div class="creation-score">
        <output data-ability-score aria-labelledby="${id}-name ${id}-score">—</output>
        <span id="${id}-score" data-creation-text="score"></span>
      </div>
      <label id="${id}-roll-label" for="${id}-roll" data-creation-text="base"></label>
      <select id="${id}-roll" data-ability-roll aria-labelledby="${id}-name ${id}-roll-label" disabled></select>
      <label id="${id}-bonus-label" for="${id}-bonus" data-creation-text="bonus"></label>
      <select id="${id}-bonus" data-ability-bonus aria-labelledby="${id}-name ${id}-bonus-label">
        ${bonusOptions}
      </select>
      <div class="creation-modifier">
        <span id="${id}-modifier" data-creation-text="modifier"></span>
        <output data-ability-modifier aria-labelledby="${id}-name ${id}-modifier">—</output>
      </div>
    </section>`;
  }).join('');

  const cards = [...grid.children].map((card, index) => ({
    ability: abilities[index],
    rolled: card.querySelector('[data-ability-roll]'),
    bonus: card.querySelector('[data-ability-bonus]'),
    name: card.querySelector('[data-ability-name]'),
    score: card.querySelector('[data-ability-score]'),
    modifier: card.querySelector('[data-ability-modifier]')
  }));
  const assigned = Array(count).fill('');

  function summarizeRound(rolls) {
    const discarded = dropHighest.checked ? Math.max(...rolls) : Math.min(...rolls);
    const discardedIndex = rolls.indexOf(discarded);
    const kept = rolls.filter((_, index) => index !== discardedIndex);
    const total = kept.reduce((sum, value) => sum + value, 0);
    return { discarded, discardedIndex, kept, total };
  }

  function updateAssignments() {
    const ready = !rolling && rounds.length === count;
    const totals = ready ? rounds.map(rolls => summarizeRound(rolls).total) : [];
    cards.forEach(({ rolled, bonus, score, modifier }, index) => {
      const selected = assigned[index];
      rolled.disabled = !ready;
      rolled.replaceChildren(new Option(text.choose, ''), ...totals.map((total, position) => {
        const id = String(position);
        const option = new Option(`${text.group(position + 1)} · ${total}`, id);
        option.disabled = id !== selected && assigned.includes(id);
        return option;
      }));
      rolled.value = selected;
      const value = selected === '' ? null : totals[Number(selected)] + Number(bonus.value);
      score.value = value === null ? '—' : value;
      modifier.value = value === null ? '—' : signed(Math.floor((value - 10) / 2));
    });
  }

  function renderResults() {
    results.hidden = !rounds.length;
    results.innerHTML = rounds.map(summarizeRound).map(({ kept, discarded, total }, index) => `<li class="creation-round">
      <div class="creation-round__heading"><span>${text.group(index + 1)}</span><strong>${total}</strong></div>
      <div class="creation-round__dice">
        <span class="creation-round__kept" aria-label="${text.kept} ${kept.join(', ')}">
          ${kept.map(value => `<span aria-hidden="true">${value}</span>`).join('')}
        </span>
        <span class="creation-round__discarded" aria-label="${text.discarded} ${discarded}" title="${text.discarded}">${discarded}</span>
      </div>
    </li>`).join('');
  }

  function updateStatus() {
    const assignedCount = assigned.filter(value => value !== '').length;
    const complete = rounds.length === count;
    status.textContent = complete ? text.assigned(assignedCount, count) : text.progress(rounds.length, count);
    rollButton.hidden = complete;
    if (!complete) rollButton.textContent = rolling ? text.rolling : text.roll(rounds.length + 1);
    rollButton.setAttribute('aria-disabled', String(rolling));
  }

  function updateRollHelp() {
    rollHelp.textContent = dropHighest.checked ? text.rollHelpHighest : text.rollHelp;
  }

  function setLanguage(language) {
    text = copy[language];
    panel.querySelectorAll('[data-creation-text]').forEach(element => {
      element.textContent = text[element.dataset.creationText];
    });
    cards.forEach(({ ability, name }) => { name.textContent = ability[language === 'en' ? 2 : 1]; });
    updateRollHelp();
    updateAssignments();
    renderResults();
    updateStatus();
  }

  function rollRound() {
    const rolls = Array.from({ length: 4 }, () => rollDie(6));

    tray.show([{ sides: 6, rolls }], () => {
      rounds.push(rolls);
      rolling = false;
      tray.setDiscarded(summarizeRound(rolls).discardedIndex);
      renderResults();
      if (rounds.length === count) {
        updateAssignments();
        if (document.activeElement === rollButton) abilityHeading.focus({ preventScroll: true });
      }
      updateStatus();
    });
  }

  rollButton.addEventListener('click', () => {
    if (rolling || rounds.length === count) return;
    rolling = true;
    updateStatus();
    rollRound();
  });

  dropHighest.addEventListener('change', () => {
    updateRollHelp();
    renderResults();
    updateAssignments();
    if (!rolling && rounds.length) tray.setDiscarded(summarizeRound(rounds.at(-1)).discardedIndex);
  });

  cards.forEach(({ rolled, bonus }, index) => {
    rolled.addEventListener('change', () => {
      assigned[index] = rolled.value;
      updateAssignments();
      updateStatus();
    });
    bonus.addEventListener('change', updateAssignments);
  });

  return { setLanguage };
}
