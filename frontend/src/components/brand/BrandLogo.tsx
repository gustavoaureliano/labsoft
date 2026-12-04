import styles from "./BrandLogo.module.css";

/* The AprovaAí wordmark (public/aprova-ai-logo.svg): rounded navy letters, the "o" drawn as a play button and an
   accent shaped like a pencil. It is sized by the font-size of its className, like a line of text. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- an SVG at its own size; next/image adds nothing here
    <img className={[styles.logo, className].filter(Boolean).join(" ")} src="/aprova-ai-logo.svg" alt="AprovaAí" width={185} height={44} />
  );
}
