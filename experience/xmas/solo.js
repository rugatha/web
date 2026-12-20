import { questions } from './solo-questions.js?v=20261220';

const main = document.querySelector('#quiz-main');
main.innerHTML = `
  <section class="paper solo-card" aria-labelledby="solo-title">
    <div class="heading">
      <div class="kicker">✦　CHRISTMAS QUIZ　✦</div>
      <h1 id="solo-title">Rugatha 小學堂</h1>
      <div class="ribbon">聖誕問答・單人版</div>
      <p>先想想你的答案，再翻開來看。沒有計時，也不用記分。</p>
    </div>
    <div class="solo-meta">
      <label for="solo-jump">跳到題目</label>
      <select id="solo-jump"></select>
    </div>
    <progress id="solo-progress" max="${questions.length}" value="1" aria-label="題目進度"></progress>
    <div id="solo-question"></div>
    <div class="solo-actions">
      <button type="button" id="solo-prev">上一題</button>
      <button type="button" id="solo-next">下一題</button>
    </div>
    <footer>依 2026 年聖誕趴的題目整理，統計與名單以當時為準。</footer>
  </section>`;

const questionView = document.querySelector('#solo-question');
const jump = document.querySelector('#solo-jump');
const progress = document.querySelector('#solo-progress');
const prev = document.querySelector('#solo-prev');
const next = document.querySelector('#solo-next');

let index = 0;
for (let n = 0; n < questions.length; n++) {
  const option = document.createElement('option');
  option.value = n;
  option.textContent = `第 ${n + 1} / ${questions.length} 題`;
  jump.append(option);
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function show(n, moveFocus = false) {
  if (!Number.isInteger(n) || n < 0 || n >= questions.length) return;
  index = n;
  const q = questions[index];
  jump.value = index;
  progress.value = index + 1;
  prev.disabled = index === 0;
  next.textContent = index === questions.length - 1 ? '回第一題' : '下一題';

  const prompt = el('h2', q.prompt, 'prompt');
  prompt.tabIndex = -1;
  questionView.replaceChildren(prompt);
  const choices = q.options ?? q.subjects;
  if (choices) {
    const list = el('ul', '', 'solo-choices');
    if (q.ordered) {
      list.setAttribute('aria-label', '待排序的選項');
      questionView.append(el('p', '試著在心裡排出順序。', 'status'));
    } else if (q.options) {
      list.classList.add('lettered');
      list.setAttribute('aria-label', '選項');
    }
    for (const choice of choices) list.append(el('li', choice));
    questionView.append(list);
  }

  const reveal = el('button', q.answerLabel ?? '看答案', 'primary wide');
  reveal.type = 'button';
  reveal.setAttribute('aria-expanded', 'false');
  reveal.setAttribute('aria-controls', 'solo-answer');
  const answer = el('section', '', 'solution');
  answer.id = 'solo-answer';
  answer.setAttribute('aria-label', '答案');
  answer.hidden = true;
  reveal.addEventListener('click', () => {
    answer.hidden = !answer.hidden;
    reveal.setAttribute('aria-expanded', String(!answer.hidden));
    reveal.textContent = answer.hidden ? (q.answerLabel ?? '看答案') : '收起答案';
    if (!answer.hidden && !answer.childNodes.length) {
      answer.append(el('h3', q.answerLabel?.includes('參考') ? '參考答案' : '答案'));
      answer.append(el('p', q.solution, 'lines'));
      if (q.link) {
        const link = el('a', q.link.label);
        link.href = q.link.href;
        answer.append(link);
      }
    }
  });
  questionView.append(reveal, answer);
  if (moveFocus) {
    prompt.focus({ preventScroll: true });
    prompt.scrollIntoView({ block: 'nearest' });
  }
}

jump.addEventListener('change', () => show(Number(jump.value), true));
prev.addEventListener('click', () => show(index - 1, true));
next.addEventListener('click', () => show((index + 1) % questions.length, true));
show(0);
