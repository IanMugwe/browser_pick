import type { Browser } from "../../types/browser";
import { selectableProfiles } from "../../utils/selection";
import styles from "../../styles/options.module.css";

interface Props {
  browsers: Browser[];
  selectedId: string | null;
  onChange: (browserId: string) => void;
}

/** Installed browsers as a radio group (specification §5.4 B). */
export default function BrowserSelector({ browsers, selectedId, onChange }: Props) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Browser</legend>
      <div className={styles.list}>
        {browsers.map((browser) => (
          <label key={browser.id} className={styles.option}>
            <input
              type="radio"
              name="browser"
              value={browser.id}
              checked={browser.id === selectedId}
              onChange={() => onChange(browser.id)}
            />
            <span className={styles.text}>
              <span className={styles.title}>{browser.name}</span>
              <span className={styles.detail}>{describeProfiles(browser)}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function describeProfiles(browser: Browser): string {
  if (browser.profileSupport === "unsupported") return "Uses its current profile";
  if (browser.profileError) return "Profiles unavailable";
  const count = selectableProfiles(browser).length;
  if (count === 0) return "No profiles found";
  return count === 1 ? "1 profile" : `${count} profiles`;
}
