export function validatePasswordForm({ currentPassword, newPassword, confirmPassword }) {
  if (!currentPassword) {
    return "Current password is required.";
  }
  if (!newPassword || newPassword.length < 8) {
    return "New password must be at least 8 characters long.";
  }
  const hasLetter = /[a-zA-Z]/.test(newPassword);
  const hasDigit = /\d/.test(newPassword);
  if (!hasLetter || !hasDigit) {
    return "New password must include at least one letter and one number.";
  }
  if (newPassword !== confirmPassword) {
    return "New password and confirmation do not match.";
  }
  return "";
}

export function formatSessionTimestamp(isoValue) {
  if (!isoValue) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(isoValue));
  } catch {
    return isoValue;
  }
}
