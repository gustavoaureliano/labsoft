import Link from "next/link";
import { BrandLogo } from "./BrandLogo";
import styles from "./Logo.module.css";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link className={styles.logo} href={href} aria-label="Ir para a página inicial da AprovaAí">
      <BrandLogo className={styles.image} />
    </Link>
  );
}
