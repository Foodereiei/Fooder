"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  applyApproval,
  applyPlaceCorrection,
  parseApprovalAction,
  parsePlaceCorrection,
  unlockAdminSession,
} from "@/lib/admin-approval";

function textField(formData: FormData, name: string): string {
  const value = formData.get(name);
  if (typeof value !== "string") return "";
  return value.trim();
}

export async function unlockAdmin(formData: FormData): Promise<void> {
  const result = await unlockAdminSession(textField(formData, "password"));
  if (!result.ok) {
    redirect("/admin?error=password");
  }
  redirect("/admin");
}

export async function decideSubmission(formData: FormData): Promise<void> {
  const action = parseApprovalAction(formData.get("approvalAction"));
  if (!action) {
    redirect("/admin?error=action");
  }
  const result = await applyApproval(textField(formData, "id"), action);
  if (!result.ok) {
    redirect("/admin?error=action");
  }
  revalidatePath("/admin");
  revalidatePath("/");
  redirect("/admin");
}

export async function correctPlace(formData: FormData): Promise<void> {
  const correction = parsePlaceCorrection(formData);
  if (!correction) {
    redirect("/admin?error=place");
  }
  const result = await applyPlaceCorrection(correction);
  if (!result.ok) {
    redirect("/admin?error=place");
  }
  revalidatePath("/admin");
  revalidatePath("/form");
  redirect("/admin");
}
