import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
} from 'react-native';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import Colors from '../constants/Colors';

interface SignupScreenProps {
  navigation: any;
}

const SignupScreen = ({ navigation }: SignupScreenProps) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('student');
  const [loading, setLoading] = useState(false);
  const logoScale = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const formOpacity = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;

  const handleSignup = async () => {
    if (!fullName.trim() || !email.trim() || !password) {
      Alert.alert('Error', 'Please fill in all fields.');
      return;
    }
    setLoading(true);
    try {
      console.log('Starting signup process...');
      
      // Create the user account
      const userCredential = await auth().createUserWithEmailAndPassword(email.trim(), password);
      const user = userCredential.user;
      console.log('User created successfully:', user.uid);

      // Wait a moment to ensure authentication context is established
      await new Promise<void>(resolve => setTimeout(resolve, 1000));
      
      // Update the user's display name
      await user.updateProfile({
        displayName: fullName.trim(),
      });
      console.log('User profile updated');

      // Create user document in Firestore
      const userData = {
        name: fullName.trim(),
        displayName: fullName.trim(),
        fullName: fullName.trim(),
        email: user.email,
        role: role,
        totalEcoPoints: 0,
        createdAt: firestore.FieldValue.serverTimestamp(),
      };
      
      console.log('Creating user document...', userData);
      
      // Try to create the user document with retry logic
      let retries = 3;
      while (retries > 0) {
        try {
          await firestore().collection('users').doc(user.uid).set(userData);
          console.log('User document created successfully');
          break;
        } catch (firestoreError: any) {
          console.log(`Firestore attempt failed, retries left: ${retries - 1}`, firestoreError);
          retries--;
          
          if (retries === 0) {
            console.warn('Failed to create user document after all retries, but user account was created');
            // User account was created successfully, just the Firestore document failed
            // This is not critical as the user can still log in and the document can be created later
            Alert.alert(
              'Account Created', 
              'Your account was created successfully. Please log in to continue.',
              [{ text: 'OK', onPress: () => navigation.navigate('Login') }]
            );
            return;
          } else {
            // Wait before retry
            await new Promise<void>(resolve => setTimeout(resolve, 1000));
          }
        }
      }
      
      // The App.tsx router will automatically handle navigation after a successful signup.
    } catch (error: any) {
      console.error("Signup Error:", error);
      
      if (error.code === 'auth/email-already-in-use') {
        Alert.alert('Signup Failed', 'That email address is already in use!');
      } else if (error.code === 'auth/weak-password') {
        Alert.alert('Signup Failed', 'Password should be at least 6 characters.');
      } else if (error.code === 'firestore/permission-denied') {
        Alert.alert('Signup Failed', 'Permission error. Please try again in a moment.');
      } else {
        console.error("Signup Error:", error);
        Alert.alert('Signup Failed', 'An unknown error occurred. Please try again.');
      }
    }
    setLoading(false);
  };
  
  const handleGoToLogin = () => {
    navigation.navigate('Login');
  };

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, { toValue: 1, duration: 420, useNativeDriver: true }),
        Animated.spring(logoScale, { toValue: 1.02, friction: 6, useNativeDriver: true }),
      ]),
      Animated.timing(formOpacity, { toValue: 1, duration: 360, useNativeDriver: true }),
    ]).start(() => Animated.spring(logoScale, { toValue: 1, friction: 7, useNativeDriver: true }).start());
  }, []);

  const onPressInButton = () => Animated.spring(buttonScale, { toValue: 0.98, useNativeDriver: true }).start();
  const onPressOutButton = () => Animated.spring(buttonScale, { toValue: 1, useNativeDriver: true }).start();

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <View style={styles.headerSection}>
          <Animated.View style={[styles.logoWrapper, { transform: [{ scale: logoScale }], opacity: logoOpacity }]}>
            <Text style={styles.appName}>EcoQuest</Text>
            <View style={styles.taglineContainer}>
              <Text style={styles.tagline}>Growing a Greener Generation</Text>
            </View>
          </Animated.View>
        </View>

        <View style={styles.mainContent}>
          <View style={styles.welcomeSection}>
            <Text style={styles.welcomeTitle}>Create your account</Text>
            <Text style={styles.welcomeDescription}>Join our community of environmental learners</Text>
          </View>

          <Animated.View style={[styles.formCard, { opacity: formOpacity }]}> 
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Full name</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Enter your full name"
                placeholderTextColor={Colors.tabInactive || '#8B9299'}
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
                editable={!loading}
              />
            </View>

            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Email address</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Enter your email"
                placeholderTextColor={Colors.tabInactive || '#8B9299'}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                editable={!loading}
              />
            </View>

            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Password</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Create a password"
                placeholderTextColor={Colors.tabInactive || '#8B9299'}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={true}
                editable={!loading}
              />
            </View>

            <View style={styles.roleGroup}>
              <Text style={styles.inputLabel}>Account type</Text>
              <View style={styles.roleSelector}>
                <TouchableOpacity
                  style={[styles.roleOption, role === 'student' && styles.roleOptionSelected]}
                  onPress={() => setRole('student')}
                >
                  <View style={[styles.roleRadio, role === 'student' && styles.roleRadioSelected]} />
                  <View style={styles.roleContent}>
                    <Text style={[styles.roleTitle, role === 'student' && styles.roleTitleSelected]}>Student</Text>
                    <Text style={[styles.roleSubtitle, role === 'student' && styles.roleSubtitleSelected]}>Join classes and track progress</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.roleOption, role === 'teacher' && styles.roleOptionSelected]}
                  onPress={() => setRole('teacher')}
                >
                  <View style={[styles.roleRadio, role === 'teacher' && styles.roleRadioSelected]} />
                  <View style={styles.roleContent}>
                    <Text style={[styles.roleTitle, role === 'teacher' && styles.roleTitleSelected]}>Teacher</Text>
                    <Text style={[styles.roleSubtitle, role === 'teacher' && styles.roleSubtitleSelected]}>Create and manage classrooms</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
              <TouchableOpacity style={[styles.primaryButton, loading && styles.buttonDisabled]} onPress={handleSignup} disabled={loading} onPressIn={onPressInButton} onPressOut={onPressOutButton}>
                {loading ? (
                  <ActivityIndicator size="small" color={Colors.textWhite} />
                ) : (
                  <Text style={styles.primaryButtonText}>Create account</Text>
                )}
              </TouchableOpacity>
            </Animated.View>

            <View style={styles.dividerSection}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            <TouchableOpacity onPress={handleGoToLogin} disabled={loading} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Sign in to existing account</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: { flex: 1 },
  headerSection: {
    paddingTop: 48,
    paddingHorizontal: 32,
    paddingBottom: 8,
    backgroundColor: Colors.background,
  },
  brandContainer: {
    alignItems: 'center',
  },
  logoWrapper: { alignItems: 'center' },
  appName: {
    fontSize: 34,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.4,
    marginBottom: 8,
  },
  taglineContainer: {
    backgroundColor: Colors.cardBackground,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  tagline: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primaryDark,
    letterSpacing: 0.2,
  },
  mainContent: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  welcomeSection: {
    marginBottom: 24,
  },
  welcomeTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0F1724',
    lineHeight: 34,
    marginBottom: 6,
  },
  welcomeDescription: {
    fontSize: 15,
    fontWeight: '400',
    color: '#475569',
    lineHeight: 22,
    letterSpacing: 0.1,
  },
  formCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    padding: 20,
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  inputRow: { marginBottom: 16 },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 8,
    letterSpacing: 0.1,
  },
  textInput: {
    backgroundColor: Colors.inputBackground,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 15,
    fontWeight: '400',
    color: '#0F1724',
  },
  roleGroup: { marginBottom: 20 },
  roleSelector: { flexDirection: 'row' },
  roleOption: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    backgroundColor: Colors.inputBackground,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 16,
    marginRight: 12,
  },
  roleOptionSelected: {
    backgroundColor: Colors.overlay,
    borderColor: Colors.primaryDark,
    borderWidth: 2,
  },
  roleRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.border,
    marginBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleRadioSelected: {
    borderColor: Colors.primaryDark,
    backgroundColor: Colors.primaryDark,
  },
  roleContent: { alignItems: 'center' },
  roleTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 4,
    textAlign: 'center',
  },
  roleTitleSelected: { color: Colors.primaryDark, fontWeight: '600' },
  roleSubtitle: {
    fontSize: 12,
    fontWeight: '400',
    color: '#6B7280',
    lineHeight: 16,
    textAlign: 'center',
  },
  roleSubtitleSelected: { color: Colors.primaryDark },
  primaryButton: {
    backgroundColor: Colors.button,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 12,
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  buttonDisabled: { backgroundColor: Colors.buttonDisabled },
  primaryButtonText: { color: Colors.textWhite, fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
  dividerSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.divider,
  },
  dividerText: {
    marginHorizontal: 16,
    fontSize: 14,
    fontWeight: '400',
    color: '#9CA3AF',
  },
  secondaryButton: {
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  secondaryButtonText: {
    color: '#334155',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  forgotLink: { marginTop: 10, alignItems: 'center' },
  forgotText: { color: Colors.primaryDark, fontSize: 13, fontWeight: '600' },
});

export default SignupScreen;