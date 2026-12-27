import { apiDownload } from "../../lib/apiClient.js";
import {
  extractFilenameFromContentDisposition,
  isValidExportCsvModule,
  triggerBlobDownload,
} from "./exportHelpers.js";

export const exportApi = {
  async downloadJson() {
    const { blob, contentDisposition } = await apiDownload("/export/json", {
      method: "GET",
      withCredentials: true,
    });
    const filename = extractFilenameFromContentDisposition(
      contentDisposition,
      "softhour-export.json"
    );
    triggerBlobDownload({ blob, filename });
    return { filename, size: blob.size };
  },

  async downloadCsv(moduleName) {
    if (!isValidExportCsvModule(moduleName)) {
      throw new Error("Please select a valid module to export.");
    }
    const { blob, contentDisposition } = await apiDownload(
      `/export/csv?module=${encodeURIComponent(moduleName)}`,
      {
        method: "GET",
        withCredentials: true,
      }
    );
    const filename = extractFilenameFromContentDisposition(
      contentDisposition,
      `softhour-export-${moduleName}.csv`
    );
    triggerBlobDownload({ blob, filename });
    return { filename, size: blob.size };
  },

  async downloadZipBundle() {
    const { blob, contentDisposition } = await apiDownload("/export/bundle?format=zip", {
      method: "GET",
      withCredentials: true,
    });
    const filename = extractFilenameFromContentDisposition(
      contentDisposition,
      "softhour-export.zip"
    );
    triggerBlobDownload({ blob, filename });
    return { filename, size: blob.size };
  },
};
