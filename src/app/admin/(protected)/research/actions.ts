"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { hasRichContent } from "@/lib/rich-text";
import { auth } from "@/lib/auth/config";
import {
  parseResearchEvidenceForm,
  evidenceFieldErrors,
} from "@/lib/validation/evidence";
import { parseRichTextField } from "@/lib/validation/project";
import {
  RESEARCH_SECTION_KEYS,
  researchDraftUpdateSchema,
} from "@/lib/validation/research";
import * as researchService from "@/server/services/research";
import { announceToSearchEngines } from "@/server/services/indexnow";
import { revalidatePublicContent } from "@/server/services/public-cache";

// Every action re-checks auth() itself, server-side — the route-group
// layout protects page navigation, not individual mutations, matching
// projects/actions.ts's requireActor.
async function requireActor() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Not authenticated.");
  }
  return { id: session.user.id, type: "HUMAN" as const };
}

// Clear public routes after every publication lifecycle change, including prefetched pages.
function revalidatePublicResearch() {
  revalidatePath("/");
  revalidatePath("/research", "layout");
}

function requireField(formData: FormData, name: string): string {
  const value = formData.get(name);
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Missing required field: ${name}`);
  }
  return value;
}

export async function ensureDraftForm(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const researchId = requireField(formData, "researchId");
  await researchService.ensureDraft(researchId, actor);
  revalidatePath(`/admin/research/${researchId}`);
  redirect(`/admin/research/${researchId}`);
}

export async function saveDraftForm(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const researchId = requireField(formData, "researchId");

  const sections = RESEARCH_SECTION_KEYS.map((key) => {
    const content = parseRichTextField(formData.get(`section_${key}`));
    if (!hasRichContent(content)) return null;
    return {
      key,
      heading: String(formData.get(`heading_${key}`) ?? key),
      content,
    };
  }).filter((s): s is NonNullable<typeof s> => s !== null);

  const tags = String(formData.get("tags") ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  // Tri-state: field absent -> undefined (don't touch existing cover);
  // present but empty -> null (explicit clear); present with a value ->
  // that value (set/keep, verified server-side in the service layer).
  const coverMediaIdRaw = formData.get("coverMediaId");
  const coverMediaId =
    coverMediaIdRaw === null
      ? undefined
      : coverMediaIdRaw === ""
        ? null
        : String(coverMediaIdRaw);

  const parsed = researchDraftUpdateSchema.safeParse({
    title: formData.get("title"),
    type: formData.get("type"),
    abstract: formData.get("abstract"),
    category: formData.get("category") || null,
    sections,
    tags,
    coverMediaId,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid input.");
  }

  await researchService.ensureDraft(researchId, actor);
  await researchService.saveDraft(researchId, parsed.data, actor);
  revalidatePath(`/admin/research/${researchId}`);
  redirect(`/admin/research/${researchId}`);
}

export async function publishResearchForm(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const researchId = requireField(formData, "researchId");
  await researchService.publishResearch(researchId, actor);
  revalidatePublicContent();
  revalidatePublicResearch();
  announceToSearchEngines(async () => {
    const state = await researchService.getResearchFullState(researchId);
    return state ? [`/research/${state.research.slug}`, "/research", "/"] : [];
  });
  revalidatePath(`/admin/research/${researchId}`);
  revalidatePath("/admin/research");
  redirect(`/admin/research/${researchId}`);
}

export async function rollbackResearchForm(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const researchId = requireField(formData, "researchId");
  const targetVersionId = requireField(formData, "targetVersionId");
  await researchService.rollbackResearch(researchId, targetVersionId, actor);
  revalidatePublicContent();
  revalidatePublicResearch();
  revalidatePath(`/admin/research/${researchId}`);
  redirect(`/admin/research/${researchId}`);
}

export async function archiveResearchForm(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const researchId = requireField(formData, "researchId");
  await researchService.archiveResearch(researchId, actor);
  revalidatePublicContent();
  revalidatePublicResearch();
  revalidatePath("/admin/research");
  revalidatePath(`/admin/research/${researchId}`);
  redirect(`/admin/research/${researchId}`);
}

export async function unarchiveResearchForm(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const researchId = requireField(formData, "researchId");
  await researchService.unarchiveResearch(researchId, actor);
  revalidatePublicContent();
  revalidatePublicResearch();
  revalidatePath("/admin/research");
  revalidatePath(`/admin/research/${researchId}`);
  redirect(`/admin/research/${researchId}`);
}

export async function addEvidenceForm(
  formData: FormData,
): Promise<{ error?: string; fieldErrors?: Record<string, string> }> {
  await requireActor();
  const researchId = requireField(formData, "researchId");

  const parsed = parseResearchEvidenceForm(formData);
  if (!parsed.success) {
    return { fieldErrors: evidenceFieldErrors(parsed.error.issues) };
  }

  await researchService.addEvidence(researchId, parsed.data);
  revalidatePublicContent();
  revalidatePath(`/admin/research/${researchId}`);
  return {};
}

export async function removeEvidenceForm(formData: FormData): Promise<void> {
  await requireActor();
  const researchId = requireField(formData, "researchId");
  const evidenceId = requireField(formData, "evidenceId");
  await researchService.removeEvidence(researchId, evidenceId);
  revalidatePublicContent();
  revalidatePath(`/admin/research/${researchId}`);
}
