import { useCallback, useEffect, useState } from 'react';
import { getSettings, saveSettings } from '../../../utils/storage';
import type { ReaderSettings } from '../../../utils/storage';

export function useReaderSettings() {
  const [settings, setSettings] = useState<ReaderSettings>(() => getSettings());

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const updateSetting = useCallback(
    <K extends keyof ReaderSettings>(key: K, value: ReaderSettings[K]) => {
      const updated = saveSettings({ [key]: value } as Partial<ReaderSettings>);
      setSettings(updated);
    },
    []
  );

  return { settings, updateSetting };
}
