import { useMemo, useState } from 'react';
import { Upload, Link2, Check, ChevronDown, ChevronUp, X, Loader2 } from 'lucide-react';
import type { Submission, TaskItem, Teacher, UploadedFileMeta } from '../types';
import {
  formatBytes,
  formatThaiDate,
  formatThaiDateTime,
  getGroupEmoji,
  isDueOverdue,
  isValidHttpsUrl,
  pct,
  shrinkImageFile,
} from '../utils/helpers';
import { AttachmentList } from './AttachmentList';

interface TeacherViewProps {
  teachers: Teacher[];
  tasks: TaskItem[];
  submissions: Record<string, Submission>;
  selectedGroup: string;
  selectedTeacherId: string;
  onSelectGroup: (group: string) => void;
  onSelectTeacher: (teacherId: string) => void;
  onSubmitted: (submission: Submission) => void;
  onDeleted: (submissionId: string) => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onPreviewImage: (url: string, title: string) => void;
  onGoToAdmin: () => void;
  driveEnabled?: boolean;
  driveRootFolderUrl?: string;
}

export function TeacherView({
  teachers,
  tasks,
  submissions,
  selectedGroup,
  selectedTeacherId,
  onSelectGroup,
  onSelectTeacher,
  onSubmitted,
  onDeleted,
  onToast,
  onPreviewImage,
  onGoToAdmin,
  driveEnabled = false,
  driveRootFolderUrl = 'https://drive.google.com/drive/folders/1tAPPLikXZCET7fDI6laMh6VvE0lRilP8',
}: TeacherViewProps) {
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [linkDrafts, setLinkDrafts] = useState<Record<string, string>>({});
  const [fileDrafts, setFileDrafts] = useState<Record<string, File[]>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of teachers) {
      map.set(t.group, (map.get(t.group) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'th'));
  }, [teachers]);

  const groupTeachers = useMemo(() => {
    return teachers
      .filter((t) => t.group === selectedGroup)
      .sort((a, b) => a.name.localeCompare(b.name, 'th'));
  }, [teachers, selectedGroup]);

  const activeTeacher = useMemo(
    () => teachers.find((t) => t.id === selectedTeacherId) || null,
    [teachers, selectedTeacherId],
  );

  const doneCount = useMemo(() => {
    if (!activeTeacher) return 0;
    return tasks.filter((k) => Boolean(submissions[`${k.id}_${activeTeacher.id}`])).length;
  }, [activeTeacher, tasks, submissions]);

  const progressPct = pct(doneCount, tasks.length);

  function toggleTask(task: TaskItem) {
    if (openTaskId === task.id) {
      setOpenTaskId(null);
      return;
    }
    setOpenTaskId(task.id);
    setConfirmCancelId(null);
    if (activeTeacher) {
      const existing = submissions[`${task.id}_${activeTeacher.id}`];
      setLinkDrafts((prev) => ({
        ...prev,
        [task.id]: existing?.link || '',
      }));
    }
  }

  function handleFilePick(taskId: string, fileList: FileList | null) {
    if (!fileList) return;
    const picked = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || f.type === 'application/pdf',
    );
    if (picked.length === 0) {
      onToast('กรุณาเลือกไฟล์รูปภาพหรือไฟล์ PDF เท่านั้น', 'error');
      return;
    }
    setFileDrafts((prev) => {
      const merged = [...(prev[taskId] || []), ...picked].slice(0, 5);
      return { ...prev, [taskId]: merged };
    });
  }

  function removeDraftFile(taskId: string, index: number) {
    setFileDrafts((prev) => {
      const next = [...(prev[taskId] || [])];
      next.splice(index, 1);
      return { ...prev, [taskId]: next };
    });
  }

  async function handleSubmit(task: TaskItem) {
    if (!activeTeacher) return;
    const link = (linkDrafts[task.id] || '').trim();
    const pendingFiles = fileDrafts[task.id] || [];

    if (!link && pendingFiles.length === 0) {
      onToast('กรุณาใส่ลิงก์งานหรือแนบไฟล์อย่างน้อย 1 อย่าง', 'error');
      return;
    }
    if (link && !isValidHttpsUrl(link)) {
      onToast('ลิงก์ต้องขึ้นต้นด้วย https:// เท่านั้น', 'error');
      return;
    }

    setSubmittingId(task.id);
    try {
      let uploadedFiles: UploadedFileMeta[] = [];
      if (pendingFiles.length > 0) {
        const formData = new FormData();
        for (const rawFile of pendingFiles.slice(0, 5)) {
          const processed = await shrinkImageFile(rawFile);
          formData.append('files', processed, processed.name);
        }
        const uploadRes = await fetch(
          `/api/upload?taskId=${encodeURIComponent(task.id)}&teacherId=${encodeURIComponent(activeTeacher.id)}`,
          {
            method: 'POST',
            body: formData,
          },
        );
        const uploadData = (await uploadRes.json()) as {
          files?: UploadedFileMeta[];
          error?: string;
        };
        if (!uploadRes.ok || !uploadData.files) {
          throw new Error(uploadData.error || 'อัปโหลดไฟล์ไม่สำเร็จ');
        }
        uploadedFiles = uploadData.files;
      }

      const subRes = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: task.id,
          teacher: activeTeacher.id,
          link,
          files: uploadedFiles,
        }),
      });
      const subData = (await subRes.json()) as {
        submission?: Submission;
        error?: string;
      };
      if (!subRes.ok || !subData.submission) {
        throw new Error(subData.error || 'บันทึกข้อมูลการส่งงานไม่สำเร็จ');
      }

      onSubmitted(subData.submission);
      setFileDrafts((prev) => ({ ...prev, [task.id]: [] }));
      setOpenTaskId(null);
      onToast(`ส่งงาน "${task.title}" เรียบร้อยแล้ว 🎉`, 'success');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการส่งงาน',
        'error',
      );
    } finally {
      setSubmittingId(null);
    }
  }

  async function handleCancelSubmission(task: TaskItem) {
    if (!activeTeacher) return;
    const subId = `${task.id}_${activeTeacher.id}`;
    if (confirmCancelId !== subId) {
      setConfirmCancelId(subId);
      setTimeout(() => {
        setConfirmCancelId((curr) => (curr === subId ? null : curr));
      }, 4000);
      return;
    }
    setSubmittingId(task.id);
    try {
      const res = await fetch(`/api/submissions/${encodeURIComponent(subId)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'ยกเลิกการส่งไม่สำเร็จ');
      }
      onDeleted(subId);
      setConfirmCancelId(null);
      setLinkDrafts((prev) => ({ ...prev, [task.id]: '' }));
      setFileDrafts((prev) => ({ ...prev, [task.id]: [] }));
      onToast('ยกเลิกการส่งงานเรียบร้อยแล้ว', 'info');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการยกเลิก',
        'error',
      );
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Selector Card */}
      <section className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 sm:p-6 dark:border-blue-500/20 dark:bg-neutral-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-blue-950 dark:text-blue-300">
              👩‍🏫 เลือกกลุ่มสาระและชื่อของคุณ
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              เลือกรายชื่อครูผู้สอนเพื่อตรวจสอบรายการงานและส่งลิงก์หรือแนบไฟล์ผลงาน
            </p>
          </div>
          {activeTeacher && (
            <button
              type="button"
              onClick={() => {
                onSelectTeacher('');
                setOpenTaskId(null);
              }}
              className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 whitespace-nowrap shrink-0"
            >
              เปลี่ยนชื่อครู
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="teacher-group-select"
              className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
            >
              กลุ่มสาระการเรียนรู้
            </label>
            <select
              id="teacher-group-select"
              value={selectedGroup}
              onChange={(e) => {
                onSelectGroup(e.target.value);
                onSelectTeacher('');
                setOpenTaskId(null);
              }}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            >
              <option value="">— เลือกกลุ่มสาระ —</option>
              {groups.map(([grp, count]) => (
                <option key={grp} value={grp}>
                  {getGroupEmoji(grp)} {grp} ({count} คน)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="teacher-name-select"
              className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
            >
              ชื่อ-สกุล ครูผู้สอน
            </label>
            <select
              id="teacher-name-select"
              value={selectedTeacherId}
              disabled={!selectedGroup}
              onChange={(e) => {
                onSelectTeacher(e.target.value);
                setOpenTaskId(null);
              }}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:disabled:bg-neutral-800/60"
            >
              <option value="">
                {selectedGroup ? '— เลือกชื่อครู —' : '— กรุณาเลือกกลุ่มสาระก่อน —'}
              </option>
              {groupTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Teacher Task List */}
      {!activeTeacher ? (
        <div className="rounded-xl border border-dashed border-blue-400/70 bg-white/80 px-6 py-12 text-center dark:border-blue-500/30 dark:bg-neutral-900/60">
          <div className="mx-auto mb-2 text-3xl" aria-hidden="true">
            👆
          </div>
          <p className="text-base font-semibold text-blue-950 dark:text-blue-300">
            กรุณาเลือกกลุ่มสาระและชื่อครูด้านบน
          </p>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            เมื่อเลือกชื่อแล้ว ระบบจะแสดงรายการงานทั้งหมดที่ต้องส่งในภาคเรียนนี้
          </p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-xl border border-blue-900/15 bg-blue-50 px-6 py-12 text-center dark:border-blue-500/20 dark:bg-neutral-900">
          <div className="mx-auto mb-2 text-3xl" aria-hidden="true">
            📭
          </div>
          <p className="text-base font-semibold text-blue-950 dark:text-blue-300">
            ยังไม่มีงานที่ต้องส่งในภาคเรียนที่เลือก
          </p>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            ผู้ดูแลระบบสามารถเพิ่มรายการงานได้ที่เมนู ผู้ดูแลระบบ หรือลองเปลี่ยนตัวกรองภาคเรียนด้านบน
          </p>
          <button
            type="button"
            onClick={onGoToAdmin}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-blue-500/50 bg-blue-500/15 px-4 py-2 text-sm font-semibold text-blue-900 transition-colors hover:bg-blue-500/25 dark:text-blue-300"
          >
            <span>🛡️</span>
            <span>ไปที่หน้าผู้ดูแลระบบ</span>
          </button>
        </div>
      ) : (
        <section className="rounded-xl border border-blue-900/15 bg-blue-50 dark:border-blue-500/20 dark:bg-neutral-900">
          {/* Teacher Progress Summary Header */}
          <div className="border-b border-neutral-200 px-5 py-4 sm:px-6 dark:border-neutral-800">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-blue-950 dark:text-blue-300">
                    {activeTeacher.name}
                  </h3>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    · {getGroupEmoji(activeTeacher.group)} {activeTeacher.group}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-300">
                  {progressPct === 100 ? (
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      🎉 ส่งครบทุกงานแล้ว! ยอดเยี่ยมมาก
                    </span>
                  ) : (
                    <span>คลิกที่ชื่องานด้านล่างเพื่อเปิดแบบฟอร์มส่งลิงก์หรือแนบไฟล์</span>
                  )}
                </p>
              </div>

              <div className="min-w-[180px] text-right">
                <div className="font-num text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  ส่งแล้ว {doneCount}/{tasks.length} งาน ({progressPct}%)
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className={`h-full transition-all duration-300 ${
                      progressPct === 100 ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-blue-700 dark:bg-blue-400'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Tasks Rows */}
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {tasks.map((task) => {
              const subId = `${task.id}_${activeTeacher.id}`;
              const sub = submissions[subId];
              const isDone = Boolean(sub);
              const isOpen = openTaskId === task.id;
              const overdue = !isDone && isDueOverdue(task.due);
              const draftLink = linkDrafts[task.id] ?? (sub?.link || '');
              const draftFiles = fileDrafts[task.id] || [];
              const isBusy = submittingId === task.id;
              const linkError =
                draftLink.trim().length > 0 && !isValidHttpsUrl(draftLink);

              return (
                <div
                  key={task.id}
                  className={`transition-colors ${
                    isDone
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/15'
                      : 'bg-white dark:bg-neutral-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleTask(task)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-blue-50/70 sm:px-6 dark:hover:bg-neutral-800/50"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold transition-colors ${
                          isDone
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-neutral-300 bg-white text-transparent dark:border-neutral-600 dark:bg-neutral-800'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-base font-semibold text-neutral-950 dark:text-neutral-100">
                          {task.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                          <span>
                            ภาคเรียนที่ {task.term}/{task.year}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              overdue
                                ? 'font-medium text-rose-600 dark:text-rose-400'
                                : ''
                            }
                          >
                            📅{' '}
                            {task.due
                              ? `กำหนดส่ง ${formatThaiDate(task.due)}`
                              : 'ไม่มีกำหนดส่ง'}
                            {overdue ? ' (เลยกำหนด)' : ''}
                          </span>
                          <span aria-hidden="true">·</span>
                          {isDone ? (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              ✅ ส่งแล้ว ({formatThaiDateTime(sub.at)})
                            </span>
                          ) : (
                            <span className="font-semibold text-orange-600 dark:text-orange-400">
                              ⏳ ยังไม่ส่ง
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 pt-0.5 text-xs font-medium text-blue-700 dark:text-blue-300/80">
                      <span className="hidden sm:inline">
                        {isOpen ? 'ปิดฟอร์ม' : isDone ? 'ดู / ส่งใหม่' : 'ส่งงาน'}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-neutral-200/80 bg-blue-50/60 px-5 py-5 sm:px-6 dark:border-neutral-800 dark:bg-neutral-950/60">
                      {isDone && (
                        <div className="mb-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
                          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            ✅ ข้อมูลที่ส่งไว้ล่าสุด ({formatThaiDateTime(sub.at)})
                          </div>
                          <AttachmentList
                            submission={sub}
                            onPreviewImage={onPreviewImage}
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <div>
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <label
                              htmlFor={`link_${task.id}`}
                              className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-300"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                              <span>🔗 ลิงก์งาน (Google Drive, Canva ฯลฯ)</span>
                            </label>
                            <a
                              href={driveRootFolderUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-blue-700 underline decoration-blue-700/40 hover:decoration-blue-700 dark:text-blue-300 dark:decoration-blue-300/50"
                            >
                              📁 เปิดโฟลเดอร์ Drive โรงเรียน
                            </a>
                          </div>
                          <input
                            id={`link_${task.id}`}
                            type="url"
                            value={draftLink}
                            onChange={(e) =>
                              setLinkDrafts((prev) => ({
                                ...prev,
                                [task.id]: e.target.value,
                              }))
                            }
                            placeholder="https://drive.google.com/..."
                            className="w-full rounded-lg border border-blue-900/20 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                          />
                          {linkError && (
                            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                              ⚠️ ลิงก์ต้องขึ้นต้นด้วย https:// เท่านั้น
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <label
                              htmlFor={`file_${task.id}`}
                              className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-300"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>📎 แนบภาพ/เกียรติบัตรหรือ PDF (สูงสุด 5 ไฟล์)</span>
                            </label>
                            <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                              {driveEnabled
                                ? `☁️ เก็บเข้า Google Drive โฟลเดอร์: ${task.title}`
                                : `📁 เก็บในโฟลเดอร์งาน: ${task.title}`}
                            </span>
                          </div>
                          <label
                            htmlFor={`file_${task.id}`}
                            className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-blue-900/30 bg-white px-4 py-2.5 text-sm font-medium text-neutral-900 transition-colors hover:border-blue-600 hover:bg-blue-100/60 dark:border-blue-500/35 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-blue-400 dark:hover:bg-neutral-800"
                          >
                            <span>📁 คลิกเพื่อเลือกไฟล์ภาพ / PDF</span>
                            <input
                              id={`file_${task.id}`}
                              type="file"
                              accept="image/*,application/pdf"
                              multiple
                              className="sr-only"
                              onChange={(e) => {
                                handleFilePick(task.id, e.target.files);
                                e.target.value = '';
                              }}
                            />
                          </label>

                          {draftFiles.length > 0 && (
                            <ul className="mt-2.5 space-y-1.5">
                              {draftFiles.map((f, idx) => (
                                <li
                                  key={`${f.name}-${idx}`}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                                >
                                  <span className="truncate text-neutral-900 dark:text-neutral-200">
                                    {f.type === 'application/pdf' ? '📄' : '🖼️'}{' '}
                                    {f.name}{' '}
                                    <span className="font-num text-neutral-500">
                                      ({formatBytes(f.size)})
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => removeDraftFile(task.id, idx)}
                                    aria-label="ลบไฟล์นี้"
                                    className="rounded p-0.5 text-neutral-500 hover:bg-neutral-100 hover:text-rose-600 dark:hover:bg-neutral-800"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSubmit(task)}
                          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-500 dark:text-white dark:hover:bg-blue-400 whitespace-nowrap shrink-0"
                        >
                          {isBusy ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>กำลังอัปโหลดและบันทึก…</span>
                            </>
                          ) : (
                            <span>
                              {isDone ? '🔄 ส่งใหม่ (แทนที่เดิม)' : '📤 ส่งงาน'}
                            </span>
                          )}
                        </button>

                        {isDone && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCancelSubmission(task)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                              confirmCancelId === subId
                                ? 'border-rose-600 bg-rose-600 text-white hover:bg-rose-700'
                                : 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-neutral-900 dark:text-rose-400 dark:hover:bg-rose-950/40'
                            }`}
                          >
                            <span>
                              {confirmCancelId === subId
                                ? '⚠️ กดอีกครั้งเพื่อยืนยันยกเลิก'
                                : '🗑️ ยกเลิกการส่ง'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
