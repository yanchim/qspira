import { ImageOff, Info } from "lucide-react";
import { useMemo, type ComponentProps } from "react";

import { QspMarkup } from "@/components/qsp-markup/qsp-markup";
import { QspScrollArea } from "@/components/qsp-scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { parseQspMarkup } from "@/lib/qsp-markup";
import type { ResourcePaths } from "@/lib/qsp-resources";
import { workspacePanels } from "@/lib/qsp-workspace-model";

type Props = Omit<ComponentProps<typeof QspMarkup>, "inlineImage" | "resourcePaths" | "status"> & {
  resourcePaths: ResourcePaths;
};

export function QspStats({ disableScroll, ...props }: Props & { disableScroll?: boolean }) {
  return (
    <QspScrollArea
      className="min-h-0 lg:flex-1"
      description={props.html}
      data-qsp-hints=""
      disableScroll={disableScroll}
      label={`${workspacePanels.info} content`}
      viewportClassName="h-auto max-h-[35dvh] [overflow-anchor:none] lg:h-full lg:max-h-none"
    >
      <div className="px-4 pt-2 pb-4">
        <StatsContent {...props} />
      </div>
    </QspScrollArea>
  );
}

function StatsContent({ html, enabled, resourcePaths, ...markup }: Props) {
  const missingImages = useMemo(
    () =>
      enabled &&
      Boolean(html) &&
      parseQspMarkup(html).images.some((path) => !resourcePaths.has(path)),
    [enabled, html, resourcePaths],
  );

  if (!html) {
    return (
      <Empty className="min-h-32 p-3">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Info />
          </EmptyMedia>
          <EmptyDescription>No information yet.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      {missingImages && (
        <Alert className="mb-4">
          <ImageOff />
          <AlertTitle>Some images are hidden</AlertTitle>
          <AlertDescription>
            Select the matching resource folder to show game icons and illustrations.
          </AlertDescription>
        </Alert>
      )}
      <div className="text-sm leading-6 break-words whitespace-pre-line">
        <QspMarkup {...markup} html={html} enabled={enabled} resourcePaths={resourcePaths} status />
      </div>
    </>
  );
}
