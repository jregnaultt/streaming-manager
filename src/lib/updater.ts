import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

export type AvailableUpdate = Update;

export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  return await check();
}

export async function downloadAndInstallUpdate(
  update: AvailableUpdate,
  onProgress?: (percent: number | null) => void
): Promise<void> {
  let totalBytes = 0;
  let downloadedBytes = 0;

  await update.downloadAndInstall((event) => {
    if (event.event === "Started") {
      totalBytes = event.data.contentLength ?? 0;
      downloadedBytes = 0;
      onProgress?.(0);
    } else if (event.event === "Progress") {
      downloadedBytes += event.data.chunkLength;
      if (totalBytes > 0) {
        onProgress?.(Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)));
      } else {
        onProgress?.(null);
      }
    } else if (event.event === "Finished") {
      onProgress?.(100);
    }
  });

  await relaunch();
}
