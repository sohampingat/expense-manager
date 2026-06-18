'use client';

import { motion } from 'framer-motion';

export default function Footer() {
  return (
    <motion.footer
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, margin: '-50px' }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      className="border-t border-zinc-800 py-8"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-sm text-zinc-500">
            &copy; {new Date().getFullYear()} Soham Pingat. Crafted with precision.
          </p>
          <p className="text-xs italic text-zinc-600">
            &ldquo;Quality is not an act, it is a habit.&rdquo;
          </p>
        </div>
      </div>
    </motion.footer>
  );
}
