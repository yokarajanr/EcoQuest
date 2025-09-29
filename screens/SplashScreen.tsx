import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
  StatusBar,
  Easing,
} from 'react-native';

const { width, height } = Dimensions.get('window');

interface SplashScreenProps {
  onFinish: () => void;
}

const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  // Professional fade animations
  const containerOpacity = useRef(new Animated.Value(0)).current;
  const appNameOpacity = useRef(new Animated.Value(0)).current;
  const appNameScale = useRef(new Animated.Value(0.8)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const taglineTranslateY = useRef(new Animated.Value(30)).current;

  // Letter-by-letter animations for premium effect
  const letterOpacities = useRef('ECOQUEST'.split('').map(() => new Animated.Value(0))).current;
  const letterScales = useRef('ECOQUEST'.split('').map(() => new Animated.Value(0.3))).current;

  useEffect(() => {
    const startAnimation = () => {
      // Professional timing like Apple/Google apps: 3.5 seconds total
      
      // 1. Container fade in (0-500ms) - Instant professional feel
      Animated.timing(containerOpacity, {
        toValue: 1,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();

      // 2. App name letter-by-letter reveal (300-1200ms) - Premium effect
      setTimeout(() => {
        Animated.stagger(80, [
          ...letterOpacities.map((anim, index) => 
            Animated.parallel([
              Animated.timing(anim, {
                toValue: 1,
                duration: 600,
                easing: Easing.out(Easing.back(1.2)),
                useNativeDriver: true,
              }),
              Animated.spring(letterScales[index], {
                toValue: 1,
                tension: 120,
                friction: 8,
                useNativeDriver: true,
              })
            ])
          )
        ]).start();
      }, 300);

      // 3. App name container scale and fade (800ms)
      setTimeout(() => {
        Animated.parallel([
          Animated.timing(appNameOpacity, {
            toValue: 1,
            duration: 800,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(appNameScale, {
            toValue: 1,
            tension: 100,
            friction: 8,
            useNativeDriver: true,
          })
        ]).start();
      }, 300);

      // 4. Tagline elegant entrance (1400-2000ms)
      setTimeout(() => {
        Animated.parallel([
          Animated.timing(taglineOpacity, {
            toValue: 1,
            duration: 700,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(taglineTranslateY, {
            toValue: 0,
            tension: 80,
            friction: 8,
            useNativeDriver: true,
          })
        ]).start();
      }, 1400);

      // 5. Hold the beautiful result (2000-3000ms) - Professional dwell time
      setTimeout(() => {
        // 6. Smooth professional exit (3000-3500ms)
        Animated.timing(containerOpacity, {
          toValue: 0,
          duration: 500,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }).start(() => {
          onFinish();
        });
      }, 3000); // Total 3.5 seconds - perfect for premium apps
    };

    startAnimation();
  }, []);

  const renderAnimatedLetter = (letter: string, index: number) => {
    const opacityAnim = letterOpacities[index];
    const scaleAnim = letterScales[index];
    
    return (
      <Animated.Text
        key={index}
        style={[
          styles.letterStyle,
          {
            opacity: opacityAnim,
            transform: [
              { scale: scaleAnim },
              {
                translateY: opacityAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [20, 0],
                }),
              },
            ],
          },
        ]}
      >
        {letter}
      </Animated.Text>
    );
  };

  return (
    <Animated.View style={[styles.container, { opacity: containerOpacity }]}>
      <StatusBar barStyle="light-content" backgroundColor="#58CC02" />
      
      {/* Static gradient background */}
      <View style={styles.backgroundGradient} />
      
      {/* Subtle pattern overlay for depth */}
      <View style={styles.patternOverlay} />
      
      {/* Content container */}
      <View style={styles.content}>
        {/* App name with letter animations */}
        <Animated.View
          style={[
            styles.appNameContainer,
            {
              opacity: appNameOpacity,
              transform: [
                { scale: appNameScale },
              ],
            },
          ]}
        >
          <View style={styles.letterContainer}>
            {'ECOQUEST'.split('').map((letter, index) => renderAnimatedLetter(letter, index))}
          </View>
        </Animated.View>
        
        {/* Tagline with elegant entrance */}
        <Animated.View
          style={[
            styles.taglineContainer,
            {
              opacity: taglineOpacity,
              transform: [
                { translateY: taglineTranslateY },
              ],
            },
          ]}
        >
          <Text style={styles.tagline}>Growing a Greener Generation</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#58CC02', // Duolingo's signature bright green
  },
  backgroundGradient: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#58CC02', // Duolingo primary green
  },
  patternOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255, 255, 255, 0.01)',
    opacity: 0.3,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  appNameContainer: {
    alignItems: 'center',
    marginBottom: 36,
  },
  letterContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  letterStyle: {
    fontSize: 56,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.92)',
    letterSpacing: -1,
    fontFamily: 'System',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  taglineContainer: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  tagline: {
    fontSize: 16,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.85)',
    textAlign: 'center',
    letterSpacing: 1.2,
    lineHeight: 22,
    fontFamily: 'System',
  },
});

export default SplashScreen;