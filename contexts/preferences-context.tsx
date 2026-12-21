import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

export type SortOrder = "name" | "changed" | "added";

interface Preferences {
  /** Seconds away from the app before it locks, or null to never lock */
  autoLock: number | null;
  sort: SortOrder;
}

interface PreferencesContextType extends Preferences {
  setPreferences: (changes: Partial<Preferences>) => void;
}

const STORAGE_KEY = "app_preferences";
const DEFAULTS: Preferences = { autoLock: 300, sort: "name" };

const PreferencesContext = createContext<PreferencesContextType | undefined>(
  undefined,
);

export const PreferencesProvider = ({ children }: { children: ReactNode }) => {
  const [preferences, setState] = useState(DEFAULTS);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => saved && setState({ ...DEFAULTS, ...JSON.parse(saved) }))
      .catch((error) => console.error("Error loading preferences:", error));
  }, []);

  const setPreferences = (changes: Partial<Preferences>) => {
    const next = { ...preferences, ...changes };
    setState(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch((error) =>
      console.error("Error saving preferences:", error),
    );
  };

  return (
    <PreferencesContext.Provider value={{ ...preferences, setPreferences }}>
      {children}
    </PreferencesContext.Provider>
  );
};

export const usePreferences = () => {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return context;
};
