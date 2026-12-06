export interface Teacher {
  id: string;
  name: string;
  group: string;
}

export interface TaskItem {
  id: string;
  title: string;
  due: string;
  year: number;
  term: 1 | 2;
  created: number;
}

export interface UploadedFileMeta {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  folderName?: string;
}

export interface Submission {
  id: string; // `${taskId}_${teacherId}`
  task: string;
  teacher: string;
  at: string;
  link: string;
  files: UploadedFileMeta[];
}

export interface AdminStatus {
  hasEnvPasscode: boolean;
  needsSetup: boolean;
  authenticated: boolean;
}

export interface BootstrapPayload {
  tasks: TaskItem[];
  teachers: Teacher[];
  submissions: Record<string, Submission>;
}
