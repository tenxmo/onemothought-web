// Read a Claude Code transcript (.jsonl) into the lines each voice actually wrote.
//
// me:     what he typed. Not hook output, system reminders, command echoes,
//         background-task notices, tool results, or text he pasted in.
// claude: Claude's prose replies. Not thinking, tool calls, code, tables or footers.

const WRAPPERS = [
  /<system-reminder>[\s\S]*?<\/system-reminder>/g,
  /<pasted_content[^>]*>[\s\S]*?<\/pasted_content[^>]*>/g,
  /<local-command-[a-z]+>[\s\S]*?<\/local-command-[a-z]+>/g,
  /<command-[a-z]+>[\s\S]*?<\/command-[a-z]+>/g,
];
const NOT_HIS = [/^\[SYSTEM NOTIFICATION/, /<task-notification>/, /^\[Request interrupted/, /^Caveat:/];

function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  if (content.some((b) => b.type === 'tool_result')) return '';
  return content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
}

/** His typed words, or '' when the record is not something he typed. */
export function hisWords(record) {
  if (record.type !== 'user' || record.isMeta || record.isSidechain) return '';
  let text = textOf(record.message?.content);
  if (!text || NOT_HIS.some((re) => re.test(text.trim()))) return '';
  // A removed block is a break: the words either side were said separately.
  for (const re of WRAPPERS) text = text.replace(re, '\n');
  return text.trim();
}

/** Claude's prose in one assistant record. */
export function claudeWords(record) {
  if (record.type !== 'assistant' || record.isSidechain) return '';
  const content = record.message?.content;
  if (!Array.isArray(content)) return '';
  return content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
}

/** Prose lines from markdown: no code, tables, rules, headings marks, list marks, or footer. */
export function proseLines(text) {
  const out = [];
  let fenced = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('```')) { fenced = !fenced; continue; }
    if (fenced || !line) continue;
    if (line.startsWith('|') || /^[-*_]{3,}$/.test(line) || line.startsWith('— cc ·') || line.startsWith('>')) continue;
    const clean = line
      .replace(/^#{1,6}\s+/, '')
      .replace(/^(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/(?<!\w)\*([^*]+)\*(?!\w)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .trim();
    if (clean) out.push(clean);
  }
  return out;
}

/**
 * Split a line into sentences at end punctuation followed by a space, so
 * "v2.0" and "example.com" stay whole. Each sentence keeps its own words exactly.
 */
export function sentences(line) {
  return line.split(/(?<=[.!?])\s+/).map((p) => p.trim()).filter((p) => p.length > 0);
}

/**
 * The conversation as turns, in order: { by, lines } with consecutive same-voice
 * text merged. `keep` sees each whole prose line before it is split into
 * sentences, so a check on it cannot be dodged by a split inside a match.
 */
export function turns(records, keep = () => true) {
  const out = [];
  for (const record of records) {
    const mine = hisWords(record);
    const theirs = mine ? '' : claudeWords(record);
    const by = mine ? 'me' : theirs ? 'claude' : undefined;
    if (!by) continue;
    const lines = proseLines(mine || theirs).filter(keep).flatMap(sentences);
    if (!lines.length) continue;
    const last = out[out.length - 1];
    if (last && last.by === by) last.lines.push(...lines);
    else out.push({ by, lines });
  }
  return out;
}

export function parseJsonl(text) {
  return text.split('\n').filter((l) => l.trim()).flatMap((l) => {
    try { return [JSON.parse(l)]; } catch { return []; }
  });
}
