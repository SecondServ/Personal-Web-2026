'use client';

import type { TemplateStyle } from '@/lib/types';
import { markdownToHtml } from '@/lib/markdownToHtml';

interface Props {
  content: string;
  template: TemplateStyle;
  className?: string;
}

const templateClasses: Record<TemplateStyle, string> = {
  modern: 'template-modern',
  classic: 'template-classic',
  minimal: 'template-minimal',
  creative: 'template-creative',
};

export default function MarkdownRenderer({ content, template, className = '' }: Props) {
  return (
    <div
      className={`resume-document ${templateClasses[template]} ${className}`}
      dangerouslySetInnerHTML={{ __html: markdownToHtml(content) }}
    />
  );
}
