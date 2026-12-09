import { STATUSES, loadIssues, saveIssues, addIssue, changeStatus, filterIssues, seedIssues } from './board.js';

// Access to localStorage itself can throw when browser storage is disabled.
let storage;
try { storage = window.localStorage; } catch { storage = undefined; }
const loaded = loadIssues(storage);
let issues = loaded.issues;
const board = document.querySelector('#board');
const message = document.querySelector('#message');
const search = document.querySelector('#search');
const priorityFilter = document.querySelector('#filter-priority');
message.textContent = loaded.warning;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function persist(text) {
  message.textContent = saveIssues(storage, issues)
    ? text : `${text} Browser storage is unavailable; changes will be lost on reload.`;
}

function render() {
  const visible = filterIssues(issues, search.value, priorityFilter.value);
  document.querySelector('#total').textContent = `${visible.length} / ${issues.length}`;
  board.replaceChildren();
  for (const [index, status] of STATUSES.entries()) {
    const column = element('section', 'column');
    const heading = element('h3', '', status);
    heading.id = `column-${index}`;
    column.setAttribute('aria-labelledby', heading.id);
    const matching = visible.filter((issue) => issue.status === status);
    heading.append(element('span', 'count', String(matching.length)));
    column.append(heading);
    if (!matching.length) column.append(element('p', 'empty', 'No issues here.'));
    for (const issue of matching) {
      const card = element('article', 'card');
      const meta = element('div', 'card-meta');
      meta.append(element('span', 'issue-id', issue.id), element('span', `priority ${issue.priority.toLowerCase()}`, issue.priority));
      const label = element('label', 'status-label', 'Status');
      const select = element('select');
      select.id = `status-${issue.id}`;
      label.htmlFor = select.id;
      select.setAttribute('aria-label', `Status for ${issue.id}`);
      for (const value of STATUSES) {
        const option = element('option', '', value);
        option.value = value;
        option.selected = value === issue.status;
        select.append(option);
      }
      select.addEventListener('change', () => {
        issues = changeStatus(issues, issue.id, select.value);
        persist(`${issue.id} moved to ${select.value}.`);
        render();
        document.getElementById(select.id)?.focus();
      });
      card.append(meta, element('h4', '', issue.title), label, select);
      column.append(card);
    }
    board.append(column);
  }
}

document.querySelector('#issue-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const title = document.querySelector('#title');
  try {
    issues = addIssue(issues, title.value, document.querySelector('#priority').value);
    persist(`${issues.at(-1).id} created. Clear filters if it is not visible.`);
    title.value = '';
    render();
    title.focus();
  } catch (error) {
    message.textContent = error.message;
    title.focus();
  }
});
search.addEventListener('input', render);
priorityFilter.addEventListener('change', render);
document.querySelector('#reset').addEventListener('click', () => {
  if (!window.confirm('Replace all local issues with the sample board?')) return;
  issues = seedIssues();
  search.value = '';
  priorityFilter.value = '';
  persist('Demo reset to sample issues.');
  render();
});
render();
