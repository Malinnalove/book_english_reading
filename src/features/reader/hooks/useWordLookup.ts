import { useCallback, useRef, useState } from 'react';
import { lookupDictionary } from '../../../utils/dict';
import { cleanSingleWord, normalizeLookupText } from '../../../utils/word';
import { translateSentenceWithDeepSeek } from '../../../utils/translate';
import type { PopoverPosition } from '../types';

export type LookupMode = 'word' | 'sentence';

function shouldUseSentenceTranslation(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  const words = trimmed.split(/\s+/).filter(Boolean);
  const hasSentencePunctuation = /[.!?;,:，。！？；：]/.test(trimmed);

  if (words.length >= 7) return true;
  if (trimmed.length >= 48) return true;
  if (hasSentencePunctuation && words.length >= 4) return true;
  return false;
}

export function useWordLookup() {
  const [selectedText, setSelectedText] = useState('');
  const [selectedRawText, setSelectedRawText] = useState('');
  const [lookupMode, setLookupMode] = useState<LookupMode>('word');
  const [translation, setTranslation] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateError, setTranslateError] = useState('');
  const [popoverPosition, setPopoverPosition] = useState<PopoverPosition | null>(null);
  const lookupIdRef = useRef(0);

  const clearLookup = useCallback(() => {
    setSelectedText('');
    setSelectedRawText('');
    setLookupMode('word');
    setTranslation('');
    setTranslateError('');
    setPopoverPosition(null);
    setIsTranslating(false);
  }, []);

  const startLookup = useCallback(async (rawText: string, position?: PopoverPosition, preferredWord?: string) => {
    const normalized = normalizeLookupText(rawText);
    if (!normalized) return;

    setSelectedRawText(normalized);
    const cleanedPreferred = preferredWord ? cleanSingleWord(preferredWord) : '';
    const firstToken = normalized.split(' ')[0] || '';
    const cleanedFirst = cleanSingleWord(firstToken);
    const cleaned = cleanedPreferred || cleanedFirst;
    if (!cleaned) return;

    const lookupId = ++lookupIdRef.current;
    const sentenceMode = shouldUseSentenceTranslation(normalized);
    setLookupMode(sentenceMode ? 'sentence' : 'word');
    setSelectedText(sentenceMode ? normalized : cleaned);
    setTranslation('');
    setTranslateError('');
    setIsTranslating(true);
    if (position) setPopoverPosition(position);

    try {
      const translated = sentenceMode
        ? await translateSentenceWithDeepSeek(normalized)
        : await lookupDictionary(cleaned);
      if (lookupId !== lookupIdRef.current) return;
      if (!translated) {
        setTranslateError(sentenceMode ? '句子翻译失败' : '未找到词条');
      } else {
        setTranslation(translated);
      }
    } catch {
      if (lookupId !== lookupIdRef.current) return;
      setTranslateError(sentenceMode ? '句子翻译失败' : '词库加载失败');
    } finally {
      if (lookupId === lookupIdRef.current) setIsTranslating(false);
    }
  }, []);

  return {
    selectedText,
    selectedRawText,
    lookupMode,
    translation,
    isTranslating,
    translateError,
    popoverPosition,
    startLookup,
    clearLookup,
  };
}
