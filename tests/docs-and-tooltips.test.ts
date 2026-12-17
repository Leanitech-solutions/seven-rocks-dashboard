import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_DOC_SECTIONS,
  APP_DOC_IDS,
  getDocHref,
  getDocSectionById,
} from '../lib/appDocs.ts';

function collectTsxFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

describe('Application Usage Documentation & HelpTooltip Deep Links', () => {
  it('defines unique, complete documentation sections covering Resident and Staff workflows', () => {
    expect(APP_DOC_SECTIONS.length).toBeGreaterThanOrEqual(15);

    const seen = new Set<string>();
    for (const section of APP_DOC_SECTIONS) {
      expect(section.id).toMatch(/^[a-z0-9-]+$/);
      expect(seen.has(section.id)).toBe(false);
      seen.add(section.id);

      expect(section.title.trim().length).toBeGreaterThan(3);
      expect(section.shortSummary.trim().length).toBeGreaterThan(15);
      expect(section.locationLabel.trim().length).toBeGreaterThan(3);
      expect(section.roles.length).toBeGreaterThan(0);
      expect(section.steps.length).toBeGreaterThan(0);
    }

    const audiences = new Set(APP_DOC_SECTIONS.map((s) => s.audience));
    expect(audiences.has('all')).toBe(true);
    expect(audiences.has('resident')).toBe(true);
    expect(audiences.has('staff')).toBe(true);
  });

  it('resolves contextual deep links to /dashboard/docs#... for staff and /docs#... for residents/public', () => {
    expect(getDocHref('staff-verification', 'staff')).toBe('/dashboard/docs#staff-verification');
    expect(getDocHref('resident-overview', 'resident')).toBe('/docs#resident-overview');
    expect(getDocHref('getting-started-login', 'public')).toBe('/docs#getting-started-login');
    expect(getDocSectionById('staff-tenants')?.title).toContain('Resident Directory');
    expect(getDocSectionById('nonexistent-id')).toBeUndefined();
  });

  it('ensures every HelpTooltip docId used across app/ and components/ resolves to a real documentation section', () => {
    const rootDir = path.resolve(process.cwd());
    const files = [
      ...collectTsxFiles(path.join(rootDir, 'components')),
      ...collectTsxFiles(path.join(rootDir, 'app')),
    ];

    const discoveredDocIds: Array<{ file: string; docId: string }> = [];
    const docIdRegex = /<HelpTooltip[\s\S]*?docId=["']([^"']+)["']/g;

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = docIdRegex.exec(content)) !== null) {
        discoveredDocIds.push({
          file: path.relative(rootDir, file),
          docId: match[1],
        });
      }
    }

    expect(discoveredDocIds.length).toBeGreaterThanOrEqual(20);

    for (const item of discoveredDocIds) {
      expect(
        APP_DOC_IDS.has(item.docId),
        `Unknown docId "${item.docId}" referenced in ${item.file}`
      ).toBe(true);
    }
  });

  it('ships standalone markdown documentation aligned with in-app sections', () => {
    const mdPath = path.resolve(process.cwd(), 'docs', 'APP_USAGE_GUIDE.md');
    expect(fs.existsSync(mdPath)).toBe(true);
    const mdContent = fs.readFileSync(mdPath, 'utf8');
    expect(mdContent).toContain('## 3. Resident Portal Guide');
    expect(mdContent).toContain('## 4. Staff & Admin Dashboard Guide');
    expect(mdContent).toContain('/dashboard/docs');
    expect(mdContent).toContain('/docs');
    expect(mdContent).toContain('/staff-login');
  });

  it('keeps resident login (/) and staff login (/staff-login) on separate dedicated pages', () => {
    const rootDir = path.resolve(process.cwd());
    const residentPage = fs.readFileSync(path.join(rootDir, 'app', 'page.tsx'), 'utf8');
    const staffPagePath = path.join(rootDir, 'app', 'staff-login', 'page.tsx');
    expect(fs.existsSync(staffPagePath)).toBe(true);
    const staffPage = fs.readFileSync(staffPagePath, 'utf8');
    const middlewareCode = fs.readFileSync(path.join(rootDir, 'middleware.ts'), 'utf8');
    const loginView = fs.readFileSync(path.join(rootDir, 'components', 'LoginView.tsx'), 'utf8');

    expect(residentPage).toContain('portalMode="resident"');
    expect(staffPage).toContain('portalMode="staff"');
    expect(loginView).not.toContain('Role Switcher Tab bar');
    expect(middlewareCode).toContain("new URL('/staff-login', req.url)");
    expect(middlewareCode).toContain("'/staff-login'");
  });
});
