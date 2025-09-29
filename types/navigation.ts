export type RootStackParamList = {
  Login: undefined;
  Signup: undefined;
  TeacherDashboard: undefined;
  StudentDashboard: undefined;
  ClassroomDetail: {
    classroomId: string;
    classroomName: string;
  };
  StudentClassroomDetail: {
    classroomId: string;
    classroomName: string;
  };
  CreateAssignment: {
    classroomId: string;
    classroomName: string;
    editMode?: boolean;
    assignmentToEdit?: any;
  };
  AssignmentDetail: {
    assignmentId: string;
    classroomId: string;
    assignment: any;
  };
  AssignmentSubmission: {
    assignmentId: string;
    classroomId: string;
    assignment: any;
    existingSubmission?: {
      proofUrl: string;
      description: string;
      customFieldValues: Record<string, string>;
      status: 'pending' | 'approved' | 'rejected';
      submittedAt: any;
    };
  };
  UnityGameScreen: undefined;
  EcoPointsHistory: undefined;
};