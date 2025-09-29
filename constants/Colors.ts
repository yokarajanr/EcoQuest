// EcoQuest App Color Theme - Green with reduced brightness
const Colors = {
  // Primary Green Theme (reduced brightness from splash screen)
  primary: '#4FB300',        // Main green (reduced from #58CC02)
  primaryDark: '#45A000',    // Darker green for headers/emphasis
  primaryLight: '#6BC505',   // Lighter green for highlights
  
  // Secondary Colors
  secondary: '#3D8F00',      // Deep green for accents
  secondaryLight: '#5CBF00', // Light green for subtle elements
  
  // Background Colors
  background: '#F8FDF5',     // Very light green background
  cardBackground: '#FFFFFF', // White for cards/content
  overlay: 'rgba(79, 179, 0, 0.1)', // Light green overlay
  
  // Text Colors
  textPrimary: '#2D6600',    // Dark green for main text
  textSecondary: '#4A7A00',  // Medium green for secondary text
  textLight: '#6B9500',      // Light green for subtle text
  textWhite: '#FFFFFF',      // White text for dark backgrounds
  
  // Status Colors (with green tint)
  success: '#4FB300',        // Same as primary
  warning: '#FFB347',        // Warm orange (complementary)
  error: '#FF6B6B',          // Soft red
  info: '#74B9FF',           // Soft blue
  
  // Interactive Elements
  button: '#4FB300',         // Primary button color
  buttonPressed: '#45A000',  // Pressed state
  buttonDisabled: '#B8E6B8', // Disabled state
  
  // Borders and Dividers
  border: '#E0F2D6',         // Light green border
  borderDark: '#C4E5B4',     // Darker green border
  divider: '#E8F5E1',        // Very light green divider
  
  // Input Fields
  inputBackground: '#FAFEF9', // Very light green input background
  inputBorder: '#D6EBC8',     // Light green input border
  inputFocus: '#4FB300',      // Focus state color
  
  // Navigation
  tabActive: '#4FB300',       // Active tab color
  tabInactive: '#9CB891',     // Inactive tab color
  headerBackground: '#4FB300', // Header background
  
  // Cards and Containers
  cardShadow: 'rgba(79, 179, 0, 0.15)', // Green-tinted shadow
  cardBorder: '#E8F5E1',      // Light green card border
  
  // Gradients (for advanced elements)
  gradientStart: '#4FB300',   // Gradient start
  gradientEnd: '#3D8F00',     // Gradient end
};

// Opacity variations for consistent transparency
const Opacity = {
  subtle: 0.05,
  light: 0.1,
  medium: 0.2,
  strong: 0.3,
  heavy: 0.5,
};

export { Opacity };
export default Colors;