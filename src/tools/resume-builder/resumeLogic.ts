import type { PDFPage } from 'pdf-lib';
import {
  drawPdfUnicodeText,
  preparePdfFontBundle,
  wrapPdfUnicodeText,
} from '../../utils/pdfFonts';

export type ResumeTemplateId = 'classic-ats' | 'executive-serif' | 'modern-accent';

export type ResumeSectionId =
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'certifications'
  | 'languages';

export const RESUME_SECTION_LABELS: Record<ResumeSectionId, string> = {
  summary: 'Professional Summary',
  experience: 'Work Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  languages: 'Languages',
};

export const DEFAULT_SECTION_ORDER: ResumeSectionId[] = [
  'summary',
  'experience',
  'education',
  'skills',
  'projects',
  'certifications',
  'languages',
];

export interface WorkExperienceItem {
  id: string;
  company: string;
  role: string;
  location: string;
  dates: string;
  description: string;
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  field: string;
  dates: string;
  details: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  techStack: string;
  description: string;
}

export interface CertificationItem {
  id: string;
  name: string;
  issuer: string;
  date: string;
}

export interface LanguageItem {
  id: string;
  language: string;
  proficiency: string;
}

export interface ResumeData {
  fullName: string;
  jobTitle: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  skillsText: string;
  experience: WorkExperienceItem[];
  education: EducationItem[];
  projects: ProjectItem[];
  certifications: CertificationItem[];
  languages: LanguageItem[];
}

export function createEmptyResumeData(): ResumeData {
  return {
    fullName: '',
    jobTitle: '',
    email: '',
    phone: '',
    location: '',
    website: '',
    summary: '',
    skillsText: '',
    experience: [],
    education: [],
    projects: [],
    certifications: [],
    languages: [],
  };
}

export function createSampleResumeData(): ResumeData {
  return {
    fullName: 'Jordan Taylor',
    jobTitle: 'Senior Software Engineer',
    email: 'jordan.taylor@example.com',
    phone: '+1 (555) 234-5678',
    location: 'Austin, TX',
    website: 'linkedin.com/in/jordantaylor',
    summary:
      'Product-focused software engineer with 6+ years building reliable web applications, accessible user interfaces, and automated test pipelines.',
    skillsText: 'TypeScript, React, Node.js, PostgreSQL, Playwright, Docker, REST APIs',
    experience: [
      {
        id: 'exp-1',
        company: 'Northstar Systems',
        role: 'Senior Frontend Engineer',
        location: 'Remote',
        dates: '2022 - Present',
        description:
          '- Architected client-side document workflows serving 120k monthly active users.\n- Reduced regression defects by 45% through end-to-end Playwright verification.',
      },
    ],
    education: [
      {
        id: 'edu-1',
        institution: 'University of Texas at Austin',
        degree: 'B.S.',
        field: 'Computer Science',
        dates: '2016 - 2020',
        details: 'Graduated with Honors; Dean List.',
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'DocFlow Studio',
        techStack: 'TypeScript, WebAssembly, PDF-lib',
        description: 'Zero-upload browser document converter and PDF processor.',
      },
    ],
    certifications: [
      {
        id: 'cert-1',
        name: 'AWS Certified Developer - Associate',
        issuer: 'Amazon Web Services',
        date: '2024',
      },
    ],
    languages: [
      { id: 'lang-1', language: 'English', proficiency: 'Native' },
      { id: 'lang-2', language: 'Spanish', proficiency: 'Professional Working' },
    ],
  };
}

