import React, { useState, useEffect } from 'react';
import Colors from '../constants/Colors';
import { View, Text, StyleSheet, SafeAreaView, Modal, TextInput, Alert, TouchableOpacity, FlatList } from 'react-native';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

interface Classroom {
  id: string;
  name: string;
  teacherId: string;
  teacherName: string;
  joinCode: string;
  students: string[];
  createdAt: any;
}

const TeacherDashboard = ({ navigation }: { navigation: any }) => {
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [classroomName, setClassroomName] = useState('');
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [menuVisible, setMenuVisible] = useState<Record<string, boolean>>({});

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            auth().signOut().catch((error) => {
              console.error('Sign out error:', error);
              Alert.alert('Error', 'Failed to sign out. Please try again.');
            });
          },
        },
      ]
    );
  };

  useEffect(() => {
    const currentUser = auth().currentUser;
    if (currentUser) {
      const unsubscribe = firestore().collection('classrooms').where('teacherId', '==', currentUser.uid).onSnapshot(querySnapshot => {
        const classroomsData: Classroom[] = [];
        querySnapshot.forEach(documentSnapshot => {
          classroomsData.push({ ...documentSnapshot.data() as Classroom, id: documentSnapshot.id });
        });
        setClassrooms(classroomsData);
      });
      return () => unsubscribe();
    }
  }, []);

  const handleCreateClassroom = async () => {
    if (!classroomName.trim()) { Alert.alert('Error', 'Please enter a classroom name.'); return; }
    try {
      const currentUser = auth().currentUser;
      if (!currentUser) return;
      const teacherDoc = await firestore().collection('users').doc(currentUser.uid).get();
      const teacherName = teacherDoc.data()?.fullName || currentUser.email;
      const joinCode = Math.floor(100000 + Math.random() * 900000).toString();
      await firestore().collection('classrooms').add({
        name: classroomName.trim(),
        teacherId: currentUser.uid,
        teacherName: teacherName,
        joinCode: joinCode,
        students: [],
        createdAt: firestore.FieldValue.serverTimestamp(),
      });
      Alert.alert('Success!', `Classroom "${classroomName}" created with join code: ${joinCode}`);
      setClassroomName('');
      setIsModalVisible(false);
    } catch (error) { console.error('Error creating classroom:', error); Alert.alert('Error', 'Could not create classroom.'); }
  };

  const toggleMenu = (classroomId: string) => {
    setMenuVisible(prev => ({
      ...prev,
      [classroomId]: !prev[classroomId]
    }));
  };

  const closeAllMenus = () => {
    setMenuVisible({});
  };

  const deleteClassroom = async (classroom: Classroom) => {
    Alert.alert(
      'Delete Classroom',
      `Are you sure you want to delete "${classroom.name}"?\n\nThis will permanently delete:\n• The classroom\n• All assignments\n• All student submissions\n\nThis action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const batch = firestore().batch();
              
              // Delete all assignments and their submissions
              const assignmentsSnapshot = await firestore()
                .collection('classrooms')
                .doc(classroom.id)
                .collection('assignments')
                .get();
              
              for (const assignmentDoc of assignmentsSnapshot.docs) {
                // Delete submissions for this assignment
                const submissionsSnapshot = await firestore()
                  .collection('submissions')
                  .where('assignmentId', '==', assignmentDoc.id)
                  .where('classroomId', '==', classroom.id)
                  .get();
                
                submissionsSnapshot.docs.forEach(submissionDoc => {
                  batch.delete(submissionDoc.ref);
                });
                
                // Delete the assignment
                batch.delete(assignmentDoc.ref);
              }
              
              // Delete the classroom
              batch.delete(firestore().collection('classrooms').doc(classroom.id));
              
              await batch.commit();
              
              Alert.alert('Success', 'Classroom deleted successfully.');
              closeAllMenus();
            } catch (error) {
              console.error('Error deleting classroom:', error);
              Alert.alert('Error', 'Failed to delete classroom. Please try again.');
            }
          }
        }
      ]
    );
  };

  const renderClassroom = ({ item }: { item: Classroom }) => (
    <TouchableOpacity 
      onPress={() => {
        closeAllMenus();
        navigation.navigate('ClassroomDetail', { classroomId: item.id, classroomName: item.name });
      }} 
      style={styles.classCard}
    >
      <View style={styles.cardHeader}>
        <View style={styles.classIcon}>
          <Text style={styles.classIconText}>🌱</Text>
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.className}>{item.name}</Text>
          <Text style={styles.studentCount}>{item.students?.length || 0} students enrolled</Text>
        </View>
        <TouchableOpacity
          style={styles.menuButton}
          onPress={(e) => {
            e.stopPropagation();
            toggleMenu(item.id);
          }}
        >
          <Text style={styles.menuButtonText}>⋮</Text>
        </TouchableOpacity>
      </View>
      
      {menuVisible[item.id] && (
        <View style={styles.menuDropdown}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={(e) => {
              e.stopPropagation();
              deleteClassroom(item);
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.menuItemText}>Delete</Text>
          </TouchableOpacity>
        </View>
      )}
      
      <View style={styles.cardFooter}>
        <View style={styles.codeContainer}>
          <Text style={styles.codeLabel}>Class Code</Text>
          <Text style={styles.classCode}>{item.joinCode}</Text>
        </View>
        <View style={styles.arrowIcon}>
          <Text style={styles.arrowText}>→</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <View style={styles.brandSection}>
            <Text style={styles.appName}>EcoQuest</Text>
            <Text style={styles.headerSubtitle}>Teacher Dashboard</Text>
          </View>
          <TouchableOpacity onPress={handleSignOut} style={styles.signOutButton}>
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </View>
      </View>
      
      <View style={styles.content}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Your Classes</Text>
          <Text style={styles.sectionSubtitle}>Manage your environmental learning classrooms</Text>
        </View>
        
        <FlatList
          data={classrooms}
          renderItem={renderClassroom}
          keyExtractor={item => item.id}
          style={styles.list}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          onScroll={closeAllMenus}
          scrollEventThrottle={100}
          ListEmptyComponent={() => (
            <View style={styles.emptyState}>
              <View style={styles.emptyIcon}>
                <Text style={styles.emptyIconText}>📚</Text>
              </View>
              <Text style={styles.emptyTitle}>No classes yet</Text>
              <Text style={styles.emptyText}>Create your first class to start teaching environmental awareness</Text>
            </View>
          )}
        />
      </View>
      
      <TouchableOpacity style={styles.createButton} onPress={() => setIsModalVisible(true)}>
        <Text style={styles.createButtonText}>Create New Class</Text>
      </TouchableOpacity>
      
      <Modal animationType="slide" transparent={true} visible={isModalVisible} onRequestClose={() => setIsModalVisible(false)}>
        <View style={styles.modalContainer}>
          <View style={styles.modalView}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create class</Text>
            </View>
            
            <View style={styles.modalForm}>
              <TextInput 
                style={styles.input} 
                placeholder="Class name" 
                value={classroomName} 
                onChangeText={setClassroomName}
                placeholderTextColor="#5f6368"
              />
            </View>
            
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalButton} onPress={() => setIsModalVisible(false)}>
                <Text style={styles.modalButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonPrimary]} onPress={handleCreateClassroom}>
                <Text style={[styles.modalButtonText, styles.modalButtonPrimaryText]}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#ffffff' 
  },
  header: {
    backgroundColor: Colors.headerBackground || '#4FB300',
    paddingTop: 20,
    paddingBottom: 24,
    paddingHorizontal: 32,
    borderBottomWidth: 0,
    // subtle shadow instead of border
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandSection: {
    flex: 1,
  },
  appName: {
    fontSize: 24,
    fontWeight: '600',
    color: Colors.textWhite,
    letterSpacing: -0.3,
    marginBottom: 2,
  },
  headerSubtitle: {
    fontSize: 14,
    fontWeight: '400',
    color: Colors.textWhite,
    letterSpacing: 0.1,
  },
  signOutButton: {
    backgroundColor: 'transparent',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  signOutText: { 
    fontSize: 14, 
    color: Colors.textWhite,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  content: { 
    flex: 1, 
    paddingHorizontal: 32,
    paddingTop: 32,
  },
  sectionHeader: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '600',
    color: '#1A1A1A',
    letterSpacing: -0.2,
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 16,
    color: '#6B7280',
    fontWeight: '400',
    lineHeight: 24,
  },
  list: { 
    flex: 1,
  },
  listContent: {
    paddingBottom: 120,
  },
  classCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  classIcon: {
    width: 48,
    height: 48,
    backgroundColor: '#F0F9F4',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  classIconText: {
    fontSize: 24,
  },
  cardInfo: {
    flex: 1,
  },
  className: { 
    fontSize: 18, 
    fontWeight: '600', 
    color: '#1A1A1A',
    marginBottom: 4,
    letterSpacing: -0.1,
  },
  studentCount: { 
    fontSize: 14, 
    color: '#6B7280',
    fontWeight: '400',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  codeContainer: {
    flex: 1,
  },
  codeLabel: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  classCode: { 
    fontWeight: '600', 
    color: '#2E7D32',
    fontSize: 16,
    fontFamily: 'monospace',
  },
  arrowIcon: {
    width: 32,
    height: 32,
    backgroundColor: '#F0F9F4',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arrowText: {
    fontSize: 16,
    color: '#2E7D32',
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 80,
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    backgroundColor: '#F9FAFB',
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyIconText: {
    fontSize: 32,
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
    color: '#6B7280', 
    textAlign: 'center',
    lineHeight: 24,
    fontWeight: '400',
  },
  createButton: { 
    position: 'absolute', 
    left: 32,
    right: 32,
    bottom: 32, 
    backgroundColor: Colors.primaryDark, 
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  createButtonText: { 
    fontSize: 16, 
    color: Colors.textWhite, 
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  modalContainer: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center', 
    backgroundColor: 'rgba(0, 0, 0, 0.5)' 
  },
  modalView: { 
    width: '90%', 
    backgroundColor: '#FFFFFF', 
    borderRadius: 20, 
    padding: 32, 
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: { 
    fontSize: 22, 
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 8,
    letterSpacing: -0.2,
  },
  modalSubtitle: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
  },
  modalForm: {
    marginBottom: 32,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 8,
    letterSpacing: 0.1,
  },
  input: { 
    backgroundColor: '#F9FAFB', 
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 16,
    fontWeight: '400',
    color: '#1F2937',
  },
  modalButtons: { 
    flexDirection: 'row', 
    gap: 12,
  },
  modalButton: { 
    flex: 1, 
    paddingVertical: 16, 
    borderRadius: 12, 
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  modalButtonPrimary: { 
    backgroundColor: '#2E7D32',
    borderColor: '#2E7D32',
  },
  modalButtonText: { 
    fontSize: 16, 
    fontWeight: '500', 
    color: '#374151' 
  },
  modalButtonPrimaryText: { 
    color: '#FFFFFF',
    fontWeight: '600',
  },
  menuButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  menuButtonText: {
    fontSize: 16,
    color: '#6B7280',
    fontWeight: '600',
    lineHeight: 16,
  },
  menuDropdown: {
    position: 'absolute',
    top: 45,
    right: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    zIndex: 1000,
    minWidth: 120,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 6,
    marginHorizontal: 4,
    marginVertical: 2,
  },
  menuItemText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#DC2626',
    textAlign: 'center',
  },
});

export default TeacherDashboard;