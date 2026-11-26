import { Builder } from "@/components/Builder";
import { getProjectDetail } from "@/lib/db";
import type { ProjectDetail } from "@/lib/types";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const detail = await getProjectDetail(projectId);
  if (!detail) notFound();
  const plain = JSON.parse(JSON.stringify(detail)) as ProjectDetail;
  return <Builder detail={plain} />;
}
