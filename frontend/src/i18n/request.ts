import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale;
  if (!locale || !routing.locales.includes(locale as 'vi' | 'en')) {
    locale = routing.defaultLocale;
  }

  const [
    common,
    errors,
    auth,
    dashboard,
    assets,
    handovers,
    techDebt,
    changeRequests,
    jitAccess,
    firewall,
    auditLogs,
    profile,
    inbox,
    freezeWindows,
    incidents,
    settings,
  ] = await Promise.all([
    import(`../../messages/${locale}/common.json`),
    import(`../../messages/${locale}/errors.json`),
    import(`../../messages/${locale}/auth.json`),
    import(`../../messages/${locale}/dashboard.json`),
    import(`../../messages/${locale}/assets.json`),
    import(`../../messages/${locale}/handovers.json`),
    import(`../../messages/${locale}/techDebt.json`),
    import(`../../messages/${locale}/changeRequests.json`),
    import(`../../messages/${locale}/jitAccess.json`),
    import(`../../messages/${locale}/firewall.json`),
    import(`../../messages/${locale}/auditLogs.json`),
    import(`../../messages/${locale}/profile.json`),
    import(`../../messages/${locale}/inbox.json`),
    import(`../../messages/${locale}/freezeWindows.json`),
    import(`../../messages/${locale}/incidents.json`),
    import(`../../messages/${locale}/settings.json`),
  ]);

  return {
    locale,
    messages: {
      ...common.default,
      common: common.default,
      errors: errors.default,
      auth: auth.default,
      dashboard: dashboard.default,
      assets: assets.default,
      handovers: handovers.default,
      techDebt: techDebt.default,
      changeRequests: changeRequests.default,
      jitAccess: jitAccess.default,
      firewall: firewall.default,
      auditLogs: auditLogs.default,
      profile: profile.default,
      inbox: inbox.default,
      freezeWindows: freezeWindows.default,
      incidents: incidents.default,
      settings: settings.default,
    },
  };
});
