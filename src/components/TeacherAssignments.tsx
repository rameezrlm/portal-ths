import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Clock, Download, FileText, Trash2, Upload } from 'lucide-react';
import type { AssignmentMaterial, AssignmentSubmission, UserSession } from '../types';
import {
  createAssignment,
  defaultClosesAtLocal,
  deleteAssignment,
  deleteAssignmentSubmission,
  downloadAssignment,
  downloadSubmission,
  fetchAssignmentSubmissions,
  fetchAssignments,
  formatAssignmentTime,
  formatFileSize,
  isAssignmentClosed,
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

  return (
    <div id="teacher-assignments" className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">Submissions</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {readOnly ? 'Review course files and download student submissions.' : 'Create an assignment with an optional reference file and description.'}
        </p>
      </div>

      {!readOnly && (
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 sm:p-6">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
          <Upload className="w-4 h-4 text-indigo-600" />
          Create assignment
        </h3>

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
      </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Uploaded files</h3>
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
              const related = submissionsByAssignment[assignment.id] || [];
              return (
                <li key={assignment.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-slate-900">{assignment.title}</p>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md border ${
                            closed
                              ? 'bg-slate-100 text-slate-600 border-slate-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {closed ? 'Closed' : 'Open'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {assignment.fileName ? `${assignment.fileName} · ${formatFileSize(assignment.fileSize || 0)}` : 'No reference file attached'}
                      </p>
                      {assignment.description && <p className="text-xs text-slate-700 mt-2 whitespace-pre-wrap">{assignment.description}</p>}
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <p className="flex items-start gap-1.5 text-slate-600">
                          <Clock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <span>
                            <span className="font-semibold text-slate-800">Created:</span>{' '}
                            {formatAssignmentTime(assignment.createdAt)}
                          </span>
                        </p>
                        <p className="flex items-start gap-1.5 text-slate-600">
                          <Clock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <span>
                            <span className="font-semibold text-slate-800">Submission closes:</span>{' '}
                            {assignment.closesAt ? formatAssignmentTime(assignment.closesAt) : 'Not set'}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {assignment.fileUrl && <button
                        type="button"
                        onClick={() => handleDownload(assignment)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 rounded-lg cursor-pointer"
                      >
                        Download
                      </button>}
                      {!readOnly && <button
                        type="button"
                        disabled={deletingId === assignment.id}
                        onClick={() => handleDelete(assignment)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer disabled:opacity-50"
                        title={`Delete ${assignment.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>}
                    </div>
                  </div>

                  <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                    <p className="text-[11px] font-semibold text-slate-700">
                      Student submissions ({related.length})
                    </p>
                    {related.length === 0 ? (
                      <p className="text-[11px] text-slate-400 mt-1">No student work submitted yet.</p>
                    ) : (
                      <ul className="mt-2 space-y-2">
                        {related.map((submission) => (
                          <li key={submission.id} className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900">{submission.studentName}</p>
                              <p className="mt-0.5 break-all text-xs text-slate-600">{submission.fileName}</p>
                              <p className="mt-0.5 text-[10px] text-slate-400">Submitted {formatAssignmentTime(submission.submittedAt)}</p>
                            </div>
                            <span className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
                              <button
                                type="button"
                                onClick={() => handleDownloadSubmission(submission)}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download file
                              </button>
                              {!readOnly && <button
                                type="button"
                                onClick={() => setSubmissionToDelete(submission)}
                                aria-label={`Delete ${submission.studentName}'s submission`}
                                title={`Delete ${submission.studentName}'s submission`}
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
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
