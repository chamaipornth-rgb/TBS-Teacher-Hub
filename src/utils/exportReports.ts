import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import type { Submission, TaskItem, Teacher } from '../types';
import { formatThaiDateTime, pct } from './helpers';

export interface ExportReportParams {
  teachers: Teacher[];
  tasks: TaskItem[];
  submissions: Record<string, Submission>;
  filterLabel: string;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportReportToExcel({
  teachers,
  tasks,
  submissions,
  filterLabel,
}: ExportReportParams): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ระบบส่งงาน ครูและบุคลากรทางการศึกษา โรงเรียนท่าบ่อ';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('รายงานส่งงาน', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  const colCount = 6 + tasks.length;

  // Title Row 1
  const titleRow = sheet.addRow([
    'ระบบส่งงาน ครูและบุคลากรทางการศึกษา โรงเรียนท่าบ่อ สพม.หนองคาย',
  ]);
  sheet.mergeCells(1, 1, 1, colCount);
  titleRow.height = 30;
  const titleCell = titleRow.getCell(1);
  titleCell.font = { name: 'Sarabun', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

  // Subtitle Row 2
  const nowStr = new Date().toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const subRow = sheet.addRow([
    `ตัวกรอง: ${filterLabel || 'ทั้งหมด'}  |  ส่งออกเมื่อ: ${nowStr}  |  จำนวนครู: ${teachers.length} คน`,
  ]);
  sheet.mergeCells(2, 1, 2, colCount);
  subRow.height = 22;
  const subCell = subRow.getCell(1);
  subCell.font = { name: 'Sarabun', size: 11, color: { argb: 'FF1E3A8A' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'center' };

  // Spacer Row 3
  sheet.addRow([]);

  // Header Row 4
  const headers = [
    'ที่',
    'ชื่อ-สกุล',
    'กลุ่มสาระการเรียนรู้',
    'ส่งแล้ว (งาน)',
    'ทั้งหมด (งาน)',
    'สถานะ',
    ...tasks.map((k) => `${k.title} (${k.term}/${k.year})`),
  ];
  const headerRow = sheet.addRow(headers);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Sarabun', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E40AF' } },
      bottom: { style: 'thin', color: { argb: 'FF1E40AF' } },
      left: { style: 'thin', color: { argb: 'FF1E40AF' } },
      right: { style: 'thin', color: { argb: 'FF1E40AF' } },
    };
  });

  // Data Rows
  teachers.forEach((t, idx) => {
    const doneCount = tasks.filter((k) => Boolean(submissions[`${k.id}_${t.id}`])).length;
    const isComplete = tasks.length > 0 && doneCount === tasks.length;
    const statusText = tasks.length === 0 ? '-' : isComplete ? 'ส่งครบ' : 'ยังไม่ส่ง/ไม่ครบ';

    const taskCells = tasks.map((k) => {
      const sub = submissions[`${k.id}_${t.id}`];
      if (!sub) return 'ยังไม่ส่ง';
      const parts = [`ส่งแล้ว (${formatThaiDateTime(sub.at)})`];
      if (sub.link) parts.push(sub.link);
      if (sub.files?.length) {
        parts.push(`ไฟล์ ${sub.files.length} ไฟล์`);
        for (const f of sub.files) {
          if (f.driveUrl) parts.push(f.driveUrl);
        }
      }
      return parts.join('\n');
    });

    const row = sheet.addRow([
      idx + 1,
      t.name,
      t.group,
      doneCount,
      tasks.length,
      statusText,
      ...taskCells,
    ]);
    row.height = 22;
    const zebraFill = idx % 2 === 1 ? 'FFEFF6FF' : 'FFFFFFFF';

    row.eachCell((cell, colNumber) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E5E5' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E5E5' } },
        left: { style: 'thin', color: { argb: 'FFE5E5E5' } },
        right: { style: 'thin', color: { argb: 'FFE5E5E5' } },
      };

      const isCenter = colNumber === 1 || colNumber === 4 || colNumber === 5 || colNumber === 6;
      cell.alignment = {
        vertical: 'middle',
        horizontal: isCenter ? 'center' : 'left',
        wrapText: colNumber > 6,
      };

      let fontColor = 'FF171717';
      let bold = false;
      if (colNumber === 6) {
        bold = true;
        fontColor = isComplete ? 'FF15803D' : 'FFB91C1C';
      } else if (colNumber > 6) {
        const val = String(cell.value || '');
        fontColor = val.startsWith('ส่งแล้ว') ? 'FF15803D' : 'FFB91C1C';
      }
      cell.font = { name: 'Sarabun', size: 11, bold, color: { argb: fontColor } };
    });
  });

  // Column Widths
  sheet.getColumn(1).width = 7;
  sheet.getColumn(2).width = 30;
  sheet.getColumn(3).width = 28;
  sheet.getColumn(4).width = 14;
  sheet.getColumn(5).width = 14;
  sheet.getColumn(6).width = 18;
  for (let c = 7; c <= colCount; c++) {
    sheet.getColumn(c).width = 32;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(
    blob,
    `รายงานส่งงาน_ครูและบุคลากรทางการศึกษา_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

export async function exportReportToPdf({
  teachers,
  tasks,
  submissions,
  filterLabel,
}: ExportReportParams): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  const logoImg = await loadImage('/thabo-logo.png');

  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN = 60;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const ROW_H = 40;
  const HEADER_H = 44;
  const FOOTER_H = 46;

  const totalFull = teachers.filter(
    (t) =>
      tasks.length > 0 &&
      tasks.filter((k) => Boolean(submissions[`${k.id}_${t.id}`])).length === tasks.length,
  ).length;
  const nowStr = new Date().toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  // Column x offsets & widths
  const cols = [
    { label: 'ที่', w: 58, align: 'center' as CanvasTextAlign },
    { label: 'ชื่อ-สกุล', w: 300, align: 'left' as CanvasTextAlign },
    { label: 'กลุ่มสาระ', w: 280, align: 'left' as CanvasTextAlign },
    { label: 'ส่งแล้ว', w: 112, align: 'center' as CanvasTextAlign },
    { label: 'สถานะ', w: 140, align: 'center' as CanvasTextAlign },
    { label: 'รายละเอียดงานที่ส่ง', w: CONTENT_W - (58 + 300 + 280 + 112 + 140), align: 'left' as CanvasTextAlign },
  ];

  // Calculate pagination
  const firstPageTopY = 250;
  const nextPageTopY = 120;
  const maxBottomY = PAGE_H - MARGIN - FOOTER_H;

  const firstPageRows = Math.max(
    1,
    Math.floor((maxBottomY - firstPageTopY - HEADER_H) / ROW_H),
  );
  const nextPageRows = Math.max(
    1,
    Math.floor((maxBottomY - nextPageTopY - HEADER_H) / ROW_H),
  );

  const chunks: Teacher[][] = [];
  if (teachers.length === 0) {
    chunks.push([]);
  } else {
    chunks.push(teachers.slice(0, firstPageRows));
    let offset = firstPageRows;
    while (offset < teachers.length) {
      chunks.push(teachers.slice(offset, offset + nextPageRows));
      offset += nextPageRows;
    }
  }

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = pdf.internal.pageSize.getHeight();

  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถสร้างเอกสาร PDF ได้');
  }

  let runningIndex = 0;
  chunks.forEach((pageTeachers, pageIdx) => {
    if (pageIdx > 0) pdf.addPage();

    // White Page Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    if (pageIdx === 0) {
      // School Blue Header Banner
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(MARGIN, MARGIN, CONTENT_W, 130);
      ctx.strokeStyle = '#1E3A8A';
      ctx.lineWidth = 2;
      ctx.strokeRect(MARGIN, MARGIN, CONTENT_W, 130);

      if (logoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(MARGIN + 62, MARGIN + 65, 44, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#1E3A8A';
        ctx.stroke();
        ctx.clip();
        ctx.drawImage(logoImg, MARGIN + 22, MARGIN + 25, 80, 80);
        ctx.restore();
      }

      const textStartX = logoImg ? MARGIN + 126 : MARGIN + 24;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '700 26px "Noto Sans Thai", sans-serif';
      ctx.fillText('ระบบส่งงาน ครูและบุคลากรทางการศึกษา', textStartX, MARGIN + 24);

      ctx.font = '600 18px "Noto Sans Thai", sans-serif';
      ctx.fillText(
        'โรงเรียนท่าบ่อ สำนักงานเขตพื้นที่การศึกษามัธยมศึกษาหนองคาย',
        textStartX,
        MARGIN + 62,
      );

      ctx.fillStyle = '#DBEAFE';
      ctx.font = '400 15px "Noto Sans Thai", sans-serif';
      ctx.fillText(
        `ตัวกรอง: ${filterLabel || 'ทั้งหมด'}  ·  ส่งออกเมื่อ ${nowStr}`,
        textStartX,
        MARGIN + 94,
      );

      // Summary Strip
      ctx.fillStyle = '#EFF6FF';
      ctx.fillRect(MARGIN, MARGIN + 142, CONTENT_W, 38);
      ctx.strokeStyle = '#BFDBFE';
      ctx.lineWidth = 1;
      ctx.strokeRect(MARGIN, MARGIN + 142, CONTENT_W, 38);

      ctx.fillStyle = '#0A0A0A';
      ctx.font = '600 16px "Noto Sans Thai", sans-serif';
      ctx.fillText(
        `สรุปผล: ส่งครบ ${totalFull} คน   |   ยังไม่ส่ง/ไม่ครบ ${teachers.length - totalFull} คน   |   ทั้งหมด ${teachers.length} คน (${pct(totalFull, teachers.length)}%)   |   จำนวนงาน ${tasks.length} งาน`,
        MARGIN + 16,
        MARGIN + 152,
      );
    } else {
      ctx.fillStyle = '#1E3A8A';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '700 18px "Noto Sans Thai", sans-serif';
      ctx.fillText(
        'รายงานการส่งงาน ครูและบุคลากรทางการศึกษา โรงเรียนท่าบ่อ (ต่อ)',
        MARGIN,
        MARGIN + 12,
      );
    }

    const startY = pageIdx === 0 ? firstPageTopY : nextPageTopY;

    // Table Header
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(MARGIN, startY, CONTENT_W, HEADER_H);

    let colX = MARGIN;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 16px "Noto Sans Thai", sans-serif';
    ctx.textBaseline = 'middle';
    cols.forEach((col) => {
      ctx.textAlign = col.align;
      const drawX = col.align === 'center' ? colX + col.w / 2 : colX + 10;
      ctx.fillText(col.label, drawX, startY + HEADER_H / 2);
      colX += col.w;
    });

    if (pageTeachers.length === 0) {
      ctx.fillStyle = '#525252';
      ctx.textAlign = 'center';
      ctx.font = '400 16px "Noto Sans Thai", sans-serif';
      ctx.fillText('ไม่พบข้อมูลครูตามตัวกรองที่เลือก', PAGE_W / 2, startY + HEADER_H + 36);
    }

    // Table Rows
    pageTeachers.forEach((t, rowIdx) => {
      runningIndex++;
      const rowY = startY + HEADER_H + rowIdx * ROW_H;
      const doneCount = tasks.filter((k) =>
        Boolean(submissions[`${k.id}_${t.id}`]),
      ).length;
      const isComplete = tasks.length > 0 && doneCount === tasks.length;

      ctx.fillStyle = rowIdx % 2 === 1 ? '#EFF6FF' : '#FFFFFF';
      ctx.fillRect(MARGIN, rowY, CONTENT_W, ROW_H);

      ctx.strokeStyle = '#E5E5E5';
      ctx.lineWidth = 1;
      ctx.strokeRect(MARGIN, rowY, CONTENT_W, ROW_H);

      const submittedTitles = tasks
        .filter((k) => Boolean(submissions[`${k.id}_${t.id}`]))
        .map((k) => k.title);
      const detailText =
        tasks.length === 0
          ? '-'
          : submittedTitles.length === 0
            ? 'ยังไม่ส่งงาน'
            : submittedTitles.join(', ');

      const rowValues = [
        String(runningIndex),
        t.name,
        t.group,
        `${doneCount}/${tasks.length}`,
        tasks.length === 0 ? '-' : isComplete ? 'ส่งครบ' : 'ยังไม่ครบ',
        detailText,
      ];

      let cx = MARGIN;
      cols.forEach((col, cIdx) => {
        ctx.textAlign = col.align;
        ctx.textBaseline = 'middle';
        if (cIdx === 4) {
          ctx.font = '700 15px "Noto Sans Thai", sans-serif';
          ctx.fillStyle = isComplete ? '#15803D' : '#B91C1C';
        } else {
          ctx.font = '400 15px "Noto Sans Thai", sans-serif';
          ctx.fillStyle = '#0A0A0A';
        }
        const drawX = col.align === 'center' ? cx + col.w / 2 : cx + 10;
        const safeTxt = truncateText(ctx, rowValues[cIdx], col.w - 18);
        ctx.fillText(safeTxt, drawX, rowY + ROW_H / 2);
        cx += col.w;
      });
    });

    // Footer Page Number
    ctx.fillStyle = '#525252';
    ctx.font = '400 14px "Noto Sans Thai", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      `หน้า ${pageIdx + 1} / ${chunks.length}`,
      PAGE_W - MARGIN,
      PAGE_H - MARGIN,
    );

    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH);
  });

  pdf.save(
    `รายงานส่งงาน_ครูและบุคลากรทางการศึกษา_${new Date().toISOString().slice(0, 10)}.pdf`,
  );
}
