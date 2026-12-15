/*
 * Tiny, safe Markdown for the Companion's answers: paragraphs, "- " bullets, "1." lists, **bold**, and
 * [text](https://link) links. It builds DOM nodes (never innerHTML), so model output cannot inject markup.
 */

const INLINE = /\*\*([^*]+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

export function parseBlocks(text) {
  const blocks = [];
  let list = null;
  const flush = () => { list = null; };
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) { flush(); continue; }
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const number = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || number) {
      const ordered = Boolean(number);
      if (!list || list.ordered !== ordered) { list = { type: 'list', ordered, items: [] }; blocks.push(list); }
      list.items.push((bullet || number)[1]);
      continue;
    }
    flush();
    blocks.push({ type: 'p', text: line.replace(/^#{1,6}\s+/, '') });
  }
  return blocks;
}

function inline(parent, text) {
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) parent.append(text.slice(last, match.index));
    if (match[1] !== undefined) {
      const strong = document.createElement('strong');
      strong.textContent = match[1];
      parent.append(strong);
    } else {
      const link = document.createElement('a');
      link.textContent = match[2];
      link.href = match[3];
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      parent.append(link);
    }
    last = match.index + match[0].length;
  }
  const rest = text.slice(last).replace(/\*\*/g, '');
  if (rest) parent.append(rest);
}

/** Replace the children of `container` with the rendered answer. */
export function renderMarkdown(container, text) {
  const nodes = [];
  for (const block of parseBlocks(text)) {
    if (block.type === 'p') {
      const p = document.createElement('p');
      inline(p, block.text);
      nodes.push(p);
    } else {
      const list = document.createElement(block.ordered ? 'ol' : 'ul');
      for (const item of block.items) { const li = document.createElement('li'); inline(li, item); list.append(li); }
      nodes.push(list);
    }
  }
  container.replaceChildren(...nodes);
}
