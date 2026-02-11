import { useCallback, useState } from 'react';
import { translateSentenceWithDeepSeek } from '../../../utils/translate';

export function useSentenceTranslation() {
  const [isTranslatingSentence, setIsTranslatingSentence] = useState(false);
  const [sentenceTranslateError, setSentenceTranslateError] = useState('');

  const translateSentence = useCallback(async (sentence: string) => {
    const text = sentence.trim();
    if (!text) return '';

    setIsTranslatingSentence(true);
    setSentenceTranslateError('');
    try {
      const translated = await translateSentenceWithDeepSeek(text);
      return translated;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to translate sentence';
      console.error('Sentence translation failed:', message);
      setSentenceTranslateError(message);
      return '';
    } finally {
      setIsTranslatingSentence(false);
    }
  }, []);

  return {
    isTranslatingSentence,
    sentenceTranslateError,
    translateSentence,
  };
}
