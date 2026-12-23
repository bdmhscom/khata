export interface AutomationPrefs {
  autoRunRecurring: boolean;
  autoDriveBackup: boolean;
  lastAutoRunAt?: string;
  lastAutoRunCount?: number;
}

const PREFS_KEY = 'khata_automation_prefs_v1';

const DEFAULTS: AutomationPrefs = {
  autoRunRecurring: true,
  autoDriveBackup: false,
};

export function getAutomationPrefs(): AutomationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<AutomationPrefs>) };
  } catch {
    return DEFAULTS;
  }
}

export function saveAutomationPrefs(prefs: AutomationPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}
