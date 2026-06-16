import { NormalizedRecord, Indexes } from '../types';

export const toneMap: { [key: string]: string } = {
  'ā': 'a', 'á': 'a', 'ǎ': 'a', 'à': 'a',
  'ō': 'o', 'ó': 'o', 'ǒ': 'o', 'ò': 'o',
  'ē': 'e', 'é': 'e', 'ě': 'e', 'è': 'e',
  'ī': 'i', 'í': 'i', 'ǐ': 'i', 'ì': 'i',
  'ū': 'u', 'ú': 'u', 'ǔ': 'u', 'ù': 'u',
  'ǖ': 'v', 'ǘ': 'v', 'ǚ': 'v', 'ǜ': 'v', 'ü': 'v'
};

/**
 * Normalizes Pinyin string:
 * - Strips tone accents using toneMap
 * - Normalizes ü -> v
 * - Lowers case
 * - Minimizes repeated white spaces to single space and trims
 */
export function removePinyinTone(pinyinStr: string): string {
  if (!pinyinStr) return '';

  // Lowercase first. Then normalize common computer input for ü:
  // u:, v, and accented ü variants all become v for internal comparison.
  let result = pinyinStr
    .toLowerCase()
    .replace(/u:/g, 'v')
    .replace(/ü/g, 'v');

  let cleaned = '';
  for (let i = 0; i < result.length; i++) {
    const char = result[i];
    cleaned += toneMap[char] || char;
  }

  return cleaned
    .replace(/ü/g, 'v')
    .replace(/[^a-z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds friendly pinyin lookup aliases.
 * Internal data keeps ü as v (lü -> lv, nü -> nv), but many users type lu/nu.
 * We add safe aliases only for n/l + u/v syllables to avoid corrupting normal syllables like shuo.
 */
export function getPinyinLookupKeys(pinyinPlain: string): string[] {
  const base = removePinyinTone(pinyinPlain);
  if (!base) return [];

  const keys = new Set<string>([base]);

  const toV = base.replace(/\b([nl])u(e|an)?\b/g, '$1v$2');
  const toU = base.replace(/\b([nl])v(e|an)?\b/g, '$1u$2');
  keys.add(toV);
  keys.add(toU);

  return Array.from(keys).filter(Boolean);
}

/**
 * Helper to check if a meaning indicates an untranslated string
 */
export function isInvalidMeaning(meaning: string): boolean {
  if (!meaning) return true;
  const mLow = meaning.toLowerCase().trim();
  return (
    mLow === '' ||
    mLow === 'chưa dịch' ||
    mLow === 'chuadich' ||
    mLow.includes('chưa dược dịch') ||
    mLow.includes('chưa dịch') ||
    mLow.includes('not translated')
  );
}

/**
 * Filter to ensure Hanzi contains no Latin letters or numbers, and is 2-4 chars
 */
export function isHanziClean(hz: string): boolean {
  if (!hz) return false;
  const trimmed = hz.trim();
  if (trimmed.length < 2 || trimmed.length > 4) return false;
  // Exclude Latin letters, digits, or standard ASCII punctuation
  return !/[a-zA-Z0-9]/.test(trimmed);
}

/**
 * Parses and processes raw CEDICT JSON objects into internal records
 */
export function processRawData(data: any[]): NormalizedRecord[] {
  if (!Array.isArray(data)) return [];

  const processedMap = new Map<string, NormalizedRecord>();

  // Candidate keys specified in request
  const hanziKeys = ['hanzi', 'chinese', 'simplified', 'Tiếng Hán', 'tiengHan', 'tianzi', 'hz'];
  const pinyinKeys = ['pinyin', 'pinyinStandard', 'Pinyin chuẩn', 'Pinyin', 'py'];
  const vietnameseKeys = ['meaningVi', 'vietnamese', 'Tiếng Việt', 'tiengViet', 'nghiaTiengViet', 'translation', 'nghia'];

  for (const item of data) {
    if (!item || typeof item !== 'object') continue;

    let rawHanzi = '';
    let rawPinyin = '';
    let rawMeaningVi = '';

    const keys = Object.keys(item);
    for (const k of keys) {
      const kTrimmed = k.trim();
      
      if (hanziKeys.some(candidate => candidate.toLowerCase() === kTrimmed.toLowerCase())) {
        rawHanzi = String(item[k] || '');
      }
      if (pinyinKeys.some(candidate => candidate.toLowerCase() === kTrimmed.toLowerCase())) {
        rawPinyin = String(item[k] || '');
      }
      if (vietnameseKeys.some(candidate => candidate.toLowerCase() === kTrimmed.toLowerCase())) {
        rawMeaningVi = String(item[k] || '');
      }
    }

    rawHanzi = rawHanzi.trim();
    rawPinyin = rawPinyin.trim();
    rawMeaningVi = rawMeaningVi.trim();

    // Validations
    if (!rawHanzi || !rawPinyin || !rawMeaningVi) continue;
    if (isInvalidMeaning(rawMeaningVi)) continue;
    if (!isHanziClean(rawHanzi)) continue;

    const pinyinPlain = removePinyinTone(rawPinyin);
    if (!pinyinPlain) continue;

    const firstHanzi = rawHanzi.charAt(0);
    const lastHanzi = rawHanzi.charAt(rawHanzi.length - 1);

    const parts = pinyinPlain.split(' ').filter(Boolean);
    const firstPinyin = parts[0] || '';
    const lastPinyin = parts[parts.length - 1] || '';

    const record: NormalizedRecord = {
      hanzi: rawHanzi,
      pinyin: rawPinyin,
      pinyinPlain,
      meaningVi: rawMeaningVi,
      firstHanzi,
      lastHanzi,
      firstPinyin,
      lastPinyin
    };

    // Keep the one with the longer meaning if absolute match (de-duplication)
    if (processedMap.has(rawHanzi)) {
      const existing = processedMap.get(rawHanzi)!;
      if (record.meaningVi.length > existing.meaningVi.length) {
        processedMap.set(rawHanzi, record);
      }
    } else {
      processedMap.set(rawHanzi, record);
    }
  }

  return Array.from(processedMap.values());
}

/**
 * Builds indexing structures for extremely fast queries
 */
export function buildIndexes(records: NormalizedRecord[]): Indexes {
  const byFirstHanzi = new Map<string, NormalizedRecord[]>();
  const byFirstPinyin = new Map<string, NormalizedRecord[]>();
  const byHanzi = new Map<string, NormalizedRecord>();
  const byPinyinPlain = new Map<string, NormalizedRecord>();

  for (const r of records) {
    // indexByFirstHanzi
    const fh = r.firstHanzi;
    if (!byFirstHanzi.has(fh)) {
      byFirstHanzi.set(fh, []);
    }
    byFirstHanzi.get(fh)!.push(r);

    // indexByFirstPinyin + user-friendly aliases for ü syllables
    for (const fp of getPinyinLookupKeys(r.firstPinyin)) {
      if (!byFirstPinyin.has(fp)) {
        byFirstPinyin.set(fp, []);
      }
      byFirstPinyin.get(fp)!.push(r);
    }

    // indexByHanzi
    byHanzi.set(r.hanzi, r);

    // indexByPinyinPlain + aliases for lü/nü typed as lu/nu
    for (const py of getPinyinLookupKeys(r.pinyinPlain)) {
      if (!byPinyinPlain.has(py)) {
        byPinyinPlain.set(py, r);
      }
    }
  }

  return { byFirstHanzi, byFirstPinyin, byHanzi, byPinyinPlain };
}
