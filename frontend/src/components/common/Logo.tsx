import styles from './Logo.module.css';

/** Marca de três círculos do FalaChemsex (decorativa). */
export function LogoMark({ variant = 'full' }: { variant?: 'full' | 'avatar' }) {
  return (
    <span aria-hidden="true" className={variant === 'avatar' ? styles.avatar : styles.mark}>
      <span className={styles.sky} />
      <span className={styles.violet} />
      {variant === 'full' && <span className={styles.sun} />}
    </span>
  );
}
