import { useState } from 'react';
import { Check, Copy, Download, FolderArchive, X } from 'lucide-react';
import {
  KOTLIN_BLUEPRINT_SECTIONS,
  PROTOCOL_FEASIBILITY_MATRIX,
  buildFullBlueprintMarkdown,
} from '../data/kotlinBlueprint';
import {
  ALL_ANDROID_PROJECT_FILES,
  downloadAndroidStudioProjectZip,
} from '../data/androidProject/zipBuilder';
import { downloadTextFile } from '../engines/exportEngine';

interface KotlinBlueprintModalProps {
  onClose: () => void;
}

export function KotlinBlueprintModal({ onClose }: KotlinBlueprintModalProps) {
  const [activeTab, setActiveTab] = useState<string>('matrix');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);

  const activeSection = KOTLIN_BLUEPRINT_SECTIONS.find((s) => s.id === activeTab);

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      await downloadAndroidStudioProjectZip();
    } finally {
      setZipping(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Battery Sense Native Android Kotlin Blueprint"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border sm:rounded-3xl"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <div className="text-xs text-[var(--text-muted)]">
              Native Android Studio project ({ALL_ANDROID_PROJECT_FILES.length} files · Kotlin + Jetpack Compose)
            </div>
            <h2 className="mt-0.5 text-lg font-semibold text-[var(--text)]">
              Battery Sense Android app project
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={zipping}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
            >
              <FolderArchive className="h-3.5 w-3.5" aria-hidden="true" />
              {zipping ? 'Packaging…' : 'Download Android Project (.zip)'}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  'battery-sense-android-blueprint.md',
                  buildFullBlueprintMarkdown()
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Spec (.md)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl hover:bg-[var(--surface-hover)]"
              aria-label="Close blueprint modal"
            >
              <X className="h-5 w-5 text-[var(--text-secondary)]" />
            </button>
          </div>
        </div>

        {/* APK Build Guide Strip */}
        <div
          className="border-b px-5 py-3 text-xs text-[var(--text-secondary)]"
          style={{ backgroundColor: 'var(--surface-raised)', borderColor: 'var(--border)' }}
        >
          <strong className="text-[var(--text)]">Build your APK:</strong> Unzip{' '}
          <span className="font-mono text-[var(--text)]">BatterySense-Android.zip</span>, open it in{' '}
          <strong className="text-[var(--text)]">Android Studio</strong> →{' '}
          <span className="font-mono">Build → Build APK(s)</span> — or push it to GitHub to trigger the included{' '}
          <span className="font-mono">.github/workflows/build-apk.yml</span> workflow for a cloud-built debug APK.
        </div>

        {/* Navigation tabs */}
        <div
          className="flex gap-1 overflow-x-auto border-b px-5 py-2.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('matrix')}
            className="min-h-[36px] shrink-0 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors"
            style={{
              backgroundColor: activeTab === 'matrix' ? 'var(--accent-soft)' : 'transparent',
              color: activeTab === 'matrix' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            Feasibility Matrix
          </button>
          {KOTLIN_BLUEPRINT_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveTab(sec.id)}
              className="min-h-[36px] shrink-0 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors"
              style={{
                backgroundColor: activeTab === sec.id ? 'var(--accent-soft)' : 'transparent',
                color: activeTab === sec.id ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {sec.filename}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'matrix' ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Why Battery Sense uses a hybrid adapter architecture: Android exposes no single universal public API for TWS left/right/case percentages, charging states, or chemical health across brands.
              </p>
              <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border)' }}>
                <table className="w-full text-left text-xs">
                  <thead style={{ backgroundColor: 'var(--surface-raised)' }}>
                    <tr className="border-b text-[var(--text-muted)]" style={{ borderColor: 'var(--border)' }}>
                      <th className="px-4 py-2.5 font-medium">Method / API</th>
                      <th className="px-4 py-2.5 font-medium">TWS L/R/Case</th>
                      <th className="px-4 py-2.5 font-medium">Charging</th>
                      <th className="px-4 py-2.5 font-medium">Android 14–16</th>
                      <th className="px-4 py-2.5 font-medium">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                    {PROTOCOL_FEASIBILITY_MATRIX.map((row) => (
                      <tr key={row.method}>
                        <td className="px-4 py-3 font-medium text-[var(--text)]">{row.method}</td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">{row.twsMultiCell}</td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">{row.chargingState}</td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">{row.androidReliability}</td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">{row.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : activeSection ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">{activeSection.title}</h3>
                  <p className="text-xs text-[var(--text-muted)]">{activeSection.subtitle}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(activeSection.id, activeSection.code)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    {copiedId === activeSection.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--bat-high)]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(activeSection.filename, activeSection.code, 'text/plain;charset=utf-8;')
                    }
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    File
                  </button>
                </div>
              </div>
              <pre
                className="overflow-x-auto rounded-2xl border p-4 font-mono text-xs leading-relaxed text-[var(--text)]"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <code>{activeSection.code}</code>
              </pre>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
