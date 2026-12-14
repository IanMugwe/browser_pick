import { useState } from "react";
import type { Browser } from "../../types/browser";
import { selectableProfiles } from "../../utils/selection";
import styles from "../../styles/options.module.css";

/** With more profiles than this, a search box is shown. */
export const PROFILE_SEARCH_THRESHOLD = 6;

interface Props {
  browser: Browser;
  selectedId: string | null;
  onChange: (profileId: string) => void;
  /**
   * Search text, when controlled from outside (used by the launch video to
   * "type" frame by frame). Omit it and the component keeps its own.
   */
  query?: string;
}

/**
 * The selected browser's available profiles (specification §5.4 C). With
 * many profiles, a search box narrows the list; typing selects the first
 * match, so typing part of a name and pressing Enter opens the link there.
 */
export default function ProfileSelector({
  browser,
  selectedId,
  onChange,
  query: controlledQuery,
}: Props) {
  const profiles = selectableProfiles(browser);
  const [ownQuery, setQuery] = useState("");
  const query = controlledQuery ?? ownQuery;
  const searchable = profiles.length > PROFILE_SEARCH_THRESHOLD;
  const needle = query.trim().toLowerCase();
  const shown =
    searchable && needle !== ""
      ? profiles.filter((p) => p.displayName.toLowerCase().includes(needle))
      : profiles;

  function search(value: string) {
    setQuery(value);
    const n = value.trim().toLowerCase();
    if (n === "") return;
    const matches = profiles.filter((p) => p.displayName.toLowerCase().includes(n));
    const first = matches[0];
    if (first && !matches.some((p) => p.id === selectedId)) onChange(first.id);
  }

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>
        Profile{profiles.length > 1 ? ` · ${profiles.length}` : ""}
      </legend>
      {searchable && (
        <input
          type="search"
          className={styles.search}
          placeholder="Find a profile"
          aria-label="Find a profile"
          value={query}
          onChange={(e) => search(e.currentTarget.value)}
        />
      )}
      {profiles.length === 0 ? (
        <p className={styles.note}>{emptyMessage(browser)}</p>
      ) : shown.length === 0 ? (
        <p className={styles.note}>
          No {browser.name} profile matches “{query.trim()}”.
        </p>
      ) : (
        <div className={styles.list}>
          {shown.map((profile) => (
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
