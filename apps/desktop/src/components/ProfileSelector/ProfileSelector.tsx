import type { Browser } from "../../types/browser";
import { selectableProfiles } from "../../utils/selection";
import styles from "../../styles/options.module.css";

interface Props {
  browser: Browser;
  selectedId: string | null;
  onChange: (profileId: string) => void;
}

/** The selected browser's available profiles (specification §5.4 C). */
export default function ProfileSelector({ browser, selectedId, onChange }: Props) {
  const profiles = selectableProfiles(browser);

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Profile</legend>
      {profiles.length > 0 ? (
        <div className={styles.list}>
          {profiles.map((profile) => (
            <label key={profile.id} className={styles.option}>
              <input
                type="radio"
                name="profile"
                value={profile.id}
                checked={profile.id === selectedId}
                onChange={() => onChange(profile.id)}
              />
              <span className={styles.text}>
                <span className={styles.title}>{profile.displayName}</span>
              </span>
            </label>
          ))}
        </div>
      ) : (
        <p className={styles.note}>{emptyMessage(browser)}</p>
      )}
    </fieldset>
  );
}

function emptyMessage(browser: Browser): string {
  if (browser.profileSupport === "unsupported") {
    return `${browser.name} doesn't let other apps choose a profile. The link opens in ${browser.name}'s current profile.`;
  }
  if (browser.profileError) {
    return `Browser Pick couldn't read ${browser.name}'s profiles (${browser.profileError}). The link opens in ${browser.name}'s default profile.`;
  }
  return `No ${browser.name} profiles were found. The link opens in ${browser.name}'s default profile.`;
}
