export const STATUSES = ['To Do', 'In Progress', 'Done'];
export const PRIORITIES = ['Low', 'Medium', 'High'];
export const STORAGE_KEY = 'jira-coding-agent-demo.v1';

export function seedIssues() {
  return [
    { id: 'DEMO-1', title: 'Document the Jira coding agent workflow', priority: 'High', status: 'Done' },
    { id: 'DEMO-2', title: 'Build a local issue board', priority: 'High', status: 'In Progress' },
    { id: 'DEMO-3', title: 'Try a small agent-assisted improvement', priority: 'Medium', status: 'To Do' },
  ];
}

export function isIssue(issue) {
  return issue !== null && typeof issue === 'object'
    && typeof issue.id === 'string' && /^DEMO-[1-9]\d*$/.test(issue.id)
    && Number.isSafeInteger(Number(issue.id.slice(5)))
    && typeof issue.title === 'string' && issue.title.trim().length > 0 && issue.title.length <= 120
    && PRIORITIES.includes(issue.priority) && STATUSES.includes(issue.status);
}

export function loadIssues(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return { issues: seedIssues(), warning: '' };
    const issues = JSON.parse(raw);
    if (!Array.isArray(issues) || !issues.every(isIssue)
      || new Set(issues.map((issue) => issue.id)).size !== issues.length) {
      throw new Error('Invalid saved board');
    }
    return { issues, warning: '' };
  } catch {
    return { issues: seedIssues(), warning: 'Saved board unavailable. Showing sample issues; changes may not persist.' };
  }
}

export function saveIssues(storage, issues) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(issues));
    return true;
  } catch {
    return false;
  }
}

export function addIssue(issues, title, priority) {
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanTitle || cleanTitle.length > 120) throw new Error('Enter a title between 1 and 120 characters.');
  if (!PRIORITIES.includes(priority)) throw new Error('Choose a valid priority.');
  const nextId = issues.reduce((max, issue) => Math.max(max, Number(issue.id.slice(5))), 0) + 1;
  if (!Number.isSafeInteger(nextId)) throw new Error('Issue ID limit reached. Reset the demo to continue.');
  return [...issues, { id: `DEMO-${nextId}`, title: cleanTitle, priority, status: 'To Do' }];
}

export function changeStatus(issues, id, status) {
  if (!STATUSES.includes(status)) throw new Error('Choose a valid status.');
  if (!issues.some((issue) => issue.id === id)) throw new Error('Issue not found.');
  return issues.map((issue) => issue.id === id ? { ...issue, status } : issue);
}

export function filterIssues(issues, query, priority) {
  const normalized = query.trim().toLowerCase();
  return issues.filter((issue) => `${issue.id} ${issue.title}`.toLowerCase().includes(normalized)
    && (!priority || issue.priority === priority));
}
