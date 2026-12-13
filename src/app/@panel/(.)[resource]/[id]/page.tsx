import { RecordView } from "@/components/record-view";
import { SidePanel } from "@/components/side-panel";
import { getResource } from "@/lib/resources";

export const dynamic = "force-dynamic";

// Clicking a record from inside the app intercepts /[resource]/[id] and shows
// it in a side panel over the current page, which stays where it was.
export default async function RecordPanel({
  params,
}: {
  params: Promise<{ resource: string; id: string }>;
}) {
  const { resource, id } = await params;
  const title = getResource(resource)?.singular ?? "Record";
  return (
    <SidePanel title={title}>
      <RecordView slug={resource} id={id} mode="panel" />
    </SidePanel>
  );
}
