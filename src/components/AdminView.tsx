import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Download,
  LogOut,
  ShieldCheck,
  KeyRound,
  Search,
  Users,
  FileSpreadsheet,
  FileText,
  Upload,
  X,
  UserPlus,
  Loader2,
  Cloud,
  Copy,
  Check,
  PlugZap,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  AdminStatus,
  DriveBridgeAdminConfig,
  Submission,
  TaskItem,
  Teacher,
  UploadedFileMeta,
} from '../types';
import {
  formatBytes,
  formatThaiDate,
  formatThaiDateTime,
  getGroupEmoji,
  isValidHttpsUrl,
  pct,
  shrinkImageFile,
} from '../utils/helpers';
import { exportReportToExcel, exportReportToPdf } from '../utils/exportReports';
import { AttachmentList } from './AttachmentList';

interface AdminViewProps {
  adminStatus: AdminStatus;
  adminToken: string | null;
  teachers: Teacher[];
  tasks: TaskItem[];
  allTasks: TaskItem[];
  submissions: Record<string, Submission>;
  onAuthSuccess: (token: string) => void;
  onLogout: () => void;
  onRefreshData: () => Promise<void>;
  onTaskYearTermFocus: (year: string, term: string) => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onPreviewImage: (url: string, title: string) => void;
}