export function validateResumeData(
  data: ResumeData,
): { ok: true } | { ok: false; error: string } {
  if (data.fullName.trim().length === 0) {
    return { ok: false, error: 'Full Name is required to generate your resume.' };
  }
  const email = data.email.trim();
  if (email.length === 0) {
    return { ok: false, error: 'Email address is required to generate your resume.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  return { ok: true };
}

export function parseSkillsList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function buildResumeFilename(fullName: string): string {
  const slug = fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'toolspear'}-resume.pdf`;
}

export async function exportResumeToPdf(
  data: ResumeData,
  sectionOrder: ResumeSectionId[],
  template: ResumeTemplateId,
): Promise<{ blob: Blob; filename: string; pageCount: number; warnings: string[] }> {
  const validation = validateResumeData(data);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const { PDFDocument, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const isSerif = template === 'executive-serif';
  const allResumeText = [
    data.fullName,
    data.jobTitle,
    data.email,
    data.phone,
    data.location,
    data.website,
    data.summary,
    data.skillsText,
    ...data.experience.flatMap((e) => [e.company, e.role, e.location, e.dates, e.description]),
    ...data.education.flatMap((e) => [e.institution, e.degree, e.field, e.dates, e.details]),
    ...data.projects.flatMap((p) => [p.name, p.techStack, p.description]),
    ...data.certifications.flatMap((c) => [c.name, c.issuer, c.date]),
    ...data.languages.flatMap((l) => [l.language, l.proficiency]),
  ].join('\n');

  const fonts = await preparePdfFontBundle(pdfDoc, allResumeText, isSerif);

  const accentColor =
    template === 'modern-accent' ? rgb(0.15, 0.39, 0.92) : rgb(0.08, 0.11, 0.17);
  const darkText = rgb(0.09, 0.12, 0.18);
  const mutedText = rgb(0.35, 0.41, 0.49);
  const ruleColor =
    template === 'modern-accent' ? rgb(0.15, 0.39, 0.92) : rgb(0.75, 0.79, 0.85);

  const pageWidth = 612; // US Letter
  const pageHeight = 792;
  const marginX = 48;
  const marginTop = 48;
  const marginBottom = 46;
  const contentWidth = pageWidth - marginX * 2;

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  function ensureSpace(needed: number) {
    if (cursorY - needed < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
    }
  }

  function drawWrapped(
    text: string,
    style: 'regular' | 'bold' | 'italic',
    size: number,
    color: ReturnType<typeof rgb>,
    lineHeight: number,
    indent = 0,
  ) {
    const styleOpts = { bold: style === 'bold', italic: style === 'italic' };
    const lines = wrapPdfUnicodeText(fonts, text, size, contentWidth - indent, styleOpts);
    for (const line of lines) {
      ensureSpace(lineHeight);
      if (line.length > 0) {
        drawPdfUnicodeText(page, fonts, line, {
          x: marginX + indent,
          y: cursorY - size,
          size,
          color,
          ...styleOpts,
        });
      }
      cursorY -= lineHeight;
    }
  }

  function drawSectionHeader(title: string) {
    ensureSpace(34);
    cursorY -= 8;
    drawPdfUnicodeText(page, fonts, title.toUpperCase(), {
      x: marginX,
      y: cursorY - 11,
      size: 11,
      bold: true,
      color: accentColor,
    });
    cursorY -= 16;
    page.drawLine({
      start: { x: marginX, y: cursorY },
      end: { x: pageWidth - marginX, y: cursorY },
      thickness: template === 'modern-accent' ? 1.25 : 0.75,
      color: ruleColor,
    });
    cursorY -= 8;
  }

  // Header block
  drawWrapped(data.fullName.trim(), 'bold', 21, accentColor, 26);
  if (data.jobTitle.trim()) {
    drawWrapped(data.jobTitle.trim(), 'regular', 12.5, mutedText, 17);
  }
  const contactParts = [
    data.email.trim(),
    data.phone.trim(),
    data.location.trim(),
    data.website.trim(),
  ].filter(Boolean);
  if (contactParts.length > 0) {
    drawWrapped(contactParts.join('  |  '), 'regular', 9.5, mutedText, 14);
  }
  cursorY -= 4;

  // Ordered sections
  for (const section of sectionOrder) {
    if (section === 'summary' && data.summary.trim()) {
      drawSectionHeader(RESUME_SECTION_LABELS.summary);
      drawWrapped(data.summary.trim(), 'regular', 10, darkText, 14.5);
    } else if (section === 'experience' && data.experience.length > 0) {
      const validItems = data.experience.filter((e) => e.company.trim() || e.role.trim());
      if (validItems.length === 0) continue;
      drawSectionHeader(RESUME_SECTION_LABELS.experience);
      for (const exp of validItems) {
        ensureSpace(30);
        const titleLine = [exp.role.trim(), exp.company.trim()].filter(Boolean).join(' - ');
        drawWrapped(titleLine, 'bold', 10.5, darkText, 14);
        const subLine = [exp.dates.trim(), exp.location.trim()].filter(Boolean).join(' • ');
        if (subLine) {
          drawWrapped(subLine, 'italic', 9.5, mutedText, 13);
        }
        if (exp.description.trim()) {
          drawWrapped(exp.description.trim(), 'regular', 9.8, darkText, 13.5, 8);
        }
        cursorY -= 4;
      }
    } else if (section === 'education' && data.education.length > 0) {
      const validItems = data.education.filter((e) => e.institution.trim() || e.degree.trim());
      if (validItems.length === 0) continue;
      drawSectionHeader(RESUME_SECTION_LABELS.education);
      for (const edu of validItems) {
        ensureSpace(26);
        const degreeLine = [edu.degree.trim(), edu.field.trim()].filter(Boolean).join(' in ');
        const header = [degreeLine, edu.institution.trim()].filter(Boolean).join(' - ');
        drawWrapped(header, 'bold', 10.5, darkText, 14);
        const meta = [edu.dates.trim(), edu.details.trim()].filter(Boolean).join(' • ');
        if (meta) {
          drawWrapped(meta, 'regular', 9.5, mutedText, 13.5);
        }
        cursorY -= 3;
      }
    } else if (section === 'skills') {
      const skills = parseSkillsList(data.skillsText);
      if (skills.length === 0) continue;
      drawSectionHeader(RESUME_SECTION_LABELS.skills);
      drawWrapped(skills.join(' • '), 'regular', 10, darkText, 14.5);
    } else if (section === 'projects' && data.projects.length > 0) {
      const validItems = data.projects.filter((p) => p.name.trim());
      if (validItems.length === 0) continue;
      drawSectionHeader(RESUME_SECTION_LABELS.projects);
      for (const proj of validItems) {
        ensureSpace(26);
        const title = proj.techStack.trim()
          ? `${proj.name.trim()} (${proj.techStack.trim()})`
          : proj.name.trim();
        drawWrapped(title, 'bold', 10.5, darkText, 14);
        if (proj.description.trim()) {
          drawWrapped(proj.description.trim(), 'regular', 9.8, darkText, 13.5, 8);
        }
        cursorY -= 3;
      }
    } else if (section === 'certifications' && data.certifications.length > 0) {
      const validItems = data.certifications.filter((c) => c.name.trim());
      if (validItems.length === 0) continue;
      drawSectionHeader(RESUME_SECTION_LABELS.certifications);
      for (const cert of validItems) {
        const line = [cert.name.trim(), cert.issuer.trim(), cert.date.trim()]
          .filter(Boolean)
          .join(' - ');
        drawWrapped(`- ${line}`, 'regular', 10, darkText, 14);
      }
    } else if (section === 'languages' && data.languages.length > 0) {
      const validItems = data.languages.filter((l) => l.language.trim());
      if (validItems.length === 0) continue;
      drawSectionHeader(RESUME_SECTION_LABELS.languages);
      const line = validItems
        .map((l) =>
          l.proficiency.trim()
            ? `${l.language.trim()} (${l.proficiency.trim()})`
            : l.language.trim(),
        )
        .join(' • ');
      drawWrapped(line, 'regular', 10, darkText, 14.5);
    }
  }

  const outBytes = await pdfDoc.save();
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
    filename: buildResumeFilename(data.fullName),
    pageCount: pdfDoc.getPageCount(),
    warnings: fonts.warnings,
  };
}
