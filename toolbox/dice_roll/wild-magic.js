import { createDiceTray } from './dice-tray.js';

const translations = {
  zh: {
    title: '狂野魔法潮湧',
    roll: '擲 d100',
    loading: '載入狂野魔法潮湧表…',
    rolling: '擲骰中…',
    error: '狂野魔法潮湧表載入失敗，請再試一次。'
  },
  en: {
    title: 'Wild Magic Surge',
    roll: 'Roll d100',
    loading: 'Loading the Wild Magic Surge table…',
    rolling: 'Rolling…',
    error: 'The Wild Magic Surge table could not be loaded. Try again.'
  }
};

const format = value => String(value).padStart(2, '0');

function readRows(description) {
  const rows = new Map();
  for (const line of description.split('\n')) {
    const entry = line.match(/^(\d{2})–(\d{2})：(.+)$/);
    if (!entry) continue;
    const [, start, end, effect] = entry;
    const last = Number(end) || 100;
    if (Number(start) < 1 || last !== Number(start) + 1 || rows.has(Number(start)) || rows.has(last)) {
      throw new Error('Invalid Wild Magic table range');
    }
    rows.set(Number(start), effect);
    rows.set(last, effect);
  }
  if (rows.size !== 100) throw new Error('Incomplete Wild Magic table');
  return rows;
}

async function loadTable() {
  const response = await fetch(new URL('../shared/abilities.json', import.meta.url));
  if (!response.ok) throw new Error(`Ability catalog returned HTTP ${response.status}`);
  const { abilities } = await response.json();
  const surge = abilities.find(ability =>
    ability.sub_category === 'sorcerer_wild_magic' && ability.title_en === 'Wild Magic Surge');
  return { zh: readRows(surge.desc_zh), en: readRows(surge.desc_en) };
}

export function createWildMagicRoller(rollDie) {
  const panel = document.getElementById('wild-magic-panel');
  const button = document.getElementById('wild-magic-roll');
  const tray = createDiceTray(panel.querySelector('.wild-magic-tray'));
  const status = document.getElementById('wild-magic-status');
  const result = document.getElementById('wild-magic-result');
  const total = document.getElementById('wild-magic-total');
  const effect = document.getElementById('wild-magic-effect');

  let language = 'zh';
  let table;
  let lastRoll;
  let state = 'idle';

  tray.show([{ sides: 100, rolls: [100] }]);

  function setState(next) {
    state = next;
    const busy = state === 'loading' || state === 'rolling';
    button.setAttribute('aria-disabled', String(busy));
    render();
  }

  function render() {
    const text = translations[language];
    status.hidden = !(state in text);
    status.textContent = status.hidden ? '' : text[state];
    result.hidden = state !== 'result';
    if (result.hidden) return;

    total.textContent = format(lastRoll);
    effect.textContent = table[language].get(lastRoll);
  }

  button.addEventListener('click', async () => {
    if (state === 'loading' || state === 'rolling') return;

    if (!table) {
      setState('loading');
      try {
        table = await loadTable();
      } catch {
        setState('error');
        return;
      }
    }

    lastRoll = rollDie(100);
    setState('rolling');
    tray.show([{ sides: 100, rolls: [lastRoll] }], () => setState('result'));
  });

  return {
    setLanguage(nextLanguage) {
      language = nextLanguage;
      panel.querySelectorAll('[data-wild-magic-text]').forEach(element => {
        element.textContent = translations[language][element.dataset.wildMagicText];
      });
      render();
    }
  };
}
