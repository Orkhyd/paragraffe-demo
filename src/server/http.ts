import type { ApiErrorResponse } from "../shared/types";

interface ByteRange {
  start: number;
  end: number;
}

export function errorResponse(status: number, body: ApiErrorResponse): Response {
  return Response.json(body, { status });
}

function parseRange(header: string, size: number): ByteRange | "unsatisfiable" | null {
  const match = header.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const length = Math.min(size, Number(match[2]));
    return length > 0 ? { start: size - length, end: size - 1 } : "unsatisfiable";
  }
  const start = Number(match[1]);
  if (match[2] && Number(match[2]) < start) return null;
  const end = match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start < size ? { start, end } : "unsatisfiable";
}

export async function serveAudio(recording: Blob, request: Request): Promise<Response> {
  const bytes = new Uint8Array(await recording.arrayBuffer());
  const headers = {
    "Content-Type": "audio/wav",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  const rangeHeader = request.headers.get("Range");
  const range = rangeHeader ? parseRange(rangeHeader, bytes.length) : null;
  if (range === "unsatisfiable") {
    return new Response(null, {
      status: 416,
      headers: { ...headers, "Content-Range": `bytes */${bytes.length}` },
    });
  }
  if (!range) {
    return new Response(bytes, { headers: { ...headers, "Content-Length": `${bytes.length}` } });
  }
  return new Response(bytes.slice(range.start, range.end + 1), {
    status: 206,
    headers: {
      ...headers,
      "Content-Length": `${range.end - range.start + 1}`,
      "Content-Range": `bytes ${range.start}-${range.end}/${bytes.length}`,
    },
  });
}
