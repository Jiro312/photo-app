/**
 * Supabase Storage → Cloudflare R2 一括移行スクリプト
 *
 * 実行方法:
 *   npx tsx scripts/migrate-to-r2.ts
 *
 * 事前に .env.local の R2_* 変数を本番の値に設定しておくこと。
 */

import { createClient } from "@supabase/supabase-js";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import * as dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

const r2 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT!,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = process.env.R2_BUCKET_NAME!;
const PUBLIC_URL = process.env.NEXT_PUBLIC_R2_PUBLIC_URL!;

async function migrate() {
  console.log("📦 Supabase から写真一覧を取得中...");

  const { data: photos, error } = await supabase
    .from("photos")
    .select("id, storage_path, cdn_url")
    .not("storage_path", "is", null);

  if (error) throw new Error(`DB取得エラー: ${error.message}`);
  if (!photos || photos.length === 0) {
    console.log("移行する写真がありません。");
    return;
  }

  console.log(`${photos.length} 枚を移行します。\n`);

  let success = 0;
  let skipped = 0;
  let failed = 0;

  for (const photo of photos) {
    const storagePath = photo.storage_path as string;
    const r2Key = `photos/${storagePath}`;
    const expectedR2Url = `${PUBLIC_URL}/${r2Key}`;

    // すでにR2のURLなら skip
    if ((photo.cdn_url as string | null)?.startsWith(PUBLIC_URL)) {
      console.log(`  ⏭  skip: ${storagePath}`);
      skipped++;
      continue;
    }

    try {
      // Supabase Storage からダウンロード
      const { data: blob, error: dlError } = await supabase.storage
        .from("photos")
        .download(storagePath);
      if (dlError || !blob) throw new Error(dlError?.message ?? "ダウンロード失敗");

      const bytes = await blob.arrayBuffer();
      const contentType = blob.type || "image/webp";

      // R2 にアップロード
      await r2.send(
        new PutObjectCommand({
          Bucket: BUCKET,
          Key: r2Key,
          Body: Buffer.from(bytes),
          ContentType: contentType,
        }),
      );

      // DB の cdn_url を更新
      const { error: updateError } = await supabase
        .from("photos")
        .update({ cdn_url: expectedR2Url })
        .eq("id", photo.id);
      if (updateError) throw new Error(`DB更新エラー: ${updateError.message}`);

      console.log(`  ✅ ${storagePath}`);
      success++;
    } catch (e) {
      console.error(`  ❌ ${storagePath}: ${e instanceof Error ? e.message : String(e)}`);
      failed++;
    }
  }

  console.log(`\n写真完了: ✅ ${success}枚成功 / ⏭  ${skipped}枚スキップ / ❌ ${failed}枚失敗`);
  if (failed > 0) console.log("❌ のファイルは再度スクリプトを実行すると再試行されます。");

  // ── アバター移行 ──────────────────────────────────────────
  console.log("\n👤 アバター移行中...");

  const { data: profiles, error: profileError } = await supabase
    .from("profiles")
    .select("id, clerk_user_id, avatar_url")
    .not("avatar_url", "is", null);

  if (profileError) throw new Error(`プロフィール取得エラー: ${profileError.message}`);

  let avSuccess = 0;
  let avSkipped = 0;
  let avFailed = 0;

  for (const profile of profiles ?? []) {
    const avatarUrl = profile.avatar_url as string;

    // すでにR2のURLならスキップ
    if (avatarUrl.startsWith(PUBLIC_URL)) {
      console.log(`  ⏭  skip: ${profile.clerk_user_id}`);
      avSkipped++;
      continue;
    }

    // Supabase StorageのURLからパスを抽出
    // 例: https://xxx.supabase.co/storage/v1/object/public/avatars/userId/avatar.jpg
    const match = avatarUrl.match(/\/avatars\/(.+?)(\?|$)/);
    if (!match) {
      console.log(`  ⏭  skip (外部URL): ${avatarUrl}`);
      avSkipped++;
      continue;
    }

    const storagePath = match[1];
    const r2Key = `avatars/${storagePath}`;
    const expectedR2Url = `${PUBLIC_URL}/${r2Key}`;

    try {
      const { data: blob, error: dlError } = await supabase.storage
        .from("avatars")
        .download(storagePath);
      if (dlError || !blob) throw new Error(dlError?.message ?? "ダウンロード失敗");

      await r2.send(
        new PutObjectCommand({
          Bucket: BUCKET,
          Key: r2Key,
          Body: Buffer.from(await blob.arrayBuffer()),
          ContentType: blob.type || "image/jpeg",
        }),
      );

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: expectedR2Url })
        .eq("id", profile.id);
      if (updateError) throw new Error(`DB更新エラー: ${updateError.message}`);

      console.log(`  ✅ ${storagePath}`);
      avSuccess++;
    } catch (e) {
      console.error(`  ❌ ${storagePath}: ${e instanceof Error ? e.message : String(e)}`);
      avFailed++;
    }
  }

  console.log(`\nアバター完了: ✅ ${avSuccess}件成功 / ⏭  ${avSkipped}件スキップ / ❌ ${avFailed}件失敗`);
}

migrate().catch((e) => {
  console.error("致命的エラー:", e);
  process.exit(1);
});
