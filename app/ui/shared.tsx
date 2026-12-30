import { useEffect, useRef } from "react";
import { X, Minus, Plus } from "lucide-react";
export async function api<T>(data?: unknown, desk = false): Promise<T> {
  const r = await fetch(
    "/api/market" + (desk ? "?desk=1" : ""),
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  const value = (await r.json().catch(() => {
    throw Error("Service unavailable. Refresh to check the latest changes.");
  })) as T & { error?: string };
  if (!r.ok) throw Error(value.error || "Service unavailable");
  return value;
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-label={title}
    >
      <article>
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </article>
    </dialog>
  );
}
export function Stepper({
  n,
  min,
  max,
  set,
  label = "quantity",
}: {
  n: number;
  min: number;
  max: number;
  set: (n: number) => void;
  label?: string;
}) {
  return (
    <div className="step quantity-step" aria-label={`${label}, ${n} kilograms`}>
      <button
        type="button"
        aria-label={n <= min ? `Remove ${label}; below the ${min} kg minimum` : `Decrease ${label} by 1 kg`}
        title={n <= min ? `Remove item (minimum is ${min} kg)` : "Decrease by 1 kg"}
        onClick={() => set(n <= min ? 0 : n - 1)}
      >
        <Minus size={17} />
      </button>
      {n} kg
      <button
        type="button"
        aria-label={`Increase ${label} by 1 kg`}
        disabled={n >= max}
        onClick={() => set(n + 1)}
      >
        <Plus size={17} />
      </button>
    </div>
  );
}
