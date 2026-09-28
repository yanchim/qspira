import { useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { desktop } from "@/lib/desktop";
import { readQspExec } from "@/lib/qsp-markup";
import { externalUrl } from "@/shared/external-url";

const linkLayout =
  "inline h-auto min-h-0 p-0 align-baseline text-[length:inherit] whitespace-normal underline";

export function QspLink({
  href,
  execute,
  children,
  style,
  imageChoice = false,
  label,
  title,
}: {
  href: string;
  execute: (code: string) => void;
  children: ReactNode;
  style?: CSSProperties;
  imageChoice?: boolean;
  label?: string;
  title?: string;
}) {
  const [error, setError] = useState("");
  const code = readQspExec(href);
  const textLinkStyle = { color: "var(--link)", ...style };
  if (code !== undefined)
    return (
      <Button
        style={imageChoice ? style : textLinkStyle}
        variant={imageChoice ? "outline" : "link"}
        aria-label={label}
        title={title}
        data-qsp-image-choice={imageChoice || undefined}
        className={
          imageChoice
            ? "m-1 inline-flex h-32 w-24 max-w-full p-2 align-middle sm:h-40 sm:w-32 lg:h-44 lg:w-36"
            : linkLayout
        }
        type="button"
        onClick={() => execute(code)}
      >
        {children}
      </Button>
    );
  const url = externalUrl(href);
  if (!url)
    return (
      <span style={style} title={title}>
        {children}
      </span>
    );
  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (!desktop || (event.button !== 0 && event.button !== 1)) return;
    event.preventDefault();
    setError("");
    void desktop.openExternal(url!).catch(() => setError("Could not open this link."));
  }
  return (
    <>
      <a
        style={textLinkStyle}
        href={url}
        title={title}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: "link", className: linkLayout })}
        onClick={open}
        onAuxClick={open}
      >
        {children}
      </a>
      {error && (
        <span role="alert" className="ml-2 text-sm text-destructive">
          {error}
        </span>
      )}
    </>
  );
}
