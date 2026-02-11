import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Document, Page, pdfjs } from 'react-pdf';
import { getBook, updateBookProgress, generateId } from '../utils/db';
import type { HighlightColor } from '../utils/db';
import { buildLookupFromRange, getWordAtPoint } from '../utils/word';
import { ReaderHeader } from '../features/reader/components/ReaderHeader';
import { ReaderSidePanel } from '../features/reader/components/ReaderSidePanel';
import { WordLookupPopover } from '../features/reader/components/WordLookupPopover';
import { useReaderSettings } from '../features/reader/hooks/useReaderSettings';
import { useReaderCollections } from '../features/reader/hooks/useReaderCollections';
import { useSentenceTranslation } from '../features/reader/hooks/useSentenceTranslation';
import { useWordLookup } from '../features/reader/hooks/useWordLookup';
import type { PanelTab } from '../features/reader/types';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import '../styles/reader.css';

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

export function PdfReaderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [showPanel, setShowPanel] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>('vocab');
  const [isSavingHighlight, setIsSavingHighlight] = useState(false);
  const [highlightSaveError, setHighlightSaveError] = useState('');

  const { settings, updateSetting } = useReaderSettings();
  const { words, sentences, highlights, addWord, addSentence, addHighlight, removeWord, removeSentence, removeHighlight } = useReaderCollections(id);
  const { isTranslatingSentence, sentenceTranslateError, translateSentence } = useSentenceTranslation();
  const {
    selectedText,
    selectedRawText,
    lookupMode,
    translation,
    isTranslating,
    translateError,
    popoverPosition,
    startLookup,
    clearLookup,
  } = useWordLookup();

  const pdfFile = useMemo(() => {
    if (!pdfData) return undefined;
    return { data: new Uint8Array(pdfData.slice(0)) };
  }, [pdfData]);

  const loadBook = useCallback(async () => {
    if (!id) return;

    try {
      const book = await getBook(id);
      if (book) {
        setPdfData(book.data);
        setBookTitle(book.meta.title);
        if (book.meta.currentPage) {
          setCurrentPage(book.meta.currentPage);
        }
      } else {
        navigate('/');
      }
    } catch (e) {
      console.error('Failed to load book:', e);
      navigate('/');
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    void loadBook();
  }, [loadBook]);

  const onDocumentLoadSuccess = ({ numPages: loadedNumPages }: { numPages: number }) => {
    setNumPages(loadedNumPages);
  };

  const saveProgress = useCallback(
    async (page: number) => {
      if (!id) return;
      const progress = numPages > 0 ? Math.round((page / numPages) * 100) : 0;
      await updateBookProgress(id, progress, { page });
    },
    [id, numPages]
  );

  const goToPrevPage = () => {
    if (currentPage > 1) {
      const newPage = currentPage - 1;
      setCurrentPage(newPage);
      void saveProgress(newPage);
    }
  };

  const goToNextPage = () => {
    if (currentPage < numPages) {
      const newPage = currentPage + 1;
      setCurrentPage(newPage);
      void saveProgress(newPage);
    }
  };

  const handleZoomIn = () => {
    setScale((s) => Math.min(s + 0.25, 3));
  };

  const handleZoomOut = () => {
    setScale((s) => Math.max(s - 0.25, 0.5));
  };

  const handleTextSelection = useCallback(
    (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('.reader-header, .side-panel, .pdf-controls, .word-popover')) return;

      const selection = window.getSelection();
      const text = selection?.toString().trim();

      if (text && text.length > 0 && text.length < 200) {
        const range = selection?.getRangeAt(0);
        if (range) {
          const rect = range.getBoundingClientRect();
          const lookup = buildLookupFromRange(range, text);
          void startLookup(lookup.rawText, {
            x: rect.left + rect.width / 2,
            y: rect.top - 10,
          }, lookup.lookupWord);
        } else {
          void startLookup(text, { x: e.clientX, y: e.clientY - 10 });
        }
        return;
      }

      const hit = getWordAtPoint(document, e.clientX, e.clientY);
      if (hit?.word) {
        void startLookup(hit.word, {
          x: hit.rect.left + hit.rect.width / 2,
          y: hit.rect.top - 10,
        });
      } else {
        clearLookup();
      }
    },
    [clearLookup, startLookup]
  );

  useEffect(() => {
    document.addEventListener('mouseup', handleTextSelection);
    return () => document.removeEventListener('mouseup', handleTextSelection);
  }, [handleTextSelection]);

  useEffect(() => {
    if (!selectedRawText || lookupMode !== 'word') return;
    setShowPanel(true);
    setPanelTab('vocab');
  }, [lookupMode, selectedRawText]);

  useEffect(() => {
    if (!selectedRawText || lookupMode !== 'sentence') return;
    setShowPanel(true);
    setPanelTab('sentences');
  }, [lookupMode, selectedRawText]);

  const openTab = (tab: PanelTab) => {
    setShowPanel(true);
    setPanelTab(tab);
  };

  const handleSaveWord = async () => {
    if (!id || !selectedText || lookupMode === 'sentence') return;

    await addWord({
      id: generateId(),
      word: selectedText,
      translation: translation || undefined,
      context: '',
      bookId: id,
      savedAt: Date.now(),
    });

    clearLookup();
    openTab('vocab');
  };

  const handleSaveSentence = async () => {
    if (!id || !selectedText || isTranslatingSentence) return;

    const sentenceText = selectedRawText || selectedText;
    if (!sentenceText) return;
    const sentenceTranslation = await translateSentence(sentenceText);
    if (!sentenceTranslation) return;

    await addSentence({
      id: generateId(),
      sentence: sentenceText,
      note: sentenceTranslation || undefined,
      bookId: id,
      savedAt: Date.now(),
    });

    clearLookup();
    openTab('sentences');
  };

  const handleSaveHighlight = async (payload: { color: HighlightColor; note: string }) => {
    if (!id || !selectedText || isSavingHighlight) return;

    const highlightText = selectedRawText || selectedText;
    if (!highlightText) return;

    setIsSavingHighlight(true);
    setHighlightSaveError('');
    try {
      await addHighlight({
        id: generateId(),
        text: highlightText,
        note: payload.note || undefined,
        color: payload.color,
        bookId: id,
        page: currentPage,
        savedAt: Date.now(),
      });
      clearLookup();
      openTab('settings');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save highlight';
      setHighlightSaveError(message);
    } finally {
      setIsSavingHighlight(false);
    }
  };

  if (loading) {
    return (
      <div className="reader">
        <div className="reader-loading">
          <div className="loading-spinner"></div>
          <p className="reader-loading-text">Loading book...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="reader">
      <ReaderHeader title={bookTitle} showPanel={showPanel} panelTab={panelTab} onBack={() => navigate('/')} onOpenTab={openTab} />

      <div className="reader-main">
        <div className="reader-content">
          {pdfFile && (
            <div className="pdf-container">
              <Document file={pdfFile} onLoadSuccess={onDocumentLoadSuccess} loading={<div className="loading-spinner"></div>}>
                <div className="pdf-page-wrapper">
                  <Page pageNumber={currentPage} scale={scale} renderTextLayer={true} renderAnnotationLayer={true} />
                </div>
              </Document>
            </div>
          )}
        </div>

        <ReaderSidePanel
          show={showPanel}
          panelTab={panelTab}
          words={words}
          sentences={sentences}
          highlights={highlights}
          lookupPreview={{
            mode: lookupMode,
            sourceText: selectedRawText,
            translation,
            isTranslating,
            error: translateError,
          }}
          onClose={() => setShowPanel(false)}
          onTabChange={setPanelTab}
          onDeleteWord={removeWord}
          onDeleteSentence={removeSentence}
          onDeleteHighlight={removeHighlight}
          settingsContent={
            <div className="settings-group">
              <label className="settings-label">Theme</label>
              <div className="theme-switcher" style={{ width: '100%', justifyContent: 'center' }}>
                <button className={`theme-btn ${settings.theme === 'light' ? 'active' : ''}`} onClick={() => updateSetting('theme', 'light')}>
                  ☀️ Light
                </button>
                <button className={`theme-btn ${settings.theme === 'dark' ? 'active' : ''}`} onClick={() => updateSetting('theme', 'dark')}>
                  🌙 Dark
                </button>
                <button className={`theme-btn ${settings.theme === 'sepia' ? 'active' : ''}`} onClick={() => updateSetting('theme', 'sepia')}>
                  📜 Sepia
                </button>
              </div>
            </div>
          }
        />
      </div>

      <div className="pdf-controls">
        <button className="pdf-nav-btn" onClick={goToPrevPage} disabled={currentPage <= 1}>
          ←
        </button>
        <span className="pdf-page-info">
          {currentPage} / {numPages}
        </span>
        <button className="pdf-nav-btn" onClick={goToNextPage} disabled={currentPage >= numPages}>
          →
        </button>
        <div className="pdf-zoom-controls">
          <button className="pdf-zoom-btn" onClick={handleZoomOut}>
            −
          </button>
          <span className="pdf-zoom-value">{Math.round(scale * 100)}%</span>
          <button className="pdf-zoom-btn" onClick={handleZoomIn}>
            +
          </button>
        </div>
      </div>

      <WordLookupPopover
        key={`${lookupMode}-${selectedText}-${selectedRawText}`}
        lookupMode={lookupMode}
        selectedText={selectedText}
        selectedRawText={selectedRawText}
        translation={translation}
        isTranslating={isTranslating}
        translateError={translateError}
        position={popoverPosition}
        onSaveWord={() => void handleSaveWord()}
        onSaveSentence={() => void handleSaveSentence()}
        onSaveHighlight={(payload) => void handleSaveHighlight(payload)}
        disableSaveWord={lookupMode === 'sentence'}
        isSavingSentence={isTranslatingSentence}
        sentenceSaveError={sentenceTranslateError}
        isSavingHighlight={isSavingHighlight}
        highlightSaveError={highlightSaveError}
      />
    </div>
  );
}

export default PdfReaderPage;
