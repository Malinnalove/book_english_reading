const englishChar = /[A-Za-z0-9'-]/;
const chineseChar = /[\u4e00-\u9fff]/;
const tokenPattern = /[A-Za-z0-9'-]+|[\u4e00-\u9fff]+/g;

function isEnglishChar(ch: string): boolean {
  return englishChar.test(ch);
}

function isChineseChar(ch: string): boolean {
  return chineseChar.test(ch);
}

function isWordChar(ch: string, mode: 'en' | 'zh'): boolean {
  return mode === 'zh' ? isChineseChar(ch) : isEnglishChar(ch);
}

export function normalizeLookupText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function cleanSingleWord(text: string): string {
  return text.replace(/^[^A-Za-z0-9\u4e00-\u9fff]+|[^A-Za-z0-9\u4e00-\u9fff]+$/g, '');
}

interface TextToken {
  start: number;
  end: number;
  text: string;
}

function tokenize(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  tokenPattern.lastIndex = 0;
  let match: RegExpExecArray | null = tokenPattern.exec(text);
  while (match) {
    const token = match[0];
    const start = match.index;
    tokens.push({
      start,
      end: start + token.length,
      text: token,
    });
    match = tokenPattern.exec(text);
  }
  return tokens;
}

function locateTokenIndex(tokens: TextToken[], offset: number): number {
  if (!tokens.length) return -1;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (offset >= token.start && offset <= token.end) return i;
  }

  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    if (tokens[i].end < offset) return i;
  }

  return 0;
}

function extractFirstLookupWord(text: string): string {
  const tokens = tokenize(text);
  if (!tokens.length) return '';
  return cleanSingleWord(tokens[0].text);
}

export function buildLookupFromRange(
  range: Range,
  fallbackSelectionText: string
): { rawText: string; lookupWord: string } {
  const fallbackRaw = normalizeLookupText(fallbackSelectionText);

  const startNode = range.startContainer;
  const endNode = range.endContainer;
  if (startNode !== endNode || startNode.nodeType !== Node.TEXT_NODE) {
    return {
      rawText: fallbackRaw,
      lookupWord: extractFirstLookupWord(fallbackRaw),
    };
  }

  const textNode = startNode as Text;
  const nodeText = textNode.textContent || '';
  if (!nodeText.trim()) {
    return {
      rawText: fallbackRaw,
      lookupWord: extractFirstLookupWord(fallbackRaw),
    };
  }

  const tokens = tokenize(nodeText);
  if (!tokens.length) {
    return {
      rawText: fallbackRaw,
      lookupWord: extractFirstLookupWord(fallbackRaw),
    };
  }

  const rangeStart = Math.min(range.startOffset, range.endOffset);
  const rangeEnd = Math.max(range.startOffset, range.endOffset);
  const startTokenIndex = locateTokenIndex(tokens, rangeStart);
  const endTokenIndex = locateTokenIndex(tokens, Math.max(rangeStart, rangeEnd - 1));

  if (startTokenIndex < 0 || endTokenIndex < 0) {
    return {
      rawText: fallbackRaw,
      lookupWord: extractFirstLookupWord(fallbackRaw),
    };
  }

  const contextStartIndex = Math.max(0, startTokenIndex - 1);
  const contextEndIndex = Math.min(tokens.length - 1, endTokenIndex + 1);

  const contextStart = tokens[contextStartIndex].start;
  const contextEnd = tokens[contextEndIndex].end;
  const expandedRaw = normalizeLookupText(nodeText.slice(contextStart, contextEnd));
  const lookupWord = cleanSingleWord(tokens[startTokenIndex].text);

  return {
    rawText: expandedRaw || fallbackRaw,
    lookupWord: lookupWord || extractFirstLookupWord(fallbackRaw),
  };
}

export function getWordAtPoint(doc: Document, x: number, y: number): { word: string; rect: DOMRect } | null {
  let range: Range | null = null;
  const caretDoc = doc as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };

  if (typeof caretDoc.caretRangeFromPoint === 'function') {
    range = caretDoc.caretRangeFromPoint(x, y);
  } else if (typeof caretDoc.caretPositionFromPoint === 'function') {
    const pos = caretDoc.caretPositionFromPoint(x, y);
    if (pos) {
      range = doc.createRange();
      range.setStart(pos.offsetNode, pos.offset);
      range.setEnd(pos.offsetNode, pos.offset);
    }
  }

  if (!range) return null;
  const node = range.startContainer;
  if (!node || node.nodeType !== Node.TEXT_NODE) return null;

  const text = node.textContent ?? '';
  if (!text) return null;

  let offset = range.startOffset;
  if (offset >= text.length) offset = text.length - 1;
  if (offset < 0) return null;

  let char = text[offset];
  if (!isEnglishChar(char) && !isChineseChar(char)) {
    const prev = offset > 0 ? text[offset - 1] : '';
    if (prev && (isEnglishChar(prev) || isChineseChar(prev))) {
      offset = offset - 1;
      char = text[offset];
    } else {
      return null;
    }
  }

  const mode: 'en' | 'zh' = isChineseChar(char) ? 'zh' : 'en';

  let start = offset;
  while (start > 0 && isWordChar(text[start - 1], mode)) start--;

  let end = offset + 1;
  while (end < text.length && isWordChar(text[end], mode)) end++;

  if (start === end) return null;

  const word = text.slice(start, end);
  const wordRange = doc.createRange();
  wordRange.setStart(node, start);
  wordRange.setEnd(node, end);
  const rect = wordRange.getBoundingClientRect();
  return { word, rect };
}
