import { createElement, memo, type ReactNode } from "react";

import { QspPortraitHeading } from "@/components/qsp-image-preview";
import type { QspInlineImage } from "@/hooks/use-qsp-scene-view";
import { genericCompatibility, type QspCompatibility } from "@/lib/qsp-compatibility";
import { imageLabel, isQspImageChoice } from "@/lib/qsp-image-model";
import { normalizeQspText, parseQspMarkup } from "@/lib/qsp-markup";
import type { QspPalette } from "@/lib/qsp-palette";
import type { ResourcePaths } from "@/lib/qsp-resources";
import { readQspVideoSources } from "@/lib/qsp-video-sources";

import { QspImage, imageChoiceLabel } from "./qsp-image";
import { QspLink } from "./qsp-link";
import { tags, discardedTags, qspPresentation } from "./qsp-presentation";
import { renderShoppingPage } from "./qsp-shopping-cart";
import { renderQspStatusHeading } from "./qsp-status-heading";
import { qspStyle } from "./qsp-style";
import { renderStatusTable, renderStoryTable } from "./qsp-table";
import { QspVideo } from "./qsp-video";

const tableStructure = new Set([
  "caption",
  "col",
  "colgroup",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
]);

function hasRenderableContent(
  node: Node,
  resolveResource: (path: string) => string | undefined,
): boolean {
  if (node.nodeType === Node.TEXT_NODE) return Boolean(node.textContent?.trim());
  if (!(node instanceof Element)) return false;
  const tag = node.tagName.toLowerCase();
  if (discardedTags.has(tag)) return false;
  if (tag === "video") return true;
  if (tag === "img")
    return Boolean(node.closest("a[href]") || resolveResource(node.getAttribute("src") ?? ""));
  if ((tag === "td" || tag === "th") && !node.childElementCount) return true;
  if (tag === "br" || tag === "hr") return false;
  return Array.from(node.childNodes).some((child) => hasRenderableContent(child, resolveResource));
}

export const QspMarkup = memo(function QspMarkup({
  html,
  enabled,
  execute,
  resolveResource,
  status = false,
  palette,
  compatibility = genericCompatibility,
  inlineImage,
}: {
  html: string;
  enabled: boolean;
  execute: (code: string) => void;
  resolveResource: (path: string) => string | undefined;
  /** Changing folders invalidates the rendered media even when its markup is unchanged. */
  resourcePaths?: ResourcePaths;
  status?: boolean;
  palette?: QspPalette;
  compatibility?: QspCompatibility;
  inlineImage?: QspInlineImage;
}) {
  if (!enabled) return <>{normalizeQspText(html)}</>;

  const body = inlineImage?.heading.ownerDocument.body ?? parseQspMarkup(html).body;
  const colorPreviews = palette && !status ? compatibility.findColorPreviews?.(body) : undefined;

  function renderNode(
    node: Node,
    key: number,
    originalLayout = false,
    portrait?: QspInlineImage,
    preserveColors = false,
  ): ReactNode {
    if (node.nodeType === Node.TEXT_NODE) {
      const content = normalizeQspText(node.textContent ?? "");
      // Keep QSP line breaks around inline links, including whitespace-only fragments.
      // Table structure cannot contain text nodes; its indentation is not story text.
      if (
        !content.trim() &&
        node.parentElement?.matches("table, thead, tbody, tfoot, tr, colgroup")
      )
        return null;
      return content;
    }
    if (!(node instanceof Element)) return null;

    const tag = node.tagName.toLowerCase();
    if (discardedTags.has(tag)) return null;
    const authoredColors = preserveColors || colorPreviews?.has(node);
    const nodePalette = authoredColors ? undefined : palette;
    if (!originalLayout && node instanceof HTMLTableElement && !node.caption && !node.tFoot) {
      const table = status
        ? renderStatusTable(node, key, execute, resolveResource, (child, index) =>
            renderNode(child, index, true),
          )
        : renderStoryTable(
            node,
            key,
            execute,
            compatibility,
            (child, index) => renderNode(child, index, false, undefined, authoredColors),
            portrait,
          );
      if (table) return table;
    }
    if (status && tag === "a") {
      const heading = renderQspStatusHeading(node, key, compatibility, execute);
      if (heading) return heading;
    }
    if (
      status &&
      !originalLayout &&
      tag !== "br" &&
      tag !== "hr" &&
      !tableStructure.has(tag) &&
      !hasRenderableContent(node, resolveResource)
    )
      return null;
    const children = Array.from(node.childNodes, (child, index) =>
      renderNode(child, index, originalLayout, portrait, authoredColors),
    );
    if (!tags.has(tag)) return createElement("span", { key }, ...children);

    if (tag === "img") {
      const src = resolveResource(node.getAttribute("src") ?? "");
      if (!src) {
        const link = node.closest("a[href]");
        if (!link) return null;
        return link.textContent.trim() ? node.getAttribute("alt") : imageLabel(node);
      }
      return (
        <QspImage
          key={key}
          node={node}
          src={src}
          palette={nodePalette}
          choice={!status && isQspImageChoice(node.closest("a"), compatibility)}
        />
      );
    }

    if (tag === "video") {
      const files = readQspVideoSources(node);
      const resolved = files.flatMap(({ path, type, media }) => {
        const src = resolveResource(path);
        return src ? [{ src, type, media }] : [];
      });
      const direct = node.hasAttribute("src");
      const path = files
        .map((file) => file.path)
        .filter(Boolean)
        .join(", ");
      return createElement(QspVideo, {
        key: JSON.stringify([key, path, resolved]),
        src: direct ? resolved[0]?.src : undefined,
        sources: direct ? [] : resolved,
        path,
        autoplay: node.hasAttribute("autoplay"),
        muted: node.hasAttribute("muted"),
        loop: node.hasAttribute("loop"),
      });
    }

    if (tag === "a") {
      const imageChoice = !status && isQspImageChoice(node, compatibility);
      return (
        <QspLink
          style={qspStyle(node, nodePalette)}
          title={node.getAttribute("title") || undefined}
          imageChoice={imageChoice}
          label={imageChoice ? imageChoiceLabel(node) : undefined}
          key={key}
          href={node.getAttribute("href") ?? ""}
          execute={execute}
        >
          {children}
        </QspLink>
      );
    }

    if (originalLayout && ["table", "tbody", "tr", "td", "th"].includes(tag))
      return createElement(
        tag,
        { ...qspPresentation(node, nodePalette), key, className: undefined },
        ...children,
      );

    if (tag === "table") {
      return createElement(
        "div",
        { key, className: "my-4 max-w-full overflow-x-auto rounded-lg border border-border" },
        createElement("table", qspPresentation(node, nodePalette), ...children),
      );
    }

    const props = { key, ...qspPresentation(node, nodePalette) };
    if (node === portrait?.heading)
      return createElement(
        tag,
        props,
        <QspPortraitHeading src={portrait.src}>{children}</QspPortraitHeading>,
      );
    return createElement(
      ["left", "right", "centre"].includes(tag) ? "div" : tag,
      props,
      ...children,
    );
  }

  const render = (node: Node, index: number) => renderNode(node, index, false, inlineImage);
  if (status) return <>{Array.from(body.childNodes, render)}</>;
  const shop =
    compatibility.readCart && renderShoppingPage(body, compatibility.readCart, execute, render);
  return <>{shop ?? Array.from(body.childNodes, render)}</>;
});
