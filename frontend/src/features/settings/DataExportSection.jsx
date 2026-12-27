import { useState } from "react";
import { Archive, CheckCircle2, Download, FileJson, FileSpreadsheet } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Select } from "../../components/ui/Select";
import { useToast } from "../../context/ToastContext";
import { exportApi } from "./exportApi";
import { EXPORT_CSV_MODULES, isValidExportCsvModule } from "./exportHelpers";

export function DataExportSection() {
  const { addToast } = useToast();

  const [selectedModule, setSelectedModule] = useState("");
  const [busyJson, setBusyJson] = useState(false);
  const [busyCsv, setBusyCsv] = useState(false);
  const [busyZip, setBusyZip] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleJsonExport = async () => {
    if (busyJson) return;
    setBusyJson(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const { filename } = await exportApi.downloadJson();
      const msg = `Downloaded ${filename}.`;
      setSuccessMessage(msg);
      addToast({ title: "JSON export ready", description: msg, variant: "success" });
    } catch (err) {
      setErrorMessage(err.message || "Unable to export JSON data. Please try again.");
    } finally {
      setBusyJson(false);
    }
  };

  const handleCsvExport = async () => {
    if (busyCsv || !isValidExportCsvModule(selectedModule)) return;
    setBusyCsv(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const { filename } = await exportApi.downloadCsv(selectedModule);
      const msg = `Downloaded ${filename}.`;
      setSuccessMessage(msg);
      addToast({ title: "CSV export ready", description: msg, variant: "success" });
    } catch (err) {
      setErrorMessage(err.message || "Unable to export CSV data. Please try again.");
    } finally {
      setBusyCsv(false);
    }
  };

  const handleZipExport = async () => {
    if (busyZip) return;
    setBusyZip(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const { filename } = await exportApi.downloadZipBundle();
      const msg = `Downloaded ${filename}.`;
      setSuccessMessage(msg);
      addToast({ title: "ZIP archive ready", description: msg, variant: "success" });
    } catch (err) {
      setErrorMessage(err.message || "Unable to export ZIP archive. Please try again.");
    } finally {
      setBusyZip(false);
    }
  };

  return (
    <Card id="export-my-data-section" className="space-y-5">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-secondary text-accent">
          <Download className="h-4 w-4" />
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Export My Data
          </h2>
          <p className="text-xs text-ink-muted">
            Download a copy of your Softhour Planner data. Your export includes your account
            information and personal records across your planner modules.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-accent/30 bg-accent-secondary/50 px-4 py-3 text-sm text-ink"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* A. Complete JSON Export */}
        <div className="flex flex-col justify-between gap-4 rounded-md border border-border-soft bg-surface-muted/40 p-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <FileJson className="h-4 w-4 text-accent" />
              <h3 className="text-sm font-semibold text-ink">Complete JSON Export</h3>
            </div>
            <p className="text-xs text-ink-muted">
              Download all personal data in a structured, versioned JSON file (
              <code className="text-[11px]">softhour-export-YYYY-MM-DD.json</code>).
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={handleJsonExport}
            disabled={busyJson}
            className="w-full"
          >
            <Download className="h-4 w-4" />
            <span>{busyJson ? "Generating JSON..." : "Download JSON"}</span>
          </Button>
        </div>

        {/* B. Individual Module CSV Export */}
        <div className="flex flex-col justify-between gap-4 rounded-md border border-border-soft bg-surface-muted/40 p-4">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-accent" />
                <h3 className="text-sm font-semibold text-ink">
                  Individual Module CSV Export
                </h3>
              </div>
              <p className="text-xs text-ink-muted">
                Download records from an individual module in spreadsheet-compatible CSV format.
              </p>
            </div>

            <Select
              id="export-csv-module"
              label="Module"
              value={selectedModule}
              onChange={(e) => setSelectedModule(e.target.value)}
              disabled={busyCsv}
            >
              <option value="">Select a module...</option>
              {EXPORT_CSV_MODULES.map((mod) => (
                <option key={mod.value} value={mod.value}>
                  {mod.label}
                </option>
              ))}
            </Select>

            <p className="text-[11px] text-ink-muted">
              CSV exports are intended for spreadsheet applications.
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            onClick={handleCsvExport}
            disabled={busyCsv || !isValidExportCsvModule(selectedModule)}
            className="w-full"
          >
            <Download className="h-4 w-4" />
            <span>{busyCsv ? "Generating CSV..." : "Download CSV"}</span>
          </Button>
        </div>

        {/* C. Complete ZIP Export */}
        <div className="flex flex-col justify-between gap-4 rounded-md border border-border-soft bg-surface-muted/40 p-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Archive className="h-4 w-4 text-accent" />
              <h3 className="text-sm font-semibold text-ink">Complete ZIP Export</h3>
            </div>
            <p className="text-xs text-ink-muted">
              Download a ZIP archive containing separate CSV files for all modules and a{" "}
              <code className="text-[11px]">manifest.json</code> describing the export.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={handleZipExport}
            disabled={busyZip}
            className="w-full"
          >
            <Download className="h-4 w-4" />
            <span>{busyZip ? "Preparing ZIP..." : "Download ZIP"}</span>
          </Button>
        </div>
      </div>
    </Card>
  );
}
