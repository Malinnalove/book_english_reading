import { useState } from 'react';
import type { HighlightColor } from '../../../utils/db';
import type { LookupMode } from '../hooks/useWordLookup';
import type { PopoverPosition } from '../types';

interface WordLookupPopoverProps {
  lookupMode: LookupMode;
  selectedText: string;
  selectedRawText: string;
  translation: string;
  isTranslating: boolean;
  translateError: string;
  position: PopoverPosition | null;
  onSaveWord: () => void;
  onSaveSentence: () => void;
  onSaveHighlight: (payload: { color: HighlightColor; note: string }) => void;
  disableSaveWord?: boolean;
  isSavingSentence?: boolean;
  sentenceSaveError?: string;
  isSavingHighlight?: boolean;
  highlightSaveError?: string;
  maxWordLength?: number;
}

export function WordLookupPopover({
  lookupMode,
  selectedText,
  selectedRawText,
  translation,
  isTranslating,
  translateError,
  position,
  onSaveWord,
  onSaveSentence,
  onSaveHighlight,
  disableSaveWord = false,
  isSavingSentence = false,
  sentenceSaveError = '',
  isSavingHighlight = false,
  highlightSaveError = '',
  maxWordLength,
}: WordLookupPopoverProps) {
  const [showHighlightEditor, setShowHighlightEditor] = useState(false);
  const [highlightColor, setHighlightColor] = useState<HighlightColor>('yellow');
  const [highlightNote, setHighlightNote] = useState('');

  if (!selectedText || !position) return null;

  const displayText = selectedRawText || selectedText;
  const displayedWord = maxWordLength && displayText.length > maxWordLength ? `${displayText.substring(0, maxWordLength)}...` : displayText;

  const saveHighlight = () => {
    onSaveHighlight({ color: highlightColor, note: highlightNote.trim() });
    setShowHighlightEditor(false);
    setHighlightNote('');
  };

  const quickHighlight = (color: HighlightColor) => {
    if (showHighlightEditor) {
      setHighlightColor(color);
      return;
    }
    onSaveHighlight({ color, note: '' });
  };

  return (
    <div
      className="word-popover"
      style={{
        left: position.x,
        top: position.y,
        transform: 'translate(-50%, -100%)',
      }}
    >
      {lookupMode === 'word' && (
        <>
          <div className="word-popover-word">{displayedWord}</div>
          <div className="word-popover-def">{isTranslating ? '查询中…' : translateError || translation || '暂无释义'}</div>
        </>
      )}
      {lookupMode === 'sentence' && (
        <div className="highlight-toolbar">
          <button
            className={`highlight-chip highlight-chip-yellow ${highlightColor === 'yellow' ? 'active' : ''}`}
            onClick={() => quickHighlight('yellow')}
            title="Yellow"
          />
          <button
            className={`highlight-chip highlight-chip-green ${highlightColor === 'green' ? 'active' : ''}`}
            onClick={() => quickHighlight('green')}
            title="Green"
          />
          <button
            className={`highlight-chip highlight-chip-blue ${highlightColor === 'blue' ? 'active' : ''}`}
            onClick={() => quickHighlight('blue')}
            title="Blue"
          />
          <button
            className={`highlight-chip highlight-chip-pink ${highlightColor === 'pink' ? 'active' : ''}`}
            onClick={() => quickHighlight('pink')}
            title="Pink"
          />
          <div className="highlight-toolbar-separator"></div>
          <button
            className={`highlight-note-toggle ${showHighlightEditor ? 'active' : ''}`}
            onClick={() => setShowHighlightEditor((prev) => !prev)}
            title="Add note"
          >
            ✎
          </button>
        </div>
      )}
      <div className="word-popover-actions">
        {lookupMode === 'word' ? (
          <button className="word-popover-btn word-popover-btn-primary" onClick={onSaveWord} disabled={disableSaveWord}>
            📝 收藏单词
          </button>
        ) : (
          <button className="word-popover-btn word-popover-btn-secondary" onClick={onSaveSentence} disabled={isSavingSentence}>
            {isSavingSentence ? '翻译中…' : '💬 存句子'}
          </button>
        )}
      </div>
      {sentenceSaveError && <div className="word-popover-def">{sentenceSaveError}</div>}
      {lookupMode === 'sentence' && showHighlightEditor && (
        <div className="highlight-editor">
          <textarea
            className="highlight-note-input"
            rows={2}
            placeholder="写一句标注备注（可选）"
            value={highlightNote}
            onChange={(e) => setHighlightNote(e.target.value)}
          />
          <div className="word-popover-actions">
            <button className="word-popover-btn word-popover-btn-primary" onClick={saveHighlight} disabled={isSavingHighlight}>
              {isSavingHighlight ? '保存中…' : '保存标注'}
            </button>
            <button className="word-popover-btn word-popover-btn-secondary" onClick={() => setShowHighlightEditor(false)}>
              取消
            </button>
          </div>
          {highlightSaveError && <div className="word-popover-def">{highlightSaveError}</div>}
        </div>
      )}
    </div>
  );
}
