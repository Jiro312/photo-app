import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getProfile, getMyPhotos } from "@/app/actions/profile";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = {
  title: "プロフィール",
  description: "プロフィールの編集と表示",
};

export default async function ProfilePage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const [profile, photos] = await Promise.all([getProfile(), getMyPhotos()]);

  return <ProfileForm profile={profile} photos={photos} />;
}
