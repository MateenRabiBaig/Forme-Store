const MESSAGES = {
  "auth/invalid-credential": "Email or password is incorrect.",
  "auth/wrong-password": "Email or password is incorrect.",
  "auth/user-not-found": "Email or password is incorrect.",
  "auth/invalid-email": "That email address does not look right.",
  "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
  "auth/weak-password": "Choose a password of at least 6 characters.",
  "auth/too-many-requests": "Too many attempts. Wait a minute and try again.",
  "auth/network-request-failed": "Network problem. Check your connection and try again.",
  "auth/operation-not-allowed": "Email/Password sign-in is not enabled in the Firebase Console.",
};

/** Turns a Firebase auth error into something a visitor can act on. Never shows raw error codes. */
export function describeAuthError(error) {
  return MESSAGES[error?.code] || "Something went wrong. Please try again.";
}
