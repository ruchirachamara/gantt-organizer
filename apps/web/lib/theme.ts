export const THEME_IDS = [
  "civic-pacific",
  "pounamu",
  "silver-fern",
  "fern-kowhai",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const DEFAULT_THEME: ThemeId = "civic-pacific";
export const THEME_STORAGE_KEY = "gantt-theme";
/** Set while a signed-in session should keep the chosen workspace theme. */
export const THEME_SESSION_KEY = "gantt-theme-session";

export interface ThemeOption {
  id: ThemeId;
  name: string;
  swatches: [string, string, string];
}

export const THEMES: ThemeOption[] = [
  {
    id: "civic-pacific",
    name: "Civic Pacific",
    swatches: ["#091d31", "#024089", "#7eb6e8"],
  },
  {
    id: "pounamu",
    name: "Pounamu",
    swatches: ["#12241f", "#078766", "#23cba5"],
  },
  {
    id: "silver-fern",
    name: "Silver fern",
    swatches: ["#111111", "#4a4a4a", "#d0d5da"],
  },
  {
    id: "fern-kowhai",
    name: "Fern and kōwhai",
    swatches: ["#f6f3ea", "#2f6b3a", "#d4a017"],
  },
];

export const isThemeId = (value: string | null | undefined): value is ThemeId =>
  THEME_IDS.includes(value as ThemeId);

export const readStoredTheme = (): ThemeId => {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeId(stored)) return stored;
  } catch {
    /* private mode */
  }
  return DEFAULT_THEME;
};

export const applyTheme = (theme: ThemeId) => {
  document.documentElement.setAttribute("data-theme", theme);
};

export const storeTheme = (theme: ThemeId) => {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* private mode */
  }
};

export const markThemeSession = (active: boolean) => {
  try {
    if (active) localStorage.setItem(THEME_SESSION_KEY, "1");
    else localStorage.removeItem(THEME_SESSION_KEY);
  } catch {
    /* private mode */
  }
};

export const THEME_BOOTSTRAP_SCRIPT = `(function(){var theme="${DEFAULT_THEME}";try{if(localStorage.getItem("${THEME_SESSION_KEY}")==="1"){var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="civic-pacific"||t==="pounamu"||t==="silver-fern"||t==="fern-kowhai")theme=t;}}catch(e){}document.documentElement.setAttribute("data-theme",theme);})();`;
