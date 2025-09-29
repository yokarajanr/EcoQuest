# Firebase Security Rules Setup Guide

## 🔥 Firebase Permission Error Fix

The error "permission-denied" occurs because Firestore security rules are blocking read/write access to the database.

### Steps to Fix:

#### 1. Open Firebase Console
- Go to [Firebase Console](https://console.firebase.google.com)
- Select your project
- Navigate to "Firestore Database" in the left sidebar

#### 2. Update Security Rules
- Click on the "Rules" tab
- Replace the existing rules with the content from `firestore.rules` file in this project

#### 3. Quick Fix (Development Only)
If you want to allow all authenticated users immediately, use these simple rules:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

#### 4. Production Rules (Recommended)
For production, use the detailed rules in `firestore.rules` which provide:
- Users can only modify their own data
- Teachers can create assignments
- Students can create submissions
- Everyone can read assignments and classrooms

### How to Apply Rules:

1. Copy the rules from `firestore.rules`
2. Paste into Firebase Console -> Firestore Database -> Rules
3. Click "Publish" to apply the changes
4. Wait 1-2 minutes for rules to propagate
5. Restart your app to test

### Verify Fix:
- Open the app
- Try to view assignments in a classroom
- The "permission-denied" error should be resolved
- You should see assignments loading properly

### Security Best Practices:
- Never use `allow read, write: if true` in production
- Always require authentication with `if request.auth != null`
- Validate user permissions based on document ownership
- Test rules thoroughly before deployment

### Troubleshooting:
If issues persist:
1. Check Firebase Authentication is working
2. Verify user is signed in before accessing Firestore
3. Check network connectivity
4. Restart the app after rule changes