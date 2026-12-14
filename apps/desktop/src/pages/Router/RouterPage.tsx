import { useEffect, useState } from "react";
import { getAppInfo } from "../../services/tauri";
import type { AppInfo } from "../../types/app";
import styles from "./RouterPage.module.css";

type InfoState = { status: "loading" } | { status: "ready"; info: AppInfo } | { status: "error" };

export default function RouterPage() {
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

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Browser Pick</h1>
        <p className={styles.version} aria-live="polite">
          {state.status === "loading" && "Connecting to backend…"}
          {state.status === "ready" && `Version ${state.info.version}`}
          {state.status === "error" && "Could not reach the application backend."}
        </p>
      </header>

      <section className={styles.notice} aria-label="Development status">
        <p>
          Link routing is not available yet. Browser discovery, the selection interface and URL
          handling will be added in upcoming development phases.
        </p>
      </section>
    </main>
  );
}
