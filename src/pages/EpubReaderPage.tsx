import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ReactReader } from 'react-reader';
import { getBook, updateBookProgress, generateId } from '../utils/db';
import type { HighlightColor, SavedHighlight } from '../utils/db';
import { buildLookupFromRange, getWordAtPoint } from '../utils/word';
import { ReaderHeader } from '../features/reader/components/ReaderHeader';
import { ReaderSidePanel } from '../features/reader/components/ReaderSidePanel';
import { WordLookupPopover } from '../features/reader/components/WordLookupPopover';
import { useReaderSettings } from '../features/reader/hooks/useReaderSettings';
import { useReaderCollections } from '../features/reader/hooks/useReaderCollections';
import { useSentenceTranslation } from '../features/reader/hooks/useSentenceTranslation';
import { useWordLookup } from '../features/reader/hooks/useWordLookup';
import type { PanelTab } from '../features/reader/types';
import '../styles/reader.css';

interface EpubRendition {
    prev: () => void;
    next: () => void;
    on: <TArgs extends unknown[]>(event: string, handler: (...args: TArgs) => void) => void;
    annotations?: {
        highlight: (
            cfiRange: string,
            data?: object,
            cb?: (...args: unknown[]) => unknown,
            className?: string,
            styles?: object
        ) => void;
        remove: (cfiRange: string, type: string) => void;
    };
    themes: {
        default: (styles: Record<string, Record<string, string>>) => void;
    };
}

interface EpubRelocatedPayload {
    start?: {
        percentage?: number;
        cfi?: string;
    };
}

