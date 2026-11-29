// Stop (TRIAL, decided 2026-11-25 for one week in the pilot project): if the master's reply since the last user
// prompt is almost all English, block once and ask for a Korean rewrite. Every check that blocks, and every
// near-miss, goes to ~/.agent-kit/korean-check.log so catches and false alarms can be counted after the trial.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readInput, emit, safe } from './common.mjs';

const MIN_LATIN = 60;     // shorter replies are never judged
const MIN_RATIO = 0.15;   // Hangul share of letters; Korean prose with English terms sits far above this

export function prose(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, ' ')          // code blocks
    .replace(/`[^`\n]*`/g, ' ')               // inline code
    .replace(/\]\([^)]*\)/g, '] ')            // markdown link targets
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[A-Za-z]:[\\/]\S*/g, ' ')       // Windows paths
    .replace(/\S*[\\/]\S*/g, ' ')             // other paths
    .replace(/\b\w+\.\w{1,5}\b/g, ' ')        // file names like kit.mjs
    .replace(/\b[a-z]+[A-Z]\w*\b|\b\w+_\w+\b/g, ' '); // camelCase, snake_case
}

export function measure(text) {
  const p = prose(text);
  const hangul = (p.match(/[가-힣]/g) ?? []).length;
  const latin = (p.match(/[A-Za-z]/g) ?? []).length;
  return { hangul, latin, ratio: hangul + latin ? hangul / (hangul + latin) : 1 };
}

// Text of every assistant message after the last real user prompt (tool results are not prompts).
export function lastReply(transcriptPath) {
  const lines = fs.readFileSync(transcriptPath, 'utf8').split('\n').filter(Boolean);
  const parts = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    let e; try { e = JSON.parse(lines[i]); } catch { continue; }
    const content = e.message?.content;
    if (e.type === 'user') {
      const isPrompt = typeof content === 'string' || (Array.isArray(content) && content.some((c) => c.type === 'text'));
      if (isPrompt && !e.isMeta) break;
      continue;
    }
    if (e.type === 'assistant' && Array.isArray(content)) {
      for (const c of content) if (c.type === 'text') parts.unshift(c.text);
    }
  }
  return parts.join('\n');
}

if (process.argv[1]?.endsWith('korean-check.mjs')) {
  safe(() => {
    const input = readInput();
    // Headless runs (claude -p started by the master or the kit) print AI-facing text on purpose.
    // AI-NOTE: 2026-11-26 false alarm: a verbatim English subagent report in a `claude -p` run was blocked.
    if (process.env.AGENT_KIT_HEADLESS) return;
    if (!input.transcript_path || !fs.existsSync(input.transcript_path)) return;
    const reply = lastReply(input.transcript_path);
    const m = measure(reply);
    if (m.latin < MIN_LATIN || m.ratio >= MIN_RATIO * 2) return;
    const block = m.ratio < MIN_RATIO && !input.stop_hook_active;
    const log = path.join(process.env.AGENT_KIT_HOME || path.join(os.homedir(), '.agent-kit'), 'korean-check.log');
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), project: path.basename(input.cwd ?? ''), block, ...m, head: reply.slice(0, 160) }) + '\n');
    if (block) emit({ decision: 'block', reason: '[kit 한국어 검사] 방금 응답이 거의 영어였습니다. 사용자에게 보이는 설명을 한국어로 다시 써 주세요(코드·식별자·명령은 그대로).' });
  });
}
