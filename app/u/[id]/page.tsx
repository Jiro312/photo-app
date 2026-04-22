import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicProfile } from "@/app/actions/profile";
import { getPickedPhotos } from "@/app/actions/pick";
import { PublicProfileClient } from "./public-profile-client";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const result = await getPublicProfile(id);
  if (!result) return { title: "ユーザーが見つかりません" };
  const name = result.profile.display_name ?? "ユーザー";
  return {
    title: `${name} のポートフォリオ`,
    description: result.profile.bio ?? `${name} が投稿した写真`,
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { id } = await params;
  const result = await getPublicProfile(id);
  if (!result) notFound();

  const pickedPhotos = await getPickedPhotos(result.profile.id);

  return <PublicProfileClient profile={result.profile} photos={result.photos} pickedPhotos={pickedPhotos} />;
}
