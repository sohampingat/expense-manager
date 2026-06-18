'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { Download, Mail, ArrowDown, ChevronDown } from 'lucide-react';

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.15,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.25, 0.4, 0.25, 1] as const },
  },
};

export default function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const isInView = useInView(sectionRef, { once: true, margin: '-100px' });

  return (
    <section
      id="hero"
      ref={sectionRef}
      className="relative min-h-screen flex items-center justify-center overflow-hidden bg-zinc-950"
    >
      {/* ── Animated grid background ── */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />

      {/* ── Radial glow behind text ── */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[600px] w-[600px] rounded-full bg-indigo-500/10 blur-[128px]" />

      {/* ── Floating gradient orbs ── */}
      <motion.div
        className="pointer-events-none absolute -left-32 top-1/4 h-72 w-72 rounded-full bg-indigo-600/15 blur-[100px]"
        animate={{ y: [0, -40, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="pointer-events-none absolute right-0 top-1/3 h-56 w-56 rounded-full bg-purple-600/10 blur-[90px]"
        animate={{ y: [0, 50, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="pointer-events-none absolute bottom-24 left-1/3 h-40 w-40 rounded-full bg-indigo-500/10 blur-[80px]"
        animate={{ y: [0, -30, 0], x: [0, 20, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* ── Content ── */}
      <motion.div
        className="relative z-10 flex flex-col items-center text-center px-6"
        variants={containerVariants}
        initial="hidden"
        animate={isInView ? 'visible' : 'hidden'}
      >
        {/* Badge */}
        <motion.div variants={itemVariants}>
          <span className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900/60 px-4 py-1.5 text-xs font-medium text-zinc-300 backdrop-blur-sm">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Available for Opportunities
          </span>
        </motion.div>

        {/* Profile Photo */}
        <motion.div
          variants={itemVariants}
          className="relative mt-8 h-28 w-28 md:h-36 md:w-36 rounded-full overflow-hidden border border-zinc-700 bg-zinc-950 shadow-[0_0_30px_rgba(99,102,241,0.2)] hover:border-indigo-500/50 transition-colors duration-300"
        >
          <img
            src="/soham_profile.png"
            alt="Soham Pingat"
            className="h-full w-full object-cover scale-[1.05]"
          />
        </motion.div>

        {/* Main heading */}
        <motion.h1
          variants={itemVariants}
          className="mt-6 text-5xl font-bold tracking-tight text-white md:text-7xl"
        >
          SOHAM PINGAT
        </motion.h1>

        {/* Role */}
        <motion.p
          variants={itemVariants}
          className="mt-4 text-2xl font-light text-indigo-400 md:text-3xl"
        >
          Software Test Engineer
        </motion.p>

        {/* Subtitle */}
        <motion.p
          variants={itemVariants}
          className="mt-4 text-sm uppercase tracking-widest text-zinc-400"
        >
          Enterprise QA · Automation Testing · API Validation
        </motion.p>

        {/* CTA buttons */}
        <motion.div
          variants={itemVariants}
          className="mt-10 flex flex-wrap items-center justify-center gap-4"
        >
          {/* Filled */}
          <a
            href="/Soham_Pingat_QA_Automation_Engineer.docx"
            download
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-medium text-white transition-all duration-200 hover:scale-[1.03] hover:bg-indigo-500 active:scale-[0.98]"
          >
            <Download className="h-4 w-4" />
            Download Resume
          </a>

          {/* Outline */}
          <a
            href="#contact"
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-transparent px-6 py-3 text-sm font-medium text-zinc-300 transition-all duration-200 hover:scale-[1.03] hover:border-zinc-500 hover:text-white active:scale-[0.98]"
          >
            <Mail className="h-4 w-4" />
            Contact Me
          </a>

          {/* Ghost */}
          <a
            href="#experience"
            className="inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm font-medium text-zinc-400 transition-all duration-200 hover:scale-[1.03] hover:text-white active:scale-[0.98]"
          >
            View Experience
            <ArrowDown className="h-4 w-4" />
          </a>
        </motion.div>

        {/* Scroll indicator */}
        <motion.div
          variants={itemVariants}
          className="mt-20"
        >
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ChevronDown className="h-6 w-6 text-zinc-600" />
          </motion.div>
        </motion.div>
      </motion.div>
    </section>
  );
}
