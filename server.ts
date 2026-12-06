import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { SEED_TEACHERS } from './src/data/seedTeachers.ts';
import type { TaskItem, Teacher, Submission, UploadedFileMeta } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface StoredFileRecord {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  folderName?: string;
}

interface StoreSchema {
  tasks: TaskItem[];
  teachers: Teacher[];
  submissions: Record<string, Submission>;
  files: Record<string, StoredFileRecord>;
  adminHash: string | null;
}

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

function createInitialStore(): StoreSchema {
  const teachers: Teacher[] = SEED_TEACHERS.map((t, index) => ({
    id: `t${String(index + 1).padStart(3, '0')}`,
    name: t.name,
    group: t.group,
  }));
  return {
    tasks: [],
    teachers,
    submissions: {},
    files: {},
    adminHash: null,
  };
}

function loadStore(): StoreSchema {
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    writeStoreSync(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      teachers: Array.isArray(parsed.teachers) ? parsed.teachers : [],
      submissions:
        parsed.submissions && typeof parsed.submissions === 'object'
          ? parsed.submissions
          : {},
      files:
        parsed.files && typeof parsed.files === 'object' ? parsed.files : {},
      adminHash: typeof parsed.adminHash === 'string' ? parsed.adminHash : null,
    };
  } catch {
    const initial = createInitialStore();
    writeStoreSync(initial);
    return initial;
  }
}

