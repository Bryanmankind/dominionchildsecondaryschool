import { Download, Printer, ShieldCheck } from 'lucide-react';
import { downloadReportSheetPdf } from '../lib/pdfReport.ts';
import type { ReportSheetData } from '../types.ts';

interface ResultSheetProps {
  report: ReportSheetData;
  pinStatus?: { usesCount: number; maxUses: number; expiresAt: string } | null;
}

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

export default function ResultSheet({ report, pinStatus }: ResultSheetProps) {
  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-[#F3EFE7] border border-stone-200 rounded-lg px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-stone-700">
          <ShieldCheck className="w-4 h-4 text-[#14532D] shrink-0" />
          <span>
            Verified Official Transcript · {report.academic.sessionName} · {report.academic.termName}
            {pinStatus ? ` · PIN Usage ${pinStatus.usesCount}/${pinStatus.maxUses}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-stone-800 bg-white border border-stone-300 rounded-md hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Result Sheet
          </button>
          <button
            type="button"
            onClick={() => downloadReportSheetPdf(report)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F2447] rounded-md hover:bg-[#173568] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
        </div>
      </div>

      <article className="print-only-sheet bg-white border border-stone-300 rounded-lg p-6 md:p-8 shadow-sm text-stone-900">
        {/* School Crest & Letterhead */}
        <header className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-5 border-b-2 border-[#0F2447]">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <img
              src={report.school.crestUrl || '/src/assets/images/school_crest_1796764923129.jpg'}
              alt={`${report.school.name} Crest`}
              referrerPolicy="no-referrer"
              className="w-16 h-16 object-contain rounded border border-stone-200 bg-white p-1 shrink-0"
            />
            <div>
              <h2 className="font-display text-xl md:text-2xl font-bold text-[#0F2447] tracking-tight">
                {report.school.name}
              </h2>
              <p className="text-xs italic text-[#8C6229] font-medium mt-0.5">{report.school.motto}</p>
              <p className="text-xs text-stone-600 mt-1">
                {report.school.address} · {report.school.phone} · {report.school.email}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {report.student.passportUrl ? (
              <img
                src={report.student.passportUrl}
                alt={report.student.fullName}
                referrerPolicy="no-referrer"
                className="w-20 h-24 object-cover rounded border border-stone-300"
              />
            ) : (
              <div className="w-20 h-24 rounded border border-stone-300 bg-[#F3EFE7] flex flex-col items-center justify-center text-center px-1">
                <span className="font-display text-lg font-bold text-[#0F2447]">
                  {report.student.firstName[0]}
                  {report.student.lastName[0]}
                </span>
                <span className="text-[10px] text-stone-500 mt-0.5">Passport</span>
              </div>
            )}
          </div>
        </header>

        <div className="py-3 border-b border-stone-200 text-center">
          <h3 className="text-sm font-bold tracking-wide uppercase text-[#0F2447]">
            Terminal Academic Report Sheet — {report.academic.sessionName} · {report.academic.termName}
          </h3>
        </div>

        {/* Student & Attendance Metadata Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5 py-4 border-b border-stone-200 text-xs">
          <div>
            <span className="text-stone-500">Student Name:</span>{' '}
            <span className="font-semibold text-stone-900">{report.student.fullName}</span>
          </div>
          <div>
            <span className="text-stone-500">Admission No:</span>{' '}
            <span className="font-mono font-semibold text-stone-900 tabular-nums">{report.student.admissionNumber}</span>
          </div>
          <div>
            <span className="text-stone-500">Class & Arm:</span>{' '}
            <span className="font-semibold text-stone-900">
              {report.student.className} {report.student.armName}
            </span>
          </div>
          <div>
            <span className="text-stone-500">Gender:</span>{' '}
            <span className="font-medium text-stone-900">{report.student.gender}</span>
          </div>
          <div>
            <span className="text-stone-500">Attendance:</span>{' '}
            <span className="font-mono font-semibold text-stone-900 tabular-nums">
              {report.attendance.present} / {report.attendance.total} Days
            </span>
          </div>
          <div>
            <span className="text-stone-500">Next Term Begins:</span>{' '}
            <span className="font-medium text-stone-900">{report.academic.nextTermBegins || 'To be announced'}</span>
          </div>
        </section>

        {/* Subject Scores Table */}
        <section className="py-4 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-[#F3EFE7] text-[#0F2447] border-y border-stone-300">
                <th className="text-left py-2.5 px-3 font-semibold">Subject</th>
                <th className="text-right py-2.5 px-3 font-semibold tabular-nums">CA ({report.academic.maxCa})</th>
                <th className="text-right py-2.5 px-3 font-semibold tabular-nums">Exam ({report.academic.maxExam})</th>
                <th className="text-right py-2.5 px-3 font-semibold tabular-nums">Total (100)</th>
                <th className="text-center py-2.5 px-3 font-semibold">Grade</th>
                <th className="text-left py-2.5 px-3 font-semibold">Subject Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {report.results.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50/70">
                  <td className="py-2.5 px-3 font-medium text-stone-900">
                    {r.subjectName}
                    <span className="text-stone-400 font-mono ml-2 text-[11px]">{r.subjectCode}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-700">{r.caScore}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-700">{r.examScore}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-stone-900">
                    {r.totalScore}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-bold text-[#0F2447]">{r.grade}</td>
                  <td className="py-2.5 px-3 text-stone-700">{r.remark}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Summary Metrics */}
        <section className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-4 px-4 bg-[#FBF9F5] border border-stone-200 rounded text-xs">
          <div>
            <p className="text-stone-500">Total Aggregate</p>
            <p className="font-mono font-bold text-base text-[#0F2447] tabular-nums mt-0.5">
              {report.summary.totalAggregate}
              <span className="text-xs font-normal text-stone-500"> / {report.summary.maxObtainable}</span>
            </p>
          </div>
          <div>
            <p className="text-stone-500">Average Score</p>
            <p className="font-mono font-bold text-base text-[#0F2447] tabular-nums mt-0.5">
              {report.summary.averageScore}%
            </p>
          </div>
          <div>
            <p className="text-stone-500">Subjects Passed</p>
            <p className="font-mono font-bold text-base text-stone-900 tabular-nums mt-0.5">
              {report.summary.subjectsPassed} / {report.summary.subjectCount}
            </p>
          </div>
          <div>
            <p className="text-stone-500">Class Position</p>
            <p className="font-mono font-bold text-base text-stone-900 tabular-nums mt-0.5">
              {report.summary.showPosition && report.summary.classPosition
                ? `${formatOrdinal(report.summary.classPosition)} of ${report.summary.classTotalStudents}`
                : 'Not Displayed'}
            </p>
          </div>
          <div>
            <p className="text-stone-500">Promotion Status</p>
            <p className="font-semibold text-sm text-[#14532D] mt-0.5">
              {report.summary.promotionStatus || 'Mid-Session'}
            </p>
          </div>
        </section>

        {/* Remarks & Signatures */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4 border-b border-stone-200 text-xs">
          <div className="p-3 border border-stone-200 rounded bg-white">
            <p className="font-semibold text-[#0F2447] mb-1">Class Teacher&apos;s Remark</p>
            <p className="text-stone-700 leading-relaxed">
              {report.remarks.classTeacherComment || 'Attentive in lessons and courteous to peers.'}
            </p>
          </div>
          <div className="p-3 border border-stone-200 rounded bg-white">
            <p className="font-semibold text-[#0F2447] mb-1">Principal&apos;s Remark</p>
            <p className="text-stone-700 leading-relaxed">
              {report.remarks.principalComment || 'Satisfactory academic standing. Keep striving for distinction.'}
            </p>
          </div>
        </section>

        {/* Grading Key */}
        <section className="py-3 border-b border-stone-200">
          <p className="text-[11px] font-semibold text-stone-600 mb-1.5">Official Grading Scale</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-600">
            {report.gradingScales.map((g) => (
              <span key={g.id} className="font-mono tabular-nums">
                <strong className="text-stone-900">{g.grade}</strong> ({g.min_score}–{g.max_score}: {g.description})
              </span>
            ))}
          </div>
        </section>

        {/* Signatures */}
        <footer className="grid grid-cols-2 gap-8 pt-10 text-xs text-stone-700">
          <div>
            <div className="border-t border-stone-400 pt-2">
              <p className="font-semibold text-stone-900">Class Teacher&apos;s Signature & Date</p>
              <p className="text-[11px] text-stone-500">Academic Assessment Verification</p>
            </div>
          </div>
          <div className="text-right">
            <div className="border-t border-stone-400 pt-2 inline-block min-w-[220px] text-left sm:text-right">
              <p className="font-semibold text-stone-900">{report.school.principalName}</p>
              <p className="text-[11px] text-stone-500">Principal&apos;s Authorized Signature & School Stamp</p>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
