import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale;
  if (!locale || !routing.locales.includes(locale as 'vi' | 'en')) {
    locale = routing.defaultLocale;
  }

  const [common, errors, auth, dashboard] = await Promise.all([
    import(`../../messages/${locale}/common.json`),
    import(`../../messages/${locale}/errors.json`),
    import(`../../messages/${locale}/auth.json`),
    import(`../../messages/${locale}/dashboard.json`),
  ]);

  return {
    locale,
    messages: {
      common: common.default,
      errors: errors.default,
      auth: auth.default,
      dashboard: dashboard.default,
    },
  };
});
