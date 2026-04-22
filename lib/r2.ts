import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

function createR2Client(): S3Client {
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const endpoint = process.env.R2_ENDPOINT;

  if (!accessKeyId || !secretAccessKey || !endpoint) {
    throw new Error(
      `R2 env vars missing: R2_ACCESS_KEY_ID=${!!accessKeyId}, R2_SECRET_ACCESS_KEY=${!!secretAccessKey}, R2_ENDPOINT=${!!endpoint}`,
    );
  }

  return new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId: accessKeyId.trim(),
      secretAccessKey: secretAccessKey.trim(),
    },
  });
}

const BUCKET = () => {
  const b = process.env.R2_BUCKET_NAME;
  if (!b) throw new Error("R2_BUCKET_NAME is not set");
  return b.trim();
};

const PUBLIC_URL = () => {
  const u = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  if (!u) throw new Error("NEXT_PUBLIC_R2_PUBLIC_URL is not set");
  return u.trim();
};

export async function uploadToR2(
  key: string,
  body: ArrayBuffer,
  contentType: string,
): Promise<string> {
  const client = createR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: BUCKET(),
      Key: key,
      Body: Buffer.from(body),
      ContentType: contentType,
    }),
  );
  return `${PUBLIC_URL()}/${key}`;
}

export async function deleteFromR2(key: string): Promise<void> {
  const client = createR2Client();
  await client.send(new DeleteObjectCommand({ Bucket: BUCKET(), Key: key }));
}
