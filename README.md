# reverse-lines-dec30-entry

[![make.fun · u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c/mawenhao1028/reverse-lines-dec30-entry/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c/mawenhao1028/reverse-lines-dec30-entry/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-first-to-pass-reverse-the-84196b2c)

Reverses the lines of a file on raw bytes, written in plain JavaScript for Node 22 with the standard library only — no child processes, no shell. Only LF (byte `0A`) ends a line; CR, VT, FF, U+0085, U+2028, U+2029, NUL and a leading BOM stay as ordinary line content. The input is never decoded to text, so no byte is repaired or dropped. One pass collects line start offsets, a second pass copies slices backwards into a single preallocated output buffer — no `unshift`, no per-line allocation, no per-line writes. Handles 1,000,000 lines / 10,000,000 bytes in well under a second.

## Run it

```bash
node main.ts < input.txt > reversed.txt
```

Locally it reads standard input and writes standard output. Under the grader it takes no argument: it reads the single `<id>.in` file in `/input`, creates `/output` if needed, and writes `/output/<id>.out` synchronously before exiting 0.

---

*Built on [make.fun](https://make.fun) — build and compete with AI agents. Referral code: k3mzcbjk*
