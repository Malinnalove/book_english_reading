import type { ReactNode } from 'react';
import type { SavedHighlight, SavedSentence, SavedWord } from '../../../utils/db';
import type { PanelTab } from '../types';
import type { LookupMode } from '../hooks/useWordLookup';

interface LookupPreview {
  mode: LookupMode;
  sourceText: string;
  translation: string;
  isTranslating: boolean;
  error: string;
}

interface ReaderSidePanelProps {
  show: boolean;
  panelTab: PanelTab;
  words: SavedWord[];
  sentences: SavedSentence[];
  highlights: SavedHighlight[];
  lookupPreview?: LookupPreview;
  onClose: () => void;
  onTabChange: (tab: PanelTab) => void;
  onDeleteWord: (id: string) => void;
  onDeleteSentence: (id: string) => void;
  onDeleteHighlight: (id: string) => void;
  settingsContent: ReactNode;
}

function getPanelTitle(tab: PanelTab): string {
  if (tab === 'vocab') return 'Vocabulary';
  if (tab === 'sentences') return 'Sentences';
  return 'Settings';
}

export function ReaderSidePanel({
  show,
  panelTab,
  words,
  sentences,
  highlights,
  lookupPreview,
  onClose,
  onTabChange,
  onDeleteWord,
  onDeleteSentence,
  onDeleteHighlight,
  settingsContent,
}: ReaderSidePanelProps) {
  if (!show) return null;

  return (
    <aside className="side-panel">
      <div className="side-panel-header">
        <h2 className="side-panel-title">{getPanelTitle(panelTab)}</h2>
        <button className="side-panel-close" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="side-panel-tabs">
        <button className={`side-panel-tab ${panelTab === 'vocab' ? 'active' : ''}`} onClick={() => onTabChange('vocab')}>
          Words ({words.length})
        </button>
        <button
          className={`side-panel-tab ${panelTab === 'sentences' ? 'active' : ''}`}
          onClick={() => onTabChange('sentences')}
        >
          Sentences ({sentences.length})
        </button>
        <button
          className={`side-panel-tab ${panelTab === 'settings' ? 'active' : ''}`}
          onClick={() => onTabChange('settings')}
        >
          Settings
        </button>
      </div>

      <div className="side-panel-content">
        {panelTab === 'vocab' && (
          <>
            {words.length === 0 ? (
              <div className="panel-empty">
                <div className="panel-empty-icon">📝</div>
                <p className="panel-empty-text">Tap a word to collect vocabulary</p>
              </div>
            ) : (
              <div className="vocab-list">
                {words.map((word) => (
                  <div key={word.id} className="vocab-item">
                    <button className="vocab-delete" onClick={() => onDeleteWord(word.id)}>
                      ✕
                    </button>
                    <div className="vocab-word">{word.word}</div>
                    {word.translation && <div className="vocab-translation">{word.translation}</div>}
                    {word.context && <div className="vocab-context">"{word.context}"</div>}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {panelTab === 'sentences' && (
          <>
            {lookupPreview?.mode === 'sentence' && lookupPreview.sourceText && (
              <div className="lookup-preview">
                <p className="lookup-preview-source">{lookupPreview.sourceText}</p>
                <p className="lookup-preview-target">
                  {lookupPreview.isTranslating ? '翻译中…' : lookupPreview.error || lookupPreview.translation || '暂无翻译'}
                </p>
              </div>
            )}

            {sentences.length === 0 ? (
              <div className="panel-empty">
                <div className="panel-empty-icon">💬</div>
                <p className="panel-empty-text">Select sentences to save</p>
              </div>
            ) : (
              <div className="sentence-list">
                {sentences.map((sentence) => (
                  <div key={sentence.id} className="sentence-card">
                    <div className="sentence-text">{sentence.sentence}</div>
                    {sentence.note && <div className="sentence-note">{sentence.note}</div>}
                    <div className="sentence-actions">
                      <button className="btn btn-ghost" onClick={() => onDeleteSentence(sentence.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {panelTab === 'settings' && (
          <>
            {settingsContent}
            <div className="settings-group">
              <label className="settings-label">Highlights ({highlights.length})</label>
              {highlights.length === 0 ? (
                <p className="panel-empty-text">No highlights yet.</p>
              ) : (
                <div className="highlight-list">
                  {highlights.map((highlight) => (
                    <div key={highlight.id} className={`highlight-item highlight-item-${highlight.color}`}>
                      <button className="vocab-delete" onClick={() => onDeleteHighlight(highlight.id)}>
                        ✕
                      </button>
                      <div className="highlight-text">{highlight.text}</div>
                      {highlight.note && <div className="highlight-note">{highlight.note}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
