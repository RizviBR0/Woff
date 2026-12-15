import styles from "./pro-badge.module.css";

export function ProBadge() {
  return (
    <span className={styles.badge}>
      <svg aria-hidden="true" width="14" height="17" viewBox="0 0 16 20">
        <path fill="#ff5100" d="M7 0c1 5-5 7-3 11-1-1-2-2-2-4C-2 15 3 20 8 20c7 0 10-8 5-14 0 3-1 4-2 4C13 6 10 2 7 0Z" />
        <path fill="#ffb328" d="M8 6c0 5-5 6-4 10a4.3 4.3 0 0 0 8.4-1.5C12 11 9 10 8 6Z" />
        <path fill="#fff2b7" d="M8 12c0 2-2 3-2 5a2 2 0 0 0 4 0c0-2-1-3-2-5Z" />
      </svg>
      Pro
    </span>
  );
}
