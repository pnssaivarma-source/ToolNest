export interface ModelUploadAsset {
  id: string;
  upstreamUrl: string;
  objectKey: string;
  contentType: string;
  expectedSha256: string;
}

export function resolveModelUploadManifest(opts?: {
  assetVersion?: string;
  filter?: string;
}): ModelUploadAsset[];

export function verifyTempFileSha256(
  filePath: string,
  expectedSha256: string | undefined | null,
  label: string,
): Promise<string>;

export function uploadVerifiedModels(params: {
  assets: ModelUploadAsset[];
  bucket?: string;
  endpointUrl?: string;
  dryRun?: boolean;
  fetchFn?: typeof fetch;
  uploadFn?: (
    tempFilePath: string,
    asset: ModelUploadAsset,
    target: { bucket: string; endpointUrl: string },
  ) => Promise<void> | void;
  tempParentDir?: string;
}): Promise<
  Array<{
    id: string;
    objectKey: string;
    sha256: string;
    bytes: number;
    uploaded: boolean;
  }>
>;
