// Migration utility to add ecoPoints field to existing assignments
import firestore from '@react-native-firebase/firestore';

export const migrateAssignmentsEcoPoints = async () => {
  try {
    console.log('Starting eco points migration...');
    
    // Get all classrooms
    const classroomsSnapshot = await firestore().collection('classrooms').get();
    
    let totalUpdated = 0;
    
    for (const classroomDoc of classroomsSnapshot.docs) {
      const classroomId = classroomDoc.id;
      console.log(`Checking classroom: ${classroomId}`);
      
      // Get all assignments in this classroom
      const assignmentsSnapshot = await firestore()
        .collection('classrooms')
        .doc(classroomId)
        .collection('assignments')
        .get();
      
      for (const assignmentDoc of assignmentsSnapshot.docs) {
        const assignmentData = assignmentDoc.data();
        
        // Check if assignment already has ecoPoints field
        if (assignmentData.ecoPoints === undefined || assignmentData.ecoPoints === null) {
          console.log(`Updating assignment: ${assignmentDoc.id}`);
          
          // Update assignment with default eco points
          await assignmentDoc.ref.update({
            ecoPoints: 10, // Default value
            updatedAt: firestore.FieldValue.serverTimestamp(),
          });
          
          totalUpdated++;
        }
      }
    }
    
    console.log(`Migration completed. Updated ${totalUpdated} assignments.`);
    return { success: true, updated: totalUpdated };
  } catch (error) {
    console.error('Migration failed:', error);
    return { success: false, error: error.message };
  }
};

// Function to be called from a screen (like settings or admin panel)
export const runEcoPointsMigration = () => {
  return new Promise((resolve) => {
    migrateAssignmentsEcoPoints()
      .then(result => {
        if (result.success) {
          console.log('✅ Migration successful:', result.updated, 'assignments updated');
          resolve(result);
        } else {
          console.error('❌ Migration failed:', result.error);
          resolve(result);
        }
      });
  });
};