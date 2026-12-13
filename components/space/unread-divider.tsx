"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

export default function UnreadDivider({ count, onExit }: { count: number; onExit: () => void }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence onExitComplete={onExit}>
      {count > 0 && (
        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0, y: 8, scale: 0.98 }}
          key="divider"
          exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, height: "auto", y: 0, scale: 1 }}
          transition={{ duration: reduced ? 0.12 : 0.34, ease: [0.22, 1, 0.36, 1] }}
          className="flex origin-center items-center gap-3 overflow-hidden px-3 py-1"
          role="separator"
          aria-label={`${count} new ${count === 1 ? "message" : "messages"}`}
        >
          <span className="h-px flex-1 bg-orange-500/35" />
          <span className="px-1 py-1 text-xs font-medium text-orange-800 dark:text-orange-300">
            New {count > 1 ? `· ${count}` : ""}
          </span>
          <span className="h-px flex-1 bg-orange-500/35" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
