import { useMemo, useState } from 'react';
import { Search, RotateCcw } from 'lucide-react';
import type { Submission, TaskItem, Teacher } from '../types';
import { formatThaiDateTime, getGroupEmoji, pct } from '../utils/helpers';
import { AttachmentList } from './AttachmentList';

interface DashboardViewProps {
  teachers: Teacher[];
  tasks: TaskItem[];
  submissions: Record<string, Submission>;
  onPreviewImage: (url: string, title: string) => void;
}

export function DashboardView({
  teachers,
  tasks,
  submissions,
  onPreviewImage,
}: DashboardViewProps) {
  const [filterGroup, setFilterGroup] = useState('');
  const [filterTask, setFilterTask] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const groups = useMemo(() => {
    return [...new Set(teachers.map((t) => t.group))].sort((a, b) =>
      a.localeCompare(b, 'th'),
    );
  }, [teachers]);

  const activeTasks = useMemo(
    () => (filterTask ? tasks.filter((k) => k.id === filterTask) : tasks),
    [tasks, filterTask],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTeachers = useMemo(() => {
    return teachers
      .filter(
        (t) =>
          (!filterGroup || t.group === filterGroup) &&
          (!normalizedQuery || t.name.toLowerCase().includes(normalizedQuery)),
      )
      .sort(
        (a, b) =>
          a.group.localeCompare(b.group, 'th') || a.name.localeCompare(b.name, 'th'),
      );
  }, [teachers, filterGroup, normalizedQuery]);

  const countDoneForTeacher = (teacherId: string) =>
    activeTasks.filter((k) => Boolean(submissions[`${k.id}_${teacherId}`])).length;

  const totalExpected = filteredTeachers.length * activeTasks.length;
  const totalSubmitted = filteredTeachers.reduce(
    (sum, t) => sum + countDoneForTeacher(t.id),
    0,
  );
  const overallPct = pct(totalSubmitted, totalExpected);

  const completedTeachers = useMemo(
    () =>
      filteredTeachers.filter(
        (t) =>
          activeTasks.length > 0 && countDoneForTeacher(t.id) === activeTasks.length,
      ),
    [filteredTeachers, activeTasks, submissions],
  );

  const pendingTeachers = useMemo(
    () =>
      filteredTeachers.filter(
        (t) =>
          !(activeTasks.length > 0 && countDoneForTeacher(t.id) === activeTasks.length),
      ),
    [filteredTeachers, activeTasks, submissions],
  );

  const groupRows = useMemo(() => {
    const targetGroups = filterGroup ? [filterGroup] : groups;
    return targetGroups.map((grp) => {
      const members = teachers.filter(
        (t) =>
          t.group === grp &&
          (!normalizedQuery || t.name.toLowerCase().includes(normalizedQuery)),
      );
      const grpTotal = members.length * activeTasks.length;
      const grpGot = members.reduce((s, t) => s + countDoneForTeacher(t.id), 0);
      const grpFull = members.filter(
        (t) => activeTasks.length > 0 && countDoneForTeacher(t.id) === activeTasks.length,
      ).length;
      return {
        group: grp,
        teacherCount: members.length,
        fullCount: grpFull,
        gotCount: grpGot,
        expectedCount: grpTotal,
        percent: pct(grpGot, grpTotal),
      };
    });
  }, [filterGroup, groups, teachers, normalizedQuery, activeTasks, submissions]);

  const hasFilters = Boolean(filterGroup || filterTask || searchQuery);

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <section className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 sm:p-6 dark:border-blue-500/20 dark:bg-neutral-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-blue-950 dark:text-blue-300">
            🔍 กรองข้อมูลการส่งงาน
          </h2>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setFilterGroup('');
                setFilterTask('');
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-blue-100/70 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>ล้างตัวกรอง</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor="dash-group"
              className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
            >
              กลุ่มสาระการเรียนรู้
            </label>
            <select
              id="dash-group"
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            >
              <option value="">ทุกกลุ่มสาระ ({groups.length} กลุ่ม)</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {getGroupEmoji(g)} {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dash-task"
              className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
            >
              รายการงาน
            </label>
            <select
              id="dash-task"
              value={filterTask}
              onChange={(e) => setFilterTask(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            >
              <option value="">ทุกงาน ({tasks.length} งาน)</option>
              {tasks.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.title} (ภาคเรียนที่ {k.term}/{k.year})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dash-search"
              className="mb-1.5 block text-xs font-semibold text-neutral-600 dark:text-neutral-300"
            >
              ค้นหาชื่อครู (เพื่อดูงานและไฟล์แนบ)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                id="dash-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="พิมพ์ชื่อครู…"
                className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-9 pr-3.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 dark:border-blue-500/20 dark:bg-neutral-900">
          <div className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
            📈 ภาพรวมการส่งงาน
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-num text-3xl font-bold text-blue-950 dark:text-blue-400">
              {overallPct}%
            </span>
            <span className="font-num text-xs text-neutral-500 dark:text-neutral-400">
              {totalSubmitted}/{totalExpected} รายการ
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
            <div
              className="h-full bg-blue-700 transition-all duration-300 dark:bg-blue-400"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 dark:border-blue-500/20 dark:bg-neutral-900">
          <div className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
            👩‍🏫 ครูตามตัวกรอง
          </div>
          <div className="mt-2 font-num text-3xl font-bold text-neutral-950 dark:text-neutral-50">
            {filteredTeachers.length}{' '}
            <span className="text-base font-normal text-neutral-500 dark:text-neutral-400">
              คน
            </span>
          </div>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            ครอบคลุม {activeTasks.length} รายการงาน
          </p>
        </div>

        <div className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 dark:border-blue-500/20 dark:bg-neutral-900">
          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            ✅ {filterTask ? 'ส่งงานแล้ว' : 'ส่งครบทุกงาน'}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-num text-3xl font-bold text-emerald-600 dark:text-emerald-400">
              {completedTeachers.length}
            </span>
            <span className="text-sm text-neutral-500 dark:text-neutral-400">
              คน ({pct(completedTeachers.length, filteredTeachers.length)}%)
            </span>
          </div>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            ส่งเรียบร้อยตามเกณฑ์
          </p>
        </div>

        <div className="rounded-xl border border-blue-900/15 bg-blue-50 p-5 dark:border-blue-500/20 dark:bg-neutral-900">
          <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            ⏳ {filterTask ? 'ยังไม่ส่ง' : 'ยังส่งไม่ครบ'}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-num text-3xl font-bold text-rose-600 dark:text-rose-400">
              {pendingTeachers.length}
            </span>
            <span className="text-sm text-neutral-500 dark:text-neutral-400">
              คน ({pct(pendingTeachers.length, filteredTeachers.length)}%)
            </span>
          </div>
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            รอติดตามการส่งงาน
          </p>
        </div>
      </section>

      {/* Horizontal Teacher x Task Matrix Table */}
      <section className="rounded-xl border border-blue-900/15 bg-blue-50 dark:border-blue-500/20 dark:bg-neutral-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-5 py-4 sm:px-6 dark:border-neutral-800">
          <div>
            <h2 className="text-lg font-bold text-blue-950 dark:text-blue-300">
              📋 ตารางการส่งงานรายบุคคล ({filteredTeachers.length} คน · {activeTasks.length} งาน)
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              แสดงชื่อ-สกุล และรายการงานแต่ละงานของแต่ละคนตามแนวนอนตามตัวกรองปัจจุบัน
            </p>
          </div>
        </div>

        {filteredTeachers.length === 0 || activeTasks.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
            {filteredTeachers.length === 0
              ? 'ไม่พบรายชื่อครูตามตัวกรองที่เลือก'
              : 'ยังไม่มีรายการงานตามตัวกรองที่เลือก'}
          </p>
        ) : (
          <div className="max-h-[540px] overflow-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-20">
                <tr className="border-b border-blue-900/15 bg-blue-100 text-xs font-bold text-blue-950 dark:border-neutral-800 dark:bg-neutral-950 dark:text-blue-200">
                  <th className="w-12 px-3 py-3 text-center">ที่</th>
                  <th className="sticky left-0 z-30 min-w-[220px] border-r border-blue-900/15 bg-blue-100 px-4 py-3 dark:border-neutral-800 dark:bg-neutral-950">
                    ชื่อ-สกุล
                  </th>
                  {activeTasks.map((k) => (
                    <th
                      key={k.id}
                      className="min-w-[200px] border-r border-blue-900/10 px-4 py-3 last:border-r-0 dark:border-neutral-800"
                    >
                      <div className="font-bold text-blue-950 dark:text-blue-200">
                        📝 {k.title}
                      </div>
                      <div className="mt-0.5 text-[11px] font-normal text-neutral-600 dark:text-neutral-400">
                        ภาคเรียนที่ {k.term}/{k.year}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {filteredTeachers.map((t, idx) => (
                  <tr
                    key={t.id}
                    className="group hover:bg-blue-100/60 dark:hover:bg-neutral-800/60"
                  >
                    <td className="font-num px-3 py-3 text-center text-xs text-neutral-500 dark:text-neutral-400">
                      {idx + 1}
                    </td>
                    <td className="sticky left-0 z-10 border-r border-blue-900/10 bg-blue-50 px-4 py-3 align-top group-hover:bg-blue-100/90 dark:border-neutral-800 dark:bg-neutral-900 dark:group-hover:bg-neutral-800">
                      <div className="font-semibold text-neutral-950 dark:text-neutral-100">
                        {t.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                        {getGroupEmoji(t.group)} {t.group}
                      </div>
                    </td>
                    {activeTasks.map((k) => {
                      const sub = submissions[`${k.id}_${t.id}`];
                      return (
                        <td
                          key={k.id}
                          className="border-r border-blue-900/10 px-4 py-3 align-top last:border-r-0 dark:border-neutral-800"
                        >
                          {sub ? (
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                <span>✅ ส่งแล้ว</span>
                                <span className="font-num text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
                                  ({formatThaiDateTime(sub.at)})
                                </span>
                              </div>
                              <AttachmentList
                                submission={sub}
                                compact
                                onPreviewImage={onPreviewImage}
                              />
                            </div>
                          ) : (
                            <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                              ⏳ ยังไม่ส่ง
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Subject Group Summary Table */}
      <section className="rounded-xl border border-blue-900/15 bg-blue-50 dark:border-blue-500/20 dark:bg-neutral-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-5 py-4 sm:px-6 dark:border-neutral-800">
          <div>
            <h2 className="text-lg font-bold text-blue-950 dark:text-blue-300">
              📊 สรุปผลการส่งงานตามกลุ่มสาระ
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              คลิกที่กลุ่มสาระเพื่อกรองรายชื่อครูและงานที่ส่งเฉพาะกลุ่มนั้น
            </p>
          </div>
          {filterGroup && (
            <button
              type="button"
              onClick={() => setFilterGroup('')}
              className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              แสดงทุกกลุ่มสาระ
            </button>
          )}
        </div>

        {groupRows.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
            ไม่มีข้อมูลกลุ่มสาระตามตัวกรองนี้
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-blue-100/80 text-xs font-semibold text-blue-950 dark:border-neutral-800 dark:bg-neutral-950/60 dark:text-neutral-300">
                  <th className="px-5 py-3 sm:px-6">กลุ่มสาระ</th>
                  <th className="px-4 py-3 text-right">ครู (คน)</th>
                  <th className="px-4 py-3 text-right">ส่งครบ</th>
                  <th className="px-4 py-3 text-right">รายการส่ง</th>
                  <th className="px-4 py-3 text-right">ร้อยละ</th>
                  <th className="min-w-[140px] px-5 py-3 sm:px-6">ความคืบหน้า</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {groupRows.map((row) => (
                  <tr
                    key={row.group}
                    onClick={() =>
                      setFilterGroup((curr) => (curr === row.group ? '' : row.group))
                    }
                    className="cursor-pointer transition-colors hover:bg-blue-100/60 dark:hover:bg-neutral-800/60"
                  >
                    <td className="px-5 py-3 font-medium text-neutral-900 sm:px-6 dark:text-neutral-100">
                      <span className="mr-1.5" aria-hidden="true">
                        {getGroupEmoji(row.group)}
                      </span>
                      {row.group}
                    </td>
                    <td className="font-num px-4 py-3 text-right text-neutral-700 dark:text-neutral-300">
                      {row.teacherCount}
                    </td>
                    <td className="font-num px-4 py-3 text-right text-emerald-700 dark:text-emerald-400">
                      {row.fullCount}
                    </td>
                    <td className="font-num px-4 py-3 text-right text-neutral-600 dark:text-neutral-400">
                      {row.gotCount}/{row.expectedCount}
                    </td>
                    <td className="font-num px-4 py-3 text-right font-semibold text-neutral-900 dark:text-blue-300">
                      {row.percent}%
                    </td>
                    <td className="px-5 py-3 sm:px-6">
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                        <div
                          className={`h-full transition-all duration-300 ${
                            row.percent === 100 ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-blue-700 dark:bg-blue-400'
                          }`}
                          style={{ width: `${row.percent}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Two-Column Teacher Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Completed */}
        <section className="rounded-xl border border-blue-900/15 bg-blue-50 dark:border-blue-500/20 dark:bg-neutral-900">
          <div className="border-b border-neutral-200 px-5 py-4 sm:px-6 dark:border-neutral-800">
            <h2 className="text-base font-bold text-emerald-700 dark:text-emerald-400">
              ✅ {filterTask ? 'ส่งแล้ว' : 'ส่งครบทุกงาน'} ({completedTeachers.length} คน ·{' '}
              {pct(completedTeachers.length, filteredTeachers.length)}%)
            </h2>
          </div>
          {completedTeachers.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              ยังไม่มีรายชื่อในหมวดนี้
            </p>
          ) : (
            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full border-collapse text-left text-sm">
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {completedTeachers.map((t) => (
                    <tr
                      key={t.id}
                      className="hover:bg-blue-100/50 dark:hover:bg-neutral-800/50"
                    >
                      <td className="px-5 py-2.5 font-medium text-neutral-900 dark:text-neutral-100">
                        {t.name}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-neutral-500 dark:text-neutral-400">
                        {getGroupEmoji(t.group)} {t.group}
                      </td>
                      {!filterTask && (
                        <td className="font-num px-4 py-2.5 text-right text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {activeTasks.length}/{activeTasks.length}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Pending */}
        <section className="rounded-xl border border-blue-900/15 bg-blue-50 dark:border-blue-500/20 dark:bg-neutral-900">
          <div className="border-b border-neutral-200 px-5 py-4 sm:px-6 dark:border-neutral-800">
            <h2 className="text-base font-bold text-rose-600 dark:text-rose-400">
              ⏳ {filterTask ? 'ยังไม่ส่ง' : 'ยังส่งไม่ครบ'} ({pendingTeachers.length} คน ·{' '}
              {pct(pendingTeachers.length, filteredTeachers.length)}%)
            </h2>
          </div>
          {pendingTeachers.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-emerald-600 dark:text-emerald-400">
              🎉 ทุกคนส่งครบเรียบร้อยแล้ว!
            </p>
          ) : (
            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full border-collapse text-left text-sm">
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {pendingTeachers.map((t) => (
                    <tr
                      key={t.id}
                      className="hover:bg-blue-100/50 dark:hover:bg-neutral-800/50"
                    >
                      <td className="px-5 py-2.5 font-medium text-neutral-900 dark:text-neutral-100">
                        {t.name}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-neutral-500 dark:text-neutral-400">
                        {getGroupEmoji(t.group)} {t.group}
                      </td>
                      {!filterTask && (
                        <td className="font-num px-4 py-2.5 text-right text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                          {countDoneForTeacher(t.id)}/{activeTasks.length}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
