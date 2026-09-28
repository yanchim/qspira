import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

import mime from "mime";
import { combineRanges, parse as parseRange } from "range-parser";

export async function fileResponse(path: string, request: Request): Promise<Response> {
  const { size, mtime } = await stat(path);
  const modified = mtime.toUTCString();
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": mime.getType(path) || "application/octet-stream",
    "Content-Length": String(size),
    "Last-Modified": modified,
  });
  if (request.method === "HEAD") return new Response(null, { headers });

  const range = request.headers.get("Range");
  const ifRange = request.headers.get("If-Range");
  let start = 0;
  let end = size - 1;
  let status = 200;
  if (range && (!ifRange || ifRange === modified)) {
    const result = parseRange(size, range);
    // Bit 1 indicates malformed syntax. Bit 2 can coexist with usable ranges.
    if (result.type === "bytes" && !(result.code & 1)) {
      if (result.code === 2 && result.ranges.length === 0) {
        headers.set("Content-Range", `bytes */${size}`);
        headers.set("Content-Length", "0");
        return new Response(null, { status: 416, headers });
      }
      const ranges = combineRanges(result.ranges);
      if (ranges.length === 1) {
        ({ start, end } = ranges[0]);
        status = 206;
        headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
        headers.set("Content-Length", String(end - start + 1));
      }
    }
  }
  if (size === 0) return new Response(null, { headers });
  const stream = createReadStream(path, { start, end, signal: request.signal });
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status, headers });
}
