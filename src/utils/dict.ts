type DictMap = Map<string, string>;

let dictPromise: Promise<DictMap> | null = null;

const DICT_JSON_CANDIDATES = ['/dict/ecdict.json', '/ecdict.json'];
const DICT_CSV_CANDIDATES = ['/dict/ecdict.csv', '/ecdict.csv'];

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
      continue;
    }

    current += ch;
  }

  result.push(current);
  return result;
}

function buildMapFromJson(data: any): DictMap {
  const map = new Map<string, string>();

  if (Array.isArray(data)) {
    for (const item of data) {
      if (!item) continue;
      const word = item.word || item.headword || item[0];
      const translation = item.translation || item.trans || item.meaning || item[3] || item[2];
      if (typeof word === 'string' && typeof translation === 'string') {
        map.set(word.toLowerCase(), translation);
      }
    }
    return map;
  }

  if (data && typeof data === 'object') {
    if (Array.isArray(data.words)) {
      return buildMapFromJson(data.words);
    }

    for (const [word, val] of Object.entries(data)) {
      if (!word) continue;
      if (typeof val === 'string') {
        map.set(word.toLowerCase(), val);
      } else if (val && typeof val === 'object') {
        const translation =
          (val as any).translation ||
          (val as any).trans ||
          (val as any).meaning ||
          (val as any).definition ||
          '';
        if (translation) map.set(word.toLowerCase(), translation);
      }
    }
  }

  return map;
}

function buildMapFromCsv(text: string): DictMap {
  const map = new Map<string, string>();
  const lines = text.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const cols = parseCsvLine(line);
    if (!cols.length) continue;

    let word = cols[0] || '';
    if (!word) continue;
    if (word.charCodeAt(0) === 0xfeff) {
      word = word.slice(1);
    }

    const translation = cols[3] || cols[2] || '';
    if (!translation) continue;

    map.set(word.toLowerCase(), translation);
  }

  return map;
}

async function loadDictionary(): Promise<DictMap> {
  if (dictPromise) return dictPromise;

  dictPromise = (async () => {
    try {
      for (const jsonPath of DICT_JSON_CANDIDATES) {
        const jsonRes = await fetch(jsonPath);
        if (!jsonRes.ok) continue;

        const contentType = jsonRes.headers.get('content-type') || '';
        if (!contentType.toLowerCase().includes('json')) continue;

        try {
          const data = await jsonRes.json();
          return buildMapFromJson(data);
        } catch {
          // Invalid JSON response, continue to CSV fallback.
        }
      }

      for (const csvPath of DICT_CSV_CANDIDATES) {
        const csvRes = await fetch(csvPath);
        if (!csvRes.ok) continue;

        const text = await csvRes.text();
        return buildMapFromCsv(text);
      }

      throw new Error('Dictionary not found at /dict/ecdict.csv or /ecdict.csv');
    } catch (error) {
      dictPromise = null;
      throw error;
    }
  })();

  return dictPromise;
}

export async function lookupDictionary(word: string): Promise<string> {
  const trimmed = word.trim();
  if (!trimmed) return '';

  const map = await loadDictionary();
  return map.get(trimmed.toLowerCase()) || '';
}
