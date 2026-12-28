const SECRET = /token|secret|password|authorization|cookie|email|name|message|note|key$/i;
type Fields = Record<string, unknown>;
export function redact(fields: Fields): Fields {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, SECRET.test(k) ? "[redacted]" : v]));
}
function write(level: string, event: string, fields: Fields = {}) {
  process.stdout.write(JSON.stringify({ time: new Date().toISOString(), level, event, ...redact(fields) }) + "\n");
}
export const log = {
  info: (event: string, f?: Fields) => write("info", event, f),
  warn: (event: string, f?: Fields) => write("warn", event, f),
  /** Only the error class and code are logged; messages can carry user data. */
  error: (event: string, err: unknown, f?: Fields) => {
    const e = err as { constructor?: { name?: string }; code?: string; stack?: string };
    const where = e?.stack?.split("\n").find((l) => l.trim().startsWith("at "))?.trim();
    write("error", event, { ...f, error: e?.constructor?.name, code: e?.code, where });
  },
};
