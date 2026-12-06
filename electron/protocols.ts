import { realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { net, protocol } from "electron";

import { resourcePathFromUrl } from "../src/shared/desktop";
import { fileResponse } from "./file-response";
import { isWithinDirectory, type QspFiles } from "./qsp-files";

const appContentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: qsp-resource:",
  "media-src 'self' blob: qsp-resource:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
].join("; ");

protocol.registerSchemesAsPrivileged([
  { scheme: "qsp-app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
  {
    scheme: "qsp-resource",
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

async function fetchAppFile(path: string, request: Request): Promise<Response> {
  const response = await net.fetch(pathToFileURL(path).href, {
    method: request.method,
    headers: request.headers,
  });
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", appContentSecurityPolicy);
  return new Response(response.body, { status: response.status, headers });
}

export function registerProtocols(rendererDirectory: string, getFiles: () => QspFiles) {
  protocol.handle("qsp-app", async (request) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405 });
    }
    try {
      const url = new URL(request.url);
      if (url.host !== "app") return new Response(null, { status: 404 });
      const requested = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
      const path = await realpath(resolve(rendererDirectory, `.${requested}`));
      if (!isWithinDirectory(rendererDirectory, path)) return new Response(null, { status: 403 });
      return await fetchAppFile(path, request);
    } catch {
      return new Response(null, { status: 404 });
    }
  });

  protocol.handle("qsp-resource", async (request) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405 });
    }
    try {
      const path = await getFiles().resolveFile(resourcePathFromUrl(request.url));
      return await fileResponse(path, request);
    } catch {
      return new Response(null, { status: 403 });
    }
  });
}
