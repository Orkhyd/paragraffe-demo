import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { ConfigResponse, Drill } from "../shared/types";
import { ApiError, getConfig, getDrills } from "./api";
import { Masthead } from "./components/Masthead";
import { useRoute } from "./hooks/useRoute";
import { useStudio } from "./hooks/useStudio";
import { type Source, sourceFromDrill } from "./lib/studioState";
import { LedgerView } from "./views/LedgerView";
import { StudioView } from "./views/StudioView";

export function App() {
  const { route, navigate } = useRoute();
  const studio = useStudio();
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [drills, setDrills] = useState<readonly Drill[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const { state, actions, isBusy } = studio;
  const { view } = route;
  const readingId = route.view === "studio" ? route.readingId : null;

  const load = useEffectEvent(async () => {
    setLoadError(null);
    try {
      const [nextConfig, nextDrills] = await Promise.all([getConfig(), getDrills()]);
      setConfig(nextConfig);
      setDrills(nextDrills);
      actions.applyDefaultAccent(nextConfig.defaultAccent);
      const first = nextDrills[0];
      if (first && !readingId && !state.source) actions.chooseSource(sourceFromDrill(first));
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : "The drills can't be loaded.");
    }
  });
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    if (loadAttempt >= 0) void load();
  }, [loadAttempt]);

  const followRoute = useEffectEvent((id: string | null) => {
    if (id) void actions.openReading(id);
  });

  useEffect(() => {
    followRoute(readingId);
  }, [readingId]);

  const firstDrill = drills[0];
  const needsFallback = state.problem?.kind === "opening" && !state.source;
  const offerFallback = useEffectEvent(() => {
    if (firstDrill) actions.offerSource(sourceFromDrill(firstDrill));
  });

  useEffect(() => {
    if (needsFallback && firstDrill) offerFallback();
  }, [needsFallback, firstDrill]);

  const previousView = useRef(view);
  const stopOnLeave = useEffectEvent(() => {
    if (state.phase === "recording" || state.phase === "requesting") actions.cancelCapture();
  });

  useEffect(() => {
    document.title = view === "ledger" ? "Phoneme Ledger · Paragraffe" : "Paragraffe";
    if (view === "ledger") stopOnLeave();
    const hasChanged = previousView.current !== view;
    previousView.current = view;
    if (hasChanged && document.activeElement === document.body) {
      document.querySelector("main")?.focus({ preventScroll: true });
    }
  }, [view]);

  const chooseSource = (source: Source) => {
    actions.chooseSource(source);
    navigate("/");
  };

  const drillSound = (drillId: string) => {
    const drill = drills.find(({ id }) => id === drillId);
    if (drill) chooseSource(sourceFromDrill(drill));
  };

  return (
    <div className={view === "studio" ? "studio" : "ledger-page"}>
      <Masthead
        view={view}
        onNavigate={navigate}
        accent={state.accent}
        onAccentChange={actions.chooseAccent}
        isBusy={isBusy}
        engine={config?.engine ?? null}
        isEngineDown={studio.isEngineDown}
      />
      {view === "studio" ? (
        <StudioView
          studio={studio}
          config={config}
          drills={drills}
          loadError={loadError}
          onRetryLoading={() => setLoadAttempt((count) => count + 1)}
          onChooseSource={chooseSource}
          onRecord={() => {
            navigate("/", "replace");
            void actions.record();
          }}
        />
      ) : (
        <LedgerView
          accent={state.accent}
          isDemo={config?.engine === "demo"}
          onNavigate={navigate}
          onDrill={drillSound}
        />
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {studio.announcement}
      </p>
    </div>
  );
}
