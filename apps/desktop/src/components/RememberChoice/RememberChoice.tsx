import styles from "./RememberChoice.module.css";

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

/** Opt-in control to reuse this browser and profile next time (specification §5.4 D, §5.5). */
export default function RememberChoice({ checked, onChange, disabled = false }: Props) {
  return (
    <label className={styles.remember}>
      <input
        type="checkbox"
        name="remember"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
      Remember my choice
    </label>
  );
}
