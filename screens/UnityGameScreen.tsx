import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Alert,
  Modal,
  ProgressBarAndroid,
} from 'react-native';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

interface GameScreenProps {
  navigation: any;
}

interface GameLevel {
  id: number;
  title: string;
  description: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  ecoPoints: number;
  completed: boolean;
  locked: boolean;
}

const { width } = Dimensions.get('window');

const UnityGameScreen: React.FC<GameScreenProps> = ({ navigation }) => {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [selectedLevel, setSelectedLevel] = useState<GameLevel | null>(null);
  const [showLevelModal, setShowLevelModal] = useState(false);
  const [gameInProgress, setGameInProgress] = useState(false);
  const [gameProgress, setGameProgress] = useState(0);
  const [totalEcoPoints, setTotalEcoPoints] = useState(0);

  const gameLevels: GameLevel[] = [
    {
      id: 1,
      title: 'Recycling Challenge',
      description: 'Sort waste into correct recycling bins',
      difficulty: 'Easy',
      ecoPoints: 50,
      completed: false,
      locked: false,
    },
    {
      id: 2,
      title: 'Energy Saver',
      description: 'Turn off lights and save energy in a house',
      difficulty: 'Easy',
      ecoPoints: 75,
      completed: false,
      locked: false,
    },
    {
      id: 3,
      title: 'Water Conservation',
      description: 'Fix leaks and conserve water resources',
      difficulty: 'Medium',
      ecoPoints: 100,
      completed: false,
      locked: true,
    },
    {
      id: 4,
      title: 'Forest Guardian',
      description: 'Plant trees and protect the forest',
      difficulty: 'Medium',
      ecoPoints: 125,
      completed: false,
      locked: true,
    },
    {
      id: 5,
      title: 'Clean Ocean',
      description: 'Remove plastic waste from the ocean',
      difficulty: 'Hard',
      ecoPoints: 200,
      completed: false,
      locked: true,
    },
    {
      id: 6,
      title: 'Carbon Footprint',
      description: 'Reduce your carbon footprint in daily life',
      difficulty: 'Hard',
      ecoPoints: 250,
      completed: false,
      locked: true,
    },
  ];

  useEffect(() => {
    const user = auth().currentUser;
    setCurrentUser(user);
    
    if (user) {
      // Listen to user's total eco points
      const userUnsubscribe = firestore().collection('users').doc(user.uid)
        .onSnapshot(userSnapshot => {
          if (userSnapshot.exists()) {
            const userData = userSnapshot.data();
            setTotalEcoPoints(userData?.totalEcoPoints || 0);
          }
        });
      
      return () => userUnsubscribe();
    }
  }, []);

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'Easy':
        return '#4CAF50';
      case 'Medium':
        return '#FF9800';
      case 'Hard':
        return '#F44336';
      default:
        return '#4CAF50';
    }
  };

  const getDifficultyIcon = (difficulty: string) => {
    switch (difficulty) {
      case 'Easy':
        return '🌱';
      case 'Medium':
        return '🌿';
      case 'Hard':
        return '🌳';
      default:
        return '🌱';
    }
  };

  const handleLevelPress = (level: GameLevel) => {
    if (level.locked) {
      Alert.alert('Level Locked', 'Complete previous levels to unlock this one!');
      return;
    }
    setSelectedLevel(level);
    setShowLevelModal(true);
  };

  const startGame = () => {
    if (!selectedLevel) return;
    
    setShowLevelModal(false);
    setGameInProgress(true);
    setGameProgress(0);
    
    // Simulate game progress
    const gameInterval = setInterval(() => {
      setGameProgress((prev) => {
        const newProgress = prev + 10;
        if (newProgress >= 100) {
          clearInterval(gameInterval);
          completeGame();
          return 100;
        }
        return newProgress;
      });
    }, 500);
  };

  const completeGame = async () => {
    if (!selectedLevel || !currentUser) return;
    
    const pointsEarned = selectedLevel.ecoPoints;
    
    try {
      // Update user's total eco points in Firestore
      await firestore()
        .collection('users')
        .doc(currentUser.uid)
        .update({
          totalEcoPoints: firestore.FieldValue.increment(pointsEarned),
          lastEcoPointsUpdate: firestore.Timestamp.now(),
          lastGameActivity: firestore.Timestamp.now()
        });
      
      Alert.alert(
        'Level Complete! 🎉',
        `Congratulations! You earned ${pointsEarned} eco points!`,
        [
          {
            text: 'Continue',
            onPress: () => {
              setGameInProgress(false);
              setGameProgress(0);
              setSelectedLevel(null);
            },
          },
        ]
      );
    } catch (error) {
      console.error('Error awarding game points:', error);
      Alert.alert(
        'Level Complete! 🎉',
        `Congratulations! You completed the level! (Points will be awarded when connection is restored)`,
        [
          {
            text: 'Continue',
            onPress: () => {
              setGameInProgress(false);
              setGameProgress(0);
              setSelectedLevel(null);
            },
          },
        ]
      );
    }
  };

  const renderLevelCard = (level: GameLevel) => (
    <TouchableOpacity
      key={level.id}
      style={[styles.levelCard, level.locked && styles.lockedCard]}
      onPress={() => handleLevelPress(level)}
    >
      <View style={styles.levelHeader}>
        <Text style={styles.levelIcon}>
          {level.locked ? '🔒' : getDifficultyIcon(level.difficulty)}
        </Text>
        <View style={styles.levelInfo}>
          <Text style={[styles.levelTitle, level.locked && styles.lockedText]}>
            {level.title}
          </Text>
          <Text style={[styles.levelDescription, level.locked && styles.lockedText]}>
            {level.description}
          </Text>
        </View>
      </View>
      
      <View style={styles.levelFooter}>
        <View
          style={[
            styles.difficultyBadge,
            { backgroundColor: getDifficultyColor(level.difficulty) },
          ]}
        >
          <Text style={styles.difficultyText}>{level.difficulty}</Text>
        </View>
        <Text style={[styles.ecoPoints, level.locked && styles.lockedText]}>
          {level.ecoPoints} 🌱
        </Text>
      </View>
      
      {level.completed && (
        <View style={styles.completedBadge}>
          <Text style={styles.completedText}>✓ Completed</Text>
        </View>
      )}
    </TouchableOpacity>
  );

  if (gameInProgress) {
    return (
      <SafeAreaView style={styles.gameContainer}>
        <View style={styles.gameHeader}>
          <Text style={styles.gameTitle}>Playing: {selectedLevel?.title}</Text>
          <Text style={styles.gameProgress}>Progress: {gameProgress}%</Text>
        </View>
        
        <View style={styles.gameArea}>
          <Text style={styles.gameIcon}>🎮</Text>
          <Text style={styles.gameText}>Game in Progress...</Text>
          <Text style={styles.gameSubtext}>{selectedLevel?.description}</Text>
          
          <View style={styles.progressContainer}>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${gameProgress}%` }]} />
            </View>
            <Text style={styles.progressText}>{gameProgress}%</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>Eco Games</Text>
          <Text style={styles.headerSubtitle}>Learn by Playing</Text>
        </View>
        
        <View style={styles.pointsContainer}>
          <Text style={styles.pointsLabel}>Your Points</Text>
          <Text style={styles.pointsValue}>{totalEcoPoints} 🌱</Text>
        </View>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeTitle}>🌍 Save the Planet</Text>
          <Text style={styles.welcomeDescription}>
            Play educational games and learn how to protect our environment while earning eco points!
          </Text>
        </View>

        <View style={styles.levelsSection}>
          <Text style={styles.sectionTitle}>Game Levels</Text>
          <View style={styles.levelsList}>
            {gameLevels.map(renderLevelCard)}
          </View>
        </View>
      </ScrollView>

      {/* Level Selection Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showLevelModal}
        onRequestClose={() => setShowLevelModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>{selectedLevel?.title}</Text>
            <Text style={styles.modalDescription}>
              {selectedLevel?.description}
            </Text>
            
            <View style={styles.modalStats}>
              <View style={styles.modalStat}>
                <Text style={styles.modalStatLabel}>Difficulty</Text>
                <View
                  style={[
                    styles.modalDifficultyBadge,
                    { backgroundColor: getDifficultyColor(selectedLevel?.difficulty || 'Easy') },
                  ]}
                >
                  <Text style={styles.modalDifficultyText}>
                    {selectedLevel?.difficulty}
                  </Text>
                </View>
              </View>
              
              <View style={styles.modalStat}>
                <Text style={styles.modalStatLabel}>Reward</Text>
                <Text style={styles.modalReward}>
                  {selectedLevel?.ecoPoints} 🌱
                </Text>
              </View>
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalButton}
                onPress={() => setShowLevelModal(false)}
              >
                <Text style={styles.modalButtonText}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonPrimary]}
                onPress={startGame}
              >
                <Text style={[styles.modalButtonText, styles.modalButtonPrimaryText]}>
                  Start Game
                </Text>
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
    backgroundColor: '#F0F8E8',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#4FB300',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerInfo: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: '#E8F5E8',
    fontSize: 14,
    marginTop: 2,
  },
  pointsContainer: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 15,
  },
  pointsLabel: {
    color: '#E8F5E8',
    fontSize: 10,
    textAlign: 'center',
  },
  pointsValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  welcomeSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 20,
    marginBottom: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#4FB300',
    textAlign: 'center',
    marginBottom: 10,
  },
  welcomeDescription: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 22,
  },
  levelsSection: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2D5A2D',
    marginBottom: 15,
  },
  levelsList: {
    gap: 15,
  },
  levelCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    borderWidth: 1,
    borderColor: '#E5F3E5',
  },
  lockedCard: {
    backgroundColor: '#F5F5F5',
    opacity: 0.6,
  },
  levelHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  levelIcon: {
    fontSize: 30,
    marginRight: 15,
    marginTop: 5,
  },
  levelInfo: {
    flex: 1,
  },
  levelTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2D5A2D',
    marginBottom: 4,
  },
  levelDescription: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 20,
  },
  lockedText: {
    color: '#9CA3AF',
  },
  levelFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  difficultyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    minWidth: 60,
    alignItems: 'center',
  },
  difficultyText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  ecoPoints: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#4FB300',
  },
  completedBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: '#10B981',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  completedText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  gameContainer: {
    flex: 1,
    backgroundColor: '#2D5A2D',
  },
  gameHeader: {
    padding: 20,
    backgroundColor: '#4FB300',
    alignItems: 'center',
  },
  gameTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  gameProgress: {
    color: '#E8F5E8',
    fontSize: 16,
  },
  gameArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  gameIcon: {
    fontSize: 80,
    marginBottom: 20,
  },
  gameText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
  },
  gameSubtext: {
    color: '#E8F5E8',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 30,
  },
  progressContainer: {
    width: '100%',
    alignItems: 'center',
  },
  progressBar: {
    width: '100%',
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 4,
  },
  progressText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalView: {
    margin: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 25,
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    minWidth: width * 0.8,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2D5A2D',
    marginBottom: 10,
    textAlign: 'center',
  },
  modalDescription: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 22,
  },
  modalStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 25,
  },
  modalStat: {
    alignItems: 'center',
  },
  modalStatLabel: {
    fontSize: 12,
    color: '#9CA3AF',
    marginBottom: 5,
    textTransform: 'uppercase',
  },
  modalDifficultyBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
    minWidth: 70,
    alignItems: 'center',
  },
  modalDifficultyText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  modalReward: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4FB300',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 15,
  },
  modalButton: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalButtonPrimary: {
    backgroundColor: '#4FB300',
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#6B7280',
  },
  modalButtonPrimaryText: {
    color: '#FFFFFF',
  },
});

export default UnityGameScreen;