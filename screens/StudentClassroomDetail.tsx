import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  FlatList,
  Alert,
  RefreshControl,
} from 'react-native';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

interface StudentClassroomDetailProps {
  route: {
    params: {
      classroomId: string;
      classroomName: string;
    };
  };
  navigation: any;
}

interface Assignment {
  id: string;
  title: string;
  description: string;
  ecoPoints: number;
  proofType: 'image' | 'video' | 'both';
  dueDate: string | null;
  status: 'active' | 'completed' | 'expired';
  submissions: any[];
  createdAt: any;
  allowedPlatforms?: string[];
  customFields?: CustomField[];
}

interface CustomField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'dropdown';
  required: boolean;
  options?: string[];
}

interface Submission {
  studentId: string;
  submittedAt: any;
  proofUrl: string;
  proofType: 'image' | 'video';
  status: 'pending' | 'approved' | 'rejected';
}

interface LeaderboardEntry {
  id: string;
  name: string;
  email: string;
  totalEcoPoints: number;
  rank: number;
  isCurrentUser: boolean;
}

const StudentClassroomDetail: React.FC<StudentClassroomDetailProps> = ({ route, navigation }) => {
  const { classroomId, classroomName } = route.params;
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [mySubmissions, setMySubmissions] = useState<Record<string, Submission>>({});
  const [loading, setLoading] = useState(true);
  const [mainTab, setMainTab] = useState<'assignments' | 'leaderboard'>('assignments');
  const [assignmentTab, setAssignmentTab] = useState<'active' | 'completed'>('active');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  useEffect(() => {
    const currentUser = auth().currentUser;
    if (!currentUser) {
      console.warn('No authenticated user found');
      Alert.alert(
        'Authentication Required',
        'Please log in to view assignments.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
      setLoading(false);
      return;
    }

    console.log('Current user:', currentUser.uid, currentUser.email);
    console.log('Attempting to fetch assignments for classroom:', classroomId);

    try {
      // Test Firebase connection first
      firestore()
        .collection('classrooms')
        .doc(classroomId)
        .get()
        .then(doc => {
          console.log('Classroom access test:', doc.exists() ? 'SUCCESS' : 'CLASSROOM NOT FOUND');
        })
        .catch(err => {
          console.error('Classroom access test failed:', err);
        });

      // Listen to assignments
      const unsubscribeAssignments = firestore()
        .collection('classrooms')
        .doc(classroomId)
        .collection('assignments')
        .orderBy('createdAt', 'desc')
        .onSnapshot(
          querySnapshot => {
            const assignmentsData: Assignment[] = [];
            if (querySnapshot && !querySnapshot.empty) {
              querySnapshot.forEach(doc => {
                if (doc.exists()) {
                  const assignmentData = doc.data() as Assignment;
                  const normalizedAssignment = {
                    ...assignmentData,
                    id: doc.id,
                    ecoPoints: assignmentData.ecoPoints ?? 10 // Use 10 as default if undefined/null
                  };
                  
                  console.log('Assignment fetched:', {
                    id: doc.id,
                    title: assignmentData.title,
                    originalEcoPoints: assignmentData.ecoPoints,
                    normalizedEcoPoints: normalizedAssignment.ecoPoints
                  });
                  
                  assignmentsData.push(normalizedAssignment);
                }
              });
            }
            console.log('Fetched assignments:', assignmentsData.length);
            setAssignments(assignmentsData);
            setLoading(false);
          },
          error => {
            console.error('Error fetching assignments:', error);
            if ((error as any).code === 'permission-denied') {
              Alert.alert(
                'Firebase Permission Error',
                'The database rules need to be updated. Please check the FIREBASE_SETUP.md file for instructions.',
                [{ text: 'OK' }]
              );
            } else {
              Alert.alert(
                'Connection Error',
                `Unable to load assignments: ${error.message}`,
                [{ text: 'OK' }]
              );
            }
            setLoading(false);
          }
        );

      // Listen to my submissions
      const unsubscribeSubmissions = firestore()
        .collection('submissions')
        .where('studentId', '==', currentUser.uid)
        .where('classroomId', '==', classroomId)
        .onSnapshot(
          querySnapshot => {
            const submissionsData: Record<string, Submission> = {};
            if (querySnapshot && !querySnapshot.empty) {
              querySnapshot.forEach(doc => {
                if (doc.exists()) {
                  const data = doc.data() as Submission & { assignmentId: string };
                  submissionsData[data.assignmentId] = data;
                }
              });
            }
            console.log('Fetched submissions:', Object.keys(submissionsData).length);
            setMySubmissions(submissionsData);
          },
          error => {
            console.error('Error fetching submissions:', error);
            if ((error as any).code === 'permission-denied') {
              console.warn('Submissions permission denied - this may be normal if no submissions exist yet');
            }
          }
        );

      return () => {
        unsubscribeAssignments();
        unsubscribeSubmissions();
      };
    } catch (error) {
      console.error('Error setting up listeners:', error);
      Alert.alert(
        'Connection Error',
        'Unable to connect to the database. Please check your internet connection.',
        [{ text: 'OK' }]
      );
      setLoading(false);
    }
  }, [classroomId, navigation]);

  // Real-time leaderboard updates with debouncing
  useEffect(() => {
    let unsubscribeLeaderboard: (() => void) | null = null;
    let debounceTimer: any = null;
    
    const debouncedFetchLeaderboard = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        fetchLeaderboard(false); // Don't force server data for real-time updates
      }, 500); // 500ms debounce
    };

    const setupLeaderboardListener = async () => {
      try {
        const currentUser = auth().currentUser;
        if (!currentUser) return;

        // Get classroom data to find all students
        const classroomDoc = await firestore()
          .collection('classrooms')
          .doc(classroomId)
          .get();

        if (!classroomDoc.exists()) return;

        const classroomData = classroomDoc.data();
        const studentIds = classroomData?.students || [];

        if (studentIds.length === 0) {
          setLeaderboard([]);
          setLeaderboardLoading(false);
          return;
        }

        // Listen to changes in user documents more efficiently
        // Use a single query instead of multiple listeners
        unsubscribeLeaderboard = firestore()
          .collection('users')
          .where(firestore.FieldPath.documentId(), 'in', studentIds)
          .onSnapshot((snapshot) => {
            // Only update if there are actual changes
            if (!snapshot.empty) {
              debouncedFetchLeaderboard();
            }
          }, (error) => {
            console.error('Error in leaderboard listener:', error);
          });

        // Initial fetch
        fetchLeaderboard();
      } catch (error) {
        console.error('Error setting up leaderboard listener:', error);
        setLeaderboardLoading(false);
      }
    };

    if (mainTab === 'leaderboard') {
      setupLeaderboardListener();
    }

    return () => {
      if (unsubscribeLeaderboard) {
        unsubscribeLeaderboard();
      }
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
    };
  }, [classroomId, mainTab]);

  const getAssignmentStatus = (assignment: Assignment) => {
    const submission = mySubmissions[assignment.id];
    
    if (submission) {
      switch (submission.status) {
        case 'approved':
          return { text: 'Completed', color: '#2E7D32', icon: '✓' };
        case 'pending':
          return { text: 'Under Review', color: '#F57C00', icon: '•' };
        case 'rejected':
          return { text: 'Resubmit Required', color: '#D32F2F', icon: '×' };
      }
    }

    // Check if expired
    if (assignment.dueDate) {
      const dueDate = new Date(assignment.dueDate);
      const now = new Date();
      if (now > dueDate) {
        return { text: 'Expired', color: '#757575', icon: '' };
      }
    }

    return { text: 'Start Assignment', color: '#1B4D3E', icon: '' };
  };

  const handleAssignmentPress = (assignment: Assignment) => {
    const status = getAssignmentStatus(assignment);
    const submission = mySubmissions[assignment.id];
    
    // Debug logging
    console.log('Assignment pressed:', {
      id: assignment.id,
      title: assignment.title,
      ecoPoints: assignment.ecoPoints,
      ecoPointsType: typeof assignment.ecoPoints,
      status: status.text
    });
    
    if (status.text === 'Completed') {
      // Show completed assignment details
      const ecoPointsValue = assignment.ecoPoints || 10;
      console.log('Showing completion alert with ecoPoints:', ecoPointsValue);
      Alert.alert('Assignment Completed', `You earned ${ecoPointsValue} eco points!`);
      return;
    }

    if (status.text === 'Expired') {
      Alert.alert('Assignment Expired', 'This assignment is no longer available.');
      return;
    }

    // Navigate to assignment submission screen with existing submission data if available
    navigation.navigate('AssignmentSubmission', {
      assignmentId: assignment.id,
      classroomId: classroomId,
      assignment: assignment,
      existingSubmission: submission || null
    });
  };

  const fetchLeaderboard = async (forceRefresh = false) => {
    // Prevent multiple simultaneous fetches unless forced
    if (leaderboardLoading && !forceRefresh) return;
    
    // Only show loading for initial fetch or forced refresh
    if (leaderboard.length === 0 || forceRefresh) {
      setLeaderboardLoading(true);
    }
    
    try {
      const currentUser = auth().currentUser;
      if (!currentUser) return;

      // Get classroom data to find all students
      const classroomDoc = await firestore()
        .collection('classrooms')
        .doc(classroomId)
        .get({ source: forceRefresh ? 'server' : 'default' });

      if (!classroomDoc.exists()) {
        console.log('Classroom not found');
        setLeaderboard([]);
        return;
      }

      const classroomData = classroomDoc.data();
      const studentIds = classroomData?.students || [];

      if (studentIds.length === 0) {
        console.log('No students in classroom');
        setLeaderboard([]);
        return;
      }

      // Fetch all student user documents (force fresh data if needed)
      const studentPromises = studentIds.map(async (studentId: string) => {
        try {
          const userDoc = await firestore()
            .collection('users')
            .doc(studentId)
            .get({ source: forceRefresh ? 'server' : 'default' });

          if (userDoc.exists()) {
            const userData = userDoc.data();
            console.log('User data for student:', studentId, userData);
            
            // Try multiple fields for the name
            const userName = userData?.name || 
                           userData?.displayName || 
                           userData?.firstName || 
                           userData?.fullName ||
                           (userData?.email ? userData.email.split('@')[0] : null) ||
                           'Student';
            
            return {
              id: studentId,
              name: userName,
              email: userData?.email || '',
              totalEcoPoints: userData?.totalEcoPoints || 0,
              isCurrentUser: studentId === currentUser.uid
            };
          }
          return null;
        } catch (error) {
          console.error('Error fetching student data:', error);
          return null;
        }
      });

      const students = await Promise.all(studentPromises);
      const validStudents = students.filter(Boolean) as Array<Omit<LeaderboardEntry, 'rank'>>;

      // Sort by eco points (highest first) and add ranks
      const sortedStudents = validStudents
        .sort((a, b) => b.totalEcoPoints - a.totalEcoPoints)
        .map((student, index) => ({
          ...student,
          rank: index + 1
        }));

      console.log('Leaderboard fetched:', sortedStudents);
      
      // Only update if the data has actually changed
      const hasChanged = JSON.stringify(sortedStudents) !== JSON.stringify(leaderboard);
      if (hasChanged) {
        setLeaderboard(sortedStudents);
      }
    } catch (error) {
      console.error('Error fetching leaderboard:', error);
    } finally {
      setLeaderboardLoading(false);
    }
  };

  const getPlatformInfo = (platformId: string) => {
    const platforms = {
      'google-drive': { name: 'Google Drive', icon: '📁' },
      'dropbox': { name: 'Dropbox', icon: '📦' },
      'onedrive': { name: 'OneDrive', icon: '☁️' },
      'youtube': { name: 'YouTube', icon: '📹' }
    };
    return platforms[platformId as keyof typeof platforms] || { name: platformId, icon: '🔗' };
  };

  const renderAssignment = ({ item }: { item: Assignment }) => {
    const status = getAssignmentStatus(item);
    const isCompleted = status.text === 'Completed';
    const filteredOut = (assignmentTab === 'active' && isCompleted) || (assignmentTab === 'completed' && !isCompleted);
    
    if (filteredOut) return null;

    return (
      <TouchableOpacity 
        style={[styles.assignmentCard, isCompleted && styles.completedCard]}
        onPress={() => handleAssignmentPress(item)}
      >
        <View style={styles.assignmentHeader}>
          <View style={styles.assignmentInfo}>
            <Text style={styles.assignmentTitle}>{item.title}</Text>
            <Text style={styles.assignmentDescription} numberOfLines={2}>
              {item.description}
            </Text>
          </View>
          <View style={styles.assignmentBadge}>
            <Text style={styles.badgeText}>{item.ecoPoints || 10} Points</Text>
          </View>
        </View>

        <View style={styles.assignmentFooter}>
          <View style={styles.proofInfo}>
            <Text style={styles.proofLabel}>Proof Required:</Text>
            <Text style={styles.proofType}>
              {item.proofType === 'image' ? 'Photo' : 
               item.proofType === 'video' ? 'Video' : 'Photo or Video'}
            </Text>
          </View>
          
          <TouchableOpacity 
            style={[styles.statusButton, { backgroundColor: status.color }]}
            onPress={() => handleAssignmentPress(item)}
          >
            <Text style={styles.statusText}>{status.icon} {status.text}</Text>
          </TouchableOpacity>
        </View>

        {/* Platform Preferences */}
        {item.allowedPlatforms && item.allowedPlatforms.length > 0 && (
          <View style={styles.platformPreview}>
            <Text style={styles.platformPreviewLabel}>Upload to:</Text>
            <View style={styles.platformTags}>
              {item.allowedPlatforms.slice(0, 3).map((platformId) => {
                const platform = getPlatformInfo(platformId);
                return (
                  <View key={platformId} style={styles.platformTag}>
                    <Text style={styles.platformTagIcon}>{platform.icon}</Text>
                    <Text style={styles.platformTagName}>{platform.name}</Text>
                  </View>
                );
              })}
              {item.allowedPlatforms.length > 3 && (
                <View style={styles.platformTag}>
                  <Text style={styles.platformTagName}>+{item.allowedPlatforms.length - 3} more</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Custom Fields Preview */}
        {item.customFields && item.customFields.length > 0 && (
          <View style={styles.fieldsPreview}>
            <Text style={styles.fieldsPreviewLabel}>You'll need to provide:</Text>
            <View style={styles.fieldsList}>
              {item.customFields.slice(0, 3).map((field) => (
                <View key={field.id} style={styles.fieldPreviewItem}>
                  <Text style={styles.fieldPreviewIcon}>
                    {field.type === 'text' ? '✏️' : field.type === 'number' ? '🔢' : '📋'}
                  </Text>
                  <Text style={styles.fieldPreviewText}>
                    {field.label} {field.required && <Text style={styles.requiredStar}>*</Text>}
                  </Text>
                </View>
              ))}
              {item.customFields.length > 3 && (
                <Text style={styles.moreFieldsText}>+{item.customFields.length - 3} more fields</Text>
              )}
            </View>
          </View>
        )}

        {item.dueDate && (
          <View style={styles.dueDateContainer}>
            <Text style={styles.dueDateText}>
              Due: {new Date(item.dueDate).toLocaleDateString()}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const getFilteredAssignments = () => {
    return assignments.filter(assignment => {
      const status = getAssignmentStatus(assignment);
      const isCompleted = status.text === 'Completed';
      
      if (assignmentTab === 'active') {
        return !isCompleted;
      } else {
        return isCompleted;
      }
    });
  };

  const getMedalIcon = (rank: number) => {
    switch (rank) {
      case 1: return '🥇';
      case 2: return '🥈';
      case 3: return '🥉';
      default: return null;
    }
  };

  const getRankBadgeStyle = (rank: number) => {
    switch (rank) {
      case 1: return styles.goldRank;
      case 2: return styles.silverRank;
      case 3: return styles.bronzeRank;
      default: return {};
    }
  };

  const renderLeaderboardItem = ({ item }: { item: LeaderboardEntry }) => {
    const medal = getMedalIcon(item.rank);
    const isTopThree = item.rank <= 3;
    
    return (
      <View style={[
        styles.leaderboardItem, 
        item.isCurrentUser && styles.currentUserItem,
        isTopThree && styles.topThreeItem
      ]}>
        <View style={[styles.rankContainer, getRankBadgeStyle(item.rank)]}>
          {medal ? (
            <Text style={styles.medalIcon}>{medal}</Text>
          ) : (
            <Text style={[styles.rankText, item.isCurrentUser && styles.currentUserText]}>
              #{item.rank}
            </Text>
          )}
        </View>
        <View style={styles.studentInfo}>
          <Text style={[styles.studentName, item.isCurrentUser && styles.currentUserText]}>
            {item.name}
            {item.isCurrentUser && ' (You)'}
          </Text>
          <Text style={styles.studentEmail}>{item.email}</Text>
        </View>
        <View style={styles.pointsContainer}>
          <Text style={[styles.pointsText, item.isCurrentUser && styles.currentUserText]}>
            {item.totalEcoPoints}
          </Text>
          <Text style={styles.pointsLabel}>points</Text>
        </View>
      </View>
    );
  };

  const getTotalEcoPoints = () => {
    return assignments
      .filter(assignment => getAssignmentStatus(assignment).text === 'Completed')
      .reduce((total, assignment) => total + (assignment.ecoPoints || 10), 0);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Text style={styles.backButtonText}>←</Text>
          </TouchableOpacity>
          <View style={styles.headerInfo}>
            <Text style={styles.appName}>EcoQuest</Text>
            <Text style={styles.headerSubtitle}>Student Dashboard</Text>
          </View>
        </View>
        
        <View style={styles.classroomInfo}>
          <Text style={styles.classroomName}>{classroomName}</Text>
          <Text style={styles.classroomDescription}>Complete assignments to earn eco points!</Text>
        </View>

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{getTotalEcoPoints()}</Text>
            <Text style={styles.statLabel}>Eco Points Earned</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{assignments.filter(a => getAssignmentStatus(a).text === 'Completed').length}</Text>
            <Text style={styles.statLabel}>Assignments Completed</Text>
          </View>
        </View>
      </View>

      {/* Main Tab Navigation */}
      <View style={styles.mainTabContainer}>
        <TouchableOpacity 
          style={[styles.mainTab, mainTab === 'assignments' && styles.activeMainTab]}
          onPress={() => setMainTab('assignments')}
        >
          <Text style={[styles.mainTabText, mainTab === 'assignments' && styles.activeMainTabText]}>
            Assignments
          </Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.mainTab, mainTab === 'leaderboard' && styles.activeMainTab]}
          onPress={() => {
            setMainTab('leaderboard');
            if (leaderboard.length === 0) {
              fetchLeaderboard();
            }
          }}
        >
          <Text style={[styles.mainTabText, mainTab === 'leaderboard' && styles.activeMainTabText]}>
            Leaderboard
          </Text>
        </TouchableOpacity>
      </View>

      {mainTab === 'assignments' ? (
        <>
          {/* Assignment Sub-Tab Navigation */}
          <View style={styles.tabContainer}>
            <TouchableOpacity 
              style={[styles.tab, assignmentTab === 'active' && styles.activeTab]}
              onPress={() => setAssignmentTab('active')}
            >
              <Text style={[styles.tabText, assignmentTab === 'active' && styles.activeTabText]}>
                Active Assignments
              </Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.tab, assignmentTab === 'completed' && styles.activeTab]}
              onPress={() => setAssignmentTab('completed')}
            >
              <Text style={[styles.tabText, assignmentTab === 'completed' && styles.activeTabText]}>
                Completed
              </Text>
            </TouchableOpacity>
          </View>

          {/* Assignments List */}
          <FlatList
            data={getFilteredAssignments()}
            renderItem={renderAssignment}
            keyExtractor={item => item.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={() => (
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>
                  {assignmentTab === 'active' ? 'No Active Assignments' : 'No Completed Assignments Yet'}
                </Text>
                <Text style={styles.emptyText}>
                  {assignmentTab === 'active' 
                    ? 'Your teacher will post assignments here. Check back soon!'
                    : 'Complete assignments to see them here and track your progress!'
                  }
                </Text>
              </View>
            )}
          />
        </>
      ) : (
        // Leaderboard Content
        <View style={styles.leaderboardContainer}>
          {!leaderboardLoading && leaderboard.length > 0 && (
            <View style={styles.leaderboardHeader}>
              <Text style={styles.leaderboardTitle}>Class Rankings</Text>
              <Text style={styles.leaderboardSubtitle}>
                {leaderboard.length} student{leaderboard.length !== 1 ? 's' : ''} in this classroom
              </Text>
            </View>
          )}
          
          {leaderboardLoading ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Loading Leaderboard...</Text>
              <Text style={styles.emptyText}>
                Fetching student rankings...
              </Text>
            </View>
          ) : leaderboard.length > 0 ? (
            <FlatList
              data={leaderboard}
              renderItem={renderLeaderboardItem}
              keyExtractor={item => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={leaderboardLoading}
                  onRefresh={() => fetchLeaderboard(true)}
                  colors={['#2E7D32']}
                  tintColor="#2E7D32"
                />
              }
            />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No Students Found</Text>
              <Text style={styles.emptyText}>
                No other students in this classroom yet.
              </Text>
            </View>
          )}
        </View>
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
    paddingHorizontal: 20,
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
    paddingVertical: 16,
    paddingHorizontal: 20,
    backgroundColor: '#F0F9F4',
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#2E7D32',
    marginBottom: 16,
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
  statsContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: '600',
    color: '#1B4D3E',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6B7280',
    textAlign: 'center',
  },
  mainTabContainer: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    paddingHorizontal: 20,
    paddingTop: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  mainTab: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeMainTab: {
    borderBottomColor: '#2E7D32',
  },
  mainTabText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#6B7280',
  },
  activeMainTabText: {
    color: '#2E7D32',
    fontWeight: '600',
  },
  leaderboardContainer: {
    flex: 1,
    paddingHorizontal: 20,
  },
  leaderboardHeader: {
    paddingVertical: 20,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    marginBottom: 16,
  },
  leaderboardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 4,
  },
  leaderboardSubtitle: {
    fontSize: 14,
    color: '#6B7280',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 12,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  activeTab: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
  },
  activeTabText: {
    color: '#1B4D3E',
    fontWeight: '600',
  },
  list: {
    flex: 1,
    paddingHorizontal: 20,
  },
  listContent: {
    paddingTop: 16,
    paddingBottom: 20,
  },
  assignmentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  completedCard: {
    backgroundColor: '#F0F9F4',
    borderColor: '#E8F5E8',
  },
  assignmentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  assignmentInfo: {
    flex: 1,
    marginRight: 12,
  },
  assignmentTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 8,
    letterSpacing: -0.1,
  },
  assignmentDescription: {
    fontSize: 14,
    fontWeight: '400',
    color: '#6B7280',
    lineHeight: 20,
  },
  assignmentBadge: {
    backgroundColor: '#FFF3CD',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FFEAA7',
  },
  badgeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#B45309',
  },
  assignmentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  proofInfo: {
    flex: 1,
  },
  proofLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6B7280',
    marginBottom: 4,
  },
  proofType: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  statusButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ffffff',
  },
  dueDateContainer: {
    backgroundColor: '#FEF3F2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  dueDateText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#B91C1C',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '400',
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 24,
  },
  platformPreview: {
    backgroundColor: '#F0F9F4',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  platformPreviewLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2E7D32',
    marginBottom: 6,
  },
  platformTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  platformTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8F5E8',
  },
  platformTagIcon: {
    fontSize: 12,
    marginRight: 4,
  },
  platformTagName: {
    fontSize: 11,
    fontWeight: '500',
    color: '#374151',
  },
  fieldsPreview: {
    backgroundColor: '#FEF3F2',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  fieldsPreviewLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
    marginBottom: 6,
  },
  fieldsList: {
    gap: 4,
  },
  fieldPreviewItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fieldPreviewIcon: {
    fontSize: 12,
    marginRight: 6,
  },
  fieldPreviewText: {
    fontSize: 12,
    fontWeight: '400',
    color: '#6B7280',
  },
  requiredStar: {
    color: '#DC2626',
    fontWeight: '600',
  },
  moreFieldsText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#9CA3AF',
    fontStyle: 'italic',
  },
  leaderboardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  currentUserItem: {
    backgroundColor: '#F0F9F4',
    borderWidth: 2,
    borderColor: '#2E7D32',
  },
  rankContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  rankText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#374151',
  },
  currentUserText: {
    color: '#2E7D32',
  },
  studentInfo: {
    flex: 1,
    marginRight: 12,
  },
  studentName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 4,
  },
  studentEmail: {
    fontSize: 14,
    color: '#6B7280',
  },
  pointsContainer: {
    alignItems: 'flex-end',
  },
  pointsText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  pointsLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  topThreeItem: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  medalIcon: {
    fontSize: 24,
  },
  goldRank: {
    backgroundColor: '#FEF3C7',
    borderWidth: 2,
    borderColor: '#F59E0B',
  },
  silverRank: {
    backgroundColor: '#F3F4F6',
    borderWidth: 2,
    borderColor: '#9CA3AF',
  },
  bronzeRank: {
    backgroundColor: '#FED7AA',
    borderWidth: 2,
    borderColor: '#EA580C',
  },
});

export default StudentClassroomDetail;