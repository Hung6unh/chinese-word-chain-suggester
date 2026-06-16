import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Sparkles, 
  RefreshCw, 
  Copy, 
  Check, 
  Trash2, 
  ArrowRight, 
  BookOpen, 
  AlertTriangle, 
  Play, 
  HelpCircle, 
  FileText, 
  Search, 
  Database,
  Shuffle,
  Undo2,
  ListRestart
} from 'lucide-react';
import { NormalizedRecord, Indexes, PlayMode } from './types';
import { removePinyinTone, getPinyinLookupKeys, processRawData, buildIndexes } from './utils/pinyin';


type ManualSeed = {
  mode: PlayMode;
  key: string;
  label: string;
};

const PREFERRED_STARTERS = [
  '你好', '学生', '生活', '工作', '中国', '朋友',
  '时间', '今天', '明天', '学习', '开心', '喜欢'
];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isSingleHanziInput(value: string): boolean {
  const chars = Array.from(value.trim());
  return chars.length === 1 && /[\u3400-\u9FFF\uF900-\uFAFF]/.test(chars[0]);
}

function pinyinKeysMatch(a: string, b: string): boolean {
  const aKeys = new Set(getPinyinLookupKeys(a));
  return getPinyinLookupKeys(b).some(key => aKeys.has(key));
}


const SENSITIVE_MEANING_HINTS = [
  'mẹ mày', 'chết tiệt', 'tục', 'khiêu dâm', 'tình dục',
  'dương vật', 'âm vật', 'tinh dịch', 'ma túy', 'ketamine'
];

function isFriendlySuggestion(record: NormalizedRecord): boolean {
  const meaning = record.meaningVi.toLowerCase();
  return !SENSITIVE_MEANING_HINTS.some(hint => meaning.includes(hint));
}

