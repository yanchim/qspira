import { realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { net, protocol } from "electron";

import { resourcePathFromUrl } from "../src/shared/desktop";
import { fileResponse } from "./file-response";
import { isWithinDirectory, type QspFiles } from "./qsp-files";

protocol.registerSchemesAsPrivileged([
  { scheme: "qsp-app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
  {
    scheme: "qsp-resource",
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

function fetchFile(path: string, request: Request): Promise<Response> {
  return net.fetch(pathToFileURL(path).href, { method: request.method, headers: request.headers });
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
      return await fetchFile(path, request);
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
