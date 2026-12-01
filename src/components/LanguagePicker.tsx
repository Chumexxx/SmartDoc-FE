import { useTranslation } from 'react-i18next';
import { MdTranslate } from 'react-icons/md';
import { LANGUAGES, setLanguage } from '../i18n';
import { meService } from '../services/me.service';
import { useAuth } from '../auth/AuthContext';

export function LanguagePicker({ compact }: { compact?: boolean }) {
  const { i18n, t } = useTranslation();
  const { user } = useAuth();
  return (
    <label className="flex items-center gap-1 text-sm text-muted">
      <MdTranslate aria-hidden />
      <span className={compact ? 'sr-only' : ''}>{t('common.language')}</span>
      <select
        value={i18n.language}
        onChange={(e) => {
          setLanguage(e.target.value);
          // Signed-in users: the AI assistant also greets in this language.
          if (user) void meService.update({ preferredLanguage: e.target.value as 'en' }).catch(() => undefined);
        }}
        className="rounded-md bg-transparent py-1 text-sm text-ink outline-none"
      >
        {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  );
}
