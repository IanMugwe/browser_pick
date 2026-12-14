import { useEffect, useState } from "react";
import { useBrowsers } from "../../hooks/useBrowsers";
import { usePendingRequest } from "../../hooks/usePendingRequest";
import { getAppInfo } from "../../services/tauri";
import type { AppInfo } from "../../types/app";
import RoutingForm from "./RoutingForm";
import styles from "./RouterPage.module.css";

/**
 * The main window. Shows the selection form while a link is waiting, and a
 * status screen otherwise.
 */
export default function RouterPage() {
  const { request, clear } = usePendingRequest();
  const browsers = useBrowsers();
  const [notice, setNotice] = useState<string | null>(null);

  if (request && browsers.status === "ready") {
    return (
      <>
        {request.preview && (
          <p className={styles.previewBanner} role="note">
            Development preview with a sample link
          </p>
        )}
        <RoutingForm
          url={request.url}
          browsers={browsers.browsers}
          onOpen={() => {
            // Launching browsers arrives in Phase 5 (README §14).
            setNotice("Opening links isn't available yet, so this link was not opened.");
            clear();
          }}
          onCancel={() => {
            setNotice(null);
            clear();
          }}
        />
      </>
    );
  }

  return <StatusScreen notice={notice} browsers={browsers} hasRequest={request !== null} />;
}

function StatusScreen({
  notice,
  browsers,
  hasRequest,
}: {
  notice: string | null;
  browsers: ReturnType<typeof useBrowsers>;
  hasRequest: boolean;
}) {
  const info = useAppInfo();

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Browser Pick</h1>
        <p className={styles.version} aria-live="polite">
          {info.status === "loading" && "Connecting to backend…"}
          {info.status === "ready" && `Version ${info.info.version}`}
          {info.status === "error" && "Could not reach the application backend."}
        </p>
      </header>

      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}

      {hasRequest && browsers.status === "loading" && (
        <p className={styles.notice} role="status">
          Looking for browsers…
        </p>
      )}
      {browsers.status === "error" && (
        <p className={styles.notice} role="alert">
          Browser Pick couldn't look for browsers: {browsers.message}.
        </p>
      )}

      <section className={styles.notice} aria-label="Development status">
        <p>
          Browser Pick can't receive links yet. Receiving links from other apps and opening them in
          the browser you choose will be added in upcoming development phases.
        </p>
      </section>
    </main>
  );
}

type InfoState = { status: "loading" } | { status: "ready"; info: AppInfo } | { status: "error" };

function useAppInfo(): InfoState {
  const [state, setState] = useState<InfoState>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    getAppInfo()
      .then((info) => {
        if (!cancelled) setState({ status: "ready", info });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
