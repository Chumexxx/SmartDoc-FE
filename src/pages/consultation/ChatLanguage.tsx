import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { LuLanguages } from 'react-icons/lu';
import { encountersService } from '../../services/care.service';
import { keys } from '../../hooks/keys';
import { useAuth } from '../../auth/AuthContext';

export const CHAT_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'pcm', label: 'Pidgin' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ha', label: 'Hausa' },
  { code: 'ig', label: 'Igbo' },
] as const;
type Lang = (typeof CHAT_LANGUAGES)[number]['code'];

/**
 * The language the assistant replies in, chosen inside the chat. Only the conversation changes: the app's screens
 * stay in English. The choice is also the default for the patient's next consultation.
 */
export function ChatLanguage({ encounterId, value }: { encounterId: string; value: Lang }) {
  const qc = useQueryClient();
  const { reloadUser } = useAuth();
  async function change(language: Lang) {
    try {
      await encountersService.setLanguage(encounterId, language);
      await qc.invalidateQueries({ queryKey: keys.encounter(encounterId) });
      void reloadUser();
      toast.success(`The assistant will reply in ${CHAT_LANGUAGES.find((l) => l.code === language)!.label}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not change the language');
    }
  }
  return (
    <label className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm hover:bg-surface" title="Language the assistant replies in">
      <LuLanguages aria-hidden className="text-lg text-muted" />
      <span className="sr-only">Assistant replies in</span>
      <select value={value} onChange={(e) => void change(e.target.value as Lang)} className="cursor-pointer bg-transparent outline-none">
        {CHAT_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  );
}
