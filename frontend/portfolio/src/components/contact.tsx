'use client';

import { motion } from 'framer-motion';
import { Mail, ExternalLink, Download } from 'lucide-react';

const terminalLines = [
  { text: '$ whoami', color: 'text-zinc-500', delay: 0.3 },
  { text: 'soham-pingat', color: 'text-indigo-400', delay: 0.8 },
  { text: '$ echo $STATUS', color: 'text-zinc-500', delay: 1.5 },
  { text: 'Ready to build quality software.', color: 'text-emerald-400', delay: 2.2 },
];

export default function Contact() {
  return (
    <section id="contact" className="py-24 md:py-32 px-6">
      <div className="max-w-6xl mx-auto text-center">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-100px' }}
          transition={{ duration: 0.6 }}
        >
          <span className="text-indigo-400 uppercase tracking-[0.2em] text-sm font-medium">
            Contact
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-white mt-4 mb-4">
            Let&apos;s Build Quality Software Together
          </h2>
          <p className="text-zinc-400 max-w-xl mx-auto">
            Open to QA Engineer, SDET, and Software Test Engineer opportunities.
          </p>
        </motion.div>

        {/* Contact Links */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-100px' }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="flex flex-wrap gap-4 justify-center mt-10"
        >
          <a
            href="mailto:soham.pingat22@vit.edu"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-zinc-900 border border-zinc-800
                       text-zinc-300 rounded-xl text-sm font-medium
                       hover:border-zinc-700 hover:text-white transition-colors duration-200"
          >
            <Mail size={16} />
            soham.pingat22@vit.edu
          </a>
          <a
            href="https://linkedin.com/in/soham-pingat-3418a0257"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-zinc-900 border border-zinc-800
                       text-zinc-300 rounded-xl text-sm font-medium
                       hover:border-zinc-700 hover:text-white transition-colors duration-200"
          >
            <ExternalLink size={16} />
            LinkedIn
          </a>
          <a
            href="/Soham_Pingat_QA_Automation_Engineer.docx"
            download
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 border border-indigo-500
                       text-white rounded-xl text-sm font-medium
                       hover:bg-indigo-500 transition-colors duration-200"
          >
            <Download size={16} />
            Resume
          </a>
        </motion.div>

        {/* Terminal */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-100px' }}
          transition={{ delay: 0.4, duration: 0.6 }}
          className="mt-16 max-w-lg mx-auto"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            {/* Title bar */}
            <div className="flex items-center gap-2 px-4 py-3 border-b border-zinc-800">
              <div className="w-3 h-3 rounded-full bg-red-500/80" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
              <div className="w-3 h-3 rounded-full bg-green-500/80" />
              <span className="text-zinc-600 text-xs ml-2 font-mono">
                terminal
              </span>
            </div>

            {/* Terminal content */}
            <div className="p-6 text-left font-mono text-sm space-y-1.5">
              {terminalLines.map((line, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: line.delay, duration: 0.3 }}
                  className={line.color}
                >
                  {line.text}
                </motion.div>
              ))}

              {/* Blinking cursor */}
              <motion.span
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ delay: 2.8 }}
                className="inline-block"
              >
                <motion.span
                  animate={{ opacity: [1, 0, 1] }}
                  transition={{
                    duration: 1,
                    repeat: Infinity,
                    ease: 'steps(2)' as any,
                  }}
                  className="text-indigo-400"
                >
                  █
                </motion.span>
              </motion.span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