export function AdminView({
  adminStatus,
  adminToken,
  teachers,
  tasks,
  submissions,
  onAuthSuccess,
  onLogout,
  onRefreshData,
  onTaskYearTermFocus,
  onToast,
  onPreviewImage,
}: AdminViewProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // New task form
  const [newTitle, setNewTitle] = useState('');
  const [newDue, setNewDue] = useState('');
  const [newYear, setNewYear] = useState('2569');
  const [newTerm, setNewTerm] = useState<'1' | '2'>('2');
  const [addingTask, setAddingTask] = useState(false);

  // Edit task inline
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDue, setEditDue] = useState('');
  const [editYear, setEditYear] = useState('2569');
  const [editTerm, setEditTerm] = useState<'1' | '2'>('2');

  // Admin inspection filters
  const [ag, setAg] = useState('');
  const [at, setAt] = useState('');
  const [asStatus, setAsStatus] = useState<'' | 'y' | 'n'>('');
  const [aq, setAq] = useState('');
  const [expandAll, setExpandAll] = useState(true);
  const [openedIds, setOpenedIds] = useState<Record<string, boolean>>({});

  // Edit submission inline (per teacher & task)
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [subEditLink, setSubEditLink] = useState('');
  const [subEditExistingFiles, setSubEditExistingFiles] = useState<UploadedFileMeta[]>([]);
  const [subEditDraftFiles, setSubEditDraftFiles] = useState<File[]>([]);
  const [subEditBusy, setSubEditBusy] = useState(false);

  // Single teacher add/edit/filter
  const [newTeacherName, setNewTeacherName] = useState('');
  const [newTeacherGroup, setNewTeacherGroup] = useState('');
  const [addingTeacher, setAddingTeacher] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [editTeacherName, setEditTeacherName] = useState('');
  const [editTeacherGroup, setEditTeacherGroup] = useState('');
  const [savingTeacher, setSavingTeacher] = useState(false);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherFilterGroup, setTeacherFilterGroup] = useState('');

  // Import teachers
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);

  // Export state
  const [exportingType, setExportingType] = useState<'excel' | 'pdf' | null>(null);

  // Google Apps Script Drive Bridge config
  const [drivePanelOpen, setDrivePanelOpen] = useState(false);
  const [driveConfig, setDriveConfig] = useState<DriveBridgeAdminConfig>({
    enabled: false,
    webAppUrl: '',
    rootFolderId: '1tAPPLikXZCET7fDI6laMh6VvE0lRilP8',
    rootFolderUrl: 'https://drive.google.com/drive/folders/1tAPPLikXZCET7fDI6laMh6VvE0lRilP8',
    secret: '',
    hasEnvUrl: false,
    hasEnvSecret: false,
  });
  const [driveWebAppUrl, setDriveWebAppUrl] = useState('');
  const [driveFolderInput, setDriveFolderInput] = useState(
    'https://drive.google.com/drive/folders/1tAPPLikXZCET7fDI6laMh6VvE0lRilP8?usp=sharing',
  );
  const [driveSecret, setDriveSecret] = useState('');
  const [driveEnabled, setDriveEnabled] = useState(false);
  const [driveSaving, setDriveSaving] = useState(false);
  const [driveTesting, setDriveTesting] = useState(false);
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [driveTestResult, setDriveTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);

  // Two-step confirmation state
  const [confirmAction, setConfirmAction] = useState<string | null>(null);

  const loadDriveBridgeConfig = useCallback(async () => {
    if (!adminToken || !adminStatus.authenticated) return;
    try {
      const res = await fetch('/api/admin/drive-bridge', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as DriveBridgeAdminConfig;
      setDriveConfig(data);
      setDriveEnabled(data.enabled);
      setDriveWebAppUrl(data.webAppUrl || '');
      setDriveFolderInput(
        data.rootFolderUrl ||
          `https://drive.google.com/drive/folders/${data.rootFolderId}`,
      );
      setDriveSecret(data.secret || '');
    } catch {
      // Ignore transient load error
    }
  }, [adminToken, adminStatus.authenticated]);

  useEffect(() => {
    void loadDriveBridgeConfig();
  }, [loadDriveBridgeConfig]);

  function armConfirm(key: string): boolean {
    if (confirmAction === key) {
      setConfirmAction(null);
      return true;
    }
    setConfirmAction(key);
    setTimeout(() => {
      setConfirmAction((curr) => (curr === key ? null : curr));
    }, 4000);
    return false;
  }

  function authHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
    };
  }

  async function handleClaimSetup(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (password.length < 4) {
      setAuthError('รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'ตั้งรหัสผ่านไม่สำเร็จ');
      }
      setPassword('');
      setConfirmPassword('');
      onAuthSuccess(data.token);
      onToast('ตั้งรหัสผ่านผู้ดูแลระบบและเข้าสู่ระบบสำเร็จ 🛡️', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'เข้าสู่ระบบไม่สำเร็จ');
      }
      setPassword('');
      onAuthSuccess(data.token);
      onToast('เข้าสู่ระบบผู้ดูแลระบบเรียบร้อย 🛡️', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      onToast('กรุณากรอกชื่องาน', 'error');
      return;
    }
    setAddingTask(true);
    try {
      const yr = Number(newYear) || 2569;
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          title,
          due: newDue,
          year: yr,
          term: Number(newTerm),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'เพิ่มงานไม่สำเร็จ');
      setNewTitle('');
      setNewDue('');
      onTaskYearTermFocus(String(yr), newTerm);
      await onRefreshData();
      onToast(`เพิ่มงาน "${title}" เรียบร้อยแล้ว 📝`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'เพิ่มงานไม่สำเร็จ', 'error');
    } finally {
      setAddingTask(false);
    }
  }

  async function handleSaveEdit(taskId: string) {
    const title = editTitle.trim();
    if (!title) {
      onToast('กรุณากรอกชื่องาน', 'error');
      return;
    }
    try {
      const yr = Number(editYear) || 2569;
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          title,
          due: editDue,
          year: yr,
          term: Number(editTerm),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'บันทึกไม่สำเร็จ');
      setEditingId(null);
      onTaskYearTermFocus(String(yr), editTerm);
      await onRefreshData();
      onToast('บันทึกการแก้ไขงานเรียบร้อย ✅', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error');
    }
  }

  async function handleDeleteTask(taskId: string) {
    if (!armConfirm(`del_task_${taskId}`)) return;
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'ลบงานไม่สำเร็จ');
      await onRefreshData();
      onToast('ลบงานเรียบร้อยแล้ว', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ลบงานไม่สำเร็จ', 'error');
    }
  }

  function openSubEditor(taskId: string, teacherId: string) {
    const subId = `${taskId}_${teacherId}`;
    const existing = submissions[subId];
    setEditingSubId(subId);
    setSubEditLink(existing?.link || '');
    setSubEditExistingFiles(existing?.files ? [...existing.files] : []);
    setSubEditDraftFiles([]);
  }

  function handleSubFilePick(fileList: FileList | null) {
    if (!fileList) return;
    const picked = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || f.type === 'application/pdf',
    );
    if (picked.length === 0) {
      onToast('กรุณาเลือกไฟล์รูปภาพหรือไฟล์ PDF เท่านั้น', 'error');
      return;
    }
    const maxNew = Math.max(0, 5 - subEditExistingFiles.length);
    if (maxNew === 0) {
      onToast('แนบไฟล์ครบสูงสุด 5 ไฟล์แล้ว กรุณานำไฟล์เดิมออกก่อนเพิ่มใหม่', 'error');
      return;
    }
    setSubEditDraftFiles((prev) => [...prev, ...picked].slice(0, maxNew));
  }

  async function handleSaveSubmissionEdit(task: TaskItem, teacherId: string) {
    const link = subEditLink.trim();
    if (link && !isValidHttpsUrl(link)) {
      onToast('ลิงก์ต้องขึ้นต้นด้วย https:// เท่านั้น', 'error');
      return;
    }
    if (!link && subEditExistingFiles.length === 0 && subEditDraftFiles.length === 0) {
      onToast('กรุณาใส่ลิงก์หรือแนบไฟล์อย่างน้อย 1 อย่าง', 'error');
      return;
    }

    setSubEditBusy(true);
    try {
      let uploadedFiles: UploadedFileMeta[] = [];
      if (subEditDraftFiles.length > 0) {
        const formData = new FormData();
        for (const rawFile of subEditDraftFiles) {
          const processed = await shrinkImageFile(rawFile);
          formData.append('files', processed, processed.name);
        }
        const uploadRes = await fetch(
          `/api/upload?taskId=${encodeURIComponent(task.id)}&teacherId=${encodeURIComponent(teacherId)}`,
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

      const combinedFiles = [...subEditExistingFiles, ...uploadedFiles].slice(0, 5);
      const res = await fetch('/api/submissions', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          task: task.id,
          teacher: teacherId,
          link,
          files: combinedFiles,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'บันทึกข้อมูลไม่สำเร็จ');

      setEditingSubId(null);
      setSubEditDraftFiles([]);
      await onRefreshData();
      onToast('บันทึกข้อมูลงานของครูเรียบร้อยแล้ว ✅', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'บันทึกข้อมูลไม่สำเร็จ', 'error');
    } finally {
      setSubEditBusy(false);
    }
  }

  async function handleDeleteSubmission(subId: string) {
    if (!armConfirm(`del_sub_${subId}`)) return;
    try {
      const res = await fetch(`/api/submissions/${encodeURIComponent(subId)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'ลบรายการส่งไม่สำเร็จ');
      if (editingSubId === subId) setEditingSubId(null);
      await onRefreshData();
      onToast('ลบรายการส่งงานเรียบร้อยแล้ว', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ลบรายการส่งไม่สำเร็จ', 'error');
    }
  }

  async function handleAddTeacher(e: React.FormEvent) {
    e.preventDefault();
    const name = newTeacherName.trim();
    const group = newTeacherGroup.trim();
    if (!name || !group) {
      onToast('กรุณากรอกชื่อ-สกุล และกลุ่มสาระ/สังกัด', 'error');
      return;
    }
    setAddingTeacher(true);
    try {
      const res = await fetch('/api/teachers', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ name, group }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'เพิ่มรายชื่อไม่สำเร็จ');
      setNewTeacherName('');
      await onRefreshData();
      onToast(`เพิ่ม "${name}" เรียบร้อยแล้ว 👩‍🏫`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'เพิ่มรายชื่อไม่สำเร็จ', 'error');
    } finally {
      setAddingTeacher(false);
    }
  }

  async function handleSaveTeacherEdit(teacherId: string) {
    const name = editTeacherName.trim();
    const group = editTeacherGroup.trim();
    if (!name || !group) {
      onToast('กรุณากรอกชื่อ-สกุล และกลุ่มสาระ/สังกัด', 'error');
      return;
    }
    setSavingTeacher(true);
    try {
      const res = await fetch(`/api/teachers/${encodeURIComponent(teacherId)}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ name, group }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'แก้ไขรายชื่อไม่สำเร็จ');
      setEditingTeacherId(null);
      await onRefreshData();
      onToast('แก้ไขรายชื่อครูเรียบร้อยแล้ว ✅', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'แก้ไขรายชื่อไม่สำเร็จ', 'error');
    } finally {
      setSavingTeacher(false);
    }
  }

  async function handleDeleteTeacher(teacherId: string) {
    if (!armConfirm(`del_teacher_${teacherId}`)) return;
    try {
      const res = await fetch(`/api/teachers/${encodeURIComponent(teacherId)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'ลบรายชื่อไม่สำเร็จ');
      if (editingTeacherId === teacherId) setEditingTeacherId(null);
      await onRefreshData();
      onToast('ลบรายชื่อครูเรียบร้อยแล้ว', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ลบรายชื่อไม่สำเร็จ', 'error');
    }
  }

  const parsedImportRows = useMemo(() => {
    return importText
      .split('\n')
      .map((line) => line.split(/\t|,/).map((s) => s.trim()))
      .filter((cols) => cols[0] && cols[1])
      .map((cols) => ({ name: cols[0], group: cols[1] }));
  }, [importText]);

  async function handleImportTeachers() {
    if (parsedImportRows.length === 0) {
      onToast('ไม่พบข้อมูลรูปแบบ ชื่อ-สกุล,กลุ่มสาระ ที่ถูกต้อง', 'error');
      return;
    }
    setImporting(true);
    try {
      const res = await fetch('/api/teachers/import', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ rows: parsedImportRows }),
      });
      const data = (await res.json()) as { addedCount?: number; error?: string };
      if (!res.ok) throw new Error(data.error || 'นำเข้าไม่สำเร็จ');
      setImportText('');
      await onRefreshData();
      onToast(`นำเข้าครูใหม่เพิ่ม ${data.addedCount ?? 0} คนเรียบร้อย 👩‍🏫`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'นำเข้าไม่สำเร็จ', 'error');
    } finally {
      setImporting(false);
    }
  }

  async function handleSeedDefaultTeachers() {
    setImporting(true);
    try {
      const res = await fetch('/api/teachers/seed', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as { addedCount?: number; error?: string };
      if (!res.ok) throw new Error(data.error || 'กู้คืนรายชื่อไม่สำเร็จ');
      await onRefreshData();
      onToast(
        `เติมรายชื่อครูตั้งต้นโรงเรียนท่าบ่อเพิ่ม ${data.addedCount ?? 0} คนเรียบร้อย`,
        'success',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด', 'error');
    } finally {
      setImporting(false);
    }
  }

  async function handleClearAllTeachers() {
    if (!armConfirm('clear_all_teachers')) return;
    try {
      const res = await fetch('/api/teachers', {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'ลบรายชื่อไม่สำเร็จ');
      await onRefreshData();
      onToast('ลบรายชื่อครูทั้งหมดเรียบร้อยแล้ว', 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ลบรายชื่อไม่สำเร็จ', 'error');
    }
  }

  const groups = useMemo(
    () =>
      [...new Set(teachers.map((t) => t.group))].sort((a, b) =>
        a.localeCompare(b, 'th'),
      ),
    [teachers],
  );

  const filteredManagedTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    return teachers
      .filter(
        (t) =>
          (!teacherFilterGroup || t.group === teacherFilterGroup) &&
          (!q || t.name.toLowerCase().includes(q)),
      )
      .sort(
        (a, b) =>
          a.group.localeCompare(b.group, 'th') || a.name.localeCompare(b.name, 'th'),
      );
  }, [teachers, teacherSearch, teacherFilterGroup]);

  const inspectTasks = useMemo(
    () => (at ? tasks.filter((k) => k.id === at) : tasks),
    [tasks, at],
  );

  const filteredInspectBase = useMemo(() => {
    const q = aq.trim().toLowerCase();
    return teachers
      .filter((t) => (!ag || t.group === ag) && (!q || t.name.toLowerCase().includes(q)))
      .sort(
        (a, b) =>
          a.group.localeCompare(b.group, 'th') || a.name.localeCompare(b.name, 'th'),
      );
  }, [teachers, ag, aq]);

  const countDoneInspect = (teacherId: string) =>
    inspectTasks.filter((k) => Boolean(submissions[`${k.id}_${teacherId}`])).length;

  const isFullInspect = (teacherId: string) =>
    inspectTasks.length > 0 && countDoneInspect(teacherId) === inspectTasks.length;

  const filteredInspectTeachers = useMemo(() => {
    if (!asStatus) return filteredInspectBase;
    return filteredInspectBase.filter((t) =>
      asStatus === 'y' ? isFullInspect(t.id) : !isFullInspect(t.id),
    );
  }, [filteredInspectBase, asStatus, inspectTasks, submissions]);

  const inspectGroups = useMemo(
    () =>
      [...new Set(filteredInspectBase.map((t) => t.group))].sort((a, b) =>
        a.localeCompare(b, 'th'),
      ),
    [filteredInspectBase],
  );

  const fullCount = filteredInspectBase.filter((t) => isFullInspect(t.id)).length;

  function buildFilterLabel(): string {
    const parts: string[] = [];
    parts.push(ag || 'ทุกกลุ่มสาระ');
    const selectedTask = at ? tasks.find((k) => k.id === at) : null;
    parts.push(selectedTask ? selectedTask.title : 'ทุกงาน');
    if (asStatus === 'y') parts.push('ส่งครบ/ส่งแล้ว');
    if (asStatus === 'n') parts.push('ยังไม่ส่ง/ไม่ครบ');
    if (aq.trim()) parts.push(`ค้นหา: ${aq.trim()}`);
    return parts.join(' · ');
  }

  async function handleExportExcel() {
    setExportingType('excel');
    try {
      await exportReportToExcel({
        teachers: filteredInspectTeachers,
        tasks: inspectTasks,
        submissions,
        filterLabel: buildFilterLabel(),
      });
      onToast('ส่งออกไฟล์ Excel (.xlsx) เรียบร้อยแล้ว 📊', 'success');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'ส่งออก Excel ไม่สำเร็จ',
        'error',
      );
    } finally {
      setExportingType(null);
    }
  }

  async function handleExportPdf() {
    setExportingType('pdf');
    try {
      await exportReportToPdf({
        teachers: filteredInspectTeachers,
        tasks: inspectTasks,
        submissions,
        filterLabel: buildFilterLabel(),
      });
      onToast('ส่งออกไฟล์ PDF เรียบร้อยแล้ว 📄', 'success');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'ส่งออก PDF ไม่สำเร็จ',
        'error',
      );
    } finally {
      setExportingType(null);
    }
  }

  function handleExportCsv() {
    const headers = [
      'ชื่อ-สกุล',
      'กลุ่มสาระ',
      'ส่งแล้ว (งาน)',
      'ทั้งหมด (งาน)',
      'สถานะ',
      ...inspectTasks.map((k) => k.title),
    ];
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = filteredInspectTeachers.map((t) => {
      const done = countDoneInspect(t.id);
      const statusLabel = isFullInspect(t.id) ? 'ส่งครบ' : 'ยังไม่ส่ง/ไม่ครบ';
      const taskCells = inspectTasks.map((k) => {
        const sub = submissions[`${k.id}_${t.id}`];
        if (!sub) return 'ยังไม่ส่ง';
        const parts = [`ส่งแล้ว (${formatThaiDateTime(sub.at)})`];
        if (sub.link) parts.push(sub.link);
        if (sub.files?.length) parts.push(`ไฟล์ ${sub.files.length} ไฟล์`);
        return parts.join(' | ');
      });
      return [t.name, t.group, done, inspectTasks.length, statusLabel, ...taskCells]
        .map(escapeCsv)
        .join(',');
    });
    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `รายงานส่งงาน_ครูและบุคลากรทางการศึกษา_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('ส่งออกไฟล์ CSV เรียบร้อยแล้ว 📥', 'success');
  }

  const unsyncedFileCount = useMemo(() => {
    let count = 0;
    for (const sub of Object.values(submissions)) {
      for (const f of sub.files || []) {
        if (!f.driveFileId) count++;
      }
    }
    return count;
  }, [submissions]);

  function generateRandomSecret() {
    const bytes = new Uint8Array(12);
    window.crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    setDriveSecret(hex);
  }

  const resolvedPreviewFolderId = useMemo(() => {
    const trimmed = driveFolderInput.trim();
    if (/^[a-zA-Z0-9_-]{10,120}$/.test(trimmed)) return trimmed;
    const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,120})/);
    if (match?.[1]) return match[1];
    return driveConfig.rootFolderId || '1tAPPLikXZCET7fDI6laMh6VvE0lRilP8';
  }, [driveFolderInput, driveConfig.rootFolderId]);

  const appsScriptCode = useMemo(() => {
    const folderLiteral = JSON.stringify(resolvedPreviewFolderId);
    const secretLiteral = JSON.stringify(driveSecret.trim());
    return `// Google Apps Script Web App สำหรับรับไฟล์งานครูเข้า Google Drive แยกโฟลเดอร์ตามชื่องาน
const DEFAULT_ROOT_FOLDER_ID = ${folderLiteral};
const SHARED_SECRET = ${secretLiteral};

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonOut({ ok: true, message: 'Thabo School Drive Bridge Ready' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut({ ok: false, error: 'ไม่พบข้อมูลที่ส่งมา' });
    }
    const data = JSON.parse(e.postData.contents);
    if (SHARED_SECRET && String(data.secret || '') !== SHARED_SECRET) {
      return jsonOut({ ok: false, error: 'รหัสลับเชื่อมต่อ (Secret) ไม่ถูกต้อง' });
    }

    const folderId = String(data.rootFolderId || DEFAULT_ROOT_FOLDER_ID).trim();
    const rootFolder = DriveApp.getFolderById(folderId);

    if (data.action === 'ping') {
      return jsonOut({
        ok: true,
        rootFolderName: rootFolder.getName(),
        message: 'เชื่อมต่อสำเร็จ พร้อมเก็บไฟล์ในโฟลเดอร์ "' + rootFolder.getName() + '"'
      });
    }

    const subName = String(data.folderName || 'ทั่วไป')
      .replace(/[\\\\/:*?"<>|]/g, ' ')
      .trim() || 'ทั่วไป';

    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    let targetFolder;
    try {
      const iter = rootFolder.getFoldersByName(subName);
      targetFolder = iter.hasNext() ? iter.next() : rootFolder.createFolder(subName);
    } finally {
      lock.releaseLock();
    }

    const bytes = Utilities.base64Decode(String(data.base64Data || ''));
    const blob = Utilities.newBlob(
      bytes,
      String(data.mimeType || 'application/octet-stream'),
      String(data.fileName || 'uploaded_file')
    );
    const file = targetFolder.createFile(blob);

    if (data.teacherName) {
      try {
        file.setDescription(
          'ผู้ส่ง: ' + data.teacherName +
          (data.teacherGroup ? ' (' + data.teacherGroup + ')' : '') +
          ' | งาน: ' + subName
        );
      } catch (err) {}
    }

    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (err) {
      try {
        file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (err2) {}
    }

    return jsonOut({
      ok: true,
      fileId: file.getId(),
      fileName: file.getName(),
      fileUrl: 'https://drive.google.com/file/d/' + file.getId() + '/view?usp=sharing',
      folderId: targetFolder.getId(),
      folderName: targetFolder.getName(),
      folderUrl: 'https://drive.google.com/drive/folders/' + targetFolder.getId()
    });
  } catch (err) {
    return jsonOut({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}`;
  }, [resolvedPreviewFolderId, driveSecret]);

  async function handleCopyScript() {
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      setCopiedScript(true);
      onToast('คัดลอกโค้ด Google Apps Script เรียบร้อยแล้ว 📋', 'success');
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      onToast('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาลากคลุมคัดลอกจากกล่องโค้ด', 'error');
    }
  }

  async function handleSaveDriveBridge(e: React.FormEvent) {
    e.preventDefault();
    setDriveSaving(true);
    setDriveTestResult(null);
    try {
      const res = await fetch('/api/admin/drive-bridge', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          enabled: driveEnabled,
          webAppUrl: driveWebAppUrl.trim(),
          rootFolder: driveFolderInput.trim(),
          secret: driveSecret.trim(),
        }),
      });
      const data = (await res.json()) as DriveBridgeAdminConfig & { error?: string };
      if (!res.ok) throw new Error(data.error || 'บันทึกการตั้งค่าไม่สำเร็จ');
      setDriveConfig(data);
      setDriveEnabled(data.enabled);
      setDriveSecret(data.secret || '');
      await onRefreshData();
      onToast(
        data.enabled
          ? 'บันทึกและเปิดใช้งาน Google Drive ผ่าน Apps Script แล้ว ✅'
          : 'บันทึกการตั้งค่า Apps Script เรียบร้อยแล้ว',
        'success',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error');
    } finally {
      setDriveSaving(false);
    }
  }

  async function handleTestDriveBridge() {
    setDriveTesting(true);
    setDriveTestResult(null);
    try {
      const res = await fetch('/api/admin/drive-bridge/test', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          webAppUrl: driveWebAppUrl.trim(),
          rootFolder: driveFolderInput.trim(),
          secret: driveSecret.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        rootFolderName?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'ทดสอบไม่สำเร็จ');
      }
      setDriveTestResult({
        ok: true,
        message: data.message || `เชื่อมต่อสำเร็จ (${data.rootFolderName || ''})`,
      });
      onToast('ทดสอบเชื่อมต่อ Google Drive ผ่าน Apps Script สำเร็จ 🎉', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ทดสอบเชื่อมต่อไม่สำเร็จ';
      setDriveTestResult({ ok: false, message: msg });
      onToast(msg, 'error');
    } finally {
      setDriveTesting(false);
    }
  }

  async function handleSyncExistingToDrive() {
    setDriveSyncing(true);
    try {
      const res = await fetch('/api/admin/drive-bridge/sync', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as {
        syncedCount?: number;
        errorCount?: number;
        errors?: string[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'ซิงค์ไฟล์ไม่สำเร็จ');
      await onRefreshData();
      if ((data.errorCount || 0) > 0) {
        onToast(
          `ส่งเข้า Drive สำเร็จ ${data.syncedCount || 0} ไฟล์ (ไม่สำเร็จ ${data.errorCount} ไฟล์)`,
          'info',
        );
      } else {
        onToast(
          `ส่งไฟล์เดิมเข้า Google Drive เพิ่มอีก ${data.syncedCount || 0} ไฟล์เรียบร้อย ☁️`,
          'success',
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ซิงค์ไฟล์ไม่สำเร็จ', 'error');
    } finally {
      setDriveSyncing(false);
    }
  }

  // Auth Gate
  if (!adminStatus.authenticated || !adminToken) {
    return (
      <div className="mx-auto max-w-md py-4">
        <section className="rounded-xl border border-blue-900/15 bg-blue-50 p-6 sm:p-8 dark:border-blue-500/25 dark:bg-neutral-900">
          {adminStatus.needsSetup ? (
            <form onSubmit={handleClaimSetup} className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/15 text-xl">
                  🔐
                </span>
                <div>
                  <h2 className="text-lg font-bold text-blue-950 dark:text-blue-300">
                    ตั้งรหัสผ่านผู้ดูแลระบบครั้งแรก
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    กำหนดรหัสผ่านสำหรับบัญชี admin เพื่อจัดการงานและรายชื่อครู
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                  ชื่อผู้ใช้ (Username)
                </label>
                <input
                  type="text"
                  value="admin"
                  disabled
                  className="w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3.5 py-2.5 text-sm text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-pw"
                  className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                >
                  รหัสผ่านใหม่ (อย่างน้อย 4 ตัวอักษร)
                </label>
                <input
                  id="setup-pw"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="กำหนดรหัสผ่านผู้ดูแลระบบ…"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-pw2"
                  className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                >
                  ยืนยันรหัสผ่านอีกครั้ง
                </label>
                <input
                  id="setup-pw2"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="พิมพ์รหัสผ่านอีกครั้ง…"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </div>

              {authError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  ⚠️ {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-800 dark:bg-blue-500 dark:text-white dark:hover:bg-blue-400 disabled:opacity-60"
              >
                <KeyRound className="h-4 w-4" />
                <span>{authBusy ? 'กำลังบันทึก…' : 'บันทึกรหัสผ่านและเข้าสู่ระบบ'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/15 text-xl">
                  🛡️
                </span>
                <div>
                  <h2 className="text-lg font-bold text-blue-950 dark:text-blue-300">
                    เข้าสู่ระบบผู้ดูแลระบบ
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    สำหรับผู้ดูแลระบบในการเพิ่มงาน ตรวจงาน และจัดการรายชื่อครู
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-user"
                  className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                >
                  ชื่อผู้ใช้ (User)
                </label>
                <input
                  id="admin-user"
                  type="text"
                  autoComplete="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-pass"
                  className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                >
                  รหัสผ่าน (Password)
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่าน…"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </div>

              {authError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  ⚠️ {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-800 dark:bg-blue-500 dark:text-white dark:hover:bg-blue-400 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{authBusy ? 'กำลังตรวจสอบ…' : 'เข้าสู่ระบบ'}</span>
              </button>
            </form>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Admin Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-900/15 bg-blue-50 px-5 py-3.5 dark:border-blue-500/20 dark:bg-neutral-900">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-blue-950 dark:text-blue-300">
          <span>🛡️</span>
          <span>โหมดผู้ดูแลระบบ (Admin)</span>
          <span className="text-xs font-normal text-neutral-500 dark:text-neutral-400">
            · ครูในระบบ {teachers.length} คน · {groups.length} กลุ่มสาระ
          </span>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 whitespace-nowrap shrink-0"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>ออกจากระบบ</span>
        </button>
      </div>

      {/* 0. Google Apps Script -> Google Drive Bridge */}
      <section className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 sm:p-6 dark:border-blue-500/20 dark:bg-neutral-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-blue-950 dark:text-blue-300">
                ☁️ เชื่อมต่อ Google Drive ผ่าน Google Apps Script
              </h2>
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                  driveConfig.enabled
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                }`}
              >
                {driveConfig.enabled ? '🟢 เชื่อมต่อแล้ว' : '⚪ ยังไม่ได้เปิดใช้งาน'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
              บันทึกไฟล์รูปภาพและ PDF ที่ครูแนบเข้าไปยังโฟลเดอร์ Google Drive ของโรงเรียน โดยสร้างโฟลเดอร์ย่อยตามชื่องานให้อัตโนมัติ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={driveConfig.rootFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-blue-300 dark:hover:bg-neutral-700"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>เปิดโฟลเดอร์ Drive</span>
            </a>
            <button
              type="button"
              onClick={() => setDrivePanelOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-800 dark:bg-blue-500 dark:hover:bg-blue-400"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>{drivePanelOpen ? 'ซ่อนการตั้งค่า' : 'ตั้งค่า / ดูโค้ด Apps Script'}</span>
              {drivePanelOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {drivePanelOpen && (
          <div className="mt-5 space-y-5 border-t border-blue-900/15 pt-5 dark:border-neutral-800">
            <form onSubmit={handleSaveDriveBridge} className="space-y-4">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={driveEnabled}
                  onChange={(e) => setDriveEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-300 text-blue-700 focus:ring-blue-600"
                />
                <span>เปิดใช้งานการส่งไฟล์แนบเข้า Google Drive ผ่าน Apps Script</span>
              </label>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <label
                    htmlFor="drive-folder-url"
                    className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
                  >
                    📁 ลิงก์โฟลเดอร์ Google Drive หลัก (ปลายทาง)
                  </label>
                  <input
                    id="drive-folder-url"
                    type="text"
                    value={driveFolderInput}
                    onChange={(e) => setDriveFolderInput(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs sm:text-sm text-neutral-950 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="drive-webapp-url"
                    className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
                  >
                    🌐 Web App URL จากการ Deploy Google Apps Script
                  </label>
                  <input
                    id="drive-webapp-url"
                    type="url"
                    disabled={driveConfig.hasEnvUrl}
                    value={
                      driveConfig.hasEnvUrl
                        ? '(ตั้งค่าไว้ผ่านตัวแปรสภาพแวดล้อมแล้ว)'
                        : driveWebAppUrl
                    }
                    onChange={(e) => setDriveWebAppUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs sm:text-sm text-neutral-950 focus:border-blue-600 focus:outline-none disabled:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-end">
                <div>
                  <label
                    htmlFor="drive-secret"
                    className="mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
                  >
                    🔑 รหัสลับเชื่อมต่อ (Shared Secret) — ป้องกันผู้อื่นส่งไฟล์เข้า Script
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="drive-secret"
                      type="text"
                      disabled={driveConfig.hasEnvSecret}
                      value={driveConfig.hasEnvSecret ? '(ตั้งค่าผ่าน Secrets แล้ว)' : driveSecret}
                      onChange={(e) => setDriveSecret(e.target.value)}
                      placeholder="กดสุ่มรหัสหรือตั้งรหัสลับเอง…"
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs sm:text-sm text-neutral-950 focus:border-blue-600 focus:outline-none disabled:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                    />
                    {!driveConfig.hasEnvSecret && (
                      <button
                        type="button"
                        onClick={generateRandomSecret}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-blue-300 whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>สุ่มรหัส</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={driveTesting || driveSaving}
                    onClick={handleTestDriveBridge}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-white px-4 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100/70 disabled:opacity-60 dark:border-blue-400 dark:bg-neutral-800 dark:text-blue-300"
                  >
                    {driveTesting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <PlugZap className="h-3.5 w-3.5" />
                    )}
                    <span>{driveTesting ? 'กำลังทดสอบ…' : 'ทดสอบการเชื่อมต่อ'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={driveSaving || driveTesting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-500 dark:hover:bg-blue-400"
                  >
                    {driveSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{driveSaving ? 'กำลังบันทึก…' : '💾 บันทึกการตั้งค่า'}</span>
                  </button>

                  {driveConfig.enabled && unsyncedFileCount > 0 && (
                    <button
                      type="button"
                      disabled={driveSyncing}
                      onClick={handleSyncExistingToDrive}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {driveSyncing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Cloud className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {driveSyncing
                          ? 'กำลังส่งขึ้น Drive…'
                          : `ส่งไฟล์เดิมขึ้น Drive (${unsyncedFileCount} ไฟล์)`}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {driveTestResult && (
                <div
                  className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                    driveTestResult.ok
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  {driveTestResult.ok ? '✅ ' : '⚠️ '}
                  {driveTestResult.message}
                </div>
              )}
            </form>

            {/* Step-by-step guide & copyable Apps Script code */}
            <div className="rounded-lg border border-blue-900/15 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950/70">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-blue-950 dark:text-blue-300">
                    📜 ขั้นตอนสร้างและติดตั้ง Google Apps Script
                  </h3>
                  <ol className="mt-1 list-inside list-decimal space-y-0.5 text-xs text-neutral-600 dark:text-neutral-300">
                    <li>
                      เปิด{' '}
                      <a
                        href="https://script.google.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-blue-700 underline dark:text-blue-400"
                      >
                        script.google.com
                      </a>{' '}
                      ด้วยบัญชี Google เจ้าของโฟลเดอร์ แล้วกด <b>โปรเจกต์ใหม่ (New project)</b>
                    </li>
                    <li>
                      กดปุ่ม <b>คัดลอกโค้ด Apps Script</b> ด้านขวา แล้วนำไปวางแทนที่โค้ดเดิมทั้งหมดและกดบันทึก
                    </li>
                    <li>
                      กด <b>ทำให้ใช้งานได้ (Deploy) &gt; การทำให้ใช้งานได้รายการใหม่ &gt; เว็บแอป (Web app)</b>
                    </li>
                    <li>
                      เลือก <b>ดำเนินการในฐานะ: ฉัน (Me)</b> และ <b>ผู้ที่มีสิทธิ์เข้าถึง: ทุกคน (Anyone)</b> แล้วคัดลอก <b>Web App URL</b> มาวางด้านบน กดทดสอบและบันทึก
                    </li>
                  </ol>
                </div>
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 dark:bg-blue-500 dark:hover:bg-blue-400 shrink-0"
                >
                  {copiedScript ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedScript ? 'คัดลอกแล้ว!' : 'คัดลอกโค้ด Apps Script'}</span>
                </button>
              </div>
              <pre className="max-h-56 overflow-auto rounded-lg border border-neutral-200 bg-neutral-950 p-3 text-[11px] leading-relaxed text-blue-100 dark:border-neutral-800">
                <code>{appsScriptCode}</code>
              </pre>
            </div>
          </div>
        )}
      </section>

      {/* 1. Task Management */}
      <section className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 sm:p-6 dark:border-blue-500/20 dark:bg-neutral-900">
        <h2 className="mb-4 text-lg font-bold text-blue-950 dark:text-blue-300">
          📋 เพิ่มและจัดการงานที่ต้องส่ง
        </h2>

        <form onSubmit={handleAddTask} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="nt-title"
                className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
              >
                ชื่องาน
              </label>
              <input
                id="nt-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="เช่น รายงานผลการจัดการเรียนรู้ (SAR)…"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>

            <div>
              <label
                htmlFor="nt-due"
                className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
              >
                กำหนดส่ง (ไม่บังคับ)
              </label>
              <input
                id="nt-due"
                type="date"
                value={newDue}
                onChange={(e) => setNewDue(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="nt-year"
                  className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                >
                  ปีการศึกษา
                </label>
                <input
                  id="nt-year"
                  type="number"
                  min={2500}
                  max={2700}
                  value={newYear}
                  onChange={(e) => setNewYear(e.target.value)}
                  className="font-num w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                />
              </div>
              <div>
                <label
                  htmlFor="nt-term"
                  className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                >
                  ภาคเรียน
                </label>
                <select
                  id="nt-term"
                  value={newTerm}
                  onChange={(e) => setNewTerm(e.target.value as '1' | '2')}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                >
                  <option value="1">ภาคเรียนที่ 1</option>
                  <option value="2">ภาคเรียนที่ 2</option>
                </select>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={addingTask}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-800 dark:bg-blue-500 dark:text-white dark:hover:bg-blue-400 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{addingTask ? 'กำลังเพิ่มงาน…' : 'เพิ่มงานที่ต้องส่ง'}</span>
          </button>
        </form>

        {/* Existing Tasks List */}
        <div className="mt-6 divide-y divide-neutral-200 border-t border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {tasks.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
              ยังไม่มีรายการงานในภาคเรียนที่เลือก
            </p>
          ) : (
            tasks.map((task) => {
              const submittedCount = teachers.filter((t) =>
                Boolean(submissions[`${task.id}_${t.id}`]),
              ).length;
              const isEditing = editingId === task.id;

              if (isEditing) {
                return (
                  <div key={task.id} className="space-y-3 py-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                          ชื่องาน
                        </label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                          กำหนดส่ง
                        </label>
                        <input
                          type="date"
                          value={editDue}
                          onChange={(e) => setEditDue(e.target.value)}
                          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                            ปี
                          </label>
                          <input
                            type="number"
                            value={editYear}
                            onChange={(e) => setEditYear(e.target.value)}
                            className="font-num w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                            ภาคเรียน
                          </label>
                          <select
                            value={editTerm}
                            onChange={(e) => setEditTerm(e.target.value as '1' | '2')}
                            className="w-full rounded-lg border border-neutral-300 bg-white px-2 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                          >
                            <option value="1">ภาคเรียนที่ 1</option>
                            <option value="2">ภาคเรียนที่ 2</option>
                          </select>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(task.id)}
                        className="rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-800 dark:bg-blue-500 dark:text-white dark:hover:bg-blue-400"
                      >
                        💾 บันทึก
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-blue-200 bg-white px-4 py-1.5 text-xs font-medium text-neutral-700 hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                      📝 {task.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                      <span>
                        ภาคเรียนที่ {task.term}/{task.year}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>📅 {formatThaiDate(task.due)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-num font-medium text-blue-800 dark:text-blue-300">
                        ส่งแล้ว {submittedCount}/{teachers.length} คน (
                        {pct(submittedCount, teachers.length)}%)
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(task.id);
                        setEditTitle(task.title);
                        setEditDue(task.due || '');
                        setEditYear(String(task.year));
                        setEditTerm(String(task.term) as '1' | '2');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>แก้ไข</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        confirmAction === `del_task_${task.id}`
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {confirmAction === `del_task_${task.id}` ? 'ยืนยันลบ?' : 'ลบ'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 2. Inspect Submissions */}
      <section className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 sm:p-6 dark:border-blue-500/20 dark:bg-neutral-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-blue-950 dark:text-blue-300">
              🔎 ตรวจสอบงานที่ส่งรายกลุ่มสาระ / รายบุคคล
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              คลิกที่ชื่อครูเพื่อดูรายละเอียดลิงก์และไฟล์แนบ หรือส่งออกรายงานเป็นไฟล์ Excel, PDF และ CSV
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{exportingType === 'excel' ? 'กำลังสร้าง Excel…' : '📊 ส่งออก Excel'}</span>
            </button>
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{exportingType === 'pdf' ? 'กำลังสร้าง PDF…' : '📄 ส่งออก PDF'}</span>
            </button>
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-900/25 bg-white px-3 py-2 text-xs font-semibold text-blue-900 transition-colors hover:bg-blue-100 dark:border-blue-500/40 dark:bg-neutral-800 dark:text-blue-300 dark:hover:bg-neutral-700 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>📥 CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              กลุ่มสาระ
            </label>
            <select
              value={ag}
              onChange={(e) => setAg(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            >
              <option value="">ทุกกลุ่มสาระ</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {getGroupEmoji(g)} {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              งาน
            </label>
            <select
              value={at}
              onChange={(e) => setAt(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            >
              <option value="">ทุกงาน</option>
              {tasks.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.title} (ภาคเรียนที่ {k.term}/{k.year})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              สถานะ
            </label>
            <select
              value={asStatus}
              onChange={(e) => setAsStatus(e.target.value as '' | 'y' | 'n')}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            >
              <option value="">ทั้งหมด</option>
              <option value="y">✅ ส่งครบ / ส่งแล้ว</option>
              <option value="n">⏳ ยังไม่ส่ง / ไม่ครบ</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              ค้นหาชื่อครู
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={aq}
                onChange={(e) => setAq(e.target.value)}
                placeholder="พิมพ์ชื่อ…"
                className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>
          </div>
        </div>

        {/* Summary strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-neutral-200 py-3 text-sm dark:border-neutral-800">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              ✅ ส่งแล้ว {fullCount} คน
            </span>
            <span className="text-neutral-300 dark:text-neutral-700">|</span>
            <span className="font-semibold text-rose-600 dark:text-rose-400">
              ⏳ ยังไม่ส่ง/ไม่ครบ {filteredInspectBase.length - fullCount} คน
            </span>
            <span className="text-neutral-300 dark:text-neutral-700">|</span>
            <span className="font-num text-neutral-600 dark:text-neutral-300">
              ทั้งหมด {filteredInspectBase.length} คน (
              {pct(fullCount, filteredInspectBase.length)}%)
            </span>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={expandAll}
              onChange={(e) => setExpandAll(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-300 accent-blue-600"
            />
            <span>แสดงลิงก์/ภาพ/ไฟล์ของทุกคนทันที</span>
          </label>
        </div>

        {inspectGroups.length > 1 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  <th className="py-2 pr-4 font-semibold">กลุ่มสาระ</th>
                  <th className="px-3 py-2 text-right font-semibold">ส่งแล้ว</th>
                  <th className="pl-3 py-2 text-right font-semibold">ร้อยละ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                {inspectGroups.map((g) => {
                  const members = filteredInspectBase.filter((t) => t.group === g);
                  const done = members.filter((t) => isFullInspect(t.id)).length;
                  return (
                    <tr key={g}>
                      <td className="py-2 pr-4 font-medium text-neutral-800 dark:text-neutral-200">
                        {getGroupEmoji(g)} {g}
                      </td>
                      <td className="font-num px-3 py-2 text-right text-neutral-700 dark:text-neutral-300">
                        {done}/{members.length} คน
                      </td>
                      <td className="font-num pl-3 py-2 text-right font-semibold text-blue-900 dark:text-blue-300">
                        {pct(done, members.length)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Teacher expandable items */}
        <div className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
          {filteredInspectTeachers.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              ไม่พบรายชื่อครูตามตัวกรองนี้
            </p>
          ) : (
            filteredInspectTeachers.map((t) => {
              const done = countDoneInspect(t.id);
              const allDone = inspectTasks.length > 0 && done === inspectTasks.length;
              const isOpen = expandAll || Boolean(openedIds[t.id]);

              return (
                <details
                  key={t.id}
                  open={isOpen}
                  onToggle={(e) => {
                    const el = e.currentTarget;
                    setOpenedIds((prev) => ({ ...prev, [t.id]: el.open }));
                  }}
                  className="py-3"
                >
                  <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm list-none">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-neutral-950 dark:text-neutral-100">
                        {t.name}
                      </span>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">
                        · {getGroupEmoji(t.group)} {t.group}
                      </span>
                    </div>
                    <span
                      className={`font-num text-xs font-semibold ${
                        allDone
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {allDone ? '✅' : '⏳'} ส่ง {done}/{inspectTasks.length} (
                      {pct(done, inspectTasks.length)}%)
                    </span>
                  </summary>

                  <div className="mt-2.5 space-y-2 pl-4">
                    {inspectTasks.length === 0 ? (
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        ยังไม่มีรายการงาน
                      </p>
                    ) : (
                      inspectTasks.map((k) => {
                        const subId = `${k.id}_${t.id}`;
                        const sub = submissions[subId];
                        const isEditingSub = editingSubId === subId;

                        return (
                          <div
                            key={k.id}
                            className="border-t border-neutral-100 pt-2 first:border-t-0 first:pt-0 dark:border-neutral-800/80"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs">
                                {sub ? (
                                  <>
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      ✅ {k.title}
                                    </span>{' '}
                                    <span className="text-neutral-500 dark:text-neutral-400">
                                      · {formatThaiDateTime(sub.at)}
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-neutral-500 dark:text-neutral-400">
                                    ❌ {k.title} — ยังไม่ส่ง
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    isEditingSub
                                      ? setEditingSubId(null)
                                      : openSubEditor(k.id, t.id)
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-0.5 text-[11px] font-medium text-blue-800 hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-blue-300 dark:hover:bg-neutral-700"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>{isEditingSub ? 'ปิด' : sub ? 'แก้ไข' : 'บันทึกงาน'}</span>
                                </button>
                                {sub && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSubmission(subId)}
                                    className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                                      confirmAction === `del_sub_${subId}`
                                        ? 'border-rose-600 bg-rose-600 text-white'
                                        : 'border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400'
                                    }`}
                                  >
                                    {confirmAction === `del_sub_${subId}`
                                      ? 'ยืนยันลบ?'
                                      : '🗑️ ลบ'}
                                  </button>
                                )}
                              </div>
                            </div>

                            {sub && !isEditingSub && (
                              <AttachmentList
                                submission={sub}
                                onPreviewImage={onPreviewImage}
                              />
                            )}

                            {isEditingSub && (
                              <div className="mt-2.5 space-y-2.5 rounded-lg border border-blue-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-950/70">
                                <div>
                                  <label className="mb-1 block text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                                    🔗 ลิงก์งาน (https://...)
                                  </label>
                                  <input
                                    type="url"
                                    value={subEditLink}
                                    onChange={(e) => setSubEditLink(e.target.value)}
                                    placeholder="https://drive.google.com/..."
                                    className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-950 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                                  />
                                </div>

                                {subEditExistingFiles.length > 0 && (
                                  <div className="space-y-1">
                                    <div className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                                      ไฟล์ที่แนบอยู่แล้ว:
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {subEditExistingFiles.map((f) => (
                                        <span
                                          key={f.id}
                                          className="inline-flex items-center gap-1.5 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                                        >
                                          <span className="max-w-[160px] truncate">
                                            {f.mimeType === 'application/pdf' ? '📄' : '🖼️'}{' '}
                                            {f.originalName}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setSubEditExistingFiles((prev) =>
                                                prev.filter((item) => item.id !== f.id),
                                              )
                                            }
                                            aria-label="นำไฟล์นี้ออก"
                                            className="rounded p-0.5 text-neutral-500 hover:text-rose-600"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div>
                                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-blue-400 bg-blue-50/70 px-3 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-100/70 dark:border-blue-500/40 dark:bg-neutral-900 dark:text-blue-300">
                                    <Upload className="h-3.5 w-3.5" />
                                    <span>เพิ่มรูปภาพ / PDF (รวมสูงสุด 5 ไฟล์)</span>
                                    <input
                                      type="file"
                                      accept="image/*,application/pdf"
                                      multiple
                                      className="sr-only"
                                      onChange={(e) => {
                                        handleSubFilePick(e.target.files);
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>

                                  {subEditDraftFiles.length > 0 && (
                                    <ul className="mt-1.5 space-y-1">
                                      {subEditDraftFiles.map((f, idx) => (
                                        <li
                                          key={`${f.name}-${idx}`}
                                          className="flex items-center justify-between gap-2 rounded border border-neutral-200 px-2.5 py-1 text-[11px] dark:border-neutral-700"
                                        >
                                          <span className="truncate">
                                            {f.type === 'application/pdf' ? '📄' : '🖼️'} {f.name}{' '}
                                            <span className="font-num text-neutral-500">
                                              ({formatBytes(f.size)})
                                            </span>
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setSubEditDraftFiles((prev) =>
                                                prev.filter((_, i) => i !== idx),
                                              )
                                            }
                                            className="text-neutral-500 hover:text-rose-600"
                                            aria-label="ลบไฟล์ใหม่"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <button
                                    type="button"
                                    disabled={subEditBusy}
                                    onClick={() => handleSaveSubmissionEdit(k, t.id)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-500 dark:hover:bg-blue-400"
                                  >
                                    {subEditBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                    <span>{subEditBusy ? 'กำลังบันทึก…' : '💾 บันทึก'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={subEditBusy}
                                    onClick={() => setEditingSubId(null)}
                                    className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                                  >
                                    ยกเลิก
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </details>
              );
            })
          )}
        </div>
      </section>

      {/* 3. Teacher Management & Import */}
      <section className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 sm:p-6 dark:border-blue-500/20 dark:bg-neutral-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-blue-950 dark:text-blue-300">
              👩‍🏫 จัดการรายชื่อครูและบุคลากร
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              เพิ่ม แก้ไข หรือลบรายชื่อบุคลากรรายคน และนำเข้าข้อมูลชุดใหญ่จากชีต name
            </p>
          </div>
          <span className="font-num text-xs font-semibold text-blue-800 dark:text-blue-300/90">
            <Users className="mr-1 inline h-3.5 w-3.5" />
            ปัจจุบัน {teachers.length} คน ใน {groups.length} กลุ่มสาระ
          </span>
        </div>

        {/* Add Single Teacher Form */}
        <form
          onSubmit={handleAddTeacher}
          className="mb-5 grid grid-cols-1 gap-3 rounded-lg border border-blue-900/10 bg-white/80 p-4 sm:grid-cols-12 dark:border-neutral-800 dark:bg-neutral-950/60"
        >
          <div className="sm:col-span-5">
            <label
              htmlFor="add-teacher-name"
              className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
            >
              ชื่อ-สกุล ครู / บุคลากร
            </label>
            <input
              id="add-teacher-name"
              type="text"
              value={newTeacherName}
              onChange={(e) => setNewTeacherName(e.target.value)}
              placeholder="เช่น นางสาวสมใจ ใจดี"
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
          </div>
          <div className="sm:col-span-4">
            <label
              htmlFor="add-teacher-group"
              className="mb-1 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
            >
              กลุ่มสาระ / สังกัด
            </label>
            <input
              id="add-teacher-group"
              type="text"
              list="admin-groups-datalist"
              value={newTeacherGroup}
              onChange={(e) => setNewTeacherGroup(e.target.value)}
              placeholder="เลือกหรือพิมพ์กลุ่มสาระ…"
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            />
            <datalist id="admin-groups-datalist">
              {groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </div>
          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              disabled={addingTeacher}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-500 dark:hover:bg-blue-400"
            >
              <UserPlus className="h-4 w-4" />
              <span>{addingTeacher ? 'กำลังเพิ่ม…' : 'เพิ่มรายชื่อ'}</span>
            </button>
          </div>
        </form>

        {/* Search & Edit/Delete Existing Teachers */}
        <div className="mb-6">
          <div className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                placeholder="ค้นหาชื่อครูเพื่อแก้ไขหรือลบ…"
                className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-9 pr-3 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>
            <select
              aria-label="กรองกลุ่มสาระรายชื่อครู"
              value={teacherFilterGroup}
              onChange={(e) => setTeacherFilterGroup(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            >
              <option value="">ทุกกลุ่มสาระ ({teachers.length} คน)</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {getGroupEmoji(g)} {g}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[360px] divide-y divide-neutral-200 overflow-y-auto rounded-lg border border-blue-900/15 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-950/60">
            {filteredManagedTeachers.length === 0 ? (
              <p className="py-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
                ไม่พบรายชื่อที่ค้นหา
              </p>
            ) : (
              filteredManagedTeachers.map((t) => {
                const isEditingT = editingTeacherId === t.id;
                if (isEditingT) {
                  return (
                    <div key={t.id} className="space-y-2.5 p-3">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={editTeacherName}
                          onChange={(e) => setEditTeacherName(e.target.value)}
                          placeholder="ชื่อ-สกุล"
                          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                        />
                        <input
                          type="text"
                          list="admin-groups-datalist"
                          value={editTeacherGroup}
                          onChange={(e) => setEditTeacherGroup(e.target.value)}
                          placeholder="กลุ่มสาระ / สังกัด"
                          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingTeacher}
                          onClick={() => handleSaveTeacherEdit(t.id)}
                          className="rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-500 dark:hover:bg-blue-400"
                        >
                          {savingTeacher ? 'กำลังบันทึก…' : '💾 บันทึก'}
                        </button>
                        <button
                          type="button"
                          disabled={savingTeacher}
                          onClick={() => setEditingTeacherId(null)}
                          className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-blue-50/70 dark:hover:bg-neutral-800/50"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-neutral-950 dark:text-neutral-100">
                        {t.name}
                      </span>{' '}
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">
                        · {getGroupEmoji(t.group)} {t.group}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTeacherId(t.id);
                          setEditTeacherName(t.name);
                          setEditTeacherGroup(t.group);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>แก้ไข</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTeacher(t.id)}
                        className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                          confirmAction === `del_teacher_${t.id}`
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40'
                        }`}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>
                          {confirmAction === `del_teacher_${t.id}` ? 'ยืนยันลบ?' : 'ลบ'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Bulk Import from Sheet */}
        <div className="border-t border-blue-900/15 pt-5 dark:border-neutral-800">
          <p className="mb-2 text-xs text-neutral-600 dark:text-neutral-400">
            นำเข้าหลายรายชื่อพร้อมกัน (คัดลอกจากชีต name วางที่นี่ บรรทัดละ 1 คน รูปแบบ:{' '}
            <b>ชื่อ-สกุล [Tab หรือ ,] กลุ่มสาระ</b>)
          </p>

          <textarea
            rows={3}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={'นางสมศรี ใจดี,ภาษาไทย\nนายสมชาย รักเรียน,คณิตศาสตร์'}
            className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
          />

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={importing || parsedImportRows.length === 0}
              onClick={handleImportTeachers}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-800 dark:bg-blue-500 dark:text-white dark:hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>📥 นำเข้ารายชื่อ</span>
              {parsedImportRows.length > 0 && (
                <span className="font-num">({parsedImportRows.length} คน)</span>
              )}
            </button>

            <button
              type="button"
              disabled={importing}
              onClick={handleSeedDefaultTeachers}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
            >
              <span>🔄 เติมรายชื่อตั้งต้นโรงเรียนท่าบ่อ</span>
            </button>

            <button
              type="button"
              onClick={handleClearAllTeachers}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                confirmAction === 'clear_all_teachers'
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40'
              }`}
            >
              <span>
                {confirmAction === 'clear_all_teachers'
                  ? '⚠️ กดอีกครั้งเพื่อลบรายชื่อทั้งหมด'
                  : '🗑️ ลบรายชื่อทั้งหมด'}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
