type Level = "info" | "warn" | "error";
type Field = string | number | boolean | null;

export function log(level: Level, event: string, fields: Record<string, Field> = {}): void {
  const line = JSON.stringify({ time: new Date().toISOString(), level, event, ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}
