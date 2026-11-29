// workflow/backlog.json: the single source of task state (replaces runs/<task>/ folders).
// AI-NOTE: JSON, not Markdown, because models overwrite structured JSON far less often than prose.
import path from 'node:path';
import { readJson, writeJson } from './lib.mjs';

export const STATUSES = ['todo', 'doing', 'review', 'done', 'blocked'];
export const SIZES = ['quick', 'lite', 'full'];

export function backlogPath(root) { return path.join(root, 'workflow', 'backlog.json'); }

export function load(root) {
  const b = readJson(backlogPath(root), { version: 1, epics: [], tasks: [] });
  b.epics ??= []; b.tasks ??= [];
  return b;
}

export function save(root, b) { writeJson(backlogPath(root), b); }

function nextId(items, prefix) {
  const n = items.map((x) => Number(String(x.id).slice(prefix.length))).filter(Number.isFinite);
  return `${prefix}${(n.length ? Math.max(...n) : 0) + 1}`;
}

export function addEpic(b, { title, spec = null }) {
  if (!title) throw new Error('epic needs a title');
  const epic = { id: nextId(b.epics, 'E'), title, spec, status: 'open', created: new Date().toISOString() };
  b.epics.push(epic);
  return epic;
}

export function addTask(b, { epic = null, title, size = 'lite', accept = [] }) {
  if (!title) throw new Error('task needs a title');
  if (!SIZES.includes(size)) throw new Error(`size must be one of ${SIZES.join('/')}`);
  if (epic && !b.epics.some((e) => e.id === epic)) throw new Error(`unknown epic ${epic}`);
  const task = {
    id: nextId(b.tasks, 'T'), epic, title, size, status: 'todo', acceptance: accept,
    base: null, author: null, commit: null, calls: 0, reviews: [], created: new Date().toISOString(),
  };
  b.tasks.push(task);
  return task;
}

export function getTask(b, id) {
  const t = b.tasks.find((x) => x.id === id);
  if (!t) throw new Error(`unknown task ${id}`);
  return t;
}

export function setStatus(task, status) {
  if (!STATUSES.includes(status)) throw new Error(`status must be one of ${STATUSES.join('/')}`);
  task.status = status;
  task.updated = new Date().toISOString();
}

export function epicDone(b, epicId) {
  const tasks = b.tasks.filter((t) => t.epic === epicId);
  return tasks.length > 0 && tasks.every((t) => t.status === 'done');
}

// Five Korean lines for the SessionStart hook and `kit status`. Short on purpose: it is injected every session.
export function summary(b) {
  const count = (s) => b.tasks.filter((t) => t.status === s).length;
  const open = b.tasks.filter((t) => ['doing', 'review', 'blocked'].includes(t.status));
  const next = b.tasks.find((t) => t.status === 'todo');
  const lines = [
    `[kit] 백로그: 할 일 ${count('todo')} · 진행 ${count('doing') + count('review')} · 막힘 ${count('blocked')} · 완료 ${count('done')}`,
  ];
  for (const t of open.slice(0, 3)) {
    const last = t.reviews.at(-1);
    lines.push(`- ${t.id} [${t.status}] ${t.title}${last ? ` (최근 검수 ${last.verdict}, ${last.by})` : ''}`);
  }
  if (next && lines.length < 5) lines.push(`- 다음: ${next.id} ${next.title}`);
  return lines.join('\n');
}