export function EpubReaderPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [loading, setLoading] = useState(true);
    const [bookTitle, setBookTitle] = useState('');
    const [showPanel, setShowPanel] = useState(false);
    const [panelTab, setPanelTab] = useState<PanelTab>('vocab');
    const [epubUrl, setEpubUrl] = useState<string | null>(null);
    const [location, setLocation] = useState<string | number | null>(null);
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
        clearLookup
    } = useWordLookup();

    const renditionRef = useRef<EpubRendition | null>(null);
    const epubUrlRef = useRef<string | null>(null);
    const cleanupTimerRef = useRef<number | null>(null);
    const selectedCfiRangeRef = useRef<string>('');
    const appliedHighlightIdsRef = useRef<Set<string>>(new Set());
    const highlightCfiByIdRef = useRef<Map<string, string>>(new Map());

    const loadBook = useCallback(async () => {
        if (!id) return;

        try {
            const bookData = await getBook(id);
            if (!bookData) {
                navigate('/');
                return;
            }

            setBookTitle(bookData.meta.title);

            const safeData = bookData.data.slice(0);
            const epubBlob = new Blob([safeData], { type: 'application/epub+zip' });
            const url = URL.createObjectURL(epubBlob);

            const previousUrl = epubUrlRef.current;
            if (cleanupTimerRef.current) {
                window.clearTimeout(cleanupTimerRef.current);
                cleanupTimerRef.current = null;
            }
            epubUrlRef.current = url;
            setEpubUrl(url);
            setLocation(bookData.meta.currentCfi || null);

            if (previousUrl && previousUrl !== url) {
                cleanupTimerRef.current = window.setTimeout(() => {
                    URL.revokeObjectURL(previousUrl);
                    cleanupTimerRef.current = null;
                }, 5000);
            }

            setLoading(false);
        } catch (e) {
            console.error('Failed to load EPUB:', e);
            navigate('/');
        }
    }, [id, navigate]);

    useEffect(() => {
        const timerId = window.setTimeout(() => {
            void loadBook();
        }, 0);

        return () => window.clearTimeout(timerId);
    }, [loadBook]);

    useEffect(() => {
        return () => {
            if (cleanupTimerRef.current) {
                window.clearTimeout(cleanupTimerRef.current);
                cleanupTimerRef.current = null;
            }
            if (epubUrlRef.current) {
                URL.revokeObjectURL(epubUrlRef.current);
                epubUrlRef.current = null;
            }
        };
    }, []);

    const applyReaderStyles = useCallback(() => {
        if (!renditionRef.current) return;

        const themeColors = {
            light: { bg: '#ffffff', text: '#333333' },
            dark: { bg: '#1a1a1a', text: '#e0e0e0' },
            sepia: { bg: '#f9f4e8', text: '#5c4b37' }
        };

        const colors = themeColors[settings.theme];

        renditionRef.current.themes.default({
            body: {
                'font-family': settings.fontFamily,
                'font-size': `${settings.fontSize}px`,
                'line-height': settings.lineHeight.toString(),
                'background-color': colors.bg,
                'color': colors.text,
                'padding': '20px 40px'
            },
            'p': {
                'margin-bottom': '1em',
                'text-align': 'justify'
            },
            'h1, h2, h3, h4, h5, h6': {
                'margin-top': '1.5em',
                'margin-bottom': '0.5em'
            }
        });
    }, [settings]);

    useEffect(() => {
        applyReaderStyles();
    }, [applyReaderStyles]);

    const goToPrev = () => {
        if (renditionRef.current) {
            renditionRef.current.prev();
        }
    };

    const goToNext = () => {
        if (renditionRef.current) {
            renditionRef.current.next();
        }
    };

    const openTab = (tab: PanelTab) => {
        setShowPanel(true);
        setPanelTab(tab);
    };

    const applyEpubHighlight = useCallback((highlight: SavedHighlight) => {
        if (!highlight.cfiRange || !renditionRef.current?.annotations?.highlight) return;
        if (appliedHighlightIdsRef.current.has(highlight.id)) return;

        const colorMap: Record<HighlightColor, string> = {
            yellow: 'rgba(255, 225, 93, 0.45)',
            blue: 'rgba(116, 185, 255, 0.42)',
            pink: 'rgba(255, 171, 210, 0.45)',
            green: 'rgba(161, 233, 174, 0.45)'
        };

        try {
            renditionRef.current.annotations.highlight(
                highlight.cfiRange,
                undefined,
                undefined,
                `reader-highlight-${highlight.color}`,
                {
                    fill: colorMap[highlight.color],
                    'fill-opacity': '0.75',
                    'mix-blend-mode': 'multiply'
                }
            );
            appliedHighlightIdsRef.current.add(highlight.id);
            highlightCfiByIdRef.current.set(highlight.id, highlight.cfiRange);
        } catch {
            // Ignore annotation rendering errors to avoid breaking reading.
        }
    }, []);

    useEffect(() => {
        const currentIds = new Set(highlights.map((highlight) => highlight.id));
        for (const [id, cfiRange] of highlightCfiByIdRef.current.entries()) {
            if (currentIds.has(id)) continue;
            try {
                renditionRef.current?.annotations?.remove(cfiRange, 'highlight');
            } catch {
                // Ignore remove errors.
            }
            highlightCfiByIdRef.current.delete(id);
            appliedHighlightIdsRef.current.delete(id);
        }
        highlights.forEach(applyEpubHighlight);
    }, [applyEpubHighlight, highlights]);

    const handleSaveWord = async () => {
        if (!id || !selectedText || lookupMode === 'sentence') return;

        await addWord({
            id: generateId(),
            word: selectedText.split(/\s+/)[0] || selectedText,
            translation: translation || undefined,
            context: selectedText.length > 50 ? selectedText : '',
            bookId: id,
            savedAt: Date.now()
        });

        clearLookup();
        openTab('vocab');
    };

    const handleSaveSentence = async () => {
        const sentenceText = selectedRawText || selectedText;
        if (!id || !sentenceText || isTranslatingSentence) return;
        const sentenceTranslation = await translateSentence(sentenceText);
        if (!sentenceTranslation) return;

        await addSentence({
            id: generateId(),
            sentence: sentenceText,
            note: sentenceTranslation || undefined,
            bookId: id,
            savedAt: Date.now()
        });

        clearLookup();
        openTab('sentences');
    };

    const handleSaveHighlight = async (payload: { color: HighlightColor; note: string }) => {
        const highlightText = selectedRawText || selectedText;
        if (!id || !highlightText || isSavingHighlight) return;

        setIsSavingHighlight(true);
        setHighlightSaveError('');
        try {
            await addHighlight({
                id: generateId(),
                text: highlightText,
                note: payload.note || undefined,
                color: payload.color,
                bookId: id,
                cfiRange: selectedCfiRangeRef.current || undefined,
                savedAt: Date.now()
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

    useEffect(() => {
        const handleClick = (e: MouseEvent) => {
            const target = e.target as HTMLElement;
            if (!target.closest('.word-popover')) {
                clearLookup();
            }
        };

        document.addEventListener('click', handleClick);
        return () => document.removeEventListener('click', handleClick);
    }, [clearLookup]);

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
            <ReaderHeader
                title={bookTitle}
                showPanel={showPanel}
                panelTab={panelTab}
                onBack={() => navigate('/')}
                onOpenTab={openTab}
            />

            <div className="reader-main">
                <div className="reader-content">
                    <div className="epub-container">
                        {epubUrl && (
                            <ReactReader
                                url={epubUrl}
                                location={location}
                                epubInitOptions={{ openAs: 'epub' }}
                                locationChanged={(loc) => {
                                    setLocation(loc ?? null);
                                }}
                                getRendition={(rendition: EpubRendition) => {
                                    if (renditionRef.current !== rendition) {
                                        renditionRef.current = rendition;
                                        appliedHighlightIdsRef.current = new Set();
                                        highlightCfiByIdRef.current = new Map();
                                        highlights.forEach(applyEpubHighlight);

                                        rendition.on('relocated', (loc: unknown) => {
                                            if (!id) return;
                                            const relocated = loc as EpubRelocatedPayload;
                                            const progress = Math.round((relocated.start?.percentage || 0) * 100);
                                            void updateBookProgress(id, progress, { cfi: relocated.start?.cfi });
                                        });

                                        rendition.on('selected', (cfiRange: string, contents: { window: Window }) => {
                                            selectedCfiRangeRef.current = cfiRange;
                                            const selection = contents.window.getSelection();
                                            const text = selection?.toString().trim();

                                            if (text && text.length > 0 && text.length < 500) {
                                                const range = selection?.getRangeAt(0);
                                                const iframe = document.querySelector('.epub-container iframe');
                                                const iframeRect = iframe?.getBoundingClientRect();

                                                if (range && iframeRect) {
                                                    const rect = range.getBoundingClientRect();
                                                    const lookup = buildLookupFromRange(range, text);
                                                    void startLookup(lookup.rawText, {
                                                        x: rect.left + rect.width / 2 + iframeRect.left,
                                                        y: rect.top + iframeRect.top - 10
                                                    }, lookup.lookupWord);
                                                } else {
                                                    void startLookup(text);
                                                }
                                            }
                                        });

                                        rendition.on('click', (event: MouseEvent, contents: { document: Document; window: Window }) => {
                                            selectedCfiRangeRef.current = '';
                                            const selection = contents?.window?.getSelection();
                                            if (selection && selection.toString().trim()) return;

                                            const doc = contents?.document || contents?.window?.document;
                                            if (!doc) return;

                                            const hit = getWordAtPoint(doc, event.clientX, event.clientY);
                                            if (!hit?.word) return;

                                            const iframe = document.querySelector('.epub-container iframe');
                                            const iframeRect = iframe?.getBoundingClientRect();
                                            const x = iframeRect ? hit.rect.left + hit.rect.width / 2 + iframeRect.left : event.clientX;
                                            const y = iframeRect ? hit.rect.top + iframeRect.top - 10 : event.clientY - 10;
                                            void startLookup(hit.word, { x, y });
                                        });

                                        applyReaderStyles();
                                    }
                                }}
                            />
                        )}
                    </div>
                </div>

                <div className="epub-nav epub-nav-prev">
                    <button className="epub-nav-btn" onClick={goToPrev}>←</button>
                </div>
                <div className="epub-nav epub-nav-next">
                    <button className="epub-nav-btn" onClick={goToNext}>→</button>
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
                        error: translateError
                    }}
                    onClose={() => setShowPanel(false)}
                    onTabChange={setPanelTab}
                    onDeleteWord={removeWord}
                    onDeleteSentence={removeSentence}
                    onDeleteHighlight={removeHighlight}
                    settingsContent={
                        <>
                            <div className="settings-group">
                                <label className="settings-label">Theme</label>
                                <div className="theme-switcher" style={{ width: '100%', justifyContent: 'center' }}>
                                    <button
                                        className={`theme-btn ${settings.theme === 'light' ? 'active' : ''}`}
                                        onClick={() => updateSetting('theme', 'light')}
                                    >
                                        ☀️
                                    </button>
                                    <button
                                        className={`theme-btn ${settings.theme === 'dark' ? 'active' : ''}`}
                                        onClick={() => updateSetting('theme', 'dark')}
                                    >
                                        🌙
                                    </button>
                                    <button
                                        className={`theme-btn ${settings.theme === 'sepia' ? 'active' : ''}`}
                                        onClick={() => updateSetting('theme', 'sepia')}
                                    >
                                        📜
                                    </button>
                                </div>
                            </div>

                            <div className="settings-group">
                                <label className="settings-label">Font Size: {settings.fontSize}px</label>
                                <input
                                    type="range"
                                    className="settings-slider"
                                    min="14"
                                    max="28"
                                    value={settings.fontSize}
                                    onChange={(e) => updateSetting('fontSize', parseInt(e.target.value, 10))}
                                />
                            </div>

                            <div className="settings-group">
                                <label className="settings-label">Line Height: {settings.lineHeight}</label>
                                <input
                                    type="range"
                                    className="settings-slider"
                                    min="1.4"
                                    max="2.4"
                                    step="0.1"
                                    value={settings.lineHeight}
                                    onChange={(e) => updateSetting('lineHeight', parseFloat(e.target.value))}
                                />
                            </div>

                            <div className="settings-group">
                                <label className="settings-label">Preview</label>
                                <div
                                    className="font-preview"
                                    style={{
                                        fontFamily: settings.fontFamily,
                                        fontSize: settings.fontSize,
                                        lineHeight: settings.lineHeight
                                    }}
                                >
                                    The quick brown fox jumps over the lazy dog.
                                    每天阅读英语，提高语言能力。
                                </div>
                            </div>
                        </>
                    }
                />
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
                maxWordLength={30}
            />
        </div>
    );
}

export default EpubReaderPage;