export default function App() {
  // Database states
  const [dbRecords, setDbRecords] = useState<NormalizedRecord[]>([]);
  const [indexes, setIndexes] = useState<Indexes | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [dbError, setDbError] = useState<string | null>(null);

  // Search in database state (educational helper)
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Game state
  const [inputText, setInputText] = useState<string>('');
  const [activeMode, setActiveMode] = useState<PlayMode>('hanzi');
  const [history, setHistory] = useState<NormalizedRecord[]>([]);
  const [suggestionLimit, setSuggestionLimit] = useState<number>(5);
  const [suggestionOffset, setSuggestionOffset] = useState<number>(0);
  const [suggestionShuffle, setSuggestionShuffle] = useState<number>(0);
  const [manualSeed, setManualSeed] = useState<ManualSeed | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copyFeedbackId, setCopyFeedbackId] = useState<string | null>(null);
  const [bulkCopyFeedback, setBulkCopyFeedback] = useState<boolean>(false);
  const [chainCopyFeedback, setChainCopyFeedback] = useState<boolean>(false);

  // Load database on mount
  useEffect(() => {
    setLoading(true);
    fetch('/data/cedict_web_clean_vi.json')
      .then((res) => {
        if (!res.ok) {
          throw new Error('Không thể tải file dữ liệu JSON từ máy chủ nhúng.');
        }
        return res.json();
      })
      .then((data) => {
        const cleaned = processRawData(data);
        const idxObj = buildIndexes(cleaned);
        setDbRecords(cleaned);
        setIndexes(idxObj);
        setLoading(false);
      })
      .catch((err) => {
        console.error('File load error:', err);
        setDbError(err.message || 'Lỗi tải tệp tin từ thư mục public/data.');
        setLoading(false);
      });
  }, []);

  const activeSuggestionKey = useMemo(() => {
    if (history.length > 0) {
      const lastWord = history[history.length - 1];
      return activeMode === 'hanzi' ? lastWord.lastHanzi : lastWord.lastPinyin;
    }

    if (manualSeed && manualSeed.mode === activeMode) {
      return manualSeed.key;
    }

    return null;
  }, [activeMode, history, manualSeed]);

  // Suggestions can come from either the real chain history or a one-character/one-syllable seed.
  const eligibleSuggestions = useMemo(() => {
    if (!indexes || !activeSuggestionKey) return [];

    const usedSet = new Set(history.map(h => h.hanzi));
    const candidates = activeMode === 'hanzi'
      ? indexes.byFirstHanzi.get(activeSuggestionKey) || []
      : indexes.byFirstPinyin.get(activeSuggestionKey) || [];

    const filtered = candidates.filter(item => !usedSet.has(item.hanzi));
    const friendly = filtered.filter(isFriendlySuggestion);
    return friendly.length > 0 ? friendly : filtered;
  }, [indexes, history, activeMode, activeSuggestionKey]);

  const shuffledSuggestions = useMemo(() => {
    if (eligibleSuggestions.length === 0) return [];
    // suggestionShuffle is a deliberate dependency: changing it re-randomizes the current group.
    void suggestionShuffle;
    return shuffleArray(eligibleSuggestions);
  }, [eligibleSuggestions, suggestionShuffle]);

  // When eligible suggestions change, adjust error messages if list is empty
  useEffect(() => {
    if (activeSuggestionKey) {
      if (eligibleSuggestions.length === 0) {
        setErrorMsg("Không còn từ phù hợp, hãy bấm Reset để chơi lại.");
      } else {
        setErrorMsg(prev => prev === "Không còn từ phù hợp, hãy bấm Reset để chơi lại." ? null : prev);
      }
    }
  }, [eligibleSuggestions, activeSuggestionKey]);

  // Handle active mode toggle
  const handleModeChange = (mode: PlayMode) => {
    setActiveMode(mode);
    setManualSeed(null);
    setSuggestionOffset(0);
    setSuggestionShuffle(prev => prev + 1);
    setErrorMsg(null);
  };

  // Paged suggestion records to display
  const displayedSuggestions = useMemo(() => {
    if (shuffledSuggestions.length === 0) return [];
    const normalizedOffset = suggestionOffset % shuffledSuggestions.length;
    const end = normalizedOffset + suggestionLimit;

    let result = shuffledSuggestions.slice(normalizedOffset, end);
    if (result.length < suggestionLimit && shuffledSuggestions.length > suggestionLimit) {
      const needed = suggestionLimit - result.length;
      result = [...result, ...shuffledSuggestions.slice(0, needed)];
    }
    return result;
  }, [shuffledSuggestions, suggestionOffset, suggestionLimit]);

  // Starter words: prefer simple, common two-character words, then fill with random playable words.
  const starterWords = useMemo(() => {
    if (!dbRecords.length || !indexes) return [];

    const preferred = PREFERRED_STARTERS
      .map(hanzi => indexes.byHanzi.get(hanzi))
      .filter((record): record is NormalizedRecord => Boolean(record));

    const preferredSet = new Set(preferred.map(r => r.hanzi));
    const friendlyPool = dbRecords.filter(r => {
      const onwardCount = activeMode === 'hanzi'
        ? (indexes.byFirstHanzi.get(r.lastHanzi) || []).length
        : (indexes.byFirstPinyin.get(r.lastPinyin) || []).length;

      return r.hanzi.length === 2 && onwardCount >= 3 && !preferredSet.has(r.hanzi);
    });

    return shuffleArray([...preferred, ...shuffleArray(friendlyPool).slice(0, 30)]).slice(0, 8);
  }, [dbRecords, indexes, activeMode, suggestionShuffle]);

  const addRecordToHistory = (record: NormalizedRecord) => {
    setHistory(prev => [...prev, record]);
    setInputText(record.hanzi);
    setManualSeed(null);
    setSuggestionOffset(0);
    setSuggestionShuffle(prev => prev + 1);
    setErrorMsg(null);
  };

  const validateRecordCanBeUsed = (record: NormalizedRecord): boolean => {
    if (history.some(h => h.hanzi === record.hanzi)) {
      setErrorMsg("Từ này đã được dùng trong ván hiện tại.");
      return false;
    }

    if (history.length > 0) {
      const lastWord = history[history.length - 1];
      if (activeMode === 'hanzi' && record.firstHanzi !== lastWord.lastHanzi) {
        setErrorMsg(`Từ mới phải bắt đầu bằng chữ: ${lastWord.lastHanzi}`);
        return false;
      }

      if (activeMode === 'pinyin' && !pinyinKeysMatch(record.firstPinyin, lastWord.lastPinyin)) {
        setErrorMsg(`Từ mới phải bắt đầu bằng âm pinyin: ${lastWord.lastPinyin}`);
        return false;
      }
    }

    return true;
  };

  const setSeedIfAllowed = (seed: ManualSeed): boolean => {
    if (!indexes) return false;

    if (history.length > 0) {
      const lastWord = history[history.length - 1];
      if (seed.mode === 'hanzi' && seed.key !== lastWord.lastHanzi) {
        setErrorMsg(`Từ mới phải bắt đầu bằng chữ: ${lastWord.lastHanzi}`);
        return false;
      }

      if (seed.mode === 'pinyin' && !pinyinKeysMatch(seed.key, lastWord.lastPinyin)) {
        setErrorMsg(`Từ mới phải bắt đầu bằng âm pinyin: ${lastWord.lastPinyin}`);
        return false;
      }
    }

    setManualSeed(seed);
    setSuggestionOffset(0);
    setSuggestionShuffle(prev => prev + 1);
    setErrorMsg(null);
    return true;
  };

  // Submit hand-entered word. Supports both full words and one-character/one-syllable seeds.
  const handlePlayWord = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    const query = inputText.trim();
    if (!query) {
      setErrorMsg("Vui lòng nhập một từ.");
      return;
    }

    if (!indexes) return;

    if (activeMode === 'hanzi') {
      const exactRecord = indexes.byHanzi.get(query) || null;
      if (exactRecord) {
        if (validateRecordCanBeUsed(exactRecord)) addRecordToHistory(exactRecord);
        return;
      }

      if (isSingleHanziInput(query) && indexes.byFirstHanzi.has(query)) {
        setSeedIfAllowed({ mode: 'hanzi', key: query, label: query });
        return;
      }

      setErrorMsg("Từ này chưa có trong database.");
      return;
    }

    const flatQuery = removePinyinTone(query);
    const exactRecord = indexes.byPinyinPlain.get(flatQuery) || null;
    if (exactRecord) {
      if (validateRecordCanBeUsed(exactRecord)) addRecordToHistory(exactRecord);
      return;
    }

    const lookupKey = getPinyinLookupKeys(flatQuery).find(key => indexes.byFirstPinyin.has(key));
    const isSingleSyllable = flatQuery.length > 0 && !flatQuery.includes(' ');
    if (isSingleSyllable && lookupKey) {
      setSeedIfAllowed({ mode: 'pinyin', key: lookupKey, label: flatQuery });
      return;
    }

    setErrorMsg("Từ này chưa có trong database.");
  };

  // Play a word from clicking "Dùng từ này" or starter bubbles
  const handleUseWord = (record: NormalizedRecord) => {
    if (validateRecordCanBeUsed(record)) {
      addRecordToHistory(record);
    }
  };

  // Rotate suggestions (Đổi gợi ý)
  const handleRotateSuggestions = () => {
    if (eligibleSuggestions.length === 0) return;
    setSuggestionOffset(0);
    setSuggestionShuffle(prev => prev + 1);
  };

  // Reset entire table (Reset về ban đầu)
  const handleReset = () => {
    setHistory([]);
    setInputText('');
    setManualSeed(null);
    setSuggestionOffset(0);
    setSuggestionShuffle(prev => prev + 1);
    setErrorMsg(null);
  };

  // Undo last step
  const handleUndo = () => {
    if (history.length === 0) return;
    setErrorMsg(null);
    setManualSeed(null);
    setSuggestionOffset(0);
    setSuggestionShuffle(prev => prev + 1);
    
    const newHistory = history.slice(0, -1);
    setHistory(newHistory);
    
    if (newHistory.length > 0) {
      setInputText(newHistory[newHistory.length - 1].hanzi);
    } else {
      setInputText('');
    }
  };

  // Copy helper
  const handleCopyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopyFeedbackId(id);
      setTimeout(() => setCopyFeedbackId(null), 2000);
    });
  };

  // Copy bulk suggestions
  const handleCopyBulkSuggestions = () => {
    if (displayedSuggestions.length === 0) return;
    const formatted = displayedSuggestions
      .map(s => `${s.hanzi} | ${s.pinyin} | ${s.meaningVi}`)
      .join('\n');

    navigator.clipboard.writeText(formatted).then(() => {
      setBulkCopyFeedback(true);
      setTimeout(() => setBulkCopyFeedback(false), 2000);
    });
  };

  // Copy historical chain
  const handleCopyChain = () => {
    if (history.length === 0) return;
    const listString = history.map(h => `${h.hanzi} (${h.pinyin}): ${h.meaningVi}`).join(' → ');
    navigator.clipboard.writeText(listString).then(() => {
      setChainCopyFeedback(true);
      setTimeout(() => setChainCopyFeedback(false), 2000);
    });
  };

  // Educational search index lookup
  const searchResults = useMemo(() => {
    if (!searchQuery.trim() || !indexes) return [];
    const query = searchQuery.trim().toLowerCase();
    const isHanziSearch = /[^\x00-\x7F]/.test(query); // matches unicode
    
    // Scan all database words
    return dbRecords.filter(r => {
      if (isHanziSearch) {
        return r.hanzi.includes(query);
      } else {
        const plainQ = removePinyinTone(query);
        return r.pinyinPlain.includes(plainQ) || r.meaningVi.toLowerCase().includes(query);
      }
    }).slice(0, 6);
  }, [searchQuery, dbRecords, indexes]);

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-100 flex flex-col antialiased relative overflow-x-hidden font-sans">
      {/* Absolute back-glowing glass pools */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/15 rounded-full blur-[140px] pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-teal-500/15 rounded-full blur-[140px] pointer-events-none"></div>

      {/* Header element */}
      <header id="app-header" className="bg-white/5 border-b border-white/10 sticky top-0 z-40 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-teal-400 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/20">
              <span className="text-xl font-bold italic text-white">字</span>
            </div>
            <div>
              <h1 id="app-title" className="text-xl md:text-2xl font-bold tracking-tight text-white font-display">
                Hán Ngữ Liên Hoàn
              </h1>
              <p className="text-xs text-slate-400 font-medium">
                Hệ thống hỗ trợ học tập & tạo chuỗi nối từ Hán tự hoặc Pinyin
              </p>
            </div>
          </div>

          {/* Top statistics panel */}
          <div id="stats-widget" className="flex items-center gap-2 md:gap-4 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
            <div className="bg-slate-900/50 rounded-lg px-3 py-1.5 min-w-[100px] flex-shrink-0 text-center border border-white/10">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none font-mono">Từ Điển</div>
              <div className="text-sm font-semibold font-mono text-teal-400 mt-1 flex items-center justify-center gap-1">
                <Database className="w-3.5 h-3.5 text-blue-400" />
                {loading ? '...' : dbRecords.length.toLocaleString()}
              </div>
            </div>
            <div className="bg-slate-900/50 rounded-lg px-3 py-1.5 min-w-[100px] flex-shrink-0 text-center border border-white/10">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none font-mono">Đã nối</div>
              <div className="text-sm font-semibold font-mono text-blue-400 mt-1">
                {history.length} từ
              </div>
            </div>
            <div className="bg-slate-900/50 rounded-lg px-3 py-1.5 min-w-[100px] flex-shrink-0 text-center border border-white/10">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none font-mono">Chế độ</div>
              <span className={`inline-block mt-1 text-xs font-semibold px-2 py-0.5 rounded-full ${
                activeMode === 'hanzi' ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30' : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
              }`}>
                {activeMode === 'hanzi' ? 'Hán tự' : 'Pinyin'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main app body */}
      <main id="app-main-body" className="relative z-10 flex-1 max-w-7xl mx-auto w-full px-4 py-6 md:py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {loading ? (
          <div id="loading-spinner" className="lg:col-span-12 flex flex-col items-center justify-center py-24 bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl shadow-2xl">
            <RefreshCw className="w-12 h-12 text-teal-400 animate-spin mb-4" />
            <h3 className="text-lg font-medium text-slate-200">Đang chuẩn hóa dữ liệu từ điển Trung - Việt...</h3>
            <p className="text-sm text-slate-400 mt-1 max-w-md text-center">
              Chương trình đang tự động phân tích và lập chỉ mục tối ưu tốc độ từ tệp <code className="font-mono text-xs bg-slate-950 px-1.5 py-0.5 rounded text-teal-300">cedict_web_clean_vi.json</code>
            </p>
          </div>
        ) : dbError ? (
          <div id="error-alert" className="lg:col-span-12 bg-red-950/20 border border-red-500/20 rounded-2xl p-8 text-center text-red-200 backdrop-blur-md">
            <AlertTriangle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h3 className="text-lg font-bold">Không load được database</h3>
            <p className="mt-2 text-sm text-red-400 max-w-lg mx-auto">
              Vui lòng đặt tệp tin của bạn tại <code className="font-mono text-xs bg-black/40 rounded px-1">{`public/data/cedict_web_clean_vi.json`}</code> sau đó chạy lại dịch vụ.
            </p>
            <div className="mt-4 text-xs text-red-500 font-mono">Error details: {dbError}</div>
          </div>
        ) : (
          <>
            {/* Left interactive gameplay panel: 5 cols */}
            <section id="game-controls-panel" className="lg:col-span-5 space-y-6">
              {/* Gameplay section card */}
              <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-blue-400" />
                    <h2 className="text-base font-bold text-slate-100 font-display">Thiết lập ván chơi</h2>
                  </div>
                  <HelpCircle className="w-4 h-4 text-slate-400 cursor-help" title="Hãy nhập từ đầu tiên để bắt đầu ghép chuỗi, hoặc chọn Hán tự/Pinyin phù hợp." />
                </div>

                {/* Mode Selector */}
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Chế độ nối chữ</label>
                  <div className="grid grid-cols-2 gap-2 bg-slate-950/50 p-1.5 rounded-xl border border-white/10">
                    <button
                      id="btn-mode-hanzi"
                      type="button"
                      onClick={() => handleModeChange('hanzi')}
                      className={`py-2 px-3 rounded-lg text-sm font-bold transition-all ${
                        activeMode === 'hanzi'
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                      }`}
                    >
                      Hán tự giản thể
                    </button>
                    <button
                      id="btn-mode-pinyin"
                      type="button"
                      onClick={() => handleModeChange('pinyin')}
                      className={`py-2 px-3 rounded-lg text-sm font-bold transition-all ${
                        activeMode === 'pinyin'
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                      }`}
                    >
                      Pinyin chuẩn âm cuối
                    </button>
                  </div>
                </div>

                {/* Form Input Word */}
                <form id="play-word-form" onSubmit={handlePlayWord} className="space-y-3">
                  <div>
                    <label htmlFor="word-input" className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                      {history.length === 0 ? 'Nhập từ đầu tiên' : 'Nhập từ tiếp theo'}
                    </label>
                    <div className="relative">
                      <input
                        id="word-input"
                        type="text"
                        value={inputText}
                        onChange={(e) => {
                          setInputText(e.target.value);
                          if (errorMsg && errorMsg !== "Không còn từ phù hợp, hãy bấm Reset để chơi lại.") {
                            setErrorMsg(null);
                          }
                        }}
                        placeholder={activeMode === 'hanzi' ? "Ví dụ: 你, 学生, 生..." : "Ví dụ: sheng, xué shēng..."}
                        className="w-full pl-4 pr-16 py-3.5 bg-slate-900/50 border border-white/10 rounded-xl focus:bg-slate-900/80 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 text-white placeholder-slate-500 font-medium transition-all text-sm"
                      />
                      <button
                        id="btn-submit-form"
                        type="submit"
                        className="absolute right-1.5 top-1.5 bottom-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 font-bold px-3 py-1.5 rounded-lg text-white font-display text-xs inline-flex items-center gap-1 transition-all shadow-md shadow-blue-600/20"
                      >
                        Nối
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </form>

                {/* Error messages box */}
                <AnimatePresence mode="wait">
                  {errorMsg && (
                    <motion.div
                      id="validation-error-msg"
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 text-amber-300 text-xs flex items-start gap-2"
                    >
                      <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-semibold">{errorMsg}</p>
                        {errorMsg.startsWith("Từ mới") && (
                          <p className="text-slate-400 font-normal">
                            Hãy chơi các từ khớp đã được hệ thống tìm thấy trong tệp dữ liệu sạch của bạn.
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Main Action Controllers */}
                <div className="pt-2 grid grid-cols-2 gap-2 border-t border-white/10">
                  <button
                    id="btn-rotate-suggestions"
                    type="button"
                    onClick={handleRotateSuggestions}
                    disabled={eligibleSuggestions.length === 0}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-semibold border border-white/10 text-slate-200 bg-white/5 hover:bg-white/10 active:bg-white/15 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-blue-400" />
                    Đổi gợi ý
                  </button>
                  <button
                    id="btn-undo-step"
                    type="button"
                    onClick={handleUndo}
                    disabled={history.length === 0}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-semibold border border-white/10 text-slate-200 bg-white/5 hover:bg-white/10 active:bg-white/15 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <Undo2 className="w-3.5 h-3.5 text-indigo-400" />
                    Hủy nối từ
                  </button>
                  <button
                    id="btn-reset-game"
                    type="button"
                    onClick={handleReset}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-bold text-rose-300 bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 font-display transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    Reset ván chơi
                  </button>
                  <button
                    id="btn-clear-history"
                    type="button"
                    onClick={handleReset}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-bold text-slate-300 bg-white/5 border border-white/10 hover:bg-white/10 transition-all"
                  >
                    <ListRestart className="w-3.5 h-3.5 text-slate-400" />
                    Xóa lịch sử
                  </button>
                </div>
              </div>

              {/* Game Info Panel / Rules Guide */}
              <div id="rules-guide-widget" className="bg-gradient-to-br from-blue-950/40 to-slate-900/60 backdrop-blur-md rounded-2xl p-5 border border-white/10 space-y-3 shadow-inner">
                <div className="flex items-center gap-2 text-blue-400">
                  <Play className="w-4 h-4 fill-current" />
                  <h3 className="text-sm font-bold font-display">Quy luật chơi nối từ</h3>
                </div>
                <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
                  {activeMode === 'hanzi' ? (
                    <p>
                      Đang ở <strong className="text-teal-400">Chế độ Hán tự</strong>: Từ tiếp theo bắt đầu bằng chữ Hán cuối cùng của từ trước.<br />
                      <strong className="font-mono text-teal-300">Ví dụ:</strong> 学生 (<span className="underline">生</span>) &rarr; (<span className="underline">生</span>)活 &rarr; 活 动.
                    </p>
                  ) : (
                    <p>
                      Đang ở <strong className="text-blue-400">Chế độ Pinyin</strong>: Từ tiếp theo bắt đầu bằng âm tiết pinyin cuối cùng của từ trước, không phân biệt hoa thường và không tính thanh điệu.<br />
                      <strong className="font-mono text-blue-300">Ví dụ:</strong> xué <span className="underline">shēng</span> &rarr; <span className="underline">shēng</span> huó.
                    </p>
                  )}
                  <ul className="list-disc pl-4 space-y-1 text-slate-400">
                    <li>Từ phải tồn tại trong từ điển đã chuẩn hóa.</li>
                    <li>Không lặp từ cũ trong cùng một ván đấu.</li>
                    <li>Ấn <strong className="text-teal-400">[Dùng từ này]</strong> dán nhanh gợi ý.</li>
                  </ul>
                </div>
              </div>

              {/* Database explorer search widget */}
              <div id="db-search-widget" className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-5 shadow-sm space-y-3">
                <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                  <Search className="w-4.5 h-4.5 text-slate-400" />
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wide">Tra cứu từ điển ({dbRecords.length.toLocaleString()} từ)</h3>
                </div>
                <input
                  id="search-input"
                  type="text"
                  placeholder="Gõ Hán tự, pinyin hoặc nghĩa để tìm..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-xs bg-slate-900/50 border border-white/10 rounded-xl px-3 py-2.5 focus:bg-slate-900/80 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 text-white placeholder-slate-500 transition-all font-sans"
                />

                {searchQuery.trim() && (
                  <div className="space-y-2 mt-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
                    {searchResults.length === 0 ? (
                      <div className="text-[11px] text-slate-500 text-center py-2">Không tìm thấy từ tương ứng.</div>
                    ) : (
                      searchResults.map((r, i) => (
                        <div key={i} className="p-2.5 border border-white/5 bg-slate-950/60 hover:bg-white/5 rounded-lg flex items-center justify-between gap-2 transition-all">
                          <div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-xs font-bold text-white">{r.hanzi}</span>
                              <span className="text-[10px] text-blue-400 font-mono font-medium">{r.pinyin}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[180px]">{r.meaningVi}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setInputText(r.hanzi);
                              setSearchQuery('');
                            }}
                            className="text-[10px] font-bold text-teal-300 hover:text-teal-200 bg-teal-500/10 hover:bg-teal-500/20 px-2 py-1 rounded transition-colors"
                          >
                            Nạp
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Right details section: Suggestions list & History Chain: 7 cols */}
            <section id="game-arena-panel" className="lg:col-span-7 space-y-6">

              {/* History trail container */}
              <div id="history-trail-card" className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Database className="w-5 h-5 text-blue-400" />
                    <h2 className="text-base font-bold text-slate-100 font-display">Chuỗi từ hiện tại</h2>
                  </div>
                  {history.length > 0 && (
                    <button
                      id="btn-copy-history"
                      type="button"
                      onClick={handleCopyChain}
                      className="text-xs font-semibold text-slate-400 hover:text-blue-400 inline-flex items-center gap-1 transition-colors"
                    >
                      {chainCopyFeedback ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {chainCopyFeedback ? 'Đã sao chép chuỗi!' : 'Sao chép chuỗi'}
                    </button>
                  )}
                </div>

                {history.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 space-y-4">
                    <FileText className="w-12 h-12 text-slate-600 mx-auto" />
                    <div>
                      <p className="text-sm font-semibold text-slate-200">Chưa có chuỗi từ nào được tạo</p>
                      <p className="text-xs mt-1 text-slate-400 max-w-sm mx-auto">
                        Chọn một từ bên dưới gợi ý khởi đầu hoặc nhập từ của bạn vào khung bên trái để bắt đầu trò chơi.
                      </p>
                    </div>

                    {/* Starter Suggestions */}
                    <div className="pt-4 max-w-md mx-auto">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Từ gợi ý khuyên chơi cho ván đấu:</div>
                      <div className="flex flex-wrap gap-1.5 justify-center">
                        {starterWords.map((word, index) => (
                          <button
                            key={index}
                            type="button"
                            onClick={() => handleUseWord(word)}
                            className="bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 text-xs px-2.5 py-1.5 rounded-lg font-semibold border border-blue-500/20 inline-flex items-center gap-1 transition-all shadow-sm"
                          >
                            <span className="font-bold">{word.hanzi}</span>
                            <span className="text-[9px] font-normal font-mono opacity-85">{word.pinyin}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Visual connected nodes trail */}
                    <div className="flex flex-wrap items-center gap-2 p-4 bg-slate-950/40 border border-white/10 rounded-xl relative overflow-hidden">
                      <AnimatePresence>
                        {history.map((record, index) => (
                          <motion.div
                            key={index}
                            initial={{ opacity: 0, scale: 0.9, y: 8 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 8 }}
                            transition={{ duration: 0.2 }}
                            className="flex items-center gap-2"
                          >
                            <div className="relative group bg-white/5 border border-white/15 px-3.5 py-2.5 rounded-xl text-center shadow-lg hover:border-blue-500/50 transition-all">
                              {/* Display badge representing order */}
                              <span className="absolute -top-2 -left-1.5 bg-blue-600 text-white font-mono text-[8px] font-bold w-4.5 h-4.5 rounded-full flex items-center justify-center border border-white/25">
                                {index + 1}
                              </span>
                              <div className="text-base font-bold text-white">{record.hanzi}</div>
                              <div className="text-[10px] font-mono text-blue-400 font-semibold leading-none mt-1">{record.pinyin}</div>
                              
                              {/* Tooltip to read definition cleanly */}
                              <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-48 bg-slate-950 border border-white/10 text-white text-[10px] rounded-lg p-2.5 opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-2xl">
                                <div className="font-bold border-b border-white/10 pb-1 mb-1 text-slate-100">{record.hanzi} | {record.pinyin}</div>
                                <div className="text-slate-300 italic">{record.meaningVi}</div>
                              </div>
                            </div>

                            {index < history.length - 1 && (
                              <ArrowRight className="w-3.5 h-3.5 text-blue-500/50 flex-shrink-0 animate-pulse" />
                            )}
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Di chuột lên từ lịch sử để xem nghĩa tiếng Việt nhanh.</span>
                      <span>Tổng chuỗi: <strong className="text-teal-400">{history.length} từ</strong>.</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Suggestions Cards section */}
              <div id="suggestions-gallery-card" className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-teal-400" />
                    <h2 className="text-base font-bold text-slate-100 font-display">Các từ gợi ý phù hợp tiếp theo</h2>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Size selector */}
                    <div className="flex items-center gap-1 bg-slate-950/60 p-0.5 rounded-lg border border-white/10">
                      {[5, 10, 20].map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => {
                            setSuggestionLimit(size);
                            setSuggestionOffset(0);
                          }}
                          className={`text-[10px] font-bold px-2 py-1 rounded transition-all ${
                            suggestionLimit === size ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>

                    {displayedSuggestions.length > 0 && (
                      <button
                        id="btn-copy-bulk"
                        type="button"
                        onClick={handleCopyBulkSuggestions}
                        className="text-xs font-semibold text-slate-400 hover:text-blue-400 inline-flex items-center gap-1 transition-colors"
                      >
                        {bulkCopyFeedback ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {bulkCopyFeedback ? 'Đã sao chép!' : 'Sao chép hết'}
                      </button>
                    )}
                  </div>
                </div>

                {history.length === 0 && !manualSeed ? (
                  <div className="py-12 text-center text-slate-400 bg-slate-950/20 rounded-xl border border-dashed border-white/10">
                    <Play className="w-10 h-10 text-blue-400 mx-auto animate-pulse mb-2 fill-current opacity-60" />
                    <p className="text-sm font-semibold text-slate-300">Đang đợi từ bắt đầu của bạn</p>
                    <p className="text-xs max-w-sm mx-auto mt-1 text-slate-500">
                      Hãy kích hoạt ván chơi bằng cách nhập một từ ở ô bên trái, hệ thống sẽ dò tìm các từ kết quả ghép nối hoàn hảo.
                    </p>
                  </div>
                ) : displayedSuggestions.length === 0 ? (
                  <div id="no-suggestions-card" className="py-12 text-center text-amber-300 bg-amber-500/10 rounded-xl border border-amber-500/20 p-6 space-y-2">
                    <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
                    <p className="text-sm font-bold">Không còn từ phù hợp nào để nối tiếp!</p>
                    <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                      Toàn bộ từ bắt đầu bằng {activeMode === 'hanzi' ? 'chữ' : 'âm pinyin'} <strong className="font-mono bg-slate-900 inline-block px-1 rounded border border-white/10 text-amber-300">
                        {activeSuggestionKey || '...'}
                      </strong> trong dữ liệu đã bị dùng hết. Hãy bấm <strong className="text-rose-450 hover:underline">Reset ván chơi</strong> để dựng lại hành trình mới!
                    </p>
                  </div>
                ) : (
                  <div>
                    {/* Display info count */}
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-3 font-mono">
                      <span>Hiển thị gợi ý: {Math.min(suggestionLimit, eligibleSuggestions.length)} / {eligibleSuggestions.length} từ khả dụng</span>
                      {eligibleSuggestions.length > suggestionLimit && (
                        <button
                          type="button"
                          onClick={handleRotateSuggestions}
                          className="hover:text-blue-400 flex items-center gap-1 transition-colors"
                        >
                          <RefreshCw className="w-3 h-3 animate-spin-slow" />
                          Đọc thêm...
                        </button>
                      )}
                    </div>

                    {/* Suggestion cards catalog */}
                    <div id="suggestions-grid" className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <AnimatePresence mode="popLayout">
                        {displayedSuggestions.map((item, index) => {
                          const cardId = `suggestion-card-${item.hanzi}`;
                          const formatString = `${item.hanzi} | ${item.pinyin} | ${item.meaningVi}`;
                          const isCopied = copyFeedbackId === item.hanzi;

                          return (
                            <motion.div
                              id={cardId}
                              key={item.hanzi}
                              initial={{ opacity: 0, scale: 0.95, y: 12 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, y: -12 }}
                              transition={{ duration: 0.15, delay: index * 0.03 }}
                              className="bg-slate-900/40 hover:bg-white/5 border border-white/10 hover:border-blue-500/50 p-4 rounded-xl flex flex-col justify-between gap-3 shadow-md hover:shadow-lg transition-all group relative overflow-hidden"
                            >
                              <div className="space-y-1">
                                <div className="flex items-baseline justify-between gap-2">
                                  <div className="text-2xl font-bold text-slate-100 font-display tracking-wide">{item.hanzi}</div>
                                  <div className="text-xs font-semibold font-mono text-blue-400 bg-blue-900/30 px-2 py-0.5 rounded border border-blue-500/20">
                                    {item.pinyin}
                                  </div>
                                </div>
                                <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed italic">{item.meaningVi}</p>
                              </div>

                              <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                                <button
                                  type="button"
                                  onClick={() => handleUseWord(item)}
                                  className="flex-1 bg-white/5 hover:bg-blue-600 hover:text-white border border-white/10 hover:border-blue-600 font-bold py-1.5 px-3 rounded-lg text-xs text-slate-200 flex items-center justify-center gap-1 transition-all"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  Dùng từ này
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopyToClipboard(formatString, item.hanzi)}
                                  className="bg-white/5 hover:bg-white/10 border border-white/10 p-1.5 rounded-lg text-slate-400 hover:text-slate-200 transition-all"
                                  title="Sao chép từ này theo định dạng"
                                >
                                  {isCopied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Footer element */}
      <footer id="app-footer-element" className="bg-slate-950 text-slate-400 mt-12 py-8 border-t border-white/10 relative z-10">
        <div className="max-w-7xl mx-auto px-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
          <div>
            <h4 className="font-bold text-white mb-2 font-display">Bộ lọc & Chuẩn hóa thông minh</h4>
            <p className="text-xs text-slate-400 leading-relaxed max-w-md">
              Chương trình tự động kiểm duyệt và lọc tệp dữ liệu để loại trừ các từ chưa dịch, các từ trùng lặp hoặc chứa chữ cái Latin, chữ số để đảm bảm chất lượng ngữ pháp chính xác nhất của tiếng Trung.
            </p>
          </div>
          <div className="md:text-right space-y-1">
            <h4 className="font-bold text-slate-300 font-mono text-xs">Vị trí tệp tin dữ liệu:</h4>
            <div className="font-mono text-xs bg-slate-900 px-3 py-1.5 rounded text-blue-300 inline-block border border-white/5">
              public/data/cedict_web_clean_vi.json
            </div>
            <p className="text-[10px] text-slate-500">
              © 2026 Chinese Word Chain Suggester. Tất cả các quyền được bảo hộ.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
