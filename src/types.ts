export interface NormalizedRecord {
  hanzi: string;         // e.g. "生活"
  pinyin: string;        // e.g. "shēng huó"
  pinyinPlain: string;   // e.g. "sheng huo"
  meaningVi: string;     // e.g. "cuộc sống"
  firstHanzi: string;    // e.g. "生"
  lastHanzi: string;     // e.g. "活"
  firstPinyin: string;   // e.g. "sheng"
  lastPinyin: string;    // e.g. "huo"
}

export interface Indexes {
  byFirstHanzi: Map<string, NormalizedRecord[]>;
  byFirstPinyin: Map<string, NormalizedRecord[]>;
  byHanzi: Map<string, NormalizedRecord>;
  byPinyinPlain: Map<string, NormalizedRecord>;
}

export type PlayMode = 'hanzi' | 'pinyin';

export interface ToastMessage {
  text: string;
  type: 'success' | 'error' | 'info';
}
