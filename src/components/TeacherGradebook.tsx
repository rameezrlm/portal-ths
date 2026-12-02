import React, { useEffect, useMemo, useState } from 'react';
import { StudentAvatar } from './StudentAvatar';
import {
  Plus,
  Save,
  Search,
  X,
  AlertCircle,
  Trash2,
  BookOpen,
  ClipboardList,
  Download,
  Pencil,
  Calculator,
} from 'lucide-react';
import type { GradeAssessment, GradeMark, GradeSection, Student } from '../types';
import {
  addGradeAssessment,
  computeClassGradebookStats,
  createGradeSection,
  deleteGradeAssessment,
  deleteGradeSection,
  fetchGradeAssessments,
  fetchGradeMarks,
  fetchGradeSections,
  formatGradeMark,
  formatGradePercent,
  getGradeColorScheme,
  markKey,
  marksToMap,
  nextAssessmentName,
  saveGradeMarks,
  updateGradeAssessment,
} from '../services/gradebookService';
import {
  exportGradebookResultSheet,
  exportGradebookResultSheetExcel,
} from '../services/gradebookResultSheetService';

interface TeacherGradebookProps {
  classId: string;
  className: string;
  teacherName: string;
  students: Student[];
  showToast: (type: 'success' | 'error', message: string) => void;
  readOnly?: boolean;
}

function parseMarksInput(raw: string, max: number): { value: number | null; error: string | null } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { value: null, error: null };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { value: null, error: 'Enter a number' };
  }
  if (num < 0) {
    return { value: null, error: 'Cannot be negative' };
  }
  if (num > max) {
    return { value: null, error: `Max is ${max}` };
  }
  return { value: num, error: null };
}

