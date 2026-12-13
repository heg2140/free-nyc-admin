import { RecordView } from "@/components/record-view";

export const dynamic = "force-dynamic";

// The full-page view of one record: opened directly, from a shared link or
// after a refresh. Clicking a record in a list opens it in the side panel
// instead (src/app/@panel).
export default async function ResourceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ resource: string; id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { resource, id } = await params;
  const { saved, error } = await searchParams;
  return <RecordView slug={resource} id={id} mode="page" saved={saved} actionError={error} />;
}
