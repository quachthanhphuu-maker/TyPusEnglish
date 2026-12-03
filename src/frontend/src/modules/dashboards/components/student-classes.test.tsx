import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../messages/en.json';

function lookupMessage(
  dict: Record<string, unknown>,
  namespace: string,
  key: string,
  values?: Record<string, string | number>,
): string {
  const parts = [...namespace.split('.'), ...key.split('.')];
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return `${namespace}.${key}`;
    }
  }
  let text = typeof current === 'string' ? current : `${namespace}.${key}`;
  if (values) {
    for (const [k, v] of Object.entries(values)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: string) => {
    return (key: string, values?: Record<string, string | number>) =>
      lookupMessage(enMessages as unknown as Record<string, unknown>, namespace, key, values);
  },
}));

import {
  SYNTHETIC_STUDENT_CLASSES,
  getSyntheticStudentClassDetail,
} from '../lib/classes-ui-helpers';
import { StudentClassesView } from './student-classes-view';
import { StudentClassDetailView } from './student-class-detail-view';

describe('StudentClassesView and StudentClassDetailView multi-tutor UI', () => {
  it('displays enrolled classes across multiple tutors, proficiency badges, and Join Class CTA', async () => {
    const element = await StudentClassesView({
      locale: 'en',
      basePath: '/en/student',
      classes: SYNTHETIC_STUDENT_CLASSES,
    });

    const html = renderToStaticMarkup(element);

    expect(html).toContain('Tutor: Nguyễn Minh Khôi');
    expect(html).toContain('Tutor: Trần Hoàng Nam');
    expect(html).toContain('IELTS 6.5');
    expect(html).toContain('Upper-Intermediate (B2)');
    expect(html).toContain('href="/en/invite"');
    expect(html).toContain('Join a Class');
  });

  it('displays student class detail with tutorName, proficiency badges, and myProfile learningGoals', async () => {
    const detail = getSyntheticStudentClassDetail('cls_01')!;
    const element = await StudentClassDetailView({
      locale: 'en',
      basePath: '/en/student',
      classId: 'cls_01',
      classDetail: detail,
      schedule: [],
      assignments: [],
      results: [],
    });

    const html = renderToStaticMarkup(element);

    expect(html).toContain('Advanced English Communication 1:1');
    expect(html).toContain('Tutor: Nguyễn Minh Khôi');
    expect(html).toContain('IELTS 6.5');
    expect(html).toContain(detail.myProfile.learningGoals!);
    expect(html).toContain('href="/en/invite"');
  });

  it('renders localized not-found card when classDetail is null', async () => {
    const element = await StudentClassDetailView({
      locale: 'en',
      basePath: '/en/student',
      classId: 'missing_cls',
      classDetail: null,
      schedule: [],
      assignments: [],
      results: [],
    });

    const html = renderToStaticMarkup(element);
    expect(html).toContain('Class not found');
    expect(html).toContain('href="/en/student/classes"');
  });
});
