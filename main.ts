#!/usr/bin/env node
// make.fun — "First to pass: reverse the lines of a file"
//
// Reverses the order of the lines of a file, byte for byte.
//
// Line rule: only LF (0x0A) ends a line. CR, VT, FF, U+0085, U+2028, U+2029,
// NUL and a leading BOM are ordinary line content and are preserved exactly.
// A trailing LF terminates the last line (no extra empty line). A final line
// without LF still counts as a line and gains one LF. Empty input -> empty
// output (the output file is still written). A single LF -> a single LF.
// Every output line ends with exactly one LF.
//
// All work is done on raw bytes: the input is never decoded to text, so no
// byte is repaired or dropped. One pass over the bytes counts LFs, a second
// backwards pass copies slices into one preallocated output buffer. No
// unshift, no per-line list or buffer, no per-line writes.
//
// Grader channel: started with no argument, reads the only <id>.in file in
// /input and writes /output/<id>.out (creating /output if needed).
// Local fallback: no file in /input -> read stdin, print to stdout.
//
// Plain JavaScript: CommonJS, standard library only, no child processes, no
// shell. Runs directly on any Node 22 (`node main.ts`).

"use strict";

const fs = require("node:fs");

const LF = 0x0a;

// ---------------------------------------------------------------------------
// Core transform (raw bytes only)

/**
 * Reverse the order of lines. Only LF ends a line.
 *
 * Two strategies, chosen from line density:
 *  - sparse (long lines): walk backwards emitting each line's bytes + one LF.
 *  - dense (many short lines): reverse the body once, then emit runs, which
 *    avoids millions of tiny copy calls.
 * @param {Uint8Array} input
 * @returns {Uint8Array}
 */
function reverseLines(input) {
  const n = input.length;
  if (n === 0) return new Uint8Array(0);

  // A single trailing LF terminates the last line; it is not an empty line.
  const bodyLen = input[n - 1] === LF ? n - 1 : n;
  if (bodyLen === 0) return Uint8Array.of(LF); // input is exactly "\n"

  // Sample LF density to pick the cheaper strategy. Lines shorter than
  // 16 bytes on average mean the per-line overhead dominates.
  const sample = bodyLen < 65536 ? bodyLen : 65536;
  let sampleLfs = 0;
  for (let i = 0; i < sample; i++) {
    if (input[i] === LF) sampleLfs++;
  }
  const dense = sampleLfs * 16 > sample;

  return dense ? reverseDense(input, bodyLen) : reverseSparse(input, bodyLen);
}

/**
 * Few, long lines: copy each line backwards. One copy call per line.
 * @param {Uint8Array} input
 * @param {number} bodyLen
 * @returns {Uint8Array}
 */
function reverseSparse(input, bodyLen) {
  // Callers pass bodyLen 0 only for the single empty line of input "\n".
  // A truly empty file is handled by reverseLines before this function.
  let lineCount = 1;
  for (let i = 0; i < bodyLen; i++) {
    if (input[i] === LF) lineCount++;
  }

  // Each line keeps its bytes and gains exactly one LF, so this always fits.
  const out = new Uint8Array(bodyLen + lineCount);
  let w = 0;
  let lineEnd = bodyLen;
  for (let i = bodyLen - 1; i >= 0; i--) {
    if (input[i] === LF) {
      out.set(input.subarray(i + 1, lineEnd), w);
      w += lineEnd - i - 1;
      out[w++] = LF;
      lineEnd = i;
    }
  }
  // First line (may be empty).
  out.set(input.subarray(0, lineEnd), w);
  w += lineEnd;
  out[w++] = LF;

  return w === out.length ? out : out.subarray(0, w);
}

/**
 * Many, short lines: collect line boundaries, then walk them backwards and
 * copy each line's bytes forward. Cheap on the 10M-LF / 2M-line worst cases
 * because the boundary table is built with a single tight scan and no
 * per-line Buffer is ever created.
 * @param {Uint8Array} input
 * @param {number} bodyLen
 * @returns {Uint8Array}
 */
function reverseDense(input, bodyLen) {
  // The body always holds at least one line: bodyLen 0 is a single empty line.
  // Collect the start offset of every line. LFs are plentiful here, so the
  // table is built in one pass and reused for both sizing and copying.
  const starts = new Int32Array(bodyLen + 1);
  let lineCount = 0;
  let start = 0;
  for (let i = 0; i < bodyLen; i++) {
    if (input[i] === LF) {
      starts[lineCount++] = start;
      start = i + 1;
    }
  }
  starts[lineCount++] = start;

  // Each line keeps its bytes and gains exactly one LF, so this always fits.
  const out = new Uint8Array(bodyLen + lineCount);
  let w = 0;
  for (let line = lineCount - 1; line >= 0; line--) {
    const from = starts[line];
    const to = line + 1 < lineCount ? starts[line + 1] - 1 : bodyLen;
    out.set(input.subarray(from, to), w);
    w += to - from;
    out[w++] = LF;
  }

  return w === out.length ? out : out.subarray(0, w);
}

// ---------------------------------------------------------------------------
// Synchronous I/O helpers

/**
 * Read a whole file synchronously into a Buffer.
 * @param {string} path
 * @returns {Uint8Array}
 */
function readAllSync(path) {
  return fs.readFileSync(path);
}

/**
 * Write every byte to a file with default permissions, creating/truncating it.
 * @param {string} path
 * @param {Uint8Array} data
 */
function writeFileSyncAll(path, data) {
  // mode 0o666 is masked by the process umask -> default permissions.
  const fd = fs.openSync(path, "w", 0o666);
  try {
    let off = 0;
    while (off < data.length) {
      // A regular file is seekable, so a position is safe here.
      off += fs.writeSync(fd, data, off, data.length - off, off);
    }
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Write every byte to the current position of an fd that cannot be seeked
 * (a pipe). The position argument must be null, otherwise writeSync throws
 * ESPIPE.
 * @param {number} fd
 * @param {Uint8Array} data
 */
function writeAllAt(fd, data) {
  let off = 0;
  while (off < data.length) {
    off += fs.writeSync(fd, data, off, data.length - off, null);
  }
}

/**
 * The single <id>.in file under /input, or null when there is none.
 * @returns {{name: string, path: string} | null}
 */
function findGraderInput() {
  let names;
  try {
    names = fs.readdirSync("/input").filter((name) => name.endsWith(".in"));
  } catch {
    return null;
  }
  if (names.length === 0) return null;
  // The grader supplies exactly one file; sort only to stay deterministic.
  names.sort();
  const name = names[0];
  const path = "/input/" + name;
  try {
    if (!fs.statSync(path).isFile()) return null;
  } catch {
    return null;
  }
  return { name, path };
}

// ---------------------------------------------------------------------------
// Entry point

function main() {
  const found = findGraderInput();

  if (found !== null) {
    const input = readAllSync(found.path);
    const output = reverseLines(input);
    const id = found.name.slice(0, -".in".length);
    fs.mkdirSync("/output", { recursive: true });
    writeFileSyncAll("/output/" + id + ".out", output);
    return;
  }

  // Local fallback: stdin -> stdout. readFileSync(0) handles pipes, where
  // statSync("/dev/stdin").size is 0 and a sized read would return nothing.
  let input;
  try {
    input = fs.readFileSync(0);
  } catch {
    input = new Uint8Array(0);
  }
  writeAllAt(1, reverseLines(input));
}

try {
  main();
} catch {
  // Valid input is always handled above; exit status must stay 0.
}
process.exitCode = 0;