export const TeacherGradebook: React.FC<TeacherGradebookProps> = ({
  classId,
  className,
  teacherName,
  students,
  showToast,
  readOnly = false,
}) => {
  const [sections, setSections] = useState<GradeSection[]>([]);
  const [assessments, setAssessments] = useState<GradeAssessment[]>([]);
  const [draftMarks, setDraftMarks] = useState<Record<string, string>>({});
  const [savedMarks, setSavedMarks] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [gradeFilter, setGradeFilter] = useState<
    'all' | 'complete' | 'incomplete' | 'above_average' | 'below_average' | 'failing'
  >('all');
  const [sortBy, setSortBy] = useState<
    'name_asc' | 'name_desc' | 'percent_desc' | 'percent_asc' | 'most_missing' | 'least_missing'
  >('name_asc');
  const [isDownloadingSheet, setIsDownloadingSheet] = useState(false);
  const [selectedAssessmentIds, setSelectedAssessmentIds] = useState<string[]>([]);
  const [isAverageDialogOpen, setIsAverageDialogOpen] = useState(false);
  const [averageTargetSectionId, setAverageTargetSectionId] = useState('');
  const [averageAssessmentName, setAverageAssessmentName] = useState('');
  const [averageError, setAverageError] = useState<string | null>(null);
  const [isUploadingAverage, setIsUploadingAverage] = useState(false);
  const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [sectionName, setSectionName] = useState('');
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [addTarget, setAddTarget] = useState<GradeSection | null>(null);
  const [assessmentName, setAssessmentName] = useState('');
  const [assessmentTotal, setAssessmentTotal] = useState('');
  const [assessmentWeek, setAssessmentWeek] = useState('');
  const [extraWeeksBySection, setExtraWeeksBySection] = useState<Record<string, number>>({});
  const [assessmentError, setAssessmentError] = useState<string | null>(null);
  const [isAddingAssessment, setIsAddingAssessment] = useState(false);

  const [assessmentToEdit, setAssessmentToEdit] = useState<GradeAssessment | null>(null);
  const [editAssessmentName, setEditAssessmentName] = useState('');
  const [editAssessmentTotal, setEditAssessmentTotal] = useState('');
  const [editAssessmentError, setEditAssessmentError] = useState<string | null>(null);
  const [isUpdatingAssessment, setIsUpdatingAssessment] = useState(false);

  const [sectionToDelete, setSectionToDelete] = useState<GradeSection | null>(null);
  const [assessmentToDelete, setAssessmentToDelete] = useState<GradeAssessment | null>(null);
  const [expandedMobileStudents, setExpandedMobileStudents] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    const loadGradebook = async () => {
      setIsLoading(true);
      try {
        const [sectionList, assessmentList, markList] = await Promise.all([
          fetchGradeSections(),
          fetchGradeAssessments(),
          fetchGradeMarks(),
        ]);
        if (cancelled) return;
        const classSections = sectionList.filter((section) => section.classId === classId);
        const sectionIds = new Set(classSections.map((section) => section.id));
        setSections(classSections);
        setAssessments(assessmentList.filter((item) => sectionIds.has(item.sectionId)));

        const map = marksToMap(markList);
        const asStrings: Record<string, string> = {};
        Object.entries(map).forEach(([key, value]) => {
          asStrings[key] = formatGradeMark(value);
        });
        setDraftMarks(asStrings);
        setSavedMarks(asStrings);
      } catch (err) {
        console.error('Failed to load gradebook:', err);
        if (!cancelled) showToast('error', 'Failed to load gradebook.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    loadGradebook();
    return () => {
      cancelled = true;
    };
  }, [classId, showToast]);

  const assessmentsBySection = useMemo(() => {
    const grouped: Record<string, GradeAssessment[]> = {};
    assessments.forEach((a) => {
      if (!grouped[a.sectionId]) grouped[a.sectionId] = [];
      grouped[a.sectionId].push(a);
    });
    return grouped;
  }, [assessments]);

  const orderedAssessments = useMemo(() => {
    const result: GradeAssessment[] = [];
    sections.forEach((section) => {
      (assessmentsBySection[section.id] || []).forEach((a) => result.push(a));
    });
    return result;
  }, [sections, assessmentsBySection]);

  const selectedAssessments = useMemo(
    () => orderedAssessments.filter((assessment) => selectedAssessmentIds.includes(assessment.id)),
    [orderedAssessments, selectedAssessmentIds]
  );

  const selectedAverageTotalMarks = useMemo(
    () =>
      selectedAssessments.length > 0
        ? selectedAssessments.reduce((sum, assessment) => sum + assessment.totalMarks, 0) /
          selectedAssessments.length
        : 0,
    [selectedAssessments]
  );
  const areAllSelectedHidden =
    selectedAssessments.length > 0 && selectedAssessments.every((assessment) => assessment.hiddenFromStudents);

  const dirtyCount = useMemo(() => {
    const keys = new Set([...Object.keys(draftMarks), ...Object.keys(savedMarks)]);
    let count = 0;
    keys.forEach((key) => {
      if ((draftMarks[key] ?? '') !== (savedMarks[key] ?? '')) count += 1;
    });
    return count;
  }, [draftMarks, savedMarks]);

  const draftAsMarks = useMemo((): GradeMark[] => {
    const now = new Date().toISOString();
    const result: GradeMark[] = [];
    orderedAssessments.forEach((assessment) => {
      students.forEach((student) => {
        const key = markKey(assessment.id, student.id);
        const raw = draftMarks[key]?.trim() ?? '';
        if (raw === '') return;
        const num = Number(raw);
        if (!Number.isFinite(num)) return;
        result.push({
          id: key,
          assessmentId: assessment.id,
          studentId: student.id,
          marks: num,
          updatedAt: now,
        });
      });
    });
    return result;
  }, [draftMarks, orderedAssessments, students]);

  const classStats = useMemo(
    () =>
      computeClassGradebookStats(
        students.map((student) => student.id),
        orderedAssessments,
        draftAsMarks
      ),
    [students, orderedAssessments, draftAsMarks]
  );

  const classAverageColors = getGradeColorScheme(classStats.classAveragePercent);

  const rankByStudentId = useMemo(() => {
    const rankedStudents = students
      .map((student) => {
        const stats = classStats.byStudentId[student.id];
        return {
          studentId: student.id,
          percent: stats && stats.total > 0 ? stats.percent : null,
        };
      })
      .filter((student): student is { studentId: string; percent: number } => student.percent !== null)
      .sort((a, b) => b.percent - a.percent);

    const ranks: Record<string, number> = {};
    rankedStudents.forEach((student, index) => {
      if (index === 0 || student.percent !== rankedStudents[index - 1].percent) {
        ranks[student.studentId] = index + 1;
      } else {
        ranks[student.studentId] = ranks[rankedStudents[index - 1].studentId];
      }
    });
    return ranks;
  }, [students, classStats]);

  const displayStudents = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    let list = students.filter(
      (s) =>
        !query ||
        s.name.toLowerCase().includes(query) ||
        s.email.toLowerCase().includes(query)
    );

    const markStatsFor = (studentId: string) => {
      let missing = 0;
      orderedAssessments.forEach((assessment) => {
        const raw = draftMarks[markKey(assessment.id, studentId)]?.trim() ?? '';
        if (raw === '') missing += 1;
      });
      const stats = classStats.byStudentId[studentId];
      const percent = stats && stats.total > 0 ? stats.percent : null;
      return { missing, percent };
    };

    if (gradeFilter !== 'all' && orderedAssessments.length > 0) {
      list = list.filter((student) => {
        const { missing, percent } = markStatsFor(student.id);
        const avg = classStats.classAveragePercent;

        switch (gradeFilter) {
          case 'complete':
            return missing === 0;
          case 'incomplete':
            return missing > 0;
          case 'above_average':
            return percent !== null && percent >= avg;
          case 'below_average':
            return percent !== null && percent < avg;
          case 'failing':
            return percent !== null && percent < 40;
          default:
            return true;
        }
      });
    }

    const sorted = [...list];
    sorted.sort((a, b) => {
      const statsA = markStatsFor(a.id);
      const statsB = markStatsFor(b.id);

      switch (sortBy) {
        case 'name_desc':
          return b.name.localeCompare(a.name);
        case 'percent_desc':
          return (statsB.percent ?? -1) - (statsA.percent ?? -1);
        case 'percent_asc':
          return (statsA.percent ?? 101) - (statsB.percent ?? 101);
        case 'most_missing':
          return statsB.missing - statsA.missing;
        case 'least_missing':
          return statsA.missing - statsB.missing;
        case 'name_asc':
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return sorted;
  }, [
    students,
    searchTerm,
    gradeFilter,
    sortBy,
    draftMarks,
    orderedAssessments,
    classStats,
  ]);

  const hasActiveFilters =
    searchTerm.trim() !== '' || gradeFilter !== 'all' || sortBy !== 'name_asc';

  const buildResultSheetInput = () => ({
    className: className || 'Course',
    teacherName,
    students,
    sections,
    assessments: orderedAssessments,
    marksMap: draftMarks,
  });

  const handleDownloadResultSheet = async () => {
    try {
      setIsDownloadingSheet(true);
      await exportGradebookResultSheet(buildResultSheetInput());
      showToast('success', 'Result sheet downloaded. Open the file and use Print to save as PDF.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to download result sheet.');
    } finally {
      setIsDownloadingSheet(false);
    }
  };

  const handleDownloadResultSheetExcel = () => {
    try {
      exportGradebookResultSheetExcel(buildResultSheetInput());
      showToast('success', 'Excel result sheet downloaded.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to download Excel sheet.');
    }
  };

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSectionError(null);

    const name = sectionName.trim();

    if (!name) {
      setSectionError('Please enter a section name.');
      return;
    }

    try {
      setIsCreating(true);
      const created = await createGradeSection(name, 0, classId);
      setSections((prev) => [...prev, created]);
      setSectionName('');
      setIsCreateOpen(false);
      showToast('success', `"${created.name}" section created. Add assessments with + Add ${created.name}.`);
    } catch (err) {
      setSectionError(err instanceof Error ? err.message : 'Failed to create section.');
    } finally {
      setIsCreating(false);
    }
  };

  const openAddAssessment = (section: GradeSection, selectedWeek?: number) => {
    const existing = assessmentsBySection[section.id] || [];
    setAddTarget(section);
    setAssessmentName(nextAssessmentName(section.name, existing));
    setAssessmentTotal('');
    const existingWeeks = existing.map((item) => item.week || 0);
    setAssessmentWeek(String(selectedWeek || Math.max(1, ...existingWeeks)));
    setAssessmentError(null);
  };

  const handleAddAssessmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addTarget) return;
    setAssessmentError(null);

    const total = Number(assessmentTotal);
    if (!Number.isFinite(total) || total <= 0) {
      setAssessmentError('Enter total marks for this assessment, for example 10 or 15.');
      return;
    }

    try {
      setIsAddingAssessment(true);
      const created = await addGradeAssessment(addTarget, total, assessmentName, Number(assessmentWeek));
      setAssessments((prev) => [...prev, created]);
      setAddTarget(null);
      showToast('success', `${created.name} added (${created.totalMarks} marks).`);
    } catch (err) {
      setAssessmentError(err instanceof Error ? err.message : 'Failed to add assessment.');
    } finally {
      setIsAddingAssessment(false);
    }
  };

  const openEditAssessment = (assessment: GradeAssessment) => {
    setAssessmentToEdit(assessment);
    setEditAssessmentName(assessment.name);
    setEditAssessmentTotal(String(assessment.totalMarks));
    setEditAssessmentError(null);
  };

  const handleEditAssessmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessmentToEdit) return;
    setEditAssessmentError(null);

    const total = Number(editAssessmentTotal);
    if (!Number.isFinite(total) || total <= 0) {
      setEditAssessmentError('Total marks must be greater than 0.');
      return;
    }

    try {
      setIsUpdatingAssessment(true);
      const updated = await updateGradeAssessment(assessmentToEdit.id, {
        name: editAssessmentName,
        totalMarks: total,
      });
      setAssessments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setAssessmentToEdit(null);
      showToast('success', `${updated.name} updated (${updated.totalMarks} marks).`);
    } catch (err) {
      setEditAssessmentError(err instanceof Error ? err.message : 'Failed to update assessment.');
    } finally {
      setIsUpdatingAssessment(false);
    }
  };

  const handleConfirmDeleteSection = async () => {
    if (!sectionToDelete) return;
    try {
      await deleteGradeSection(sectionToDelete.id);
      const removedIds = new Set(
        assessments.filter((a) => a.sectionId === sectionToDelete.id).map((a) => a.id)
      );
      setSections((prev) => prev.filter((s) => s.id !== sectionToDelete.id));
      setAssessments((prev) => prev.filter((a) => a.sectionId !== sectionToDelete.id));
      setSelectedAssessmentIds((prev) => prev.filter((id) => !removedIds.has(id)));
      const clearRemoved = (prev: Record<string, string>) => {
        const next = { ...prev };
        Object.keys(next).forEach((key) => {
          if ([...removedIds].some((id) => key.startsWith(`${id}_`))) {
            delete next[key];
          }
        });
        return next;
      };
      setDraftMarks(clearRemoved);
      setSavedMarks(clearRemoved);
      showToast('success', `"${sectionToDelete.name}" section removed.`);
    } catch {
      showToast('error', 'Failed to delete section.');
    } finally {
      setSectionToDelete(null);
    }
  };

  const handleConfirmDeleteAssessment = async () => {
    if (!assessmentToDelete) return;
    try {
      await deleteGradeAssessment(assessmentToDelete.id);
      setAssessments((prev) => prev.filter((a) => a.id !== assessmentToDelete.id));
      setSelectedAssessmentIds((prev) => prev.filter((id) => id !== assessmentToDelete.id));
      const prefix = `${assessmentToDelete.id}_`;
      setDraftMarks((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((key) => {
          if (key.startsWith(prefix)) delete next[key];
        });
        return next;
      });
      setSavedMarks((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((key) => {
          if (key.startsWith(prefix)) delete next[key];
        });
        return next;
      });
      showToast('success', `${assessmentToDelete.name} removed.`);
    } catch {
      showToast('error', 'Failed to delete assessment.');
    } finally {
      setAssessmentToDelete(null);
    }
  };

  const handleMarkChange = (assessmentId: string, studentId: string, value: string) => {
    const key = markKey(assessmentId, studentId);
    setDraftMarks((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveMarks = async () => {
    const entries: { assessmentId: string; studentId: string; marks: number | null }[] = [];
    const errors: string[] = [];

    orderedAssessments.forEach((assessment) => {
      students.forEach((student) => {
        const key = markKey(assessment.id, student.id);
        const raw = draftMarks[key] ?? '';
        const saved = savedMarks[key] ?? '';
        if (raw === saved) return;

        const parsed = parseMarksInput(raw, assessment.totalMarks);
        if (parsed.error) {
          errors.push(`${student.name} · ${assessment.name}: ${parsed.error}`);
          return;
        }
        entries.push({
          assessmentId: assessment.id,
          studentId: student.id,
          marks: parsed.value,
        });
      });
    });

    if (errors.length > 0) {
      showToast('error', errors[0]);
      return;
    }

    if (entries.length === 0) {
      showToast('success', 'No mark changes to save.');
      return;
    }

    try {
      setIsSaving(true);
      const updated = await saveGradeMarks(entries);
      const map = marksToMap(updated);
      const asStrings: Record<string, string> = {};
      Object.entries(map).forEach(([key, value]) => {
        asStrings[key] = formatGradeMark(value);
      });
      setSavedMarks(asStrings);
      setDraftMarks((prev) => {
        const next = { ...prev };
        entries.forEach((entry) => {
          const key = markKey(entry.assessmentId, entry.studentId);
          if (entry.marks === null) {
            delete next[key];
          } else {
            next[key] = String(entry.marks);
          }
        });
        return next;
      });
      showToast('success', 'Marks saved successfully.');
    } catch (err) {
      console.error(err);
      showToast('error', 'Failed to save marks.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAssessmentSelectionChange = (assessmentId: string, checked: boolean) => {
    setSelectedAssessmentIds((prev) =>
      checked
        ? prev.includes(assessmentId) ? prev : [...prev, assessmentId]
        : prev.filter((id) => id !== assessmentId)
    );
  };

  const handleToggleSelectedVisibility = async () => {
    if (selectedAssessments.length === 0) return;
    const hiddenFromStudents = !areAllSelectedHidden;
    try {
      setIsUpdatingVisibility(true);
      for (const assessment of selectedAssessments) {
        const updated = await updateGradeAssessment(assessment.id, { hiddenFromStudents });
        setAssessments((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item))
        );
      }
      showToast(
        'success',
        hiddenFromStudents
          ? 'Selected marks are now hidden from students.'
          : 'Selected marks are now visible to students.'
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update mark visibility.');
    } finally {
      setIsUpdatingVisibility(false);
    }
  };

  const openAverageDialog = () => {
    if (selectedAssessments.length === 0) return;
    const firstSection = sections[0];
    if (!firstSection) {
      showToast('error', 'Create a section before uploading average marks.');
      return;
    }

    setAverageTargetSectionId(firstSection.id);
    setAverageAssessmentName(
      nextAssessmentName(firstSection.name, assessmentsBySection[firstSection.id] || [])
    );
    setAverageError(null);
    setIsAverageDialogOpen(true);
  };

  const handleAverageTargetChange = (sectionId: string) => {
    setAverageTargetSectionId(sectionId);
    const section = sections.find((item) => item.id === sectionId);
    if (section) {
      setAverageAssessmentName(
        nextAssessmentName(section.name, assessmentsBySection[section.id] || [])
      );
    }
  };

  const handleUploadAverage = async (event: React.FormEvent) => {
    event.preventDefault();
    setAverageError(null);
    const targetSection = sections.find((section) => section.id === averageTargetSectionId);
    const assessmentNameValue = averageAssessmentName.trim();

    if (!targetSection) {
      setAverageError('Select a destination section.');
      return;
    }
    if (!assessmentNameValue) {
      setAverageError('Enter a name for the average assessment.');
      return;
    }
    if (selectedAssessments.length === 0 || selectedAverageTotalMarks <= 0) {
      setAverageError('Select at least one valid assessment column.');
      return;
    }

    const averageEntries: { studentId: string; marks: number | null }[] = [];
    let studentsWithMarks = 0;
    for (const student of students) {
      let percentageTotal = 0;
      let markedCount = 0;
      for (const assessment of selectedAssessments) {
        const raw = draftMarks[markKey(assessment.id, student.id)]?.trim() ?? '';
        if (raw === '') continue;

        const parsed = parseMarksInput(raw, assessment.totalMarks);
        if (parsed.error) {
          setAverageError(`${student.name} · ${assessment.name}: ${parsed.error}`);
          return;
        }
        if (parsed.value === null) continue;
        percentageTotal += (parsed.value / assessment.totalMarks) * 100;
        markedCount += 1;
      }

      if (markedCount === 0) {
        averageEntries.push({ studentId: student.id, marks: null });
      } else {
        studentsWithMarks += 1;
        const averageMarks =
          ((percentageTotal / markedCount) * selectedAverageTotalMarks) / 100;
        averageEntries.push({ studentId: student.id, marks: Number(averageMarks.toFixed(2)) });
      }
    }

    if (studentsWithMarks === 0) {
      setAverageError('No marks are entered in the selected columns.');
      return;
    }

    try {
      setIsUploadingAverage(true);
      const assessment = await addGradeAssessment(
        targetSection,
        Number(selectedAverageTotalMarks.toFixed(2)),
        assessmentNameValue
      );
      setAssessments((prev) => [...prev, assessment]);

      const markEntries = averageEntries.map((entry) => ({
        ...entry,
        assessmentId: assessment.id,
      }));
      const updatedMarks = await saveGradeMarks(markEntries);
      const updatedMap = marksToMap(updatedMarks);
      const updatedAsStrings: Record<string, string> = {};
      Object.entries(updatedMap).forEach(([key, value]) => {
        updatedAsStrings[key] = formatGradeMark(value);
      });
      setSavedMarks(updatedAsStrings);
      setDraftMarks((prev) => {
        const next = { ...prev };
        markEntries.forEach((entry) => {
          const key = markKey(entry.assessmentId, entry.studentId);
          if (entry.marks === null) delete next[key];
          else next[key] = String(entry.marks);
        });
        return next;
      });
      setIsAverageDialogOpen(false);
      showToast('success', `Average marks saved as ${assessment.name} in ${targetSection.name}.`);
    } catch (err) {
      setAverageError(err instanceof Error ? err.message : 'Failed to calculate and upload averages.');
    } finally {
      setIsUploadingAverage(false);
    }
  };

  const cellError = (assessment: GradeAssessment, studentId: string): string | null => {
    const key = markKey(assessment.id, studentId);
    return parseMarksInput(draftMarks[key] ?? '', assessment.totalMarks).error;
  };

  return (
    <div id="teacher-gradebook" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">Gradebook</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Create sections once, then add assessments. Marks are entered per student in the table below.
          </p>
        </div>
        {orderedAssessments.length > 0 && students.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              id="btn-download-result-sheet"
              type="button"
              disabled={isDownloadingSheet}
              onClick={() => void handleDownloadResultSheet()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isDownloadingSheet ? 'Preparing...' : 'Download Result Sheet'}</span>
            </button>
            <button
              id="btn-download-result-sheet-excel"
              type="button"
              onClick={handleDownloadResultSheetExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-medium text-slate-500">Loading gradebook...</p>
        </div>
      ) : (
        <>
          {orderedAssessments.length > 0 && (
            <div
              className={`rounded-xl border px-4 py-3 shadow-xs max-w-xs ${classAverageColors.card}`}
            >
              <p
                className={`text-[11px] font-semibold uppercase tracking-wider ${classAverageColors.label}`}
              >
                Class Average
              </p>
              <p className={`text-xl font-bold mt-1 ${classAverageColors.value}`}>
                {formatGradePercent(classStats.classAveragePercent)}
                <span className={`text-sm font-semibold ${classAverageColors.suffix}`}> / 100</span>
              </p>
            </div>
          )}

          {sections.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
              <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3">
                <BookOpen className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800">No grade sections yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Create a section such as Quiz, Assignment, or Project. After that, add Quiz 1, Quiz 2, and so on.
              </p>
              {!readOnly && <button
                id="btn-open-create-section"
                type="button"
                onClick={() => {
                  setSectionError(null);
                  setIsCreateOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Section</span>
              </button>}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden divide-y divide-slate-100">
              {sections.map((section) => {
                const sectionAssessments = assessmentsBySection[section.id] || [];
                const maxAssessmentWeek = Math.max(0, ...sectionAssessments.map((item) => item.week || 0));
                const weekCount = Math.max(1, maxAssessmentWeek + (extraWeeksBySection[section.id] || 0));
                return (
                  <div key={section.id} id={`grade-section-${section.id}`} className="p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{section.name}</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {sectionAssessments.length}{' '}
                          {sectionAssessments.length === 1 ? 'assessment' : 'assessments'}
                          {sectionAssessments.length > 0
                            ? ` · ${sectionAssessments.reduce((sum, a) => sum + a.totalMarks, 0)} marks total`
                            : ''}
                        </p>
                      </div>
                      {!readOnly && <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          id={`btn-add-week-${section.id}`}
                          type="button"
                          onClick={() => setExtraWeeksBySection((prev) => ({ ...prev, [section.id]: (prev[section.id] || 0) + 1 }))}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Week</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSectionToDelete(section)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title={`Delete ${section.name} section`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>}
                    </div>

                    <div className="mt-3 space-y-2">
                      {Array.from({ length: weekCount }, (_, index) => index + 1).map((week) => {
                        const weekAssessments = sectionAssessments.filter((assessment) => assessment.week === week || (!assessment.week && week === 1));
                        return <div key={week} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold text-slate-700">Week {week}</h4>
                            {!readOnly && <button type="button" onClick={() => openAddAssessment(section, week)} className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50">
                              <Plus className="h-3 w-3" /> Add assessment
                            </button>}
                          </div>
                          {weekAssessments.length === 0 ? <p className="text-[11px] text-slate-400">No assessments in this week yet.</p> : <div className="flex flex-wrap items-center gap-2">
                        {weekAssessments.map((assessment) => (
                          <span
                            key={assessment.id}
                            className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700"
                          >
                            <span>
                              {assessment.name}
                              <span className="text-slate-400 font-normal"> / {assessment.totalMarks}</span>
                            </span>
                            {!readOnly && <button
                              type="button"
                              onClick={() => openEditAssessment(assessment)}
                              className="p-0.5 text-slate-400 hover:text-indigo-600 rounded cursor-pointer"
                              title={`Edit ${assessment.name} marks`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>}
                            {!readOnly && <button
                              type="button"
                              onClick={() => setAssessmentToDelete(assessment)}
                              className="p-0.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                              title={`Remove ${assessment.name}`}
                            >
                              <X className="w-3 h-3" />
                            </button>}
                          </span>
                        ))}
                          </div>}
                        </div>;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {sections.length > 0 && !readOnly && (
            <button
              id="btn-open-create-section"
              type="button"
              onClick={() => {
                setSectionError(null);
                setIsCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg border border-slate-200 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-indigo-600" />
              <span>Create New Section</span>
            </button>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-slate-500" />
                    <span>Student Marks</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Filter, sort, and search students in the marks table.
                  </p>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search name or email..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="gradebook-filter" className="text-[11px] font-semibold text-slate-500">
                    Filter
                  </label>
                  <select
                    id="gradebook-filter"
                    value={gradeFilter}
                    onChange={(e) =>
                      setGradeFilter(
                        e.target.value as
                          | 'all'
                          | 'complete'
                          | 'incomplete'
                          | 'above_average'
                          | 'below_average'
                          | 'failing'
                      )
                    }
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="all">All students</option>
                    <option value="complete">All marks entered</option>
                    <option value="incomplete">Missing marks</option>
                    <option value="above_average">At or above class average</option>
                    <option value="below_average">Below class average</option>
                    <option value="failing">Failing (&lt; 40%)</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="gradebook-sort" className="text-[11px] font-semibold text-slate-500">
                    Sort by
                  </label>
                  <select
                    id="gradebook-sort"
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(
                        e.target.value as
                          | 'name_asc'
                          | 'name_desc'
                          | 'percent_desc'
                          | 'percent_asc'
                          | 'most_missing'
                          | 'least_missing'
                      )
                    }
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="name_asc">Name (A → Z)</option>
                    <option value="name_desc">Name (Z → A)</option>
                    <option value="percent_desc">Overall % (high → low)</option>
                    <option value="percent_asc">Overall % (low → high)</option>
                    <option value="most_missing">Most missing marks</option>
                    <option value="least_missing">Least missing marks</option>
                  </select>
                </div>

                {selectedAssessments.length > 0 && !readOnly && (
                  <button
                    id="btn-open-average-upload"
                    type="button"
                    onClick={openAverageDialog}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Calculate average ({selectedAssessments.length})</span>
                  </button>
                )}
                {selectedAssessments.length > 0 && !readOnly && (
                  <button
                    id="btn-toggle-selected-marks-visibility"
                    type="button"
                    disabled={isUpdatingVisibility}
                    onClick={() => void handleToggleSelectedVisibility()}
                    aria-pressed={areAllSelectedHidden}
                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold border rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                      areAllSelectedHidden
                        ? 'text-slate-700 bg-white hover:bg-slate-50 border-slate-200'
                        : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border-amber-200'
                    }`}
                  >
                    {areAllSelectedHidden ? 'Show selected to students' : 'Hide selected from students'}
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
                  <span className="text-[11px] text-slate-500">
                    Showing {displayStudents.length} of {students.length}
                  </span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setGradeFilter('all');
                        setSortBy('name_asc');
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg cursor-pointer"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              </div>
            </div>

            {students.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No students enrolled. Ask an administrator to add students first.
              </div>
            ) : orderedAssessments.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Add at least one assessment to start entering marks.
              </div>
            ) : displayStudents.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No students match your search or filters.
              </div>
            ) : (
              <div className="hidden md:block overflow-x-auto">
                <table id="gradebook-marks-table" className="w-full text-left border-collapse min-w-max">
                  <thead>
                    <tr className="bg-slate-800 text-white text-[11px] font-semibold">
                      <th
                        scope="col"
                        className="py-2.5 px-4 sticky left-0 bg-slate-800 z-10 min-w-[160px]"
                      >
                        Student
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-3 text-center bg-slate-800 min-w-[88px] border-l border-slate-700"
                      >
                        Overall %
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-3 text-center bg-slate-800 min-w-[64px] border-l border-slate-700"
                      >
                        Rank
                      </th>
                      {sections.map((section) => {
                        const cols = assessmentsBySection[section.id]?.length || 0;
                        if (cols === 0) return null;
                        return (
                          <th
                            key={section.id}
                            colSpan={cols}
                            className="py-2.5 px-3 text-center border-l border-slate-700 font-semibold"
                          >
                            {section.name}
                          </th>
                        );
                      })}
                    </tr>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2 px-4 sticky left-0 bg-slate-50 z-10" />
                      <th className="py-2 px-3 text-center border-l border-slate-100 bg-slate-50 sticky left-[160px] z-10">
                        Course
                      </th>
                      <th className="py-2 px-3 text-center border-l border-slate-100 bg-slate-50">—</th>
                      {orderedAssessments.map((assessment) => (
                        <th
                          key={assessment.id}
                          className={`py-2 px-3 text-center whitespace-nowrap min-w-[110px] border-l border-slate-100 ${
                            selectedAssessmentIds.includes(assessment.id)
                              ? 'bg-indigo-50 text-indigo-800'
                              : ''
                          }`}
                        >
                          <label className="mb-1 inline-flex items-center justify-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedAssessmentIds.includes(assessment.id)}
                              onChange={(event) =>
                                handleAssessmentSelectionChange(assessment.id, event.target.checked)
                              }
                              aria-label={`Select ${assessment.name} column for average`}
                              title={`Select ${assessment.name} column for average`}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                          </label>
                          <div>{assessment.name} / {assessment.totalMarks}</div>
                          {assessment.hiddenFromStudents && (
                            <span className="text-[9px] font-semibold text-amber-700">Hidden from students</span>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {displayStudents.map((student) => {
                      const studentStats = classStats.byStudentId[student.id];
                      const overallPercent =
                        studentStats && studentStats.total > 0 ? studentStats.percent : null;
                      const percentColors =
                        overallPercent !== null
                          ? getGradeColorScheme(overallPercent)
                          : getGradeColorScheme(0);

                      return (
                      <tr key={student.id} className="hover:bg-slate-50/60">
                        <td className="py-2 px-4 sticky left-0 bg-white z-10 font-semibold text-slate-900 whitespace-nowrap">
                          <span className="flex items-center gap-2"><StudentAvatar name={student.name} imageUrl={student.profileImageUrl} size="sm" />{student.name}</span>
                        </td>
                        <td
                          className={`py-2 px-3 text-center border-l border-slate-100 sticky left-[160px] bg-white z-10 font-bold text-xs whitespace-nowrap ${percentColors.value}`}
                        >
                          {overallPercent !== null ? `${formatGradePercent(overallPercent)}%` : '—'}
                        </td>
                        <td className="py-2 px-3 text-center border-l border-slate-100 font-semibold text-slate-700 whitespace-nowrap">
                          {rankByStudentId[student.id] ? `#${rankByStudentId[student.id]}` : '—'}
                        </td>
                        {orderedAssessments.map((assessment) => {
                          const key = markKey(assessment.id, student.id);
                          const error = cellError(assessment, student.id);
                          return (
                            <td key={assessment.id} className="py-1.5 px-2 border-l border-slate-50">
                              <div className="flex min-w-[104px] items-center gap-1.5">
                                <input
                                  id={`mark-${assessment.id}-${student.id}`}
                                  type="number"
                                  min={0}
                                  max={assessment.totalMarks}
                                  step="any"
                                  inputMode="decimal"
                                  placeholder="—"
                                  value={draftMarks[key] ?? ''}
                                  readOnly={readOnly}
                                  onChange={(e) =>
                                    handleMarkChange(assessment.id, student.id, e.target.value)
                                  }
                                  className={`w-full min-w-[56px] px-2 py-1.5 text-center rounded-md border text-xs text-slate-900 focus:outline-none focus:ring-2 ${
                                    error
                                      ? 'border-red-300 bg-red-50 focus:ring-red-400'
                                      : 'border-slate-200 bg-slate-50 focus:bg-white focus:ring-indigo-500'
                                  }`}
                                  title={error || `${student.name} · ${assessment.name}`}
                                />
                                <span className="shrink-0 text-[10px] font-medium text-slate-400">
                                  / {assessment.totalMarks}
                                </span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {students.length > 0 && orderedAssessments.length > 0 && displayStudents.length > 0 && (
              <div className="md:hidden divide-y divide-slate-100">
                {displayStudents.map((student) => {
                  const expanded = !!expandedMobileStudents[student.id];
                  const stats = classStats.byStudentId[student.id];
                  return (
                    <div key={student.id} className="px-4 py-3">
                      <button type="button" onClick={() => setExpandedMobileStudents((prev) => ({ ...prev, [student.id]: !prev[student.id] }))} aria-expanded={expanded} className="w-full flex items-center justify-between gap-3 text-left">
                        <span className="flex min-w-0 items-center gap-2 font-semibold text-sm text-slate-900"><StudentAvatar name={student.name} imageUrl={student.profileImageUrl} size="sm" /><span className="truncate">{student.name}</span></span>
                        <span className="shrink-0 text-right text-xs text-slate-500">{stats?.total ? `${formatGradePercent(stats.percent)}%` : '—'} <span className="ml-1">{expanded ? '▲' : '▼'}</span></span>
                      </button>
                      {expanded && <div className="mt-3 space-y-2 pl-10">
                        {orderedAssessments.map((assessment) => {
                          const key = markKey(assessment.id, student.id);
                          const error = cellError(assessment, student.id);
                          return <label key={assessment.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2"><span className="min-w-0 text-xs text-slate-700"><span className="block font-semibold">{assessment.name}{assessment.week ? ` · Week ${assessment.week}` : ''}</span><span className="text-slate-400">out of {assessment.totalMarks}</span></span><input aria-label={`${student.name} ${assessment.name} marks`} type="number" min={0} max={assessment.totalMarks} step="any" inputMode="decimal" placeholder="—" value={draftMarks[key] ?? ''} readOnly={readOnly} onChange={(event) => handleMarkChange(assessment.id, student.id, event.target.value)} className={`w-24 rounded-md border px-2 py-2 text-center text-sm ${error ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white'}`} /></label>;
                        })}
                      </div>}
                    </div>
                  );
                })}
              </div>
            )}

            {students.length > 0 && orderedAssessments.length > 0 && !readOnly && (
              <div className="bg-slate-50 border-t border-slate-200 p-3 sm:px-5 flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  {dirtyCount > 0 ? (
                    <span className="text-amber-700 font-semibold bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                      {dirtyCount} unsaved {dirtyCount === 1 ? 'change' : 'changes'}
                    </span>
                  ) : (
                    <span className="text-slate-400">All marks saved</span>
                  )}
                </p>
                <button
                  id="btn-save-marks"
                  type="button"
                  disabled={isSaving || dirtyCount === 0}
                  onClick={handleSaveMarks}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Save Marks'}</span>
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {isAverageDialogOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="average-upload-title"
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 id="average-upload-title" className="text-sm font-bold text-slate-900">
                  Calculate column average
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Average each student's selected marks and save them in a section.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAverageDialogOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
                aria-label="Close average dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {averageError && (
              <div className="mt-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{averageError}</span>
              </div>
            )}

            <form onSubmit={handleUploadAverage} className="mt-4 space-y-4">
              <div>
                <p className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Selected columns ({selectedAssessments.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedAssessments.map((assessment) => (
                    <span
                      key={assessment.id}
                      className="rounded-md border border-indigo-100 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700"
                    >
                      {assessment.name}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  Blank marks are skipped, zeroes count. Averages are normalized if the selected columns have different totals.
                </p>
              </div>

              <div>
                <label
                  htmlFor="average-target-section"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Destination section
                </label>
                <select
                  id="average-target-section"
                  required
                  value={averageTargetSectionId}
                  onChange={(event) => handleAverageTargetChange(event.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {sections.map((section) => (
                    <option key={section.id} value={section.id}>{section.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="average-assessment-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  New assessment name
                </label>
                <input
                  id="average-assessment-name"
                  type="text"
                  required
                  value={averageAssessmentName}
                  onChange={(event) => setAverageAssessmentName(event.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                New assessment total: <strong>{Number(selectedAverageTotalMarks.toFixed(2))}</strong>
              </p>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAverageDialogOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-submit-average-upload"
                  type="submit"
                  disabled={isUploadingAverage}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>{isUploadingAverage ? 'Calculating...' : 'Calculate & Upload'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Create New Section</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  A section is created once. Then add Assignment 1, Assignment 2, each with its own marks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sectionError && (
              <div className="mt-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{sectionError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSection} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Section Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Assignment"
                  value={sectionName}
                  onChange={(e) => setSectionName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-submit-create-section"
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isCreating ? 'Creating...' : 'Create Section'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {addTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Add {addTarget.name}</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Set this assessment's own total, for example A1 = 10 and A2 = 15.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {assessmentError && (
              <div className="mt-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{assessmentError}</span>
              </div>
            )}

            <form onSubmit={handleAddAssessmentSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Name</label>
                <input
                  type="text"
                  required
                  placeholder={`e.g. ${addTarget.name} 1 or A1`}
                  value={assessmentName}
                  onChange={(e) => setAssessmentName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Total Marks</label>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  placeholder="e.g. 10"
                  value={assessmentTotal}
                  onChange={(e) => setAssessmentTotal(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Week</label>
                <select required value={assessmentWeek} onChange={(e) => setAssessmentWeek(e.target.value)} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  {Array.from({ length: 20 }, (_, index) => index + 1).map((week) => (
                    <option key={week} value={week}>Week {week}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddTarget(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-submit-add-assessment"
                  type="submit"
                  disabled={isAddingAssessment}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAddingAssessment ? 'Adding...' : 'Add Assessment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {assessmentToEdit && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Edit Assessment</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Change the name or this assessment's total marks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssessmentToEdit(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editAssessmentError && (
              <div className="mt-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editAssessmentError}</span>
              </div>
            )}

            <form onSubmit={handleEditAssessmentSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={editAssessmentName}
                  onChange={(e) => setEditAssessmentName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Total Marks</label>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={editAssessmentTotal}
                  onChange={(e) => setEditAssessmentTotal(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAssessmentToEdit(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-submit-edit-assessment"
                  type="submit"
                  disabled={isUpdatingAssessment}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <span>{isUpdatingAssessment ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {sectionToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-slate-200 text-center">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Delete section?</h3>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">
              Removing <strong>{sectionToDelete.name}</strong> will also delete its assessments and all
              student marks in this section.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSectionToDelete(null)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSection}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                Delete Section
              </button>
            </div>
          </div>
        </div>
      )}

      {assessmentToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl border border-slate-200 text-center">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Delete assessment?</h3>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">
              Remove <strong>{assessmentToDelete.name}</strong> and all marks entered for it?
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setAssessmentToDelete(null)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAssessment}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                Delete Assessment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
