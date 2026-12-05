import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/privacy', '/datenschutz', '/impressum'],
        disallow: [
          '/dashboard',
          '/portal',
          '/api',
          '/retention',
          '/onboard',
          '/reset-password',
        ],
      },
    ],
  };
}
