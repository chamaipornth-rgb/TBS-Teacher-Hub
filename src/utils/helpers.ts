const GROUP_EMOJI_MAP: Record<string, string> = {
  'ผู้อำนวยการ': '🏛️',
  'รองผู้อำนวยการ': '👔',
  'ภาษาไทย': '📚',
  'คณิตศาสตร์': '📐',
  'วิทยาศาสตร์และเทคโนโลยี': '🔬',
  'ภาษาต่างประเทศ': '🌐',
  'การงานอาชีพ': '🛠️',
  'สังคมศึกษา ศาสนาและวัฒนธรรม': '🌏',
  'พลศึกษา': '⚽',
  'สุขศึกษาและพลศึกษา': '⚽',
  'ศิลปะ': '🎨',
  'แนะแนว': '🧭',
};

export function getGroupEmoji(group: string): string {
  return GROUP_EMOJI_MAP[group.trim()] || '📘';
}

export function pct(got: number, total: number): number {
  return total > 0 ? Math.round((got * 100) / total) : 0;
}

export function isValidHttpsUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatThaiDateTime(iso: string | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('th-TH', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function formatThaiDate(dateStr: string | undefined): string {
  if (!dateStr) return 'ไม่มีกำหนดส่ง';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function isDueOverdue(dateStr: string | undefined): boolean {
  if (!dateStr) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dateStr}T23:59:59`);
  return due.getTime() < today.getTime();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function shrinkImageFile(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            const nextName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
            resolve(new File([blob], nextName, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.82,
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}
