'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  ShieldCheck,
  Zap,
  Code,
  Cloud,
  Database,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Data                                                               */
/* ------------------------------------------------------------------ */

interface Skill {
  name: string;
  proficiency: number; // 0-100
}

interface SkillCategory {
  title: string;
  icon: LucideIcon;
  skills: Skill[];
}

const categories: SkillCategory[] = [
  {
    title: 'Testing & QA',
    icon: ShieldCheck,
    skills: [
      { name: 'API Testing', proficiency: 90 },
      { name: 'Manual Testing', proficiency: 85 },
      { name: 'Regression Testing', proficiency: 85 },
      { name: 'Integration Testing', proficiency: 85 },
      { name: 'Backend Testing', proficiency: 90 },
      { name: 'Test Case Design', proficiency: 80 },
    ],
  },
  {
    title: 'Automation',
    icon: Zap,
    skills: [
      { name: 'Selenium WebDriver', proficiency: 88 },
      { name: 'Rest Assured', proficiency: 85 },
      { name: 'TestNG', proficiency: 82 },
      { name: 'Cucumber / BDD', proficiency: 80 },
      { name: 'Data-Driven Testing', proficiency: 78 },
    ],
  },
  {
    title: 'Programming',
    icon: Code,
    skills: [
      { name: 'Java', proficiency: 85 },
      { name: 'Python', proficiency: 70 },
      { name: 'C#', proficiency: 65 },
      { name: 'SQL', proficiency: 70 },
    ],
  },
  {
    title: 'Cloud & Monitoring',
    icon: Cloud,
    skills: [
      { name: 'AWS S3', proficiency: 75 },
      { name: 'Datadog', proficiency: 80 },
      { name: 'Log Explorer', proficiency: 75 },
    ],
  },
  {
    title: 'API & Database',
    icon: Database,
    skills: [
      { name: 'REST API', proficiency: 88 },
      { name: 'Postman', proficiency: 85 },
      { name: 'OpenAPI / Swagger', proficiency: 80 },
      { name: 'MongoDB', proficiency: 80 },
      { name: 'SQL', proficiency: 70 },
    ],
  },
  {
    title: 'Tools & DevOps',
    icon: Wrench,
    skills: [
      { name: 'Jira', proficiency: 90 },
      { name: 'Confluence', proficiency: 85 },
      { name: 'Git', proficiency: 85 },
      { name: 'GitHub Enterprise', proficiency: 75 },
      { name: 'Bitbucket', proficiency: 85 },
      { name: 'Agile', proficiency: 90 },
    ],
  },
];

/* ------------------------------------------------------------------ */
/*  Skill bar                                                          */
/* ------------------------------------------------------------------ */

function SkillBar({
  skill,
  index,
  isVisible,
}: {
  skill: Skill;
  index: number;
  isVisible: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-zinc-300 text-sm">{skill.name}</span>
        <span className="text-zinc-500 text-xs tabular-nums">
          {skill.proficiency}%
        </span>
      </div>

      <div className="h-1.5 w-full rounded-full bg-indigo-500/20 overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-indigo-500"
          initial={{ width: 0 }}
          animate={isVisible ? { width: `${skill.proficiency}%` } : {}}
          transition={{
            delay: 0.15 + index * 0.07,
            duration: 0.5,
            ease: [0.22, 1, 0.36, 1] as const,
          }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Category card                                                      */
/* ------------------------------------------------------------------ */

function CategoryCard({
  category,
  cardIndex,
}: {
  category: SkillCategory;
  cardIndex: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const Icon = category.icon;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 28 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{
        delay: cardIndex * 0.08,
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1] as const,
      }}
      className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6 transition-all duration-300 hover:border-zinc-700 hover:scale-[1.02]"
    >
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-indigo-500/10">
          <Icon className="w-5 h-5 text-indigo-400" />
        </div>
        <h3 className="text-white font-semibold text-lg">{category.title}</h3>
      </div>

      {/* Skill bars */}
      <div className="space-y-4">
        {category.skills.map((skill, i) => (
          <SkillBar
            key={skill.name}
            skill={skill}
            index={i}
            isVisible={inView}
          />
        ))}
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main section                                                       */
/* ------------------------------------------------------------------ */

export default function Skills() {
  const headerRef = useRef<HTMLDivElement>(null);
  const headerInView = useInView(headerRef, { once: true, margin: '-60px' });

  return (
    <section id="skills" className="py-24 md:py-32">
      <div className="max-w-6xl mx-auto px-6">
        {/* ---- Section header ---- */}
        <motion.div
          ref={headerRef}
          initial={{ opacity: 0, y: 20 }}
          animate={headerInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] as const }}
          className="mb-16"
        >
          <span className="text-indigo-400 uppercase tracking-[0.2em] text-sm font-medium">
            Skills
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-white mt-3">
            Technical Expertise
          </h2>
        </motion.div>

        {/* ---- Skill grid ---- */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {categories.map((cat, i) => (
            <CategoryCard key={cat.title} category={cat} cardIndex={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
