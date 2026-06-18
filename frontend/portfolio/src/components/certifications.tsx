'use client';

import { motion } from 'framer-motion';

interface Certification {
  name: string;
  issuer: string;
  initial: string;
  color: string;
}

const certifications: Certification[] = [
  {
    name: 'DevOps and Software Engineering Professional Certificate',
    issuer: 'IBM',
    initial: 'I',
    color: '#0f62fe',
  },
  {
    name: 'Fundamentals of Deep Learning',
    issuer: 'NVIDIA',
    initial: 'N',
    color: '#76b900',
  },
  {
    name: '.NET Backend Development Workshop',
    issuer: 'ITExpertEra',
    initial: 'I',
    color: '#7c3aed',
  },
];

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.12,
    },
  },
};

const cardVariants = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] as const },
  },
};

export default function Certifications() {
  return (
    <section id="certifications" className="py-24 md:py-32 px-6">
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
            Certifications
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-white mt-4">
            Professional Certifications
          </h2>
        </motion.div>

        {/* Certification Grid */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-100px' }}
          className="grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          {certifications.map((cert) => (
            <motion.div
              key={cert.name}
              variants={cardVariants}
              className="group relative bg-zinc-900/50 border border-zinc-800 rounded-xl p-6 text-center
                         hover:border-zinc-700 transition-colors duration-300"
            >
              {/* Ribbon accent */}
              <div
                className="absolute top-0 left-1/2 -translate-x-1/2 w-12 h-1 rounded-b-full opacity-60"
                style={{ backgroundColor: cert.color }}
              />

              {/* Issuer Logo */}
              <div className="flex justify-center mb-5 mt-2">
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center text-white text-xl font-bold shadow-lg"
                  style={{
                    backgroundColor: cert.color,
                    boxShadow: `0 4px 20px ${cert.color}33`,
                  }}
                >
                  {cert.initial}
                </div>
              </div>

              {/* Name */}
              <h3 className="text-white font-medium text-sm leading-snug mb-3 min-h-[2.5rem]">
                {cert.name}
              </h3>

              {/* Issuer */}
              <p className="text-zinc-400 text-sm">{cert.issuer}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
