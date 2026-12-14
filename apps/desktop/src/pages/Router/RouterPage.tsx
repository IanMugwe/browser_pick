import { useEffect, useState } from "react";
import { useBrowsers, type BrowsersState } from "../../hooks/useBrowsers";
import { useDefaultBrowser } from "../../hooks/useDefaultBrowser";
import { usePendingRequest } from "../../hooks/usePendingRequest";
import { useRouting } from "../../hooks/useRouting";
import { getAppInfo, openRequest } from "../../services/tauri";
import type { AppInfo } from "../../types/app";
import type { Browser } from "../../types/browser";
import { isAppError } from "../../types/error";
import type { LinkRequest } from "../../types/request";
import type { Selection } from "../../utils/selection";
import { sentence } from "../../utils/text";
import RejectedLink from "./RejectedLink";
import RoutingForm from "./RoutingForm";
import styles from "./RouterPage.module.css";

/**
 * The main window: the selection form while a link is waiting for the
 * user, otherwise a status screen.
 */
export default function RouterPage() {
  const { request, preview, finish, forget } = usePendingRequest();
  const browsers = useBrowsers();
  const routing = useRouting();
  const [notice, setNotice] = useState<string | null>(null);

  if (request?.kind === "rejected") {
    return <RejectedLink request={request} onDismiss={() => finish(request.id)} />;
  }

  const asking = request?.kind === "link" && (request.state === "ask" || !request.automatic);
  if (request?.kind === "link" && asking && browsers.status === "ready") {
    return (
      <>
        {preview && (
          <p className={styles.previewBanner} role="note">
            Development preview with a sample link
          </p>
        )}
        <LinkScreen
          key={request.id}
          request={request}
          browsers={browsers.browsers}
          onOpen={(selection) => {
            if (preview) {
              setNotice("This was a development preview, so the sample link was not opened.");
              finish(request.id);
              return Promise.resolve();
            }
            return openRequest(request.id, selection).then(() => {
              setNotice(null);
              forget(request.id);
              if (selection.remember) routing.refresh();
            });
          }}
          onGone={(message) => {
            setNotice(message);
            forget(request.id);
            routing.refresh();
          }}
          onCancel={() => {
            setNotice(null);
            finish(request.id);
          }}
        />
      </>
    );
  }

  const opening = request?.kind === "link" && !asking;
  return (
    <StatusScreen
      notice={notice}
      browsers={browsers}
      routing={routing}
      waiting={request !== null}
      opening={opening}
    />
  );
}

/**
 * One waiting link: the form, plus what happened on the last attempt to
 * open it. A failed launch keeps the link so the user can try again.
 */
function LinkScreen({
  request,
  browsers,
  onOpen,
  onGone,
  onCancel,
}: {
  request: LinkRequest;
  browsers: Browser[];
  onOpen: (selection: Selection) => Promise<void>;
  /** The link is no longer waiting; `message` says why, if worth saying. */
  onGone: (message: string | null) => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open(selection: Selection) {
    setBusy(true);
    setError(null);
    onOpen(selection).catch((err: unknown) => {
      setBusy(false);
      if (!isAppError(err)) {
        setError("Browser Pick couldn't open the link. Try again or choose another browser.");
      } else if (err.code === "choiceNotSaved") {
        onGone(sentence(err.message));
      } else if (err.code === "requestNotFound") {
        onGone(null);
      } else if (err.code === "launchFailed") {
        setError(`${sentence(err.message)} Try again or choose another browser.`);
      } else {
        setError(sentence(err.message));
      }
    });
  }

  return (
    <RoutingForm
      url={request.url}
      pending={request.pending}
      browsers={browsers}
      local={request.local}
      notice={request.notice}
      error={error}
      busy={busy || request.state === "opening"}
      onOpen={open}
      onCancel={onCancel}
    />
  );
}

function StatusScreen({
  notice,
  browsers,
  routing,
  waiting,
  opening,
}: {
  notice: string | null;
  browsers: BrowsersState;
  routing: ReturnType<typeof useRouting>;
  waiting: boolean;
  opening: boolean;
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
      {opening && (
        <p className={styles.notice} role="status">
          Opening a link with your remembered choice…
        </p>
      )}
      {waiting && !opening && browsers.status === "loading" && (
        <p className={styles.notice} role="status">
          Looking for browsers…
        </p>
      )}
      {browsers.status === "error" && (
        <p className={styles.notice} role="alert">
          Browser Pick couldn't look for browsers: {browsers.message}.
        </p>
      )}

      <RoutingPanel routing={routing} browsers={browsers} />
      <DefaultBrowserPanel />
    </main>
  );
}

/** How links are routed, with the way back to Ask Every Time (specification §5.5). */
function RoutingPanel({
  routing,
  browsers,
}: {
  routing: ReturnType<typeof useRouting>;
  browsers: BrowsersState;
}) {
  const { state, reset } = routing;
  if (state.status === "loading") return null;
  if (state.status === "error") {
    return (
      <section className={styles.notice} aria-label="Opening links">
        <p role="alert">Browser Pick couldn't read how links should open.</p>
      </section>
    );
  }

  const { routing: value, busy, error } = state;
  return (
    <section className={styles.notice} aria-label="Opening links">
      {value.remembered ? (
        <>
          <p className={styles.strong}>
            Links open in {describeChoice(value.remembered, browsers)} without asking.
          </p>
          <p>
            If that browser or profile can't be used, Browser Pick asks instead. To choose again,
            switch back to asking every time.
          </p>
          <button type="button" className={styles.button} onClick={reset} disabled={busy}>
            Ask Every Time
          </button>
        </>
      ) : (
        <>
          <p className={styles.strong}>Browser Pick asks where to open each link.</p>
          <p>To skip the question, tick “Remember my choice” when you open a link.</p>
        </>
      )}
      {value.problem && (
        <p role="alert">
          {sentence(value.problem)} Browser Pick will ask every time until you remember a choice
          again.
        </p>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {sentence(error)}
        </p>
      )}
    </section>
  );
}

function describeChoice(
  choice: { browserId: string; profileId: string | null },
  browsers: BrowsersState,
): string {
  if (browsers.status !== "ready") return "your remembered browser";
  const browser = browsers.browsers.find((b) => b.id === choice.browserId);
  if (!browser) return "your remembered browser";
  const profile = browser.profiles.find((p) => p.id === choice.profileId);
  return profile ? `${browser.name} (${profile.displayName})` : browser.name;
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
          <p>Links from other apps come here, and open in the browser you choose.</p>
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
