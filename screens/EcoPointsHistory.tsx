import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

interface EcoPointsHistoryProps {
  navigation: any;
}

interface Transaction {
  id: string;
  assignmentTitle: string;
  classroomName: string;
  ecoPointsAwarded: number;
  completedDate: any;
  type: 'assignment' | 'game';
  source: string; // Assignment title or Game level name
}

const EcoPointsHistory: React.FC<EcoPointsHistoryProps> = ({ navigation }) => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [totalPoints, setTotalPoints] = useState(0);
  const [currentTotalPoints, setCurrentTotalPoints] = useState(0);

  const syncUserEcoPoints = async (correctTotal: number) => {
    try {
      const currentUser = auth().currentUser;
      if (!currentUser) return;

      console.log('Syncing user eco points to:', correctTotal);
      await firestore()
        .collection('users')
        .doc(currentUser.uid)
        .update({
          totalEcoPoints: correctTotal,
          lastEcoPointsUpdate: firestore.Timestamp.now()
        });
      
      setCurrentTotalPoints(correctTotal);
      console.log('User eco points synced successfully');
    } catch (error) {
      console.error('Error syncing user eco points:', error);
    }
  };

  const fetchTransactionHistory = async () => {
    try {
      const currentUser = auth().currentUser;
      if (!currentUser) return;

      console.log('Fetching eco points history for user:', currentUser.uid);

      // Get approved submissions for this student
      const submissionsSnapshot = await firestore()
        .collection('submissions')
        .where('studentId', '==', currentUser.uid)
        .where('status', '==', 'approved')
        .get();

      console.log('Found approved submissions:', submissionsSnapshot.docs.length);

      const transactionPromises = submissionsSnapshot.docs.map(async (doc) => {
        const submissionData = doc.data();
        console.log('Processing submission:', doc.id, submissionData);
        console.log('ecoPointsAwarded from submission:', submissionData.ecoPointsAwarded);
        
        // Get assignment details
        try {
          const assignmentDoc = await firestore()
            .collection('classrooms')
            .doc(submissionData.classroomId)
            .collection('assignments')
            .doc(submissionData.assignmentId)
            .get();

          const assignmentData = assignmentDoc.exists() ? assignmentDoc.data() : null;
          console.log('Assignment data:', assignmentData);
          
          const transaction = {
            id: doc.id,
            assignmentTitle: assignmentData?.title || 'Unknown Assignment',
            classroomName: assignmentData?.classroomName || 'Unknown Classroom',
            ecoPointsAwarded: submissionData.ecoPointsAwarded || assignmentData?.ecoPoints || 10,
            completedDate: submissionData.approvedAt,
            type: 'assignment' as const,
            source: assignmentData?.title || 'Assignment'
          };
          
          console.log('Created transaction:', transaction);
          return transaction;
        } catch (error) {
          console.error('Error fetching assignment details:', error);
          const fallbackTransaction = {
            id: doc.id,
            assignmentTitle: 'Assignment',
            classroomName: 'Classroom',
            ecoPointsAwarded: submissionData.ecoPointsAwarded || 10,
            completedDate: submissionData.approvedAt,
            type: 'assignment' as const,
            source: 'Assignment'
          };
          console.log('Created fallback transaction:', fallbackTransaction);
          return fallbackTransaction;
        }
      });

      const transactionResults = await Promise.all(transactionPromises);
      const validTransactions = transactionResults.filter(Boolean);
      
      // Sort transactions by completion date (most recent first)
      validTransactions.sort((a, b) => {
        const dateA = a.completedDate?.toDate?.() || new Date(0);
        const dateB = b.completedDate?.toDate?.() || new Date(0);
        return dateB.getTime() - dateA.getTime();
      });
      
      // Calculate total points
      const total = validTransactions.reduce((sum, transaction) => sum + transaction.ecoPointsAwarded, 0);
      
      console.log('Processed transactions:', validTransactions.length);
      console.log('Total points from transactions:', total);
      setTransactions(validTransactions);
      setTotalPoints(total);
      
      // Always sync if there's any mismatch between stored total and calculated total
      if (currentTotalPoints !== total) {
        console.log(`Detected mismatch - stored: ${currentTotalPoints}, calculated: ${total}`);
        console.log('Auto-correcting user total eco points...');
        await syncUserEcoPoints(total);
      }
    } catch (error) {
      console.error('Error fetching transaction history:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchTransactionHistory();
  };

  useEffect(() => {
    fetchTransactionHistory();
    
    // Also listen to user's current total eco points
    const currentUser = auth().currentUser;
    if (currentUser) {
      const userUnsubscribe = firestore()
        .collection('users')
        .doc(currentUser.uid)
        .onSnapshot(userSnapshot => {
          if (userSnapshot.exists()) {
            const userData = userSnapshot.data();
            setCurrentTotalPoints(userData?.totalEcoPoints || 0);
          }
        });
      
      return () => userUnsubscribe();
    }
  }, []);

  const formatDate = (timestamp: any) => {
    if (!timestamp) return 'Unknown date';
    
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (error) {
      return 'Unknown date';
    }
  };

  const renderTransaction = (transaction: Transaction) => (
    <View key={transaction.id} style={styles.transactionCard}>
      <View style={styles.transactionHeader}>
        <View style={styles.transactionIcon}>
          <Text style={styles.transactionIconText}>
            {transaction.type === 'assignment' ? '📝' : '🎮'}
          </Text>
        </View>
        <View style={styles.transactionInfo}>
          <Text style={styles.assignmentTitle}>{transaction.assignmentTitle}</Text>
          <Text style={styles.classroomName}>{transaction.classroomName}</Text>
          <Text style={styles.completedDate}>{formatDate(transaction.completedDate)}</Text>
        </View>
        <View style={styles.pointsContainer}>
          <Text style={styles.pointsEarned}>+{transaction.ecoPointsAwarded}</Text>
          <Text style={styles.pointsLabel}>🌱</Text>
        </View>
      </View>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backButtonText}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Eco Points History</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4FB300" />
          <Text style={styles.loadingText}>Loading your eco points history...</Text>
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
        <Text style={styles.headerTitle}>Eco Points History</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.summaryContent}>
          <Text style={styles.totalPointsNumber}>
            {currentTotalPoints > 0 ? currentTotalPoints : totalPoints}
          </Text>
          <Text style={styles.totalPointsLabel}>🌱 Current Eco Points Balance</Text>
        </View>
        <View style={styles.summaryStats}>
          <Text style={styles.transactionCount}>
            {transactions.length} {transactions.length === 1 ? 'Assignment' : 'Assignments'} Completed
          </Text>
          <Text style={styles.assignmentPointsText}>
            {totalPoints} points earned from assignments
          </Text>
        </View>
      </View>

      <ScrollView 
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#4FB300']}
            tintColor="#4FB300"
          />
        }
      >
        <View style={styles.transactionsList}>
          <Text style={styles.sectionTitle}>Transaction History</Text>
          
          {transactions.length > 0 ? (
            <View style={styles.transactionsContainer}>
              {transactions.map(renderTransaction)}
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>🌱</Text>
              <Text style={styles.emptyTitle}>No Eco Points Yet</Text>
              <Text style={styles.emptyDescription}>
                Complete assignments to start earning eco points and help save the planet!
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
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
    shadowOffset: { width: 0, height: 2 },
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
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerSpacer: {
    width: 40,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#6B7280',
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    margin: 20,
    borderRadius: 16,
    padding: 24,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  summaryContent: {
    alignItems: 'center',
    marginBottom: 16,
  },
  totalPointsNumber: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#4FB300',
    marginBottom: 8,
  },
  totalPointsLabel: {
    fontSize: 18,
    color: '#6B7280',
    fontWeight: '600',
  },
  summaryStats: {
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    alignItems: 'center',
  },
  transactionCount: {
    fontSize: 14,
    color: '#9CA3AF',
    marginBottom: 4,
  },
  assignmentPointsText: {
    fontSize: 12,
    color: '#6B7280',
  },
  content: {
    flex: 1,
  },
  transactionsList: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2D5A2D',
    marginBottom: 16,
  },
  transactionsContainer: {
    gap: 12,
  },
  transactionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  transactionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  transactionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F0F8E8',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  transactionIconText: {
    fontSize: 20,
  },
  transactionInfo: {
    flex: 1,
  },
  assignmentTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2D5A2D',
    marginBottom: 4,
  },
  classroomName: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 2,
  },
  completedDate: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  pointsContainer: {
    alignItems: 'center',
  },
  pointsEarned: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4FB300',
  },
  pointsLabel: {
    fontSize: 14,
    marginTop: 2,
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
    color: '#2D5A2D',
    marginBottom: 8,
  },
  emptyDescription: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: 32,
  },
});

export default EcoPointsHistory;