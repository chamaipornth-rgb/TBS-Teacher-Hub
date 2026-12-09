import { useCallback, useEffect, useMemo, useState } from 'react';
import { Moon, Sun, X, ExternalLink } from 'lucide-react';
import type {
  AdminStatus,
  BootstrapPayload,
  Submission,
  TaskItem,
  Teacher,
} from './types';
import { TeacherView } from './components/TeacherView';
import { DashboardView } from './components/DashboardView';
import { AdminView } from './components/AdminView';

type TabKey = 'teacher' | 'dash' | 'admin';

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface PreviewModalState {
  url: string;
  title: string;
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('teacher');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [allTasks, setAllTasks] = useState<TaskItem[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [submissions, setSubmissions] = useState<Record<string, Submission>>({});
  const [driveEnabled, setDriveEnabled] = useState(false);
  const [driveRootFolderUrl, setDriveRootFolderUrl] = useState(
    'https://drive.google.com/drive/folders/1tAPPLikXZCET7fDI6laMh6VvE0lRilP8',
  );

  // Term / Year filter
  const [filterYear, setFilterYear] = useState<string>('');
  const [filterTerm, setFilterTerm] = useState<string>('');
  const [termInitialized, setTermInitialized] = useState(false);

  // Teacher selection state persisted in memory during session
  const [selectedGroup, setSelectedGroup] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');

  // Admin auth held in memory (Bearer token, never localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus>({
    hasEnvPasscode: false,
    needsSetup: false,
    authenticated: false,
  });

  // Default to Yellow background with Black text
  const [isDark, setIsDark] = useState<boolean>(false);

  // Toast & Image Lightbox
  const [toast, setToast] = useState<ToastState | null>(null);
  const [previewImage, setPreviewImage] = useState<PreviewModalState | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => {
      setToast({ message, tone });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(id);
  }, [toast]);

  const fetchAdminStatus = useCallback(async (token: string | null) => {
    try {
      const res = await fetch('/api/admin/status', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = (await res.json()) as AdminStatus;
        setAdminStatus(data);
        if (!data.authenticated && token) {
          setAdminToken(null);
        }
      }
    } catch {
      // Ignore transient status check errors
    }
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error('ไม่สามารถโหลดข้อมูลจากเซิร์ฟเวอร์ได้');
      const data = (await res.json()) as BootstrapPayload;
      const normalizedTasks = (data.tasks || [])
        .map((k) => ({
          ...k,
          year: Number(k.year) || 2569,
          term: (Number(k.term) === 1 ? 1 : 2) as 1 | 2,
        }))
        .sort((a, b) => (a.created || 0) - (b.created || 0));

      setAllTasks(normalizedTasks);
      setTeachers(data.teachers || []);
      setSubmissions(data.submissions || {});
      setDriveEnabled(Boolean(data.driveEnabled));
      if (data.driveRootFolderUrl) {
        setDriveRootFolderUrl(data.driveRootFolderUrl);
      }
      setLoadError('');

      if (!termInitialized && normalizedTasks.length > 0) {
        const latest = normalizedTasks[normalizedTasks.length - 1];
        setFilterYear(String(latest.year));
        setFilterTerm(String(latest.term));
        setTermInitialized(true);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้',
      );
    } finally {
      setLoading(false);
    }
  }, [termInitialized]);

  useEffect(() => {
    void refreshData();
    void fetchAdminStatus(null);
  }, [refreshData, fetchAdminStatus]);

  const availableYears = useMemo(() => {
    return [...new Set([...allTasks.map((k) => k.year), 2569])].sort(
      (a, b) => b - a,
    );
  }, [allTasks]);

  const filteredTasks = useMemo(() => {
    return allTasks.filter(
      (k) =>
        (!filterYear || String(k.year) === filterYear) &&
        (!filterTerm || String(k.term) === filterTerm),
    );
  }, [allTasks, filterYear, filterTerm]);

  return (
    <div className="min-h-screen flex flex-col bg-blue-100 text-neutral-950 dark:bg-neutral-950 dark:text-neutral-100">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-blue-900/20 bg-blue-600 text-white backdrop-blur-sm dark:border-blue-500/25 dark:bg-neutral-950/95 dark:text-neutral-100">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          {/* Row 1: Logo + Large Title + Theme Toggle */}
          <div className="flex items-center justify-between gap-3 sm:gap-6">
            <button
              type="button"
              onClick={() => setTab('teacher')}
              className="flex min-w-0 items-center gap-3 sm:gap-4 text-left"
            >
              <img
                src="/thabo-logo.png"
                alt="ตราโรงเรียนท่าบ่อ"
                className="h-14 w-14 sm:h-16 sm:w-16 shrink-0 rounded-full border-2 border-white/70 bg-white object-contain p-1 shadow-xs dark:border-blue-400/70"
              />
              <div className="min-w-0">
                <div className="text-lg sm:text-2xl lg:text-[26px] font-extrabold leading-snug tracking-tight text-white dark:text-blue-300">
                  ระบบส่งงาน ครูและบุคลากรทางการศึกษา
                </div>
                <div className="mt-0.5 text-sm sm:text-lg font-bold tracking-tight text-blue-100 dark:text-blue-200">
                  🏫 โรงเรียนท่าบ่อ สพม.หนองคาย
                </div>
              </div>
            </button>

            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => setIsDark((d) => !d)}
                aria-label={isDark ? 'สลับเป็นโหมดสีน้ำเงิน' : 'สลับเป็นโหมดมืด'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-blue-700/90 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:border-blue-500/30 dark:bg-neutral-900 dark:text-blue-300 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
              >
                {isDark ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-blue-300" />
                    <span className="hidden sm:inline">โหมดสีน้ำเงิน</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-white" />
                    <span className="hidden sm:inline">โหมดมืด</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Row 2: Navigation Tabs Below Title */}
          <nav
            aria-label="เมนูหลัก"
            className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2 border-t border-white/20 pt-2.5 dark:border-blue-500/20"
          >
            <button
              type="button"
              onClick={() => setTab('teacher')}
              className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'teacher'
                  ? 'bg-white text-blue-800 shadow-xs dark:bg-blue-500 dark:text-white'
                  : 'text-blue-50 hover:bg-blue-500/80 hover:text-white dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-blue-300'
              }`}
            >
              📤 ส่งงาน
            </button>
            <button
              type="button"
              onClick={() => setTab('dash')}
              className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'dash'
                  ? 'bg-white text-blue-800 shadow-xs dark:bg-blue-500 dark:text-white'
                  : 'text-blue-50 hover:bg-blue-500/80 hover:text-white dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-blue-300'
              }`}
            >
              📊 แดชบอร์ด
            </button>
            <button
              type="button"
              onClick={() => setTab('admin')}
              className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                tab === 'admin'
                  ? 'bg-white text-blue-800 shadow-xs dark:bg-blue-500 dark:text-white'
                  : 'text-blue-50 hover:bg-blue-500/80 hover:text-white dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-blue-300'
              }`}
            >
              🛡️ ผู้ดูแลระบบ
            </button>
          </nav>
        </div>
      </header>

      {/* Academic Term Bar */}
      <div className="border-b border-blue-900/15 bg-blue-200 dark:border-blue-500/20 dark:bg-neutral-900/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-2 px-4 py-2 sm:px-6">
          <span className="text-xs font-semibold text-blue-950 dark:text-neutral-400">
            📅 ภาคเรียนที่แสดง:
          </span>
            <select
              aria-label="เลือกปีการศึกษา"
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="rounded-lg border border-blue-900/25 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-950 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            >
              <option value="">ทุกปีการศึกษา</option>
              {availableYears.map((y) => (
                <option key={y} value={String(y)}>
                  ปีการศึกษา {y}
                </option>
              ))}
            </select>
            <select
              aria-label="เลือกภาคเรียน"
              value={filterTerm}
              onChange={(e) => setFilterTerm(e.target.value)}
              className="rounded-lg border border-blue-900/25 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-950 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            >
              <option value="">ทุกภาคเรียน</option>
              <option value="1">ภาคเรียนที่ 1</option>
              <option value="2">ภาคเรียนที่ 2</option>
            </select>
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {loading ? (
          <div className="space-y-4">
            <div className="h-32 animate-pulse rounded-xl border border-blue-900/15 bg-blue-50 dark:border-blue-500/20 dark:bg-neutral-900" />
            <div className="h-64 animate-pulse rounded-xl border border-blue-900/15 bg-blue-50 dark:border-blue-500/20 dark:bg-neutral-900" />
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-rose-400 bg-rose-50 px-6 py-10 text-center dark:border-rose-900/50 dark:bg-rose-950/30">
            <div className="mb-2 text-2xl">⚠️</div>
            <p className="text-sm font-semibold text-rose-800 dark:text-rose-300">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void refreshData();
              }}
              className="mt-4 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        ) : (
          <>
            {tab === 'teacher' && (
              <TeacherView
                teachers={teachers}
                tasks={filteredTasks}
                submissions={submissions}
                selectedGroup={selectedGroup}
                selectedTeacherId={selectedTeacherId}
                onSelectGroup={setSelectedGroup}
                onSelectTeacher={setSelectedTeacherId}
                onSubmitted={(sub) => {
                  setSubmissions((prev) => ({ ...prev, [sub.id]: sub }));
                }}
                driveEnabled={driveEnabled}
                driveRootFolderUrl={driveRootFolderUrl}
                onDeleted={(subId) => {
                  setSubmissions((prev) => {
                    const next = { ...prev };
                    delete next[subId];
                    return next;
                  });
                }}
                onToast={showToast}
                onPreviewImage={(url, title) => setPreviewImage({ url, title })}
                onGoToAdmin={() => setTab('admin')}
              />
            )}

            {tab === 'dash' && (
              <DashboardView
                teachers={teachers}
                tasks={filteredTasks}
                submissions={submissions}
                onPreviewImage={(url, title) => setPreviewImage({ url, title })}
              />
            )}

            {tab === 'admin' && (
              <AdminView
                adminStatus={adminStatus}
                adminToken={adminToken}
                teachers={teachers}
                tasks={filteredTasks}
                allTasks={allTasks}
                submissions={submissions}
                onAuthSuccess={(token) => {
                  setAdminToken(token);
                  setAdminStatus((prev) => ({
                    ...prev,
                    needsSetup: false,
                    authenticated: true,
                  }));
                }}
                onLogout={() => {
                  setAdminToken(null);
                  setAdminStatus((prev) => ({ ...prev, authenticated: false }));
                  showToast('ออกจากระบบผู้ดูแลระบบแล้ว', 'info');
                }}
                onRefreshData={refreshData}
                onTaskYearTermFocus={(yr, tm) => {
                  setFilterYear(yr);
                  setFilterTerm(tm);
                }}
                onToast={showToast}
                onPreviewImage={(url, title) => setPreviewImage({ url, title })}
              />
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-blue-900/20 bg-blue-600 py-5 text-center text-xs text-white dark:border-blue-500/20 dark:bg-neutral-950 dark:text-neutral-400">
        <div className="mx-auto max-w-6xl space-y-1.5 px-4">
          <p className="text-sm sm:text-base font-bold text-white dark:text-blue-300">
            พัฒนาโดย ครูชมัยพร ถิ่นสำราญ
          </p>
          <p className="text-sm sm:text-base font-semibold text-blue-50 dark:text-neutral-300">
            ครูชำนาญการพิเศษ โรงเรียนท่าบ่อ อำเภอท่าบ่อ จังหวัดหนองคาย
          </p>
        </div>
      </footer>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg transition-all max-w-[90vw] ${
            toast.tone === 'error'
              ? 'bg-rose-600 text-white'
              : toast.tone === 'success'
                ? 'bg-emerald-700 text-white'
                : 'border border-blue-400/50 bg-neutral-950 text-blue-300'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Image Preview Modal */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-xl border border-blue-500/30 bg-neutral-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-neutral-800 px-4 py-3 text-blue-300">
              <span className="truncate text-sm font-medium">
                🖼️ {previewImage.title}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewImage.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-neutral-800 px-2.5 py-1 text-xs text-neutral-200 hover:bg-neutral-700"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>เปิดแท็บใหม่</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  aria-label="ปิดหน้าต่าง"
                  className="rounded-lg p-1 text-neutral-300 hover:bg-neutral-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex max-h-[80vh] items-center justify-center bg-black/60 p-2">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto rounded object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
