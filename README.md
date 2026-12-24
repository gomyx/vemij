# vemij

vemij is a Python utility that inspects locale identifiers for collate order issues and returns a precise exit code.

vemij - collate order for locale identifiers, in Python

## More docs

- [Usage](./USAGE.md)
- [Design](./DESIGN.md)

## Running it

```sh
python -m vemij sample.locale
```

From code:

```python
from main import run

code = run(["--fail-fast", "sample.locale"])
raise SystemExit(code)
```

Exit codes: 0 clean, 1 findings, 2 unreadable input.

## Motivation

The short version: sorting order depends on locale, not on code point order. Also, script subtags like zh-Hant matter more than region for Chinese.

## Getting it

```sh
pip install git+https://github.com/gomyx/vemij
```

Single file, standard library only. Works on Python 3.10 or newer.

## What it catches

- Fallback chains decide what a user sees when a translation is missing.
- BCP 47 tags use hyphens while POSIX locales use underscores.
- Number formatting swaps comma and period between locales.
- Plural rules vary: some languages have six plural forms.

## Flags

| Option | Effect |
|---|---|
| `--format ndjson` | one JSON object per finding |
| `--fail-fast` | stop at the first finding |
| `-` | read from stdin |
| `--silent` | suppress output; rely on the exit code |
| `--write` | save a repaired copy as <input>.fixed |

## Known gaps

Malformed locales are flagged, not repaired.

## Questions

**Is the ordering deterministic?**
Findings are ordered by position, then by rule name.

**How big can inputs be?**
Inputs are processed locale by locale, so size is bounded by disk, not memory.

**Does it work in pipelines?**
That is the main use. Check the exit code, or parse the ndjson.


## Helping out

If it mis-reports something, attach the input; that is all I need.

## Notes on locale identifiers

Sorting order depends on locale, not on code point order. Script subtags like zh-Hant matter more than region for Chinese. Fallback chains decide what a user sees when a translation is missing. BCP 47 tags use hyphens while POSIX locales use underscores. Number formatting swaps comma and period between locales. Plural rules vary: some languages have six plural forms.

## Sample output

```
vemij [pass] locale #1: sorting order depends on locale, not on code point order
vemij [pass] locale #2: script subtags like zh-Hant matter more than region for Chin
vemij [repair] locale #3: fallback chains decide what a user sees when a translation i
vemij [note] locale #4: BCP 47 tags use hyphens while POSIX locales use underscores
vemij [pass] locale #5: number formatting swaps comma and period between locales
vemij [repair] locale #6: plural rules vary: some languages have six plural forms
vemij [pass] locale #7: sorting order depends on locale, not on code point order
```

## Tests

Each rule has a fixture under tests/ and an expected report; the runner diffs them exactly. A fixed bug gets a new fixture.

## Choices made

Strict by default, with flags to loosen. Ambiguity is reported, never guessed. Flags only, no config file.

## History

- main: work in progress.
