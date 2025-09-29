import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Alert,
  ScrollView,
  ActivityIndicator,
  Linking,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Clipboard,
} from 'react-native';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

interface CustomField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'dropdown';
  required: boolean;
  options?: string[];
}

interface Assignment {
  id: string;
  title: string;
  description: string;
  ecoPoints: number;
  proofType: 'image' | 'video' | 'both';
  dueDate: string | null;
  allowedPlatforms?: string[];
  customFields?: CustomField[];
}

interface AssignmentSubmissionProps {
  route: {
    params: {
      assignmentId: string;
      classroomId: string;
      assignment: Assignment;
      existingSubmission?: {
        proofUrl: string;
        description: string;
        customFieldValues: Record<string, string>;
        status: 'pending' | 'approved' | 'rejected';
        submittedAt: any;
      } | null;
    };
  };
  navigation: any;
}

const AssignmentSubmission: React.FC<AssignmentSubmissionProps> = ({ route, navigation }) => {
  const { assignmentId, classroomId, assignment, existingSubmission } = route.params;
  const [submissionLink, setSubmissionLink] = useState(existingSubmission?.proofUrl || '');
  const [description, setDescription] = useState(existingSubmission?.description || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>(existingSubmission?.customFieldValues || {});

  const validateURL = (url: string): boolean => {
    try {
      // More flexible URL validation
      const trimmedUrl = url.trim();
      if (!trimmedUrl) return false;
      
      // Add protocol if missing
      let testUrl = trimmedUrl;
      if (!testUrl.startsWith('http://') && !testUrl.startsWith('https://')) {
        testUrl = 'https://' + testUrl;
      }
      
      // Simple validation - check for basic URL structure
      const urlPattern = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
      return urlPattern.test(testUrl);
    } catch (error) {
      console.log('URL validation error:', error);
      return false;
    }
  };

  const isValidSubmissionLink = (url: string): boolean => {
    if (!url || !url.trim()) return false;
    
    // Basic URL validation first
    if (!validateURL(url)) return false;
    
    const lowerUrl = url.toLowerCase();
    const validDomains = [
      'drive.google.com',
      'docs.google.com',
      'dropbox.com',
      'onedrive.live.com',
      'sharepoint.com',
      'icloud.com',
      'imgur.com',
      'youtube.com',
      'youtu.be',
      'vimeo.com',
      'photos.app.goo.gl',
      'photos.google.com'
    ];
    
    // Check if any valid domain is present
    const isValidDomain = validDomains.some(domain => lowerUrl.includes(domain));
    
    // Log for debugging
    console.log('Validating URL:', url);
    console.log('Is valid domain:', isValidDomain);
    
    return isValidDomain;
  };

  const getProofTypeFromLink = (url: string): 'image' | 'video' | 'both' => {
    const lowerUrl = url.toLowerCase();
    
    if (lowerUrl.includes('youtube.com') || lowerUrl.includes('youtu.be') || lowerUrl.includes('vimeo.com')) {
      return 'video';
    }
    
    if (lowerUrl.includes('imgur.com') || lowerUrl.includes('photos.app.goo.gl')) {
      return 'image';
    }
    
    // For cloud storage services, we can't determine type, so accept both
    return 'both';
  };

  const submitAssignment = async () => {
    console.log('Submit button pressed');
    console.log('Submission link:', submissionLink);
    console.log('Is valid link:', isValidSubmissionLink(submissionLink));
    
    if (!submissionLink.trim()) {
      Alert.alert('Missing Link', 'Please provide a link to your assignment proof.');
      return;
    }

    if (!isValidSubmissionLink(submissionLink)) {
      Alert.alert(
        'Invalid Link', 
        'Please use a valid link from Google Drive, Dropbox, OneDrive, YouTube, or other supported platforms.\n\nMake sure your link includes the domain name (e.g., drive.google.com)'
      );
      return;
    }

    // Check required custom fields
    if (assignment.customFields) {
      const missingFields = assignment.customFields
        .filter(field => field.required && !customFieldValues[field.id]?.trim())
        .map(field => field.label);
      
      if (missingFields.length > 0) {
        Alert.alert(
          'Missing Required Fields',
          `Please fill in: ${missingFields.join(', ')}`
        );
        return;
      }
    }

    const currentUser = auth().currentUser;
    if (!currentUser) {
      Alert.alert('Error', 'User not authenticated. Please log in again.');
      return;
    }

    console.log('Starting submission process...');
    setIsSubmitting(true);

    try {
      const detectedProofType = getProofTypeFromLink(submissionLink);
      
      const submissionData = {
        assignmentId: assignmentId,
        classroomId: classroomId,
        studentId: currentUser.uid,
        studentName: currentUser.displayName || currentUser.email || 'Student',
        submittedAt: firestore.FieldValue.serverTimestamp(),
        proofUrl: submissionLink.trim(),
        proofType: detectedProofType,
        description: description.trim(),
        customFieldValues: customFieldValues,
        status: 'pending'
      };
      
      console.log('Submission data:', submissionData);
      
      if (existingSubmission) {
        // Update existing submission
        const submissionQuery = await firestore()
          .collection('submissions')
          .where('assignmentId', '==', assignmentId)
          .where('studentId', '==', currentUser.uid)
          .where('classroomId', '==', classroomId)
          .get();
          
        if (!submissionQuery.empty) {
          const submissionDoc = submissionQuery.docs[0];
          await submissionDoc.ref.update({
            ...submissionData,
            updatedAt: firestore.FieldValue.serverTimestamp()
          });
          console.log('Submission updated successfully');
          
          Alert.alert(
            'Updated!', 
            'Your assignment has been updated successfully! Your teacher will review the changes.',
            [{ text: 'OK', onPress: () => navigation.goBack() }]
          );
        } else {
          throw new Error('Existing submission not found');
        }
      } else {
        // Create new submission document
        await firestore()
          .collection('submissions')
          .add(submissionData);
        
        console.log('Submission created successfully');

        Alert.alert(
          'Success!', 
          'Your assignment has been submitted successfully! Your teacher will review it soon.',
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      }

    } catch (error) {
      console.error('Error submitting assignment:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      Alert.alert(
        'Submission Error', 
        `Failed to submit assignment: ${errorMessage}. Please try again.`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const openLinkGuide = () => {
    Alert.alert(
      'How to Submit Assignment Proof',
      '1. Upload your photo/video to:\n   • Google Drive\n   • Dropbox\n   • OneDrive\n   • YouTube (for videos)\n\n2. Make the file public/shareable\n\n3. Copy the share link\n\n4. Paste the link here',
      [
        { text: 'OK' },
        { 
          text: 'Open Google Drive', 
          onPress: () => Linking.openURL('https://drive.google.com') 
        }
      ]
    );
  };

  const testLink = () => {
    if (submissionLink && validateURL(submissionLink)) {
      Linking.openURL(submissionLink).catch(() => {
        Alert.alert('Error', 'Could not open this link. Please check if it\'s valid.');
      });
    } else {
      Alert.alert('Invalid Link', 'Please enter a valid URL first.');
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const clipboardContent = await Clipboard.getString();
      if (clipboardContent && clipboardContent.trim()) {
        setSubmissionLink(clipboardContent.trim());
      } else {
        Alert.alert('No Link Found', 'Your clipboard doesn\'t contain any text to paste.');
      }
    } catch (error) {
      Alert.alert('Paste Error', 'Could not paste from clipboard. Please try manually typing the link.');
    }
  };

  const getPlatformInfo = (platformId: string) => {
    const platforms = {
      'google-drive': { name: 'Google Drive', icon: '📁', url: 'https://drive.google.com' },
      'dropbox': { name: 'Dropbox', icon: '📦', url: 'https://dropbox.com' },
      'onedrive': { name: 'OneDrive', icon: '☁️', url: 'https://onedrive.live.com' },
      'youtube': { name: 'YouTube', icon: '📹', url: 'https://youtube.com' }
    };
    return platforms[platformId as keyof typeof platforms] || { name: platformId, icon: '🔗', url: '' };
  };

  const updateCustomField = (fieldId: string, value: string) => {
    setCustomFieldValues(prev => ({
      ...prev,
      [fieldId]: value
    }));
  };

  const renderCustomField = (field: CustomField) => {
    const value = customFieldValues[field.id] || '';
    
    return (
      <View key={field.id} style={styles.customFieldContainer}>
        <Text style={styles.customFieldLabel}>
          {field.label} {field.required && <Text style={styles.requiredAsterisk}>*</Text>}
        </Text>
        
        {field.type === 'text' && (
          <TextInput
            style={styles.customFieldInput}
            placeholder={`Enter ${field.label.toLowerCase()}`}
            placeholderTextColor="#9CA3AF"
            value={value}
            onChangeText={(text) => updateCustomField(field.id, text)}
          />
        )}
        
        {field.type === 'number' && (
          <TextInput
            style={styles.customFieldInput}
            placeholder={`Enter ${field.label.toLowerCase()}`}
            placeholderTextColor="#9CA3AF"
            value={value}
            onChangeText={(text) => updateCustomField(field.id, text)}
            keyboardType="numeric"
          />
        )}
        
        {field.type === 'dropdown' && field.options && (
          <View style={styles.dropdownContainer}>
            {field.options.map((option, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.dropdownOption,
                  value === option && styles.dropdownOptionSelected
                ]}
                onPress={() => updateCustomField(field.id, option)}
              >
                <Text style={[
                  styles.dropdownOptionText,
                  value === option && styles.dropdownOptionTextSelected
                ]}>
                  {option}
                </Text>
                {value === option && <Text style={styles.checkmark}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Text style={styles.backButtonText}>←</Text>
          </TouchableOpacity>
          <View style={styles.headerInfo}>
            <Text style={styles.appName}>Assignment Submission</Text>
            <Text style={styles.headerSubtitle}>
              {existingSubmission 
                ? `Edit submission • ${existingSubmission.status === 'pending' ? 'Under Review' : 
                   existingSubmission.status === 'rejected' ? 'Resubmit Required' : 'Approved'}`
                : 'Submit via link'
              }
            </Text>
          </View>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Assignment Header */}
          <View style={styles.assignmentHeader}>
            <Text style={styles.assignmentTitle}>{assignment.title}</Text>
            <Text style={styles.assignmentDescription}>{assignment.description}</Text>
            <View style={styles.assignmentMeta}>
              <View style={styles.metaItem}>
                <Text style={styles.metaIcon}>🎯</Text>
                <Text style={styles.metaText}>{assignment.ecoPoints || 10} eco points</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={styles.metaIcon}>
                  {assignment.proofType === 'image' ? '📷' : 
                   assignment.proofType === 'video' ? '🎥' : '📱'}
                </Text>
                <Text style={styles.metaText}>
                  {assignment.proofType === 'image' ? 'Photo required' : 
                   assignment.proofType === 'video' ? 'Video required' : 'Photo or Video'}
                </Text>
              </View>
            </View>
          </View>

          {/* Quick Upload Button */}
          <View style={styles.quickUploadSection}>
            <TouchableOpacity style={styles.quickUploadButton} onPress={openLinkGuide}>
              <View style={styles.uploadButtonContent}>
                <Text style={styles.uploadIcon}>📁</Text>
                <View style={styles.uploadTextContainer}>
                  <Text style={styles.uploadButtonTitle}>Upload Your Work</Text>
                  <Text style={styles.uploadButtonSubtitle}>
                    {assignment.allowedPlatforms && assignment.allowedPlatforms.length > 0
                      ? `Use ${assignment.allowedPlatforms.map(p => getPlatformInfo(p).name).join(' or ')}`
                      : 'Use Google Drive, Dropbox, OneDrive, or YouTube'
                    }
                  </Text>
                </View>
                <Text style={styles.uploadArrow}>→</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Link Input Section - Simplified */}
          <View style={styles.linkSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionLabel}>📎 Share Link</Text>
              <TouchableOpacity style={styles.pasteButton} onPress={pasteFromClipboard}>
                <Text style={styles.pasteButtonText}>📋 Paste</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.sectionHint}>Paste your file's shareable link here</Text>
            
            <View style={styles.linkInputContainer}>
              <TextInput
                style={styles.linkInput}
                placeholder="Tap here and paste your link (Ctrl+V)"
                placeholderTextColor="#9CA3AF"
                value={submissionLink}
                onChangeText={setSubmissionLink}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                keyboardType="url"
                multiline={false}
                selectTextOnFocus={true}
                clearButtonMode="while-editing"
                enablesReturnKeyAutomatically={false}
                returnKeyType="done"
                textContentType="URL"
                editable={true}
                allowFontScaling={false}
              />
              {submissionLink.length > 0 && (
                <TouchableOpacity style={styles.testLinkButton} onPress={testLink}>
                  <Text style={styles.testLinkIcon}>🔗</Text>
                </TouchableOpacity>
              )}
            </View>
            
            {submissionLink.length > 0 && (
              <View style={styles.linkValidation}>
                {isValidSubmissionLink(submissionLink) ? (
                  <View style={styles.validLink}>
                    <Text style={styles.validIcon}>✅</Text>
                    <Text style={styles.validText}>Link looks good!</Text>
                  </View>
                ) : (
                  <View style={styles.invalidLink}>
                    <Text style={styles.invalidIcon}>⚠️</Text>
                    <Text style={styles.invalidText}>Please use a supported platform</Text>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Description Section */}
          <View style={styles.descriptionSection}>
            <Text style={styles.sectionTitle}>Description (Optional)</Text>
            <Text style={styles.sectionSubtitle}>
              Add any additional details about your submission
            </Text>
            <TextInput
              style={styles.descriptionInput}
              placeholder="Describe what you did for this assignment..."
              placeholderTextColor="#9CA3AF"
              value={description}
              onChangeText={setDescription}
              multiline={true}
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          {/* Custom Fields Section */}
          {assignment.customFields && assignment.customFields.length > 0 && (
            <View style={styles.descriptionSection}>
              <Text style={styles.sectionTitle}>Additional Information</Text>
              <Text style={styles.sectionSubtitle}>
                Please fill in the required fields below
              </Text>
              {assignment.customFields.map(renderCustomField)}
            </View>
          )}

          {/* Supported Platforms */}
          <View style={styles.platformsCard}>
            <Text style={styles.platformsTitle}>
              {assignment.allowedPlatforms && assignment.allowedPlatforms.length > 0 
                ? 'Preferred Platforms for this Assignment'
                : 'Supported Platforms'
              }
            </Text>
            <View style={styles.platformsList}>
              {assignment.allowedPlatforms && assignment.allowedPlatforms.length > 0 ? (
                assignment.allowedPlatforms.map((platformId) => {
                  const platform = getPlatformInfo(platformId);
                  return (
                    <View key={platformId} style={styles.platform}>
                      <Text style={styles.platformIcon}>{platform.icon}</Text>
                      <Text style={styles.platformName}>{platform.name}</Text>
                    </View>
                  );
                })
              ) : (
                <>
                  <View style={styles.platform}>
                    <Text style={styles.platformIcon}>📁</Text>
                    <Text style={styles.platformName}>Google Drive</Text>
                  </View>
                  <View style={styles.platform}>
                    <Text style={styles.platformIcon}>📁</Text>
                    <Text style={styles.platformName}>Dropbox</Text>
                  </View>
                  <View style={styles.platform}>
                    <Text style={styles.platformIcon}>📁</Text>
                    <Text style={styles.platformName}>OneDrive</Text>
                  </View>
                  <View style={styles.platform}>
                    <Text style={styles.platformIcon}>🎥</Text>
                    <Text style={styles.platformName}>YouTube</Text>
                  </View>
                </>
              )}
            </View>
          </View>
        </ScrollView>

        {/* Submit Button */}
        <View style={styles.submitContainer}>
          {/* Debug info for testing */}
          {submissionLink.trim() && (
            <View style={styles.debugContainer}>
              <Text style={styles.debugText}>
                URL Valid: {validateURL(submissionLink) ? '✅' : '❌'} | 
                Domain Valid: {isValidSubmissionLink(submissionLink) ? '✅' : '❌'}
              </Text>
            </View>
          )}
          
          <TouchableOpacity 
            style={[
              styles.submitButton, 
              (!submissionLink.trim() || !isValidSubmissionLink(submissionLink) || isSubmitting) && styles.submitButtonDisabled
            ]}
            onPress={submitAssignment}
            disabled={!submissionLink.trim() || !isValidSubmissionLink(submissionLink) || isSubmitting}
          >
            {isSubmitting ? (
              <View style={styles.submitButtonContent}>
                <ActivityIndicator size="small" color="#ffffff" />
                                <Text style={styles.submitButtonText}>
                  {existingSubmission ? 'Updating...' : 'Submitting...'}
                </Text>
              </View>
            ) : (
              <Text style={styles.submitButtonText}>
                {submissionLink.trim() && isValidSubmissionLink(submissionLink) 
                  ? (existingSubmission ? 'Update Assignment' : 'Submit Assignment')
                  : 'Enter Valid Link First'
                }
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  backButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
  headerInfo: {
    flex: 1,
  },
  appName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1B4D3E',
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  headerSubtitle: {
    fontSize: 14,
    fontWeight: '400',
    color: '#6B7280',
    letterSpacing: 0.1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  assignmentCard: {
    backgroundColor: '#F0F9F4',
    borderRadius: 16,
    padding: 20,
    marginTop: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#2E7D32',
  },
  assignmentTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 12,
    letterSpacing: -0.1,
  },
  assignmentDescription: {
    fontSize: 16,
    fontWeight: '400',
    color: '#374151',
    lineHeight: 24,
    marginBottom: 20,
  },
  proofInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  proofLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
    marginRight: 8,
  },
  proofType: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1B4D3E',
  },
  rewardInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rewardLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
    marginRight: 8,
  },
  rewardPoints: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2E7D32',
  },
  instructionsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  instructionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  instructionIcon: {
    fontSize: 24,
    marginRight: 8,
  },
  instructionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  instructionSteps: {
    marginBottom: 16,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#1B4D3E',
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 24,
    marginRight: 12,
  },
  stepText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '400',
    color: '#374151',
    lineHeight: 20,
  },
  helpButton: {
    backgroundColor: '#F0F9F4',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  helpButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1B4D3E',
  },
  inputSection: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 14,
    fontWeight: '400',
    color: '#6B7280',
    marginBottom: 16,
    lineHeight: 20,
  },
  inputContainer: {
    position: 'relative',
  },
  linkInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    fontWeight: '400',
    color: '#1A1A1A',
    backgroundColor: '#ffffff',
    paddingRight: 80,
    minHeight: 48,
    textAlignVertical: 'center',
  },
  testButton: {
    position: 'absolute',
    right: 8,
    top: 8,
    bottom: 8,
    backgroundColor: '#1B4D3E',
    paddingHorizontal: 12,
    borderRadius: 8,
    justifyContent: 'center',
  },
  testButtonText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#ffffff',
  },
  linkStatus: {
    marginTop: 8,
  },
  validStatus: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  invalidStatus: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  descriptionSection: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  descriptionInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '400',
    color: '#1A1A1A',
    backgroundColor: '#F9FAFB',
    height: 80,
  },
  platformsCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 20,
    marginTop: 16,
    marginBottom: 20,
  },
  platformsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 12,
  },
  platformsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  platform: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  platformIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  platformName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  submitContainer: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  debugContainer: {
    backgroundColor: '#F3F4F6',
    padding: 8,
    borderRadius: 6,
    marginBottom: 12,
  },
  debugText: {
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'center',
  },
  submitButton: {
    backgroundColor: '#1B4D3E',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#9CA3AF',
  },
  submitButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginLeft: 8,
  },
  customFieldContainer: {
    marginBottom: 16,
  },
  customFieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  requiredAsterisk: {
    color: '#DC2626',
  },
  customFieldInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '400',
    color: '#1A1A1A',
    backgroundColor: '#F9FAFB',
  },
  dropdownContainer: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    overflow: 'hidden',
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  dropdownOptionSelected: {
    backgroundColor: '#EEF2FF',
  },
  dropdownOptionText: {
    fontSize: 16,
    fontWeight: '400',
    color: '#374151',
  },
  dropdownOptionTextSelected: {
    color: '#1B4D3E',
    fontWeight: '600',
  },
  checkmark: {
    fontSize: 16,
    color: '#1B4D3E',
    fontWeight: 'bold',
  },
  assignmentHeader: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  assignmentMeta: {
    flexDirection: 'row',
    gap: 16,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  metaIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  metaText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  quickUploadSection: {
    marginBottom: 24,
  },
  quickUploadButton: {
    backgroundColor: '#1B4D3E',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#1B4D3E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  uploadButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  uploadIcon: {
    fontSize: 32,
    marginRight: 16,
  },
  uploadTextContainer: {
    flex: 1,
  },
  uploadButtonTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 4,
  },
  uploadButtonSubtitle: {
    fontSize: 14,
    fontWeight: '400',
    color: '#E8F5E8',
  },
  uploadArrow: {
    fontSize: 24,
    color: '#ffffff',
    marginLeft: 12,
  },
  linkSection: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  sectionLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  pasteButton: {
    backgroundColor: '#1B4D3E',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pasteButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ffffff',
  },
  sectionHint: {
    fontSize: 14,
    fontWeight: '400',
    color: '#6B7280',
    marginBottom: 16,
  },
  linkInputContainer: {
    position: 'relative',
  },
  testLinkButton: {
    position: 'absolute',
    right: 12,
    top: 12,
    bottom: 12,
    backgroundColor: '#1B4D3E',
    paddingHorizontal: 12,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  testLinkIcon: {
    fontSize: 16,
  },
  linkValidation: {
    marginTop: 12,
  },
  validLink: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  validIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  validText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#16A34A',
  },
  invalidLink: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  invalidIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  invalidText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#DC2626',
  },
});

export default AssignmentSubmission;