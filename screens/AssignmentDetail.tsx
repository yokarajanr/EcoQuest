import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  FlatList,
  Alert,
  Linking,
  Modal,
} from 'react-native';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

interface AssignmentDetailProps {
  route: {
    params: {
      assignmentId: string;
      classroomId: string;
      assignment: any;
    };
  };
  navigation: any;
}

interface Submission {
  id: string;
  studentId: string;
  studentName: string;
  proofUrl: string;
  proofType: 'image' | 'video' | 'both';
  submittedAt: any;
  status: 'pending' | 'approved' | 'rejected';
  teacherFeedback?: string;
  ecoPointsAwarded: number;
  description?: string;
  customFieldValues?: Record<string, string>;
}

const AssignmentDetail: React.FC<AssignmentDetailProps> = ({ route, navigation }) => {
  const { assignmentId, classroomId, assignment } = route.params;
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [menuVisible, setMenuVisible] = useState(false);

  const handleDeleteAssignment = async () => {
    Alert.alert(
      'Delete Assignment',
      `Are you sure you want to delete "${assignment.title}"? This will also delete all submissions and cannot be undone.`,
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
              
              // Find and delete all related submissions
              const submissionsSnapshot = await firestore()
                .collection('submissions')
                .where('assignmentId', '==', assignmentId)
                .where('classroomId', '==', classroomId)
                .get();
              
              submissionsSnapshot.forEach((doc) => {
                batch.delete(doc.ref);
              });
              
              // Commit the batch
              await batch.commit();
              
              Alert.alert('Success', 'Assignment and all submissions have been deleted.');
              navigation.goBack();
            } catch (error) {
              console.error('Error deleting assignment:', error);
              Alert.alert('Error', 'Failed to delete assignment. Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleEditAssignment = () => {
    navigation.navigate('CreateAssignment', {
      classroomId,
      classroomName: assignment.classroomName || 'Classroom',
      editMode: true,
      assignmentToEdit: assignment
    });
  };

  useEffect(() => {
    console.log('Setting up submissions listener for assignmentId:', assignmentId);
    
    const unsubscribe = firestore()
      .collection('submissions')
      .where('assignmentId', '==', assignmentId)
      .onSnapshot(
        querySnapshot => {
          console.log('Submissions snapshot received:', querySnapshot?.size || 0, 'documents');
          const submissionsData: Submission[] = [];
          if (querySnapshot && !querySnapshot.empty) {
            querySnapshot.forEach(doc => {
              console.log('Processing submission:', doc.id, doc.data());
              submissionsData.push({
                ...doc.data() as Submission,
                id: doc.id
              });
            });
          }
          // Sort the data in JavaScript instead of Firestore
          submissionsData.sort((a, b) => {
            const aDate = a.submittedAt?.toDate?.() || new Date(0);
            const bDate = b.submittedAt?.toDate?.() || new Date(0);
            return bDate.getTime() - aDate.getTime(); // desc order
          });
          
          console.log('Setting submissions state with', submissionsData.length, 'items');
          setSubmissions(submissionsData);
          setLoading(false);
        },
        error => {
          console.error('Error in submissions listener:', error);
          Alert.alert(
            'Connection Error',
            'Unable to load submissions. Please check your internet connection.',
            [{ text: 'OK' }]
          );
          setLoading(false);
        }
      );

    return () => {
      console.log('Cleaning up submissions listener');
      unsubscribe();
    };
  }, [assignmentId]);

  const handleApproveSubmission = async (submissionId: string, studentId: string) => {
    if (!submissionId || !studentId) {
      console.error('Missing required parameters:', { submissionId, studentId });
      Alert.alert('Error', 'Invalid submission data. Please try again.');
      return;
    }
    
    try {
      console.log('Approving submission:', submissionId, 'for student:', studentId);
      console.log('Assignment object:', assignment);
      console.log('Assignment ecoPoints:', assignment?.ecoPoints);
      
      const ecoPointsToAward = assignment?.ecoPoints || 10; // Default to 10 if undefined
      
      // Update submission status first
      await firestore()
        .collection('submissions')
        .doc(submissionId)
        .update({
          status: 'approved',
          ecoPointsAwarded: ecoPointsToAward,
          teacherFeedback: 'Great work! Assignment completed successfully.',
          approvedAt: firestore.Timestamp.now(),
          approvedBy: 'teacher'
        });

      // Then update student's total eco points
      const studentRef = firestore().collection('users').doc(studentId);
      const studentDoc = await studentRef.get();
      
      if (studentDoc.exists()) {
        const currentPoints = studentDoc.data()?.totalEcoPoints || 0;
        await studentRef.set({
          totalEcoPoints: currentPoints + ecoPointsToAward,
          lastEcoPointsUpdate: firestore.Timestamp.now()
        }, { merge: true });
      }

      console.log('Submission approved and eco points awarded successfully');
      Alert.alert('Success', `Assignment approved and ${ecoPointsToAward} eco points awarded to student!`);
    } catch (error) {
      console.error('Error approving submission:', error);
      Alert.alert('Error', 'Could not approve submission. Please try again.');
    }
  };

  const handleRejectSubmission = async (submissionId: string) => {
    Alert.alert(
      'Reject Submission',
      'Are you sure you want to reject this submission?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log('Rejecting submission:', submissionId);
              
              await firestore()
                .collection('submissions')
                .doc(submissionId)
                .update({
                  status: 'rejected',
                  teacherFeedback: 'Please resubmit with clearer proof of completion.',
                  rejectedAt: firestore.Timestamp.now(),
                  rejectedBy: 'teacher' // You can replace with actual teacher ID if available
                });
              
              console.log('Submission rejected successfully');
              Alert.alert('Submission Rejected', 'Student will be notified to resubmit.');
            } catch (error) {
              console.error('Error rejecting submission:', error);
              Alert.alert('Error', 'Could not reject submission. Please try again.');
            }
          }
        }
      ]
    );
  };

  const renderCustomFields = (submission: Submission) => {
    if (!submission.customFieldValues || !assignment.customFields || assignment.customFields.length === 0) {
      return null;
    }

    return (
      <View style={styles.customFieldsContainer}>
        <Text style={styles.customFieldsTitle}>Additional Information:</Text>
        {assignment.customFields.map((field: any) => {
          const value = submission.customFieldValues?.[field.id];
          if (!value) return null;
          
          return (
            <View key={field.id} style={styles.customFieldRow}>
              <Text style={styles.customFieldLabel}>{field.label}:</Text>
              <Text style={styles.customFieldValue}>{value}</Text>
            </View>
          );
        })}
      </View>
    );
  };

  const renderSubmission = ({ item }: { item: Submission }) => {
    console.log('Rendering submission:', item.id, item.studentName);
    return (
    <View style={styles.submissionCard}>
      <View style={styles.submissionHeader}>
        <View style={styles.studentInfo}>
          <Text style={styles.studentName}>{item.studentName}</Text>
          <Text style={styles.submissionDate}>
            Submitted: {item.submittedAt?.toDate?.()?.toLocaleDateString() || 'Unknown'}
          </Text>
        </View>
        <View style={[styles.statusBadge, styles[`status_${item.status}`]]}>
          <Text style={styles.statusText}>
            {item.status === 'pending' ? 'Pending' : 
             item.status === 'approved' ? 'Approved' : 'Rejected'}
          </Text>
        </View>
      </View>

      <View style={styles.proofContainer}>
        <Text style={styles.proofLabel}>Submitted Proof:</Text>
        <View style={styles.linkContainer}>
          <View style={styles.linkInfo}>
            <Text style={styles.linkIcon}>
              {item.proofType === 'video' ? '🎥' : '📷'}
            </Text>
            <View style={styles.linkDetails}>
              <Text style={styles.linkText} numberOfLines={2}>
                {item.proofUrl}
              </Text>
              <Text style={styles.linkType}>
                {item.proofType === 'video' ? 'Video Link' : 
                 item.proofType === 'image' ? 'Image Link' : 'Media Link'}
              </Text>
            </View>
          </View>
          <TouchableOpacity 
            style={styles.viewButton}
            onPress={() => {
              Linking.openURL(item.proofUrl).catch(() => {
                Alert.alert('Error', 'Could not open this link.');
              });
            }}
          >
            <Text style={styles.viewButtonText}>👁️ View</Text>
          </TouchableOpacity>
        </View>
        
        {item.description && (
          <View style={styles.descriptionContainer}>
            <Text style={styles.descriptionLabel}>Student Description:</Text>
            <Text style={styles.descriptionText}>{item.description}</Text>
          </View>
        )}

        {renderCustomFields(item)}
      </View>

      {item.status === 'pending' && (
        <View style={styles.actionButtons}>
          <TouchableOpacity 
            style={[styles.actionButton, styles.approveButton]}
            onPress={() => handleApproveSubmission(item.id, item.studentId)}
          >
            <Text style={styles.actionButtonText}>✓ Approve</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.actionButton, styles.rejectButton]}
            onPress={() => handleRejectSubmission(item.id)}
          >
            <Text style={styles.actionButtonText}>✗ Reject</Text>
          </TouchableOpacity>
        </View>
      )}

      {item.status === 'approved' && (
        <View style={styles.approvalInfo}>
          <Text style={styles.approvalText}>
            ✅ Awarded {item.ecoPointsAwarded} eco points
          </Text>
        </View>
      )}
    </View>
    );
  };

  const getSubmissionStats = () => {
    const pending = submissions.filter(s => s.status === 'pending').length;
    const approved = submissions.filter(s => s.status === 'approved').length;
    const rejected = submissions.filter(s => s.status === 'rejected').length;
    
    const stats = { pending, approved, rejected, total: submissions.length };
    console.log('Calculated stats:', stats, 'from', submissions.length, 'submissions');
    return stats;
  };

  const stats = getSubmissionStats();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>{assignment.title}</Text>
          <Text style={styles.headerSubtitle}>Assignment Submissions</Text>
        </View>
        <TouchableOpacity 
          style={styles.menuButton}
          onPress={() => setMenuVisible(!menuVisible)}
        >
          <Text style={styles.menuButtonIcon}>⋮</Text>
        </TouchableOpacity>
        
        {/* Menu Dropdown */}
        {menuVisible && (
          <View style={styles.menuDropdown}>
            <TouchableOpacity 
              style={styles.menuItem}
              onPress={() => {
                setMenuVisible(false);
                handleEditAssignment();
              }}
            >
              <Text style={styles.menuText}>Edit</Text>
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity 
              style={styles.menuItem}
              onPress={() => {
                setMenuVisible(false);
                handleDeleteAssignment();
              }}
            >
              <Text style={[styles.menuText, styles.deleteText]}>Delete</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{stats.total}</Text>
          <Text style={styles.statLabel}>Total</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, {color: '#F59E0B'}]}>{stats.pending}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, {color: '#10B981'}]}>{stats.approved}</Text>
          <Text style={styles.statLabel}>Approved</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNumber, {color: '#DC2626'}]}>{stats.rejected}</Text>
          <Text style={styles.statLabel}>Rejected</Text>
        </View>
      </View>

      <FlatList
        key={`submissions-${submissions.length}`}
        data={submissions}
        renderItem={renderSubmission}
        keyExtractor={item => item.id}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        extraData={submissions}
        ListEmptyComponent={() => (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📝</Text>
            <Text style={styles.emptyTitle}>No Submissions Yet</Text>
            <Text style={styles.emptyText}>
              Students haven't submitted their work for this assignment yet.
            </Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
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
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1B4D3E',
    marginBottom: 2,
  },
  headerSubtitle: {
    fontSize: 14,
    fontWeight: '400',
    color: '#6B7280',
  },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6B7280',
    textTransform: 'uppercase',
  },
  list: {
    flex: 1,
    paddingHorizontal: 20,
  },
  listContent: {
    paddingBottom: 20,
  },
  submissionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  submissionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 4,
  },
  submissionDate: {
    fontSize: 12,
    fontWeight: '400',
    color: '#6B7280',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  status_pending: {
    backgroundColor: '#FEF3CD',
  },
  status_approved: {
    backgroundColor: '#DCFCE7',
  },
  status_rejected: {
    backgroundColor: '#FEE2E2',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  proofContainer: {
    marginBottom: 16,
  },
  proofLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  proofImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  videoContainer: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
  },
  videoIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  videoText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  approveButton: {
    backgroundColor: '#10B981',
  },
  rejectButton: {
    backgroundColor: '#DC2626',
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
  approvalInfo: {
    backgroundColor: '#DCFCE7',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  approvalText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#10B981',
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
  linkContainer: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginTop: 8,
  },
  linkInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  linkIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  linkDetails: {
    flex: 1,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '400',
    color: '#374151',
    marginBottom: 4,
  },
  linkType: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6B7280',
  },
  viewButton: {
    backgroundColor: '#1B4D3E',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  viewButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#ffffff',
  },
  descriptionContainer: {
    backgroundColor: '#F0F9F4',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  descriptionLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#2E7D32',
    marginBottom: 4,
  },
  descriptionText: {
    fontSize: 14,
    fontWeight: '400',
    color: '#374151',
    lineHeight: 20,
  },
  customFieldsContainer: {
    backgroundColor: '#FEF3F2',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  customFieldsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
    marginBottom: 8,
  },
  customFieldRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  customFieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginRight: 8,
    minWidth: 80,
  },
  customFieldValue: {
    fontSize: 14,
    fontWeight: '400',
    color: '#6B7280',
    flex: 1,
  },
  menuButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    position: 'relative',
  },
  menuButtonIcon: {
    fontSize: 20,
    color: '#6B7280',
    fontWeight: '600',
  },
  menuDropdown: {
    position: 'absolute',
    top: 45,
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

export default AssignmentDetail;