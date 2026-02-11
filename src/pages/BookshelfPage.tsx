import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAllBooks, addBook, deleteBook, getReaderStats } from '../utils/db';
import type { BookMeta, ReaderStats } from '../utils/db';
import { getSettings, saveSettings } from '../utils/storage';
import type { ReaderSettings } from '../utils/storage';
import { buildBookMeta, extractBookMeta, getBookFileType } from '../features/books/services/bookImportService';
import { useAuth } from '../features/auth/AuthContext';
import '../styles/bookshelf.css';

export function BookshelfPage() {
    const navigate = useNavigate();
    const { user, logout, loading: authLoading } = useAuth();
    const [books, setBooks] = useState<BookMeta[]>([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [settings, setSettings] = useState<ReaderSettings>(getSettings());
    const [stats, setStats] = useState<ReaderStats>({
        totalWords: 0,
        totalSentences: 0,
        totalHighlights: 0,
        uniqueWords: 0
    });

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', settings.theme);
    }, [settings.theme]);

    const loadBooks = useCallback(async () => {
        try {
            const [allBooks, readerStats] = await Promise.all([getAllBooks(), getReaderStats()]);
            setBooks(allBooks);
            setStats(readerStats);
        } catch (e) {
            console.error('Failed to load books:', e);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadBooks();
    }, [loadBooks]);

    const handleFileUpload = useCallback(async (files: FileList | null) => {
        if (!files || files.length === 0) return;

        setUploading(true);

        for (const file of Array.from(files)) {
            const fileType = getBookFileType(file);
            if (!fileType) {
                alert(`Unsupported file type: ${file.name}`);
                continue;
            }

            try {
                const meta = await extractBookMeta(file);
                const arrayBuffer = await file.arrayBuffer();
                const bookMeta = buildBookMeta(fileType, meta);

                await addBook(bookMeta, arrayBuffer);
            } catch (e) {
                console.error(`Failed to add book: ${file.name}`, e);
                alert(`Failed to add book: ${file.name}`);
            }
        }

        await loadBooks();
        setUploading(false);
    }, [loadBooks]);

    const handleDeleteBook = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (confirm('Are you sure you want to delete this book?')) {
            await deleteBook(id);
            await loadBooks();
        }
    };

    const handleThemeChange = (theme: ReaderSettings['theme']) => {
        const updated = saveSettings({ theme });
        setSettings(updated);
    };

    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        void handleFileUpload(e.dataTransfer.files);
    }, [handleFileUpload]);

    const openBook = (book: BookMeta) => {
        navigate(`/read/${book.type}/${book.id}`);
    };

    return (
        <div
            className="bookshelf"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <header className="bookshelf-header">
                <div className="bookshelf-header-content">
                    <div className="bookshelf-logo">
                        <span className="bookshelf-logo-icon">📚</span>
                        <h1>ReadLang</h1>
                    </div>

                    <div className="bookshelf-actions">
                        <div className="auth-entry">
                            {user ? (
                                <>
                                    <span className="auth-user-chip" title={user.email}>
                                        {user.name || user.email}
                                    </span>
                                    <button className="auth-entry-btn" onClick={() => void logout()} disabled={authLoading}>
                                        Logout
                                    </button>
                                </>
                            ) : (
                                <button className="auth-entry-btn" onClick={() => navigate('/auth')}>
                                    Login / Register
                                </button>
                            )}
                        </div>

                        <div className="theme-switcher">
                            <button
                                className={`theme-btn ${settings.theme === 'light' ? 'active' : ''}`}
                                onClick={() => handleThemeChange('light')}
                                title="Light Mode"
                            >
                                ☀️
                            </button>
                            <button
                                className={`theme-btn ${settings.theme === 'dark' ? 'active' : ''}`}
                                onClick={() => handleThemeChange('dark')}
                                title="Dark Mode"
                            >
                                🌙
                            </button>
                            <button
                                className={`theme-btn ${settings.theme === 'sepia' ? 'active' : ''}`}
                                onClick={() => handleThemeChange('sepia')}
                                title="Sepia Mode"
                            >
                                📜
                            </button>
                        </div>

                        <div className="upload-area">
                            <button className="upload-btn">
                                <span className="upload-btn-icon">+</span>
                                Add Book
                            </button>
                            <input
                                type="file"
                                className="upload-input"
                                accept=".pdf,.epub"
                                multiple
                                onChange={(e) => handleFileUpload(e.target.files)}
                            />
                        </div>
                    </div>
                </div>
            </header>

            <main className="bookshelf-content">
                <section className="bookshelf-stats">
                    <button className="stats-card" onClick={() => navigate('/collections?tab=words')}>
                        <span className="stats-card-label">Collected Words</span>
                        <strong className="stats-card-value">{stats.totalWords}</strong>
                    </button>
                    <button className="stats-card" onClick={() => navigate('/collections?tab=sentences')}>
                        <span className="stats-card-label">Collected Sentences</span>
                        <strong className="stats-card-value">{stats.totalSentences}</strong>
                    </button>
                </section>

                {loading ? (
                    <div className="loading-overlay">
                        <div className="loading-spinner"></div>
                    </div>
                ) : books.length === 0 ? (
                    <div className="empty-state animate-fadeIn">
                        <div className="empty-state-icon">📖</div>
                        <h2 className="empty-state-title">Your bookshelf is empty</h2>
                        <p className="empty-state-desc">
                            Upload PDF or EPUB files to start reading and learning English
                        </p>
                    </div>
                ) : (
                    <>
                        <h2 className="books-section-title">My Books ({books.length})</h2>
                        <div className="books-grid">
                            {books.map((book, index) => (
                                <div
                                    key={book.id}
                                    className="book-card animate-slideUp"
                                    style={{ animationDelay: `${index * 50}ms` }}
                                    onClick={() => openBook(book)}
                                >
                                    <button
                                        className="book-card-delete"
                                        onClick={(e) => handleDeleteBook(e, book.id)}
                                        title="Delete book"
                                    >
                                        ✕
                                    </button>
                                    <div className="book-card-cover">
                                        {book.cover ? (
                                            <img src={book.cover} alt={book.title} />
                                        ) : (
                                            <span className="book-card-cover-placeholder">📕</span>
                                        )}
                                        <span className="book-type-badge">{book.type}</span>
                                    </div>
                                    <div className="book-card-info">
                                        <h3 className="book-card-title" title={book.title}>{book.title}</h3>
                                        <p className="book-card-author">{book.author}</p>
                                        <div className="book-card-progress">
                                            <div
                                                className="book-card-progress-bar"
                                                style={{ width: `${book.progress}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </main>

            {isDragging && (
                <div className="drop-zone-overlay">
                    <div className="drop-zone-content">
                        <div className="drop-zone-icon">📥</div>
                        <p className="drop-zone-text">Drop files to upload</p>
                    </div>
                </div>
            )}

            {uploading && (
                <div className="loading-overlay">
                    <div className="loading-spinner"></div>
                </div>
            )}
        </div>
    );
}

export default BookshelfPage;
