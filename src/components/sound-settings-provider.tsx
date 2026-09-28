import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type SoundSettings = {
  gameAudioMuted: boolean;
  videoMuted: boolean | null;
};

const storageKey = "qspira-sound-settings";
const defaults: SoundSettings = { gameAudioMuted: false, videoMuted: null };
const SoundSettingsContext = createContext<
  | (SoundSettings & {
      setGameAudioMuted: (muted: boolean) => void;
      setVideoMuted: (muted: boolean) => void;
    })
  | null
>(null);

function storedSettings(): SoundSettings {
  try {
    const value = JSON.parse(window.localStorage.getItem(storageKey) || "null");
    return {
      gameAudioMuted: value?.gameAudioMuted === true,
      videoMuted: typeof value?.videoMuted === "boolean" ? value.videoMuted : null,
    };
  } catch {
    return defaults;
  }
}

export function SoundSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(storedSettings);
  const setGameAudioMuted = useCallback((muted: boolean) => {
    setSettings((current) => ({ ...current, gameAudioMuted: muted }));
  }, []);
  const setVideoMuted = useCallback((muted: boolean) => {
    setSettings((current) => ({ ...current, videoMuted: muted }));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
      // Sound settings still apply to the current session without storage.
    }
  }, [settings]);

  const value = useMemo(
    () => ({ ...settings, setGameAudioMuted, setVideoMuted }),
    [settings, setGameAudioMuted, setVideoMuted],
  );

  return <SoundSettingsContext.Provider value={value}>{children}</SoundSettingsContext.Provider>;
}

export function useSoundSettings() {
  const context = useContext(SoundSettingsContext);
  if (!context) throw new Error("useSoundSettings must be used within SoundSettingsProvider");
  return context;
}
