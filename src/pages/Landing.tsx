import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { GoPerson } from 'react-icons/go';
import { RiHospitalLine } from 'react-icons/ri';
import { IoChevronForward } from 'react-icons/io5';
import logo from '../assets/logo.png';
import hero from '../assets/humanhealth.png';
import { Button, cx } from '../ui';
import { LanguagePicker } from '../components/LanguagePicker';

export default function Landing() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(false);

  const choices = [
    { icon: <GoPerson className="text-2xl" />, title: t('landing.patient'), desc: t('landing.patientDesc'), to: '/register/patient' },
    { icon: <RiHospitalLine className="text-2xl" />, title: t('landing.hospital'), desc: t('landing.hospitalDesc'), to: '/register/hospital' },
  ];

  return (
    <div className="relative min-h-full overflow-hidden bg-white">
      <div className={cx('mx-auto flex min-h-full max-w-6xl flex-col px-5 transition md:flex-row md:items-center md:gap-12 md:px-10', sheet && 'blur-sm md:blur-none')}>
        <header className="absolute top-0 right-0 left-0 mx-auto flex max-w-6xl justify-end px-5 py-4 md:px-10">
          <LanguagePicker compact />
        </header>

        <div className="flex flex-1 flex-col items-center justify-center pt-16 md:items-start md:pt-0">
          <div className="mb-2 flex items-center gap-2">
            <img src={logo} alt="" className="h-10 md:h-12" />
            <span className="text-4xl font-extrabold md:text-5xl">SmartDoc</span>
          </div>
          <p className="text-center text-sm text-muted md:text-left md:text-lg">{t('brand.tagline')}</p>

          {/* Desktop: choices inline rather than in a sheet */}
          <div className="mt-10 hidden w-full max-w-md md:block">
            <h2 className="mb-3 text-lg font-semibold">{t('landing.createAccount')}</h2>
            {choices.map((c) => (
              <Link key={c.to} to={c.to} className="mb-2 flex items-center gap-3 rounded-lg border border-line p-4 hover:bg-surface">
                {c.icon}
                <div className="flex-1"><p className="font-semibold">{c.title}</p><p className="text-sm text-muted">{c.desc}</p></div>
                <IoChevronForward />
              </Link>
            ))}
            <p className="mt-4 text-sm text-muted">{t('landing.haveAccount')} <Link to="/login" className="font-semibold text-ink underline">{t('landing.loginInstead')}</Link></p>
          </div>
          <p className="mt-8 hidden text-xs text-muted md:block">{t('common.emergencyLine')}</p>
        </div>

        <img src={hero} alt="" className="mx-auto hidden max-w-md flex-1 md:block" />

        <div className="w-full pb-8 md:hidden">
          <Button className="w-full" onClick={() => setSheet(true)}>{t('common.getStarted')}</Button>
          <p className="mt-4 text-center text-sm text-muted">
            {t('landing.haveAccount')} <Link to="/login" className="font-semibold text-ink underline">{t('landing.loginInstead')}</Link>
          </p>
          <p className="mt-4 text-center text-xs text-muted">{t('common.emergencyLine')}</p>
        </div>
      </div>

      {/* Mobile bottom sheet (the original onboarding interaction) */}
      <div className={cx('fixed inset-0 z-10 bg-black/20 transition-opacity md:hidden', sheet ? 'opacity-100' : 'pointer-events-none opacity-0')} onClick={() => setSheet(false)} />
      <div className={cx('fixed right-0 bottom-0 left-0 z-20 rounded-t-sheet bg-white px-6 pt-6 pb-10 shadow-2xl transition-transform duration-500 md:hidden', sheet ? 'translate-y-0' : 'translate-y-full')} role="dialog" aria-label={t('landing.createAccount')}>
        <div className="mx-auto mb-5 h-1.5 w-12 rounded-full bg-line" />
        <h2 className="text-xl font-semibold">{t('landing.createAccount')}</h2>
        <div className="mt-3 flex flex-col">
          {choices.map((c, i) => (
            <button key={c.to} onClick={() => navigate(c.to)} className={cx('flex items-center gap-3 py-4 text-left', i === 0 && 'border-b border-line')}>
              {c.icon}
              <div><p className="text-lg font-semibold">{c.title}</p><p className="text-sm text-muted">{c.desc}</p></div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
