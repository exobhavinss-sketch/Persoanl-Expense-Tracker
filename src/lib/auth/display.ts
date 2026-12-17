/**
 * Pure display helpers shared by server-rendered auth and app surfaces.
 * They never read tokens or secrets.
 */
export function getInitials(displayName: string, email: string): string {
  const source = displayName.trim() || email.trim();

  if (!source) {
    return "ME";
  }

  const parts = source.split(/\s+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  return source.slice(0, 2).toUpperCase();
}

export function getFirstName(name: string): string {
  const first = name.trim().split(/\s+/)[0] || "there";

  return first.charAt(0).toUpperCase() + first.slice(1);
}

export function formatProfileDate(value: string | null): string {
  if (!value) {
    return "Not available";
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return "Not available";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}
