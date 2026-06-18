'use client';

import { motion } from 'framer-motion';
import { FileText, ExternalLink } from 'lucide-react';

interface Publication {
  id: number;
  title: string;
  venue: string;
}

const publications: Publication[] = [
  {
    id: 1,
    title: 'IEEE Conference Publication',
    venue: 'Published in IEEE',
  },
  {
    id: 2,
    title: 'IEEE Conference Publication',
    venue: 'Published in IEEE',
  },
  {
    id: 3,
    title: 'IEEE Conference Publication',
    venue: 'Published in IEEE',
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
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] as const },
  },
};

export default function Publications() {
  return (
    <section id="publications" className="py-24 md:py-32 px-6">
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
            Publications
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-white mt-4">
            Research &amp; Publications
          </h2>
        </motion.div>

        {/* Publications List */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-100px' }}
          className="max-w-3xl mx-auto space-y-4"
        >
          {publications.map((pub) => (
            <motion.div
              key={pub.id}
              variants={cardVariants}
              className="group bg-zinc-900/50 border border-zinc-800 rounded-xl p-6
                         hover:border-zinc-700 transition-colors duration-300"
            >
              <div className="flex items-start gap-4">
                {/* Icon */}
                <div className="shrink-0 mt-0.5 p-2.5 bg-indigo-500/10 rounded-lg">
                  <FileText
                    className="text-indigo-400"
                    size={20}
                    strokeWidth={1.5}
                  />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="text-white font-medium">
                      IEEE Publication {pub.id}
                    </h3>
                    <span className="hidden sm:inline-block text-xs bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded-md">
                      Conference Paper
                    </span>
                  </div>
                  <p className="text-zinc-500 text-sm mb-3">{pub.venue}</p>
                  <p className="text-zinc-400 text-sm leading-relaxed mb-4">
                    {pub.title}
                    {/* Update with actual publication titles */}
                  </p>

                  <a
                    href="#"
                    className="inline-flex items-center gap-1.5 text-sm text-indigo-400 hover:text-indigo-300 transition-colors duration-200"
                  >
                    View Publication
                    <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>

        {/* Note */}
        <motion.p
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: 0.5, duration: 0.5 }}
          className="text-center text-zinc-600 text-xs mt-8"
        >
          Publication titles will be updated with actual IEEE conference paper
          details.
        </motion.p>
      </div>
    </section>
  );
}
