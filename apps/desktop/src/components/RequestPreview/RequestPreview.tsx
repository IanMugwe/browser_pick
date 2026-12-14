import { describeUrl } from "../../utils/url";
import styles from "./RequestPreview.module.css";

interface Props {
  url: string;
}

/** Shows where the link goes: its domain, plus host and path (specification §5.4 A). */
export default function RequestPreview({ url }: Props) {
  const display = describeUrl(url);

  return (
    <section className={styles.preview} aria-label="Link to open">
      <p className={styles.label}>Open link</p>
      {display.valid ? (
        <>
          <p className={styles.host}>{display.host}</p>
          <p className={styles.url}>
            {display.shortUrl}
            {display.hasHiddenParts && <span className={styles.hidden}> · details hidden</span>}
          </p>
        </>
      ) : (
        <p className={styles.host}>This link can't be shown</p>
      )}
    </section>
  );
}