function writeStoreSync(data: StoreSchema): void {
  const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

let store: StoreSchema = loadStore();

function saveStore(): void {
  writeStoreSync(store);
}

function generateId(prefix = ''): string {
  return `${prefix}${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyScryptHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + 24 * 60 * 60 * 1000,
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;
  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { role?: string; exp?: number };
    return (
      decoded.role === 'admin' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function getBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบผู้ดูแลระบบก่อนดำเนินการ' });
    return;
  }
  next();
}

function getConfiguredEnvPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() || '';
}

function isValidHttpsUrl(urlStr: string): boolean {
  if (!urlStr) return false;
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeFolderName(raw: string): string {
  const cleaned = raw
    .replace(/[\x00-\x1f/\\<>:"|?*]/g, ' ')
    .replace(/\.\.+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .trim()
    .slice(0, 80);
  return cleaned || 'ทั่วไป';
}

function removeFileFromDisk(fileId: string): void {
  const rec = store.files[fileId];
  if (!rec) return;
  const resolved = path.resolve(UPLOADS_DIR, rec.filename);
  if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup failures for missing files
    }
  }
  delete store.files[fileId];
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, UPLOADS_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = MIME_TO_EXT[file.mimetype] || '.bin';
      const safeName = `${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}${ext}`;
      cb(null, safeName);
    },
  }),
  limits: {
    files: 5,
    fileSize: 15 * 1024 * 1024, // 15MB per file
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP, GIF) และไฟล์ PDF เท่านั้น'));
    }
  },
});

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/bootstrap', (_req, res) => {
  const sortedTasks = [...store.tasks].sort(
    (a, b) => (a.created || 0) - (b.created || 0),
  );
  res.json({
    tasks: sortedTasks,
    teachers: store.teachers,
    submissions: store.submissions,
  });
});

app.get('/api/admin/status', (req, res) => {
  const envPasscode = getConfiguredEnvPasscode();
  const hasEnvPasscode = Boolean(envPasscode);
  const needsSetup = !hasEnvPasscode && !store.adminHash;
  const authenticated = verifyAdminToken(getBearerToken(req));
  res.json({ hasEnvPasscode, needsSetup, authenticated });
});

app.post('/api/admin/claim', (req, res) => {
  const envPasscode = getConfiguredEnvPasscode();
  if (envPasscode || store.adminHash) {
    res.status(409).json({ error: 'ระบบตั้งค่ารหัสผ่านผู้ดูแลระบบไว้แล้ว' });
    return;
  }
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : 'admin';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (username !== 'admin') {
    res.status(400).json({ error: 'ชื่อผู้ใช้ผู้ดูแลระบบต้องเป็น admin' });
    return;
  }
  if (password.length < 4 || password.length > 100) {
    res.status(400).json({ error: 'รหัสผ่านต้องมีความยาว 4–100 ตัวอักษร' });
    return;
  }
  store.adminHash = hashPassword(password);
  saveStore();
  res.json({ token: signAdminToken() });
});

app.post('/api/admin/login', (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (username !== 'admin' || !password) {
    res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    return;
  }

  const envPasscode = getConfiguredEnvPasscode();
  let valid = false;
  if (envPasscode) {
    valid = timingSafeTextEqual(password, envPasscode);
  } else if (store.adminHash) {
    valid = verifyScryptHash(password, store.adminHash);
  } else {
    res.status(400).json({ error: 'กรุณาตั้งรหัสผ่านผู้ดูแลระบบครั้งแรกก่อนเข้าสู่ระบบ' });
    return;
  }

  if (!valid) {
    res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    return;
  }

  res.json({ token: signAdminToken() });
});

app.post('/api/upload', (req, res) => {
  upload.array('files', 5)(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'อัปโหลดไฟล์ไม่สำเร็จ' });
      return;
    }
    const uploadedFiles = (req.files as Express.Multer.File[]) || [];
    if (!uploadedFiles.length) {
      res.status(400).json({ error: 'ไม่พบไฟล์ที่อัปโหลด' });
      return;
    }

    const rawTaskId =
      typeof req.query.taskId === 'string'
        ? req.query.taskId.trim()
        : typeof req.body?.taskId === 'string'
          ? req.body.taskId.trim()
          : '';
    const matchedTask = rawTaskId
      ? store.tasks.find((t) => t.id === rawTaskId)
      : undefined;
    const folderLabel = matchedTask?.title || '';
    const folderSlug = folderLabel ? sanitizeFolderName(folderLabel) : '';

    let targetSubdir: string | null = null;
    if (folderSlug) {
      const candidateDir = path.resolve(UPLOADS_DIR, folderSlug);
      if (candidateDir.startsWith(UPLOADS_DIR + path.sep)) {
        fs.mkdirSync(candidateDir, { recursive: true });
        targetSubdir = candidateDir;
      }
    }

    const results: UploadedFileMeta[] = uploadedFiles.map((f) => {
      const id = path.parse(f.filename).name;
      let storedRelName = f.filename;

      if (targetSubdir && folderSlug) {
        const destPath = path.resolve(targetSubdir, f.filename);
        if (destPath.startsWith(UPLOADS_DIR + path.sep)) {
          fs.renameSync(f.path, destPath);
          storedRelName = `${folderSlug}/${f.filename}`;
        }
      }

      store.files[id] = {
        id,
        filename: storedRelName,
        originalName: f.originalname.slice(0, 180),
        mimeType: f.mimetype,
        size: f.size,
        ...(folderLabel ? { folderName: folderLabel } : {}),
      };
      return {
        id,
        originalName: f.originalname.slice(0, 180),
        mimeType: f.mimetype,
        size: f.size,
        url: `/api/files/${id}`,
        ...(folderLabel ? { folderName: folderLabel } : {}),
      };
    });
    saveStore();
    res.json({ files: results });
  });
});

app.get('/api/files/:id', (req, res) => {
  const id = String(req.params.id || '');
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    res.status(400).json({ error: 'รหัสไฟล์ไม่ถูกต้อง' });
    return;
  }
  const rec = store.files[id];
  if (!rec) {
    res.status(404).json({ error: 'ไม่พบไฟล์' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, rec.filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'ไม่พบไฟล์ในระบบ' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', rec.mimeType);
  res.sendFile(resolved);
});

app.post('/api/submissions', (req, res) => {
  const taskId = typeof req.body?.task === 'string' ? req.body.task.trim() : '';
  const teacherId = typeof req.body?.teacher === 'string' ? req.body.teacher.trim() : '';
  const link = typeof req.body?.link === 'string' ? req.body.link.trim() : '';
  const rawFiles = Array.isArray(req.body?.files) ? req.body.files : [];

  if (!taskId || !store.tasks.some((t) => t.id === taskId)) {
    res.status(404).json({ error: 'ไม่พบรายการงานที่ระบุ' });
    return;
  }
  if (!teacherId || !store.teachers.some((t) => t.id === teacherId)) {
    res.status(404).json({ error: 'ไม่พบรายชื่อครูที่ระบุ' });
    return;
  }
  if (link && !isValidHttpsUrl(link)) {
    res.status(400).json({ error: 'ลิงก์ต้องขึ้นต้นด้วย https:// เท่านั้น' });
    return;
  }

  const validatedFiles: UploadedFileMeta[] = [];
  for (const item of rawFiles.slice(0, 5)) {
    const fileId = typeof item?.id === 'string' ? item.id.trim() : '';
    const stored = store.files[fileId];
    if (stored) {
      validatedFiles.push({
        id: stored.id,
        originalName: stored.originalName,
        mimeType: stored.mimeType,
        size: stored.size,
        url: `/api/files/${stored.id}`,
        ...(stored.folderName ? { folderName: stored.folderName } : {}),
      });
    }
  }

  if (!link && validatedFiles.length === 0) {
    res.status(400).json({ error: 'กรุณาใส่ลิงก์หรือแนบไฟล์อย่างน้อย 1 อย่าง' });
    return;
  }

  const subId = `${taskId}_${teacherId}`;
  const prev = store.submissions[subId];
  if (prev?.files?.length) {
    const keepIds = new Set(validatedFiles.map((f) => f.id));
    for (const oldFile of prev.files) {
      if (!keepIds.has(oldFile.id)) {
        removeFileFromDisk(oldFile.id);
      }
    }
  }

  const submission: Submission = {
    id: subId,
    task: taskId,
    teacher: teacherId,
    at: new Date().toISOString(),
    link,
    files: validatedFiles,
  };
  store.submissions[subId] = submission;
  saveStore();
  res.json({ submission });
});

app.put('/api/submissions', requireAdmin, (req, res) => {
  const taskId = typeof req.body?.task === 'string' ? req.body.task.trim() : '';
  const teacherId = typeof req.body?.teacher === 'string' ? req.body.teacher.trim() : '';
  const link = typeof req.body?.link === 'string' ? req.body.link.trim() : '';
  const rawFiles = Array.isArray(req.body?.files) ? req.body.files : [];

  if (!taskId || !store.tasks.some((t) => t.id === taskId)) {
    res.status(404).json({ error: 'ไม่พบรายการงานที่ระบุ' });
    return;
  }
  if (!teacherId || !store.teachers.some((t) => t.id === teacherId)) {
    res.status(404).json({ error: 'ไม่พบรายชื่อครูที่ระบุ' });
    return;
  }
  if (link && !isValidHttpsUrl(link)) {
    res.status(400).json({ error: 'ลิงก์ต้องขึ้นต้นด้วย https:// เท่านั้น' });
    return;
  }

  const validatedFiles: UploadedFileMeta[] = [];
  for (const item of rawFiles.slice(0, 5)) {
    const fileId = typeof item?.id === 'string' ? item.id.trim() : '';
    const stored = store.files[fileId];
    if (stored) {
      validatedFiles.push({
        id: stored.id,
        originalName: stored.originalName,
        mimeType: stored.mimeType,
        size: stored.size,
        url: `/api/files/${stored.id}`,
        ...(stored.folderName ? { folderName: stored.folderName } : {}),
      });
    }
  }

  if (!link && validatedFiles.length === 0) {
    res.status(400).json({ error: 'กรุณาใส่ลิงก์หรือแนบไฟล์อย่างน้อย 1 อย่าง' });
    return;
  }

  const subId = `${taskId}_${teacherId}`;
  const prev = store.submissions[subId];
  if (prev?.files?.length) {
    const keepIds = new Set(validatedFiles.map((f) => f.id));
    for (const oldFile of prev.files) {
      if (!keepIds.has(oldFile.id)) {
        removeFileFromDisk(oldFile.id);
      }
    }
  }

  const submission: Submission = {
    id: subId,
    task: taskId,
    teacher: teacherId,
    at: new Date().toISOString(),
    link,
    files: validatedFiles,
  };
  store.submissions[subId] = submission;
  saveStore();
  res.json({ submission });
});

app.delete('/api/submissions/:id', (req, res) => {
  const id = String(req.params.id || '');
  const existing = store.submissions[id];
  if (!existing) {
    res.status(404).json({ error: 'ไม่พบข้อมูลการส่งงาน' });
    return;
  }
  for (const f of existing.files || []) {
    removeFileFromDisk(f.id);
  }
  delete store.submissions[id];
  saveStore();
  res.json({ deleted: id });
});

app.post('/api/tasks', requireAdmin, (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const due = typeof req.body?.due === 'string' ? req.body.due.trim() : '';
  const yearNum = Number(req.body?.year) || 2569;
  const termNum = Number(req.body?.term) === 1 ? 1 : 2;

  if (!title || title.length > 200) {
    res.status(400).json({ error: 'กรุณาระบุชื่องาน (ไม่เกิน 200 ตัวอักษร)' });
    return;
  }
  if (yearNum < 2500 || yearNum > 2700) {
    res.status(400).json({ error: 'ปีการศึกษาต้องอยู่ระหว่าง พ.ศ. 2500–2700' });
    return;
  }

  const task: TaskItem = {
    id: generateId('k'),
    title,
    due: due.slice(0, 20),
    year: Math.round(yearNum),
    term: termNum,
    created: Date.now(),
  };
  store.tasks.push(task);
  saveStore();
  res.json({ task });
});

app.put('/api/tasks/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const idx = store.tasks.findIndex((t) => t.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบงานที่ต้องการแก้ไข' });
    return;
  }
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const due = typeof req.body?.due === 'string' ? req.body.due.trim() : '';
  const yearNum = Number(req.body?.year) || store.tasks[idx].year;
  const termNum = Number(req.body?.term) === 1 ? 1 : 2;

  if (!title || title.length > 200) {
    res.status(400).json({ error: 'กรุณาระบุชื่องาน (ไม่เกิน 200 ตัวอักษร)' });
    return;
  }

  store.tasks[idx] = {
    ...store.tasks[idx],
    title,
    due: due.slice(0, 20),
    year: Math.min(2700, Math.max(2500, Math.round(yearNum))),
    term: termNum,
  };
  saveStore();
  res.json({ task: store.tasks[idx] });
});

app.delete('/api/tasks/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const idx = store.tasks.findIndex((t) => t.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบงานที่ต้องการลบ' });
    return;
  }
  store.tasks.splice(idx, 1);
  for (const [subKey, sub] of Object.entries(store.submissions)) {
    if (sub.task === id) {
      for (const f of sub.files || []) removeFileFromDisk(f.id);
      delete store.submissions[subKey];
    }
  }
  saveStore();
  res.json({ deleted: id });
});

app.post('/api/teachers', requireAdmin, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.replace(/\s+/g, ' ').trim() : '';
  const group = typeof req.body?.group === 'string' ? req.body.group.replace(/\s+/g, ' ').trim() : '';

  if (!name || name.length > 120) {
    res.status(400).json({ error: 'กรุณาระบุชื่อ-สกุล (ไม่เกิน 120 ตัวอักษร)' });
    return;
  }
  if (!group || group.length > 120) {
    res.status(400).json({ error: 'กรุณาระบุกลุ่มสาระ/สังกัด (ไม่เกิน 120 ตัวอักษร)' });
    return;
  }

  const key = `${name}|${group}`;
  const duplicate = store.teachers.some(
    (t) => `${t.name.replace(/\s+/g, ' ').trim()}|${t.group.trim()}` === key,
  );
  if (duplicate) {
    res.status(409).json({ error: 'มีรายชื่อนี้ในกลุ่มสาระดังกล่าวอยู่แล้ว' });
    return;
  }

  const teacher: Teacher = {
    id: generateId('t'),
    name,
    group,
  };
  store.teachers.push(teacher);
  saveStore();
  res.json({ teacher });
});

app.put('/api/teachers/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const idx = store.teachers.findIndex((t) => t.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบรายชื่อครูที่ต้องการแก้ไข' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.replace(/\s+/g, ' ').trim() : '';
  const group = typeof req.body?.group === 'string' ? req.body.group.replace(/\s+/g, ' ').trim() : '';

  if (!name || name.length > 120) {
    res.status(400).json({ error: 'กรุณาระบุชื่อ-สกุล (ไม่เกิน 120 ตัวอักษร)' });
    return;
  }
  if (!group || group.length > 120) {
    res.status(400).json({ error: 'กรุณาระบุกลุ่มสาระ/สังกัด (ไม่เกิน 120 ตัวอักษร)' });
    return;
  }

  const key = `${name}|${group}`;
  const duplicate = store.teachers.some(
    (t) => t.id !== id && `${t.name.replace(/\s+/g, ' ').trim()}|${t.group.trim()}` === key,
  );
  if (duplicate) {
    res.status(409).json({ error: 'มีรายชื่อนี้ในกลุ่มสาระดังกล่าวอยู่แล้ว' });
    return;
  }

  store.teachers[idx] = {
    ...store.teachers[idx],
    name,
    group,
  };
  saveStore();
  res.json({ teacher: store.teachers[idx] });
});

app.post('/api/teachers/import', requireAdmin, (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const existingKeys = new Set(store.teachers.map((t) => `${t.name}|${t.group}`));
  const added: Teacher[] = [];

  for (const row of rows) {
    const name = typeof row?.name === 'string' ? row.name.trim().slice(0, 120) : '';
    const group = typeof row?.group === 'string' ? row.group.trim().slice(0, 120) : '';
    if (!name || !group) continue;
    const key = `${name}|${group}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    const teacher: Teacher = {
      id: generateId('t'),
      name,
      group,
    };
    store.teachers.push(teacher);
    added.push(teacher);
  }

  saveStore();
  res.json({ addedCount: added.length, teachers: store.teachers });
});

app.post('/api/teachers/seed', requireAdmin, (_req, res) => {
  const existingKeys = new Set(store.teachers.map((t) => `${t.name}|${t.group}`));
  let addedCount = 0;
  for (const row of SEED_TEACHERS) {
    const key = `${row.name}|${row.group}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      store.teachers.push({
        id: generateId('t'),
        name: row.name,
        group: row.group,
      });
      addedCount++;
    }
  }
  saveStore();
  res.json({ addedCount, teachers: store.teachers });
});

app.delete('/api/teachers/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const idx = store.teachers.findIndex((t) => t.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'ไม่พบรายชื่อครู' });
    return;
  }
  store.teachers.splice(idx, 1);
  for (const [subKey, sub] of Object.entries(store.submissions)) {
    if (sub.teacher === id) {
      for (const f of sub.files || []) removeFileFromDisk(f.id);
      delete store.submissions[subKey];
    }
  }
  saveStore();
  res.json({ deleted: id });
});

app.delete('/api/teachers', requireAdmin, (_req, res) => {
  store.teachers = [];
  for (const sub of Object.values(store.submissions)) {
    for (const f of sub.files || []) removeFileFromDisk(f.id);
  }
  store.submissions = {};
  saveStore();
  res.json({ cleared: true });
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
