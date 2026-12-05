// A dataset on disk (test-project --sample-hz <n> --csv <dir>): the rows a run keeps are spooled to a file as they are
// taken, and the CSV is written from that file when the run ends, a line at a time. Memory stays the same however
// long the run: a multi-day run holds no more than a one-minute one. The columns are known only at the end (every tag
// the run published, every tag a fault touched: core/project/projectTest.ts DatasetSampler), which is why the rows wait
// in a spool and are not written as the final CSV straight away.

import { closeSync, openSync, readSync, renameSync, rmSync, writeSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

// how much text is gathered before it is written: few writes, little held
const WRITE_CHUNK_BYTES = 1 << 20
// how much of a spool is read at a time
const READ_CHUNK_BYTES = 1 << 20
// how much CSV text goes into one gzip member: large enough to compress as well as one stream would, near enough
const GZIP_MEMBER_BYTES = 4 << 20
const NEWLINE = 0x0a

/**
 * A writer of text to a file that gathers what it is handed and writes it in large pieces.
 * In: `path`, the file to create (replaced if it exists), and `encode`, applied to each piece before it is written
 * (gzipSync, say), or none. `chunkBytes`: how much to gather first. Out: { write(text), close() }; close writes what
 * is left and closes the file.
 * Example: const w = bufferedWriter('/tmp/x.txt'); w.write('a\n'); w.close()
 */
export function bufferedWriter(path, encode = null, chunkBytes = WRITE_CHUNK_BYTES) {
  const fd = openSync(path, 'w')
  let parts = []
  let size = 0
  const flush = () => {
    if (size === 0) return
    const buf = Buffer.from(parts.join(''), 'utf8')
    writeSync(fd, encode ? encode(buf) : buf)
    parts = []
    size = 0
  }
  return {
    write(text) {
      parts.push(text)
      size += text.length
      if (size >= chunkBytes) flush()
    },
    close() {
      flush()
      closeSync(fd)
    },
  }
}

/**
 * The lines of a file, read a piece at a time, without the newline that ends each.
 * In: the file's path. Out: an iterable of the lines (UTF-8), in order.
 * Example: for (const line of fileLines('/tmp/rows.jsonl')) JSON.parse(line)
 */
export function* fileLines(path) {
  const fd = openSync(path, 'r')
  try {
    const chunk = Buffer.alloc(READ_CHUNK_BYTES)
    let rest = Buffer.alloc(0)
    for (;;) {
      const n = readSync(fd, chunk, 0, chunk.length, null)
      if (n === 0) break
      let buf = rest.length > 0 ? Buffer.concat([rest, chunk.subarray(0, n)]) : chunk.subarray(0, n)
      let from = 0
      for (let at = buf.indexOf(NEWLINE, from); at >= 0; at = buf.indexOf(NEWLINE, from)) {
        yield buf.toString('utf8', from, at)
        from = at + 1
      }
      // a line cut by the end of the piece waits for the next one (copied: the piece's buffer is read into again)
      rest = Buffer.from(buf.subarray(from))
    }
    if (rest.length > 0) yield rest.toString('utf8')
  } finally {
    closeSync(fd)
  }
}

/**
 * A DatasetSpool (core/project/projectTest.ts) kept in a file, one JSON line a row.
 * In: the spool file's path (created now, replaced if it exists). Out: { add, rows, dispose }: `rows` may be read once,
 * after the last `add`; `dispose` removes the file, and is safe to call more than once.
 * Example: const spool = fileSpool('/tmp/out/.run.rows'); new DatasetSampler(1, 'all', [], spool)
 */
export function fileSpool(path) {
  const out = bufferedWriter(path)
  let open = true
  const close = () => {
    if (!open) return
    open = false
    out.close()
  }
  return {
    add(row) {
      out.write(JSON.stringify([row.t, row.tags, row.truth, row.tail]) + '\n')
    },
    *rows() {
      close()
      for (const line of fileLines(path)) {
        const [t, tags, truth, tail] = JSON.parse(line)
        yield { t, tags, truth, tail }
      }
    },
    dispose() {
      close()
      rmSync(path, { force: true })
    },
  }
}

/**
 * Write a sampler's dataset to `path` as CSV, or gzipped CSV, a piece at a time. The file appears whole or not at all:
 * it is written under `<path>.part` and renamed when done. A gzipped file is a series of gzip members, which gunzip,
 * zcat, Python's gzip and Node's zlib all read as one.
 * In: the sampler (its spool is read once), the path, and `{ gzip }`. Out: nothing.
 * Example: writeDatasetFile(sampler, '/tmp/out/normal-24h.csv.gz', { gzip: true })
 */
export function writeDatasetFile(sampler, path, { gzip = false } = {}) {
  const partial = `${path}.part`
  const out = gzip ? bufferedWriter(partial, (buf) => gzipSync(buf), GZIP_MEMBER_BYTES) : bufferedWriter(partial)
  try {
    sampler.writeCsv((text) => out.write(text))
    out.close()
    renameSync(partial, path)
  } catch (e) {
    rmSync(partial, { force: true })
    throw e
  }
}
