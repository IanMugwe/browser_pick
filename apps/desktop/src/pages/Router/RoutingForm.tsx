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
  onOpen: (selection: Selection) => void;
  onCancel: () => void;
}

/**
 * The browser-selection window for one link (README §5.4): where it goes,
 * which browser and profile to use, Remember My Choice, Open Link, Cancel.
 * Enter opens the link; Escape cancels.
 */
export default function RoutingForm({ url, pending, browsers, onOpen, onCancel }: Props) {
  const choices = selectableBrowsers(browsers);
  const [selection, setSelection] = useState<Selection | null>(() => initialSelection(browsers));
  const selectedBrowser = choices.find((b) => b.id === selection?.browserId);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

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
    if (selection) onOpen(selection);
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <header className={styles.header}>
        <RequestPreview url={url} />
        {pending > 1 && (
          <p className={styles.pending}>
            {pending - 1} more {pending === 2 ? "link" : "links"} waiting
          </p>
        )}
      </header>

      <div className={styles.body}>
        {choices.length === 0 ? (
          <p role="alert" className={styles.empty}>
            No supported browsers are installed. Browser Pick works with Google Chrome, Brave,
            Firefox and Safari.
          </p>
        ) : (
          <>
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
          </>
        )}
      </div>

      <footer className={styles.footer}>
        <RememberChoice
          checked={selection?.remember ?? false}
          onChange={(remember) => selection && setSelection({ ...selection, remember })}
        />
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className={styles.primary} disabled={!selection} autoFocus>
            Open Link
          </button>
        </div>
      </footer>
    </form>
  );
}
