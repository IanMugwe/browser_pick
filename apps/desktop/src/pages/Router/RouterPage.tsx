import { useEffect, useState } from "react";
import { useBrowsers, type BrowsersState } from "../../hooks/useBrowsers";
import { useDefaultBrowser } from "../../hooks/useDefaultBrowser";
import { usePendingRequest } from "../../hooks/usePendingRequest";
import { getAppInfo } from "../../services/tauri";
import type { AppInfo } from "../../types/app";
import RejectedLink from "./RejectedLink";
import RoutingForm from "./RoutingForm";
import styles from "./RouterPage.module.css";

/**
 * The main window: the selection form while a link is waiting, otherwise a
 * status screen.
 */
export default function RouterPage() {
  const { request, preview, finish } = usePendingRequest();
  const browsers = useBrowsers();
  const [notice, setNotice] = useState<string | null>(null);

  if (request?.kind === "rejected") {
    return <RejectedLink request={request} onDismiss={() => finish(request.id)} />;
  }

  if (request?.kind === "link" && browsers.status === "ready") {
    return (
      <>
        {preview && (
          <p className={styles.previewBanner} role="note">
            Development preview with a sample link
          </p>
        )}
        <RoutingForm
          key={request.id}
          url={request.url}
          pending={request.pending}
          browsers={browsers.browsers}
          onOpen={() => {
            // Launching browsers arrives in Phase 5 (README §14).
            setNotice("Opening links isn't available yet, so the last link was not opened.");
            finish(request.id);
          }}
          onCancel={() => {
            setNotice(null);
            finish(request.id);
          }}
        />
      </>
    );
  }

  return <StatusScreen notice={notice} browsers={browsers} waiting={request !== null} />;
}

function StatusScreen({
  notice,
  browsers,
  waiting,
}: {
  notice: string | null;
  browsers: BrowsersState;
  waiting: boolean;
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
      {waiting && browsers.status === "loading" && (
        <p className={styles.notice} role="status">
          Looking for browsers…
        </p>
      )}
      {browsers.status === "error" && (
        <p className={styles.notice} role="alert">
          Browser Pick couldn't look for browsers: {browsers.message}.
        </p>
      )}

      <DefaultBrowserPanel />
    </main>
  );
}

function DefaultBrowserPanel() {
  const { state, makeDefault } = useDefaultBrowser();

  if (state.status === "loading") {
    return (
      <section className={styles.notice} aria-label="Default browser">
        <p>Checking the default browser…</p>
      </section>
    );
  }

  const { value, busy, error } = state;
  return (
    <section className={styles.notice} aria-label="Default browser">
      {value.isDefault ? (
        <>
          <p className={styles.strong}>Browser Pick is your default browser.</p>
          <p>
            Links from other apps come here. Opening them in the browser you choose isn't available
            yet, so those links won't open until it is.
          </p>
          <p>
            To switch back, choose another browser in System Settings › Desktop &amp; Dock › Default
            web browser.
          </p>
        </>
      ) : (
        <>
          <p className={styles.strong}>Browser Pick isn't your default browser.</p>
          <p>Links from other apps open in your current default browser.</p>
          {value.canBecomeDefault ? (
            <>
              <p>
                Opening links in the browser you choose isn't available yet. If you make Browser
                Pick the default now, links from other apps won't open until it is.
              </p>
              <button type="button" className={styles.button} onClick={makeDefault} disabled={busy}>
                {busy ? "Waiting for macOS…" : "Make Browser Pick the Default Browser"}
              </button>
            </>
          ) : (
            <p>
              Browser Pick can become the default browser only when it runs as an installed app, not
              in development mode.
            </p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </section>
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
