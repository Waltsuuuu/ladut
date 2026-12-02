import { useState } from 'react';
import { knownTrailIds } from './catalogue';
import { emptyPreferences, parsePreferences, STORAGE_KEY } from './model';
import type { Preferences } from './model';

function load(): { preferences: Preferences; warning: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return {
      preferences: raw
        ? parsePreferences(raw, knownTrailIds)
        : emptyPreferences(),
      warning: null,
    };
  } catch {
    return {
      preferences: emptyPreferences(),
      warning:
        'Tallennettuja asetuksia ei voitu lukea. Voit valita ladut uudelleen.',
    };
  }
}

export function usePreferences() {
  const [initial] = useState(load);
  const [preferences, setPreferences] = useState(initial.preferences);
  const [warning, setWarning] = useState(initial.warning);

  function save(next: Preferences) {
    setPreferences(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setWarning(null);
    } catch {
      setWarning(
        'Muutoksia ei voitu tallentaa. Ne säilyvät vain tämän sivun ollessa auki.',
      );
    }
  }
  return { preferences, save, warning };
}
