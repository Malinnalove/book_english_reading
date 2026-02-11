import { useCallback, useEffect, useState } from 'react';
import {
  deleteHighlight,
  deleteSentence,
  deleteWord,
  getHighlights,
  getSentences,
  getWords,
  saveHighlight,
  saveSentence,
  saveWord,
} from '../../../utils/db';
import type { SavedHighlight, SavedSentence, SavedWord } from '../../../utils/db';

export function useReaderCollections(bookId?: string) {
  const [words, setWords] = useState<SavedWord[]>([]);
  const [sentences, setSentences] = useState<SavedSentence[]>([]);
  const [highlights, setHighlights] = useState<SavedHighlight[]>([]);

  const loadWords = useCallback(async () => {
    if (!bookId) {
      setWords([]);
      return;
    }
    const list = await getWords(bookId);
    setWords(list);
  }, [bookId]);

  const loadSentences = useCallback(async () => {
    if (!bookId) {
      setSentences([]);
      return;
    }
    const list = await getSentences(bookId);
    setSentences(list);
  }, [bookId]);

  const loadHighlights = useCallback(async () => {
    if (!bookId) {
      setHighlights([]);
      return;
    }
    const list = await getHighlights(bookId);
    setHighlights(list.sort((a, b) => b.savedAt - a.savedAt));
  }, [bookId]);

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      void loadWords();
      void loadSentences();
      void loadHighlights();
    }, 0);

    return () => window.clearTimeout(timerId);
  }, [loadHighlights, loadWords, loadSentences]);

  const addWord = useCallback(
    async (word: SavedWord) => {
      await saveWord(word);
      await loadWords();
    },
    [loadWords]
  );

  const addSentence = useCallback(
    async (sentence: SavedSentence) => {
      await saveSentence(sentence);
      await loadSentences();
    },
    [loadSentences]
  );

  const removeWord = useCallback(
    async (id: string) => {
      await deleteWord(id);
      await loadWords();
    },
    [loadWords]
  );

  const removeSentence = useCallback(
    async (id: string) => {
      await deleteSentence(id);
      await loadSentences();
    },
    [loadSentences]
  );

  const addHighlight = useCallback(
    async (highlight: SavedHighlight) => {
      await saveHighlight(highlight);
      await loadHighlights();
    },
    [loadHighlights]
  );

  const removeHighlight = useCallback(
    async (id: string) => {
      await deleteHighlight(id);
      await loadHighlights();
    },
    [loadHighlights]
  );

  return {
    words,
    sentences,
    highlights,
    addWord,
    addSentence,
    addHighlight,
    removeWord,
    removeSentence,
    removeHighlight,
  };
}
