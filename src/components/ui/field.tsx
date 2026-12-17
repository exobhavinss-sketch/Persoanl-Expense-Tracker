import type { ReactNode } from "react";

type FieldProps = {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
};

export function Field({
  label,
  htmlFor,
  error,
  hint,
  action,
  children,
}: FieldProps) {
  const descriptionId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <label
          htmlFor={htmlFor}
          className="text-sm font-medium tracking-[-0.005em] text-foreground"
        >
          {label}
        </label>
        {action}
      </div>
      {children}
      {hint ? (
        <p id={descriptionId} className="text-xs leading-5 text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs leading-5 font-medium text-danger"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function getFieldDescriptionIds(options: {
  id: string;
  error?: string;
  hint?: string;
}): string | undefined {
  const ids = [
    options.error ? `${options.id}-error` : null,
    options.hint ? `${options.id}-hint` : null,
  ].filter(Boolean);

  return ids.length > 0 ? ids.join(" ") : undefined;
}
