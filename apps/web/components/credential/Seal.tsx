import { Icon } from "../ui/Icon";

/** Round verification seal: green check for verified, red cross for tampered or revoked. */
export function Seal({ ok, size = 72 }: { ok: boolean; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`relative flex shrink-0 items-center justify-center rounded-full text-white shadow-lift ring-4 ring-offset-2 ring-offset-surface ${ok ? "bg-ok ring-ok/30" : "bg-danger ring-danger/30"}`}
    >
      <Icon name={ok ? "check" : "x"} size={Math.round(size * 0.5)} strokeWidth={2.6} />
    </span>
  );
}
