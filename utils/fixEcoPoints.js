// Manual eco points fix utility
// This script will recalculate eco points for all users based on their actual approved submissions

const firestore = require('@react-native-firebase/firestore').default;

const fixAllUserEcoPoints = async () => {
  try {
    console.log('Starting eco points fix...');
    
    // Get all users
    const usersSnapshot = await firestore().collection('users').get();
    
    for (const userDoc of usersSnapshot.docs) {
      const userId = userDoc.id;
      const userData = userDoc.data();
      
      console.log(`Processing user: ${userId} (${userData.email})`);
      
      // Get all approved submissions for this user
      const submissionsSnapshot = await firestore()
        .collection('submissions')
        .where('studentId', '==', userId)
        .where('status', '==', 'approved')
        .get();
      
      // Calculate correct total
      let correctTotal = 0;
      for (const submissionDoc of submissionsSnapshot.docs) {
        const submissionData = submissionDoc.data();
        const points = submissionData.ecoPointsAwarded || 10;
        correctTotal += points;
        console.log(`  - Found submission: ${submissionDoc.id} (+${points} points)`);
      }
      
      const currentTotal = userData.totalEcoPoints || 0;
      console.log(`  - Current total: ${currentTotal}, Correct total: ${correctTotal}`);
      
      // Update if different
      if (currentTotal !== correctTotal) {
        await firestore()
          .collection('users')
          .doc(userId)
          .update({
            totalEcoPoints: correctTotal,
            lastEcoPointsSync: firestore.Timestamp.now()
          });
        
        console.log(`  ✅ Updated ${userId}: ${currentTotal} -> ${correctTotal}`);
      } else {
        console.log(`  ✅ ${userId} already correct`);
      }
    }
    
    console.log('Eco points fix completed!');
  } catch (error) {
    console.error('Error fixing eco points:', error);
  }
};

module.exports = { fixAllUserEcoPoints };