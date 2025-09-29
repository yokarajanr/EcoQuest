import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  SafeAreaView,
} from 'react-native';
import { useNavigation, NavigationProp, RouteProp, useRoute } from '@react-navigation/native';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import { RootStackParamList } from '../types/navigation';

type CreateAssignmentScreenNavigationProp = NavigationProp<RootStackParamList, 'CreateAssignment'>;
type CreateAssignmentScreenRouteProp = RouteProp<RootStackParamList, 'CreateAssignment'>;

interface CustomField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'dropdown';
  required: boolean;
  options?: string[]; // For dropdown fields
}

interface Platform {
  id: string;
  name: string;
  icon: string;
  description: string;
}

const AVAILABLE_PLATFORMS: Platform[] = [
  {
    id: 'google-drive',
    name: 'Google Drive',
    icon: '📁',
    description: 'Share files via Google Drive links'
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    icon: '📦',
    description: 'Upload and share via Dropbox'
  },
  {
    id: 'onedrive',
    name: 'OneDrive',
    icon: '☁️',
    description: 'Microsoft OneDrive file sharing'
  },
  {
    id: 'youtube',
    name: 'YouTube',
    icon: '📹',
    description: 'For video submissions only'
  }
];

const CreateAssignmentScreen: React.FC = () => {
  const navigation = useNavigation<CreateAssignmentScreenNavigationProp>();
  const route = useRoute<CreateAssignmentScreenRouteProp>();
  const { classroomId, classroomName, editMode, assignmentToEdit } = route.params;

  const [title, setTitle] = useState(editMode && assignmentToEdit ? assignmentToEdit.title || '' : '');
  const [description, setDescription] = useState(editMode && assignmentToEdit ? assignmentToEdit.description || '' : '');
  const [dueDate, setDueDate] = useState(editMode && assignmentToEdit ? assignmentToEdit.dueDate || '' : '');
  const [ecoPoints, setEcoPoints] = useState(editMode && assignmentToEdit ? assignmentToEdit.ecoPoints?.toString() || '10' : '10');
  const [isLoading, setIsLoading] = useState(false);
  
  // Platform preferences
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(
    editMode && assignmentToEdit?.allowedPlatforms ? assignmentToEdit.allowedPlatforms : ['google-drive']
  );
  
  // Custom fields
  const [customFields, setCustomFields] = useState<CustomField[]>(
    editMode && assignmentToEdit?.customFields ? assignmentToEdit.customFields : []
  );
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<'text' | 'number' | 'dropdown'>('text');
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [dropdownOptions, setDropdownOptions] = useState('');

  const togglePlatform = (platformId: string) => {
    setSelectedPlatforms(prev => 
      prev.includes(platformId)
        ? prev.filter(id => id !== platformId)
        : [...prev, platformId]
    );
  };

  const addCustomField = () => {
    if (!newFieldLabel.trim()) {
      Alert.alert('Error', 'Please enter a field label');
      return;
    }

    const newField: CustomField = {
      id: Date.now().toString(),
      label: newFieldLabel.trim(),
      type: newFieldType,
      required: newFieldRequired,
      options: newFieldType === 'dropdown' 
        ? dropdownOptions.split(',').map(opt => opt.trim()).filter(opt => opt)
        : undefined
    };

    if (newFieldType === 'dropdown' && (!newField.options || newField.options.length === 0)) {
      Alert.alert('Error', 'Please enter dropdown options separated by commas');
      return;
    }

    setCustomFields(prev => [...prev, newField]);
    setNewFieldLabel('');
    setNewFieldType('text');
    setNewFieldRequired(false);
    setDropdownOptions('');
  };

  const removeCustomField = (fieldId: string) => {
    setCustomFields(prev => prev.filter(field => field.id !== fieldId));
  };

  const handleCreateAssignment = async () => {
    if (!title.trim() || !description.trim()) {
      Alert.alert('Error', 'Please fill in title and description');
      return;
    }

    if (selectedPlatforms.length === 0) {
      Alert.alert('Error', 'Please select at least one submission platform');
      return;
    }

    setIsLoading(true);

    try {
      const assignmentData = {
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate.trim() || null,
        ecoPoints: parseInt(ecoPoints) || 10,
        classroomId,
        classroomName,
        allowedPlatforms: selectedPlatforms,
        customFields: customFields,
      };

      if (editMode && assignmentToEdit) {
        // Update existing assignment
        await firestore()
          .collection('classrooms')
          .doc(classroomId)
          .collection('assignments')
          .doc(assignmentToEdit.id)
          .update({
            ...assignmentData,
            updatedAt: firestore.FieldValue.serverTimestamp(),
          });

        Alert.alert(
          'Success',
          'Assignment updated successfully!',
          [
            {
              text: 'OK',
              onPress: () => navigation.goBack(),
            },
          ]
        );
      } else {
        // Create new assignment
        await firestore()
          .collection('classrooms')
          .doc(classroomId)
          .collection('assignments')
          .add({
            ...assignmentData,
            createdAt: firestore.FieldValue.serverTimestamp(),
          });

        Alert.alert(
          'Success',
          'Assignment created successfully!',
          [
            {
              text: 'OK',
              onPress: () => navigation.goBack(),
            },
          ]
        );
      }
    } catch (error) {
      console.error('Error saving assignment:', error);
      Alert.alert('Error', `Failed to ${editMode ? 'update' : 'create'} assignment. Please try again.`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.backButtonText}></Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {editMode ? 'Edit Assignment' : 'Create Assignment'}
          </Text>
        </View>

        <View style={styles.content}>
          <Text style={styles.classroomName}>{classroomName}</Text>

          {/* Basic Information Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIcon}>
                <Text style={styles.sectionIconText}>📝</Text>
              </View>
              <Text style={styles.sectionTitle}>Assignment Details</Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Title *</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="Enter assignment title"
                placeholderTextColor="#9CA3AF"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Description *</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                placeholder="Enter assignment description"
                placeholderTextColor="#9CA3AF"
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Due Date (Optional)</Text>
              <TextInput
                style={styles.input}
                value={dueDate}
                onChangeText={setDueDate}
                placeholder="e.g., 2024-01-15"
                placeholderTextColor="#9CA3AF"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Eco Points Reward</Text>
              <TextInput
                style={styles.input}
                value={ecoPoints}
                onChangeText={setEcoPoints}
                placeholder="10"
                placeholderTextColor="#9CA3AF"
                keyboardType="numeric"
              />
              <Text style={styles.helperText}>
                🌱 Points students will earn when assignment is approved (10-100 recommended)
              </Text>
            </View>
          </View>

          {/* Platform Preferences Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIcon}>
                <Text style={styles.sectionIconText}>🌐</Text>
              </View>
              <Text style={styles.sectionTitle}>Submission Platforms</Text>
            </View>
            <Text style={styles.sectionDescription}>
              Select which platforms students can use to submit their work
            </Text>

            {AVAILABLE_PLATFORMS.map((platform) => (
              <TouchableOpacity
                key={platform.id}
                style={[
                  styles.platformOption,
                  selectedPlatforms.includes(platform.id) && styles.platformOptionSelected
                ]}
                onPress={() => togglePlatform(platform.id)}
              >
                <View style={styles.platformInfo}>
                  <Text style={styles.platformIcon}>{platform.icon}</Text>
                  <View style={styles.platformDetails}>
                    <Text style={styles.platformName}>{platform.name}</Text>
                    <Text style={styles.platformDescription}>{platform.description}</Text>
                  </View>
                </View>
                <View style={[
                  styles.checkbox,
                  selectedPlatforms.includes(platform.id) && styles.checkboxSelected
                ]}>
                  {selectedPlatforms.includes(platform.id) && (
                    <Text style={styles.checkmark}>✓</Text>
                  )}
                </View>
              </TouchableOpacity>
            ))}
          </View>

          {/* Custom Fields Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIcon}>
                <Text style={styles.sectionIconText}>📋</Text>
              </View>
              <Text style={styles.sectionTitle}>Custom Fields</Text>
            </View>
            <Text style={styles.sectionDescription}>
              Add custom fields for students to fill out when submitting (name, age, etc.)
            </Text>

            {/* Existing Custom Fields */}
            {customFields.map((field) => (
              <View key={field.id} style={styles.customField}>
                <View style={styles.customFieldInfo}>
                  <Text style={styles.customFieldLabel}>
                    {field.label} {field.required && '*'}
                  </Text>
                  <Text style={styles.customFieldType}>
                    Type: {field.type.charAt(0).toUpperCase() + field.type.slice(1)}
                    {field.options && ` (${field.options.join(', ')})`}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.removeFieldButton}
                  onPress={() => removeCustomField(field.id)}
                >
                  <Text style={styles.removeFieldText}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}

            {/* Add New Field */}
            <View style={styles.addFieldContainer}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Field Label</Text>
                <TextInput
                  style={styles.input}
                  value={newFieldLabel}
                  onChangeText={setNewFieldLabel}
                  placeholder="e.g., Student Name, Age"
                  placeholderTextColor="#9CA3AF"
                />
              </View>

              <View style={styles.fieldTypeContainer}>
                <Text style={styles.label}>Field Type</Text>
                <View style={styles.fieldTypeButtons}>
                  {(['text', 'number', 'dropdown'] as const).map((type) => (
                    <TouchableOpacity
                      key={type}
                      style={[
                        styles.fieldTypeButton,
                        newFieldType === type && styles.fieldTypeButtonSelected
                      ]}
                      onPress={() => setNewFieldType(type)}
                    >
                      <Text style={[
                        styles.fieldTypeButtonText,
                        newFieldType === type && styles.fieldTypeButtonTextSelected
                      ]}>
                        {type.charAt(0).toUpperCase() + type.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {newFieldType === 'dropdown' && (
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Options (comma-separated)</Text>
                  <TextInput
                    style={styles.input}
                    value={dropdownOptions}
                    onChangeText={setDropdownOptions}
                    placeholder="Option 1, Option 2, Option 3"
                    placeholderTextColor="#9CA3AF"
                  />
                </View>
              )}

              <TouchableOpacity
                style={styles.requiredToggle}
                onPress={() => setNewFieldRequired(!newFieldRequired)}
              >
                <View style={[
                  styles.checkbox,
                  newFieldRequired && styles.checkboxSelected
                ]}>
                  {newFieldRequired && (
                    <Text style={styles.checkmark}>✓</Text>
                  )}
                </View>
                <Text style={styles.requiredToggleText}>Required field</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.addFieldButton}
                onPress={addCustomField}
              >
                <Text style={styles.addFieldButtonText}>+ Add Field</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Create Button */}
          <TouchableOpacity
            style={[styles.createButton, isLoading && styles.createButtonDisabled]}
            onPress={handleCreateAssignment}
            disabled={isLoading}
          >
            <Text style={styles.createButtonText}>
              {isLoading 
                ? (editMode ? 'Updating...' : 'Creating...') 
                : (editMode ? 'Update Assignment' : 'Create Assignment')
              }
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  backButtonText: {
    fontSize: 18,
    color: '#374151',
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
  },
  content: {
    padding: 20,
  },
  classroomName: {
    fontSize: 16,
    color: '#6B7280',
    marginBottom: 24,
    textAlign: 'center',
  },
  section: {
    marginBottom: 32,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F0F9F4',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  sectionIconText: {
    fontSize: 16,
  },
  sectionDescription: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 16,
    lineHeight: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 16,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  helperText: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 6,
    lineHeight: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
  textArea: {
    height: 100,
    paddingTop: 16,
  },
  createButton: {
    backgroundColor: '#10B981',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  createButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  createButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  platformOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  platformOptionSelected: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF4',
  },
  platformInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  platformIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  platformDetails: {
    flex: 1,
  },
  platformName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 2,
  },
  platformDescription: {
    fontSize: 14,
    color: '#6B7280',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxSelected: {
    borderColor: '#10B981',
    backgroundColor: '#10B981',
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  customField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    marginBottom: 8,
  },
  customFieldInfo: {
    flex: 1,
  },
  customFieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 2,
  },
  customFieldType: {
    fontSize: 12,
    color: '#6B7280',
  },
  removeFieldButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeFieldText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: 'bold',
  },
  addFieldContainer: {
    padding: 16,
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginTop: 8,
  },
  fieldTypeContainer: {
    marginBottom: 16,
  },
  fieldTypeButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  fieldTypeButton: {
    flex: 1,
    padding: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  fieldTypeButtonSelected: {
    borderColor: '#10B981',
    backgroundColor: '#10B981',
  },
  fieldTypeButtonText: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
  },
  fieldTypeButtonTextSelected: {
    color: '#FFFFFF',
  },
  requiredToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  requiredToggleText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#374151',
  },
  addFieldButton: {
    padding: 12,
    backgroundColor: '#10B981',
    borderRadius: 8,
    alignItems: 'center',
  },
  addFieldButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});

export default CreateAssignmentScreen;
