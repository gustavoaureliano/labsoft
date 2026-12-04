import Image from "next/image";
import styles from "./Avatar.module.css";

export function Avatar({ size = "small", image, name }: { size?: "small" | "large"; image?: string | null; name?: string }) {
  const initials = name?.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join("").toUpperCase() || "?";
  return <span className={`${styles.avatar} ${styles[size]}`} aria-hidden={name !== undefined || undefined}>
    {image
      ? <Image src={image} alt={name === undefined ? "Avatar do estudante" : ""} width={size === "large" ? 76 : 34} height={size === "large" ? 76 : 34} unoptimized />
      : name !== undefined ? <span className={styles.initials}>{initials}</span>
        : <span className={styles.referenceArt} role="img" aria-label="Avatar ilustrado do estudante" />}
  </span>;
}
