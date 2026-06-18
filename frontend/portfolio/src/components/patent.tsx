'use client';

import { motion } from 'framer-motion';
import { Award } from 'lucide-react';

export default function Patent() {
  return (
    <section id="patent" className="py-24 md:py-32 px-6">
      <div className="max-w-6xl mx-auto">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-100px' }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <span className="text-indigo-400 uppercase tracking-[0.2em] text-sm font-medium">
            Patent
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-white mt-4">
            Intellectual Property
          </h2>
        </motion.div>

        {/* Patent Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, margin: '-100px' }}
          transition={{ duration: 0.7, ease: [0.25, 0.46, 0.45, 0.94] as const }}
          className="relative max-w-3xl mx-auto"
        >
          {/* Animated border glow */}
          <div className="absolute -inset-[1px] rounded-2xl bg-gradient-to-br from-indigo-500/20 via-transparent to-indigo-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
          <motion.div
            className="absolute -inset-[1px] rounded-2xl bg-gradient-to-r from-indigo-500/20 via-purple-500/10 to-indigo-500/20"
            animate={{
              backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'],
            }}
            transition={{
              duration: 5,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{ backgroundSize: '200% 200%' }}
          />

          {/* Card content */}
          <div className="relative bg-gradient-to-br from-zinc-900 to-zinc-900/50 border border-zinc-800 rounded-2xl p-8 md:p-12">
            <div className="flex flex-col items-start gap-6">
              {/* Icon + Badge */}
              <div className="flex items-center gap-4">
                <div className="p-3 bg-indigo-500/10 rounded-xl">
                  <Award className="text-indigo-400" size={48} strokeWidth={1.5} />
                </div>
                <span className="bg-indigo-500/10 text-indigo-400 px-3 py-1 rounded-full text-xs font-medium uppercase tracking-wider">
                  Patent
                </span>
              </div>

              {/* Title */}
              <h3 className="text-2xl md:text-3xl font-bold text-white leading-tight">
                Surveillance Drone for Security &amp; Disaster Management
              </h3>

              {/* Meta */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <div>
                  <span className="text-zinc-500 text-sm">Patent No.</span>
                  <p className="text-zinc-400 font-mono text-sm mt-0.5">
                    202421039921
                  </p>
                </div>
                <div className="hidden sm:block w-px h-8 bg-zinc-800" />
                <div>
                  <span className="text-zinc-500 text-sm">Filed</span>
                  <p className="text-zinc-400 text-sm mt-0.5">May 2024</p>
                </div>
              </div>

              {/* Description */}
              <p className="text-zinc-400 leading-relaxed max-w-2xl">
                AI and thermal-enabled drone system designed for disaster response,
                security surveillance, and real-time threat detection.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
