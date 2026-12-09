import { jsPDF } from 'jspdf';
import type { ReportSheetData } from '../types.ts';

function formatOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function downloadReportSheetPdf(report: ReportSheetData): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 16;

  // Header Band
  doc.setFillColor(15, 36, 71);
  doc.rect(margin, y, pageW - margin * 2, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.text(report.school.name.toUpperCase(), pageW / 2, y + 9, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(report.school.motto, pageW / 2, y + 14.5, { align: 'center' });
  doc.text(`${report.school.address}  |  ${report.school.phone}  |  ${report.school.email}`, pageW / 2, y + 20, { align: 'center' });

  y += 30;

  // Report Title
  doc.setTextColor(15, 36, 71);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    `TERMINAL ACADEMIC REPORT SHEET — ${report.academic.sessionName} (${report.academic.termName.toUpperCase()})`,
    pageW / 2,
    y,
    { align: 'center' }
  );

  y += 6;
  doc.setDrawColor(214, 211, 209);
  doc.rect(margin, y, pageW - margin * 2, 26);

  doc.setFontSize(8.5);
  doc.setTextColor(28, 25, 23);
  const leftX = margin + 4;
  const midX = margin + 96;

  doc.setFont('helvetica', 'bold');
  doc.text('Student Name:', leftX, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(report.student.fullName, leftX + 28, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.text('Admission No:', leftX, y + 12.5);
  doc.setFont('helvetica', 'normal');
  doc.text(report.student.admissionNumber, leftX + 28, y + 12.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Class & Arm:', leftX, y + 19);
  doc.setFont('helvetica', 'normal');
  doc.text(`${report.student.className} ${report.student.armName}`, leftX + 28, y + 19);

  doc.setFont('helvetica', 'bold');
  doc.text('Gender:', midX, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(report.student.gender, midX + 24, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.text('Attendance:', midX, y + 12.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${report.attendance.present} / ${report.attendance.total} days`, midX + 24, y + 12.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Next Term:', midX, y + 19);
  doc.setFont('helvetica', 'normal');
  doc.text(report.academic.nextTermBegins || 'To be announced', midX + 24, y + 19);

  y += 32;

  // Scores Table Header
  const colWidths = [74, 20, 20, 22, 18, 28];
  const headers = ['Subject', `CA (${report.academic.maxCa})`, `Exam (${report.academic.maxExam})`, 'Total (100)', 'Grade', 'Remark'];

  doc.setFillColor(243, 239, 231);
  doc.rect(margin, y, pageW - margin * 2, 8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 36, 71);

  let cx = margin;
  headers.forEach((h, idx) => {
    const align = idx === 0 || idx === 5 ? 'left' : 'center';
    const tx = align === 'left' ? cx + 3 : cx + colWidths[idx] / 2;
    doc.text(h, tx, y + 5.5, { align });
    cx += colWidths[idx];
  });
  y += 8;

  // Scores Rows
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(28, 25, 23);
  report.results.forEach((row, i) => {
    if (y > 250) {
      doc.addPage();
      y = 18;
    }
    if (i % 2 === 1) {
      doc.setFillColor(251, 249, 245);
      doc.rect(margin, y, pageW - margin * 2, 7.5, 'F');
    }
    doc.setDrawColor(231, 229, 228);
    doc.rect(margin, y, pageW - margin * 2, 7.5);

    const vals = [
      row.subjectName,
      String(row.caScore),
      String(row.examScore),
      String(row.totalScore),
      row.grade,
      row.remark,
    ];
    let rx = margin;
    vals.forEach((val, idx) => {
      const align = idx === 0 || idx === 5 ? 'left' : 'center';
      const tx = align === 'left' ? rx + 3 : rx + colWidths[idx] / 2;
      if (idx === 3 || idx === 4) doc.setFont('helvetica', 'bold');
      else doc.setFont('helvetica', 'normal');
      doc.text(val, tx, y + 5, { align });
      rx += colWidths[idx];
    });
    y += 7.5;
  });

  y += 6;

  // Summary Strip
  doc.setFillColor(245, 245, 244);
  doc.setDrawColor(214, 211, 209);
  doc.rect(margin, y, pageW - margin * 2, 16, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`Total Aggregate: ${report.summary.totalAggregate} / ${report.summary.maxObtainable}`, margin + 4, y + 6.5);
  doc.text(`Average Score: ${report.summary.averageScore}%`, margin + 72, y + 6.5);
  doc.text(`Subjects Passed: ${report.summary.subjectsPassed} / ${report.summary.subjectCount}`, margin + 125, y + 6.5);

  const posText =
    report.summary.showPosition && report.summary.classPosition
      ? `Class Position: ${formatOrdinal(report.summary.classPosition)} of ${report.summary.classTotalStudents}`
      : 'Class Position: Withheld by Policy';
  doc.text(posText, margin + 4, y + 12.5);
  doc.text(`Promotion Status: ${report.summary.promotionStatus || 'Mid-Session Assessment'}`, margin + 72, y + 12.5);

  y += 22;

  // Remarks
  doc.setFont('helvetica', 'bold');
  doc.text("Class Teacher's Remark:", margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(report.remarks.classTeacherComment || 'Consistent effort demonstrated throughout the term.', margin + 42, y, {
    maxWidth: pageW - margin * 2 - 44,
  });

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.text("Principal's Remark:", margin, y);
  doc.setFont('helvetica', 'normal');
  doc.text(report.remarks.principalComment || 'Commendable academic conduct.', margin + 42, y, {
    maxWidth: pageW - margin * 2 - 44,
  });

  y += 20;

  // Signatures
  doc.setDrawColor(120, 113, 108);
  doc.line(margin, y, margin + 55, y);
  doc.line(pageW - margin - 55, y, pageW - margin, y);
  doc.setFontSize(8);
  doc.text('Class Teacher Signature & Date', margin, y + 4.5);
  doc.text(`${report.school.principalName} (Principal)`, pageW - margin - 55, y + 4.5);

  const safeAdm = report.student.admissionNumber.replace(/[^A-Z0-9]/gi, '_');
  doc.save(`${safeAdm}_${report.academic.termName.replace(/\s+/g, '_')}_Result.pdf`);
}
