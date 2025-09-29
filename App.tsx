import React, { useState, useEffect } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

import LoginScreen from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import TeacherDashboard from './screens/TeacherDashboard';
import StudentDashboard from './screens/StudentDashboard';
import ClassroomDetailScreen from './screens/ClassroomDetailScreen';
import StudentClassroomDetail from './screens/StudentClassroomDetail';
import AssignmentSubmission from './screens/AssignmentSubmission';
import AssignmentDetail from './screens/AssignmentDetail';
import CreateAssignmentScreen from './screens/CreateAssignmentScreen';
import SplashScreen from './screens/SplashScreen';
import UnityGameScreen from './screens/UnityGameScreen';
import EcoPointsHistory from './screens/EcoPointsHistory';
import { RootStackParamList } from './types/navigation';

const Stack = createNativeStackNavigator<RootStackParamList>();

const AuthStack = () => ( <Stack.Navigator screenOptions={{ headerShown: false }}><Stack.Screen name="Login" component={LoginScreen} /><Stack.Screen name="Signup" component={SignupScreen} /></Stack.Navigator> );

const TeacherAppStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="TeacherDashboard" component={TeacherDashboard} />
    <Stack.Screen name="ClassroomDetail" component={ClassroomDetailScreen} />
    <Stack.Screen name="CreateAssignment" component={CreateAssignmentScreen} />
    <Stack.Screen name="AssignmentDetail" component={AssignmentDetail} />
  </Stack.Navigator>
);

const StudentAppStack = () => ( 
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="StudentDashboard" component={StudentDashboard} />
    <Stack.Screen name="StudentClassroomDetail" component={StudentClassroomDetail} />
    <Stack.Screen name="AssignmentSubmission" component={AssignmentSubmission} />
    <Stack.Screen name="UnityGameScreen" component={UnityGameScreen} />
    <Stack.Screen name="EcoPointsHistory" component={EcoPointsHistory} />
  </Stack.Navigator> 
);

const App = () => {
  const [showSplash, setShowSplash] = useState(true);
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = React.useState<any>(null);
  const [userRole, setUserRole] = useState<string | null>(null);

  // Handle splash screen completion
  const handleSplashFinish = () => {
    setShowSplash(false);
  };

  useEffect(() => {
    console.log('App router is mounting. Setting up auth listener.');
    const authSubscriber = auth().onAuthStateChanged(async (userState) => {
      console.log('Auth state changed. User:', userState ? userState.email : 'null');
      setUser(userState);

      if (userState) {
        console.log('User is logged in. Fetching role from Firestore for UID:', userState.uid);
        try {
          const userDocument = await firestore().collection('users').doc(userState.uid).get();
          
          if (userDocument && userDocument.exists()) {
            const userData = userDocument.data();
            console.log('User document found:', userData);
            if (userData && userData.role) {
              console.log('Setting user role to:', userData.role);
              setUserRole(userData.role);
            } else {
              console.log('User document is MISSING a role. Signing out.');
              auth().signOut();
            }
          } else {
            console.log('User document does NOT exist in Firestore. Creating it now...');
            // Try to create the missing user document
            try {
              const userData = {
                name: userState.displayName || 'User',
                displayName: userState.displayName || 'User',
                fullName: userState.displayName || 'User',
                email: userState.email,
                role: 'student', // Default to student role
                totalEcoPoints: 0,
                createdAt: firestore.FieldValue.serverTimestamp(),
              };
              
              await firestore().collection('users').doc(userState.uid).set(userData);
              console.log('User document created successfully, setting role to student');
              setUserRole('student');
            } catch (createError) {
              console.error('Failed to create user document:', createError);
              Alert.alert(
                "Account Setup Required", 
                "We need to set up your account. Please sign up again or contact support.",
                [
                  { text: 'Sign Up Again', onPress: () => auth().signOut() },
                  { text: 'Try Again', onPress: () => auth().signOut() }
                ]
              );
            }
          }
        } catch (error) {
          console.error("CRITICAL: Failed to fetch user role from Firestore:", error);
          Alert.alert("Error", "Could not connect to the database to verify your role.");
          auth().signOut();
        }
      } else {
        console.log('User is logged out. Clearing role.');
        setUserRole(null);
      }
      if (initializing) {
        console.log('Initialization complete.');
        setInitializing(false);
      }
    });

    return authSubscriber;
  }, []); // Note: Removed 'initializing' from dependency array for stability

  const renderContent = () => {
    if (initializing) {
      console.log('Rendering: Initializing...');
      return <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#2A9D8F" /></View>;
    }
    if (!user) {
      console.log('Rendering: AuthStack (Login/Signup)');
      return <AuthStack />;
    }
    if (!userRole) {
      console.log('Rendering: Loading Dashboard (waiting for role)...');
      return <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#2A9D8F" /><Text>Loading dashboard...</Text></View>;
    }
    if (userRole === 'teacher') {
      console.log('Rendering: TeacherAppStack');
      return <TeacherAppStack />;
    }
    if (userRole === 'student') {
      console.log('Rendering: StudentAppStack');
      return <StudentAppStack />;
    }
    
    console.log('Rendering: Fallback to AuthStack.');
    return <AuthStack />;
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {showSplash ? (
        <SplashScreen onFinish={handleSplashFinish} />
      ) : (
        <NavigationContainer>
          {renderContent()}
        </NavigationContainer>
      )}
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});

export default App;