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
import Colors from '../constants/Colors';

interface LoginScreenProps {
  navigation: any;
}

const LoginScreen = ({ navigation }: LoginScreenProps) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [focusedInput, setFocusedInput] = useState<null | 'email' | 'password'>(null);
  const logoScale = useRef(new Animated.Value(1)).current;
  const logoTranslate = useRef(new Animated.Value(-8)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const formOpacity = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Error', 'Please enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      console.log('Attempting to sign in user:', email.trim());
      const userCredential = await auth().signInWithEmailAndPassword(email.trim(), password);
      console.log('Login successful for user:', userCredential.user.uid);
      setLoading(false);
      // Navigation will be handled by App.tsx after auth state change
    } catch (error: any) {
      console.error('Login error:', error);
      setLoading(false);
      
      if (error.code === 'auth/invalid-credential' || error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
        Alert.alert('Login Failed', 'Invalid email or password. Please check your credentials and try again.');
      } else if (error.code === 'auth/invalid-email') {
        Alert.alert('Login Failed', 'Please enter a valid email address.');
      } else if (error.code === 'auth/user-disabled') {
        Alert.alert('Login Failed', 'This account has been disabled. Please contact support.');
      } else if (error.code === 'auth/too-many-requests') {
        Alert.alert('Login Failed', 'Too many failed login attempts. Please try again later.');
      } else {
        console.error('Unexpected login error:', error);
        Alert.alert('Login Failed', 'An unexpected error occurred. Please try again.');
      }
    }
  };

  const handleGoToSignup = () => {
    navigation.navigate('Signup');
  };

  useEffect(() => {
    // Entrance animation for logo and form
    Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, { toValue: 1, duration: 420, useNativeDriver: true }),
        Animated.timing(logoTranslate, { toValue: 0, duration: 420, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.spring(logoScale, { toValue: 1.02, friction: 6, useNativeDriver: true }),
      ]),
      Animated.timing(formOpacity, { toValue: 1, duration: 360, useNativeDriver: true }),
    ]).start(() => {
      Animated.spring(logoScale, { toValue: 1, friction: 7, useNativeDriver: true }).start();
    });
  }, []);

  const onPressInButton = () => {
    Animated.spring(buttonScale, { toValue: 0.98, useNativeDriver: true }).start();
  };

  const onPressOutButton = () => {
    Animated.spring(buttonScale, { toValue: 1, useNativeDriver: true }).start();
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      Alert.alert('Reset password', 'Please enter your email address in the email field to receive a reset link.');
      return;
    }
    try {
      await auth().sendPasswordResetEmail(email.trim());
      Alert.alert('Reset Sent', 'A password reset link has been sent to your email.');
    } catch (err: any) {
      console.error('Password reset error', err);
      Alert.alert('Error', 'Unable to send reset email. Please check the email and try again.');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <View style={styles.headerSection}>
          <Animated.View
            style={[
              styles.logoWrapper,
              {
                transform: [{ scale: logoScale }, { translateY: logoTranslate }],
                opacity: logoOpacity,
              },
            ]}
          >
            <Text accessible accessibilityRole="header" style={styles.appName}>
              EcoQuest
            </Text>
            <View style={styles.taglineContainer}>
              <Text style={styles.tagline}>Growing a Greener Generation</Text>
            </View>
          </Animated.View>
        </View>

        <View style={styles.mainContent}>
          <View style={styles.welcomeSection}>
            <Text style={styles.welcomeTitle}>Welcome back</Text>
            <Text style={styles.welcomeDescription}>
              Continue your journey toward a sustainable future
            </Text>
          </View>

          <Animated.View style={[styles.formCard, { opacity: formOpacity }]}> 
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Email address</Text>
              <TextInput
                style={[
                  styles.textInput,
                  focusedInput === 'email' && styles.textInputFocused,
                ]}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="Enter your email"
                placeholderTextColor={Colors.tabInactive || '#8B9299'}
                editable={!loading}
                onFocus={() => setFocusedInput('email')}
                onBlur={() => setFocusedInput(null)}
                returnKeyType="next"
              />
            </View>

            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Password</Text>
              <TextInput
                style={[
                  styles.textInput,
                  focusedInput === 'password' && styles.textInputFocused,
                ]}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="Enter your password"
                placeholderTextColor={Colors.tabInactive || '#8B9299'}
                editable={!loading}
                onFocus={() => setFocusedInput('password')}
                onBlur={() => setFocusedInput(null)}
                returnKeyType="done"
              />
            </View>

            <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
              <TouchableOpacity
                style={[styles.primaryButton, loading && styles.buttonDisabled]}
                onPress={handleLogin}
                disabled={loading}
                accessibilityRole="button"
                accessibilityState={{ busy: loading }}
                onPressIn={onPressInButton}
                onPressOut={onPressOutButton}
              >
                {loading ? (
                  <ActivityIndicator size="small" color={Colors.textWhite} />
                ) : (
                  <Text style={styles.primaryButtonText}>Sign in</Text>
                )}
              </TouchableOpacity>
            </Animated.View>

            <View style={styles.dividerSection}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            <TouchableOpacity
              onPress={handleGoToSignup}
              disabled={loading}
              style={styles.secondaryButton}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>Create new account</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleForgotPassword} style={styles.forgotLink}>
              <Text style={styles.forgotText}>Forgot password?</Text>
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
  logoWrapper: {
    alignItems: 'center',
  },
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
  inputRow: {
    marginBottom: 16,
  },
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
  textInputFocused: {
    borderColor: Colors.inputFocus,
    shadowColor: Colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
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
  buttonDisabled: {
    backgroundColor: Colors.buttonDisabled,
  },
  primaryButtonText: {
    color: Colors.textWhite,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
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
  forgotLink: {
    marginTop: 10,
    alignItems: 'center',
  },
  forgotText: {
    color: Colors.primaryDark,
    fontSize: 13,
    fontWeight: '600',
  },
});

export default LoginScreen;
