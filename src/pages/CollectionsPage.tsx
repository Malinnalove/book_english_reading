import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getSentences, getWords } from '../utils/db';
import type { SavedSentence, SavedWord } from '../utils/db';
import '../styles/collections.css';

type CollectionTab = 'words' | 'sentences';

export function CollectionsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [words, setWords] = useState<SavedWord[]>([]);
  const [sentences, setSentences] = useState<SavedSentence[]>([]);
  const [loading, setLoading] = useState(true);

  const tab = (params.get('tab') === 'sentences' ? 'sentences' : 'words') as CollectionTab;

  useEffect(() => {
    const load = async () => {
      try {
        const [allWords, allSentences] = await Promise.all([getWords(), getSentences()]);
        setWords(allWords.sort((a, b) => b.savedAt - a.savedAt));
        setSentences(allSentences.sort((a, b) => b.savedAt - a.savedAt));
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, []);

  const uniqueWords = useMemo(
    () => new Set(words.map((word) => word.word.trim().toLowerCase()).filter(Boolean)).size,
    [words]
  );

  return (
    <div className="collections-page">
      <header className="collections-header">
        <button className="collections-back-btn" onClick={() => navigate('/')}>
          ←
        </button>
        <div>
          <h1 className="collections-title">Collections</h1>
          <p className="collections-meta">
            {words.length} words · {sentences.length} sentences · {uniqueWords} unique words
          </p>
        </div>
      </header>

      <div className="collections-tabs">
        <button
          className={`collections-tab ${tab === 'words' ? 'active' : ''}`}
          onClick={() => setParams({ tab: 'words' })}
        >
          Words ({words.length})
        </button>
        <button
          className={`collections-tab ${tab === 'sentences' ? 'active' : ''}`}
          onClick={() => setParams({ tab: 'sentences' })}
        >
          Sentences ({sentences.length})
        </button>
      </div>

      {loading ? (
        <div className="collections-loading">Loading…</div>
      ) : tab === 'words' ? (
        words.length === 0 ? (
          <div className="collections-empty">No collected words yet.</div>
        ) : (
          <div className="collections-grid">
            {words.map((word) => (
              <article key={word.id} className="collection-card">
                <h3 className="collection-card-title">{word.word}</h3>
                {word.translation && <p className="collection-card-subtitle">{word.translation}</p>}
                {word.context && <p className="collection-card-context">"{word.context}"</p>}
              </article>
            ))}
          </div>
        )
      ) : sentences.length === 0 ? (
        <div className="collections-empty">No collected sentences yet.</div>
      ) : (
        <div className="collections-grid">
          {sentences.map((sentence) => (
            <article key={sentence.id} className="collection-card">
              <h3 className="collection-card-sentence">{sentence.sentence}</h3>
              {sentence.note && <p className="collection-card-subtitle">{sentence.note}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default CollectionsPage;
