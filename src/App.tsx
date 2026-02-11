import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { BookshelfPage } from './pages/BookshelfPage';
import { PdfReaderPage } from './pages/PdfReaderPage';
import { EpubReaderPage } from './pages/EpubReaderPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { AuthPage } from './pages/AuthPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import './styles/index.css';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<BookshelfPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route
          path="/collections"
          element={
            <ProtectedRoute>
              <CollectionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/read/pdf/:id"
          element={
            <ProtectedRoute>
              <PdfReaderPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/read/epub/:id"
          element={
            <ProtectedRoute>
              <EpubReaderPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
