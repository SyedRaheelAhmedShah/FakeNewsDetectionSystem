import { useCallback } from 'react';
import { useAppSelector } from '../store/hooks';
import translations from '../constants/translations';

export const useT = () => {
  const lang = useAppSelector(s => s.settings.language);
  return useCallback((key: string) => translations[lang]?.[key] ?? key, [lang]);
};
