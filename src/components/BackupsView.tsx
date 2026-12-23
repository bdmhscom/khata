import React, { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Download,
  FileSpreadsheet,
  HardDrive,
  LogOut,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { DriveBackupFile, KhataBackup, ParsedKhataState } from '../types/khata';
import {
  deleteDriveBackup,
  downloadDriveBackup,
  DriveAuthError,
  getDriveAccessToken,
  initDriveAuth,
  listDriveBackups,
  signInWithGoogleForDrive,
  signOutDrive,
  uploadDriveBackup,
} from '../lib/googleDrive';
import {
  downloadJsonFile,
  downloadTransactionsCsv,
  downloadTransfersCsv,
  fmtBytes,
  parseBackup,
  serializeBackup,
} from '../lib/khataEngine';
import { OfflineBackupMeta } from '../lib/offlineStore';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAInstallButton';
import { ConfirmModal } from './ConfirmModal';
import { AndroidApkGuide } from './AndroidApkGuide';
import { AutomationPrefs } from '../lib/automation';

interface BackupsViewProps {
  state: ParsedKhataState;
  offlineMeta: OfflineBackupMeta | null;
  automationPrefs: AutomationPrefs;
  onUpdateAutomationPrefs: (patch: Partial<AutomationPrefs>) => void;
  onReplaceBackup: (backup: KhataBackup, sourceLabel: string) => Promise<void>;
  onResetOriginal: () => Promise<void>;
  onDriveBackupSuccess: (fileName: string) => void;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
}

type PendingAction =
  | { kind: 'overwrite'; file: DriveBackupFile }
  | { kind: 'delete_drive'; file: DriveBackupFile }
  | { kind: 'restore_drive'; file: DriveBackupFile }
  | { kind: 'restore_local'; backup: KhataBackup; fileName: string; summary: string[] }
  | { kind: 'reset_original' }
  | null;

export const BackupsView: React.FC<BackupsViewProps> = ({
  state,
  offlineMeta,
  automationPrefs,
  onUpdateAutomationPrefs,
  onReplaceBackup,
  onResetOriginal,
  onDriveBackupSuccess,
  onToast,
}) => {
  const isOnline = useOnlineStatus();
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(() => getDriveAccessToken());
  const [isConnecting, setIsConnecting] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveBackupFile[]>([]);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [isExecutingModal, setIsExecutingModal] = useState(false);

  const loadFiles = useCallback(async (token: string) => {
    setIsLoadingFiles(true);
    setDriveError(null);
    try {
      const files = await listDriveBackups(token);
      setDriveFiles(files);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setDriveToken(null);
        setDriveUser(null);
        setDriveError(err.message);
      } else {
        setDriveError(err instanceof Error ? err.message : 'Failed to load Drive backups.');
      }
    } finally {
      setIsLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    const unsub = initDriveAuth(
      (user, token) => {
        setDriveUser(user);
        setDriveToken(token);
      },
      () => {
        setDriveUser(null);
        setDriveToken(null);
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (driveToken && isOnline) {
      void loadFiles(driveToken);
    }
  }, [driveToken, isOnline, loadFiles]);

  const handleConnectDrive = async () => {
    setIsConnecting(true);
    setDriveError(null);
    try {
      const res = await signInWithGoogleForDrive();
      setDriveUser(res.user);
      setDriveToken(res.accessToken);
      onToast('Connected to Google Drive.', 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setDriveError(msg);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectDrive = async () => {
    await signOutDrive();
    setDriveUser(null);
    setDriveToken(null);
    setDriveFiles([]);
    onToast('Signed out of Google Drive.', 'ok');
  };

  const handleNewDriveUpload = async () => {
    if (!driveToken) return;
    setIsUploading(true);
    setDriveError(null);
    try {
      const payload = serializeBackup(state);
      const uploaded = await uploadDriveBackup(driveToken, payload);
      onDriveBackupSuccess(uploaded.name);
      onToast(`Saved "${uploaded.name}" to Google Drive.`, 'ok');
      await loadFiles(driveToken);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setDriveToken(null);
        setDriveUser(null);
      }
      setDriveError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleLocalImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsedJson = JSON.parse(String(reader.result || '')) as KhataBackup;
        const preview = parseBackup(parsedJson);
        setPendingAction({
          kind: 'restore_local',
          backup: parsedJson,
          fileName: file.name,
          summary: [
            `Profile: ${preview.profile.name}`,
            `Wallets: ${preview.wallets.map((w) => w.currency_code).join(', ')}`,
            `Transactions: ${preview.transactions.length} · Transfers: ${preview.transfers.length}`,
            `DPS plans: ${preview.dpsPlans.length} · Photos: ${Object.keys(preview.photos).length}`,
          ],
        });
      } catch (err) {
        onToast(
          err instanceof Error ? `Invalid backup JSON: ${err.message}` : 'Could not read JSON file.',
          'err'
        );
      }
    };
    reader.readAsText(file);
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    setIsExecutingModal(true);
    try {
      if (pendingAction.kind === 'overwrite' && driveToken) {
        const payload = serializeBackup(state);
        const updated = await uploadDriveBackup(
          driveToken,
          payload,
          pendingAction.file.name,
          pendingAction.file.id
        );
        onDriveBackupSuccess(updated.name);
        onToast(`Updated "${updated.name}" in Google Drive.`, 'ok');
        await loadFiles(driveToken);
      } else if (pendingAction.kind === 'delete_drive' && driveToken) {
        await deleteDriveBackup(driveToken, pendingAction.file.id);
        onToast(`Deleted "${pendingAction.file.name}" from Google Drive.`, 'ok');
        await loadFiles(driveToken);
      } else if (pendingAction.kind === 'restore_drive' && driveToken) {
        const backup = await downloadDriveBackup(driveToken, pendingAction.file.id);
        parseBackup(backup); // validate
        await onReplaceBackup(backup, `Restored from Drive: ${pendingAction.file.name}`);
        onToast(`Restored backup "${pendingAction.file.name}".`, 'ok');
      } else if (pendingAction.kind === 'restore_local') {
        await onReplaceBackup(pendingAction.backup, `Imported file: ${pendingAction.fileName}`);
        onToast(`Restored "${pendingAction.fileName}" offline.`, 'ok');
      } else if (pendingAction.kind === 'reset_original') {
        await onResetOriginal();
        onToast('Reset to the original attached backup.', 'ok');
      }
      setPendingAction(null);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setDriveToken(null);
        setDriveUser(null);
      }
      onToast(err instanceof Error ? err.message : 'Action failed.', 'err');
      setPendingAction(null);
    } finally {
      setIsExecutingModal(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Offline Storage & Install Banner */}
      <section className="rounded-2xl border border-teal-500/25 bg-gradient-to-br from-teal-500/12 to-[#121424] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-white">Offline On-Device Storage</h2>
                <span className="text-xs font-semibold text-teal-300">
                  {isOnline ? 'Online · Ready for Drive' : 'Offline Mode'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                {offlineMeta
                  ? `${fmtBytes(offlineMeta.bytes)} stored locally · Last saved ${new Date(
                      offlineMeta.savedAt
                    ).toLocaleString()} (${offlineMeta.sourceLabel})`
                  : 'All wallets, transactions, DPS records, and receipt photos persist locally offline.'}
              </p>
            </div>
          </div>
          <div className="w-full sm:w-auto">
            <PWAInstallButton />
          </div>
        </div>
        <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 px-4 py-2.5 text-xs">
          <span className="flex items-center gap-2 font-semibold text-white">
            <Zap className="h-3.5 w-3.5 text-sky-300" />
            Auto-backup changes to Google Drive (while signed in &amp; online)
          </span>
          <input
            type="checkbox"
            checked={automationPrefs.autoDriveBackup}
            onChange={(e) => onUpdateAutomationPrefs({ autoDriveBackup: e.target.checked })}
            className="h-4 w-4 accent-sky-500"
          />
        </label>
      </section>

      <AndroidApkGuide />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Google Drive Backup Card */}
        <section className="rounded-2xl border border-white/10 bg-[#121424] p-5 lg:col-span-7 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                {isOnline ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Google Drive Backup</h3>
                <p className="text-xs text-slate-400">
                  Stores JSON backups in a dedicated &ldquo;Khata Backups&rdquo; folder
                </p>
              </div>
            </div>

            {driveToken && driveUser && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isLoadingFiles || !isOnline}
                  onClick={() => void loadFiles(driveToken)}
                  className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10 disabled:opacity-40"
                  aria-label="Refresh Drive backups"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnectDrive()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>

          {driveError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200">
              {driveError}
            </div>
          )}

          {!driveToken ? (
            <div className="flex flex-col items-start gap-4 rounded-xl border border-white/8 bg-black/20 p-5">
              <p className="text-xs leading-relaxed text-slate-300">
                Sign in with Google to save timestamped backups to Google Drive, browse previous snapshots, restore onto any device, or delete old backups. This app only accesses the backup files it creates inside your Google Drive.
              </p>
              <GoogleSignInButton
                onClick={() => void handleConnectDrive()}
                disabled={isConnecting || !isOnline}
                label={isConnecting ? 'Connecting…' : 'Sign in with Google'}
              />
              {!isOnline && (
                <p className="text-xs text-amber-300">
                  You are currently offline. You can still use local JSON file backup and restore on the right.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/20 bg-sky-500/8 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">
                    {driveUser?.displayName || 'Google Account'}
                  </p>
                  <p className="truncate text-xs text-sky-200/85">{driveUser?.email}</p>
                </div>
                <button
                  type="button"
                  disabled={isUploading || !isOnline}
                  onClick={() => void handleNewDriveUpload()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>{isUploading ? 'Uploading…' : 'Back up to Drive'}</span>
                </button>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Saved Drive Backups ({driveFiles.length})
                </p>
                {isLoadingFiles ? (
                  <div className="space-y-2">
                    <div className="h-14 animate-pulse rounded-xl bg-white/5" />
                    <div className="h-14 animate-pulse rounded-xl bg-white/5" />
                  </div>
                ) : driveFiles.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/12 px-4 py-8 text-center text-xs text-slate-400">
                    No Khata backups in Google Drive yet. Click &ldquo;Back up to Drive&rdquo; to save your first cloud snapshot.
                  </div>
                ) : (
                  <ul className="divide-y divide-white/6 rounded-xl border border-white/8 bg-black/20">
                    {driveFiles.map((file) => (
                      <li key={file.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-white">{file.name}</p>
                          <p className="text-xs text-slate-400">
                            {file.modifiedTime ? new Date(file.modifiedTime).toLocaleString() : '—'} ·{' '}
                            {fmtBytes(file.size)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPendingAction({ kind: 'restore_drive', file })}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                          >
                            <CloudDownload className="h-3.5 w-3.5" />
                            Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingAction({ kind: 'overwrite', file })}
                            className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingAction({ kind: 'delete_drive', file })}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                            aria-label={`Delete ${file.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Local File Backup Card */}
        <section className="rounded-2xl border border-white/10 bg-[#121424] p-5 lg:col-span-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-white">Local File Backup</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              100% compatible with <span className="font-mono text-slate-300">khata-offline-backup</span> format 1 JSON files.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              downloadJsonFile(serializeBackup(state));
              onToast('Downloaded JSON backup file.', 'ok');
            }}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/12 p-4 text-left transition hover:bg-emerald-500/20"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-white">
                <Download className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Download JSON Backup</p>
                <p className="text-xs text-emerald-100/80">Includes all records, photos & avatar</p>
              </div>
            </div>
          </button>

          <label className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.03] p-4 transition hover:border-teal-400/40 hover:bg-white/[0.06]">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500 text-white">
                <Upload className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Restore from JSON File</p>
                <p className="text-xs text-slate-400">Import a Khata backup from your device</p>
              </div>
            </div>
            <input type="file" accept=".json,application/json" onChange={handleLocalImport} className="hidden" />
          </label>

          <button
            type="button"
            onClick={() => {
              downloadTransactionsCsv(state);
              onToast('Exported all transactions as CSV.', 'ok');
            }}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-left transition hover:bg-white/[0.06]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/90 text-white">
                <FileSpreadsheet className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Export Transactions CSV</p>
                <p className="text-xs text-slate-400">Spreadsheet export for Excel or Sheets</p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              downloadTransfersCsv(state);
              onToast('Exported transfers as CSV.', 'ok');
            }}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-left transition hover:bg-white/[0.06]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/90 text-white">
                <FileSpreadsheet className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Export Transfers CSV</p>
                <p className="text-xs text-slate-400">Includes FX rates, fees &amp; references</p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPendingAction({ kind: 'reset_original' })}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-rose-400/35 hover:text-rose-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reload Attached Backup (Dec 22, 2026)</span>
          </button>
        </section>
      </div>

      {/* Explicit Confirmation Modal for destructive/mutating Drive & restore actions */}
      <ConfirmModal
        open={pendingAction !== null}
        busy={isExecutingModal}
        danger={pendingAction?.kind === 'delete_drive' || pendingAction?.kind === 'reset_original'}
        title={
          pendingAction?.kind === 'delete_drive'
            ? 'Delete Google Drive backup?'
            : pendingAction?.kind === 'overwrite'
            ? 'Overwrite Google Drive backup?'
            : pendingAction?.kind === 'restore_drive'
            ? 'Restore from Google Drive?'
            : pendingAction?.kind === 'restore_local'
            ? 'Restore from local JSON file?'
            : 'Reload original backup?'
        }
        description={
          pendingAction?.kind === 'delete_drive'
            ? `Permanently delete "${pendingAction.file.name}" from your Google Drive? This action cannot be undone.`
            : pendingAction?.kind === 'overwrite'
            ? `Replace the contents of "${pendingAction.file.name}" in Google Drive with your current offline Khata data?`
            : pendingAction?.kind === 'restore_drive'
            ? `Replace your current local offline data with "${pendingAction.file.name}" from Google Drive?`
            : pendingAction?.kind === 'restore_local'
            ? `Replace your current local offline data with "${pendingAction.fileName}"? Download a backup first if you want to keep recent edits.`
            : 'Replace your current local changes with the originally attached Khata-backup-2026-12-22 JSON file?'
        }
        details={pendingAction?.kind === 'restore_local' ? pendingAction.summary : undefined}
        confirmLabel={
          pendingAction?.kind === 'delete_drive'
            ? 'Delete Backup'
            : pendingAction?.kind === 'overwrite'
            ? 'Overwrite File'
            : 'Restore Data'
        }
        onConfirm={() => void executePendingAction()}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
