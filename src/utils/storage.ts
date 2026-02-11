export interface ReaderSettings {
    theme: 'light' | 'dark' | 'sepia';
    fontSize: number;
    lineHeight: number;
    fontFamily: string;
}

const DEFAULT_SETTINGS: ReaderSettings = {
    theme: 'light',
    fontSize: 18,
    lineHeight: 1.8,
    fontFamily: 'Georgia, serif',
};

const STORAGE_KEY = 'reader-settings';

export function getSettings(): ReaderSettings {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
            return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
        }
    } catch (e) {
        console.error('Failed to load settings:', e);
    }
    return DEFAULT_SETTINGS;
}

export function saveSettings(settings: Partial<ReaderSettings>): ReaderSettings {
    const current = getSettings();
    const updated = { ...current, ...settings };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
        console.error('Failed to save settings:', e);
    }
    return updated;
}

export function getThemeColors(theme: ReaderSettings['theme']): {
    bg: string;
    text: string;
    secondary: string;
    accent: string;
} {
    switch (theme) {
        case 'dark':
            return {
                bg: '#1a1a1a',
                text: '#e0e0e0',
                secondary: '#888',
                accent: '#4a9eff',
            };
        case 'sepia':
            return {
                bg: '#f4ecd8',
                text: '#5c4b37',
                secondary: '#8b7355',
                accent: '#b8860b',
            };
        default:
            return {
                bg: '#ffffff',
                text: '#333333',
                secondary: '#666',
                accent: '#1890ff',
            };
    }
}
