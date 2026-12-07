import {
  BookOpen,
  Brain,
  CalendarClock,
  CircleUserRound,
  Info,
  MessageSquareText,
  Settings2,
  ShieldCheck,
  FolderLock,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type PageId =
  | 'general'
  | 'conversation'
  | 'reading'
  | 'connections'
  | 'memory'
  | 'safeguards'
  | 'automations'
  | 'privacy'
  | 'about';
export type Entry = { label: string; anchor?: string };

/** 搜索与左侧目录共用这份当前语言索引。结果指向真实控件，而不是静态帮助文案。 */
export function useSettingsPages() {
  const { t } = useTranslation('settings');
  const { t: app } = useTranslation();
  const { t: partner } = useTranslation('partner');
  const { t: native } = useTranslation('service');
  const entries = (...keys: (keyof typeof import('../../i18n/settings/en.json'))[]): Entry[] =>
    keys.map((key) => ({ label: t(key), anchor: key }));
  return [
    {
      id: 'general',
      icon: Settings2,
      label: t('general'),
      group: t('deviceGroup'),
      items: entries('appearance', 'language', 'desktopAlerts'),
    },
    {
      id: 'conversation',
      icon: MessageSquareText,
      label: t('conversationPage'),
      group: t('deviceGroup'),
      items: entries('sendKeys', 'chatSize', 'toolOutput'),
    },
    {
      id: 'reading',
      icon: BookOpen,
      label: t('readingPage'),
      group: t('deviceGroup'),
      items: entries('editorSize', 'wrapLines', 'pdfScale'),
    },
    {
      id: 'connections',
      icon: CircleUserRound,
      label: t('connections'),
      group: t('agentGroup'),
      items: [t('defaultConnection'), t('oauth'), t('planKey'), t('apiKey')].map((label) => ({
        label,
      })),
    },
    {
      id: 'privacy',
      icon: ShieldCheck,
      label: t('privacy'),
      group: t('agentGroup'),
      items: entries(
        'computerUse',
        'credentialLabel',
        'networkLabel',
        'executionLabel',
        'billingLabel',
      ),
    },
    {
      id: 'memory',
      icon: Brain,
      label: app('memoryTitle'),
      group: app('currentProject'),
      items: [app('personalMemory'), app('projectMemory')].map((label) => ({ label })),
    },
    {
      id: 'safeguards',
      icon: FolderLock,
      label: partner('tab'),
      group: app('currentProject'),
      items: [partner('protectedTitle'), partner('sandboxTitle'), partner('checkpointsTitle')].map((label) => ({ label })),
    },
    {
      id: 'automations',
      icon: CalendarClock,
      label: app('automations'),
      group: app('currentProject'),
      items: [{ label: partner('briefTitle') }],
    },
    {
      id: 'about',
      icon: Info,
      label: native('deskAbout'),
      group: t('application'),
      items: [t('versionLabel'), t('licenseLabel')].map((label) => ({ label })),
    },
  ] satisfies { id: PageId; icon: typeof Info; label: string; group: string; items: Entry[] }[];
}
