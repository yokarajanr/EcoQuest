import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, SafeAreaView, Modal, TextInput, Alert, TouchableOpacity, FlatList, ScrollView } from 'react-native';
import Colors from '../constants/Colors';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

interface StudentDashboardProps {
  navigation: any;
}

interface Classroom {
  id: string;
  name: string;
  teacherName?: string;
  teacherEmail?: string;
  joinCode: string;
  students: string[];
}

const StudentDashboard: React.FC<StudentDashboardProps> = ({ navigation }) => {
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [userData, setUserData] = useState<any>(null);
  const [totalEcoPoints, setTotalEcoPoints] = useState(0);
  const [isEcoPointsSyncing, setIsEcoPointsSyncing] = useState(false);
  const isMountedRef = useRef(true);

  const handleJoinClassroom = async () => {
    if (!joinCode.trim()) {
      Alert.alert('Error', 'Please enter a join code.');
      return;
    }
    
    try {
      const currentUser = auth().currentUser;
      if (!currentUser) {
        Alert.alert('Error', 'You must be logged in to join a classroom.');
        return;
      }

      const classroomQuery = await firestore()
        .collection('classrooms')
        .where('joinCode', '==', joinCode.trim())
        .get();
        
      if (classroomQuery.empty) {
        Alert.alert('Error', 'No classroom found with that join code.');
        return;
      }
      
      const classroomDoc = classroomQuery.docs[0];
      const classroomData = classroomDoc.data();
      
      // Check if student is already in the classroom
      if (classroomData.students && classroomData.students.includes(currentUser.uid)) {
        Alert.alert('Already Joined', `You are already a member of "${classroomData.name}".`);
        setJoinCode('');
        setIsModalVisible(false);
        return;
      }
      
      await classroomDoc.ref.update({
        students: firestore.FieldValue.arrayUnion(currentUser.uid),
      });
      
      Alert.alert('Success!', `You have joined the classroom "${classroomData.name}".`);
      setJoinCode('');
      setIsModalVisible(false);
      
      // The real-time listener will automatically update the classrooms list
    } catch (error) {
      console.error('Error joining classroom:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      Alert.alert('Error', `Could not join classroom: ${errorMessage}`);
    }
  };

  const handleGoToGame = () => {
    navigation.navigate('UnityGameScreen');
  };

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

  const handleGoToEcoHistory = () => {
    navigation.navigate('EcoPointsHistory');
  };

  const syncEcoPointsFromSubmissions = async (userId: string) => {
    // Check if component is still mounted and user is authenticated
    if (!isMountedRef.current) {
      console.log('Component unmounted, skipping eco points sync');
      return;
    }

    const currentUser = auth().currentUser;
    if (!currentUser || currentUser.uid !== userId) {
      console.log('User not authenticated or user mismatch, skipping eco points sync');
      setIsEcoPointsSyncing(false);
      return;
    }

    // Prevent multiple simultaneous sync operations
    if (isEcoPointsSyncing) {
      console.log('Eco points sync already in progress, skipping...');
      return;
    }

    setIsEcoPointsSyncing(true);
    try {
      // Double-check authentication and mount status before proceeding
      if (!isMountedRef.current || !auth().currentUser) {
        console.log('Component unmounted or user signed out during sync initialization');
        return;
      }

      console.log('Starting eco points sync for user:', userId);
      
      const submissionsSnapshot = await firestore()
        .collection('submissions')
        .where('studentId', '==', userId)
        .where('status', '==', 'approved')
        .get();

      let totalEcoPoints = 0;
      for (const doc of submissionsSnapshot.docs) {
        const submissionData = doc.data();
        const points = submissionData.ecoPointsAwarded || 0;
        totalEcoPoints += points;
        console.log('Found submission with points:', points);
      }

      // Triple-check authentication and mount status before updating
      const finalAuthCheck = auth().currentUser;
      if (!isMountedRef.current || !finalAuthCheck || finalAuthCheck.uid !== userId) {
        console.log('Authentication or mount status changed during sync, aborting');
        return;
      }

      // Always sync the correct total (even if 0)
      console.log('Syncing user eco points to:', totalEcoPoints);
      
      // Use set with merge to avoid permission issues if document doesn't exist
      await firestore()
        .collection('users')
        .doc(userId)
        .set({
          totalEcoPoints: totalEcoPoints,
          lastEcoPointsUpdate: firestore.Timestamp.now()
        }, { merge: true });
      
      console.log('Eco points sync completed successfully');
    } catch (error) {
      console.error('Error syncing eco points:', error);
      // Don't throw the error to prevent crashes
    } finally {
      setIsEcoPointsSyncing(false);
    }
  };

  useEffect(() => {
    let classroomsUnsubscribe: (() => void) | undefined;
    let userUnsubscribe: (() => void) | undefined;
    
    // Set up auth state listener to clean up when user signs out
    const authUnsubscribe = auth().onAuthStateChanged((user) => {
      if (!user) {
        // User signed out, immediately clean up any ongoing sync operations
        console.log('User signed out, cleaning up sync operations');
        setIsEcoPointsSyncing(false);
        setUserData(null);
        setTotalEcoPoints(0);
        setClassrooms([]);
        
        // Clean up any existing listeners
        if (classroomsUnsubscribe) classroomsUnsubscribe();
        if (userUnsubscribe) userUnsubscribe();
        return;
      }
      
      // User is authenticated, set up Firestore listeners
      const currentUser = user;
      
      // Listen to classrooms
      classroomsUnsubscribe = firestore().collection('classrooms').where('students', 'array-contains', currentUser.uid)
          .onSnapshot(querySnapshot => {
              const classroomsData: Classroom[] = [];
              querySnapshot.forEach(documentSnapshot => {
                  classroomsData.push({ 
                    ...documentSnapshot.data() as Classroom, 
                    id: documentSnapshot.id 
                  });
              });
              setClassrooms(classroomsData);
          });
      
      // Listen to user data for eco points
      userUnsubscribe = firestore().collection('users').doc(currentUser.uid)
          .onSnapshot(userSnapshot => {
              // Triple-check: component mounted, user authenticated, and user ID matches
              const stillAuthenticated = auth().currentUser;
              if (!isMountedRef.current || !stillAuthenticated || stillAuthenticated.uid !== currentUser.uid) {
                console.log('Component unmounted or auth changed, ignoring user snapshot');
                return;
              }
              
              if (userSnapshot.exists()) {
                  const userData = userSnapshot.data();
                  setUserData(userData);
                  const userEcoPoints = userData?.totalEcoPoints || 0;
                  setTotalEcoPoints(userEcoPoints);
                  
                  // Note: Removed automatic sync on every user data change to prevent permission errors
                  // The sync will only happen on initial load or manual refresh
              }
          });
      
      // Do an initial sync once when the component loads
      if (isMountedRef.current) {
        syncEcoPointsFromSubmissions(currentUser.uid);
      }
    });
    
    return () => {
        // Mark component as unmounted to prevent any ongoing operations
        isMountedRef.current = false;
        // Clean up all listeners
        authUnsubscribe();
        if (classroomsUnsubscribe) classroomsUnsubscribe();
        if (userUnsubscribe) userUnsubscribe();
    };
  }, []);

  const renderClassroom = ({ item }: { item: Classroom }) => (
    <TouchableOpacity 
      style={styles.classroomCard}
      onPress={() => {
        console.log('Navigating to StudentClassroomDetail with params:', {
          classroomId: item.id,
          classroomName: item.name
        });
        navigation.navigate('StudentClassroomDetail', { 
          classroomId: item.id,
          classroomName: item.name
        });
      }}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardIcon}>
          <Text style={styles.cardIconText}>📚</Text>
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardTitle}>{item.name}</Text>
          <Text style={styles.cardSubtitle}>Teacher: {item.teacherName || item.teacherEmail}</Text>
        </View>
        <Text style={styles.cardArrow}>→</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.welcomeText}>Hello Student!</Text>
            <Text style={styles.title}>Your Learning Journey</Text>
          </View>
          <TouchableOpacity onPress={handleSignOut} style={styles.logoutButton}>
            <Text style={styles.logoutText}>Sign out</Text>
          </TouchableOpacity>
        </View>
        
        <View style={styles.statsContainer}>
          <TouchableOpacity style={styles.gameButton} onPress={handleGoToGame}>
            <Text style={styles.gameButtonIcon}>🎮</Text>
            <Text style={styles.gameButtonText}>Game</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ecoButton} onPress={handleGoToEcoHistory}>
            <Text style={styles.ecoButtonIcon}>{totalEcoPoints}🌱</Text>
            <Text style={styles.ecoButtonText}>Eco Points</Text>
          </TouchableOpacity>
        </View>
      </View>
      
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Your Classrooms</Text>
          <Text style={styles.sectionSubtitle}>Continue your eco-learning adventure</Text>
        </View>
        
        <View style={styles.classroomsList}>
          {classrooms && classrooms.length > 0 ? (
            classrooms.map((item) => (
              <View key={item.id || `classroom-${Math.random()}`}>
                {renderClassroom({ item })}
              </View>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>🌍</Text>
              <Text style={styles.emptyTitle}>No Classrooms Yet</Text>
              <Text style={styles.emptyText}>Join your first classroom using a join code from your teacher!</Text>
            </View>
          )}
        </View>
      </ScrollView>
      
      <TouchableOpacity style={styles.fab} onPress={() => setIsModalVisible(true)}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>
      
      <Modal animationType="slide" transparent={true} visible={isModalVisible} onRequestClose={() => setIsModalVisible(false)}>
        <View style={styles.modalContainer}>
          <View style={styles.modalView}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Join a Classroom</Text>
              <Text style={styles.modalSubtitle}>Enter the 6-digit code from your teacher</Text>
            </View>
            
            <View style={styles.modalForm}>
              <Text style={styles.inputLabel}>Join Code</Text>
              <TextInput 
                style={styles.input} 
                placeholder="Enter 6-digit code" 
                value={joinCode} 
                onChangeText={setJoinCode} 
                keyboardType="number-pad" 
                maxLength={6}
                placeholderTextColor="#888"
              />
            </View>
            
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalButton} onPress={() => setIsModalVisible(false)}>
                <Text style={styles.modalButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.modalButtonPrimary]} onPress={handleJoinClassroom}>
                <Text style={[styles.modalButtonText, styles.modalButtonPrimaryText]}>Join Classroom</Text>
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
    backgroundColor: Colors.background 
  },
  header: {
    backgroundColor: Colors.headerBackground || Colors.primary,
    paddingVertical: 20,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  welcomeText: {
    fontSize: 16,
    color: Colors.textWhite,
    marginBottom: 4,
  },
  title: { 
    fontSize: 24, 
    fontWeight: 'bold', 
    color: Colors.textWhite,
  },
  logoutButton: {
    backgroundColor: 'transparent',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  logoutText: { 
    fontSize: 14, 
    color: Colors.textWhite, 
    fontWeight: '600' 
  },
  statsContainer: {
    flexDirection: 'row',
    gap: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
  },
  gameButton: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginRight: 12,
    borderWidth: 0,
  },
  gameButtonIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  gameButtonText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '600',
    textAlign: 'center',
  },
  ecoButton: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 0,
  },
  ecoButtonIcon: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.textWhite,
    marginBottom: 4,
  },
  ecoButtonText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '600',
    textAlign: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#B8E6D1',
    textAlign: 'center',
  },
  content: { 
    flex: 1, 
    paddingTop: 24,
    paddingHorizontal: 24,
  },
  classroomsList: {
    marginBottom: 20,
  },
  sectionHeader: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: Colors.primaryDark,
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 16,
    color: '#5A6A75',
  },
  list: { 
    flex: 1,
  },
  listContent: {
    paddingBottom: 100,
  },
  classroomCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardIcon: {
    width: 48,
    height: 48,
    backgroundColor: '#E1F5F1',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  cardIconText: {
    fontSize: 24,
  },
  cardInfo: {
    flex: 1,
  },
  cardTitle: { 
    fontSize: 18, 
    fontWeight: 'bold', 
    color: Colors.primaryDark,
    marginBottom: 4,
  },
  cardSubtitle: { 
    fontSize: 14, 
    color: '#5A6A75',
  },
  cardArrow: {
    fontSize: 18,
    color: Colors.primary,
    fontWeight: 'bold',
    marginLeft: 12,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1a5d4a',
    marginBottom: 8,
  },
  emptyText: { 
    fontSize: 16, 
    color: '#5A6A75', 
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: 40,
  },
  fab: { 
    position: 'absolute', 
    right: 24, 
    bottom: 24, 
    width: 64, 
    height: 64, 
    borderRadius: 32, 
    backgroundColor: Colors.primary, 
    justifyContent: 'center', 
    alignItems: 'center', 
    shadowColor: Colors.primary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  fabText: { 
    fontSize: 32, 
    color: 'white', 
    lineHeight: 36,
    fontWeight: 'bold',
  },
  modalContainer: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center', 
    backgroundColor: 'rgba(0, 0, 0, 0.5)' 
  },
  modalView: { 
    width: '90%', 
    backgroundColor: 'white', 
    borderRadius: 20, 
    padding: 30, 
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: { 
    fontSize: 22, 
    fontWeight: 'bold',
    color: '#1a5d4a',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 16,
    color: '#5A6A75',
    textAlign: 'center',
  },
  modalForm: {
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a5d4a',
    marginBottom: 8,
  },
  input: { 
    backgroundColor: '#F8FFFE', 
    height: 56, 
    borderRadius: 12, 
    paddingHorizontal: 16, 
    fontSize: 16,
    borderWidth: 2,
    borderColor: '#E1F5F1',
    color: '#000',
    textAlign: 'center',
    letterSpacing: 2,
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
    borderWidth: 2,
    borderColor: '#E1F5F1',
  },
  modalButtonPrimary: { 
    backgroundColor: '#2A9D8F',
    borderColor: '#2A9D8F',
  },
  modalButtonText: { 
    fontSize: 16, 
    fontWeight: 'bold', 
    color: '#5A6A75' 
  },
  modalButtonPrimaryText: { 
    color: '#FFFFFF' 
  },
});

export default StudentDashboard;