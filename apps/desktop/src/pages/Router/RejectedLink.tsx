import { useEffect } from "react";
import type { RejectedRequest } from "../../types/request";
import styles from "./RoutingForm.module.css";

interface Props {
  request: RejectedRequest;
  onDismiss: () => void;
}

/**
 * Shown for a link Browser Pick won't open (specification §5.8). It explains why
 * without showing the link, and lets the user move on to the next one.
 */
export default function RejectedLink({ request, onDismiss }: Props) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onDismiss]);

  return (
    <div className={styles.form}>
      <header className={styles.header}>
        <h1 className={styles.rejectedTitle}>This link can't be opened</h1>
        {request.pending > 1 && (
          <p className={styles.pending}>
            {request.pending - 1} more {request.pending === 2 ? "link" : "links"} waiting
          </p>
        )}
      </header>
      <div className={styles.body}>
        <p role="alert" className={styles.empty}>
          {request.message}
        </p>
      </div>
      <footer className={styles.footer}>
        <span />
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onDismiss} autoFocus>
            Dismiss
          </button>
        </div>
      </footer>
    </div>
  );
}
