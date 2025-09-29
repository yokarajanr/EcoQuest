import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, FlatList, ActivityIndicator, Alert, Modal } from 'react-native';
import firestore from '@react-native-firebase/firestore';

type Student = {
  id: string;
  fullName: string;
  email: string;
};

type Assignment = {
  id: string;
  title?: string;
  description?: string;
  ecoPoints?: number;
  proofType?: 'image' | 'video' | 'both';
  dueDate?: string | null;
  status?: 'active' | 'expired' | 'completed';
  submissions?: any[];
  createdAt?: any;
};
type RouteType = {
  params: {
    classroomId: string;
    classroomName: string;
  };
};

type NavigationType = {
  navigate: (screen: string, params?: any) => void;
  goBack: () => void;
  // Add other navigation methods as needed
};

const ClassroomDetailScreen = ({ route, navigation }: { route: RouteType; navigation: NavigationType }) => {
  const { classroomId, classroomName } = route.params;
  const [students, setStudents] = useState<Student[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('assignments');
  const [menuVisible, setMenuVisible] = useState<string | null>(null);

  useEffect(() => {
    // Listener for students in the classroom
    const studentSubscriber = firestore().collection('classrooms').doc(classroomId)
      .onSnapshot(async documentSnapshot => {
        const classroomData = documentSnapshot?.data?.();
        if (classroomData && Array.isArray(classroomData.students) && classroomData.students.length > 0) {
          try {
            const studentProfiles = await firestore().collection('users').where(firestore.FieldPath.documentId(), 'in', classroomData.students).get();
            const studentsData: Student[] = studentProfiles.docs.map(doc => {
              const data = doc.data();
              return {
                id: doc.id,
                fullName: data.fullName || '',
                email: data.email || '',
              };
            });
            setStudents(studentsData);
          } catch (error) {
            console.error("Error fetching student profiles:", error);
          }
        } else {
          setStudents([]);
        }
        setLoading(false);
      });

    // Listener for assignments in the classroom
    const assignmentSubscriber = firestore().collection('classrooms').doc(classroomId).collection('assignments')
      .orderBy('createdAt', 'desc')
      .onSnapshot(querySnapshot => {
        const assignmentsData: Assignment[] = [];
        if (querySnapshot && !querySnapshot.empty) {
          querySnapshot.forEach(doc => {
            assignmentsData.push({ id: doc.id, ...doc.data() });
          });
        }
        setAssignments(assignmentsData);
        setLoading(false);
      });

    return () => {
      studentSubscriber();
      assignmentSubscriber();
    };
  }, [classroomId]);

  // This is the full, correct function for rendering a student
  const renderStudent = ({ item }: { item: Student }) => (
    <View style={styles.studentCard}>
      <View style={styles.studentRank}>
        <Text style={styles.rankNumber}>#1</Text>
      </View>
      <View style={styles.studentAvatar}>
        <Text style={styles.avatarText}>{item.fullName?.charAt(0).toUpperCase() || '?'}</Text>
      </View>
      <View style={styles.studentInfo}>
        <Text style={styles.studentName}>{item.fullName}</Text>
        <Text style={styles.studentEmail}>{item.email}</Text>
      </View>
      <View style={styles.studentStats}>
        <View style={styles.pointsBadge}>
          <Text style={styles.pointsText}>0</Text>
          <Text style={styles.pointsEmoji}>🌱</Text>
        </View>
      </View>
    </View>
  );
  
  const handleDeleteAssignment = async (assignmentId: string, assignmentTitle: string) => {
    Alert.alert(
      'Delete Assignment',
      `Are you sure you want to delete "${assignmentTitle}"? This will also delete all related submissions and cannot be undone.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              // Start a batch to delete assignment and all related submissions
              const batch = firestore().batch();
              
              // Delete the assignment
              const assignmentRef = firestore()
                .collection('classrooms')
                .doc(classroomId)
                .collection('assignments')
                .doc(assignmentId);
              batch.delete(assignmentRef);
              
              // Get assignment data to know eco points value
              const assignmentDoc = await assignmentRef.get();
              const assignmentData = assignmentDoc.data();
              const ecoPointsPerSubmission = assignmentData?.ecoPoints || 10;
              
              // Find and delete all related submissions, and update user eco points
              const submissionsSnapshot = await firestore()
                .collection('submissions')
                .where('assignmentId', '==', assignmentId)
                .where('classroomId', '==', classroomId)
                .get();
              
              const affectedStudentPoints: { [studentId: string]: number } = {};
              
              submissionsSnapshot.forEach((doc) => {
                const submissionData = doc.data();
                // Only count approved submissions for eco points deduction
                if (submissionData.status === 'approved') {
                  const studentId = submissionData.studentId;
                  const pointsToDeduct = submissionData.ecoPointsAwarded || ecoPointsPerSubmission;
                  affectedStudentPoints[studentId] = pointsToDeduct;
                }
                batch.delete(doc.ref);
              });
              
              // Get current user data before batch operations
              const userUpdates: { [studentId: string]: { userRef: any, newTotal: number } } = {};
              
              for (const [studentId, pointsToDeduct] of Object.entries(affectedStudentPoints)) {
                const userRef = firestore().collection('users').doc(studentId);
                const userDoc = await userRef.get();
                if (userDoc.exists()) {
                  const userData = userDoc.data();
                  const currentPoints = userData?.totalEcoPoints || 0;
                  const newTotal = Math.max(0, currentPoints - pointsToDeduct);
                  
                  userUpdates[studentId] = { userRef, newTotal };
                  console.log(`Will update student ${studentId}: ${currentPoints} -> ${newTotal} (-${pointsToDeduct})`);
                }
              }
              
              // Add user updates to batch
              for (const { userRef, newTotal } of Object.values(userUpdates)) {
                batch.update(userRef, {
                  totalEcoPoints: newTotal
                });
              }
              
              // Commit the batch
              await batch.commit();
              
              Alert.alert('Success', 'Assignment and all related submissions have been deleted.');
            } catch (error) {
              console.error('Error deleting assignment:', error);
              Alert.alert('Error', 'Failed to delete assignment. Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleEditAssignment = (assignment: Assignment) => {
    navigation.navigate('CreateAssignment', {
      classroomId,
      classroomName,
      editMode: true,
      assignmentToEdit: assignment
    });
  };
  
  // This is the full, correct function for rendering an assignment
  const renderAssignment = ({ item }: { item: Assignment }) => {
    return (
      <TouchableOpacity 
        style={styles.assignmentCard}
        onPress={() => {
          setMenuVisible(null); // Close any open menu
          navigation.navigate('AssignmentDetail', { 
            assignmentId: item.id, 
            classroomId: classroomId,
            assignment: item 
          });
        }}
        activeOpacity={0.7}
      >
        {/* Header with title, status, and menu */}
        <View style={styles.assignmentHeader}>
          <View style={styles.assignmentMainContent}>
            <View style={styles.titleRow}>
              <View style={styles.assignmentIconContainer}>
                <Text style={styles.assignmentIcon}>📝</Text>
              </View>
              <View style={styles.titleContainer}>
                <Text style={styles.assignmentTitle}>{item.title}</Text>
                <View style={styles.assignmentBadge}>
                  <Text style={styles.badgeText}>{item.status || 'ACTIVE'}</Text>
                </View>
              </View>
            </View>
            <Text style={styles.assignmentDescription} numberOfLines={2}>{item.description}</Text>
          </View>
          
          <TouchableOpacity 
            style={styles.menuButton}
            onPress={(e) => {
              e.stopPropagation();
              setMenuVisible(menuVisible === item.id ? null : item.id);
            }}
          >
            <Text style={styles.menuButtonIcon}>⋮</Text>
          </TouchableOpacity>
          
          {/* Menu Dropdown */}
          {menuVisible === item.id && (
            <View style={styles.menuDropdown}>
              <TouchableOpacity 
                style={styles.menuItem}
                onPress={(e) => {
                  e.stopPropagation();
                  setMenuVisible(null);
                  handleEditAssignment(item);
                }}
              >
                <Text style={styles.menuText}>Edit</Text>
              </TouchableOpacity>
              <View style={styles.menuDivider} />
              <TouchableOpacity 
                style={styles.menuItem}
                onPress={(e) => {
                  e.stopPropagation();
                  setMenuVisible(null);
                  handleDeleteAssignment(item.id, item.title || 'this assignment');
                }}
              >
                <Text style={[styles.menuText, styles.deleteText]}>Delete</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
        
        {/* Footer with proof, due date, and eco points in one row */}
        <View style={styles.assignmentFooter}>
          <View style={styles.metaInfo}>
            <Text style={styles.proofType}>
              {item.proofType === 'image' ? '📷 Photo' : 
               item.proofType === 'video' ? '🎥 Video' : '📱 Photo/Video'}
            </Text>
            {item.dueDate && (
              <Text style={styles.dueDate}>
                Due: {new Date(item.dueDate).toLocaleDateString('en-US', { 
                  month: 'short', 
                  day: 'numeric' 
                })}
              </Text>
            )}
          </View>
          <View style={styles.rewardBadge}>
            <Text style={styles.rewardPoints}>{item.ecoPoints}</Text>
            <Text style={styles.rewardEmoji}>🌱</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderContent = () => {
    if (loading) { return <ActivityIndicator size="large" color="#2A9D8F" style={{ marginTop: 20 }}/>; }
    if (activeTab === 'students') {
      return (
        <FlatList data={students} renderItem={renderStudent} keyExtractor={item => item.id} ListEmptyComponent={() => <Text style={styles.placeholderText}>No students have joined yet.</Text>} />
      );
    }
    if (activeTab === 'assignments') {
      return (
        <FlatList 
          data={assignments} 
          renderItem={renderAssignment} 
          keyExtractor={item => item.id} 
          ListEmptyComponent={() => <Text style={styles.placeholderText}>You haven't created any assignments yet.</Text>}
          onScrollBeginDrag={() => setMenuVisible(null)}
        />
      );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Text style={styles.backButtonText}>←</Text>
          </TouchableOpacity>
          <View style={styles.headerInfo}>
            <Text style={styles.appName}>EcoQuest</Text>
            <Text style={styles.headerSubtitle}>Classroom Management</Text>
          </View>
        </View>
        <View style={styles.classroomInfo}>
          <Text style={styles.classroomName}>{classroomName}</Text>
          <Text style={styles.classroomDescription}>Environmental Learning Classroom</Text>
        </View>
      </View>
      
      <View style={styles.tabContainer}>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'assignments' && styles.activeTab]} 
          onPress={() => setActiveTab('assignments')}
        >
            <Text style={[styles.tabText, activeTab === 'assignments' && styles.activeTabText]}>Assignments</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'students' && styles.activeTab]} 
          onPress={() => setActiveTab('students')}
        >
            <Text style={[styles.tabText, activeTab === 'students' && styles.activeTabText]}>Leaderboard</Text>
        </TouchableOpacity>
      </View>
      
      <View style={styles.content}>
        {renderContent()}
      </View>
      
      {activeTab === 'assignments' && (
        <TouchableOpacity 
          style={styles.createButton} 
          onPress={() => navigation.navigate('CreateAssignment', { classroomId, classroomName })}
        >
          <Text style={styles.createButtonText}>Create Assignment</Text>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    backgroundColor: '#ffffff',
    paddingTop: 20,
    paddingBottom: 24,
    paddingHorizontal: 32,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  backButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  backButtonText: {
    fontSize: 18,
    color: '#374151',
    fontWeight: '600',
  },
  headerInfo: {
    flex: 1,
  },
  appName: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1B4D3E',
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  headerSubtitle: {
    fontSize: 14,
    fontWeight: '400',
    color: '#6B7280',
    letterSpacing: 0.1,
  },
  classroomInfo: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#F0F9F4',
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#2E7D32',
  },
  classroomName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 4,
    letterSpacing: -0.1,
  },
  classroomDescription: {
    fontSize: 14,
    fontWeight: '400',
    color: '#2E7D32',
    letterSpacing: 0.1,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingHorizontal: 32,
  },
  tab: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  activeTab: {
    borderBottomWidth: 2,
    borderBottomColor: '#2E7D32',
  },
  tabIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeTabIcon: {
    backgroundColor: '#F0F9F4',
  },
  tabIconText: {
    fontSize: 14,
  },
  tabText: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  activeTabText: {
    color: '#2E7D32',
    fontWeight: '600',
  },
  content: {
    flex: 1,
    paddingHorizontal: 32,
    paddingTop: 24,
    paddingBottom: 120,
  },
  placeholderText: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 80,
    fontWeight: '400',
  },
  studentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  studentRank: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  rankNumber: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D97706',
  },
  studentAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#2E7D32',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 4,
    letterSpacing: -0.1,
  },
  studentEmail: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '400',
  },
  studentStats: {
    alignItems: 'center',
  },
  pointsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F9F4',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 4,
  },
  pointsText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2E7D32',
  },
  pointsEmoji: {
    fontSize: 14,
  },
  assignmentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  assignmentHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  assignmentIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F0F9F4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  assignmentIcon: {
    fontSize: 20,
  },
  assignmentContent: {
    flex: 1,
  },
  assignmentMainContent: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 12,
  },
  titleContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  assignmentTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 4,
    letterSpacing: -0.1,
  },
  assignmentDescription: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '400',
    lineHeight: 18,
  },
  assignmentBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#16A34A',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  assignmentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metaInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rewardContainer: {
    flex: 1,
  },
  rewardLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6B7280',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  rewardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F9F4',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    alignSelf: 'flex-start',
    gap: 4,
  },
  rewardPoints: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2E7D32',
  },
  rewardEmoji: {
    fontSize: 14,
  },
  createButton: {
    position: 'absolute',
    left: 32,
    right: 32,
    bottom: 32,
    backgroundColor: '#2E7D32',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#2E7D32',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  createButtonText: {
    fontSize: 16,
    color: '#ffffff',
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  assignmentMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  proofType: {
    fontSize: 12,
    fontWeight: '500',
    color: '#1B4D3E',
    backgroundColor: '#F0F9F4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dueDate: {
    fontSize: 12,
    fontWeight: '500',
    color: '#B91C1C',
    backgroundColor: '#FEF3F2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  submissionStats: {
    flexDirection: 'row',
    gap: 16,
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  assignmentHeaderRight: {
    alignItems: 'flex-end',
    gap: 8,
    position: 'relative',
  },
  menuButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  menuButtonIcon: {
    fontSize: 18,
    color: '#6B7280',
    fontWeight: '600',
  },
  menuDropdown: {
    position: 'absolute',
    top: 35,
    right: 0,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    minWidth: 100,
    zIndex: 1000,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  menuText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
    textAlign: 'right',
  },
  deleteText: {
    color: '#DC2626',
  },
  menuDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginHorizontal: 4,
  },
});

export default ClassroomDetailScreen;