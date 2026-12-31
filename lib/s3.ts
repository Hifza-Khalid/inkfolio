import "server-only";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION ?? "auto",
  forcePathStyle: true,
  // Required: prevents AWS SDK v3 from adding a checksum that breaks browser PUT uploads
  requestChecksumCalculation: "WHEN_REQUIRED" as const,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
  },
});

const Bucket = process.env.S3_BUCKET ?? "";

/** Generate a presigned URL for a browser PUT upload (expires 15 min) */
export async function getPresignedUploadUrl(
  key: string,
  contentType: string
): Promise<string> {
  return getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }),
    { expiresIn: 900 }
  );
}

/** Generate a presigned URL for a browser GET download (expires 1 hour) */
export async function getPresignedDownloadUrl(key: string): Promise<string> {
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket, Key: key }),
    { expiresIn: 3600 }
  );
}

/** Derive the public object key path for a notebook cover */
export function notebookCoverKey(userId: string, notebookId: string, ext: string) {
  return `covers/${userId}/${notebookId}.${ext}`;
}
