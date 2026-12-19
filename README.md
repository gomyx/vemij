# vemij

vemij: point it at your dates and durations, get a list of unix stats findings, nothing more.

vemij - unix stats for dates and durations, in TypeScript


## Documentation

- [Usage guide](./USAGE.md): commands, flags and exit codes
- [Design notes](./DESIGN.md): scope and the decisions behind the output format
- [FAQ](./FAQ.md): common questions about unix stats
- [Changelog](./CHANGELOG.md): what changed in each release
- [Examples](./EXAMPLES.md): sample inputs and the reports they produce
- [Releases](https://github.com/gomyx/vemij/releases) and [wiki](https://github.com/gomyx/vemij/wiki)

## Motivation

Background. The IANA time zone database changes several times a year. On top of that, adding a month to January 31 has no single right answer.

vemij takes a list of timestamps in whatever shapes they arrive, converts each one to Unix time and ends with a few statistics: how many were read, the earliest, the latest and how many days they span. Along the way it points out the ones that cannot be read safely.

## Getting it

```sh
npm install github:gomyx/vemij
```

Single file, standard library only. Works on Node 20 or newer. From a checkout, run the TypeScript directly:

```sh
node --experimental-strip-types src/index.ts times.txt
```

Recent Node releases strip the types without the flag.

## Running it

```sh
npx vemij sample.time
```

The input has one timestamp per line. Blank lines and lines starting with `#` are skipped. Each remaining line is numbered from 1 and reported on its own. Take this `times.txt`:

```
1700000000
1700000000123
2024-01-02T03:04:05Z
2024-01-02T10:00:00
2024-W01-1
2024-060
2024-01-02 10:00 CST
2016-12-31T23:59:60Z
soon
12345678901234
```

```sh
npx vemij times.txt
```

```
vemij [pass] timestamp #1: epoch in seconds: 2023-11-14T22:13:20Z
vemij [repair] timestamp #2: epoch timestamps can be seconds, milliseconds or microseconds; read as milliseconds, 2023-11-14T22:13:20Z
vemij [pass] timestamp #3: 2024-01-02T03:04:05Z
vemij [note] timestamp #4: no zone given, read as UTC
vemij [repair] timestamp #5: ISO 8601 allows week dates and ordinal dates as well as calendar dates: 2024-W01-1 is 2024-01-01
vemij [repair] timestamp #6: ISO 8601 allows week dates and ordinal dates as well as calendar dates: 2024-060 is 2024-02-29
vemij [note] timestamp #7: time zone abbreviation CST is ambiguous across regions; use an offset like +01:00
vemij [note] timestamp #8: leap seconds exist in UTC but most systems ignore them; :60 is read as :59
vemij [note] timestamp #9: not an epoch number or an ISO 8601 date
vemij [note] timestamp #10: 14-digit epoch is neither seconds, milliseconds, microseconds nor nanoseconds
vemij [pass] unix stats: 7 timestamps, min 1483228799, max 1709164800, span 2615.00 days
```

Exit codes: 0 clean, 1 findings, 2 unreadable input. This run exits with 1.

The stats line counts only the timestamps that could be read. Its label is always `pass` and it does not count as a finding.

## What it catches

| Label | Input | Reading |
|---|---|---|
| `pass` | up to 11 digits | epoch seconds |
| `repair` | 13 digits | epoch milliseconds, rewritten to seconds by `--write` |
| `repair` | 16 digits | epoch microseconds, rewritten to seconds |
| `repair` | 19 digits | epoch nanoseconds, rewritten to seconds |
| `note` | 12, 14, 15, 17, 18 or more than 19 digits | no unit fits, reported only |
| `repair` | `2024-W01-1` or `2024-060` | week or ordinal date, rewritten as a calendar date in UTC |
| `note` | calendar date with a time but no zone | read as UTC |
| `note` | zone abbreviation such as `CST` | ambiguous, never guessed |
| `note` | seconds field `60` | a leap second, read as `:59` |
| `pass` | calendar date, `Z` or a numeric offset | converted to UTC |

The digit rules for the epoch rows are: 1 to 11 digits are seconds, 13 are milliseconds, 16 are microseconds and 19 are nanoseconds. Any other length fits no unit, so it is more likely a typo than a time and is only noted. A leading minus sign is allowed and is not counted.

Epoch seconds are not corrected for leap seconds, and the IANA time zone database is never consulted, since vemij only accepts numeric offsets.

## Flags

| Option | Effect |
|---|---|
| `--write` | save a repaired copy as <input>.fixed |
| `--fail-fast` | stop at the first finding |
| `-` | read from stdin |

### Writing a repaired copy

```sh
npx vemij --write times.txt
cat times.txt.fixed
```

```
1700000000
1700000000
2024-01-02T03:04:05Z
2024-01-02T10:00:00
2024-01-01T00:00:00Z
2024-02-29T00:00:00Z
2024-01-02 10:00 CST
2016-12-31T23:59:60Z
soon
12345678901234
```

Only `repair` lines change: milliseconds become seconds, and week and ordinal dates become `YYYY-MM-DDTHH:MM:SSZ`. Everything else, including every `note` line, is copied as it was, because vemij will not guess a zone or a unit. Comments and blank lines are not copied. The original is never modified. With `-` the corrected lines go to standard output after the report.

### Stopping early

`--fail-fast` stops at the first line that is not `pass`; the stats line then covers only the timestamps read so far:

```sh
npx vemij --fail-fast times.txt
```

```
vemij [pass] timestamp #1: epoch in seconds: 2023-11-14T22:13:20Z
vemij [repair] timestamp #2: epoch timestamps can be seconds, milliseconds or microseconds; read as milliseconds, 2023-11-14T22:13:20Z
vemij [pass] unix stats: 2 timestamps, min 1700000000, max 1700000000, span 0.00 days
```

## From code

```ts
import { run, check } from "./index";

process.exitCode = run(["--fail-fast", "sample.time"]);

const r = check("2024-W01-1");
console.log(r.status, r.fixed, r.unix);
```

`check(text)` returns the status, a note, the rewritten text and the Unix time in seconds, or `null` when the input cannot be read. `run(argv)` takes the options without the node and script names and returns the exit code.

## In pipelines

A single value can be piped in:

```sh
echo 1704164645 | npx vemij -
```

```
vemij [pass] timestamp #1: epoch in seconds: 2024-01-02T03:04:05Z
vemij [pass] unix stats: 1 timestamp, min 1704164645, max 1704164645, span 0.00 days
```

For a build step, `npx vemij events.txt > /dev/null || echo "timestamps need attention"` uses only the exit status.

## Questions

**How big can inputs be?**
The whole file is read into memory first, then checked one timestamp at a time.

**Why one file?**
So it can be vendored into a repo and reviewed in a few minutes.

**Will it modify my dates and durations?**
No. `--write` creates a separate file and leaves the original alone.

**Is the ordering deterministic?**
Findings follow the input order, so two runs over the same file print the same text.

## Known gaps

Malformed timestamps are flagged, not repaired. Durations such as `PT15M` are not read. Dates before the year 1000 or after 9999 are not recognised. Fractional seconds are accepted in dates but dropped from the Unix time, and negative epoch values are read the same way as positive ones.

## Troubleshooting

**`usage: vemij FILE`.** No input was named. Give a path or `-`.

**`cannot read`.** The path is missing or is a directory.

**Every epoch looks wrong.** Count the digits. Ten digits is seconds, thirteen is milliseconds and sixteen is microseconds.

## Helping out

Patches with a fixture are easy to merge.

## Notes on dates and durations

The IANA time zone database changes several times a year. Adding a month to January 31 has no single right answer. Leap seconds exist in UTC but most systems ignore them. Epoch timestamps can be seconds, milliseconds or microseconds. Time zone abbreviations like CST are ambiguous across regions. ISO 8601 allows week dates and ordinal dates as well as calendar dates.

## Tests

The file exports `selfTest()`, which runs with:

```sh
node --experimental-strip-types src/index.ts --self-test
```

It prints `self-test ok` and exits 0 on success.

## Choices made

Flags only, no config file. Findings go to stdout, diagnostics to stderr. Output is ordered and reproducible.

## History

- v0.1.0: initial tagged release.
