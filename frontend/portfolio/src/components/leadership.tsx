'use client';

import { motion } from 'framer-motion';
import { Crown, Megaphone, BarChart3 } from 'lucide-react';
import { type LucideIcon } from 'lucide-react';

interface LeadershipItem {
  role: string;
  organization: string;
  description: string;
  icon: LucideIcon;
}

const leadershipItems: LeadershipItem[] = [
  {
    role: 'Ex-President & Advisor',
    organization: 'SIG REALITYSPECTRA',
    description:
      'Led technical AR/VR projects and drove team-building initiatives across the organization.',
    icon: Crown,
  },
  {
    role: 'PR & Branding Head',
    organization: 'VishwaConclave',
    description:
      'Managed 40+ stakeholders, achieving a 65% boost in event engagement.',
    icon: Megaphone,
  },
  {
    role: 'Coordinator',
    organization: 'EPEC VIT Pune',
    description:
      'Optimized operational logistics, reducing costs by 20% and increasing attendance by 30%.',
    icon: BarChart3,
  },
];

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.15,
    },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] as const },
  },
};

export default function Leadership() {
  return (
    <section id="leadership" className="py-24 md:py-32 px-6">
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
            Leadership
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-white mt-4">
            Leadership &amp; Impact
          </h2>
        </motion.div>

        {/* Leadership Grid */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-100px' }}
          className="grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          {leadershipItems.map((item) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.role}
                variants={cardVariants}
                whileHover={{
                  backgroundColor: 'rgba(255, 255, 255, 0.1)',
                  borderColor: 'rgba(255, 255, 255, 0.2)',
                }}
                transition={{ duration: 0.3 }}
                className="bg-white/5 backdrop-blur-lg border border-white/10 rounded-2xl p-6
                           transition-colors duration-300 cursor-default"
              >
                {/* Icon */}
                <div className="mb-4 p-2.5 bg-indigo-500/10 rounded-lg w-fit">
                  <Icon
                    className="text-indigo-400"
                    size={22}
                    strokeWidth={1.5}
                  />
                </div>

                {/* Role */}
                <h3 className="text-white font-semibold text-base mb-1">
                  {item.role}
                </h3>

                {/* Organization */}
                <p className="text-indigo-400 text-sm mb-3">
                  {item.organization}
                </p>

                {/* Description */}
                <p className="text-zinc-400 text-sm leading-relaxed">
                  {item.description}
                </p>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
