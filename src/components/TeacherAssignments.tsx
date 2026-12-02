import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, Clock, Download, FileText, Trash2, Upload } from 'lucide-react';
import type { AssignmentMaterial, AssignmentSubmission, UserSession } from '../types';
import {
  createAssignment,
  defaultClosesAtLocal,
  deleteAssignment,
  deleteAssignmentSubmission,
  downloadAssignment,
  downloadSubmission,
  extendAssignmentDeadline,
  fetchAssignmentSubmissions,
  fetchAssignments,
  formatAssignmentTime,
  formatFileSize,
  isAssignmentClosed,
  toDatetimeLocalValue,
} from '../services/assignmentService';

interface TeacherAssignmentsProps {
  classId: string;
  session: UserSession;
  showToast: (type: 'success' | 'error', message: string) => void;
  readOnly?: boolean;
}

function UploadProgress({ percent }: { percent: number }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs font-semibold text-indigo-700">
        <span>Uploading file...</span>
        <span>{percent}%</span>
      </div>
      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
        <div
          className="h-full bg-indigo-600 rounded-full transition-[width] duration-150"
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </div>
    </div>
  );
}

export const TeacherAssignments: React.FC<TeacherAssignmentsProps> = ({
  classId,
  session,
  showToast,
  readOnly = false,
}) => {
  const [assignments, setAssignments] = useState<AssignmentMaterial[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [submissionToDelete, setSubmissionToDelete] = useState<AssignmentSubmission | null>(null);
  const [deletingSubmissionId, setDeletingSubmissionId] = useState<string | null>(null);
  const [deadlineValues, setDeadlineValues] = useState<Record<string, string>>({});
  const [savingDeadlineId, setSavingDeadlineId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [closesAt, setClosesAt] = useState(defaultClosesAtLocal);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const loadAssignments = async () => {
    setIsLoading(true);
    try {
      const [assignmentList, submissionList] = await Promise.all([
        fetchAssignments(),
        fetchAssignmentSubmissions(),
      ]);
      setAssignments(assignmentList.filter((item) => item.classId === classId));
      setSubmissions(submissionList);
    } catch (err) {
      console.error('Failed to load assignments:', err);
      showToast('error', 'Failed to load assignments.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadAssignments();
  }, [classId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const submissionsByAssignment = useMemo(() => {
    const map: Record<string, AssignmentSubmission[]> = {};
    submissions.forEach((item) => {
      map[item.assignmentId] = map[item.assignmentId] || [];
      map[item.assignmentId].push(item);
    });
    return map;
  }, [submissions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!file) {
      setError('Please choose a document or slides file to upload.');
      return;
    }

    try {
      setIsSubmitting(true);
      setUploadPercent(file ? 1 : 0);
      const created = await createAssignment({
        title,
        description,
        file,
        uploadedBy: session.name,
        closesAt,
        classId,
        onProgress: setUploadPercent,
      });
      setAssignments((prev) => [created, ...prev]);
      setTitle('');
      setDescription('');
      setClosesAt(defaultClosesAtLocal());
      setFile(null);
      setUploadPercent(0);
      setCreateModalOpen(false);
      showToast('success', `"${created.title}" created successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload assignment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownload = async (assignment: AssignmentMaterial) => {
    try {
      await downloadAssignment(assignment);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to download file.');
    }
  };

  const handleDownloadSubmission = async (submission: AssignmentSubmission) => {
    try {
      await downloadSubmission(submission);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to download submission.');
    }
  };

  const handleDelete = async (assignment: AssignmentMaterial) => {
    try {
      setDeletingId(assignment.id);
      await deleteAssignment(assignment.id);
      setAssignments((prev) => prev.filter((item) => item.id !== assignment.id));
      setSubmissions((prev) => prev.filter((item) => item.assignmentId !== assignment.id));
      showToast('success', `"${assignment.title}" removed.`);
    } catch (err) {
      console.error(err);
      showToast('error', 'Failed to delete assignment.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteSubmission = async () => {
    if (!submissionToDelete) return;
    try {
      setDeletingSubmissionId(submissionToDelete.id);
      await deleteAssignmentSubmission(submissionToDelete);
      setSubmissions((prev) => prev.filter((item) => item.id !== submissionToDelete.id));
      showToast('success', `${submissionToDelete.studentName}'s submission removed.`);
      setSubmissionToDelete(null);
    } catch (err) {
      console.error(err);
      showToast('error', 'Failed to delete this submission.');
    } finally {
      setDeletingSubmissionId(null);
    }
  };

  const handleExtendDeadline = async (assignment: AssignmentMaterial) => {
    try {
      setSavingDeadlineId(assignment.id);
      const updated = await extendAssignmentDeadline(assignment.id, deadlineValues[assignment.id] || toDatetimeLocalValue(assignment.closesAt));
      setAssignments((prev) => prev.map((item) => item.id === updated.id ? updated : item));
      showToast('success', `Deadline updated for "${assignment.title}".`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update deadline.');
    } finally {
      setSavingDeadlineId(null);
    }
  };

  return (
    <div id="teacher-assignments" className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">Submissions</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {readOnly ? 'Review course files and download student submissions.' : 'Create an assignment with an optional reference file and description.'}
        </p>
      </div>

      {!readOnly && <div className="flex justify-end">
        <button type="button" onClick={() => { setError(null); setCreateModalOpen(true); }} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
          <Upload className="h-4 w-4" /> Create submission
        </button>
      </div>}

      {createModalOpen && !readOnly && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
      <div className="my-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Upload className="w-4 h-4 text-indigo-600" /> Create submission
          </h3>
          <button type="button" disabled={isSubmitting} onClick={() => setCreateModalOpen(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
        </div>

        {error && (
          <div className="mb-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="assignment-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Title
            </label>
            <input
              id="assignment-title"
              type="text"
              required
              placeholder="e.g. Week 3 Lab Assignment"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="assignment-file" className="block text-xs font-semibold text-slate-700 mb-1">
              Optional reference file
            </label>
            <label
              htmlFor="assignment-file"
              className="flex items-center justify-between gap-3 w-full px-3 py-3 bg-slate-50 border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-100"
            >
              <span className="text-xs text-slate-600 truncate">
                {file ? `${file.name} · ${formatFileSize(file.size)}` : 'Optional: PDF, Word, Excel, PowerPoint, image, or ZIP'}
              </span>
              <span className="shrink-0 text-[11px] font-semibold text-indigo-700">Browse</span>
            </label>
            <input
              id="assignment-file"
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.xlsm,.ppt,.pptx,.odp,.odt,.png,.jpg,.jpeg,.zip"
              className="sr-only"
              disabled={isSubmitting}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>

          <div>
            <label htmlFor="assignment-closes-at" className="block text-xs font-semibold text-slate-700 mb-1">
              Student submission closes
            </label>
            <input
              id="assignment-closes-at"
              type="datetime-local"
              required
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              After this date and time students cannot submit their work. A reference file and description are optional.
            </p>
          </div>

          <div>
            <label htmlFor="assignment-description" className="block text-xs font-semibold text-slate-700 mb-1">
              Description
            </label>
            <textarea
              id="assignment-description"
              rows={4}
              placeholder="Optional instructions for students..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSubmitting}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y disabled:opacity-60"
            />
          </div>

          {isSubmitting && <UploadProgress percent={uploadPercent} />}

          <div className="flex justify-end">
            <button
              id="btn-upload-assignment"
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isSubmitting ? (file ? `Uploading ${uploadPercent}%` : 'Creating...') : 'Create assignment'}</span>
            </button>
          </div>
        </form>
      </div></div>}

      {selectedAssignmentId && assignments.some((item) => item.id === selectedAssignmentId) ? (() => {
        const assignment = assignments.find((item) => item.id === selectedAssignmentId)!;
        const related = submissionsByAssignment[assignment.id] || [];
        const closed = isAssignmentClosed(assignment, now);
        return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <button type="button" onClick={() => setSelectedAssignmentId(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900"><ArrowLeft className="h-4 w-4" /> Back to submissions</button>
            {!readOnly && <button type="button" disabled={deletingId === assignment.id} onClick={() => void handleDelete(assignment)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /> Delete</button>}
          </div>
          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0"><h3 className="text-lg font-bold text-slate-900">{assignment.title}</h3><p className="mt-1 text-xs text-slate-500">{assignment.description || 'No instructions provided.'}</p></div>
              <span className={`rounded-md border px-2 py-1 text-[10px] font-bold uppercase ${closed ? 'border-slate-200 bg-slate-100 text-slate-600' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{closed ? 'Closed' : 'Open'}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
              <div className="text-xs text-slate-600"><span className="font-semibold text-slate-800">Deadline</span><br />{assignment.closesAt ? formatAssignmentTime(assignment.closesAt) : 'Not set'}<span className="mt-1 block text-[11px] text-slate-400">Created {formatAssignmentTime(assignment.createdAt)}</span></div>
              {assignment.fileUrl && <button type="button" onClick={() => void handleDownload(assignment)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"><Download className="h-3.5 w-3.5" /> Reference file</button>}
            </div>
            {!readOnly && <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-semibold text-slate-700" htmlFor={`deadline-${assignment.id}`}>New deadline</label>
              <input id={`deadline-${assignment.id}`} type="datetime-local" min={toDatetimeLocalValue(new Date())} value={deadlineValues[assignment.id] ?? toDatetimeLocalValue(assignment.closesAt)} onChange={(event) => setDeadlineValues((prev) => ({ ...prev, [assignment.id]: event.target.value }))} disabled={savingDeadlineId === assignment.id} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700" />
              <button type="button" onClick={() => void handleExtendDeadline(assignment)} disabled={savingDeadlineId === assignment.id} className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">{savingDeadlineId === assignment.id ? 'Saving...' : 'Extend deadline'}</button>
            </div>}
            <div>
              <h4 className="mb-3 text-sm font-bold text-slate-900">Student submissions <span className="text-slate-400">({related.length})</span></h4>
              {related.length === 0 ? <p className="rounded-lg bg-slate-50 p-4 text-xs text-slate-500">No student work submitted yet.</p> : <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">{related.map((submission) => <li key={submission.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><p className="truncate text-xs font-bold text-slate-900">{submission.studentName}</p><p className="mt-0.5 break-all text-xs text-slate-600">{submission.fileName}</p><p className="mt-0.5 text-[10px] text-slate-400">Submitted {formatAssignmentTime(submission.submittedAt)}</p></div>
                <span className="flex shrink-0 items-center gap-2 self-end sm:self-auto"><button type="button" onClick={() => void handleDownloadSubmission(submission)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"><Download className="h-3.5 w-3.5" /> Download file</button>{!readOnly && <button type="button" onClick={() => setSubmissionToDelete(submission)} aria-label={`Delete ${submission.studentName}'s submission`} title={`Delete ${submission.studentName}'s submission`} className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}</span>
              </li>)}</ul>}
            </div>
          </div>
        </section>;
      })() : <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Submissions</h3>
        </div>
        {isLoading ? (
          <div className="p-12 text-center">
            <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-xs text-slate-500">Loading submissions...</p>
          </div>
        ) : assignments.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-800">No submissions yet</p>
            <p className="text-xs text-slate-400 mt-1">Upload a document or slides file for students to download.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {assignments.map((assignment) => {
              const closed = isAssignmentClosed(assignment, now);
              return (
                <li key={assignment.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <button type="button" onClick={() => setSelectedAssignmentId(assignment.id)} className="min-w-0 flex-1 text-left">
                    <span className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-bold text-slate-900">{assignment.title}</span><span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${closed ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-800'}`}>{closed ? 'Closed' : 'Open'}</span></span>
                    <span className="mt-1 block text-xs text-slate-500">Deadline: {assignment.closesAt ? formatAssignmentTime(assignment.closesAt) : 'Not set'} · {submissionsByAssignment[assignment.id]?.length || 0} submissions</span>
                  </button>
                  <button type="button" onClick={() => setSelectedAssignmentId(assignment.id)} className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">View details</button>
                </li>
              );
            })}
          </ul>
        )}
      </div>}
      {submissionToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">Delete this submission?</h3>
            <p className="mt-2 text-xs text-slate-600">
              {submissionToDelete.studentName}'s file “{submissionToDelete.fileName}” will be removed from the course submissions.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={!!deletingSubmissionId} onClick={() => setSubmissionToDelete(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={!!deletingSubmissionId} onClick={() => void handleDeleteSubmission()} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{deletingSubmissionId ? 'Deleting...' : 'Delete submission'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
