export const SHARING_NOTICE =
  "Keep a copy of anything you need. Woff is for sharing, not backups.";

export const STANDARD_SPACE_RETENTION =
  "Free rooms expire 48 hours after creation, whether you share as a guest or sign in. Posting and downloading leave the deadline unchanged.";

export const PRO_SPACE_RETENTION =
  "Pro owners can choose a custom deadline or remove it from Share. The room shows the current deadline.";

export const EXTENSION_FILE_RETENTION =
  "Chrome extension uploads expire 48 hours after upload, even if the room stays active or is Pro.";

export const SHARING_FAQS = [
  {
    question: "Is Woff cloud storage?",
    answer:
      "No. Woff is for instant file sharing between devices or with other people. Keep your original files or download a copy of anything you need. Woff is not a permanent storage or backup service.",
  },
  {
    question: "How long are files available?",
    answer: `${STANDARD_SPACE_RETENTION} ${PRO_SPACE_RETENTION} ${EXTENSION_FILE_RETENTION}`,
  },
  {
    question: "What happens when a room expires or is deleted?",
    answer:
      "Access ends immediately. Woff then permanently removes the room’s files and notes from its database and storage. Download anything you need before the room closes.",
  },
  {
    question: "How do I keep my files?",
    answer:
      "Keep your originals, or use Download on the shared files to save a copy to your device before they expire. Save any notes you need outside Woff too. Keeping a room link or recovery key is not a backup.",
  },
];
