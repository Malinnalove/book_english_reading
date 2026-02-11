import type { PanelTab } from '../types';

interface ReaderHeaderProps {
  title: string;
  showPanel: boolean;
  panelTab: PanelTab;
  onBack: () => void;
  onOpenTab: (tab: PanelTab) => void;
}

export function ReaderHeader({ title, showPanel, panelTab, onBack, onOpenTab }: ReaderHeaderProps) {
  return (
    <header className="reader-header">
      <div className="reader-header-left">
        <button className="reader-back-btn" onClick={onBack} title="Back to bookshelf">
          ←
        </button>
        <h1 className="reader-title">{title}</h1>
      </div>
      <div className="reader-header-right">
        <button
          className={`reader-tool-btn ${showPanel && panelTab === 'vocab' ? 'active' : ''}`}
          onClick={() => onOpenTab('vocab')}
          title="Vocabulary"
        >
          📝
        </button>
        <button
          className={`reader-tool-btn ${showPanel && panelTab === 'sentences' ? 'active' : ''}`}
          onClick={() => onOpenTab('sentences')}
          title="Sentences"
        >
          💬
        </button>
        <button
          className={`reader-tool-btn ${showPanel && panelTab === 'settings' ? 'active' : ''}`}
          onClick={() => onOpenTab('settings')}
          title="Settings"
        >
          ⚙️
        </button>
      </div>
    </header>
  );
}
