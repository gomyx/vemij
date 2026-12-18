// vemij: unix stats
import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const VERSION = "0.3.7";

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.000Z$/, "Z");
const ZONES: Record<string, number> = { UTC: 0, GMT: 0, Z: 0 };

export interface Result { status: "pass" | "note" | "repair"; note: string; fixed: string; unix: number | null }

/** Judge one timestamp: epoch number, ISO 8601 calendar, week or ordinal date, optionally with a zone. */
export function check(raw: string): Result {
  const s = raw.trim();
  const bad = (note: string): Result => ({ status: "note", note, fixed: s, unix: null });
  if (/^-?\d+$/.test(s)) {
    const d = s.replace("-", "").length;
    const div = d <= 11 ? 1 : d <= 13 ? 1000 : d <= 16 ? 1e6 : d <= 19 ? 1e9 : 0;
    if (!div || d === 12 || d === 14 || d === 15 || d === 17 || d === 18) return bad(`${d}-digit epoch is neither seconds, milliseconds, microseconds nor nanoseconds`);
    const unix = Math.floor(Number(s) / div);
    const unit = ["seconds", "milliseconds", "microseconds", "nanoseconds"][[1, 1000, 1e6, 1e9].indexOf(div)];
    const note = `epoch in ${unit}: ${iso(unix * 1000)}`;
    return div === 1 ? { status: "pass", note, fixed: s, unix } : { status: "repair", note: `epoch timestamps can be seconds, milliseconds or microseconds; read as ${unit}, ${iso(unix * 1000)}`, fixed: String(unix), unix };
  }
  const m = /^(\d{4})(?:-(\d\d)-(\d\d)|-(\d{3})|-?W(\d\d)(?:-?(\d))?)(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?)?\s*(Z|[+-]\d\d:?\d\d|[A-Za-z]{2,5})?$/.exec(s);
  if (!m) return bad("not an epoch number or an ISO 8601 date");
  const [, y, mo, da, ord, wk, wd, hh = "0", mi = "0", ss = "0", zone] = m;
  let base: number;
  if (mo) base = Date.UTC(+y, +mo - 1, +da);
  else if (ord) base = Date.UTC(+y, 0, +ord);
  else {
    const jan4 = new Date(Date.UTC(+y, 0, 4));
    const mon = jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 864e5;
    base = mon + ((+wk - 1) * 7 + (+(wd ?? 1) - 1)) * 864e5;
  }
  let note = "";
  let status: Result["status"] = "pass";
  let secs = +ss;
  if (secs === 60) { note = "leap seconds exist in UTC but most systems ignore them; :60 is read as :59"; status = "note"; secs = 59; }
  let offset = 0;
  if (zone && /^[+-]/.test(zone)) offset = (zone[0] === "-" ? -1 : 1) * (+zone.slice(1, 3) * 60 + +zone.slice(-2));
  else if (zone && !(zone.toUpperCase() in ZONES)) return bad(`time zone abbreviation ${zone} is ambiguous across regions; use an offset like +01:00`);
  else if (!zone && m[7] !== undefined) { note = "no zone given, read as UTC"; status = "note"; }
  const ms = base + (+hh * 60 + +mi - offset) * 6e4 + secs * 1000;
  if (!mo && status === "pass") { status = "repair"; note = `ISO 8601 allows week dates and ordinal dates as well as calendar dates: ${s} is ${iso(base).slice(0, 10)}`; }
  const fixed = status === "repair" ? iso(ms) : s;
  return { status, note: note || `${iso(ms)}`, fixed, unix: Math.floor(ms / 1000) };
}

export function run(argv: string[]): number {
  let stdin = false, write = false, failFast = false, file = "";
  for (const a of argv) {
    if (a === "--write") write = true;
    else if (a === "--fail-fast") failFast = true;
    else if (a === "-") stdin = true;
    else if (a.startsWith("--")) { console.error(`vemij: unknown option ${a}`); return 2; }
    else file = a;
  }
  if (!stdin && !file) { console.error("usage: vemij FILE"); return 2; }
  let text: string;
  try { text = readFileSync(stdin ? 0 : file, "utf8"); }
  catch { console.error(`vemij: cannot read ${stdin ? "stdin" : file}`); return 2; }
  const rows = text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
  let found = 0;
  const unix: number[] = [], fixed: string[] = [];
  for (let n = 1; n <= rows.length; n++) {
    const r = check(rows[n - 1]);
    fixed.push(r.fixed);
    if (r.unix !== null) unix.push(r.unix);
    if (r.status !== "pass") found++;
    console.log(`vemij [${r.status}] timestamp #${n}: ${r.note}`);
    if (failFast && r.status !== "pass") break;
  }
  if (unix.length) {
    const lo = Math.min(...unix), hi = Math.max(...unix);
    console.log(`vemij [pass] unix stats: ${unix.length} timestamp${unix.length === 1 ? "" : "s"}, min ${lo}, max ${hi}, span ${((hi - lo) / 86400).toFixed(2)} days`);
  }
  if (write) {
    const out = fixed.join("\n") + "\n";
    if (stdin) process.stdout.write(out);
    else writeFileSync(`${file}.fixed`, out);
  }
  return found ? 1 : 0;
}

export function selfTest(): void {
  const eq = (a: unknown, b: unknown) => { if (a !== b) throw new Error(`${a} !== ${b}`); };
  eq(check("1700000000").unix, 1700000000);
  eq(check("1700000000123").fixed, "1700000000");
  eq(check("12345678901234").status, "note");
  eq(check("2024-01-02T03:04:05Z").unix, 1704164645);
  eq(check("2024-01-02T03:04:05+01:00").unix, 1704164645 - 3600);
  eq(check("2024-W01-1").fixed, "2024-01-01T00:00:00Z");
  eq(check("2024-060").fixed, "2024-02-29T00:00:00Z");
  eq(check("2024-01-02 10:00 CST").status, "note");
  eq(check("2024-01-02T10:00:00").note.startsWith("no zone"), true);
  eq(check("2016-12-31T23:59:60Z").status, "note");
  eq(check("tomorrow").status, "note");
  eq(run([]), 2);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) { selfTest(); console.log("self-test ok"); process.exit(0); }
  process.exitCode = run(args);
}
