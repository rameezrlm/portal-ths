export type AttendanceStatus = 'present' | 'absent' | 'late' | 'early_left' | 'leave';

export type AttendanceCode = 'P' | 'A' | 'L' | 'EL' | 'LV';

export interface Student {
  id: string;
  name: string;
  email: string;
  contact?: string;
  password?: string;
  profileImageUrl?: string;
  profileImageFileId?: string;
  disabled?: boolean;
  withdrawnAt?: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  classId?: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  date: string; // Format: YYYY-MM-DD
  status: AttendanceStatus;
  /** ISO timestamp of when a late student joined. Only set when status is late. */
  joinTime?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceDayEntry {
  status: AttendanceStatus;
  joinTime?: string;
}

export type AttendanceFilter =
  | 'all'
  | 'present'
  | 'absent'
  | 'late'
  | 'early_left'
  | 'leave'
  | 'unmarked';

export interface Teacher {
  id: string;
  name: string;
  email: string;
  password?: string;
  profileImageUrl?: string;
  profileImageFileId?: string;
  accountType?: 'teacher' | 'user';
  permissions?: CourseAccessPermission[];
  permissionModes?: CourseAccessModes;
  createdAt: string;
}

export type CourseAccessPermission = 'announcements' | 'assignments' | 'gradebook' | 'attendance';
export type CourseAccessMode = 'read' | 'edit';
export type CourseAccessModes = Partial<Record<CourseAccessPermission, CourseAccessMode>>;

export interface LeaveRequest {
  id: string;
  classId: string;
  studentId: string;
  studentName: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
}

export interface UserSession {
  role: 'admin' | 'teacher' | 'student' | 'user';
  name: string;
  email: string;
  teacherId?: string;
  studentId?: string;
  profileImageUrl?: string;
  permissions?: CourseAccessPermission[];
  permissionModes?: CourseAccessModes;
}

/** Admin-created course/class with assigned teachers and students. */
export interface LabClass {
  id: string;
  name: string;
  description?: string;
  teacherIds: string[];
  studentIds: string[];
  createdAt: string;
  portalLocked?: boolean;
  portalLockMessage?: string;
}

export interface AttendanceSummary {
  totalStudents: number;
  present: number;
  absent: number;
  late: number;
  earlyLeft: number;
  leave: number;
  unmarked: number;
}

/** Gradebook section such as Quiz, Assignment, or Project. Created once. */
export interface GradeSection {
  id: string;
  classId?: string;
  name: string;
  totalMarks: number;
  createdAt: string;
  order: number;
}

/** Individual assessment inside a section, e.g. Quiz 1, Quiz 2. */
export interface GradeAssessment {
  id: string;
  sectionId: string;
  name: string;
  totalMarks: number;
  /** Optional course week used to group assessments in the student gradebook. */
  week?: number;
  /** When true, students see a Hidden label instead of marks for this assessment. */
  hiddenFromStudents?: boolean;
  createdAt: string;
  order: number;
}

/** Marks a student received on one assessment. */
export interface GradeMark {
  id: string;
  assessmentId: string;
  studentId: string;
  marks: number;
  updatedAt: string;
}

export type TicketStatus = 'open' | 'approved' | 'in_progress' | 'resolved';

export interface AssignmentMaterial {
  id: string;
  classId?: string;
  title: string;
  description: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  fileUrl?: string;
  storagePath?: string;
  uploadedBy: string;
  createdAt: string;
  closesAt: string;
  localOnly?: boolean;
  fileBackend?: 'storage' | 'firestore' | 'drive';
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  storagePath: string;
  submittedAt: string;
  localOnly?: boolean;
  fileBackend?: 'storage' | 'firestore' | 'drive';
}

export interface Announcement {
  id: string;
  classId?: string;
  title: string;
  message: string;
  createdBy: string;
  createdAt: string;
  published?: boolean;
  updatedAt?: string;
}

export interface ClassSchedule {
  id: string;
  classId: string;
  teacherIds: string[];
  /** Legacy single-teacher schedules remain readable until edited. */
  teacherId?: string;
  date: string;
  /** Weekly meeting days, Sunday = 0 through Saturday = 6. Older schedules use the start date's weekday. */
  weekdays?: number[];
  time: string;
  durationMinutes: number;
  /** Weekly from date until an administrator deactivates the slot. */
  active?: boolean;
  createdAt: string;
}

export interface Ticket {
  id: string;
  classId?: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  subject: string;
  message: string;
  status: TicketStatus;
  teacherNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  seenByStudent: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}
