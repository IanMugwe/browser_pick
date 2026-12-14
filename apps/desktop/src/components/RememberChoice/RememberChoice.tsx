import styles from "./RememberChoice.module.css";

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Opt-in control to reuse this browser and profile next time (README §5.4 D, §5.5). */
export default function RememberChoice({ checked, onChange }: Props) {
  return (
    <label className={styles.remember}>
      <input
        type="checkbox"
        name="remember"
        checked={checked}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
      Remember my choice
    </label>
  );
}
