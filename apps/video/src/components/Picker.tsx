import BrowserSelector from "../../../desktop/src/components/BrowserSelector/BrowserSelector";
import ProfileSelector from "../../../desktop/src/components/ProfileSelector/ProfileSelector";
import RememberChoice from "../../../desktop/src/components/RememberChoice/RememberChoice";
import RequestPreview from "../../../desktop/src/components/RequestPreview/RequestPreview";
import styles from "../../../desktop/src/pages/Router/RoutingForm.module.css";
import type { Browser } from "../../../desktop/src/types/browser";

const noop = () => {};

/**
 * The app's link picker, assembled from its real components and styles,
 * but with every value supplied by the video timeline instead of clicks.
 */
export function Picker({
  url,
  browsers,
  browserId,
  profileId,
  query,
  remember = false,
  pressing = false,
  opening = false,
}: {
  url: string;
  browsers: Browser[];
  browserId: string;
  profileId: string | null;
  query?: string;
  remember?: boolean;
  pressing?: boolean;
  opening?: boolean;
}) {
  const selected = browsers.find((b) => b.id === browserId);
  return (
    <form className={styles.form} style={{ height: "100%" }} onSubmit={(e) => e.preventDefault()}>
      <header className={styles.header}>
        <RequestPreview url={url} />
      </header>
      <div className={styles.body}>
        <fieldset className={styles.choices}>
          <BrowserSelector browsers={browsers} selectedId={browserId} onChange={noop} />
          {selected && (
            <ProfileSelector
              browser={selected}
              selectedId={profileId}
              onChange={noop}
              query={query}
            />
          )}
        </fieldset>
      </div>
      <footer className={styles.footer}>
        <RememberChoice checked={remember} onChange={noop} />
        <div className={styles.actions}>
          <button type="button" className={styles.secondary}>
            Cancel
          </button>
          <button
            type="button"
            className={styles.primary}
            style={{ transform: pressing ? "scale(0.94)" : undefined }}
          >
            {opening ? "Opening…" : "Open Link"}
          </button>
        </div>
      </footer>
    </form>
  );
}
