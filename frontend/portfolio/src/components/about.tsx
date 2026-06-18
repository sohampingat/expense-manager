'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { Briefcase, GraduationCap, FileText, Award } from 'lucide-react';

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.15,
    },
  },
};

const fadeUpVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.25, 0.4, 0.25, 1] as const },
  },
};

const scaleInVariants = {
  hidden: { opacity: 0, scale: 0.95, y: 20 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.25, 0.4, 0.25, 1] as const },
  },
};

const stats = [
  {
    value: '6',
    label: 'Months Enterprise QA',
    icon: Briefcase,
  },
  {
    value: '8.33',
    label: 'CGPA',
    icon: GraduationCap,
  },
  {
    value: '3',
    label: 'IEEE Publications',
    icon: FileText,
  },
  {
    value: '1',
    label: 'Patent Filed',
    icon: Award,
  },
];

export default function About() {
  const sectionRef = useRef<HTMLElement>(null);
  const isInView = useInView(sectionRef, { once: true, margin: '-100px' });

  return (
    <section
      id="about"
      ref={sectionRef}
      className="relative bg-zinc-950 py-24 md:py-32"
    >
      <div className="mx-auto max-w-6xl px-6">
        {/* ── Section header ── */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate={isInView ? 'visible' : 'hidden'}
        >
          <motion.p
            variants={fadeUpVariants}
            className="text-sm font-medium uppercase tracking-[0.2em] text-indigo-400"
          >
            About
          </motion.p>

          <motion.h2
            variants={fadeUpVariants}
            className="mt-4 text-3xl font-bold text-white md:text-4xl"
          >
            Building quality into every layer of software
          </motion.h2>
        </motion.div>

        {/* ── Two-column layout ── */}
        <div className="mt-16 grid grid-cols-1 gap-12 md:grid-cols-2">
          {/* Left — narrative paragraphs */}
          <motion.div
            className="space-y-6"
            variants={containerVariants}
            initial="hidden"
            animate={isInView ? 'visible' : 'hidden'}
          >
            <motion.p
              variants={fadeUpVariants}
              className="leading-relaxed text-zinc-400"
            >
              I am a detail-oriented Software Test Engineer with a deep
              commitment to software quality. My approach combines rigorous
              manual testing with scalable automation to ensure every feature
              meets the highest standards of reliability and performance.
            </motion.p>

            <motion.p
              variants={fadeUpVariants}
              className="leading-relaxed text-zinc-400"
            >
              During my internship at IDeaS (A SAS Company), I gained hands-on
              experience in enterprise-grade quality engineering — from API
              contract validation and cloud payload persistence verification to
              database integrity testing and observability monitoring.
            </motion.p>

            <motion.p
              variants={fadeUpVariants}
              className="leading-relaxed text-zinc-400"
            >
              I believe quality engineering is not just about finding bugs — it
              is about building confidence in every deployment, every API
              contract, and every user interaction.
            </motion.p>
          </motion.div>

          {/* Right — stats cards */}
          <motion.div
            className="grid grid-cols-2 gap-4"
            variants={containerVariants}
            initial="hidden"
            animate={isInView ? 'visible' : 'hidden'}
          >
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <motion.div
                  key={stat.label}
                  variants={scaleInVariants}
                  className="group rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 transition-colors duration-200 hover:border-zinc-700"
                >
                  <Icon className="mb-4 h-5 w-5 text-indigo-400" />
                  <p className="text-3xl font-bold text-white">{stat.value}</p>
                  <p className="mt-1 text-sm text-zinc-400">{stat.label}</p>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
