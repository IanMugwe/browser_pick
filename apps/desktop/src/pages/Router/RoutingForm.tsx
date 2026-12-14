import { useEffect, useState, type FormEvent } from "react";
import BrowserSelector from "../../components/BrowserSelector/BrowserSelector";
import ProfileSelector from "../../components/ProfileSelector/ProfileSelector";
import RememberChoice from "../../components/RememberChoice/RememberChoice";
import RequestPreview from "../../components/RequestPreview/RequestPreview";
import type { Browser } from "../../types/browser";
import {
  defaultProfileId,
  initialSelection,
  selectableBrowsers,
  type Selection,
} from "../../utils/selection";
import styles from "./RoutingForm.module.css";

interface Props {
  url: string;
  /** Links waiting, including this one. */
  pending: number;
  browsers: Browser[];
  /** An address on this Mac, such as a sign-in callback. */
  local?: boolean;
  /** Shown above the choices, e.g. why the remembered choice wasn't used. */
  notice?: string | null;
  /** Why the last attempt to open the link failed. */
  error?: string | null;
  /** True while the link is being opened; the form can't be used. */
  busy?: boolean;
  onOpen: (selection: Selection) => void;
  onCancel: () => void;
}

/**
 * The browser-selection window for one link (specification §5.4): where it goes,
 * which browser and profile to use, Remember My Choice, Open Link, Cancel.
 * Enter opens the link; Escape cancels.
 */
export default function RoutingForm({
  url,
  pending,
  browsers,
  local = false,
  notice = null,
  error = null,
  busy = false,
  onOpen,
  onCancel,
}: Props) {
  const choices = selectableBrowsers(browsers);
  const [selection, setSelection] = useState<Selection | null>(() => initialSelection(browsers));
  const selectedBrowser = choices.find((b) => b.id === selection?.browserId);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel, busy]);

  function selectBrowser(browserId: string) {
    const browser = choices.find((b) => b.id === browserId);
    if (!browser) return;
    setSelection((s) => ({
      browserId,
      profileId: defaultProfileId(browser),
      remember: s?.remember ?? false,
    }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (selection && !busy) onOpen(selection);
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <header className={styles.header}>
        <RequestPreview url={url} />
        {local && (
          <p className={styles.local}>
            This address is on your Mac, often the last step of signing in to an app. Any browser
            can complete it.
          </p>
        )}
        {pending > 1 && (
          <p className={styles.pending}>
            {pending - 1} more {pending === 2 ? "link" : "links"} waiting
          </p>
        )}
      </header>

      <div className={styles.body}>
        {notice && (
          <p role="status" className={styles.notice}>
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        {choices.length === 0 ? (
          <p role="alert" className={styles.empty}>
            No supported browsers are installed. Browser Pick works with Google Chrome, Brave,
            Firefox and Safari.
          </p>
        ) : (
          <fieldset className={styles.choices} disabled={busy}>
            <BrowserSelector
              browsers={choices}
              selectedId={selection?.browserId ?? null}
              onChange={selectBrowser}
            />
            {selectedBrowser && selection && (
              <ProfileSelector
                browser={selectedBrowser}
                selectedId={selection.profileId}
                onChange={(profileId) => setSelection({ ...selection, profileId })}
              />
            )}
          </fieldset>
        )}
      </div>

      <footer className={styles.footer}>
        <RememberChoice
          checked={selection?.remember ?? false}
          disabled={busy}
          onChange={(remember) => selection && setSelection({ ...selection, remember })}
        />
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className={styles.primary} disabled={!selection || busy} autoFocus>
            {busy ? "Opening…" : "Open Link"}
          </button>
        </div>
      </footer>
    </form>
  );
}
